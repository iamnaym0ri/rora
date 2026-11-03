import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetKeyboardViewport } from './anchoredSheetKeyboard.js';

test('Android native cover and visual resize identify the same keyboard edge, without double subtraction', () => {
  const base = { layoutHeight: 832, visualHeight: 832 };
  assert.deepEqual(sheetKeyboardViewport({ ...base, nativeCover: 320 }), { top: 0, bottom: 512, open: true });
  assert.deepEqual(sheetKeyboardViewport({ ...base, visualHeight: 512, nativeCover: 320 }), { top: 0, bottom: 512, open: true });
});
test('iOS visual offset is measured in layout coordinates', () => {
  assert.deepEqual(sheetKeyboardViewport({ layoutHeight: 832, visualHeight: 492, visualTop: 20 }), { top: 20, bottom: 512, open: true });
});
test('browser chrome and pinch zoom do not masquerade as a keyboard', () => {
  assert.equal(sheetKeyboardViewport({ layoutHeight: 832, visualHeight: 790 }).open, false);
  assert.equal(sheetKeyboardViewport({ layoutHeight: 832, visualHeight: 416, scale: 2 }).open, false);
});
