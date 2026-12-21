\set ON_ERROR_STOP on
begin;
-- Strict, rollback-only adaptation of the original v36 SQL regression.
insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values
 ('f0000000-0000-4000-8000-000000000001','a@x.com',false,'{"name":"阿明"}'),
 ('f0000000-0000-4000-8000-000000000002','b@x.com',false,'{"name":"阿美"}'),
 ('f0000000-0000-4000-8000-000000000003','c@x.com',false,'{"name":"阿強"}'),
 ('f0000000-0000-4000-8000-000000000004','d@x.com',false,'{"name":"不統計"}'),
 ('f0000000-0000-4000-8000-000000000005','e@x.com',false,'{"name":"觀看者"}'),
 ('f0000000-0000-4000-8000-000000000006','f@x.com',false,'{"name":"路人"}'),
 ('f0000000-0000-4000-8000-000000000007','tpl@x.com',false,'{"name":"平台"}');
create temp table ctx(k text primary key, v text); grant all on ctx to authenticated, anon;
create function pg_temp.c(k text) returns text language sql as $$ select v from ctx where ctx.k=c.k $$;
create function pg_temp.check_ok(p boolean, msg text) returns void language plpgsql as $$
begin if p is distinct from true then raise exception 'Feedback regression: %',msg; end if; end $$;
create function pg_temp.reject(p_query text, p_message text) returns void language plpgsql as $$
begin
  begin execute p_query; exception when others then
    if position(p_message in sqlerrm)>0 then return; end if;
    raise;
  end;
  raise exception 'Expected rejection: %',p_message;
end $$;
create function pg_temp.mk(uid text, k text, title text, stats boolean) returns void language plpgsql as $$
declare t uuid; d uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'is_anonymous', false)::text, true);
  perform public.record_consent(stats, false);
  t := public.create_trip('東京', (select id from public.places where slug='tyo'), '東京', current_date, current_date+2, '2');
  d := (select id from public.trip_days where trip_id = t and day_index = 1);
  insert into ctx values (k, t::text);
  insert into ctx values (k||'_i', (public.add_item(t,d,'place',title)->>'id'));
  insert into ctx values (k||'_n', (public.add_item(t,d,'note','記得帶護照')->>'id'));
end $$;
grant execute on function pg_temp.mk(text,text,text,boolean),pg_temp.c(text),pg_temp.check_ok(boolean,text),pg_temp.reject(text,text) to authenticated,anon;
set local role authenticated;
select pg_temp.mk('f0000000-0000-4000-8000-000000000001','a','淺草寺',true);
select pg_temp.mk('f0000000-0000-4000-8000-000000000002','b','淺草寺（雷門）',true);
select pg_temp.mk('f0000000-0000-4000-8000-000000000003','c','淺草寺 ',true);
select pg_temp.mk('f0000000-0000-4000-8000-000000000004','d','淺草寺',false);
select pg_temp.mk('f0000000-0000-4000-8000-000000000007','p','淺草寺',true);
reset role;
insert into public.trip_templates(trip_id) values(pg_temp.c('p')::uuid);
set local role authenticated;
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000001","is_anonymous":false}';
select pg_temp.reject('select public.set_experience(pg_temp.c(''a_i'')::uuid,60,10)','not_visited');
select pg_temp.check_ok(x->>'visit_status'='went' and x->>'visited_at' is not null and not(x?'visit_by'),'visit records timestamp, hides actor') from (select public.set_visit(pg_temp.c('a_i')::uuid,'went') x)y;
select pg_temp.check_ok(x->>'stay_min'='90' and x->>'queue_min'='20','save experience') from (select public.set_experience(pg_temp.c('a_i')::uuid,90,20) x)y;
select pg_temp.reject('select public.set_experience(pg_temp.c(''a_i'')::uuid,0,10)','invalid_minutes');
select pg_temp.reject('select public.set_experience(pg_temp.c(''a_i'')::uuid,30,601)','invalid_minutes');
select public.set_visit(pg_temp.c('a_n')::uuid,'went');
select pg_temp.reject('select public.set_experience(pg_temp.c(''a_n'')::uuid,10,0)','invalid_kind');
insert into ctx values ('t0',(select visited_at::text from public.trip_items where id=pg_temp.c('a_i')::uuid));
select public.set_visit(pg_temp.c('a_i')::uuid,'went',150000);
select pg_temp.check_ok((select visited_at::text from public.trip_items where id=pg_temp.c('a_i')::uuid)=pg_temp.c('t0'),'first visit timestamp stays');
select pg_temp.check_ok(i->>'stay_min'='90' and i?'visited_at' and not(i?'visit_by'),'member visibility') from jsonb_array_elements(public.get_trip(pg_temp.c('a')::uuid)->'items') i where i->>'id'=pg_temp.c('a_i');
select pg_temp.check_ok(not has_column_privilege('authenticated','public.trip_items','visit_by','select'),'actor column not readable');
select pg_temp.check_ok(not has_column_privilege('anon','public.trip_items','visit_by','select'),'anonymous actor column not readable');
select pg_temp.check_ok(has_column_privilege('authenticated','public.trip_items','stay_min','select'),'ordinary experience column still readable');
select pg_temp.reject('select visit_by from public.trip_items','permission denied');
select pg_temp.check_ok(not (public.update_item(pg_temp.c('a_i')::uuid,'{}'::jsonb)->'item'?'visit_by'),'update RPC hides actor');
select pg_temp.check_ok(not(i?'visit_by'),'export hides actor') from jsonb_array_elements(public.export_my_data()->'trips') tr cross join lateral jsonb_array_elements(tr->'items') i where i->>'id'=pg_temp.c('a_i');
-- Additional receipt replay is tested here, with the same arguments.
do $$ declare a jsonb; b jsonb; args jsonb:=jsonb_build_object('p_item',pg_temp.c('a_i'),'p_stay_min',90,'p_queue_min',20);
begin
 a:=public.editor_write_once('f0000000-0000-4000-8000-000000000098','set_experience',args);
 b:=public.editor_write_once('f0000000-0000-4000-8000-000000000098','set_experience',args);
 perform pg_temp.check_ok(a=b,'receipt returns identical result');
