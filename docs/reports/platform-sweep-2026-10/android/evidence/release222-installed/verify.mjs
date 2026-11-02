// Verify retained receipts only. No device/network or product mutation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url)));
const before = read('preservation-before'), installed = read('preservation-afterinstall'), final = read('preservation-final');
assert.deepEqual(before.accounts, [30]);
assert.deepEqual(installed.accounts, [30]);
assert.deepEqual(final.accounts, [30]);
assert.deepEqual(before.rows, installed.rows);
for (const row of before.rows) assert.deepEqual(final.rows.find(r => r.key === row.key), row);
assert.equal(final.actions, 0); assert.equal(final.mutations, 0);
assert.equal(final.drafts, 8); assert.equal(final.journalHash, final.workingHash);
for (const name of ['connect.sid', 'rora_push_install']) {
  const old = before.cookies.find(c => c.name === name).valueHash;
  assert.equal(installed.cookies.find(c => c.name === name).valueHash, old);
  assert.equal(final.cookies.find(c => c.name === name).valueHash, old);
}
const artifact = read('artifact');
assert.equal(artifact.release, 'a69e98682a25c5ad6f5e21218ba994c8e9228e5b');
assert.equal(artifact.sha256, '128471d1960ad7402dac670f6ece570ce6a040ef1b469fc9efe27c48fe795140');
assert.deepEqual(artifact.issues, []); assert.deepEqual(artifact.forbidden, []);
assert.equal(artifact.sourceMaps, 0); assert.deepEqual(artifact.webAssets.changed, []);
assert.equal(read('source-verification').count, 5148);
assert.deepEqual(read('source-verification').mismatches, []);
for (const f of read('timings').flows) {
  assert(Date.parse(f.stageStoredAt) < Date.parse(f.createStartedAt));
  assert.equal(f.deleteHttpStatus, 200);
}
const resource = read('reader-resource-confirm').requests.find(r => r.method === 'DELETE');
assert.equal(resource.response.resource.status, 'deleted');
assert.equal(resource.response.removal.state, 'removed_from_library');
const cleanup = read('generated-file-cleanup');
assert.equal(cleanup.length, 4);
for (const file of cleanup) { assert.equal(file.absence, 'absent'); assert.equal(file.sha256, file.deviceHash); }
const end = read('phone-end');
assert.equal(end.lock, null); assert(!end.forwards); assert.equal(end.rora.foreground, false);
assert.equal(end.screen.keyboardShown, false);
process.stdout.write('PASS: exact source/artifact receipt, original5 rows/session preserved,4 staged-before-create/deleted flows, Reader resource and4 Downloads removed, safe phone end. See report for UX/cache-hit/local-residue limits.\n');
