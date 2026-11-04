import test from 'node:test';
import assert from 'node:assert/strict';
import { verseEntryIdentity, verseEntryPresentation } from './verseEntryPresentation.js';

const hint = verseEntryIdentity({ slug: 'quiet', name: 'Old title', recipeKey: 'reader' }, 30);
const render = identity => verseEntryPresentation({ slug: 'quiet', hint, accountId: 30, resolved: { slug: 'quiet', identity } });
for (const recipeKey of ['reader', 'channel_hub', 'showcase_wall']) test(`W07 cold canonical ${recipeKey} is used without a warm hint`, () => {
  assert.deepEqual(verseEntryPresentation({ slug: 'quiet', accountId: 30,
    resolved: { slug: 'quiet', identity: { name: 'Canonical title', nativeFontFamily: 'Georgia, serif', recipeKey } } }),
  { kind: recipeKey, name: 'Canonical title', nativeFontFamily: 'Georgia, serif' });
});
test('W07 current canonical recipe overrides an older warm recipe', () => {
  assert.equal(render({ name: 'Canonical title', recipeKey: 'channel_hub' }).kind, 'channel_hub');
});
for (const recipeKey of [null, undefined, 'future_recipe', 'Reader', '', {}, ['reader']]) test(`W07 absent/null/invalid canonical recipe is neutral (${JSON.stringify(recipeKey)})`, () => {
  assert.deepEqual(render({ name: 'Canonical title', nativeFontFamily: 'Georgia, serif', recipeKey }),
    { kind: 'neutral', name: 'Canonical title', nativeFontFamily: 'Georgia, serif' });
});
test('W07 omitted identity cannot revive an old warm recipe', () => {
  assert.deepEqual(render(null), { kind: 'neutral', name: 'Verse', nativeFontFamily: null });
});
test('W07 stale resolver cannot supply presentation to a different route', () => {
  assert.deepEqual(verseEntryPresentation({ slug: 'other', hint, accountId: 30,
    resolved: { slug: 'quiet', identity: { name: 'Old canonical', recipeKey: 'showcase_wall' } } }),
  { kind: 'neutral', name: 'Verse', nativeFontFamily: null });
});
test('W07 predefined omission keeps its declared identity; metadata remains presentation only', () => {
  assert.deepEqual(verseEntryPresentation({ slug: 'aesthetics', accountId: 30, resolved: { slug: 'aesthetics', identity: null } }),
    { kind: 'aesthetic', name: 'Aesthetic Verse', nativeFontFamily: null });
  assert.deepEqual(Object.keys(render({ name: 'Canonical', recipeKey: 'reader', allowed: true, member: true, content: 'ignored' })).sort(),
    ['kind', 'name', 'nativeFontFamily']);
});
