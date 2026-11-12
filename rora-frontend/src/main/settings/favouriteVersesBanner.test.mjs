// Release 2.2.16 (owner brief 3): the stray Settings banner about favourite Verses.
//
// What the owner saw: opening Settings showed "Some settings were rejected" with the line
// "verses.favouriteVerses: Favourite Verses uses lowercase verse keys (letters, numbers, hyphens)." although nothing was
// changed or rejected. Two causes, both on this page: the load path validated EVERY section when none was edited (an
// empty list meant "all"), and the page's key pattern refused the underscored archetype keys the Verse Hub itself
// stores when a self-made Verse is favourited (for example `chat_community`). No repair exists behind it: the server
// never sent a notice, and its own check (joined Verses only) is unchanged.
//   node --test src/main/settings/favouriteVersesBanner.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSE_KEY_PATTERN, collectLocalValidationErrors } from './settingsRegistry.js';

const draft = (favouriteVerses) => ({ verses: { favouriteVerses, favouriteVerseIds: [12], defaultVerse: null, defaultVerseId: null } });

test('a favourite stored under an archetype key (underscore) is a valid key, as the server stores it', () => {
  for (const key of ['chat_community', 'editorial_journal', 'gallery_showcase', 'aesthetic', 'lofi-room', 'a1_b2-c3']) assert.ok(VERSE_KEY_PATTERN.test(key), key);
  for (const key of ['Chat_Community', '_x', 'x_', 'a__b', 'a-_b', 'with space', '']) assert.equal(VERSE_KEY_PATTERN.test(key), false, key);
  assert.deepEqual(collectLocalValidationErrors(draft(['chat_community', 'aesthetic']), ['verses']), []);
});

test('a wrong key is still refused when the Verses section is saved', () => {
  const errors = collectLocalValidationErrors(draft(['Not A Key']), ['verses']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].keyPath, 'verses.favouriteVerses');
});

test('opening Settings checks only edited sections: none edited, no banner', () => {
  const hook = readFileSync(new URL('./hooks/useMainSettings.js', import.meta.url), 'utf8');
  assert.match(hook, /setErrors\(dirtyAfterLoad\.length > 0 \? collectLocalValidationErrors\(merge\.draft, dirtyAfterLoad\) : \[\]\);/);
  assert.doesNotMatch(hook, /setErrors\(collectLocalValidationErrors\(merge\.draft, \[\.\.\.computeDirtySections/);
  // Saving still validates exactly what it saves.
  assert.match(hook, /const localValidationErrors = collectLocalValidationErrors\(draftSettings, dirtyList\);/);
});
