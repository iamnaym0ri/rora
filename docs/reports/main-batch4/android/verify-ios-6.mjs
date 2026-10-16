// Read-only source/evidence checks for the iMac's B4-IOS-R1 reporting correction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha = value => createHash('sha256').update(value).digest('hex');
const start = 'dc542b6edb0a9e0f24a720e4603c509a1e77acfb';
const input = 'd3a0d724f4cd57ed95fe189487e43922aed11acb';
const priorIos = 'c7f8c0083a92f913e429f1255f753ab01fb68b4d';
const correctionBase = '7aadf923896521ce29d0410f23893ed5f82bd4ea';
const prefix = 'docs/reports/main-batch4/';
const blob = (commit, file) => git('show', `${commit}:${prefix}${file}`);
const hashes = {
  'ios/review-corrections/b4-ios-r1.md': '9e42eef4f5c0e666ce9cf2c40a849c22999da0536b5cf97d3769c81c046a8a5f',
  'ios/review-corrections/b4-ios-r1/verification.json': '187c54895f9e60e1154ed34b88ff6d76a5fe4c71243501423eb0cb09e5af587d',
  'ios/unit-2-create.md': 'ca78320f9f6f335eec9d5bbada10580f16aabe4e72d63ec5cf9b3b3ed14386ac',
  'ios/unit-2-create/evidence.json': 'e7450517f1620b5d4bfc8f281615ba72021df80491d020628264c29524c06cbd',
  'index.md': '7e6caa52f2732f093bec11a33c0f1b2ecc611af7cecd13c47077505a61229bdc',
};
for (const [file, expected] of Object.entries(hashes)) assert.equal(sha(blob(input, file)), expected, file);
const correctionFiles = git('diff', '--name-only', correctionBase, input).toString().trim().split('\n');
assert.equal(correctionFiles.length, 7);
assert(correctionFiles.every(file => file === `${prefix}index.md` || file.startsWith(`${prefix}ios/`)));
const evidence = JSON.parse(blob(input, 'ios/unit-2-create/evidence.json'));
const previous = JSON.parse(blob(priorIos, 'ios/unit-2-create/evidence.json'));
for (const field of ['snapshots', 'settledNativeHeaderAndKeyboard', 'preservation', 'cleanup', 'recorderInterruption']) {
  assert.deepEqual(evidence[field], previous[field], field);
}
const actionBytes = blob(input, 'ios/unit-2-create/actions.jsonl');
assert.equal(sha(actionBytes), sha(blob(priorIos, 'ios/unit-2-create/actions.jsonl')));
const commands = actionBytes.toString().trim().split('\n').map(line => JSON.parse(line));
assert.equal(commands.length, 57); assert(commands.every(row => row.exit === 0));
const byName = name => { const row = commands.find(row => row.name === name); assert(row, name); return row; };
const micros = time => {
  const match = time.match(/^(.*T\d\d:\d\d:\d\d)\.(\d{6})\+00:00$/); assert(match, time);
  return BigInt(Date.parse(`${match[1]}Z`)) * 1000n + BigInt(match[2]);
};
const lastType = byName('extend-description-probe'), delayed = byName('create-description-multiline-settled');
const elapsed = micros(delayed.at) - micros(lastType.at);
assert.equal(elapsed, 46482732n);
assert.equal(evidence.headerPaintReview.receiptIntervalSeconds, Number(elapsed) / 1e6);
assert.equal(evidence.headerPaintReview.lastMultilineTypingReceipt, lastType.at);
assert.equal(evidence.headerPaintReview.delayedCaptureReceipt, delayed.at);
const between = commands.slice(commands.indexOf(lastType) + 1, commands.indexOf(delayed));
assert.deepEqual(between.map(row => row.operation), ['screenshot', 'inspect']);
const later = byName('create-user-scroll');
const laterInputs = commands.slice(commands.indexOf(delayed) + 1, commands.indexOf(later)).filter(row => ['type', 'tap', 'swipe'].includes(row.operation)).map(row => row.name);
assert.deepEqual(laterInputs, evidence.headerPaintReview.interveningInputBeforeLaterVisibleCapture);
const captures = evidence.captures.map(row => {
  const file = `ios/unit-2-create/${row.file}`, bytes = blob(input, file);
  assert.equal(sha(bytes), row.sha256);
  assert.equal(sha(bytes), sha(blob(priorIos, file)));
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [828, 1792]);
  return { file, sha256: row.sha256, dimensions: row.pixels, caption: row.caption };
});
assert.equal(captures.length, 4);
const caretPaths = git('ls-tree', '-r', '--name-only', priorIos, '--', `${prefix}ios/unit-8-caret`, `${prefix}ios/unit-8-caret.md`).toString().trim().split('\n');
assert.equal(caretPaths.length, 14);
for (const file of caretPaths) assert.equal(sha(git('show', `${input}:${file}`)), sha(git('show', `${priorIos}:${file}`)), file);
const runtimeDirs = ['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra', 'embed-worker'];
const inputRuntimeTrees = {};
for (const dir of runtimeDirs) {
  const tree = git('rev-parse', `${input}:${dir}`).toString().trim();
  assert.equal(tree, git('rev-parse', `8de78a8b100e91055ed02401c9864bdb53af21c2:${dir}`).toString().trim());
  assert.equal(git('diff', start, '--', dir).length, 0, `local runtime changed: ${dir}`);
  inputRuntimeTrees[dir] = tree;
}
const ids = value => [...value.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
const ledger = fs.readFileSync(path.join(root, prefix, 'ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(blob(start, 'ledger.md').toString()));
for (const id of ['B4-12.1', 'B4-12.5']) {
  const line = ledger.split('\n').find(line => line.startsWith(`| ${id} |`));
  assert(line.includes('I6') && /paint|title\/Back/.test(line), id);
}
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const receipt = {
  task: 'android-incorporate-ios', execution: 'android-mvb55ys6-ncwnk', inputMessage: '28168a71-2edd-43e5-be2a-57e1a08b981e',
  start, input, priorIos, correctionBase, hashes, correctionFiles, inputRuntimeTrees,
  commandRecordsUnchanged: commands.length, originalPrivateReceiptBytesRehashedHere: false,
  observationsAxPreservationCleanupUnchanged: true, captures, unit8FilesUnchanged: caretPaths.length,
  lastTypingReceipt: lastType.at, delayedCaptureReceipt: delayed.at, intervalSeconds: Number(elapsed) / 1e6,
  interveningReadOnlyOperations: between.map(row => row.operation), inputsBeforeLaterVisibleCapture: laterInputs,
  visualInspection: 'Android agent inspected all four exact original PNGs: title/Back present on first focus and later user-scroll sample, absent in typed and delayed multiline samples. No automated paint detector.',
  runtimeChangeNeeded: false, clientRuntimeUnchangedFromStart: true,
  legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: false, ledgerIdsPreserved: ids(ledger).length,
  limits: 'Historical R12 evidence correction, not new device input/preservation or candidate acceptance. Receipt timestamps are not compositor times; no continuous absence or no-input recovery claim. Native header/keyboard/selection checks remain open. No build/install/deploy, phone, production or social action.',
};
fs.writeFileSync(path.join(here, 'ios-6-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputArtifacts: 5, originalCaptures: 4, unchangedCommands: 57, unchangedCaretFiles: 14, intervalSeconds: receipt.intervalSeconds, runtimeChangeNeeded: false, legalBindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
