-- AI 幫你排行程：真的產生行程（v24）
--
-- 流程（伺服器端 api/ai-plan.js 一律用「使用者自己的登入憑證」呼叫，不需要 service_role 金鑰）：
--   1. 前端 submit_ai_plan 記下需求（含最多 5 個參考網址）
--   2. 前端呼叫 /api/ai-plan → 伺服器 ai_plan_claim 認領（檢查擁有者、模式、次數、全站上限）
--   3. 伺服器抓參考網址、交給 OpenAI 整理 → ai_plan_complete 建立一份私人行程
--      失敗 → ai_plan_fail 記下錯誤代碼，使用者可再試（每筆需求最多 3 次）
--
-- 資料原則：
--   * 價格、營業時間、官網、訂位連結只填「參考網址裡找得到」的，找不到留空（由 api/ai-plan.js 驗證後才送進來）
--   * 地圖連結用名稱＋目的地組成 Google 地圖搜尋網址，不是 AI 猜的
--   * 參考網址可能是私人文件或含姓名的訂單網址：刪除帳號時與「其他想法」一起清空
--
-- 功能開關 feature_flags 'ai_planner' 的 value：
--   mode               'waitlist' 只記錄需求（預設）；'generate' 真的產生行程（部署好 OPENAI_API_KEY 後再切換）
--   daily_limit        每人每天可送出幾筆需求（預設 3）
--   global_daily_limit 全站每天最多產生幾次（每次重試也算；預設 200），控制 OpenAI 費用上限

update public.feature_flags
   set value = coalesce(value, '{}'::jsonb) || jsonb_build_object('daily_limit', 3, 'global_daily_limit', 200)
 where key = 'ai_planner';

alter table public.ai_plan_requests
  add column urls         text[] not null default '{}',
  add column attempts     int not null default 0,
  add column started_at   timestamptz,
  add column generated_at timestamptz,
  add column error        text,
  add constraint ai_plan_requests_urls_max check (cardinality(urls) <= 5);

alter table public.ai_plan_requests drop constraint ai_plan_requests_status_check;
alter table public.ai_plan_requests add constraint ai_plan_requests_status_check
  check (status in ('pending', 'generating', 'generated', 'failed', 'cancelled'));

create index ai_plan_requests_started_idx on public.ai_plan_requests (started_at) where started_at is not null;

-- 刪除帳號時脫鉤：其他想法、參考網址一起清空
create or replace function public.ai_plan_detach() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.user_id is null and old.user_id is not null then
    new.notes := null;
    new.urls := '{}';
    new.detached_at := now();
  end if;
  return new;
end $$;

-- 功能開關的設定值
create or replace function public.ai_plan_setting(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value ->> p_key)::int from public.feature_flags where key = 'ai_planner'), p_default)
$$;
create or replace function public.ai_plan_mode() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when enabled then value ->> 'mode' end from public.feature_flags where key = 'ai_planner'), 'off')
$$;

-- 參考網址：只收 https、去空白與重複、最多 5 個、每個 2000 字內
create or replace function public.ai_url_clean(p text[]) returns text[]
language plpgsql immutable set search_path = '' as $$
declare v_out text[] := '{}'; x text; v text;
begin
  foreach x in array coalesce(p, '{}'::text[]) loop
    v := btrim(coalesce(x, ''));
    continue when v = '';
    if not (v ~* '^https://[^\s<>"]+$' and char_length(v) <= 2000) then raise exception 'invalid_url' using errcode = '22023'; end if;
    if not (v = any(v_out)) then v_out := v_out || v; end if;
  end loop;
  if cardinality(v_out) > 5 then raise exception 'too_many_urls' using errcode = '22023'; end if;
  return v_out;
end $$;

