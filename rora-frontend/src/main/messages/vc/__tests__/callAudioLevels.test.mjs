import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomEvent } from 'livekit-client';
import { createRemoteAudioPlayback } from '../lib/remoteAudioPlayback.js';
import { remoteCallVolume, clampCallVolume } from '../lib/callAudioLevels.js';
import { unansweredCallPhase } from '../lib/callRinging.js';
import { formatCallDuration } from '../lib/callDuration.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} differs from ${expected}`);
function fixture(webAudioMix = true) {
  const listeners = new Map(), elements = [], tracks = [], errors = [];
  const room = { options: { webAudioMix }, remoteParticipants: new Map(),
    on(e, fn) { if (!listeners.has(e)) listeners.set(e, new Set()); listeners.get(e).add(fn); },
    off(e, fn) { listeners.get(e)?.delete(fn); }, emit(e, ...args) { listeners.get(e)?.forEach(fn => fn(...args)); } };
  const add = (identity, sid = identity) => {
    const track = { sid, kind: 'audio', volumes: [], detachCount: 0, attach(el) { this.el = el; },
      setVolume(value) { this.volumes.push(value); if (!webAudioMix) this.el.volume = value; }, detach() { this.detachCount++; } };
    const publication = { track, isSubscribed: true }, person = { identity, sid: `person-${sid}`, audioTrackPublications: new Map([[sid, publication]]) };
    room.remoteParticipants.set(identity, person); tracks.push(track); return { person, track, publication };
  };
  const start = (settings, callbacks = {}) => createRemoteAudioPlayback({ room, settings,
    container: { appendChild(el) { elements.push(el); } }, onError: () => errors.push('error'), ...callbacks,
    createElement: () => ({ muted: false, volume: 1, play: () => Promise.resolve(), pause() { this.paused = true; }, remove() { this.removed = true; } }) });
  return { room, add, start, elements, tracks, errors, listeners };
}
test('participant volume changes only their playback; master scales every participant', () => {
  const f = fixture(), a = f.add('user:a'), b = f.add('user:b'), player = f.start({});
  near(a.track.volumes.at(-1), .5625); near(b.track.volumes.at(-1), .5625);
  player.update({ output: .75, people: new Map([['user:a', .4]]) });
  near(a.track.volumes.at(-1), .3); near(b.track.volumes.at(-1), .5625);
  player.update({ output: .5, people: new Map([['user:a', .4]]) });
  near(a.track.volumes.at(-1), .2); near(b.track.volumes.at(-1), .375);
  assert.equal(a.track.detachCount, 0); player.dispose();
});
for (const mix of [false, true]) test(`mute/deafen silence both playback paths; SDK WebAudio muting is preserved (${mix})`, () => {
  const f = fixture(mix), a = f.add('a'), b = f.add('b'), player = f.start({});
  player.update({ output: .8, people: new Map([['a', .5]]), muted: new Set(['a']) });
  assert.equal(a.track.volumes.at(-1), 0); near(b.track.volumes.at(-1), .6);
  assert.equal(a.track.el.muted, true); assert.equal(b.track.el.muted, mix);
  player.update({ output: .8, people: new Map([['a', .5]]), deafened: true });
  assert.equal(a.track.volumes.at(-1), 0); assert.equal(b.track.volumes.at(-1), 0);
  player.update({ output: .8, people: new Map([['a', .5]]) });
  near(a.track.volumes.at(-1), .4); near(b.track.volumes.at(-1), .6);
  assert.equal(a.track.el.muted, mix); player.dispose();
});
test('new subscription and reconnected identity inherit gain; local/unknown owners are ignored', () => {
  const f = fixture(), player = f.start({ output: .5, people: new Map([['a', .2]]) }), a = f.add('a');
  f.room.emit(RoomEvent.TrackSubscribed, a.track, a.publication, a.person);
  near(a.track.volumes.at(-1), .1);
  f.room.emit(RoomEvent.TrackSubscribed, a.track, a.publication, a.person); assert.equal(f.elements.length, 1);
  const replacement = f.add('a', 'new-track'); f.room.emit(RoomEvent.Reconnected);
  near(replacement.track.volumes.at(-1), .1); assert.equal(a.track.detachCount, 1);
  f.room.emit(RoomEvent.TrackSubscribed, { sid: 'unknown', kind: 'audio' }, {}, { identity: 'x' });
  const local = f.add('local'); local.person.isLocal = true;
  f.room.emit(RoomEvent.TrackSubscribed, local.track, local.publication, local.person);
  assert.equal(f.elements.length, 2); player.dispose();
});
test('departure disposes playback; late play rejection after cleanup cannot affect new UI', async () => {
  const f = fixture(), a = f.add('a'); let reject, blocked = 0;
  const player = createRemoteAudioPlayback({ room: f.room, container: { appendChild() {} }, onAutoplayBlocked: () => blocked++,
    createElement: () => ({ play: () => new Promise((_r, j) => { reject = j; }), pause() {}, remove() {} }) });
  player.dispose(); reject(Error('late')); await Promise.resolve(); await Promise.resolve();
  assert.equal(blocked, 0); assert.equal(a.track.detachCount, 1);
  assert.ok([...f.listeners.values()].every(set => set.size === 0));
});
test('failed gain update detaches audio rather than leaving it loud', () => {
  const f = fixture(), a = f.add('a'), player = f.start({});
  a.track.setVolume = () => { throw Error('provider failure'); }; player.update({ output: 0 });
  assert.equal(a.track.detachCount, 1); assert.equal(f.errors.length, 1); assert.equal(a.track.el.removed, true); player.dispose();
});

test('a suspended WebAudio context stays blocked despite HTML play success and recovers on provider status', async () => {
  const f = fixture(); f.add('a'); f.room.canPlaybackAudio = false;
  const states = [];
  const player = f.start({}, { onAutoplayBlocked: () => states.push(false), onAutoplayOk: () => states.push(true) });
  await Promise.resolve(); await Promise.resolve();
  assert.ok(states.length > 0); assert.ok(states.every(value => value === false));
  f.room.canPlaybackAudio = true; f.room.emit(RoomEvent.AudioPlaybackStatusChanged, true);
  assert.equal(states.at(-1), true); player.dispose();
  const count = states.length; f.room.emit(RoomEvent.AudioPlaybackStatusChanged, false);
  assert.equal(states.length, count);
});
test('values clamp and zero does not become a default', () => {
  assert.equal(clampCallVolume(-5), 0); assert.equal(clampCallVolume(100), 1); assert.equal(clampCallVolume(NaN), .75);
  assert.equal(remoteCallVolume({ output: 0 }, 'a'), 0);
  assert.equal(remoteCallVolume({ output: 1, people: new Map([['__proto__', 0]]) }, '__proto__'), 0);
});
for (const [age, expected] of [[0,'ringing'],[29999,'ringing'],[30000,'waiting'],[89999,'waiting'],[90000,'expired']]) {
  test(`unanswered phase at ${age}ms is ${expected}`, () => assert.equal(unansweredCallPhase({ startedAt: 1000, now: 1000 + age }), expected));
}
test('answered call cannot expire by occupancy; ended/unknown clocks and long duration are explicit', () => {
  assert.equal(unansweredCallPhase({ startedAt: 0, now: 300000, answered: true }), 'active');
  assert.equal(unansweredCallPhase({ startedAt: 0, now: 300000, ended: true }), 'ended');
  assert.equal(unansweredCallPhase({ now: 300000 }), 'unknown');
  assert.equal(formatCallDuration(90000), '1m 30s'); assert.equal(formatCallDuration(92433000), '25hr 40m 33s');
});
