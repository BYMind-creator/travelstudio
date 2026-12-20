\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- v32：分帳——開啟與試用、記一筆、分攤、約定匯率、結算、標記已轉、代記的人、卡片同步、權限、匯出與刪除
-- 共 33 節；標示「應拒絕」的地方合計 42 次（輸出裡的 ERROR 行數）
-- 金額是最小單位：TWD 兩位小數（10000 = TWD 100）、JPY 沒有小數
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('c0000000-0000-0000-0000-000000000001','an@x.com',false,'{}'),      -- 建立者 小安
 ('c0000000-0000-0000-0000-000000000002',null,true,'{}'),              -- 可編輯 阿哲（匿名旅伴）
 ('c0000000-0000-0000-0000-000000000003',null,true,'{}'),              -- 僅檢視 Mia（匿名旅伴）
 ('c0000000-0000-0000-0000-000000000004','st@x.com',false,'{}'),       -- 路人
 ('c0000000-0000-0000-0000-000000000005','b@x.com',false,'{}');        -- 另一位建立者
create temp table ctx(k text primary key, v text); grant all on ctx to authenticated, anon;
create or replace function pg_temp.c(k text) returns text language sql as $$ select v from ctx where ctx.k=c.k $$;
-- 記一筆（平均分攤）的簡寫：付款人與分攤名單用 ctx 的代號
create or replace function pg_temp.ex(p_trip text, p_title text, p_amount bigint, p_cur text, p_payer text, p_people text[], p_extra jsonb default '{}')
returns text language sql as $$
  select public.expense_save(pg_temp.c(p_trip)::uuid, jsonb_build_object('title', p_title, 'amount_minor', p_amount, 'currency', p_cur,
    'paid_by', pg_temp.c(p_payer), 'paid_on', current_date::text, 'split_mode', 'equal',
    'people', (select jsonb_agg(pg_temp.c(x)) from unnest(p_people) x)) || p_extra) ->> 'id' $$;
-- 某個幣別底下每個人的餘額，依名單順序
create or replace function pg_temp.bal(p_trip text, p_cur text) returns text language sql as $$
  select string_agg(b ->> 'balance', ',' order by o)
    from jsonb_array_elements(public.split_get(pg_temp.c(p_trip)::uuid) -> 'groups') g, jsonb_array_elements(g -> 'balances') with ordinality as t(b, o)
   where g ->> 'currency' = p_cur $$;

set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.record_consent(true,false) \g /dev/null
insert into ctx values ('trip', public.create_trip('京都 5 天 4 夜', null, '京都', current_date+30, current_date+34, '4'));
select public.update_trip(pg_temp.c('trip')::uuid, '{"base_currency":"TWD"}') \g /dev/null
insert into ctx values ('d1', (select id::text from public.trip_days where trip_id = pg_temp.c('trip')::uuid and day_index = 1));
insert into ctx values ('hotel', public.add_item(pg_temp.c('trip')::uuid, pg_temp.c('d1')::uuid, 'lodging', '町家旅宿')->>'id');
insert into ctx values ('train', public.add_item(pg_temp.c('trip')::uuid, pg_temp.c('d1')::uuid, 'activity', '嵐山小火車')->>'id');
select public.update_item(pg_temp.c('train')::uuid, '{"currency":"JPY","est_max_minor":4000,"paid_minor":1000}', '{}') \g /dev/null
insert into ctx values ('edit_tok', public.create_invite(pg_temp.c('trip')::uuid,'edit'));
insert into ctx values ('view_tok', public.create_invite(pg_temp.c('trip')::uuid,'view'));
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000002","is_anonymous":true}';
select public.record_consent(false,false) \g /dev/null
select public.join_invite(pg_temp.c('edit_tok'), '阿哲') \g /dev/null
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000003","is_anonymous":true}';
select public.record_consent(false,false) \g /dev/null
select public.join_invite(pg_temp.c('view_tok'), 'Mia') \g /dev/null
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000004","is_anonymous":false}';
select public.record_consent(true,false) \g /dev/null
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000005","is_anonymous":false}';
select public.record_consent(true,false) \g /dev/null
reset role;

\echo == 1 功能開關預設（應為 t|1|true）
select enabled || '|' || (value->>'free_trips') || '|' || (value->>'basic_free') from public.feature_flags where key = 'split';

