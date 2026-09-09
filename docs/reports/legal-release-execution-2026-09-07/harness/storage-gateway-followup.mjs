// Actual provider, synthetic bytes and uniquely named fixture objects only.
import fs from 'node:fs';import {execFileSync} from 'node:child_process';import {createRequire} from 'node:module';import {randomUUID,createHash} from 'node:crypto';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const config=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8'}));
const vars=config.services['6c69ae7e-7a42-40a1-9cf7-45936d7e298c'].variables;
for(const name of ['RORA_MEDIA_REFERENCE_SECRET','SESSION_SECRET','RORA_PUBLIC_MEDIA_ORIGIN','RORA_TRUSTED_STORAGE_ORIGINS']) {
 const item=vars[name];if(item)process.env[name]=typeof item==='string'?item:item.value;
}
const {mediaUrlForObject}=await import('../../../../backend-logic/mediaArch/mediaReference.js');
const {createClient}=require('@supabase/supabase-js');
const client=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const id='legal-proof-'+randomUUID(),key=id+'.png',privateBucket=id;
// Tiny synthetic 1x1 PNG; no real account data or images.
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
const result={observedAt:new Date().toISOString(),fixture:id,bytesSha256:createHash('sha256').update(bytes).digest('hex'),checks:[],cleanup:[]};
const okay=async(label,promise)=>{const r=await promise;if(r.error)throw Object.assign(new Error(label),{code:r.error.code||r.error.statusCode});return r.data;};
async function probe(label,url){
 try{const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'manual'});const body=Buffer.from(await r.arrayBuffer());
 const entry={label,origin:new URL(url).origin,status:r.status,fixtureBytes:createHash('sha256').update(body).digest('hex')===result.bytesSha256,
  cacheControl:r.headers.get('cache-control'),cacheStatus:r.headers.get('cf-cache-status'),age:r.headers.get('age'),etag:r.headers.get('etag')};result.checks.push(entry);return entry;
 }catch(e){result.checks.push({label,error:e.code||e.name});return null;}
}
try{
 await okay('create_private_fixture_bucket',client.storage.createBucket(privateBucket,{public:false,fileSizeLimit:1024}));
 await okay('upload_public_fixture',client.storage.from('rora-media').upload(key,bytes,{contentType:'image/png',cacheControl:'0'}));
 await okay('upload_private_fixture',client.storage.from(privateBucket).upload(key,bytes,{contentType:'image/png',cacheControl:'0'}));
 const origin=env.SUPABASE_URL.replace(/\/$/,'');
 const publicOrigin=`${origin}/storage/v1/object/public/rora-media/${key}`;
 const privateOrigin=`${origin}/storage/v1/object/public/${privateBucket}/${key}`;
 const edge=mediaUrlForObject({bucket:'rora-media',objectKey:key});if(!edge)throw new Error('actual_gateway_signing_configuration_missing');
 await probe('public_origin_before',publicOrigin);await probe('public_gateway_before',edge);await probe('public_gateway_repeat',edge);await probe('private_origin_anonymous',privateOrigin);
 const downloaded=await okay('private_authorized_download',client.storage.from(privateBucket).download(key));
 result.checks.push({label:'private_authorized_download',fixtureBytes:createHash('sha256').update(Buffer.from(await downloaded.arrayBuffer())).digest('hex')===result.bytesSha256});
 await okay('delete_public_fixture',client.storage.from('rora-media').remove([key]));
 await okay('delete_public_fixture_repeat',client.storage.from('rora-media').remove([key]));
 await probe('public_origin_after_delete',publicOrigin);await probe('public_gateway_after_delete',edge);await probe('public_gateway_after_delete_repeat',edge);
 await okay('delete_private_fixture',client.storage.from(privateBucket).remove([key]));
 const removed=await client.storage.from(privateBucket).download(key);result.checks.push({label:'private_authorized_after_delete',denied:Boolean(removed.error)});
 result.completedAt=new Date().toISOString();
}catch(error){result.error={code:error.code||error.name,message:error.message};}
finally{
 for(const bucket of ['rora-media',privateBucket]){const r=await client.storage.from(bucket).remove([key]);result.cleanup.push({action:'remove_fixture_only',bucket,error:r.error?.message||null});}
 const drop=await client.storage.deleteBucket(privateBucket);result.cleanup.push({action:'delete_fixture_bucket',error:drop.error?.message||null});
 fs.writeFileSync(new URL('../storage-gateway-followup.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
}
