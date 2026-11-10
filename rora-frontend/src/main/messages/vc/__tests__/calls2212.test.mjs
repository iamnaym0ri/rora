import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { callCaptureMessage } from '../lib/callDevice.js';
import { accessSettingsAction } from '../lib/callNotice.js';
import { createCallPermissionActivity, runOwnedCallCapture } from '../../../../platform/callPermissionActivity.js';

// Owner, 9 Nov 2026 (A16 + iPhone): calls would not start; an error said another app was using the microphone.
// A16 evidence: a call tap replaced /main/messages 34 ms before the microphone check began; the microphone opened
// (Android recorded it), but the route-change cleanup cancelled the check, and the cancellation was reported as a
// busy microphone. Also: that error showed as an old-style toast, not the call's island.
const read = path => readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');

test('a same-page route update no longer cancels a call capture; leaving the page still does', () => {
  const bridge = read('src/platform/NativePlatformBridge.jsx');
  assert.match(bridge, /useEffect\(\(\) => \(\) => \{ callPermissionActivity\.cancel\(\); \}, \[location\.pathname\]\);/);
  assert.doesNotMatch(bridge, /callPermissionActivity\.cancel\(\); \}, \[location\.key\]/);
});

test('the cancelled check of the A16 trace: the capture is interrupted, and the message no longer blames another app', async () => {
  const activity = createCallPermissionActivity({ schedule: () => 0, cancelTimer: () => {} });
  let opened = false, stopped = false;
  const capture = runOwnedCallCapture(async () => {
    await new Promise(resolve => setTimeout(resolve, 5));
    opened = true;
    return { stop() { stopped = true; } };
  }, { activity, release: stream => stream.stop() });
  activity.cancel(); // what the old [location.key] cleanup did a moment after the check began
  await assert.rejects(capture, error => error.name === 'AbortError');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(opened, true, 'the microphone itself opened');
  assert.equal(stopped, true, 'the late stream is released, never leaked');
  const message = callCaptureMessage(new DOMException('Call capture interrupted', 'AbortError'));
  assert.equal(message, "The microphone didn't start. Try again.");
  assert.doesNotMatch(message, /another app/);
});

