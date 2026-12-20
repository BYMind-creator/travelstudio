-- v36: validate object names and require an active editor/owner for writes.
-- Existing public URLs remain compatible; this is not a private bucket conversion.
create or replace function public.can_write_trip_photo(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_trip uuid;
begin
  if p_name is null or p_name !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9_-]+[.](jpg|jpeg|png|webp)$' then
    return false;
  end if;
  v_trip := split_part(p_name, '/', 1)::uuid;
  return coalesce(public.trip_role(v_trip) in ('owner','editor'), false);
end $$;
revoke all on function public.can_write_trip_photo(text) from public, anon;
grant execute on function public.can_write_trip_photo(text) to authenticated;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "trip photos: editors upload" on storage.objects';
    execute 'drop policy if exists "trip photos: editors delete" on storage.objects';
    execute $p$create policy "trip photos: editors upload" on storage.objects for insert to authenticated
      with check (bucket_id = 'trip-photos' and public.can_write_trip_photo(name))$p$;
    execute $p$create policy "trip photos: editors delete" on storage.objects for delete to authenticated
      using (bucket_id = 'trip-photos' and public.can_write_trip_photo(name))$p$;
    -- Storage removal requires SELECT as well as DELETE. Do not grant listing to non-editors.
    execute $p$create policy "trip photos: editors select" on storage.objects for select to authenticated
      using (bucket_id = 'trip-photos' and public.can_write_trip_photo(name))$p$;
  end if;
end $$;
