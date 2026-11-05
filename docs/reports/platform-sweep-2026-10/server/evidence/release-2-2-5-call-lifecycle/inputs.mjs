import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const peer='70132ce91ab4231cf6ec973d8f3f53a9342a52be',base='3626b4e8404f8c10240f360583fdb64d0101fd1e';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const show=p=>execFileSync('git',['show',`${peer}:${p}`]);
const prefix='docs/reports/platform-sweep-2026-10/android/';
const supplied={
 'release225-parity-call-adapters.md':'665ba7061de9957aa05c48e7f672e74bc71d0dac7d3c08c9a8146217633516a3',
 'call-lifecycle-contract-request.json':'dd47e1d3d5575816256c4c47f474e18293b6cc304e98327126b29ec3695ebba3',
 'legal-binding-request.json':'38d59642d3382832e2c3832ee1a2f40ca64897d8312da3e0cdd5840c9b6e8490',
 'context.md':'1b2f511ce9fa762780ecb5440b46f44d40ee3b9beb4110aa84453392d5e935e9',
 'evidence/release225-parity-call-adapters/verification.json':'1d01b5aa270c8b7d84b5aa877c5507dc9238fc866526cae859b5e816db387e41',
 'evidence/release225-parity-call-adapters/inputs.json':'805be83a97b181fff321a38e129a5ce1e67263664e06f8fa2f8166d4881464b8',
 'evidence/release225-parity-call-adapters/browser-results.json':'e67db258c411a0b4158cba06289422a22003ebe6f7a7882bd278c37f0e0f5415',
 'evidence/release225-parity-call-adapters/admission-results.json':'c603e6e576b34da2925bab8ae584577812e87ef6b659dafaa18f0113588131b6',
 'evidence/release225-parity-call-adapters/input-gain-results.json':'3f757d1f9e87dbe3bb145f31a97080a773352a55c84de490a1f3f36cf8c4febc'
};
for(const [p,h] of Object.entries(supplied))assert.equal(sha(show(prefix+p)),h,p);
const request=JSON.parse(show(prefix+'legal-binding-request.json'));
assert.equal(request.activationAllowed,false);
for(const [p,v] of Object.entries(request.newFiles))assert.equal(sha(show(p)),typeof v==='string'?v:v.required,p);
const old=JSON.parse(execFileSync('git',['show',`${base}:shared/legal/release.json`]));
const manifest=structuredClone(old), changes=[];
for(const [p,v] of Object.entries(request.files)){
 assert.equal(sha(show(p)),v.required,p);assert.ok(p in old.sourceBindings,p);
 if(manifest.sourceBindings[p]!==v.required){changes.push({path:p,before:manifest.sourceBindings[p],after:v.required,owner:'android'});manifest.sourceBindings[p]=v.required;}
}
for(const p of ['backend-logic/roraArch/mainController.js','backend-logic/roraArch/services/callService.js','backend-logic/server.js']){
 assert.ok(p in old.sourceBindings,p);const h=sha(fs.readFileSync(p));if(h!==manifest.sourceBindings[p])changes.push({path:p,before:manifest.sourceBindings[p],after:h,owner:'server'});manifest.sourceBindings[p]=h;
}
assert.equal(changes.filter(x=>x.owner==='android').length,4);
fs.writeFileSync('shared/legal/release.json',JSON.stringify(manifest,null,2)+'\n');
fs.writeFileSync(new URL('./inputs.json',import.meta.url),JSON.stringify({base,reviewBase:'8044e7af4f58e2b58dd885aa93c780051d4f28c8',peer,supplied,boundEntries:Object.keys(request.files).length,inventoryEntries:Object.keys(request.newFiles).length,changes,activationAllowed:false},null,2)+'\n');
process.stdout.write(JSON.stringify({artifacts:Object.keys(supplied).length,boundEntries:Object.keys(request.files).length,inventoryEntries:Object.keys(request.newFiles).length,changes}));
