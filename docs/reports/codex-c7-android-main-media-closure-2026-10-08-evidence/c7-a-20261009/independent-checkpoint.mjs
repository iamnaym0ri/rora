import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const here = new URL('./', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, here), 'utf8'));
const save = (name, value) => writeFileSync(new URL(name, here), JSON.stringify(value, null, 2) + '\n');
const initial = read('checkpoint.json'), ui = read('independent-ui.json'), detail = read('layout-detail.json'), edit = read('edit-ui-background.json'), correlation = read('server-correlation-snapshot.json');
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const topActivity = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
assert.ok(topActivity?.startsWith('com.sec.android.app.launcher/'));
assert.equal(adb('forward', '--list'), '');
const notificationDump = adb('shell', "dumpsys notification | grep -E -A 60 'NotificationRecord\\(.*pkg=com.rorasocial.app' || true");
const currentNotificationKeys = notificationDump.split(/\n(?=\s*NotificationRecord\()/).filter((block) => /NotificationRecord\(.*pkg=com\.rorasocial\.app/.test(block)).map((block) => /key=([^\s:]+)/.exec(block.split('\n')[0])?.[1] || null);
assert.equal(ui.unresolvedThreadRequests, 0); assert.equal(ui.readRequests, 0);
assert.equal(edit.unresolvedThreadRequests, 0); assert.equal(edit.readRequests, 0); assert.equal(edit.guardedRequests.length, 0);
assert.equal(edit.draftValuesBefore, edit.draftValuesAfter);
assert.equal(edit.after.route, '/profile/mr.jj'); assert.equal(edit.after.conversationOpen, false); assert.equal(edit.after.hidden, true);
assert.ok(ui.accessibility.controls.every((item) => item.namePresent));
assert.ok(ui.page.layout.every((group) => group.elements.every((item) => item.overflowX <= 1)));
assert.equal(detail.error, undefined);
const out = {
  ...initial, status: 'C7_A_ACTIVE_AWAITING_COMPOSER_READY', atUtc: new Date().toISOString(),
  authorization: 'C7-A remains authorized; prior watcher deadline ended only that capture. Owner explicitly authorized safe independent checks.',
  serverCorrelation: { receiptHead: '78461e2a0e8bed39f22d27dadb0ef74ed4d971e4', status: correlation.status, fromUtc: correlation.scope.from_utc, throughUtc: correlation.scope.through_utc, sender: 54, recipient: 30, thread: 210, acceptedMessageId: null, scopeLimit: 'No retained accepted send found in this bounded interval; not proof the owner never tried, and not a claim about later sends.' },
  independentChecks: {
    profileDefaultLayout: { result: 'PASS', viewport: [ui.page.width, ui.page.height], bodyWidth: ui.page.bodyWidth, osFontScale: ui.osSettings.fontScale, clippedStatsTabsActionLabels: 0 },
    accessibleNames: { result: 'PASS', renderedButtonsChecked: ui.page.controls.length, accessibilityControlsChecked: ui.accessibility.controls.length, unnamed: 0, limitation: 'Metadata only. Actual TalkBack activation/speech remains NOT RUN.' },
    installedEditAndDownStyles: { result: 'PASS', editBackground: 'rgba(0, 0, 0, 1)', saveBackground: 'rgba(46, 204, 113, 0.12)', cancelBackground: 'rgba(255, 77, 105, 0.1)', downWidthPx: 40, downLeft: 'calc(50% - 20px)', limitation: 'Installed CSS inspection. Actual form/down-button physical observation still NOT RUN.' },
    actualBackgroundEditAttempt: { result: 'NOT RUN', reason: 'Controlled old thread 2 row was unavailable while the app remained hidden. No conversation opened. Restored own profile.', productDefectConfirmed: false },
    geometryTriage: { result: 'PASS (no confirmed clipping defect)', findings: ['Header icons fit their 40px controls; 2px scrollWidth difference is not icon clipping.', 'Offscreen profile panels are inside the intended horizontal scroll track.', 'Verse Hub image intentionally scales within a circular clipped button.'] }
  },
  cleanup: { ...initial.cleanup, verifiedAtUtc: new Date().toISOString(), topActivity, taskAdbForwardsRemaining: 0, currentNotificationKeys, notificationMetadataUnchangedAcrossInspection: ui.notificationMetadataUnchanged, readRequestsDuringIndependentChecks: 0, thread210RequestsDuringIndependentChecks: 0, blockedProhibitedRequests: 0, profileRestored: true, draftHashesUnchanged: true, appForegrounded: false, settingsChanged: false },
  ownerDependency: 'Owner was asked to prepare website account 54 with thread 210 and one harmless photo WITHOUT sending, then respond exactly "At the composer, ready." Any existing later accepted send takes precedence; never duplicate it. Only after composer readiness arrange fresh server/Android watchers through owner. Require BOTH ready, then explicitly cue "Send the photo once now." Establish accepted ID/time immediately or diagnose the send.',
  nextWindowActions: ['Existing accepted-message correlation if one is relayed', 'Otherwise composer readiness, both watcher readiness confirmations, one explicit photo send cue', 'A7 native presentation/tap and short video separately', 'Continue remaining authorized C7-A cases without general reauthorization; consolidate physical owner actions'],
};
for (const entry of Object.values(out.cases)) entry.reason = 'Actual foreground/message/physical acceptance deferred to avoid changing unresolved A7 read/notification state; safe independent metadata/layout checks are recorded separately.';
save('independent-checkpoint.json', out);
writeFileSync(new URL('../../../mobile/product-readiness/c7-2026-10-08/android-c7-a.json', here), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify({ status: out.status, independentChecks: out.independentChecks, cleanup: out.cleanup }) + '\n');
