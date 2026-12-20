// AI 幫你排行程（預留）：首頁入口 → 需求表單 → 登入／同意後接續送出 → 資料庫有記錄
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const BASE = 'http://127.0.0.1:8770';
const SHOTS = process.argv[2] || '.';
const DB = process.env.TS_DB || 'tse2e';
const sql = q => execSync(`psql -h /tmp -p 55432 -U postgres -d ${DB} -Atc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const results = []; let failed = 0;
const ok = (c, n) => { results.push(`${c ? 'PASS' : 'FAIL'}  ${n}`); if (!c) failed++; };
(async () => {
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem('ts-lang', 'zh'));
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/');
    await p.waitForSelector('#ctaBtn');
    await p.waitForSelector('#aiJump:not([hidden])', { timeout: 8000 }).then(() => ok(true, '1 功能開關開啟時首頁顯示「AI 幫你排行程」入口'), () => ok(false, '1 首頁入口'));

    // 先在主表單選京都以外的城市與日期，入口會帶入
    await p.fill('#dest', '曼'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
    const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    await p.fill('#startDate', d(30)); await p.fill('#endDate', d(33)); await p.selectOption('#party', '2');
    await p.click('[data-act=aiOpen]');
    await p.waitForSelector('#aiDlg[open]');
    ok((await p.inputValue('#aiDest')) === '曼谷' && (await p.inputValue('#aiDays')) === '4' && (await p.inputValue('#aiStart')) === d(30), '2 帶入主表單的目的地、天數、出發日');
    ok((await p.inputValue('#aiParty')) === '2' && await p.locator('#aiParty option').count() === 9, '2 v30：AI 表單有人數欄位，帶入主表單選的人數');
    ok(await p.locator('#aiVendorNote').isHidden() && await p.locator('#aiTrialNote').isHidden(), '2 waitlist 模式只記錄需求、不送到 AI 服務，不顯示 AI 服務告知與試用次數');

    // 驗證：清空目的地
    await p.fill('#aiDest', ''); await p.click('#aiOk');
    ok((await p.locator('#aiErr.show').innerText()).includes('目的地'), '3 沒填目的地會提示');
    await p.fill('#aiDest', '曼谷'); await p.fill('#aiDays', '45'); await p.click('#aiOk');
    ok((await p.locator('#aiErr.show').innerText()).includes('1–30'), '3 天數超過 30 會提示');
    await p.fill('#aiDays', '4');
    ok(await p.locator('#aiErr.show').count() === 0, '3 改正後錯誤提示消失');
    await p.fill('#aiVisit', '大皇宮\n\n臥佛寺\n大皇宮');
    await p.fill('#aiEat', '船麵\n芒果糯米飯');
    await p.fill('#aiNotes', '帶長輩，不想太早起');
    await p.screenshot({ path: `${SHOTS}/ai_dialog.png` });

    // 未登入 → 登入 → 同意（勾統計）→ 自動送出
    await p.click('#aiOk');
    await p.waitForSelector('#authDlg[open]');
    ok(await p.locator('#aiDlg[open]').count() === 0, '4 未登入先關掉表單、打開登入');
    await p.click('#authDlg [data-auth=email]');
    await p.fill('#authEmail', 'ai.user@example.com'); await p.click('#authDlg .auth-primary');
    await p.fill('#authCode', '123456'); await p.click('#authDlg .auth-primary');
    await p.waitForSelector('#consentDlg[open]');
    await p.click('#cAgree');   // v20：沒有統計勾選框，預設加入
    await p.waitForSelector('#aiDlg[open] #aiDoneBox:not([hidden])', { timeout: 8000 }).then(() => ok(true, '4 登入與同意後自動送出，顯示「已記下」'), () => ok(false, '4 送出結果'));
    ok(/必去\s*大皇宮、臥佛寺\s*必吃/.test(await p.locator('#aiDoneBox').innerText()), '4 結果畫面列出必去（重複與空行已去掉）');
    await p.screenshot({ path: `${SHOTS}/ai_done.png` });

    const row = sql("select destination||'|'||days||'|'||must_visit::text||'|'||must_eat::text||'|'||coalesce(notes,'')||'|'||stats_ok||'|'||(place_id is not null)||'|'||coalesce(start_date::text,'') from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com'");
    ok(row === `曼谷|4|{大皇宮,臥佛寺}|{船麵,芒果糯米飯}|帶長輩，不想太早起|true|true|${d(30)}`, '5 資料庫記錄正確（含城市主檔、統計同意）：' + row);
    ok(sql("select party_size from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com'") === '2', '5 v30：人數記進需求');

    // 已登入再送一次：直接送出，不跳登入
    await p.click('#aiCancel');
    await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    ok(await p.locator('#aiBody').isVisible() && (await p.inputValue('#aiVisit')) === '', '6 重新打開是空白表單');
    await p.fill('#aiDest', '清邁'); await p.fill('#aiDays', '3'); await p.fill('#aiEat', '金麵');
    await p.click('#aiOk');
    await p.waitForSelector('#aiDoneBox:not([hidden])', { timeout: 8000 }).then(() => ok(true, '6 已登入直接送出'), () => ok(false, '6 已登入直接送出'));
    ok(sql("select count(*) from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com'") === '2', '6 共 2 筆需求');

    // 英文介面
    await p.click('#aiCancel');
    await p.click('#langEn'); await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    ok((await p.locator('#aiTitle').innerText()).includes('AI'), '7 英文介面標題');
    await p.click('#aiCancel');

    // 關掉功能開關 → 入口消失
    sql("update public.feature_flags set enabled=false where key='ai_planner'");
    await p.reload(); await p.waitForSelector('#ctaBtn'); await p.waitForTimeout(800);
    ok(await p.locator('#aiJump').isHidden(), '8 關掉功能開關後入口隱藏');
    sql("update public.feature_flags set enabled=true where key='ai_planner'");

    // ===== v24：generate 模式真的產生行程（/api/ai-plan 接到 lib/ai-plan.js，AI 服務與參考網頁用本機模擬） =====
    // v29：同一個模擬伺服器扮演兩家（/v1/messages 是 Claude、/v1/responses 是 OpenAI）。兩家金鑰都設、沒指定時走 Claude；最後再切到 OpenAI 產生一份
    const http = require('http');
    const { handleAiPlan } = await import('../lib/ai-plan.js');
    const pageSrv = http.createServer((q, r) => {
      if (q.url === '/robots.txt') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return r.end('User-agent: *\nDisallow: /no-bots\n'); }   // v33
      r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      r.end('<title>京都清水寺</title><meta property="og:image" content="https://blog.example/img/kiyomizu.jpg"><p>拝観料 ¥500</p><p>拝観時間 6:00～18:00</p><a href="https://www.kiyomizudera.or.jp/">公式サイト</a>'); });
    await new Promise(res => pageSrv.listen(0, '127.0.0.1', res));
    let aiFail = true; const aiHits = { claude: 0, openai: 0 };
    const aiSrv = http.createServer(async (q, r) => {
      for await (const _ of q) { /* 讀完請求 */ }
      const claude = q.url.endsWith('/messages'); aiHits[claude ? 'claude' : 'openai']++;
      if (aiFail) { r.writeHead(claude ? 529 : 500, { 'Content-Type': 'application/json' }); return r.end(claude ? '{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}' : '{}'); }
      // 沒有值的欄位：OpenAI 版格式填 null；Claude 版格式的文字欄位填空字串、列舉填 "none"（數字欄位兩家都是 null）
      const none = claude ? '' : null, noneEnum = claude ? 'none' : null;
      const item = o => Object.assign({ kind: 'place', title: '', start_time: none, end_time: none, desc: none, source_url: none, currency: none, cost_min: null, cost_max: null, cost_basis: noneEnum,
        hours_open: none, hours_close: none, closed_days: [], site_url: none, booking_url: none, leg_mode: noneEnum, leg_minutes: null, nights: null,
        fixed: false, booking: 'none_needed', remind_days_before: 0, must: false, rain_ok: false, photo_page_url: none }, o);
      const plan = { title: '京都 兩日散步', notes: ['清水寺一早去人最少', '湯豆腐名店要先訂位'], days: [
        { subtitle: '東山', items: [item({ title: '清水寺', start_time: '09:00', end_time: '10:30', desc: '早上人少。', source_url: 'https://blog.example/kyoto', currency: 'JPY', cost_min: 500, cost_max: 500,
                                           hours_open: '06:00', hours_close: '18:00', site_url: 'https://www.kiyomizudera.or.jp/', must: true, photo_page_url: 'https://blog.example/kyoto' }),
                                     item({ kind: 'food', title: '湯豆腐', start_time: '12:00', leg_mode: 'bus', leg_minutes: 25, currency: 'JPY', cost_min: 3000, fixed: true, booking: 'todo', remind_days_before: 14, must: true, rain_ok: true })] },   // v35：車程寫在這一站自己身上，沒有交通卡
        { subtitle: '伏見', items: [item({ kind: 'activity', title: '伏見稻荷大社', start_time: '08:00', must: true })] }] };
      r.writeHead(200, { 'Content-Type': 'application/json' });
      r.end(JSON.stringify(claude
        ? { id: 'msg_test', type: 'message', role: 'assistant', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 },
            content: [{ type: 'thinking', thinking: '先排東山。', signature: 'sig' }, { type: 'text', text: JSON.stringify(plan) }] }
        : { output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(plan) }] }] }));
    });
    await new Promise(res => aiSrv.listen(0, '127.0.0.1', res));
    const aiBase = `http://127.0.0.1:${aiSrv.address().port}/v1`;
    const aiEnv = { SUPABASE_URL: BASE, SUPABASE_KEY: 'test-anon-key', ANTHROPIC_API_KEY: 'sk-ant-test', ANTHROPIC_BASE_URL: aiBase, OPENAI_API_KEY: 'sk-test', OPENAI_BASE_URL: aiBase };
    let aiExtra = {};   // 之後用 AI_PROVIDER 切換
    await p.route('**/api/ai-plan', async route => {
      const rq = route.request();
      await new Promise(res => setTimeout(res, 700));   // 讓「正在排行程」畫面看得到
      const resp = await handleAiPlan(new Request('https://site.example/api/ai-plan', { method: 'POST', headers: { authorization: rq.headers()['authorization'] || '', 'content-type': 'application/json' }, body: rq.postData() }),
        { env: { ...aiEnv, ...aiExtra }, fetchImpl: fetch, log: () => {}, lookup: async () => ['93.184.216.34'],
          pageFetch: (u, o) => fetch(`http://127.0.0.1:${pageSrv.address().port}${new URL(u).pathname}`, o) });
      await route.fulfill({ status: resp.status, contentType: 'application/json', body: await resp.text() });
    });

    let photoOk = true;
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    await p.route('https://blog.example/img/**', route => (photoOk ? route.fulfill({ contentType: 'image/png', body: PNG }) : route.fulfill({ status: 404, body: '' })));
    sql(`update public.feature_flags set value = value || '{"mode":"generate","photos":true}' where key='ai_planner'`);   // v33：照片預設關，這裡把開關打開測照片
    await p.reload(); await p.waitForSelector('#ctaBtn');
    await p.click('#langZh').catch(() => {});
    await p.waitForSelector('#aiJump:not([hidden])');
    await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    ok((await p.locator('#aiOk').innerText()).includes('開始排行程') && (await p.locator('#aiLead').innerText()).includes('AI 會幫你排出一份行程'), '10 generate 模式：說明與按鈕改成「開始排行程」');
    ok(await p.locator('#aiUrls').isVisible() && (await p.locator('#aiUrlsHint').innerText()).includes('找不到就留空'), '10 有參考網址欄位與說明');
    // v31：付費功能、免費試用 1 次。已登入的人看到還剩幾次；沒登入的人看到「登入後可以免費試用」
    ok((await p.locator('#aiTrialNote').innerText()).includes('付費功能') && (await p.locator('#aiTrialNote').innerText()).includes('還可以免費試用 1 次'), '10 v31：表單上方說明這是付費功能，還可以免費試用 1 次');
    const gctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); await gctx.addInitScript(() => localStorage.setItem('ts-lang', 'zh'));
    const gp = await gctx.newPage(); await gp.goto(BASE + '/'); await gp.waitForSelector('#aiJump:not([hidden])'); await gp.click('[data-act=aiOpen]'); await gp.waitForSelector('#aiDlg[open]');
    ok((await gp.locator('#aiTrialNote').innerText()).includes('登入後可以免費試用 1 次') && await gp.locator('#aiBody').isVisible(), '10 v31：還沒登入的人看到「登入後可以免費試用 1 次」，表單照常可以填');
    await gctx.close();
    // v30：送出前告知內容會交給哪一家 AI 服務（config.js 的 AI_PROVIDERS），並連到「資料處理地區及供應商」頁
    const vendorNote = async () => ({ txt: await p.locator('#aiVendorNote').innerText(), href: await p.locator('#aiVendorNote a').getAttribute('href'), shown: await p.locator('#aiVendorNote').isVisible() });
    let vn = await vendorNote();
    ok(vn.shown && vn.txt.includes('AI 服務（Anthropic 的 Claude）') && !vn.txt.includes('OpenAI') && vn.txt.includes('不會另外附上你的姓名') && vn.href === 'data-processing.html',
       '10 generate 模式：表單上告知內容會交給哪一家 AI 服務（Anthropic 的 Claude），連到資料處理地區及供應商頁');
    await p.click('#aiCancel'); await p.click('#langEn'); await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    vn = await vendorNote();
    ok(vn.shown && vn.txt.includes('AI service (Anthropic\u2019s Claude)') && vn.href === 'data-processing-en.html', '10 英文介面的告知連到英文的資料處理頁');
    await p.click('#aiCancel'); await p.click('#langZh'); await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    await p.fill('#aiDest', '京都'); await p.fill('#aiDays', '2'); await p.fill('#aiStart', d(40)); await p.fill('#aiVisit', '清水寺'); await p.selectOption('#aiParty', '4');
    await p.fill('#aiUrls', 'http://blog.example/kyoto'); await p.click('#aiOk');
    ok((await p.locator('#aiErr').innerText()).includes('https://'), '11 http 網址會提示要 https');
    await p.fill('#aiUrls', [1, 2, 3, 4, 5, 6].map(n => `https://blog.example/${n}`).join('\n')); await p.click('#aiOk');
    ok((await p.locator('#aiErr').innerText()).includes('最多 5 個'), '11 超過 5 個網址會提示');
    await p.fill('#aiUrls', 'https://blog.example/kyoto\n\nhttps://blog.example/kyoto\nhttps://blog.example/no-bots');   // v33：第三個網址被對方的 robots.txt 擋下
    await p.click('#aiOk');
    await p.waitForSelector('#aiDoneBox .ai-gen', { timeout: 5000 }).then(() => ok(true, '12 送出後顯示「AI 正在排行程」'), () => ok(false, '12 產生中畫面'));
    ok(await p.locator('#aiCancel').isHidden(), '12 產生中先不顯示關閉按鈕');
    await p.screenshot({ path: `${SHOTS}/ai_gen_progress.png` });
    await p.waitForSelector('#aiRetry', { timeout: 15000 }).then(() => ok(true, '13 失敗時顯示原因與「再試一次」'), () => ok(false, '13 失敗畫面'));
    ok((await p.locator('#aiDoneBox').innerText()).includes('AI 服務暫時有問題'), '13 失敗原因是中文說明');
    aiFail = false;
    await p.click('#aiRetry');
    await p.waitForSelector('#aiOpenTrip', { timeout: 15000 }).then(() => ok(true, '14 重試成功，顯示「打開行程」'), () => ok(false, '14 成功畫面'));
    const doneTxt = await p.locator('#aiDoneBox').innerText();
    ok(/共 3 個項目，其中 1 個/.test(doneTxt), '14 結果說明項目數與有來源的項目數：' + doneTxt.replace(/\s+/g, ' ').slice(0, 80));
    ok(/1 個項目的費用是 AI 預估的/.test(doneTxt), '14 v30：結果說明有幾個項目的費用是 AI 預估');
    ok(doneTxt.includes('估了 1 段車程，寫在各站的卡片上。分鐘數是 AI 預估的，出發前請用地圖確認'), '14 v35：結果說明估了幾段車程、寫在卡片上、分鐘數是 AI 預估');
    ok(doneTxt.includes('有 1 個網址的網站不開放程式讀取（robots.txt），已略過') && !doneTxt.includes('讀不到'), '14 v33：robots.txt 不允許的網址略過，並在結果畫面說明');
    await p.waitForSelector('#aiTrialAfter', { timeout: 8000 }).then(async () => ok((await p.locator('#aiTrialAfter').innerText()).includes('免費試用，已經用完'), '14 v31：結果畫面說明這一份用掉了免費試用'), () => ok(false, '14 v31：沒有顯示試用用完的說明'));
    await p.screenshot({ path: `${SHOTS}/ai_gen_done.png` });
    const reqRow = sql("select r.status||'|'||r.attempts||'|'||cardinality(r.urls) from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com' and r.destination='京都'");
    ok(reqRow === 'generated|2|2', '15 資料庫：已產生、試了 2 次、重複網址只存 1 個（加上被擋的那個共 2 個）：' + reqRow);
    ok(aiHits.claude === 2 && aiHits.openai === 0, `15 這份行程由 Claude 產生（失敗 1 次、成功 1 次），沒有呼叫 OpenAI：${JSON.stringify(aiHits)}`);
    await p.click('#aiOpenTrip');
    await p.waitForURL(/editor\.html\?trip=/); await p.waitForSelector('text=清水寺', { timeout: 10000 });
    const ed = await p.locator('body').innerText();
    ok(ed.includes('京都 兩日散步') && ed.includes('湯豆腐') && ed.includes('DAY 02') && ed.includes('營業 06:00') && ed.includes('官網'), '16 編輯器打開 AI 產生的行程（2 天、營業時間、官網）');
    ok(sql("select count(*) from public.trip_items i join public.trips t on t.id=i.trip_id where t.title='京都 兩日散步' and i.title='湯豆腐' and i.currency='JPY' and i.est_min_minor=3000 and i.extra->>'ai_est'='true'") === '1',
       '16 湯豆腐的價格沒有來源 → 保留為 AI 預估並標記');
    // v30：AI 把編輯器其餘的欄位也填了，畫面上看得到
    const tofu = p.locator('.pc:has-text("湯豆腐")'), temple = p.locator('.pc:has-text("清水寺")');
    ok((await tofu.locator('.cost .ai-est').innerText()) === 'AI 預估' && await temple.locator('.ai-est').count() === 0, '18 編輯器：AI 預估的費用旁有「AI 預估」標示；有來源的價格沒有');
    ok((await tofu.innerText()).includes('待預約') && (await tofu.innerText()).includes('固定') && (await tofu.innerText()).includes('必去') && (await tofu.innerText()).includes('雨天備案'),
       '18 編輯器：湯豆腐顯示待預約、固定時間、必去與雨天備案郵戳');
    ok(await temple.locator('img[src="https://blog.example/img/kiyomizu.jpg"]').count() === 1 && ed.includes('清水寺一早去人最少') && ed.includes('湯豆腐名店要先訂位'), '18 編輯器：清水寺帶入參考網頁的主圖；側欄有 AI 寫的重要小紙條');
    const aiTrip = sql("select t.party_size||'|'||cardinality(t.share_notes)||'|'||(select (t.start_date - i.remind_on)||'|'||i.booking_status||'|'||i.is_fixed from public.trip_items i where i.trip_id=t.id and i.title='湯豆腐') from public.trips t where t.title='京都 兩日散步'");
    ok(aiTrip === '4|2|14|todo|true', '18 資料庫：人數 4、2 則小紙條、湯豆腐待訂且提醒日在出發前 14 天、固定時間：' + aiTrip);
    // v35：車程寫在湯豆腐自己的卡片上；沒有交通卡
    ok((await tofu.locator('.leg').innerText()).replace(/\s+/g, ' ').includes('從上一站過來：公車約 25 分鐘') && (await tofu.locator('.leg .ai-est').innerText()) === 'AI 預估'
       && await temple.locator('.leg').count() === 0 && await p.locator('.tk').count() === 0,
       '18 v35 編輯器：湯豆腐的卡片上有「從上一站過來：公車約 25 分鐘」與「AI 預估」；當天第一站沒有；沒有交通卡');
    ok((await p.locator('#aside .tr.tleg').innerText()).replace(/\s+/g, ' ').includes('公車') && (await p.locator('#aside .tr.tleg').innerText()).includes('25 分') && await p.locator('.conf-box').count() === 0,
       '18 v35 編輯器：側欄時間軸在兩站之間列出車程；10:30＋25 分 ≤ 12:00 沒有時間衝突');
    await p.screenshot({ path: `${SHOTS}/ai_gen_editor_fields.png`, fullPage: true });
    // 確認過金額：打開卡片、取消勾選「AI 預估」→ 標示拿掉
    await tofu.locator('[data-act=edit]').click(); await p.waitForSelector('#itemDlg[open]');
    ok(await p.locator('#f_aiest').isChecked() && (await p.locator('#itemBody').innerText()).includes('不是查到的價格') && (await p.inputValue('#f_bstat')) === 'todo' && await p.locator('#f_fixed').isChecked()
       && (await p.inputValue('#f_remind')) === d(26), '19 卡片表單：費用下方說明這是 AI 預估；訂位狀態、固定時間、提醒日都已帶入');
    await p.uncheck('#f_aiest'); await p.click('#itemSave'); await p.waitForSelector('#itemDlg:not([open])', { state: 'attached' });
    await p.waitForFunction(() => !document.querySelector('.pc .cost .ai-est'), null, { timeout: 8000 }).then(() => ok(true, '19 取消勾選後存檔：「AI 預估」的標示拿掉'), () => ok(false, '19 標示沒有拿掉'));
    ok(await tofu.locator('.leg .ai-est').count() === 1, '19 v35 只確認了費用：車程的「AI 預估」還在');
    ok(sql("select count(*) from public.trip_items i join public.trips t on t.id=i.trip_id where t.title='京都 兩日散步' and i.title='湯豆腐' and i.est_min_minor=3000 and not (i.extra ? 'ai_est')") === '1', '19 資料庫：金額不變，AI 預估的標記已移除');
    // v35：車程在同一張卡片的表單裡改。先改成 120 分 → 標示拿掉，而且時間接不上（10:30＋120 分 > 12:00）會提醒
    await tofu.locator('[data-act=edit]').click(); await p.waitForSelector('#itemDlg[open]');
    ok(await p.locator('#f_legest').isChecked() && (await p.locator('#itemBody').innerText()).includes('不是查地圖算的') && (await p.inputValue('#f_legmin')) === '25' && (await p.inputValue('#f_legmode')) === 'bus',
       '19 v35 卡片表單：「從上一站過來」帶入公車、25 分，下方說明這是 AI 預估');
    await p.fill('#f_legmin', '120'); await p.click('#itemSave'); await p.waitForSelector('#itemDlg:not([open])', { state: 'attached' });
    await p.waitForFunction(() => !document.querySelector('.pc .leg .ai-est') && /120 分鐘/.test((document.querySelector('.pc .leg') || {}).textContent || ''), null, { timeout: 8000 })
      .then(() => ok(true, '19 v35 改了分鐘數存檔：車程的「AI 預估」標示拿掉'), () => ok(false, '19 v35 車程的標示沒有拿掉'));
    await p.waitForSelector('.pc:has-text("湯豆腐") .conf-box', { timeout: 8000 })
      .then(async () => ok((await tofu.locator('.conf-box').innerText()).includes('交通需要約 120 分鐘'), '19 v35 時間衝突算進卡片上的車程：10:30＋120 分趕不上 12:00，卡片出現提醒'), () => ok(false, '19 v35 車程沒有算進時間衝突'));
    // 再改回 35 分、方式換成步行 → 提醒消失
    await tofu.locator('[data-act=edit]').click(); await p.waitForSelector('#itemDlg[open]');
    ok(await p.locator('#f_legest').count() === 0, '19 v35 標示拿掉後，表單不再有「AI 預估」的勾選框');
    await p.fill('#f_legmin', '35'); await p.selectOption('#f_legmode', 'walk'); await p.click('#itemSave'); await p.waitForSelector('#itemDlg:not([open])', { state: 'attached' });
    await p.waitForFunction(() => !document.querySelector('.conf-box') && /步行約 35 分鐘/.test((document.querySelector('.pc .leg') || {}).textContent || ''), null, { timeout: 8000 })
      .then(() => ok(true, '19 v35 改回 35 分：時間衝突的提醒消失，卡片顯示「步行約 35 分鐘」'), () => ok(false, '19 v35 改回後提醒沒有消失'));
    ok(sql("select (i.extra->>'leg_min')||'|'||(i.extra->>'leg_mode')||'|'||(i.extra ? 'leg_est') from public.trip_items i join public.trips t on t.id=i.trip_id where t.title='京都 兩日散步' and i.title='湯豆腐'") === '35|walk|false',
       '19 v35 資料庫：車程 35 分、步行，AI 預估的標記已移除');
    // 把車程清掉 → 卡片上那一行消失，資料庫三個鍵都拿掉
    await tofu.locator('[data-act=edit]').click(); await p.waitForSelector('#itemDlg[open]');
    await p.fill('#f_legmin', ''); await p.click('#itemSave'); await p.waitForSelector('#itemDlg:not([open])', { state: 'attached' });
    await p.waitForFunction(() => !document.querySelector('.pc .leg'), null, { timeout: 8000 }).then(() => ok(true, '19 v35 分鐘數清空：卡片上的車程消失'), () => ok(false, '19 v35 車程沒有消失'));
    ok(sql("select count(*) from public.trip_items i join public.trips t on t.id=i.trip_id where t.title='京都 兩日散步' and i.title='湯豆腐' and (i.extra ? 'leg_min' or i.extra ? 'leg_mode' or i.extra ? 'leg_est')") === '0',
       '19 v35 資料庫：車程的三個欄位都清掉');
    // 對方的圖讀不到（刪圖或擋外連）：改顯示圖示色塊，不留破圖
    photoOk = false; await p.reload(); await p.waitForSelector('.pc:has-text("清水寺")');
    await p.waitForSelector('.pc:has-text("清水寺") .pola .ph', { timeout: 8000 }).then(() => ok(true, '20 帶入的照片讀不到時，卡片改顯示圖示色塊'), () => ok(false, '20 照片讀不到時沒有替代顯示'));
    ok(await p.locator('.pc:has-text("清水寺") .pola img').count() === 0, '20 不留破圖');
    await p.screenshot({ path: `${SHOTS}/ai_gen_editor.png`, fullPage: false });

    // v31：免費試用用完之後 → 付費牆 →「開放時通知我」
    const hitsBefore = aiHits.claude + aiHits.openai;
    await p.goto(BASE + '/'); await p.waitForSelector('#aiJump:not([hidden])');
    await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    await p.waitForSelector('#aiDoneBox .ai-pay', { timeout: 8000 }).then(() => ok(true, '21 試用用完後再打開：顯示付費牆'), () => ok(false, '21 沒有顯示付費牆'));
    const payTxt = await p.locator('#aiDoneBox').innerText();
    ok(payTxt.includes('免費試用已經用完') && payTxt.includes('付費方案還在準備中') && await p.locator('#aiBody').isHidden() && await p.locator('#aiOk').isHidden() && await p.locator('#aiPayOn').isVisible(),
       '21 付費牆：說明試用已用完、付費方案準備中；表單與送出按鈕收起來，只留「開放時通知我」');
    await p.screenshot({ path: `${SHOTS}/ai_paywall.png` });
    await p.click('#aiPayOn');
    await p.waitForSelector('#aiPayDone', { timeout: 8000 }).then(async () => ok((await p.locator('#aiPayDone').innerText()).includes('已登記'), '22 按「開放時通知我」：顯示已登記'), () => ok(false, '22 登記沒有成功'));
    ok(sql("select n.channels->'ai_paid'->>'lang' from public.notification_prefs n join auth.users u on u.id=n.user_id where u.email='ai.user@example.com'") === 'zh', '22 資料庫記下通知登記與介面語言');
    await p.click('#aiPayOff'); await p.waitForSelector('#aiPayOn');
    ok(sql("select count(*) from public.notification_prefs n join auth.users u on u.id=n.user_id where u.email='ai.user@example.com' and n.channels ? 'ai_paid'") === '0', '22 可以取消通知');
    await p.click('#aiPayOn'); await p.waitForSelector('#aiPayDone');
    await p.waitForTimeout(400);
    const ev = sql("select coalesce(string_agg(name||':'||n, ',' order by name),'') from (select name, count(*) n from public.domain_events e join auth.users u on u.id=e.user_id where u.email='ai.user@example.com' and name in ('ai_paywall_viewed','ai_paid_interest') group by name) x");
    ok(ev === 'ai_paid_interest:3,ai_paywall_viewed:1' && aiHits.claude + aiHits.openai === hitsBefore, '22 事件：看到付費牆 1 次、通知登記 3 次（登記、取消、再登記）；付費牆沒有呼叫任何 AI：' + ev);
    await p.click('#aiCancel');

    // v31：營運人員手動開通這個帳號 → 表單回來、顯示已開通
    sql("select public.ai_grant('ai.user@example.com')");
    // v29：切到 OpenAI（AI_PROVIDER=openai）再產生一份，確認保留的那一家從畫面到資料庫照樣走得通
    sql(`update public.feature_flags set value = value || '{"daily_limit":4}' where key='ai_planner'`);   // 這個帳號今天已送出 3 筆，測試多放 1 筆
    aiExtra = { AI_PROVIDER: 'openai' };
    await p.goto(BASE + '/'); await p.waitForSelector('#aiJump:not([hidden])');
    await p.click('[data-act=aiOpen]'); await p.waitForSelector('#aiDlg[open]');
    ok(await p.locator('#aiBody').isVisible() && (await p.locator('#aiTrialNote').innerText()).includes('已開通') && await p.locator('#aiDoneBox').isHidden(), '23 手動開通後：不再顯示付費牆，表單上方顯示已開通');
    await p.fill('#aiDest', '奈良'); await p.fill('#aiDays', '1'); await p.fill('#aiStart', '');
    await p.click('#aiOk');
    await p.waitForSelector('#aiOpenTrip', { timeout: 15000 }).then(() => ok(true, '17 切到 OpenAI：一樣產生成功，顯示「打開行程」'), () => ok(false, '17 切到 OpenAI 產生'));
    const oRow = sql("select r.status||'|'||r.attempts||'|'||(select count(*) from public.trip_items i where i.trip_id=r.trip_id) from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com' and r.destination='奈良'");
    ok(aiHits.openai === 1 && aiHits.claude === 2 && oRow === 'generated|1|2', `17 這一份由 OpenAI 產生，沒有再呼叫 Claude：${JSON.stringify(aiHits)} ${oRow}`);
    // v35：分享連結頁的每日清單，在站名後面列出車程；有 AI 預估的車程時，清單下方一行說明
    { const naraId = sql("select r.trip_id from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com' and r.destination='奈良'");
      const sp = await p.context().newPage(); await sp.goto(`${BASE}/trip.html?trip=${naraId}`); await sp.waitForSelector('.tp-day li');
      const lis = await sp.$$eval('.tp-day li:not(.pd)', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
      ok(lis.length === 2 && /12:00\s*湯豆腐\s*公車約 25 分/.test(lis[1]) && !/分/.test(lis[0]) && (await sp.locator('.tp-legnote').innerText()).includes('車程是 AI 預估的'),
         '17 v35 分享連結頁：清單只有 2 站（沒有交通卡佔名額），湯豆腐後面列「公車約 25 分」，下方說明車程是 AI 預估：' + JSON.stringify(lis));
      await sp.screenshot({ path: `${SHOTS}/ai_share_leg.png`, fullPage: true }); await sp.close(); }
    await p.waitForTimeout(600);
    ok(await p.locator('#aiTrialAfter').count() === 0 && sql("select string_agg(r.destination||':'||r.free_trial, ',' order by r.created_at) from public.ai_plan_requests r join auth.users u on u.id=r.user_id where u.email='ai.user@example.com' and r.status='generated'") === '京都:true,奈良:false',
       '23 已開通的人產生的行程不佔免費額度，結果畫面也不提試用');
    sql(`update public.feature_flags set value = value || '{"daily_limit":3}' where key='ai_planner'`);
    sql(`update public.feature_flags set value = (value || '{"mode":"waitlist"}') - 'photos' where key='ai_planner'`);
    pageSrv.close(); aiSrv.close();

    ok(errs.length === 0, '9 沒有頁面錯誤 ' + errs.join(' | '));
  } catch (e) { ok(false, 'EXCEPTION ' + e.message); }
  await b.close();
  console.log(results.join('\n'));
  console.log(`${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
