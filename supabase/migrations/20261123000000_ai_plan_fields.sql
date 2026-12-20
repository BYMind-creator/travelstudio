-- AI 幫你排行程：產生的行程把編輯器的欄位填齊（v30）
--
-- v24 的 AI 只填：種類、名稱、時間、簡介、費用／營業時間／官網／訂位連結（有來源才留）、地圖連結、交通方式與分鐘、住宿晚數、當日小標。
-- 這一版把編輯器其餘的欄位也寫進去：
--   卡片：固定時間（is_fixed）、訂位狀態（booking_status：只會是待訂或不需預約，不會是已訂）、提醒日（remind_on）、
--         郵戳（必去、雨天備案）、照片與照片說明（extra.photo_url、photo_note）、AI 預估標記（extra.ai_est）
--   行程：人數（party_size，使用者在表單選的）、重要小紙條（share_notes）
-- 仍然不填、也填不了的：已付金額、訂位代碼、實際花費、去了沒（使用者自己的事實）；預算上限、封面、分享頁副標（使用者自己決定）。
--
-- 資料原則的調整（2026-11-23 決定）：
--   * 費用：參考網頁上找得到的照舊；找不到的保留 AI 的預估，卡片的 extra.ai_est = true，編輯器顯示「AI 預估」。
--           使用者改過金額後由前端拿掉這個標記。
--   * 照片：只用參考網頁自己宣告的主圖（og:image），由 api/ai-plan.js 挑出並驗證；圖片直接連對方網站，照片說明寫圖片來源。
--   * 營業時間、官網、訂位連結：不變，只留參考網頁上真的有的。
--
-- 照片可以用功能開關關掉，不必重新部署（例如律師還沒確認之前）：
--   update public.feature_flags set value = value || '{"photos": false}' where key = 'ai_planner';   -- 關
--   update public.feature_flags set value = value - 'photos' where key = 'ai_planner';              -- 恢復（預設開）
--
-- p_plan 新增的欄位都由 api/ai-plan.js（lib/ai-plan.js 的 sanitizePlan）整理過才送進來，這裡再檢查一次型別與範圍。

alter table public.ai_plan_requests
  add column party_size text check (party_size is null or party_size in ('1','2','3','4','5','6','7-9','10+'));

-- 送出需求：多了人數（放在最後、有預設值，舊的呼叫方式不受影響）
drop function public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text, text[]);
create function public.submit_ai_plan(
  p_destination text, p_days int, p_must_visit text[] default '{}', p_must_eat text[] default '{}',
  p_notes text default null, p_start date default null, p_place uuid default null, p_lang text default 'zh',
  p_urls text[] default '{}', p_party text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_dest text := btrim(coalesce(p_destination, '')); v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
        v_urls text[]; v_party text := nullif(btrim(coalesce(p_party, '')), '');
begin
  perform public.require_full_account();
  if v_dest = '' or char_length(v_dest) > 80 then raise exception 'invalid_destination' using errcode = '22023'; end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'invalid_days' using errcode = '22023'; end if;
  if v_notes is not null and char_length(v_notes) > 500 then raise exception 'notes_too_long' using errcode = '22023'; end if;
  if cardinality(coalesce(p_must_visit, '{}')) > 20 or cardinality(coalesce(p_must_eat, '{}')) > 20 then
    raise exception 'too_many_items' using errcode = '22023';
  end if;
  if v_party is not null and v_party not in ('1','2','3','4','5','6','7-9','10+') then raise exception 'invalid_party' using errcode = '22023'; end if;
  v_urls := public.ai_url_clean(p_urls);
  if (select count(*) from public.ai_plan_requests where user_id = auth.uid() and created_at > now() - interval '1 day')
     >= public.ai_plan_setting('daily_limit', 3) then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.ai_plan_requests (user_id, place_id, destination, days, start_date, must_visit, must_eat, notes, lang, stats_ok, urls, party_size)
  values (auth.uid(),
          (select id from public.places where id = p_place and level = 'city'),
          v_dest, p_days, p_start,
          public.ai_list_clean(p_must_visit), public.ai_list_clean(p_must_eat), v_notes,
          case when p_lang = 'en' then 'en' else 'zh' end,
          public.stats_ok(auth.uid()), v_urls, v_party)
  returning id into v_id;
  perform public.emit('ai_plan_requested', null,
    jsonb_build_object('days', p_days, 'has_place', p_place is not null, 'urls', cardinality(v_urls), 'has_party', v_party is not null));
  return v_id;
end $$;

-- 認領：回傳的需求內容多了人數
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
    'lang', r.lang, 'attempt', r.attempts, 'party_size', r.party_size,
    -- 照片開關：只有明確設成 false 才關
    'photos', coalesce((select (value -> 'photos') is distinct from 'false'::jsonb from public.feature_flags where key = 'ai_planner'), true),
    'place', case when v_place.id is null then null
                  else jsonb_build_object('name_zh', v_place.name_zh, 'name_en', v_place.name_en, 'timezone', v_place.timezone) end);
