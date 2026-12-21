-- v36: invitation fragments are not sent to the preview server. Only public trips may disclose invite metadata.
-- Valid invite tokens are still handled by the existing join RPC.
create or replace function public.share_preview(p_trip uuid, p_kind text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', t.title,
    'destination', coalesce(p.name_zh, t.destination_text),
    'start_date', t.start_date,
    'end_date', t.end_date,
    'days', (select count(*) from public.trip_days d where d.trip_id = t.id),
    'stops', (select count(*) from public.trip_items i where i.trip_id = t.id and i.deleted_at is null and i.kind not in ('transport','note')),
    'party_size', t.party_size,
    'owner', (select c.nickname from public.collaborators c where c.trip_id = t.id and c.role = 'owner'),
    'visibility', t.visibility,
    'photo_url', case when p_kind = 'read' and t.visibility <> 'private' then coalesce(
        case when t.cover_url like 'https://%' then t.cover_url end,
        (select i.extra ->> 'photo_url' from public.trip_items i join public.trip_days d on d.id = i.day_id
          where i.trip_id = t.id and i.deleted_at is null and i.extra ->> 'photo_url' like 'https://%'
          order by d.day_index, i.sort limit 1)) end)
  from public.trips t left join public.places p on p.id = t.destination_place_id
  where t.id = p_trip and t.deleted_at is null and t.held_at is null
    and ((p_kind = 'invite' and t.visibility = 'public') or (p_kind = 'read' and t.visibility <> 'private'))
$$;

revoke execute on function public.share_preview(uuid, text) from public;
grant execute on function public.share_preview(uuid, text) to anon, authenticated;
