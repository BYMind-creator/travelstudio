-- AI 幫你排行程：付費功能，先給免費試用（v31。第一段：試用額度與付費牆，不含金流）
--
-- 決定（2026-11-23）：
--   * AI 排行程是付費功能。每個帳號可以免費試用 1 份「成功產生」的行程；失敗、逾時、拒答都不算。
--   * 試用完之後，畫面顯示「付費方案準備中」，使用者可以登記「開放時通知我」。
--   * 金流（定價、付款、發票、退款、條款）是第二段，這一版沒有。
--
-- 功能開關 feature_flags 'ai_planner' 的 value 多一個設定（改了馬上生效，不必重新部署）：
--   free_trials   每個帳號可以免費產生幾份行程（預設 1；設 0 就是不給試用）
--     update public.feature_flags set value = value || '{"free_trials": 2}' where key = 'ai_planner';
--
-- 已開通（不受試用次數限制）＝ entitlements 有一筆 feature = 'ai_planner'，而且 valid_until 是空的或還沒到。
-- 金流做好之前，由營運人員在 SQL Editor 手動開通（給測試者或先談好的客戶）：
--     select public.ai_grant('someone@example.com');                         -- 不限期
--     select public.ai_grant('someone@example.com', now() + interval '30 days');
--     select public.ai_revoke('someone@example.com');
-- 已開通的人產生的行程不佔免費額度；每人每天的需求數與全站每天的次數上限照舊。
--
-- 「開放時通知我」記在原本預留的 notification_prefs.channels 的 ai_paid：{"at": 登記時間, "lang": 介面語言}。
-- 程式不會自動寄信；付費方案開放時由營運人員匯出名單（README「營運常用 SQL」）。
--
-- 沿用原本預留的 entitlements 與 notification_prefs 兩張表，沒有新增資料表。

update public.feature_flags
   set value = coalesce(value, '{}'::jsonb) || jsonb_build_object('free_trials', 1)
 where key = 'ai_planner';

-- 這筆需求認領時是不是用免費試用（已開通的人是 false）。計算「用掉幾次試用」只算 true 的
alter table public.ai_plan_requests add column free_trial boolean;

-- 是否已開通（內部用）
create or replace function public.ai_entitled(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.entitlements e
                  where e.user_id = p_user and e.feature = 'ai_planner' and (e.valid_until is null or e.valid_until > now()))
$$;

