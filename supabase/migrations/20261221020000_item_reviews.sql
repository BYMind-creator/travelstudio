-- Trip feedback: one shared recommendation and 1–5 star rating per actually visited item.
-- Independent field writers preserve concurrent edits; author IDs remain internal.
alter table public.trip_items add column if not exists rating smallint check (rating between 1 and 5),
 add column if not exists recommended boolean,
 add column if not exists rating_by uuid references auth.users(id) on delete set null,
 add column if not exists recommended_by uuid references auth.users(id) on delete set null;
-- Existing grants are column-scoped; do not expose review values/actors through table reads.
revoke select (rating, recommended, rating_by, recommended_by) on public.trip_items from public, anon, authenticated;
create or replace function public.clear_invalid_item_review() returns trigger
language plpgsql set search_path = '' as $$
begin
 if new.visit_status <> 'went' or new.kind = 'note' then
   new.rating := null; new.recommended := null; new.rating_by := null; new.recommended_by := null;
 end if;
 return new;
end $$;
revoke execute on function public.clear_invalid_item_review() from public, anon, authenticated;
drop trigger if exists clear_invalid_item_review on public.trip_items;
create trigger clear_invalid_item_review before insert or update of visit_status,kind,rating,recommended on public.trip_items
for each row execute function public.clear_invalid_item_review();
create or replace function public.item_json(i public.trip_items,p_member boolean) returns jsonb
language sql stable set search_path = '' as $$
 select case when p_member then to_jsonb(i) - 'visit_by' - 'rating_by' - 'recommended_by'
 else to_jsonb(i) - 'booking_code' - 'paid_minor' - 'paid_by' - 'actual_minor' - 'remind_on' - 'created_by'
 - 'visited_at' - 'visit_by' - 'stay_min' - 'queue_min' - 'rating' - 'recommended' - 'rating_by' - 'recommended_by' end
