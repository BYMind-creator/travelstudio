-- PRD V1.3 sections 2.3, 7.2, 09: independent per-traveller actual visits and reviews.
alter table public.place_visits add constraint place_visits_item_user_unique unique(item_id,user_id);
alter table public.reviews add column if not exists visit_id uuid references public.place_visits(id) on delete cascade,
 add column if not exists recommended boolean, add column if not exists visibility text not null default 'private' check(visibility in ('private','members','public')),
 add column if not exists photo_path text, add column if not exists updated_at timestamptz not null default now();
alter table public.reviews add constraint reviews_visit_unique unique(visit_id);
alter table public.place_visits enable row level security;
alter table public.reviews enable row level security;
revoke all on public.place_visits,public.reviews from public,anon,authenticated;
-- Backfill each known original author, preserving their previously member-visible choices.
insert into public.place_visits(item_id,user_id,visited_on)
select distinct i.id,a.uid,i.visited_at::date from public.trip_items i
cross join lateral (values(case when i.rating is not null then i.rating_by end),(case when i.recommended is not null then i.recommended_by end)) a(uid)
where i.deleted_at is null and i.visit_status='went' and a.uid is not null
on conflict(item_id,user_id) do nothing;
insert into public.reviews(visit_id,place_id,user_id,rating,recommended,visibility,is_public)
select v.id,i.place_id,v.user_id,case when i.rating_by=v.user_id then i.rating end,
case when i.recommended_by=v.user_id then i.recommended end,'members',false
from public.place_visits v join public.trip_items i on i.id=v.item_id
where (i.rating is not null and i.rating_by=v.user_id) or (i.recommended is not null and i.recommended_by=v.user_id)
on conflict(visit_id) do nothing;
-- A review cannot expose a private/held/deleted trip, and never reveals the account ID.
create or replace function public.review_visible(p_item uuid,p_author uuid,p_visibility text)
returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.trip_items i join public.trips t on t.id=i.trip_id
 where i.id=p_item and i.deleted_at is null and i.visit_status='went' and i.kind<>'note' and t.deleted_at is null
 and ((public.trip_role(t.id) is not null and (p_author=auth.uid() or p_visibility in ('members','public')))
 or (p_visibility='public' and t.visibility='public' and t.held_at is null)))
$$;
revoke all on function public.review_visible(uuid,uuid,text) from public,anon,authenticated;
create or replace function public.item_json(i public.trip_items,p_member boolean) returns jsonb
language sql stable set search_path='' as $$
 select (case when p_member then to_jsonb(i) - 'visit_by' - 'rating_by' - 'recommended_by' - 'rating' - 'recommended'
 else to_jsonb(i) - 'booking_code' - 'paid_minor' - 'paid_by' - 'actual_minor' - 'remind_on' - 'created_by'
 - 'visited_at' - 'visit_by' - 'stay_min' - 'queue_min' - 'rating' - 'recommended' - 'rating_by' - 'recommended_by' end)
 || jsonb_build_object('reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'mine',coalesce(p_member and v.user_id=auth.uid(),false),
 'rating',r.rating,'recommended',r.recommended,'body',r.body,'visibility',r.visibility,'photo_path',r.photo_path) order by r.created_at,r.id)
 from public.place_visits v join public.reviews r on r.visit_id=v.id where v.item_id=i.id
 and public.review_visible(i.id,v.user_id,r.visibility)
 and (r.rating is not null or r.recommended is not null or r.body is not null or r.photo_path is not null)), '[]'::jsonb))
 || case when p_member then jsonb_build_object('rating',(select r.rating from public.place_visits v join public.reviews r on r.visit_id=v.id where v.item_id=i.id and v.user_id=auth.uid() and i.visit_status='went'),
 'recommended',(select r.recommended from public.place_visits v join public.reviews r on r.visit_id=v.id where v.item_id=i.id and v.user_id=auth.uid() and i.visit_status='went')) else '{}'::jsonb end
