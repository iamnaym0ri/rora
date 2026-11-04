import test from 'node:test';
import assert from 'node:assert/strict';
import { verseEntryIdentity, verseEntryPresentation } from './verseEntryPresentation.js';

for (const recipeKey of ['reader', 'channel_hub', 'showcase_wall']) test(`${recipeKey}: exact permitted identity and native font; template/author not identity`, () => {
  const hint = verseEntryIdentity({ slug: 'quiet', name: 'Official name', template_key: 'aesthetic_club', recipeKey, author: { name: 'Do not show' }, identity: { nativeFontFamily: 'Georgia, serif' } }, 30);
  assert.deepEqual(verseEntryPresentation({ slug: 'quiet', hint, accountId: 30 }), { kind: recipeKey, name: 'Official name', nativeFontFamily: 'Georgia, serif' });
  assert.deepEqual(Object.keys(hint).sort(), ['accountId', 'name', 'nativeFontFamily', 'recipeKey', 'slug']);
});
test('cold unknown remains neutral and never prints a slug', () => {
  assert.deepEqual(verseEntryPresentation({ slug: 'secret-route', accountId: 30 }), { kind: 'neutral', name: 'Verse', nativeFontFamily: null });
});
test('resolver name/font replaces warm identity without discarding its same-destination recipe', () => {
  const hint = verseEntryIdentity({ slug: 'quiet', name: 'Old name', recipeKey: 'reader' }, 30);
  const resolved = { slug: 'quiet', identity: { name: 'Current name', nativeFontFamily: 'Spectral, serif' } };
  assert.deepEqual(verseEntryPresentation({ slug: 'quiet', hint, resolved, accountId: 30 }), { kind: 'reader', name: 'Current name', nativeFontFamily: 'Spectral, serif' });
});
test('cold resolver has no recipe; no inference from font or names', () => {
  const resolved = { slug: 'quiet', identity: { name: 'Reader', nativeFontFamily: 'Georgia, serif' } };
  assert.equal(verseEntryPresentation({ slug: 'quiet', resolved, accountId: 30 }).kind, 'neutral');
});
for (const accountId of [28, null]) test(`history hint from another account is ignored (${accountId})`, () => {
  const hint = verseEntryIdentity({ slug: 'quiet', name: 'Prior account title', recipeKey: 'reader' }, 30);
  assert.equal(verseEntryPresentation({ slug: 'quiet', hint, accountId }).name, 'Verse');
});
test('different target, old resolver and legacy unscoped hint cannot name the next destination', () => {
  const hint = verseEntryIdentity({ slug: 'quiet', name: 'Prior destination', recipeKey: 'reader' }, 30);
  const resolved = { slug: 'quiet', identity: { name: 'Old resolver' } };
  assert.equal(verseEntryPresentation({ slug: 'other', hint, resolved, accountId: 30 }).name, 'Verse');
  assert.equal(verseEntryPresentation({ slug: 'other', hint: { name: 'Legacy name' }, accountId: 30 }).name, 'Verse');
});
test('unknown recipe remains neutral, predefined name never comes from shared template', () => {
  const hint = verseEntryIdentity({ slug: 'self', name: 'Self title', template_key: 'aesthetic_club', recipeKey: 'future_recipe' }, 30);
  assert.equal(verseEntryPresentation({ slug: 'self', hint, accountId: 30 }).kind, 'neutral');
  assert.equal(verseEntryPresentation({ slug: 'self', hint, accountId: 30 }).name, 'Self title');
  assert.deepEqual(verseEntryPresentation({ slug: 'aesthetics', accountId: 30 }), { kind: 'aesthetic', name: 'Aesthetic Verse', nativeFontFamily: null });
});
test('a missing official name or destination is not synthesized from private content or slug', () => {
  assert.equal(verseEntryIdentity({ slug: 'opaque-slug', author: { name: 'Private author' }, description: 'Private text' }, 30), null);
  assert.equal(verseEntryIdentity({ name: 'No route' }, 30), null);
});
