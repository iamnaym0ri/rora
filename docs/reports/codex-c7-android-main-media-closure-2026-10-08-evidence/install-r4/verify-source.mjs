import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const out = fileURLToPath(new URL('.', import.meta.url));
const git = (...args) => execFileSync('git', args, {maxBuffer:64*1024*1024});
const str = (...args) => git(...args).toString().trim();
const sha = b => createHash('sha256').update(b).digest('hex');
const ref = 'origin/server/c7-main-media-closure';
const dir = 'docs/mobile/product-readiness/c7-2026-10-08/';
const R = 'f68cfcbfa0cc1cd392928c4f02184bbca8de5451';
const C = '41d97a3a574d97d79fa651478e250cd389ee4be3';
const frontend = '6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f';
const root = '62fbfeed7dca34eb1b90fd0923f07b6536627c3a';
const reviewSha = 'fbce96de8331ff0f16eb01a2b6d53b880cfb14d7';
function archive(ref, path, name) { const bytes=git('show',`${ref}:${path}`); writeFileSync(out+name,bytes); return JSON.parse(bytes); }
const candidate=archive(ref,dir+'server-candidate.json','server-candidate.json');
const control=archive(ref,dir+'server-candidate-control.json','server-candidate-control.json');
const review=archive(reviewSha,dir+'ios-repair-review.json','ios-review.json');
assert.equal(candidate.candidate_revision,4); assert.equal(candidate.status,'C7_RELEASE_CANDIDATE_READY');
assert.equal(candidate.candidate_status,'current'); assert.equal(candidate.superseded,false);
assert.equal(control.current_candidate_revision,4); assert.equal(control.candidate_superseded,false);
assert.equal(control.device_installation_hold.active,false);
assert.equal(control.candidate_receipt_sha256,sha(readFileSync(out+'server-candidate.json')));
for(const data of [candidate,control]) for(const [key,value] of Object.entries({R,C,frontend_tree:frontend,root_tree:root})) assert.equal(data[key],value,key);
assert.equal(candidate.ios_review.review_sha,reviewSha); assert.equal(review.status,'PASS'); assert.equal(review.reviewed_source,C);
assert.equal(review.frontend_tree,str('rev-parse',`${C}:rora-frontend`));
assert.equal(str('-C','C:/rw/c7r4','rev-parse','HEAD'),R);
assert.equal(str('-C','C:/rw/c7r4','rev-parse','HEAD^{tree}'),root);
assert.equal(str('-C','C:/rw/c7r4','rev-parse','HEAD:rora-frontend'),frontend);
assert.equal(str('-C','C:/rw/c7r4','status','--porcelain'),'');
assert.equal(str('-C','C:/rw/c7r4','config','--bool','--default','false','core.sparseCheckout'),'false');
const changed=str('diff','--name-only',C,R,'--','rora-frontend').split('\n').filter(Boolean);
assert.deepEqual(changed,['rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs']);
git('merge-base','--is-ancestor',C,R);
const preserved={};
for(const path of ['backend-logic','embed-worker','shared','rora-frontend/android','rora-frontend/ios','rora-frontend/src/main/messages/hooks/useMessageScroll.js','rora-frontend/src/platform/nativeKeyboard.js','rora-frontend/package.json','rora-frontend/package-lock.json']) {
 const old=str('rev-parse',`1c07b7f12717f69f819e28ba425090dc850ded8e:${path}`), current=str('rev-parse',`${R}:${path}`);
 assert.equal(current,old,path); preserved[path]=current;
}
const guards={};
for(const path of ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']) { const g=JSON.parse(git('show',`${R}:${path}`));assert.equal(g.git.deploymentEnabled,false);guards[path]=false; }
const validation=archive(ref,candidate.validation_evidence,'server-validation.json');
archive(ref,candidate.tree_comparison,'server-source-comparison.json');
writeFileSync(out+'prior-android-install-r3.json',readFileSync(dir+'android-install.json'));
const result={atUtc:new Date().toISOString(),status:'PASS',R,C,frontend,root,sourceRoot:'C:/rw/c7r4',completeCheckout:true,clean:true,serverPublication:str('rev-parse',ref),reviewPublication:reviewSha,reviewStatus:review.status,applicationRuntimeExactC:true,testOnlyDifferences:changed,preservedFromR3:preserved,guards,validationAttributedToPublishedServer:true};
writeFileSync(out+'source-verification.json',JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
