import test from 'node:test';
import assert from 'node:assert/strict';
import { wellLayout, springStep, cornerTarget, callView, settleSlots } from '../lib/callMotion.js';
import { CALL_STATE_TOPIC, readCallState, encodeCallState } from '../lib/callState.js';

for (const count of [1, 2, 3, 4, 5, 8, 16, 32]) test(`${count} callers fit a centred nonoverlapping well`, () => {
  const rows = wellLayout(count, 360, 500);
  assert.ok(Math.abs(rows.reduce((n, p) => n + p.x, 0) / count - 180) < .001);
  for (const p of rows) { assert.ok(p.x >= p.diameter / 2 && p.x + p.diameter / 2 <= 360); assert.ok(p.y >= p.diameter / 2 && p.y + p.diameter / 2 <= 500); }
  if (count === 2) assert.ok(Math.abs(Math.abs(rows[0].x - rows[1].x) - rows[0].diameter) < .001);
});
test('dragged body displaces its neighbour, then both spring home', () => {
  const targets = wellLayout(2, 360, 500);
  let bodies = targets.map(t => ({ ...t, vx: 0, vy: 0 })); bodies[0].x = bodies[1].x;
  bodies = springStep(bodies, targets, 1 / 60, { dragged: 0 });
  assert.ok(Math.abs(bodies[1].x - bodies[0].x) >= targets[0].diameter - .01);
  for (let i = 0; i < 500; i++) bodies = springStep(bodies, targets, 1 / 60);
  for (let i = 0; i < 2; i++) assert.ok(Math.hypot(bodies[i].x - targets[i].x, bodies[i].y - targets[i].y) < .1);
});
test('reduced motion returns immediately; long frames stay finite', () => {
  const targets = wellLayout(4, 360, 500), bodies = targets.map(t => ({ ...t, x: 10, y: 10, vx: 5000, vy: -1000 }));
  assert.deepEqual(springStep(bodies, targets, 1, { reduced: true }), targets.map(t => ({ ...t, vx: 0, vy: 0 })));
  assert.ok(springStep(bodies, targets, 500).every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
});
for (const [x,y] of [[0,0],[360,0],[0,500],[360,500]]) test(`corner snaps ${x},${y}`, () => {
  const p = cornerTarget(x,y,360,500,96); assert.equal(p.x,x ? 292 : 68); assert.equal(p.y,y ? 432 : 68);
});
test('one camera becomes the background regardless of who is local; two callers split; groups grid', () => {
  const people = [{ sid:'a', camOn:false, isLocal:true },{sid:'b',camOn:true}];
  assert.equal(callView(people).background.sid,'b');
  people[0].camOn=true;
  assert.equal(callView(people,{split:true}).mode,'split');
  assert.equal(callView([...people,{sid:'c'}]).mode,'grid');
  assert.equal(callView(people,{voice:true}).mode,'voice');
  assert.equal(callView([...people,{sid:'c'}],{promoted:'c'}).background.sid,'c');
});
const sender={sid:'provider-sid',identity:'user:28'}, room={remoteParticipants:new Map()};room.remoteParticipants.set(sender.identity,sender);
test('deafen accepts only current provider sender, topic and increasing sequence', () => {
  const payload=encodeCallState(2,true);
  assert.deepEqual(readCallState(payload,CALL_STATE_TOPIC,sender,room,1),{seq:2,deafened:true});
  assert.equal(readCallState(payload,CALL_STATE_TOPIC,sender,room,2),null);
  assert.equal(readCallState(payload,'other',sender,room),null);
  assert.equal(readCallState(payload,CALL_STATE_TOPIC,{...sender},room),null);
  assert.equal(readCallState(payload,CALL_STATE_TOPIC,null,room),null);
});
for (const patch of [{seq:-1},{seq:1.5},{seq:Number.MAX_SAFE_INTEGER+1},{version:2},{type:'chat'},{deafened:1}]) test(`rejects malformed state ${JSON.stringify(patch)}`, () => {
  const bytes=new TextEncoder().encode(JSON.stringify({type:'rora.call.state',version:1,seq:2,deafened:true,...patch}));
  assert.equal(readCallState(bytes,CALL_STATE_TOPIC,sender,room),null);
});
test('oversized and invalid packets fail closed; claimed identity is ignored', () => {
  assert.equal(readCallState(new Uint8Array(257),CALL_STATE_TOPIC,sender,room),null);
  assert.equal(readCallState(new Uint8Array([255]),CALL_STATE_TOPIC,sender,room),null);
  const bytes=new TextEncoder().encode(JSON.stringify({type:'rora.call.state',version:1,seq:1,deafened:false,identity:'user:30',role:'host'}));
  assert.deepEqual(readCallState(bytes,CALL_STATE_TOPIC,sender,room),{seq:1,deafened:false});
});

test('crossing a neighbour reassigns stable well slots instead of trapping two springs', () => {
  const slots = wellLayout(2,360,500);
  let bodies = [{...slots[0],x:30,vx:0,vy:0},{...slots[1],x:240,vx:0,vy:0}];
  const targets=settleSlots(bodies,slots);
  for(let i=0;i<500;i++) bodies=springStep(bodies,targets,1/60);
  assert.ok(Math.abs(bodies[0].x-targets[0].x)<.1);
  assert.ok(Math.abs(bodies[1].x-targets[1].x)<.1);
});
