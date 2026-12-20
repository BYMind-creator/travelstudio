\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- v19：AI 幫你排行程（預留）— 需求記錄、統計、匯出、刪除
-- v23：刪除帳號保留需求（脫鉤、清空其他想法）；統計計入所有需求
-- v34：預估車程（交通卡的分鐘數標 AI 預估、事件記車程數量）
-- v35：車程改寫在各站的卡片上（extra.leg_min、leg_mode、leg_est）
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('b0000000-0000-0000-0000-000000000001','a@x.com',false,'{}'),   -- 有勾統計
 ('b0000000-0000-0000-0000-000000000002','b@x.com',false,'{}'),   -- 有勾統計
 ('b0000000-0000-0000-0000-000000000003','c@x.com',false,'{}'),   -- 沒勾統計
 ('b0000000-0000-0000-0000-000000000004','d@x.com',false,'{}'),   -- 還沒同意條款
 ('b0000000-0000-0000-0000-000000000005',null,true,'{}');         -- 匿名
set role authenticated;
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000001"}'; select public.record_consent(true, false);
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000002"}'; select public.record_consent(true, false);
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000003"}'; select public.record_consent(false, false);
reset role;

\echo == 1 功能開關預設開啟、模式 waitlist（應為 t|waitlist）
set role anon; set request.jwt.claims = '{"role":"anon"}';
select enabled, value->>'mode' from public.feature_flags where key = 'ai_planner';

\echo == 2 未登入、匿名、未同意都不能送出（應拒絕 3 次）
select public.submit_ai_plan('京都', 4, '{清水寺}', '{}');
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000005","is_anonymous":true}';
select public.submit_ai_plan('京都', 4, '{清水寺}', '{}');
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000004"}';
select public.submit_ai_plan('京都', 4, '{清水寺}', '{}');

\echo == 3 格式錯誤（應拒絕 4 次：目的地空白、天數 0、天數 31、備註太長）
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000001"}';
select public.submit_ai_plan('  ', 3);
select public.submit_ai_plan('京都', 0);
select public.submit_ai_plan('京都', 31);
select public.submit_ai_plan('京都', 3, '{}', '{}', repeat('字', 501));

\echo == 4 正常送出：清單去空白、去重複（不分大小寫）、每項 60 字（應為 4|{清水寺,伏見稻荷,"Arashiyama"}|{湯豆腐}|t|pending）
select public.submit_ai_plan(' 京都 ', 4, array[' 清水寺 ', '伏見稻荷', '', '清水寺', 'Arashiyama', 'arashiyama'], array['湯豆腐', '湯豆腐']) is not null;
select days || '|' || must_visit::text || '|' || must_eat::text || '|' || stats_ok || '|' || status
  from public.ai_plan_requests where user_id = 'b0000000-0000-0000-0000-000000000001';

\echo == 5 清單上限：送 21 項會被拒絕；單項超過 60 字會被截短（應拒絕 1 次，然後 60）
select public.submit_ai_plan('京都', 2, (select array_agg('景點' || g) from generate_series(1, 21) g));
select public.submit_ai_plan('大阪', 2, array[repeat('長', 80)]) is not null;
select char_length(must_visit[1]) from public.ai_plan_requests where destination = '大阪';

\echo == 6 其他人也送出（b2 有勾統計、b3 沒勾；stats_ok 仍照實記錄，應為 f）
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000002"}';
select public.submit_ai_plan('京都', 3, '{清水寺,金閣寺}', '{湯豆腐,抹茶}') is not null;
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000003"}';
select public.submit_ai_plan('京都', 5, '{清水寺,金閣寺}', '{湯豆腐}') is not null;
select stats_ok from public.ai_plan_requests where user_id = 'b0000000-0000-0000-0000-000000000003';

\echo == 7 只看得到自己的需求（應為 1）
select count(*) from public.ai_plan_requests;

\echo == 8 前端不能直接寫入、不能呼叫統計函式（應拒絕 3 次）
insert into public.ai_plan_requests (user_id, destination, days) values ('b0000000-0000-0000-0000-000000000003', 'x', 1);
update public.ai_plan_requests set status = 'generated';
select * from public.ai_plan_top('visit', '京都');

\echo == 9 匯出資料包含自己的需求（應為 1|京都）
select jsonb_array_length(public.export_my_data()->'ai_plan_requests') || '|' || (public.export_my_data()->'ai_plan_requests'->0->>'destination');

