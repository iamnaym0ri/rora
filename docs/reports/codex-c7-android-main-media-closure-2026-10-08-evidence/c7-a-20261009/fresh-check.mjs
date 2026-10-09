// C7-A entry checks only: receipt, current health, installed identity and clock.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const R = 'b4642c052118e47f296f9373b494e0deb673d1ae';
const C = 'f489267a4a880f18618bd6e473f41e50339fa352';
const dir = new URL('./', import.meta.url);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 }).trim();
const save = (name, value) => writeFileSync(new URL(name, dir), JSON.stringify(value, null, 2) + '\n');
const live = JSON.parse(git('show', 'origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-live.json'));
assert.equal(live.status, 'C7_LIVE');
assert.equal(live.candidate_status, 'current');
assert.equal(live.candidate_revision, 1);
assert.equal(live.superseded, false);
assert.equal(live.R, R); assert.equal(live.C, C);
assert.equal(live.frontend_tree, '14320df2d48c44f0146a0b50c8f455eda3e13c1e');
assert.equal(live.no_active_change, true);
for (const name of ['api', 'push_dispatcher']) assert.equal(live.deployments[name].commit, R);
assert.equal(live.deployments.website.sha, R);
save('server-live-snapshot.json', live);
const started = Date.now();
const healthResponse = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(15000) });
const health = await healthResponse.json();
const ended = Date.now();
assert.equal(healthResponse.status, 200); assert.equal(health.status, 'ok'); assert.equal(health.deployedSha, R);
const pkgPath = adb('shell', 'pm', 'path', 'com.rorasocial.app').split('\n').find((line) => line.endsWith('/base.apk'))?.replace(/^package:/, '');
assert.match(pkgPath || '', /^\/data\/app\/[A-Za-z0-9/~_=+.-]+\/base\.apk$/);
const apkSha256 = adb('shell', 'sha256sum', pkgPath).split(/\s+/)[0];
assert.equal(apkSha256, live.device_parity.android.apkSha256);
const clockStart = Date.now();
const deviceEpochSeconds = Number(adb('shell', 'date', '+%s'));
const clockEnd = Date.now();
const out = {
  atUtc: new Date().toISOString(), window: 'C7-A', R, C, candidateRevision: 1,
  serverReceiptHead: git('rev-parse', 'origin/server/c7-main-media-closure'),
  liveReceiptChecks: 'PASS', build: 'pr-10', apkSha256,
  health: { httpStatus: healthResponse.status, status: health.status, deployedSha: health.deployedSha, checks: health.checks },
  clocks: { healthRequestStartUtc: new Date(started).toISOString(), healthResponseUtc: new Date(ended).toISOString(), serverDate: healthResponse.headers.get('date'), serverDateResolutionMs: 1000, healthRoundTripMs: ended-started, deviceEpochSeconds, deviceRoundTripMs: clockEnd-clockStart, deviceClockResolutionMs: 1000, deviceOffsetEstimateMs: deviceEpochSeconds*1000-(clockStart+clockEnd)/2 },
  settingsBefore: { wifiOn: adb('shell', 'settings', 'get', 'global', 'wifi_on'), mobileData: adb('shell', 'settings', 'get', 'global', 'mobile_data'), airplaneMode: adb('shell', 'settings', 'get', 'global', 'airplane_mode_on') },
  installationChanged: false, dataCleared: false, accountChanged: false
};
save('fresh-check.json', out);
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
