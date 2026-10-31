import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { assertLegalArtifactIntegrity } from '../../../../../../shared/legal/releaseGuard.mjs';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path).toString('utf8').replace(/^\uFEFF/, ''));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const base = '594b91410a8ec90aecef0d36e07b8c2700669089';
const reviewed = '3eef61b3212a2a24bbebf739abd1d13b20a643ce';
const reviewSource = '65d05055a12b2ae9a899d9f987c446c437af8a18';
const inputs = {
  'docs/reports/platform-sweep-2026-10/server/client-review-3eef61b3.md': 'ab5d6dc2129fdc314cb7a81344691e2957845f856d4a32f5bd730eb14014c66a',
  'docs/reports/platform-sweep-2026-10/server/evidence/r3-client-3eef61b3/data-delete-404.repro.mjs': 'e3ba657841bb22384b362f8f66d41ae01a547e1b6ea0a0cc9c0c10c5e61a9482',
  'docs/reports/platform-sweep-2026-10/server/evidence/r3-client-3eef61b3/data-delete-404.repro.txt': 'f94e6bb26b5182457afbdbb9584969f84df952dd52cccb70f05e7f2de8d3611b',
};
for (const [path, expected] of Object.entries(inputs)) assert.equal(hash(execFileSync('git', ['show', `${reviewSource}:${path}`], { cwd: root })), expected);
assert.equal(hash(readFileSync(resolve(here, 'server-data-delete-404.repro.mjs'))), Object.values(inputs)[1]);
assert.equal(git('rev-parse', `${base}:rora-frontend/src/main/settings/parentDataController.js`), git('rev-parse', `${reviewed}:rora-frontend/src/main/settings/parentDataController.js`));
const legal = json('shared/legal/release.json'); assert.equal(legal.activationAllowed, false);
const pending = Object.entries(legal.sourceBindings).filter(([path, expected]) => hash(read(path)) !== expected).map(([path]) => path).sort();
assert.deepEqual(pending, ['rora-frontend/src/blocks/features/settingsBlock.jsx', 'rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx']);
let integrity;
try { assertLegalArtifactIntegrity(); } catch (error) { integrity = { code: error.code, issues: error.issues }; }
assert.equal(integrity?.code, 'legal_artifact_mismatch');
assert.deepEqual(integrity.issues.sort(), pending.map(path => `source_mismatch:${path}`));
const requestPath = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json';
const request = json(requestPath);
for (const [path, entry] of Object.entries(request.files)) { assert.equal(hash(read(path)), entry.required); assert.equal(entry.current, legal.sourceBindings[path]); }
for (const dir of ['rora-frontend', 'rora-landing', 'rora-waitlist']) assert.equal(json(dir + '/vercel.json').git.deploymentEnabled, false);
assert.equal(git('diff', '--name-only', base, '--', 'backend-logic', 'rora-admin-portal', 'shared', 'rora-frontend/ios', 'rora-frontend/android', 'rora-frontend/package.json', 'rora-frontend/package-lock.json', 'docs/reports/platform-sweep-2026-10/android/social-ledger.md', 'docs/reports/platform-sweep-2026-10/android/findings.json'), '');
const output = readFileSync(resolve(here, 'browser.txt'), 'utf8');
const browser = JSON.parse(output.match(/### Result\s+(\{[^\n]+\})/)[1]);
assert.deepEqual(browser, { checks: 77, external: 0, realApi: 0, pageErrors: [] });
writeFileSync(resolve(here, 'browser-results.json'), JSON.stringify(browser, null, 2) + '\n');
const tests = readFileSync(resolve(here, 'node-tests.txt'), 'utf8');
assert.match(tests, /pass 76/); assert.match(tests, /fail 0/);
assert.equal(readFileSync(resolve(here, 'lint.txt'), 'utf8').trim(), '');
const paths = git('diff', '--name-only', base, '--', 'rora-frontend/src').split('\n').filter(Boolean);
assert.equal(paths.length, 5); // four product files plus the focused regression tests
const screenshots = {};
for (const name of ['platform-sweep-parent-data-retry-r3c.png', 'platform-sweep-dm-copy-r3c.png']) {
  copyFileSync(resolve(root, 'output/playwright', name), resolve(here, name));
  screenshots[name] = hash(readFileSync(resolve(here, name)));
}
const result = {
  status: 'corrections pass on source and isolated fixtures; ordinary candidate build pending legal bindings',
  base, reviewed, reviewSource, inputHashes: inputs,
  fixedUnverified: ['R3C-1 / PS-AGE-API-904', 'R3C-2 / PS-SAFE-API-014 (PS-LEGAL-API-041 consistency)'],
  optionalUnchanged: 'R3C-3: generic 503 error remains truthful; server contract guidance follow-up',
  nodeTests: { pass: 76, fail: 0 }, browser, lint: { files: 5, errors: 0, warnings: 0 }, screenshots,
  legal: { total: Object.keys(legal.sourceBindings).length, matching: Object.keys(legal.sourceBindings).length - pending.length, pending, integrity, activationAllowed: false, cumulativeRequestFiles: Object.keys(request.files).length, newBindingChangesThisTurn: 0 },
  build: 'Not run: read-only ordinary artifact integrity preflight rejects two inherited CS-1 bindings. No bypass. Server owns refresh; publish progress pending the candidate prerequisite.',
  changedFiles: Object.fromEntries(paths.map(path => [path, hash(read(path))])),
  lockSha256: hash(read('rora-frontend/package-lock.json')),
  deployGuards: 'three git.deploymentEnabled=false', serverIncorporation: 'none; backend/shared/admin still 1bc24f8a',
  phone: 'not accessed, installed or changed; no new physical evidence', socialLedgerDelta: 0,
};
writeFileSync(resolve(here, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ status: result.status, nodeTests: result.nodeTests, browser, bindings: result.legal }) + '\n');