\echo == 10 事件只記天數，不記文字（應為 f）
reset role;
select bool_or(props::text like '%清水寺%') from public.domain_events where name = 'ai_plan_requested';

\echo == 11 統計：所有需求都計入（不看統計設定）、同一人只算一次、門檻 2 人（應為 清水寺|3、金閣寺|2、湯豆腐|3；伏見稻荷、抹茶只有 1 人不列）
select item || '|' || people from public.ai_plan_top('visit', '京都', null, 2);
select item || '|' || people from public.ai_plan_top('eat', '京都', null, 2);

\echo == 12 刪除帳號：需求保留但與帳號脫鉤，「其他想法」清空（應為 0、3|3|0、t）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000001"}';
select public.submit_ai_plan('福岡', 2, '{太宰府}', '{明太子}', '帶我媽王小美，電話 0912-345-678') is not null;
select public.delete_my_account();
reset role;
select count(*) from public.ai_plan_requests where user_id = 'b0000000-0000-0000-0000-000000000001';
select count(*) || '|' || count(detached_at) || '|' || count(notes) from public.ai_plan_requests where user_id is null;
select must_visit = '{太宰府}' and must_eat = '{明太子}' and days = 2 from public.ai_plan_requests where destination = '福岡';
\echo == 12b 已脫鉤的需求仍計入統計（應為 清水寺|3）
select item || '|' || people from public.ai_plan_top('visit', '京都', null, 3);

\echo == 13 每天上限 20 次（應拒絕 1 次：rate_limited）
insert into public.ai_plan_requests (user_id, destination, days) select 'b0000000-0000-0000-0000-000000000002', 'x', 1 from generate_series(1, 19);
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000002"}';
select public.submit_ai_plan('京都', 3);
reset role;

-- ===================== v24：真的產生行程 =====================
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('b0000000-0000-0000-0000-000000000006','f@x.com',false,'{}'),
 ('b0000000-0000-0000-0000-000000000007','g@x.com',false,'{}');
set role authenticated;
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}'; select public.record_consent(true, false);
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}'; select public.record_consent(true, false);
reset role;

\echo == 14 開關預設：waitlist、每日 3 筆、全站 200 次、免費試用 1 次（應為 waitlist|3|200，然後 1）
select value->>'mode' || '|' || (value->>'daily_limit') || '|' || (value->>'global_daily_limit') from public.feature_flags where key = 'ai_planner';
select value->>'free_trials' from public.feature_flags where key = 'ai_planner';

-- v31：第 15–28 段測的是認領、重試與寫入，同一個帳號會產生不只一份；先把免費試用額度放大，第 29 段再調回預設的 1
update public.feature_flags set value = value || '{"free_trials": 99}' where key = 'ai_planner';

\echo == 15 參考網址：http 與 6 個網址會被拒絕；空白與重複去掉（應拒絕 2 次，然後 2）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}';
select public.submit_ai_plan('京都', 2, '{}', '{}', null, null, null, 'zh', array['http://a.example/x']);
select public.submit_ai_plan('京都', 2, '{}', '{}', null, null, null, 'zh', (select array_agg('https://a.example/' || g) from generate_series(1, 6) g));
select public.submit_ai_plan('京都', 2, '{清水寺}', '{湯豆腐}', '想看夜景', '2027-03-20', null, 'zh',
  array[' https://blog.example/kyoto ', '', 'https://blog.example/kyoto', 'https://kiyomizu.example/']) is not null;
select cardinality(urls) from public.ai_plan_requests where user_id = 'b0000000-0000-0000-0000-000000000006';

\echo == 16 waitlist 模式不能認領（應拒絕 1 次：ai_disabled）
select public.ai_plan_claim((select id from public.ai_plan_requests where user_id = 'b0000000-0000-0000-0000-000000000006'));

reset role;
update public.feature_flags set value = value || '{"mode":"generate"}' where key = 'ai_planner';
set role authenticated;

\echo == 17 別人不能認領；本人認領回傳需求與網址；進行中不能重複認領（應拒絕 1 次 not_found，然後 京都|2|2|1，再拒絕 1 次 ai_in_progress）
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_plan_claim((select id from public.ai_plan_requests where destination = '京都' and days = 2 and cardinality(urls) = 2));
reset role; select id from public.ai_plan_requests where destination = '京都' and days = 2 and cardinality(urls) = 2 \gset req_
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}';
select (j->>'destination') || '|' || (j->>'days') || '|' || jsonb_array_length(j->'urls') || '|' || (j->>'attempt')
  from (select public.ai_plan_claim(:'req_id') j) x;
