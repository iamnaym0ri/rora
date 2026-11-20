// Release 2.2.19k (owner, 19 Nov: P1–P4; contract S2): up to three pinned Verse posts lead a profile's Verse post
// list. The server marks each item `pinned` and sends pins first; the client follows, and its own pinned-first order is
// only the fallback for a pin changed on screen.
// Run: node --test src/main/contracts/profilePins.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildProfileVerseTimeline } from "../profileLibrary/profileVerseTimeline.js";
import {
  PROFILE_PIN_LIMIT,
  PROFILE_PIN_LIMIT_MESSAGE,
  countPinned,
  effectivePinned,
  itemPinned,
  overridesAfterPin,
  pinLimitMessage,
  pinLimitReached,
  profilePinErrorMessage,
  profilePinLimit,
  profilePinPath,
  setVersePostPinned,
} from "../profileLibrary/profilePins.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-11-19T12:00:00Z");
const post = (verseId, daysOld, pinned = false) => ({
  verseId,
  createdAt: new Date(NOW - daysOld * DAY).toISOString(),
  pinned,
  pinnedAt: pinned ? "2026-11-18T10:00:00Z" : null,
});
const order = (rows) => rows.map((row) => row.verse.verseId);
const byFlag = { isPinned: (verse) => itemPinned(verse) };

test("without pins the list is unchanged: newest first, date separators as before", () => {
  const verses = [post(1, 40), post(2, 2), post(3, 60), post(4, 41)];
  const rows = buildProfileVerseTimeline(verses, NOW);
  assert.deepEqual(order(rows), [2, 1, 4, 3]);
  assert.deepEqual(rows.map((row) => row.showCluster), [false, true, true, true]);
  assert.deepEqual(buildProfileVerseTimeline(verses, NOW, byFlag), rows);
});

test("the server's first page (pins first, newest Verse first) keeps its order", () => {
  // As S2 sends it: the pinned items first, newest first, then the rest.
  const firstPage = [post(5, 10, true), post(1, 40, true), post(3, 60, true), post(4, 1), post(2, 2)];
  const rows = buildProfileVerseTimeline(firstPage, NOW, byFlag);
  assert.deepEqual(order(rows), [5, 1, 3, 4, 2]);
  assert.deepEqual(rows.map((row) => row.pinned), [true, true, true, false, false]);
});

test("a pin changed on screen moves the post up at once (the fallback order agrees with the server's)", () => {
  const verses = [post(4, 1), post(2, 2), post(1, 40, true)];
  const pinnedHere = new Map([["2", true]]);
  const rows = buildProfileVerseTimeline(verses, NOW, { isPinned: (verse) => effectivePinned(verse, pinnedHere) });
  assert.deepEqual(order(rows), [2, 1, 4]);
});

test("a pinned older post carries its date beside the card, never a separator over newer posts", () => {
  const rows = buildProfileVerseTimeline([post(1, 40, true), post(2, 41), post(3, 2)], NOW, byFlag);
  assert.deepEqual(order(rows), [1, 3, 2]);
  assert.equal(rows[0].showCluster, false);
  assert.ok(rows[0].timeline.inlineLabel);
  assert.equal(rows[2].showCluster, true);
});

test("the item's `pinned` flag decides; `pinnedAt` alone counts only without a flag; a change here wins", () => {
  assert.equal(itemPinned({ pinned: true, pinnedAt: null }), true);
  assert.equal(itemPinned({ pinned: false, pinnedAt: "2026-11-18T10:00:00Z" }), false);
  assert.equal(itemPinned({ pinnedAt: "2026-11-18T10:00:00Z" }), true);
  assert.equal(itemPinned({}), false, "a payload without pins has none");
  assert.equal(effectivePinned(post(9, 3, true), new Map([["9", false]])), false);
  assert.equal(effectivePinned(post(8, 3), new Map([["8", true]])), true);
});

