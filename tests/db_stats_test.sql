\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- v20：統計改為預設加入、可關閉；條款改版重新同意時沿用上次選擇
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('c0000000-0000-0000-0000-000000000001','new@x.com',false,'{}'),
 ('c0000000-0000-0000-0000-000000000002','out@x.com',false,'{}'),
 ('c0000000-0000-0000-0000-000000000003','old@x.com',false,'{}'),
 ('c0000000-0000-0000-0000-000000000004','late@x.com',false,'{}');
\echo == 1 預設開關存在且開啟（應為 t）
select enabled from public.feature_flags where key = 'stats_default';
set role authenticated;
\echo == 2 新使用者同意時沒指定統計 → 依預設加入（應為 t、default）
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001"}';
select public.record_consent(null, false);
reset role;
select public.stats_ok('c0000000-0000-0000-0000-000000000001');
select props->>'stats_source' from public.domain_events where user_id = 'c0000000-0000-0000-0000-000000000001' and name = 'consent_recorded';
set role authenticated;
\echo == 3 關閉統計後，條款改版重新同意不會被打開（應為 f、f）
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000002"}';
select public.record_consent(null, false);
select public.set_stats_consent(false);
reset role;
select public.stats_ok('c0000000-0000-0000-0000-000000000002');
update public.feature_flags set value = '"2027-01-01"' where key = 'terms_version';
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000002"}';
select public.record_consent(null, false);
reset role;
select public.stats_ok('c0000000-0000-0000-0000-000000000002');
\echo == 4 舊版曾明確不勾的人，重新同意後維持不加入（應為 f）
insert into public.privacy_consents (user_id, purpose, granted, terms_version) values ('c0000000-0000-0000-0000-000000000003', 'stats', false, '2026-11-08');
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000003"}';
select public.record_consent(null, false);
reset role;
select public.stats_ok('c0000000-0000-0000-0000-000000000003');
\echo == 5 設定頁明確傳值照記錄（應為 t）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000003"}';
select public.set_stats_consent(true);
reset role;
select public.stats_ok('c0000000-0000-0000-0000-000000000003');
\echo == 6 律師不同意時關掉預設 → 新使用者預設不加入（應為 f）
update public.feature_flags set enabled = false where key = 'stats_default';
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000004"}';
select public.record_consent(null, false);
reset role;
select public.stats_ok('c0000000-0000-0000-0000-000000000004');
\echo == 7 未登入不能呼叫、傳 null 被拒（應拒絕 2 次）
set role anon; set request.jwt.claims = '{"role":"anon"}';
select public.set_stats_consent(false);
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000004"}';
select public.set_stats_consent(null);
reset role;
