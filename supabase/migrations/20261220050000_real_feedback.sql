-- Restored from 20261220_TravelStudio_v36_異動檔.zip:
-- 20261220000000_real_feedback.sql. Renumbered because preview_privacy
-- already occupies that migration version on this branch.
-- PRD V1.3 FR-41, FR-45; V1.1 6.1.
alter table public.trip_items
  add column if not exists visited_at timestamptz,
  add column if not exists visit_by uuid references auth.users(id) on delete set null,
  add column if not exists stay_min int check (stay_min between 1 and 1440),
  add column if not exists queue_min int check (queue_min between 0 and 600);
alter table public.trips
  add column if not exists test_reason text check (test_reason is null or char_length(test_reason) <= 120);

-- Legacy visits have approximate times, not verified arrival times.
update public.trip_items set visited_at = updated_at
 where visit_status = 'went' and visited_at is null;

create or replace function public.item_json(i public.trip_items, p_member boolean) returns jsonb
language sql stable set search_path = '' as $$
  select case when p_member then to_jsonb(i) - 'visit_by'
              else to_jsonb(i) - 'booking_code' - 'paid_minor' - 'paid_by' - 'actual_minor' - 'remind_on' - 'created_by'
                               - 'visited_at' - 'visit_by' - 'stay_min' - 'queue_min' end
$$;
revoke execute on function public.item_json(public.trip_items, boolean) from public, anon, authenticated;

