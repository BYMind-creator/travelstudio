/* Restored original v36 browser scenarios with strict checks; CI uses the isolated shim. */
(async function(){
const {chromium}=require('playwright');
const {execSync}=require('child_process');
const assert=require('node:assert/strict');
const BASE='http://127.0.0.1:8770',SHOTS=process.argv[2]||'.';
const psql=sql=>execSync('su postgres -c "psql -h /tmp -p 55432 -d tse2e -At -q -v ON_ERROR_STOP=1"',{input:sql}).toString().trim();
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const tok=u=>`${b64({alg:'none',typ:'JWT'})}.${b64({sub:u.id,role:'authenticated',email:u.email,is_anonymous:false,exp:4102444800})}.x`;
const OWNER={id:'fb000000-0000-4000-8000-000000000001',email:'fb-owner@gmail.com'},VIEWER={id:'fb000000-0000-4000-8000-000000000002',email:'fb-viewer@gmail.com'},PASSER={id:'fb000000-0000-4000-8000-000000000003',email:'fb-passer@gmail.com'};
async function rpc(u,fn,args){const r=await fetch(`${BASE}/rest/v1/rpc/${fn}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok(u),apikey:'test-anon-key'},body:JSON.stringify(args||{})});const j=await r.json();if(!r.ok)throw Error(fn+': '+JSON.stringify(j));return j;}
const row=(id,cols)=>psql(`select ${cols} from public.trip_items where id = '${id}'`);
let count=0;const ok=(c,n)=>{assert.ok(c,n);count++;console.log('PASS '+n);};
psql(`insert into auth.users(id,email,is_anonymous,raw_user_meta_data) values ('${OWNER.id}','${OWNER.email}',false,'{"full_name":"小葉"}'),('${VIEWER.id}','${VIEWER.email}',false,'{"name":"小觀"}'),('${PASSER.id}','${PASSER.email}',false,'{"name":"路人"}') on conflict(id) do nothing;`);
for(const u of [OWNER,VIEWER,PASSER])await rpc(u,'record_consent',{p_stats:true,p_marketing:false});
const tripId=await rpc(OWNER,'create_trip',{p_title:'東京散步',p_place_id:psql("select id from public.places where slug='tyo'"),p_dest_text:'東京',p_start:psql('select current_date'),p_end:psql('select current_date+2'),p_party:'2'});
const d1=psql(`select id from public.trip_days where trip_id='${tripId}' and day_index=1`);
const a=(await rpc(OWNER,'add_item',{p_trip:tripId,p_day:d1,p_kind:'place',p_title:'淺草寺'})).id,b=(await rpc(OWNER,'add_item',{p_trip:tripId,p_day:d1,p_kind:'food',p_title:'一蘭拉麵'})).id;
await rpc(OWNER,'set_visibility',{p_trip:tripId,p_visibility:'link'});
const invite=await rpc(OWNER,'create_invite',{p_trip:tripId,p_kind:'view'});
await rpc(VIEWER,'join_invite',{p_token:invite,p_nickname:'小觀'});
const browser=await chromium.launch();const card=id=>`#item-${id}`;
async function pageAs(u,lang='zh',viewport={width:1280,height:900}){const ctx=await browser.newContext({viewport});const session={access_token:tok(u),refresh_token:'r',token_type:'bearer',expires_in:31536000,expires_at:4102444800,user:{id:u.id,aud:'authenticated',role:'authenticated',email:u.email,is_anonymous:false,app_metadata:{},user_metadata:{},identities:[]}};await ctx.addInitScript(s=>localStorage.setItem('sb-127-auth-token',s),JSON.stringify(session));await ctx.addInitScript(l=>localStorage.setItem('ts-lang',l),lang);const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto(`${BASE}/editor.html?trip=${tripId}`);await p.waitForSelector('#skel[hidden]',{state:'attached'});return p;}
try{
const p=await pageAs(OWNER);
await p.waitForSelector(`${card(a)} .visit`);
ok(await p.locator(`${card(a)} .visit .vu`).innerText()==='還沒確認','1 未標記顯示還沒確認');
ok(await p.locator(`${card(a)} [data-act=exp]`).count()===0,'1 未標記無體驗按鈕');
await p.click(`${card(a)} [data-act=visit][data-v=went]`);await p.waitForSelector(`${card(a)} [data-act=exp]`);
ok(await p.locator(`${card(a)} .vu`).count()===0,'2 去了不顯示未知');
ok(row(a,`visited_at is not null and visit_by='${OWNER.id}'`)==='t','2 到訪時間與標記者');
await p.click(`${card(a)} [data-act=exp]`);await p.waitForSelector('#expDlg[open]');
ok(await p.locator('#exTitle').innerText()==='這站待了多久？','3 對話框標題');
await p.fill('#exStay','75');await p.fill('#exQueue','15');await p.click('#expForm button.bd');await p.waitForSelector(`${card(a)} .xp:has-text("停留 75 分")`);
ok(await p.locator(`${card(a)} .xp:has-text("排隊 15 分")`).count()===1,'3 卡片顯示停留排隊');
ok(row(a,"stay_min || '/' || queue_min")==='75/15','3 資料庫儲存');
await p.screenshot({path:`${SHOTS}/feedback-1-card.png`});
await p.click(`${card(a)} [data-act=exp]`);await p.waitForSelector('#expDlg[open]');
ok(await p.inputValue('#exStay')==='75','4 再開啟帶入原值');
await p.fill('#exStay','0');await p.click('#expForm button.bd');ok(await p.locator('#exErr').isVisible(),'4 停留0拒絕');
await p.fill('#exStay','30');await p.fill('#exQueue','700');await p.click('#expForm button.bd');ok(await p.locator('#exErr').isVisible()&&await p.locator('#expDlg[open]').count()===1,'4 排隊700拒絕');
ok(row(a,'stay_min')==='75','4 無錯誤寫入');
await p.fill('#exStay','40');await p.fill('#exQueue','');await p.click('#expForm button.bd');await p.waitForSelector(`${card(a)} .xp:has-text("停留 40 分")`);
ok(await p.locator(`${card(a)} .xp:has-text("排隊")`).count()===0,'5 清空排隊');
ok(row(a,"stay_min || '/' || coalesce(queue_min::text,'null')")==='40/null','5 資料庫排隊為空');
await p.click(`${card(a)} [data-act=visit][data-v=skipped]`);await p.waitForSelector(`${card(a)} [data-act=exp]`,{state:'detached'});
ok(await p.locator(`${card(a)} .xp`).count()===0,'6 沒去清除顯示');
ok(row(a,'stay_min is null and queue_min is null and visited_at is null')==='t','6 沒去清除資料');
await p.click(`${card(a)} [data-act=visit][data-v=skipped]`);await p.waitForSelector(`${card(a)} .vu`);ok(row(a,'visit_status')==='unknown','6 再按回未知');
await rpc(OWNER,'set_visit',{p_item:b,p_status:'went'});await rpc(OWNER,'set_experience',{p_item:b,p_stay_min:50,p_queue_min:30});
ok(p.errs.length===0,'6 無JS錯誤: '+p.errs.join(' | '));await p.context().close();
const v=await pageAs(VIEWER);await v.waitForSelector(`${card(b)} .xp:has-text("停留 50 分")`);ok(await v.locator(`${card(b)} [data-act=exp]`).count()===0,'7 僅檢視有資料無按鈕');await v.context().close();
const gb=(await rpc(PASSER,'get_trip',{p_trip:tripId})).items.find(i=>i.id===b);ok(!['stay_min','queue_min','visited_at','visit_by'].some(k=>k in gb),'8 非成員無體驗欄位');
const ob=(await rpc(OWNER,'get_trip',{p_trip:tripId})).items.find(i=>i.id===b);ok(ob.stay_min===50&&ob.queue_min===30&&!('visit_by' in ob),'8 成員資料遮蔽標記者');
const e=await pageAs(OWNER,'en',{width:390,height:844});await e.waitForSelector(`${card(b)} .xp:has-text("Stayed 50 min")`);
ok(await e.locator(`${card(a)} .vu`).innerText()==='Not checked yet','9 英文未知');
await e.click(`${card(b)} [data-act=exp]`);await e.waitForSelector('#expDlg[open]');ok(await e.locator('#exTitle').innerText()==='How long were you here?','9 英文視窗');const box=await e.locator('#expDlg').boundingBox();ok(box&&box.width<=390,'9 手機視窗');await e.screenshot({path:`${SHOTS}/feedback-2-mobile-en.png`});ok(e.errs.length===0,'9 無JS錯誤');await e.context().close();
ok(psql(`select count(*) from public.domain_events where name='item_experience' and trip_id='${tripId}'`)==='3','10 事件只記成功操作');
ok(psql(`select count(*) from public.domain_events where name='item_experience' and trip_id='${tripId}' and props::text ~ '淺草|一蘭|75|40'`)==='0','10 事件無名稱及數值');
console.log(count+'/'+count+' passed');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