test('only a device the phone reports busy is blamed on another app', () => {
  assert.match(callCaptureMessage({ name: 'NotReadableError' }), /Close any other app using it/);
  assert.match(callCaptureMessage({ name: 'TrackStartError' }, { video: true, audio: false }), /^Couldn't start the camera\. Close any other app/);
  assert.equal(callCaptureMessage({ name: 'NotFoundError' }), 'No microphone is available on this phone.');
  assert.equal(callCaptureMessage({ name: 'OverconstrainedError' }, { video: true, audio: false }), 'No camera is available on this phone.');
  assert.equal(callCaptureMessage({ name: 'AbortError' }, { video: true, audio: false }), "The camera didn't start. Try again.");
  assert.equal(callCaptureMessage(new Error('weird')), "The microphone didn't start. Try again.");
  assert.match(callCaptureMessage({ name: 'NotAllowedError' }), /Microphone access is off for Rora/);
});

test('call problems off the call screen show in the island, not a toast; outcomes stay a passing notice', () => {
  const provider = read('src/main/messages/CallProvider.jsx');
  assert.doesNotMatch(provider, /toast\.error\(/, 'no old-style error toast for calls');
  assert.match(provider, /if \(text && CALL_INFO\.has\(text\)\) toast\(/);
  assert.match(provider, /\{offScreenNotice \? <CallNoticeIsland notice=\{offScreenNotice\} \/> : null\}/);
  assert.match(provider, /const callScreenShown = Boolean\(\(sessionId \|\| call\.admissionOpen\) && call\.vcOverlayOpen\);/);
  assert.match(provider, /useMemo\(\(\) => \(offScreenText \?/, 'one notice object per text, so the island timer is not reset by renders');
});

test('Settings action: only on a native phone and only for access that is off', async () => {
  let opened = 0;
  const deps = { native: true, isAccessOff: text => text === 'off', openSettings: () => { opened += 1; } };
  assert.equal(accessSettingsAction('busy', deps), null);
  assert.equal(accessSettingsAction('off', { ...deps, native: false }), null);
  const action = accessSettingsAction('off', deps);
  assert.equal(action.label, 'Settings');
  action.run(); await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(opened, 1);
});

test('island: a tap reaches Try again / Settings (pointer taken only by a real swipe); Settings closes the island', () => {
  const island = read('src/main/messages/vc/components/CallNoticeIsland.jsx');
  const down = island.slice(island.indexOf('const onPointerDown'), island.indexOf('const onPointerMove'));
  assert.doesNotMatch(down, /setPointerCapture/, 'capturing on press sent taps to the island, not the button');
  const move = island.slice(island.indexOf('const onPointerMove'), island.indexOf('const onPointerEnd'));
  assert.match(move, /Math\.abs\(moved\) > TAP_SLOP_PX && !dragged\.current[\s\S]*setPointerCapture/);
  assert.match(island, /if \(shown\.action\.closes\) dismiss\(\);/);
  assert.equal(accessSettingsAction('off', { native: true, isAccessOff: () => true, openSettings() {} }).closes, true);
  assert.match(read('src/main/messages/vc/VcRoomOverlay.jsx'), /label: 'Settings', closes: true/);
  assert.doesNotMatch(read('src/main/messages/vc/VcRoomOverlay.jsx'), /label: 'Try again', closes/);
});

// A16 live trace 9 Nov 2026 23:26Z: both videos played (local 720 wide, remote decoded 180x320 at ~20 fps) inside call
// tiles 0px wide: the <button> grid item was not stretched across its 384px track by Android WebView 157.
test('call tiles are sized explicitly, never left to grid stretching of a button', () => {
  const css = read('src/main/messages/vc/components/callScene.css');
  const rule = /\.call-grid-cell\{([^}]*)\}/.exec(css)?.[1] || '';
  for (const decl of ['width:100%', 'height:100%', 'justify-self:stretch', 'align-self:stretch', 'display:block', 'min-width:0']) assert.ok(rule.includes(decl), decl);
  assert.match(css, /\.call-mini-video\{[^}]*width:144px/, 'the minimized bubble already has a fixed width');
});

// A16 9 Nov 2026: call volume 15/15, media 1/15; WebAudio playback is media on Android, so calls were "very low despite max".
test('Android plays call audio as a voice call (no WebAudio mix); other platforms keep it', () => {
  const hook = read('src/main/messages/vc/hooks/useLiveKitRoom.js');
  assert.match(hook, /webAudioMix: Capacitor\.getPlatform\(\) !== 'android',/);
  assert.match(read('src/main/messages/vc/lib/remoteAudioPlayback.js'), /entry\.el\.muted = Boolean\(room\.options\?\.webAudioMix\) \|\| volume === 0;/, 'without the mix the <audio> element itself plays');
});

// Owner, 10 Nov 2026: a camera flip button in the call's island; pressed, the phone switches to the back camera.
const { sourceFunction } = await import('../../../../../tests/contracts/cpSourceHarness.mjs');
const { takeCallMediaLock } = await import('../lib/callMediaLock.js');
function flipRig({ on = true, fail = null } = {}) {
  const restarts = [], errors = [], facings = [];
  const track = { restartTrack: async options => { if (fail) throw fail; restarts.push(options.facingMode); } };
  const room = { localParticipant: { isCameraEnabled: on, getTrackPublication: source => (source === 'camera' ? { track } : null) } };
  const facingRef = { current: 'user' };
  const flip = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'flipCamera', {
    roomRef: { current: room }, takeCallMediaLock, lifetimeRef: { current: { capture: () => 1, valid: () => true } },
    facingRef, runCallCapture: operation => operation(), Track: { Source: { Camera: 'camera' } },
    cameraCapture: facing => ({ facingMode: facing === 'environment' ? 'environment' : 'user' }),
    setCameraFacing: value => facings.push(value), setLastError: value => errors.push(value),
  });
  return { flip, restarts, errors, facings, facingRef };
}

test('camera flip: front -> back -> front on the live track; camera off does nothing', async () => {
  const rig = flipRig();
  assert.deepEqual(await rig.flip(), { ok: true, value: 'environment' });
  assert.deepEqual(await rig.flip(), { ok: true, value: 'user' });
  assert.deepEqual(rig.restarts, ['environment', 'user']); assert.deepEqual(rig.facings, ['environment', 'user']);
  const off = flipRig({ on: false });
  assert.equal((await off.flip()).reason, 'camera_off'); assert.deepEqual(off.restarts, []);
});

test('camera flip: a failed switch keeps the current camera and says which camera did not start', async () => {
  const rig = flipRig({ fail: new DOMException('busy', 'NotReadableError') });
  const result = await rig.flip();
  assert.equal(result.ok, false); assert.equal(rig.facingRef.current, 'user');
  assert.deepEqual(rig.errors, ["The back camera didn't start. Try again."]);
  const interrupted = flipRig({ fail: new DOMException('Call capture interrupted', 'AbortError') });
  assert.equal((await interrupted.flip()).reason, 'interrupted'); assert.deepEqual(interrupted.errors, []);
});

test('the chosen camera is kept through camera off/on and the background resume; a new call starts on the front', () => {
  const hook = read('src/main/messages/vc/hooks/useLiveKitRoom.js');
  assert.equal((hook.match(/setCameraEnabled\(true, cameraCapture\(facingRef\.current\)\)/g) || []).length, 2, 'connect + background resume');
  assert.match(hook, /setCameraEnabled\(next, next \? cameraCapture\(facingRef\.current\) : undefined\)/);
  assert.match(hook, /facingRef\.current = 'user'; setCameraFacing\('user'\);/);
  const island = read('src/main/messages/vc/components/CallParticipantIsland.jsx');
  assert.match(island, /<SwitchCamera /);
  assert.ok(island.indexOf('call-participant-scroll') < island.indexOf('call-flip-camera'), 'after the avatars: the right end');
  assert.match(island, /\(flip \? 36 : 0\)/);
  assert.match(read('src/main/messages/vc/components/callScene.css'), /\.call-flip-camera\{[^}]*width:32px;height:32px;flex:0 0 32px/);
  assert.match(read('src/main/messages/vc/components/CallScene.jsx'), /people\.some\(person => person\.isLocal && person\.camOn\)/);
});

// iMac #2370: PS-FUNC-IOS-782 (own preview "Video unavailable" after a flip) and PS-UX-IOS-783 (fuzzy video).
test('a restarted camera keeps its tile playing: readiness reads the current stream and rebinds on restarted', () => {
  const media = read('src/main/messages/vc/components/CallPersonMedia.jsx');
  assert.match(media, /const current = track\.mediaStreamTrack;\s*\n\s*setPlaying\(node\.readyState >= 2 && !track\.isMuted && !current\?\.muted && current\?\.readyState !== 'ended'\);/);
  assert.match(media, /track\.on\?\.\('restarted', restarted\)/);
  assert.match(media, /track\.off\?\.\('restarted', restarted\)/);
  assert.match(media, /const streamEnded = \(\) => \{ if \(stream === track\.mediaStreamTrack\) unavailable\(\); \};/, 'an old stream ending after a restart is not the video ending');
});

test('sharp video: every capture asks for 720p and adaptive stream sizes for device pixels', () => {
  const hook = read('src/main/messages/vc/hooks/useLiveKitRoom.js');
  assert.match(hook, /const CAMERA_RESOLUTION = Object\.freeze\(\{ width: 1280, height: 720, frameRate: 30 \}\);/);
  assert.match(hook, /resolution: CAMERA_RESOLUTION \}\);/);
  assert.match(hook, /adaptiveStream: \{ pixelDensity: 'screen' \},/);
});
