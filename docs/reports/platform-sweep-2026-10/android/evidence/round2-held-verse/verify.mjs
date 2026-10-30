import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '262c5dd82362c7c61bdb7c043b8ccb06b60ba994';
const contractSource = 'cdfc2419ab393505a918ea17f179452c9b986179';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const paths = ['src/platform/useHeldText.js', 'src/platform/verseHeldMessages.js', 'src/platform/verseHeldMessages.test.mjs',
  'src/verses/aestheticPhone/AestheticPhoneMessages.jsx', 'tests/fixtures/platform-sweep-held-verse.jsx',
  'tests/fixtures/platform-sweep-held-verse.browser.mjs', 'tests/fixtures/platform-sweep-held-verse.html',
  'tests/fixtures/platform-sweep-held-verse.vite.mjs'].map(path => `rora-frontend/${path}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
  assert.deepEqual(git('diff', '--cached', '--name-only', base, '--', 'rora-frontend').toString().trim().split(/\r?\n/).sort(), paths.slice().sort());
}
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'rora-frontend/ios', 'docs/reports/platform-sweep-2026-10/server']) {
  assert.equal(git('diff', base, '--name-only', '--', territory).toString(), '');
  assert.equal(git('diff', '--cached', base, '--name-only', '--', territory).toString(), '');
}
const inputs = {
  'round2-server-signin.md': '37ee82b9eed0875c880a7b9a374380f63b7fad929294e5c234ee3ffd51e3c9eb',
  'context.md': '47972c9682d346faded29678ecc3e8192b8a2c6329d282081d3bca749c1da5ab',
  'evidence/round2-server-signin/verification.json': 'd7a4d927a1b1d24b8edd512a01850f589f906734172c10090c0e69e4b2f1bb67',
  'evidence/round2-server-signin/signin-region.png': 'c6bd82f780daf370aabd5543b9d3e5a84207f1bffc93227e599d8eb609ec620e',
};
for (const [path, expected] of Object.entries(inputs)) assert.equal(hash(git('show', `${base}:${dir}${path}`)), expected);
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
const contractBytes = git('show', `${contractSource}:${contractPath}`);
const contract = JSON.parse(contractBytes); assert.equal(contract.version, 'held-text-2026-10-30.3');
writeFileSync(new URL('held-text-contract.pinned.json', import.meta.url), contractBytes);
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
const browser = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').match(/### Result\s+(\{[^\r\n]+\})/)[1]);
const verse = browser('browser.txt'), comments = browser('comments-regression.txt'), messages = browser('messages-regression.txt');
assert.equal(verse.checks, 83); assert.equal(comments.checks, 116); assert.equal(messages.checks, 64);
for (const result of [verse, comments, messages]) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); }
const nodeText = readFileSync(new URL('node.txt', import.meta.url), 'utf8');
assert.match(nodeText, /ℹ tests 15/); assert.match(nodeText, /ℹ pass 15/); assert.match(nodeText, /ℹ fail 0/);
const lint = json(new URL('eslint.json', import.meta.url)); assert.equal(lint.length, 7); assert(lint.every(result => !result.errorCount && !result.warningCount));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
for (const file of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const originalUntracked = json(`${dir}evidence/round2-server-signin/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
copyFileSync('output/playwright/platform-sweep-held-verse.png', new URL('held-verse.png', import.meta.url));
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify({ base, inputs, contractSource,
  contract: { version: contract.version, sha256: hash(contractBytes), use: 'pinned fixture contract only; NOT merged or independently reviewed here' },
  sourceHashes, node: { pass: 15, fail: 0 }, verse, comments, messages, lint: { files: 7, errors: 0, warnings: 0 },
  guardFailure, guards, activationAllowed: false, bindingRequest: 'unchanged three mismatches; candidate only',
  originalUntracked, findingsUnchanged: true, socialLedgerUnchanged: true, phone: 'untouched; no fresh preservation claim',
  mainUiTouched: 'none', screenshotSha256: hash(readFileSync(new URL('held-verse.png', import.meta.url))),
  state: 'PS-SAFE-API-011 remains open; Aesthetic phone direct acknowledgement/read subset source implemented',
  limits: ['physical and installed proof pending', 'held contract .3 not merged yet; .1 responses without context are conservatively rejected',
    'unkeyed sends/edits still need exact lost-response recovery; no operation key invented',
    'surface read max 50 may omit older conversation holds; requires context/pagination backend contract',
    'remaining renderers, bios, legacy comments and .3 common/Main edit adaptation still open'],
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceHashes: paths.length, node: 15, verse: verse.checks, comments: comments.checks, messages: messages.checks, legalMismatches: Object.keys(files).length, originalUntracked: originalUntracked.length }) + '\n');
