-- =====================================================================
-- Travel Studio · 分享連結頁（v8）
--
-- 閱讀網址 /t/<行程ID> 改為打開手帳版型的分享頁（web/trip.html）。
-- 分享頁需要兩個新欄位，兩者都會跟著分享連結給所有看得到這份行程的人：
--   · share_subtitle：副標。留空時由前端依天數與人數產生「N天N夜N人旅行手帳」。
--   · share_notes：重要小紙條，使用者自己寫的注意事項（最多 12 則、每則 60 字）。
-- 訂位代碼、付款、實際花費、提醒日、備忘、成員名單仍由 get_trip 遮蔽，不受影響。
-- =====================================================================

alter table public.trips
  add column share_subtitle text check (share_subtitle is null or char_length(share_subtitle) between 1 and 40),
  add column share_notes    text[] not null default '{}';

-- 只有建立者可以調整（與分享設定一致）
create or replace function public.set_share_page(p_trip uuid, p_subtitle text, p_notes text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sub text := nullif(btrim(coalesce(p_subtitle, '')), '');
  v_notes text[];
begin
  perform public.require_member(p_trip, array['owner']::public.member_role[]);
  if v_sub is not null and char_length(v_sub) > 40 then raise exception 'invalid_subtitle' using errcode = '22023'; end if;
  select coalesce(array_agg(btrim(u.n) order by u.ord), '{}') into v_notes
    from unnest(coalesce(p_notes, '{}')) with ordinality as u(n, ord)
   where btrim(coalesce(u.n, '')) <> '';
  if coalesce(array_length(v_notes, 1), 0) > 12 then raise exception 'too_many_notes' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_notes) n where char_length(n) > 60) then raise exception 'note_too_long' using errcode = '22023'; end if;

  update public.trips set share_subtitle = v_sub, share_notes = v_notes, updated_at = now() where id = p_trip;
  -- 事件只記「有沒有」與則數，不記內容
  perform public.emit('share_page_set', p_trip, jsonb_build_object(
    'has_subtitle', v_sub is not null, 'notes', coalesce(array_length(v_notes, 1), 0)));
  return jsonb_build_object('share_subtitle', v_sub, 'share_notes', to_jsonb(v_notes));
end $$;

revoke execute on function public.set_share_page(uuid, text, text[]) from public, anon, authenticated;
grant execute on function public.set_share_page(uuid, text, text[]) to authenticated;