select public.ai_plan_claim(:'req_id');

\echo == 18 別人不能寫入結果（應拒絕 1 次）
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_plan_complete(:'req_id', '{"days":[{"items":[{"kind":"place","title":"x"}]}]}');

\echo == 19 本人寫入結果：建立私人行程、來源 ai、卡片欄位、住宿跨日、壞網址與壞資料丟掉（應為 下列各行）
set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}';
select public.ai_plan_complete(:'req_id', $j${
  "title": "京都 慢慢走 2 日",
  "days": [
    {"subtitle": "東山", "items": [
      {"kind":"place","title":"清水寺","start_time":"09:00","end_time":"10:30","desc":"早上人少","currency":"JPY","cost_basis":"per_person",
       "est_min_minor":500,"est_max_minor":500,"site_url":"https://kiyomizu.example/","booking_url":null,
       "map_url":"https://www.google.com/maps/search/?api=1&query=%E6%B8%85%E6%B0%B4%E5%AF%BA","hours":{"open":"06:00","close":"18:00","closed":[]},"sourced":true},
      {"kind":"transport","title":"步行到二年坂","mode":"walk","duration":15,"booking_url":"https://x.example/"},
      {"kind":"food","title":"奧丹 湯豆腐","start_time":"12:00","site_url":"javascript:alert(1)","currency":"jpy","est_min_minor":3000,
       "hours":{"open":"25:00","closed":[3,"x",3]}},
      {"kind":"lodging","title":"京都車站飯店","start_time":"18:00","nights":2},
      {"kind":"spaceship","title":"   "}
    ]},
    {"subtitle": null, "items": [{"kind":"activity","title":"伏見稻荷大社","start_time":"08:00"}]},
    {"subtitle": "多出來的一天", "items": [{"kind":"place","title":"不該出現"}]}
  ]}$j$) is not null;
reset role;
select t.title || '|' || t.origin || '|' || t.visibility || '|' || (t.end_date - t.start_date + 1) || '|' || t.start_date || '|' || coalesce(t.base_currency, '-')
  from public.trips t join public.ai_plan_requests r on r.trip_id = t.id where r.id = :'req_id';
select r.status || '|' || (r.generated_at is not null) from public.ai_plan_requests r where r.id = :'req_id';
select d.day_index || '|' || coalesce(d.subtitle, '-') || '|' || i.sort || '|' || i.kind || '|' || i.title || '|' || coalesce(i.start_time::text, '-')
       || '|' || coalesce(i.currency, '-') || '|' || coalesce(i.est_min_minor::text, '-') || '|' || coalesce(i.booking_url, '-')
       || '|' || (i.extra - 'desc' - 'map_url')::text || '|' || i.actor_type || '|' || coalesce((select day_index from public.trip_days where id = i.end_day_id)::text, '-')
  from public.trip_items i join public.trip_days d on d.id = i.day_id
  join public.ai_plan_requests r on r.trip_id = i.trip_id where r.id = :'req_id' order by d.day_index, i.sort;

\echo == 20 已完成的需求不能再認領或再寫入（應拒絕 2 次）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}';
select public.ai_plan_claim(:'req_id');
select public.ai_plan_complete(:'req_id', '{"days":[{"items":[{"kind":"place","title":"x"}]}]}');

\echo == 21 行程在我的行程裡、只有本人是成員（應為 1|1|owner）
select count(*) || '|' || max(members) || '|' || max(role::text) from public.my_trips() where id = (select trip_id from public.ai_plan_requests where id = :'req_id');

\echo == 22 失敗可重試，每筆最多 3 次（應為 failed|ai_timeout，然後拒絕 1 次 ai_attempts_exceeded）
select public.submit_ai_plan('大阪', 1) \gset new_
select (public.ai_plan_claim(:'new_submit_ai_plan')) is not null;
select public.ai_plan_fail(:'new_submit_ai_plan', 'ai_timeout');
reset role; select status || '|' || error from public.ai_plan_requests where id = :'new_submit_ai_plan';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}';
select (public.ai_plan_claim(:'new_submit_ai_plan')) is not null; select public.ai_plan_fail(:'new_submit_ai_plan', 'something weird');
select (public.ai_plan_claim(:'new_submit_ai_plan')) is not null; select public.ai_plan_fail(:'new_submit_ai_plan', 'ai_error');
select public.ai_plan_claim(:'new_submit_ai_plan');

