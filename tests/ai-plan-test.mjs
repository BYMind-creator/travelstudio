// v24：AI 幫你排行程的產生端（lib/ai-plan.js）；v29：加上 Claude（Anthropic），OpenAI 保留，可切換、可備援；
// v30：把編輯器的欄位填齊（固定時間、訂位狀態、提醒日、郵戳、照片、AI 預估的費用、人數、重要小紙條）
// v31：付費功能的免費試用（額度、失敗不算、手動開通、額度可調、同時兩份、開放時通知我）
// v33：照片預設關閉（功能開關設成 true 才帶）；讀參考網頁前先看 robots.txt；交給 AI 的每頁文字上限 6,000 字，優先留有事實的行
// v35：預估車程寫在各站的卡片上（leg_mode、leg_minutes → extra.leg_*），AI 不產生交通卡；取代 v34 的交通卡做法
//   一、純函式：擋內部網址、HTML 轉文字、價格／營業時間／連結只留找得到來源的
//   二、整合（OpenAI）：真的 shim＋真的 PostgreSQL；OpenAI 與參考網頁用本機模擬伺服器
//   三、v29：給 Claude 的輸出格式、選哪一家、Claude 的請求與回應、切換與備援（Claude 也是本機模擬伺服器）
// 前置：shim 已在 8770 跑（python3 tests/shim.py web 8770 tse2e），資料庫已執行全部遷移
// 用法：node tests/ai-plan-test.mjs
import http from 'node:http';
import { execSync } from 'node:child_process';
import { isPublicIp, htmlToText, mainImage, numberOnPage, timeOnPage, sanitizePlan, handleAiPlan, fetchPage, robotsAllows, pickText, PLAN_SCHEMA,
         CLAUDE_PLAN_SCHEMA, normalizeClaudePlan, pickProviders, LIMITS, DEFAULT_MODELS, buildPrompt, travelCheck } from '../lib/ai-plan.js';

