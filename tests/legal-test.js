// 隱私權政策／服務條款的整合檢查：檔案齊不齊、版本一不一致、各頁面的連結有沒有跟著語言走、統計同意有沒有被預設勾選。
// 需要本機模擬 API 與資料庫（同其他端對端測試）。順序不拘。
const { chromium } = require('playwright');
const { execSync } = require('child_process');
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
const results = []; let failed = 0;
const ok = (c, n) => { results.push(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
const HOST = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: 'host@gmail.com' };   // 已同意條款、有一份行程
const NEWBIE = { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', email: 'newbie@gmail.com' }; // 剛登入、還沒同意

async function ctxFor(b, user, lang, opts) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 900 } }, opts || {}));
  if (user) {
    const session = { access_token: tok(user), refresh_token: 'r', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: 4102444800,
      user: { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email || null, is_anonymous: !!user.anon, app_metadata: {}, user_metadata: {}, identities: [] } };
    await ctx.addInitScript(s => localStorage.setItem('sb-127-auth-token', s), JSON.stringify(session));
  }
  await ctx.addInitScript(l => localStorage.setItem('ts-lang', l), lang || 'zh');
  return ctx;
}
const hrefs = (p, sel) => p.locator(sel).evaluateAll(els => els.map(e => e.getAttribute('href')));

