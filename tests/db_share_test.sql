\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- 分享連結頁：副標與重要小紙條的寫入、權限、遮蔽、事件
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','owner@gmail.com',false,'{"full_name":"小明"}'),
 ('22222222-2222-2222-2222-222222222222',null,true,'{}'),
 ('44444444-4444-4444-4444-444444444444','stranger@gmail.com',false,'{"name":"路人"}');
create temp table ctx(k text primary key, v text); grant all on ctx to authenticated, anon;
create or replace function pg_temp.c(k text) returns text language sql as $$ select v from ctx where ctx.k=c.k $$;

set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
select public.record_consent(true,false) \g /dev/null
insert into ctx values ('trip', public.create_trip('釜山慢遊', (select id from public.places where slug='pus'), '釜山', current_date+30, current_date+34, '3'));
insert into ctx values ('d1', (select id::text from public.trip_days where trip_id=pg_temp.c('trip')::uuid and day_index=1));
insert into ctx values ('a', public.add_item(pg_temp.c('trip')::uuid, pg_temp.c('d1')::uuid, 'food', '海雲台烤肉')->>'id');
select public.update_item(pg_temp.c('a')::uuid, '{"booking_status":"booked","booking_code":"BBQ-7788","currency":"KRW","est_max_minor":90000,"paid_minor":30000}', '{}') \g /dev/null
insert into ctx values ('edit_tok', public.create_invite(pg_temp.c('trip')::uuid,'edit'));

\echo == 1 新行程的預設值：副標是空的、小紙條 0 則
select share_subtitle is null, coalesce(array_length(share_notes,1),0) from public.trips where id=pg_temp.c('trip')::uuid;

\echo == 2 建立者設定副標與小紙條：前後空白去掉、空行略過、順序保留
select public.set_share_page(pg_temp.c('trip')::uuid, '  冬日海景小旅行  ', array['交通：建議買 Visit Busan Pass', '   ', '  天氣：海邊風大，帶薄外套 ', '', '記得帶護照']);
select share_subtitle, array_length(share_notes,1), share_notes[1], share_notes[2], share_notes[3] from public.trips where id=pg_temp.c('trip')::uuid;

\echo == 3 副標留空 → 存成 null（前端改用自動副標）；小紙條傳 null → 清空
select public.set_share_page(pg_temp.c('trip')::uuid, '   ', null);
select share_subtitle is null, coalesce(array_length(share_notes,1),0) from public.trips where id=pg_temp.c('trip')::uuid;

\echo == 4 超過上限（應拒絕 3 次：invalid_subtitle、too_many_notes、note_too_long）
select public.set_share_page(pg_temp.c('trip')::uuid, repeat('字', 41), '{}');
select public.set_share_page(pg_temp.c('trip')::uuid, null, (select array_agg('第' || g || '則') from generate_series(1,13) g));
select public.set_share_page(pg_temp.c('trip')::uuid, null, array[repeat('字', 61)]);
\echo == 5 剛好在上限內可以存（副標 40 字、12 則、每則 60 字）
select public.set_share_page(pg_temp.c('trip')::uuid, repeat('字', 40), (select array_agg(repeat('字', 60)) from generate_series(1,12) g)) ->> 'share_subtitle' = repeat('字', 40);
select char_length(share_subtitle), array_length(share_notes,1), char_length(share_notes[12]) from public.trips where id=pg_temp.c('trip')::uuid;
select public.set_share_page(pg_temp.c('trip')::uuid, '冬日海景小旅行', array['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套']) \g /dev/null

\echo == 6 事件只記有沒有副標與則數，不記內容
reset role;
select count(*), bool_and(props ? 'has_subtitle' and props ? 'notes'), bool_or(props::text like '%Visit Busan%' or props::text like '%冬日%')
  from public.domain_events where name = 'share_page_set' and trip_id = pg_temp.c('trip')::uuid;
select props from public.domain_events where name = 'share_page_set' and trip_id = pg_temp.c('trip')::uuid order by created_at desc limit 1;

\echo == 7 可編輯的旅伴不能改分享頁（應拒絕：forbidden）
set role authenticated; set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":true}';
select public.record_consent(false,false) \g /dev/null
select public.join_invite(pg_temp.c('edit_tok'), 'Amy') \g /dev/null
select public.set_share_page(pg_temp.c('trip')::uuid, 'hack', '{}');
\echo == 8 旅伴讀得到副標、小紙條，也讀得到訂位代碼與已付金額
select t->'trip'->>'share_subtitle', jsonb_array_length(t->'trip'->'share_notes'), t->'items'->0->>'booking_code', t->'items'->0->>'paid_minor', t->>'role'
  from (select public.get_trip(pg_temp.c('trip')::uuid) t) x;
reset role;

\echo == 9 不公開時，路人與未登入都打不開（應拒絕 2 次）
set role authenticated; set request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","is_anonymous":false}';
select public.get_trip(pg_temp.c('trip')::uuid);
reset role; set role anon; set request.jwt.claims = '';
select public.get_trip(pg_temp.c('trip')::uuid);
reset role;

\echo == 10 改成「知道連結可看」：路人與未登入讀得到副標與小紙條，但沒有訂位代碼、已付金額、備忘；成員只剩建立者暱稱
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
select public.set_visibility(pg_temp.c('trip')::uuid, 'link') \g /dev/null
reset role; set role authenticated; set request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","is_anonymous":false}';
select t->'trip'->>'share_subtitle', t->'trip'->'share_notes'->>0, t->'items'->0 ? 'booking_code', t->'items'->0 ? 'paid_minor', t->>'role' is null, jsonb_array_length(t->'members') as owner_only, jsonb_array_length(t->'memos') as memos
  from (select public.get_trip(pg_temp.c('trip')::uuid) t) x;
reset role; set role anon; set request.jwt.claims = '';
select t->'trip'->>'share_subtitle', jsonb_array_length(t->'trip'->'share_notes'), t->'items'->0 ? 'booking_code', t::text like '%BBQ-7788%'
  from (select public.get_trip(pg_temp.c('trip')::uuid) t) x;

\echo == 11 路人、未登入不能改分享頁；也不能直接改資料表（應拒絕 3 次；資料不變）
select public.set_share_page(pg_temp.c('trip')::uuid, 'hack', '{}');
reset role; set role authenticated; set request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","is_anonymous":false}';
select public.set_share_page(pg_temp.c('trip')::uuid, 'hack', '{}');
update public.trips set share_subtitle = 'hack' where id = pg_temp.c('trip')::uuid;
reset role;
select share_subtitle, array_length(share_notes,1) from public.trips where id=pg_temp.c('trip')::uuid;

\echo == 12 複製行程不會帶走副標與小紙條（新的行程自己設定）
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
insert into ctx values ('copy', public.copy_trip(pg_temp.c('trip')::uuid));
select share_subtitle is null, coalesce(array_length(share_notes,1),0), origin from public.trips where id=pg_temp.c('copy')::uuid;
reset role;
