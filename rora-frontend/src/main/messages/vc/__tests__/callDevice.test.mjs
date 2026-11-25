import test from 'node:test';
import assert from 'node:assert/strict';
import { callCaptureMessage, configureCallAudio, ensureCallPermissions, holdCallAudioSession, runCallCapture, setCallAudioActive, setIncomingRing } from '../lib/callDevice.js';
import { callPermissionActivity } from '../../../../platform/callPermissionActivity.js';
import { createIncomingRing } from '../lib/incomingRing.js';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';
import { takeCallMediaLock } from '../lib/callMediaLock.js';

test('native preflight asks for the microphone only, never opens the camera, and releases every temporary track', async () => {
  const calls = [], stopped = [];
  const mediaDevices = { getUserMedia: async args => { calls.push(args); return { getTracks: () => [1, 2].map(id => ({ stop: () => stopped.push(id) })) }; } };
  assert.deepEqual(await ensureCallPermissions({ native: true, mediaDevices }), { ok: true });
  assert.deepEqual(await ensureCallPermissions({ native: true, video: true, mediaDevices }), { ok: true });
  assert.deepEqual(await ensureCallPermissions({ native: true, video: true, audio: false, mediaDevices }), { ok: true });
  // A16, 9 Nov 2026: a preflight camera stopped and reopened at once left
  // LiveKit's camera track without frames (blank video).
  assert.deepEqual(calls, [{ audio: true, video: false }, { audio: true, video: false }]);
  assert.deepEqual(stopped, [1, 2, 1, 2]);
});
test('denied, missing and busy capture fail closed with plain copy, never raw provider text', async () => {
  for (const name of ['NotAllowedError', 'NotReadableError', 'SecurityError']) {
    const result = await ensureCallPermissions({ native: true, mediaDevices: { getUserMedia: async () => { throw Object.assign(Error('private detail'), { name }); } } });
    assert.equal(result.ok, false); assert.doesNotMatch(result.message, /private detail/); assert.match(result.message, /[Mm]icrophone/);
  }
  assert.equal((await ensureCallPermissions({ native: true, mediaDevices: null })).ok, false);
  assert.match(callCaptureMessage({ name: 'NotAllowedError' }, { video: true }), /Camera or microphone/);
  assert.match(callCaptureMessage({ name: 'NotAllowedError' }, { video: true, audio: false }), /Camera access/);
  assert.deepEqual(await ensureCallPermissions({ native: false, mediaDevices: null }), { ok: true });
});
test('Android and iOS get identical ring/audio signatures; web and older shells are no-ops', async () => {
  for (const platform of ['android', 'ios']) {
    const calls = [], device = { setCallAudio: async args => { calls.push(['audio', args]); return { route: 'speaker' }; }, setIncomingRing: async args => { calls.push(['ring', args]); } };
    await setCallAudioActive(true, { platform, device }); await setCallAudioActive(false, { platform, device });
    await setIncomingRing(true, { platform, device, maxMs: 60000 }); await setIncomingRing(false, { platform, device });
    assert.deepEqual(calls, [['audio', { active: true }], ['audio', { active: false }], ['ring', { active: true, maxMs: 35000 }], ['ring', { active: false, maxMs: 35000 }]]);
  }
  assert.equal(await setIncomingRing(true, { platform: 'web', device: { setIncomingRing() { throw Error('must not call'); } } }), null);
  assert.equal(await setCallAudioActive(true, { platform: 'ios', device: {} }), null);
  assert.equal(await setCallAudioActive(true, { platform: 'ios', device: { setCallAudio() { throw { code: 'UNIMPLEMENTED' }; } } }), null);
  assert.deepEqual(await setCallAudioActive(true, { platform: 'android', device: { setCallAudio() { throw Error('unavailable'); } } }), { active: false });
});
test('iOS holds a play-and-record audio session for the call so WebKit keeps the remote voices playing in the background', async () => {
  // A6, 24 Nov 2026: in the background the microphone kept sending but the remote voices (LiveKit webAudioMix
  // AudioContext) went silent. WebKit only lets that context run in the background for playback/play-and-record.
  const order = [], session = { type: 'auto' };
  const device = { setCallAudio: async args => { order.push(['native', args.active, session.type]); return { route: 'speaker' }; } };
  await configureCallAudio('before', { platform: 'ios', device, session });
  assert.equal(session.type, 'play-and-record');
  await setCallAudioActive(false, { platform: 'ios', device, session });
  assert.equal(session.type, 'auto');
  // Set before native activation and before capture (configureCallAudio('before') runs ahead of the microphone).
  assert.deepEqual(order, [['native', true, 'play-and-record'], ['native', false, 'auto']]);
  // Android plays plain <audio> (no webAudioMix) and the web is untouched; older WebKit without the API is a no-op.
  for (const platform of ['android', 'web']) {
    const other = { type: 'auto' };
    await setCallAudioActive(true, { platform, device: {}, session: other }); assert.equal(other.type, 'auto');
  }
  assert.equal(holdCallAudioSession(true, { platform: 'ios', session: undefined }), false);
  assert.equal(holdCallAudioSession(true, { platform: 'ios', session: { get type() { return 'auto'; }, set type(_) { throw Error('refused'); } } }), false);
  // A refused admission (no permission activity) never takes the session.
  const refused = { type: 'auto' };
  callPermissionActivity.background();
  try { assert.deepEqual(await setCallAudioActive(true, { platform: 'ios', device, session: refused }), { active: false }); }
  finally { callPermissionActivity.setActive(true, 'ios'); }
  assert.equal(refused.type, 'auto');
});
test('ring is bounded once per session; poll gaps, background and resume never restart it', () => {
  const calls = [], ring = createIncomingRing({ ring: (...args) => calls.push(args), now: () => 1000 });
  const a = { sessionId: 'a', foreground: true, ringUntil: 90000 };
  ring.update(a); ring.update(a); ring.update({ ...a, sessionId: null }); ring.update(a);
  assert.deepEqual(calls, [[true, { maxMs: 35000 }], [false]]);
  ring.update({ ...a, sessionId: 'b', ringUntil: 5000 }); ring.update({ ...a, foreground: false }); ring.update({ ...a, sessionId: 'b' });
  assert.deepEqual(calls.slice(2), [[true, { maxMs: 4000 }], [false]]);
  ring.update({ ...a, sessionId: 'expired', ringUntil: 999 }); assert.equal(calls.length, 4);
  ring.reset(); ring.update(a); ring.stop(); assert.equal(calls.length, 6);
});

