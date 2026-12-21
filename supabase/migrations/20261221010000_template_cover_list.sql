-- Public template listing with cover image; preserve the legacy RPC for old clients.
create or replace function public.template_trips_with_cover()
returns table (id uuid,title text,destination_text text,place_slug text,days int,blurb_zh text,blurb_en text,cover_url text)
language sql stable security definer set search_path = '' as $$
  select t.id,t.title,t.destination_text,p.slug,(t.end_date-t.start_date+1)::int,m.blurb_zh,m.blurb_en,t.cover_url
  from public.trip_templates m join public.trips t on t.id=m.trip_id
  left join public.places p on p.id=t.destination_place_id
  where m.enabled and t.visibility='public' and t.deleted_at is null and t.held_at is null
  order by m.sort,t.title limit 12
$$;
revoke execute on function public.template_trips_with_cover() from public,anon,authenticated;
grant execute on function public.template_trips_with_cover() to anon,authenticated;
