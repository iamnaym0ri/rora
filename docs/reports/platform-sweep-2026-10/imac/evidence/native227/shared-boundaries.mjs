// Isolated source fixtures. No device, network, real capture, call or user data.
// Usage: node shared-boundaries.mjs <exact release rora-frontend export>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const release = 'f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9';
const frontend = resolve(process.argv[2]);
const modulePaths = [
  'src/main/messages/vc/lib/callInputGain.js',
  'src/main/messages/vc/lib/callAudioLevels.js',
  'src/main/messages/vc/lib/callDevice.js',
  'src/platform/roraDevice.js',
  'src/platform/lifecycleRecovery.js',
  'src/platform/mediaLifecycle.js',
  'src/platform/callLifetime.js',
];
const hashes = {};
for (const path of modulePaths) {
  const bytes = readFileSync(resolve(frontend, path));
  assert.deepEqual(bytes, execFileSync('git', ['show', `${release}:rora-frontend/${path}`]));
  hashes[path] = createHash('sha256').update(bytes).digest('hex');
}
const load = path => import(pathToFileURL(resolve(frontend, path)));
const { createCallInputGain } = await load(modulePaths[0]);
const { ensureCallPermissions, setCallAudioActive } = await load(modulePaths[2]);
const { createLifecycleRecovery } = await load(modulePaths[4]);
const { setMediaActive, observeMediaActivity, isMediaActive } = await load(modulePaths[5]);
const { createCallLifetime } = await load(modulePaths[6]);
const results = [];

for (const state of ['suspended', 'running']) {
  let originalStops = 0, outputStops = 0, resumeCalls = 0, nodes = 0;
  const original = { kind: 'audio', stop() { originalStops++; } };
  const output = { kind: 'audio', stop() { outputStops++; } };
  const node = () => { nodes++; return { connect() {}, disconnect() {} }; };
  const context = {
    state, currentTime: 0,
    async resume() { resumeCalls++; this.state = 'running'; },
    createMediaStreamSource() { return node(); },
    createGain() { return { ...node(), gain: { value: 0, setTargetAtTime() {} } }; },
    createMediaStreamDestination() { return { ...node(), stream: { getAudioTracks: () => [output] } }; },
  };
  const processor = createCallInputGain(.75, class { constructor(tracks) { this.tracks = tracks; } });
  await processor.init({ track: original, audioContext: context });
  assert.equal(processor.processedTrack, output);
  assert.equal(context.state, state);
  assert.equal(resumeCalls, 0);
  assert.equal(nodes, 3);
  assert.equal(originalStops, 0);
  await processor.destroy();
  assert.equal(outputStops, 1);
  assert.equal(originalStops, 0);
  results.push({ case: `input-gain-${state}`, processedTrackSelected: true,
    resumeCalls, originalPreserved: true,
    disposition: state === 'suspended' ? 'defect-reproduced: processed track selected on non-running context' : 'control-pass' });
}

for (const constraints of [{ audio: true, video: false }, { audio: true, video: true }, { audio: false, video: true }]) {
  let received, stops = 0;
  const tracks = Array.from({ length: Number(constraints.audio) + Number(constraints.video) },
    () => ({ stop() { stops++; } }));
  const result = await ensureCallPermissions({ ...constraints, native: true,
    mediaDevices: { async getUserMedia(value) { received = value; return { getTracks: () => tracks }; } } });
  assert.deepEqual(received, constraints);
  assert.equal(result.ok, true);
  assert.equal(stops, tracks.length);
  results.push({ case: 'preflight-constraints', constraints, stops, disposition: 'control-pass' });
}
const denied = await ensureCallPermissions({ video: true, native: true,
  mediaDevices: { async getUserMedia() { throw Object.assign(new Error('fixture denial'), { name: 'NotAllowedError' }); } } });
assert.equal(denied.ok, false);
assert.match(denied.message, /Settings/);
results.push({ case: 'preflight-denied', disposition: 'control-pass' });

const refusedRoute = await setCallAudioActive(true, { platform: 'ios', device: {
  async setCallAudio() { throw Object.assign(new Error('fixture inactive'), { code: 'CALL_AUDIO_UNAVAILABLE' }); },
} });
assert.deepEqual(refusedRoute, { active: false });
const accessoryRoute = await setCallAudioActive(true, { platform: 'ios', device: {
  async setCallAudio() { return { route: 'system' }; },
} });
assert.deepEqual(accessoryRoute, { route: 'system' });
results.push({ case: 'native-activation-refusal-vs-accessory', refusal: refusedRoute,
  accessory: accessoryRoute, disposition: 'control-pass: existing shared failure contract' });

// Compose the real recovery/media/lifetime primitives in the same wiring as
// NativePlatformBridge and useLiveKitRoom. This is NOT a mounted React/UI test.
let disconnects = 0, trackStops = 0;
const lifetime = createCallLifetime();
const room = { localParticipant: { trackPublications: new Map() }, disconnect() { disconnects++; } };
setMediaActive(true);
const stop = observeMediaActivity(active => { if (!active) lifetime.release(); });
const ticket = lifetime.adopt(room);
const recovery = createLifecycleRecovery({
  boundary: { capture: () => 1, current: value => value === 1 },
  refresh: async () => ({ id: 'fixture' }), reconcilePush: async () => {}, replay: async () => {},
  resumeRealtime() {}, suspendRealtime() {}, setMediaActive,
});
assert.equal(lifetime.valid(room, ticket), true);
assert.equal(await recovery.setActive(false), 'suspended');
assert.equal(isMediaActive(), false);
assert.equal(disconnects, 1);
assert.equal(await recovery.setActive(true), 'ready');
assert.equal(isMediaActive(), true);
assert.equal(lifetime.valid(room, ticket, { track: { stop() { trackStops++; } } }), false);
assert.equal(trackStops, 1);
results.push({ case: 'inactive-then-active-during-permission', callGenerationLost: true,
  lateTrackStopped: true, disposition: 'boundary-reproduced: foreground-inactive and background are not distinguished' });
stop(); recovery.dispose(); setMediaActive(true);

process.stdout.write(JSON.stringify({ release, proof: 'C/isolated JS fixtures; mocked media; not physical or audible evidence',
  sourceHashes: hashes, cases: results.length, results }, null, 2) + '\n');
