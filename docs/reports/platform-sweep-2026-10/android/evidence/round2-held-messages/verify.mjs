import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '6207a371a07bf741a6a1ef45bdbcbcd637cfd9bb';
const server = '35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const write = (name, data) => writeFileSync(new URL(name, import.meta.url), JSON.stringify(data, null, 2) + '\n');
const inputHashes = {
  'round2-held-comments.md': '188175889f2adfb00c2d4c39ffa456948da2f7af04cb2455216b0c9f4716ba24',
  'context.md': '13a40d10aa76b749e9fdcb3789af82d82c2f1975f6bdfddc7243fc6adf7b0606',
  'evidence/round2-held-comments/verification.json': '1d06dde74e9e3992144030cda203cef90a8d33048fe4c21aa35eeab48f9806e2',
  'evidence/round2-held-comments/held-comments.png': 'bef64b30fa83120e70c5056b095f33f72e7bfab6ca7dbd93a8e7924ba099b2ab',
};
for (const [path, expected] of Object.entries(inputHashes)) assert.equal(hash(git('show', `${base}:${dir}${path}`)), expected);
const paths = ['src/main/messages/MessagesSection.jsx', 'src/main/messages/components/HeldMessages.jsx',
  'src/main/messages/lib/heldMainMessage.js', 'src/main/messages/lib/heldMainMessage.test.mjs',
  'src/platform/useHeldText.js', 'src/platform/reliableActions.js', 'src/platform/useReliableAction.js',
  'src/main/contracts/failedSendsPersist.test.mjs', 'tests/fixtures/platform-sweep-held-messages.html',
  'tests/fixtures/platform-sweep-held-messages.jsx', 'tests/fixtures/platform-sweep-held-messages.vite.mjs',
  'tests/fixtures/platform-sweep-held-messages.browser.mjs'].map(p => `rora-frontend/${p}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
  for (const path of git('diff', '--cached', '--name-only', base).toString().trim().split(/\r?\n/)) assert(paths.includes(path) || path.startsWith(dir), path);
}
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared', 'rora-frontend/ios']) {
  assert.equal(git('diff', '--name-only', base, '--', territory).toString(), '');
  assert.equal(git('diff', '--cached', '--name-only', base, '--', territory).toString(), '');
}
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
const contractBytes = readFileSync(contractPath);
assert.equal(hash(contractBytes), hash(git('show', `${server}:${contractPath}`)));
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const mismatches = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, expected]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return required === expected ? [] : [[path, { current: expected, required }]];
}));
const previous = json(`${dir}evidence/round2-server-age-recovery/legal-binding-request.json`);
assert.deepEqual(Object.keys(mismatches).sort(), Object.keys(previous.files).sort());
for (const [path, value] of Object.entries(mismatches)) assert.equal(value.required, previous.files[path].required);
const request = { base, mergedServer: server, activationAllowed: false, files: mismatches,
  instruction: 'Cumulative tracking only. Per coordinator cadence, submit with the client-source candidate, not intermediate client-work. Server owns the refresh. Nine required hashes unchanged from #1267. No legal text changed.' };
writeFileSync(`${dir}legal-binding-request.json`, JSON.stringify(request, null, 2) + '\n');
const { assertLegalArtifactIntegrity } = await import(pathToFileURL(resolve('shared/legal/releaseGuard.mjs')));
let guardFailure;
try { assertLegalArtifactIntegrity(); } catch (error) { guardFailure = { code: error.code, issues: error.issues }; }
assert.equal(guardFailure?.code, 'legal_artifact_mismatch');
assert.deepEqual(guardFailure.issues.sort(), Object.keys(mismatches).map(p => `source_mismatch:${p}`).sort());
const browserResult = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').match(/### Result\s+(\{[^\r\n]+\})/)[1]);
const browser = browserResult('browser.txt'), comments = browserResult('comments-regression.txt');
assert.equal(browser.checks, 64); assert.equal(comments.checks, 116);
for (const result of [browser, comments]) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); }
const nodeSummary = name => {
  const raw = readFileSync(new URL(name, import.meta.url), 'utf8');
  return { tests: Number(raw.match(/ℹ tests (\d+)/)[1]), passed: Number(raw.match(/ℹ pass (\d+)/)[1]), failed: Number(raw.match(/ℹ fail (\d+)/)[1]),
    failures: [...new Set([...raw.matchAll(/^✖ (.+?) \([\d.]+ms\)/gm)].map(m => m[1]))].sort() };
};
const focused = nodeSummary('node-focused.txt'), broad = nodeSummary('node.txt'), baseline = nodeSummary('node-base.txt');
assert.equal(focused.tests, 65); assert.equal(focused.failed, 0);
assert.equal(broad.tests, 100); assert.equal(broad.passed, 94); assert.equal(broad.failed, 6);
assert.equal(baseline.tests, 96); assert.equal(baseline.passed, 90); assert.equal(baseline.failed, 6);
assert.deepEqual(broad.failures, baseline.failures);
const lint = json(new URL('eslint.json', import.meta.url)); assert(lint.every(r => r.errorCount === 0 && r.warningCount === 0));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const value = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(value, false); return [site, value];
}));
for (const name of ['social-ledger.md', 'findings.json']) assert.equal(hash(readFileSync(`${dir}${name}`)), hash(git('show', `${base}:${dir}${name}`)));
const originalUntracked = json(`${dir}evidence/round2-server-age-recovery/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path), path);
copyFileSync('output/playwright/sweep-held-messages.png', new URL('held-messages.png', import.meta.url));
write('verification.json', { base, inputHashes, contract: { source: server, version: 'held-text-2026-10-29.1', sha256: hash(contractBytes) },
  id: 'PS-SAFE-API-011', status: 'open; Main DM held client facet source-implemented; other clients, server, reviews and installed proof remain',
  sourceHashes, focused, broad, baseline, browser, commentsRegression: comments, lint: { files: lint.length, errors: 0, warnings: 0 },
  screenshot: { path: 'held-messages.png', sha256: hash(readFileSync(new URL('held-messages.png', import.meta.url))) }, guards, activationAllowed: false,
  guardFailure, bindingRequest: `${dir}legal-binding-request.json (cumulative; send only with candidate)`,
  protectedTerritory: 'unchanged from base; no merge, migration or production operation', originalUntracked,
  socialLedgerUnchanged: true, findingsUnchanged: true, phone: 'untouched; no fresh preservation claim',
  limits: ['fixtures only; Chromium, not physical phones', 'Main/native unkeyed edit lost-response correlation needs server semantics',
    'Verse DM/chat/bio and other comment controllers remain', 'guarded ordinary build/install and independent review remain', 'six inherited broad-test failures reproduced on exact base'],
});
process.stdout.write(JSON.stringify({ focused: focused.tests, broad: { passed: broad.passed, inheritedFailures: broad.failed }, browser: browser.checks,
  comments: comments.checks, sourceHashes: paths.length, legalMismatches: Object.keys(mismatches).length, originalUntracked: originalUntracked.length }) + '\n');
