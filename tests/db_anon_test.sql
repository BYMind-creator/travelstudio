\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- v14：匿名帳號 12 個月無活動清理（規格書 12.3 #8）
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001',null,true,'{}'),     -- 舊匿名，沒有任何活動 → 刪
 ('a0000000-0000-0000-0000-000000000002',null,true,'{}'),     -- 舊匿名，最近打開過行程 → 留
 ('a0000000-0000-0000-0000-000000000003',null,true,'{}'),     -- 舊匿名，最近有寫入事件 → 留
 ('a0000000-0000-0000-0000-000000000004',null,true,'{}'),     -- 新匿名 → 留
 ('a0000000-0000-0000-0000-000000000005','old@gmail.com',false,'{"full_name":"老用戶"}');  -- 舊正式帳號 → 留
update public.profiles set created_at = now() - interval '400 days'
 where id in ('a0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000005');
update public.profiles set last_seen_at = now() - interval '10 days' where id = 'a0000000-0000-0000-0000-000000000002';
insert into public.domain_events (name, user_id, is_anonymous) values ('item_added', 'a0000000-0000-0000-0000-000000000003', true);

\echo == 1 前端不能呼叫清理函式（應拒絕 2 次）
set role anon; set request.jwt.claims = '{"role":"anon"}';
select public.purge_inactive_anonymous(365);
set role authenticated; set request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000004","is_anonymous":true}';
select public.purge_inactive_anonymous(365);
\echo == 2 登入的人可以記錄活動；一天內重複呼叫不再更新（應為 t、t）
select public.touch_activity();
reset role;
select last_seen_at is not null from public.profiles where id = 'a0000000-0000-0000-0000-000000000004';
update public.profiles set last_seen_at = now() - interval '2 hours' where id = 'a0000000-0000-0000-0000-000000000004';
set role authenticated; set request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000004","is_anonymous":true}';
select public.touch_activity();
reset role;
select last_seen_at < now() - interval '1 hour' from public.profiles where id = 'a0000000-0000-0000-0000-000000000004';
\echo == 3 天數太短會被拒絕（應拒絕：invalid_days）
select public.purge_inactive_anonymous(7);
\echo == 4 清理：只刪第 1 個（應為 1）；剩下 2、3、4、5；稽核紀錄 1 筆
select public.purge_inactive_anonymous(365);
select string_agg(right(id::text, 1), ',' order by id) from auth.users where id::text like 'a0000000-%';
select action || '|' || target from public.audit_events where action = 'anonymous_purged';
\echo == 5 再執行一次沒有可刪的（應為 0），不會多記稽核
select public.purge_inactive_anonymous(365);
select count(*) from public.audit_events where action = 'anonymous_purged';