test("the limit is content.pinLimit (3), said in the server's words", () => {
  const verses = [post(1, 1, true), post(2, 2, true), post(3, 3), post(4, 4)];
  assert.equal(PROFILE_PIN_LIMIT, 3);
  assert.equal(profilePinLimit(undefined), 3);
  assert.equal(profilePinLimit(5), 5);
  assert.equal(countPinned(verses), 2);
  assert.equal(pinLimitReached(verses, null, 3), false);
  assert.equal(pinLimitReached(verses, new Map([["3", true]]), 3), true);
  assert.equal(PROFILE_PIN_LIMIT_MESSAGE, "You can pin up to 3 Verse posts. Unpin one first.");
  assert.equal(pinLimitMessage(3), PROFILE_PIN_LIMIT_MESSAGE);
});

test("pin is PUT and unpin is DELETE; the server's pins list updates every post on screen", async () => {
  const calls = [];
  const request = {
    put: async (path) => { calls.push(["put", path]); return { data: { ok: true, pinned: true, pins: [318, "40"] } }; },
    delete: async (path) => { calls.push(["delete", path]); return { data: { ok: true, pinned: false, pins: ["40"] } }; },
  };
  const pinned = await setVersePostPinned(request, 318, true);
  assert.deepEqual(pinned, { pinned: true, pins: ["318", "40"] });
  assert.deepEqual(await setVersePostPinned(request, 318, false), { pinned: false, pins: ["40"] });
  assert.deepEqual(calls, [["put", "/rora/main/profile/verses/318/pin"], ["delete", "/rora/main/profile/verses/318/pin"]]);
  assert.equal(profilePinPath("a/b"), "/rora/main/profile/verses/a%2Fb/pin");
  const onScreen = [post(318, 1), post(40, 2, true), post(7, 3, true)];
  const next = overridesAfterPin(new Map(), onScreen, 318, pinned);
  assert.deepEqual([...next.entries()].sort(), [["318", true], ["40", true], ["7", false]].sort(), "a pin the server dropped shows dropped");
  assert.deepEqual([...overridesAfterPin(new Map(), onScreen, 318, { pinned: true, pins: null }).entries()], [["318", true]]);
});

test("a refused pin says why: the server's userMessage first", () => {
  const refused = (status, data = {}) => ({ response: { status, data } });
  assert.equal(profilePinErrorMessage(refused(409, { code: "PIN_LIMIT_REACHED", userMessage: "You can pin up to 3 Verse posts. Unpin one first." })), "You can pin up to 3 Verse posts. Unpin one first.");
  assert.equal(profilePinErrorMessage(refused(409, { code: "PIN_LIMIT_REACHED" })), PROFILE_PIN_LIMIT_MESSAGE);
  assert.equal(profilePinErrorMessage(refused(404, { code: "NOT_PUBLISHED" })), "This Verse isn't published on your profile anymore.");
  assert.equal(profilePinErrorMessage(refused(403, { code: "NOT_OWNER" })), "Only the profile's owner can pin its Verse posts.");
  assert.equal(profilePinErrorMessage(refused(404)), "Pinning isn't available yet.");
  assert.equal(profilePinErrorMessage(refused(500), false), "Couldn't unpin this post. Try again.");
  assert.equal(profilePinErrorMessage(new Error("offline")), "Couldn't pin this post. Try again.");
});

test("the post's ⋯ settings offer Pin / Unpin, errors are 5-second toasts, the limit is the profile's", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const library = read("../profileLibrary/ProfileVerseLibrary.jsx");
  const card = read("../profileLibrary/VersePostPresentation.jsx");
  assert.match(library, /<strong>\{pinned \? "Unpin" : "Pin"\}<\/strong>/);
  assert.match(library, /showErrorToast\(pinLimitMessage\(pinCap\), PROFILE_PIN_TOAST_ID\)/);
  assert.match(library, /showErrorToast\(profilePinErrorMessage\(error, pinning, pinCap\), PROFILE_PIN_TOAST_ID\)/);
  assert.match(library, /onTogglePin=\{isOwner \? \(\) => togglePin\(verse\) : undefined\}/, "only the profile's owner can pin");
  assert.match(read("../sections/ProfileSection.jsx"), /pinLimit=\{profile\.content\?\.pinLimit\}/);
  assert.match(card, /<Pin className="main-profile-verse-pin" role="img" aria-label="Pinned" \/>/);
  assert.match(read("../profileLibrary/profileVerseLibrary.css"), /\.main-profile-verse-pin \{[^}]*height: 1em;/);
});
