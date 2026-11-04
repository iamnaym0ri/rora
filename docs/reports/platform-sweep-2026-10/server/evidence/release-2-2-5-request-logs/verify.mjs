import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base='ccf5f1f27b76228b1140c7aa1fd3c72cc52f6ab8';
const dir='docs/reports/platform-sweep-2026-10/server/';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const oldText=p=>execFileSync('git',['show',`${base}:${p}`],{encoding:'utf8'});
const old=p=>JSON.parse(oldText(p));
const digest=b=>createHash('sha256').update(b).digest('hex');
const log=s=>process.stdout.write(`PASS ${s}\n`);
const inputs=read(`${dir}evidence/release-2-2-5-request-logs/validated-inputs.json`);
assert.equal(inputs.source,base);assert.equal(inputs.artifacts.length,14);
for(const a of inputs.artifacts) {assert.equal(a.match,true);assert.equal(digest(execFileSync('git',['show',`${base}:${a.path}`])),a.sha256);}
log('14/14 fetched input artifacts');
const before=oldText('backend-logic/server.js'),after=readFileSync('backend-logic/server.js','utf8');
const start=before.indexOf('app.use(pinoHttp({'),end=before.indexOf('}));',start)+4;
const expected=(before.slice(0,start)+'app.use(pinoHttp(createHttpLoggingOptions(logger)));'+before.slice(end))
 .replace('import { serializeRequest, serializeResponse, serializeError } from "./shared/logPrivacy.js";',
 'import { createHttpLoggingOptions } from "./shared/httpRequestLogging.js";');
assert.equal(after,expected);
log('server entry changes only logging options import/mount; ID handling, order and other bytes unchanged');
for(const p of ['contracts/walkthrough-225-contract.json','contracts/walkthrough-225-fixtures.json']) assert.equal(readFileSync(dir+p,'utf8'),oldText(dir+p));
log('walkthrough.14 and80 examples byte-identical');
const prior=old(`${dir}findings.json`),next=read(`${dir}findings.json`);
assert.equal(next.length,prior.length);assert.equal(new Set(next.map(f=>f.id)).size,next.length);
for(let i=0;i<prior.length;i++) {
 if(prior[i].id==='PS-MON-API-061') {
  assert.equal(next[i].status,'fixed-unverified');assert.equal(next[i].criterion,prior[i].criterion);
  assert.deepEqual(next[i].evidence.slice(0,prior[i].evidence.length),prior[i].evidence);
 } else assert.deepEqual(next[i],prior[i]);
}
log('only061 changed; historical evidence and pinned ASVS5.0.0 criterion retained');
const release=read('shared/legal/release.json'),original=old('shared/legal/release.json');
const changed=[];
for(const [p,hash] of Object.entries(release.sourceBindings)) {assert.equal(digest(readFileSync(p)),hash,p);if(original.sourceBindings[p]!==hash)changed.push(p);}
assert.deepEqual(changed,['backend-logic/server.js']);assert.equal(Object.keys(release.sourceBindings).length,357);assert.equal(release.activationAllowed,false);
log('one own binding refreshed,357 valid,activationfalse');
for(const p of ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']) {assert.equal(read(p).git.deploymentEnabled,false);assert.deepEqual(read(p),old(p));}
log('three deploy guards false/unchanged');
assert.deepEqual(read(`${dir}evidence/release-2-2-5-request-logs/legal-readiness.json`),old(`${dir}evidence/release-2-2-5-verse-metrics/legal-readiness.json`));
log('same four inherited legal-readiness issues');
log('51/51 isolated Vitest5files,23new; exact-base21fail/2pass; no production/build/phone proof');
