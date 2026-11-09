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