test('turning the camera on is its own permission request; a capture finished after the call is released', async () => {
  let current = true, preflights = 0, stopped = 0;
  const track = { stop: () => { stopped++; } };
  const room = { localParticipant: { isCameraEnabled: false, trackPublications: new Map(),
    setCameraEnabled: async () => { current = false; return { track, isMuted: false }; } } };
  const toggle = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'toggleCamera', {
    roomRef: { current: room }, takeCallMediaLock, mediaIntentRef: { current: {} },
    lifetimeRef: { current: { capture: () => 1, valid: (_room, _ticket, publication) => { if (!current) publication?.track?.stop(); return current; } } },
    ensureCallPermissions: () => { preflights++; return { ok: true }; }, runCallCapture: operation => operation(),
    setLastError() {}, setMediaState() {}, refreshParticipants() {}, callCaptureMessage,
    cameraCapture: facing => ({ facingMode: facing }), facingRef: { current: 'user' },
  });
  assert.equal((await toggle()).reason, 'interrupted');
  assert.equal(preflights, 0, 'no camera preflight');
  assert.equal(stopped, 1, 'the late camera track is stopped');
  assert.equal(typeof takeCallMediaLock(room), 'function', 'camera operation released its lock');
});

test('754: actual unmute callback maps denied/restricted provider errors to plain copy', async () => {
  for (const name of ['NotAllowedError', 'SecurityError', 'NotReadableError']) {
    let message;
    const room = { localParticipant: { isMicrophoneEnabled: false, setMicrophoneEnabled: async () => { throw Object.assign(Error('private provider detail'), { name }); } } };
    const toggle = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'toggleMic', {
      roomRef: { current: room }, lifetimeRef: { current: { capture: () => 1, valid: () => true } }, takeCallMediaLock,
      ensureCallPermissions: async () => ({ ok: true }), setLastError: value => { message = value; },
      runCallCapture, mediaIntentRef: { current: {} },
      setMediaState() {}, refreshParticipants() {}, callCaptureMessage,
    });
    assert.equal((await toggle()).ok, false);
    assert.equal(message, callCaptureMessage({ name }));
    assert.doesNotMatch(message, /private provider detail/);
  }
});

