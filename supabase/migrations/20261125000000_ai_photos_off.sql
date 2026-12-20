-- v33（2026-11-23）：AI 排行程帶入的照片改成「預設關閉」
--
-- 背景：照片用的是使用者所給參考網頁宣告的主圖，圖片直接連對方網站。預審意見認為著作權上有風險、建議第一版關閉，
--       營運方決定先預設關閉，等執業律師確認後再決定要不要開。
--
-- 改了什麼：
--   1. 功能開關 ai_planner 的 value.photos：以前「沒設＝開」，現在「沒設＝關」，要明確設成 true 才會帶照片。
--   2. ai_plan_claim 回給伺服器的 photos 改讀 ai_photos_on()。
--   3. ai_plan_complete 多一道檢查：開關關著時，就算送進來的行程帶了照片也不收。
--   已經產生的行程不受影響（卡片上既有的照片不會被拿掉）。
--
-- 要開照片（律師確認後；不必重新部署）：
--   update public.feature_flags set value = value || '{"photos": true}' where key = 'ai_planner';
-- 再關掉：
--   update public.feature_flags set value = value || '{"photos": false}' where key = 'ai_planner';

create or replace function public.ai_photos_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value -> 'photos') = 'true'::jsonb from public.feature_flags where key = 'ai_planner'), false)
$$;
revoke execute on function public.ai_photos_on() from public, anon, authenticated;

create or replace function public.ai_plan_claim(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.ai_plan_requests; v_place public.places; v_ent boolean; v_free int; v_busy int;
begin
  perform public.require_full_account();
  if public.ai_plan_mode() <> 'generate' then raise exception 'ai_disabled' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_plan:' || auth.uid()::text, 0));
  select * into r from public.ai_plan_requests where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  if r.status = 'generated' then raise exception 'ai_already_generated' using errcode = '22023'; end if;
  if r.status = 'generating' and r.started_at > now() - interval '5 minutes' then raise exception 'ai_in_progress' using errcode = '55000'; end if;
  if r.status not in ('pending', 'failed', 'generating') then raise exception 'not_found' using errcode = '22023'; end if;
  if r.attempts >= 3 then raise exception 'ai_attempts_exceeded' using errcode = '54000'; end if;

  -- 免費試用：沒開通的人，成功產生過的份數達到額度就擋下（失敗的不算）；另一份還在產生中也先擋，免得超用
  v_ent := public.ai_entitled(auth.uid());
  if not v_ent then
    v_free := greatest(public.ai_plan_setting('free_trials', 1), 0);
    if public.ai_trials_used(auth.uid()) >= v_free then raise exception 'ai_trial_used' using errcode = '42501'; end if;
    select count(*) into v_busy from public.ai_plan_requests
     where user_id = auth.uid() and id <> p_id and status = 'generating' and started_at > now() - interval '5 minutes';
    if public.ai_trials_used(auth.uid()) + v_busy >= v_free then raise exception 'ai_in_progress' using errcode = '55000'; end if;
  end if;

  if (select count(*) from public.ai_plan_requests where started_at > now() - interval '1 day')
     >= public.ai_plan_setting('global_daily_limit', 200) then
    raise exception 'ai_busy' using errcode = '54000';
  end if;
  update public.ai_plan_requests set status = 'generating', attempts = attempts + 1, started_at = now(), error = null, free_trial = not v_ent
   where id = p_id returning * into r;
  select * into v_place from public.places where id = r.place_id;
  return jsonb_build_object(
    'id', r.id, 'destination', r.destination, 'days', r.days, 'start_date', r.start_date,
    'must_visit', to_jsonb(r.must_visit), 'must_eat', to_jsonb(r.must_eat), 'notes', r.notes, 'urls', to_jsonb(r.urls),
    'lang', r.lang, 'attempt', r.attempts, 'party_size', r.party_size, 'free_trial', r.free_trial,
    -- 照片開關：只有明確設成 false 才關
    'photos', public.ai_photos_on(),
    'place', case when v_place.id is null then null
                  else jsonb_build_object('name_zh', v_place.name_zh, 'name_en', v_place.name_en, 'timezone', v_place.timezone) end);
end $$;

create or replace function public.ai_plan_complete(p_id uuid, p_plan jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.ai_plan_requests; v_trip uuid; v_start date; v_title text; v_days int; v_day uuid;
  d record; it record; v_kind public.item_kind; v_extra jsonb; v_hours jsonb; v_cur text; v_min bigint; v_max bigint;
  v_n int := 0; v_sourced int := 0; v_end_day uuid; v_nights int; v_ix int;
  v_item uuid; v_time_ok boolean; v_fixed boolean; v_book public.booking_status; v_remind date; v_photo text; v_est boolean;
  v_st_must uuid; v_st_rain uuid; v_notes text[];
  v_est_n int := 0; v_photos int := 0; v_todo int := 0; v_stamps int := 0;
  v_photos_on boolean := public.ai_photos_on();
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
      v_photo := case when v_photos_on and v_kind::text = any(v_rich) and public.safe_url(it.value ->> 'photo_url') then nullif(it.value ->> 'photo_url', '') end;   -- v33：開關關著就不收照片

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
