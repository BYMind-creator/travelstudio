
-- Keep the identity of the person who marked a visit internal to statistics.
-- This migration preserves the existing row-level membership rules.
do $$
declare cols text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum) into cols
    from pg_attribute where attrelid='public.trip_items'::regclass and attnum>0 and not attisdropped and attname<>'visit_by';
  revoke select on public.trip_items from public, anon, authenticated;
  revoke select (visit_by) on public.trip_items from public, anon, authenticated;
  execute format('grant select (%s) on public.trip_items to anon, authenticated',cols);
  -- Logical replication also omits the internal identity; retain all other columns.
  if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='trip_items') then
    alter publication supabase_realtime drop table public.trip_items;
    execute format('alter publication supabase_realtime add table public.trip_items (%s)',cols);
  end if;
end $$;

create or replace function public.update_item(p_item uuid, p_patch jsonb, p_base jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_old public.trip_items; v_new public.trip_items; v_apply jsonb := '{}'; v_conf jsonb := '[]';
  v_fv jsonb; k text; v_cur int; v_base int;
  allowed text[] := array['title','kind','start_time','end_time','is_fixed','currency','cost_basis','est_min_minor','est_max_minor',
                          'paid_minor','booking_status','booking_url','booking_code','remind_on','extra','end_day_id','place_id'];
begin
  select * into v_old from public.trip_items where id = p_item and deleted_at is null for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.require_member(v_old.trip_id, array['owner','editor']::public.member_role[]);
  v_fv := v_old.field_versions;
  for k in select jsonb_object_keys(coalesce(p_patch, '{}')) loop
    if not (k = any(allowed)) then raise exception 'field_not_allowed' using errcode = '22023'; end if;
    v_cur := coalesce((v_fv ->> k)::int, 0);
    v_base := (p_base ->> k)::int;
    if v_base is not null and v_cur > v_base then
      v_conf := v_conf || to_jsonb(k);
    else
      v_apply := v_apply || jsonb_build_object(k, p_patch -> k);
      v_fv := v_fv || jsonb_build_object(k, v_cur + 1);
    end if;
  end loop;

  v_new := jsonb_populate_record(v_old, v_apply);
  if char_length(btrim(coalesce(v_new.title, ''))) not between 1 and 120 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if not (public.safe_url(v_new.booking_url) and public.safe_url(v_new.extra ->> 'map_url')
          and public.safe_url(v_new.extra ->> 'site_url') and public.safe_url(v_new.extra ->> 'photo_url')) then
    raise exception 'invalid_url' using errcode = '22023';
  end if;
  if coalesce(v_new.est_min_minor, 0) < 0 or coalesce(v_new.est_max_minor, 0) < 0 or coalesce(v_new.paid_minor, 0) < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_new.currency is not null and v_new.currency !~ '^[A-Z]{3}$' then raise exception 'invalid_currency' using errcode = '22023'; end if;
  if v_new.end_day_id is not null and not exists (select 1 from public.trip_days where id = v_new.end_day_id and trip_id = v_old.trip_id) then
    raise exception 'invalid_day' using errcode = '22023';
  end if;
  if pg_column_size(v_new.extra) > 8192 then raise exception 'extra_too_large' using errcode = '22023'; end if;

  update public.trip_items set
    title = btrim(v_new.title), kind = v_new.kind, start_time = v_new.start_time, end_time = v_new.end_time, is_fixed = v_new.is_fixed,
    currency = v_new.currency, cost_basis = v_new.cost_basis, est_min_minor = v_new.est_min_minor, est_max_minor = v_new.est_max_minor,
    paid_minor = v_new.paid_minor, booking_status = v_new.booking_status, booking_url = nullif(v_new.booking_url, ''),
    booking_code = nullif(v_new.booking_code, ''), remind_on = v_new.remind_on, extra = coalesce(v_new.extra, '{}'),
    end_day_id = v_new.end_day_id, place_id = v_new.place_id, field_versions = v_fv, updated_at = now()
  where id = p_item returning * into v_new;

  if v_apply ?| array['start_time','end_time'] then perform public.emit('item_time_set', v_old.trip_id, jsonb_build_object('kind', v_new.kind)); end if;
  if v_apply ?| array['est_min_minor','est_max_minor'] then perform public.emit('item_cost_set', v_old.trip_id, jsonb_build_object('kind', v_new.kind, 'currency', v_new.currency)); end if;
  if v_apply <> '{}' then
    perform public.touch_trip(v_old.trip_id);
    perform public.log_revision(v_old.trip_id, 'update_item', jsonb_build_object('item', p_item, 'fields', (select jsonb_agg(x) from jsonb_object_keys(v_apply) x)));
  end if;
  return jsonb_build_object('item', public.item_json(v_new,true), 'conflicts', v_conf);
end $$;

create or replace function public.add_item(p_trip uuid, p_day uuid, p_kind public.item_kind, p_title text, p_after uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_sort int; v_item public.trip_items; v_cur text;
begin
  perform public.require_member(p_trip, array['owner','editor']::public.member_role[]);
  if not exists (select 1 from public.trip_days where id = p_day and trip_id = p_trip) then raise exception 'invalid_day' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if (select count(*) from public.trip_items where trip_id = p_trip and deleted_at is null) >= 500 then raise exception 'too_many_items' using errcode = '22023'; end if;
  if p_after is not null then
    select sort + 1 into v_sort from public.trip_items where id = p_after and day_id = p_day and deleted_at is null;
  end if;
  if v_sort is null then
    select coalesce(max(sort), -1) + 1 into v_sort from public.trip_items where day_id = p_day and deleted_at is null;
  else
    update public.trip_items set sort = sort + 1 where day_id = p_day and sort >= v_sort;
  end if;
  select base_currency into v_cur from public.trips where id = p_trip;
  insert into public.trip_items (trip_id, day_id, kind, sort, title, currency, created_by, actor_type)
  values (p_trip, p_day, p_kind, v_sort, btrim(p_title), v_cur, auth.uid(), 'user')
  returning * into v_item;
  perform public.touch_trip(p_trip);
  perform public.log_revision(p_trip, 'add_item', jsonb_build_object('item', v_item.id));
  perform public.emit('item_added', p_trip, jsonb_build_object('kind', p_kind));
  return public.item_json(v_item,true);
end $$;

create or replace function public.duplicate_item(p_item uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_it public.trip_items; v_new public.trip_items;
begin
  select * into v_it from public.trip_items where id = p_item and deleted_at is null;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.require_member(v_it.trip_id, array['owner','editor']::public.member_role[]);
  update public.trip_items set sort = sort + 1 where day_id = v_it.day_id and sort > v_it.sort and deleted_at is null;
  insert into public.trip_items (trip_id, day_id, end_day_id, kind, sort, title, place_id, start_time, end_time, is_fixed, currency, cost_basis,
                                 est_min_minor, est_max_minor, booking_status, booking_url, extra, created_by, actor_type)
  values (v_it.trip_id, v_it.day_id, v_it.end_day_id, v_it.kind, v_it.sort + 1, v_it.title, v_it.place_id, v_it.start_time, v_it.end_time,
          v_it.is_fixed, v_it.currency, v_it.cost_basis, v_it.est_min_minor, v_it.est_max_minor,
          case when v_it.booking_status = 'booked' then 'todo'::public.booking_status else v_it.booking_status end,
          v_it.booking_url, v_it.extra, auth.uid(), 'user')
  returning * into v_new;
  perform public.touch_trip(v_it.trip_id);
  perform public.emit('item_added', v_it.trip_id, jsonb_build_object('kind', v_it.kind, 'duplicate', true));
  return public.item_json(v_new,true);
end $$;

create or replace function public.get_trip(p_trip uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role public.member_role := public.trip_role(p_trip); v_trip public.trips; v_member boolean;
begin
  select * into v_trip from public.trips where id = p_trip and deleted_at is null;
  if not found or (v_role is null and (v_trip.visibility = 'private' or v_trip.held_at is not null)) then   -- link：知道網址的人可唯讀；public：另外出現在探索區
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_member := v_role is not null;
  return jsonb_build_object(
    'role', v_role,
    'me', auth.uid(),
    'is_anonymous', public.is_anon(),
    'trip', to_jsonb(v_trip) - 'owner_id' - 'is_test' - 'test_reason',
    'place', (select jsonb_build_object('slug', p.slug, 'name_zh', p.name_zh, 'name_en', p.name_en, 'timezone', p.timezone)
              from public.places p where p.id = v_trip.destination_place_id),
    'days', (select coalesce(jsonb_agg(to_jsonb(d) order by d.day_index), '[]') from public.trip_days d where d.trip_id = p_trip),
    'items', (select coalesce(jsonb_agg(public.item_json(i, v_member) order by i.sort), '[]')
              from public.trip_items i where i.trip_id = p_trip and i.deleted_at is null),
    'memos', case when v_member then (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'item_id', m.item_id, 'body', m.body,
                    'created_at', m.created_at, 'author', c.nickname, 'mine', m.author_id = auth.uid()) order by m.created_at), '[]')
                    from public.item_memos m join public.trip_items i on i.id = m.item_id and i.trip_id = p_trip and i.deleted_at is null
                    left join public.collaborators c on c.trip_id = p_trip and c.user_id = m.author_id) else '[]'::jsonb end,
    'stamp_types', (select coalesce(jsonb_agg(to_jsonb(s) order by s.sort, s.label), '[]') from public.stamp_types s where s.trip_id = p_trip),
    'item_stamps', (select coalesce(jsonb_agg(jsonb_build_object('item_id', x.item_id, 'stamp_type_id', x.stamp_type_id, 'stamped_at', x.stamped_at)), '[]')
                    from public.item_stamps x join public.trip_items i on i.id = x.item_id and i.trip_id = p_trip and i.deleted_at is null),
    'members', case when v_member then (select coalesce(jsonb_agg(jsonb_build_object('user_id', c.user_id, 'nickname', c.nickname, 'role', c.role,
                    'is_me', c.user_id = auth.uid(), 'via_link', c.via_link is not null) order by c.joined_at), '[]')
                    from public.collaborators c where c.trip_id = p_trip)
               else (select coalesce(jsonb_agg(jsonb_build_object('nickname', c.nickname, 'role', c.role)), '[]')
                     from public.collaborators c where c.trip_id = p_trip and c.role = 'owner') end
  );
end $$;

create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = auth.uid()),
    'consents', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.created_at), '[]') from public.privacy_consents c where c.user_id = auth.uid()),
    'trips', (select coalesce(jsonb_agg(jsonb_build_object(
                'trip', to_jsonb(t) - 'test_reason',
                'days', (select coalesce(jsonb_agg(to_jsonb(d) order by d.day_index), '[]') from public.trip_days d where d.trip_id = t.id),
                'items', (select coalesce(jsonb_agg(public.item_json(i,true) order by i.sort), '[]') from public.trip_items i where i.trip_id = t.id and i.deleted_at is null))), '[]')
              from public.trips t where t.owner_id = auth.uid() and t.deleted_at is null),
    'ai_plan_requests', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' order by r.created_at), '[]')
              from public.ai_plan_requests r where r.user_id = auth.uid()),
    'entitlements', (select coalesce(jsonb_agg(jsonb_build_object('feature', e.feature, 'valid_until', e.valid_until) order by e.feature), '[]')
              from public.entitlements e where e.user_id = auth.uid()),
    'notifications', coalesce((select n.channels from public.notification_prefs n where n.user_id = auth.uid()), '{}'::jsonb),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object(
                'trip_id', e.trip_id, 'title', e.title, 'amount_minor', e.amount_minor, 'currency', e.currency, 'paid_on', e.paid_on,
                'settle_minor', e.settle_minor, 'note', e.note,
                'paid_by_me', pp.user_id is not distinct from auth.uid(), 'recorded_by_me', e.created_by is not distinct from auth.uid(),
                'my_share_minor', (select s.share_minor from public.expense_shares s join public.trip_participants sp on sp.id = s.participant_id
                                    where s.expense_id = e.id and sp.user_id = auth.uid())) order by e.paid_on, e.created_at), '[]')
              from public.expenses e join public.trip_participants pp on pp.id = e.paid_by
             where e.deleted_at is null
               and (e.created_by = auth.uid() or pp.user_id = auth.uid()
                    or exists (select 1 from public.expense_shares s join public.trip_participants sp on sp.id = s.participant_id
                                where s.expense_id = e.id and sp.user_id = auth.uid()))),
    'settlements', (select coalesce(jsonb_agg(jsonb_build_object(
                'trip_id', x.trip_id, 'amount_minor', x.amount_minor, 'currency', x.currency, 'settled_on', x.settled_on,
                'i_paid', pf.user_id is not distinct from auth.uid(), 'i_received', pt.user_id is not distinct from auth.uid()) order by x.created_at), '[]')
              from public.settlements x
              join public.trip_participants pf on pf.id = x.from_participant
              join public.trip_participants pt on pt.id = x.to_participant
             where x.deleted_at is null and (pf.user_id = auth.uid() or pt.user_id = auth.uid()))
  )
$$;
