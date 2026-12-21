/* Isolated demo adapter. No network, no Supabase credentials, no production auth. */
(function(){
'use strict';
const legacyTrip='d3600000-0000-4000-8000-000000000001',user='d3600000-0000-4000-8000-000000000002';
const templates=window.TS_DEMO_TEMPLATES;
const idFor=s=>'d3600000-0000-4000-8001-'+String(s.sort).padStart(12,'0');
const url=new URL(location.href), requested=url.searchParams.get('trip');
const spec=templates.find(s=>idFor(s)===requested)||templates.find(s=>s.place_slug==='tnn');
const trip=requested===legacyTrip?legacyTrip:idFor(spec);
const storageKey=trip===legacyTrip?'trip':'template:'+trip;
if(requested!==trip){url.searchParams.set('trip',trip);history.replaceState(null,'',url);}
const uid=()=>globalThis.crypto?.randomUUID?.() || 'demo-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const copy=x=>JSON.parse(JSON.stringify(x));
const date=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
function item(day,kind,title,sort=0){return {id:uid(),trip_id:trip,day_id:day,kind,title,sort,extra:{},field_versions:{},currency:'TWD',cost_basis:'per_person',booking_status:'none_needed',visit_status:'unknown',is_fixed:false};}
function state(title,destination,days,items,notes=[],cover=null){
 return {role:'owner',me:user,is_anonymous:false,trip:{id:trip,title,destination_text:destination,start_date:days[0].date,end_date:days.at(-1).date,visibility:'private',base_currency:'TWD',party_size:'2',share_notes:notes,cover_url:cover,share_theme:'paper'},days,items,memos:[],stamp_types:[],item_stamps:[],members:[{user_id:user,nickname:'體驗旅人',role:'owner',is_me:true}],receipts:{}};
}
function seed(){
 if(trip===legacyTrip){
  const days=Array.from({length:3},(_,i)=>({id:uid(),trip_id:trip,day_index:i+1,date:date(i),subtitle:['老城散步','海邊小旅行','咖啡與紀念品'][i]}));
  const items=[item(days[0].id,'place','台南孔廟'),item(days[0].id,'food','牛肉湯',1),item(days[1].id,'place','安平古堡'),item(days[2].id,'food','咖啡時光')];
  Object.assign(items[0],{start_time:'10:00',end_time:'11:00',extra:{desc:'範例行程，可自由修改。'}});
  Object.assign(items[1],{start_time:'12:00',est_max_minor:250});
  return state('台南三日旅行 · Demo','台南',days,items);
 }
 const days=spec.days.map((d,n)=>({id:uid(),trip_id:trip,day_index:n+1,date:date(n),subtitle:d.subtitle}));
 const items=spec.days.flatMap((d,n)=>d.items.map((s,j)=>{
  const x=item(days[n].id,s.kind,s.title,j);
  x.start_time=s.start??null;x.is_fixed=s.fixed??false;x.booking_status=s.booking??null;
  x.booking_url=s.booking_url??null;
  if(s.nights)x.end_day_id=days[n+s.nights-1]?.id??null;
  for(const [k,v] of Object.entries({photo_url:s.photo,map_url:s.map,site_url:s.site,desc:s.desc,mode:s.mode,duration:s.duration}))if(v!=null)x.extra[k]=v;
  return x;
 }));
 const destinations={pus:'釜山',hkg:'香港',sel:'首爾',tyo:'東京',osa:'大阪',bkk:'曼谷',tnn:'台南'};
 const d=state(spec.title,spec.dest||destinations[spec.place_slug]||spec.title,days,items,copy(spec.notes||[]),spec.cover||null);
 d.stamp_types=[{id:uid(),label:'必去',ink:'red',sort:1,is_default:true},{id:uid(),label:'雨天備案',ink:'purple',sort:2,is_default:true}];
 return d;
}
function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('travelstudio-demo-v36',1);r.onupgradeneeded=()=>r.result.createObjectStore('demo');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function transaction(fn){const d=await db();try{return await new Promise((resolve,reject)=>{const tx=d.transaction('demo','readwrite'),s=tx.objectStore('demo');let result;const r=s.get(storageKey);r.onsuccess=()=>{try{const state=r.result||seed();result=fn(state);s.put(state,storageKey);}catch(e){tx.abort();reject(e);}};tx.oncomplete=()=>resolve(copy(result??null));tx.onabort=tx.onerror=()=>reject(tx.error||Error('demo_storage'));});}finally{d.close();}}
function action(d,name,a){
 const find=id=>{const x=d.items.find(x=>x.id===id);if(!x)throw Error('not_found');return x;};
 const day=id=>{const x=d.days.find(x=>x.id===id);if(!x)throw Error('not_found');return x;};
 switch(name){
 case 'get_trip':{const {receipts,...view}=d;for(const i of view.items){if(!i.reviews&& (i.rating!=null||i.recommended!=null))i.reviews=[{id:uid(),mine:true,rating:i.rating??null,recommended:i.recommended??null,visibility:'members'}];}return view;}
 case 'editor_write_once':if(Object.hasOwn(d.receipts,a.p_operation))return d.receipts[a.p_operation];{const r=action(d,a.p_action,a.p_args);d.receipts[a.p_operation]=copy(r??null);return r;}
 case 'add_item':{day(a.p_day);const x=item(a.p_day,a.p_kind,a.p_title,d.items.filter(i=>i.day_id===a.p_day).length);d.items.push(x);return x;}
 case 'update_item':{const x=find(a.p_item);Object.assign(x,a.p_patch);if(x.kind==='note'){x.rating=null;x.recommended=null;x.reviews=[];x.reviews=[];}for(const k of Object.keys(a.p_patch))x.field_versions[k]=(x.field_versions[k]||0)+1;return {item:x,conflicts:[]};}
 case 'delete_item':d.items=d.items.filter(x=>x.id!==a.p_item);d.memos=d.memos.filter(x=>x.item_id!==a.p_item);return true;
 case 'duplicate_item':{const x={...copy(find(a.p_item)),id:uid(),visit_status:'unknown',visited_at:null,stay_min:null,queue_min:null,rating:null,recommended:null,reviews:[],actual_minor:null};x.sort+=0.5;d.items.push(x);return x;}
 case 'move_item':{const x=find(a.p_item);day(a.p_day);const list=d.items.filter(i=>i.day_id===a.p_day&&i.id!==x.id).sort((a,b)=>a.sort-b.sort);x.day_id=a.p_day;list.splice(Math.max(0,a.p_index),0,x);list.forEach((i,n)=>i.sort=n);return true;}
 case 'set_visit':{const x=find(a.p_item);if(!['went','skipped','unknown'].includes(a.p_status))throw Error('invalid_status');if(a.p_status==='went'){if(x.visit_status!=='went'||!x.visited_at)x.visited_at=new Date().toISOString();}else{x.visited_at=null;x.stay_min=null;x.queue_min=null;x.rating=null;x.recommended=null;x.reviews=[];}x.visit_status=a.p_status;if(a.p_actual_minor!=null)x.actual_minor=a.p_actual_minor;return x;}
 case 'set_review':{const x=find(a.p_item),v=a.p_value??null;if(x.kind==='note')throw Error('invalid_kind');if(x.visit_status!=='went')throw Error('not_visited');let r=(x.reviews||[]).find(r=>r.mine)||{id:uid(),mine:true,rating:x.rating??null,recommended:x.recommended??null,visibility:'private'};
 if(a.p_field==='clear'){x.reviews=[];x.rating=null;x.recommended=null;return x;}
 if(a.p_field==='rating'){if(v!==null&&(!Number.isInteger(v)||v<1||v>5))throw Error('invalid_rating');r.rating=v;}else if(a.p_field==='recommended'){if(v!==null&&typeof v!=='boolean')throw Error('invalid_recommendation');r.recommended=v;}else if(a.p_field==='details'){if(!v||typeof v.body!=='string'||v.body.length>1000||!['private','members','public'].includes(v.visibility))throw Error('invalid_review');r.body=v.body.trim()||null;r.visibility=v.visibility;r.photo_data=v.photo_data||null;r.photo_path=null;}else throw Error('invalid_field');
 x.reviews=[r];x.rating=r.rating;x.recommended=r.recommended;return x;}
 case 'set_experience':{const x=find(a.p_item),st=a.p_stay_min??null,qu=a.p_queue_min??null;if(x.kind==='note')throw Error('invalid_kind');if(x.visit_status!=='went')throw Error('not_visited');if((st!==null&&(!Number.isInteger(st)||st<1||st>1440))||(qu!==null&&(!Number.isInteger(qu)||qu<0||qu>600)))throw Error('invalid_minutes');x.stay_min=st;x.queue_min=qu;return x;}
 case 'add_memo':{find(a.p_item);const m={id:uid(),item_id:a.p_item,body:a.p_body,author:'體驗旅人',mine:true,created_at:new Date().toISOString()};d.memos.push(m);return m;}
 case 'delete_memo':d.memos=d.memos.filter(m=>m.id!==a.p_memo);return true;
 case 'set_day_subtitle':day(a.p_day).subtitle=a.p_text;return true;
 case 'add_day':{const n=d.days.length;const last=new Date(d.trip.end_date+'T12:00:00Z');last.setUTCDate(last.getUTCDate()+1);d.trip.end_date=last.toISOString().slice(0,10);const x={id:uid(),trip_id:trip,day_index:n+1,date:d.trip.end_date,subtitle:''};d.days.push(x);return x;}
 case 'remove_day':if(d.days.length<=1)throw Error('invalid_day');d.days=d.days.filter(x=>x.id!==a.p_day);d.items=d.items.filter(x=>x.day_id!==a.p_day);d.days.forEach((x,n)=>x.day_index=n+1);d.trip.start_date=d.days[0].date;d.trip.end_date=d.days.at(-1).date;return true;
 case 'update_trip':Object.assign(d.trip,a.p_patch);return d.trip;
 case 'create_stamp_type':{const x={id:uid(),label:a.p_label,ink:a.p_ink};d.stamp_types.push(x);return x;}
 case 'delete_stamp_type':d.stamp_types=d.stamp_types.filter(x=>x.id!==a.p_stamp);d.item_stamps=d.item_stamps.filter(x=>x.stamp_type_id!==a.p_stamp);return true;
 case 'toggle_stamp':{const i=d.item_stamps.findIndex(x=>x.item_id===a.p_item&&x.stamp_type_id===a.p_stamp);if(i>=0)d.item_stamps.splice(i,1);else d.item_stamps.push({item_id:a.p_item,stamp_type_id:a.p_stamp});return true;}
 case 'set_share_page':Object.assign(d.trip,{share_subtitle:a.p_subtitle,share_notes:a.p_notes,share_theme:a.p_theme});return d.trip;
 case 'touch_activity':case 'log_event':return true;
 case 'export_my_data':return d;
 default:throw Error('demo_unavailable');
 }
}
const session={user:{id:user,email:'demo@example.invalid',is_anonymous:false}};
window.TS_CONFIG={SUPABASE_URL:'https://demo.invalid',SUPABASE_ANON_KEY:'demo-only',PRIVATE_PHOTOS:false,EDITOR_PATH:'demo.html',CONTACT_EMAIL:'demo@example.invalid'};
window.supabase={createClient:()=>({
 auth:{getSession:async()=>({data:{session}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 rpc:async(name,args)=>{try{return {data:await transaction(d=>action(d,name,args||{})),error:null};}catch(e){return {data:null,error:{message:e.message}};}},
 channel:()=>{const c={on:()=>c,subscribe:()=>c,track:async()=>{},presenceState:()=>({})};return c;},
 storage:{from:()=>({upload:async()=>({error:{message:'demo_unavailable'}}),createSignedUrl:async()=>({error:{message:'demo_unavailable'}})})}
})};
const picker=document.getElementById('demoTemplate');
for(const t of templates){const o=document.createElement('option');o.value=idFor(t);o.textContent=t.title+' · '+t.days.length+' 天';picker.appendChild(o);}
const legacy=document.createElement('option');legacy.value=legacyTrip;legacy.textContent='舊版體驗行程（保留本機資料）';picker.appendChild(legacy);
picker.value=trip;
picker.addEventListener('change',()=>{const next=new URL(location.href);next.searchParams.set('trip',picker.value);next.searchParams.delete('mode');next.hash='';location.assign(next.href);});
window.TS_DEMO=true;
})();