\echo == 2 還沒開啟：成員讀到 enabled=false；記帳、路人讀取、非建立者開啟、匿名者查額度都被拒絕（應為 false|true|TWD，然後拒絕 4 次）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000002","is_anonymous":true}';
select (public.split_get(pg_temp.c('trip')::uuid)->>'enabled') || '|' || (public.split_get(pg_temp.c('trip')::uuid)->>'available') || '|' || (public.split_get(pg_temp.c('trip')::uuid)->>'base');
select public.expense_save(pg_temp.c('trip')::uuid, '{"title":"x","amount_minor":100,"currency":"TWD","paid_on":"2027-01-01"}');
select public.split_enable(pg_temp.c('trip')::uuid);
select public.split_quota();
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000004","is_anonymous":false}';
select public.split_get(pg_temp.c('trip')::uuid);

\echo == 3 建立者開啟：用掉一趟試用、完整等級；再按一次不變；額度剩 0（應為 full|true|true，full|true|false，1|1|0|false|true）
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select (r->>'tier') || '|' || (r->>'trial') || '|' || (r->>'changed') from public.split_enable(pg_temp.c('trip')::uuid) r;
select (r->>'tier') || '|' || (r->>'trial') || '|' || (r->>'changed') from public.split_enable(pg_temp.c('trip')::uuid) r;
select (q->>'free') || '|' || (q->>'used') || '|' || (q->>'left') || '|' || (q->>'entitled') || '|' || (q->>'basic_free') from public.split_quota() q;

\echo == 4 參與的人＝三位成員，依加入順序；me 只有自己（應為 3，an:owner:true,阿哲:editor:false,Mia:viewer:false；建立者的暱稱取自 Email）
select jsonb_array_length(public.split_get(pg_temp.c('trip')::uuid)->'people');
select string_agg((p->>'name') || ':' || (p->>'role') || ':' || (p->>'me'), ',' order by o) from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'people') with ordinality as t(p, o);
reset role;
insert into ctx select 'p' || ord, id::text from public.split_roster(pg_temp.c('trip')::uuid);

\echo == 5 平均分攤除不盡：TWD 100 分三人，餘數加在付款人（阿哲）身上（應為 3333,3334,3333）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into ctx values ('e1', pg_temp.ex('trip', '晚餐', 10000, 'TWD', 'p2', array['p1','p2','p3']));
reset role;
select string_agg(s.share_minor::text, ',' order by r.ord) from public.expense_shares s join public.split_roster(pg_temp.c('trip')::uuid) r on r.id = s.participant_id where s.expense_id = pg_temp.c('e1')::uuid;

\echo == 6 付款人不在分攤名單：餘數加在名單第一位（Mia 付、分給小安與阿哲，TWD 0.05 → 應為 3,2）；金額比人數少時 0 的那位不記（TWD 0.01 分兩人 → 應為 1 筆分攤）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into ctx values ('e2', pg_temp.ex('trip', '零錢', 5, 'TWD', 'p3', array['p2','p1']));
insert into ctx values ('e2b', pg_temp.ex('trip', '一分錢', 1, 'TWD', 'p3', array['p1','p2']));
reset role;
select string_agg(s.share_minor::text, ',' order by r.ord) from public.expense_shares s join public.split_roster(pg_temp.c('trip')::uuid) r on r.id = s.participant_id where s.expense_id = pg_temp.c('e2')::uuid;
select count(*) from public.expense_shares where expense_id = pg_temp.c('e2b')::uuid;

\echo == 7 自訂金額：合計不等於總額被拒絕；相等才收，0 的人不記（應拒絕 1 次，然後 7000,3000）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.expense_save(pg_temp.c('trip')::uuid, jsonb_build_object('title','伴手禮','amount_minor',10000,'currency','TWD','paid_by',pg_temp.c('p1'),'paid_on',current_date::text,'split_mode','custom',
  'shares', jsonb_build_array(jsonb_build_object('p',pg_temp.c('p1'),'minor',7000), jsonb_build_object('p',pg_temp.c('p2'),'minor',2000))));
