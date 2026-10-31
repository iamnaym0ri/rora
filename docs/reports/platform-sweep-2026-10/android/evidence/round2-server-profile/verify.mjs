import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '426e65d0d89a4fc17af417dea3d977dcd71eb34a';
const server = 'f8835044db98f8925e3aa102fede24ea601a6e4e';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const paths = ['src/platform/profileHeldSave.js', 'src/platform/profileHeldSave.test.mjs',
  'src/main/components/ProfileSaveReview.jsx', 'src/main/components/ProfileSaveReview.css', 'src/main/sections/ProfileSection.jsx',
  'tests/fixtures/platform-sweep-held-profile.jsx', 'tests/fixtures/platform-sweep-held-profile.html',
  'tests/fixtures/platform-sweep-held-profile.vite.mjs', 'tests/fixtures/platform-sweep-held-profile.browser.mjs'].map(path => `rora-frontend/${path}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
  assert.deepEqual(git('diff', '--cached', '--name-only', base, '--', 'rora-frontend').toString().trim().split(/\r?\n/).sort(), paths.slice().sort());
}
assert.equal(git('rev-parse', 'MERGE_HEAD').toString().trim(), server);
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'docs/reports/platform-sweep-2026-10/server']) {
  assert.equal(git('diff', server, '--name-only', '--', territory).toString(), '');
  assert.equal(git('diff', '--cached', server, '--name-only', '--', territory).toString(), '');
}
assert.equal(git('diff', base, '--name-only', '--', 'rora-frontend/ios').toString(), '');
assert.equal(git('diff', '--cached', base, '--name-only', '--', 'rora-frontend/ios').toString(), '');
const prior = {
  'round2-held-identities.md': '974d3bceb8a7a71e10cc9f0108350984bdab5362446d413b0b2d43bbf24fbe0f',
  'context.md': '2fd1b8ec58314ea93a0d5ed1a1ce5164d75acbfad68fddac534ed2887a29224b',
  'evidence/round2-held-identities/verification.json': '1318001e45dcb3f937cb21573cce64f2d599bdded8de1e1f11107d1e0b5de5ee',
};
for (const [path, expected] of Object.entries(prior)) assert.equal(hash(git('show', `${base}:${dir}${path}`)), expected);
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
const contractBytes = git('show', `${server}:${contractPath}`);
assert.equal(hash(readFileSync(contractPath)), hash(contractBytes));
assert.equal(JSON.parse(contractBytes).version, 'held-text-2026-10-30.4');
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const files = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, current]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return current === required ? [] : [[path, { current, required }]];
}));
assert.deepEqual(Object.keys(files).sort(), ['rora-frontend/src/Auth.jsx', 'rora-frontend/src/main/utils/oauthErrorCopy.js', 'rora-frontend/src/pages/Login.jsx'].sort());
assert.deepEqual(files, json(`${dir}legal-binding-request.json`).files);
const { assertLegalArtifactIntegrity } = await import(pathToFileURL(resolve('shared/legal/releaseGuard.mjs')));
let guardFailure;
try { assertLegalArtifactIntegrity(); } catch (error) { guardFailure = { code: error.code, issues: error.issues }; }
assert.equal(guardFailure?.code, 'legal_artifact_mismatch');
assert.deepEqual(guardFailure.issues.sort(), Object.keys(files).map(path => `source_mismatch:${path}`).sort());
const browser = JSON.parse(readFileSync(new URL('browser.txt', import.meta.url), 'utf8').match(/### Result\s+(\{[^\r\n]+\})/)[1]);
assert.equal(browser.checks, 53); assert.equal(browser.external, 0); assert.equal(browser.realApi, 0);
const log = readFileSync(new URL('node.txt', import.meta.url), 'utf8');
assert(log.includes('tests 17')); assert(log.includes('pass 17')); assert(log.includes('fail 0'));
const lint = json(new URL('eslint.json', import.meta.url)), baseLint = json(new URL('eslint-base.json', import.meta.url));
assert.equal(lint.length, 7); assert(lint.every(result => !result.errorCount));
const warnings = lint.flatMap(result => result.messages.map(({ ruleId, message }) => ({ ruleId, message })));
assert.equal(warnings.length, 1);
assert.deepEqual(warnings, baseLint.flatMap(result => result.messages.map(({ ruleId, message }) => ({ ruleId, message }))));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
for (const file of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const originalUntracked = json(`${dir}evidence/round2-held-identities/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
copyFileSync('output/playwright/sweep-held-profile.png', new URL('held-profile.png', import.meta.url));
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify({ base, server, prior,
  contract: { version: 'held-text-2026-10-30.4', sha256: hash(contractBytes), state: 'merged exact source, fixture contract only; changes-required #1293' },
  sourceHashes, node: { pass: 17, fail: 0 }, browser, lint: { files: 7, errors: 0, warnings: 1, newWarnings: 0, inherited: warnings },
  backendTests: { runHere: false, vitestInstalled: existsSync('backend-logic/node_modules/vitest'), supabaseDependencyInstalled: existsSync('backend-logic/node_modules/@supabase/supabase-js'), sourceIdentityVerified: true },
  guardFailure, guards, activationAllowed: false, bindingRequest: 'unchanged; same three mismatches; candidate only', originalUntracked,
  ownFindingsUnchanged: true, socialLedgerUnchanged: true, phone: 'untouched; no fresh preservation claim',
  mainUiTouched: 'approved011 Main profile review fields, own-list/item-status reads, draft/error handling and save gating',
  screenshotSha256: hash(readFileSync(new URL('held-profile.png', import.meta.url))),
  state: 'PS-SAFE-API-011 remains open P0; Main profile metadata/read client facet implemented',
  limits: ['server R1 cancellation/unknown503, R2 stale replay, R3 native final lookup/profile metadata, R4 context remain',
    'no new withdrawal or same-key native replay enabled against known unsafe semantics',
    'Reader/Verse profile clients and other011 renderers remain; URL draft reload persistence is not added',
    'physical, independently reviewed and final-release proof pending; migration11 remains server release work'],
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceHashes: paths.length, node: 17, browser: browser.checks, legalMismatches: Object.keys(files).length, originalUntracked: originalUntracked.length }) + '\n');
