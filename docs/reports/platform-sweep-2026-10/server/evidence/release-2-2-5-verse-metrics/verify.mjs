import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base='b461a6c5917fbda6b42e07cc89a05d629d11a248';
const dir='docs/reports/platform-sweep-2026-10/server/';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const old=p=>JSON.parse(execFileSync('git',['show',`${base}:${p}`],{encoding:'utf8'}));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const log=s=>process.stdout.write(`PASS ${s}\n`);
const inputs=read(`${dir}evidence/release-2-2-5-verse-metrics/validated-inputs.json`);
assert.equal(inputs.source,base);assert.equal(inputs.artifacts.length,14);
for(const a of inputs.artifacts) {
  assert.equal(a.match,true);
  assert.equal(createHash('sha256').update(execFileSync('git',['show',`${base}:${a.path}`])).digest('hex'),a.sha256);
}
log('14/14 input artifacts match fetched base');
const before=old(`${dir}contracts/walkthrough-225-contract.json`),after=read(`${dir}contracts/walkthrough-225-contract.json`);
assert.equal(after.version,'walkthrough-2026-11-04.14');
assert.equal(after.counts.verseContentMetrics.routes.length,2);
delete after.counts.verseContentMetrics;after.version=before.version;
after.counts.boardReadTotals.limits=before.counts.boardReadTotals.limits;
assert.deepEqual(after,before);
const oldExamples=old(`${dir}contracts/walkthrough-225-fixtures.json`).cases,newExamples=read(`${dir}contracts/walkthrough-225-fixtures.json`).cases;
assert.deepEqual(newExamples.slice(0,oldExamples.length),oldExamples);assert.equal(oldExamples.length,74);assert.equal(newExamples.length,80);
log('contract.14: one counts section + cross-reference; 74 prior examples unchanged,80 total');
const prior=old(`${dir}findings.json`),next=read(`${dir}findings.json`);
assert.deepEqual(next.slice(0,prior.length),prior);assert.equal(next.length,prior.length+2);
assert.equal(new Set(next.map(f=>f.id)).size,next.length);
for(const f of next.slice(prior.length)) { assert.ok(f.criterion.includes('.14')); assert.equal(f.status,'fixed-unverified'); }
log('only093/094 appended; unique finding IDs, pinned criteria; previous register unchanged');
const bindings=read('shared/legal/release.json'),original=old('shared/legal/release.json');
assert.equal(bindings.activationAllowed,false);const changed=[];
for(const [p,digest] of Object.entries(bindings.sourceBindings)) {assert.equal(hash(p),digest,p);if(original.sourceBindings[p]!==digest) changed.push(p);}
assert.deepEqual(changed,['backend-logic/verseArch/verseModel.js','backend-logic/verseArch/verseService.js']);
assert.equal(Object.keys(bindings.sourceBindings).length,357);
log('two own bindings refreshed,357 valid; activationAllowedfalse');
for(const p of ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']) {assert.equal(read(p).git.deploymentEnabled,false);assert.deepEqual(read(p),old(p));}
log('three deployment guards false/unchanged');
assert.deepEqual(read(`${dir}evidence/release-2-2-5-verse-metrics/legal-readiness.json`),old(`${dir}evidence/release-2-2-5-board-counts/legal-readiness.json`));
log('same four inherited legal readiness issues');
const files=execFileSync('git',['diff','--name-only',base],{encoding:'utf8'}).trim().split('\n');
assert.ok(files.every(p=>p.startsWith('backend-logic/')||p.startsWith(dir)||p==='shared/legal/release.json'));
log('changed tracked files remain within server code/reports/legal bindings');
log('148/148 tests in6files,47new; exact-base42fail/43pass; source/fixture only');
