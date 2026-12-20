// Vercel 部署檢查（不需瀏覽器）：sitemap.xml、網站圖示、驗證碼信件範本；vercel.json 的安全標頭與 web/_headers 一致；/t/、/i/ 的 rewrite 存在；
// api/preview.js 產生的預覽卡片與 Cloudflare 版（functions/）相同，只差在 Vercel 版的 og:url 用原本的 /t/<id>、/i/<id>。
// 需要本機模擬 API（shim.py，port 8770）與已寫入模板的測試資料庫；排在 templates-test.js 之後跑。
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..');
const SUPA = 'http://127.0.0.1:8770';
const psql = sql => execSync(`su postgres -c "psql -h /tmp -p 55432 -d tse2e -At -q"`, { input: sql }).toString().trim();
const results = []; let failed = 0;
const ok = (c, n) => { results.push(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };

(async () => {
  // ---------- 1. 安全標頭兩邊一致 ----------
  const blocks = []; let cur = null;
  for (const line of fs.readFileSync(path.join(ROOT, 'web', '_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!line.startsWith(' ')) { cur = { path: line.trim(), headers: {} }; blocks.push(cur); }
    else { const i = line.indexOf(':'); cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  }
  const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const src = p => p === '/*' ? '/((?!t/|i/|api/).*)' : p.endsWith('/*') ? p.slice(0, -2) + '/(.*)' : p;
  const vh = Object.fromEntries((vj.headers || []).map(h => [h.source, Object.fromEntries(h.headers.map(x => [x.key, x.value]))]));
  const mism = blocks.filter(b => JSON.stringify(vh[src(b.path)]) !== JSON.stringify(b.headers)).map(b => b.path);
  ok(blocks.length > 0 && mism.length === 0 && Object.keys(vh).length === blocks.length, '1 vercel.json 的安全標頭與 web/_headers 一致（含 CSP 雜湊）' + (mism.length ? '；不一致：' + mism.join('、') : ''));
  const glob = new RegExp('^' + src('/*') + '$');
  ok(glob.test('/index.html') && glob.test('/trip.html') && !glob.test('/t/abc') && !glob.test('/i/abc') && !glob.test('/api/preview'), '1 全站標頭不套用到 /t/、/i/ 預覽頁（它們自己帶標頭，與 Cloudflare 版相同）');
  ok(vj.outputDirectory === 'web' && (vj.rewrites || []).some(r => r.source === '/t/:id' && r.destination === '/api/preview?kind=read&id=:id')
     && (vj.rewrites || []).some(r => r.source === '/i/:id' && r.destination === '/api/preview?kind=invite&id=:id'), '1 vercel.json：輸出目錄 web、/t/ 與 /i/ 轉到 api/preview');

  // ---------- 2. 預覽卡片：Vercel 版與 Cloudflare 版相同 ----------
  process.env.SUPABASE_URL = SUPA; process.env.SUPABASE_ANON_KEY = 'test-anon-key';
  const vercel = (await import(pathToFileURL(path.join(ROOT, 'api', 'preview.js')).href)).default;
  const cfT = await import(pathToFileURL(path.join(ROOT, 'functions', 't', '[id].js')).href);
  const cfI = await import(pathToFileURL(path.join(ROOT, 'functions', 'i', '[id].js')).href);
  const env = { SUPABASE_URL: SUPA, SUPABASE_ANON_KEY: 'test-anon-key' };
  const ORIGIN = 'https://travel.example';
  const pub = psql(`select t.id from public.trips t join public.trip_templates m on m.trip_id = t.id where m.enabled order by m.sort limit 1`);
  const title = psql(`select title from public.trips where id = '${pub}'`);
  ok(/^[0-9a-f-]{36}$/.test(pub), '2 測試資料庫裡有公開的模板行程可用 ' + pub);
  for (const [kind, letter, cf] of [['read', 't', cfT], ['invite', 'i', cfI]]) {
    const vr = await vercel(new Request(`${ORIGIN}/api/preview?kind=${kind}&id=${pub}`));
    const cr = await cf.onRequest({ request: new Request(`${ORIGIN}/${letter}/${pub}`), env, params: { id: pub } });
    const vb = await vr.text(), cb = await cr.text();
    ok(vr.status === 200 && vb === cb, `2 ${kind}：Vercel 版與 Cloudflare 版的預覽頁內容完全相同`);
    ok(vb.includes(`<meta property="og:url" content="${ORIGIN}/${letter}/${pub}">`) && vb.includes(title), `2 ${kind}：og:url 是 /${letter}/<id>，標題是「${title}」`);
    ok(JSON.stringify([...vr.headers]) === JSON.stringify([...cr.headers]), `2 ${kind}：回應標頭（快取、CSP、noindex）兩版相同`);
  }
  const inv = await (await vercel(new Request(`${ORIGIN}/api/preview?kind=invite&id=${pub}`))).text();
  ok(inv.includes('content="/join.html" data-keep-hash="1"') && inv.includes('<meta name="robots" content="noindex">'), '2 邀請預覽：轉到加入頁並保留 # 後的邀請碼、不讓搜尋引擎收錄');
  const bad = await vercel(new Request(`${ORIGIN}/api/preview?kind=read&id=not-a-uuid`));
  const bb = await bad.text();
  ok(bad.status === 200 && bb.includes('Travel Studio 旅遊手帳') && bb.includes('<meta name="ts-go" content="/">'), '2 行程 ID 不合格式：回通用文案，轉回首頁');
  process.env.SUPABASE_URL = '';
  const noenv = await (await vercel(new Request(`${ORIGIN}/api/preview?kind=read&id=${pub}`))).text();
  ok(noenv.includes('Travel Studio 旅遊手帳'), '2 沒設環境變數時回通用文案，連結照樣打得開');

  // ---------- 3. sitemap.xml ----------
  process.env.SUPABASE_URL = SUPA;
  ok((vj.rewrites || []).some(r => r.source === '/sitemap.xml' && r.destination === '/api/sitemap') && !fs.existsSync(path.join(ROOT, 'web', 'sitemap.xml')), '3 vercel.json 把 /sitemap.xml 轉到 api/sitemap（沒有同名靜態檔擋住）');
  const vs = (await import(pathToFileURL(path.join(ROOT, 'api', 'sitemap.js')).href)).default;
  const cs = await import(pathToFileURL(path.join(ROOT, 'functions', 'sitemap.xml.js')).href);
  const sv = await vs(new Request(`${ORIGIN}/api/sitemap`)), sc = await cs.onRequest({ request: new Request(`${ORIGIN}/sitemap.xml`), env, params: {} });
  const xv = await sv.text(), xc = await sc.text();
  ok(sv.status === 200 && /application\/xml/.test(sv.headers.get('content-type')) && xv === xc, '3 sitemap：Vercel 版與 Cloudflare 版內容相同，Content-Type 是 XML');
  const locs = [...xv.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const need = ['', 'privacy.html', 'privacy-en.html', 'terms.html', 'terms-en.html', 'operator.html', 'operator-en.html', 'contact.html', 'contact-en.html', 'data-processing.html', 'data-processing-en.html'].map(p => `${ORIGIN}/${p}`);
  ok(need.every(u => locs.includes(u)) && need.slice(1).every(u => fs.existsSync(path.join(ROOT, 'web', u.slice(ORIGIN.length + 1)))), '3 sitemap 列出首頁與 10 個條款／營運資訊頁，而且這些檔案都存在');
  const tpl = psql(`select count(*) from public.trip_templates m join public.trips t on t.id = m.trip_id where m.enabled and t.visibility = 'public' and t.deleted_at is null and t.held_at is null`);
  ok(locs.filter(u => u.startsWith(`${ORIGIN}/t/`)).length === +tpl && locs.includes(`${ORIGIN}/t/${pub}`), `3 sitemap 列出上架中的起步模板（${tpl} 份）`);
  ok(!locs.some(u => /editor\.html|join\.html|trip\.html|\/i\//.test(u)) && xv.includes('hreflang="en"') && xv.startsWith('<?xml'), '3 sitemap 不列編輯器、加入頁、分享頁與邀請網址；中英文頁互標 hreflang');
  process.env.SUPABASE_URL = '';
  const xn = await (await vs(new Request(`${ORIGIN}/api/sitemap`))).text();
  ok(xn.includes(`${ORIGIN}/terms.html`) && !xn.includes('/t/'), '3 沒設環境變數時，sitemap 照樣列出靜態頁');

  // ---------- 4. 網站圖示、驗證碼信件範本、GitHub Pages 部署檔 ----------
  const WEB = path.join(ROOT, 'web');
  const noIcon = fs.readdirSync(WEB).filter(f => f.endsWith('.html')).filter(f => { const h = fs.readFileSync(path.join(WEB, f), 'utf8'); return !/rel="icon" href="\/assets\/favicon-32\.png"/.test(h) || !/rel="icon" href="\/assets\/icon-192\.png"/.test(h) || /favicon\.svg/.test(h); });
  ok(noIcon.length === 0 && !fs.existsSync(path.join(WEB, 'assets', 'favicon.svg')), '4 每個頁面都有網站圖示（v33：改用新 logo 的 PNG，不再有 favicon.svg）' + (noIcon.length ? '；缺：' + noIcon.join('、') : ''));
  const pngSize = f => { const b = fs.readFileSync(path.join(WEB, 'assets', f)); return [b.readUInt32BE(16), b.readUInt32BE(20)].join('x'); };
  ok(pngSize('favicon-32.png') === '32x32' && pngSize('apple-touch-icon.png') === '180x180' && pngSize('icon-192.png') === '192x192' && pngSize('icon-512.png') === '512x512'
     && JSON.parse(fs.readFileSync(path.join(WEB, 'assets', 'site.webmanifest'), 'utf8')).icons.length === 2, '4 圖示 PNG 尺寸正確（32、180、192、512），manifest 可讀');
  const mails = ['confirm-signup.html', 'magic-link.html', 'change-email.html'].map(f => fs.readFileSync(path.join(ROOT, 'supabase', 'email-templates', f), 'utf8'));
  ok(mails.every(m => (m.match(/\{\{ \.Token \}\}/g) || []).length >= 2 && !/href=|\{\{ \.ConfirmationURL \}\}/.test(m) && /驗證碼/.test(m) && /code/.test(m)), '4 三封驗證碼信件：中英雙語、有驗證碼、不放連結');
  ok(!fs.existsSync(path.join(ROOT, '.github', 'workflows', 'pages.yml')), '4 已移除 GitHub Pages 自動部署檔（改由 Vercel 連 GitHub 部署）');

  console.log(results.join('\n')); console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(2); });
