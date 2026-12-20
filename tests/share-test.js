// 分享連結頁端對端測試（真的 supabase-js ＋ 本機模擬 API ＋ 真的資料庫 ＋ 真的 Pages Functions 程式）
// 在 templates-test.js 之後執行（最後一段會用到已建立的模板）。
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs'), path = require('path');
const BASE = 'http://127.0.0.1:8770';
const SHOTS = process.argv[2] || '.';
const WEB = path.join(__dirname, '..', 'web');
const psql = sql => execSync(`su postgres -c "psql -h /tmp -p 55432 -d tse2e -At -q"`, { input: sql }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = u => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', email: u.email || null, is_anonymous: !!u.anon, exp: 4102444800 })}.x`;
async function rpc(u, fn, args) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok(u), apikey: 'test-anon-key' }, body: JSON.stringify(args || {}) });
  const j = await r.json().catch(() => null); if (r.status >= 400) throw new Error(fn + ': ' + JSON.stringify(j)); return j;
}
const photoId = u => ((u || '').match(/^https:\/\/images\.unsplash\.com\/(photo-\d+-[0-9a-f]+)\?/) || [])[1] || u;
const results = []; let failed = 0;
const ok = (c, n) => { results.push(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
const OWNER = { id: '88888888-8888-4888-8888-888888888888', email: 'hana@gmail.com' };
const MATE = { id: '99999999-9999-4999-8999-999999999999', anon: true };
const PASSER = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email: 'passer@gmail.com' };

async function ctxFor(b, opts, user, lang) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 900 } }, opts || {}));
  if (user) {
    const session = { access_token: tok(user), refresh_token: 'r', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: 4102444800,
      user: { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email || null, is_anonymous: !!user.anon, app_metadata: {}, user_metadata: {}, identities: [] } };
    await ctx.addInitScript(s => localStorage.setItem('sb-127-auth-token', s), JSON.stringify(session));
  }
  await ctx.addInitScript(l => localStorage.setItem('ts-lang', l), lang || 'zh');
  // 測試環境連不到外部圖床：行程照片一律回一張本機的圖
  await ctx.route('https://images.example.com/**', r => r.fulfill({ path: path.join(WEB, 'assets', 'og-default.jpg'), contentType: 'image/jpeg' }));
  await ctx.route('https://gone.example.com/**', r => r.fulfill({ status: 404, body: 'gone' }));   // 失效的照片網址
  await ctx.route('https://images.unsplash.com/**', r => r.fulfill({ path: path.join(WEB, 'assets', 'og-default.jpg'), contentType: 'image/jpeg' }));   // 模板照片是線上圖片，測試環境連不到
  return ctx;
}
function watch(p) {
  p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_TUNNEL|ERR_NAME|404|realtime|websocket/i.test(m.text())) p.errs.push(m.text()); });
  return p;
}
const ready = p => p.waitForSelector('#tp:not([aria-busy])');
const txt = (p, sel) => p.locator(sel).innerText();