\echo == 23 沒有可用卡片的結果不建立行程（應拒絕 1 次 ai_bad_output，需求維持 generating）
select public.submit_ai_plan('神戶', 1) \gset kobe_
select (public.ai_plan_claim(:'kobe_submit_ai_plan')) is not null;
select public.ai_plan_complete(:'kobe_submit_ai_plan', '{"days":[{"items":[{"kind":"place","title":"  "}]}]}');
reset role; select status from public.ai_plan_requests where id = :'kobe_submit_ai_plan';

\echo == 24 全站上限：達到上限後不能再認領（應拒絕 1 次 ai_busy）
update public.feature_flags set value = value || jsonb_build_object('global_daily_limit', (select count(*) from public.ai_plan_requests where started_at > now() - interval '1 day')) where key = 'ai_planner';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.submit_ai_plan('奈良', 1) \gset nara_
select public.ai_plan_claim(:'nara_submit_ai_plan');
reset role;
update public.feature_flags set value = value || '{"global_daily_limit":200}' where key = 'ai_planner';

\echo == 25 每日上限讀開關：b6 今天已送 3 筆（應拒絕 1 次 rate_limited）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000006"}';
select public.submit_ai_plan('姬路', 1);

\echo == 26 刪除帳號：需求脫鉤，其他想法與參考網址清空，產生的行程一起刪除（應為 3|0|0|0）
select public.delete_my_account();
reset role;
select count(*) || '|' || count(notes) || '|' || sum(cardinality(urls)) || '|' || count(trip_id)
  from public.ai_plan_requests where detached_at = (select max(detached_at) from public.ai_plan_requests);

\echo == 27 v30 人數：不合法的值被拒絕（應拒絕 1 次 invalid_party）；合法的存下來，認領時回傳（應為 4）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.submit_ai_plan('奈良', 2, '{東大寺}', '{}', null, current_date + 60, null, 'zh', '{}', '99');
select public.submit_ai_plan('奈良', 2, '{東大寺}', '{}', null, current_date + 60, null, 'zh', '{}', '4') \gset f_
select public.ai_plan_claim(:'f_submit_ai_plan') ->> 'party_size';

\echo == 28 v30 把編輯器的欄位寫進行程：固定時間、訂位狀態、提醒日、照片、AI 預估、郵戳、人數、小紙條（應為 下列各行）
\echo    行程：4|2 則小紙條|第 2 則 60 字
\echo    東大寺：固定、不需預約、照片與來源、AI 預估、蓋必去與雨天備案
\echo    奈良公園：沒有開始時間不算固定；「已訂」不收；http 照片不收；沒有金額不標 AI 預估；只蓋雨天備案
\echo    奈良飯店：待訂、提醒日＝出發前 30 天；住宿不蓋郵戳
\echo    柿葉壽司：待訂、提醒天數超出範圍不設；有來源的費用不標 AI 預估
\echo    近鐵：交通可以固定時間，沒有訂位狀態
\echo    若草山燒：出發前 90 天已經過了，提醒日設成今天（＝出發前 60 天）
reset role; update public.feature_flags set value = value || '{"photos": true}' where key = 'ai_planner';   -- v33：照片預設關，這一段測的是開關開著
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_plan_complete(:'f_submit_ai_plan', jsonb_build_object(
  'title', '奈良 2 日',
  'notes', jsonb_build_array(' 東大寺夜間參拜要先訂 ', '', repeat('長', 70)),
  'days', jsonb_build_array(jsonb_build_object('subtitle', '奈良公園', 'items', jsonb_build_array(
    jsonb_build_object('kind','place','title','東大寺','start_time','09:00','is_fixed',true,'booking_status','none_needed','remind_days',30,
      'currency','JPY','est_min_minor',800,'cost_est',true,'photo_url','https://www.todaiji.or.jp/og.jpg','photo_note','圖片來源：todaiji.or.jp','stamps',jsonb_build_array('must','rain')),
    jsonb_build_object('kind','place','title','奈良公園','is_fixed',true,'booking_status','booked','remind_days',30,
      'cost_est',true,'photo_url','http://insecure.example/a.jpg','photo_note','x','stamps',jsonb_build_array('rain','bogus')),
    jsonb_build_object('kind','lodging','title','奈良飯店','start_time','15:00','booking_status','todo','remind_days',30,'stamps',jsonb_build_array('must')),
    jsonb_build_object('kind','food','title','柿葉壽司','start_time','12:00','booking_status','todo','remind_days',400,'currency','JPY','est_min_minor',1200,'cost_est',false),
    jsonb_build_object('kind','transport','title','近鐵','start_time','18:00','is_fixed',true,'booking_status','todo','mode','train','duration',40),
    jsonb_build_object('kind','activity','title','若草山燒','start_time','18:30','booking_status','todo','remind_days',90)
  ))))) \gset trip_
