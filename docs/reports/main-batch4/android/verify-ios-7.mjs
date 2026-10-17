// Offline consumption of the exact native R12 publication; no phone access.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 });
const sha = b => createHash('sha256').update(b).digest('hex');
const start = 'e47f094dd5c0f0e38dcaec1e39f36ff216b5a2b7';
const input = 'd98701fe06de43f4d56baabf79e9126cd99de809', priorIos = 'd3a0d724f4cd57ed95fe189487e43922aed11acb';
const r12 = '8de78a8b100e91055ed02401c9864bdb53af21c2', u8 = '94ba449555667462aafe647b8d94051f0650dcb5';
const prefix = 'docs/reports/main-batch4/', unit = 'ios/unit-9-selection-isolation-resume/';
const blob = (commit, file) => git('show', `${commit}:${file}`);
const peer = file => blob(input, prefix + file);
const pins = {
  'ios/unit-9-selection-isolation-resume.md': '5e57f6e489d265c4210d301f868974b7c3b04b58a767989edeffdc60f7fc5abb',
  [unit + 'evidence.json']: 'eaf3de5f0014668810a72a484180624d8714bb947bf26dc5e5887d7bf856e8e9',
  [unit + 'verification.json']: '3f0296bd6d6398c36797a2ebc26d7fca19eca71ab92b34f40aec1b383c324857',
  'index.md': '2c3903502ba7e5fc23ed6be0b1b3a99e7a9a9c42c94ce5b27b362c62e4fe6659',
};
for (const [file, hash] of Object.entries(pins)) assert.equal(sha(peer(file)), hash, file);
const e = JSON.parse(peer(unit + 'evidence.json')), s = e.states;
const actions = peer(unit + 'actions.jsonl').toString().trim().split('\n').map(JSON.parse);
assert.deepEqual(actions, e.actions); assert.equal(actions.length, 59);
assert(actions.every(r => r.exit === 0)); assert.equal(new Set(actions.map(r => r.name)).size, 59);
assert(actions.every((r, i) => i === 0 || r.at > actions[i - 1].at));
assert.deepEqual(actions.filter(r => r.operation === 'type').map(r => r.args), [['alpha beta'], ['z'], ['\b'.repeat(11)]]);
const caret = [['identity-before-typing', 0, 0], ['focused-empty', 0, 0], ['temporary-text-state', 10, 10], ['native-repositioned-caret', 10, 4], ['middle-insertion-state', 11, 5], ['end-before-clear', 11, 11], ['cleared-empty-state', 0, 0]];
for (const [name, length, offset] of caret) {
  assert.equal(s[name].resource.key, '303:reader:3452'); assert.equal(s[name].inertCount, 33);
  assert(s[name].background.every(r => r.inert));
  assert.deepEqual([s[name].input.length, s[name].input.selectionStart, s[name].input.selectionEnd], [length, offset, offset]);
}
const isolatedAx = ['half-modal-ax', 'focused-empty-ax', 'selection-menu-ax', 'caret-context-ax', 'full-reopened-ax', 'full-detent-ax'];
for (const name of isolatedAx) assert.deepEqual(e.nativeAx[name].summary.backgroundLabels, []);
assert.equal(e.nativeAx['feed-ax-before'].summary.backgroundLabels.length, 9);
assert.equal(e.nativeAx['after-scrim-dismissal-ax'].summary.backgroundLabels.length, 9);
assert.equal(s['focused-empty'].scrollY, 388);
assert.equal(s['keyboard-dismissed-state'].scrollY, 0);
assert.equal(s['keyboard-dismissed-state'].sheet.rect.height, 424);
assert.equal(s['body-scrolled-state'].scrollY, 0);
assert.deepEqual(s['body-scrolled-state'].scrollers.filter(r => r.class === 'main-mobile-sheet-body').map(r => r.scrollTop), [152]);
assert.equal(s['full-reopened-state'].sheet.rect.height, 424);
assert.equal(s['full-detent-state'].sheet.rect.height, 848);
for (const name of ['after-scrim-dismissal', 'after-full-close-state']) {
  assert.equal(s[name].path, '/main/feed'); assert.equal(s[name].sheet, null);
  assert.equal(s[name].scrollY, 0); assert.equal(s[name].inertCount, 0);
  assert.deepEqual(s[name].dialogs, []); assert.equal(s[name].active.class, 'main-feed-packet-shell');
}
const { before, after } = e.preservation;
const values = p => Object.fromEntries(p.working.rowValueHashes.map(r => [JSON.stringify([r.account, r.type, r.key]), r.valueHash]));
const bindings = p => Object.fromEntries(Object.entries(p.hashes).filter(([k]) => k !== 'rora.recovery.v1'));
for (const p of [before, after]) {
  assert.equal(p.account, 28); assert.equal(p.meStatus, 200); assert.equal(p.working.rowValueHashes.length, 24);
  assert(p.durable.matchesWorking); assert.equal(p.durable.hash, p.working.hash);
  assert.equal(p.working.journal.actions, 0); assert.equal(p.working.journal.mutations, 0);
  assert.deepEqual(p.working.journal.unknownTypes, []);
}
assert.deepEqual(values(before), values(after)); assert.deepEqual(bindings(before), bindings(after));
assert.equal(Object.keys(bindings(before)).length, 4); assert.notEqual(before.working.hash, after.working.hash);
assert.deepEqual(e.lockRelease, { ok: true, holder: null });
assert.deepEqual(e.lockRelease, JSON.parse(peer(unit + 'lock-release.json')));
assert.equal(e.cleanup.scrollY, 0); assert.equal(e.cleanup.inertCount, 0);
assert.deepEqual(e.cleanup.dialogs, []); assert.deepEqual(e.cleanup.settledDiagnostics, []); assert.equal(e.cleanup.activeEditable, false);
const captures = Object.fromEntries(Object.entries(e.publishedCaptures).map(([file, hash]) => {
  const b = peer(unit + file); assert.equal(sha(b), hash); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [828, 1792]);
  return [file, { sha256: hash, width: 828, height: 1792 }];
})); assert.equal(Object.keys(captures).length, 4);
for (const [file, hash] of Object.entries(e.probeSha256)) assert.equal(sha(peer(path.posix.normalize(unit + file))), hash);
for (const [file, hash] of Object.entries(e.runtimeSourceSha256)) assert.equal(sha(blob(input, file)), hash);
const inputRuntimeTrees = {}, clientRuntimeTrees = {};
for (const [dir, tree] of Object.entries(e.runtimeTrees)) {
  assert.equal(git('rev-parse', `${input}:${dir}`).toString().trim(), tree);
  assert.equal(git('rev-parse', `${r12}:${dir}`).toString().trim(), tree);
  assert.equal(git('diff', start, '--', dir).length, 0);
  inputRuntimeTrees[dir] = tree; clientRuntimeTrees[dir] = git('rev-parse', `${start}:${dir}`).toString().trim();
}
const unchangedViewportFiles = ['src/main/mobile/useBodyScrollLock.js', 'src/main/mobile/useModalFocus.js', 'src/main/mobile/MobileOverlayPrimitives.jsx', 'src/main/feed/feedBatch.css', 'src/main/feed/MainCommentsSheet.jsx'].map(p => 'rora-frontend/' + p);
for (const file of unchangedViewportFiles) assert.equal(sha(blob(start, file)), sha(blob(u8, file)));
const changedPeerPaths = git('diff', '--name-only', priorIos, input).toString().trim().split('\n');
assert(changedPeerPaths.every(p => p.startsWith(prefix + 'ios/') || p === prefix + 'index.md'));
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(m => m[1]);
const ledger = fs.readFileSync(path.join(root, prefix + 'ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(blob(start, prefix + 'ledger.md').toString()));
for (const id of ['B4-01.1', 'B4-01.2', 'B4-01.3', 'B4-01.8', 'B4-01.9', 'B4-03.6']) assert(ledger.split('\n').find(r => r.startsWith(`| ${id} |`)).includes('I7'));
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const receipt = { task: 'android-incorporate-ios', execution: 'android-mvbideln-bad55', inputMessage: '6b556f5e-597f-4f6a-88d0-6940b97c8bc9', start, input, priorIos, pins,
  commands: 59, inspections: actions.filter(r => r.operation === 'inspect').length, nativeAxSummaries: Object.keys(e.nativeAx).length,
  isolatedAxSamples: isolatedAx.length, captures, caret: caret.map(([sample, length, offset]) => ({ sample, length, selectionStart: offset, selectionEnd: offset })),
  preservedDraftValueHashes: 24, preservedBindingHashes: 4, wholeJournalUnchanged: false, privateReceiptAndAxBytesRehashedHere: false,
  peerPublishedVerifier: { sha256: sha(peer(unit + 'verify-evidence.py')), mode: '--published', observedPass: true, privateVerificationNotRun: true },
  inputRuntimeTrees, clientRuntimeTrees, changedPeerPaths, unchangedViewportFiles, runtimeChangeNeeded: false,
  legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: false, ledgerIdsPreserved: ids(ledger).length,
  visualInspection: 'Four original PNGs inspected: empty caret above input; caret within alpha beta without a selection menu; expanded comments; returned Feed. No automated paint or exact frame-timing proof.',
  limits: 'Historical installed R12 observations, not corrected candidate acceptance or fresh device preservation. No selected range/IME/VoiceOver certification; local zero-operation counts are not a network-write audit. No runtime/build/install/phone/production/social action in this consumption task.' };
fs.writeFileSync(path.join(here, 'ios-7-consumption.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputPins: 4, commands: 59, inspections: receipt.inspections, originalCaptures: 4, unchangedViewportFiles: 5, runtimeChangeNeeded: false, legalBindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
