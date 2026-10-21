import test from 'node:test';
import assert from 'node:assert/strict';
import { createVerseKeyboardBack } from './verseKeyboardBack.js';
function fixture({ verse = true, editable = true, enabled = true } = {}) {
  const documentEvents = new Map(), windowEvents = new Map();
  const doc = { addEventListener: (k, f) => documentEvents.set(k, f), removeEventListener: k => documentEvents.delete(k) };
  const win = { __roraKeyboardCover: 0, addEventListener: (k, f) => windowEvents.set(k, f), removeEventListener: k => windowEvents.delete(k) };
  const field = { value: 'access', matches: () => editable, closest: s => s === '[inert]' ? null : verse,
    blur() { doc.activeElement = null; documentEvents.get('focusout')?.({ target: this }); } };
  doc.activeElement = field;
  const guard = createVerseKeyboardBack(doc, win, enabled);
  return { field, guard, doc, win, focus: () => documentEvents.get('focusin')?.({ target: field }),
    touch: () => documentEvents.get('pointerdown')?.({ target: field }),
    inset: cover => { win.__roraKeyboardCover = cover; windowEvents.get('rora:keyboard')?.(); }, documentEvents, windowEvents };
}
test('Back between focus and the first IME report preserves search and consumes only the keyboard request', () => {
  const f = fixture(); f.focus();
  assert.equal(f.guard.dismiss(), true); assert.equal(f.field.value, 'access');
  assert.equal(f.doc.activeElement, null); assert.equal(f.guard.dismiss(), false);
});
test('OS dismissal consumes no later Menu Back even though Android leaves the input focused', () => {
  const f = fixture(); f.focus(); f.inset(358); f.inset(0);
  assert.equal(f.guard.dismiss(), false); assert.equal(f.field.value, 'access');
  f.touch(); assert.equal(f.guard.dismiss(), true); // re-open the same input
});
test('an open keyboard delivered to the app precedes its underlying layer', () => {
  const f = fixture(); f.focus(); f.inset(358);
  assert.equal(f.guard.dismiss(), true); assert.equal(f.field.value, 'access');
});
test('Main, non-text inputs and other platforms retain their existing Back behavior', () => {
  for (const options of [{ verse: false }, { editable: false }, { enabled: false }]) {
    const f = fixture(options); f.focus(); f.inset(358);
    assert.equal(f.guard.dismiss(), false); assert.equal(f.doc.activeElement, f.field);
  }
});
test('retired listeners and a field that left the Verse cannot consume Back', () => {
  const f = fixture(); f.focus(); f.field.closest = () => null;
  assert.equal(f.guard.dismiss(), false); f.guard.dispose();
  assert.equal(f.documentEvents.size, 0); assert.equal(f.windowEvents.size, 0);
});
