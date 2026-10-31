import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8').replace(/^\uFEFF/,''));
const hash=b=>createHash('sha256').update(b).digest('hex');
const operation='5d6d1532-5d68-4f86-bc34-35f5664b096d';
// Minimise the passive capture to the test operation; discard unrelated response metadata.
for(const name of ['send-receipt.json','remove-receipt.json']){
 const receipt=read(name);
 receipt.requests=receipt.requests.filter(r=>r.path.includes(operation)||/^\/rora\/main\/messages\/send(?:-staged)?$/.test(r.path));
 receipt.minimisation='Only the test operation and publish endpoint retained; no headers, secrets, media URLs or unrelated message metadata';
 writeFileSync(new URL(name,import.meta.url),JSON.stringify(receipt,null,2)+'\n');
}
const before=read('preservation-before.json'),after=read('preservation-after.json'),send=read('send-receipt.json'),remove=read('remove-receipt.json');
assert.deepEqual(before.accounts,[30]);assert.deepEqual(after.accounts,[30]);
const originals=before.rows.filter(r=>r.key!=='draft:message:main:2');assert.equal(originals.length,4);
for(const row of originals)assert.deepEqual(after.rows.find(r=>r.key===row.key),row);
assert.deepEqual(after.rows.map(r=>r.key).sort(),before.rows.map(r=>r.key).sort());
assert.equal(after.drafts,5);assert.equal(after.actions,0);assert.equal(after.mutations,0);
assert.deepEqual(after.dmEnvelope,{textEmpty:true,replyEmpty:true,files:0,selection:0,gifHint:false});
assert.deepEqual(after.cookies,before.cookies);
assert.deepEqual(after.storage.filter(s=>!s.key.startsWith('rora.recovery')),before.storage.filter(s=>!s.key.startsWith('rora.recovery')));
assert.equal(after.journalHash,after.workingHash);
assert.equal(send.requests.filter(r=>/^\/rora\/main\/messages\/send(?:-staged)?$/.test(r.path)).length,0);
const uploads=send.requests.filter(r=>r.path.endsWith('/0'));
assert.equal(uploads.length,6);assert(uploads.every(r=>r.httpStatus===503&&r.response.code==='media_upload_transient'));
assert(remove.requests.some(r=>r.path.endsWith('/cancel')&&r.httpStatus===200&&r.response.state==='cancelled'));
assert.equal(read('cleared-test-text.json').empty,true);
const deviceEnd=read('phone-end.json');assert.equal(deviceEnd.rora.foreground,false);assert.equal(deviceEnd.screen.keyboardShown,false);assert(!deviceEnd.forwards);assert(!deviceEnd.lock);
const a=read('installed-before.json'),b=read('installed-after.json');assert.equal(a.sha256,b.sha256);
const inputSpecs=[['4b36f01d9f0664c42fcb86393be8d2c9a6df6791','docs/reports/platform-sweep-2026-10/server/release-1-deploy-verification.md','8d598f73b7e3b22b3193595f480c9b6a8612b32afe63549c959956d5272a802d'],['4b36f01d9f0664c42fcb86393be8d2c9a6df6791','docs/reports/platform-sweep-2026-10/server/evidence/catalog/release-1-postdeploy-results.json','3128b9ed34de7e67a2d71ef2f1c5a8294397867dcb003fcbbdc20391f9dad902'],['1af691b06aa1c700776ac932256ee3c4ba9def5d','docs/reports/platform-sweep-2026-10/server/release-proposal-1.md','9f318fbd3b8e29ec424e2b400f6a51e63385a400ba4b3a58c1c5a639f1b02c5b']];
const inputs=inputSpecs.map(([commit,path,expected])=>{const sha256=hash(execFileSync('git',['show',`${commit}:${path}`]));assert.equal(sha256,expected);return {commit,path,sha256};});
const guards=['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json'].map(path=>({path,disabled:JSON.parse(readFileSync(path,'utf8')).git?.deploymentEnabled===false}));
assert(guards.every(g=>g.disabled));assert.equal(JSON.parse(readFileSync('shared/legal/release.json','utf8')).activationAllowed,false);
const result={at:new Date().toISOString(),release:a.release,verdict:'blocked: benign upload failed, no android-installed claim',operation,observedNativeSends:1,automaticUploadAttemptsObserved:uploads.length,publishRequestsObserved:0,serverCancellation:'200 cancelled',preservation:{account:30,originalRowsUnchanged:4,totalDrafts:5,actions:0,mutations:0,onlyChangedRow:'draft:message:main:2 (still empty)',cookieHashesUnchanged:true,pushStorageUnchanged:true,wholeJournalUnchanged:false,finalJournal:after.journalHash},installedApkSha256:a.sha256,frontendTrees:a.frontendTrees,healthBefore:read('health-before.json'),healthFailure:read('health-failure-final.json'),cleanup:read('generated-file-cleanup.json'),phoneEnd:deviceEnd,inputs,guards,activationAllowed:false};
writeFileSync(new URL('verification.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({verdict:result.verdict,operation,preservation:result.preservation,inputHashesVerified:inputs.length,guards})+'\n');
