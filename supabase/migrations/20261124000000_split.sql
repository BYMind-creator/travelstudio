-- 分帳（v32。第一段：帳本、分攤、約定匯率、結算、代記名額、試用與付費牆；不含金流）
--
-- 決定（2026-11-23）：
--   * 現有的預估、已付、未付、預算上限、實際花費維持免費、不改行為；分帳是疊在上面的一層「帳本」。
--   * 僅檢視的成員可以記「自己付的」支出，並改、刪自己記的。
--   * 沒加入行程的同行者可以「代記」：建立者填一個代稱（使用者自己取、認得出是誰就好），不設告知或請求程序。
--   * 卡片只要有同幣別的支出，它的已付金額與實際花費就等於這些支出的合計。
--   * 系統只記錄與計算，不經手任何款項；「標記已轉」只是成員自己的記錄。
--
-- 功能開關 feature_flags 'split'（改了馬上生效，不必重新部署）：
--   enabled      false = 不開放開啟分帳（已開啟的行程照常使用）
--   free_trips   每位建立者可以有幾趟「完整開放」的試用（預設 1；設 0 就是不給試用）
--   basic_free   試用用完之後，基本分帳是否仍然免費（預設 true；false = 分帳整包付費）
--     update public.feature_flags set value = value || '{"free_trips": 2}' where key = 'split';
--
-- 每趟行程開啟分帳時定下等級（trip_split.tier），之後不會因為試用用完或開通到期而降級：
--   full   完整：其他幣別與約定匯率、實際入帳金額、自訂金額分攤、代記沒加入的人、下載 CSV
--   basic  基本：主要幣別、平均分攤、結算、標記已轉、複製結算文字
-- 已開通（不受試用趟數限制）＝ entitlements 有一筆 feature = 'split'，而且 valid_until 是空的或還沒到。
-- 金流做好之前由營運人員在 SQL Editor 手動開通：
--     select public.split_grant('someone@example.com');
--     select public.split_grant('someone@example.com', now() + interval '30 days');
--     select public.split_revoke('someone@example.com');
-- 開通之後，建立者在基本等級的行程再按一次開啟（或重新整理帳本）就會升成完整。
--
-- 金額一律以該幣別的最小單位儲存，與卡片相同（前端用 Intl 取小數位數；cur_digits 是資料庫這邊的對照）。
-- 預留的 expense_shares（以 item_id、user_id 為鍵）從來沒有使用過，這裡改成掛在支出與參與的人底下。

insert into public.feature_flags (key, enabled, value)
values ('split', true, '{"free_trips": 1, "basic_free": true}')
on conflict (key) do nothing;

-- ---------- 資料表 ----------
create table public.trip_split (
  trip_id    uuid primary key references public.trips(id) on delete cascade,
  tier       text not null check (tier in ('full', 'basic')),
  trial      boolean not null default false,                       -- 用試用額度開的
  enabled_by uuid references auth.users(id) on delete set null,
  enabled_at timestamptz not null default now()
);

-- 帳本裡的「人」：成員（user_id）或代記的人（label，使用者自己取的代稱）。帳號刪除後 user_id 變空，顯示成「已離開的旅伴」。
-- 支出、分攤、結清紀錄指向這裡的外鍵都是 on delete cascade：只有整趟行程刪除時才會連帶刪掉；
-- 單獨移除代記的人要走 participant_remove，它會先確認沒有被用到
create table public.trip_participants (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,
  label      text check (char_length(label) between 1 and 20),      -- 代記的人的代稱；成員是空的（名稱沿用行程裡的暱稱）
  created_at timestamptz not null default now(),
  unique (trip_id, user_id),
  unique (trip_id, label),
  check (user_id is null or label is null)
);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips(id) on delete cascade,
  item_id      uuid references public.trip_items(id) on delete set null,
  title        text not null check (char_length(title) between 1 and 60),
  amount_minor bigint not null check (amount_minor > 0),
  currency     char(3) not null check (currency ~ '^[A-Z]{3}$'),
  paid_by      uuid not null references public.trip_participants(id) on delete cascade,
  paid_on      date not null,
  split_mode   text not null check (split_mode in ('equal', 'custom')),
  settle_minor bigint check (settle_minor > 0),                    -- 實際入帳的主要幣別金額（選填）
  note         text check (note is null or char_length(note) <= 200),
  created_by   uuid references auth.users(id) on delete set null,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index on public.expenses (trip_id) where deleted_at is null;
create index on public.expenses (item_id) where deleted_at is null;

drop table public.expense_shares;
create table public.expense_shares (
  expense_id     uuid not null references public.expenses(id) on delete cascade,
  participant_id uuid not null references public.trip_participants(id) on delete cascade,
  share_minor    bigint not null check (share_minor > 0),
  primary key (expense_id, participant_id)
);

-- 每趟每個外幣一個約定匯率：1 單位外幣 = rate 單位主要幣別。全站用的 fx_rates 繼續預留
create table public.trip_fx_rates (
  trip_id    uuid not null references public.trips(id) on delete cascade,
  currency   char(3) not null check (currency ~ '^[A-Z]{3}$'),
  rate       numeric not null check (rate > 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, currency)
);