-- 用掉幾次免費試用：成功產生、而且當時不是已開通的
create or replace function public.ai_trials_used(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.ai_plan_requests
   where user_id = p_user and status = 'generated' and free_trial is not false
$$;

-- 我的額度：前端用來顯示「免費試用還剩 N 次」或付費牆
create or replace function public.ai_plan_quota() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_free int := greatest(public.ai_plan_setting('free_trials', 1), 0); v_used int;
begin
  perform public.require_full_account();
  v_used := public.ai_trials_used(auth.uid());
  return jsonb_build_object(
    'free', v_free, 'used', v_used, 'left', greatest(v_free - v_used, 0),
    'entitled', public.ai_entitled(auth.uid()),
    'notify', exists (select 1 from public.notification_prefs n where n.user_id = auth.uid() and n.channels ? 'ai_paid'));
end $$;

-- 開放時通知我：登記／取消。重複登記保留第一次的時間
create or replace function public.ai_paid_notify(p_on boolean default true, p_lang text default 'zh') returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_on boolean := coalesce(p_on, true);
        v_entry jsonb := jsonb_build_object('at', now(), 'lang', case when p_lang = 'en' then 'en' else 'zh' end);
begin
  perform public.require_full_account();
  if v_on then
    insert into public.notification_prefs as n (user_id, channels) values (auth.uid(), jsonb_build_object('ai_paid', v_entry))
    on conflict (user_id) do update set channels = n.channels || jsonb_build_object('ai_paid', v_entry)
      where not (n.channels ? 'ai_paid');
  else
    update public.notification_prefs set channels = channels - 'ai_paid' where user_id = auth.uid();
  end if;
  perform public.emit('ai_paid_interest', null, jsonb_build_object('on', v_on));
  return v_on;
end $$;

-- 認領：多檢查免費額度。同一個人的認領用交易鎖排隊，兩個視窗同時按也只會用掉一次
create or replace function public.ai_plan_claim(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.ai_plan_requests; v_place public.places; v_ent boolean; v_free int; v_busy int;
begin
  perform public.require_full_account();
  if public.ai_plan_mode() <> 'generate' then raise exception 'ai_disabled' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai_plan:' || auth.uid()::text, 0));
  select * into r from public.ai_plan_requests where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  if r.status = 'generated' then raise exception 'ai_already_generated' using errcode = '22023'; end if;
  if r.status = 'generating' and r.started_at > now() - interval '5 minutes' then raise exception 'ai_in_progress' using errcode = '55000'; end if;
  if r.status not in ('pending', 'failed', 'generating') then raise exception 'not_found' using errcode = '22023'; end if;
  if r.attempts >= 3 then raise exception 'ai_attempts_exceeded' using errcode = '54000'; end if;

  -- 免費試用：沒開通的人，成功產生過的份數達到額度就擋下（失敗的不算）；另一份還在產生中也先擋，免得超用
  v_ent := public.ai_entitled(auth.uid());
  if not v_ent then
    v_free := greatest(public.ai_plan_setting('free_trials', 1), 0);
    if public.ai_trials_used(auth.uid()) >= v_free then raise exception 'ai_trial_used' using errcode = '42501'; end if;
    select count(*) into v_busy from public.ai_plan_requests
     where user_id = auth.uid() and id <> p_id and status = 'generating' and started_at > now() - interval '5 minutes';
    if public.ai_trials_used(auth.uid()) + v_busy >= v_free then raise exception 'ai_in_progress' using errcode = '55000'; end if;
  end if;

  if (select count(*) from public.ai_plan_requests where started_at > now() - interval '1 day')
     >= public.ai_plan_setting('global_daily_limit', 200) then
    raise exception 'ai_busy' using errcode = '54000';
  end if;
  update public.ai_plan_requests set status = 'generating', attempts = attempts + 1, started_at = now(), error = null, free_trial = not v_ent
   where id = p_id returning * into r;
  select * into v_place from public.places where id = r.place_id;
  return jsonb_build_object(
    'id', r.id, 'destination', r.destination, 'days', r.days, 'start_date', r.start_date,
    'must_visit', to_jsonb(r.must_visit), 'must_eat', to_jsonb(r.must_eat), 'notes', r.notes, 'urls', to_jsonb(r.urls),
    'lang', r.lang, 'attempt', r.attempts, 'party_size', r.party_size, 'free_trial', r.free_trial,
    -- 照片開關：只有明確設成 false 才關
    'photos', coalesce((select (value -> 'photos') is distinct from 'false'::jsonb from public.feature_flags where key = 'ai_planner'), true),
    'place', case when v_place.id is null then null
                  else jsonb_build_object('name_zh', v_place.name_zh, 'name_en', v_place.name_en, 'timezone', v_place.timezone) end);
end $$;

-- 前端事件白名單：加上「看到付費牆」
create or replace function public.log_event(p_name text, p_trip uuid default null, p_props jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  if p_name not in ('invite_copied','share_opened','outbound_clicked','export_pdf','explore_viewed','ai_paywall_viewed') then
    raise exception 'event_not_allowed' using errcode = '22023';
  end if;
  if pg_column_size(coalesce(p_props, '{}')) > 2048 then raise exception 'props_too_large' using errcode = '22023'; end if;
  if p_trip is not null and public.trip_role(p_trip) is null
     and not exists (select 1 from public.trips where id = p_trip and visibility <> 'private' and deleted_at is null) then
    return;
  end if;
  perform public.emit(p_name, p_trip, p_props);
end $$;

-- 匯出我的資料：加上開通紀錄與通知登記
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
              from public.ai_plan_requests r where r.user_id = auth.uid()),
    'entitlements', (select coalesce(jsonb_agg(jsonb_build_object('feature', e.feature, 'valid_until', e.valid_until) order by e.feature), '[]')
              from public.entitlements e where e.user_id = auth.uid()),
    'notifications', coalesce((select n.channels from public.notification_prefs n where n.user_id = auth.uid()), '{}'::jsonb)
  )
$$;

-- 營運（只能在 SQL Editor 執行）：手動開通／取消開通，寫入稽核紀錄
create or replace function public.ai_grant(p_email text, p_until timestamptz default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_n int;
begin
  select count(*), min(id::text)::uuid into v_n, v_user from auth.users
   where lower(email) = lower(btrim(coalesce(p_email, ''))) and not coalesce(is_anonymous, false);
  if v_n = 0 then raise exception '找不到這個 Email 的正式帳號：%（對方要先用這個 Email 登入過網站）', p_email; end if;
  if v_n > 1 then raise exception '這個 Email 對到 % 個帳號，請改用帳號 ID 直接寫入 entitlements', v_n; end if;
  insert into public.entitlements (user_id, feature, valid_until) values (v_user, 'ai_planner', p_until)
  on conflict (user_id, feature) do update set valid_until = excluded.valid_until;
  insert into public.audit_events (action, target, reason)
  values ('ai_grant', v_user::text, coalesce('到 ' || to_char(p_until, 'YYYY-MM-DD'), '不限期'));
  return 'AI 排行程已開通：' || lower(btrim(p_email)) || coalesce('，到 ' || to_char(p_until, 'YYYY-MM-DD'), '，不限期');
end $$;

create or replace function public.ai_revoke(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  with gone as (
    delete from public.entitlements e using auth.users u
     where u.id = e.user_id and e.feature = 'ai_planner' and lower(u.email) = lower(btrim(coalesce(p_email, '')))
    returning e.user_id)
  , logged as (
    insert into public.audit_events (action, target, reason) select 'ai_revoke', user_id::text, null from gone returning 1)
  select count(*) into v_n from logged;
  return case when v_n > 0 then 'AI 排行程已取消開通：' || lower(btrim(p_email)) else '這個 Email 沒有開通紀錄：' || p_email end;
end $$;

revoke execute on function public.ai_entitled(uuid), public.ai_trials_used(uuid), public.ai_plan_quota(), public.ai_paid_notify(boolean, text),
  public.ai_grant(text, timestamptz), public.ai_revoke(text) from public, anon, authenticated;
grant execute on function public.ai_plan_quota(), public.ai_paid_notify(boolean, text) to authenticated;
