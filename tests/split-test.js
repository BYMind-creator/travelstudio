// 分帳（v32）端對端測試：開啟與試用 → 記一筆 → 卡片同步 → 外幣與約定匯率 → 自訂金額 → 結算與標記已轉 → 代記 → 權限 → 付費牆
// 真的 supabase-js ＋ 本機 PostgREST 模擬 ＋ 真的 PostgreSQL
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const BASE = 'http://127.0.0.1:8770';
const SHOTS = process.argv[2] || '.';
const U = {
  owner:    { id: 'a1111111-1111-4111-8111-111111111111', email: 'an@split.test', anon: false, name: '小安' },
  mate:     { id: 'a2222222-2222-4222-8222-222222222222', email: null, anon: true },
  viewer:   { id: 'a3333333-3333-4333-8333-333333333333', email: null, anon: true },
  stranger: { id: 'a4444444-4444-4444-8444-444444444444', email: 'st@split.test', anon: false }
};
const psql = sql => execSync(`su postgres -c "psql -h /tmp -p 55432 -d tse2e -At -q"`, { input: sql }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = u => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', email: u.email, is_anonymous: u.anon, exp: 4102444800 })}.x`;
async function rpc(u, fn, args) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok(u), apikey: 'test-anon-key' }, body: JSON.stringify(args || {}) });
  const j = await r.json().catch(() => null); if (r.status >= 400) throw new Error(fn + ': ' + JSON.stringify(j)); return j;
}
const results = []; let failed = 0;
function ok(cond, name) { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}`); if (!cond) failed++; }
async function pageAs(browser, u, url, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1360, height: 900 }, acceptDownloads: true });
  if (u) {
    const session = { access_token: tok(u), refresh_token: 'r', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: 4102444800,
      user: { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email || '', is_anonymous: u.anon, app_metadata: {}, user_metadata: {}, identities: [] } };
    await ctx.addInitScript(s => { localStorage.setItem('sb-127-auth-token', s); }, JSON.stringify(session));
  }
  await ctx.addInitScript(l => localStorage.setItem('ts-lang', l), opts.lang || 'zh');
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|realtime|websocket|ERR_NAME|ERR_TUNNEL|404|403|401/i.test(m.text())) page.errors.push(m.text()); });
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  await page.goto(BASE + url);
  await page.waitForSelector('#skel[hidden], #fatal:not([hidden])', { state: 'attached', timeout: 10000 });
  return page;
}
const iso = d => d.toISOString().slice(0, 10);
const txt = (p, sel) => p.locator(sel).first().innerText();
// 記一筆：填好欄位後按儲存，等對話框關掉
async function addExpense(p, o) {
  if (o.open !== false) await p.click('#lgMain [data-act=lgAdd]');
  await p.waitForSelector('#lgDlg[open]');
  if (o.title != null) await p.fill('#lgTitle', o.title);
  if (o.cur) await p.selectOption('#lgCur', o.cur);
  if (o.amount != null) await p.fill('#lgAmount', String(o.amount));
  if (o.payer) await p.selectOption('#lgPayer', { label: o.payer });
  for (const name of (o.uncheck || [])) await p.locator('#lgPeople label', { hasText: name }).locator('input').uncheck();
  if (o.actual != null) await p.fill('#lgActual', String(o.actual));
  if (o.before) await o.before();
  await p.click('#lgSave');
  await p.waitForSelector('#lgDlg:not([open])', { state: 'attached', timeout: 8000 });
}

(async () => {
  // ---------- 準備資料 ----------
  psql(Object.values(U).map(u => `insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values ('${u.id}', ${u.email ? `'${u.email}'` : 'null'}, ${u.anon}, '${JSON.stringify(u.name ? { full_name: u.name } : {})}');`).join('\n'));
  for (const u of Object.values(U)) await rpc(u, 'record_consent', { p_stats: true, p_marketing: false });
  const start = new Date(Date.now() + 30 * 864e5), end = new Date(start.getTime() + 4 * 864e5);
  const tripId = await rpc(U.owner, 'create_trip', { p_title: '京都 5 天 4 夜', p_place_id: null, p_dest_text: '京都', p_start: iso(start), p_end: iso(end), p_party: '4' });
  await rpc(U.owner, 'update_trip', { p_trip: tripId, p_patch: { base_currency: 'TWD' } });
  const d1 = psql(`select id from public.trip_days where trip_id = '${tripId}' and day_index = 1;`), d2 = psql(`select id from public.trip_days where trip_id = '${tripId}' and day_index = 2;`);
  const hotel = (await rpc(U.owner, 'add_item', { p_trip: tripId, p_day: d1, p_kind: 'lodging', p_title: '町家旅宿' })).id;
  const train = (await rpc(U.owner, 'add_item', { p_trip: tripId, p_day: d2, p_kind: 'activity', p_title: '嵐山小火車' })).id;
  await rpc(U.owner, 'update_item', { p_item: train, p_patch: { currency: 'JPY', est_max_minor: 4000 }, p_base: {} });
  await rpc(U.mate, 'join_invite', { p_token: await rpc(U.owner, 'create_invite', { p_trip: tripId, p_kind: 'edit' }), p_nickname: '阿哲' });
  await rpc(U.viewer, 'join_invite', { p_token: await rpc(U.owner, 'create_invite', { p_trip: tripId, p_kind: 'view' }), p_nickname: 'Mia' });

  const browser = await chromium.launch();
  // ---------- 1. 還沒開啟：成員看得到「行程｜帳本」，進去是說明與試用狀態 ----------
  const p = await pageAs(browser, U.owner, `/editor.html?trip=${tripId}`);
  await p.waitForSelector('.lg-view', { timeout: 8000 }).then(() => ok(true, '1 成員的編輯器有「行程｜帳本」切換'), () => ok(false, '1 行程｜帳本切換'));
  ok(await p.locator('.lg-card').count() === 0, '1 還沒開啟分帳時，卡片上沒有帳本列，「記錄實際花費」維持原樣');
  await p.click('.lg-view [data-v=ledger]');
  await p.waitForSelector('.lg-intro');
  ok((await txt(p, '.lg-intro')).includes('免費試用') && (await txt(p, '.lg-intro')).includes('還有 1 趟'), '1 建立者看到試用狀態：這趟完整開放（還有 1 趟）');
  ok(await p.locator('#days').isHidden() && await p.locator('#tripGrid').isHidden(), '1 帳本頁籤下行程內容收起來');
  await p.screenshot({ path: `${SHOTS}/split_intro.png` });

  // ---------- 2. 開啟 ----------
  await p.click('[data-act=lgEnable]');
  await p.waitForSelector('#lgMain .lg-stats', { timeout: 8000 });
  ok(psql(`select tier || '|' || trial from public.trip_split where trip_id = '${tripId}';`) === 'full|true', '2 開啟後是完整等級、用掉一趟試用');
  ok((await txt(p, '#lgMain .dh')).includes('試用中'), '2 標題旁顯示「試用中：這趟完整開放」');
  ok((await txt(p, '.lg-empty')).includes('還沒有支出'), '2 空的帳本有提示');
  ok(await p.locator('#lgAside .lg-bal').count() === 3, '2 側欄每人餘額列出三位成員');

  // ---------- 3. 記一筆（主要幣別、平均） ----------
  await p.click('#lgMain [data-act=lgAdd]');
  await p.waitForSelector('#lgDlg[open]');
  ok(await p.locator('#lgPayer option:checked').innerText() === '小安（我）' && await p.locator('#lgPeople input:checked').count() === 3 && await p.inputValue('#lgCur') === 'TWD', '3 預設：付款人是自己、分給全部的人、主要幣別');
  await p.click('#lgSave');
  ok((await txt(p, '#lgErr')).includes('名稱'), '3 沒填名稱不能儲存');
  await p.fill('#lgTitle', '去程與回程機票'); await p.fill('#lgAmount', '48000');
  ok((await txt(p, '#lgLegend')).includes('勾 3 人') && (await txt(p, '#lgLegend')).includes('TWD 16,000'), '3 即時顯示每人分攤：TWD 16,000');
  await p.screenshot({ path: `${SHOTS}/split_add.png` });
  await p.click('#lgSave');
  await p.waitForSelector('.lg-row');
  ok((await txt(p, '.lg-row')).includes('去程與回程機票') && (await txt(p, '.lg-row')).includes('小安（我） 付 · 分給 3 人') && (await txt(p, '.lg-row')).includes('每人 TWD 16,000'), '3 清單出現這一筆：誰付、分給幾人、每人多少');
  ok((await txt(p, '.lg-group h3')).includes('行前'), '3 出發前付的歸在「行前」');
  await p.waitForFunction(() => document.querySelector('#lgMyBal') && document.querySelector('#lgMyBal').innerText.includes('32,000'));
  ok((await txt(p, '#lgMyBal')).includes('別人要給我') && (await txt(p, '.lg-stats')).includes('TWD 48,000'), '3 全團已花 TWD 48,000、我的餘額：別人要給我 TWD 32,000');

  // ---------- 4. 從卡片記一筆（外幣、只分給兩個人）＋卡片同步 ----------
  await p.click('.lg-view [data-v=trip]');
  await p.click('.day[role=tab][data-dix="1"]');
  await p.waitForSelector('.lg-card');
  ok((await txt(p, '.lg-card')).includes('帳本還沒有這張卡片的支出'), '4 開啟後卡片多一列帳本狀態與「記一筆」');
  await p.click('.lg-card [data-act=lgAdd]');
  await p.waitForSelector('#lgDlg[open]');
  ok(await p.inputValue('#lgTitle') === '嵐山小火車' && await p.inputValue('#lgCur') === 'JPY' && await p.inputValue('#lgDate') === iso(new Date(start.getTime() + 864e5)), '4 帶入卡片名稱、幣別與當天日期');
  ok((await txt(p, '#lgHint')).includes('還沒有約定匯率'), '4 外幣沒有匯率時先提醒會分開結算');
  await addExpense(p, { open: false, amount: 4000, uncheck: ['Mia'] });
  await p.waitForFunction(() => document.querySelector('.lg-card') && document.querySelector('.lg-card').innerText.includes('JPY 4,000'));
  ok((await txt(p, '.lg-card')).includes('帳本已記 1 筆 · JPY 4,000'), '4 卡片顯示帳本已記 1 筆 · JPY 4,000');
  ok(psql(`select paid_minor || '|' || actual_minor from public.trip_items where id = '${train}';`) === '4000|4000', '4 卡片的已付金額與實際花費跟著帳本變');
  await p.click(`[data-act=edit][data-id="${train}"]`);
  await p.waitForSelector('#itemDlg[open]');
  ok(await p.locator('#f_paid').getAttribute('readonly') !== null && (await txt(p, '#itemDlg')).includes('已付金額由帳本計算'), '4 有帳的卡片：已付金額唯讀，並說明由帳本計算');
  await p.click('#itemDlg [data-act=closeDlg]');

  // ---------- 5. 約定匯率 ----------
  await p.click('.lg-view [data-v=ledger]');
  await p.waitForSelector('.lg-row');
  ok((await txt(p, '.lg-stats')).includes('另有 JPY 4,000 沒有匯率') && await p.locator('#lgAside .note').count() === 3, '5 沒有匯率的日圓分開一組，不硬換算');
  await p.click('[data-act=lgSub][data-s=settle]');
  await p.waitForSelector('#lgRate_JPY');
  await p.fill('#lgRate_JPY', '0.21'); await p.click('[data-act=lgRate][data-c=JPY]');
  await p.waitForFunction(() => document.querySelectorAll('#lgMain .lg-sec').length === 1 && document.querySelector('#lgRate_JPY').value === '0.21');
  ok(psql(`select rate from public.trip_fx_rates where trip_id = '${tripId}' and currency = 'JPY';`) === '0.21', '5 匯率存進資料庫');
  await p.click('[data-act=lgSub][data-s=list]');
  await p.waitForSelector('.lg-stats');
  ok((await txt(p, '.lg-stats')).includes('TWD 48,840') && (await txt(p, '.lg-stats')).includes('含 JPY 4,000'), '5 填匯率後併進主要幣別：全團已花 TWD 48,840');
  ok((await p.locator('.lg-row', { hasText: '嵐山小火車' }).innerText()).includes('約 TWD 840') && (await p.locator('.lg-row', { hasText: '嵐山小火車' }).innerText()).includes('只分給 2 人'), '5 那一筆顯示約 TWD 840、只分給 2 人');

  // ---------- 6. 實際入帳金額、付款人是別人 ----------
  await addExpense(p, { title: '町家旅宿 4 晚', cur: 'JPY', amount: 96000, payer: '阿哲', actual: 20480 });
  await p.waitForSelector('.lg-row:has-text("町家旅宿 4 晚")');
  ok((await p.locator('.lg-row', { hasText: '町家旅宿 4 晚' }).innerText()).includes('實際入帳 TWD 20,480'), '6 填了實際入帳金額的支出用那個數字，不用匯率');
  ok(psql(`select settle_minor from public.expenses where title = '町家旅宿 4 晚';`) === '2048000', '6 實際入帳金額存成主要幣別的最小單位');

  // ---------- 7. 自訂金額 ----------
  await p.click('#lgMain [data-act=lgAdd]');
  await p.waitForSelector('#lgDlg[open]');
  await p.fill('#lgTitle', '伴手禮'); await p.fill('#lgAmount', '1000');
  await p.click('[data-act=lgMode][data-m=custom]');
  await p.waitForSelector('#lgPeople input[data-cp]');
  const cp = p.locator('#lgPeople input[data-cp]');
  await cp.nth(0).fill('700'); await cp.nth(1).fill('200'); await cp.nth(2).fill('0');
  ok((await txt(p, '#lgLegend')).includes('還差 TWD 100'), '7 自訂金額：即時顯示還差多少');
  await p.click('#lgSave');
  ok((await txt(p, '#lgErr')).includes('加起來要等於總金額'), '7 合計不等於總金額不能儲存');
  await cp.nth(1).fill('300'); await p.click('#lgSave');
  await p.waitForSelector('.lg-row:has-text("伴手禮")');
  ok(psql(`select string_agg(share_minor::text, ',' order by share_minor desc) from public.expense_shares s join public.expenses e on e.id = s.expense_id where e.title = '伴手禮';`) === '70000,30000', '7 自訂金額存成 700 與 300，0 的人不記');

  // ---------- 8. 結算、標記已轉、取消 ----------
  await p.click('[data-act=lgSub][data-s=settle]');
  await p.waitForSelector('.lg-table');
  ok(await p.locator('.lg-table tbody tr').count() === 4 && (await txt(p, '.lg-table .tot')).includes('TWD 70,320'), '8 每人餘額表：三個人＋合計（付的合計 TWD 70,320）');
  const nPay = await p.locator('.lg-pay:not(.done)').count();
  ok(nPay >= 1 && nPay <= 2, '8 建議轉帳不超過人數減 1（' + nPay + ' 筆）');
  await p.screenshot({ path: `${SHOTS}/split_settle.png`, fullPage: true });
  await p.locator('[data-act=lgMark]').first().click();
  await p.waitForSelector('.lg-pay.done');
  ok(await p.locator('.lg-pay:not(.done)').count() === nPay - 1 && (await txt(p, '.lg-pay.done')).includes('已轉'), '8 標記已轉後移到已轉清單，建議轉帳少一筆');
  ok(psql(`select count(*) from public.settlements where trip_id = '${tripId}' and deleted_at is null;`) === '1', '8 結清紀錄存進資料庫');
  await p.click('[data-act=lgUnmark]');
  await p.waitForFunction(n => document.querySelectorAll('.lg-pay:not(.done)').length === n && !document.querySelector('.lg-pay.done'), nPay);
  ok(true, '8 取消標記後回到原本的建議轉帳');

  // ---------- 9. 代記沒加入的人（代稱） ----------
  await p.click('[data-act=lgGuestAdd]');
  await p.waitForSelector('#lgNameDlg[open]');
  await p.click('[data-act=lgNameOk]');
  ok((await txt(p, '#lgNameErr')).includes('1 到 20 個字'), '9 代稱不能空白');
  await p.fill('#lgNameInput', '小朋'); await p.click('[data-act=lgNameOk]');
  await p.waitForSelector('#lgAside .lg-bal:has-text("小朋")');
  ok((await p.locator('#lgAside .lg-bal', { hasText: '小朋' }).innerText()).includes('代記，沒加入行程'), '9 代記的人出現在參與的人，標示「代記，沒加入行程」');
  await p.click('[data-act=lgSub][data-s=list]');
  await addExpense(p, { title: '清水寺門票', amount: 400 });
  await p.waitForSelector('.lg-row:has-text("清水寺門票")');
  ok((await p.locator('.lg-row', { hasText: '清水寺門票' }).innerText()).includes('分給 4 人'), '9 新的支出預設也分給代記的人（4 人）');
  await p.click('[data-act=lgSub][data-s=settle]');
  await p.waitForSelector('[data-act=lgGuestRename]');
  ok(await p.locator('[data-act=lgGuestRemove]').count() === 0, '9 已經有帳的代記不能移除');
  await p.click('[data-act=lgGuestRename]');
  await p.fill('#lgNameInput', '小朋友'); await p.click('[data-act=lgNameOk]');
  await p.waitForSelector('#lgAside .lg-bal:has-text("小朋友")');
  ok((await txt(p, '.lg-table')).includes('小朋友（代記）'), '9 改代稱後，餘額表跟著變');

  // ---------- 10. 複製結算文字、下載 CSV ----------
  await p.click('[data-act=lgCopy]');
  await p.waitForFunction(() => document.querySelector('#toast.show') && document.querySelector('#toast').innerText.includes('已複製'));
  ok(true, '10 複製結算文字');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=lgCsv]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(csv.includes('日期,名稱,誰付的') && csv.includes('去程與回程機票') && csv.includes('小朋友') && csv.includes('參與的人,付的'), '10 CSV 有支出明細與每人餘額');
  ok(psql(`select count(*) from public.domain_events where name = 'split_exported';`) === '1', '10 下載 CSV 記一筆事件');
  ok(p.errors.length === 0, '10 建立者頁面無程式錯誤 ' + p.errors.join(' | '));

  // ---------- 11. 僅檢視的成員：可以記自己付的，不能改別人的、不能改匯率、不能加代記 ----------
  const v = await pageAs(browser, U.viewer, `/editor.html?trip=${tripId}`);
  await v.waitForSelector('.lg-view');
  await v.click('.lg-view [data-v=ledger]');
  await v.waitForSelector('.lg-row');
  ok((await txt(v, '.lg-viewer')).includes('只能記自己付的帳'), '11 僅檢視的成員看到說明');
  await v.click('#lgMain [data-act=lgAdd]');
  await v.waitForSelector('#lgDlg[open]');
  ok(await v.locator('#lgPayer option').count() === 1 && await v.locator('#lgPayer option:checked').innerText() === 'Mia（我）', '11 付款人只能選自己');
  await addExpense(v, { open: false, title: 'Mia 的咖啡', amount: 300 });
  await v.waitForSelector('.lg-row:has-text("Mia 的咖啡")');
  ok(true, '11 僅檢視的成員可以記自己付的帳');
  await v.locator('.lg-row', { hasText: '去程與回程機票' }).click();
  await v.waitForSelector('#lgDlg[open]');
  ok(await v.locator('#lgSave').count() === 0 && await v.locator('#lgTitle').isDisabled() && await v.locator('[data-act=lgDel]').count() === 0, '11 別人記的支出只能看，不能改、不能刪');
  await v.click('#lgDlg [data-act=lgClose]');
  await v.click('[data-act=lgSub][data-s=settle]');
  await v.waitForSelector('#lgRate_JPY');
  ok(await v.locator('#lgRate_JPY').isDisabled() && await v.locator('[data-act=lgRate]').count() === 0 && await v.locator('[data-act=lgGuestAdd]').count() === 0, '11 不能改匯率、不能加代記的人');
  ok(v.errors.length === 0, '11 僅檢視頁面無程式錯誤 ' + v.errors.join(' | '));

  // ---------- 12. 可編輯的成員可以改別人記的 ----------
  const m = await pageAs(browser, U.mate, `/editor.html?trip=${tripId}`);
  await m.waitForSelector('.lg-view');
  await m.click('.lg-view [data-v=ledger]');
  await m.waitForSelector('.lg-row');
  await m.locator('.lg-row', { hasText: '伴手禮' }).click();
  await m.waitForSelector('#lgDlg[open]');
  ok(await m.locator('#lgSave').count() === 1 && (await txt(m, '#lgDlg')).includes('小安 記的'), '12 可編輯的成員可以改別人記的，並看得到是誰記的');
  await m.fill('#lgTitle', '伴手禮（抹茶）'); await m.click('#lgSave');
  await m.waitForSelector('.lg-row:has-text("伴手禮（抹茶）")');
  ok(psql(`select count(*) from public.expenses where title = '伴手禮（抹茶）' and updated_by = '${U.mate.id}';`) === '1', '12 修改者記錄下來');
  ok(m.errors.length === 0, '12 可編輯頁面無程式錯誤 ' + m.errors.join(' | '));

  // ---------- 13. 第二趟：試用用完 → 基本分帳，進階功能是付費牆 ----------
  const trip2 = await rpc(U.owner, 'create_trip', { p_title: '台南兩天', p_place_id: null, p_dest_text: '台南', p_start: iso(start), p_end: iso(new Date(start.getTime() + 864e5)), p_party: '2' });
  await rpc(U.owner, 'update_trip', { p_trip: trip2, p_patch: { base_currency: 'TWD' } });
  const o2 = await pageAs(browser, U.owner, `/editor.html?trip=${trip2}`);
  await o2.waitForSelector('.lg-view');
  await o2.click('.lg-view [data-v=ledger]');
  await o2.waitForSelector('.lg-intro');
  ok((await txt(o2, '.lg-intro')).includes('試用已用完') && (await txt(o2, '.lg-intro')).includes('基本分帳'), '13 第二趟：試用已用完，說明這趟是基本分帳');
  await o2.click('[data-act=lgEnable]');
  await o2.waitForSelector('#lgMain .lg-stats');
  ok((await txt(o2, '#lgMain .dh')).includes('基本分帳') && psql(`select tier || '|' || trial from public.trip_split where trip_id = '${trip2}';`) === 'basic|false', '13 開啟後是基本等級');
  await addExpense(o2, { title: '牛肉湯', amount: 300 });
  await o2.waitForSelector('.lg-row:has-text("牛肉湯")');
  ok(true, '13 基本分帳：主要幣別、平均分攤可以記');
  await o2.click('#lgMain [data-act=lgAdd]');
  await o2.waitForSelector('#lgDlg[open]');
  await o2.selectOption('#lgCur', '__pay');
  await o2.waitForSelector('#lgPayDlg[open]');
  ok((await txt(o2, '#lgPayDlg')).includes('付費方案準備中') && await o2.inputValue('#lgCur') === 'TWD', '13 選其他幣別出現付費說明，幣別維持主要幣別');
  await o2.click('#lgNotifyBtn');
  await o2.waitForFunction(() => document.querySelector('#lgNotifyBtn') && document.querySelector('#lgNotifyBtn').innerText.includes('已登記'));
  ok(psql(`select channels ? 'split_paid' from public.notification_prefs where user_id = '${U.owner.id}';`) === 't', '13 「開放時通知我」登記成功');
  await o2.click('#lgPayDlg [data-act=lgClose]');
  await o2.click('[data-act=lgMode][data-m=custom]');
  await o2.waitForSelector('#lgPayDlg[open]');
  ok(await o2.locator('[data-act=lgMode][data-m=equal]').getAttribute('aria-pressed') === 'true', '13 自訂金額是進階功能：出現付費說明，維持平均');
  await o2.click('#lgPayDlg [data-act=lgClose]'); await o2.click('#lgDlg [data-act=lgClose]');
  await o2.click('[data-act=lgSub][data-s=settle]');
  await o2.waitForSelector('[data-act=lgCsv]');
  await o2.click('[data-act=lgCsv]'); await o2.waitForSelector('#lgPayDlg[open]'); await o2.click('#lgPayDlg [data-act=lgClose]');
  await o2.click('[data-act=lgGuestAdd]'); await o2.waitForSelector('#lgPayDlg[open]'); await o2.click('#lgPayDlg [data-act=lgClose]');
  // Event logging is asynchronous; wait for the database, not just the dialog.
  const eventDeadline = Date.now() + 5000;
  while (+psql(`select count(*) from public.domain_events where name = 'split_paywall_viewed';`) < 4 && Date.now() < eventDeadline) await new Promise(resolve => setTimeout(resolve,100));
  ok(+psql(`select count(*) from public.domain_events where name = 'split_paywall_viewed';`) === 4, '13 下載 CSV、代記也是付費說明；四次都記了事件');
  ok(o2.errors.length === 0, '13 第二趟頁面無程式錯誤 ' + o2.errors.join(' | '));

  // ---------- 14. 非成員看不到帳本 ----------
  await rpc(U.owner, 'update_trip', { p_trip: tripId, p_patch: { visibility: 'link' } }).catch(() => psql(`update public.trips set visibility = 'link' where id = '${tripId}';`));
  psql(`update public.trips set visibility = 'link' where id = '${tripId}';`);
  const s = await pageAs(browser, U.stranger, `/editor.html?trip=${tripId}`);
  await s.waitForTimeout(800);
  ok(await s.locator('.lg-view').count() === 0 && await s.locator('.lg-card').count() === 0, '14 非成員的頁面沒有帳本入口，卡片上也沒有帳本列');
  let denied = false; try { await rpc(U.stranger, 'split_get', { p_trip: tripId }); } catch (e) { denied = /forbidden/.test(e.message); }
  ok(denied, '14 非成員直接呼叫讀帳本會被拒絕');
  const pub = JSON.stringify(await rpc(U.stranger, 'get_trip', { p_trip: tripId }));
  ok(!/expense|settle|participant|機票/.test(pub), '14 公開讀取的行程資料裡沒有帳本內容');

  // ---------- 15. 英文介面、手機寬度 ----------
  const en = await pageAs(browser, U.owner, `/editor.html?trip=${tripId}`, { lang: 'en', viewport: { width: 390, height: 844 } });
  await en.waitForSelector('.lg-view');
  await en.click('.lg-view [data-v=ledger]');
  await en.waitForSelector('.lg-row');
  ok((await txt(en, '.lg-view')).includes('Ledger') && (await txt(en, '#lgMain')).includes('Add expense') && (await txt(en, '#lgMain')).includes('Group total'), '15 英文介面');
  ok(await en.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '15 手機寬度（390）帳本不會橫向捲動');
  await en.click('[data-act=lgSub][data-s=settle]');
  await en.waitForSelector('.lg-table');
  ok(await en.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1) && (await txt(en, '#lgMain')).includes('Suggested payments'), '15 手機寬度結算頁：表格在自己的框裡捲動');
  await en.screenshot({ path: `${SHOTS}/split_mobile_en.png`, fullPage: true });
  await en.click('.lg-view [data-v=trip]');
  await en.waitForSelector('#tripGrid', { state: 'visible' });
  ok((await txt(en, '#aside')).includes('Ledger:') , '15 行程頁側欄的預算區有帳本摘要');
  ok(en.errors.length === 0, '15 英文手機頁面無程式錯誤 ' + en.errors.join(' | '));

  // ---------- 16. 事件不含名稱與金額；全員餘額相加為 0 ----------
  ok(psql(`select count(*) from public.domain_events where (name like 'split%' or name in ('expense_added','settlement_marked')) and props::text ~ '(機票|咖啡|48000|小朋)';`) === '0', '16 事件不含支出名稱、金額與代稱');
  const g = (await rpc(U.owner, 'split_get', { p_trip: tripId })).groups;
  ok(g.length === 1 && g[0].balances.reduce((n, b) => n + b.balance, 0) === 0, '16 資料庫算出的全員餘額相加為 0');

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(2); });