(async () => {
  // ---------- 0. 準備：一份 5 天的行程（建立者＋一位匿名旅伴），「知道連結可看」 ----------
  psql(`insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
          ('${OWNER.id}', '${OWNER.email}', false, '{"full_name":"小花"}'), ('${MATE.id}', null, true, '{}'), ('${PASSER.id}', '${PASSER.email}', false, '{"name":"路人"}')
        on conflict (id) do nothing;`);
  const today = psql('select current_date'), plus = n => psql(`select current_date + ${n}`);
  await rpc(OWNER, 'record_consent', { p_stats: true, p_marketing: false });
  await rpc(PASSER, 'record_consent', { p_stats: true, p_marketing: false });
  const pus = psql(`select id from public.places where slug = 'pus'`);
  const tripId = await rpc(OWNER, 'create_trip', { p_title: '釜山慢遊', p_place_id: pus, p_dest_text: '釜山', p_start: today, p_end: plus(4), p_party: '3' });
  const dayId = n => psql(`select id from public.trip_days where trip_id = '${tripId}' and day_index = ${n}`);
  const d1 = dayId(1), d2 = dayId(2);
  const add = async (day, kind, title, patch) => {
    const it = await rpc(OWNER, 'add_item', { p_trip: tripId, p_day: day, p_kind: kind, p_title: title });
    if (patch) await rpc(OWNER, 'update_item', { p_item: it.id, p_patch: patch, p_base: {} });
    return it.id;
  };
  await add(d1, 'transport', '金海機場 → 海雲台');
  const beach = await add(d1, 'place', '海雲台海水浴場', { start_time: '10:00', end_time: '12:00', extra: { photo_url: 'https://images.example.com/haeundae.jpg' } });
  await add(d1, 'food', '海雲台烤肉', { start_time: '12:00', end_time: '13:00', booking_status: 'booked', booking_code: 'BBQ-7788', currency: 'KRW', cost_basis: 'group', est_max_minor: 90000, paid_minor: 30000 });
  await add(d1, 'activity', '海岸列車', { booking_status: 'todo', remind_on: plus(2) });
  const cheong = await add(d1, 'place', '青沙浦');
  await add(d1, 'place', '冬柏島');
  await add(d1, 'food', '豬肉湯飯');
  await add(d1, 'note', '海邊風大，外套放隨身包');
  await add(d2, 'place', '甘川洞文化村');
  await rpc(OWNER, 'set_day_subtitle', { p_day: d2, p_text: '甘川洞｜彩色山城散步' });
  await rpc(OWNER, 'update_trip', { p_trip: tripId, p_patch: { base_currency: 'KRW' } });
  await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: null, p_notes: ['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套'] });
  await rpc(OWNER, 'set_visibility', { p_trip: tripId, p_visibility: 'link', p_agree_public_license: false });
  const invite = await rpc(OWNER, 'create_invite', { p_trip: tripId, p_kind: 'edit' });
  await rpc(MATE, 'record_consent', { p_stats: false, p_marketing: false });
  await rpc(MATE, 'join_invite', { p_token: invite, p_nickname: '阿凱' });
  await rpc(MATE, 'set_visit', { p_item: beach, p_status: 'went' });
  await rpc(MATE, 'set_visit', { p_item: cheong, p_status: 'skipped' });

  const b = await chromium.launch();

  // ---------- 1. 未登入的人打開閱讀網址 → 手帳版分享頁（寬螢幕兩欄） ----------
  const v = await ctxFor(b);
  const p = watch(await v.newPage());
  await p.goto(`${BASE}/t/${tripId}`);
  await p.waitForURL(/\/trip\.html\?trip=/);
  await ready(p);
  ok((await txt(p, '.tp-head h1')) === '釜山慢遊', '1 閱讀網址 /t/<行程ID> 打開分享頁，主標是行程名稱');
  ok((await txt(p, '.tp-ribbon')) === '5天4夜3人旅行手帳', '1 副標沒設定時自動產生「5天4夜3人旅行手帳」');
  ok((await txt(p, '.tp-stamp')).replace(/\s+/g, ' ').includes('BUSAN'), '1 郵戳顯示目的地英文名');
  ok((await p.locator('.tp-hero img').getAttribute('src')) === 'https://images.example.com/haeundae.jpg', '1 沒有封面時用第一張卡片照片');
  ok((await p.locator('.tp-day').count()) === 5 && (await p.locator('.tp-ov li').count()) === 5, '1 行程總覽與每天卡片各 5 天');
  ok((await txt(p, '.tp-ov li:nth-child(2) .s')) === '甘川洞｜彩色山城散步' && (await txt(p, '.tp-day:nth-of-type(2) h2')).startsWith('甘川洞'), '1 有小標的那一天顯示小標');
  const day1 = p.locator('.tp-day').first();
  const vis = await day1.locator('li:not(.pd)').evaluateAll(els => els.filter(e => getComputedStyle(e).display !== 'none').length);
  ok(vis === 5 && (await day1.locator('.tp-more').innerText()).trim() === '還有 3 項', `1 寬螢幕每天最多列 5 項，其餘顯示「還有 3 項」（實際 ${vis}）`);
  ok((await day1.locator('.tp-more a').getAttribute('href')).includes('mode=read') && (await day1.locator('.tp-more a').getAttribute('href')).endsWith('#day=1'), '1「還有 N 項」連到完整行程的那一天');
  ok((await day1.locator('li .tm').first().innerText()) === '10:00', '1 有時間的卡片顯示時間');
  ok((await p.locator('.tp-day').nth(1).locator('.ph.none').count()) === 1, '1 那一天沒有照片時顯示圖示色塊，不留破圖');
  ok((await txt(p, '.tp-day:nth-of-type(3) .empty')) === '這一天還沒排行程。', '1 還沒排行程的那一天有說明');
  const notes = await p.locator('.tp-notes li').allInnerTexts();
  ok(notes.length === 2 && notes[0] === '交通：建議買 Visit Busan Pass' && (await txt(p, '.tp-notes li:first-child b')) === '交通：', '1 重要小紙條：建立者寫的 2 則，類別加粗');
  ok((await p.locator('.tp-wallet').count()) === 0 && (await p.locator('.tp-strip').count()) === 0 && (await p.locator('.vs').count()) === 0, '1 非成員看不到小錢包、成員提示、去了沒');
  const body = await p.locator('body').innerText(), html = await p.content();
  ok(!/BBQ-7788|30,000|時間衝突|阿凱/.test(body) && !html.includes('BBQ-7788'), '1 非成員的頁面不含訂位代碼、已付金額、時間衝突、旅伴暱稱');
  ok((await p.locator('.tp-qr .code svg').count()) === 1 && (await txt(p, '.tp-qr')).includes('掃描看完整行程'), '1 有 QR code 與說明');
  const acts = await p.locator('.tp-acts a, .tp-acts button').allInnerTexts();
  ok(acts.join('|') === '看完整行程|列印／PDF|橫式 4:3|檢舉這份行程', '1 動作：看完整行程、列印、橫式 4:3、檢舉 ' + acts.join('|'));
  const cols = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { main: r('.tp-main'), side: r('.tp-side'), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  ok(cols.side.x > cols.main.x + cols.main.width - 1 && Math.abs(cols.side.y - cols.main.y) < 2 && cols.sw <= cols.cw + 1, '1 寬螢幕是左右兩欄，沒有橫向捲動');
  ok((await p.title()).startsWith('釜山慢遊'), '1 分頁標題是行程名稱');
  const legal = await p.locator('.tp-legal a').evaluateAll(els => els.map(e => e.textContent + '→' + e.getAttribute('href')));
  ok(legal.join('|') === '隱私權政策→privacy.html|服務條款→terms.html', '1 頁尾有隱私權政策與服務條款連結 ' + legal.join('|'));
  ok(p.errs.length === 0, '1 沒有程式錯誤 ' + p.errs.join(' | '));
  await p.screenshot({ path: `${SHOTS}/share_desktop_visitor.png`, fullPage: true });

  // ---------- 2. 手機（非成員）：單欄、全部列出 ----------
  const m = await ctxFor(b, { viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2 });
  const mp = watch(await m.newPage());
  await mp.goto(`${BASE}/t/${tripId}`); await mp.waitForURL(/\/trip\.html/); await ready(mp);
  const mvis = await mp.locator('.tp-day').first().locator('li:not(.pd)').evaluateAll(els => els.filter(e => getComputedStyle(e).display !== 'none').length);
  ok(mvis === 8 && await mp.locator('.tp-day').first().locator('.tp-more').isHidden(), `2 手機每天全部列出（${mvis} 項），沒有「還有 N 項」`);
  const ys = await mp.evaluate(() => ['.tp-head', '.tp-hero', '.tp-ov', '.tp-days', '.tp-notes', '.tp-qr', '.tp-acts', '.tp-legal'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().y)));
  ok(ys.every((y, i) => i === 0 || y > ys[i - 1]), '2 手機順序：標題 → 封面 → 總覽 → 每天 → 小紙條 → QR → 動作 → 頁尾連結 ' + ys.join(','));
  const mo = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(mo <= 1, '2 手機沒有橫向捲動 ' + mo);
  const small = await mp.locator('.tp-acts a, .tp-acts button, .tp-more a').evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 44; }).length);
  ok(small === 0, '2 手機上的按鈕高度都有 44px ' + small);
  ok(mp.errs.length === 0, '2 沒有程式錯誤 ' + mp.errs.join(' | '));
  await mp.screenshot({ path: `${SHOTS}/share_mobile_visitor.png`, fullPage: true });

  // ---------- 3. 旅伴（匿名加入的成員）：多了小錢包、時間衝突、去了沒 ----------
  const mm = await ctxFor(b, { viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2 }, MATE);
  const mb = watch(await mm.newPage());
  await mb.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(mb);
  ok((await txt(mb, '.tp-strip')).includes('你是這份行程的旅伴') && (await mb.locator('.tp-strip a').getAttribute('href')) === `editor.html?trip=${tripId}`, '3 成員看到「你是這份行程的旅伴」與編輯入口');
  const w = await txt(mb, '.tp-wallet');
  ok(w.includes('只有成員看得到') && /已付款\s*KRW 30,000/.test(w) && /尚未支付（預估）\s*KRW 60,000/.test(w), '3 小錢包：已付款 KRW 30,000、尚未支付（預估）KRW 60,000');
  const rd = plus(2).split('-'), remind = `${+rd[1]}/${+rd[2]} 提醒`;
  ok(/還沒訂（1）/.test(w) && w.includes('海岸列車') && w.includes(remind) && /已訂好（1）/.test(w) && w.includes('BBQ-7788'), `3 小錢包：還沒訂含提醒日（${remind}）、已訂好含訂位代碼`);
  const mnotes = await mb.locator('.tp-notes li').allInnerTexts();
  ok(mnotes.length === 3 && mnotes[0].includes('時間衝突') && mnotes[0].includes('海雲台海水浴場') && mnotes[0].includes('海雲台烤肉') && mnotes[0].includes('只有成員看得到'), '3 小紙條多一則時間衝突提醒，標示只有成員看得到');
  const vs = await mb.locator('.tp-day').first().locator('.vs').allInnerTexts();
  ok(vs.join('|') === '去了|沒去' && (await mb.locator('.tp-day li.skip').count()) === 1 && (await mb.locator('.tp-hint').count()) === 0, '3 去了／沒去的標記；標過之後不再顯示操作提示 ' + vs.join('|'));
  ok((await mb.locator('.tp-acts a.pri').innerText()).includes('編輯行程') && !(await txt(mb, '.tp-acts')).includes('檢舉'), '3 成員的動作是「編輯行程」，沒有檢舉');
  const ys2 = await mb.evaluate(() => ['.tp-strip', '.tp-ov', '.tp-wallet', '.tp-days', '.tp-notes'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().y)));
  ok(ys2.every((y, i) => i === 0 || y > ys2[i - 1]), '3 手機成員版順序：成員提示 → 總覽 → 小錢包 → 每天 → 小紙條');
  ok((await mb.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, '3 成員版手機沒有橫向捲動');
  ok(mb.errs.length === 0, '3 沒有程式錯誤 ' + mb.errs.join(' | '));
  await mb.screenshot({ path: `${SHOTS}/share_mobile_member.png`, fullPage: true });

  // ---------- 4. 建立者在編輯器的分享設定裡改副標與小紙條 ----------
  const oc = await ctxFor(b, null, OWNER);
  const o = watch(await oc.newPage());
  await o.goto(`${BASE}/editor.html?trip=${tripId}#share`);
  await o.waitForSelector('#shareDlg[open] #spSub');
  ok((await o.locator('#spSub').getAttribute('placeholder')) === '5天4夜3人旅行手帳' && (await o.inputValue('#spSub')) === '', '4 副標欄位是空的，提示文字是自動產生的副標');
  ok((await o.inputValue('#spNotes')) === '交通：建議買 Visit Busan Pass\n天氣：海邊風大，帶薄外套', '4 小紙條一行一則帶入');
  ok((await txt(o, '#spBox .warnbox')).includes('所有看得到這份行程的人都看得到'), '4 提醒副標與小紙條會跟著連結公開');
  await o.locator('#readBox').scrollIntoViewIfNeeded().catch(() => {});
  await o.screenshot({ path: `${SHOTS}/share_read_sheet.png` });
  await o.locator('#spBox').scrollIntoViewIfNeeded();
  await o.screenshot({ path: `${SHOTS}/share_editor_settings.png` });
  await o.fill('#spNotes', Array.from({ length: 13 }, (_, i) => `第 ${i + 1} 則`).join('\n'));
  await o.click('[data-act=saveSharePage]');
  await o.waitForFunction(() => document.getElementById('toast').textContent.includes('最多 12 則'));
  ok(psql(`select array_length(share_notes, 1) from public.trips where id = '${tripId}'`) === '2', '4 超過 12 則不會送出，資料不變');
  await o.fill('#spSub', '先存一次');
  await o.fill('#spNotes', '交通：建議買 Visit Busan Pass\n\n天氣：海邊風大，帶薄外套\n  <img src=x onerror="window.__xss=1">記得帶護照  ');
  await o.click('[data-act=saveSharePage]');
  await o.waitForFunction(() => document.getElementById('toast').textContent.includes('分享頁已更新'));
  ok(psql(`select share_subtitle || '|' || array_length(share_notes, 1) from public.trips where id = '${tripId}'`) === '先存一次|3', '4 儲存副標與 3 則小紙條（空行略過）');
  await o.waitForTimeout(600);
  ok((await o.locator('#spOpen').getAttribute('href')) === `trip.html?trip=${tripId}` && await o.locator('#shareDlg').evaluate(d => d.open) && (await o.inputValue('#spSub')) === '先存一次', '4 有「打開分享頁」連結，儲存後對話框不關閉、內容還在');
  await o.fill('#spSub', '冬日海景小旅行');
  ok((await o.locator('#shareSave').innerText()).trim() === '儲存設定', '4 對話框底部的按鈕是「儲存設定」');
  await o.click('#shareSave');
  await o.waitForFunction(() => !document.getElementById('shareDlg').open);
  ok(psql(`select share_subtitle || '|' || visibility from public.trips where id = '${tripId}'`) === '冬日海景小旅行|link', '4 改了副標直接按底部「儲存設定」也會存，公開範圍不變');
  ok(o.errs.length === 0, '4 編輯器沒有程式錯誤 ' + o.errs.join(' | '));
  await p.reload(); await ready(p);
  ok((await txt(p, '.tp-ribbon')) === '冬日海景小旅行' && (await p.locator('.tp-notes li').count()) === 3, '4 分享頁改用自訂副標，小紙條 3 則');
  ok((await p.locator('.tp-notes img').count()) === 0 && !(await p.evaluate(() => window.__xss)) && (await txt(p, '.tp-notes li:last-child')).includes('<img'), '4 小紙條裡的 HTML 只當文字顯示');
  await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: '冬日海景小旅行', p_notes: ['訂票 https://example.com/pass', '10:30 飯店大廳集合', '交通:半形冒號也可以', 'Transit: get a pass', '99：純數字不算類別'] });
  await p.reload(); await ready(p);
  const bold = await p.locator('.tp-notes li b').allInnerTexts(), plain = await p.locator('.tp-notes li').allInnerTexts();
  ok(bold.join('|') === '交通：|Transit：' && plain[0] === '訂票 https://example.com/pass' && plain[1] === '10:30 飯店大廳集合' && plain[4] === '99：純數字不算類別', '4 類別加粗只認「類別：內容」，網址與時間不會被拆開 ' + bold.join('|'));

  // ---------- 5. 副標規則：7-9 人與 10 人以上顯示「多人」、沒填人數省略、一日行程、英文 ----------
  await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: '', p_notes: ['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套'] });
  const ribbon = async () => { await p.reload(); await ready(p); return txt(p, '.tp-ribbon'); };
  await rpc(OWNER, 'update_trip', { p_trip: tripId, p_patch: { party_size: '7-9' } });
  const r79 = await ribbon();
  await rpc(OWNER, 'update_trip', { p_trip: tripId, p_patch: { party_size: '10+' } });
  const r10 = await ribbon();
  ok(r79 === '5天4夜多人旅行手帳' && r10 === '5天4夜多人旅行手帳', `5 人數 7-9、10+ 顯示「多人」（${r79}／${r10}）`);
  psql(`update public.trips set party_size = null where id = '${tripId}'`);
  const rNone = await ribbon();
  ok(rNone === '5天4夜旅行手帳', '5 沒填人數就省略 ' + rNone);
  const en = await ctxFor(b, null, null, 'en');
  const ep = watch(await en.newPage());
  await ep.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(ep);
  ok((await txt(ep, '.tp-ribbon')) === '5 days, 4 nights' && (await txt(ep, '.tp-ov h2')) === 'Overview' && (await txt(ep, '.tp-acts')).includes('View full trip'), '5 英文介面：副標、區塊標題、按鈕');
  await rpc(OWNER, 'update_trip', { p_trip: tripId, p_patch: { party_size: '3' } });
  const oneDay = await rpc(OWNER, 'create_trip', { p_title: '九份一日', p_place_id: null, p_dest_text: '九份', p_start: plus(20), p_end: plus(20), p_party: '2' });
  await rpc(OWNER, 'set_visibility', { p_trip: oneDay, p_visibility: 'link', p_agree_public_license: false });
  await p.goto(`${BASE}/trip.html?trip=${oneDay}`); await ready(p);
  ok((await txt(p, '.tp-ribbon')) === '一日2人旅行手帳' && (await p.locator('.tp-hero').count()) === 0 && (await p.locator('.tp-stamp').count()) === 0 && (await p.locator('.tp-notes').count()) === 0,
     '5 一日行程：「一日2人旅行手帳」；沒有照片、沒有城市英文名、沒有小紙條時，對應區塊不出現');
  ok(p.errs.length === 0 && ep.errs.length === 0, '5 沒有程式錯誤 ' + p.errs.concat(ep.errs).join(' | '));

  // ---------- 6. 寬螢幕成員版＋列印版面 ----------
  const dc = await ctxFor(b, null, MATE);
  const dm = watch(await dc.newPage());
  await dm.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(dm);
  const sideOrder = await dm.evaluate(() => ['.tp-ov', '.tp-wallet', '.tp-notes', '.tp-qr'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().y)));
  ok(sideOrder.every((y, i) => i === 0 || y > sideOrder[i - 1]) && (await dm.evaluate(() => document.querySelector('.tp-wallet').getBoundingClientRect().x > document.querySelector('.tp-days').getBoundingClientRect().right - 1)), '6 寬螢幕成員版：小錢包在右欄，總覽 → 小錢包 → 小紙條 → QR');
  await dm.screenshot({ path: `${SHOTS}/share_desktop_member.png`, fullPage: true });
  await dm.emulateMedia({ media: 'print' });
  const pr = await dm.evaluate(() => ({
    acts: getComputedStyle(document.querySelector('.tp-acts')).display, strip: getComputedStyle(document.querySelector('.tp-strip')).display, legal: getComputedStyle(document.querySelector('.tp-legal')).display,
    items: Array.from(document.querySelector('.tp-day').querySelectorAll('li:not(.pd)')).filter(e => getComputedStyle(e).display !== 'none').length,
    more: getComputedStyle(document.querySelector('.tp-more')).display }));
  ok(pr.acts === 'none' && pr.strip === 'none' && pr.legal === 'none' && pr.more === 'none' && pr.items === 8, '6 列印時不印按鈕、成員提示與頁尾連結，每天全部列出 ' + JSON.stringify(pr));
  await dm.setViewportSize({ width: 794, height: 1123 });
  await dm.screenshot({ path: `${SHOTS}/share_print.png`, fullPage: true });
  await dm.emulateMedia({ media: 'screen' });
  await o.goto(`${BASE}/trip.html?trip=${oneDay}`); await ready(o);
  ok((await txt(o, '.tp-hint')).includes('出發前一天起') && (await o.locator('.tp-wallet').count()) === 0, '6 還沒標過去了沒的成員看到操作提示；沒有金額也沒有訂位時不顯示空的小錢包');
  ok(dm.errs.length === 0, '6 沒有程式錯誤 ' + dm.errs.join(' | '));

  // ---------- 7. 已登入的路人：記一筆打開事件；按檢舉會到完整行程並打開檢舉視窗 ----------
  const before = +psql(`select count(*) from public.domain_events where name = 'share_opened' and trip_id = '${tripId}' and props->>'page' = 'trip'`);
  const sc = await ctxFor(b, null, PASSER);
  const s = watch(await sc.newPage());
  await s.goto(`${BASE}/t/${tripId}`); await s.waitForURL(/\/trip\.html/); await ready(s);
  ok((await s.locator('.tp-wallet').count()) === 0, '7 已登入但不是成員，一樣看不到小錢包');
  await s.waitForTimeout(400);
  const after = +psql(`select count(*) from public.domain_events where name = 'share_opened' and trip_id = '${tripId}' and props->>'page' = 'trip'`);
  ok(after === before + 1, `7 已登入的非成員打開分享頁記一筆 share_opened（${before} → ${after}）；成員與未登入不記`);
  await Promise.all([s.waitForURL(/editor\.html\?trip=.*mode=read#report/), s.click('.tp-acts a.quiet')]);
  await s.waitForSelector('#reportDlg[open]');
  ok(true, '7「檢舉這份行程」→ 完整行程頁並打開檢舉視窗');
  await s.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(s);
  await Promise.all([s.waitForURL(/editor\.html\?trip=.*mode=read/), s.click('.tp-acts a:not(.quiet)')]);
  await s.waitForSelector('#skel[hidden]', { state: 'attached' });
  ok((await s.locator('.top h1').innerText()).includes('釜山慢遊'), '7「看完整行程」→ 原本的唯讀行程頁');
  ok(s.errs.length === 0, '7 沒有程式錯誤 ' + s.errs.join(' | '));

  // ---------- 8. 改回不公開：路人與未登入打不開，旅伴照常 ----------
  await rpc(OWNER, 'set_visibility', { p_trip: tripId, p_visibility: 'private', p_agree_public_license: false });
  await p.goto(`${BASE}/t/${tripId}`); await p.waitForURL(/\/trip\.html/); await ready(p);
  ok((await txt(p, '.tp-msg')).includes('這份行程沒有公開，或連結已經失效。') && (await p.locator('.tp-msg a').getAttribute('href')) === 'index.html' && (await p.locator('.tp-day').count()) === 0, '8 不公開時未登入的人只看到說明與回首頁');
  await s.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(s);
  ok((await s.locator('.tp-day').count()) === 0 && (await txt(s, '.tp-msg')).includes('沒有公開'), '8 不公開時已登入的路人也打不開');
  await mb.reload(); await ready(mb);
  ok((await mb.locator('.tp-day').count()) === 5 && (await mb.locator('.tp-wallet').count()) === 1, '8 不公開時旅伴照常打開');
  await p.goto(`${BASE}/trip.html?trip=not-a-uuid`); await ready(p);
  ok((await txt(p, '.tp-msg')).includes('沒有公開'), '8 網址裡的行程 ID 格式不對時顯示同一句說明');
  await rpc(OWNER, 'set_visibility', { p_trip: tripId, p_visibility: 'link', p_agree_public_license: false });

  // ---------- 9. 起步模板的分享頁：有「用這份開始」 ----------
  const tplId = psql(`select t.id from public.trips t join public.trip_templates m on m.trip_id = t.id where t.title = '釜山·大邱·慶州'`);
  if (tplId) {
    p.errs.length = 0;   // 第 8 段打開私人行程時的「拒絕存取」是預期中的錯誤，不算在這一段
    await p.goto(`${BASE}/t/${tplId}`); await p.waitForURL(/\/trip\.html/); await ready(p);
    ok((await txt(p, '.tp-head h1')) === '釜山·大邱·慶州' && (await p.locator('.tp-head h1.long').count()) === 0, '9 模板的分享頁；名稱短（9 字以內）用一般字級');
    ok((await p.locator('.tp-acts a.pri').innerText()) === '用這份開始' && (await p.locator('.tp-acts a.pri').getAttribute('href')) === `index.html?tpl=${tplId}`, '9 模板有「用這份開始」，連到首頁的選日期流程');
    ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, '9 內容多的模板也沒有橫向捲動');
    // 模板的分享頁對應公板：封面、每天的照片、重要小紙條
    const loadAll = async pg => {   // 每天的照片是捲到才載入，先整頁捲一遍
      await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 300) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 50)); } window.scrollTo(0, 0); });
      await pg.waitForFunction(() => Array.from(document.images).every(i => i.complete));
    };
    await loadAll(p);
    ok(photoId(await p.locator('.tp-hero img').getAttribute('src')) === 'photo-1700277841528-3bb0633675f1' && (await p.locator('.tp-hero img').evaluate(i => i.naturalWidth)) > 0, '9 釜山模板有封面（線上圖片），圖有載入');
    const dayPh = await p.locator('.tp-day img.ph').evaluateAll(els => els.map(e => (e.getAttribute('src').match(/photo-\d+/) || ['?'])[0] + (e.naturalWidth > 0 ? '' : '(沒載入)')));
    ok(dayPh.join('|') === 'photo-1747064585919|photo-1777018712016|photo-1674567874707|photo-1672671187899' && (await p.locator('.tp-day').nth(4).locator('.ph.none').count()) === 1, '9 第 1–4 天有照片（海岸列車、跨海大橋、瞻星臺、甘川），第 5 天沒有照片顯示色塊 ' + dayPh.join('|'));
    const tb = await p.locator('.tp-notes li b').allInnerTexts();
    ok(tb.join('|') === '入境：|預約：|天氣：|有空可加：' && (await p.locator('.tp-notes li').count()) === 4, '9 釜山模板有 4 則重要小紙條 ' + tb.join('|'));
    ok(((await p.locator('body').innerText()).match(/出發前確認護照效期與韓國入境規定/g) || []).length === 1, '9 移到小紙條的注意事項不會在當天的清單裡重複出現');
    ok(p.errs.length === 0, '9 沒有程式錯誤 ' + p.errs.join(' | '));
    await p.screenshot({ path: `${SHOTS}/share_template_desktop.png`, fullPage: true });
    await mp.goto(`${BASE}/t/${tplId}`); await mp.waitForURL(/\/trip\.html/); await ready(mp);
    ok((await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, '9 模板在手機上沒有橫向捲動');
    await loadAll(mp);
    await mp.screenshot({ path: `${SHOTS}/share_template_mobile.png`, fullPage: true });
    const others = psql(`select t.id from public.trips t join public.trip_templates m on m.trip_id = t.id where t.title <> '釜山·大邱·慶州' and m.enabled order by m.sort`).split('\n');
    let noteCounts = [], covers = [], dayPhotos = [];
    for (const id of others) {
      await p.goto(`${BASE}/trip.html?trip=${id}`); await ready(p);
      noteCounts.push(await p.locator('.tp-notes li').count()); covers.push(await p.locator('.tp-hero img').count()); dayPhotos.push(await p.locator('.tp-day img.ph').count());
    }
    ok(noteCounts.join(',') === '6,3,7,6,9,6,6,8,8', '9 其他九份模板的分享頁也有重要小紙條 ' + noteCounts.join(','));
    ok(covers.join(',') === '1,1,1,1,1,1,1,1,1' && dayPhotos.join(',') === '3,3,3,3,3,3,3,5,5', '9 其他九份模板都有封面；每天的照片 3/3/3/3/3/3/3/5/5 張 ' + dayPhotos.join(','));
    await p.goto(`${BASE}/trip.html?trip=${others[2]}`); await ready(p); await loadAll(p);
    ok((await txt(p, '.tp-head h1')) === '富士山·河口湖·山中湖' && (await p.locator('.tp-head h1.long').count()) === 1, '9 名稱超過 9 字的模板（日本）縮小字級');
    await p.screenshot({ path: `${SHOTS}/share_template_japan.png`, fullPage: true });

    // 套用模板：小紙條與卡片照片帶到自己的行程；編輯器的小紙條區塊也看得到
    const mine = await rpc(OWNER, 'use_template', { p_trip: tplId, p_start: plus(40) });
    await o.goto(`${BASE}/trip.html?trip=${mine}`); await ready(o);
    ok((await o.locator('.tp-notes li').count()) === 4 && photoId(await o.locator('.tp-hero img').getAttribute('src')) === 'photo-1747064585919-c667628abd6e', '9 套用後自己的分享頁：4 則小紙條帶過來；封面不帶，改用第一張卡片照片');
    ok(/還沒訂（1）/.test(await txt(o, '.tp-wallet')) && (await txt(o, '.tp-wallet')).includes('海岸列車'), '9 套用後的小錢包列出模板裡要先訂的項目');
    await o.goto(`${BASE}/editor.html?trip=${mine}`);
    await o.waitForSelector('#skel[hidden]', { state: 'attached' });
    const sec = o.locator('section.note', { hasText: '出發前重要手寫小紙條' });
    const secText = await sec.innerText();
    ok(secText.includes('入境：出發前確認護照效期與韓國入境規定') && secText.includes('分享頁也會顯示') && secText.includes('海岸列車') && (await sec.locator('.rm.sn').count()) === 4 && (await sec.locator('.cnt').innerText()).trim() === '5 項',
       '9 編輯器的小紙條區塊：4 則分享頁小紙條＋1 項待訂');
    await sec.scrollIntoViewIfNeeded(); await sec.screenshot({ path: `${SHOTS}/editor_share_notes.png` });
    await sec.locator('[data-act=share]').click();
    await o.waitForSelector('#shareDlg[open] #spNotes');
    ok((await o.inputValue('#spNotes')).split('\n').length === 4 && (await sec.locator('[data-act=share]').innerText()).includes('修改重要小紙條'), '9「修改重要小紙條」打開分享設定，4 則帶入');
    ok(o.errs.length === 0, '9 編輯器沒有程式錯誤 ' + o.errs.join(' | '));
  } else ok(false, '9 找不到模板（要先跑 templates-test.js）');

  // ---------- 9b. 照片網址失效：不留破圖 ----------
  psql(`update public.trips set cover_url = 'https://gone.example.com/cover.jpg' where id = '${tripId}';
        update public.trip_items set extra = extra || '{"photo_url":"https://gone.example.com/a.jpg"}' where id = '${beach}';`);
  await p.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(p);
  await p.waitForFunction(() => !document.querySelector('.tp-hero') && document.querySelector('.tp-day .ph.none'));
  ok((await p.locator('.tp-hero').count()) === 0 && (await p.locator('.tp-head.has-stamp .tp-stamp').count()) === 1, '9b 封面讀不到時整塊拿掉，郵戳移回標題旁');
  ok((await p.locator('.tp-day').first().locator('.ph.none').count()) === 1 && (await p.locator('.tp-day').first().locator('img').count()) === 0, '9b 當天照片讀不到時改顯示圖示色塊');
  psql(`update public.trips set cover_url = null where id = '${tripId}';
        update public.trip_items set extra = extra || '{"photo_url":"https://images.example.com/haeundae.jpg"}' where id = '${beach}';`);

  // ---------- 10. 靜態主機（沒有 Functions）：/t/ 回 404 頁，由 404 頁轉到分享頁 ----------
  const st = await ctxFor(b);
  await st.route(/\/(t|i)\/[0-9a-f-]{36}$/, r => r.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(WEB, '404.html'), 'utf8') }));
  const sp = watch(await st.newPage());
  await sp.goto(`${BASE}/t/${tripId}`); await sp.waitForURL(/\/trip\.html\?trip=/); await ready(sp);
  ok((await txt(sp, '.tp-head h1')) === '釜山慢遊', '10 靜態主機上 /t/<行程ID> 由 404 頁轉到分享頁');
  const inline = /<script>([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(WEB, '404.html'), 'utf8'))[1];
  const hash = crypto.createHash('sha256').update(inline, 'utf8').digest('base64');
  ok(fs.readFileSync(path.join(WEB, '_headers'), 'utf8').includes(`'sha256-${hash}'`), '10 404 頁行內程式的雜湊與 _headers 的 CSP 一致');
  ok(/^\/trip\.html\n\s+X-Robots-Tag: noindex/m.test(fs.readFileSync(path.join(WEB, '_headers'), 'utf8')) && (await sp.locator('meta[name=robots]').getAttribute('content')) === 'noindex', '10 分享頁不給搜尋引擎收錄');

  // ---------- 11. v17：上午／下午／晚上、分享頁配色、橫式 4:3 ----------
  const vc = await ctxFor(b); const vp = watch(await vc.newPage());
  await vp.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(vp);
  const per = await vp.locator('.tp-day').evaluateAll(ds => ds.map(d => ({ tm: d.querySelectorAll('.tm').length > 0, pd: [...d.querySelectorAll('li.pd')].map(x => x.textContent) })));
  ok(per.length > 0 && per.every(x => x.tm === (x.pd.length > 0)) && per.some(x => x.pd.includes('上午')), '11 有填時間的天才分時段，沒填時間的天不分 ' + JSON.stringify(per.map(x => x.pd)));
  const firstDay = await vp.locator('.tp-day').first().locator('li').evaluateAll(ls => ls.map(l => l.classList.contains('pd') ? '#' + l.textContent : (l.querySelector('.tm') || {}).textContent || '-'));
  const firstTimed = firstDay.findIndex(x => /^\d/.test(x));
  ok(firstTimed > 0 && firstDay[firstTimed - 1] === '#上午' && !firstDay.slice(0, firstTimed - 1).some(x => x.startsWith('#')) && firstDay.filter(x => x === '#上午').length === 1, '11 時段標籤出現在該時段第一張有時間的卡片前；更前面沒填時間的卡片不標時段 ' + firstDay.join(' '));
  ok((await vp.evaluate(() => document.body.dataset.theme)) === 'paper', '11 沒選配色時是手帳紙色');
  let bad = ''; try { await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: null, p_notes: ['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套'], p_theme: 'neon' }); } catch (e) { bad = e.message; }
  ok(/invalid_theme/.test(bad), '11 不在 5 套內的配色被拒絕');
  await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: null, p_notes: ['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套'], p_theme: 'sage' });
  await vp.reload(); await ready(vp);
  ok((await vp.evaluate(() => document.body.dataset.theme)) === 'sage' && (await vp.evaluate(() => getComputedStyle(document.querySelector('.tp-ribbon')).backgroundColor)) === 'rgb(85, 115, 88)', '11 建立者選了鼠尾草綠，訪客打開就是這套配色');
  await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: null, p_notes: ['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套'] });
  ok(psql(`select share_theme from public.trips where id = '${tripId}'`) === 'sage', '11 舊版呼叫（沒帶配色）不會把配色洗掉');
  const oc11 = await ctxFor(b, null, OWNER); const op11 = watch(await oc11.newPage());
  await op11.goto(`${BASE}/editor.html?trip=${tripId}#share`); await op11.waitForSelector('#shareDlg[open] #spNotes');
  ok((await op11.locator('input[name=spTheme]:checked').getAttribute('value')) === 'sage' && (await op11.locator('.sp-th').count()) === 5, '11 編輯器分享設定有 5 套配色，預選目前的鼠尾草綠');
  await op11.click('.sp-th:has(input[value=ocean])'); await op11.click('[data-act=saveSharePage]');
  await op11.waitForFunction(() => document.getElementById('toast').classList.contains('show'));
  ok(psql(`select share_theme from public.trips where id = '${tripId}'`) === 'ocean', '11 在編輯器改成南洋蔚藍並儲存');
  await rpc(OWNER, 'set_share_page', { p_trip: tripId, p_subtitle: null, p_notes: ['交通：建議買 Visit Busan Pass', '天氣：海邊風大，帶薄外套'], p_theme: 'paper' });
  ok(psql(`select coalesce(share_theme, 'null') from public.trips where id = '${tripId}'`) === 'null', '11 改回手帳紙色時存成預設值');
  // 橫式 4:3：成員打開也只有可公開的內容
  const mc = await ctxFor(b, null, MATE); const mp43 = watch(await mc.newPage());
  await mp43.goto(`${BASE}/trip.html?trip=${tripId}`); await ready(mp43);
  ok((await mp43.locator('#tpLs').getAttribute('href')) === `trip.html?trip=${tripId}&layout=43`, '11 直式頁有「橫式 4:3」切換');
  await mp43.click('#tpLs'); await mp43.waitForSelector('.ls-sheet');
  const nDays = +psql(`select count(*) from public.trip_days where trip_id = '${tripId}'`);
  const sheets = await mp43.locator('.ls-sheet').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return Math.round(r.width / r.height * 1000) / 1000; }));
  ok(sheets.length === 1 + Math.ceil(nDays / 4) && sheets.every(x => Math.abs(x - 4 / 3) < 0.01), `11 橫式頁共 ${sheets.length} 頁（封面＋每頁 4 天），每頁都是 4:3`);
  const lsText = await mp43.locator('#tp').innerText();
  ok((await mp43.locator('.tp-wallet, .tp-strip, .vs').count()) === 0 && !lsText.includes('小錢包') && !lsText.includes('時間衝突'), '11 成員打開橫式頁也看不到小錢包、時間衝突、去了沒');
  ok((await mp43.locator('.ls-day li.pd').count()) > 0 && (await mp43.locator('.ls-day').count()) === 4 * (sheets.length - 1), '11 橫式頁的每天也分時段，最後一頁不足 4 天時留空格');
  ok((await mp43.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1, '11 橫式頁沒有橫向捲動');
  await mp43.screenshot({ path: `${SHOTS}/share_landscape.png`, fullPage: true });
  await mp43.click('#lsBack'); await ready(mp43);
  ok((await mp43.locator('.tp-wallet').count()) === 1, '11「回直式」回到原本的分享頁（成員看得到小錢包）');
  ok(vp.errs.length === 0 && op11.errs.length === 0 && mp43.errs.length === 0, '11 沒有程式錯誤 ' + [...vp.errs, ...op11.errs, ...mp43.errs].join(' | '));

  await b.close();
  console.log(results.join('\n')); console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(2); });
