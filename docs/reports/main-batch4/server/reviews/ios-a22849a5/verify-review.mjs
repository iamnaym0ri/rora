// Independent, offline checks of immutable iOS evidence. No device or network use.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let ROOT = HERE;
while (!existsSync(path.join(ROOT, '.git'))) {
  const parent = path.dirname(ROOT); assert.notEqual(parent, ROOT); ROOT = parent;
}
const SOURCE = 'a22849a500249081401b35e154734f5eca113d5e';
const PRIOR = '71fab4996b7b72099f44236a1b3a41dec483ed09';
const R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2';
const SERVER = '59f9d63cee96d30a45591f7d521707f9b9cb038f';
const PREFIX = 'docs/reports/main-batch4/ios/unit-4-messages/';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024 });
const blob = (file, source = SOURCE) => git('show', `${source}:${file}`);
const text = file => blob(file).toString('utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const evidence = JSON.parse(text(PREFIX + 'evidence.json'));
const actions = text(PREFIX + 'actions.jsonl').trim().split('\n').map(line => JSON.parse(line));
const byName = new Map(actions.map(row => [row.name, row]));
const out = { reviewedSource: SOURCE, priorReviewedSource: PRIOR, baseline: R12, serverSourcePreserved: SERVER,
  atUtc: new Date().toISOString(),
  method: 'Immutable Git reads, sanitized receipt consistency, native-command/state chronology, source and syntax review. Private bytes and device actions are not rechecked.' };

const pins = {
  'docs/reports/main-batch4/ios/unit-4-messages.md': 'a029ebadb8dde7fb77f3737a58fced34c9ba824a07d535372039b4cb679fde88',
  [PREFIX + 'evidence.json']: 'b03b962d5ff26b2b04471eebcb2fc2fa57983020d778c3b958d3eb6dd5b46b0c',
  'docs/reports/main-batch4/index.md': '688b4641efcc5013aee58f4b855e370e5fde5a6b7af32ca7c287e40f1db2f41e',
};
out.artifacts = Object.entries(pins).map(([file, expected]) => {
  const digest = sha(blob(file)); assert.equal(digest, expected); return { file, sha256: digest };
});
git('merge-base', '--is-ancestor', R12, SOURCE);
git('merge-base', '--is-ancestor', PRIOR, SOURCE);
out.deltaPaths = git('diff', '--name-only', PRIOR, SOURCE).toString().trim().split('\n');
assert.equal(out.deltaPaths.length, 14);
out.allChangedPaths = git('diff', '--name-only', R12, SOURCE).toString().trim().split('\n');
assert.equal(out.allChangedPaths.length, 61);
assert(out.allChangedPaths.every(file => file.startsWith('docs/reports/main-batch4/ios/') || file === 'docs/reports/main-batch4/index.md'));
out.trees = Object.fromEntries(['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra'].map(tree => {
  const id = git('rev-parse', `${SOURCE}:${tree}`).toString().trim();
  assert.equal(id, git('rev-parse', `${R12}:${tree}`).toString().trim());
  if (evidence.runtimeTrees[tree]) assert.equal(id, evidence.runtimeTrees[tree]);
  return [tree, id];
}));
assert.equal(git('rev-parse', `${SERVER}:backend-logic`).toString().trim(), '163db0235fe21e42252b81be4becff2e84f13ab5');
assert.equal(evidence.inputSource, PRIOR); assert.equal(evidence.installedR, R12);
assert.equal(Object.keys(evidence.inputArtifactHashes).length, 3);
for (const [file, digest] of Object.entries(evidence.inputArtifactHashes)) assert.equal(sha(blob(file, PRIOR)), digest);
assert.equal(Object.keys(evidence.runtimeSourceHashes).length, 5);
for (const [file, digest] of Object.entries(evidence.runtimeSourceHashes)) {
  assert.equal(sha(blob(file)), digest); assert.equal(sha(blob(file, R12)), digest);
}
out.sourceHashes = evidence.runtimeSourceHashes;

assert.deepEqual(actions, evidence.actions); assert.equal(actions.length, 53);
assert.equal(evidence.commandCount, 53); assert.equal(byName.size, 53);
const counts = Object.fromEntries(['app-state', 'screenshot', 'inspect', 'tap', 'swipe', 'source']
  .map(op => [op, actions.filter(row => row.operation === op).length]));
assert.deepEqual(counts, { 'app-state': 1, screenshot: 8, inspect: 21, tap: 15, swipe: 7, source: 1 });
const methods = { 'app-state': 'native WebDriverAgent command', tap: 'native WebDriverAgent command',
  swipe: 'native WebDriverAgent command', screenshot: 'native capture', source: 'native accessibility tree', inspect: 'JavaScript inspection only' };
for (const [i, row] of actions.entries()) {
  assert.equal(row.exit, 0); assert.match(row.result_sha256, /^[a-f0-9]{64}$/);
  assert.equal(row.method, methods[row.operation]);
  if (i) assert(Date.parse(row.at) > Date.parse(actions[i - 1].at));
}
out.commandLedger = { count: 53, operationCounts: counts, allExitZero: true, rawReceiptsAvailableHere: false };

const snapshots = evidence.snapshots;
assert.equal(Object.keys(snapshots).length, 18);
for (const [name, s] of Object.entries(snapshots)) {
  const command = byName.get(name);
  assert.equal(command.operation, 'inspect'); assert.equal(s.raw_sha256, command.result_sha256);
  assert.equal(s.scrollY, 0); assert.equal(s.activeEditable, false);
  assert.deepEqual(s.viewport, { height: 896, visualHeight: 896, offsetTop: 0 });
}
// Every asserted input/result pair has only inspections/captures between it and its state sample.
const transitions = [
  ['dm-left-swipe', 'after-dm-left', 'dms'], ['dm-right-swipe', 'after-dm-right', 'lookInto'],
  ['lookinto-right-swipe', 'after-lookinto-right', 'lookInto'], ['lookinto-left-swipe', 'after-lookinto-left', 'dms'],
  ['library-row-open', 'library-dropdown-open', 'lookInto'], ['library-row-close-attempt', 'library-row-second-tap', 'lookInto'],
  ['library-inner-toggle-close', 'library-inner-toggle-closed', 'lookInto'],
  ['menu-scrim-right-swipe', 'menu-after-right-swipe', 'dms'], ['settings-back-to-messages', 'messages-after-settings', 'dms'],
  ['messages-edge-right', 'messages-edge-right-result-state', 'lookInto'], ['lookinto-scroll', 'lookinto-scrolled', 'lookInto'],
  ['lookinto-tab-for-position-check', 'lookinto-return-position', 'lookInto'], ['final-return-feed', 'final-surface', null],
];
for (const [input, sample, mode] of transitions) {
  const i = actions.indexOf(byName.get(input)), j = actions.indexOf(byName.get(sample));
  assert(i < j); assert(['tap', 'swipe'].includes(actions[i].operation));
  assert(actions.slice(i + 1, j).every(row => ['inspect', 'screenshot'].includes(row.operation)));
  assert(Date.parse(snapshots[sample].at) > Date.parse(actions[i].at));
  assert.equal(snapshots[sample].mode, mode);
}
out.commandStatePairs = transitions.map(([input, sample, mode]) => ({ input, sample, mode }));
for (const name of Object.keys(snapshots).slice(0, 8)) {
  assert.equal(snapshots[name].path, '/main/messages'); assert.equal(snapshots[name].historyIndex, 4);
}
const coords = name => byName.get(name).args.slice(0, 4).map(Number);
assert.deepEqual(coords('dm-left-swipe'), [330, 187, 80, 187]);
assert.deepEqual(coords('dm-right-swipe'), [80, 187, 330, 187]);
assert.deepEqual(coords('lookinto-right-swipe'), [80, 181, 330, 181]);
assert.deepEqual(coords('lookinto-left-swipe'), [330, 181, 80, 181]);
assert.deepEqual(coords('messages-edge-right'), [8, 187, 330, 187]);
const history = [
  ['verses-before-messages', '/main/verses', 6], ['messages-from-verses', '/main/messages', 7],
  ['messages-menu-open', '/main/messages', 7], ['menu-after-right-swipe', '/main/messages', 7],
  ['settings-open', '/settings', 8], ['messages-after-settings', '/main/messages', 7],
  ['messages-edge-right-result-state', '/main/messages', 7],
];
for (const [name, route, index] of history) assert.deepEqual([snapshots[name].path, snapshots[name].historyIndex], [route, index]);
assert.equal(snapshots['messages-menu-open'].dialogs.length, 1);
assert.equal(snapshots['menu-after-right-swipe'].dialogs.length, 1);
assert.equal(snapshots['messages-menu-open'].inertCount, 7);
assert.equal(snapshots['menu-after-right-swipe'].inertCount, 7);
assert.deepEqual(coords('lookinto-scroll'), [8, 714, 8, 380]);
assert.deepEqual(['messages-edge-right-result-state', 'lookinto-scrolled', 'lookinto-return-position']
  .map(name => snapshots[name].lookIntoScrollTop), [0, 512, 0]);
out.historyAndPosition = { samples: history, lookIntoList: [0, 512, 0], conversationPositionsTested: false };

for (const name of ['library-dropdown-open', 'library-row-second-tap']) {
  const s = snapshots[name], row = s.rows[1];
  assert.deepEqual(s.rows.filter(r => r.expanded === 'true').map(r => r.index), [1]);
  assert.equal(row.rect.height, 275.1875);
  const [x, y] = byName.get('library-row-close-attempt').args.map(Number);
  assert(x > row.rect.x && x < row.rect.x + row.rect.width && y > row.rect.y && y < row.rect.y + row.rect.height);
  assert.deepEqual(s.nativeGroups[0], { key: 'v:303', rows: [3452, 3449].map(id => ({ verseId: 303,
    instanceKey: 'v:303', recipeKey: 'reader', threadId: `work:${id}`, surfaceKind: 'work_discussion', workId: String(id), canPreview: true })) });
}
assert.deepEqual(byName.get('library-row-open').args, ['205', '391']);
assert.deepEqual(byName.get('library-row-close-attempt').args, ['205', '391']);
assert.equal(snapshots['library-inner-toggle-closed'].rows.filter(r => r.expanded === 'true').length, 0);
assert.equal(snapshots['library-inner-toggle-closed'].rows[1].rect.height, 115.078125);
out.dropdown = { expandedRowIndexAfterFirstAndSecondTap: 1, rowHeightOpen: 275.1875, rowHeightClosed: 115.078125,
  retainedCanonicalGroup: 'v:303', works: [3452, 3449], rowIndexToCanonicalKeyMapping: 'iMac attestation; sanitized rows omit keys',
  eventOrdering: 'source inference, not a native event trace' };

const p = evidence.preservation;
for (const [phase, command] of [['before', 'before-preservation'], ['after', 'final-preservation']]) {
  const v = p[phase]; assert.equal(v.raw_sha256, byName.get(command).result_sha256);
  assert.equal(v.account, 28); assert.equal(v.meStatus, 200); assert.deepEqual(v.byType, { draft: 24 });
  assert.equal(v.rowValueHashes.length, 24); assert.equal(v.actions, 0); assert.equal(v.mutations, 0);
  assert.deepEqual(v.unknownTypes, []); assert.equal(v.durableMatchesWorking, true);
  assert.deepEqual(v.entries, ['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']);
}
assert.deepEqual(p.before.rowValueHashes, p.after.rowValueHashes); assert.deepEqual(p.before.hashes, p.after.hashes);
assert.equal(Object.keys(p.before.hashes).length, 5);
const final = snapshots['final-surface'];
assert.equal(final.path, '/main/feed'); assert.equal(final.dialogs.length, 0); assert.equal(final.inertCount, 0);
assert.equal(evidence.cleanup.removed.length, 3); assert.equal(evidence.cleanup.skipped.length, 1);
assert.deepEqual(evidence.cleanup.remainingSettled, []);
assert([...evidence.cleanup.removed, ...evidence.cleanup.skipped].every(key => /^__wi_[0-9a-f]{10}$/.test(key)));
out.publicDigestLinks = 20;
out.preservation = { account: 28, draftValueHashesEqual: 24, wholeStorageHashesEqual: 5, pendingActions: 0, pendingMutations: 0,
  durableMatchesWorking: true, finalSurface: '/main/feed; document/visual offset 0; no focused editable, dialog or inert residue',
  privateRawRehashPerformedHere: false, diagnosticSlotsRemovedAttested: 3, lockRelease: 'report attestation only' };

const publishedUnitFiles = git('ls-tree', '-r', '--name-only', SOURCE, PREFIX).toString().trim().split('\n');
assert(!publishedUnitFiles.some(file => file.includes('/private/') || file.endsWith('.png') || file.endsWith('-result.json')));
assert.equal(evidence.captures.length, 8);
for (const capture of evidence.captures) {
  assert.equal(capture.published, false); assert.match(capture.sha256, /^[a-f0-9]{64}$/);
  assert.equal(capture.localFile, `private/${capture.name}.png`);
  assert.equal(byName.get(capture.name).operation, 'screenshot');
}
out.privateCaptures = { declaredPngHashes: 8, nativeAccessibilityTrees: 1, bytesAvailableHere: false, pixelsInspectedHere: false };

const messages = text('rora-frontend/src/main/messages/MessagesSection.jsx');
const lookInto = text('rora-frontend/src/main/messages/components/LookIntoRail.jsx');
assert(messages.includes('if (leftRailTab === "dms" && deltaX > 0) switchToLookIntoRail();'));
assert(messages.includes('else if (leftRailTab === "lookInto" && deltaX < 0) switchToDmRail();'));
assert(messages.includes('Math.abs(deltaX) < 60 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.3'));
assert(messages.includes('isMessagePhoneSwipeExcludedTarget(event.target)'));
assert(messages.includes('{leftRailTab === "dms" ? (') && messages.includes('<LookIntoRail'));
assert(lookInto.includes('if (dropdownRef.current?.contains(event.target)) return;'));
assert(lookInto.includes('document.addEventListener("pointerdown", dismiss)'));
assert(lookInto.includes('onClick={openRow}') && lookInto.includes('ref={dropdownOpen ? dropdownRef : null}'));
assert(lookInto.includes('onClick={(event) => event.stopPropagation()}'));
out.sourceChecks = { hashesMatchR12: 5, nativeObservationsConsistentWithSource: true,
  findings: ['inverse list swipe signs', 'conditional rail unmount', 'row click toggle outside inner pointerdown exemption'],
  runtimeCodeChanged: false };
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
for (const file of ['surface-snapshot.js', 'cleanup-inspector.js']) new AsyncFunction(text(PREFIX + file));
execFileSync('python3', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: blob(PREFIX + 'verify-evidence.py'), cwd: ROOT });
out.syntaxOnly = { javascriptProbes: 2, pythonVerifier: 1, passed: true, probesExecuted: false };
out.reusedProbesUnchanged = ['drive.py', 'preservation.js'].map(name => {
  const file = `docs/reports/main-batch4/ios/unit-1-native/${name}`;
  assert.deepEqual(blob(file), blob(file, PRIOR)); return { file, sha256: sha(blob(file)) };
});
const carried = ['docs/reports/main-batch4/ios/unit-2-create.md', 'docs/reports/main-batch4/ios/unit-2-create/evidence.json',
  'docs/reports/main-batch4/ios/unit-2-create/captures/create-description-multiline-settled.png'];