reset role;
select party_size || '|' || cardinality(share_notes) || ' 則小紙條|第 2 則 ' || char_length(share_notes[2]) || ' 字' from public.trips where id = :'trip_ai_plan_complete';
select i.title || '|' || i.is_fixed || '|' || coalesce(i.booking_status::text, '-') || '|' || coalesce((t.start_date - i.remind_on)::text, '-') || '|' ||
       coalesce(i.extra ->> 'photo_url', '-') || '|' || coalesce(i.extra ->> 'photo_note', '-') || '|' || coalesce(i.extra ->> 'ai_est', '-') || '|' ||
       coalesce((select string_agg(s.label, '+' order by s.sort) from public.item_stamps x join public.stamp_types s on s.id = x.stamp_type_id where x.item_id = i.id), '-')
  from public.trip_items i join public.trips t on t.id = i.trip_id where i.trip_id = :'trip_ai_plan_complete' order by i.sort;
select props ->> 'estimated' || '|' || (props ->> 'photos') || '|' || (props ->> 'todo') || '|' || (props ->> 'stamps') || '|' || (props ->> 'notes')
  from public.domain_events where name = 'ai_plan_generated' and trip_id = :'trip_ai_plan_complete';

\echo == 29 v31 免費試用 1 次：b7 已經成功產生 1 份，額度用完，新的需求不能認領（應為 1|1|0|false|false，然後拒絕 1 次 ai_trial_used，需求維持 pending|0）
update public.feature_flags set value = value || '{"free_trials": 1}' where key = 'ai_planner';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select (q ->> 'free') || '|' || (q ->> 'used') || '|' || (q ->> 'left') || '|' || (q ->> 'entitled') || '|' || (q ->> 'notify') from public.ai_plan_quota() q;
select public.submit_ai_plan('奈良', 1) \gset t_
select public.ai_plan_claim(:'t_submit_ai_plan');
reset role; select status || '|' || attempts from public.ai_plan_requests where id = :'t_submit_ai_plan';

\echo == 30 v31 手動開通：前端不能呼叫、也讀不到開通表（應拒絕 2 次）；營運開通後可以認領，這一份不算免費試用（應為 t、false、1|0|true）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_grant('b7@example.com');
select * from public.entitlements;
reset role;
select public.ai_grant((select email from auth.users where id = 'b0000000-0000-0000-0000-000000000007'), now() + interval '30 days') like 'AI 排行程已開通：%，到 %';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select (public.ai_plan_claim(:'t_submit_ai_plan') ->> 'free_trial');
select (q ->> 'used') || '|' || (q ->> 'left') || '|' || (q ->> 'entitled') from public.ai_plan_quota() q;
select public.ai_plan_fail(:'t_submit_ai_plan', 'ai_error');

\echo == 31 v31 取消開通後回到試用額度（應為 t，然後拒絕 1 次 ai_trial_used）；額度調成 2 就能再認領（應為 true）；找不到 Email 會說明（應拒絕 1 次）；開通與取消都有稽核紀錄（應為 ai_grant|true、ai_revoke|true）
reset role;
select public.ai_revoke((select email from auth.users where id = 'b0000000-0000-0000-0000-000000000007')) like 'AI 排行程已取消開通：%';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_plan_claim(:'t_submit_ai_plan');
reset role; update public.feature_flags set value = value || '{"free_trials": 2}' where key = 'ai_planner';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select (public.ai_plan_claim(:'t_submit_ai_plan') ->> 'free_trial');
select public.ai_plan_fail(:'t_submit_ai_plan', 'ai_error');
reset role; update public.feature_flags set value = value || '{"free_trials": 1}' where key = 'ai_planner';
select public.ai_grant('nobody@example.com');
select action || '|' || (target = 'b0000000-0000-0000-0000-000000000007') from public.audit_events where action like 'ai_%' order by id;

