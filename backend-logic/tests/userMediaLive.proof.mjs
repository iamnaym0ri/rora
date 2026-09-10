// Explicit synthetic production check. Credentials stay outside the repository.
import fs from 'node:fs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import pg from 'pg';
import dotenv from 'dotenv';
if(process.env.RORA_LIVE_MEDIA_PROOF!=='synthetic-authorized')throw new Error('explicit_synthetic_live_proof_required');
Object.assign(process.env,dotenv.parse(fs.readFileSync(new URL('../.env',import.meta.url))));
Object.assign(process.env,JSON.parse(fs.readFileSync('/tmp/rora-current-media-runtime.json')));
const {uploadToBucket}=await import('../shared/mediaUpload.js');
const {stageMediaUpload}=await import('../shared/stagedMediaUpload.js');
const {supabaseAdmin}=await import('../shared/supabaseAdmin.js');
const fixture=JSON.parse(fs.readFileSync('/tmp/rora-user-media-live-fixture.json'));
const db=new pg.Client({connectionString:process.env.DATABASE_URL,statement_timeout:15000});
const report={observedAt:new Date().toISOString(),scope:'new backend upload helper against current VPS; publication via PostgreSQL; byte delivery through deployed API/CDN; synthetic media only',checks:[],deliveries:[]};
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function crc32(bytes){let v=0xffffffff;for(const b of bytes){v^=b;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);}return(v^0xffffffff)>>>0;}
function png(red){const chunk=(type,bytes)=>{const t=Buffer.from(type),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(bytes.length);crc.writeUInt32BE(crc32(Buffer.concat([t,bytes])));return Buffer.concat([size,t,bytes,crc]);};const h=Buffer.alloc(13);h.writeUInt32BE(48,0);h.writeUInt32BE(32,4);h[8]=8;h[9]=6;const raw=Buffer.alloc(32*193);for(let y=0;y<32;y++)for(let x=0;x<48;x++){const at=y*193+1+x*4;raw[at]=red;raw[at+1]=x*4;raw[at+2]=y*6;raw[at+3]=255;}return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
async function observe(url,expected){const r=await fetch(url,{signal:AbortSignal.timeout(15000)}),bytes=Buffer.from(await r.arrayBuffer());const result={url,status:r.status,cache:r.headers.get('cf-cache-status'),cacheControl:r.headers.get('cache-control'),sha256:r.ok?digest(bytes):null};report.deliveries.push(result);if(expected){assert.equal(r.status,200);assert.equal(result.sha256,digest(expected));}return result;}
try{
 await db.connect();const bucket=await supabaseAdmin.storage.getBucket('rora-media');assert.equal(bucket.error,null);assert.equal(bucket.data.public,false);
 for(const [index,red] of [160,224].entries()){
  const bytes=png(red),file={buffer:bytes,size:bytes.length,mimetype:'image/png',originalname:'synthetic.png',roraUploadAttempt:crypto.randomUUID()};
  const args={file,bucket:'rora-media',folder:`users/${fixture.userId}/pfp`,ownerId:fixture.userId,audience:'profile'};
  if(index===0){await assert.rejects(stageMediaUpload(args,{storage:supabaseAdmin.storage,rpc:async()=>({error:new Error('injected registration failure')})}),e=>e.code==='media_upload_incomplete');report.checks.push('injected registration rejection returned an error before any upload');}
  const object=await uploadToBucket(args);const again=await uploadToBucket(args);assert.equal(object.mediaId,again.mediaId);
  fixture.media ||= [];fixture.media.push(object);fs.writeFileSync('/tmp/rora-user-media-live-fixture.json',JSON.stringify(fixture),{mode:0o600});
  await db.query('UPDATE user_profiles SET profile_picture=$1 WHERE user_id=$2',[object.publicUrl,fixture.userId]);
  const inventory=(await db.query('SELECT status,rights_status FROM media_upload_stages WHERE object_id=$1',[object.mediaId])).rows[0];assert.equal(inventory.status,'published');assert.equal(inventory.rights_status,'unknown');
  assert.equal((await db.query('SELECT count(*)::int n FROM media_delivery_reviews WHERE object_id=$1',[object.mediaId])).rows[0].n,0);
  const url=object.publicUrl;await observe(url,bytes);let hit;
  for(let i=0;i<4;i++){hit=await observe(url,bytes);if(hit.cache==='HIT')break;}
  assert.equal(hit.cache,'HIT');await observe(url+'?v=synthetic-proof',bytes);const variant=await observe(url+'?v=synthetic-proof',bytes);assert.equal(variant.cache,'HIT');report.checks.push(index===0?'fresh ordinary upload finalized without review and reached CDN HIT':'replacement finalized without review and reached CDN HIT');
 }
 await db.query('UPDATE user_profiles SET profile_picture=NULL WHERE user_id=$1',[fixture.userId]);
 report.revokedGeneration=(await db.query('SELECT generation FROM media_cache_invalidation')).rows[0].generation;
 report.state='uploaded_and_revoked_waiting_for_durable_purge';
}catch(error){report.error={code:error.code||error.message};process.exitCode=1;}
finally{await db.end();fs.writeFileSync(new URL('../../docs/reports/user-media-copyright-2026-09-10/live-media-proof.json',import.meta.url),JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify({state:report.state,checks:report.checks,error:report.error})+'\n');}
