import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base = 'aa899c449af63c46cc7cd5c2b7a5c277053899d5';
const dir = 'docs/reports/platform-sweep-2026-10/server/';
const ev = `${dir}evidence/release-2-2-5-source/`;
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const text = p => readFileSync(p, 'utf8');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const old = p => JSON.parse(git('show', `${base}:${p}`));
const digest = b => createHash('sha256').update(b).digest('hex');
const pass = s => process.stdout.write(`PASS ${s}\n`);
const inputs = read(`${ev}validated-inputs.json`);
assert.equal(inputs.source, base); assert.equal(inputs.artifacts.length, 18);
for (const a of inputs.artifacts) {
  assert.equal(a.match, true);
  assert.equal(digest(execFileSync('git', ['show', `${base}:${a.path}`])), a.sha256);
}
pass('18/18 exact fetched input hashes');
const peer = read(`${ev}peer-input.json`);
assert.equal(digest(execFileSync('git', ['show', `${peer.source}:${peer.requestPath}`])), peer.requestSha256);
const req = JSON.parse(git('show', `${peer.source}:${peer.requestPath}`));
assert.equal(req.addExactly.length, 2);
pass('exact Android69e83457 request pinned; actual scanner proof in freeze-peer.txt');
const binding = read(`${ev}binding-disposition.json`);
assert.equal(digest(execFileSync('git',['show',`${binding.source}:${binding.path}`])),binding.sha256);
const requested = JSON.parse(git('show',`${binding.source}:${binding.path}`));
assert.equal(requested.boundFilesFinal,false); assert.equal(binding.folded,false);
pass('latest fetched Android0bdad3c4 cumulative bindings explicitly not final; no intermediate fold');
const before = old(`${dir}contracts/walkthrough-225-contract.json`);
const after = read(`${dir}contracts/walkthrough-225-contract.json`);
assert.equal(after.version, 'walkthrough-2026-11-04.17');
assert.equal(after.status, 'SERVER_SOURCE_READY_CLIENT_RELEASE_VERIFICATION_PENDING');
assert.equal(after.calls.e2eeEnabled, false); assert.equal(after.calls.mediaAccess, false);
assert.equal(after.calls.newSetupEnvelope.response.setup.e2eeEnabled, false);
after.version = before.version; after.status = before.status;
assert.deepEqual(after, before);
const fixtures = read(`${dir}contracts/walkthrough-225-fixtures.json`);
assert.equal(fixtures.contractVersion, 'walkthrough-2026-11-04.17');
fixtures.contractVersion = old(`${dir}contracts/walkthrough-225-fixtures.json`).contractVersion;
assert.deepEqual(fixtures, old(`${dir}contracts/walkthrough-225-fixtures.json`));
assert.equal(fixtures.cases.length, 92);
pass('.17 readiness metadata only; all wire definitions and92examples byte-equivalent; E2EE OFF');
const prev = old(`${dir}findings.json`), next = read(`${dir}findings.json`);
assert.equal(next.length, prev.length + 3);
assert.equal(new Set(next.map(f => f.id)).size, next.length);
for (let i = 0; i < prev.length; i++) {
  if (prev[i].id === 'PS-FUNC-API-082') {
    assert.equal(next[i].evidence.length, prev[i].evidence.length + 1); next[i].evidence.pop();
  }
  assert.deepEqual(next[i], prev[i]);
}
assert.deepEqual(next.slice(prev.length).map(f => f.id), ['PS-SEC-CI-102','PS-TEST-API-103','PS-TEST-API-104']);
for (const f of next.slice(prev.length)) { assert.equal(f.status, 'fixed-unverified'); assert.ok(f.criterion); }
pass('only082 evidence and102/103/104 reconciliation findings; older register states unchanged');
const manifest = read(`${ev}package-manifest.json`);
assert.equal(manifest.turnBase, base);
for (const root of manifest.productRoots) {
  assert.equal(git('rev-parse', `${manifest.cumulativeBase}:${root}`).trim(), git('rev-parse', `${manifest.productionReceiptSource}:${root}`).trim());
}
const changed = git('diff', '--name-only', manifest.cumulativeBase, '--', ...manifest.productRoots).trim().split('\n').filter(Boolean);
assert.deepEqual(changed, manifest.changes.map(c => c.path));
for (const c of manifest.changes) {
  if (c.sha256 === null) assert.equal(existsSync(c.path), false, c.path);
  else assert.equal(digest(readFileSync(c.path)), c.sha256, c.path);
}
pass(`${manifest.changes.length} cumulative product/test path hashes; base matches receipt-bound R2.2.4 product trees`);
const nowDelta = git('diff','--name-only',base,'--',...manifest.productRoots).trim().split('\n').filter(Boolean);
assert.deepEqual(nowDelta, [
  '.github/workflows/backend-suites.yml',
  'backend-logic/tests/childSafetyL1Stage.test.mjs',
  'backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json',
  'backend-logic/tests/mainBatch5R3PreviewCatalog.test.mjs',
]);
pass('this turn has no runtime/worker/portal/legal/client/native change; only CI, two test fixtures, one freeze entry');
const migrations = read(`${ev}migration-manifest.json`).orderedMigrations;
assert.deepEqual(migrations.map(m => m.number), [31,32,33,34,35,36,37]);
for (const m of migrations) {
  assert.equal(m.appliedLive, false); assert.equal(m.ownerGrantRequired, true);
  for (const f of [m.sql,m.rollback,m.proof,...m.carriedProofLogs]) {
    assert.equal(digest(readFileSync(f.path)), f.sha256, f.path);
    assert.equal(digest(execFileSync('git',['show',`${base}:${f.path}`])), f.sha256, f.path);
  }
}
const workflowPath = '.github/workflows/backend-suites.yml';
const workflow = text(workflowPath), prevWorkflow = git('show',`${base}:${workflowPath}`);
const proofPaths = t => [...t.matchAll(/tests\/[A-Za-z0-9]+\.pgproof\.mjs/g)].map(m => m[0]);
assert.equal(proofPaths(prevWorkflow).length,20); assert.equal(proofPaths(workflow).length,27);
assert.deepEqual(proofPaths(workflow).slice(0,20),proofPaths(prevWorkflow));
assert.deepEqual(proofPaths(workflow).slice(20), migrations.map(m => m.proof.path.replace(/^backend-logic\//,'')));
const normalizeWorkflow = t => t.split('\n').filter(line => !line.trim().startsWith('#')).join('\n').replace(/tests\/[A-Za-z0-9]+\.pgproof\.mjs/g,'').replace(/[\s\\]+/g,'');
assert.equal(normalizeWorkflow(workflow),normalizeWorkflow(prevWorkflow));
pass('seven carried disposable proof SQL/rollback/source/log hashes exact; CI20+7; all other workflow behavior unchanged');
const portal = read(`${dir}evidence/release-2-2-5-portal-projection/portal-build-manifest.json`);
for (const f of [...portal.sourceInputs,...portal.outputs]) assert.equal(digest(readFileSync(f.path)),f.sha256,f.path);
pass(`carried portal build: ${portal.sourceInputs.length}source/lock inputs and${portal.outputs.length}outputs still exact`);
const release = read('shared/legal/release.json');
assert.deepEqual(release,old('shared/legal/release.json'));
for (const [p,hash] of Object.entries(release.sourceBindings)) assert.equal(digest(readFileSync(p)), hash,p);
assert.equal(Object.keys(release.sourceBindings).length,357); assert.equal(release.activationAllowed,false);
for (const p of ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']) {
  assert.deepEqual(read(p),old(p)); assert.equal(read(p).git.deploymentEnabled,false);
}
assert.deepEqual(read(`${ev}legal-readiness.json`),old(`${dir}evidence/release-2-2-5-call-setup/legal-readiness.json`));
pass('357 bindings valid/unchanged; activationfalse;3guardsfalse; same4readiness issues');
const cleanLog = name => text(`${ev}${name}`).replace(/\x1b\[[0-9;]*m/g,'');
assert.ok(/294 passed\s*\(294\)/.test(cleanLog('vitest-final.txt')), 'whole-suite final result not yet green');
assert.ok(/4609 passed\s*\(4609\)/.test(cleanLog('vitest-final.txt')), 'whole-suite final test count');
assert.match(cleanLog('l1-entry-final.txt'),/52 passed\s*\(52\)/);
assert.match(cleanLog('preview-catalog-final.txt'),/94 passed\s*\(94\)/);
assert.equal((cleanLog('worker-ci.txt').match(/^PASS /gm)||[]).length,7);
assert.match(cleanLog('ci-gate.txt'),/pass 11/); assert.match(cleanLog('ci-gate.txt'),/fail 0/);
pass('current whole Vitest294files/4609tests; focused52+94; worker7files; release CI gate11/11');
