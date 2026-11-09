import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RoomEvent } from 'livekit-client';
import { CALL_STATE_TOPIC, encodeCallState, readCallState } from '../lib/callState.js';
import { takeCallMediaLock } from '../lib/callMediaLock.js';

// Executes the actual hook with deterministic React lifecycle and provider fixture.
function mount(room) {
  const slots = [], effects = []; let cursor = 0;
  const useRef = value => slots[cursor++] ||= { current: value };
  const useState = value => { const i = cursor++; if (!(i in slots)) slots[i] = value; return [slots[i], next => { slots[i] = next; }]; };
  const useCallback = cb => cb;
  const useEffect = (cb, deps) => { const i = cursor++; if (!slots[i] || deps.some((d,n) => d !== slots[i].deps[n])) { slots[i]?.clean?.(); slots[i] = {deps}; effects.push(() => { slots[i].clean=cb(); }); } };
  const code = readFileSync(new URL('../hooks/useCallDeafen.js', import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export default function','function');
  const hook = new Function('useRef','useState','useCallback','useEffect','RoomEvent','CALL_STATE_TOPIC','encodeCallState','readCallState','takeCallMediaLock',`${code};return useCallDeafen`)(useRef,useState,useCallback,useEffect,RoomEvent,CALL_STATE_TOPIC,encodeCallState,readCallState,takeCallMediaLock);
  const render = () => { cursor=0; const result=hook(room); while(effects.length) effects.shift()(); return result; };
  render(); return {read:render,unmount:()=>slots.forEach(s=>s?.clean?.())};
}
function provider() {
  const listeners=new Map(),packets=[],mic=[];
  const room={state:'connected',remoteParticipants:new Map(),on:(e,fn)=>{if(!listeners.has(e))listeners.set(e,new Set());listeners.get(e).add(fn);},off:(e,fn)=>listeners.get(e)?.delete(fn),emit:(e,...args)=>listeners.get(e)?.forEach(fn=>fn(...args)),localParticipant:{sid:'local',isMicrophoneEnabled:true,publishData:async(payload,options)=>packets.push({packet:JSON.parse(new TextDecoder().decode(payload)),options}),setMicrophoneEnabled:async value=>{mic.push(value);room.localParticipant.isMicrophoneEnabled=value;}}};
  return {room,packets,mic,listeners};
}
test('deafen confirms microphone disabled before publishing; undeafen stays muted',async()=>{
  const p=provider(),h=mount(p.room);await h.read().toggle();
  assert.equal(h.read().deafened,true);assert.deepEqual(p.mic,[false]);
  assert.equal(p.packets.at(-1).packet.deafened,true);assert.deepEqual(p.packets.at(-1).options,{reliable:true,topic:CALL_STATE_TOPIC});
  await h.read().toggle();assert.equal(h.read().deafened,false);assert.deepEqual(p.mic,[false]);h.unmount();
  assert.ok([...p.listeners.values()].every(set=>set.size===0));
});
test('provider refusal never declares deafen success',async()=>{
  const p=provider();p.room.localParticipant.setMicrophoneEnabled=async()=>{throw Error('denied')};
  const h=mount(p.room);await h.read().toggle();assert.equal(h.read().deafened,false);assert.match(h.read().error,/Could not/);assert.equal(p.packets.length,1);h.unmount();
});
test('late mute after departure cannot publish or update a new lifetime',async()=>{
  const p=provider();let finish;p.room.localParticipant.setMicrophoneEnabled=()=>new Promise(r=>{finish=r;});
  const h=mount(p.room),pending=h.read().toggle();h.unmount();finish();await pending;assert.equal(p.packets.length,1);
});
test('overlapping mic operation refuses deafen and releases ownership for retry',async()=>{
  const p=provider(),h=mount(p.room),release=takeCallMediaLock(p.room);await h.read().toggle();
  assert.equal(h.read().deafened,false);assert.equal(p.mic.length,0);release();await h.read().toggle();assert.equal(h.read().deafened,true);h.unmount();
});
test('peer reconnect reconciles state; disconnected/replaced SID loses its old self-report',async()=>{
  const p=provider(),peer={identity:'user:28',sid:'peer-1'};p.room.remoteParticipants.set(peer.identity,peer);const h=mount(p.room);
  p.room.emit(RoomEvent.DataReceived,encodeCallState(3,true),peer,0,CALL_STATE_TOPIC);
  p.room.emit(RoomEvent.DataReceived,encodeCallState(2,false),peer,0,CALL_STATE_TOPIC);
  assert.equal(h.read().peers.get(peer.sid).deafened,true);
  p.room.remoteParticipants.set(peer.identity,{...peer,sid:'peer-2'});p.room.emit(RoomEvent.Reconnected);
  assert.equal(h.read().peers.size,0);assert.equal(p.packets.length,2);h.unmount();
});
// Owner, 9 Nov 2026: no "controlled locally ... could not be shared" banner.
test('data publish failure retains effective local deafen without a banner',async()=>{
  const p=provider(),h=mount(p.room);p.room.localParticipant.publishData=async()=>{throw Error('offline')};
  await h.read().toggle();assert.equal(h.read().deafened,true);assert.equal(h.read().error,'');h.unmount();
});
