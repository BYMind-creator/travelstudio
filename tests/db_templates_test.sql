\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- 起步模板：建立、清單、套用（改日期）、探索區排除、權限
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','templates@example.com',false,'{"full_name":"Travel Studio"}'),
 ('11111111-1111-1111-1111-111111111111','owner@gmail.com',false,'{"full_name":"小明"}'),
 ('22222222-2222-2222-2222-222222222222',null,true,'{}');
create temp table ctx(k text primary key, v text); grant all on ctx to authenticated, anon;

\echo == 1 建立模板（應為 10）
\i supabase/seed/templates.sql
select count(*) from public.trip_templates;
\echo == 2 重複執行不會重複建立（仍為 10）
\i supabase/seed/templates.sql
select count(*) from public.trip_templates;
\echo == 3 模板行程：公開、origin=platform、天數與卡片數
select t.title, t.visibility, t.origin, (t.end_date - t.start_date + 1) as days,
       (select count(*) from public.trip_items i where i.trip_id = t.id) as items,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.booking_status = 'todo') as todo
from public.trips t join public.trip_templates m on m.trip_id = t.id order by m.sort;
insert into ctx select 'tpl', t.id::text from public.trips t where t.title = '香港市區＋迪士尼';
insert into ctx select 'tpl2', t.id::text from public.trips t where t.title = '釜山·大邱·慶州';

\echo == 4 未登入也能看模板清單（10 份，依 sort）
set role anon; set request.jwt.claims = '{"role":"anon"}';
select title, place_slug, days, blurb_zh from public.template_trips();
\echo == 5 未登入可以唯讀打開模板（看行程）：天數與卡片數
select jsonb_array_length(public.get_trip((select v::uuid from ctx where k='tpl')) -> 'days'),
       jsonb_array_length(public.get_trip((select v::uuid from ctx where k='tpl')) -> 'items');
\echo == 6 探索區不列模板（應為 0）
select count(*) from public.public_trips('likes', 50);
\echo == 7 前端不能直接讀寫模板登錄表、不能呼叫營運函式（應全部被拒）
select count(*) from public.trip_templates;
insert into public.trip_templates (trip_id) values ((select v::uuid from ctx where k='tpl'));
select public.seed_template('11111111-1111-1111-1111-111111111111', '{}');
select public.register_template((select v::uuid from ctx where k='tpl'), 'x');
\echo == 8 未登入不能套用（應拒絕）
select public.use_template((select v::uuid from ctx where k='tpl'), '2027-05-01');

\echo == 9 匿名旅伴不能套用（google_required）
set role authenticated; set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","is_anonymous":true}';
select public.use_template((select v::uuid from ctx where k='tpl'), '2027-05-01');
\echo == 10 未同意不能套用（consent_required）
set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
select public.use_template((select v::uuid from ctx where k='tpl'), '2027-05-01');
\echo == 11 沒選日期（invalid_dates）、不是模板的行程（template_not_found）
select public.record_consent(true,false);
select public.use_template((select v::uuid from ctx where k='tpl'), null);
insert into ctx values ('mine', public.create_trip('我的行程', (select id from public.places where slug='bkk'), '曼谷', '2027-06-01', '2027-06-03', '2'));
select public.use_template((select v::uuid from ctx where k='mine'), '2027-05-01');
\echo == 12 套用模板：出發日 2027-05-01 → 5 天，日期整份平移
insert into ctx values ('copy', public.use_template((select v::uuid from ctx where k='tpl'), '2027-05-01'));
select title, start_date, end_date, days, role from public.my_trips() where id = (select v::uuid from ctx where k='copy');
select string_agg(day_index || ':' || date, ' ' order by day_index) from public.trip_days where trip_id = (select v::uuid from ctx where k='copy');
\echo == 13 套用後：卡片數相同、固定時間保留、小標保留
select (select count(*) from public.trip_items where trip_id = (select v::uuid from ctx where k='copy')) as items,
       (select count(*) from public.trip_items where trip_id = (select v::uuid from ctx where k='copy') and start_time = '20:00' and is_fixed) as fixed_8pm,
       (select string_agg(subtitle, '/' order by day_index) from public.trip_days where trip_id = (select v::uuid from ctx where k='copy')) as subtitles;