end $$;

-- 完成：把整理好的行程寫成一份私人行程
-- p_plan = { title, notes: [重要小紙條], days: [ { subtitle, items: [ {kind, title, start_time, end_time, is_fixed, desc,
--            currency, cost_basis, est_min_minor, est_max_minor, cost_est, booking_status, remind_days, booking_url, site_url, map_url,
--            hours:{open,close,closed}, photo_url, photo_note, stamps:['must','rain'], mode, duration, nights, sourced} ] } ] }
create or replace function public.ai_plan_complete(p_id uuid, p_plan jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.ai_plan_requests; v_trip uuid; v_start date; v_title text; v_days int; v_day uuid;
  d record; it record; v_kind public.item_kind; v_extra jsonb; v_hours jsonb; v_cur text; v_min bigint; v_max bigint;
  v_n int := 0; v_sourced int := 0; v_end_day uuid; v_nights int; v_ix int;
  v_item uuid; v_time_ok boolean; v_fixed boolean; v_book public.booking_status; v_remind date; v_photo text; v_est boolean;
  v_st_must uuid; v_st_rain uuid; v_notes text[];
  v_est_n int := 0; v_photos int := 0; v_todo int := 0; v_stamps int := 0;
  v_kinds text[] := array['place','food','activity','lodging','transport','note'];
  v_modes text[] := array['walk','train','bus','taxi','flight','boat'];
  v_rich text[] := array['place','food','activity','lodging'];      -- 編輯器裡有照片、營業時間、訂位欄位的種類
begin
  perform public.require_full_account();
  select * into r from public.ai_plan_requests where id = p_id and user_id = auth.uid() for update;
  if not found or r.status <> 'generating' then raise exception 'not_found' using errcode = '22023'; end if;
  if jsonb_typeof(p_plan -> 'days') <> 'array' then raise exception 'ai_bad_output' using errcode = '22023'; end if;
  v_days := r.days;
  v_start := coalesce(r.start_date, current_date + 30);   -- 沒填出發日：先放 30 天後，使用者在編輯器改出發日即可整體平移
  v_title := left(btrim(coalesce(nullif(btrim(p_plan ->> 'title'), ''), r.destination || ' ' || v_days || ' 日')), 80);

  v_trip := public.create_trip(v_title, r.place_id, r.destination, v_start, v_start + (v_days - 1), r.party_size);

  -- 重要小紙條：去空白、每則 60 字內、最多 12 則（與 set_share_page 的上限一致）
  select coalesce(array_agg(q.n order by q.o), '{}') into v_notes
    from (select left(btrim(t.x), 60) as n, t.o
            from jsonb_array_elements_text(case when jsonb_typeof(p_plan -> 'notes') = 'array' then p_plan -> 'notes' else '[]'::jsonb end)
                 with ordinality as t(x, o)
           where btrim(coalesce(t.x, '')) <> '' order by t.o limit 12) q;
  update public.trips set origin = 'ai', share_notes = v_notes where id = v_trip;

  -- create_trip 建好的兩枚預設郵戳
  select id into v_st_must from public.stamp_types where trip_id = v_trip and is_default and label = '必去';
  select id into v_st_rain from public.stamp_types where trip_id = v_trip and is_default and label = '雨天備案';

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
      -- 費用沒有來源、是 AI 預估的：標記起來，編輯器顯示「AI 預估」
      v_est := (v_min is not null or v_max is not null) and coalesce((it.value ->> 'cost_est') = 'true', false);

      v_hours := '{}';
      if (it.value -> 'hours' ->> 'open') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v_hours := v_hours || jsonb_build_object('open', it.value -> 'hours' ->> 'open'); end if;
      if (it.value -> 'hours' ->> 'close') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v_hours := v_hours || jsonb_build_object('close', it.value -> 'hours' ->> 'close'); end if;
      if jsonb_typeof(it.value -> 'hours' -> 'closed') = 'array' then
        v_hours := v_hours || jsonb_build_object('closed', (select coalesce(jsonb_agg(distinct x::int order by x::int), '[]')
                     from jsonb_array_elements_text(it.value -> 'hours' -> 'closed') x where x ~ '^[0-6]$'));
        if v_hours -> 'closed' = '[]'::jsonb then v_hours := v_hours - 'closed'; end if;
      end if;

      -- 固定時間要有開始時間；訂位狀態只收待訂與不需預約；提醒日＝出發日往前推，不早於今天
      v_time_ok := coalesce((it.value ->> 'start_time') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', false);
      v_fixed := v_kind <> 'note' and v_time_ok and coalesce((it.value ->> 'is_fixed') = 'true', false);
      v_book := case when v_kind::text = any(v_rich) and it.value ->> 'booking_status' in ('todo', 'none_needed')
                     then (it.value ->> 'booking_status')::public.booking_status end;
      v_remind := case when v_book = 'todo' and (it.value ->> 'remind_days') ~ '^[0-9]{1,3}$' and (it.value ->> 'remind_days')::int between 1 and 365
                       then greatest(v_start - (it.value ->> 'remind_days')::int, current_date) end;
      v_photo := case when v_kind::text = any(v_rich) and public.safe_url(it.value ->> 'photo_url') then nullif(it.value ->> 'photo_url', '') end;

      v_extra := jsonb_strip_nulls(jsonb_build_object(
        'desc', nullif(left(btrim(coalesce(it.value ->> 'desc', '')), 1000), ''),
        'map_url', case when public.safe_url(it.value ->> 'map_url') then nullif(it.value ->> 'map_url', '') end,
        'site_url', case when public.safe_url(it.value ->> 'site_url') then nullif(it.value ->> 'site_url', '') end,
        'photo_url', v_photo,
        'photo_note', case when v_photo is not null then nullif(left(btrim(coalesce(it.value ->> 'photo_note', '')), 40), '') end,
        'hours', case when v_hours <> '{}' and v_kind::text = any(v_rich) then v_hours end,
        'mode', case when v_kind = 'transport' and it.value ->> 'mode' = any(v_modes) then it.value ->> 'mode' end,
        'duration', case when v_kind = 'transport' and (it.value ->> 'duration') ~ '^[0-9]{1,4}$'
                         then least((it.value ->> 'duration')::int, 1440) end,
        'ai_est', case when v_est then true end,
        'ai', true));

      v_end_day := null;
      v_nights := case when (it.value ->> 'nights') ~ '^[0-9]{1,2}$' then (it.value ->> 'nights')::int end;
      if v_kind = 'lodging' and v_nights > 1 then
        select id into v_end_day from public.trip_days where trip_id = v_trip and day_index = least(d.ix + v_nights - 1, v_days);
      end if;

      insert into public.trip_items (trip_id, day_id, end_day_id, kind, sort, title, start_time, end_time, is_fixed, currency, cost_basis,
                                     est_min_minor, est_max_minor, booking_status, booking_url, remind_on, extra, created_by, actor_type)
      values (v_trip, v_day, v_end_day, v_kind, v_ix, left(btrim(it.value ->> 'title'), 120),
              case when v_time_ok then (it.value ->> 'start_time')::time end,
              case when (it.value ->> 'end_time') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then (it.value ->> 'end_time')::time end,
              v_fixed,
              case when v_min is not null or v_max is not null then v_cur end,
              case when it.value ->> 'cost_basis' = 'group' then 'group' else 'per_person' end::public.cost_basis,
              v_min, v_max, v_book,
              case when v_kind not in ('transport','note') and public.safe_url(it.value ->> 'booking_url') then nullif(it.value ->> 'booking_url', '') end,
              v_remind, v_extra, auth.uid(), 'ai')
      returning id into v_item;

      -- 郵戳：必去、雨天備案（只蓋在景點、餐飲、活動）
      if v_kind in ('place', 'food', 'activity') and jsonb_typeof(it.value -> 'stamps') = 'array' then
        if v_st_must is not null and (it.value -> 'stamps') ? 'must' then
          insert into public.item_stamps (item_id, stamp_type_id, stamped_by) values (v_item, v_st_must, auth.uid()); v_stamps := v_stamps + 1;
        end if;
        if v_st_rain is not null and (it.value -> 'stamps') ? 'rain' then
          insert into public.item_stamps (item_id, stamp_type_id, stamped_by) values (v_item, v_st_rain, auth.uid()); v_stamps := v_stamps + 1;
        end if;
      end if;

      v_ix := v_ix + 1; v_n := v_n + 1;
      if coalesce((it.value ->> 'sourced')::boolean, false) then v_sourced := v_sourced + 1; end if;
      if v_est then v_est_n := v_est_n + 1; end if;
      if v_photo is not null then v_photos := v_photos + 1; end if;
      if v_book = 'todo' then v_todo := v_todo + 1; end if;
    end loop;
  end loop;

  if v_n = 0 then raise exception 'ai_bad_output' using errcode = '22023'; end if;

  -- 主要幣別：用卡片裡最常出現的幣別
  update public.trips set base_currency = (select currency from public.trip_items where trip_id = v_trip and currency is not null
                                            group by currency order by count(*) desc, currency limit 1)
   where id = v_trip;

  update public.ai_plan_requests set status = 'generated', trip_id = v_trip, generated_at = now(), error = null where id = p_id;
  perform public.log_revision(v_trip, 'ai_generate', jsonb_build_object('request', p_id, 'items', v_n));
  -- 事件只記數量，不記內容
  perform public.emit('ai_plan_generated', v_trip, jsonb_build_object('days', v_days, 'items', v_n, 'sourced', v_sourced,
    'estimated', v_est_n, 'photos', v_photos, 'todo', v_todo, 'stamps', v_stamps, 'notes', cardinality(v_notes),
    'urls', cardinality(r.urls), 'attempt', r.attempts));
  return v_trip;
end $$;

revoke execute on function public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text, text[], text) from public, anon, authenticated;
grant execute on function public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text, text[], text) to authenticated;
