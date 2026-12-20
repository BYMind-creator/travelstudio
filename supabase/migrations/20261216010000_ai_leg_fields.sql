-- v35（2026-12-16）：預估車程改寫在各站的卡片上，AI 不再產生交通卡
--
-- 背景：v34 讓 AI 在每兩站之間放一張交通卡。結果卡片數多四到八成，分享頁每天先列的 5 項被交通卡佔掉名額。
--       2026-12-16 決定：不要交通卡，在原本的卡片上加欄位。
--
-- 改了什麼（只改 ai_plan_complete，沒有新增資料表或欄位；車程放在 trip_items.extra）：
--   1. 景點、餐飲、活動、住宿卡的 extra 多三個鍵：
--        leg_min   從上一站過來要幾分鐘（1–1440）
--        leg_mode  怎麼過來（walk、train、bus、taxi、flight、boat；可以沒有）
--        leg_est   true＝這個分鐘數是 AI 預估的，編輯器標「AI 預估」；使用者改過或確認後拿掉
--      交通卡與筆記不收這三個鍵。使用者在編輯器手動填的車程走 update_item（extra 整包寫入），不經過這裡。
--   2. 伺服器（lib/ai-plan.js）不再送交通卡進來；函式仍然認得交通卡與 v34 的 dur_est，舊資料與手動流程不受影響。
--   3. 事件 ai_plan_generated 的 travel 改成「有車程分鐘數的卡片數」；travel_missing、travel_tight 的意思見 lib/ai-plan.js 的 travelCheck。
--   已經產生的行程不受影響（v34 產生過的交通卡照常顯示）。
--
-- 看車程品質（只算同意統計的事件時，加上 stats_ok）：
--   select count(*), sum((props->>'travel')::int), sum((props->>'travel_missing')::int), sum((props->>'travel_tight')::int)
--     from public.domain_events where name = 'ai_plan_generated' and props ? 'travel';

create or replace function public.ai_plan_complete(p_id uuid, p_plan jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.ai_plan_requests; v_trip uuid; v_start date; v_title text; v_days int; v_day uuid;
  d record; it record; v_kind public.item_kind; v_extra jsonb; v_hours jsonb; v_cur text; v_min bigint; v_max bigint;
  v_n int := 0; v_sourced int := 0; v_end_day uuid; v_nights int; v_ix int;
  v_item uuid; v_time_ok boolean; v_fixed boolean; v_book public.booking_status; v_remind date; v_photo text; v_est boolean;
  v_st_must uuid; v_st_rain uuid; v_notes text[];
  v_est_n int := 0; v_photos int := 0; v_todo int := 0; v_stamps int := 0;
  v_dur int; v_leg int; v_travel int := 0;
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

      -- 車程（v34）：交通卡的分鐘數 1–1440；AI 給的一律標成 AI 預估（dur_est），編輯器顯示「AI 預估」
      v_dur := case when v_kind = 'transport' and (it.value ->> 'duration') ~ '^[0-9]{1,4}$' and (it.value ->> 'duration')::int > 0
                    then least((it.value ->> 'duration')::int, 1440) end;

      -- 車程（v35）：寫在「站」自己身上（景點、餐飲、活動、住宿）＝從上一站過來要幾分鐘，1–1440；交通卡與筆記不收
      v_leg := case when v_kind::text = any(v_rich) and (it.value ->> 'leg_min') ~ '^[0-9]{1,4}$' and (it.value ->> 'leg_min')::int > 0
                    then least((it.value ->> 'leg_min')::int, 1440) end;

      v_extra := jsonb_strip_nulls(jsonb_build_object(
        'desc', nullif(left(btrim(coalesce(it.value ->> 'desc', '')), 1000), ''),
        'map_url', case when public.safe_url(it.value ->> 'map_url') then nullif(it.value ->> 'map_url', '') end,
        'site_url', case when public.safe_url(it.value ->> 'site_url') then nullif(it.value ->> 'site_url', '') end,
        'photo_url', v_photo,
        'photo_note', case when v_photo is not null then nullif(left(btrim(coalesce(it.value ->> 'photo_note', '')), 40), '') end,
        'hours', case when v_hours <> '{}' and v_kind::text = any(v_rich) then v_hours end,
        'mode', case when v_kind = 'transport' and it.value ->> 'mode' = any(v_modes) then it.value ->> 'mode' end,
        'duration', v_dur,
        'dur_est', case when v_dur is not null and coalesce((it.value ->> 'dur_est') = 'true', false) then true end,
        'leg_min', v_leg,
        'leg_mode', case when v_leg is not null and it.value ->> 'leg_mode' = any(v_modes) then it.value ->> 'leg_mode' end,
        'leg_est', case when v_leg is not null and coalesce((it.value ->> 'leg_est') = 'true', false) then true end,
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
      if v_dur is not null or v_leg is not null then v_travel := v_travel + 1; end if;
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
    'urls', cardinality(r.urls), 'attempt', r.attempts,
    -- 車程。travel＝有車程分鐘數的卡片（v35 起是各站自己的 leg_min）；missing／tight 由伺服器算好送來（不是當天第一站卻沒有車程／時間接不上），只收 0–999 的整數
    'travel', v_travel,
    'travel_missing', case when (p_plan -> 'check' ->> 'travel_missing') ~ '^[0-9]{1,3}$' then (p_plan -> 'check' ->> 'travel_missing')::int end,
    'travel_tight', case when (p_plan -> 'check' ->> 'travel_tight') ~ '^[0-9]{1,3}$' then (p_plan -> 'check' ->> 'travel_tight')::int end));
  return v_trip;
end $$;
