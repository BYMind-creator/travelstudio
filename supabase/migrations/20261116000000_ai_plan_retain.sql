-- AI 幫你排行程：需求資料保留與統計範圍（2026-11-16 決定，條款由律師配合修改）
--
-- 1. 刪除帳號（含匿名帳號自動清理）時，需求不再一起刪除：
--      * user_id 清空，需求與帳號脫鉤
--      * 「其他想法」（notes）是自由輸入，可能寫到姓名、聯絡方式等個資，一併清空
--      * 目的地、天數、出發日、必去、必吃、語言、城市主檔保留
-- 2. 熱門必去／必吃改為計入所有需求，不再看送出當下的統計設定（stats_ok）。
--    stats_ok 欄位保留，仍記錄送出當下的設定，只是統計不再以它篩選。
--    「同一人只算一次」與「少於門檻人數不列」維持：已脫鉤的需求每筆各算一人。

alter table public.ai_plan_requests alter column user_id drop not null;
alter table public.ai_plan_requests drop constraint ai_plan_requests_user_id_fkey;
alter table public.ai_plan_requests
  add constraint ai_plan_requests_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;

-- 帳號刪除時由外鍵把 user_id 設成 null；這個觸發器在同一次更新裡把 notes 清掉
create or replace function public.ai_plan_detach() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.user_id is null and old.user_id is not null then
    new.notes := null;
    new.detached_at := now();
  end if;
  return new;
end $$;

alter table public.ai_plan_requests add column detached_at timestamptz;   -- 與帳號脫鉤的時間；null 表示仍屬於某個帳號

create trigger ai_plan_requests_detach
  before update of user_id on public.ai_plan_requests
  for each row execute function public.ai_plan_detach();

drop index if exists public.ai_plan_requests_place_idx;
create index ai_plan_requests_place_idx on public.ai_plan_requests (place_id);

-- 統計：所有需求都計入；同一人只算一次（已脫鉤的需求以需求本身為單位）
create or replace function public.ai_plan_top(p_kind text, p_destination text default null, p_place uuid default null,
                                              p_min int default 3, p_limit int default 50)
returns table (item text, people bigint) language sql stable security definer set search_path = '' as $$
  select min(x) as item, count(distinct coalesce(r.user_id, r.id)) as people
    from public.ai_plan_requests r,
         unnest(case when p_kind = 'eat' then r.must_eat else r.must_visit end) as x
   where (p_place is null or r.place_id = p_place)
     and (p_destination is null or lower(r.destination) = lower(btrim(p_destination)))
   group by lower(x)
  having count(distinct coalesce(r.user_id, r.id)) >= greatest(p_min, 1)
   order by people desc, item
   limit least(greatest(p_limit, 1), 500)
$$;

revoke execute on function public.ai_plan_top(text, text, uuid, int, int) from public, anon, authenticated;
revoke execute on function public.ai_plan_detach() from public, anon, authenticated;