\echo == 14 待訂項目會帶過去（釜山模板 1 項待訂）
insert into ctx values ('copy2', public.use_template((select v::uuid from ctx where k='tpl2'), '2027-12-20'));
select count(*) from public.trip_items where trip_id = (select v::uuid from ctx where k='copy2') and booking_status = 'todo';
reset role;
\echo == 15 套用後的行程：origin=copy、copied_from=模板、擁有者是使用者；模板本身不變
select t.origin, t.copied_from = (select v::uuid from ctx where k='tpl') as from_tpl, t.owner_id = '11111111-1111-1111-1111-111111111111' as mine, t.visibility
from public.trips t where t.id = (select v::uuid from ctx where k='copy');
select start_date, end_date from public.trips where id = (select v::uuid from ctx where k='tpl');
\echo == 16 事件：trip_copied 與 template_used 各 2 筆，不含自由文字
select name, count(*) from public.domain_events where name in ('trip_copied','template_used') group by 1 order by 1;
select props from public.domain_events where name = 'template_used' order by id limit 1;

\echo == 17 營運：把自己排好的行程登錄成模板 → 清單變 5 份、該行程變公開且 origin=platform
select public.register_template((select v::uuid from ctx where k='mine'), '曼谷三天', 'Three days in Bangkok', 9);
set role anon; set request.jwt.claims = '{"role":"anon"}';
select count(*) from public.template_trips();
reset role;
select visibility, origin from public.trips where id = (select v::uuid from ctx where k='mine');
\echo == 18 下架後清單少一份、也不能再套用（template_not_found）
update public.trip_templates set enabled = false where trip_id = (select v::uuid from ctx where k='mine');
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
select count(*) from public.template_trips();
select public.use_template((select v::uuid from ctx where k='mine'), '2027-05-01');
reset role;

-- ====== v9／v10：模板的重要小紙條、封面與照片（照片是線上圖片的完整網址） ======
\echo == 19 每份模板都有重要小紙條（4/6/3/7 則）、都有封面；每天的照片 5/3/3/5 張，全部是 https://images.unsplash.com/ 的網址
select t.title, coalesce(array_length(t.share_notes,1),0) as notes, t.cover_url like 'https://images.unsplash.com/photo-%' as cover,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.extra ? 'photo_url') as photos,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.extra ? 'photo_url' and i.extra ->> 'photo_url' not like 'https://images.unsplash.com/photo-%') as other_host
from public.trips t join public.trip_templates m on m.trip_id = t.id where m.enabled order by m.sort;
\echo == 20 套用模板會帶走小紙條（釜山 4 則）與 5 張卡片照片，封面與副標不帶
select coalesce(array_length(t.share_notes,1),0), t.share_notes[1], t.cover_url is null, t.share_subtitle is null,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.extra ? 'photo_url') as photos
from public.trips t where t.id = (select v::uuid from ctx where k='copy2');

\echo == 21 釜山模板的照片依天數順序對到正確的卡片
select d.day_index || ' ' || i.title || ' → ' || substring(i.extra ->> 'photo_url' from 'photo-[0-9]+-[0-9a-f]+')
from public.trip_items i join public.trip_days d on d.id = i.day_id
where i.trip_id = (select v::uuid from ctx where k='tpl2') and i.extra ? 'photo_url' order by d.day_index, i.sort;
\echo == 22 所有模板的封面與照片都通過網址檢查（應為 t）；沒有重複用同一張圖（20 張、20 個不同網址）
select bool_and(public.safe_url(u)), count(*), count(distinct u)
from (select t.cover_url as u from public.trips t where t.origin = 'platform' and t.cover_url is not null
      union all select i.extra ->> 'photo_url' from public.trip_items i join public.trips t on t.id = i.trip_id where t.origin = 'platform' and i.extra ? 'photo_url') x;

