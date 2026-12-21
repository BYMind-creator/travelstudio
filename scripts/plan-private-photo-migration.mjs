// Offline migration planner. No network, credentials, or database writes.
// Input: JSON {supabaseUrl, objects:[{name,sha256}], trips:[{id,visibility,cover_url}], items:[{id,trip_id,extra}]}.
// Output: verified copy candidates and conditional reference updates for an administrator.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const prefix='https://travelstudio.invalid/private-photo/';
const pattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
export function plan(input) {
  const base=new URL(input.supabaseUrl);
  if(base.protocol!=='https:' || base.username || base.password) throw Error('invalid_supabase_url');
  const root=base.origin+'/storage/v1/object/public/trip-photos/';
  const trips=new Map(input.trips.map(t=>[t.id,t]));
  const inventory=new Map(input.objects.map(o=>[o.name,o]));
  const references=[], blockers=[], copies=new Map(), usages=new Map();
  function record(tripId,value,target) {
    if(typeof value!=='string'||!value.startsWith(root)) return;
    const path=value.slice(root.length);
    if(!pattern.test(path)){blockers.push({target,reason:'invalid_path'});return;}
    const entry={tripId,path,value,target};
    if(!usages.has(path))usages.set(path,[]);
    usages.get(path).push(entry);
  }
  for(const t of input.trips)record(t.id,t.cover_url,{table:'trips',id:t.id,field:'cover_url'});
  for(const i of input.items)record(i.trip_id,i.extra?.photo_url,{table:'trip_items',id:i.id,field:'extra.photo_url'});
  for(const [path,entries] of usages) {
    const object=inventory.get(path);
    if(!object||!/^[0-9a-f]{64}$/i.test(object.sha256||'')){blockers.push({path,reason:'missing_verified_inventory'});continue;}
    if(entries.some(e=>trips.get(e.tripId)?.visibility!=='private'||path.split('/')[0]!==e.tripId)){blockers.push({path,reason:'public_or_cross_trip_reference'});continue;}
    copies.set(path,{path,sha256:object.sha256,source:'trip-photos',destination:'trip-photos-private'});
    for(const e of entries)references.push({...e.target,expected:e.value,replacement:prefix+path});
  }
  return {version:1,mode:'plan-only',copies:[...copies.values()],references,blockers};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(process.argv.length!==3)throw Error('Usage: node scripts/plan-private-photo-migration.mjs inventory.json');
  console.log(JSON.stringify(plan(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),null,2));
}