end $$;
select public.set_visibility(pg_temp.c('a')::uuid,'link');
insert into ctx values ('view_tok',public.create_invite(pg_temp.c('a')::uuid,'view'));
reset role;
set local role authenticated;
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000006","is_anonymous":false}';
select pg_temp.check_ok(not(i?'stay_min' or i?'queue_min' or i?'visited_at' or i?'visit_by'),'nonmember redaction') from jsonb_array_elements(public.get_trip(pg_temp.c('a')::uuid)->'items') i where i->>'id'=pg_temp.c('a_i');
reset role;
set local role authenticated;
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000005","is_anonymous":false}';
select public.record_consent(true,false);
select public.join_invite(pg_temp.c('view_tok'),'觀看者');
select pg_temp.reject('select public.set_experience(pg_temp.c(''a_i'')::uuid,30,0)','forbidden');
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000002","is_anonymous":false}';
select public.set_visit(pg_temp.c('b_i')::uuid,'went');
select public.set_experience(pg_temp.c('b_i')::uuid,60,5);
select public.set_visit(pg_temp.c('b_i')::uuid,'skipped');
select pg_temp.check_ok(visit_status='skipped' and stay_min is null and queue_min is null and visited_at is null,'skip clears experience') from public.trip_items where id=pg_temp.c('b_i')::uuid;
select public.set_visit(pg_temp.c('b_i')::uuid,'went');
select public.set_experience(pg_temp.c('b_i')::uuid,60,5);
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000003","is_anonymous":false}';
select public.set_visit(pg_temp.c('c_i')::uuid,'went');
select public.set_experience(pg_temp.c('c_i')::uuid,45,null);
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000004","is_anonymous":false}';
select public.set_visit(pg_temp.c('d_i')::uuid,'went');
set local request.jwt.claims='{"sub":"f0000000-0000-4000-8000-000000000007","is_anonymous":false}';
select public.set_visit(pg_temp.c('p_i')::uuid,'went');
select pg_temp.reject('select count(*) from public.stats_visits','permission denied');
select pg_temp.reject('select * from public.report_places()','permission denied');
select pg_temp.reject('select public.set_trip_test(pg_temp.c(''c'')::uuid,true,''x'')','permission denied');
reset role;
select pg_temp.check_ok(count(*)=5,'experience event count including one receipt') from public.domain_events where name='item_experience' and props?'has_stay' and props?'has_queue' and props->>'kind'='place';
select pg_temp.check_ok(count(*)=0,'no names or minute values in event') from public.domain_events where name='item_experience' and props::text ~ '淺草|90|20|60|45';
select pg_temp.check_ok(excluded='no_stats_consent','consent exclusion') from public.stats_visits where item_id=pg_temp.c('d_i')::uuid;
select pg_temp.check_ok(excluded='template','template exclusion') from public.stats_visits where item_id=pg_temp.c('p_i')::uuid;
select pg_temp.check_ok(excluded='note','note exclusion') from public.stats_visits where item_id=pg_temp.c('a_n')::uuid;
update public.trip_items set est_max_minor=10000,currency='JPY' where id=pg_temp.c('a_i')::uuid;
select pg_temp.check_ok('actual_outlier'=any(flags),'cost outlier flag') from public.stats_visits where item_id=pg_temp.c('a_i')::uuid;
select pg_temp.check_ok(count(*)=0,'minimum three distinct trips') from public.report_places(1,'東京');
update public.trip_items set est_max_minor=100000 where id=pg_temp.c('a_i')::uuid;
select pg_temp.check_ok(count(*)=1 and bool_and(trips=3 and went=3 and median_stay_min=60 and median_queue_min=12.5),'normalized place report') from public.report_places(3,'東京') where place_key='淺草寺';
select pg_temp.check_ok(public.place_key('ＳＨＩＢＵＹＡ　ＳＫＹ')=public.place_key('Shibuya Sky'),'NFKC normalization');
select public.set_trip_test(pg_temp.c('c')::uuid,true,'內部測試帳號');
select pg_temp.check_ok(excluded='test','test trip exclusion') from public.stats_visits where item_id=pg_temp.c('c_i')::uuid;
select pg_temp.check_ok(count(*)=1,'test audit log') from public.audit_events where action='trip_marked_test' and target='trip:'||pg_temp.c('c');
select pg_temp.check_ok(count(*)=1 and bool_and(trips=2 and planned=2 and went=2 and mark_rate=1 and went_rate=1),'plan actual report') from public.report_plan_vs_actual() where dest_name='東京';
select pg_temp.check_ok(array['no_stats_consent','template','test','note']::text[] <@ array_agg(reason),'quality report') from public.report_data_quality() where category='excluded';
rollback;
\echo PASS v36 feedback SQL regression
