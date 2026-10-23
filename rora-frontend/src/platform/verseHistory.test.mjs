import test from "node:test";
import assert from "node:assert/strict";
import { backPastLeftVerse, rememberVerseLeft, verseEntryIndex } from "./verseHistory.js";
import { nativeBackGoesBack, registerNativeDismiss } from "./backStack.js";

// A Navigation API stand-in: the entries are URLs, `at` is the current one.
function windowWith(urls, at) {
  const entries = urls.map((url, index) => ({ url: `https://app.rorasocial.com${url}`, index, key: `k${index}` }));
  return {
    location: { href: entries[at].url },
    navigation: { currentEntry: entries[at], entries: () => entries },
  };
}

test("Back on the Hub a Verse was left to skips the Verse and the Hub it was entered from", () => {
  // Profile, Hub, the Verse home, its guard, a work; Exit Verse replaced the work with the Hub.
  const entered = windowWith(["/profile/a", "/main/verses", "/verse/x/feed", "/verse/x/feed", "/verse/x/feed?work=1"], 2);
  assert.equal(verseEntryIndex(entered), 2);
  const after = windowWith(["/profile/a", "/main/verses", "/verse/x/feed", "/verse/x/feed", "/main/verses"], 4);
  rememberVerseLeft(2, after);
  assert.deepEqual(backPastLeftVerse(after), { delta: -4 });
});

test("with nothing before the Verse but the same screen, Back leaves the app", () => {
  const after = windowWith(["/main/verses", "/verse/x/feed", "/main/verses"], 2);
  rememberVerseLeft(1, after);
  assert.deepEqual(backPastLeftVerse(after), { minimize: true });
});

test("a Verse left earlier, under the Hub, is skipped as well", () => {
  // Profile, Hub, Verse A, the Hub A was left to, Verse B, the Hub B was left to.
  const after = windowWith(["/profile/a", "/main/verses", "/verse/a/messages?channel=2", "/main/verses", "/verse/b/feed", "/main/verses"], 5);
  rememberVerseLeft(4, after);
  assert.deepEqual(backPastLeftVerse(after), { delta: -5 });
});

test("only the arrival entry skips; anywhere else Back is unchanged", () => {
  const after = windowWith(["/main/feed", "/main/verses", "/verse/x/feed", "/main/verses"], 3);
  rememberVerseLeft(2, after);
  const elsewhere = { ...after, navigation: { ...after.navigation, currentEntry: { url: "https://app.rorasocial.com/main/feed", index: 0, key: "k0" } } };
  assert.equal(backPastLeftVerse(elsewhere), null);
  assert.equal(backPastLeftVerse({}), null);
});

test("a Verse home absorbs Back and stops the edge swipe; a page above it does not", () => {
  let home = true;
  const release = registerNativeDismiss(() => {}, () => home);
  assert.equal(nativeBackGoesBack(), false);
  home = false;
  assert.equal(nativeBackGoesBack(), true);
  release();
  assert.equal(nativeBackGoesBack(), false);
});
