import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../../../shared/legal/releaseGuard.mjs';
const root = new URL('../../../../../../', import.meta.url), here = new URL('./', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const base = '1a9266d52cd38ce0b1d9ce7c9d42c76b4e7b72e9';
const results = {};
for (const name of ['settings','block','return','contrast','negative']) {
  const output = read(`output/sweep-f-${name}.txt`).toString('utf8');
  assert.ok(!output.includes('### Error'), name);
  const line = output.split('\n').find(line => line.startsWith('{'));
  assert.ok(line, name);
  results[name] = JSON.parse(line);
}
const changed = execFileSync('git',['diff','--name-only',base],{cwd:root}).toString().trim().split('\n');
const product = changed.filter(path => path.startsWith('rora-frontend/src/'));
assert.equal(product.length, 6);
assert.ok(changed.every(path => !/^(backend-logic|rora-admin-portal|shared|rora-frontend\/ios)\//.test(path)));
const release = JSON.parse(read('shared/legal/release.json'));
assert.equal(release.activationAllowed, false);
let issues = [];
try { assertLegalArtifactIntegrity(); } catch (error) { issues = error.issues; }
const prior = JSON.parse(read('docs/reports/platform-sweep-2026-10/android/evidence/round2-safety-forms/binding-request.json'));
assert.deepEqual(issues.slice().sort(), prior.sourceBindings.map(row => `source_mismatch:${row.path}`).sort());
for (const row of prior.sourceBindings) assert.equal(sha(read(row.path)), row.requiredSha256);
const guards = ['rora-frontend','rora-landing','rora-waitlist'].map(dir => {
  const path = `${dir}/vercel.json`, config = JSON.parse(read(path));
  assert.equal(config.git.deploymentEnabled, false);
  return { path, deploymentEnabled: false, sha256: sha(read(path)) };
});
const ledgerPath = 'docs/reports/platform-sweep-2026-10/android/social-ledger.md';
assert.equal(execFileSync('git',['diff',base,'--',ledgerPath],{cwd:root}).length,0);
const proof = { base, proof: 'source and isolated Chromium fixtures; no installed/live claim',
  product: product.map(path => ({ path, sha256: sha(read(path)) })), results,
  fixtures: ['rora-frontend/tests/fixtures/platform-sweep-f.html', 'rora-frontend/tests/fixtures/platform-sweep-f.jsx'].map(path => ({path, sha256: sha(read(path))})),
  tests: { node: '28/28', eslint: '0 errors; existing production Fast Refresh export warning plus fixture export warning' },
  guard: { activationAllowed: false, issues, bindingRequestUnchanged: true, newBoundFiles: [] },
  deploymentGuards: guards, socialLedger: { delta: 0, sha256: sha(read(ledgerPath)) },
  limitations: ['No build/install this turn: carried six-hash gate remains.','No phone access; both physical touch/Back passes pending.',
    'Verse destination fixture uses existing return helper; full native Verse exit not exercised.',
    'Browser root-font enlargement is not a system text-size or assistive-technology pass.',
    'Network sandbox aborts non-local requests; fixture API methods are memory-only; server API proxy disabled.'] };
writeFileSync(new URL('verification.json',here),JSON.stringify(proof,null,2)+'\n');
process.stdout.write(`Proof collected: ${product.length} product files; 5 browser results; 28 tests; unchanged 6 binding mismatches.\n`);