\echo == 32 v31 開放時通知我：登記、重複登記保留第一次、取消；匯出資料含通知與開通紀錄；未登入不能用（應為 true|zh、t、0、true|true，然後拒絕 2 次，最後 ai_paid_interest|3）
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_paid_notify(true, 'zh') \gset
select (public.ai_plan_quota() ->> 'notify') || '|' || (public.export_my_data() -> 'notifications' -> 'ai_paid' ->> 'lang');
select public.ai_paid_notify(true, 'en') \gset
reset role; select (channels -> 'ai_paid' ->> 'lang') = 'zh' from public.notification_prefs where user_id = 'b0000000-0000-0000-0000-000000000007';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_paid_notify(false) \gset
reset role; select count(*) from public.notification_prefs where channels ? 'ai_paid';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select (jsonb_typeof(e -> 'entitlements') = 'array') || '|' || (jsonb_typeof(e -> 'notifications') = 'object') from public.export_my_data() e;
set role anon; set request.jwt.claims = '{}';
select public.ai_plan_quota();
select public.ai_paid_notify(true);
reset role;
select name || '|' || count(*) from public.domain_events where name = 'ai_paid_interest' group by name;

\echo == 33 v33 照片預設關閉：開關沒設＝關、設成 true 才開、設成 false 是關（應為 f|t|f）；前端不能直接呼叫（應拒絕 1 次）
reset role;
update public.feature_flags set value = value - 'photos' where key = 'ai_planner';
select public.ai_photos_on() \gset a_
update public.feature_flags set value = value || '{"photos": true}' where key = 'ai_planner';
select public.ai_photos_on() \gset b_
update public.feature_flags set value = value || '{"photos": false}' where key = 'ai_planner';
select public.ai_photos_on() \gset c_
select :'a_ai_photos_on' || '|' || :'b_ai_photos_on' || '|' || :'c_ai_photos_on';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000007"}';
select public.ai_photos_on();
reset role;

\echo == 34 v33 開關關著時，認領回傳 photos=false，寫入結果也不收照片（應為 false，然後 -|800）
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values ('b0000000-0000-0000-0000-000000000033','p33@x.com',false,'{}');
update public.feature_flags set value = (value || '{"mode":"generate","free_trials":1}') - 'photos' where key = 'ai_planner';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000033"}';
select public.record_consent(true, false) \gset
select public.submit_ai_plan('奈良', 1, '{東大寺}', '{}', null, current_date + 60, null, 'zh', '{}', '2') \gset p_
select public.ai_plan_claim(:'p_submit_ai_plan') ->> 'photos';
select public.ai_plan_complete(:'p_submit_ai_plan', jsonb_build_object('title', '奈良 1 日', 'days', jsonb_build_array(jsonb_build_object('subtitle', '奈良公園', 'items', jsonb_build_array(
    jsonb_build_object('kind','place','title','東大寺','start_time','09:00','currency','JPY','est_min_minor',800,
      'photo_url','https://www.todaiji.or.jp/og.jpg','photo_note','圖片來源：todaiji.or.jp')))))) \gset q_
reset role;
select coalesce(i.extra ->> 'photo_url', '-') || '|' || i.est_min_minor from public.trip_items i where i.trip_id = :'q_ai_plan_complete';
update public.feature_flags set value = value || '{"mode":"waitlist"}' where key = 'ai_planner';

