create function public.can_read_private_trip_photo(p_name text)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
  if p_name is null or p_name !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9_-]+[.](jpg|jpeg|png|webp)$' then return false; end if;
  return public.trip_role(split_part(p_name,'/',1)::uuid) is not null;
end $$;
revoke all on function public.can_read_private_trip_photo(text) from public, anon;
grant execute on function public.can_read_private_trip_photo(text) to authenticated;
-- Prepare a private destination bucket without breaking existing public photo URLs.
-- Read policy deliberately limited to current members; public sharing must use a separately reviewed authorization flow.
do $$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
      values('trip-photos-private','trip-photos-private',false,5242880,array['image/jpeg','image/png','image/webp'])
      on conflict(id) do update set public=false;
    execute $p$create policy "private trip photos: editors insert" on storage.objects for insert to authenticated
      with check(bucket_id='trip-photos-private' and public.can_write_trip_photo(name))$p$;
    execute $p$create policy "private trip photos: editors delete" on storage.objects for delete to authenticated
      using(bucket_id='trip-photos-private' and public.can_write_trip_photo(name))$p$;
    execute $p$create policy "private trip photos: members read" on storage.objects for select to authenticated
      using(bucket_id='trip-photos-private' and public.can_read_private_trip_photo(name))$p$;
  end if;
end $$;
