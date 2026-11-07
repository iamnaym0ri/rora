import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFullscreenBackDismiss } from './fullscreenBack.js';
import { historyBackAction } from './historyBack.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function bridgeHandler(dismissFullscreen, calls, { layer = false, modal = false, idx = 1, pastVerse = null, updateRequired = false } = {}) {
  const source = readFileSync(process.env.C7_BRIDGE_SOURCE || new URL('./NativePlatformBridge.jsx', import.meta.url), 'utf8');
  const marker = "void add(App.addListener('backButton', () => {";
  const begin = source.indexOf(marker) + marker.length;
  assert.ok(begin >= marker.length);
  const body = source.slice(begin, source.indexOf('\n    }));', begin));
  // Execute the actual registered callback, not a second implementation of its order.
  return () => Function('dismissFullscreen', 'dismissNativeTop', 'escapeTopModal', 'historyBackAction', 'backPastLeftVerse', 'current', 'window', 'App', 'verseKeyboard', 'appVersionPolicy', 'backWouldLeaveVerse', body)(
    dismissFullscreen,
    () => { calls.push('layer'); return layer; },
    () => { calls.push('modal'); return modal; },
    historyBackAction,
    () => pastVerse,
    { current: { navigate: n => calls.push(`navigate:${n}`) } },
    { history: { state: { idx }, length: 2, go: n => calls.push(`go:${n}`) } },
    { minimizeApp: () => calls.push('minimize') },
    { dismiss: () => false },
    { isRequired: () => updateRequired },
    () => false,
  );
}

test('a required update consumes Back before fullscreen or navigation', () => {
  const calls = [];
  bridgeHandler(() => { calls.push('fullscreen'); return false; }, calls, { updateRequired: true })();
  assert.deepEqual(calls, ['minimize']);
});

test('actual bridge consumes fullscreen before its conversation/layer and history', async () => {
  const calls = [];
  const doc = { fullscreenElement: {}, exitFullscreen() { calls.push('exit'); this.fullscreenElement = null; return Promise.resolve(); } };
  const handler = bridgeHandler(createFullscreenBackDismiss(doc), calls, { layer: true });
  handler();
  assert.deepEqual(calls, ['exit']);
  await tick(); handler();
  assert.deepEqual(calls, ['exit', 'layer'], 'the next Back keeps the established layer order');
});

test('rapid Back stays consumed through asynchronous exit, including early element clearing', async () => {
  const calls = []; let complete;
  const doc = { fullscreenElement: {}, exitFullscreen() { calls.push('exit'); this.fullscreenElement = null; return new Promise(resolve => { complete = resolve; }); } };
  const handler = bridgeHandler(createFullscreenBackDismiss(doc), calls);
  handler(); handler(); assert.deepEqual(calls, ['exit']);
  complete(); await tick(); handler();
  assert.deepEqual(calls, ['exit', 'layer', 'modal', 'navigate:-1']);
});

test('rejection is handled, reports failure, retains the layer and allows another exit attempt', async () => {
  const calls = [];
  const doc = { fullscreenElement: {}, exitFullscreen() { calls.push('exit'); return Promise.reject(Error('exit refused')); } };
  const handler = bridgeHandler(createFullscreenBackDismiss(doc, () => calls.push('error')), calls);
  handler(); await tick(); assert.deepEqual(calls, ['exit', 'error']);
  doc.exitFullscreen = function () { calls.push('retry'); this.fullscreenElement = null; return Promise.resolve(); };
  handler(); await tick(); assert.deepEqual(calls, ['exit', 'error', 'retry']);
});

test('synchronous failure or missing API does not navigate underneath fullscreen', () => {
  for (const exit of [undefined, () => { throw Error('unavailable'); }]) {
    const calls = [], doc = { fullscreenElement: {}, exitFullscreen: exit };
    bridgeHandler(createFullscreenBackDismiss(doc, () => calls.push('error')), calls)();
    assert.deepEqual(calls, ['error']);
  }
});

test('ordinary layers, modal escape, history and root minimize retain their priorities', () => {
  for (const [options, expected] of [
    [{ layer: true }, ['layer']],
    [{ modal: true }, ['layer', 'modal']],
    [{ idx: 1 }, ['layer', 'modal', 'navigate:-1']],
    [{ idx: 0 }, ['layer', 'modal', 'minimize']],
  ]) {
    const calls = [];
    bridgeHandler(createFullscreenBackDismiss({ fullscreenElement: null }), calls, options)();
    assert.deepEqual(calls, expected);
  }
});

test('on-screen/browser fullscreen exit leaves a later Back available and remount state is independent', async () => {
  const first = createFullscreenBackDismiss({ fullscreenElement: null });
  assert.equal(first(), false);
  assert.equal(createFullscreenBackDismiss(null)(), false);
  const doc = { fullscreenElement: {}, exitFullscreen() { this.fullscreenElement = null; } };
  const next = createFullscreenBackDismiss(doc);
  assert.equal(next(), true); await tick(); assert.equal(next(), false);
});

test('the screen a Verse was left to steps back past the Verse, after every layer', () => {
  const calls = [];
  const dismiss = createFullscreenBackDismiss({ fullscreenElement: null });
  bridgeHandler(dismiss, calls, { pastVerse: { delta: -4 } })();
  assert.deepEqual(calls, ['layer', 'modal', 'go:-4']);
  const none = [];
  bridgeHandler(dismiss, none, { pastVerse: { minimize: true } })();
  assert.deepEqual(none, ['layer', 'modal', 'minimize']);
  const open = [];
  bridgeHandler(dismiss, open, { layer: true, pastVerse: { delta: -4 } })();
  assert.deepEqual(open, ['layer']);
});
