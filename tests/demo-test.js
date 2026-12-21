const {chromium}=require('playwright');
const assert=require('node:assert/strict');
require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'../scripts/generate-demo-templates.mjs'),'--check']);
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
  assert.equal(await page.locator('.top h1').innerText(),'台南·安平·奇美');
  const templates=await page.evaluate(()=>window.TS_DEMO_TEMPLATES);
  assert.equal(templates.length,10);
  assert.equal(await page.locator('#demoTemplate option').count(),11);
  let days=0,cards=0,photos=0,notes=0,maps=0,sites=0,bookings=0,nights=0,descs=0;
  for(const s of templates){
   const id='d3600000-0000-4000-8001-'+String(s.sort).padStart(12,'0');
   if(await page.locator('#demoTemplate').inputValue()!==id){await Promise.all([page.waitForURL(u=>u.searchParams.get('trip')===id),page.locator('#demoTemplate').selectOption(id)]);}
   await page.waitForSelector('#skel[hidden]',{state:'attached'});
   const d=await page.evaluate(()=>window.TS_ED.data());
   assert.equal(d.trip.title,s.title);assert.equal(d.trip.cover_url,s.cover);assert.deepEqual(d.trip.share_notes,s.notes);
   assert.equal(d.days.length,s.days.length);
   days+=d.days.length;notes+=d.trip.share_notes.length;
   for(let n=0;n<s.days.length;n++){
    assert.equal(d.days[n].subtitle,s.days[n].subtitle);
    const got=d.items.filter(x=>x.day_id===d.days[n].id).sort((a,b)=>a.sort-b.sort);
    assert.equal(got.length,s.days[n].items.length);
    for(let j=0;j<got.length;j++){const i=got[j],w=s.days[n].items[j];cards++;
     assert.equal(i.title,w.title);assert.equal(i.kind,w.kind);assert.equal(i.start_time,w.start??null);assert.equal(i.is_fixed,w.fixed??false);assert.equal(i.booking_status,w.booking??null);assert.equal(i.booking_url,w.booking_url??null);
     for(const [k,v] of Object.entries({photo_url:w.photo,map_url:w.map,site_url:w.site,desc:w.desc,mode:w.mode,duration:w.duration}))assert.equal(i.extra[k],v);
     if(w.nights){nights++;assert.equal(i.end_day_id,d.days[n+w.nights-1].id)}
     if(w.kind!=='note')assert.ok(w.desc?.trim(), 'Missing template description: '+w.title);
     descs+=!!w.desc;photos+=!!w.photo;maps+=!!w.map;sites+=!!w.site;bookings+=!!w.booking_url;
    }
   }
  }
  assert.deepEqual([days,cards,photos,notes,maps,sites,bookings,nights,descs],[58,264,264,63,146,27,12,7,237]);
  // Keep the existing legacy demo regression; its independent IndexedDB record is preserved.
  await page.goto('http://127.0.0.1:8770/demo.html?trip=d3600000-0000-4000-8000-000000000001');
  await page.waitForSelector('#skel[hidden]',{state:'attached'});
  assert.equal(await page.locator('.top h1').innerText(),'台南三日旅行 · Demo');
  const card=page.locator('.pc').filter({hasText:'台南孔廟'}).first();
  await card.locator('.visit').waitFor();
  assert.equal(await card.locator('.vu').innerText(),'還沒確認');
  await card.locator('[data-act=visit][data-v=went]').click();
  await card.locator('[data-act=exp]').waitFor();
  await card.locator('[data-act=review-rating][data-v="5"]').click();
  await card.locator('[data-act=review-rating][data-v="5"][aria-pressed=true]').waitFor();
  await card.locator('[data-act=review-recommend][data-v="true"]').click();
  await card.locator('[data-act=review-recommend][data-v="true"][aria-pressed=true]').waitFor();
  await card.locator('[data-act=review-rating][data-v="4"]').click();
  await card.locator('[data-act=review-rating][data-v="4"][aria-pressed=true]').waitFor();
  await card.locator('[data-act=review-details]').click();
  await page.fill('#reviewBody','旅後心得測試');
  await page.selectOption('#reviewScope','members');
  await page.locator('#reviewFile').setInputFiles({name:'review.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=','base64')});
  await page.click('#reviewSave');
  await card.locator('.review-entry:has-text("旅後心得測試")').waitFor();
  await card.locator('.review-entry img.review-photo').waitFor();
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
  assert.equal(await card.locator('[data-act=review-rating][data-v="4"][aria-pressed=true]').count(),1);
  assert.equal(await card.locator('.review-entry:has-text("旅後心得測試")').count(),1);
  assert.equal(await card.locator('.review-entry img.review-photo').count(),1);
  assert.equal(await card.locator('[data-act=review-recommend][data-v="true"][aria-pressed=true]').count(),1);
  await card.locator('[data-act=visit][data-v=skipped]').click();
  await card.locator('[data-act=exp]').waitFor({state:'detached'});
  assert.equal(await card.locator('.xp').count(),0);
  assert.equal(await card.locator('.review button[aria-pressed=true]').count(),0);
  assert.equal(await card.locator('.review-star:disabled').count(),5);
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