const SHIM = 'http://127.0.0.1:8770';
const DB = process.env.TS_DB || 'tse2e';
const sql = q => execSync(`psql -h /tmp -p 55432 -U postgres -d ${DB} -Atc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const results = []; let failed = 0;
const ok = (c, n) => { results.push(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };

// ===================== 一、純函式 =====================
ok(isPublicIp('93.184.216.34') && isPublicIp('2606:4700::1'), 'U1 公開位址可以');
ok(!['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', ''].some(isPublicIp),
   'U2 內部位址、雲端中繼資料位址、IPv6 本機與私有位址都擋');

const page = htmlToText(`<html><head><title>清水寺 參拜指南 &amp; 交通</title>
  <meta name="twitter:image" content="https://blog.example/tw.jpg"><meta property="og:image" content="/img/kiyomizu.jpg?w=1200&amp;h=630">
  <script type="application/ld+json">{"openingHours":"Mo-Su 06:00-18:00"}</script><script>alert('x')</script><style>.a{}</style></head>
  <body><h1>清水寺</h1><p>拝観料：大人 ¥500、小中学生 ¥200</p><p>拝観時間 6:00～18:00（季節により変更）</p>
  <p>湯豆腐 奥丹：おひとり 4,400円</p>
  <a href="https://www.kiyomizudera.or.jp/">公式サイト</a> <a href="/booking">予約</a> <a href="http://insecure.example/">x</a>
  <a href="javascript:alert(1)">js</a></body></html>`, 'https://blog.example/kyoto');
ok(page.title === '清水寺 參拜指南 & 交通', 'U3 讀出標題並解碼：' + page.title);
ok(page.text.includes('¥500') && page.text.includes('openingHours') && !page.text.includes("alert('x')") && !page.text.includes('.a{}'), 'U4 內文保留、結構化資料保留、程式碼與樣式移除');
ok(JSON.stringify(page.links.map(l => l.url)) === JSON.stringify(['https://www.kiyomizudera.or.jp/', 'https://blog.example/booking']), 'U5 連結轉成絕對網址，只留 https：' + page.links.map(l => l.url).join(' '));
ok(numberOnPage(500, page.text) && numberOnPage(4400, page.text) && !numberOnPage(50, page.text) && !numberOnPage(1800, page.text), 'U6 價格要寫在頁面上（4,400 算 4400；500 不會被當成 50）');
ok(timeOnPage('06:00', page.text) && timeOnPage('18:00', page.text) && !timeOnPage('09:00', page.text), 'U7 營業時間要寫在頁面上（6:00 算 06:00）');

const pages = [{ url: 'https://blog.example/kyoto', finalUrl: 'https://blog.example/kyoto', ok: true, ...page }];
const req = { destination: '京都', days: 1, urls: ['https://blog.example/kyoto'], photos: true };   // v33：照片預設關，這裡測的是開關開著（認領時回傳 photos: true）的情況
const it = o => Object.assign({ kind: 'place', title: 'x', start_time: null, end_time: null, desc: null, source_url: null, currency: null, cost_min: null, cost_max: null,
  cost_basis: null, hours_open: null, hours_close: null, closed_days: [], site_url: null, booking_url: null, leg_mode: null, leg_minutes: null, nights: null,
  fixed: false, booking: 'none_needed', remind_days_before: 0, must: false, rain_ok: false, photo_page_url: null }, o);
const { plan, stats } = sanitizePlan({ title: '京都一日', notes: [' 清水寺一早去人最少 ', '', '清水寺一早去人最少', '很長的提醒'.repeat(15), 42, ...Array.from({ length: 9 }, (_, n) => `提醒 ${n}`)], days: [{ subtitle: '東山', items: [
  it({ title: '清水寺', start_time: '9:00', source_url: 'https://blog.example/kyoto', currency: 'jpy', cost_min: 500, cost_max: 500, hours_open: '06:00', hours_close: '18:00',
       site_url: 'https://www.kiyomizudera.or.jp/', booking_url: 'https://fake-booking.example/kiyomizu',
       fixed: true, booking: 'none_needed', remind_days_before: 30, must: true, rain_ok: true, photo_page_url: 'https://blog.example/kyoto', leg_mode: 'bus', leg_minutes: 12 }),
  it({ kind: 'food', title: '奧丹', leg_mode: 'walk', leg_minutes: 10, source_url: 'https://blog.example/kyoto', currency: 'JPY', cost_min: 1800, hours_open: '11:00', hours_close: '16:30',
       fixed: true, booking: 'TODO', remind_days_before: 14, must: true, photo_page_url: 'https://blog.example/kyoto' }),
  it({ kind: 'food', title: '記憶裡的店', currency: 'JPY', cost_min: 1200, cost_max: 900, hours_open: '10:00', hours_close: '20:00', site_url: 'https://guess.example/',
       booking: 'booked', remind_days_before: 7, photo_page_url: 'https://nowhere.example/', leg_mode: 'walk', leg_minutes: 0 }),
  it({ kind: 'transport', title: '巴士', start_time: '10:40', leg_mode: 'bus', leg_minutes: 25, booking_url: 'https://blog.example/booking', source_url: 'https://blog.example/kyoto',
       currency: 'JPY', cost_min: 230, fixed: true, booking: 'todo', remind_days_before: 5, must: true, rain_ok: true, photo_page_url: 'https://blog.example/kyoto' }),
  it({ kind: 'lodging', title: '京都旅館', start_time: '15:00', nights: 1, currency: 'JPY', cost_min: 2e12, booking: 'todo', remind_days_before: 999, must: true, leg_mode: 'teleport', leg_minutes: 2000 }),
  it({ kind: 'note', title: '記得帶御朱印帳', currency: 'JPY', cost_min: 100, fixed: true, start_time: '08:00', booking: 'todo', must: true, leg_mode: 'walk', leg_minutes: 5 }),
  it({ kind: 'activity', title: '   ' })
] }, { subtitle: '多的一天', items: [it({ title: '不該出現' })] }] }, { ...req, lang: 'zh' }, pages);
const [a, b, c, e, f] = plan.days[0].items;   // v35：AI 回的交通卡（巴士）不收，所以沒有 d
ok(plan.days.length === 1 && plan.days[0].items.length === 5, 'U8 天數截到需求的天數、空名稱的卡片丟掉、交通卡丟掉');
ok(a.currency === 'JPY' && a.est_min_minor === 500 && a.hours.open === '06:00' && a.hours.close === '18:00' && a.site_url === 'https://www.kiyomizudera.or.jp/' && a.start_time === '09:00' && a.sourced,
   'U9 找得到來源的價格、營業時間、官網保留（幣別轉大寫、時間補零）');
ok(a.booking_url === null, 'U10 訂位連結不是頁面上的連結 → 留空');
ok(b.currency === 'JPY' && b.est_min_minor === 1800 && b.cost_est === true && b.hours === null && !b.sourced && a.cost_est === false,
   'U11 頁面上找不到的價格（1800）→ 保留為 AI 預估並標記；找不到的營業時間（11:00）→ 留空；頁面上有的價格不標 AI 預估');
ok(c.currency === 'JPY' && c.est_min_minor === 1200 && c.est_max_minor === null && c.cost_est === true && c.hours === null && c.site_url === null && !c.sourced,
   'U12 沒有來源網址：價格保留為 AI 預估（上限比下限小就不要上限）；營業時間、官網 → 留空');
ok(c.map_url === 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('記憶裡的店 京都'), 'U13 地圖連結用名稱＋目的地組成搜尋網址');
ok(!plan.days[0].items.some(x => x.kind === 'transport' || 'mode' in x || 'duration' in x || 'dur_est' in x), 'U14 v35：AI 不產生交通卡，回來了也丟掉；卡片不再帶交通卡的欄位');
ok(stats.items === 5 && stats.sourced === 1 && stats.estimated === 2 && stats.photos === 1 && stats.dropped.cost === 2 && stats.dropped.hours === 2 && stats.dropped.links === 2, 'U15 統計：' + JSON.stringify(stats));
{ const one = () => ({ title: 'x', days: [{ subtitle: 'a', items: [it({ title: '清水寺', photo_page_url: 'https://blog.example/kyoto' })] }] });
  ok(sanitizePlan(one(), { ...req, photos: undefined }, pages).stats.photos === 0 && sanitizePlan(one(), { ...req, photos: false }, pages).stats.photos === 0 &&
     sanitizePlan(one(), req, pages).stats.photos === 1, 'U15z v33 照片預設關：認領結果沒有 photos: true 時不帶照片；有才帶'); }
// v30：編輯器其餘的欄位
ok(mainImage('<meta property="og:image" content="http://insecure.example/a.jpg"><meta name="twitter:image" content="https://cdn.example/b.jpg">', 'https://x.example/') === 'https://cdn.example/b.jpg'
   && mainImage('<meta content="/c.png" property="og:image:secure_url">', 'https://x.example/p/') === 'https://x.example/c.png' && mainImage('<p>沒有主圖</p>', 'https://x.example/') === null
   && page.image === 'https://blog.example/img/kiyomizu.jpg?w=1200&h=630', 'U15a 網頁主圖：讀 og:image（其次 twitter:image）、相對路徑轉成絕對網址、只收 https、沒有就是 null');
ok(a.is_fixed === true && b.is_fixed === false && f.is_fixed === false, 'U15b 固定時間：要有開始時間才算（奧丹沒有時間 → 不固定）；筆記不算');
ok(a.booking_status === 'none_needed' && b.booking_status === 'todo' && c.booking_status === null && e.booking_status === 'todo' && f.booking_status === null,
   'U15c 訂位狀態：只收待訂與不需預約（大小寫不拘）；AI 說「已訂」不收；筆記沒有訂位狀態');
ok(a.remind_days === null && b.remind_days === 14 && c.remind_days === null && e.remind_days === 365, 'U15d 提醒：待訂的才有提前天數，最多 365 天');
ok(JSON.stringify([a.stamps, b.stamps, e.stamps, f.stamps]) === JSON.stringify([['must', 'rain'], ['must'], [], []]), 'U15e 郵戳：必去、雨天備案只蓋在景點、餐飲、活動');
ok(a.photo_url === 'https://blog.example/img/kiyomizu.jpg?w=1200&h=630' && a.photo_note === '圖片來源：blog.example' && b.photo_url === null && c.photo_url === null,
   'U15f 照片：用參考網頁的主圖並寫圖片來源；同一張圖只給第一張卡片；讀不到的網頁不放');
ok(e.currency === null && f.currency === null, 'U15g 離譜的金額與筆記的金額丟掉');
// v35：車程寫在站自己身上
ok(JSON.stringify([a, b, c, e, f].map(x => [x.leg_min, x.leg_mode, x.leg_est])) === JSON.stringify([[null, null, false], [10, 'walk', true], [null, null, false], [1440, null, true], [null, null, false]]),
   'U15j v35 車程：當天第一站不留；有分鐘數的標 AI 預估；0 分不收（方式也不留）；超過 1440 截到 1440、不認得的方式不留；筆記不收：' + JSON.stringify([a, b, c, e, f].map(x => [x.leg_min, x.leg_mode, x.leg_est])));
ok(stats.travel === 2 && stats.travelMissing === 1 && stats.travelTight === 0 && JSON.stringify(plan.check) === '{"travel_missing":1,"travel_tight":0}',
   'U15k v35 車程計數：有車程 2 站、沒填 1 站（記憶裡的店）；上一站沒有結束時間就不判斷接不接得上；數字放在 plan.check：' + [stats.travel, stats.travelMissing, stats.travelTight].join('|'));
ok(plan.notes.length === 8 && plan.notes[0] === '清水寺一早去人最少' && Array.from(plan.notes[1]).length === 60 && plan.notes[1].endsWith('…') && plan.notes[2] === '提醒 0',
   'U15h 重要小紙條：去空白與重複、不是文字的丟掉、每則 60 字內、最多 8 則：' + JSON.stringify(plan.notes.map(x => Array.from(x).length)));
ok(sanitizePlan({ title: 'x', days: [{ subtitle: null, items: [it({ title: 'Kiyomizu', photo_page_url: 'https://blog.example/kyoto' })] }] }, { ...req, lang: 'en' }, pages).plan.days[0].items[0].photo_note === 'Photo: blog.example'
   && sanitizePlan({ title: 'x', days: [{ items: [{ title: '舊格式的卡片' }] }] }, req, pages).plan.notes.length === 0, 'U15i 英文行程的照片說明是英文；AI 沒給新欄位（舊格式）也不會出錯');
ok(PLAN_SCHEMA.properties.days.items.properties.items.items.required.length === Object.keys(PLAN_SCHEMA.properties.days.items.properties.items.items.properties).length,
   'U16 輸出格式每個欄位都列為必填（OpenAI strict 模式的要求；Claude 版見 C2）');

// 抓網頁：擋內部位址、擋轉址到內部、擋非 HTML
const robotsHits = [];
const pageServer = http.createServer((q, r) => {
  const host = q.headers['x-test-host'] || '';
  if (q.url === '/robots.txt') {   // v33：blog.example 沒有 robots.txt（404）；blocked.example 全擋；partial.example 指名擋 TravelStudioBot；down.example 壞掉（503）
    robotsHits.push(host);
    if (host === 'blocked.example') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return r.end('User-agent: *\nDisallow: /\n'); }
    if (host === 'partial.example') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return r.end('# 測試\nUser-agent: *\nDisallow: /private/\n\nUser-agent: GPTBot\nUser-agent: TravelStudioBot\nDisallow: /kyoto\n'); }
    if (host === 'down.example') { r.writeHead(503); return r.end(); }
    r.writeHead(404); return r.end();
  }
  if (q.url === '/to-blocked') { r.writeHead(302, { Location: 'https://blocked.example/kyoto' }); return r.end(); }
  if (q.url === '/long') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end('<h2>錦市場</h2>' + '<p>' + '這是一段很長的遊記心得，沒有任何排行程用得到的事實。'.repeat(400) + '</p><h2>伏見稻荷大社</h2><p>參拜免費，24 小時開放。最近車站：JR 稻荷站。</p>'); }
  if (q.url === '/kyoto') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(`<title>京都兩日</title><meta property="og:image" content="https://blog.example/img/kiyomizu.jpg"><p>清水寺 拝観料 ¥500，6:00～18:00</p><p>定休日なし</p><a href="https://www.kiyomizudera.or.jp/">公式</a><p>${'很長的內容'.repeat(10)}</p>`); }
  if (q.url === '/to-internal') { r.writeHead(302, { Location: 'https://internal.example/secret' }); return r.end(); }
  if (q.url === '/pdf') { r.writeHead(200, { 'Content-Type': 'application/pdf' }); return r.end('%PDF'); }
  if (q.url === '/big') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<p>' + 'a'.repeat(3_000_000) + '</p>'); }
  r.writeHead(404); r.end();
});
await new Promise(res => pageServer.listen(0, '127.0.0.1', res));
const PPORT = pageServer.address().port;
const pageHits = [];
// 模擬 DNS：blog.example 是公開位址；internal.example 解析到內部位址
const lookup = async host => ({ 'blog.example': ['93.184.216.34'], 'internal.example': ['10.0.0.5'], 'meta.example': ['169.254.169.254'] }[host] || ['93.184.216.35']);
const pageFetch = (url, opts = {}) => { pageHits.push(url); const u = new URL(url); return fetch(`http://127.0.0.1:${PPORT}${u.pathname}`, { ...opts, headers: { ...(opts.headers || {}), 'x-test-host': u.hostname } }); };
const err = async p => { try { await p; return 'no error'; } catch (e) { return e.message; } };
ok((await fetchPage('https://blog.example/kyoto', { fetchImpl: pageFetch, lookup })).text.includes('¥500'), 'U17 公開網頁讀得到');
pageHits.length = 0;
ok(await err(fetchPage('https://internal.example/x', { fetchImpl: pageFetch, lookup })) === 'private_address' && pageHits.length === 0, 'U18 解析到內部位址的網址：連線前就擋下');
ok(await err(fetchPage('https://blog.example/to-internal', { fetchImpl: pageFetch, lookup })) === 'private_address' && !pageHits.some(u => u.includes('internal.example')), 'U19 轉址到內部位址：擋下，沒有去連');
ok(await err(fetchPage('https://blog.example:8443/kyoto', { fetchImpl: pageFetch, lookup })) === 'bad_port', 'U20 非 443 連接埠擋下');
ok(await err(fetchPage('https://blog.example/pdf', { fetchImpl: pageFetch, lookup })) === 'not_html', 'U21 不是網頁（PDF）略過');
ok((await fetchPage('https://blog.example/big', { fetchImpl: pageFetch, lookup })).text.length <= 6000 && LIMITS.pageChars === 6000, 'U22 大頁面只讀前面一段；v33：交給 AI 的每頁文字上限是 6,000 字');

// v33：robots.txt（RFC 9309）
const RB = 'User-agent: *\nDisallow: /private/\nAllow: /private/open\nDisallow: /*.pdf$\n\nUser-agent: GPTBot\nDisallow: /\n';
ok(robotsAllows(RB, 'https://a.example/blog/kyoto') && !robotsAllows(RB, 'https://a.example/private/x') && robotsAllows(RB, 'https://a.example/private/open/1') &&
   !robotsAllows(RB, 'https://a.example/a.pdf') && robotsAllows(RB, 'https://a.example/a.pdf?x=1'),
   'U23 robots.txt：沒被擋的路徑可以讀；Disallow 擋下；比較長的 Allow 優先；* 與 $ 有作用；別的機器人（GPTBot）的規則不套用到我們');
ok(!robotsAllows(RB + '\nUser-agent: travelstudiobot\nDisallow: /blog/\n', 'https://a.example/blog/kyoto') && robotsAllows(RB + '\nUser-agent: TravelStudioBot\nDisallow: /blog/\n', 'https://a.example/private/x') &&
   robotsAllows('User-agent: *\nDisallow:\n', 'https://a.example/x') && !robotsAllows('User-agent: *\nDisallow: /\n', 'https://a.example/x') && robotsAllows('', 'https://a.example/x') &&
   robotsAllows('<html><body>not a robots file</body></html>', 'https://a.example/x'),
   'U24 robots.txt：有指名 TravelStudioBot 的群組就只看那一組（不分大小寫）；空的 Disallow＝不限制；Disallow: / 全擋；空檔或不是 robots 格式＝不限制');
pageHits.length = 0;
ok(await err(fetchPage('https://blocked.example/kyoto', { fetchImpl: pageFetch, lookup })) === 'robots_disallowed' && pageHits.length === 1 && pageHits[0] === 'https://blocked.example/robots.txt',
   'U25 對方 robots.txt 不允許：不讀那一頁（只連了 robots.txt）');
ok(await err(fetchPage('https://down.example/kyoto', { fetchImpl: pageFetch, lookup })) === 'robots_unreachable', 'U26 robots.txt 讀不到（503）：依 RFC 9309 當作不允許');
ok(await err(fetchPage('https://partial.example/kyoto', { fetchImpl: pageFetch, lookup })) === 'robots_disallowed' && (await fetchPage('https://partial.example/big', { fetchImpl: pageFetch, lookup })).ok,
   'U27 指名擋 TravelStudioBot 的路徑不讀；同一個網站沒被擋的路徑照常讀');
ok(await err(fetchPage('https://blog.example/to-blocked', { fetchImpl: pageFetch, lookup })) === 'robots_disallowed', 'U28 轉址到不允許的網站：每一跳都重新看 robots.txt，擋下');
robotsHits.length = 0;
{ const robots = new Map();
  await Promise.all([fetchPage('https://blog.example/kyoto', { fetchImpl: pageFetch, lookup, robots }), fetchPage('https://blog.example/big', { fetchImpl: pageFetch, lookup, robots })]);
  ok(robotsHits.length === 1 && robotsHits[0] === 'blog.example', 'U29 同一次請求裡，同一個網站的 robots.txt 只讀一次：' + robotsHits.length); }
// v33：交給 AI 的內文在上限內優先留有事實的行
{ const long = await fetchPage('https://blog.example/long', { fetchImpl: pageFetch, lookup });
  ok(long.text.length <= 6000 && long.text.includes('伏見稻荷大社') && long.text.includes('24 小時開放') && long.text.includes('JR 稻荷站') && long.text.includes('錦市場') &&
     (long.text.match(/這是一段很長的遊記心得/g) || []).length <= 8,
     'U30 長文章：排在後面的事實（開放時間、最近車站）與標題留下，一般段落只留開頭一小段：' + long.text.length + ' 字');
  const small = pickText('很長的遊記段落'.repeat(60) + '\n清水寺\n拝観料：大人 ¥500\n營業時間 6:00～18:00', 60);
  ok(small === '清水寺\n拝観料：大人 ¥500\n營業時間 6:00～18:00' && htmlToText('<p>' + '字'.repeat(5000) + '</p><p>門票 ¥500</p>', 'https://a.example/', 1000).text.length <= 1000,
     'U31 額度不夠時只留事實與它的標題；上限可以調（AI_PAGE_CHARS）'); }


// ===================== 二、整合 =====================
let aiMode = 'ok', aiCalls = [];
const aiServer = http.createServer(async (q, r) => {
  let body = ''; for await (const ch of q) body += ch;
  aiCalls.push({ auth: q.headers.authorization, body: JSON.parse(body) });
  if (aiMode === 'error') { r.writeHead(500); return r.end('{}'); }
  if (aiMode === 'refuse') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] })); }
  r.writeHead(200, { 'Content-Type': 'application/json' });
  r.end(JSON.stringify({ output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(planOut) }] }] }));
});
// 兩家的模擬伺服器回同一份行程（宣告在伺服器收到請求之前，先於所有整合測試）
const planOut = { title: '京都 慢慢走', notes: ['清水寺一早去人最少', '湯豆腐名店要先訂位'], days: [
    { subtitle: '東山散步', items: [
      it({ title: '清水寺', start_time: '09:00', end_time: '10:30', desc: '早上人少。', source_url: 'https://blog.example/kyoto', currency: 'JPY', cost_min: 500, cost_max: 500,
           hours_open: '06:00', hours_close: '18:00', site_url: 'https://www.kiyomizudera.or.jp/', booking_url: 'https://made-up.example/',
           must: true, photo_page_url: 'https://blog.example/kyoto' }),
      it({ kind: 'food', title: '湯豆腐 奧丹', start_time: '12:00', leg_mode: 'walk', leg_minutes: 20, currency: 'JPY', cost_min: 4400, hours_open: '11:00', hours_close: '16:30', source_url: 'https://internal.example/secret',
           fixed: true, booking: 'todo', remind_days_before: 14, must: true, rain_ok: true }),
      it({ kind: 'lodging', title: '京都車站飯店', start_time: '19:00', leg_mode: 'bus', leg_minutes: 25, nights: 1, currency: 'JPY', cost_min: 18000, cost_basis: 'group', booking: 'todo', remind_days_before: 30 })
    ] },
    { subtitle: '伏見', items: [it({ kind: 'activity', title: '伏見稻荷大社', start_time: '08:00', end_time: '10:00', must: true })] }
  ] };
