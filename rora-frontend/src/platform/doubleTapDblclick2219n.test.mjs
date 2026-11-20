// Release 2.2.19n (iMac, N1/N22): on the iPhone a real double tap reached the double-tap hook twice: once through the
// touch path (the second touchend) and again through the dblclick iOS WebKit sends 10-20 ms later. The overlay's and the
// profile card's like then went on and straight back off. The real hook runs here with only React's hooks injected.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';

function hook(options) {
  const useDoubleTapAction = sourceFunction('utils/useDoubleTapAction.js', 'useDoubleTapAction', {
    useCallback: fn => fn,
    useRef: value => ({ current: value }),
    useEffect: () => {},
    EMPTY_TAP: { time: 0, x: 0, y: 0 },
  });
  return useDoubleTapAction(options);
}

const at = (x, y) => ({ clientX: x, clientY: y });
const touchStart = (tap, x = 100, y = 100) => tap.onTouchStart({ touches: [at(x, y)] });
const touchEnd = (tap, x = 100, y = 100) => tap.onTouchEnd({ changedTouches: [at(x, y)], preventDefault() {} });
const dblclick = tap => tap.onDoubleClick({ preventDefault() {} });

function withClock(t, run) {
  let now = 1_000_000;
  t.mock.method(Date, 'now', () => now);
  run(ms => { now += ms; });
}

test('a touch double tap followed by the dblclick iOS sends runs the double tap once', (t) => {
  withClock(t, (advance) => {
    let fired = 0;
    const tap = hook({ maxDelay: 240, onDoubleTap: () => { fired += 1; } });
    touchStart(tap); advance(60); touchEnd(tap);
    advance(60);
    touchStart(tap); advance(60); touchEnd(tap);
    assert.equal(fired, 1, 'the second touchend is the double tap');
    advance(13); dblclick(tap);
    assert.equal(fired, 1, 'the dblclick right after it is the same gesture');
  });
});

test('a dblclick with no touch double tap before it (a mouse, or a touch path that missed) still runs it', (t) => {
  withClock(t, (advance) => {
    let fired = 0;
    const tap = hook({ maxDelay: 240, onDoubleTap: () => { fired += 1; } });
    dblclick(tap);
    assert.equal(fired, 1);
    // a later, separate touch double tap, then a dblclick long after it
    advance(2000);
    touchStart(tap); advance(50); touchEnd(tap); advance(70); touchStart(tap); advance(50); touchEnd(tap);
    assert.equal(fired, 2);
    advance(1000); dblclick(tap);
    assert.equal(fired, 3, 'only the dblclick that follows a touch double tap is dropped');
  });
});

test('two separate double taps a second apart each run once', (t) => {
  withClock(t, (advance) => {
    let fired = 0;
    const tap = hook({ maxDelay: 240, onDoubleTap: () => { fired += 1; } });
    for (let i = 0; i < 2; i += 1) {
      touchStart(tap); advance(60); touchEnd(tap); advance(60); touchStart(tap); advance(60); touchEnd(tap);
      advance(15); dblclick(tap);
      advance(1000);
    }
    assert.equal(fired, 2);
  });
});

test('a disabled hook ignores both paths', (t) => {
  withClock(t, (advance) => {
    let fired = 0;
    const tap = hook({ enabled: false, maxDelay: 240, onDoubleTap: () => { fired += 1; } });
    touchStart(tap); advance(60); touchEnd(tap); advance(60); touchStart(tap); advance(60); touchEnd(tap); dblclick(tap);
    assert.equal(fired, 0);
  });
});
