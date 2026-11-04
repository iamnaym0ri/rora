// Exact pre-change source, synthetic data only. No app, credentials or network.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
const base = '44c3c573ec936a3f4ef67ac913d2cd64fe3f5c02';
const read = path => execFileSync('git', ['show', `${base}:${path}`], { encoding: 'utf8' });
const normalizer = read('rora-frontend/src/blocks/features/reader/readerWork.js');
const { normalizeWork } = await import(`data:text/javascript;base64,${Buffer.from(normalizer).toString('base64')}`);
const source = read('rora-frontend/src/blocks/features/reader/useReaderRuntime.js');
const callback = source.match(/const shareWork = useCallback\((\(work\) => \{[\s\S]*?\n  \}), \[/)[1];
const notices = [], intents = [];
const share = vm.runInNewContext(`(${callback})`, { raiseNotice: text => notices.push(text), emitIntent: value => intents.push(value), verseType: 'self_verse' });
for (const visibility of ['public', 'members', 'private']) {
  share(normalizeWork({ id: 501, visibility, metadata: { reader: { kind: 'work', title: 'Benign fixture' } } }));
}
assert.equal(intents.length, 1); assert.equal(String(intents[0].payload.postId), '501');
assert.deepEqual(notices, ['Only public works can be shared.', 'Only public works can be shared.']);
assert.match(read('backend-logic/verseArch/recipes/readerRuntimeService.js'), /canShare: true/);
process.stdout.write(`PASS exact baseline ${base}: actual Reader normalizer and share callback; public emits canonical post intent; members/private reproduce the exact refusal. Public parent does not grant public work visibility.\n`);
process.stdout.write('C/source: archive runtime canShare is unconditional; work capability absent. Reader roots offer Share for non-archived works before this callback. Exact owner work visibility is UNKNOWN.\n');
