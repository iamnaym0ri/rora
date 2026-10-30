import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base = '278693dcf4da1b18b9cc85977f4f69e335235ee0';
const server = 'eeb1531515f5dc205f9dce9e617fa4d8968caf42';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const inputs = {
  'phase3-round2.md': 'eaa50ee5d438a51149f3eaa1f475d7bd6932e6e7f363040489a955b0f0975674',
  'contracts/held-text-contract.json': 'daba4abf729b62d7dbca2e5098dcb65bfa4dd7df470e255e3188d82686b1228e',
  'evidence/r2-review-de0dae8a/heldTexts.pgproof.json': 'a2ed039c2aaac683924d04cffddc32eba9d0c9d551ce0ddde3eb66199562ed7a',
};
for (const [path, expected] of Object.entries(inputs)) assert.equal(hash(readFileSync(`docs/reports/platform-sweep-2026-10/server/${path}`)), expected);
for (const path of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'docs/reports/platform-sweep-2026-10/server'])
  assert.equal(git('diff', '--name-only', server, '--', path).toString(), '', `Imported territory differs: ${path}`);
assert.equal(git('diff', '--name-only', base, '--', 'rora-frontend/ios').toString(), '');
const paths = [...new Set([
  ...git('diff', '--name-only', base, '--', 'rora-frontend/src', 'rora-frontend/tests/fixtures').toString().trim().split(/\r?\n/),
  'rora-frontend/src/platform/heldTextV6.test.mjs', 'rora-frontend/tests/fixtures/platform-sweep-held-v6.browser.mjs',
])].filter(Boolean);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected, path);
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const mismatches = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, current]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return current === required ? [] : [[path, { current, required }]];
}));
assert.deepEqual(mismatches, json(`${dir}legal-binding-request.json`).files);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
const originalUntracked = json(`${dir}evidence/round2-held-chatblock/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
if (process.argv.includes('--staged')) assert.deepEqual(untracked, originalUntracked);
for (const path of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${path}`)), hash(git('show', `${base}:${dir}${path}`)));
const browser = path => {
  const log = readFileSync(new URL(path, import.meta.url), 'utf8'); assert(!log.includes('### Error'), path);
  const result = JSON.parse(log.match(/### Result\s+(\{[^\r\n]+\})/)[1]); assert.equal(result.external, 0); assert.equal(result.realApi, 0); return result;
};
const browsers = Object.fromEntries(['main-browser.txt', 'reader-browser.txt', 'reader-edges-browser.txt', 'native-browser.txt'].map(path => [path, browser(path)]));
assert.equal(browsers['main-browser.txt'].checks, 28); assert.equal(browsers['reader-browser.txt'].checks, 120);
assert.equal(browsers['reader-edges-browser.txt'].checks, 20); assert.equal(browsers['native-browser.txt'].checks, 45);
for (const [path, pass] of [['node.txt', 54], ['recovery-node.txt', 19]]) {
  const log = readFileSync(new URL(path, import.meta.url), 'utf8'); assert(log.includes(`pass ${pass}`)); assert(log.includes('fail 0'));
}
const lint = json(new URL('eslint.json', import.meta.url)); assert.equal(lint.length, 15); assert(lint.every(value => !value.errorCount && !value.warningCount));
const negative = json(new URL('negative-control.json', import.meta.url)); assert.equal(negative.base, base); assert.equal(negative.old.sends, 2); assert.equal(negative.current.sends, 1);
const evidenceFiles = ['main-browser.txt', 'reader-browser.txt', 'reader-edges-browser.txt', 'native-browser.txt', 'node.txt', 'recovery-node.txt', 'eslint.json', 'negative-control.json', 'negative-control.mjs', 'reader-run.mjs', 'reader-edges-run.mjs', 'native-run.mjs'];
const receipt = { base, mergedServer: server, contract: 'held-text-2026-10-30.6', inputs, sourceHashes,
  evidenceHashes: Object.fromEntries(evidenceFiles.map(path => [path, hash(readFileSync(new URL(path, import.meta.url)))])),
  browsers, node: { pass: 73, fail: 0 }, lint: { files: 15, errors: 0, warnings: 0 }, negativeControl: negative,
  parentLinkContractRequest: hash(readFileSync(`${dir}parent-link-contract-request.json`)),
  guards, activationAllowed: false, legalMismatches: Object.keys(mismatches), originalUntracked,
  state: '011 client facet implemented and fixture-verified; PS-3.04 in_progress, overall 011 still pending remaining clients and release proof. 904 contract requested only.',
  mainUiTouched: 'Main DM final refusal recovery and restart copy; Main-facing native comment Edit saved text and final decision copy.',
  socialLedgerUnchanged: true, phone: 'untouched; historical preservation carried, no fresh claim',
  limits: ['remaining 011 clients', '904 server contract/screens', 'candidate-only binding refresh, ordinary build and both phone proofs', 'fixture/server source is not deployed'],
};
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceFiles: paths.length, browserAssertions: 213, nodePass: 73, legalMismatches: Object.keys(mismatches).length, originalUntracked: originalUntracked.length }) + '\n');