insert into ctx values ('e3', public.expense_save(pg_temp.c('trip')::uuid, jsonb_build_object('title','伴手禮','amount_minor',10000,'currency','TWD','paid_by',pg_temp.c('p1'),'paid_on',current_date::text,'split_mode','custom',
  'shares', jsonb_build_array(jsonb_build_object('p',pg_temp.c('p1'),'minor',7000), jsonb_build_object('p',pg_temp.c('p2'),'minor',3000), jsonb_build_object('p',pg_temp.c('p3'),'minor',0))))->>'id');
reset role;
select string_agg(s.share_minor::text, ',' order by r.ord) from public.expense_shares s join public.split_roster(pg_temp.c('trip')::uuid) r on r.id = s.participant_id where s.expense_id = pg_temp.c('e3')::uuid;

\echo == 8 格式錯誤（應拒絕 8 次：名稱空白、名稱 61 字、金額 0、幣別錯、沒有日期、付款人不是這趟的人、沒有分攤的人、分攤名單有不存在的人）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select pg_temp.ex('trip', '  ', 100, 'TWD', 'p1', array['p1']);
select pg_temp.ex('trip', repeat('字', 61), 100, 'TWD', 'p1', array['p1']);
select pg_temp.ex('trip', 'x', 0, 'TWD', 'p1', array['p1']);
select pg_temp.ex('trip', 'x', 100, 'twd1', 'p1', array['p1']);
select pg_temp.ex('trip', 'x', 100, 'TWD', 'p1', array['p1'], '{"paid_on":""}');
select public.expense_save(pg_temp.c('trip')::uuid, jsonb_build_object('title','x','amount_minor',100,'currency','TWD','paid_by',gen_random_uuid(),'paid_on',current_date::text,'people',jsonb_build_array(pg_temp.c('p1'))));
select public.expense_save(pg_temp.c('trip')::uuid, jsonb_build_object('title','x','amount_minor',100,'currency','TWD','paid_by',pg_temp.c('p1'),'paid_on',current_date::text,'people','[]'::jsonb));
select public.expense_save(pg_temp.c('trip')::uuid, jsonb_build_object('title','x','amount_minor',100,'currency','TWD','paid_by',pg_temp.c('p1'),'paid_on',current_date::text,'people',jsonb_build_array(pg_temp.c('p1'), gen_random_uuid())));

\echo == 9 僅檢視（Mia）：可以記自己付的、改自己記的、刪自己記的；不能替別人記、不能改或刪別人記的（應為 t，t，然後拒絕 3 次，最後 1）
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000003","is_anonymous":true}';
insert into ctx values ('e4', pg_temp.ex('trip', 'Mia 的咖啡', 30000, 'TWD', 'p3', array['p1','p2','p3']));
select pg_temp.c('e4') is not null;
select pg_temp.ex('trip', 'Mia 的咖啡（改）', 30000, 'TWD', 'p3', array['p1','p2','p3'], jsonb_build_object('id', pg_temp.c('e4'))) = pg_temp.c('e4');
select pg_temp.ex('trip', '替別人記', 100, 'TWD', 'p1', array['p1']);
select pg_temp.ex('trip', '改別人的', 10000, 'TWD', 'p3', array['p1','p2','p3'], jsonb_build_object('id', pg_temp.c('e1')));
select public.expense_delete(pg_temp.c('e1')::uuid);
insert into ctx values ('e4x', pg_temp.ex('trip', '記錯的', 100, 'TWD', 'p3', array['p3']));
select public.expense_delete(pg_temp.c('e4x')::uuid) \g /dev/null
reset role;
select count(*) from public.expenses where id = pg_temp.c('e4x')::uuid and deleted_at is not null;

\echo == 10 目前的餘額（TWD）：全員相加是 0（應為 -10337,-6336,16673 與 0）
-- e1 晚餐 10000 阿哲付（3333,3334,3333）；e2 零錢 5 Mia 付（小安 3、阿哲 2）；e2b 1 Mia 付（小安 1）；e3 伴手禮 10000 小安付（7000,3000）；e4 咖啡 30000 Mia 付（各 10000）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select pg_temp.bal('trip', 'TWD');
select (select sum((b->>'balance')::bigint) from jsonb_array_elements(g->'balances') b) from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'groups') g;

