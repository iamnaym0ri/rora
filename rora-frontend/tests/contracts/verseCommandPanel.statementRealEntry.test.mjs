import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { sourceFunction } from './cpSourceHarness.mjs';

// Regression for iMac #1004: execute real callbacks with the real compiler's
// entry shape and the admin/config row shape (including its frozen column).
// No HTTP, database, React lifecycle or physical-touch certification here.
const require = createRequire(import.meta.url);
const { compileVersePayload } = require('../../../backend-logic/verseArch/templateCompiler/compiler.cjs');
const host = 'blocks/features/showcase/ShowcaseHost.jsx';
const editor = 'blocks/features/showcase/ShowcaseStatementEditor.jsx';
function compiled(tagline) {
  const result = compileVersePayload('aesthetic_club', {
    name: 'Synthetic Statement Review', slug: 'synthetic-statement-review', tone: 'intimate', privacy: 'public',
    hero: { type: 'palette', value: '#cf4a3a' }, archetype: 'gallery_showcase', recipe: 'showcase_wall',
    variant: 'studio_lookbook', recipeStarter: 'starter_studio_lookbook', tagline, description: 'Description fallback',
  }, { verseId: 9700 });
  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.equal(Object.hasOwn(result.payload, 'builder_config'), false);
  return result.payload;
}
function statementValue(rawPayload) {
  const source = process.env.CP_TEST_SOURCE_REF
    ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:rora-frontend/src/${host}`], { encoding: 'utf8' })
    : readFileSync(new URL('../../src/' + host, import.meta.url), 'utf8');
  const tree = ts.createSourceFile(host, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let expression;
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(tree) === 'statementValue') expression = node.initializer.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(expression);
  return new Function('verse', `return (${expression});`)({ rawPayload });
}
function find(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  for (const child of (node.children || []).flat(Infinity)) { const found = find(child, predicate); if (found) return found; }
  return null;
}
function harness(initial = 'Current canonical statement') {
  let rawPayload = { verse: compiled(initial) }, draft, hooks = [], cursor = 0, response, failure;
  const events = [], requests = [];
  const applyVerseUpdate = sourceFunction('verseNav.jsx', 'applyVerseUpdate', { setRawPayload: fn => { rawPayload = fn(rawPayload); } });
  const onSaved = sourceFunction(host, 'onStatementSaved', {
    verse: { get rawPayload() { return rawPayload; }, applyVerseUpdate, refreshRecipeState: () => events.push('recipe-read') },
    setComposer: () => events.push('close'), refresh: () => events.push('runtime-read'),
  });
  const Component = sourceFunction(editor, 'ShowcaseStatementEditor', {
    React: { createElement: (type, props, ...children) => ({ type, props: props || {}, children }) },
    Check: 'check', X: 'x', RotateCcw: 'retry',
    useState: value => { const index = cursor++; if (!(index in hooks)) hooks[index] = value; return [hooks[index], value => { hooks[index] = value; }]; },
    useRef: value => { const index = cursor++; return hooks[index] ||= { current: value }; },
    useEffect: fn => { const index = cursor++; if (!hooks[index]) { fn(); hooks[index] = true; } },
    useDurableDraft: (_, initialDraft) => {
      draft ??= structuredClone(initialDraft);
      return [draft, fn => { events.push('draft-write'); draft = fn(draft); }, { discard: () => { events.push('discard'); draft = undefined; } }];
    },
    nativeSessionBoundary: { account: () => 30 }, recoveryOwner: () => () => true,
    recoveryStore: { get: () => draft, flush: async () => true },
    generateIdempotencyKey: () => { events.push('key'); return 'preserved-operation-key'; },
    axios: { patch: async (_, body) => { events.push('patch'); requests.push(structuredClone(body)); if (failure) throw failure;
      return { data: response || { verse: { builder_config: { tagline: 'FROZEN stale value' }, compiled_payload: compiled(body.builder_config.tagline) } } }; } },
    confirmRora: () => events.push('success'), failRora: () => events.push('error'),
    showcaseDefiniteFailure: error => error.response?.status === 400, showcaseFailureNotice: () => 'Unknown: keep and retry',
  });
  const render = () => { cursor = 0; return Component({ verseId: 9700, initialValue: statementValue(rawPayload), actions: { readRuntime: async () => events.push('status-read') }, onClose() {}, onSaved }); };
  const field = () => find(render(), n => n.type === 'textarea');
  const button = () => find(render(), n => /^(Save statement|Check and retry statement)$/.test(n.props['aria-label']));
  return { events, requests, field, button, render, applyVerseUpdate,
    change: text => field().props.onChange({ target: { value: text } }),
    save: () => button().props.onClick(),
    get draft() { return draft; }, get raw() { return rawPayload; },
    reopen: () => { hooks = []; return field(); },
    freshEntry: text => { rawPayload = { verse: compiled(text) }; hooks = []; return field(); },
    fail: error => { failure = error; }, response: value => { response = value; },
  };
}

test('real entry without builder_config opens the current raw canonical statement', () => {
  const h = harness(); assert.equal(h.field().props.value, 'Current canonical statement');
});
test('unchanged Save is disabled and a direct handler call creates no draft, key or request', async () => {
  const h = harness(); assert.equal(h.button().props.disabled, true); await h.save();
  assert.deepEqual(h.events, []); assert.deepEqual(h.requests, []); assert.equal(h.draft.attempt, null);
});
for (const text of ['Edited canonical statement', '']) test(`edited ${text ? 'text' : 'blank'} uses compiled response, then survives reopen and fresh entry`, async () => {
  const h = harness(); h.change(text); assert.equal(h.button().props.disabled, false); await h.save();
  assert.equal(h.requests.length, 1); assert.equal(h.requests[0].builder_config.tagline, text);
  assert.equal(h.raw.verse.manifest.builderSurface.tagline, text);
  assert.equal(h.reopen().props.value, text); assert.equal(h.freshEntry(text).props.value, text);
  assert.equal(h.events.filter(e => e === 'success').length, 1);
  assert.ok(h.events.includes('runtime-read')); assert.equal(h.button().props.disabled, true);
});
test('blank canonical entry stays blank rather than the description fallback', () => {
  const h = harness(''); assert.equal(h.field().props.value, ''); assert.equal(h.button().props.disabled, true);
});
test('Design update applies compiled manifest and never imports stale frozen builder_config', () => {
  const h = harness(); h.applyVerseUpdate({ compiled_payload: compiled('After Design save'), builder_config: { tagline: 'FROZEN stale value' } });
  assert.equal(h.field().props.value, 'After Design save'); assert.equal(Object.hasOwn(h.raw.verse, 'builder_config'), false);
  h.applyVerseUpdate({ builder_config: { tagline: 'Another stale echo' } });
  assert.equal(statementValue(h.raw), 'After Design save');
});
test('response canonical value wins over both request and stale column', async () => {
  const h = harness(); h.change('Requested statement'); h.response({ verse: { compiled_payload: compiled('Server canonical value'), builder_config: { tagline: 'Frozen value' } } });
  await h.save(); assert.equal(h.reopen().props.value, 'Server canonical value');
});
test('uncertainty retains draft and key; only explicit retry reads status then resends the same request', async () => {
  const h = harness(); h.change('Uncertain draft'); h.fail(new Error('lost response')); await h.save();
  assert.equal(h.draft.text, 'Uncertain draft'); assert.equal(h.draft.attempt.idempotencyKey, 'preserved-operation-key');
  assert.equal(h.events.includes('success'), false); assert.equal(h.events.includes('discard'), false);
  h.freshEntry('Uncertain draft'); assert.equal(h.requests.length, 1); assert.equal(h.field().props.disabled, true);
  h.fail(null); const start = h.events.length; await h.save();
  assert.deepEqual(h.requests[1], h.requests[0]); assert.deepEqual(h.events.slice(start, start + 2), ['status-read', 'patch']);
  assert.equal(h.events.filter(e => e === 'key').length, 1); assert.equal(h.reopen().props.value, 'Uncertain draft');
});
test('missing canonical response retains the key and refuses a false saved receipt', async () => {
  const h = harness(); h.change('Awaiting confirmation'); h.response({ verse: { builder_config: { tagline: 'Awaiting confirmation' } } }); await h.save();
  assert.equal(h.draft.attempt.idempotencyKey, 'preserved-operation-key'); assert.equal(h.events.includes('success'), false);
  assert.equal(h.events.includes('discard'), false); assert.match(JSON.stringify(h.render()), /could not be confirmed/);
});
test('restored unsaved draft is not replaced by a refreshed canonical projection', () => {
  const h = harness(); h.change('My unsaved draft'); h.applyVerseUpdate({ compiled_payload: compiled('New canonical value') });
  assert.equal(h.reopen().props.value, 'My unsaved draft'); assert.equal(h.requests.length, 0);
});