-- 標記已轉的紀錄
create table public.settlements (
  id               uuid primary key default gen_random_uuid(),
  trip_id          uuid not null references public.trips(id) on delete cascade,
  from_participant uuid not null references public.trip_participants(id) on delete cascade,
  to_participant   uuid not null references public.trip_participants(id) on delete cascade,
  amount_minor     bigint not null check (amount_minor > 0),
  currency         char(3) not null check (currency ~ '^[A-Z]{3}$'),
  settled_on       date not null default current_date,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  check (from_participant <> to_participant)
);
create index on public.settlements (trip_id) where deleted_at is null;

-- 帳本只透過下面的函式讀寫；資料表本身不開放
alter table public.trip_split        enable row level security;
alter table public.trip_participants enable row level security;
alter table public.expenses          enable row level security;
alter table public.expense_shares    enable row level security;
alter table public.trip_fx_rates     enable row level security;
alter table public.settlements       enable row level security;
revoke all on public.trip_split, public.trip_participants, public.expenses, public.expense_shares, public.trip_fx_rates, public.settlements
  from anon, authenticated;
grant all on public.trip_split, public.trip_participants, public.expenses, public.expense_shares, public.trip_fx_rates, public.settlements
  to service_role;

-- ---------- 內部輔助 ----------
-- 幣別的小數位數（ISO 4217；與瀏覽器 Intl.NumberFormat 的結果一致）
create or replace function public.cur_digits(p text) returns int
language sql immutable set search_path = '' as $$
  select case when p in ('BIF','CLP','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','UYI','VND','VUV','XAF','XOF','XPF') then 0
              when p in ('BHD','IQD','JOD','KWD','LYD','OMR','TND') then 3
              when p in ('CLF','UYW') then 4
              else 2 end
$$;

create or replace function public.split_setting(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value ->> p_key)::int from public.feature_flags where key = 'split'), p_default)
$$;

create or replace function public.split_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'split'), false)
$$;

create or replace function public.split_basic_free() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value ->> 'basic_free')::boolean from public.feature_flags where key = 'split'), true)
$$;

create or replace function public.split_entitled(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.entitlements e
                  where e.user_id = p_user and e.feature = 'split' and (e.valid_until is null or e.valid_until > now()))
$$;

-- 用掉幾趟試用：記在原本預留的 usage_counters，行程刪掉也不會還回來
create or replace function public.split_trials_used(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(used)::int from public.usage_counters where user_id = p_user and feature = 'split_trial'), 0)
$$;

