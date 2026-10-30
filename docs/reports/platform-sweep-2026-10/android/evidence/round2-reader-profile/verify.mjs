import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base = 'd24e9f24b674ffed18142fb675702687006752c2';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = value => createHash('sha256').update(value).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
assert.equal(hash(readFileSync(`${dir}round2-held-v5.md`)), 'fc383265f0905bf1105f41120d45ab522a4560b2b50389aa3e891cf2819a2057');
assert.equal(hash(readFileSync(`${dir}evidence/round2-held-v5/verification.json`)), '2446573ce69a0d787af3fd0524cdbffc81b77544796585d60162b7de59af996d');
for (const path of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'rora-frontend/ios', 'docs/reports/platform-sweep-2026-10/server'])
  assert.equal(git('diff', '--name-only', base, '--', path).toString(), '', `Outside territory: ${path}`);
const paths = [
  'src/blocks/features/reader/readerProfileReview.js', 'src/blocks/features/reader/readerProfileReview.test.mjs',
  'src/blocks/features/reader/useReaderProfileReview.js', 'src/blocks/features/reader/useReaderRuntime.js', 'src/blocks/features/reader/parts/ReaderOverlays.jsx',
  'tests/fixtures/platform-sweep-reader-profile.jsx', 'tests/fixtures/platform-sweep-reader-profile.html',
  'tests/fixtures/platform-sweep-reader-profile.browser.mjs', 'tests/fixtures/platform-sweep-reader-profile-edges.browser.mjs',
].map(path => `rora-frontend/${path}`);
const sourceHashes = Object.fromEntries(paths.map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
}
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const mismatches = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, current]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return current === required ? [] : [[path, { current, required }]];
}));
assert.deepEqual(mismatches, json(`${dir}legal-binding-request.json`).files); assert.equal(Object.keys(mismatches).length, 3);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
const originalUntracked = json(`${dir}evidence/round2-held-chatblock/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
for (const file of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const browser = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').match(/### Result\s+(\{[^\r\n]+\})/)[1]);
const browsers = { main: browser('browser.txt'), edges: browser('edges-browser.txt') };
assert.equal(browsers.main.checks, 111); assert.equal(browsers.edges.checks, 20);
for (const result of Object.values(browsers)) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); }
const node = readFileSync(new URL('node.txt', import.meta.url), 'utf8'); assert(node.includes('pass 26')); assert(node.includes('fail 0'));
const lint = json(new URL('eslint.json', import.meta.url)); assert.equal(lint.length, 5); assert(lint.every(result => !result.errorCount && !result.warningCount));
const negative = json(new URL('negative-control.json', import.meta.url)); assert.equal(negative.base, base);
copyFileSync('output/playwright/sweep-reader-profile.png', new URL('reader-profile.png', import.meta.url));
const receipt = { base, serverContract: 'de0dae8a / held-text-2026-10-30.5; source only, #1301 correction pending', sourceHashes,
  browsers, node: { pass: 26, fail: 0 }, lint: { files: 5, errors: 0, warnings: 0 }, negativeControl: negative,
  evidenceHashes: Object.fromEntries(['browser.txt', 'edges-browser.txt', 'node.txt', 'eslint.json', 'negative-control.json', 'negative-control.mjs', 'reader-profile.png'].map(path => [path, hash(readFileSync(new URL(path, import.meta.url)))])),
  legalMismatches: Object.keys(mismatches), guards, activationAllowed: false, originalUntracked,
  state: 'PS-SAFE-API-011 open P0; Reader member-profile facet implemented/fixture-verified; PS-3.04 in_progress',
  mainUiTouched: 'none', socialLedgerUnchanged: true, phone: 'untouched; no fresh preservation claim',
  limits: ['server #1301 correction and delta review pending; terminal uncertainty retained', 'other 011 clients remain', 'candidate binding refresh, ordinary build and A16/iPhone proof pending', 'isolated Reader overlay fixture, not full-shell/physical certification'],
};
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceFiles: paths.length, browserAssertions: 131, nodePass: 26, legalMismatches: 3, originalUntracked: originalUntracked.length }) + '\n');
