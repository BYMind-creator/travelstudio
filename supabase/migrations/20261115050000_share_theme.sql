-- =====================================================================
-- Travel Studio · 分享頁配色（v17）
--   · trips.share_theme：分享連結頁的配色，與編輯器同樣 5 套（paper 手帳紙色、kraft 牛皮燕麥、peach 蜜桃暖杏、
--     sage 鼠尾草綠、ocean 南洋蔚藍）。null 視同 paper。建立者在編輯器的分享設定選，打開連結的人都看到同一套。
--   · set_share_page 多一個參數 p_theme（可省略；省略時配色不變）。複製行程與套用模板時不帶（屬於分享頁設定）。
-- =====================================================================
alter table public.trips
  add column if not exists share_theme text check (share_theme is null or share_theme in ('paper','kraft','peach','sage','ocean'));

drop function if exists public.set_share_page(uuid, text, text[]);
create or replace function public.set_share_page(p_trip uuid, p_subtitle text, p_notes text[], p_theme text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sub text := nullif(btrim(coalesce(p_subtitle, '')), '');
  v_notes text[];
  v_theme text := nullif(btrim(coalesce(p_theme, '')), '');
begin
  perform public.require_member(p_trip, array['owner']::public.member_role[]);
  if v_sub is not null and char_length(v_sub) > 40 then raise exception 'invalid_subtitle' using errcode = '22023'; end if;
  if v_theme is not null and v_theme not in ('paper','kraft','peach','sage','ocean') then raise exception 'invalid_theme' using errcode = '22023'; end if;
  v_notes := public.share_notes_clean(p_notes);

  update public.trips
     set share_subtitle = v_sub, share_notes = v_notes,
         share_theme = case when v_theme is null then share_theme when v_theme = 'paper' then null else v_theme end,
         updated_at = now()
   where id = p_trip;
  -- 事件只記「有沒有」、則數與配色代號，不記內容
  perform public.emit('share_page_set', p_trip, jsonb_build_object(
    'has_subtitle', v_sub is not null, 'notes', coalesce(array_length(v_notes, 1), 0),
    'theme', coalesce((select share_theme from public.trips where id = p_trip), 'paper')));
  return jsonb_build_object('share_subtitle', v_sub, 'share_notes', to_jsonb(v_notes),
    'share_theme', (select share_theme from public.trips where id = p_trip));
end $$;

revoke execute on function public.set_share_page(uuid, text, text[], text) from public, anon, authenticated;
grant execute on function public.set_share_page(uuid, text, text[], text) to authenticated;
