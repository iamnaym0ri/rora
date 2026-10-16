// Offline review of immutable iOS evidence. No device, network or app mutation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
let ROOT = HERE;
while (!existsSync(path.join(ROOT, '.git'))) {
  const parent = path.dirname(ROOT); assert.notEqual(parent, ROOT); ROOT = parent;
}
const sharp = createRequire(path.join(ROOT, 'backend-logic/package.json'))('sharp');
const SOURCE = '71fab4996b7b72099f44236a1b3a41dec483ed09';
const PRIOR = '2e6d1d4646036e1a7e240c33176f8623a385a93c';
const R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2';
const SERVER = 'e321625bf7ec415829898bb4fd8d0d19c03be805';
const PREFIX = 'docs/reports/main-batch4/ios/unit-3-share-search/';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024 });
const blob = (file, source = SOURCE) => git('show', `${source}:${file}`);
const text = file => blob(file).toString('utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const evidence = JSON.parse(text(PREFIX + 'evidence.json'));
const actions = text(PREFIX + 'actions.jsonl').trim().split('\n').map(line => JSON.parse(line));
const byName = new Map(actions.map(row => [row.name, row]));
const out = { reviewedSource: SOURCE, priorReviewedSource: PRIOR, baseline: R12, serverSourcePreserved: SERVER,
  method: 'Immutable Git reads; independent Sharp RGB decoding/pixel arithmetic; public receipt/geometry checks; source and syntax review. No device execution.',
  atUtc: new Date().toISOString() };

const required = {
  'docs/reports/main-batch4/ios/unit-3-share-search.md': '52b43e401908d1536f5f4d16dd0d3e689f34367b9cb1e186bf9be3b7af28cdc0',
  [PREFIX + 'evidence.json']: '60f9cbdfed6aa098a551bd3600d3940d1cfbf5ef9a829622783907f114de9f16',
  'docs/reports/main-batch4/index.md': 'df329bf2db99dd1dd6f681e9aaa1c43e0eaecd864a68fd9331fde5669b66cd91',
};
out.artifacts = Object.entries(required).map(([file, expected]) => {
  const digest = sha(blob(file)); assert.equal(digest, expected); return { file, sha256: digest };
});
git('merge-base', '--is-ancestor', R12, SOURCE);
git('merge-base', '--is-ancestor', PRIOR, SOURCE);
out.deltaPaths = git('diff', '--name-only', PRIOR, SOURCE).toString().trim().split('\n');
assert.equal(out.deltaPaths.length, 13);
assert(out.deltaPaths.every(file => file.startsWith(PREFIX) || file === 'docs/reports/main-batch4/ios/unit-3-share-search.md'
  || file === 'docs/reports/main-batch4/index.md'));
out.allChangedPaths = git('diff', '--name-only', R12, SOURCE).toString().trim().split('\n');
assert(out.allChangedPaths.every(file => file.startsWith('docs/reports/main-batch4/ios/') || file === 'docs/reports/main-batch4/index.md'));
out.trees = Object.fromEntries(['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra'].map(tree => {
  const id = git('rev-parse', `${SOURCE}:${tree}`).toString().trim();
  assert.equal(id, git('rev-parse', `${R12}:${tree}`).toString().trim());
  return [tree, id];
}));

assert.equal(actions.length, evidence.commandCount);
assert.equal(actions.length, 41);
assert.equal(byName.size, 41);
const failures = actions.filter(row => row.exit !== 0);
assert.deepEqual(failures.map(row => row.name), ['feed-share-coordinates', 'share-open', 'search-open']);
assert(failures.every(row => row.exit === 4 && row.operation === 'inspect' && row.method === 'JavaScript inspection only'));
assert(actions.every(row => ['app-state', 'screenshot', 'inspect', 'swipe', 'tap'].includes(row.operation)));
assert(actions.filter(row => ['swipe', 'tap'].includes(row.operation)).every(row => row.method === 'native WebDriverAgent command' && row.exit === 0));
out.commandLedger = { count: actions.length, operationCounts: Object.fromEntries([...new Set(actions.map(row => row.operation))]
  .map(op => [op, actions.filter(row => row.operation === op).length])), documentedTimeouts: failures.map(row => row.name),
  rawReceiptsAvailableHere: false };

const snapshots = evidence.snapshots;
assert.equal(Object.keys(snapshots).length, 11);
const history = snapshots['before-surface'].history;
for (const [name, snapshot] of Object.entries(snapshots)) {
  const action = byName.get(name);
  assert.equal(action.operation, 'inspect'); assert.equal(action.exit, 0);
  assert.equal(snapshot.raw_sha256, action.result_sha256);
  assert.deepEqual(snapshot.history, history);
  assert(snapshot.fields.every(field => field.valueLength === 0));
}
out.snapshotDigestLinks = 11;
out.history = { stores: history.length, entries: history[0].count, allPublishedSnapshotHashesEqual: true };
const shareNames = ['share-settled', 'share-scrolled', 'share-friends', 'share-edge-midscroll'];
const positions = shareNames.map(name => snapshots[name].share.card.scrollTop);
assert.deepEqual(positions, [0, 716, 902, 431]);
assert(shareNames.every(name => snapshots[name].share.chrome.rect.y === 135.40625 && snapshots[name].layout.scrollY === 0));
const friendShare = snapshots['share-avatar-geometry'].share;
assert.equal(friendShare.friendCount, 5);
assert.deepEqual(friendShare.images.map(row => row.userId), [30, 72, 74, 54, 31]);
assert(friendShare.images.every(row => row.image === null && row.descriptor === null && row.fallback
  && row.fallbackNode.rect.width === 42 && row.fallbackNode.rect.height === 42 && row.fallbackNode.borderRadius === '14px'));
assert.equal(friendShare.recipientList.rect.height, 304.5);
assert.equal(friendShare.recipientList.clientHeight, 305);
assert.equal(friendShare.recipientList.scrollHeight, 383);
const measuredFourRows = friendShare.images[3].row.rect.bottom - friendShare.images[0].row.rect.y;
assert.equal(measuredFourRows, 304.3125);
const recipient = evidence.recipientRead;
assert.equal(recipient.status, 200); assert.equal(recipient.cacheControl, 'private, no-store');
assert.equal(recipient.hasMore, false); assert.equal(recipient.hasCursor, false); assert.equal(recipient.queryEmpty, true);
assert.deepEqual(recipient.friends.map(row => row.userId), [30, 72, 74, 54, 31]);
assert(recipient.friends.every(row => row.profilePictureIsNull && !row.hasProfilePicture));
out.shareGeometry = { scrollPositions: positions, chromeTop: 135.40625, placeholder: { width: 42, height: 42, radius: 14 },
  recipientCount: 5, fourRowsHeight: measuredFourRows, viewportHeight: 304.5,
  nullRecipientIds: recipient.friends.map(row => row.userId), recipientReadStatus: recipient.status };

const revealed = snapshots['search-revealed'].recent[0];
const control = revealed.remove.rect, icon = revealed.icon.rect;
assert.equal(control.width, 76); assert.equal(control.height, 40);
assert.equal(icon.width, 16); assert.equal(icon.height, 16);
const center = rect => [rect.x + rect.width / 2, rect.y + rect.height / 2];
assert.deepEqual(center(control), [355, 237]); assert.deepEqual(center(icon), center(control));
assert.equal(revealed.content.transform, 'matrix(1, 0, 0, 1, -76, 0)');
assert.equal(revealed.content.rect.x + revealed.content.rect.width - control.x, 8);
assert.equal(revealed.ariaHidden, null);
assert.equal(snapshots['search-hidden'].recent[0].ariaHidden, 'true');
assert.deepEqual(byName.get('search-reveal-native').args.slice(0, 4), ['280', '237', '120', '237']);
assert.deepEqual(byName.get('search-hide-native').args.slice(0, 4), ['120', '237', '280', '237']);
for (const name of ['share-scroll-margin1', 'share-scroll-margin2', 'share-back-toward-preview']) {
  assert.equal(byName.get(name).args[0], '8'); assert.equal(byName.get(name).args[2], '8');
}
out.searchGeometry = { remove: [76, 40], icon: [16, 16], center: center(control), overlap: 8,
  nativeRevealDirection: 'left', nativeHideDirection: 'right', historyDeletionTested: false };
const final = snapshots['final-surface'];
assert.equal(final.path, '/main/feed');
assert.equal(final.layout.scrollY, 0); assert.equal(final.visual.offsetTop, 0); assert.equal(final.visual.height, 896);
assert.equal(final.dialogCount, 0); assert.equal(final.inertCount, 0); assert.equal(final.share.card, null);
assert(final.fields.every(field => !field.focused));
out.preservationAttestations = evidence.preservation;
out.cleanupAttestations = evidence.cleanup;

const pictures = new Map();
out.captures = await Promise.all(evidence.captures.map(async capture => {
  const raw = blob(PREFIX + capture.file);
  assert.equal(sha(raw), capture.sha256);
  const decoded = await sharp(raw).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([decoded.info.width, decoded.info.height, decoded.info.channels], [828, 1792, 3]);
  pictures.set(capture.file, decoded.data);
  return { file: capture.file, sha256: capture.sha256, pixels: [828, 1792] };
}));
const initial = pictures.get('captures/share-open-native.png');
const settled = pictures.get('captures/share-edge-settled-native.png');
const immediate = pictures.get('captures/share-edge-midscroll-native.png');
const rows = [];
for (let y = 268; y <= 274; y++) {
  let changedPixels = 0, maxChannelDelta = 0;
  for (let x = 60; x <= 767; x++) {
    let delta = 0;
    for (let channel = 0; channel < 3; channel++) {
      const i = (y * 828 + x) * 3 + channel;
      delta = Math.max(delta, Math.abs(initial[i] - settled[i]));
      if (y === 271) assert.equal(immediate[i], settled[i]);
    }
    changedPixels += Number(delta > 0); maxChannelDelta = Math.max(maxChannelDelta, delta);
  }
  rows.push({ pixelY: y, changedPixels, maxChannelDelta });
}
assert.deepEqual(rows, evidence.seamPixels.rows);
const settledDelay = (Date.parse(byName.get('share-edge-settled-native').at) - Date.parse(byName.get('share-back-toward-preview').at)) / 1000;
assert(settledDelay > 23);
const intervening = actions.filter(row => row.at > byName.get('share-back-toward-preview').at && row.at < byName.get('share-edge-settled-native').at);
assert(intervening.every(row => ['inspect', 'screenshot'].includes(row.operation)));
out.pixelVerification = { decoder: 'Sharp from existing backend dependencies; unmodified RGB PNG bytes', rows,
  immediateAndSettledSeamEqual: true, settledSecondsAfterLastNativeInput: settledDelay, interveningInputs: 0 };

const mainCss = text('rora-frontend/src/main/main.css');
const feedCss = text('rora-frontend/src/main/feed/feedBatch.css');
assert(mainCss.includes('.main-recent-searches.is-mobile .main-recent-search-delete { width: 76px; }'));
assert(/\.main-recent-search-item > \.main-recent-search-delete \{\s*inset: 50% 8px auto auto;\s*width: 40px;\s*height: 40px;/.test(feedCss));
assert(/\.main-share-sheet-chrome \{ position: sticky; top: 0; z-index: 4;.*background: #000;/.test(feedCss));
assert(mainCss.includes('.main-share-sheet-friend-main img,\n.main-share-sheet-avatar-fallback {\n  width: 42px;\n  height: 42px;\n  border-radius: 14px;'));
assert(mainCss.includes('.main-share-sheet-friend-main img {\n  object-fit: cover;'));
assert(text('backend-logic/roraArch/services/feedShareRecipientsService.js').includes('displayName: row.username, profilePicture: null'));
assert(text('rora-frontend/src/main/components/ShareRecipientPicker.jsx').includes('friend.profilePicture ? <ProtectedImage src={friend.profilePicture}'));
assert(text('rora-frontend/src/main/components/RecentSearches.jsx').includes('onReveal(dx < -24 ? true : dx > 24 ? false'));
out.sourceChecks = { passed: true, widthSpecificity: { mobileRule: [0, 3, 0], circleRule: [0, 2, 0] },
  hardcodedNullProjection: true, conditionalProtectedImage: true, circularAvatarImplemented: false };

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
for (const file of ['surface-snapshot.js', 'recipients-read.js']) new AsyncFunction(text(PREFIX + file));
execFileSync('python3', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: blob(PREFIX + 'verify-evidence.py'), cwd: ROOT });
out.syntaxOnly = { javascriptProbes: 2, pythonVerifier: 1, passed: true, probesExecuted: false };
const carried = ['docs/reports/main-batch4/ios/unit-2-create.md', 'docs/reports/main-batch4/ios/unit-2-create/evidence.json',
  'docs/reports/main-batch4/ios/unit-2-create/captures/create-description-multiline-settled.png'];
out.carriedFinding = { id: 'B4-IOS-R1', status: 'still open in exact source', unchangedFiles: carried.map(file => {
  assert.deepEqual(blob(file), blob(file, PRIOR)); return { file, sha256: sha(blob(file)) };
}) };
assert(text('docs/reports/main-batch4/index.md').includes('Settled header compensates'));
out.limits = ['Private raw receipts are unavailable: 11 public snapshot-to-ledger digest links checked, not all 41 raw files.',
  '24 draft values, complete journal/push hashes, account/session and lock release remain iMac attestations; final public geometry supports visible cleanup.',
  'No current installed-byte rehash, native touch re-execution, friend-avatar decode, transition fix or owner acceptance established.',
  'Opening work3444/coordinate provenance resides in the report and omitted raw UI fields; it is not independently reconstructed from sanitized snapshots.'];
out.mechanicalChecksPassed = true;
out.disposition = 'changes-required solely for carried B4-IOS-R1; unit3 findings supported';
writeFileSync(path.join(HERE, 'verification.json'), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({ source: SOURCE, artifacts: out.artifacts.length, deltaPaths: out.deltaPaths.length,
  captures: out.captures.length, receiptLinks: out.snapshotDigestLinks, mechanicalChecksPassed: true,
  seamChangedRow: rows.filter(row => row.changedPixels), disposition: out.disposition }) + '\n');
