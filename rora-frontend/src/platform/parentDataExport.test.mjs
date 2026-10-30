import test from 'node:test';
import assert from 'node:assert/strict';
import { saveParentData } from './parentDataExport.js';
import { parentData, dataOperationId } from '../../tests/fixtures/parent-data.mjs';
test('web download is a JSON Blob with fixed filename; object URL is revoked', async () => {
  let blob, removed = false, revoked, clicked = false; const anchor = { remove: () => { removed = true; }, click: () => { clicked = true; } };
  const result = await saveParentData(parentData(), { document: { createElement: () => anchor, body: { appendChild() {} } }, urls: { createObjectURL: v => { blob = v; return 'blob:fixture'; }, revokeObjectURL: v => { revoked = v; } }, defer: f => f() });
  assert.equal(result, 'download_requested'); assert(clicked && removed); assert.equal(revoked, 'blob:fixture');
  assert.equal(anchor.download, 'rora-teen-data-2026-10-30.json'); assert.equal(blob.type, 'application/json'); assert.equal(JSON.parse(await blob.text()).teenUserId, 999);
});
function nativeHarness() {
  const calls = [], state = { failShare: false, owns: true, revokeAtWrite: false };
  const native = { Directory: { Cache: 'cache' }, Encoding: { UTF8: 'utf8' }, Filesystem: {
    async mkdir(v) { calls.push(['mkdir', v]); }, async writeFile(v) { calls.push(['write', v]); if (state.revokeAtWrite) state.owns = false; },
    async getUri(v) { calls.push(['uri', v]); return { uri: 'content://fixture/cache/export' }; }, async rmdir(v) { calls.push(['remove', v]); },
  }, Share: { async share(v) { calls.push(['share', v]); if (state.failShare) throw Error('Cancelled'); } } };
  return { calls, state, options: { native: true, prepareCache: async () => calls.push(['prepare']), loadNative: async () => native, owns: () => state.owns, newId: () => dataOperationId } };
}
test('native export prepares temp cache, writes UTF8, shares file URI, removes private temporary file', async () => {
  const h = nativeHarness(); assert.equal(await saveParentData(parentData(), h.options), 'sheet_closed');
  assert.deepEqual(h.calls.map(v => v[0]), ['prepare', 'mkdir', 'write', 'uri', 'share', 'remove']);
  const write = h.calls.find(v => v[0] === 'write')[1]; assert.equal(write.directory, 'cache'); assert.equal(write.encoding, 'utf8'); assert(write.path.startsWith('shared/rora-export/parent-'));
  assert.deepEqual(h.calls.find(v => v[0] === 'share')[1].files, ['content://fixture/cache/export']);
  assert(!Object.hasOwn(h.calls.find(v => v[0] === 'share')[1], 'url'));
});
test('share cancellation and session loss after write still remove cache; loss never opens share', async () => {
  for (const key of ['failShare', 'revokeAtWrite']) {
    const h = nativeHarness(); h.state[key] = true; await assert.rejects(saveParentData(parentData(), h.options));
    assert.equal(h.calls.at(-1)[0], 'remove'); if (key === 'revokeAtWrite') assert(!h.calls.some(v => v[0] === 'share'));
  }
});
test('already revoked session never accesses file system or browser download', async () => {
  const h = nativeHarness(); h.state.owns = false; await assert.rejects(saveParentData(parentData(), h.options)); assert.equal(h.calls.length, 0);
});
test('account abort removes temporary file while the system share sheet is still open', async () => {
  const h = nativeHarness(), abort = new AbortController();
  const native = await h.options.loadNative(); let close, opened;
  const ready = new Promise(resolve => { opened = resolve; });
  native.Share.share = () => new Promise(resolve => { close = resolve; opened(); });
  const pending = saveParentData(parentData(), { ...h.options, signal: abort.signal });
  await ready; abort.abort(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.at(-1)[0], 'remove'); close(); await assert.rejects(pending, { name: 'AbortError' });
});
