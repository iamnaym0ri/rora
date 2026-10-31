import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const base = '7aba1f5fea9f9c1bed580d2ca788d07bad69da6d';
const reference = 'de0dae8a0e5e246c455c953cc41ed3e87edc679c';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const paths = ['src/blocks/features/chatBlock.jsx', 'tests/fixtures/platform-sweep-held-chatblock.jsx',
  'tests/fixtures/platform-sweep-held-chatblock.html', 'tests/fixtures/platform-sweep-held-chatblock.vite.mjs',
  'tests/fixtures/platform-sweep-held-chatblock.browser.mjs'].map(path => `rora-frontend/${path}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
  assert.deepEqual(git('diff', '--cached', '--name-only', base, '--', 'rora-frontend').toString().trim().split(/\r?\n/).sort(), paths.slice().sort());
}
for (const territory of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'docs/reports/platform-sweep-2026-10/server', 'rora-frontend/ios']) {
  assert.equal(git('diff', base, '--name-only', '--', territory).toString(), '');
  assert.equal(git('diff', '--cached', base, '--name-only', '--', territory).toString(), '');
}
const prior = {
  'round2-server-profile.md': '7f71058cfcd98350b861b870ebe9af9f7d00dac152b229056837f8baf153a757',
  'context.md': '58fde0e475d72e0916be0a42d83af2b36f1e98258f0def8e6f465f1559bb70b9',
  'evidence/round2-server-profile/verification.json': 'e709461b229803f62b2664da200ead3d88e42f7de62f3355ed63e5f58fdb2f62',
  'evidence/round2-server-profile/held-profile.png': 'd5915927823642d1d1f85231d61d1155ccf106a470cb31e2604f3ac811eb9fcd',
};
for (const [path, expected] of Object.entries(prior)) assert.equal(hash(git('show', `${base}:${dir}${path}`)), expected);
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
const contractBytes = git('show', `${reference}:${contractPath}`);
assert.equal(JSON.parse(contractBytes).version, 'held-text-2026-10-30.5');
assert.equal(json(contractPath).version, 'held-text-2026-10-30.4');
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
const browserText = readFileSync(new URL('browser.txt', import.meta.url), 'utf8');
assert(!browserText.includes('### Error'));
const browser = JSON.parse(browserText.match(/### Result\s+(\{[^\r\n]+\})/)[1]);
assert.equal(browser.checks, 185); assert.equal(browser.external, 0); assert.equal(browser.realApi, 0);
const log = readFileSync(new URL('node.txt', import.meta.url), 'utf8');
assert(log.includes('tests 19')); assert(log.includes('pass 19')); assert(log.includes('fail 0'));
const lint = json(new URL('eslint.json', import.meta.url));
assert.equal(lint.length, 4); assert(lint.every(result => !result.errorCount && !result.warningCount));
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
for (const file of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const originalUntracked = json(`${dir}evidence/round2-server-profile/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
const cleanup = json(new URL('cleanup.json', import.meta.url));
assert.equal(cleanup.listenersRemaining, 0); assert.equal(cleanup.browserClosed, true);
copyFileSync('output/playwright/platform-sweep-held-chatblock.png', new URL('held-chatblock.png', import.meta.url));
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify({ base, prior,
  reference: { commit: reference, version: 'held-text-2026-10-30.5', sha256: hash(contractBytes), merged: false, state: 'context only; implementation still uses prior .4 shapes' },
  sourceHashes, cleanup, node: { pass: 19, fail: 0 }, browser, lint: { files: 4, errors: 0, warnings: 0 },
  guardFailure, guards, activationAllowed: false, bindingRequest: 'unchanged; same three mismatches; candidate only', originalUntracked,
  serverAndIosUnchanged: true, ownFindingsUnchanged: true, socialLedgerUnchanged: true,
  phone: 'untouched; no fresh preservation claim', mainUiTouched: 'none',
  screenshotSha256: hash(readFileSync(new URL('held-chatblock.png', import.meta.url))),
  state: 'PS-SAFE-API-011 remains open P0; visible ChatBlock direct ack/read facet implemented',
  limits: ['.5 exact operation recovery, cancellation and context pagination not incorporated',
    'headless held edit returns false; full ChannelHub review UX remains',
    'fixture header intercepts pointer edit-menu selection; final suite uses keyboard; no full-shell/touch verdict',
    'other011 renderers, independent review and physical/final-release proof pending'],
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceHashes: paths.length, node: 19, browser: browser.checks, legalMismatches: Object.keys(files).length, originalUntracked: originalUntracked.length }) + '\n');