\echo == 23 種子檔換了圖再執行一次：登錄數仍是 11（10 份＋第 17 步登錄的 1 份）、模板卡片仍是 264 張；換掉的兩張（封面、甘川文化村）跟著更新；平台帳號改過的小紙條不會被蓋掉
update public.trips set share_notes = array['平台帳號自己改過的小紙條'] where id = (select v::uuid from ctx where k='tpl2');
\! sed -e 's#photo-1700277841528-3bb0633675f1#photo-1111111111111-aaaaaaaaaaaa#' -e 's#photo-1672671187899-a10f547341f1#photo-2222222222222-bbbbbbbbbbbb#' supabase/seed/templates.sql > /tmp/ts_seed_swapped.sql
\i /tmp/ts_seed_swapped.sql
select count(*) as templates, (select count(*) from public.trip_items i join public.trips t on t.id = i.trip_id where t.origin = 'platform' and i.deleted_at is null) as items
from public.trip_templates;
select substring(t.cover_url from 'photo-[0-9]+-[0-9a-f]+'), t.share_notes,
       (select substring(i.extra ->> 'photo_url' from 'photo-[0-9]+-[0-9a-f]+') from public.trip_items i where i.trip_id = t.id and i.title = '甘川文化村') as gamcheon,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.extra ? 'photo_url') as photos
from public.trips t where t.id = (select v::uuid from ctx where k='tpl2');

\echo == 24 套用有照片的模板：5 張卡片照片帶過去；未登入的人從 get_trip 讀得到封面、小紙條與照片
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
insert into ctx values ('copy3', public.use_template((select v::uuid from ctx where k='tpl2'), '2028-01-10'));
select (select count(*) from public.trip_items i where i.trip_id = t.id and i.extra ? 'photo_url') as photos, t.share_notes, t.cover_url is null
from public.trips t where t.id = (select v::uuid from ctx where k='copy3');
reset role; set role anon; set request.jwt.claims = '{"role":"anon"}';
select t -> 'trip' ->> 'cover_url' like 'https://images.unsplash.com/%', jsonb_array_length(t -> 'trip' -> 'share_notes'),
       (select count(*) from jsonb_array_elements(t -> 'items') e where e -> 'extra' ? 'photo_url')
from (select public.get_trip((select v::uuid from ctx where k='tpl2')) t) x;
reset role;

\echo == 25 從舊版升級（模板還沒有小紙條、沒有照片、注意事項是當天的筆記卡片）：重新執行後補上 3 則小紙條、封面與 3 張照片，收掉已移走的 2 張筆記，其餘不動
insert into ctx select 'sel', t.id::text from public.trips t join public.trip_templates m on m.trip_id = t.id where t.title = '首爾＋滑雪';
update public.trips set share_notes = '{}', cover_url = null where id = (select v::uuid from ctx where k='sel');
update public.trip_items set extra = extra - 'photo_url' where trip_id = (select v::uuid from ctx where k='sel');
insert into public.trip_items (trip_id, day_id, kind, sort, title, created_by, actor_type)
select d.trip_id, d.id, 'note', 90 + x.o, x.title, 'aaaaaaaa-0000-0000-0000-000000000001', x.actor::public.actor_kind
from public.trip_days d,
     (values (1, '出發前確認護照效期與韓國入境規定', 'system'), (2, '市區交通可用 T-money 交通卡', 'system'), (3, '平台帳號自己加的筆記', 'user')) as x(o, title, actor)
where d.trip_id = (select v::uuid from ctx where k='sel') and d.day_index = 1;
select count(*) filter (where kind = 'note') as notes_before, count(*) as items_before from public.trip_items where trip_id = (select v::uuid from ctx where k='sel') and deleted_at is null;
\i supabase/seed/templates.sql
select coalesce(array_length(t.share_notes,1),0) as share_notes, t.cover_url is not null as cover,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.deleted_at is null and i.extra ? 'photo_url') as photos,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.deleted_at is null and i.kind = 'note') as notes_after,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.deleted_at is null) as items_after,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.deleted_at is null and i.title in ('出發前確認護照效期與韓國入境規定', '市區交通可用 T-money 交通卡')) as moved_left,
       (select count(*) from public.trip_items i where i.trip_id = t.id and i.deleted_at is null and i.title = '平台帳號自己加的筆記') as own_note_kept
