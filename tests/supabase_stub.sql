-- 模擬 Supabase 的角色、auth schema 與 JWT 函式（僅供本機測試）
do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if; end $$;
create schema auth; create schema extensions;
grant usage on schema public, auth, extensions to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, is_anonymous boolean default false, raw_user_meta_data jsonb default '{}');
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated;
-- 2026-05-30 起新建的 Supabase 專案不再自動把 public 的表格／函式權限給 anon/authenticated
-- （changelog #45329），這裡比照新規則：不設 default privileges，權限全靠遷移檔明確 grant。
-- 但 PostgreSQL 本身預設會把新函式的 EXECUTE 給 PUBLIC，遷移檔已逐一 revoke。
