-- =====================================================================
-- Travel Studio · 起步模板（v7）
--
-- 給還不知道從哪開始的人：一份可以複製、選出發日期、再自己修改的現成行程。
--   · 模板本身是一份普通的公開行程，在 trip_templates 登錄後才會出現在首頁模板區。
--   · 模板不進探索區排名（public_trips 排除 origin = 'platform'）。
--   · 統計時用 trips.origin = 'platform' 排除模板本身；
--     使用者套用後的行程是 origin = 'copy'、copied_from = 模板，可以分開分析。
--   · 登錄、建立模板只能用 SQL（SQL Editor 或 service_role），前端沒有權限。
-- =====================================================================

create table public.trip_templates (
  trip_id    uuid primary key references public.trips(id) on delete cascade,
  blurb_zh   text check (blurb_zh is null or char_length(blurb_zh) <= 120),
  blurb_en   text check (blurb_en is null or char_length(blurb_en) <= 200),
  sort       int not null default 0,
  enabled    boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.trip_templates enable row level security;   -- 沒有讀取政策：前端只能走 template_trips()
revoke all on public.trip_templates from anon, authenticated;

-- ---------- 首頁模板區的清單（未登入也能看） ----------
create or replace function public.template_trips()
returns table (id uuid, title text, destination_text text, place_slug text, days int, blurb_zh text, blurb_en text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.destination_text, p.slug, (t.end_date - t.start_date + 1)::int, m.blurb_zh, m.blurb_en
  from public.trip_templates m
  join public.trips t on t.id = m.trip_id
  left join public.places p on p.id = t.destination_place_id
  where m.enabled and t.visibility = 'public' and t.deleted_at is null and t.held_at is null
  order by m.sort, t.title
  limit 12
$$;

-- ---------- 套用模板：複製成自己的行程，並把日期整份移到使用者選的出發日 ----------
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
  update public.trips
     set start_date = start_date + v_shift, end_date = end_date + v_shift, updated_at = now()
   where id = v_new;
  update public.trip_days set date = date + v_shift where trip_id = v_new;

  perform public.emit('template_used', v_new, jsonb_build_object(
    'days', (v_src.end_date - v_src.start_date) + 1, 'start_month', extract(month from p_start)::int));
  return v_new;
end $$;

-- ---------- 探索區不列模板（其餘與原本相同） ----------
create or replace function public.public_trips(p_sort text default 'likes', p_limit int default 12)
returns table (id uuid, title text, destination_text text, place_slug text, days int, likes bigint, likes_week bigint,
               liked_by_me boolean, author text, published_at timestamptz, est_per_person_minor bigint, currency text, cover_url text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.destination_text, p.slug, (t.end_date - t.start_date + 1)::int,
         (select count(*) from public.trip_likes l where l.trip_id = t.id),
         (select count(*) from public.trip_likes l where l.trip_id = t.id and l.created_at > now() - interval '7 days'),
         exists (select 1 from public.trip_likes l where l.trip_id = t.id and l.user_id = auth.uid()),
         (select c.nickname from public.collaborators c where c.trip_id = t.id and c.role = 'owner'),
         t.published_at,
         (select sum(coalesce(i.est_max_minor, i.est_min_minor))::bigint from public.trip_items i
           where i.trip_id = t.id and i.deleted_at is null and i.cost_basis = 'per_person'),
         t.base_currency, t.cover_url
  from public.trips t left join public.places p on p.id = t.destination_place_id
  where t.visibility = 'public' and t.deleted_at is null and t.held_at is null and not t.is_test
    and t.origin <> 'platform'
  order by case when p_sort = 'new' then extract(epoch from t.published_at) end desc nulls last,
           case when p_sort = 'week' then (select count(*) from public.trip_likes l where l.trip_id = t.id and l.created_at > now() - interval '7 days') end desc nulls last,
           (select count(*) from public.trip_likes l where l.trip_id = t.id) desc,
           t.published_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

-- ---------- 營運用：把一份現有行程登錄成模板（在編輯器裡排好之後執行） ----------
create or replace function public.register_template(p_trip uuid, p_blurb_zh text, p_blurb_en text default null, p_sort int default 0)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.trips where id = p_trip and deleted_at is null) then
    raise exception 'trip_not_found' using errcode = '22023';
  end if;
  update public.trips
     set origin = 'platform', visibility = 'public', published_at = coalesce(published_at, now()), updated_at = now()
   where id = p_trip;
  insert into public.trip_templates (trip_id, blurb_zh, blurb_en, sort)
  values (p_trip, p_blurb_zh, p_blurb_en, coalesce(p_sort, 0))
  on conflict (trip_id) do update
    set blurb_zh = excluded.blurb_zh, blurb_en = excluded.blurb_en, sort = excluded.sort, enabled = true;
end $$;

-- ---------- 營運用：從一份 JSON 建立模板（supabase/seed/templates.sql 使用） ----------
-- p_spec：{ "title", "place_slug", "dest", "start", "blurb_zh", "blurb_en", "sort",
--           "days": [ { "subtitle", "items": [ { "kind", "title", "booking", "start", "fixed" } ] } ] }
-- 同一個擁有者已有同名模板時不重複建立，直接回傳原本的行程 ID。
create or replace function public.seed_template(p_owner uuid, p_spec jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_trip uuid; v_place public.places; v_start date := (p_spec ->> 'start')::date;
  v_days int := jsonb_array_length(coalesce(p_spec -> 'days', '[]'));
  v_title text := left(btrim(coalesce(p_spec ->> 'title', '')), 80);
  v_day uuid; d record; it record;
begin
  if not exists (select 1 from auth.users where id = p_owner) then raise exception 'owner_not_found' using errcode = '22023'; end if;
  if v_title = '' or v_start is null then raise exception 'invalid_spec' using errcode = '22023'; end if;
  if v_days < 1 or v_days > 30 then raise exception 'too_many_days' using errcode = '22023'; end if;

  select t.id into v_trip from public.trips t join public.trip_templates m on m.trip_id = t.id
   where t.owner_id = p_owner and t.title = v_title and t.deleted_at is null;
  if found then return v_trip; end if;

  select * into v_place from public.places where slug = p_spec ->> 'place_slug';
  insert into public.trips (owner_id, title, destination_place_id, destination_text, start_date, end_date, timezone,
                            visibility, origin, published_at)
  values (p_owner, v_title, v_place.id, left(coalesce(nullif(btrim(p_spec ->> 'dest'), ''), v_place.name_zh, v_title), 80),
          v_start, v_start + (v_days - 1), v_place.timezone, 'public', 'platform', now())
  returning id into v_trip;
  insert into public.collaborators (trip_id, user_id, role, nickname) values (v_trip, p_owner, 'owner', 'Travel Studio');
  insert into public.stamp_types (trip_id, label, ink, sort, is_default) values
    (v_trip, '必去', 'red', 1, true), (v_trip, '雨天備案', 'purple', 2, true);

  for d in select value, ordinality from jsonb_array_elements(p_spec -> 'days') with ordinality order by ordinality loop
    insert into public.trip_days (trip_id, day_index, date, subtitle)
    values (v_trip, d.ordinality, v_start + (d.ordinality::int - 1), nullif(btrim(d.value ->> 'subtitle'), ''))
    returning id into v_day;
    for it in select value, ordinality from jsonb_array_elements(coalesce(d.value -> 'items', '[]')) with ordinality order by ordinality loop
      insert into public.trip_items (trip_id, day_id, kind, sort, title, start_time, is_fixed, booking_status, created_by, actor_type)
      values (v_trip, v_day, coalesce(it.value ->> 'kind', 'place')::public.item_kind, it.ordinality::int - 1,
              left(btrim(it.value ->> 'title'), 120), nullif(it.value ->> 'start', '')::time,
              coalesce((it.value ->> 'fixed')::boolean, false), nullif(it.value ->> 'booking', '')::public.booking_status,
              p_owner, 'system');
    end loop;
  end loop;

  insert into public.trip_templates (trip_id, blurb_zh, blurb_en, sort)
  values (v_trip, p_spec ->> 'blurb_zh', p_spec ->> 'blurb_en', coalesce((p_spec ->> 'sort')::int, 0));
  return v_trip;
end $$;

-- ---------- 權限 ----------
revoke execute on function public.template_trips(), public.use_template(uuid, date),
  public.register_template(uuid, text, text, int), public.seed_template(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.template_trips() to anon, authenticated;
grant execute on function public.use_template(uuid, date) to authenticated;
