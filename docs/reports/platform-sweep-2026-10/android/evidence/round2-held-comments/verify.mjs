import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = 'ec57baee858e54716a8f3036e63999edaaa4d91d';
const server = '35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const write = (name, data) => writeFileSync(new URL(name, import.meta.url), JSON.stringify(data, null, 2) + '\n');
const paths = ['src/platform/heldText.js', 'src/platform/useHeldText.js', 'src/components/discussion/HeldComments.jsx',
  'src/components/discussion/heldComments.css', 'src/components/discussion/useCommentController.js',
  'src/main/feed/MainCommentsSheet.jsx', 'src/main/feed/commentDelivery.js', 'src/main/feed/commentDelivery.test.mjs',
  'src/platform/heldText.test.mjs', 'tests/fixtures/platform-sweep-held-comments.html', 'tests/fixtures/platform-sweep-held-comments.jsx',
  'tests/fixtures/platform-sweep-held-comments.vite.mjs', 'tests/fixtures/platform-sweep-held-comments.browser.mjs'].map(p => `rora-frontend/${p}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
  for (const path of git('diff', '--cached', '--name-only', base).toString().trim().split(/\r?\n/)) assert(paths.includes(path) || path.startsWith('docs/reports/platform-sweep-2026-10/android/'), path);
}
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared', 'rora-frontend/ios']) {
  assert.equal(git('diff', '--name-only', base, '--', territory).toString(), '');
  assert.equal(git('diff', '--cached', '--name-only', base, '--', territory).toString(), '');
}
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
const contractBytes = readFileSync(contractPath);
assert.equal(hash(contractBytes), hash(git('show', `${server}:${contractPath}`)));
assert.equal(JSON.parse(contractBytes).version, 'held-text-2026-10-29.1');
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const mismatches = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, expected]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return required === expected ? [] : [[path, { current: expected, required }]];
}));
const previousRequest = json('docs/reports/platform-sweep-2026-10/android/evidence/round2-server-age-recovery/legal-binding-request.json');
assert.deepEqual(Object.keys(mismatches).sort(), Object.keys(previousRequest.files).sort());
for (const [path, value] of Object.entries(mismatches)) assert.equal(value.required, previousRequest.files[path].required);
const { assertLegalArtifactIntegrity } = await import(pathToFileURL(resolve('shared/legal/releaseGuard.mjs')));
let guardFailure;
try { assertLegalArtifactIntegrity(); } catch (error) { guardFailure = { code: error.code, issues: error.issues }; }
assert.equal(guardFailure?.code, 'legal_artifact_mismatch');
assert.deepEqual(guardFailure.issues.sort(), Object.keys(mismatches).map(p => `source_mismatch:${p}`).sort());
const raw = readFileSync(new URL('browser.txt', import.meta.url), 'utf8');
const browser = JSON.parse(raw.match(/### Result\s+(\{[^\r\n]+\})/)[1]);
assert.equal(browser.checks, 116); assert.equal(browser.external, 0); assert.equal(browser.realApi, 0);
const node = readFileSync(new URL('node.txt', import.meta.url), 'utf8');
assert.match(node, /tests 21/); assert.match(node, /pass 21/); assert.match(node, /fail 0/);
const lint = json(new URL('eslint.json', import.meta.url)); assert(lint.every(r => r.errorCount === 0 && r.warningCount === 0));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const value = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(value, false); return [site, value];
}));
for (const name of ['social-ledger.md', 'findings.json']) {
  const path = `docs/reports/platform-sweep-2026-10/android/${name}`;
  assert.equal(hash(readFileSync(path)), hash(git('show', `${base}:${path}`)));
}
const originalUntracked = json('docs/reports/platform-sweep-2026-10/android/evidence/round2-server-age-recovery/verification.json').originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path), path);
copyFileSync('output/playwright/sweep-held-comments.png', new URL('held-comments.png', import.meta.url));
write('verification.json', { base, contract: { source: server, version: 'held-text-2026-10-29.1', sha256: hash(contractBytes) },
  id: 'PS-SAFE-API-011', status: 'open; shared comment client facet source-implemented; other clients, server, reviews and installed proof remain',
  sourceHashes, node: { passed: 21, failed: 0 }, browser, lint: { files: lint.length, errors: 0, warnings: 0 },
  screenshot: { path: 'held-comments.png', sha256: hash(readFileSync(new URL('held-comments.png', import.meta.url))) },
  guards, activationAllowed: false, guardFailure, bindingRequest: 'unchanged from #1267; nine local mismatches, no new bound file changed',
  protectedTerritory: 'unchanged from base; no merge, migration or production operation', originalUntracked,
  socialLedgerUnchanged: true, findingsUnchanged: true, phone: 'untouched; no fresh preservation claim',
  limits: ['fixtures only, Chromium', 'native unkeyed edit lost-response correlation remains unresolved; no resend introduced',
    'DM/chat/bio and other comment controllers remain', 'guarded ordinary build/install and independent review remain'],
});
process.stdout.write(JSON.stringify({ node: 21, browser: browser.checks, sourceHashes: paths.length, legalMismatches: Object.keys(mismatches).length, originalUntracked: originalUntracked.length }) + '\n');