create or replace function public.set_visit(p_item uuid, p_status public.visit_status, p_actual_minor bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_it public.trip_items; v_start date;
begin
  select * into v_it from public.trip_items where id = p_item and deleted_at is null for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.require_member(v_it.trip_id, array['owner','editor']::public.member_role[]);
  select start_date into v_start from public.trips where id = v_it.trip_id;
  if current_date < v_start - 1 then raise exception 'trip_not_started' using errcode = '22023'; end if;
  if p_actual_minor is not null and p_actual_minor < 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  update public.trip_items set
      visit_status = p_status,
      actual_minor = coalesce(p_actual_minor, actual_minor),
      visited_at = case when p_status = 'went' then coalesce(case when visit_status = 'went' then visited_at end, now()) end,
      visit_by = case when p_status = 'went' then coalesce(case when visit_status = 'went' then visit_by end, auth.uid()) end,
      stay_min = case when p_status = 'went' then stay_min end,
      queue_min = case when p_status = 'went' then queue_min end,
      updated_at = now()
   where id = p_item returning * into v_it;
  perform public.touch_trip(v_it.trip_id);
  perform public.emit('item_visited', v_it.trip_id, jsonb_build_object('status', p_status, 'kind', v_it.kind, 'has_actual', p_actual_minor is not null));
  return to_jsonb(v_it) - 'visit_by';
end $$;
revoke execute on function public.set_visit(uuid,public.visit_status,bigint) from public, anon;
grant execute on function public.set_visit(uuid,public.visit_status,bigint) to authenticated;

create or replace function public.set_experience(p_item uuid, p_stay_min int default null, p_queue_min int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_it public.trip_items;
begin
  select * into v_it from public.trip_items where id = p_item and deleted_at is null for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.require_member(v_it.trip_id, array['owner','editor']::public.member_role[]);
  if v_it.kind = 'note' then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if v_it.visit_status <> 'went' then raise exception 'not_visited' using errcode = '22023'; end if;
  if p_stay_min is not null and (p_stay_min < 1 or p_stay_min > 1440) then raise exception 'invalid_minutes' using errcode = '22023'; end if;
  if p_queue_min is not null and (p_queue_min < 0 or p_queue_min > 600) then raise exception 'invalid_minutes' using errcode = '22023'; end if;
  update public.trip_items set stay_min = p_stay_min, queue_min = p_queue_min, updated_at = now()
   where id = p_item returning * into v_it;
  perform public.touch_trip(v_it.trip_id);
  perform public.emit('item_experience', v_it.trip_id, jsonb_build_object('kind', v_it.kind,
    'has_stay', p_stay_min is not null, 'has_queue', p_queue_min is not null));
  return to_jsonb(v_it) - 'visit_by';
end $$;
revoke execute on function public.set_experience(uuid, int, int) from public, anon;
grant execute on function public.set_experience(uuid, int, int) to authenticated;

create or replace function public.place_key(p text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select nullif(lower(regexp_replace(
           regexp_replace(normalize(coalesce(p, ''), NFKC), '[(\[【「『][^)\]】」』]*[)\]】」』]', '', 'g'),
           '[[:space:][:punct:]、，。・·．～〜！？：；…－—―]+', '', 'g')), '')
$$;
grant execute on function public.place_key(text) to anon, authenticated;

create or replace function public.set_trip_test(p_trip uuid, p_test boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.trips set is_test = p_test, test_reason = case when p_test then p_reason end where id = p_trip;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  insert into public.audit_events (admin_id, action, target, reason)
  values (auth.uid(), case when p_test then 'trip_marked_test' else 'trip_unmarked_test' end, 'trip:' || p_trip, p_reason);
end $$;
revoke execute on function public.set_trip_test(uuid, boolean, text) from public, anon, authenticated;

create or replace view public.stats_visits with (security_barrier) as
with platform_owner as (
  select distinct t.owner_id from public.trip_templates m join public.trips t on t.id = m.trip_id
)
select
  i.id as item_id, i.trip_id, i.kind,
  coalesce(p.slug, public.place_key(t.destination_text)) as dest_key,
  coalesce(p.name_zh, t.destination_text) as dest_name,
  public.place_key(i.title) as place_key, i.title,
  t.party_size, t.origin, t.start_date, t.end_date,
  i.visit_status, i.start_time, i.end_time,
  coalesce(i.est_max_minor, i.est_min_minor) as est_minor, i.cost_basis, i.actual_minor, i.currency,
  i.stay_min, i.queue_min, i.visited_at,
  extract(hour from i.visited_at at time zone coalesce(t.timezone, p.timezone, 'Asia/Taipei'))::int as visited_hour,
  case
    when t.deleted_at is not null or i.deleted_at is not null then 'deleted'
    when t.is_test then 'test'
    when t.origin = 'platform' or exists (select 1 from public.trip_templates m where m.trip_id = t.id) then 'template'
    when t.owner_id in (select owner_id from platform_owner) then 'platform_account'
    when not public.stats_ok(coalesce(i.visit_by, t.owner_id)) then 'no_stats_consent'
    when i.kind = 'note' then 'note'
  end as excluded,
  array_remove(array[
    case when i.actual_minor > 0 and coalesce(i.est_max_minor, i.est_min_minor) > 0
          and (i.actual_minor > 10 * coalesce(i.est_max_minor, i.est_min_minor)
               or i.actual_minor * 10 < coalesce(i.est_min_minor, i.est_max_minor)) then 'actual_outlier' end,
    case when i.actual_minor = 0 then 'actual_zero' end,
    case when i.stay_min > 720 then 'stay_long' end,
    case when i.queue_min > 240 then 'queue_long' end,
    case when i.stay_min is not null and i.queue_min > i.stay_min * 3 then 'queue_vs_stay' end,
    case when i.visited_at::date > t.end_date + 7 then 'logged_late' end,
    case when i.visit_status = 'went' and i.visited_at is null then 'no_visit_time' end
  ], null) as flags
from public.trip_items i
join public.trips t on t.id = i.trip_id
left join public.places p on p.id = t.destination_place_id;
revoke all on public.stats_visits from public, anon, authenticated;
create or replace view public.stats_visits_usable with (security_barrier) as
  select * from public.stats_visits where excluded is null and cardinality(flags) = 0;
revoke all on public.stats_visits_usable from public, anon, authenticated;

create or replace function public.report_data_quality()
returns table (category text, reason text, items bigint, trips bigint)
language sql stable set search_path = '' as $$
  select 'excluded', excluded, count(*), count(distinct trip_id) from public.stats_visits where excluded is not null group by excluded
  union all
  select 'flag', f, count(*), count(distinct trip_id) from public.stats_visits, unnest(flags) f where excluded is null group by f
  union all
  select 'usable', 'all', count(*), count(distinct trip_id) from public.stats_visits_usable
  order by 1, 3 desc
$$;

create or replace function public.report_plan_vs_actual(p_since date default null)
returns table (dest_name text, trips bigint, planned bigint, marked bigint, went bigint, skipped bigint,
               mark_rate numeric, went_rate numeric, cost_pairs bigint, median_actual_vs_est numeric)
language sql stable set search_path = '' as $$
  select dest_name, count(distinct trip_id), count(*),
         count(*) filter (where visit_status <> 'unknown'),
         count(*) filter (where visit_status = 'went'),
         count(*) filter (where visit_status = 'skipped'),
         round(count(*) filter (where visit_status <> 'unknown')::numeric / nullif(count(*), 0), 3),
         round(count(*) filter (where visit_status = 'went')::numeric / nullif(count(*) filter (where visit_status <> 'unknown'), 0), 3),
         count(*) filter (where actual_minor > 0 and est_minor > 0),
         round((percentile_cont(0.5) within group (order by actual_minor::numeric / est_minor)
                filter (where actual_minor > 0 and est_minor > 0))::numeric, 2)
  from public.stats_visits_usable
  where p_since is null or start_date >= p_since
  group by dest_name
  order by 2 desc
$$;

create or replace function public.report_places(p_min_trips int default 3, p_dest text default null)
returns table (dest_name text, place_key text, sample_title text, trips bigint, went bigint, skip_rate numeric,
               median_stay_min numeric, median_queue_min numeric, stay_n bigint, queue_n bigint, top_hour int)
language sql stable set search_path = '' as $$
  select dest_name, place_key, min(title), count(distinct trip_id),
         count(*) filter (where visit_status = 'went'),
         round(count(*) filter (where visit_status = 'skipped')::numeric / nullif(count(*) filter (where visit_status <> 'unknown'), 0), 3),
         percentile_cont(0.5) within group (order by stay_min) filter (where stay_min is not null)::numeric,
         percentile_cont(0.5) within group (order by queue_min) filter (where queue_min is not null)::numeric,
         count(stay_min), count(queue_min),
         mode() within group (order by visited_hour) filter (where visited_hour is not null)
  from public.stats_visits_usable
  where place_key is not null and kind <> 'transport'
    and (p_dest is null or dest_name = p_dest or dest_key = p_dest)
  group by dest_name, place_key
  having count(distinct trip_id) >= greatest(p_min_trips, 3)
  order by 4 desc, 5 desc
$$;

create or replace function public.report_visit_hours(p_dest text default null)
returns table (dest_name text, kind public.item_kind, visited_hour int, visits bigint)
language sql stable set search_path = '' as $$
  select dest_name, kind, visited_hour, count(*)
  from public.stats_visits_usable
  where visit_status = 'went' and visited_hour is not null
    and (p_dest is null or dest_name = p_dest or dest_key = p_dest)
  group by 1, 2, 3
  having count(distinct trip_id) >= 3
  order by 1, 2, 3
$$;
revoke execute on function public.report_data_quality(), public.report_plan_vs_actual(date),
  public.report_places(int, text), public.report_visit_hours(text) from public, anon, authenticated;
