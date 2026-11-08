import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';
import { DEFAULT_CALL_VOLUME, clampCallVolume } from '../lib/callAudioLevels.js';
import { createCallInputGain } from '../lib/callInputGain.js';

function fixture() {
  const effects = [], listeners = new Map(), processors = [];
  let attached = null, installs = 0, stops = 0;
  const track = {
    getProcessor: () => attached,
    async setProcessor(p) { installs++; attached = p; },
    async stopProcessor() { stops++; await attached.destroy(); attached = null; },
  };
  const room = { localParticipant: { getTrackPublication: () => ({ track }) },
    on: (event, callback) => listeners.set(event, callback), off: event => listeners.delete(event) };
  const hook = sourceFunction('main/messages/vc/hooks/useCallInputGain.js', 'useCallInputGain', {
    useRef: value => ({ current: value }), useState: value => [value, () => {}],
    useEffect: effect => effects.push(effect), DEFAULT_CALL_VOLUME, clampCallVolume,
    RoomEvent: { LocalTrackPublished: 'publish', Reconnected: 'reconnect' }, Track: { Source: { Microphone: 'mic' } },
    createCallInputGain: level => { const p = { level, set(value) { this.level=value; }, async destroy() { this.destroyed=true; } }; processors.push(p); return p; },
  });
  const control = hook(room), cleanup = effects[0]();
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return { control, cleanup, settle, processors, listeners, installs: () => installs, stops: () => stops };
}

test('joining at unity keeps the SDK microphone; publish/reconnect do not attach a WebAudio processor', async () => {
  const f=fixture(); await f.settle();
  assert.equal(f.control.level,1); assert.equal(f.installs(),0);
  f.listeners.get('publish')(); f.listeners.get('reconnect')(); await f.settle();
  assert.equal(f.installs(),0); f.cleanup(); await f.settle(); assert.equal(f.stops(),0);
});
test('explicit input reduction/zero installs processing; unity restores raw mic and cleanup releases only owned processing', async () => {
  const f=fixture(); f.control.set(.4); await f.settle();
  assert.equal(f.installs(),1); assert.equal(f.processors[0].level,.4);
  f.control.set(0); await f.settle(); assert.equal(f.processors[0].level,0); assert.equal(f.installs(),1);
  f.control.set(1); await f.settle(); assert.equal(f.stops(),1); assert.equal(f.processors[0].destroyed,true);
  f.control.set(.8); await f.settle(); assert.equal(f.installs(),2);
  f.cleanup(); await f.settle(); assert.equal(f.stops(),2); assert.equal(f.listeners.size,0);
  f.control.set(.2); await f.settle(); assert.equal(f.installs(),2);
});
test('suspended SDK audio context must resume before input graph can replace the published microphone', async () => {
  for (const resumes of [true,false]) {
    let nodes=0, attempts=0;
    const context={state:'suspended', async resume() { attempts++; if(resumes) this.state='running'; },
      createMediaStreamSource() { nodes++; return {connect(){},disconnect(){}}; },
      createGain: () => ({gain:{value:0},connect(){},disconnect(){}}),
      createMediaStreamDestination: () => ({stream:{getAudioTracks:()=>[{stop(){}}]},disconnect(){}}),
    };
    const processor=createCallInputGain(.5,class {});
    const pending=processor.init({audioContext:context,track:{kind:'audio'}});
    if(resumes) { await pending; assert.ok(processor.processedTrack); assert.equal(nodes,1); }
    else { await assert.rejects(pending,/unavailable/); assert.equal(nodes,0); assert.equal(processor.processedTrack,undefined); }
    assert.equal(attempts,1); await processor.destroy();
  }
});