-- 送出需求：多了參考網址；每日上限改讀功能開關
drop function public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text);
create function public.submit_ai_plan(
  p_destination text, p_days int, p_must_visit text[] default '{}', p_must_eat text[] default '{}',
  p_notes text default null, p_start date default null, p_place uuid default null, p_lang text default 'zh',
  p_urls text[] default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_dest text := btrim(coalesce(p_destination, '')); v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
        v_urls text[];
begin
  perform public.require_full_account();
  if v_dest = '' or char_length(v_dest) > 80 then raise exception 'invalid_destination' using errcode = '22023'; end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'invalid_days' using errcode = '22023'; end if;
  if v_notes is not null and char_length(v_notes) > 500 then raise exception 'notes_too_long' using errcode = '22023'; end if;
  if cardinality(coalesce(p_must_visit, '{}')) > 20 or cardinality(coalesce(p_must_eat, '{}')) > 20 then
    raise exception 'too_many_items' using errcode = '22023';
  end if;
  v_urls := public.ai_url_clean(p_urls);
  if (select count(*) from public.ai_plan_requests where user_id = auth.uid() and created_at > now() - interval '1 day')
     >= public.ai_plan_setting('daily_limit', 3) then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.ai_plan_requests (user_id, place_id, destination, days, start_date, must_visit, must_eat, notes, lang, stats_ok, urls)
  values (auth.uid(),
          (select id from public.places where id = p_place and level = 'city'),
          v_dest, p_days, p_start,
          public.ai_list_clean(p_must_visit), public.ai_list_clean(p_must_eat), v_notes,
          case when p_lang = 'en' then 'en' else 'zh' end,
          public.stats_ok(auth.uid()), v_urls)
  returning id into v_id;
  perform public.emit('ai_plan_requested', null,
    jsonb_build_object('days', p_days, 'has_place', p_place is not null, 'urls', cardinality(v_urls)));
  return v_id;
end $$;

-- 認領：只有需求本人、模式為 generate、未超過次數與全站上限時才能開始產生
create or replace function public.ai_plan_claim(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.ai_plan_requests; v_place public.places;
begin
  perform public.require_full_account();
  if public.ai_plan_mode() <> 'generate' then raise exception 'ai_disabled' using errcode = '42501'; end if;
  select * into r from public.ai_plan_requests where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  if r.status = 'generated' then raise exception 'ai_already_generated' using errcode = '22023'; end if;
  if r.status = 'generating' and r.started_at > now() - interval '5 minutes' then raise exception 'ai_in_progress' using errcode = '55000'; end if;
  if r.status not in ('pending', 'failed', 'generating') then raise exception 'not_found' using errcode = '22023'; end if;
  if r.attempts >= 3 then raise exception 'ai_attempts_exceeded' using errcode = '54000'; end if;
  if (select count(*) from public.ai_plan_requests where started_at > now() - interval '1 day')
     >= public.ai_plan_setting('global_daily_limit', 200) then
    raise exception 'ai_busy' using errcode = '54000';
  end if;
  update public.ai_plan_requests set status = 'generating', attempts = attempts + 1, started_at = now(), error = null
   where id = p_id returning * into r;
  select * into v_place from public.places where id = r.place_id;
  return jsonb_build_object(
    'id', r.id, 'destination', r.destination, 'days', r.days, 'start_date', r.start_date,
    'must_visit', to_jsonb(r.must_visit), 'must_eat', to_jsonb(r.must_eat), 'notes', r.notes, 'urls', to_jsonb(r.urls),
    'lang', r.lang, 'attempt', r.attempts,
    'place', case when v_place.id is null then null
                  else jsonb_build_object('name_zh', v_place.name_zh, 'name_en', v_place.name_en, 'timezone', v_place.timezone) end);
end $$;

-- 失敗：記下錯誤代碼（只收固定幾種），使用者可再試
create or replace function public.ai_plan_fail(p_id uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_full_account();
  update public.ai_plan_requests
     set status = 'failed',
         error = case when p_code in ('ai_error', 'ai_timeout', 'ai_bad_output', 'ai_refused', 'ai_no_key') then p_code else 'ai_error' end
   where id = p_id and user_id = auth.uid() and status = 'generating';
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.emit('ai_plan_failed', null, jsonb_build_object('code', p_code));
end $$;

-- 完成：把整理好的行程寫成一份私人行程
-- p_plan = { title, days: [ { subtitle, items: [ {kind, title, start_time, end_time, desc, currency, cost_basis,
--            est_min_minor, est_max_minor, booking_url, site_url, map_url, hours:{open,close,closed}, mode, duration,
--            nights, sourced} ] } ] }
create or replace function public.ai_plan_complete(p_id uuid, p_plan jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.ai_plan_requests; v_trip uuid; v_start date; v_title text; v_days int; v_day uuid; v_last int;
  d record; it record; v_kind public.item_kind; v_extra jsonb; v_hours jsonb; v_cur text; v_min bigint; v_max bigint;
  v_n int := 0; v_sourced int := 0; v_end_day uuid; v_nights int; v_ix int;
  v_kinds text[] := array['place','food','activity','lodging','transport','note'];
  v_modes text[] := array['walk','train','bus','taxi','flight','boat'];
begin
  perform public.require_full_account();
  select * into r from public.ai_plan_requests where id = p_id and user_id = auth.uid() for update;
  if not found or r.status <> 'generating' then raise exception 'not_found' using errcode = '22023'; end if;
  if jsonb_typeof(p_plan -> 'days') <> 'array' then raise exception 'ai_bad_output' using errcode = '22023'; end if;
  v_days := r.days;
  v_start := coalesce(r.start_date, current_date + 30);   -- 沒填出發日：先放 30 天後，使用者在編輯器改出發日即可整體平移
  v_title := left(btrim(coalesce(nullif(btrim(p_plan ->> 'title'), ''), r.destination || ' ' || v_days || ' 日')), 80);

  v_trip := public.create_trip(v_title, r.place_id, r.destination, v_start, v_start + (v_days - 1), null);
  update public.trips set origin = 'ai' where id = v_trip;

  for d in select value, ordinality::int as ix from jsonb_array_elements(p_plan -> 'days') with ordinality loop
    exit when d.ix > v_days;
    select id into v_day from public.trip_days where trip_id = v_trip and day_index = d.ix;
    update public.trip_days set subtitle = nullif(left(btrim(coalesce(d.value ->> 'subtitle', '')), 40), '') where id = v_day;
    v_ix := 0;
    for it in select value from jsonb_array_elements(coalesce(d.value -> 'items', '[]')) loop
      continue when char_length(btrim(coalesce(it.value ->> 'title', ''))) < 1;
      exit when v_ix >= 20 or v_n >= 300;
      v_kind := (case when it.value ->> 'kind' = any(v_kinds) then it.value ->> 'kind' else 'place' end)::public.item_kind;
      v_cur := case when it.value ->> 'currency' ~ '^[A-Z]{3}$' then it.value ->> 'currency' end;
      v_min := case when (it.value ->> 'est_min_minor') ~ '^[0-9]{1,15}$' then (it.value ->> 'est_min_minor')::bigint end;
      v_max := case when (it.value ->> 'est_max_minor') ~ '^[0-9]{1,15}$' then (it.value ->> 'est_max_minor')::bigint end;
      if v_cur is null or v_kind = 'note' then v_min := null; v_max := null; end if;
      if v_min is not null and v_max is not null and v_max < v_min then v_max := null; end if;

      v_hours := '{}';
      if (it.value -> 'hours' ->> 'open') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v_hours := v_hours || jsonb_build_object('open', it.value -> 'hours' ->> 'open'); end if;
      if (it.value -> 'hours' ->> 'close') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v_hours := v_hours || jsonb_build_object('close', it.value -> 'hours' ->> 'close'); end if;
      if jsonb_typeof(it.value -> 'hours' -> 'closed') = 'array' then
        v_hours := v_hours || jsonb_build_object('closed', (select coalesce(jsonb_agg(distinct x::int order by x::int), '[]')
                     from jsonb_array_elements_text(it.value -> 'hours' -> 'closed') x where x ~ '^[0-6]$'));
        if v_hours -> 'closed' = '[]'::jsonb then v_hours := v_hours - 'closed'; end if;
      end if;

      v_extra := jsonb_strip_nulls(jsonb_build_object(
        'desc', nullif(left(btrim(coalesce(it.value ->> 'desc', '')), 1000), ''),
        'map_url', case when public.safe_url(it.value ->> 'map_url') then nullif(it.value ->> 'map_url', '') end,
        'site_url', case when public.safe_url(it.value ->> 'site_url') then nullif(it.value ->> 'site_url', '') end,
        'hours', case when v_hours <> '{}' and v_kind in ('place','food','activity','lodging') then v_hours end,
        'mode', case when v_kind = 'transport' and it.value ->> 'mode' = any(v_modes) then it.value ->> 'mode' end,
        'duration', case when v_kind = 'transport' and (it.value ->> 'duration') ~ '^[0-9]{1,4}$'
                         then least((it.value ->> 'duration')::int, 1440) end,
        'ai', true));

      v_end_day := null;
      v_nights := case when (it.value ->> 'nights') ~ '^[0-9]{1,2}$' then (it.value ->> 'nights')::int end;
      if v_kind = 'lodging' and v_nights > 1 then
        select id into v_end_day from public.trip_days where trip_id = v_trip and day_index = least(d.ix + v_nights - 1, v_days);
      end if;

      insert into public.trip_items (trip_id, day_id, end_day_id, kind, sort, title, start_time, end_time, currency, cost_basis,
                                     est_min_minor, est_max_minor, booking_url, extra, created_by, actor_type)
      values (v_trip, v_day, v_end_day, v_kind, v_ix, left(btrim(it.value ->> 'title'), 120),
              case when (it.value ->> 'start_time') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then (it.value ->> 'start_time')::time end,
              case when (it.value ->> 'end_time') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then (it.value ->> 'end_time')::time end,
              case when v_min is not null or v_max is not null then v_cur end,
              case when it.value ->> 'cost_basis' = 'group' then 'group' else 'per_person' end::public.cost_basis,
              v_min, v_max,
              case when v_kind not in ('transport','note') and public.safe_url(it.value ->> 'booking_url') then nullif(it.value ->> 'booking_url', '') end,
              v_extra, auth.uid(), 'ai');
      v_ix := v_ix + 1; v_n := v_n + 1;
      if coalesce((it.value ->> 'sourced')::boolean, false) then v_sourced := v_sourced + 1; end if;
    end loop;
  end loop;

  if v_n = 0 then raise exception 'ai_bad_output' using errcode = '22023'; end if;

  -- 主要幣別：用卡片裡最常出現的幣別
  update public.trips set base_currency = (select currency from public.trip_items where trip_id = v_trip and currency is not null
                                            group by currency order by count(*) desc, currency limit 1)
   where id = v_trip;

  update public.ai_plan_requests set status = 'generated', trip_id = v_trip, generated_at = now(), error = null where id = p_id;
  perform public.log_revision(v_trip, 'ai_generate', jsonb_build_object('request', p_id, 'items', v_n));
  perform public.emit('ai_plan_generated', v_trip, jsonb_build_object('days', v_days, 'items', v_n, 'sourced', v_sourced,
                                                                       'urls', cardinality(r.urls), 'attempt', r.attempts));
  return v_trip;
end $$;

revoke execute on function public.ai_plan_setting(text, int), public.ai_plan_mode(), public.ai_url_clean(text[]),
  public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text, text[]),
  public.ai_plan_claim(uuid), public.ai_plan_fail(uuid, text), public.ai_plan_complete(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text, text[]),
  public.ai_plan_claim(uuid), public.ai_plan_fail(uuid, text), public.ai_plan_complete(uuid, jsonb) to authenticated;