\echo == 11 外幣沒有匯率：日圓自己一組、不合併（應為 2 組：TWD、JPY；JPY 餘額 2000,-2000,0）
insert into ctx values ('e5', pg_temp.ex('trip', '嵐山小火車', 4000, 'JPY', 'p1', array['p1','p2'], jsonb_build_object('item_id', pg_temp.c('train'))));
select string_agg(g->>'currency', ',' order by o) from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'groups') with ordinality as t(g, o);
select pg_temp.bal('trip', 'JPY');

\echo == 12 填約定匯率 1 JPY = 0.21 TWD：併進主要幣別，JPY 4000 = TWD 840（應為 1 組，84000，TWD 餘額 31663,-48336,16673）
select public.fx_rate_set(pg_temp.c('trip')::uuid, 'jpy', 0.21) \g /dev/null
select jsonb_array_length(public.split_get(pg_temp.c('trip')::uuid)->'groups');
select e->>'base_minor' from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'expenses') e where e->>'id' = pg_temp.c('e5');
select pg_temp.bal('trip', 'TWD');

\echo == 13 實際入帳金額蓋過匯率：JPY 96000 實際入帳 TWD 20480（應為 2048000）；主要幣別的支出填了實際入帳會被忽略（應為 t）
insert into ctx values ('e6', pg_temp.ex('trip', '町家旅宿 4 晚', 96000, 'JPY', 'p2', array['p1','p2','p3'], jsonb_build_object('settle_minor', 2048000, 'item_id', pg_temp.c('hotel'))));
select e->>'base_minor' from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'expenses') e where e->>'id' = pg_temp.c('e6');
insert into ctx values ('e6b', pg_temp.ex('trip', '台幣的', 100, 'TWD', 'p1', array['p1'], '{"settle_minor": 999}'));
reset role;
select settle_minor is null from public.expenses where id = pg_temp.c('e6b')::uuid;

\echo == 14 換算的尾差：JPY 100（34,33,33）× 0.2133 = TWD 21.33，尾差給付款人（應為 727,703,703）；每一筆換算後的分攤合計都等於總額（應為 0）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.fx_rate_set(pg_temp.c('trip')::uuid, 'JPY', 0.2133) \g /dev/null
insert into ctx values ('e7', pg_temp.ex('trip', '零食', 100, 'JPY', 'p1', array['p1','p2','p3']));
reset role;
select string_agg(l.minor::text, ',' order by r.ord) from public.split_lines(pg_temp.c('trip')::uuid) l join public.split_roster(pg_temp.c('trip')::uuid) r on r.id = l.pid where l.expense_id = pg_temp.c('e7')::uuid and l.kind = 'share';
select count(*) from (select expense_id, sum(minor) filter (where kind = 'paid') p, sum(minor) filter (where kind = 'share') s from public.split_lines(pg_temp.c('trip')::uuid) group by 1) x where p is distinct from s;

\echo == 15 建議轉帳：筆數不超過人數減 1；照著全部標記已轉之後全員歸零（應為 t，然後 0,0,0）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.fx_rate_set(pg_temp.c('trip')::uuid, 'JPY', 0.21) \g /dev/null
select jsonb_array_length(g->'transfers') <= 2 from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'groups') g;
select public.settlement_mark(pg_temp.c('trip')::uuid, (x->>'from')::uuid, (x->>'to')::uuid, (x->>'amount_minor')::bigint, 'TWD')
  from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'groups'->0->'transfers') x \g /dev/null
select pg_temp.bal('trip', 'TWD');

