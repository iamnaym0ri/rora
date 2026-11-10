import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBackgroundCamera, keepsCallInBackground } from '../lib/callBackground.js';
import { callNoticeStays, callNoticeTopic } from '../lib/callNotice.js';
import { CAMERA_OFF_MESSAGE, MICROPHONE_OFF_MESSAGE, callCaptureMessage, isCaptureAccessOff } from '../lib/callDevice.js';
import { takeCallMediaLock } from '../lib/callMediaLock.js';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';

// Owner, 9 Nov 2026: camera/mic prompts, blank video, no deafen banner, the
// call notice island, and calls that keep running in the background.
const read = path => readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');

const cameraRoom = (on = true) => {
  const calls = [];
  const room = { localParticipant: { isCameraEnabled: on, trackPublications: new Map(),
    setCameraEnabled: async value => { calls.push(value); room.localParticipant.isCameraEnabled = value; return { isMuted: !value, track: {} }; } } };
  return { room, calls };
};

test('background: the camera pauses on leaving and comes back once on return, for the same call only', async () => {
  const camera = createBackgroundCamera(), { room } = cameraRoom(true), other = cameraRoom(true).room;
  assert.equal(await camera.leave(room, () => room.localParticipant.setCameraEnabled(false)), true);
  assert.equal(room.localParticipant.isCameraEnabled, false);
  assert.equal(camera.returnTo(other), false);
  assert.equal(await camera.leave(room, () => assert.fail('camera is already off')), false, 'an off camera is not "paused"');
  await camera.leave(cameraRoom(true).room, async () => {});
  camera.forget();
  assert.equal(camera.returnTo(room), false, 'a call that ended forgets the pause');
  const again = cameraRoom(true).room;
  await camera.leave(again, async () => { throw Error('already stopped by the OS'); });
  assert.equal(camera.returnTo(again), true); assert.equal(camera.returnTo(again), false);
});

test('background: a connected call is kept; a call still being set up is not', () => {
  assert.equal(keepsCallInBackground({ session: { id: 1 }, room: {}, flight: null }), true);
  assert.equal(keepsCallInBackground({ session: { id: 1 }, room: {}, flight: {} }), false);
  assert.equal(keepsCallInBackground({ session: { id: 1 }, room: null, flight: null }), false);
  assert.equal(keepsCallInBackground({ session: null, room: {}, flight: null }), false);
});

test('background: leaving turns the camera off without ending the call; returning turns it back on', async () => {
  const { room, calls } = cameraRoom(true), errors = [], states = [];
  const camera = createBackgroundCamera();
  const follow = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'followForeground', {
    roomRef: { current: room }, backgroundCameraRef: { current: camera }, takeCallMediaLock,
    lifetimeRef: { current: { capture: () => 1, valid: () => true } }, runCallCapture: operation => operation(),
    setMediaState: update => states.push(update({ camEnabled: false })), setLastError: value => errors.push(value),
    refreshParticipants() {}, callCaptureMessage, cameraCapture: facing => ({ facingMode: facing }), facingRef: { current: 'user' },
  });
  await follow(false);
  assert.deepEqual(calls, [false]);
  await follow(true);
  assert.deepEqual(calls, [false, true]);
  assert.deepEqual(states, [{ camEnabled: true }]); assert.deepEqual(errors, []);
  await follow(true);
  assert.deepEqual(calls, [false, true], 'nothing to resume twice');
  const source = read('src/main/messages/vc/hooks/useLiveKitRoom.js');
  assert.match(source, /observeMediaActivity\(active => \{ void followForeground\(active\); \}\)/);
  assert.doesNotMatch(source, /if \(!active\) disconnectRoom\(\)/);
});