from public.trips t where t.id = (select v::uuid from ctx where k='sel');
\echo == 26 再執行一次不會再動（小紙條已經有了）：筆記卡片數不變
\i supabase/seed/templates.sql
select count(*) from public.trip_items where trip_id = (select v::uuid from ctx where k='sel') and deleted_at is null and kind = 'note';

\echo == 27 規格不合（應拒絕 4 次：note_too_long、too_many_notes、invalid_url、invalid_subtitle），而且不會留下半份模板
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', jsonb_build_object('title', '壞掉的模板 A', 'start', '2027-01-01', 'days', '[{"items":[]}]'::jsonb, 'notes', jsonb_build_array(repeat('字', 61))));
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', jsonb_build_object('title', '壞掉的模板 B', 'start', '2027-01-01', 'days', '[{"items":[]}]'::jsonb, 'notes', (select jsonb_agg('第' || g || '則') from generate_series(1, 13) g)));
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', '{"title":"壞掉的模板 C","start":"2027-01-01","days":[{"items":[{"title":"a","photo":"http://insecure.example/a.jpg"}]}]}');
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', jsonb_build_object('title', '壞掉的模板 D', 'start', '2027-01-01', 'days', '[{"items":[]}]'::jsonb, 'subtitle', repeat('字', 41)));
select count(*) from public.trips where title like '壞掉的模板%';
\echo == 28 照片寫相對路徑：沒給 asset_base 時略過；之後給了 asset_base（結尾有斜線也可以）再執行就補上；完整網址照用；副標可以指定
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', '{"title":"自訂模板","start":"2027-01-01","subtitle":"櫻花季限定","cover":"https://cdn.example.net/cover.jpg","days":[{"items":[{"title":"a","photo":"https://cdn.example.net/a.jpg"},{"title":"b","photo":"assets/templates/b.jpg"}]}]}') is not null;
select t.share_subtitle, t.cover_url, (select string_agg(coalesce(i.extra ->> 'photo_url', '(無)'), ' | ' order by i.sort) from public.trip_items i where i.trip_id = t.id)
from public.trips t where t.title = '自訂模板';
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', '{"asset_base":"https://new.example.org/app/","title":"自訂模板","start":"2027-01-01","days":[{"items":[{"title":"a","photo":"https://cdn.example.net/a.jpg"},{"title":"b","photo":"assets/templates/b.jpg"}]}]}') is not null;
select (select string_agg(coalesce(i.extra ->> 'photo_url', '(無)'), ' | ' order by i.sort) from public.trip_items i where i.trip_id = t.id), count(*) over () as same_template
from public.trips t where t.title = '自訂模板';
\echo == 29 前端不能呼叫內部函式（應拒絕 2 次）
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","is_anonymous":false}';
select public.share_notes_clean(array['x']);
select public.template_asset_url('https://a.example', 'b.jpg');
reset role;

\echo == 30 v13 升級：資料庫裡已有舊名稱的模板（兩份香港）→ 重新執行種子檔後都下架，上架中仍為 10 份，行程本身保留
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', '{"title":"香港市區 4天3夜","place_slug":"hkg","start":"2027-03-05","sort":2,"days":[{"items":[{"title":"星光大道"}]}]}') is not null;
select public.seed_template('aaaaaaaa-0000-0000-0000-000000000001', '{"title":"香港迪士尼＋市區 3天2夜","place_slug":"hkg","start":"2027-03-12","sort":5,"days":[{"items":[{"title":"香港迪士尼樂園一日遊"}]}]}') is not null;
select count(*) as listed_before from public.template_trips();
\i supabase/seed/templates.sql
select count(*) as listed_after from public.template_trips();
select t.title, m.enabled, t.deleted_at is null as trip_kept from public.trips t join public.trip_templates m on m.trip_id = t.id
where t.title in ('香港市區 4天3夜', '香港迪士尼＋市區 3天2夜') order by t.title;