$$;
revoke execute on function public.item_json(public.trip_items,boolean) from public,anon,authenticated;
create or replace function public.set_review(p_item uuid,p_field text,p_value jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_it public.trip_items; v_user uuid := auth.uid(); v_rating smallint; v_rec boolean;
begin
 if v_user is null then raise exception 'not_signed_in' using errcode='42501'; end if;
 select * into v_it from public.trip_items where id=p_item and deleted_at is null for update;
 if not found then raise exception 'not_found' using errcode='22023'; end if;
 perform public.require_member(v_it.trip_id,array['owner','editor']::public.member_role[]);
 if v_it.kind='note' then raise exception 'invalid_kind' using errcode='22023'; end if;
 if v_it.visit_status<>'went' then raise exception 'not_visited' using errcode='22023'; end if;
 if p_field='rating' then
   if p_value is not null and p_value<>'null'::jsonb then
     if jsonb_typeof(p_value)<>'number' or p_value::text !~ '^[1-5]$' then raise exception 'invalid_rating' using errcode='22023'; end if;
     v_rating := p_value::text::smallint;
   end if;
   update public.trip_items set rating=v_rating,rating_by=case when v_rating is not null then v_user end,updated_at=now() where id=p_item returning * into v_it;
 elsif p_field='recommended' then
   if p_value is not null and p_value<>'null'::jsonb then
     if jsonb_typeof(p_value)<>'boolean' then raise exception 'invalid_recommendation' using errcode='22023'; end if;
     v_rec := p_value::text::boolean;
   end if;
   update public.trip_items set recommended=v_rec,recommended_by=case when v_rec is not null then v_user end,updated_at=now() where id=p_item returning * into v_it;
 else raise exception 'invalid_field' using errcode='22023';
 end if;
 perform public.touch_trip(v_it.trip_id);
 return public.item_json(v_it,true);
end $$;
revoke all on function public.set_review(uuid,text,jsonb) from public,anon;
grant execute on function public.set_review(uuid,text,jsonb) to authenticated;
-- Keep old visit/experience RPC responses free of newly added actor identities.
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
  return public.item_json(v_it,true);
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
  return public.item_json(v_it,true);
end $$;
revoke execute on function public.set_experience(uuid, int, int) from public, anon;
grant execute on function public.set_experience(uuid, int, int) to authenticated;

-- Extend the explicit allowlist to editor and ledger writes; existing RPC authorization remains in force.
create or replace function public.editor_write_once(p_operation uuid, p_action text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result jsonb; v_old public.editor_write_receipts;
begin
  if v_user is null or p_operation is null or p_args is null then raise exception 'not_signed_in'; end if;
  if p_action not in ('add_memo','duplicate_item','toggle_stamp','add_day','add_item','update_item','delete_item','move_item','set_visit','set_experience','set_review','delete_memo','update_trip','remove_day','set_day_subtitle','create_stamp_type','delete_stamp_type','set_share_page','set_visibility','remove_collaborator','revoke_invites','expense_save','expense_delete','split_enable','fx_rate_set','settlement_mark','settlement_undo','participant_remove') then raise exception 'invalid_action'; end if;
  insert into public.editor_write_receipts(user_id,operation_id,action,arguments)
    values(v_user,p_operation,p_action,p_args) on conflict do nothing;
  if not found then
    select * into v_old from public.editor_write_receipts where user_id=v_user and operation_id=p_operation;
    if v_old.action <> p_action or v_old.arguments <> p_args then raise exception 'operation_mismatch'; end if;
    return v_old.result;
  end if;
  case p_action
    when 'add_memo' then select to_jsonb(public.add_memo((p_args->>'p_item')::uuid,p_args->>'p_body')) into v_result;
    when 'duplicate_item' then select to_jsonb(public.duplicate_item((p_args->>'p_item')::uuid)) into v_result;
    when 'toggle_stamp' then select to_jsonb(public.toggle_stamp((p_args->>'p_item')::uuid,(p_args->>'p_stamp')::uuid)) into v_result;
    when 'add_day' then select to_jsonb(public.add_day((p_args->>'p_trip')::uuid)) into v_result;
    when 'add_item' then select to_jsonb(public.add_item((p_args->>'p_trip')::uuid,(p_args->>'p_day')::uuid,(p_args->>'p_kind')::public.item_kind,p_args->>'p_title',(p_args->>'p_after')::uuid)) into v_result;
    when 'update_item' then select to_jsonb(public.update_item((p_args->>'p_item')::uuid,p_args->'p_patch',coalesce(p_args->'p_base','{}'::jsonb))) into v_result;
    when 'delete_item' then select to_jsonb(public.delete_item((p_args->>'p_item')::uuid)) into v_result;
    when 'move_item' then select to_jsonb(public.move_item((p_args->>'p_item')::uuid,(p_args->>'p_day')::uuid,(p_args->>'p_index')::int)) into v_result;
    when 'set_visit' then select to_jsonb(public.set_visit((p_args->>'p_item')::uuid,(p_args->>'p_status')::public.visit_status,(p_args->>'p_actual_minor')::bigint)) into v_result;
    when 'set_experience' then select to_jsonb(public.set_experience((p_args->>'p_item')::uuid,(p_args->>'p_stay_min')::int,(p_args->>'p_queue_min')::int)) into v_result;
    when 'set_review' then select public.set_review((p_args->>'p_item')::uuid,p_args->>'p_field',p_args->'p_value') into v_result;
    when 'delete_memo' then select to_jsonb(public.delete_memo((p_args->>'p_memo')::uuid)) into v_result;
    when 'update_trip' then select to_jsonb(public.update_trip((p_args->>'p_trip')::uuid,p_args->'p_patch')) into v_result;
    when 'remove_day' then select to_jsonb(public.remove_day((p_args->>'p_trip')::uuid,(p_args->>'p_day')::uuid)) into v_result;
    when 'set_day_subtitle' then select to_jsonb(public.set_day_subtitle((p_args->>'p_day')::uuid,p_args->>'p_text')) into v_result;
    when 'create_stamp_type' then select to_jsonb(public.create_stamp_type((p_args->>'p_trip')::uuid,p_args->>'p_label',p_args->>'p_ink')) into v_result;
    when 'delete_stamp_type' then select to_jsonb(public.delete_stamp_type((p_args->>'p_stamp')::uuid)) into v_result;
    when 'set_share_page' then select to_jsonb(public.set_share_page((p_args->>'p_trip')::uuid,p_args->>'p_subtitle',array(select jsonb_array_elements_text(coalesce(nullif(p_args->'p_notes','null'::jsonb),'[]'::jsonb))),p_args->>'p_theme')) into v_result;
    when 'set_visibility' then select to_jsonb(public.set_visibility((p_args->>'p_trip')::uuid,(p_args->>'p_visibility')::public.trip_visibility,coalesce((p_args->>'p_agree_public_license')::boolean,false))) into v_result;
    when 'remove_collaborator' then select to_jsonb(public.remove_collaborator((p_args->>'p_trip')::uuid,(p_args->>'p_user')::uuid)) into v_result;
    when 'revoke_invites' then select to_jsonb(public.revoke_invites((p_args->>'p_trip')::uuid,coalesce((p_args->>'p_remove_members')::boolean,true))) into v_result;
    when 'expense_save' then select to_jsonb(public.expense_save((p_args->>'p_trip')::uuid,p_args->'p')) into v_result;
    when 'expense_delete' then select to_jsonb(public.expense_delete((p_args->>'p_id')::uuid)) into v_result;
    when 'split_enable' then select to_jsonb(public.split_enable((p_args->>'p_trip')::uuid)) into v_result;
    when 'fx_rate_set' then select to_jsonb(public.fx_rate_set((p_args->>'p_trip')::uuid,p_args->>'p_currency',(p_args->>'p_rate')::numeric)) into v_result;
    when 'settlement_mark' then select to_jsonb(public.settlement_mark((p_args->>'p_trip')::uuid,(p_args->>'p_from')::uuid,(p_args->>'p_to')::uuid,(p_args->>'p_amount_minor')::bigint,p_args->>'p_currency')) into v_result;
    when 'settlement_undo' then select to_jsonb(public.settlement_undo((p_args->>'p_id')::uuid)) into v_result;
    when 'participant_remove' then select to_jsonb(public.participant_remove((p_args->>'p_id')::uuid)) into v_result;
  end case;
  update public.editor_write_receipts set result=v_result where user_id=v_user and operation_id=p_operation;
  return v_result;
end $$;
revoke all on function public.editor_write_once(uuid,text,jsonb) from public, anon;
grant execute on function public.editor_write_once(uuid,text,jsonb) to authenticated;


-- Internal place feedback report: no author identifiers; each metric requires >=3 consenting independent trips.
create or replace function public.report_place_reviews(p_dest text default null,p_min_trips int default 3)
returns table(dest_name text,place_key text,sample_title text,rating_n bigint,avg_rating numeric,recommend_n bigint,recommend_rate numeric)
language sql stable set search_path = '' as $$
 with eligible as (
 select v.dest_name,v.place_key,v.title,v.trip_id,
 case when i.rating_by is not null and public.stats_ok(i.rating_by) then i.rating end as stars,
 case when i.recommended_by is not null and public.stats_ok(i.recommended_by) then i.recommended end as rec
 from public.stats_visits_usable v join public.trip_items i on i.id=v.item_id
 where v.visit_status='went' and v.place_key is not null and v.kind not in ('note','transport')
 and (p_dest is null or v.dest_name=p_dest or v.dest_key=p_dest)
 ), by_trip as (
 select dest_name,place_key,min(title) as title,trip_id,avg(stars) as stars,
 avg(case when rec then 1.0 when rec=false then 0.0 end) as rec
 from eligible group by dest_name,place_key,trip_id
 )
 select dest_name,place_key,min(title),
 case when count(stars)>=greatest(coalesce(p_min_trips,3),3) then count(stars) else 0 end,
 case when count(stars)>=greatest(coalesce(p_min_trips,3),3) then round(avg(stars),2) end,
 case when count(rec)>=greatest(coalesce(p_min_trips,3),3) then count(rec) else 0 end,
 case when count(rec)>=greatest(coalesce(p_min_trips,3),3) then round(avg(rec),3) end
 from by_trip group by dest_name,place_key
 having count(stars)>=greatest(coalesce(p_min_trips,3),3) or count(rec)>=greatest(coalesce(p_min_trips,3),3)
$$;
revoke all on function public.report_place_reviews(text,int) from public,anon,authenticated;
