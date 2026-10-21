// Read-only evidence validation; no phone input, network, build, or product mutation.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../../../..');
const read = name => JSON.parse(readFileSync(resolve(here, name), 'utf8'));
const before = read('before.json'), after = read('after.json');
assert.deepEqual(before.accountIds, ['30']);
assert.deepEqual(after.accountIds, before.accountIds);
assert.equal(before.rows.filter(r => r.type === 'draft').length, 12);
assert.equal(before.rows.filter(r => r.type === 'action').length, 0);
assert.equal(after.journalHash, before.journalHash);
assert.deepEqual(after.rows, before.rows);
assert.deepEqual(after.localStorage, before.localStorage);
for (const name of ['connect.sid', 'rora_push_install']) {
  const a = before.cookies.find(c => c.name === name), b = after.cookies.find(c => c.name === name);
  assert(a && b, `Missing ${name}`);
  assert.equal(a.hash, b.hash);
}
const end = read('final-device.json');
assert.equal(end.ok, true);
assert.equal(end.lock, null);
assert.equal(end.forwards, null);
assert.equal(end.rora.foreground, false);
assert.equal(end.screen.keyboardShown, false);
assert.equal(read('exit-cleanup.json').value.route, '/main/verses');
assert.equal(read('exit-cleanup.json').value.modals, 0);
assert.equal(read('exit-cleanup.json').value.keyboard, 0);
const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
assert.equal(git(['diff', '--name-only', 'eca963376f0b6a15eb88651bd3a8e56c0e3c9a6e', '--', 'rora-frontend', 'backend-logic', 'shared']), '');
const ledger = readFileSync(resolve(repo, 'docs/reports/verse-batch6/ledger.md'), 'utf8');
assert.equal([...ledger.matchAll(/^\| B6-1\.\d{2} \|/gm)].length, 26);
const artifacts = Object.fromEntries(readdirSync(here).filter(name => name !== 'verification.json').sort().map(name => {
  const bytes = readFileSync(resolve(here, name));
  return [name, { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }];
}));
writeFileSync(resolve(here, 'verification.json'), JSON.stringify({
  evidence: 'Android physical inputs plus read-only preservation/geometry; P2 incomplete',
  at: new Date().toISOString(),
  executableSource: '7e5e51fa99dde20e50f9a0d1945720ea3e38c9da',
  baseline: 'dec33f2181d378b97cae4d62e7281a672d27692d',
  installedApkSha256: '398947a5c55152d5ec8be237fe41629940cb0503f9632c52bc2e2c9cb7d1d909',
  installedApkEvidence: 'adb shell sha256sum over pm path com.rorasocial.app base.apk; observed 2026-10-21T00:15Z',
  account: 30, drafts: 12, actions: 0, journalHash: before.journalHash,
  journalAndRowsEqual: true, localStorageEqual: true, sessionCookiesEqual: true,
  phoneReturnedToLauncher: true, lockAndForwardsReleased: true,
  productDiff: [], ledgerRowCount: 26, artifacts,
}, null, 2) + '\n');
process.stdout.write(`PASS: account/session/journal/12 drafts preserved; cleanup clear; ${Object.keys(artifacts).length} artifact hashes; 26 ledger rows; product unchanged.\n`);
