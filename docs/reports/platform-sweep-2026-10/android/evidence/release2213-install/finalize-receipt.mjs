import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const directory = new URL('./', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, directory), 'utf8').replace(/^\uFEFF/, ''));
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const save = (name, value) => writeFileSync(new URL(name, directory), JSON.stringify(value, null, 2) + '\n');
const preservationFiles = ['preservation-before.json', 'preservation-preinstall.json', 'preservation-after-launch.json', 'preservation-after-feed.json', 'preservation-final.json'];
const snapshots = preservationFiles.map(read);
for (const snapshot of snapshots) {
  assert.deepEqual(snapshot.value.accounts, [30]);
  assert.equal(snapshot.value.journalHash, snapshots[0].value.journalHash);
  assert.equal(snapshot.value.workingHash, snapshots[0].value.workingHash);
  assert.deepEqual(snapshot.value.rows, snapshots[0].value.rows);
}
const artifact = read('artifact-verification.json');
const installed = hash('C:/rw/main-b4/output/release2213-install/installed-after.apk');
assert.equal(installed, artifact.sha256);
const entry = read('loaded-entry.json');
assert.ok(entry.value.entry.some(value => value.endsWith('/' + artifact.r11Assets[0].split('/').at(-1))));
const finalDevice = read('device-final.json');
assert.equal(finalDevice.lock, null);
assert.equal(finalDevice.forwards, null);
assert.equal(finalDevice.screen.keyguard, false);
assert.equal(read('screen-main.json').value.mainFeed, true);
assert.equal(read('screen-final.json').value.route, '/main/feed');
assert.equal(read('screen-aesthetic-loaded.json').value.aestheticFeed, true);
assert.equal(read('launch-stability.json').crashBufferLines, 0);
for (const item of read('preview-before.json')) assert.equal(hash(item.path), item.sha256);
const base = read('workspace-before.json');
const before = base.status.filter(row => !row.includes('/release2213-install/'));
const now = execFileSync('git', ['status', '--short'], { encoding: 'utf8' }).trimEnd().split('\n').filter(row => !row.includes('/release2213-install/'));
assert.deepEqual(now, before);
assert.equal(execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim(), 'android/platform-sweep-226');
save('workspace-restored.json', { inheritedStatusRows: before.length, unchanged: true, trackedChangesBeforeDocs: [], previewFilesRestored: read('preview-before.json').length });
const release = 'c1e0562f607591bb36cc0bd63363f01a8894f86e';
const receipt = {
  release, execution: 'android-mwa3wxqr-unuiw', installed: true, inPlace: true, installs: 1,
  artifact: `receipt://android/${release}/rora-c1e0562f-debug.apk`,
  installedApkSha256: installed, builtApkSha256: artifact.sha256, bytes: artifact.bytes,
  package: 'com.rorasocial.app', version: '1.0.0', versionCode: 2,
  signing: 'ordinary development; certificate equals installed owner-direct build', certificateSha256: artifact.certificateSha256,
  priorInstalledSha256: hash('C:/rw/main-b4/output/release2213-install/installed-before.apk'),
  rebuildReason: 'Owner-direct APK contained r10 and no r11; release includes updated legal build inputs and frontend test pin.',
  checkGo: { build: true, install: true },
  build: { exactLock: true, operations: '18/18', freeze: '9813/9813', privateDataTextAssets: 69, forbiddenFindings: 0, gradleTasks: 277, executed: 187, upToDate: 90, webAssetsMatched: 154 },
  packagedManifest: { callService: 'com.rorasocial.trial.CallService', exported: false, foregroundServiceType: 'microphone', foregroundServiceTypeValue: '0x00000080', foregroundServiceMicrophonePermission: true },
  r11Assets: artifact.r11Assets, loadedEntry: entry.value.entry,
  preservation: { account: 30, snapshots: preservationFiles, draftsBefore: 5, draftsAfter: 5, actionsBefore: 1, actionsAfter: 1, mutations: 0, allRowsByteEqual: true, workingAndDurableEqual: true, journalHash: snapshots[0].value.journalHash, manualStorageChanges: false },
  launch: { mainFeed: true, account: 30, aestheticFeed: true, cards: 24, imagesLoaded: 24, noCrashObserved: true, pid: '9202', crashBufferLines: 0 },
  finalPhoneSurface: '/main/feed', lockReleased: true, forwardsEmpty: true,
  socialActions: 0, calls: 0, uploads: 0, nativeNavigationTaps: 4,
  limits: ['No call, permission, background, audio or camera feature proof in this turn.', 'Owner tests calls, Aesthetic actions and Child Safety page.', 'Normal passive entry/view telemetry may run during requested navigation.', 'Ordinary development artifact, not Play release-signed AAB; Play FGS declaration remains owner work.'],
  ownerAcceptanceClaimed: false,
  toolingNotes: ['First Windows PowerShell 5 invocation stopped on npm warning before compilation; PowerShell 7 completed the guarded pipeline.', 'Initial evidence parser expected unpadded hex; corrected to parse numeric 0x00000080. APK unchanged.']
};
save('install-receipt.json', receipt);
process.stdout.write(JSON.stringify({ installed, preservationEqual: true, inheritedRows: before.length, manifest: receipt.packagedManifest }) + '\n');
