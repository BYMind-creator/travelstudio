// 起步模板端對端測試（真的 supabase-js ＋ 本機模擬 API ＋ 真的資料庫）
// 在 editor-test.js、home-test.js 之後執行：這支會把第一批模板寫進測試資料庫。
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const BASE = 'http://127.0.0.1:8770';
const SHOTS = process.argv[2] || '.';
const psql = sql => execSync(`su postgres -c "psql -h /tmp -p 55432 -d tse2e -At -q"`, { input: sql }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = u => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', email: u.email, is_anonymous: false, exp: 4102444800 })}.x`;
async function rpc(u, fn, args) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok(u), apikey: 'test-anon-key' }, body: JSON.stringify(args || {}) });
  const j = await r.json().catch(() => null); if (r.status >= 400) throw new Error(fn + ': ' + JSON.stringify(j)); return j;
}
const results = []; let failed = 0;
const ok = (c, n) => { results.push(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
const TINA = { id: '77777777-7777-4777-8777-777777777777', email: 'tina@gmail.com' };

async function ctxFor(b, opts, user, lang) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 900 } }, opts || {}));
  if (user) {
    const session = { access_token: tok(user), refresh_token: 'r', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: 4102444800,
      user: { id: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, is_anonymous: false, app_metadata: {}, user_metadata: {}, identities: [] } };
    await ctx.addInitScript(s => localStorage.setItem('sb-127-auth-token', s), JSON.stringify(session));
  }
  await ctx.addInitScript(l => localStorage.setItem('ts-lang', l), lang || 'zh');
  await ctx.route('https://commons.wikimedia.org/**', r => r.fulfill({ path: path.join(__dirname, '..', 'web', 'assets', 'og-default.jpg'), contentType: 'image/jpeg' }));
  await ctx.route('https://images.unsplash.com/**', r => r.fulfill({ path: path.join(__dirname, '..', 'web', 'assets', 'og-default.jpg'), contentType: 'image/jpeg' }));   // 模板照片是線上圖片，測試環境連不到
  return ctx;
}
function watch(p) {
  p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_TUNNEL|ERR_NAME|404|realtime|websocket/i.test(m.text())) p.errs.push(m.text()); });
  return p;
}

