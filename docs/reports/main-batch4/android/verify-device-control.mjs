// Verify this bounded observation from local receipts; never touch the phone.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const execution = 'android-mvaq0mlq-11u5e';
const directory = path.join(root, 'rora-frontend/output/playwright/main-batch4-device', execution);
const read = step => JSON.parse(fs.readFileSync(path.join(directory, `${step}.json`), 'utf8'));
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const before = read('before-status'), after = read('final-status');
const journal = step => {
  const { route, journalRows, byType, drafts, actions, journalSha256, journalAccounts } = read(step).value;
  return { route, journalRows, byType, drafts, actions, journalSha256, journalAccounts };
};
const journalBefore = journal('before-journal'), journalAfter = journal('after-journal');
assert.equal(before.rora.foreground, false);
assert.equal(before.screen.awake, true);
assert.equal(before.screen.keyguard, false);
assert.equal(before.lock, null);
assert.equal(before.forwards, null);
assert.deepEqual(journalAfter, journalBefore);
assert.equal(read('search-before').value.searchLength, 0);
assert.equal(read('keyboard-open').screen.keyboardShown, true);
assert.equal(read('search-typed').value.isExpectedTemporaryText, true);
assert.equal(read('search-typed').value.length, 2);
assert.equal(read('search-cleared').value.searchLength, 0);
assert.equal(read('keyboard-dismiss').screen.keyboardShown, false);
assert(read('feed-after').value.scrollTop > read('feed-before').value.scrollTop);
assert.equal(read('feed-after').value.documentTop, 0);
assert.equal(read('messages-after-right').value.toggle.find(row => row.text === 'Look Into').pressed, 'true');
assert.equal(read('messages-after-left').value.toggle.find(row => row.text.startsWith('Direct messages')).pressed, 'true');
assert.equal(read('final-app-state').value.route, '/main/feed');
assert.equal(read('final-app-state').value.feedScrollTop, 0);
assert.deepEqual(read('final-app-state').value.accountIds, [30]);
assert.equal(after.screen.keyboardShown, false);
assert.equal(after.rora.foreground, false);
assert.equal(after.topActivity, before.topActivity);
assert.equal(after.rora.pid, before.rora.pid);
assert.equal(after.rora.lastUpdateTime, before.rora.lastUpdateTime);
assert.equal(after.lock, null);
assert.equal(after.forwards, null);
const raw = fs.readdirSync(directory).filter(file => file.endsWith('.json')).map(file => ({ step: file.slice(0, -5), ...JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')) }));
assert(raw.every(result => result.ok === true));
const screenshots = fs.readdirSync(directory).filter(file => file.endsWith('.png')).map(file => ({ file, sha256: sha(path.join(directory, file)), bytes: fs.statSync(path.join(directory, file)).size, evidence: 'observation', committed: false }));
const receipt = {
  execution, task: 'android-owner-observation', ownerMessage: 'd7526de3-7715-476a-a675-a33f9af45b96',
  setupReceipt: { seq: 55, id: 'b39e8373-9f96-4a24-ab5e-a3ee1df6dd2e', previouslyManagedProof: 'pending; this run establishes it' },
  sourceAtObservation: 'd96228ed4a1f13fa9e79a975eb70ee44eb0bbb9f',
  installedBaseline: { R: '8de78a8b100e91055ed02401c9864bdb53af21c2', androidReceipt: '69b976adf2b606b79376ca0a9f12d830b65f8ff0', freshPackageIdentity: { versionName: before.rora.versionName, versionCode: before.rora.versionCode, lastUpdateTime: before.rora.lastUpdateTime }, freshApkHash: false, newClientInstalled: false },
  device: { host: before.host, model: before.model, serialSuffix: before.serial.slice(-4), android: before.android, size: before.size, density: before.density, adbVersion: before.adbVersion },
  intervalUtc: { start: before.at, end: after.at },
  toolHashes: Object.fromEntries(['C:/Users/Joshua/rora-device-tools/android/README.md', 'C:/Users/Joshua/rora-device-tools/android/phone.mjs', 'C:/Users/Joshua/.codex/skills/rora-android-phone/SKILL.md'].map(file => [file, sha(file)])),
  journalBefore, journalAfter, fullJournalBytesUnchanged: true,
  nativeInputs: raw.filter(result => result.evidence === 'native' || result.evidence === 'native-js-located').map(({ step, evidence, at, action, element, from, to, ms, key, chars }) => ({ step, evidence, at, action, element, from, to, ms, key, chars })),
  observations: { feedBefore: read('feed-before').value, feedAfter: read('feed-after').value, keyboardShown: read('keyboard-open').screen.keyboardShown, typed: read('search-typed').value, cleared: read('search-cleared').value, keyboardDismissed: !read('keyboard-dismiss').screen.keyboardShown, messagesRight: read('messages-after-right').value, messagesLeft: read('messages-after-left').value, finalApp: read('final-app-state').value },
  cleanup: { returnedToOriginalLauncher: true, keyboardHidden: true, lockReleased: true, forwardsEmpty: true, appPidUnchanged: true, appUpdateTimestampUnchanged: true },
  screenshots, privateCaptureArchive: path.relative(root, directory).replaceAll('\\', '/'),
  successfulStepCount: raw.length,
  labels: { native: 'adb input', 'native-js-located': 'read-only JS chooses location; adb injects touch', 'js-inspection': 'read-only measurement, never touch evidence', observation: 'screencap / dumpsys' },
  limitations: ['R12 baseline capability and wrong Messages direction confirmed, not Batch 4 fix verification', 'No comment keyboard/root-isolation, caret, picker, IME composition or accessibility certification', 'No fresh APK/signing comparison; this was not a replacement boundary', 'No owner-only Android control action currently required'],
};
fs.writeFileSync(path.join(here, 'device-control-evidence.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, steps: raw.length, nativeInputs: receipt.nativeInputs.length, screenshots: screenshots.length, fullJournalBytesUnchanged: true, cleanup: receipt.cleanup }) + '\n');
