import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedCallTitle, CALL_TITLE_TOPIC } from '../lib/sharedCallTitle.js';
import { createCallInputGain } from '../lib/callInputGain.js';
const bytes = data => new TextEncoder().encode(JSON.stringify(data));
function peer(sid) { const sends = [], changes = [], person = { sid, identity: `user:${sid}` };
  const room = { state: 'connected', remoteParticipants: new Map(), localParticipant: { ...person,
    publishData: async (payload, options) => sends.push({ payload, options }) } };
  return { room, person, sends, changes, title: createSharedCallTitle({ room, initial: 'Rora call', changed: value => changes.push(value) }) };
}
test('shared title edits, reliable peer hydration, stale/wrong sender rejection', async () => {
  const a = peer('1'), b = peer('2'); a.room.remoteParticipants.set(b.person.identity, b.person); b.room.remoteParticipants.set(a.person.identity, a.person);
  await a.title.rename('Our call'); const packet = a.sends.at(-1);
  assert.equal(packet.options.reliable, true); b.title.receive(packet.payload, a.person, 0, CALL_TITLE_TOPIC); assert.equal(b.title.get(), 'Our call');
  await b.title.sync(); a.title.receive(b.sends.at(-1).payload, b.person, 0, CALL_TITLE_TOPIC);
  assert.deepEqual(a.sends.at(-1).options.destinationIdentities, [b.person.identity]);
  b.title.receive(bytes({ type: 'title', value: { title: 'Spoof', clock: 20, author: 'unknown' } }), a.person, 0, CALL_TITLE_TOPIC);
  b.title.receive(packet.payload, { ...a.person }, 0, CALL_TITLE_TOPIC); assert.equal(b.title.get(), 'Our call');
  b.title.dispose(); await a.title.rename('Changed'); b.title.receive(a.sends.at(-1).payload, a.person, 0, CALL_TITLE_TOPIC); assert.equal(b.title.get(), 'Our call');
});
test('concurrent edits converge by version then provider SID; invalid and oversized packets do nothing', async () => {
  const a = peer('1'), b = peer('2'); a.room.remoteParticipants.set(b.person.identity, b.person); b.room.remoteParticipants.set(a.person.identity, a.person);
  await Promise.all([a.title.rename('First'), b.title.rename('Second')]);
  a.title.receive(b.sends[0].payload, b.person, 0, CALL_TITLE_TOPIC); b.title.receive(a.sends[0].payload, a.person, 0, CALL_TITLE_TOPIC);
  assert.equal(a.title.get(), 'Second'); assert.equal(b.title.get(), 'Second');
  for (const title of ['', 'x'.repeat(21), 'bad\nname']) await assert.rejects(a.title.rename(title));
  a.title.receive(new Uint8Array(513), b.person, 0, CALL_TITLE_TOPIC); assert.equal(a.title.get(), 'Second');
});
test('input gain processes existing audio, smooths gain, restarts and cleans only owned nodes', async () => {
  const nodes = [], sourceTrack = { kind: 'audio', stop() { throw Error('must not stop captured source'); } };
  const node = () => { const value = { disconnects: 0, connect() {}, disconnect() { this.disconnects++; } }; nodes.push(value); return value; };
  const context = { currentTime: 7, createMediaStreamSource: () => node(), createGain: () => ({ ...node(), gain: { value: 1, setTargetAtTime(value, time, tau) { this.value = value; assert.equal(time, 7); assert.equal(tau, .025); } } }),
    createMediaStreamDestination: () => ({ ...node(), stream: { getAudioTracks: () => [{ stop() { this.stopped = true; } }] } }), close() { throw Error('must not close SDK context'); } };
  const processor = createCallInputGain(.75, class { constructor(tracks) { assert.equal(tracks[0], sourceTrack); } });
  await processor.init({ track: sourceTrack, audioContext: context }); const first = processor.processedTrack;
  processor.set(.25); await processor.restart({ track: sourceTrack, audioContext: context }); assert.equal(first.stopped, true);
  const second = processor.processedTrack; await processor.destroy(); assert.equal(second.stopped, true); assert.equal(processor.processedTrack, undefined);
});
