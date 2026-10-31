import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const root=new URL('../../',import.meta.url);
const read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8').replace(/^\uFEFF/,''));
const findings=read('findings.json');
assert.equal(findings.length,12);
assert.equal(new Set(findings.map(f=>f.id)).size,12);
const required=['id','workstream','surface','title','criterion','severity','evidence','status','supersedes','proposed_fix','owner_decision_needed'];
for(const f of findings){for(const k of required)assert.ok(Object.hasOwn(f,k),`${f.id}:${k}`);assert.equal(f.status,'open');assert.ok(f.criterion.length&&f.evidence.length);}
const counts=Object.fromEntries(['P0','P1','P2','P3'].map(s=>[s,findings.filter(f=>f.severity===s).length]));
assert.deepEqual(counts,{P0:1,P1:4,P2:6,P3:1});
const preservation=read('evidence/integrity/preservation-comparison.json');
assert.ok(preservation.originalRowsPreserved&&preservation.cookiesPreserved&&preservation.dmEnvelopeEmpty&&preservation.recoveryMirrorMatches);
assert.deepEqual(preservation.changedKeys,['draft:message:main:2']);
assert.deepEqual(preservation.addedKeys,[]);assert.equal(preservation.actionsAfter,0);
const end=read('evidence/integrity/phone-end.json');assert.equal(end.lock,null);assert.ok(end.forwards===null||end.forwards==='');assert.equal(end.screen.keyboardShown,false);assert.equal(end.rora.foreground,false);
const report=read('evidence/integrity/report-receipt.json');
assert.equal(report.httpStatus,201);assert.equal(report.request.subjectId,'337');assert.equal(report.request.reason,'spam');assert.equal(report.result.reportId,'6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73');
const productTree=execFileSync('git',['rev-parse','HEAD:rora-frontend'],{encoding:'utf8'}).trim();assert.equal(productTree,'d41216028d5c9331694ea911e73a62e1c191ccd7');
for(const p of ['rora-frontend','rora-landing','rora-waitlist'])assert.equal(JSON.parse(readFileSync(`${p}/vercel.json`)).git.deploymentEnabled,false);
const candidates=[];
function walk(dir){for(const name of readdirSync(dir)){const p=new URL(name,dir);if(statSync(p).isDirectory())walk(new URL(name+'/',dir));else if(/\.(?:json|jsonl|md|mjs|ps1|xml|yml)$/.test(name))candidates.push(p);}}
walk(new URL('evidence/integrity/',root));
for(const name of ['context.md','core-integrity.md','report.md','social-ledger.md','findings.json','play-readiness.md','legacy-reconcile.md','command-panel-reconcile.md'])candidates.push(new URL(name,root));
// Bounded credential patterns only; not a comprehensive secrets or privacy certification.
const patterns=[/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/\bAKIA[A-Z0-9]{16}\b/,/\bAIza[0-9A-Za-z_-]{35}\b/,/\bgh[pousr]_[A-Za-z0-9]{30,}\b/,/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/];
const hits=[];for(const p of candidates){if(p.href===import.meta.url)continue;const s=readFileSync(p,'utf8');if(patterns.some(r=>r.test(s)))hits.push(p.pathname);}
assert.deepEqual(hits,[]);
const result={at:new Date().toISOString(),proof:'docs/source invariants plus installed preservation and live own-report receipt',findings:findings.length,counts,originalDraftsPreserved:4,totalDrafts:5,pendingActions:0,phoneLockReleased:true,phoneForwardsEmpty:true,reportId:report.result.reportId,reportHttpStatus:report.httpStatus,reportObserverPathEvents:report.requestCount,reportPostCount:'not retained; one native submission tap',productTree,guardedSites:3,boundedTextFiles:candidates.length,boundedSecretPatternHits:0};
writeFileSync(new URL('evidence/integrity/verification.json',root),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
