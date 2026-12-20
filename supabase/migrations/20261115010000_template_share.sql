-- =====================================================================
-- Travel Studio · 起步模板的分享頁內容（v9）
--
-- 模板的分享頁要長得像一份完整的手帳：有封面、每天的照片、重要小紙條。
--   · seed_template 的規格多了 notes（重要小紙條）、subtitle（副標）、cover（封面）、卡片的 photo（照片）。
--   · 照片可以寫完整的 https 網址，或寫網站裡的相對路徑（例如 assets/templates/pus-tram.jpg）
--     再由 asset_base（正式網址）組成完整網址。沒有給 asset_base 時，相對路徑的照片先略過。
--   · 同一份模板重複執行 seed_template：不動行程內容，只更新封面與照片網址、補上還沒有的小紙條
--     （換網域、或從 v7／v8 升級時用）。
--   · use_template：套用模板時把小紙條一起帶到使用者的新行程（封面與副標不帶）。
-- =====================================================================

-- ---------- 小紙條的清理與上限（set_share_page 與 seed_template 共用同一套） ----------
create or replace function public.share_notes_clean(p_notes text[])
returns text[] language plpgsql immutable set search_path = '' as $$
declare v text[];
begin
  select coalesce(array_agg(btrim(u.n) order by u.ord), '{}') into v
    from unnest(coalesce(p_notes, '{}')) with ordinality as u(n, ord)
   where btrim(coalesce(u.n, '')) <> '';
  if coalesce(array_length(v, 1), 0) > 12 then raise exception 'too_many_notes' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v) n where char_length(n) > 60) then raise exception 'note_too_long' using errcode = '22023'; end if;
  return v;
end $$;

