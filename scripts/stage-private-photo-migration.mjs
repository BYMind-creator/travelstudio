// Copy exported legacy photo files into a staging directory, with SHA-256 verification.
// No network access, no production credentials, no database updates, no source deletion.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const pattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function stage(plan,source,destination) {
  if(plan.version!==1||plan.mode!=='plan-only'||!Array.isArray(plan.copies)) throw Error('invalid_plan');
  const src=await fs.realpath(source);
  await fs.mkdir(destination,{recursive:true});
  const dst=await fs.realpath(destination);
  if(src===dst||dst.startsWith(src+path.sep)||src.startsWith(dst+path.sep)) throw Error('overlapping_directories');
  const verified=[];
  for(const item of plan.copies) {
    if(!pattern.test(item.path)||!/^[0-9a-f]{64}$/i.test(item.sha256)||item.source!=='trip-photos'||item.destination!=='trip-photos-private') throw Error('invalid_copy');
    const from=await fs.realpath(path.join(src,item.path));
    if(!from.startsWith(src+path.sep)) throw Error('unsafe_source');
    const bytes=await fs.readFile(from);
    if(sha(bytes)!==item.sha256.toLowerCase()) throw Error('source_checksum_mismatch:'+item.path);
    const parent=path.join(dst,path.dirname(item.path));
    await fs.mkdir(parent,{recursive:true});
    if(await fs.realpath(parent)!==parent) throw Error('unsafe_destination');
    const to=path.join(dst,item.path);
    try {await fs.writeFile(to,bytes,{flag:'wx'});}
    catch(e){if(e.code!=='EEXIST')throw e;}
    if((await fs.lstat(to)).isSymbolicLink()||sha(await fs.readFile(to))!==sha(bytes)) throw Error('destination_checksum_mismatch:'+item.path);
    verified.push({path:item.path,sha256:sha(bytes)});
  }
  return {version:1,mode:'local-stage',verified,sourceRetained:true,referenceUpdatesApplied:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==5)throw Error('Usage: node scripts/stage-private-photo-migration.mjs plan.json exported-photos staging-directory');
  const plan=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
  console.log(JSON.stringify(await stage(plan,process.argv[3],process.argv[4]),null,2));
}