$$;
revoke execute on function public.item_json(public.trip_items,boolean) from public,anon,authenticated;
-- Old review ratings remain in legacy columns as backup; new writes and reads use the reserved tables.
create or replace function public.can_upload_review_photo(p_path text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_item uuid;
begin
 if auth.uid() is null or p_path is null or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$' then return false; end if;
 begin v_item:=split_part(p_path,'/',1)::uuid; exception when invalid_text_representation then return false; end;
 return exists(select 1 from public.trip_items i join public.trips t on t.id=i.trip_id where i.id=v_item and i.deleted_at is null and i.kind<>'note' and i.visit_status='went' and t.deleted_at is null and t.origin<>'platform' and public.trip_role(i.trip_id) in ('owner','editor'));
end $$;
revoke all on function public.can_upload_review_photo(text) from public,anon;
grant execute on function public.can_upload_review_photo(text) to authenticated;
create or replace function public.can_read_review_photo(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.reviews r join public.place_visits v on v.id=r.visit_id where r.photo_path=p_path and public.review_visible(v.item_id,v.user_id,r.visibility))
$$;
revoke all on function public.can_read_review_photo(text) from public;
grant execute on function public.can_read_review_photo(text) to anon,authenticated;
do $$ begin
 if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
 insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('review-photos','review-photos',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
 execute $p$create policy "review photo upload" on storage.objects for insert to authenticated with check(bucket_id='review-photos' and public.can_upload_review_photo(name))$p$;
 execute $p$create policy "review photo read" on storage.objects for select to anon,authenticated using(bucket_id='review-photos' and public.can_read_review_photo(name))$p$;
 end if;
end $$;
create or replace function public.set_review(p_item uuid,p_field text,p_value jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_it public.trip_items; v_uid uuid:=auth.uid(); v_visit uuid; v_r public.reviews; v_body text; v_path text; v_vis text;
begin
 if v_uid is null then raise exception 'not_signed_in' using errcode='42501'; end if;
 select * into v_it from public.trip_items where id=p_item and deleted_at is null for update;
 if not found then raise exception 'not_found' using errcode='22023'; end if;
 perform public.require_member(v_it.trip_id,array['owner','editor']::public.member_role[]);
 if v_it.kind='note' then raise exception 'invalid_kind' using errcode='22023'; end if;
 if v_it.visit_status<>'went' then raise exception 'not_visited' using errcode='22023'; end if;
 if exists(select 1 from public.trips t where t.id=v_it.trip_id and t.origin='platform') then raise exception 'forbidden' using errcode='42501'; end if;
 if p_field not in ('rating','recommended','details','clear') or p_field is null then raise exception 'invalid_field' using errcode='22023'; end if;
 if p_field='rating' and p_value is not null and p_value<>'null'::jsonb and (jsonb_typeof(p_value)<>'number' or p_value::text !~ '^[1-5]$') then raise exception 'invalid_rating' using errcode='22023'; end if;
 if p_field='recommended' and p_value is not null and p_value<>'null'::jsonb and jsonb_typeof(p_value)<>'boolean' then raise exception 'invalid_recommendation' using errcode='22023'; end if;
 if p_field='details' then
  if jsonb_typeof(p_value) is distinct from 'object' then raise exception 'invalid_field' using errcode='22023'; end if;
  v_body:=nullif(btrim(p_value->>'body'),''); v_vis:=p_value->>'visibility'; v_path:=nullif(p_value->>'photo_path','');
  if char_length(v_body)>1000 then raise exception 'review_too_long' using errcode='22023'; end if;
  if v_vis is null or v_vis not in ('private','members','public') then raise exception 'invalid_review_visibility' using errcode='22023'; end if;
  if v_path is not null then
   if not public.can_upload_review_photo(v_path) or split_part(v_path,'/',1)<>p_item::text then raise exception 'invalid_photo_path' using errcode='22023'; end if;
   if not exists(select 1 from storage.objects where bucket_id='review-photos' and name=v_path and owner_id=v_uid::text) then raise exception 'invalid_photo_path' using errcode='22023'; end if;
  end if;
 end if;
 insert into public.place_visits(item_id,user_id,visited_on) values(p_item,v_uid,v_it.visited_at::date)
 on conflict(item_id,user_id) do update set visited_on=coalesce(public.place_visits.visited_on,excluded.visited_on) returning id into v_visit;
 if p_field='clear' then delete from public.reviews where visit_id=v_visit;
 else
 insert into public.reviews(visit_id,place_id,user_id) values(v_visit,v_it.place_id,v_uid) on conflict(visit_id) do nothing;
 if p_field='rating' then update public.reviews set rating=nullif(p_value,'null'::jsonb)::text::smallint,updated_at=now() where visit_id=v_visit;
 elsif p_field='recommended' then update public.reviews set recommended=nullif(p_value,'null'::jsonb)::text::boolean,updated_at=now() where visit_id=v_visit;
 else update public.reviews set body=v_body,visibility=v_vis,is_public=(v_vis='public'),photo_path=v_path,updated_at=now() where visit_id=v_visit;
 end if;
 end if;
 perform public.touch_trip(v_it.trip_id);
 perform public.emit('item_reviewed',v_it.trip_id,jsonb_build_object('kind',v_it.kind,'field',p_field));
 return public.item_json(v_it,true);
end $$;
revoke all on function public.set_review(uuid,text,jsonb) from public,anon;
grant execute on function public.set_review(uuid,text,jsonb) to authenticated;
-- Undoing a shared visit clears review values from the active record, never from another trip.
-- Preserve prior reviews in storage as inaccessible orphaned photos; no automatic deletion of uploaded files.
create or replace function public.clear_visit_reviews() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (old.visit_status='went' and new.visit_status<>'went') or (old.kind<>'note' and new.kind='note') then
 delete from public.place_visits where item_id=new.id;
 end if; return new;
end $$;
revoke all on function public.clear_visit_reviews() from public,anon,authenticated;
create trigger clear_visit_reviews after update of visit_status,kind on public.trip_items for each row execute function public.clear_visit_reviews();
-- Independent travellers contribute at most one aggregated value per trip/place. No free text/IDs/photos.
create or replace function public.report_place_reviews(p_dest text default null,p_min_trips int default 3)
returns table(dest_name text,place_key text,sample_title text,rating_n bigint,avg_rating numeric,recommend_n bigint,recommend_rate numeric)
language sql stable set search_path='' as $$
 with eligible as (
 select s.dest_name,s.place_key,s.title,s.trip_id,r.rating,case when r.recommended then 1.0 when r.recommended=false then 0.0 end as rec
 from public.stats_visits_usable s join public.place_visits v on v.item_id=s.item_id join public.reviews r on r.visit_id=v.id
 where s.visit_status='went' and s.place_key is not null and s.kind not in ('note','transport') and public.stats_ok(v.user_id)
 and (p_dest is null or s.dest_name=p_dest or s.dest_key=p_dest)
 ), by_trip as (select dest_name,place_key,min(title) title,trip_id,avg(rating) stars,avg(rec) rec from eligible group by dest_name,place_key,trip_id)
 select dest_name,place_key,min(title),
 case when count(stars)>=greatest(coalesce(p_min_trips,3),3) then count(stars) else 0 end,
 case when count(stars)>=greatest(coalesce(p_min_trips,3),3) then round(avg(stars),2) end,
 case when count(rec)>=greatest(coalesce(p_min_trips,3),3) then count(rec) else 0 end,
 case when count(rec)>=greatest(coalesce(p_min_trips,3),3) then round(avg(rec),3) end
 from by_trip group by dest_name,place_key having count(stars)>=greatest(coalesce(p_min_trips,3),3) or count(rec)>=greatest(coalesce(p_min_trips,3),3)
$$;
revoke all on function public.report_place_reviews(text,int) from public,anon,authenticated;
-- Record the actual visitor when a visit is marked. Repeated calls are idempotent.
create or replace function public.log_actual_visit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.visit_status='went' and new.kind<>'note' and new.visit_by is not null and (old.visit_status is distinct from new.visit_status or old.visit_by is distinct from new.visit_by) then
 insert into public.place_visits(item_id,user_id,visited_on) values(new.id,new.visit_by,new.visited_at::date) on conflict(item_id,user_id) do nothing;
 end if; return new;
end $$;
revoke all on function public.log_actual_visit() from public,anon,authenticated;
create trigger log_actual_visit after update of visit_status,visit_by on public.trip_items for each row execute function public.log_actual_visit();