-- 成員都要有一筆「參與的人」；之後才加入的成員在讀帳本或記帳時補上
create or replace function public.split_sync_participants(p_trip uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.trip_participants (trip_id, user_id)
  select c.trip_id, c.user_id from public.collaborators c where c.trip_id = p_trip
  on conflict (trip_id, user_id) do nothing
$$;

-- 名單與順序：目前的成員（依加入時間）→ 已離開的 → 代記的人（依新增時間）。「名單第一位」就是照這個順序
create or replace function public.split_roster(p_trip uuid)
returns table (id uuid, user_id uuid, label text, name text, role public.member_role, gone boolean, ord bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.user_id, p.label, c.nickname, c.role, (p.label is null and c.user_id is null),
         row_number() over (order by (p.label is not null), (c.user_id is null), c.joined_at, p.created_at, p.id)
    from public.trip_participants p
    left join public.collaborators c on c.trip_id = p.trip_id and c.user_id = p.user_id
   where p.trip_id = p_trip
$$;

-- 每筆支出換成結算用的金額。
--   grp      這筆算在哪個幣別底下：主要幣別；外幣沒有約定匯率也沒填實際入帳金額時，留在自己的幣別分開結算
--   kind     paid = 付款人付的；share = 每個人該分攤的
-- 換算：先把總額換成主要幣別並四捨五入到最小單位，再依分攤比例分給每個人；
-- 尾差加在付款人身上，付款人不在分攤名單時加在名單第一位。每筆的分攤合計一定等於總額。
create or replace function public.split_lines(p_trip uuid)
returns table (expense_id uuid, pid uuid, kind text, grp text, minor bigint)
language sql stable security definer set search_path = '' as $$
  with ex as (
    select e.id, e.paid_by, e.currency::text as cur, t.base_currency::text as base, e.amount_minor,
           case when e.currency = t.base_currency then e.amount_minor
                when e.settle_minor is not null then e.settle_minor
                when r.rate is not null then
                  round(e.amount_minor * r.rate * power(10::numeric, public.cur_digits(t.base_currency) - public.cur_digits(e.currency)))::bigint
           end as conv
      from public.expenses e
      join public.trips t on t.id = e.trip_id
      left join public.trip_fx_rates r on r.trip_id = e.trip_id and r.currency = e.currency
     where e.trip_id = p_trip and e.deleted_at is null),
  sh as (
    select x.id, x.paid_by, x.cur, x.base, x.conv, s.participant_id,
           case when x.conv is null or x.cur = x.base then s.share_minor
                else floor(s.share_minor::numeric * x.conv / x.amount_minor)::bigint end as part,
           row_number() over (partition by x.id order by (s.participant_id = x.paid_by) desc, ro.ord) as rk
      from ex x
      join public.expense_shares s on s.expense_id = x.id
      join public.split_roster(p_trip) ro on ro.id = s.participant_id),
  fx as (select sh.*, sum(part) over (partition by id) as psum from sh)
  select x.id, x.paid_by, 'paid', case when x.conv is null then x.cur else x.base end, coalesce(x.conv, x.amount_minor) from ex x
  union all
  select f.id, f.participant_id, 'share', case when f.conv is null then f.cur else f.base end,
         f.part + case when f.rk = 1 and f.conv is not null and f.cur <> f.base then f.conv - f.psum else 0 end
    from fx f
$$;

-- 建議轉帳：每次讓欠最多的人付給被欠最多的人，直到歸零；筆數最多是人數減 1
create or replace function public.split_transfers(p_balances jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare ids uuid[]; bal bigint[]; i int; lo int; hi int; amt bigint; v_out jsonb := '[]'::jsonb; guard int := 0;
begin
  select array_agg((x ->> 'p')::uuid order by o), array_agg((x ->> 'balance')::bigint order by o)
    into ids, bal from jsonb_array_elements(coalesce(p_balances, '[]'::jsonb)) with ordinality as t(x, o);
  if ids is null then return v_out; end if;
  loop
    lo := null; hi := null;
    for i in 1 .. array_length(bal, 1) loop
      if bal[i] < 0 and (lo is null or bal[i] < bal[lo]) then lo := i; end if;
      if bal[i] > 0 and (hi is null or bal[i] > bal[hi]) then hi := i; end if;
    end loop;
    exit when lo is null or hi is null;
    amt := least(-bal[lo], bal[hi]);
    v_out := v_out || jsonb_build_object('from', ids[lo], 'to', ids[hi], 'amount_minor', amt);
    bal[lo] := bal[lo] + amt; bal[hi] := bal[hi] - amt;
    guard := guard + 1; exit when guard > 200;
  end loop;
  return v_out;
end $$;

-- 卡片與帳本同步：卡片只要有同幣別的支出，已付金額與實際花費就等於這些支出的合計；沒有支出的卡片不動（維持手填）
create or replace function public.split_sync_item(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_cur text; v_sum bigint; v_n int;
begin
  if p_item is null then return; end if;
  select coalesce(i.currency, t.base_currency)::text into v_cur
    from public.trip_items i join public.trips t on t.id = i.trip_id where i.id = p_item and i.deleted_at is null;
  if v_cur is null then return; end if;
  select coalesce(sum(amount_minor), 0), count(*) into v_sum, v_n
    from public.expenses where item_id = p_item and deleted_at is null and currency = v_cur;
  if v_n > 0 then
    update public.trip_items set paid_minor = v_sum, actual_minor = v_sum, currency = v_cur, updated_at = now() where id = p_item;
  end if;
end $$;

-- 帳本有支出之後不能換主要幣別（約定匯率是相對主要幣別的）
create or replace function public.split_lock_currency() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.base_currency is distinct from old.base_currency
     and exists (select 1 from public.expenses e where e.trip_id = new.id and e.deleted_at is null) then
    raise exception 'split_currency_locked' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger split_lock_currency before update of base_currency on public.trips
  for each row execute function public.split_lock_currency();

-- ---------- 額度與開啟 ----------
create or replace function public.split_quota() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_free int := greatest(public.split_setting('free_trips', 1), 0); v_used int;
begin
  perform public.require_full_account();
  v_used := public.split_trials_used(auth.uid());
  return jsonb_build_object(
    'enabled', public.split_on(), 'free', v_free, 'used', v_used, 'left', greatest(v_free - v_used, 0),
    'entitled', public.split_entitled(auth.uid()), 'basic_free', public.split_basic_free(),
    'notify', exists (select 1 from public.notification_prefs n where n.user_id = auth.uid() and n.channels ? 'split_paid'));
end $$;

-- 開啟這趟的分帳（只有建立者）。同一個人的開啟用交易鎖排隊，兩個視窗同時按也只會用掉一趟試用。
-- 已經開啟的行程再呼叫一次：建立者之後開通了、或試用額度被調高，基本等級會升成完整。
create or replace function public.split_enable(p_trip uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.trip_split; v_ent boolean; v_free int; v_tier text; v_trial boolean := false; v_has boolean;
begin
  perform public.require_member(p_trip, array['owner']::public.member_role[]);
  perform public.require_full_account();
  perform pg_advisory_xact_lock(hashtextextended('split:' || auth.uid()::text, 0));
  select * into s from public.trip_split where trip_id = p_trip;
  v_has := found;
  if not v_has and not public.split_on() then raise exception 'split_disabled' using errcode = '42501'; end if;
  if (select base_currency from public.trips where id = p_trip) is null then
    raise exception 'split_needs_currency' using errcode = '22023';
  end if;
  v_ent := public.split_entitled(auth.uid());
  v_free := greatest(public.split_setting('free_trips', 1), 0);
  if v_has and s.tier = 'full' then
    return jsonb_build_object('tier', s.tier, 'trial', s.trial, 'changed', false);
  end if;
  if v_ent then v_tier := 'full';
  elsif public.split_trials_used(auth.uid()) < v_free then v_tier := 'full'; v_trial := true;
  elsif v_has then return jsonb_build_object('tier', s.tier, 'trial', s.trial, 'changed', false);
  elsif public.split_basic_free() then v_tier := 'basic';
  else raise exception 'split_paywall' using errcode = '42501';
  end if;
  insert into public.trip_split as ts (trip_id, tier, trial, enabled_by) values (p_trip, v_tier, v_trial, auth.uid())
  on conflict (trip_id) do update set tier = excluded.tier, trial = excluded.trial;
  if v_trial then
    insert into public.usage_counters as u (user_id, feature, period, used) values (auth.uid(), 'split_trial', date '1970-01-01', 1)
    on conflict (user_id, feature, period) do update set used = u.used + 1;
  end if;
  perform public.split_sync_participants(p_trip);
  perform public.touch_trip(p_trip);
  perform public.emit('split_enabled', p_trip, jsonb_build_object('tier', v_tier, 'trial', v_trial, 'upgrade', v_has));
  return jsonb_build_object('tier', v_tier, 'trial', v_trial, 'changed', true);
end $$;

-- 開放時通知我：登記／取消（記在 notification_prefs.channels 的 split_paid）
create or replace function public.split_paid_notify(p_on boolean default true, p_lang text default 'zh') returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_on boolean := coalesce(p_on, true);
        v_entry jsonb := jsonb_build_object('at', now(), 'lang', case when p_lang = 'en' then 'en' else 'zh' end);
begin
  perform public.require_full_account();
  if v_on then
    insert into public.notification_prefs as n (user_id, channels) values (auth.uid(), jsonb_build_object('split_paid', v_entry))
    on conflict (user_id) do update set channels = n.channels || jsonb_build_object('split_paid', v_entry)
      where not (n.channels ? 'split_paid');
  else
    update public.notification_prefs set channels = channels - 'split_paid' where user_id = auth.uid();
  end if;
  perform public.emit('split_paid_interest', null, jsonb_build_object('on', v_on));
  return v_on;
end $$;

-- ---------- 讀取 ----------
-- 帳本的全部內容＋算好的每人餘額與建議轉帳（所有成員看到同一份）。只有成員讀得到
create or replace function public.split_get(p_trip uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.trip_split; v_base text; v_me uuid; v_groups jsonb;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if public.trip_role(p_trip) is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select base_currency::text into v_base from public.trips where id = p_trip;
  select * into s from public.trip_split where trip_id = p_trip;
  if not found then
    return jsonb_build_object('enabled', false, 'available', public.split_on(), 'base', v_base);
  end if;
  perform public.split_sync_participants(p_trip);
  select id into v_me from public.trip_participants where trip_id = p_trip and user_id = auth.uid();

  with ln as (select * from public.split_lines(p_trip)),
  st as (select * from public.settlements where trip_id = p_trip and deleted_at is null),
  g as (select grp from ln union select currency::text from st),
  b as (
    select g.grp, ro.id as pid, ro.ord,
           coalesce((select sum(minor) from ln where ln.grp = g.grp and ln.pid = ro.id and ln.kind = 'paid'), 0)::bigint as paid,
           coalesce((select sum(minor) from ln where ln.grp = g.grp and ln.pid = ro.id and ln.kind = 'share'), 0)::bigint as share,
           coalesce((select sum(amount_minor) from st where st.currency = g.grp and st.from_participant = ro.id), 0)::bigint as sent,
           coalesce((select sum(amount_minor) from st where st.currency = g.grp and st.to_participant = ro.id), 0)::bigint as received
      from g cross join public.split_roster(p_trip) ro),
  bj as (
    select grp, sum(paid)::bigint as total,
           jsonb_agg(jsonb_build_object('p', pid, 'paid', paid, 'share', share, 'sent', sent, 'received', received,
                                        'balance', paid - share + sent - received) order by ord) as balances
      from b group by grp)
  select coalesce(jsonb_agg(jsonb_build_object('currency', grp, 'total', total, 'balances', balances,
                                               'transfers', public.split_transfers(balances))
                            order by (grp = v_base) desc, grp), '[]'::jsonb)
    into v_groups from bj;

  return jsonb_build_object(
    'enabled', true, 'available', public.split_on(), 'tier', s.tier, 'trial', s.trial, 'base', v_base, 'me', v_me,
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'label', r.label, 'name', r.name, 'role', r.role,
                        'me', r.id = v_me, 'gone', r.gone) order by r.ord), '[]'::jsonb) from public.split_roster(p_trip) r),
    'rates', (select coalesce(jsonb_object_agg(f.currency, f.rate), '{}'::jsonb) from public.trip_fx_rates f where f.trip_id = p_trip),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', e.id, 'item_id', e.item_id, 'title', e.title, 'amount_minor', e.amount_minor, 'currency', e.currency,
                        'paid_by', e.paid_by, 'paid_on', e.paid_on, 'split_mode', e.split_mode, 'settle_minor', e.settle_minor, 'note', e.note,
                        'mine', e.created_by = auth.uid(), 'updated_at', e.updated_at,
                        'created_name', (select c.nickname from public.collaborators c where c.trip_id = p_trip and c.user_id = e.created_by),
                        'updated_name', (select c.nickname from public.collaborators c where c.trip_id = p_trip and c.user_id = e.updated_by),
                        'base_minor', case when e.currency <> v_base and l.grp = v_base then l.minor end,
                        'shares', (select coalesce(jsonb_agg(jsonb_build_object('p', x.participant_id, 'minor', x.share_minor)), '[]'::jsonb)
                                     from public.expense_shares x where x.expense_id = e.id))
                        order by e.paid_on, e.created_at), '[]'::jsonb)
                   from public.expenses e
                   left join public.split_lines(p_trip) l on l.expense_id = e.id and l.kind = 'paid'
                  where e.trip_id = p_trip and e.deleted_at is null),
    'settlements', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', x.id, 'from', x.from_participant, 'to', x.to_participant, 'amount_minor', x.amount_minor,
                        'currency', x.currency, 'settled_on', x.settled_on,
                        'by_name', (select c.nickname from public.collaborators c where c.trip_id = p_trip and c.user_id = x.created_by),
                        'after_edit', exists (select 1 from public.expenses e where e.trip_id = p_trip and e.updated_at > x.created_at))
                        order by x.created_at), '[]'::jsonb)
                      from public.settlements x where x.trip_id = p_trip and x.deleted_at is null),
    'groups', v_groups);