\echo == 35 v34 預估車程：交通卡有分鐘數＋dur_est 才標 AI 預估；0 分不收；不是交通卡的不收；事件記車程（應為 下列 5 行，然後 2|1|0：travel_tight 不是數字不收）
\echo    清水寺|-|-
\echo    清水寺 → 二年坂|12|true
\echo    二年坂 → 八坂神社|0 分不收|-
\echo    八坂神社|-|-
\echo    叡電|25|-
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values ('b0000000-0000-0000-0000-000000000035','p35@x.com',false,'{}');
update public.feature_flags set value = value || '{"mode":"generate","free_trials":1}' where key = 'ai_planner';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000035"}';
select public.record_consent(true, false) \gset
select public.submit_ai_plan('京都', 1, '{清水寺}', '{}', null, current_date + 60, null, 'zh', '{}', '2') \gset v_
select public.ai_plan_claim(:'v_submit_ai_plan') is not null as claimed \gset
select public.ai_plan_complete(:'v_submit_ai_plan', jsonb_build_object('title', '京都 1 日',
  'check', jsonb_build_object('travel_missing', 1, 'travel_tight', 'x'),
  'days', jsonb_build_array(jsonb_build_object('subtitle', '東山', 'items', jsonb_build_array(
    jsonb_build_object('kind','place','title','清水寺','start_time','09:00','duration',30,'dur_est',true),
    jsonb_build_object('kind','transport','title','清水寺 → 二年坂','mode','walk','duration',12,'dur_est',true),
    jsonb_build_object('kind','transport','title','二年坂 → 八坂神社','mode','walk','duration',0,'dur_est',true),
    jsonb_build_object('kind','place','title','八坂神社','start_time','11:00'),
    jsonb_build_object('kind','transport','title','叡電','mode','train','duration',25)
  ))))) \gset w_
reset role;
select i.title || '|' || coalesce(i.extra ->> 'duration', case when i.kind = 'transport' then '0 分不收' else '-' end) || '|' || coalesce(i.extra ->> 'dur_est', '-')
  from public.trip_items i where i.trip_id = :'w_ai_plan_complete' order by i.sort;
select (props ->> 'travel') || '|' || coalesce(props ->> 'travel_missing', 'null') || '|' || coalesce(props ->> 'travel_tight', '0')
  from public.domain_events where name = 'ai_plan_generated' and trip_id = :'w_ai_plan_complete';
update public.feature_flags set value = value || '{"mode":"waitlist"}' where key = 'ai_planner';

\echo == 36 v35 車程寫在站自己的卡片上：1–1440 分才收、方式要認得、有分鐘數才標 AI 預估；筆記與交通卡不收；事件記有車程的卡片數（應為 下列 6 行，然後 2|2|1）
\echo    清水寺|-|-|-
\echo    湯豆腐|20|walk|true
\echo    八坂神社|1440|-|-
\echo    筆記|-|-|-
\echo    巴士|-|-|-
\echo    飯店|-|-|-
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values ('b0000000-0000-0000-0000-000000000036','p36@x.com',false,'{}');
update public.feature_flags set value = value || '{"mode":"generate","free_trials":1}' where key = 'ai_planner';
set role authenticated; set request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000036"}';
select public.record_consent(true, false) \gset
select public.submit_ai_plan('京都', 1, '{清水寺}', '{}', null, current_date + 60, null, 'zh', '{}', '2') \gset v_
select public.ai_plan_claim(:'v_submit_ai_plan') is not null as claimed \gset
select public.ai_plan_complete(:'v_submit_ai_plan', jsonb_build_object('title', '京都 1 日',
  'check', jsonb_build_object('travel_missing', 2, 'travel_tight', 1),
  'days', jsonb_build_array(jsonb_build_object('subtitle', '東山', 'items', jsonb_build_array(
    jsonb_build_object('kind','place','title','清水寺','start_time','09:00','leg_mode','walk','leg_est',true),
    jsonb_build_object('kind','food','title','湯豆腐','start_time','12:00','leg_min',20,'leg_mode','walk','leg_est',true),
    jsonb_build_object('kind','place','title','八坂神社','leg_min',5000,'leg_mode','teleport'),
    jsonb_build_object('kind','note','title','筆記','leg_min',10,'leg_mode','walk','leg_est',true),
    jsonb_build_object('kind','transport','title','巴士','leg_min',10,'leg_mode','bus','leg_est',true),
    jsonb_build_object('kind','lodging','title','飯店','leg_min',0,'leg_mode','taxi','leg_est',true)
  ))))) \gset w_
reset role;
select i.title || '|' || coalesce(i.extra ->> 'leg_min', '-') || '|' || coalesce(i.extra ->> 'leg_mode', '-') || '|' || coalesce(i.extra ->> 'leg_est', '-')
  from public.trip_items i where i.trip_id = :'w_ai_plan_complete' order by i.sort;
select (props ->> 'travel') || '|' || (props ->> 'travel_missing') || '|' || (props ->> 'travel_tight')
  from public.domain_events where name = 'ai_plan_generated' and trip_id = :'w_ai_plan_complete';
update public.feature_flags set value = value || '{"mode":"waitlist"}' where key = 'ai_planner';
