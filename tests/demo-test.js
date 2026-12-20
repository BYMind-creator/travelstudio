const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try {
  const ctx=await browser.newContext();
  const page=await ctx.newPage();
  const remote=[];
  await page.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();remote.push(route.request().url());return route.abort();});
  await page.goto('http://127.0.0.1:8770/demo.html');
  await page.waitForSelector('#skel[hidden]',{state:'attached'});
  assert.equal(await page.locator('.top h1').innerText(),'台南三日旅行 · Demo');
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
  console.log('PASS isolated demo editor and IndexedDB persistence');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
