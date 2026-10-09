// Close this bounded attempt only when its collector has actually ended.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const here = new URL('./', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, here), 'utf8'));
const save = (name, value) => writeFileSync(new URL(name, here), JSON.stringify(value, null, 2) + '\n');
const watch = read('a7-native-watch.json');
assert.ok(watch.ended); assert.equal(watch.stopReason, 'deadline'); assert.equal(watch.events.length, 0);
const fresh = read('fresh-check.json');
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
const settingsAfter = { wifiOn: adb('shell', 'settings', 'get', 'global', 'wifi_on'), mobileData: adb('shell', 'settings', 'get', 'global', 'mobile_data'), airplaneMode: adb('shell', 'settings', 'get', 'global', 'airplane_mode_on') };
assert.deepEqual(settingsAfter, fresh.settingsBefore);
const forwardListing = adb('forward', '--list');
assert.equal(forwardListing, '');
const topActivity = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
assert.ok(topActivity?.startsWith('com.sec.android.app.launcher/'));
const cases = Object.fromEntries(['A7 Android recipient photo/video', 'Live checking/review labels after refresh', 'Combined send/recovery and pending-media text', 'Offline cold startup', 'Back/shared Verse return', 'Inbox swipe', 'Camera/picker return', 'TalkBack', 'Coordinated call', 'Private video playback and actual export', 'Edit UI/down button'].map((key) => [key, { result: 'NOT RUN', reason: 'Ordered execution remains at A7: owner website send/acceptance has not been confirmed.' }]));
const out = {
  schema: 'rora-c7-android-window/1', status: 'C7_A_OWNER_ACTION_REQUIRED', window: 'C7-A', atUtc: new Date().toISOString(),
  R: fresh.R, C: fresh.C, candidateRevision: 1, frontendTree: '14320df2d48c44f0146a0b50c8f455eda3e13c1e', build: 'pr-10', apkSha256: fresh.apkSha256,
  signerSha256: '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556', installReceipt: 'docs/mobile/product-readiness/c7-2026-10-08/android-install.json',
  entryChecks: 'PASS', installedSourceChanged: false, account: 30, accountChanged: false, dataPreserved: true, sessionAndDraftHashesUnchanged: true,
  watcher: { result: 'PASS (collector operation only)', readyAt: watch.readyAt, endedAt: watch.ended, stopReason: watch.stopReason, polls: watch.polls, baselineRecords: watch.baseline.length, events: watch.events.length, active: false },
  acceptedMessageId: null, operationPrefix: null, acceptedAtUtc: null, releasedAtUtc: null, notificationDeliveryVerdict: 'INCONCLUSIVE: no accepted matching website send confirmed',
  cases, historicalA1AndIphoneA7: 'closed proofs preserved; not repeated', serverLedA4A8A9: 'NOT RUN: reserved for C7-S',
  cleanup: { settingsChanged: false, settingsAfter, settingsMatchEntry: true, taskAdbForwardsRemaining: 0, collectorStopped: true, appLeftBackground: true, topActivity },
  fixes: [{ scope: 'evidence helper only', description: 'Redact full operation IDs from request paths while retaining eight-character correlation prefix', verification: 'syntax plus operation/cancel event checks passed', runtimeCandidateChanged: false }],
  ownerDependency: 'Confirm whether the website sent the photo. If already accepted, relay its ID/operation prefix and UTC acceptance/release times; do not repeat it. Otherwise obtain a fresh watcher-ready cue before owner website account 54 sends to account 30/thread 210. The expired first cue cannot authorize a new measured send.',
  readyMainMedia: false, betaReady: false,
  report: 'docs/reports/codex-c7-android-main-media-closure-2026-10-08.md', evidence: 'docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/c7-a-20261009/'
};
save('checkpoint.json', out);
writeFileSync(new URL('../../../mobile/product-readiness/c7-2026-10-08/android-c7-a.json', here), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({ status: out.status, watcher: out.watcher, cleanup: out.cleanup }) + '\n');