-- 行為與 v8 相同，只是改用共用的清理函式
create or replace function public.set_share_page(p_trip uuid, p_subtitle text, p_notes text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sub text := nullif(btrim(coalesce(p_subtitle, '')), '');
  v_notes text[];
begin
  perform public.require_member(p_trip, array['owner']::public.member_role[]);
  if v_sub is not null and char_length(v_sub) > 40 then raise exception 'invalid_subtitle' using errcode = '22023'; end if;
  v_notes := public.share_notes_clean(p_notes);

  update public.trips set share_subtitle = v_sub, share_notes = v_notes, updated_at = now() where id = p_trip;
  -- 事件只記「有沒有」與則數，不記內容
  perform public.emit('share_page_set', p_trip, jsonb_build_object(
    'has_subtitle', v_sub is not null, 'notes', coalesce(array_length(v_notes, 1), 0)));
  return jsonb_build_object('share_subtitle', v_sub, 'share_notes', to_jsonb(v_notes));
end $$;

-- ---------- 模板照片的網址 ----------
-- 完整的 https 網址照用；相對路徑接在 asset_base 後面；沒有 asset_base 就回傳 null（先略過這張照片）。
create or replace function public.template_asset_url(p_base text, p_path text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v_path text := nullif(btrim(coalesce(p_path, '')), '');
  v_base text := nullif(rtrim(btrim(coalesce(p_base, '')), '/'), '');
  v_url text;
begin
  if v_path is null then return null; end if;
  if v_path ~* '^[a-z][a-z0-9+.-]*:' then v_url := v_path;          -- 已經是完整網址
  elsif v_base is null then return null;
  else v_url := v_base || '/' || ltrim(v_path, '/');
  end if;
  if not public.safe_url(v_url) then raise exception 'invalid_url' using errcode = '22023'; end if;
  return v_url;
end $$;

-- ---------- 建立／更新模板 ----------
create or replace function public.seed_template(p_owner uuid, p_spec jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_trip uuid; v_place public.places; v_start date := (p_spec ->> 'start')::date;
  v_days int := jsonb_array_length(coalesce(p_spec -> 'days', '[]'));
  v_title text := left(btrim(coalesce(p_spec ->> 'title', '')), 80);
  v_base text := p_spec ->> 'asset_base';
  v_sub text := nullif(btrim(coalesce(p_spec ->> 'subtitle', '')), '');
  v_notes text[]; v_cover text; v_photo text; v_day uuid; d record; it record;
begin
  if not exists (select 1 from auth.users where id = p_owner) then raise exception 'owner_not_found' using errcode = '22023'; end if;
  if v_title = '' or v_start is null then raise exception 'invalid_spec' using errcode = '22023'; end if;
  if v_days < 1 or v_days > 30 then raise exception 'too_many_days' using errcode = '22023'; end if;
  if v_sub is not null and char_length(v_sub) > 40 then raise exception 'invalid_subtitle' using errcode = '22023'; end if;
  v_notes := public.share_notes_clean((select array_agg(x order by o)
               from jsonb_array_elements_text(coalesce(p_spec -> 'notes', '[]')) with ordinality as n(x, o)));
  v_cover := public.template_asset_url(v_base, p_spec ->> 'cover');

  select t.id into v_trip from public.trips t join public.trip_templates m on m.trip_id = t.id
   where t.owner_id = p_owner and t.title = v_title and t.deleted_at is null;

  if found then
    -- 已經建立過：行程內容不動（平台帳號可能已經在編輯器改過），只更新分享頁用的資料
    if v_cover is not null then
      update public.trips set cover_url = v_cover, updated_at = now() where id = v_trip and cover_url is distinct from v_cover;
    end if;
    for d in select value, ordinality from jsonb_array_elements(p_spec -> 'days') with ordinality loop
      for it in select value from jsonb_array_elements(coalesce(d.value -> 'items', '[]')) loop
        v_photo := public.template_asset_url(v_base, it.value ->> 'photo');
        if v_photo is not null then        -- 用「第幾天＋名稱」對回原本那張卡片；名稱被改過的就不動
          update public.trip_items i
             set extra = i.extra || jsonb_build_object('photo_url', v_photo), updated_at = now()
            from public.trip_days dd
           where dd.id = i.day_id and dd.trip_id = v_trip and dd.day_index = d.ordinality
             and i.trip_id = v_trip and i.deleted_at is null and i.title = left(btrim(it.value ->> 'title'), 120)
             and i.extra ->> 'photo_url' is distinct from v_photo;
        end if;
      end loop;
    end loop;
    if coalesce(array_length(v_notes, 1), 0) > 0
       and (select coalesce(array_length(share_notes, 1), 0) = 0 from public.trips where id = v_trip) then
      update public.trips set share_notes = v_notes, updated_at = now() where id = v_trip;
      -- 舊版把整趟的注意事項放成當天的「筆記」卡片。改放小紙條後，種子檔裡已經拿掉的那幾張一起收掉，分享頁才不會重複。
      -- 只動種子檔自己建立的筆記卡片（actor_type = 'system'）；平台帳號在編輯器新增的不受影響。
      update public.trip_items i set deleted_at = now()
        from public.trip_days dd
       where dd.id = i.day_id and i.trip_id = v_trip and i.deleted_at is null and i.kind = 'note' and i.actor_type = 'system'
         and not exists (select 1
               from jsonb_array_elements(p_spec -> 'days') with ordinality as sd(v, o),
                    jsonb_array_elements(coalesce(sd.v -> 'items', '[]')) as si(v)
              where sd.o = dd.day_index and left(btrim(si.v ->> 'title'), 120) = i.title);
    end if;
    return v_trip;
  end if;

  select * into v_place from public.places where slug = p_spec ->> 'place_slug';
  insert into public.trips (owner_id, title, destination_place_id, destination_text, start_date, end_date, timezone,
                            visibility, origin, published_at, cover_url, share_subtitle, share_notes)
  values (p_owner, v_title, v_place.id, left(coalesce(nullif(btrim(p_spec ->> 'dest'), ''), v_place.name_zh, v_title), 80),
          v_start, v_start + (v_days - 1), v_place.timezone, 'public', 'platform', now(), v_cover, v_sub, v_notes)
  returning id into v_trip;
  insert into public.collaborators (trip_id, user_id, role, nickname) values (v_trip, p_owner, 'owner', 'Travel Studio');
  insert into public.stamp_types (trip_id, label, ink, sort, is_default) values
    (v_trip, '必去', 'red', 1, true), (v_trip, '雨天備案', 'purple', 2, true);

  for d in select value, ordinality from jsonb_array_elements(p_spec -> 'days') with ordinality order by ordinality loop
    insert into public.trip_days (trip_id, day_index, date, subtitle)
    values (v_trip, d.ordinality, v_start + (d.ordinality::int - 1), nullif(btrim(d.value ->> 'subtitle'), ''))
    returning id into v_day;
    for it in select value, ordinality from jsonb_array_elements(coalesce(d.value -> 'items', '[]')) with ordinality order by ordinality loop
      v_photo := public.template_asset_url(v_base, it.value ->> 'photo');
      insert into public.trip_items (trip_id, day_id, kind, sort, title, start_time, is_fixed, booking_status, extra, created_by, actor_type)
      values (v_trip, v_day, coalesce(it.value ->> 'kind', 'place')::public.item_kind, it.ordinality::int - 1,
              left(btrim(it.value ->> 'title'), 120), nullif(it.value ->> 'start', '')::time,
              coalesce((it.value ->> 'fixed')::boolean, false), nullif(it.value ->> 'booking', '')::public.booking_status,
              case when v_photo is null then '{}'::jsonb else jsonb_build_object('photo_url', v_photo) end,
              p_owner, 'system');
    end loop;
  end loop;

  insert into public.trip_templates (trip_id, blurb_zh, blurb_en, sort)
  values (v_trip, p_spec ->> 'blurb_zh', p_spec ->> 'blurb_en', coalesce((p_spec ->> 'sort')::int, 0));
  return v_trip;
end $$;

-- ---------- 套用模板：小紙條一起帶過去 ----------
create or replace function public.use_template(p_trip uuid, p_start date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_src public.trips; v_new uuid; v_shift int;
begin
  perform public.require_full_account();
  if p_start is null then raise exception 'invalid_dates' using errcode = '22023'; end if;
  select t.* into v_src
    from public.trips t join public.trip_templates m on m.trip_id = t.id and m.enabled
   where t.id = p_trip and t.deleted_at is null and t.visibility = 'public' and t.held_at is null;
  if not found then raise exception 'template_not_found' using errcode = '22023'; end if;

  v_new := public.copy_trip(p_trip);           -- 權限、內容複製、來源紀錄（origin = 'copy'、copied_from）沿用既有邏輯
  v_shift := p_start - v_src.start_date;
  -- 模板的小紙條是平台寫的一般注意事項，帶過去當起點；封面與副標是那份模板自己的，不帶。
  update public.trips
     set start_date = start_date + v_shift, end_date = end_date + v_shift, share_notes = v_src.share_notes, updated_at = now()
   where id = v_new;
  update public.trip_days set date = date + v_shift where trip_id = v_new;

  perform public.emit('template_used', v_new, jsonb_build_object(
    'days', (v_src.end_date - v_src.start_date) + 1, 'start_month', extract(month from p_start)::int));
  return v_new;
end $$;

-- ---------- 權限 ----------
revoke execute on function public.share_notes_clean(text[]), public.template_asset_url(text, text),
  public.seed_template(uuid, jsonb), public.set_share_page(uuid, text, text[]), public.use_template(uuid, date)
  from public, anon, authenticated;
grant execute on function public.set_share_page(uuid, text, text[]) to authenticated;
grant execute on function public.use_template(uuid, date) to authenticated;
