-- 明確授權（因應 Supabase changelog #45329）
-- 2026-05-30 起新建的專案、2026-10-30 起所有既有專案：public 的新表格不再自動授權給
-- anon / authenticated / service_role，沒有 grant 的表格前端與 Realtime 一律 permission denied。
-- 本專案的寫入全部走 SECURITY DEFINER 函式（已逐一 grant execute），這裡只補「讀取」：
--   * anon / authenticated：select（哪些列看得到仍由 RLS 決定；沒有讀取政策的表格照樣讀不到）
--   * service_role：完整權限（僅供後台／維運，金鑰絕不放前端）
-- 舊專案重跑本檔不會改變行為（原本就有這些權限）。

-- 安全閘：任何 public 表格沒開 RLS 就中止，避免 grant select 之後整張表被公開
do $$
declare t text;
begin
  select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if t is not null then
    raise exception 'RLS 未啟用的表格：%（請先 enable row level security 再授權）', t;
  end if;
end $$;

grant usage on schema public to anon, authenticated, service_role;

-- 最小權限：只授權「有讀取政策」的表格。沒有讀取政策的表格（trip_templates、share_links、
-- domain_events、檢舉、後台…）原本就設計成前端讀不到，這裡也不給 select，維持 permission denied。
do $$
declare r record;
begin
  for r in
    select distinct c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_policy p on p.polrelid = c.oid
     where n.nspname = 'public' and c.relkind in ('r', 'p') and p.polcmd in ('r', '*')
  loop
    execute format('grant select on public.%I to anon, authenticated', r.relname);
  end loop;
end $$;
-- 寫入維持收回（與 init 一致，避免日後有人誤加 default privileges）
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
-- 日後新增表格：在該遷移檔自己寫 enable row level security + 讀取政策 + grant select，不靠預設權限。

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
