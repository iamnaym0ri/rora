import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base = 'e1a114d9bac77bbc926010eb903ede6406a18533';
const server = 'de0dae8a0e5e246c455c953cc41ed3e87edc679c';
const dir = 'docs/reports/platform-sweep-2026-10/android/';
const git = (...args) => execFileSync('git', args);
const hash = value => createHash('sha256').update(value).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const contractPath = 'docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json';
assert.equal(hash(readFileSync(contractPath)), 'e3ebce18813c8847b039a5ad51c03d49e13d71ff3ebc175b8b79bec6a67f0fb3');
assert.equal(hash(readFileSync('docs/reports/platform-sweep-2026-10/server/phase3-round2.md')), '513620b5dfc09b0018516702eda4cb1f7a5b0880269038f303cc6ce3c40011ba');
for (const path of ['backend-logic', 'rora-admin-portal', 'shared', 'embed-worker', 'docs/reports/platform-sweep-2026-10/server']) {
  assert.equal(git('diff', '--name-only', server, '--', path).toString(), '', `Imported territory differs: ${path}`);
}
assert.equal(git('diff', '--name-only', base, '--', 'rora-frontend/ios').toString(), '');
const paths = git('diff', '--name-only', base, '--', 'rora-frontend').toString().trim().split(/\r?\n/).filter(Boolean);
for (const path of ['rora-frontend/src/platform/heldTextV5.test.mjs', 'rora-frontend/tests/fixtures/platform-sweep-held-v5.browser.mjs']) if (!paths.includes(path)) paths.push(path);
const sourceHashes = Object.fromEntries(paths.sort().map(path => [path, hash(readFileSync(path))]));
if (process.argv.includes('--staged')) {
  assert.deepEqual(sourceHashes, json(new URL('verification.json', import.meta.url)).sourceHashes);
  for (const [path, expected] of Object.entries(sourceHashes)) assert.equal(hash(git('show', `:${path}`)), expected);
}
const release = json('shared/legal/release.json'); assert.equal(release.activationAllowed, false);
const mismatches = Object.fromEntries(Object.entries(release.sourceBindings).flatMap(([path, current]) => {
  assert(!/(?:^|\/)parking(?:2|3)?\.(?:md|html)$/i.test(path));
  const required = hash(readFileSync(path)); return current === required ? [] : [[path, { current, required }]];
}));
assert.deepEqual(mismatches, json(`${dir}legal-binding-request.json`).files);
assert.equal(Object.keys(mismatches).length, 3);
const guards = Object.fromEntries(['rora-frontend', 'rora-landing', 'rora-waitlist'].map(site => {
  const enabled = json(`${site}/vercel.json`).git.deploymentEnabled; assert.equal(enabled, false); return [site, enabled];
}));
const originalUntracked = json(`${dir}evidence/round2-held-chatblock/verification.json`).originalUntracked;
const untracked = git('status', '--short').toString().split(/\r?\n/).filter(line => line.startsWith('?? ')).map(line => line.slice(3));
for (const path of originalUntracked) assert(untracked.includes(path));
for (const file of ['findings.json', 'social-ledger.md', 'legal-binding-request.json']) assert.equal(hash(readFileSync(`${dir}${file}`)), hash(git('show', `${base}:${dir}${file}`)));
const browser = name => JSON.parse(readFileSync(new URL(`${name}-browser.txt`, import.meta.url), 'utf8').match(/### Result\s+(\{[^\r\n]+\})/)[1]);
const browsers = Object.fromEntries(['v5', 'comments', 'profile', 'messages'].map(name => [name, browser(name)]));
assert.equal(Object.values(browsers).reduce((sum, result) => sum + result.checks, 0), 297);
for (const result of Object.values(browsers)) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); }
const node = readFileSync(new URL('node.txt', import.meta.url), 'utf8'); assert(node.includes('pass 62')); assert(node.includes('fail 0'));
const persistence = readFileSync(new URL('persistence.txt', import.meta.url), 'utf8'); assert(persistence.includes('pass 17')); assert(persistence.includes('fail 4'));
const baseline = readFileSync(new URL('persistence-baseline.txt', import.meta.url), 'utf8'); assert(baseline.includes('pass 3')); assert(baseline.includes('fail 4'));
const failures = text => text.split(/\r?\n/).filter(line => line.startsWith('✖ ')).map(line => line.replace(/ \([^()]+ms\)$/, ''));
assert.deepEqual(failures(persistence), failures(baseline));
const lint = json(new URL('eslint.json', import.meta.url)); assert.equal(lint.length, 30); assert(lint.every(result => !result.errorCount && !result.warningCount));
copyFileSync('output/playwright/sweep-held-v5.png', new URL('native-discussion.png', import.meta.url));
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify({ base, mergedServer: server,
  contract: { version: 'held-text-2026-10-30.5', sha256: hash(readFileSync(contractPath)), status: 'source/fixture only; #1301 R2 findings remain' },
  sourceHashes, browsers, node: { pass: 62, fail: 0 }, persistence: { pass: 17, fail: 4, inheritedSourceAssertions: failures(baseline), baseline: base },
  lint: { files: 30, errors: 0, warnings: 0 }, legalMismatches: Object.keys(mismatches), guards, activationAllowed: false, originalUntracked,
  sourceState: 'PS-SAFE-API-011 remains open P0; .5 client foundation and native work discussion recovery implemented, fixture-verified',
  screenshot: { path: 'native-discussion.png', sha256: hash(readFileSync(new URL('native-discussion.png', import.meta.url))), limitation: 'Partial fixture styles; no phone/full-shell visual certification' },
  phone: 'untouched; no fresh preservation claim', socialLedgerUnchanged: true,
  limits: ['server terminal correction and delta review pending', 'remaining 011 clients and unkeyed edit paths', 'candidate legal refresh, ordinary build and physical A16/iPhone proofs pending', 'page chains above 100 pages fail atomically and retain the old view'],
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ sourceFiles: paths.length, browserAssertions: 297, nodePass: 62, persistencePass: 17, inheritedFailures: 4, legalMismatches: 3, originalUntracked: originalUntracked.length }) + '\n');