test('notice island: topics, Settings for turned-off access, and which notices stay', () => {
  assert.deepEqual(callNoticeTopic(CAMERA_OFF_MESSAGE), { title: 'Camera', icon: 'camera' });
  assert.deepEqual(callNoticeTopic(MICROPHONE_OFF_MESSAGE), { title: 'Microphone', icon: 'microphone' });
  assert.deepEqual(callNoticeTopic(callCaptureMessage({ name: 'NotAllowedError' }, { video: true })), { title: 'Camera and microphone', icon: 'camera' });
  assert.deepEqual(callNoticeTopic('Could not deafen. Check the microphone control.'), { title: 'Call audio', icon: 'audio' });
  assert.deepEqual(callNoticeTopic('LiveKit connection failed.'), { title: 'Call', icon: 'call' });
  for (const video of [true, false]) for (const audio of [true, false]) {
    if (video || audio) assert.equal(isCaptureAccessOff(callCaptureMessage({ name: 'NotAllowedError' }, { video, audio })), true);
  }
  assert.equal(isCaptureAccessOff(callCaptureMessage({ name: 'NotReadableError' }, { video: true })), false);
  assert.equal(callNoticeStays({ text: 'x', action: { label: 'Settings' } }), true);
  assert.equal(callNoticeStays({ text: 'x' }), false);
});

test('no deafen banner, no pink call banner; errors go to the island', () => {
  assert.doesNotMatch(read('src/main/messages/vc/hooks/useCallDeafen.js'), /controlled locally|could not be shared/);
  assert.doesNotMatch(read('src/main/messages/vc/components/CallScene.jsx'), /call-error/);
  assert.doesNotMatch(read('src/main/messages/vc/components/callScene.css'), /call-error|#331b23/);
  const overlay = read('src/main/messages/vc/VcRoomOverlay.jsx');
  assert.doesNotMatch(overlay, /call-error/);
  assert.match(overlay, /<CallNoticeIsland notice=\{notice\} \/>/);
  const island = read('src/main/messages/vc/components/CallNoticeIsland.jsx');
  assert.match(island, /main-dm-island call-notice-island/);
  assert.match(island, /moved <= -SWIPE_PX\) dismiss\(\)/);
});

test('Android: every capture without a grant asks Android; calls hold a microphone foreground service', () => {
  const chrome = read('android/app/src/main/java/com/rorasocial/trial/RoraWebChromeClient.java');
  assert.doesNotMatch(chrome, /mayPrompt|getSharedPreferences/);
  assert.match(chrome, /if \(hasSystemPermissions\(resources\)\) \{ request\.grant\(resources\); return; \}[\s\S]*permissions\.launch\(systemPermissions\(resources\)\);/);
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android\.permission\.FOREGROUND_SERVICE"/);
  assert.match(manifest, /android\.permission\.FOREGROUND_SERVICE_MICROPHONE"/);
  assert.match(manifest, /android:name="\.CallService"\s+android:exported="false"\s+android:foregroundServiceType="microphone"/);
  assert.doesNotMatch(manifest, /FOREGROUND_SERVICE_CAMERA/);
  const plugin = read('android/app/src/main/java/com/rorasocial/trial/RoraDevicePlugin.java');
  const pause = plugin.slice(plugin.indexOf('handleOnPause()'), plugin.indexOf('handleOnDestroy()'));
  assert.doesNotMatch(pause, /callAudio\.stop\(\)/);
  assert.match(plugin, /CallService\.start\(getContext\(\)\)/);
  assert.match(plugin.slice(plugin.indexOf('handleOnDestroy()')), /CallService\.stop\(getContext\(\)\)/);
  const service = read('android/app/src/main/java/com/rorasocial/trial/CallService.java');
  assert.match(service, /FOREGROUND_SERVICE_TYPE_MICROPHONE/);
  assert.match(service, /onTaskRemoved\(Intent rootIntent\) \{ stopSelf\(\); \}/);
});

test('iPhone: audio background mode; the call audio session survives leaving the screen', () => {
  assert.match(read('ios/App/App/Info.plist'), /<key>UIBackgroundModes<\/key><array><string>audio<\/string><\/array>/);
  const device = read('ios/App/App/RoraCallDevice.swift');
  assert.match(device, /didEnterBackgroundNotification\) \{ \$0\.stopRing\(\) \}/);
  assert.doesNotMatch(device, /applicationState == \.active else \{ self\.stop\(\); return \}/);
  assert.match(device, /guard UIApplication\.shared\.applicationState == \.active else \{\s+stopAudio\(\)/, 'a call still starts only on screen');
});
