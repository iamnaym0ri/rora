import test from 'node:test';
import assert from 'node:assert/strict';
import { coalesceRings } from './coalesceRings.js';

function fakeClock() {
  let at = 0;
  const timers = new Map();
  let nextId = 1;
  return {
    now: () => at,
    setTimer: (fn, ms) => { const id = nextId++; timers.set(id, { fn, due: at + ms }); return id; },
    clearTimer: (id) => { timers.delete(id); },
    advance(ms) {
      const until = at + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.due <= until).sort((a, b) => a[1].due - b[1].due)[0];
        if (!due) break;
        timers.delete(due[0]);
        at = due[1].due;
        due[1].fn();
      }
      at = until;
    },
    pending: () => timers.size,
  };
}

test('a single ring is answered at once', () => {
  const clock = fakeClock();
  const calls = [];
  const ring = coalesceRings((x) => calls.push([clock.now(), x]), { spacingMs: 2000, ...clock });
  ring('a');
  assert.deepEqual(calls, [[0, 'a']]);
  assert.equal(clock.pending(), 0);
});

test('a burst folds into one trailing answer with the latest arguments', () => {
  const clock = fakeClock();
  const calls = [];
  const ring = coalesceRings((x) => calls.push([clock.now(), x]), { spacingMs: 2000, ...clock });
  ring('first');
  clock.advance(300); ring('second');
  clock.advance(300); ring('third');
  clock.advance(300); ring('fourth');
  assert.deepEqual(calls, [[0, 'first']]);
  clock.advance(2000);
  assert.deepEqual(calls, [[0, 'first'], [2000, 'fourth']]);
});

test('a ring every 0.8 s (the website read loop) is answered once per spacing, never dropped', () => {
  const clock = fakeClock();
  let answers = 0;
  const ring = coalesceRings(() => { answers += 1; }, { spacingMs: 2000, ...clock });
  for (let i = 0; i < 75; i += 1) { ring(); clock.advance(800); } // 60 s of rings
  clock.advance(2000);
  // Unthrottled this was 75 rereads; spaced 2 s apart it is about 30, and the
  // last ring is still answered.
  assert.ok(answers >= 29 && answers <= 31, `answers ${answers}`);
  assert.equal(clock.pending(), 0);
});

test('after a quiet period the next ring is answered at once again', () => {
  const clock = fakeClock();
  const calls = [];
  const ring = coalesceRings(() => calls.push(clock.now()), { spacingMs: 2000, ...clock });
  ring();
  clock.advance(5000);
  ring();
  assert.deepEqual(calls, [0, 5000]);
});

test('cancel forgets a trailing answer that has not been made', () => {
  const clock = fakeClock();
  let answers = 0;
  const ring = coalesceRings(() => { answers += 1; }, { spacingMs: 2000, ...clock });
  ring();
  ring();
  ring.cancel();
  clock.advance(5000);
  assert.equal(answers, 1);
  assert.equal(clock.pending(), 0);
});