(async () => {
  // ---------- 0. 建立第一批模板 ----------
  psql(`insert into auth.users (id, email, is_anonymous) values ('aaaaaaaa-0000-4000-8000-000000000001', 'templates@example.com', false) on conflict (id) do nothing;
        insert into auth.users (id, email, is_anonymous) values ('${TINA.id}', '${TINA.email}', false) on conflict (id) do nothing;`);
  psql(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'seed', 'templates.sql'), 'utf8'));
  ok(psql('select count(*) from public.trip_templates') === '10', '0 模板寫入資料庫（10 份）');
  for(const name of ['template-details.sql','template-reference-info.sql','template-photo-fill.sql']) psql(fs.readFileSync(path.join(__dirname,'..','supabase','seed',name),'utf8'));
  ok(psql("select count(*) from public.trip_items i join public.trip_templates m on m.trip_id=i.trip_id where m.enabled and i.kind='lodging' and i.end_day_id is not null") === '7','0 原規劃7張跨夜住宿已補登');
  ok(psql("select count(*) from public.trip_items i join public.trip_templates m on m.trip_id=i.trip_id where m.enabled and i.extra?'site_url'") === '27','0 官方參考資訊已補登');
  ok(psql("select count(*) from public.trip_items i join public.trip_templates m on m.trip_id=i.trip_id where m.enabled and i.extra?'map_url'") === '146','0 地圖搜尋連結已補登');
  ok(psql("select count(*) from public.trip_items i join public.trip_templates m on m.trip_id=i.trip_id where m.enabled and i.kind<>'note' and i.deleted_at is null and coalesce(i.extra->>'desc','')='' ") === '0','0 所有非筆記卡片都有實用說明');
  ok(psql("select count(*) from public.trip_items i join public.trip_templates m on m.trip_id=i.trip_id where m.enabled and i.deleted_at is null and nullif(i.extra->>'photo_url','') is not null") === '264','0 所有264張模板卡片都有圖片');

  const tplId = psql(`select id from public.trips where title = '釜山·大邱·慶州'`);
  const hkId = psql(`select id from public.trips where title = '香港市區＋迪士尼'`);

  const b = await chromium.launch();

  // ---------- 1. 未登入的訪客在首頁看到模板區 ----------
  const v = await ctxFor(b);
  const p = watch(await v.newPage());
  await p.goto(BASE + '/');
  await p.waitForSelector('#templates .pc.tpl');
  ok((await p.locator('#templates .pc.tpl').count()) === 10, '1 首頁顯示 10 份模板');
  ok((await p.locator('#templates h2').innerText()).includes('不知道從哪開始'), '1 模板區標題');
  ok(await p.locator('#tplJump a').isVisible(), '1 建立表單上方有「先看現成的行程」捷徑');
  const first = p.locator('#templates .pc.tpl').first();
  ok(await p.locator('#templates img.tpl-photo[src^="https://"]').count() === 10, '1 原版10張封面圖片皆有網址');
  ok((await first.locator('h3').innerText()).trim() === '釜山·大邱·慶州', '1 依排序，第一份是釜山');
  ok((await first.locator('.chip').innerText()).trim() === '起步模板', '1 卡片有「起步模板」標籤');
  ok((await first.locator('.cover .dest').innerText()).trim() === '釜山' && (await first.locator('.cover .stub').innerText()).includes('5 天'), '1 封面顯示目的地與天數');
  ok((await first.locator('p.meta').innerText()).includes('冬日慢遊'), '1 卡片有一句說明');
  await p.locator('#templates').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${SHOTS}/tpl_home.png`, fullPage: true });

  // ---------- 2. 手機寬度：單欄 ----------
  const m = await ctxFor(b, { viewport: { width: 390, height: 844 }, isMobile: true });
  const mp = watch(await m.newPage());
  await mp.goto(BASE + '/'); await mp.waitForSelector('#templates .pc.tpl');
  const boxes = await mp.locator('#templates .pc.tpl').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width) }; }));
  ok(boxes.every(x => Math.abs(x.x - boxes[0].x) <= 3) && boxes[0].w <= 390, '2 手機版模板卡片單欄、不超出畫面 ' + JSON.stringify(boxes[0]));
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 1, '2 手機版沒有橫向捲動 ' + overflow);
  await mp.locator('#templates').scrollIntoViewIfNeeded();
  await mp.screenshot({ path: `${SHOTS}/tpl_home_mobile.png`, fullPage: true });
  ok(mp.errs.length === 0, '2 手機首頁沒有程式錯誤 ' + mp.errs.join(' | '));

  // ---------- 3. 看行程：唯讀打開模板，按鈕是「用這份開始」 ----------
  await Promise.all([p.waitForURL(/editor\.html\?trip=.*mode=read/), first.locator('a.btn-light').click()]);
  await p.waitForSelector('#skel[hidden]', { state: 'attached' });
  ok((await p.locator('.top h1').innerText()).includes('釜山·大邱·慶州'), '3 未登入可以唯讀打開模板');
  ok((await p.locator('#banner [data-act=copyPublic]').innerText()).includes('用這份開始'), '3 模板的閱讀頁按鈕是「用這份開始」');
  await p.screenshot({ path: `${SHOTS}/tpl_read.png` });

  // ---------- 3b. 曼谷住宿長標題：無照片的圖示、拍立得圖說不得重疊 ----------
  const bkkId = psql("select id from public.trips where title = '曼谷＋夜市'");
  const captionLayout = async page => {
    const hotel=page.locator('.pc').filter({has:page.locator('h3',{hasText:'入住飯店（連住 4 晚，選 BTS 沿線或河畔）'})}).first();
    await hotel.locator('.pola .hand').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    return hotel.locator('.pola').evaluate(el=>{
      const image=el.querySelector('.ph, img'), caption=el.querySelector('.hand');
      const style=getComputedStyle(caption);
      return !!image && image.classList.contains('ph') && style.position==='static' &&
        caption.offsetTop>=image.offsetTop+image.offsetHeight &&
        caption.scrollWidth<=caption.clientWidth+1 && caption.scrollHeight<=caption.clientHeight+1 &&
        el.offsetHeight>=caption.offsetTop+caption.offsetHeight;
    });
  };
  for (const width of [1280,390,320]) {
    const lay=await ctxFor(b,{viewport:{width,height:844},isMobile:width<500,hasTouch:width<500});
    const lp=watch(await lay.newPage());
    await lp.goto(BASE+'/editor.html?trip='+bkkId+'&mode=read');
    await lp.waitForSelector('#skel[hidden]',{state:'attached'});
    ok(await captionLayout(lp),'3b '+width+'px 曼谷住宿長標題完整顯示且不壓到圖片');
    const hotel=lp.locator('.pc').filter({has:lp.locator('h3',{hasText:'入住飯店（連住 4 晚，選 BTS 沿線或河畔）'})}).first();
    await hotel.screenshot({path:SHOTS+'/tpl_bkk_lodging_'+width+'.png'});
    await lay.close();
  }

  // ---------- 3c. 逐一檢查所有原版模板、日期與卡片資訊 ----------
  const specs=[...fs.readFileSync(path.join(__dirname,'..','supabase','seed','templates.sql'),'utf8').matchAll(/\$j\$\s*([\s\S]*?)\s*\$j\$::jsonb/g)].map(m=>JSON.parse(m[1]));
  for(const width of [1280,390]){
    const ac=await ctxFor(b,{viewport:{width,height:844},isMobile:width<500,hasTouch:width<500});
    const ap=watch(await ac.newPage()); let total=0,problems=[];
    for(const spec of specs){
      const id=psql("select t.id from public.trips t join public.trip_templates m on m.trip_id=t.id where t.title='"+spec.title.replaceAll("'","''")+"'");
      await ap.goto(BASE+'/editor.html?trip='+id+'&mode=read');
      await ap.waitForSelector('#skel[hidden]',{state:'attached'});
      for(let d=0;d<spec.days.length;d++){
        await ap.locator('[data-act=day][data-dix="'+d+'"]').click();
        await ap.waitForFunction(d=>document.querySelector('[data-act=day][aria-selected=true]')?.dataset.dix===String(d),d);
        const got=await ap.locator('#main > .pc,#main > .tk').evaluateAll(nodes=>nodes.map(n=>{
          const title=n.querySelector('.info h3,.tx>b'),p=n.querySelector('.pola'),caption=p?.querySelector('.hand'),image=p?.querySelector('.ph,img');
          return {title:title?.childNodes[0]?.textContent?.trim(),booking:n.querySelector('.st')?.textContent?.trim()||'',fixed:!!n.querySelector('.lock'),photo:n.querySelector('.pola img')?.getAttribute('src')||'',captionOk:!p||!!caption&&!!image&&caption.offsetTop>=image.offsetTop+image.offsetHeight&&caption.scrollWidth<=caption.clientWidth+1};
        }));
        const want=spec.days[d].items;
        total+=got.length;
        if(got.length!==want.length)problems.push(spec.title+' day '+(d+1)+' count '+got.length+'/'+want.length);
        want.forEach((it,k)=>{
          const g=got[k];
          if(!g||g.title!==it.title||it.booking==='todo'&&!g.booking.includes('待預約')||it.fixed&&!g.fixed||it.photo&&g.photo!==it.photo||!g.captionOk)problems.push(spec.title+' day '+(d+1)+': '+it.title+' '+JSON.stringify(g));
        });
      }
    }
    ok(total===264&&problems.length===0,'3c '+width+'px 全部264張卡片、標題、預約、固定時間、照片與圖說 '+problems.slice(0,5).join(' | '));
    ok(ap.errs.length===0,'3c '+width+'px 全模板無程式錯誤 '+ap.errs.slice(0,3).join(' | '));
    await ac.close();
  }

  // ---------- 4. 從閱讀頁按「用這份開始」→ 回首頁 → 登入 → 同意 → 選出發日期 ----------
  await Promise.all([p.waitForURL(/index\.html/), p.click('#banner [data-act=copyPublic]')]);
  await p.waitForSelector('#authDlg[open]');
  ok(!/tpl=/.test(p.url()), '4 回到首頁後網址列不留模板參數');
  await p.click('#authDlg [data-auth=email]');
  await p.fill('#authEmail', 'mina.tw@example.com'); await p.click('#authDlg .auth-primary');
  await p.fill('#authCode', '123456'); await p.click('#authDlg .auth-primary');
  await p.waitForSelector('#consentDlg[open]');
  await p.click('#cAgree');
  await p.waitForSelector('#tplDlg[open]');
  ok((await p.locator('#tplDlgLead').innerText()).includes('釜山·大邱·慶州') && (await p.locator('#tplDlgLead').innerText()).includes('5 天'), '4 登入並同意後，接續打開「什麼時候出發」');
  await p.click('#tplOk');
  ok(await p.locator('#tplErr').isVisible(), '4 沒選日期不能建立');
  await p.fill('#tplStart', '2027-08-10');
  const rangeTxt = await p.locator('#tplRange').innerText();
  ok(rangeTxt.includes('8/10') && rangeTxt.includes('8/14'), '4 選日期後顯示出發與回程日 ' + rangeTxt);
  await p.screenshot({ path: `${SHOTS}/tpl_dialog.png` });
  await Promise.all([p.waitForURL(/editor\.html\?trip=/), p.click('#tplOk')]);
  await p.waitForSelector('#skel[hidden]', { state: 'attached' });
  const newId = new URL(p.url()).searchParams.get('trip');
  ok(newId && newId !== tplId && (await p.locator('.top h1').innerText()).includes('釜山·大邱·慶州'), '5 建立自己的行程並進入編輯器');
  const row = psql(`select start_date || '|' || end_date || '|' || origin || '|' || (copied_from = '${tplId}') || '|' || visibility from public.trips where id = '${newId}'`);
  ok(row === '2027-08-10|2027-08-14|copy|true|private', '5 日期整份平移、記錄來源、預設私人 ' + row);
  ok(psql(`select count(*) from public.trip_items where trip_id = '${newId}'`) === psql(`select count(*) from public.trip_items where trip_id = '${tplId}'`), '5 卡片全部帶過來');
  ok((await p.locator('section.note', { hasText: '出發前重要手寫小紙條' }).innerText()).includes('海岸列車'), '5 模板裡要先訂的項目出現在「出發前重要手寫小紙條」');
  await p.screenshot({ path: `${SHOTS}/tpl_copied_editor.png` });
  ok(p.errs.length === 0, '5 全程沒有程式錯誤 ' + p.errs.join(' | '));

  // ---------- 6. 已經有行程的人：仍能找到及再次套用模板 ----------
  await p.goto(BASE + '/#mine');
  await p.waitForSelector('body.returning #boardTitle');
  ok(await p.locator('#templates .pc.tpl').count() === 10 && await p.locator('#tplJump a').isVisible(), '6 已有行程仍顯示10份模板與捷徑');
  ok((await p.locator('#boardTitle').innerText()).includes('釜山·大邱·慶州'), '6 套用的行程出現在我的行程');
  ok(await p.locator('.tabs [data-nav=templates]').isVisible(), '6 桌面導覽有模板入口');
  await p.locator(` #templates [data-act=useTpl][data-id="${hkId}"]`.trim()).click();
  await p.waitForSelector('#tplDlg[open]');
  ok(await p.locator('#tplStart').isVisible(), '6 已有行程仍可選擇第二份模板');
  await p.keyboard.press('Escape');

  // ---------- 7. 已登入、還沒有行程：直接選日期（含固定時間的卡片） ----------
  await rpc(TINA, 'record_consent', { p_stats: false, p_marketing: false });
  const t = await ctxFor(b, null, TINA);
  const tp = watch(await t.newPage());
  await tp.goto(BASE + '/'); await tp.waitForSelector('#templates .pc.tpl');
  await tp.click(`#templates [data-act=useTpl][data-id="${hkId}"]`);
  await tp.waitForSelector('#tplDlg[open]');
  ok(true, '7 已登入的人按「用這份開始」直接選日期');
  await tp.fill('#tplStart', '2027-10-01');
  await Promise.all([tp.waitForURL(/editor\.html\?trip=/), tp.click('#tplOk')]);
  await tp.waitForSelector('#skel[hidden]', { state: 'attached' });
  const hkNew = new URL(tp.url()).searchParams.get('trip');
  ok(psql(`select start_date || '|' || end_date from public.trips where id = '${hkNew}'`) === '2027-10-01|2027-10-05', '7 香港模板 5 天，從 10/1 排到 10/5');
  ok(psql(`select count(*) from public.trip_items where trip_id = '${hkNew}' and start_time = '20:00' and is_fixed`) === '1', '7 固定時間（燈光秀 20:00）保留');
  ok(tp.errs.length === 0, '7 沒有程式錯誤 ' + tp.errs.join(' | '));

  // ---------- 8. 英文介面 ----------
  const e = await ctxFor(b, null, null, 'en');
  const ep = watch(await e.newPage());
  await ep.goto(BASE + '/'); await ep.waitForSelector('#templates .pc.tpl');
  const ef = ep.locator('#templates .pc.tpl').first();
  ok((await ef.locator('.chip').innerText()).trim() === 'STARTER' && (await ef.locator('[data-act=useTpl]').innerText()).includes('Start with this')
     && (await ef.locator('p.meta').innerText()).includes('winter'), '8 英文介面：標籤、按鈕、說明都是英文');

  // ---------- 9. 探索區打開時不列模板 ----------
  psql(`update public.feature_flags set enabled = true where key = 'explore'`);
  const v2 = await ctxFor(b);            // 全新的訪客（前面那個分頁已經登入、也有行程了）
  const x = watch(await v2.newPage());
  await x.goto(BASE + '/'); await x.waitForSelector('#explore:not([hidden])');
  await x.waitForTimeout(600);
  ok((await x.locator('#exCards .pc').count()) === 0, '9 探索區不列模板');
  ok((await x.locator('#templates .pc.tpl').count()) === 10, '9 探索區打開時模板區照常顯示');
  psql(`update public.feature_flags set enabled = false where key = 'explore'`);

  // ---------- 10. 下架一份模板 ----------
  psql(`update public.trip_templates set enabled = false where trip_id = '${hkId}'`);
  await x.goto(BASE + '/'); await x.waitForSelector('#templates .pc.tpl');
  ok((await x.locator('#templates .pc.tpl').count()) === 9, '10 下架後首頁少一份');
  psql(`update public.trip_templates set enabled = true where trip_id = '${hkId}'`);

  // ---------- 11. 靜態主機（沒有 /t/、/i/ 轉址功能）：由 404 頁接手 ----------
  const stat = await ctxFor(b);
  await stat.route(/\/(t|i)\/[0-9a-f-]{36}$/, r => r.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(__dirname, '..', 'web', '404.html'), 'utf8') }));
  const s = watch(await stat.newPage());
  await s.goto(`${BASE}/t/${tplId}`);
  await s.waitForURL(/trip\.html\?trip=/);
  await s.waitForSelector('#tp:not([aria-busy])');
  ok((await s.locator('.tp-head h1').innerText()).includes('釜山'), '11 /t/<行程ID> 在靜態主機上由 404 頁轉到分享頁');
  await s.goto(`${BASE}/i/${tplId}#t=abc`);
  await s.waitForURL(/join\.html/);
  ok(true, '11 /i/<行程ID>#t=… 在靜態主機上轉到加入頁');
  const nf = await fetch(BASE + '/no-such-page'); const nft = await nf.text();
  ok(nf.status === 404 && nft.includes('這一頁迷路了'), '11 其他不存在的網址仍是 404 頁');

  await b.close();
  console.log(results.join('\n')); console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(2); });
