const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try {
  const ctx=await browser.newContext();
  const page=await ctx.newPage();
  const remote=[];
  await page.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();remote.push(route.request().url());return route.abort();});
  await ctx.addInitScript(()=>localStorage.setItem('ts-lang','zh'));
  await page.goto('http://127.0.0.1:8770/demo.html');
  await page.waitForSelector('#skel[hidden]',{state:'attached'});
  assert.equal(await page.locator('.top h1').innerText(),'台南三日旅行 · Demo');
  const card=page.locator('.pc').filter({hasText:'台南孔廟'}).first();
  await card.locator('.visit').waitFor();
  assert.equal(await card.locator('.vu').innerText(),'還沒確認');
  await card.locator('[data-act=visit][data-v=went]').click();
  await card.locator('[data-act=exp]').waitFor();
  await card.locator('[data-act=exp]').click();
  await page.waitForSelector('#expDlg[open]');
  await page.fill('#exStay','75');
  await page.fill('#exQueue','0');
  await page.click('#expForm button.bd');
  await card.locator('.xp:has-text("停留 75 分")').waitFor();
  assert.equal(await card.locator('.xp:has-text("排隊 0 分")').count(),1);
  await page.reload();
  await page.waitForSelector('#skel[hidden]',{state:'attached'});
  await card.locator('.xp:has-text("停留 75 分")').waitFor();
  assert.equal(await card.locator('.xp:has-text("排隊 0 分")').count(),1);
  await card.locator('[data-act=visit][data-v=skipped]').click();
  await card.locator('[data-act=exp]').waitFor({state:'detached'});
  assert.equal(await card.locator('.xp').count(),0);
  await card.locator('[data-act=visit][data-v=skipped]').click();
  await card.locator('.vu').waitFor();
  const result=await page.evaluate(async()=>{
   const ed=window.TS_ED;
   const x=await ed.write('add_item',{p_trip:ed.tripId,p_day:ed.days()[0].id,p_kind:'note',p_title:'Demo persistence'});
   return x.id;
  });
  assert.ok(result);
  await page.reload();
  await page.waitForSelector('#skel[hidden]',{state:'attached'});
  assert.ok(await page.evaluate(()=>window.TS_ED.items().some(i=>i.title==='Demo persistence')));
  assert.equal(remote.filter(u=>/supabase\.co|demo\.invalid/.test(u)).length,0);
  console.log('PASS isolated demo real feedback, clearing, reload persistence and zero backend requests');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
