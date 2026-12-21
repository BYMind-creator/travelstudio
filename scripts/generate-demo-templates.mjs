// Regenerate the offline Demo catalog from the authoritative seed files.
import fs from 'node:fs';
const read=name=>fs.readFileSync(new URL('../supabase/seed/'+name,import.meta.url),'utf8');
const specs=[...read('templates.sql').matchAll(/\$j\$\s*([\s\S]*?)\s*\$j\$::jsonb/g)].map(m=>JSON.parse(m[1]));
const records=s=>JSON.parse(s.match(/jsonb_to_recordset\('([\s\S]*?)'::jsonb\)/)[1].replace(/''/g,"'"));
function enrich(rows,fn){for(const w of rows){const spec=specs.find(s=>s.title===w.trip);const item=spec?.days[w.day-1]?.items[w.sort];if(!item||item.title!==w.title)throw Error('source mismatch: '+w.title);fn(item,w)}}
enrich(records(read('template-details.sql')),(i,w)=>{if(w.nights!==null)i.nights=w.nights;if(w.mode!==null)i.mode=w.mode;if(w.duration!==null)i.duration=w.duration});
enrich(records(read('template-reference-info.sql')),(i,w)=>{for(const k of ['map','site','booking','desc'])if(w[k]!==null)i[k==='booking'?'booking_url':k]=w[k]});
enrich(records(read('template-photo-fill.sql')),(i,w)=>{if(!i.photo)i.photo=w.photo});
const output='/* Generated from supabase/seed/{templates,template-details,template-reference-info,template-photo-fill}.sql. Do not edit manually. */\nwindow.TS_DEMO_TEMPLATES='+JSON.stringify(specs)+';\n';
const path=new URL('../web/assets/demo-templates.js',import.meta.url);
if(process.argv.includes('--check')){if(fs.readFileSync(path,'utf8')!==output)throw Error('Demo catalog is stale; run node scripts/generate-demo-templates.mjs');}
else fs.writeFileSync(path,output);