\echo == 16 標記已轉的權限：路人、不是雙方也不是建立者的成員不能標記或取消；雙方之一可以（應拒絕 3 次，然後 t）
reset role;
insert into ctx values ('s1', (select id::text from public.settlements where trip_id = pg_temp.c('trip')::uuid order by created_at limit 1));
insert into ctx values ('s1_from', (select from_participant::text from public.settlements where id = pg_temp.c('s1')::uuid));
insert into ctx values ('s1_to', (select to_participant::text from public.settlements where id = pg_temp.c('s1')::uuid));
insert into ctx values ('s1_other', (select id::text from public.split_roster(pg_temp.c('trip')::uuid) where id::text not in (pg_temp.c('s1_from'), pg_temp.c('s1_to')) limit 1));
insert into ctx values ('s1_other_uid', (select user_id::text from public.split_roster(pg_temp.c('trip')::uuid) where id::text = pg_temp.c('s1_other')));
insert into ctx values ('s1_from_uid', (select user_id::text from public.split_roster(pg_temp.c('trip')::uuid) where id::text = pg_temp.c('s1_from')));
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000004","is_anonymous":false}';
select public.settlement_mark(pg_temp.c('trip')::uuid, pg_temp.c('p2')::uuid, pg_temp.c('p1')::uuid, 100, 'TWD');
-- 第三個人（不是這筆的雙方）：如果剛好是建立者就改用另一筆驗證，所以這裡直接用一筆與 Mia 無關的轉帳
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000003","is_anonymous":true}';
select public.settlement_mark(pg_temp.c('trip')::uuid, pg_temp.c('p2')::uuid, pg_temp.c('p1')::uuid, 100, 'TWD');
select public.settlement_mark(pg_temp.c('trip')::uuid, pg_temp.c('p3')::uuid, pg_temp.c('p3')::uuid, 100, 'TWD');
select (public.settlement_mark(pg_temp.c('trip')::uuid, pg_temp.c('p3')::uuid, pg_temp.c('p1')::uuid, 100, 'TWD')->>'id') is not null;

\echo == 17 取消標記：建立者可以取消任何一筆；取消後餘額回來（應為 -100,0,100）
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select pg_temp.bal('trip', 'TWD');
select public.settlement_undo(id) from (select (s->>'id')::uuid as id from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'settlements') s) x \g /dev/null
\echo （全部取消後，應回到 -649617,1316303,-666686）
select pg_temp.bal('trip', 'TWD');

\echo == 18 卡片同步：連到卡片、幣別相同的支出合計寫回已付金額與實際花費；刪掉其中一筆會重算；幣別不同的不動（應為 4000|4000，6000|6000，4000|4000，然後旅宿卡片是空的 t）
reset role;
select paid_minor || '|' || actual_minor from public.trip_items where id = pg_temp.c('train')::uuid;
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into ctx values ('e8', pg_temp.ex('trip', '小火車加購', 2000, 'JPY', 'p1', array['p1'], jsonb_build_object('item_id', pg_temp.c('train'))));
reset role;
select paid_minor || '|' || actual_minor from public.trip_items where id = pg_temp.c('train')::uuid;
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.expense_delete(pg_temp.c('e8')::uuid) \g /dev/null
reset role;
select paid_minor || '|' || actual_minor from public.trip_items where id = pg_temp.c('train')::uuid;
select paid_minor is null and actual_minor is null from public.trip_items where id = pg_temp.c('hotel')::uuid;

\echo == 19 代記沒加入的人：只有建立者能加，填代稱；代稱不能空白、不能重複；可以改代稱；有用到的不能移除、沒用到的可以（應為 小朋，拒絕 3 次，阿嬤→外婆，然後拒絕 1 次，最後剩 1 位代記的人）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into ctx values ('g1', public.participant_add(pg_temp.c('trip')::uuid, ' 小朋 ')->>'id');
select label from jsonb_to_recordset(public.split_get(pg_temp.c('trip')::uuid)->'people') as x(id text, label text) where id = pg_temp.c('g1');
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000002","is_anonymous":true}';
select public.participant_add(pg_temp.c('trip')::uuid, '阿嬤');
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.participant_add(pg_temp.c('trip')::uuid, '小朋');
select public.participant_add(pg_temp.c('trip')::uuid, '   ');
insert into ctx values ('g2', public.participant_add(pg_temp.c('trip')::uuid, '阿嬤')->>'id');
select public.participant_rename(pg_temp.c('g2')::uuid, '外婆') \g /dev/null
select '阿嬤→' || label from jsonb_to_recordset(public.split_get(pg_temp.c('trip')::uuid)->'people') as x(id text, label text) where id = pg_temp.c('g2');
insert into ctx values ('e9', pg_temp.ex('trip', '孩子的門票', 20000, 'TWD', 'p1', array['p1','g1']));
select public.participant_remove(pg_temp.c('g1')::uuid);
select public.participant_remove(pg_temp.c('g2')::uuid) \g /dev/null
reset role;
select count(*) from public.trip_participants where trip_id = pg_temp.c('trip')::uuid and label is not null;

\echo == 20 帳本有支出之後不能換主要幣別（應拒絕 1 次）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.update_trip(pg_temp.c('trip')::uuid, '{"base_currency":"JPY"}');