end $$;

-- ---------- 記帳 ----------
-- p：{id?, title, amount_minor, currency, paid_by, paid_on, split_mode: equal|custom,
--     people: [參與的人 id]（平均）, shares: [{p, minor}]（自訂）, settle_minor?, note?, item_id?}
create or replace function public.expense_save(p_trip uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_role public.member_role := public.trip_role(p_trip); s public.trip_split; prev public.expenses;
        v_id uuid := nullif(p ->> 'id', '')::uuid; v_me uuid; v_base text;
        v_title text := btrim(coalesce(p ->> 'title', '')); v_amount bigint := (p ->> 'amount_minor')::bigint;
        v_cur text := upper(coalesce(p ->> 'currency', '')); v_payer uuid := nullif(p ->> 'paid_by', '')::uuid;
        v_on date := nullif(p ->> 'paid_on', '')::date; v_mode text := coalesce(p ->> 'split_mode', 'equal');
        v_settle bigint := nullif(p ->> 'settle_minor', '')::bigint; v_item uuid := nullif(p ->> 'item_id', '')::uuid;
        v_note text := nullif(btrim(coalesce(p ->> 'note', '')), '');
        v_ids uuid[]; v_amts bigint[]; v_n int; v_each bigint; v_rem bigint; v_first uuid; i int;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if v_role is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from public.trip_split where trip_id = p_trip;
  if not found then raise exception 'split_not_enabled' using errcode = '42501'; end if;
  perform public.split_sync_participants(p_trip);
  select id into v_me from public.trip_participants where trip_id = p_trip and user_id = auth.uid();
  select base_currency::text into v_base from public.trips where id = p_trip;

  if char_length(v_title) not between 1 and 60 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if v_cur !~ '^[A-Z]{3}$' then raise exception 'invalid_currency' using errcode = '22023'; end if;
  if v_on is null then raise exception 'invalid_date' using errcode = '22023'; end if;
  if v_mode not in ('equal', 'custom') then raise exception 'invalid_split' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 200 then raise exception 'expense_note_too_long' using errcode = '22023'; end if;
  if v_settle is not null and v_settle <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if v_cur = v_base then v_settle := null; end if;
  if v_payer is null or not exists (select 1 from public.trip_participants where id = v_payer and trip_id = p_trip) then
    raise exception 'invalid_payer' using errcode = '22023';
  end if;
  if v_item is not null and not exists (select 1 from public.trip_items where id = v_item and trip_id = p_trip and deleted_at is null) then
    raise exception 'invalid_item' using errcode = '22023';
  end if;

  if v_id is not null then
    select * into prev from public.expenses where id = v_id and trip_id = p_trip and deleted_at is null for update;
    if not found then raise exception 'not_found' using errcode = '22023'; end if;
  end if;
  -- 僅檢視：只能記自己付的，只能改自己記的
  if v_role = 'viewer' then
    if v_payer is distinct from v_me or (v_id is not null and prev.created_by is distinct from auth.uid()) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;
  -- 基本等級：主要幣別、平均分攤
  if s.tier = 'basic' and (v_cur <> v_base or v_mode <> 'equal' or v_settle is not null) then
    raise exception 'split_paywall' using errcode = '42501';
  end if;

  -- 分攤名單：依名單順序排好
  if v_mode = 'equal' then
    select array_agg(r.id order by r.ord) into v_ids from public.split_roster(p_trip) r
     where r.id in (select x::uuid from jsonb_array_elements_text(coalesce(p -> 'people', '[]'::jsonb)) x);
    v_n := coalesce(array_length(v_ids, 1), 0);
    if v_n = 0 or v_n <> (select count(distinct x) from jsonb_array_elements_text(coalesce(p -> 'people', '[]'::jsonb)) x) then
      raise exception 'invalid_people' using errcode = '22023';
    end if;
    v_each := v_amount / v_n; v_rem := v_amount - v_each * v_n;
    v_first := case when v_payer = any(v_ids) then v_payer else v_ids[1] end;   -- 餘數給付款人；不在名單時給名單第一位
    v_amts := array(select v_each + case when u = v_first then v_rem else 0 end from unnest(v_ids) with ordinality as t(u, o) order by o);
  else
    select array_agg(r.id order by r.ord), array_agg((x ->> 'minor')::bigint order by r.ord) into v_ids, v_amts
      from jsonb_array_elements(coalesce(p -> 'shares', '[]'::jsonb)) x
      join public.split_roster(p_trip) r on r.id = (x ->> 'p')::uuid
     where coalesce((x ->> 'minor')::bigint, 0) <> 0;
    v_n := coalesce(array_length(v_ids, 1), 0);
    if v_n = 0 or exists (select 1 from unnest(v_amts) a where a < 0)
       or v_n <> (select count(distinct x ->> 'p') from jsonb_array_elements(coalesce(p -> 'shares', '[]'::jsonb)) x
                   where coalesce((x ->> 'minor')::bigint, 0) <> 0) then
      raise exception 'invalid_people' using errcode = '22023';
    end if;
    if (select sum(a) from unnest(v_amts) a) <> v_amount then raise exception 'shares_mismatch' using errcode = '22023'; end if;
  end if;

  if v_id is null then
    if (select count(*) from public.expenses where trip_id = p_trip and deleted_at is null) >= 500 then
      raise exception 'expense_limit' using errcode = '54000';
    end if;
    insert into public.expenses (trip_id, item_id, title, amount_minor, currency, paid_by, paid_on, split_mode, settle_minor, note, created_by, updated_by)
    values (p_trip, v_item, v_title, v_amount, v_cur, v_payer, v_on, v_mode, v_settle, v_note, auth.uid(), auth.uid())
    returning id into v_id;
  else
    update public.expenses set item_id = v_item, title = v_title, amount_minor = v_amount, currency = v_cur, paid_by = v_payer,
           paid_on = v_on, split_mode = v_mode, settle_minor = v_settle, note = v_note, updated_by = auth.uid(), updated_at = now()
     where id = v_id;
    delete from public.expense_shares where expense_id = v_id;
  end if;
  for i in 1 .. v_n loop
    if v_amts[i] > 0 then
      insert into public.expense_shares (expense_id, participant_id, share_minor) values (v_id, v_ids[i], v_amts[i]);
    end if;
  end loop;

  if prev.id is not null and prev.item_id is distinct from v_item then perform public.split_sync_item(prev.item_id); end if;
  perform public.split_sync_item(v_item);
  perform public.touch_trip(p_trip);
  if prev.id is null then
    perform public.emit('expense_added', p_trip, jsonb_build_object('foreign', v_cur <> v_base, 'mode', v_mode, 'linked', v_item is not null, 'people', v_n));
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.expense_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.expenses; v_role public.member_role;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select * into e from public.expenses where id = p_id and deleted_at is null;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  v_role := public.trip_role(e.trip_id);
  if v_role is null or (v_role = 'viewer' and e.created_by is distinct from auth.uid()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.expenses set deleted_at = now(), updated_by = auth.uid(), updated_at = now() where id = p_id;
  perform public.split_sync_item(e.item_id);
  perform public.touch_trip(e.trip_id);
end $$;

-- ---------- 代記的人、匯率、結清 ----------
-- 代記沒加入行程的人（只有建立者；完整等級）：填一個代稱，20 字內，同一趟不能重複
create or replace function public.participant_add(p_trip uuid, p_label text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.trip_split; v_label text := btrim(coalesce(p_label, '')); v_id uuid;
begin
  perform public.require_member(p_trip, array['owner']::public.member_role[]);
  select * into s from public.trip_split where trip_id = p_trip;
  if not found then raise exception 'split_not_enabled' using errcode = '42501'; end if;
  if s.tier <> 'full' then raise exception 'split_paywall' using errcode = '42501'; end if;
  if char_length(v_label) not between 1 and 20 then raise exception 'invalid_alias' using errcode = '22023'; end if;
  perform public.split_sync_participants(p_trip);
  perform 1 from public.trips where id = p_trip for update;
  if (select count(*) from public.trip_participants where trip_id = p_trip) >= 30 then
    raise exception 'participant_limit' using errcode = '54000';
  end if;
  if exists (select 1 from public.trip_participants where trip_id = p_trip and label = v_label) then
    raise exception 'alias_taken' using errcode = '22023';
  end if;
  insert into public.trip_participants (trip_id, label) values (p_trip, v_label) returning id into v_id;
  perform public.touch_trip(p_trip);
  return jsonb_build_object('id', v_id, 'label', v_label);
end $$;

-- 改代稱
create or replace function public.participant_rename(p_id uuid, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.trip_participants; v_label text := btrim(coalesce(p_label, ''));
begin
  select * into r from public.trip_participants where id = p_id;
  if not found or r.label is null then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.require_member(r.trip_id, array['owner']::public.member_role[]);
  if char_length(v_label) not between 1 and 20 then raise exception 'invalid_alias' using errcode = '22023'; end if;
  if exists (select 1 from public.trip_participants where trip_id = r.trip_id and label = v_label and id <> p_id) then
    raise exception 'alias_taken' using errcode = '22023';
  end if;
  update public.trip_participants set label = v_label where id = p_id;
  perform public.touch_trip(r.trip_id);
end $$;

-- 移除代記的人：沒有被任何支出或結清紀錄用到才能移除
create or replace function public.participant_remove(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.trip_participants;
begin
  select * into r from public.trip_participants where id = p_id;
  if not found or r.label is null then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.require_member(r.trip_id, array['owner']::public.member_role[]);
  if exists (select 1 from public.expenses where paid_by = p_id)
     or exists (select 1 from public.expense_shares where participant_id = p_id)
     or exists (select 1 from public.settlements where from_participant = p_id or to_participant = p_id) then
    raise exception 'participant_in_use' using errcode = '22023';
  end if;
  delete from public.trip_participants where id = p_id;
  perform public.touch_trip(r.trip_id);
end $$;

-- 約定匯率：1 單位 p_currency = p_rate 單位主要幣別；p_rate 給空值就是清掉
create or replace function public.fx_rate_set(p_trip uuid, p_currency text, p_rate numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.trip_split; v_cur text := upper(coalesce(p_currency, ''));
begin
  perform public.require_member(p_trip, array['owner', 'editor']::public.member_role[]);
  select * into s from public.trip_split where trip_id = p_trip;
  if not found then raise exception 'split_not_enabled' using errcode = '42501'; end if;
  if s.tier <> 'full' then raise exception 'split_paywall' using errcode = '42501'; end if;
  if v_cur !~ '^[A-Z]{3}$' or v_cur = (select base_currency::text from public.trips where id = p_trip) then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  if p_rate is null then
    delete from public.trip_fx_rates where trip_id = p_trip and currency = v_cur;
  else
    if p_rate <= 0 or p_rate >= 1000000 then raise exception 'invalid_rate' using errcode = '22023'; end if;
    insert into public.trip_fx_rates as f (trip_id, currency, rate, updated_by) values (p_trip, v_cur, p_rate, auth.uid())
    on conflict (trip_id, currency) do update set rate = excluded.rate, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform public.touch_trip(p_trip);
end $$;

-- 標記已轉：轉帳雙方或建立者可以標記。只是記錄，系統不經手款項
create or replace function public.settlement_mark(p_trip uuid, p_from uuid, p_to uuid, p_amount_minor bigint, p_currency text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_role public.member_role := public.trip_role(p_trip); v_me uuid; v_id uuid; v_cur text := upper(coalesce(p_currency, ''));
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if v_role is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.trip_split where trip_id = p_trip) then raise exception 'split_not_enabled' using errcode = '42501'; end if;
  select id into v_me from public.trip_participants where trip_id = p_trip and user_id = auth.uid();
  if v_role <> 'owner' and (v_me is null or v_me not in (p_from, p_to)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_from = p_to
     or (select count(*) from public.trip_participants where trip_id = p_trip and id in (p_from, p_to)) <> 2 then
    raise exception 'invalid_people' using errcode = '22023';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if v_cur !~ '^[A-Z]{3}$' then raise exception 'invalid_currency' using errcode = '22023'; end if;
  insert into public.settlements (trip_id, from_participant, to_participant, amount_minor, currency, created_by)
  values (p_trip, p_from, p_to, p_amount_minor, v_cur, auth.uid()) returning id into v_id;
  perform public.touch_trip(p_trip);
  perform public.emit('settlement_marked', p_trip, '{}');
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.settlement_undo(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.settlements; v_role public.member_role; v_me uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select * into x from public.settlements where id = p_id and deleted_at is null;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  v_role := public.trip_role(x.trip_id);
  select id into v_me from public.trip_participants where trip_id = x.trip_id and user_id = auth.uid();
  if v_role is null or (v_role <> 'owner' and (v_me is null or v_me not in (x.from_participant, x.to_participant))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.settlements set deleted_at = now() where id = p_id;
  perform public.touch_trip(x.trip_id);
end $$;

-- 下載 CSV 用：完整等級才有；內容與 split_get 相同，由前端組成 CSV
create or replace function public.split_export(p_trip uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := public.split_get(p_trip);
begin
  if not coalesce((v ->> 'enabled')::boolean, false) then raise exception 'split_not_enabled' using errcode = '42501'; end if;
  if v ->> 'tier' <> 'full' then raise exception 'split_paywall' using errcode = '42501'; end if;
  perform public.emit('split_exported', p_trip, '{}');
  return v;
end $$;

-- ---------- 既有函式跟著改 ----------
-- 前端事件白名單：加上「看到分帳的付費說明」
create or replace function public.log_event(p_name text, p_trip uuid default null, p_props jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  if p_name not in ('invite_copied','share_opened','outbound_clicked','export_pdf','explore_viewed','ai_paywall_viewed','split_paywall_viewed') then
    raise exception 'event_not_allowed' using errcode = '22023';
  end if;
  if pg_column_size(coalesce(p_props, '{}')) > 2048 then raise exception 'props_too_large' using errcode = '22023'; end if;
  if p_trip is not null and public.trip_role(p_trip) is null
     and not exists (select 1 from public.trips where id = p_trip and visibility <> 'private' and deleted_at is null) then
    return;
  end if;
  perform public.emit(p_name, p_trip, p_props);
end $$;

-- 匯出我的資料：加上我記的、我付的、我分攤的支出，與我經手的結清紀錄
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
    'notifications', coalesce((select n.channels from public.notification_prefs n where n.user_id = auth.uid()), '{}'::jsonb),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object(
                'trip_id', e.trip_id, 'title', e.title, 'amount_minor', e.amount_minor, 'currency', e.currency, 'paid_on', e.paid_on,
                'settle_minor', e.settle_minor, 'note', e.note,
                'paid_by_me', pp.user_id is not distinct from auth.uid(), 'recorded_by_me', e.created_by is not distinct from auth.uid(),
                'my_share_minor', (select s.share_minor from public.expense_shares s join public.trip_participants sp on sp.id = s.participant_id
                                    where s.expense_id = e.id and sp.user_id = auth.uid())) order by e.paid_on, e.created_at), '[]')
              from public.expenses e join public.trip_participants pp on pp.id = e.paid_by
             where e.deleted_at is null
               and (e.created_by = auth.uid() or pp.user_id = auth.uid()
                    or exists (select 1 from public.expense_shares s join public.trip_participants sp on sp.id = s.participant_id
                                where s.expense_id = e.id and sp.user_id = auth.uid()))),
    'settlements', (select coalesce(jsonb_agg(jsonb_build_object(
                'trip_id', x.trip_id, 'amount_minor', x.amount_minor, 'currency', x.currency, 'settled_on', x.settled_on,
                'i_paid', pf.user_id is not distinct from auth.uid(), 'i_received', pt.user_id is not distinct from auth.uid()) order by x.created_at), '[]')
              from public.settlements x
              join public.trip_participants pf on pf.id = x.from_participant
              join public.trip_participants pt on pt.id = x.to_participant
             where x.deleted_at is null and (pf.user_id = auth.uid() or pt.user_id = auth.uid()))
  )
$$;

-- ---------- 營運（只能在 SQL Editor 執行）：手動開通／取消開通，寫入稽核紀錄 ----------
create or replace function public.split_grant(p_email text, p_until timestamptz default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_n int;
begin
  select count(*), min(id::text)::uuid into v_n, v_user from auth.users
   where lower(email) = lower(btrim(coalesce(p_email, ''))) and not coalesce(is_anonymous, false);
  if v_n = 0 then raise exception '找不到這個 Email 的正式帳號：%（對方要先用這個 Email 登入過網站）', p_email; end if;
  if v_n > 1 then raise exception '這個 Email 對到 % 個帳號，請改用帳號 ID 直接寫入 entitlements', v_n; end if;
  insert into public.entitlements (user_id, feature, valid_until) values (v_user, 'split', p_until)
  on conflict (user_id, feature) do update set valid_until = excluded.valid_until;
  insert into public.audit_events (action, target, reason)
  values ('split_grant', v_user::text, coalesce('到 ' || to_char(p_until, 'YYYY-MM-DD'), '不限期'));
  return '分帳已開通：' || lower(btrim(p_email)) || coalesce('，到 ' || to_char(p_until, 'YYYY-MM-DD'), '，不限期');
end $$;

create or replace function public.split_revoke(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  with gone as (
    delete from public.entitlements e using auth.users u
     where u.id = e.user_id and e.feature = 'split' and lower(u.email) = lower(btrim(coalesce(p_email, '')))
    returning e.user_id)
  , logged as (
    insert into public.audit_events (action, target, reason) select 'split_revoke', user_id::text, null from gone returning 1)
  select count(*) into v_n from logged;
  return case when v_n > 0 then '分帳已取消開通：' || lower(btrim(p_email)) else '這個 Email 沒有開通紀錄：' || p_email end;
end $$;

-- ---------- 權限 ----------
revoke execute on function
  public.cur_digits(text), public.split_setting(text, int), public.split_on(), public.split_basic_free(), public.split_entitled(uuid),
  public.split_trials_used(uuid), public.split_sync_participants(uuid), public.split_roster(uuid), public.split_lines(uuid),
  public.split_transfers(jsonb), public.split_sync_item(uuid), public.split_lock_currency(),
  public.split_quota(), public.split_enable(uuid), public.split_paid_notify(boolean, text), public.split_get(uuid),
  public.expense_save(uuid, jsonb), public.expense_delete(uuid), public.participant_add(uuid, text), public.participant_rename(uuid, text), public.participant_remove(uuid),
  public.fx_rate_set(uuid, text, numeric), public.settlement_mark(uuid, uuid, uuid, bigint, text), public.settlement_undo(uuid),
  public.split_export(uuid), public.split_grant(text, timestamptz), public.split_revoke(text)
  from public, anon, authenticated;
grant execute on function
  public.split_quota(), public.split_enable(uuid), public.split_paid_notify(boolean, text), public.split_get(uuid),
  public.expense_save(uuid, jsonb), public.expense_delete(uuid), public.participant_add(uuid, text), public.participant_rename(uuid, text), public.participant_remove(uuid),
  public.fx_rate_set(uuid, text, numeric), public.settlement_mark(uuid, uuid, uuid, bigint, text), public.settlement_undo(uuid),
  public.split_export(uuid)
  to authenticated;
