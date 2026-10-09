// Documentation reconciliation only. No device, API, send or installation action.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = 'C:/Users/Joshua/projects/rora-android-testing';
const sourceRoot = 'C:/rw/c7reconnect';
const dir = 'docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/c7-a-20261009-r2/';
const receipts = 'docs/mobile/product-readiness/c7-2026-10-08/';
const read = path => JSON.parse(readFileSync(`${root}/${path}`, 'utf8').replace(/^\uFEFF/, ''));
const write = (path, value) => writeFileSync(`${root}/${path}`, JSON.stringify(value, null, 2) + '\n');
const git = (args, cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const atUtc = new Date().toISOString();
const receipt = read(receipts + 'android-c7-a.json');
const cleanup = read(dir + 'cleanup.json');
const serverHead = git(['rev-parse', 'origin/server/c7-main-media-closure']);
const server = {};
for (const name of ['server-candidate', 'server-live', 'server-correlation']) {
  server[name] = JSON.parse(git(['show', `${serverHead}:${receipts}${name}.json`]));
}
for (const name of ['server-candidate', 'server-live']) {
  const value = server[name];
  assert.equal(value.R, receipt.R); assert.equal(value.C, receipt.C);
  assert.equal(value.frontend_tree, receipt.frontendTree);
  assert.equal(value.candidate_revision, 1); assert.equal(value.superseded, false);
  assert.equal(value.candidate_status, 'current');
}
assert.equal(server['server-live'].status, 'C7_LIVE');
assert.equal(server['server-candidate'].status, 'C7_RELEASE_CANDIDATE_READY');
assert.equal(git(['rev-parse', `${receipt.R}:rora-frontend`]), receipt.frontendTree);
write(dir + 'handoff-boundary.json', {
  checkedAtUtc: atUtc, serverHead, fetchScope: 'One fetch at final handoff boundary; no polling',
  R: receipt.R, C: receipt.C, revision: 1, frontendTree: receipt.frontendTree,
  status: 'C7_LIVE', superseded: false, current: true,
  correlationStatus: server['server-correlation'].status,
  observerDeadlineUtc: '2026-10-09T04:41:30.034Z', observerReadinessExpired: true,
});

const sourceSha = git(['rev-parse', 'HEAD'], sourceRoot);
assert.equal(sourceSha, '304b9d1422a7702080cb77315198cd1f681a56d1');
assert.equal(git(['status', '--porcelain'], sourceRoot), '');
git(['merge-base', '--is-ancestor', receipt.C, sourceSha], sourceRoot);
const sourceTree = git(['rev-parse', `${sourceSha}:rora-frontend`], sourceRoot);
const fixes = [
  { id: 'C7-A-RECONNECT', resultOnR: 'FAIL', state: 'FIXED_IN_SOURCE_NOT_INSTALLED', detail: 'Bounded sequential reconnect retries after Android online precedes API reachability', files: ['src/pages/Components/protect.jsx'], verification: 'Negative reproduction; six reconnect authority cases plus one bounded failure case; ESLint PASS' },
  { id: 'C7-A-REPICK', resultOnR: 'FAIL', state: 'FIXED_IN_SOURCE_NOT_INSTALLED', detail: 'Retry reopens attached picker after a mismatched replacement file; saved operation retained', files: ['src/main/messages/MessagesSection.jsx'], verification: 'Negative reproduction; four affected picker/cardinality cases; ESLint PASS' },
  { id: 'C7-A-VERSE-ANCHOR', resultOnR: 'FAIL', state: 'FIXED_IN_SOURCE_NOT_INSTALLED', detail: 'Retain reading anchor during bounded media layout settling; real reader input takes over', files: ['src/main/messages/hooks/useMessageScroll.js'], verification: 'Negative reproduction; six focused history cases; final remount-timed regression twice including wheel takeover; ESLint PASS' },
  { id: 'C7-A-EDIT-OVERLAP', resultOnR: 'FAIL', state: 'FIXED_IN_SOURCE_NOT_INSTALLED', detail: 'Hide floating down button while inline edit controls are active', files: ['src/main/messages/MessagesSection.jsx'], verification: 'Native screenshot; negative browser regression then PASS at reduced viewport; ESLint PASS' },
];
const followup = {
  schema: 'rora-c7-android-followup/1', status: 'SCOPED_SOURCE_FIXES_PUBLISHED_REVIEW_REQUIRED', atUtc,
  baseR: receipt.R, baseC: receipt.C, installedCandidateRevision: 1,
  sourceSha, frontendTree: sourceTree, sourceBranch: 'android/c7-reconnect-fix',
  sourceWorktree: sourceRoot, sourceClean: true, deploymentGuards: 'All three git.deploymentEnabled false; guard ancestor80daac4b present',
  installed: false, deployed: false, acceptedCSuperseded: false, replacementCandidateReady: false,
  fixes, overlappingRecoveryEffectChanged: false,
  unresolved: [{ id: 'C7-A-JOURNAL-DURABILITY', resultOnR: 'FAIL', state: 'UNRESOLVED',
    operationPrefix: '0947aa67', savedAtUtc: '2026-10-09T04:50:08.893Z', forceStoppedAtUtc: '2026-10-09T04:50:09.116Z',
    observed: 'Queued action absent after abrupt foreground force-stop; caption and attachment reminder survived as draft; no server copy',
    contrast: 'New operation20dcb1ce survived an additional six-second wait and later accepted as318',
    diagnosis: 'WebView persistence timing is plausible, not proved. Store uses synchronous localStorage setItem/readback without durable native acknowledgement. No broad persistence redesign claimed.',
    evidence: [dir + 'repick-second.json', dir + 'repick-second-outcome.json', dir + 'repick-draft-state.json', dir + 'repick-persistence-6s.json'],
  }],
  remaining: ['Coordinator review/integration into explicitly revised C/R', 'Focused iMac/WebKit review of shared changes', 'Affected physical reruns only after agreed replacement installation', 'Resolve abrupt-stop journal durability before recovery closure'],
  report: 'docs/reports/codex-c7-reconnect-followup-2026-10-09.md',
  reportWorktree: sourceRoot, evidence: 'docs/reports/codex-c7-reconnect-followup-2026-10-09-evidence/',
};
write(receipts + 'android-followup.json', followup);

receipt.atUtc = atUtc;
receipt.status = 'C7_A_AWAITING_OWNER_ACTIONS_AND_REVISED_CANDIDATE';
receipt.authorization = 'START C7-A remains authorized; no owner PAUSE/END. Collectors ended; no automatic restart or send.';
receipt.acceptanceTimestampMeaning = 'Retained operation receipt creation; not independently measured HTTP response or database commit time';
delete receipt.sessionAndDraftHashesUnchanged;
receipt.preservation = { sessionUnchanged: cleanup.sessionMatchesEntry, account: 30, accountChanged: false,
  dataCleared: false, installChanged: false, finalDrafts: 2, finalActions: 0,
  entryDraftHash: '9f9d99a0774a089fbe783bda1910f6c5fdba0ef3e129e3727a942a721cc9844d',
  finalDraftHash: cleanup.before.recovery.draftValuesSha256,
  draftHashUnchanged: false, explanation: 'Authorized composer/recovery cases changed draft values. Only the explicitly identified synthetic test draft was cleared; no app data clear.' };
receipt.cases['Live checking/review labels after refresh'] = {
  result: 'PASS_WITH_LIMIT', checkingMessage: 315, threadRefreshAtUtc: '2026-10-09T04:43:30.515Z',
  checkingLabelAtUtc: '2026-10-09T04:43:31.595Z', releasedAtUtc: '2026-10-09T04:43:33.612605Z', readyAtUtc: '2026-10-09T04:43:35.846Z',
  reviewLabel: 'Existing message278 after conversation load: Awaiting review, quarantined/under_review_notice, admission:null',
  limitation: 'Legacy quarantined row; fresh human-hold admission and privileged moderation decisions reserved for C7-S',
  evidence: [dir + 'media-text.json', dir + 'verse-back-isolation.json'],
};
const sends = receipt.cases['Combined send/recovery and pending-media text'];
sends.result = 'PARTIAL'; delete sends.remaining;
sends.pendingMediaAndText = { result: 'PASS', video: 315, videoOperationPrefix: '7a348977', videoCreatedAtUtc: '2026-10-09T04:43:28.981Z',
  text: 316, textOperationPrefix: 'd01b9ddb', textCreatedAtUtc: '2026-10-09T04:43:29.896Z', maxRowsEach: 1, serverCopiesEach: 1 };
sends.repick = { result: 'FAIL', sameFileAfterRestartWorkaround: 'PASS:318,20dcb1ce, one copy, zero remaining actions',
  createdAtUtc: '2026-10-09T04:57:51.851Z', releasedAtUtc: '2026-10-09T04:57:55.689449Z',
  wrongFileRefused: true, retryReopensPicker: false, sourceFix: fixes[1].id,
  attachmentInputStayedAttached: true, originalBytes: 86239, processedServerBytes: 77878 };
sends.abruptStopDurability = followup.unresolved[0];
sends.additionalControlledPhoto = { message: 317, operationPrefix: '457914af', createdAtUtc: '2026-10-09T04:48:09.411Z',
  releasedAtUtc: '2026-10-09T04:48:11.988743Z', copies: 1, limitation: 'Helper stopped before restart; not restart proof or A7 replay' };
receipt.cases['Offline cold startup'].sourceFix = `${fixes[0].id}, ${sourceSha}; tested source only, not installed`;
receipt.cases['Back/shared Verse return'] = { result: 'FAIL', correctThreadAndLoadedHistory: 'PASS: thread2,196 rows',
  before: { anchor: 22, offsetPx: -275 }, after: { anchor: 23, offsetPx: -81 }, driftPx: 126,
  causeObserved: 'Restored row grows126px; browser anchors next row; saved navigation intent correct',
  sourceFix: fixes[2].id, evidence: [dir + 'verse-back-isolation.json', dir + 'verse-return-intent.json', dir + 'verse-back-trace.json'],
  limitation: 'Older-history setup used programmatic pagination; actual shared-card tap and hardware Back; no history injection' };
receipt.cases['Edit UI/down button'] = { result: 'PARTIAL', editing: 'PASS: real native entry/Save on own313; edited marker',
  editedAtUtc: '2026-10-09T05:06:45.351910Z', downButton: 'PASS:40px, centered192/384, tap reaches bottom',
  editLayout: 'FAIL: floating down arrow overlaps Cancel with keyboard open', sourceFix: fixes[3].id,
  evidence: [dir + 'edit-native.json', dir + 'edit-native.png', dir + 'verse-back-isolation.json'],
  helperResultLimit: 'edit-native.json PASS covers functional save only; screenshot establishes layout FAIL' };
receipt.cases['Private video playback and actual export'] = { result: 'PARTIAL',
  playback: 'PASS:315,6.48s,720x1560; advances and seeks;206 with valid Content-Range',
  shareHandoff: 'PASS: export panel to Android chooser, then Back', actualFileExport: 'NOT RUN: owner must save, locate and open file',
  evidence: dir + 'playback-315.json' };
receipt.cases['Camera/picker return'] = { result: 'PARTIAL', pickerReselection: 'Covered in controlled recovery case',
  physicalCameraCaptureAndReturn: 'NOT RUN: owner action required', pickerPermissionDenyAllowCancel: 'NOT RUN in this continuation' };
receipt.cases.TalkBack = { result: 'NOT RUN', reason: 'Actual speech/focus/activation requires owner; accessible-name metadata previously PASS' };
receipt.cases['Coordinated call'] = { result: 'NOT RUN', reason: 'Owner and iPhone counterpart required for answer/audio/end; arrange only through owner' };
receipt.independentChecks.installedEditAndDownStyles.limitation = 'CSS inspection only; subsequent native capture found Cancel overlap. See Edit UI/down button case.';
receipt.cleanup = { ...cleanup, collectorStopped: true, nativeCollectorEndedAtUtc: receipt.watcher.endedAt,
  temporarySettingsRestored: true, taskAdbForwardsRemaining: 0, appLeftBackground: true };
receipt.fixes = [...receipt.fixes.filter(value => value.scope === 'evidence helper only'), ...fixes];
receipt.followupReceipt = receipts + 'android-followup.json';
receipt.sourceFollowup = { sourceSha, frontendTree: sourceTree, branch: followup.sourceBranch, installed: false, replacementCandidateReady: false };
receipt.ownerDependency = 'Prepared unsent website video plus renewed server/native watcher readiness; A16 owner physical camera/TalkBack/export actions; iPhone counterpart for call through owner. No new send cue issued.';
receipt.nextWindowActions = ['Owner readiness for unsent video, then both current watchers, explicit single-send cue and accepted ID',
  'Grouped owner camera/permission, TalkBack, actual saved-file export and coordinated call checks',
  'Coordinator review of published source fixes; resolve durability gap and explicitly revise C/R before affected physical reruns'];
receipt.handoffBoundary = dir + 'handoff-boundary.json';
receipt.readyMainMedia = false; receipt.betaReady = false;
write(receipts + 'android-c7-a.json', receipt);

const statusPath = 'docs/mobile/product-readiness/android-status.json';
const status = read(statusPath);
const replacedKeys = ['unresolvedFindings','testWindow','nextRunnableWork','checkpoint','matchingSource','deploymentControl','readinessForProductionMediaTests'];
status.historicalBeforeC7AReconciliation ??= Object.fromEntries(replacedKeys.map(key => [key, status[key]]));
status.updatedAtUtc = atUtc;
status.trackState = 'C7-A awaits owner physical actions and revised candidate: photo312 A7 PASS; scoped checks recorded; four source fixes published, not installed; abrupt-stop journal durability unresolved. pr-10/R revision1 unchanged. Not Main/media or beta ready.';
status.checkpoint = receipt.status;
status.testWindow = { active: 'C7-A authorized; collectors stopped; awaiting owner actions', noPauseOrEndReceived: true,
  evidence: receipt.evidence, receipt: receipts + 'android-c7-a.json', historical: status.testWindow.done };
status.nextRunnableWork = receipt.nextWindowActions;
status.unresolvedFindings = [...fixes.map(f => ({ id: f.id, state: f.state, installedResult: f.resultOnR, receipt: receipts + 'android-followup.json' })), ...followup.unresolved,
  ...status.historicalBeforeC7AReconciliation.unresolvedFindings.filter(f => /^(A-5|V-1|S-2)/.test(f.id))];
status.matchingSource = `Installed Android pr-10 remains exact R ${receipt.R}, revision1/C ${receipt.C}. Server C7_LIVE receipt current at ${serverHead}. Proposed source ${sourceSha} is not installed or deployed.`;
status.server.deployedReported = `C7_LIVE revision1 exact R verified from current non-superseded receipt at ${serverHead}; worker remains baseline. This boundary inspected receipts, not a repeated runtime health suite.`;
status.deploymentControl = { branchGuard: 'All three Vercel git.deploymentEnabled:false guards retained', policy: 'Guarded branch publication only; no deployment, production environment change, main move or installation' };
status.readinessForProductionMediaTests = 'C7-A authorized on installed/live R; partial results in android-c7-a.json. New source fixes require revised candidate and affected physical reruns.';
status.c7ClientReady.remaining = 'Accepted C remains pinned. C7-A physical owner actions, new follow-up source review, durability resolution and revised candidate verification remain.';
status.c7Preparation.a7Android = 'Photo312 PASS; short-video recipient case remains owner dependent';
status.c7Installation.activeWindow = 'C7-A authorized; collectors stopped';
status.c7Followup = { receipt: receipts + 'android-followup.json', sourceSha, frontendTree: sourceTree, installed: false };
write(statusPath, status);
process.stdout.write(JSON.stringify({ status: receipt.status, sourceSha, sourceTree, serverHead, installedRUnchanged: true }) + '\n');
