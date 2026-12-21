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

-- Minimal Storage policy harness; no real file service or Supabase credentials.
create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text not null references storage.buckets(id),
  name text not null, owner_id text default auth.uid()::text, unique(bucket_id, name)
);
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:greatest(cardinality(string_to_array(name, '/'))-1,0)]
$$;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, delete on storage.objects to authenticated;
grant select on storage.objects to anon;
