// Read-only deployed-site smoke test plus local-only demo mutations.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const BASE='https://travelstudio-v36-demo.vercel.app';
const shots='live-shots';fs.mkdirSync(shots,{recursive:true});
(async()=>{
 const b=await chromium.launch();let failed=0;
 const test=async(name,fn)=>{try{await fn();console.log('PASS '+name)}catch(e){failed++;console.error('FAIL '+name+': '+String(e.message).slice(0,900))}};
 const ctx=await b.newContext({viewport:{width:1280,height:900},locale:'zh-TW'});
 await ctx.addInitScript(()=>{if(location.origin==='https://travelstudio-v36-demo.vercel.app')localStorage.setItem('ts-lang','zh')});
 const p=await ctx.newPage();let errors=[];p.on('pageerror',e=>errors.push(e.message));
 let ids=[];
 try{
 await test('訪客：首頁載入、10 個模板、入口、封面',async()=>{
  await p.goto(BASE+'/index.html#templates',{waitUntil:'domcontentloaded'});
  await p.locator('#templates .pc.tpl').first().waitFor({timeout:25000});
  assert.equal(await p.locator('#templates .pc.tpl').count(),10);
  assert.ok(await p.locator('.tabs [data-nav=templates]').isVisible());
  assert.ok(await p.locator('#tplJump a').isVisible());
  assert.equal(await p.locator('#templates img.tpl-photo').count(),10);
  ids=await p.locator('#templates [data-act=useTpl]').evaluateAll(els=>els.map(e=>e.dataset.id));
  await p.locator('.tabs [data-nav=templates]').click();
  for(const img of await p.locator('#templates img.tpl-photo').all()) await img.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('#templates img.tpl-photo')).every(i=>i.complete),{},{timeout:30000});
  const imgs=await p.locator('#templates img.tpl-photo').evaluateAll(es=>es.map(i=>({url:new URL(i.src).pathname,loaded:i.naturalWidth>0})));
  console.log('COVERS '+JSON.stringify(imgs));
  assert.equal(imgs.filter(i=>i.loaded).length,10,'封面必須實際載入');
  await p.screenshot({path:shots+'/home.png',fullPage:true});
 });
 await test('訪客：原版模板唯讀、日期與景點',async()=>{
  assert.equal(ids.length,10);
  await p.goto(BASE+'/editor.html?trip='+ids[0]+'&mode=read');
  await p.locator('#skel[hidden]').waitFor({state:'attached',timeout:20000});
  assert.match(await p.locator('.top h1').innerText(),/釜山/);
  assert.ok(await p.getByText('海岸列車／天空膠囊列車',{exact:true}).first().isVisible());
  assert.equal(await p.locator('.edit-only:visible').count(),0);
  await p.screenshot({path:shots+'/template-read.png',fullPage:true});
 });
 await test('訪客：全部模板照片網址與實際圖片載入',async()=>{
  assert.equal(ids.length,10);
  const data=await p.evaluate(async ids=>{
   const sb=window.supabase.createClient(window.TS_CONFIG.SUPABASE_URL,window.TS_CONFIG.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
   const out=[];
   for(const id of ids){const {data,error}=await sb.rpc('get_trip',{p_trip:id});if(error)throw Error(error.message);
    for(const url of [data.trip.cover_url,...data.items.map(x=>x.extra?.photo_url)].filter(Boolean))out.push(url);
    if(data.items.some(x=>['stay_min','queue_min','visited_at','visit_by'].some(k=>k in x)))throw Error('private feedback leaked');
   }
   return out;
  },ids);
  assert.equal(data.length,48);
  const checks=await p.evaluate(async urls=>{return Promise.all(urls.map(url=>new Promise(resolve=>{const im=new Image();const timer=setTimeout(()=>resolve({url:new URL(url).pathname,loaded:false}),18000);im.onload=()=>{clearTimeout(timer);resolve({url:new URL(url).pathname,loaded:im.naturalWidth>0})};im.onerror=()=>{clearTimeout(timer);resolve({url:new URL(url).pathname,loaded:false})};im.src=url})))},data);
  console.log('PHOTOS '+JSON.stringify({total:checks.length,loaded:checks.filter(x=>x.loaded).length,failed:checks.filter(x=>!x.loaded)}));
  assert.equal(checks.filter(x=>x.loaded).length,48,'原始48張圖片均可讀取');
 });
 await test('手機：模板選單與無橫向溢出',async()=>{
  const m=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-TW'});
  await m.addInitScript(()=>{if(location.origin==='https://travelstudio-v36-demo.vercel.app')localStorage.setItem('ts-lang','zh')});const pg=await m.newPage();
  try{await pg.goto(BASE+'/index.html');await pg.locator('#templates .pc.tpl').first().waitFor({timeout:25000});await pg.locator('#menuBtn').click();await pg.locator('#menuPanel [data-nav=templates]').click();assert.equal(await pg.locator('#templates .pc.tpl').count(),10);assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await pg.screenshot({path:shots+'/mobile.png',fullPage:true})}finally{await m.close()}
 });
 await test('訪客：套用模板觸發登入與 Google 授權',async()=>{
  await p.goto(BASE+'/index.html');await p.locator('#templates [data-act=useTpl]').first().click({timeout:20000});
  await p.locator('#authDlg [data-auth=google]').waitFor({timeout:10000});
  // Stop at the Google origin; do not authenticate, transmit credentials or create accounts.
  let google=false;
  await p.route('https://accounts.google.com/**',r=>{google=true;return r.abort()});
  const response=p.waitForResponse(r=>r.url().includes('/auth/v1/authorize')&&r.url().includes('provider=google'),{timeout:15000});
  await p.locator('#authDlg [data-auth=google]').click();
  const r=await response;console.log('GOOGLE_AUTHORIZE_STATUS '+r.status());
  assert.ok(r.status()>=300&&r.status()<400,'OAuth must redirect, not return validation error');
  await p.waitForFunction(()=>document.readyState==='complete',{},{timeout:10000}).catch(()=>{});
 });
 await test('免登入 Demo：Real Feedback、重新整理、清除',async()=>{
  const dc=await b.newContext({viewport:{width:390,height:844},locale:'zh-TW'});await dc.addInitScript(()=>{if(location.origin==='https://travelstudio-v36-demo.vercel.app')localStorage.setItem('ts-lang','zh')});
  const pg=await dc.newPage(),remote=[];pg.on('request',r=>{if(/supabase\.co|demo\.invalid/.test(r.url()))remote.push(r.url())});
  try{await pg.goto(BASE+'/demo.html?trip=d3600000-0000-4000-8000-000000000001');await pg.locator('#skel[hidden]').waitFor({state:'attached',timeout:20000});const c=pg.locator('.pc').filter({hasText:'台南孔廟'}).first();
   assert.equal(await c.locator('.vu').innerText(),'還沒確認');await c.locator('[data-act=visit][data-v=went]').click();await c.locator('[data-act=exp]').click();await pg.fill('#exStay','75');await pg.fill('#exQueue','0');await pg.click('#expForm button.bd');await c.locator('.xp:has-text("停留 75 分")').waitFor();
   await pg.reload();await c.locator('.xp:has-text("停留 75 分")').waitFor();assert.equal(await c.locator('.xp:has-text("排隊 0 分")').count(),1);await pg.screenshot({path:shots+'/demo-feedback.png',fullPage:true});await c.locator('[data-act=visit][data-v=skipped]').click();await c.locator('[data-act=exp]').waitFor({state:'detached'});assert.equal(await c.locator('.xp').count(),0);assert.equal(remote.length,0);
  }finally{await dc.close()}
 });
 console.log('PAGE_ERRORS '+JSON.stringify(errors));if(errors.length)failed++;
 }finally{await b.close()}
 if(failed){console.error('LIVE_SMOKE_FAILED '+failed);process.exitCode=1}else console.log('LIVE_SMOKE_PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
