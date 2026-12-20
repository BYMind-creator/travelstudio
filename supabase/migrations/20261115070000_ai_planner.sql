-- AI 幫你排行程（預留）
-- 使用者寫下：去哪裡、幾天、必去、必吃、其他想法。這一版只「記錄需求」（status = 'pending'），
-- 還沒有真的呼叫 AI 產生行程；之後接上產生器時，把 status 改成 generated 並填 trip_id。
--
-- 資料用途分兩層：
--   * 提供服務：使用者自己看得到、匯出得到；刪除帳號時一起刪除（on delete cascade）。
--   * 統計（熱門必去／必吃）：只取 stats_ok = true 的列（送出當下有勾「去識別化統計與服務改善」），
--     且只做彙總計數，不對外提供單筆內容。
--
-- 功能開關：feature_flags 'ai_planner'
--   enabled = false → 首頁不顯示入口
--   value.mode = 'waitlist' → 只記錄需求；'generate' → 保留給之後真的產生行程

insert into public.feature_flags (key, enabled, value)
values ('ai_planner', true, '{"mode": "waitlist"}')
on conflict (key) do nothing;

create table public.ai_plan_requests (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  place_id     uuid references public.places(id) on delete set null,   -- 選到城市主檔時才有
  destination  text not null check (char_length(destination) between 1 and 80),
  days         int  not null check (days between 1 and 30),
  start_date   date,
  must_visit   text[] not null default '{}',
  must_eat     text[] not null default '{}',
  notes        text check (notes is null or char_length(notes) <= 500),
  lang         text not null default 'zh' check (lang in ('zh', 'en')),
  status       text not null default 'pending' check (status in ('pending', 'generated', 'failed', 'cancelled')),
  trip_id      uuid references public.trips(id) on delete set null,     -- 產生出來的行程（預留）
  stats_ok     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index ai_plan_requests_user_idx on public.ai_plan_requests (user_id, created_at desc);
create index ai_plan_requests_place_idx on public.ai_plan_requests (place_id) where stats_ok;

alter table public.ai_plan_requests enable row level security;
create policy ai_plan_requests_read_own on public.ai_plan_requests for select using (user_id = auth.uid());
grant select on public.ai_plan_requests to authenticated;
revoke insert, update, delete, truncate on public.ai_plan_requests from anon, authenticated;

-- 清理清單：去頭尾空白、去空白項、去重複（不分大小寫），最多 20 項、每項 60 字
create or replace function public.ai_list_clean(p text[]) returns text[]
language plpgsql immutable set search_path = '' as $$
declare v_out text[] := '{}'; x text; v text;
begin
  foreach x in array coalesce(p, '{}'::text[]) loop
    v := left(btrim(regexp_replace(coalesce(x, ''), '\s+', ' ', 'g')), 60);
    if v <> '' and not exists (select 1 from unnest(v_out) o where lower(o) = lower(v)) then v_out := v_out || v; end if;
    exit when cardinality(v_out) >= 20;
  end loop;
  return v_out;
end $$;

create or replace function public.submit_ai_plan(
  p_destination text, p_days int, p_must_visit text[] default '{}', p_must_eat text[] default '{}',
  p_notes text default null, p_start date default null, p_place uuid default null, p_lang text default 'zh'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_dest text := btrim(coalesce(p_destination, '')); v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  perform public.require_full_account();
  if v_dest = '' or char_length(v_dest) > 80 then raise exception 'invalid_destination' using errcode = '22023'; end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'invalid_days' using errcode = '22023'; end if;
  if v_notes is not null and char_length(v_notes) > 500 then raise exception 'notes_too_long' using errcode = '22023'; end if;
  if cardinality(coalesce(p_must_visit, '{}')) > 20 or cardinality(coalesce(p_must_eat, '{}')) > 20 then
    raise exception 'too_many_items' using errcode = '22023';
  end if;
  if (select count(*) from public.ai_plan_requests where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.ai_plan_requests (user_id, place_id, destination, days, start_date, must_visit, must_eat, notes, lang, stats_ok)
  values (auth.uid(),
          (select id from public.places where id = p_place and level = 'city'),
          v_dest, p_days, p_start,
          public.ai_list_clean(p_must_visit), public.ai_list_clean(p_must_eat), v_notes,
          case when p_lang = 'en' then 'en' else 'zh' end,
          public.stats_ok(auth.uid()))
  returning id into v_id;
  -- 事件只記天數與城市主檔，不記使用者寫的文字
  perform public.emit('ai_plan_requested', null, jsonb_build_object('days', p_days, 'has_place', p_place is not null));
  return v_id;
end $$;

-- 匯出我的資料：加上 AI 排行程需求
create or replace function public.export_my_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = auth.uid()),
    'consents', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.created_at), '[]') from public.privacy_consents c where c.user_id = auth.uid()),
    'trips', (select coalesce(jsonb_agg(jsonb_build_object(
                'trip', to_jsonb(t),
                'days', (select coalesce(jsonb_agg(to_jsonb(d) order by d.day_index), '[]') from public.trip_days d where d.trip_id = t.id),
                'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.sort), '[]') from public.trip_items i where i.trip_id = t.id and i.deleted_at is null))), '[]')
              from public.trips t where t.owner_id = auth.uid() and t.deleted_at is null),
    'ai_plan_requests', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' order by r.created_at), '[]')
              from public.ai_plan_requests r where r.user_id = auth.uid())
  )
$$;

-- 營運統計（只給後台／SQL Editor，前端不能呼叫）：某城市或某目的地文字的熱門必去、必吃
-- 只計 stats_ok = true；同一人重複寫只算一次；少於 p_min 人提到的不列出（避免從少數人反推個人）
create or replace function public.ai_plan_top(p_kind text, p_destination text default null, p_place uuid default null,
                                              p_min int default 3, p_limit int default 50)
returns table (item text, people bigint) language sql stable security definer set search_path = '' as $$
  select min(x) as item, count(distinct r.user_id) as people
    from public.ai_plan_requests r,
         unnest(case when p_kind = 'eat' then r.must_eat else r.must_visit end) as x
   where r.stats_ok
     and (p_place is null or r.place_id = p_place)
     and (p_destination is null or lower(r.destination) = lower(btrim(p_destination)))
   group by lower(x)
  having count(distinct r.user_id) >= greatest(p_min, 1)
   order by people desc, item
   limit least(greatest(p_limit, 1), 500)
$$;

revoke execute on function public.ai_list_clean(text[]), public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text),
  public.ai_plan_top(text, text, uuid, int, int) from public, anon, authenticated;
grant execute on function public.submit_ai_plan(text, int, text[], text[], text, date, uuid, text) to authenticated;
-- export_my_data 重新建立後沿用原本的授權；保險起見再設一次
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