\echo == 21 第二趟：試用用完，基本等級。外幣、自訂金額、實際入帳、代記的人、匯率、下載 CSV 都是付費牆；主要幣別平均分攤可以用（應為 basic|false，拒絕 5 次，然後 t）
insert into ctx values ('trip2', public.create_trip('第二趟', null, '台南', current_date+60, current_date+61, '2'));
select public.update_trip(pg_temp.c('trip2')::uuid, '{"base_currency":"TWD"}') \g /dev/null
select (r->>'tier') || '|' || (r->>'trial') from public.split_enable(pg_temp.c('trip2')::uuid) r;
reset role;
insert into ctx values ('q1', (select id::text from public.trip_participants where trip_id = pg_temp.c('trip2')::uuid));
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select pg_temp.ex('trip2', '外幣', 100, 'JPY', 'q1', array['q1']);
select public.expense_save(pg_temp.c('trip2')::uuid, jsonb_build_object('title','自訂','amount_minor',100,'currency','TWD','paid_by',pg_temp.c('q1'),'paid_on',current_date::text,'split_mode','custom','shares',jsonb_build_array(jsonb_build_object('p',pg_temp.c('q1'),'minor',100))));
select public.participant_add(pg_temp.c('trip2')::uuid, '小孩');
select public.fx_rate_set(pg_temp.c('trip2')::uuid, 'JPY', 0.21);
select public.split_export(pg_temp.c('trip2')::uuid);
select pg_temp.ex('trip2', '牛肉湯', 30000, 'TWD', 'q1', array['q1']) is not null;

\echo == 22 basic_free 關掉：沒試用、沒開通的人開不了（應拒絕 1 次）；手動開通之後可以開、舊的基本行程升成完整（應為 full|false，full|false|true，entitled true）
reset role;
update public.feature_flags set value = value || '{"basic_free": false}' where key = 'split';
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into ctx values ('trip3', public.create_trip('第三趟', null, '花蓮', current_date+90, current_date+91, '2'));
select public.update_trip(pg_temp.c('trip3')::uuid, '{"base_currency":"TWD"}') \g /dev/null
select public.split_enable(pg_temp.c('trip3')::uuid);
reset role;
select public.split_grant('AN@x.com') \g /dev/null
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select (r->>'tier') || '|' || (r->>'trial') from public.split_enable(pg_temp.c('trip3')::uuid) r;
select (r->>'tier') || '|' || (r->>'trial') || '|' || (r->>'changed') from public.split_enable(pg_temp.c('trip2')::uuid) r;
select 'entitled ' || (public.split_quota()->>'entitled');

\echo == 23 功能開關關掉：新的行程開不了，已開啟的照常使用（應拒絕 1 次，然後 t）
reset role;
update public.feature_flags set enabled = false, value = value || '{"basic_free": true}' where key = 'split';
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
insert into ctx values ('trip4', public.create_trip('第四趟', null, '台東', current_date+120, current_date+121, '2'));
select public.update_trip(pg_temp.c('trip4')::uuid, '{"base_currency":"TWD"}') \g /dev/null
select public.split_enable(pg_temp.c('trip4')::uuid);
select pg_temp.ex('trip2', '虱目魚粥', 12000, 'TWD', 'q1', array['q1']) is not null;
reset role;
update public.feature_flags set enabled = true where key = 'split';

\echo == 24 沒設主要幣別的行程開不了（應拒絕 1 次）
update public.trips set base_currency = null where id = pg_temp.c('trip4')::uuid;
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.split_enable(pg_temp.c('trip4')::uuid);

\echo == 25 另一位建立者有自己的一趟試用（應為 full|true）；取消開通（應為 分帳已取消開通：an@x.com）
set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000005","is_anonymous":false}';
insert into ctx values ('trip5', public.create_trip('別人的行程', null, '東京', current_date+30, current_date+31, '2'));
select public.update_trip(pg_temp.c('trip5')::uuid, '{"base_currency":"JPY"}') \g /dev/null
select (r->>'tier') || '|' || (r->>'trial') from public.split_enable(pg_temp.c('trip5')::uuid) r;
reset role;
select public.split_revoke('an@x.com');

