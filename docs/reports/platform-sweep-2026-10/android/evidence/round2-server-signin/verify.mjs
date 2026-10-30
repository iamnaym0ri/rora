import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '7edbe7bcce84e043a271e4f525ebfa3245a69f1a';
const server = 'fc6c3cf7f582ce4fadb6e910a8735023c25b7e8e';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const paths = ['src/Auth.jsx', 'src/pages/Login.jsx', 'src/pages/auth/SignupGate.jsx', 'src/pages/auth/signInRegion.js',
  'src/pages/auth/signInRegion.test.mjs', 'src/main/utils/oauthErrorCopy.js', 'src/blocks/features/showcase/ShowcaseComposer.jsx',
  'src/blocks/features/showcase/showcaseDraftRecovery.js', 'tests/showcase-draft-recovery.test.mjs',
  'tests/fixtures/platform-sweep-signin-region.jsx', 'tests/fixtures/platform-sweep-signin-region.browser.mjs',
  'tests/fixtures/platform-sweep-signin-region.html', 'tests/fixtures/platform-sweep-server-incorporation.vite.mjs',
  'tests/fixtures/platform-sweep-showcase.jsx', 'tests/fixtures/platform-sweep-upload-status.browser.mjs'].map(p => `rora-frontend/${p}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
  assert.deepEqual(git('diff', '--cached', '--name-only', base, '--', 'rora-frontend').toString().trim().split(/\r?\n/).sort(), paths.slice().sort());
}
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'docs/reports/platform-sweep-2026-10/server']) {
  assert.equal(git('diff', server, '--name-only', '--', territory).toString(), '', territory);
  assert.equal(git('diff', '--cached', server, '--name-only', '--', territory).toString(), '', territory);
}
assert.equal(git('diff', base, '--name-only', '--', 'rora-frontend/ios').toString(), '');
const contracts = Object.fromEntries(['signup-gates', 'held-text', 'upload-status', 'quiet-hours'].map(name => {
  const path = `docs/reports/platform-sweep-2026-10/server/contracts/${name}-contract.json`;
  const sha256 = hash(readFileSync(path)); assert.equal(sha256, hash(git('show', `${server}:${path}`)));
  return [name, { version: json(path).version, sha256 }];
}));
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const files = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, current]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return current === required ? [] : [[path, { current, required }]];
}));
assert.deepEqual(Object.keys(files).sort(), ['rora-frontend/src/Auth.jsx', 'rora-frontend/src/main/utils/oauthErrorCopy.js', 'rora-frontend/src/pages/Login.jsx'].sort());
writeFileSync(`${dir}legal-binding-request.json`, JSON.stringify({ base, mergedServer: server, activationAllowed: false, files,
  instruction: 'Cumulative tracking only. Submit with client-source, never an intermediate refresh. Server owns bindings. The imported source resolves the previous nine mismatches; these three are the current sign-in delta. No legal text changed.' }, null, 2) + '\n');
const { assertLegalArtifactIntegrity } = await import(pathToFileURL(resolve('shared/legal/releaseGuard.mjs')));
let guardFailure;
try { assertLegalArtifactIntegrity(); } catch (error) { guardFailure = { code: error.code, issues: error.issues }; }
assert.equal(guardFailure?.code, 'legal_artifact_mismatch');
assert.deepEqual(guardFailure.issues.sort(), Object.keys(files).map(p => `source_mismatch:${p}`).sort());
const browser = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').match(/### Result\s+(\{[^\r\n]+\})/)[1]);
const signIn = browser('browser-signin.txt'), upload = browser('browser-upload.txt');
assert.equal(signIn.checks, 81); assert.equal(upload.checks, 57);
for (const result of [signIn, upload]) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); }
const nodeText = readFileSync(new URL('node.txt', import.meta.url), 'utf8');
assert.match(nodeText, /ℹ tests 79/); assert.match(nodeText, /ℹ pass 79/); assert.match(nodeText, /ℹ fail 0/);
const lint = json(new URL('eslint.json', import.meta.url)); assert.equal(lint.length, 14); assert(lint.every(r => !r.errorCount && !r.warningCount));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
for (const file of ['findings.json', 'social-ledger.md']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const originalUntracked = json(`${dir}evidence/round2-held-messages/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(l => l.startsWith('?? ')).map(l => l.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
copyFileSync('output/playwright/sweep-signin-region.png', new URL('signin-region.png', import.meta.url));
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify({ base, server, contracts, sourceHashes,
  ids: { 'PS-AGE-LEGAL-901': 'sign-in client fallback source-implemented; physical/live proof pending', 'PS-FUNC-IOS-717': 'v2 client receipt/expiry source-implemented; phone cleanup pending', 'PS-SAFE-API-011': 'contract consumed; H1-H4 and receipt/edit questions still open' },
  node: { pass: 79, fail: 0 }, signIn, upload, lint: { files: 14, errors: 0, warnings: 0 },
  oauthContract: 'Full backend runner stops at missing @supabase/supabase-js after isolated cached dotenv resolution. No pass claimed. Exact emitted-code vocabulary port passes in signInRegion.test.mjs.',
  guards, activationAllowed: false, guardFailure, bindingRequest: `${dir}legal-binding-request.json`,
  importedTerritory: 'All backend/admin/shared/embed-worker/server-report bytes equal exact fc6c3cf7; no Android edits. iOS unchanged from base.',
  socialLedgerUnchanged: true, findingsUnchanged: true, originalUntracked, phone: 'untouched; no fresh preservation claim',
  screenshotSha256: hash(readFileSync(new URL('signin-region.png', import.meta.url))),
  limits: ['fixture-only Chromium, not phone touch or live API', 'server review #1278 changes-required for 011 H1-H4', 'no ordinary build/install until candidate binding refresh', 'full backend OAuth runner still required on assembled source'],
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceHashes: paths.length, node: 79, signIn: signIn.checks, upload: upload.checks, legalMismatches: Object.keys(files).length, originalUntracked: originalUntracked.length }) + '\n');
