-- 去識別化統計改為「併入隱私權政策、預設加入、可隨時停止」（v20、v21）
-- 依律師意見比照一般網站做法：同意畫面與加入頁不另外勾選、也不另外標示；
-- 隱私權政策第六條第二項寫明用途與停止方式。使用者可在「隱私與資料設定」（正式帳號）
-- 或編輯器的「我的資料」（匿名旅伴）停止。
-- 之後若要改回預設不加入：update public.feature_flags set enabled = false where key = 'stats_default';
--
-- record_consent(p_stats, p_marketing) 的 p_stats 傳 null（同意畫面就是這樣傳）時：
--   1. 這個人以前選過 → 沿用上一次的選擇（條款改版重新同意時，不會把已關閉的人又打開）
--   2. 沒選過 → 看 feature_flags.stats_default
-- 設定頁明確傳 true／false 時照傳入值記錄。

insert into public.feature_flags (key, enabled, value)
values ('stats_default', true, null)
on conflict (key) do nothing;

create or replace function public.record_consent(p_stats boolean, p_marketing boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v text := public.current_terms_version();
  v_stats boolean;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  v_stats := coalesce(
    p_stats,
    (select c.granted from public.privacy_consents c
      where c.user_id = auth.uid() and c.purpose = 'stats' order by c.created_at desc limit 1),
    (select f.enabled from public.feature_flags f where f.key = 'stats_default'),
    false);
  insert into public.privacy_consents (user_id, purpose, granted, terms_version) values
    (auth.uid(), 'service', true, v),
    (auth.uid(), 'stats', v_stats, v),
    (auth.uid(), 'marketing', coalesce(p_marketing, false), v);
  perform public.emit('consent_recorded', null, jsonb_build_object('stats', v_stats, 'marketing', coalesce(p_marketing, false),
    'terms_version', v, 'stats_source', case when p_stats is null then 'default' else 'explicit' end));
end $$;

-- 只改統計選擇（設定頁、匿名旅伴的「我的資料」用）：不重新記錄服務同意
create or replace function public.set_stats_consent(p_stats boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_stats is null then raise exception 'invalid_value' using errcode = '22023'; end if;
  insert into public.privacy_consents (user_id, purpose, granted, terms_version)
  values (auth.uid(), 'stats', p_stats, public.current_terms_version());
  perform public.emit('consent_recorded', null, jsonb_build_object('stats', p_stats, 'stats_source', 'explicit'));
end $$;

revoke execute on function public.set_stats_consent(boolean) from public, anon;
grant execute on function public.set_stats_consent(boolean) to authenticated;