test('755: actual teardown releases native audio even without a connected room', () => {
  const events = [], roomRef = { current: {} }, connectArgsRef = { current: {} };
  const disconnect = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'disconnectRoom', {
    roomRef, connectArgsRef, unbindRef: { current: () => events.push('unbind') },
    backgroundCameraRef: { current: { forget: () => events.push('forget') } },
    lifetimeRef: { current: { release: () => events.push('release') } },
    setCallAudioActive: active => events.push(active), setRoomInstance() {}, setParticipants() {},
    setChatMessages() {}, setCanChat() {}, setMediaState() {}, setRoomStatus() {},
    facingRef: { current: 'environment' }, setCameraFacing() {},
  });
  disconnect(); disconnect();
  assert.equal(roomRef.current, null); assert.equal(connectArgsRef.current, null);
  assert.deepEqual(events, ['unbind', 'forget', 'release', false, 'forget', 'release', false]);
});

test('754: initial SDK microphone denial uses the same plain message', async () => {
  let message;
  const connect = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'connectRoom', {
    isMediaActive: () => true, roomRef: { current: null }, connectArgsRef: { current: null }, unbindRef: { current: null },
    mediaIntentRef: { current: {} }, runCallCapture, configureCallAudio,
    Room: class { async connect() {} localParticipant = { setMicrophoneEnabled: async () => { throw new DOMException('private initial detail', 'NotAllowedError'); } }; },
    lifetimeRef: { current: { adopt: () => 1, valid: () => true } }, bindRoomEvents() {},
    setRoomInstance() {}, setCanChat() {}, setMediaState() {}, setRoomStatus() {}, refreshParticipants() {}, disconnectRoom() {},
    setLastError: value => { message = value; }, callCaptureMessage, setCallAudioActive: async () => null,
  });
  assert.equal((await connect({ wsUrl: 'fixture', token: 'fixture' })).ok, true);
  assert.equal(message, callCaptureMessage({ name: 'NotAllowedError' }));
  assert.doesNotMatch(message, /private initial detail/);
});

test('iOS audio category precedes capture; Android route follows it; no duplicate category reset', async () => {
  for (const platform of ['ios', 'android']) {
    const order = [], device = { setCallAudio: async () => { order.push('native'); } };
    await configureCallAudio('before', { platform, device }); order.push('capture');
    await configureCallAudio('after', { platform, device });
    assert.deepEqual(order, platform === 'ios' ? ['native', 'capture'] : ['capture', 'native']);
  }
});

test('cancelling SDK capture cannot continue to camera or report a connected silent room', async () => {
  let disconnected = 0, cameras = 0, connected = 0;
  const connect = sourceFunction('main/messages/vc/hooks/useLiveKitRoom.js', 'connectRoom', {
    isMediaActive: () => true, roomRef: { current: null }, connectArgsRef: { current: null }, unbindRef: { current: null },
    mediaIntentRef: { current: {} }, configureCallAudio: async () => null,
    runCallCapture: async () => { throw new DOMException('fixture cancelled', 'AbortError'); },
    Room: class { async connect() {} localParticipant = { setCameraEnabled: async () => { cameras++; } }; },
    lifetimeRef: { current: { adopt: () => 1, valid: () => true } }, bindRoomEvents() {},
    setRoomInstance() {}, setCanChat() {}, setMediaState() {}, refreshParticipants() {}, setLastError() {},
    setRoomStatus: status => { if (status === 'connected') connected++; }, disconnectRoom: () => disconnected++, callCaptureMessage,
  });
  assert.deepEqual(await connect({ wsUrl: 'fixture', token: 'fixture', camEnabled: true }), { ok: false, reason: 'interrupted' });
  assert.equal(disconnected, 1); assert.equal(cameras, 0); assert.equal(connected, 0);
});