(async () => {
  // ---------- 1. 檔案與版本（不需要瀏覽器） ----------
  const LEGAL = ['privacy.html', 'terms.html', 'privacy-en.html', 'terms-en.html'];
  const have = LEGAL.filter(f => fs.existsSync(path.join(WEB, f)));
  ok(have.length === LEGAL.length, '1 四份條款頁都在（中英文的隱私權政策與服務條款）；缺：' + (LEGAL.filter(f => !have.includes(f)).join('、') || '無'));
  const sources = fs.readdirSync(WEB).filter(f => f.endsWith('.html')).map(f => f)
    .concat(fs.readdirSync(path.join(WEB, 'assets')).filter(f => f.endsWith('.js')).map(f => 'assets/' + f));
  const dead = [];
  for (const f of sources) {
    const txt = fs.readFileSync(path.join(WEB, f), 'utf8');
    for (const m of new Set(txt.match(/\b(?:privacy|terms)(?:-en)?\.html\b/g) || [])) if (!fs.existsSync(path.join(WEB, m))) dead.push(`${f} → ${m}`);
  }
  ok(dead.length === 0, '1 網站裡每一個指向條款頁的連結都有對應的檔案；斷掉的：' + (dead.join('、') || '無'));
  const versions = have.map(f => (fs.readFileSync(path.join(WEB, f), 'utf8').match(/class="kicker">[^<]*?(\d{4}-\d{2}-\d{2})/) || [])[1]);
  const dbVer = JSON.parse(psql(`select value from public.feature_flags where key = 'terms_version'`));
  ok(new Set(versions).size === 1 && versions[0] === dbVer, `1 條款頁標示的版本一致，而且和資料庫的 terms_version 相同（頁面 ${[...new Set(versions)].join('／')}，資料庫 ${dbVer}）`);
  const stub = have.filter(f => /待律師提供|上線前必須替換/.test(fs.readFileSync(path.join(WEB, f), 'utf8')));
  ok(stub.length === 0, '1 條款頁不是範本（沒有「待律師提供」）' + (stub.length ? '；仍是範本：' + stub.join('、') : ''));
  ok(!/STATS_DEFAULT_CHECKED/.test(fs.readFileSync(path.join(WEB, 'assets', 'home.js'), 'utf8') + fs.readFileSync(path.join(WEB, 'assets', 'join.js'), 'utf8') + fs.readFileSync(path.join(WEB, 'assets', 'config.js'), 'utf8')),
     '1 沒有任何設定可以把「統計」同意改成預設勾選');

  // ---------- 準備帳號與一份行程 ----------
  psql(`insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
          ('${HOST.id}', '${HOST.email}', false, '{"full_name":"阿主"}'), ('${NEWBIE.id}', '${NEWBIE.email}', false, '{"full_name":"新手"}')
        on conflict (id) do nothing;`);
  await rpc(HOST, 'record_consent', { p_stats: false, p_marketing: false });
  const tripId = await rpc(HOST, 'create_trip', { p_title: '條款測試行程', p_place_id: null, p_dest_text: '台北', p_start: psql('select current_date + 10'), p_end: psql('select current_date + 11'), p_party: '2' });
  await rpc(HOST, 'set_visibility', { p_trip: tripId, p_visibility: 'link', p_agree_public_license: false });
  const invite = await rpc(HOST, 'create_invite', { p_trip: tripId, p_kind: 'edit' });

  const b = await chromium.launch();
  for (const [lang, P, T, sep] of [['zh', 'privacy.html', 'terms.html', '、'], ['en', 'privacy-en.html', 'terms-en.html', ' and ']]) {
    const tag = lang === 'zh' ? '中文' : '英文';
    // ---------- 2. 首頁頁尾與同意畫面 ----------
    const c = await ctxFor(b, NEWBIE, lang);
    const p = await c.newPage();
    await p.goto(BASE + '/'); await p.waitForSelector('#acctWrap:not([hidden])');
    const foot = await hrefs(p, 'footer nav.links a[data-i-href]');
    ok(foot.join('|') === `${P}|${T}`, `2 ${tag}首頁頁尾連到 ${P}、${T}（實際 ${foot.join('、')}）`);
    await p.fill('#dest', lang === 'zh' ? '台北' : 'Taipei'); await p.click('#ctaBtn');
    await p.waitForSelector('#inlineConsent:not([hidden])');
    const cl = await hrefs(p, '#inlineConsent a[data-i-href]');
    ok(cl.join('|') === `${P}|${T}` && (await p.locator('#inlineConsent [data-i=legalSep]').textContent()) === sep, `2 ${tag}同意畫面的連結與分隔字正確`);
    ok((await p.locator('#cStat, #cStatNote').count()) === 0 && (await p.locator('#cMkt').count()) === 0 && (await p.locator('#consentDlg').count())===0,
       `2 ${tag}同意畫面：只有「提供服務」，統計併入隱私權政策不另外勾選或標示，沒有「活動通知」選項`);
    if (lang === 'zh') await p.screenshot({ path: `${SHOTS}/legal_consent.png` });

    // ---------- 3. 登入視窗 ----------
    const g = await ctxFor(b, null, lang);
    const gp = await g.newPage();
    await gp.goto(BASE + '/'); await gp.click('#loginBtn'); await gp.waitForSelector('#authDlg[open]');
    const al = await hrefs(gp, '#authDlg .auth-foot a');
    ok(al.join('|') === `${T}|${P}`, `3 ${tag}登入視窗底部連到 ${T}、${P}（實際 ${al.join('、')}）`);

    // ---------- 4. 加入頁 ----------
    await gp.goto(`${BASE}/join.html#t=${invite}`); await gp.waitForSelector('#joinForm');
    const jl = await hrefs(gp, '#joinForm label[for=agree] a');
    ok(jl.join('|') === `${P}|${T}` && !(await gp.isChecked('#agree')) && (await gp.locator('#stats, #statsNote').count()) === 0 && await gp.isDisabled('#joinBtn'),
       `4 ${tag}加入頁連到 ${P}、${T}；沒有統計勾選框或標示；同意沒有預設勾選，沒勾不能加入`);

    // ---------- 5. 分享頁頁尾 ----------
    await gp.goto(`${BASE}/trip.html?trip=${tripId}`); await gp.waitForSelector('#tp:not([aria-busy])');
    const sl = await hrefs(gp, '.tp-legal a');
    ok(sl.join('|') === `${P}|${T}`, `5 ${tag}分享頁頁尾連到 ${P}、${T}（實際 ${sl.join('、')}）`);
    await c.close(); await g.close();
  }

  // ---------- 6. 隱私與資料設定顯示的條款版本 ----------
  const hc = await ctxFor(b, HOST, 'zh');
  const hp = await hc.newPage();
  await hp.goto(BASE + '/'); await hp.waitForSelector('#acctWrap:not([hidden])');
  await hp.click('#acctBtn'); await hp.click('#acctPanel [data-act=settings]'); await hp.waitForSelector('#setDlg[open]');
  ok((await hp.locator('#setVer').innerText()).includes(dbVer), '6「隱私與資料設定」顯示的條款版本與條款頁相同 ' + (await hp.locator('#setVer').innerText()));

  // HOST 在 legal-test 開頭明確選了「不加入統計」：設定裡的開關要是關的，而且可以打開
  ok(await hp.locator('#sStat').count() === 1 && !(await hp.isChecked('#sStat')), '6b 設定裡保留去識別化統計開關（可停止），並顯示使用者上次的選擇');
  const pz = fs.readFileSync(path.join(__dirname, '../web/privacy.html'), 'utf8'), pe = fs.readFileSync(path.join(__dirname, '../web/privacy-en.html'), 'utf8');
  ok(pz.includes('此項統計用途採告知後預設加入') && pz.includes('已關閉者於條款更新後維持原有選擇') && !pz.includes('個別同意後'),
     '6c 隱私權政策第六條第二項（律師 2026-11-16 定稿）：告知後預設加入、可關閉、條款更新沿用原選擇');
  ok(pe.includes('included in this statistical use by default') && !pe.includes("separate consent to non-essential"), '6c 英文版同步');

  // ---------- 7. 條款頁本身打得開、可以切換語言 ----------
  for (const f of have) {
    const r = await hp.goto(`${BASE}/${f}`);
    const h = await hp.locator('article h2').first().innerText();
    const other = await hp.locator('a.lang').getAttribute('href');
    ok(r.status() === 200 && /Travel Studio/.test(h) && LEGAL.includes(other) && other !== f, `7 ${f} 打得開（${h}），語言切換連到 ${other}`);
  }
  await hp.goto(`${BASE}/privacy.html`); await hp.screenshot({ path: `${SHOTS}/legal_privacy.png` });

  // ---------- 8. 手機驗證碼的預設國碼：台灣 +886；在香港時區是 +852 ----------
  for (const [tz, cc] of [['Asia/Taipei', '+886'], ['Asia/Hong_Kong', '+852'], ['Europe/Paris', '+886']]) {
    const x = await ctxFor(b, null, 'zh', { timezoneId: tz, locale: 'en-US' });
    const xp = await x.newPage();
    await xp.goto(BASE + '/'); await xp.click('#loginBtn'); await xp.waitForSelector('#authDlg[open]');
    if (await xp.locator('#authDlg [data-auth=sms]').count()) {
      await xp.click('#authDlg [data-auth=sms]');
      ok((await xp.inputValue('#authCc')) === cc, `8 時區 ${tz} 的預設國碼是 ${cc}`);
    } else ok(true, `8 這個環境沒有開手機驗證碼，略過 ${tz}`);
    await x.close();
  }

  // ---------- 9. 營運資訊、聯絡我們、資料處理地區及供應商（條款要求公開的三個頁面，中英文） ----------
  const INFO = [['operator.html', 'operator-en.html'], ['contact.html', 'contact-en.html'], ['data-processing.html', 'data-processing-en.html']];
  const ip = await (await ctxFor(b)).newPage(); const ipErr = []; ip.on('pageerror', e => ipErr.push(e.message));
  // Keep the disclosure documents reachable by direct URL, but not listed in the public footers.
  for (const f of ['privacy.html','privacy-en.html','terms.html','terms-en.html','contact.html','contact-en.html','operator.html','operator-en.html','data-processing.html','data-processing-en.html']) {
    await ip.goto(`${BASE}/${f}`);
    ok(await ip.locator('footer a[href="operator.html"], footer a[href="operator-en.html"], footer a[href="data-processing.html"], footer a[href="data-processing-en.html"]').count() === 0, `9 ${f} 頁尾不再顯示兩個資訊連結`);
  }
  for (const [zh, en] of INFO) for (const [f, other, tba] of [[zh, en, '待公布'], [en, zh, 'To be announced']]) {
    const r = await ip.goto(`${BASE}/${f}`);
    const vals = await ip.locator('[data-op]:visible').allInnerTexts();
    ok(r.status() === 200 && (await ip.locator('a.lang').getAttribute('href')) === other && vals.length > 0 && vals.filter(v => v === tba).length > 0,
       `9 ${f} 打得開、語言切換連到 ${other}；沒填的欄位顯示「${tba}」（${vals.filter(v => v === tba).length} 處）`);
  }
  await ip.goto(`${BASE}/data-processing.html`);
  ok(await ip.locator('tr[data-auth=sms]').count() === 0 && await ip.locator('tr[data-auth=google]').isVisible() && await ip.locator('tr[data-if=turnstile]').isHidden()
     && (await ip.locator('p [data-op=analytics]').innerText()) === '目前未使用任何流量分析工具', '9 供應商只列實際開放的登入方式；沒設金鑰不列 Turnstile；分析工具顯示未使用');
  // v30：AI 服務供應商（config.js 的 AI_PROVIDERS；測試環境與正式檔的預設都是 ['anthropic']）
  const aiRow = (pg, k) => pg.locator(`tr[data-ai=${k}]`);
  let aiTxt = await aiRow(ip, 'anthropic').innerText();
  ok(await aiRow(ip, 'anthropic').isVisible() && await aiRow(ip, 'openai').isHidden() && /Anthropic（Claude）/.test(aiTxt) && /AI 幫你排行程/.test(aiTxt) && /參考網址的網頁文字/.test(aiTxt)
     && /不另外附上姓名/.test(aiTxt) && (await aiRow(ip, 'anthropic').locator('[data-op=aiRegion]').innerText()) === '待公布',
     '9 資料處理頁列出實際使用的 AI 供應商（Anthropic）：用途、處理的資料；沒用的 OpenAI 不列；處理地區沒填顯示待公布');
  await ip.goto(`${BASE}/data-processing-en.html`);
  aiTxt = await aiRow(ip, 'anthropic').innerText();
  ok(await aiRow(ip, 'anthropic').isVisible() && await aiRow(ip, 'openai').isHidden() && /Anthropic \(Claude\)/.test(aiTxt) && /Let AI plan your trip/.test(aiTxt) && /reference pages/.test(aiTxt)
     && (await aiRow(ip, 'anthropic').locator('[data-op=aiRegion]').innerText()) === 'To be announced', '9 英文資料處理頁同樣列出 AI 供應商');
  const cfgSrc = fs.readFileSync(path.join(WEB, 'assets', 'config.js'), 'utf8');
  ok(/\n  AI_PROVIDERS: \['anthropic'\],/.test(cfgSrc) && /\n    AI_REGION: '',/.test(cfgSrc), '9 正式的 config.js 有 AI_PROVIDERS（預設 Anthropic，v29 起預設用 Claude）與 OPERATOR.AI_REGION');
  // 填好 config.js 之後：值會出現在頁面上
  const filled = fs.readFileSync(path.join(WEB, 'assets', 'config.js'), 'utf8')
    .replace("CONTACT_EMAIL: 'support@example.com'", "CONTACT_EMAIL: 'help@travelstudio.tw'")
    .replace("LEGAL_NAME: ''", "LEGAL_NAME: '測試旅遊股份有限公司'").replace("TAX_ID: ''", "TAX_ID: '12345678'")
    .replace("DATA_REGION: ''", "DATA_REGION: 'Northeast Asia (Tokyo)'").replace("REPLY_DAYS: ''", "REPLY_DAYS: '15'")
    .replace("AI_PROVIDERS: ['anthropic']", "AI_PROVIDERS: ['anthropic', 'openai']").replace("AI_REGION: ''", "AI_REGION: '美國'");
  const fc = await ctxFor(b); await fc.route('**/assets/config.js', r => r.fulfill({ contentType: 'application/javascript', body: filled }));
  const fp = await fc.newPage();
  await fp.goto(`${BASE}/operator.html`);
  ok((await fp.locator('[data-op=name]').innerText()) === '測試旅遊股份有限公司' && (await fp.locator('[data-op=tax]').innerText()) === '12345678'
     && (await fp.locator('[data-op=email] a').getAttribute('href')) === 'mailto:help@travelstudio.tw' && (await fp.locator('[data-op=address]').innerText()) === '待公布',
     '9 填了 config.js 的營運資訊：名稱、統編、信箱顯示出來；地址沒填仍顯示待公布');
  await fp.goto(`${BASE}/contact-en.html`);
  ok((await fp.locator('[data-op=reply]').innerText()) === 'within 15 business days of receipt' && (await fp.locator('[data-op=name]').count()) === 0, '9 英文聯絡頁顯示回覆時限');
  await fp.goto(`${BASE}/data-processing.html`);
  ok((await fp.locator('[data-op=region]').innerText()) === 'Northeast Asia (Tokyo)', '9 資料處理頁顯示 Supabase 區域');
  ok(await aiRow(fp, 'anthropic').isVisible() && await aiRow(fp, 'openai').isVisible() && /OpenAI/.test(await aiRow(fp, 'openai').innerText())
     && JSON.stringify(await fp.locator('[data-op=aiRegion]:visible').allInnerTexts()) === JSON.stringify(['美國', '美國']), '9 AI_PROVIDERS 填兩家（開備援時）：兩家都列，處理地區顯示設定值');
  const nc = await ctxFor(b); await nc.route('**/assets/config.js', r => r.fulfill({ contentType: 'application/javascript', body: cfgSrc.replace("AI_PROVIDERS: ['anthropic']", 'AI_PROVIDERS: []') }));
  const np = await nc.newPage(); await np.goto(`${BASE}/data-processing.html`);
  ok(await aiRow(np, 'anthropic').isHidden() && await aiRow(np, 'openai').isHidden() && await np.locator('tr:has-text("Supabase")').first().isVisible(), '9 AI_PROVIDERS 留空（不開 AI 排行程）：不列任何 AI 供應商');
  await fp.screenshot({ path: `${SHOTS}/legal_data_processing.png`, fullPage: true });
  await ip.goto(`${BASE}/`); await ip.waitForSelector('#contactLink');
  ok((await ip.locator('#contactLink').getAttribute('href')) === 'contact.html', '9 首頁頁尾「聯絡我們」連到聯絡我們頁');
  ok(ipErr.length === 0, '9 三個頁面沒有程式錯誤 ' + ipErr.join(' | '));

  await b.close();
  console.log(results.join('\n')); console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(2); });