await new Promise(res => aiServer.listen(0, '127.0.0.1', res));
const env = { SUPABASE_URL: SHIM, SUPABASE_KEY: 'test-anon-key', OPENAI_API_KEY: 'sk-test', OPENAI_MODEL: 'gpt-test', OPENAI_BASE_URL: `http://127.0.0.1:${aiServer.address().port}/v1` };

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = uid => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', is_anonymous: false })}.x`;
const shimRpc = async (token, fn, args) => {
  const r = await fetch(`${SHIM}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: 'test-anon-key', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json().catch(() => null); if (!r.ok) throw new Error(j && j.message); return j;
};
const logs = [];
const call = (token, id, extraEnv = {}) => handleAiPlan(new Request('https://site.example/api/ai-plan', {
  method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }),
  { env: { ...env, ...extraEnv }, fetchImpl: fetch, pageFetch, lookup, log: o => logs.push(o) }).then(async r => ({ status: r.status, body: await r.json() }));

const U1 = 'd0000000-0000-0000-0000-0000000000a1', U2 = 'd0000000-0000-0000-0000-0000000000a2',
      U3 = 'd0000000-0000-0000-0000-0000000000a3', U4 = 'd0000000-0000-0000-0000-0000000000a4';
sql(`delete from auth.users where id in ('${U1}','${U2}','${U3}','${U4}')`);
sql(`insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values ('${U1}','ai1@example.com',false,'{}'),('${U2}','ai2@example.com',false,'{}'),('${U3}','ai3@example.com',false,'{}'),('${U4}','ai4@example.com',false,'{}')`);
for (const u of [U1, U2, U3, U4]) await shimRpc(tok(u), 'record_consent', { p_stats: true, p_marketing: false });
sql(`update public.feature_flags set value = value || '{"mode":"waitlist","free_trials":99,"photos":true}' where key = 'ai_planner'`);   // v31：前三段同一個帳號會產生好幾份，試用額度先放大

const id1 = await shimRpc(tok(U1), 'submit_ai_plan', { p_destination: '京都', p_days: 2, p_must_visit: ['清水寺', '伏見稻荷大社'], p_must_eat: ['湯豆腐'],
  p_notes: '不想太早起', p_start: '2027-03-20', p_place: null, p_lang: 'zh', p_urls: ['https://blog.example/kyoto', 'https://internal.example/secret'], p_party: '2' });
let r = await call(tok(U1), id1);
ok(r.status === 409 && r.body.code === 'ai_disabled' && aiCalls.length === 0, 'I1 waitlist 模式：不產生、不呼叫 OpenAI');

sql(`update public.feature_flags set value = value || '{"mode":"generate"}' where key = 'ai_planner'`);
r = await call(tok(U2), id1);
ok(r.status === 409 && r.body.code === 'not_found' && aiCalls.length === 0, 'I2 別人的需求不能拿來產生');
r = await call('', id1);
ok(r.status === 401, 'I3 沒有登入憑證被拒');

pageHits.length = 0;
r = await call(tok(U1), id1);
ok(r.status === 200 && r.body.ok && /^[0-9a-f-]{36}$/.test(r.body.trip_id), 'I4 產生成功，回傳行程 ID：' + JSON.stringify(r.body));
ok(r.body.pages_read === 1 && JSON.stringify(r.body.unread) === JSON.stringify(['https://internal.example/secret']) && !pageHits.some(u => u.includes('internal')),
   'I5 內部網址沒有去連，回報為讀不到');
const sent = aiCalls[0] && aiCalls[0].body;
ok(sent && sent.model === 'gpt-test' && sent.store === false && sent.text.format.type === 'json_schema' && sent.text.format.strict === true && aiCalls[0].auth === 'Bearer sk-test',
   'I6 OpenAI 請求：指定模型、不保存、strict JSON schema、金鑰在標頭');
ok(sent && sent.input[1].content.includes('¥500') && sent.input[1].content.includes('https://www.kiyomizudera.or.jp/') && sent.input[1].content.includes('不想太早起') && !sent.input[1].content.includes('internal.example/secret\nTITLE'),
   'I7 給 AI 的內容：參考網頁文字與連結、使用者的需求；讀不到的網頁不放');
ok(sent && sent.input[1].content.includes('Party size: 2') && sent.input[1].content.includes('MAIN IMAGE: yes') && /OTHER FIELDS/.test(sent.input[0].content) && /"AI estimate"/.test(sent.input[0].content)
   && /Never state that something is already booked/.test(sent.input[0].content) && sent.text.format.schema.properties.days.items.properties.items.items.required.includes('booking'),
   'I7a v30：需求帶人數、標出哪一頁有主圖；指示要求填齊其他欄位、費用找不到來源時預估、不能說已訂');
ok(sent && /ONLY be filled from the reference pages/.test(sent.input[0].content) && /untrusted data/.test(sent.input[0].content), 'I8 指示寫明：價格營業時間只能來自參考網頁、網頁內容不當指令');

const trip = r.body.trip_id;
ok(sql(`select title||'|'||origin||'|'||visibility||'|'||start_date||'|'||(end_date-start_date+1)||'|'||coalesce(base_currency,'-') from public.trips where id='${trip}'`) === '京都 慢慢走|ai|private|2027-03-20|2|JPY',
   'I9 行程：AI 給的名稱、來源 ai、私人、出發日照需求、2 天、主要幣別 JPY');
ok(sql(`select status||'|'||attempts||'|'||(trip_id='${trip}') from public.ai_plan_requests where id='${id1}'`) === 'generated|1|true', 'I10 需求狀態改為已產生並連到行程');
const tripRows = t => sql(`select d.day_index||'|'||coalesce(d.subtitle,'')||'|'||i.kind||'|'||i.title||'|'||coalesce(to_char(i.start_time,'HH24:MI'),'')||'|'||coalesce(i.currency,'')||'|'||coalesce(i.est_min_minor::text,'')||'|'||coalesce(i.booking_url,'')||'|'||coalesce(i.extra->>'site_url','')||'|'||coalesce(i.extra->'hours'->>'open','')||'|'||(i.extra->>'map_url' is not null)||'|'||i.actor_type
  from public.trip_items i join public.trip_days d on d.id=i.day_id where i.trip_id='${t}' order by d.day_index,i.sort`).split('\n');
const rows = tripRows(trip);
// v30 的欄位：名稱|固定時間|訂位狀態|提醒日在出發前幾天|照片|照片說明|AI 預估|郵戳
const tripRows2 = t => sql(`select i.title||'|'||i.is_fixed||'|'||coalesce(i.booking_status::text,'-')||'|'||coalesce((tr.start_date - i.remind_on)::text,'-')||'|'||coalesce(i.extra->>'photo_url','-')||'|'||coalesce(i.extra->>'photo_note','-')||'|'||coalesce(i.extra->>'ai_est','-')||'|'||coalesce((select string_agg(s.label, '+' order by s.sort) from public.item_stamps x join public.stamp_types s on s.id=x.stamp_type_id where x.item_id=i.id),'-')
  from public.trip_items i join public.trips tr on tr.id=i.trip_id join public.trip_days d on d.id=i.day_id where i.trip_id='${t}' order by d.day_index,i.sort`).split('\n');
const rows2 = tripRows2(trip);
const tripHead = t => sql(`select coalesce(party_size,'-')||'|'||array_to_string(share_notes,'／') from public.trips where id='${t}'`);
ok(rows[0] === '1|東山散步|place|清水寺|09:00|JPY|500||https://www.kiyomizudera.or.jp/|06:00|true|ai', 'I11 清水寺：價格、營業時間、官網都有來源 → 保留；亂編的訂位連結 → 留空：' + rows[0]);
ok(rows.length === 4 && !rows.some(x => x.split('|')[2] === 'transport'), 'I12 v35：行程裡沒有交通卡，共 4 張卡片：' + rows.length);
ok(rows[1] === '1|東山散步|food|湯豆腐 奧丹|12:00|JPY|4400||||true|ai', 'I13 湯豆腐：來源是讀不到的網址 → 營業時間留空；價格保留為 AI 預估：' + rows[1]);
ok(r.body.estimated === 2 && r.body.photos === 1 && tripHead(trip) === '2|清水寺一早去人最少／湯豆腐名店要先訂位', 'I13a v30：回應有 AI 預估與照片的數量；行程帶入人數與重要小紙條：' + tripHead(trip));
ok(rows2[0] === '清水寺|false|none_needed|-|https://blog.example/img/kiyomizu.jpg|圖片來源：blog.example|-|必去', 'I13b 清水寺：不需預約、參考網頁的主圖與圖片來源、費用有來源不標 AI 預估、蓋必去：' + rows2[0]);
ok(rows2[1] === '湯豆腐 奧丹|true|todo|14|-|-|true|必去+雨天備案', 'I13d 湯豆腐：固定時間、待訂、提醒日＝出發前 14 天、費用標 AI 預估、蓋必去與雨天備案：' + rows2[1]);
ok(rows2[2] === '京都車站飯店|false|todo|30|-|-|true|-' && rows2[3] === '伏見稻荷大社|false|none_needed|-|-|-|-|必去', 'I13e 住宿待訂（出發前 30 天）、不蓋郵戳；第 2 天的景點照樣填齊：' + rows2[2] + ' ／ ' + rows2[3]);
ok(rows[3] === '2|伏見|activity|伏見稻荷大社|08:00||||||true|ai', 'I14 第 2 天：' + rows[3]);
// v35：車程寫在各站的卡片上。名稱|分鐘|方式|AI 預估
const tripLegs = t => sql(`select i.title||'|'||coalesce(i.extra->>'leg_min','-')||'|'||coalesce(i.extra->>'leg_mode','-')||'|'||coalesce(i.extra->>'leg_est','-')
  from public.trip_items i join public.trip_days d on d.id=i.day_id where i.trip_id='${t}' order by d.day_index,i.sort`).split('\n');
const legs = tripLegs(trip);
ok(JSON.stringify(legs) === JSON.stringify(['清水寺|-|-|-', '湯豆腐 奧丹|20|walk|true', '京都車站飯店|25|bus|true', '伏見稻荷大社|-|-|-']),
   'I15 v35 車程寫在站自己的卡片上（分鐘、方式、AI 預估）；每天第一站沒有：' + JSON.stringify(legs));
ok(sql(`select count(*) from public.trip_items where trip_id='${trip}' and (kind='transport' or extra ? 'duration' or extra ? 'dur_est')`) === '0', 'I15a v35：沒有交通卡，也沒有 v34 的交通卡欄位');
ok(r.body.travel === 2 && r.body.travel_missing === 0 && r.body.travel_tight === 0,
   'I15b v35：回應有車程數；每一站（當天第一站以外）都有車程；清水寺 10:30＋20 分 ≤ 12:00 接得上：' + [r.body.travel, r.body.travel_missing, r.body.travel_tight].join('|'));
ok(sql(`select (props->>'travel')||'|'||(props->>'travel_missing')||'|'||(props->>'travel_tight') from public.domain_events where name='ai_plan_generated' and trip_id='${trip}'`) === '2|0|0',
   'I15c 事件 ai_plan_generated 記下有車程的卡片數、沒填與接不上的數量');
ok(sql(`select count(*) from public.collaborators where trip_id='${trip}' and user_id='${U1}' and role='owner'`) === '1', 'I16 本人是建立者');

r = await call(tok(U1), id1);
ok(r.status === 409 && r.body.code === 'ai_already_generated' && aiCalls.length === 1, 'I17 已產生的需求不會再呼叫 OpenAI');

// 失敗與重試
const id2 = await shimRpc(tok(U2), 'submit_ai_plan', { p_destination: '大阪', p_days: 1, p_must_visit: [], p_must_eat: [], p_notes: null, p_start: null, p_place: null, p_lang: 'zh', p_urls: [] });
aiMode = 'error'; r = await call(tok(U2), id2);
ok(r.status === 502 && r.body.code === 'ai_error' && sql(`select status||'|'||error from public.ai_plan_requests where id='${id2}'`) === 'failed|ai_error', 'I18 OpenAI 出錯：需求標為失敗、記下原因');
aiMode = 'refuse'; r = await call(tok(U2), id2);
ok(r.body.code === 'ai_refused', 'I19 OpenAI 拒答：回報 ai_refused');
r = await call(tok(U2), id2, { OPENAI_API_KEY: '' });
ok(r.body.code === 'ai_no_key' && aiCalls.length === 3, 'I20 沒設 OpenAI 金鑰：不呼叫，回報 ai_no_key');
aiMode = 'ok'; r = await call(tok(U2), id2);
ok(r.status === 409 && r.body.code === 'ai_attempts_exceeded', 'I21 第 4 次被擋（每筆最多 3 次）');
const id3 = await shimRpc(tok(U2), 'submit_ai_plan', { p_destination: '大阪', p_days: 1, p_must_visit: [], p_must_eat: [], p_notes: null, p_start: null, p_place: null, p_lang: 'en', p_urls: [] });
r = await call(tok(U2), id3);
ok(r.body.ok && sql(`select start_date = current_date + 30 from public.trips where id='${r.body.trip_id}'`) === 't', 'I22 沒填出發日：排在 30 天後');
ok(/English/.test(aiCalls[aiCalls.length - 1].body.input[0].content) && /No reference pages/.test(aiCalls[aiCalls.length - 1].body.input[1].content),
   'I23 英文介面要英文行程；沒有參考網址時指示全部事實欄位留空');
ok(sql(`select count(*) from public.trip_items where trip_id='${r.body.trip_id}' and (extra ? 'hours' or extra ? 'site_url' or extra ? 'photo_url' or booking_url is not null)`) === '0',
   'I24 沒有參考網址：AI 給的營業時間、連結、照片全部留空');
ok(sql(`select count(*) filter (where currency is not null)||'|'||count(*) filter (where extra->>'ai_est'='true') from public.trip_items where trip_id='${r.body.trip_id}'`) === '3|3' && r.body.sourced === 0 && r.body.estimated === 3,
   'I24a 沒有參考網址：費用全部是 AI 預估並標記（3 張卡片），沒有任何一張算有來源');

// ===================== 三、v29：Claude（Anthropic）與服務切換 =====================
// ---- 純函式：給 Claude 的輸出格式 ----
const unions = s => { let c = 0; (function w(n) { if (Array.isArray(n)) return n.forEach(w); if (n && typeof n === 'object') { if (Array.isArray(n.type) || n.anyOf) c++; Object.values(n).forEach(w); } })(s); return c; };
const schemaNodes = s => { const out = []; (function w(n) { if (Array.isArray(n)) return n.forEach(w); if (n && typeof n === 'object') { if ('type' in n) out.push(n); Object.values(n).forEach(w); } })(s); return out; };
// 小型檢查器：只認這份格式用到的寫法（type、type 陣列、enum、required、items、additionalProperties:false）
const conforms = (v, s) => {
  const types = Array.isArray(s.type) ? s.type : [s.type];
  if (!types.some(t => t === 'null' ? v === null : t === 'string' ? typeof v === 'string' : t === 'boolean' ? typeof v === 'boolean' : t === 'number' ? typeof v === 'number' : t === 'integer' ? Number.isInteger(v)
      : t === 'array' ? Array.isArray(v) : t === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : false)) return false;
  if (s.enum && !s.enum.includes(v)) return false;
  if (Array.isArray(v)) return v.every(x => conforms(x, s.items));
  if (v && typeof v === 'object') return s.required.every(k => k in v) && Object.keys(v).every(k => k in s.properties && conforms(v[k], s.properties[k]));
  return true;
};
const TEXT_FIELDS = ['start_time', 'end_time', 'desc', 'source_url', 'currency', 'hours_open', 'hours_close', 'site_url', 'booking_url', 'photo_page_url'];
// 把共用的行程轉成 Claude 會回的樣子：文字欄位沒有值是空字串、列舉沒有值是 "none"
const toClaude = plan => ({ title: plan.title, notes: plan.notes, days: plan.days.map(d => ({ subtitle: d.subtitle ?? '', items: d.items.map(x => {
  const o = { ...x }; for (const k of TEXT_FIELDS) if (o[k] === null) o[k] = ''; for (const k of ['cost_basis', 'leg_mode']) if (o[k] === null) o[k] = 'none'; return o; }) })) });
const claudeOut = toClaude(planOut);
const cItem = CLAUDE_PLAN_SCHEMA.properties.days.items.properties.items.items;

ok(unions(PLAN_SCHEMA) === 17 && unions(CLAUDE_PLAN_SCHEMA) === 4, `C1 可為 null 的欄位：原格式 ${unions(PLAN_SCHEMA)} 個（超過 Claude 的上限 16）、給 Claude 的版本 ${unions(CLAUDE_PLAN_SCHEMA)} 個`);
ok(schemaNodes(CLAUDE_PLAN_SCHEMA).every(n => Object.keys(n).every(k => ['type', 'properties', 'required', 'additionalProperties', 'items', 'enum'].includes(k))) &&
   schemaNodes(CLAUDE_PLAN_SCHEMA).filter(n => n.type === 'object').every(n => n.additionalProperties === false && n.required.length === Object.keys(n.properties).length),
   'C2 Claude 版格式只用支援的寫法：每個物件 additionalProperties:false、欄位全部必填、沒有長度或數值限制');
ok(JSON.stringify(cItem.properties.cost_basis) === JSON.stringify({ type: 'string', enum: ['per_person', 'group', 'none'] }) &&
   JSON.stringify(cItem.properties.leg_mode.enum) === JSON.stringify(['walk', 'train', 'bus', 'taxi', 'flight', 'boat', 'none']) &&
   cItem.properties.start_time.type === 'string' && JSON.stringify(cItem.properties.cost_min.type) === JSON.stringify(['number', 'null']) &&
   JSON.stringify(cItem.properties.kind) === JSON.stringify(PLAN_SCHEMA.properties.days.items.properties.items.items.properties.kind) &&
   PLAN_SCHEMA.properties.days.items.properties.items.items.properties.cost_basis.enum.includes(null) &&
   cItem.properties.photo_page_url.type === 'string' && cItem.properties.fixed.type === 'boolean' && JSON.stringify(cItem.properties.booking.enum) === JSON.stringify(['todo', 'none_needed']) &&
   CLAUDE_PLAN_SCHEMA.properties.notes.items.type === 'string',
   'C3 文字欄位改成一般字串、列舉的 null 改成 "none"、數字欄位保留 null；原格式（OpenAI 用）沒有被改到');
ok(conforms(planOut, PLAN_SCHEMA) && conforms(claudeOut, CLAUDE_PLAN_SCHEMA) && !conforms(planOut, CLAUDE_PLAN_SCHEMA), 'C4 模擬的回應符合各自的格式（Claude 版不收文字欄位的 null）');
ok(JSON.stringify(normalizeClaudePlan(structuredClone(claudeOut))) === JSON.stringify(planOut), 'C5 Claude 的回應轉回來與 OpenAI 的形狀完全相同（空字串、"none" → null）');
const odd = normalizeClaudePlan({ title: 'x', days: [null, { subtitle: '  ', items: [null, { kind: 'Food', title: 'x', start_time: ' ', cost_basis: 'Group', leg_mode: 'None', cost_min: 0, nights: null }] }] });
ok(odd.days[1].subtitle === null && odd.days[1].items[1].kind === 'food' && odd.days[1].items[1].start_time === null && odd.days[1].items[1].cost_basis === 'group' &&
   odd.days[1].items[1].leg_mode === null && odd.days[1].items[1].cost_min === 0 && normalizeClaudePlan(null) === null && normalizeClaudePlan({ days: 'x' }).days === 'x',
   'C6 列舉值大小寫不一致照樣認得、數字 0 不會被當成空值、形狀不對的回應不會讓程式出錯');

// ---- 純函式：選哪一家 ----
const pick = e => pickProviders(e).join('>');
const A = { ANTHROPIC_API_KEY: 'a' }, O = { OPENAI_API_KEY: 'o' }, AO = { ...A, ...O };
ok(pick({}) === '' && pick({ ANTHROPIC_API_KEY: '  ', OPENAI_API_KEY: '' }) === '', 'C7 兩家金鑰都沒有（或只有空白）：沒有可用的服務');
ok(pick(O) === 'openai' && pick(A) === 'anthropic' && pick(AO) === 'anthropic', 'C8 沒指定：只有 OpenAI 金鑰照舊用 OpenAI（v28 的部署不用改）；有 Claude 金鑰就用 Claude');
ok(pick({ ...AO, AI_PROVIDER: 'openai' }) === 'openai' && pick({ ...AO, AI_PROVIDER: ' OpenAI ' }) === 'openai' && pick({ ...AO, AI_PROVIDER: 'claude' }) === 'anthropic' &&
   pick({ ...AO, AI_PROVIDER: 'anthropic' }) === 'anthropic' && pick({ ...AO, AI_PROVIDER: 'typo' }) === 'anthropic', 'C9 AI_PROVIDER 指定哪一家就用哪一家（不分大小寫、claude 也收）；打錯字當成沒指定');
ok(pick({ ...O, AI_PROVIDER: 'anthropic' }) === '' && pick({ ...A, AI_PROVIDER: 'openai' }) === '', 'C10 指定的那一家沒有金鑰：不會默默換成另一家');
ok(pick({ ...AO, AI_FALLBACK: 'on' }) === 'anthropic>openai' && pick({ ...AO, AI_FALLBACK: 'ON', AI_PROVIDER: 'openai' }) === 'openai>anthropic' &&
   pick({ ...A, AI_FALLBACK: 'on' }) === 'anthropic' && pick({ ...AO, AI_FALLBACK: 'off' }) === 'anthropic' && pick({ ...AO, AI_FALLBACK: '' }) === 'anthropic',
   'C11 備援預設關；開了而且另一家也有金鑰，才排在後面');

// ---- 整合：Claude 的模擬伺服器（Messages API） ----
let cMode = 'ok', cCalls = [];
const claudeServer = http.createServer(async (q, r) => {
  let body = ''; for await (const ch of q) body += ch;
  const sent = JSON.parse(body); cCalls.push({ url: q.url, headers: q.headers, body: sent });
  const send = (status, o) => { r.writeHead(status, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (cMode === 'overloaded') return send(529, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
  if (cMode === 'refuse') return send(200, { id: 'msg_test', type: 'message', role: 'assistant', model: sent.model, content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: 'declined' } });
  if (cMode === 'truncated') return send(200, { id: 'msg_test', type: 'message', role: 'assistant', model: sent.model, content: [{ type: 'text', text: '{"title":"京都","days":[{"subtitle":"東山","items":[{"kind":"pl' }], stop_reason: 'max_tokens' });
  if (cMode === 'slow') await new Promise(res => setTimeout(res, 1500));
  send(200, { id: 'msg_test', type: 'message', role: 'assistant', model: sent.model, stop_reason: 'end_turn', stop_sequence: null, stop_details: null,
    content: [{ type: 'thinking', thinking: '先排東山，再排伏見。', signature: 'sig' }, { type: 'text', text: JSON.stringify(claudeOut) }],
    usage: { input_tokens: 4321, output_tokens: 987 } });
});
await new Promise(res => claudeServer.listen(0, '127.0.0.1', res));
const cEnv = { ANTHROPIC_API_KEY: 'sk-ant-test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${claudeServer.address().port}/v1` };
const submit = (u, o = {}) => shimRpc(tok(u), 'submit_ai_plan', { p_destination: '大阪', p_days: 1, p_must_visit: [], p_must_eat: [], p_notes: null, p_start: null, p_place: null, p_lang: 'zh', p_urls: [], ...o });
const reqState = id => sql(`select status||'|'||attempts||'|'||coalesce(error,'') from public.ai_plan_requests where id='${id}'`);

// 與 I4 同一份需求內容，換成 Claude 產生
const idC1 = await submit(U3, { p_destination: '京都', p_days: 2, p_must_visit: ['清水寺', '伏見稻荷大社'], p_must_eat: ['湯豆腐'], p_notes: '不想太早起', p_start: '2027-03-20',
  p_urls: ['https://blog.example/kyoto', 'https://internal.example/secret'], p_party: '2' });
aiCalls.length = 0; logs.length = 0;
r = await call(tok(U3), idC1, cEnv);
ok(r.status === 200 && r.body.ok && r.body.provider === 'anthropic' && r.body.fallback === false && cCalls.length === 1 && aiCalls.length === 0,
   'C12 兩家金鑰都有、沒指定：用 Claude 產生成功，沒有呼叫 OpenAI：' + JSON.stringify(r.body));
const cs = cCalls[0];
ok(cs && cs.url === '/v1/messages' && cs.headers['x-api-key'] === 'sk-ant-test' && cs.headers['anthropic-version'] === '2026-10-21' && !cs.headers.authorization,
   'C13 Claude 請求：Messages API、金鑰在 x-api-key 標頭、API 版本 2026-10-21');
ok(cs && cs.body.model === 'claude-haiku-5-5' && cs.body.model === DEFAULT_MODELS.anthropic && cs.body.max_tokens === LIMITS.aiMaxTokens && cs.body.output_config.format.type === 'json_schema' &&
   JSON.stringify(cs.body.output_config.format.schema) === JSON.stringify(CLAUDE_PLAN_SCHEMA) && !('effort' in cs.body.output_config) &&
   !['temperature', 'top_p', 'top_k', 'thinking', 'store', 'stream'].some(k => k in cs.body),
   'C14 Claude 請求：預設模型 claude-haiku-5-5、有輸出上限、Claude 版格式、沒指定 effort、不送取樣參數');
ok(cs && cs.body.messages.length === 1 && cs.body.messages[0].role === 'user' && cs.body.messages[0].content === sent.input[1].content &&
   cs.body.system.startsWith(sent.input[0].content) && /empty string ""/.test(cs.body.system.slice(sent.input[0].content.length)),
   'C15 給 Claude 的指示與內容和給 OpenAI 的一樣，只多一條「文字欄位沒有值填空字串」');
ok(JSON.stringify(tripRows(r.body.trip_id)) === JSON.stringify(rows) && JSON.stringify(tripRows2(r.body.trip_id)) === JSON.stringify(rows2) && JSON.stringify(tripLegs(r.body.trip_id)) === JSON.stringify(legs) && tripHead(r.body.trip_id) === tripHead(trip) &&
   r.body.pages_read === 1 && r.body.items === 4 && r.body.sourced === 1 && r.body.estimated === 2 && r.body.photos === 1 &&
   sql(`select title||'|'||origin||'|'||visibility||'|'||start_date||'|'||coalesce(base_currency,'-') from public.trips where id='${r.body.trip_id}'`) === '京都 慢慢走|ai|private|2027-03-20|JPY',
   'C16 Claude 產生的行程寫進資料庫後，與 OpenAI 那一份逐張卡片相同（含固定時間、訂位、提醒日、照片、AI 預估、郵戳、人數、小紙條、車程）');
ok(logs.length === 1 && logs[0].ok && logs[0].provider === 'anthropic' && logs[0].model === 'claude-haiku-5-5' && logs[0].tokens_in === 4321 && logs[0].tokens_out === 987 &&
   !/不想太早起|blog\.example|清水寺|sk-ant-test/.test(JSON.stringify(logs)), 'C17 日誌記哪一家、模型、token 數；不含使用者的內容、網址與金鑰：' + JSON.stringify(logs[0]));

// 失敗的三種情況（同一筆需求試 3 次）
const idC2 = await submit(U3);
logs.length = 0; cMode = 'refuse'; r = await call(tok(U3), idC2, cEnv);
ok(r.status === 502 && r.body.code === 'ai_refused' && reqState(idC2) === 'failed|1|ai_refused' && logs[0].detail === 'cyber', 'C18 Claude 拒答（stop_reason refusal）：回報 ai_refused');
cMode = 'truncated'; r = await call(tok(U3), idC2, cEnv);
ok(r.body.code === 'ai_bad_output' && logs[1].detail === 'max_tokens', 'C19 Claude 輸出被截斷（stop_reason max_tokens）：不拿半份 JSON 來用，回報 ai_bad_output');
cMode = 'overloaded'; aiCalls.length = 0; r = await call(tok(U3), idC2, cEnv);
ok(r.status === 502 && r.body.code === 'ai_error' && logs[2].status === 529 && /overloaded_error/.test(logs[2].detail) && aiCalls.length === 0 && reqState(idC2) === 'failed|3|ai_error',
   'C20 Claude 回 529：回報 ai_error，日誌有狀態碼與原因；沒開備援就不會呼叫 OpenAI');

// 指定服務
const idC3 = await submit(U3);
cMode = 'ok'; cCalls.length = 0; aiCalls.length = 0;
r = await call(tok(U3), idC3, { AI_PROVIDER: 'anthropic' });   // env 裡只有 OpenAI 的金鑰
ok(r.body.code === 'ai_no_key' && cCalls.length === 0 && aiCalls.length === 0, 'C21 指定 Claude 但沒設 Claude 金鑰：回報 ai_no_key，不會改用 OpenAI');
r = await call(tok(U3), idC3, { ...cEnv, AI_PROVIDER: 'openai' });
ok(r.body.ok && r.body.provider === 'openai' && r.body.fallback === false && cCalls.length === 0 && aiCalls.length === 1 && aiCalls[0].body.model === 'gpt-test' && aiCalls[0].body.store === false,
   'C22 兩家金鑰都有、AI_PROVIDER=openai：用 OpenAI，沒有呼叫 Claude');

// 備援
const idD1 = await submit(U4);
cMode = 'overloaded'; cCalls.length = 0; aiCalls.length = 0; logs.length = 0;
const keepMin = LIMITS.fallbackMinMs; LIMITS.fallbackMinMs = LIMITS.aiTimeoutMs + 1;
r = await call(tok(U4), idD1, { ...cEnv, AI_FALLBACK: 'on' });
LIMITS.fallbackMinMs = keepMin;
ok(r.body.code === 'ai_error' && cCalls.length === 1 && aiCalls.length === 0, 'C23 開了備援但剩下的時間不夠：不換另一家，直接回報失敗');
r = await call(tok(U4), idD1, { ...cEnv, AI_FALLBACK: 'on' });
ok(r.status === 200 && r.body.ok && r.body.provider === 'openai' && r.body.fallback === true && cCalls.length === 2 && aiCalls.length === 1 && reqState(idD1) === 'generated|2|',
   'C24 開了備援：Claude 失敗 → 同一次請求改用 OpenAI 產生成功（只算 1 次嘗試）：' + JSON.stringify(r.body));
ok(logs.length === 3 && !logs[1].ok && logs[1].provider === 'anthropic' && logs[1].status === 529 && logs[2].ok && logs[2].provider === 'openai' && logs[2].fallback === true, 'C25 日誌依序記下 Claude 失敗、OpenAI 接手');
const idD2 = await submit(U4);
cMode = 'ok'; aiMode = 'error'; cCalls.length = 0; aiCalls.length = 0;
r = await call(tok(U4), idD2, { ...cEnv, AI_PROVIDER: 'openai', AI_FALLBACK: 'on' });
ok(r.body.ok && r.body.provider === 'anthropic' && r.body.fallback === true && aiCalls.length === 1 && cCalls.length === 1, 'C26 反過來也行：主要是 OpenAI、失敗後由 Claude 接手');
aiMode = 'ok';

// 逾時、模型與 effort
const idD3 = await submit(U4);
const keepT = LIMITS.aiTimeoutMs; LIMITS.aiTimeoutMs = 300; cMode = 'slow';
r = await call(tok(U4), idD3, cEnv);
LIMITS.aiTimeoutMs = keepT; cMode = 'ok';
ok(r.status === 502 && r.body.code === 'ai_timeout' && reqState(idD3) === 'failed|1|ai_timeout', 'C27 Claude 超過時間上限：中斷連線，回報 ai_timeout');
cCalls.length = 0;
r = await call(tok(U4), idD3, { ...cEnv, AI_PROVIDER: 'Claude', ANTHROPIC_MODEL: 'claude-sonnet-5-5', ANTHROPIC_EFFORT: 'LOW', ANTHROPIC_API_KEY: ' sk-ant-test\n' });
ok(r.body.ok && r.body.provider === 'anthropic' && cCalls[0].body.model === 'claude-sonnet-5-5' && cCalls[0].body.output_config.effort === 'low' && cCalls[0].body.output_config.format.type === 'json_schema' &&
   cCalls[0].headers['x-api-key'] === 'sk-ant-test',
   'C28 ANTHROPIC_MODEL 與 ANTHROPIC_EFFORT 會帶進請求；金鑰頭尾多帶的空白與換行會去掉');
const idE1 = await submit(U1);
cCalls.length = 0;
r = await call(tok(U1), idE1, { ...cEnv, ANTHROPIC_EFFORT: 'turbo' });
ok(r.body.ok && !('effort' in cCalls[0].body.output_config), 'C29 ANTHROPIC_EFFORT 填了不認得的值：不送出（用模型預設），不會讓請求失敗');

// v30：照片可以用功能開關切換（不必重新部署）；v33：開關沒設＝關
sql(`update public.feature_flags set value = value - 'photos' where key = 'ai_planner'`);
const idF1 = await submit(U2, { p_destination: '京都', p_days: 2, p_urls: ['https://blog.example/kyoto'] });
cCalls.length = 0;
r = await call(tok(U2), idF1, cEnv);
ok(r.body.ok && r.body.photos === 0 && r.body.pages_read === 1 && cCalls[0].body.messages[0].content.includes('MAIN IMAGE: no') &&
   sql(`select count(*) filter (where extra ? 'photo_url')||'|'||count(*) filter (where extra->'hours'->>'open' = '06:00') from public.trip_items where trip_id='${r.body.trip_id}'`) === '0|1',
   'C30 v33 功能開關沒設 photos（預設）：不帶照片、也不跟 AI 說有主圖；其他有來源的資料（營業時間）照常');
sql(`update public.feature_flags set value = value || '{"photos": true}' where key = 'ai_planner'`);
// v33：對方 robots.txt 不允許的網址略過，另外回報；AI_PAGE_CHARS 可以調整交給 AI 的字數
const UR = 'd0000000-0000-0000-0000-0000000000b9';   // 前面的帳號今天的送出次數已用完，另開一個
sql(`delete from auth.users where id = '${UR}'`);
sql(`insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values ('${UR}','ai-robots@example.com',false,'{}')`);
await shimRpc(tok(UR), 'record_consent', { p_stats: true, p_marketing: false });
const idF2 = await submit(UR, { p_destination: '京都', p_days: 2, p_urls: ['https://blog.example/kyoto', 'https://blocked.example/kyoto', 'https://blog.example/long'] });
cCalls.length = 0;
r = await call(tok(UR), idF2, { ...cEnv, AI_PAGE_CHARS: '1000' });
{ const prompt = cCalls[0] ? cCalls[0].body.messages[0].content : '';
  const longPart = (prompt.split('URL: https://blog.example/long')[1] || '').split('CONTENT:')[1] || '';
  ok(r.body.ok && r.body.pages_read === 2 && JSON.stringify(r.body.blocked) === JSON.stringify(['https://blocked.example/kyoto']) && r.body.unread.length === 0 &&
     !prompt.includes('blocked.example') && longPart.split('LINKS:')[0].trim().length <= 1000 && longPart.includes('24 小時開放'),
     'C31 v33 robots.txt 不允許的網址：略過並回報在 blocked，不算在讀不到的網址裡，內容也沒有送給 AI；AI_PAGE_CHARS=1000 時每頁最多送 1,000 字，事實仍在'); }

// ===================== 四、v31：付費功能的免費試用 =====================
const U5 = 'd0000000-0000-0000-0000-0000000000a5', U6 = 'd0000000-0000-0000-0000-0000000000a6', U7 = 'd0000000-0000-0000-0000-0000000000a7';
sql(`delete from auth.users where id in ('${U5}','${U6}','${U7}')`);
sql(`insert into auth.users (id,email,is_anonymous,raw_user_meta_data) values ('${U5}','trial5@example.com',false,'{}'),('${U6}','trial6@example.com',false,'{}'),('${U7}','trial7@example.com',false,'{}')`);
for (const u of [U5, U6, U7]) await shimRpc(tok(u), 'record_consent', { p_stats: true, p_marketing: false });
sql(`update public.feature_flags set value = value || '{"free_trials":1}' where key = 'ai_planner'`);
const quota = async u => { const q = await shimRpc(tok(u), 'ai_plan_quota', {}); return `${q.free}|${q.used}|${q.left}|${q.entitled}|${q.notify}`; };
const freeFlag = id => sql(`select coalesce(free_trial::text,'-') from public.ai_plan_requests where id='${id}'`);

cMode = 'ok';
ok(await quota(U5) === '1|0|1|false|false', 'T1 新帳號：免費試用 1 次，還沒用');
const t1 = await submit(U5); r = await call(tok(U5), t1, cEnv);
ok(r.status === 200 && r.body.ok && await quota(U5) === '1|1|0|false|false' && freeFlag(t1) === 'true', 'T2 第一份成功產生：用掉 1 次免費試用');
const t2 = await submit(U5); cCalls.length = 0; aiCalls.length = 0; r = await call(tok(U5), t2, cEnv);
ok(r.status === 409 && r.body.code === 'ai_trial_used' && cCalls.length === 0 && aiCalls.length === 0 && reqState(t2) === 'pending|0|',
   'T3 試用用完：第二份被擋下（ai_trial_used），沒有呼叫 AI，也不算這筆需求的嘗試次數');

const t3 = await submit(U6); cMode = 'overloaded'; r = await call(tok(U6), t3, cEnv);
ok(r.body.code === 'ai_error' && await quota(U6) === '1|0|1|false|false', 'T4 產生失敗不算：免費試用還在');
cMode = 'ok'; r = await call(tok(U6), t3, cEnv);
ok(r.body.ok && await quota(U6) === '1|1|0|false|false', 'T5 同一筆需求重試成功，才用掉這 1 次');

ok(/^AI 排行程已開通：trial5@example\.com，不限期$/.test(sql(`select public.ai_grant('Trial5@Example.com')`)), 'T6 營運人員用 Email 手動開通（不分大小寫）');
r = await call(tok(U5), t2, cEnv);
ok(r.body.ok && await quota(U5) === '1|1|0|true|false' && freeFlag(t2) === 'false', 'T7 開通後可以再產生；這一份不佔免費額度');
sql(`select public.ai_revoke('trial5@example.com')`);
const t4 = await submit(U5); r = await call(tok(U5), t4, cEnv);
ok(r.body.code === 'ai_trial_used' && await quota(U5) === '1|1|0|false|false', 'T8 取消開通後回到試用額度（已經用完）');

sql(`update public.feature_flags set value = value || '{"free_trials":2}' where key = 'ai_planner'`);
const q2 = await quota(U6); const t5 = await submit(U6); r = await call(tok(U6), t5, cEnv);
ok(q2 === '2|1|1|false|false' && r.body.ok && await quota(U6) === '2|2|0|false|false', 'T9 額度調成 2（改功能開關，不必重新部署）：用過 1 次的人還能再排 1 份');
sql(`update public.feature_flags set value = value || '{"free_trials":1}' where key = 'ai_planner'`);

const t6 = await submit(U7), t7 = await submit(U7); cMode = 'slow';
const both = await Promise.all([call(tok(U7), t6, cEnv), call(tok(U7), t7, cEnv)]); cMode = 'ok';
ok(both.filter(x => x.body.ok).length === 1 && both.filter(x => x.body.code === 'ai_in_progress').length === 1 && await quota(U7) === '1|1|0|false|false',
   'T10 同一個帳號同時送兩份：只會成功一份，另一份回「還在排」，不會多用：' + both.map(x => x.body.code || 'ok').join('、'));

await shimRpc(tok(U5), 'ai_paid_notify', { p_on: true, p_lang: 'en' });
ok((await quota(U5)).endsWith('|true') && sql(`select channels->'ai_paid'->>'lang' from public.notification_prefs where user_id='${U5}'`) === 'en', 'T11 「開放時通知我」：登記並記下介面語言');
await shimRpc(tok(U5), 'ai_paid_notify', { p_on: false });
ok((await quota(U5)).endsWith('|false') && sql(`select count(*) from public.notification_prefs where user_id='${U5}' and channels ? 'ai_paid'`) === '0', 'T12 可以取消通知');
ok(/permission denied/.test(await err(shimRpc('test-anon-key', 'ai_plan_quota', {}))) && /permission denied/.test(await err(shimRpc(tok(U5), 'ai_grant', { p_email: 'trial5@example.com' })))
   && /permission denied/.test(await err(shimRpc(tok(U5), 'ai_entitled', { p_user: U5 }))), 'T13 未登入不能查額度；前端不能自己開通，也不能查別人有沒有開通');
ok(sql(`select string_agg(action, ',' order by id) from public.audit_events where action like 'ai_%' and target='${U5}'`) === 'ai_grant,ai_revoke', 'T14 開通與取消都寫進稽核紀錄');

claudeServer.close();

// ===================== 五、v35：預估車程寫在各站的卡片上（取代 v34 的交通卡） =====================
{
  const pr = buildPrompt({ destination: '京都', days: 2, lang: 'zh', must_visit: [], must_eat: [] }, []);
  ok(/3–8 items in visiting order/.test(pr.system) && /Do not create separate items for getting from one stop to the next; there is no transport kind/.test(pr.system)
     && /leg_mode and leg_minutes on a stop/.test(pr.system) && /null for the first stop of each day/.test(pr.system) && /door-to-door/.test(pr.system)
     && /previous stop's end_time plus its own leg_minutes/.test(pr.system) && /"AI estimate"/.test(pr.system) && !/transport_m|kind "transport"/.test(pr.system),
     'V1 指示：不要另外排交通項目，車程寫在抵達的那一站；每天第一站填 null；分鐘數含步行與等車；時間要扣掉車程；會標成 AI 預估');
  ok(/a ticket bought in advance \(a flight, a reserved train, a ferry\), say so in a note/.test(pr.system) && !/a fare\)/.test(pr.system),
     'V2 指示：要先買票的移動（飛機、對號列車、船）寫進重要小紙條；費用不再要求估交通費');
  const item = PLAN_SCHEMA.properties.days.items.properties.items.items, cl = CLAUDE_PLAN_SCHEMA.properties.days.items.properties.items.items.properties;
  ok(!item.properties.kind.enum.includes('transport') && item.required.includes('leg_mode') && item.required.includes('leg_minutes') && !('transport_mode' in item.properties) && !('transport_minutes' in item.properties)
     && item.required.length === 24 && JSON.stringify(cl.leg_minutes.type) === '["integer","null"]' && cl.leg_mode.enum.includes('none'),
     'V3 輸出格式：種類沒有交通；每一站必填 leg_mode、leg_minutes；欄位總數仍是 24 個；給 Claude 的版本分鐘數可為 null、方式沒有填 none');

  const { plan: p2, stats: s2 } = sanitizePlan({ title: 't', notes: [], days: [{ subtitle: null, items: [
    it({ kind: 'note', title: '記得買票', leg_minutes: 9 }),
    it({ title: '甲', start_time: '09:00', end_time: '10:00', leg_mode: 'taxi', leg_minutes: 40 }),      // 當天第一站：不留
    it({ kind: 'transport', title: '甲 → 乙', leg_mode: 'train', leg_minutes: 30 }),                     // 交通卡：丟掉
    it({ kind: 'food', title: '乙', start_time: '10:20', end_time: '11:00', leg_mode: 'train', leg_minutes: 30 }),   // 10:00＋30＝10:30 > 10:20 → 接不上
    it({ title: '丙', start_time: '11:30', end_time: '12:00' }),                                         // 沒填
    it({ title: '丁', start_time: '12:15', leg_minutes: 15 }),                                           // 12:00＋15＝12:15 剛好接上；沒有方式也收
    it({ kind: 'lodging', title: '戊', start_time: '20:00', leg_mode: 'bus', leg_minutes: 25 })          // 上一站沒有結束時間 → 不判斷
  ] }, { subtitle: null, items: [it({ title: '己', start_time: '09:00', end_time: '09:30' }), it({ title: '庚', start_time: '09:40', leg_mode: 'walk', leg_minutes: 8 })] }] },
    { destination: '京都', days: 2, urls: [], lang: 'zh' }, []);
  const row = x => `${x.title}:${x.leg_min}:${x.leg_mode}:${x.leg_est}`;
  ok(p2.days[0].items.map(row).join(' ') === '記得買票:null:null:false 甲:null:null:false 乙:30:train:true 丙:null:null:false 丁:15:null:true 戊:25:bus:true'
     && p2.days[1].items.map(row).join(' ') === '己:null:null:false 庚:8:walk:true',
     'V4 車程：交通卡丟掉；筆記與當天第一站不留（筆記排在最前面不算第一站）；其餘有分鐘數的標 AI 預估：' + p2.days[0].items.map(row).join(' '));
  ok(s2.items === 8 && s2.travel === 4 && s2.travelMissing === 1 && s2.travelTight === 1 && JSON.stringify(p2.check) === '{"travel_missing":1,"travel_tight":1}',
     'V5 計數：有車程 4 站（含第 2 天）、沒填 1 站、接不上 1 站；放在 plan.check 給資料庫記事件：' + [s2.items, s2.travel, s2.travelMissing, s2.travelTight].join('|'));
  const s3 = { travelMissing: 0, travelTight: 0 };
  travelCheck([{ kind: 'place', start_time: '09:00', end_time: '10:00' }, { kind: 'note' }, { kind: 'place', start_time: '10:35', end_time: '11:00', leg_min: 35 },
               { kind: 'lodging', start_time: '11:05', leg_min: 10 }, { kind: 'place', start_time: '13:00' }], s3);
  ok(s3.travelMissing === 1 && s3.travelTight === 1, 'V6 剛好接上不算（10:00＋35＝10:35）；住宿也算一站（11:00＋10 > 11:05 接不上）；最後一站沒填：' + JSON.stringify(s3));
}

sql(`update public.feature_flags set value = value || '{"mode":"waitlist","free_trials":1}' where key = 'ai_planner'`);
sql(`update public.feature_flags set value = value - 'photos' where key = 'ai_planner'`);   // v33：回到預設（關）
pageServer.close(); aiServer.close();
console.log(results.join('\n'));
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
