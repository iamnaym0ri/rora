// Reviewer proof: exact candidate and real Supabase JS parsing, mocked HTTP only.
// All object names and bytes are harmless fixtures. No production connection.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const source = path.resolve(process.argv[2]);
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-not-a-secret';
const rows = Array.from({length:1000}, (_,i) => ({bucket:'rora-media',object_key:`fixture-${i}`}));
let responseRows = [], calls = 0;
globalThis.fetch = async (url) => {
  assert.match(String(url), /^http:\/\/127\.0\.0\.1:9\/rest\/v1\/rpc\/media_object_withholds_v1$/);
  calls++;
  return new Response(JSON.stringify(responseRows), {status:responseRows.length ? 206 : 200,
    headers:{'content-type':'application/json', ...(responseRows.length ? {'content-range':'0-999/1001'} : {})}});
};
const fence = await import(pathToFileURL(path.join(source,'mediaArch/withheldObjects.js')));
const target = {bucket:'rora-media',objectKey:'fixture-1000'};
const out = [];
assert.equal(await fence.isMediaObjectWithheld(target), false);
assert.equal(calls,1);
out.push({control:'default database import works with required fixture configuration',rpcCalls:calls});
fence.__resetWithheldObjectsForTests();
responseRows = rows;
const clipped = await fence.isMediaObjectWithheld(target);
assert.equal(clipped,false);
out.push({reproduction:'1001 active withholds, HTTP cap 1000',httpStatus:206,contentRange:'0-999/1001',targetWithheld:clipped});
fence.__resetWithheldObjectsForTests();
const malformed = await fence.isMediaObjectWithheld(target,{db:{rpc:async()=>({data:null,error:null})}});
assert.equal(malformed,false);
out.push({reproduction:'malformed successful list',targetWithheld:malformed});
fence.__resetWithheldObjectsForTests();
let at = 1000000;
assert.equal(await fence.isMediaObjectWithheld(target,{now:()=>at,db:{rpc:async()=>({data:[{bucket:target.bucket,object_key:target.objectKey}],error:null})}}),true);
at += fence.REFRESH_MS;
const missing = await fence.isMediaObjectWithheld(target,{now:()=>at,db:{rpc:async()=>({data:null,error:{code:'PGRST202'}})}});
assert.equal(missing,false);
out.push({reproduction:'RPC unavailable in schema cache clears previously known withhold',targetWithheld:missing});
fs.writeFileSync(new URL('./fence-reproducer.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify(out,null,2)+'\n');