\echo == 26 前端不能直接讀寫帳本的資料表，也不能呼叫內部與營運函式（應拒絕 6 次）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select count(*) from public.expenses;
select count(*) from public.trip_participants;
insert into public.settlements (trip_id, from_participant, to_participant, amount_minor, currency) values (pg_temp.c('trip')::uuid, pg_temp.c('p1')::uuid, pg_temp.c('p2')::uuid, 1, 'TWD');
select public.split_grant('st@x.com');
select * from public.split_lines(pg_temp.c('trip')::uuid);
select public.split_sync_item(pg_temp.c('train')::uuid);

\echo == 27 沒登入的人什麼都不能做（應拒絕 2 次）；公開閱讀的行程資料裡沒有帳本（應為 t）
set role anon; set request.jwt.claims = '{"role":"anon"}';
select public.split_get(pg_temp.c('trip')::uuid);
select public.expense_save(pg_temp.c('trip')::uuid, '{}');
reset role;
update public.trips set visibility = 'link' where id = pg_temp.c('trip')::uuid;
set role anon; set request.jwt.claims = '{"role":"anon"}';
select public.get_trip(pg_temp.c('trip')::uuid)::text !~ '(expense|split|settle|participant)';
reset role;

\echo == 28 匯出我的資料：Mia 拿到她付的或分攤的支出，含自己的分攤金額（應為 true|true）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000003","is_anonymous":true}';
select (jsonb_array_length(public.export_my_data()->'expenses') >= 3) || '|' || exists (select 1 from jsonb_array_elements(public.export_my_data()->'expenses') e where e->>'title' = 'Mia 的咖啡（改）' and e->>'paid_by_me' = 'true' and e->>'my_share_minor' = '10000');
reset role;

\echo == 29 事件只記結構，不記金額與名稱（應為 expense_added|foreign,linked,mode,people 與 f）
select name || '|' || (select string_agg(k, ',' order by k) from jsonb_object_keys(props) k) from public.domain_events where name = 'expense_added' order by id limit 1;
select exists (select 1 from public.domain_events where (name like 'split%' or name in ('expense_added','settlement_marked')) and props::text ~ '(晚餐|咖啡|amount|title)');

\echo == 30 開放時通知我、付費說明事件（應為 t，t，split_paywall_viewed|1）
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.split_paid_notify(true, 'zh');
select (public.split_quota()->>'notify')::boolean;
select public.log_event('split_paywall_viewed', pg_temp.c('trip2')::uuid, '{"what":"fx"}') \g /dev/null
reset role;
select name || '|' || count(*) from public.domain_events where name = 'split_paywall_viewed' group by name;

\echo == 31 成員刪除帳號：帳還在、名字不見，全員餘額仍然相加為 0（應為 true|true，然後 0）
delete from auth.users where id = 'c0000000-0000-0000-0000-000000000002';
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select (p->>'name' is null) || '|' || (p->>'gone') from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'people') p where p->>'id' = pg_temp.c('p2');
select sum((b->>'balance')::bigint) from jsonb_array_elements(public.split_get(pg_temp.c('trip')::uuid)->'groups') g, jsonb_array_elements(g->'balances') b;

\echo == 32 上限：每趟 30 位參與的人、500 筆支出（應拒絕 2 次）
reset role;
insert into public.trip_participants (trip_id, label) select pg_temp.c('trip2')::uuid, '旅伴' || g from generate_series(1, 29) g;
insert into public.expenses (trip_id, title, amount_minor, currency, paid_by, paid_on, split_mode)
  select pg_temp.c('trip2')::uuid, '第' || g || '筆', 100, 'TWD', pg_temp.c('q1')::uuid, current_date, 'equal' from generate_series(1, 498) g;
set role authenticated; set request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001","is_anonymous":false}';
select public.participant_add(pg_temp.c('trip2')::uuid, '第 31 位');
select pg_temp.ex('trip2', '第 501 筆', 100, 'TWD', 'q1', array['q1']);
reset role;

\echo == 33 行程刪除：帳本跟著刪（應為 0|0|0）
delete from public.trips where id = pg_temp.c('trip2')::uuid;
select (select count(*) from public.expenses where trip_id = pg_temp.c('trip2')::uuid) || '|' || (select count(*) from public.trip_participants where trip_id = pg_temp.c('trip2')::uuid) || '|' || (select count(*) from public.trip_split where trip_id = pg_temp.c('trip2')::uuid);