out.carriedFinding = { id: 'B4-IOS-R1', status: 'still open in exact source', unchangedFiles: carried.map(file => {
  assert.deepEqual(blob(file), blob(file, PRIOR)); return { file, sha256: sha(blob(file)) };
}) };
assert(text('docs/reports/main-batch4/index.md').includes('Settled header compensates'));
out.limits = ['20 published digest links checked; no rehash of 53 private raw command receipts or 8 private PNGs/one accessibility tree.',
  'Canonical group records retained, but row-index/key mapping and dropdown-only 115 pt height rely on iMac raw evidence not included in sanitized rows.',
  'Account, draft/journal/binding preservation and lock release are platform attestations; no fresh installed executable hash or device replay.',
  'No-history fallback, other overlays, conversation positions, comprehensive gesture arbitration, child activation/VoiceOver, work media and candidate fixes remain open.'];
out.mechanicalChecksPassed = true;
out.disposition = 'changes-required solely for carried B4-IOS-R1; unit4 findings supported within published evidence limits';
writeFileSync(path.join(HERE, 'verification.json'), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({ source: SOURCE, artifacts: 3, deltaPaths: out.deltaPaths.length, allPaths: out.allChangedPaths.length,
  commands: actions.length, snapshots: 18, publicDigestLinks: 20, privatePngHashes: 8, privatePngBytesRechecked: 0,
  mechanicalChecksPassed: true, disposition: out.disposition }) + '\n');
