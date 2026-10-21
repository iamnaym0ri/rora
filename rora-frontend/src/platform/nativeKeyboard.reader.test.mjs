import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Execute the real bridge listener with synthetic inset/geometry events. This
// checks the Main/Verse boundary; it is not Android or iPhone physical evidence.
const source = readFileSync(new URL('./nativeKeyboard.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?$/gm, '')
  .replace(/^export /gm, '');

function bridge(ink, bottom) {
  const events = new Map();
  const scroller = {
    parentElement: null, style: { paddingBottom: '7px' },
    scrollHeight: 1200, clientHeight: 400, moved: 0,
    getBoundingClientRect: () => ({ bottom }),
    scrollBy({ top }) { this.moved += top; },
  };
  const field = {
    parentElement: scroller, matches: () => true,
    closest: selector => selector === '.rd-ink, .rd-reader-phone, .rd-command-page' && ink ? scroller : null,
    getBoundingClientRect: () => ({ bottom: 590 }),
  };
  const document = {
    activeElement: field, body: {}, addEventListener() {},
    documentElement: { style: { setProperty() {} }, setAttribute() {} },
  };
  runInNewContext(source, {
    Capacitor: { getPlatform: () => 'android' }, isNativeTrial: () => true,
    document, getComputedStyle: () => ({ overflowY: 'auto', paddingBottom: '7px' }),
    window: { innerHeight: 832, requestAnimationFrame: fn => fn(), addEventListener: (name, fn) => events.set(name, fn) },
  });
  return { scroller, inset: cover => events.get('rora:keyboard')({ detail: { cover } }) };
}

test('a fitted Reader scrollport reveals its field without doubling keyboard space', () => {
  const { scroller, inset } = bridge(true, 474);
  inset(358);
  assert.equal(scroller.moved, 132);
  assert.equal(scroller.style.paddingBottom, '7px');
});

test('Main and a not-yet-fitted scrollport retain the established reveal and cleanup', () => {
  for (const ink of [false, true]) {
    const { scroller, inset } = bridge(ink, 832);
    inset(358);
    assert.equal(scroller.moved, 132);
    assert.equal(scroller.style.paddingBottom, '365px');
    inset(0);
    assert.equal(scroller.style.paddingBottom, '7px');
  }
});
