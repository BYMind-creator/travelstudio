import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {stage} from '../scripts/stage-private-photo-migration.mjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'ts-photo-stage-'));
try {
 const source=path.join(root,'source'), destination=path.join(root,'destination');
 const trip='f3600000-0000-4000-8000-000000000010';
 const name=trip+'/photo.jpg', bytes=Buffer.from('test fixture');
 const digest=createHash('sha256').update(bytes).digest('hex');
 await fs.mkdir(path.join(source,trip),{recursive:true});
 await fs.writeFile(path.join(source,name),bytes);
 const plan={version:1,mode:'plan-only',copies:[{path:name,sha256:digest,source:'trip-photos',destination:'trip-photos-private'}]};
 const report=await stage(plan,source,destination);
 assert.equal(report.verified.length,1);
 assert.deepEqual(await fs.readFile(path.join(destination,name)),bytes);
 assert.deepEqual(await fs.readFile(path.join(source,name)),bytes);
 assert.equal((await stage(plan,source,destination)).verified.length,1);
 await assert.rejects(stage({...plan,copies:[{...plan.copies[0],sha256:'0'.repeat(64)}]},source,destination),/source_checksum_mismatch/);
 await fs.writeFile(path.join(destination,name),'different');
 await assert.rejects(stage(plan,source,destination),/destination_checksum_mismatch/);
 assert.equal(await fs.readFile(path.join(destination,name),'utf8'),'different');
 await assert.rejects(stage(plan,source,source),/overlapping_directories/);
 console.log('PASS photo staging copy, repeat, checksum, collision and source preservation');
} finally {await fs.rm(root,{recursive:true,force:true});}
