import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const write = (name, data) => writeFileSync(new URL(name, import.meta.url), JSON.stringify(data, null, 2) + '\n');
const base = '32f7c44b64dbbe3ae4a74b53d8b2b559ac2ed604';
const server = '35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5';
const newerContext = '454708c580a11997e367e5252ae15768ba9b5dcd';
assert.equal(git('merge-base', base, server).toString().trim(), 'd188eea64a86579f9a630afb627e3c4c5961de1f');
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared/legal']) {
  assert.equal(git('diff', '--name-only', '--', territory).toString(), '');
  assert.equal(git('diff', '--cached', '--name-only', server, '--', territory).toString(), '');
}
const contracts = {};
for (const name of ['age-signal-contract.json', 'quiet-hours-contract.json', 'signup-gates-contract.json', 'held-text-contract.json']) {
  const path = `docs/reports/platform-sweep-2026-10/server/contracts/${name}`;
  const expected = git('show', `${server}:${path}`);
  assert.equal(hash(readFileSync(path)), hash(expected));
  contracts[name] = { version: JSON.parse(expected).version, sha256: hash(expected) };
}
const release = json('shared/legal/release.json');
const newerRelease = JSON.parse(git('show', `${newerContext}:shared/legal/release.json`));
assert.equal(release.activationAllowed, false);
const bindings = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, current]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path));
  return required === current ? [] : [[path, { current, required, at454708c5: newerRelease.sourceBindings[path] || null }]];
}));
const refreshAgainstNewer = Object.entries(bindings).filter(([, value]) => value.required !== value.at454708c5).map(([path]) => path);
assert.equal(Object.keys(bindings).length, 9); assert.equal(refreshAgainstNewer.length, 6);
write('legal-binding-request.json', { base, mergedServer: server, comparedContextOnly: newerContext,
  activationAllowed: false, files: bindings, refreshAgainstNewer,
  instruction: 'Server-owned binding refresh. These exact required hashes supersede previous requests for changed files. No legal text changes; keep activationAllowed=false.' });
const { assertLegalArtifactIntegrity } = await import(pathToFileURL(resolve('shared/legal/releaseGuard.mjs')));
let guardFailure;
try { assertLegalArtifactIntegrity(); } catch (error) { guardFailure = { code: error.code, issues: error.issues }; }
assert.equal(guardFailure?.code, 'legal_artifact_mismatch');
assert.deepEqual(guardFailure.issues.sort(), Object.keys(bindings).map(p => `source_mismatch:${p}`).sort());
const browser = {};
for (const [name, checks] of Object.entries({ age: 22, signup: 79, birthday: 54, update: 38 })) {
  const raw = readFileSync(new URL(`${name}-browser.txt`, import.meta.url), 'utf8');
  const result = JSON.parse(raw.match(/### Result\s+(\{[^\r\n]+\})/)[1]);
  assert.equal(result.checks, checks); assert.equal(result.external, 0); assert.equal(result.unexpectedNetwork, 0);
  browser[name] = result;
}
const lint = json(new URL('eslint.json', import.meta.url));
assert(lint.every(item => item.errorCount === 0 && item.warningCount === 0));
const paths = ['src/Auth.jsx', 'src/pages/Register.jsx', 'src/pages/RegisterComplete.jsx', 'src/pages/auth/BirthdayCompletion.jsx',
  'src/platform/NativePlatformBridge.jsx', 'src/platform/storeAgeSignalClient.js', 'src/platform/storeAgeSignals.js',
  'src/platform/useStoreAgeSignalSync.js', 'src/platform/pushReconciler.js', 'src/platform/storeAgeSignalClient.test.mjs',
  'src/platform/storeAgeSignals.adapter.test.mjs', 'src/platform/pushReconciler.test.mjs',
  'tests/fixtures/platform-sweep-signup-gates.jsx', 'tests/fixtures/platform-sweep-signup-gates.browser.mjs',
  'tests/fixtures/platform-sweep-age-recovery.html', 'tests/fixtures/platform-sweep-age-recovery.jsx',
  'tests/fixtures/platform-sweep-age-recovery.vite.mjs', 'tests/fixtures/platform-sweep-age-recovery.browser.mjs'];
const sourceHashes = Object.fromEntries(paths.map(path => [`rora-frontend/${path}`, hash(readFileSync(`rora-frontend/${path}`))]));
if (process.argv.includes('--staged')) for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const value = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(value, false); return [site, value];
}));
const ledger = 'docs/reports/platform-sweep-2026-10/android/social-ledger.md';
assert.equal(hash(readFileSync(ledger)), hash(git('show', `${base}:${ledger}`)));
const originalUntracked = ['docs/reports/self-verse-variant-layer/',
  'docs/reports/verse-batch6/stage2/android/cp-inc1-s2-16-evidence/ordinary-actions.jsonl',
  'docs/reports/verse-batch6/stage2/android/cp-inc1-s2-16-evidence/ordinary-identity-single-ring.png',
  'docs/reports/verse-batch6/stage2/android/cp09-targets-evidence/ordinary-before.png', 'output/', 'rora-frontend/.playwright-cli/',
  'rora-frontend/tests/fixtures/.b6-device-generator.mjs', 'rora-frontend/tests/fixtures/verse-b6-de-data.json',
  'rora-frontend/tests/fixtures/verse-b6-device-data.json', 'rora-frontend/tests/visual/.b6-de-channel-generator.mjs',
  'rora-frontend/tests/visual/.b6-de-generator.mjs', 'rora-frontend/tests/visual/.b6-de-showcase-generator.mjs'];
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path), path);
copyFileSync('output/playwright/sweep-age-pending.png', new URL('pending-age.png', import.meta.url));
write('verification.json', { base, mergedServer: server, contracts,
  protectedTerritory: 'equals exact merged server source; no Android-authored modifications or migrations',
  ids: ['PS-STORE-ANDROID-405', 'PS-AGE-API-031', 'PS-AGE-API-903'],
  disposition: 'client facets implemented; global findings open; source/fixtures only',
  node: { command: 'node --test src/platform/storeAgeSignalClient.test.mjs src/platform/storeAgeSignals.adapter.test.mjs src/platform/pushReconciler.test.mjs', passed: 52, failed: 0,
    receipt: 'Observed exit 0 in execution android-mvu7dycp-rrgkz, command chunk d8368c (second run after account-refresh correction)' },
  browser, browserAssertions: 193, lint: { errors: 0, warnings: 0, files: lint.length }, sourceHashes,
  screenshot: { path: 'pending-age.png', sha256: hash(readFileSync(new URL('pending-age.png', import.meta.url))) },
  guardFailure, refreshAgainstNewer, guards, activationAllowed: false,
  socialLedgerUnchanged: true, originalUntracked, phone: 'untouched; preservation carries from #1243',
  reviewLimits: ['#1258 D/903 registration ordering', '#1258 U/717 upload-status and cleanup'],
  ordinaryArtifact: 'not built/installed; legal source guard rejects listed mismatches; no bypass',
  cleanup: 'owned browser and Vite 4227 stopped; no phone or production operation',
});
process.stdout.write(JSON.stringify({ node: 52, browser: 193, sourceHashes: paths.length, legalMismatches: Object.keys(bindings).length, newerRefresh: refreshAgainstNewer.length, originalUntracked: originalUntracked.length }) + '\n');
