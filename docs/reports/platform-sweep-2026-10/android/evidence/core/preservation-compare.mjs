import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const before = read('preservation-before.json'), after = read('preservation-final.json');
assert.deepEqual(after.accountIds, ['30']);
const originalRowsPreserved = before.rows.every(row => after.rows.some(next => JSON.stringify(next) === JSON.stringify(row)));
assert(originalRowsPreserved);
const changedStorageKeys = before.localStorage.filter(x => after.localStorage.find(y => y.key === x.key)?.hash !== x.hash).map(x => x.key);
assert.deepEqual(changedStorageKeys, ['rora.recovery.v1']);
assert.deepEqual(after.localStorage.map(x => x.key).sort(), before.localStorage.map(x => x.key).sort());
assert.equal(after.localStorage.find(x => x.key === 'rora.recovery.v1').hash, after.journalHash);
assert.equal(after.rows.filter(row => row.type === 'action').length, 0);
const added = after.rows.filter(row => !before.rows.some(old => old.account === row.account && old.key === row.key));
assert.equal(added.length, 1);
assert.equal(added[0].key, 'draft:message:main:2');
const calls = readFileSync(new URL('phone-actions.jsonl', import.meta.url), 'utf8').trim().split('\n').map(JSON.parse);
const emptyRead = calls.map(x => x.result).find(x => x?.value?.row?.key === added[0].key);
assert.deepEqual(emptyRead.value.row.value, { text: '', reply: null, files: [], selection: 0, gifHint: false });
const changedCookies = before.cookies.filter(x => after.cookies.find(y => y.host === x.host && y.name === x.name)?.hash !== x.hash).map(x => ({ host: x.host, name: x.name }));
const result = {
  proof: 'comparison of read-only installed-device snapshots; not server deletion proof',
  before: before.at, after: after.at, originalRows: before.rows.length,
  originalRowsPreserved, localStorageEqual: false, changedStorageKeys, pendingActions: 0,
  journalEqual: before.journalHash === after.journalHash,
  addedEmptyRow: { account: 30, key: added[0].key, value: emptyRead.value.row.value },
  changedCookies,
};
writeFileSync(new URL('preservation-comparison.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result) + '\n');
