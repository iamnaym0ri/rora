import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '22dafa0d6d09b274d57a118ec0d4b387d092875e';
const contractSource = 'f8835044db98f8925e3aa102fede24ea601a6e4e';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const paths = ['src/platform/heldText.js', 'src/platform/heldText.test.mjs', 'src/platform/reliableActions.js',
  'src/components/discussion/useCommentController.js', 'src/main/messages/MessagesSection.jsx',
  'src/main/messages/lib/heldMainMessage.js', 'src/main/messages/lib/heldMainMessage.test.mjs',
  'tests/fixtures/platform-sweep-held-comments.jsx', 'tests/fixtures/platform-sweep-held-comments.browser.mjs',
  'tests/fixtures/platform-sweep-held-messages.jsx', 'tests/fixtures/platform-sweep-held-messages.browser.mjs'].map(path => `rora-frontend/${path}`);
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
  'round2-held-verse.md': 'ce5cd5ed9f516d7819c6fad2713c13b461596b7d4df40284c9a23b17db595ee2',
  'context.md': '46a9d3911174734dc19893fe87ea5c9ee62e5af5977735e34b091e47c89ebb9e',
  'evidence/round2-held-verse/verification.json': '8cb0bbc25fe9c07e6a78dce49e2593627b40ceef872813645f2862a36363d2e8',
  'evidence/round2-held-verse/held-verse.png': 'a9bd91018d2f72cecc48f0e13877221cd6dfe4c15dfb950d23c30a780654edc6',
};
for (const [path, expected] of Object.entries(inputs)) assert.equal(hash(git('show', `${base}:${dir}${path}`)), expected);
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
const contractBytes = git('show', `${contractSource}:${contractPath}`);
const contract = JSON.parse(contractBytes); assert.equal(contract.version, 'held-text-2026-10-30.4');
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
const comments = browser('comments-browser.txt'), messages = browser('messages-browser.txt');
assert.equal(comments.checks, 131); assert.equal(messages.checks, 67);
for (const result of [comments, messages]) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); }
for (const [name, count] of [['node.txt', 20], ['recovery.txt', 7], ['send-policy.txt', 12]]) {
  const log = readFileSync(new URL(name, import.meta.url), 'utf8');
  assert(log.includes(`tests ${count}`)); assert(log.includes(`pass ${count}`)); assert(log.includes('fail 0'));
}
const lint = json(new URL('eslint.json', import.meta.url)); assert.equal(lint.length, 11); assert(lint.every(result => !result.errorCount && !result.warningCount));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
for (const file of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const originalUntracked = json(`${dir}evidence/round2-held-verse/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
copyFileSync('output/playwright/sweep-held-messages.png', new URL('held-messages.png', import.meta.url));
copyFileSync('output/playwright/sweep-held-comments.png', new URL('held-comments.png', import.meta.url));
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify({ base, inputs, contractSource,
  contract: { version: contract.version, sha256: hash(contractBytes), use: 'fetched fixture reference only; NOT merged or independently reviewed here' },
  sourceHashes, node: { focused: 20, recovery: 7, sendPolicy: 12, total: 39, fail: 0 }, comments, messages,
  lint: { files: 11, errors: 0, warnings: 0 }, guardFailure, guards, activationAllowed: false,
  bindingRequest: 'same three mismatches; unchanged cumulative request; candidate only', originalUntracked,
  findingsUnchanged: true, socialLedgerUnchanged: true, phone: 'untouched; no fresh preservation claim',
  mainUiTouched: 'approved 011 comment/Main DM held edit identity, own-list projection and original-operation status recovery; no layout changes',
  screenshots: Object.fromEntries(['held-comments.png', 'held-messages.png'].map(name => [name, hash(readFileSync(new URL(name, import.meta.url)))])),
  state: 'PS-SAFE-API-011 remains open P0; canonical comment/Main DM held identities and root action 202 normalization source implemented',
  limits: ['server source not incorporated; iMac release-recovery findings remain open',
    'surface reads capped at 50; Main edit context lacks threadId, so only loaded canonical message IDs qualify',
    'no unkeyed edit replay or text correlation added; durable server recovery still required',
    'remaining 011 renderers, bios and legacy comments; independent/physical/final-release proofs pending'],
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceHashes: paths.length, node: 39, comments: comments.checks, messages: messages.checks, legalMismatches: Object.keys(files).length, originalUntracked: originalUntracked.length }) + '\n');
