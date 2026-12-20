-- =====================================================================
-- v14：匿名旅伴 12 個月無活動即刪除（隱私權政策第 11 條；規格書 12.3 #8）
--   · profiles.last_seen_at：最後一次打開行程的時間（編輯器載入時呼叫 touch_activity，一天最多記一次）
--   · purge_inactive_anonymous(天數)：刪除超過天數沒有任何活動的匿名帳號，只供排程或營運人員在 SQL Editor 執行
--   · 「活動」取三者最晚：帳號建立、最後一次打開行程、最後一筆寫入事件（domain_events）
--   · 刪除與「刪除帳號」相同：個人檔案、成員身分、同意紀錄一併刪除；在行程裡留下的卡片保留、建立者清空
-- 排程（Supabase 先在 Database → Extensions 啟用 pg_cron）：
--   select cron.schedule('purge-inactive-anonymous', '17 3 * * *', $$select public.purge_inactive_anonymous(365)$$);
-- =====================================================================
alter table public.profiles add column if not exists last_seen_at timestamptz;
create index if not exists domain_events_user_time on public.domain_events (user_id, created_at);

create or replace function public.touch_activity()
returns void language sql volatile security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now()
   where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '1 day');
$$;

create or replace function public.purge_inactive_anonymous(p_days int default 365)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  if p_days is null or p_days < 30 then raise exception 'invalid_days' using errcode = '22023'; end if;
  with stale as (
    select u.id
      from auth.users u join public.profiles p on p.id = u.id
     where p.is_anonymous and coalesce(u.is_anonymous, true)
       and greatest(p.created_at,
                    coalesce(p.last_seen_at, p.created_at),
                    coalesce((select max(e.created_at) from public.domain_events e where e.user_id = u.id), p.created_at))
           < now() - make_interval(days => p_days)
  )
  delete from auth.users u using stale s where u.id = s.id;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    insert into public.audit_events (action, target, reason)
    values ('anonymous_purged', v_n::text, format('超過 %s 天沒有活動的匿名帳號', p_days));
  end if;
  return v_n;
end $$;

revoke execute on function public.touch_activity(), public.purge_inactive_anonymous(int) from public, anon, authenticated;
grant execute on function public.touch_activity() to authenticated;
