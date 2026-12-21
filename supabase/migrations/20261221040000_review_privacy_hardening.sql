create or replace function public.item_json(i public.trip_items,p_member boolean) returns jsonb
language sql stable set search_path='' as $$
 select (case when p_member then to_jsonb(i) - 'visit_by' - 'rating_by' - 'recommended_by' - 'rating' - 'recommended'
 else to_jsonb(i) - 'booking_code' - 'paid_minor' - 'paid_by' - 'actual_minor' - 'remind_on' - 'created_by'
 - 'visited_at' - 'visit_by' - 'stay_min' - 'queue_min' - 'rating' - 'recommended' - 'rating_by' - 'recommended_by' end)
 || jsonb_build_object('reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'mine',coalesce(p_member and v.user_id=auth.uid(),false),
 'rating',r.rating,'recommended',r.recommended,'body',r.body,'visibility',r.visibility,'photo_path',r.photo_path) order by r.created_at,r.id)
 from public.place_visits v join public.reviews r on r.visit_id=v.id where v.item_id=i.id
 and public.review_visible(i.id,v.user_id,r.visibility)
 and (p_member or (r.visibility='public' and exists(select 1 from public.trips t where t.id=i.trip_id and t.visibility='public' and t.held_at is null and t.deleted_at is null)))
 and (r.rating is not null or r.recommended is not null or r.body is not null or r.photo_path is not null)), '[]'::jsonb))
 || case when p_member then jsonb_build_object('rating',(select r.rating from public.place_visits v join public.reviews r on r.visit_id=v.id where v.item_id=i.id and v.user_id=auth.uid() and i.visit_status='went'),
 'recommended',(select r.recommended from public.place_visits v join public.reviews r on r.visit_id=v.id where v.item_id=i.id and v.user_id=auth.uid() and i.visit_status='went')) else '{}'::jsonb end
$$;
revoke execute on function public.item_json(public.trip_items,boolean) from public,anon,authenticated;

-- Own unlinked uploads can be removed through Storage; linked photos cannot be deleted behind a review.
create or replace function public.review_photo_unlinked(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
select not exists(select 1 from public.reviews where photo_path=p_path)
$$;
revoke all on function public.review_photo_unlinked(text) from public,anon;
grant execute on function public.review_photo_unlinked(text) to authenticated;
do $$ begin
 if to_regclass('storage.objects') is not null then
 execute $p$create policy "review photo own orphan read" on storage.objects for select to authenticated using(bucket_id='review-photos' and owner_id=auth.uid()::text and public.review_photo_unlinked(name))$p$;
 execute $p$create policy "review photo own orphan delete" on storage.objects for delete to authenticated using(bucket_id='review-photos' and owner_id=auth.uid()::text and public.review_photo_unlinked(name))$p$;
 end if;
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
    'my_reviews', (select coalesce(jsonb_agg(jsonb_build_object('item_id',v.item_id,'visited_on',v.visited_on,'rating',r.rating,'recommended',r.recommended,'body',r.body,'visibility',r.visibility,'photo_path',r.photo_path,'created_at',r.created_at,'updated_at',r.updated_at) order by r.created_at),'[]'::jsonb) from public.place_visits v join public.reviews r on r.visit_id=v.id where v.user_id=auth.uid()),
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

