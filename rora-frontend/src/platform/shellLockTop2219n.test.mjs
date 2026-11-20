// 2.2.19n (iMac, addendum 1 H6): a field focused on Log in scrolls the iPhone's window up to clear the keyboard; a swipe
// back then opened the locked shell still scrolled (88 px up, the dock off the screen). The lock starts at the top.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction } from '../../tests/contracts/cpSourceHarness.mjs';

const lockStartsAtTop = sourceFunction('main/MainShell.jsx', 'lockStartsAtTop');
const win = (x, y) => { const calls = []; return { scrollX: x, scrollY: y, calls, scrollTo: (...a) => calls.push(a) }; };

test('a window the keyboard scrolled is put back at the top when the shell locks it', () => {
  const scrolled = win(0, 88);
  assert.equal(lockStartsAtTop(scrolled), true);
  assert.deepEqual(scrolled.calls, [[0, 0]]);
  const sideways = win(12, 0);
  assert.equal(lockStartsAtTop(sideways), true);
  assert.deepEqual(sideways.calls, [[0, 0]]);
});

test('a window already at the top (Android, or no field was focused) is left alone', () => {
  const still = win(0, 0);
  assert.equal(lockStartsAtTop(still), false);
  assert.deepEqual(still.calls, []);
  assert.equal(lockStartsAtTop(null), false);
  assert.equal(lockStartsAtTop({ scrollY: 5 }), false, 'no scrollTo, nothing to do');
});

test('the shell calls it right where it locks the viewport', () => {
  const shell = readFileSync(new URL('../main/MainShell.jsx', import.meta.url), 'utf8');
  assert.match(shell, /rootNode\?\.classList\.add\("main-shell-viewport-lock"\);\s*lockStartsAtTop\(window\);/);
});
