// Release 2.2.19k (owner, 19 Nov: P1–P4): up to three pinned Verse posts lead a profile's Verse post list, newest post
// first among them; with no server support the list keeps its order and nothing fails.
// Run: node --test src/main/contracts/profilePins.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildProfileVerseTimeline } from "../profileLibrary/profileVerseTimeline.js";
import {
  PROFILE_PIN_LIMIT,
  PROFILE_PIN_LIMIT_MESSAGE,
  countPinned,
  effectivePinnedAt,
  pinLimitReached,
  pinnedAtOf,
  profilePinErrorMessage,
  profilePinPath,
  setVersePostPinned,
} from "../profileLibrary/profilePins.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-11-19T12:00:00Z");
const post = (verseId, daysOld, pinnedAt = null) => ({
  verseId,
  createdAt: new Date(NOW - daysOld * DAY).toISOString(),
  publication: { audience: "public", followsVerseVisibility: true, status: "published", ...(pinnedAt ? { pinnedAt } : {}) },
});
const order = (rows) => rows.map((row) => row.verse.verseId);

test("without pins the list is unchanged: newest first, date separators as before", () => {
  const verses = [post(1, 40), post(2, 2), post(3, 60), post(4, 41)];
  const rows = buildProfileVerseTimeline(verses, NOW);
  assert.deepEqual(order(rows), [2, 1, 4, 3]);
  assert.deepEqual(rows.map((row) => row.pinned), [false, false, false, false]);
  assert.deepEqual(rows.map((row) => row.showCluster), [false, true, true, true]);
  assert.deepEqual(buildProfileVerseTimeline(verses, NOW, { isPinned: () => false }), rows);
});

test("pinned posts lead, newest post first among them; the rest follow in their own order", () => {
  const verses = [post(1, 40, "2026-11-18T10:00:00Z"), post(2, 2), post(3, 60, "2026-11-19T09:00:00Z"), post(4, 1), post(5, 10, "2026-11-01T00:00:00Z")];
  const rows = buildProfileVerseTimeline(verses, NOW, { isPinned: (verse) => Boolean(pinnedAtOf(verse)) });
  assert.deepEqual(order(rows), [5, 1, 3, 4, 2]);
  assert.deepEqual(rows.map((row) => row.pinned), [true, true, true, false, false]);
});

test("a pinned older post carries its date beside the card, never a separator over newer posts", () => {
  const verses = [post(1, 40, "2026-11-18T10:00:00Z"), post(2, 41), post(3, 2)];
  const rows = buildProfileVerseTimeline(verses, NOW, { isPinned: (verse) => Boolean(pinnedAtOf(verse)) });
  assert.deepEqual(order(rows), [1, 3, 2]);
  const [pinnedRow, , olderRow] = rows;
  assert.equal(pinnedRow.showCluster, false);
  assert.equal(pinnedRow.timeline.clusterKey, "");
  assert.ok(pinnedRow.timeline.inlineLabel, "the pinned post's date shows inline");
  assert.equal(olderRow.showCluster, true, "the first unpinned post with a date shows its own separator");
});

test("a payload without the field has no pins; aliases are read; a change made here wins", () => {
  assert.equal(pinnedAtOf(post(1, 3)), null);
  assert.equal(pinnedAtOf({ verseId: 1, publication: { pinnedAt: null } }), null);
  assert.equal(pinnedAtOf({ verseId: 1, publication: { pinnedAt: "not a date" } }), null);
  assert.ok(pinnedAtOf({ verseId: 1, pinnedAt: "2026-11-19T00:00:00Z" }));
  const verse = post(9, 3, "2026-11-19T00:00:00Z");
  assert.equal(effectivePinnedAt(verse, new Map([["9", null]])), null, "unpinned here");
  assert.ok(effectivePinnedAt(post(8, 3), new Map([["8", "2026-11-19T01:00:00Z"]])), "pinned here");
});

test("three pins is the limit; unpinning is always possible", () => {
  const verses = [post(1, 1, "2026-11-19T01:00:00Z"), post(2, 2, "2026-11-19T02:00:00Z"), post(3, 3), post(4, 4)];
  assert.equal(PROFILE_PIN_LIMIT, 3);
  assert.equal(countPinned(verses), 2);
  assert.equal(pinLimitReached(verses), false);
  assert.equal(pinLimitReached(verses, new Map([["3", "2026-11-19T03:00:00Z"]])), true);
  assert.equal(PROFILE_PIN_LIMIT_MESSAGE, "You can pin up to 3 posts.");
});

test("pin is PUT and unpin is DELETE on the post's pin route", async () => {
  const calls = [];
  const request = {
    put: async (path) => { calls.push(["put", path]); return { data: { publication: { pinnedAt: "2026-11-19T11:00:00Z" } } }; },
    delete: async (path) => { calls.push(["delete", path]); return { data: { publication: { pinnedAt: null } } }; },
  };
  assert.deepEqual(await setVersePostPinned(request, 318, true), { pinnedAt: "2026-11-19T11:00:00Z" });
  assert.deepEqual(await setVersePostPinned(request, 318, false), { pinnedAt: null });
  assert.deepEqual(calls, [["put", "/rora/main/profile/verses/318/pin"], ["delete", "/rora/main/profile/verses/318/pin"]]);
  assert.equal(profilePinPath("a/b"), "/rora/main/profile/verses/a%2Fb/pin");
  const bare = { put: async () => ({ data: {} }) };
  assert.ok((await setVersePostPinned(bare, 1, true)).pinnedAt, "an answer without a time still counts as pinned");
});

test("a refused pin says why in plain words", () => {
  const refused = (status, data = {}) => ({ response: { status, data } });
  assert.equal(profilePinErrorMessage(refused(409, { code: "profile_pin_limit" })), PROFILE_PIN_LIMIT_MESSAGE);
  assert.equal(profilePinErrorMessage(refused(404)), "Pinning isn't available yet.");
  assert.equal(profilePinErrorMessage(refused(404, { code: "not_found" })), "Couldn't pin this post. Try again.");
  assert.equal(profilePinErrorMessage(refused(500), false), "Couldn't unpin this post. Try again.");
  assert.equal(profilePinErrorMessage(new Error("offline")), "Couldn't pin this post. Try again.");
});

test("the post's ⋯ settings offer Pin / Unpin, errors are 5-second toasts, and a pinned card shows the pin", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const library = read("../profileLibrary/ProfileVerseLibrary.jsx");
  const card = read("../profileLibrary/VersePostPresentation.jsx");
  assert.match(library, /<strong>\{pinned \? "Unpin" : "Pin"\}<\/strong>/);
  assert.match(library, /showErrorToast\(PROFILE_PIN_LIMIT_MESSAGE, PROFILE_PIN_TOAST_ID\)/);
  assert.match(library, /onTogglePin=\{isOwner \? \(\) => togglePin\(verse\) : undefined\}/, "only the profile's owner can pin");
  assert.match(card, /<Pin className="main-profile-verse-pin" role="img" aria-label="Pinned" \/>/);
  assert.match(read("../profileLibrary/profileVerseLibrary.css"), /\.main-profile-verse-pin \{[^}]*height: 1em;/);
});
