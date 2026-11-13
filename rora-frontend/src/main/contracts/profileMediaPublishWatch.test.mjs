// Release 2.2.17 (owner item 21): the owner's profile picks up newly published pictures by itself.
import test from "node:test";
import assert from "node:assert/strict";
import {
  PROFILE_MEDIA_WATCH_LIMIT_MS, changedProfileVisuals, checkingProfileSlots, profileMediaRecheckDelay, withPublishedProfileVisuals,
} from "../utils/profileMediaPublishWatch.js";

const view = (state) => ({ admission: { state, since: null }, review: { stage: "automated" } });

test("only slots under the automatic check are waited for", () => {
  assert.deepEqual(checkingProfileSlots({ pfp: view("checking"), banner: view("awaiting_review"), background: view("refused") }), ["pfp"]);
  assert.deepEqual(checkingProfileSlots({ pfp: view("released") }), []);
  assert.deepEqual(checkingProfileSlots(undefined), []);
  assert.deepEqual(checkingProfileSlots("nonsense"), []);
});

test("re-reads at 1.5 s, 3 s, 5 s, then every 5 s, for about a minute", () => {
  const waits = [];
  let elapsed = 0;
  for (let attempt = 0; ; attempt++) {
    const delay = profileMediaRecheckDelay(attempt, elapsed);
    if (delay === null) break;
    waits.push(delay);
    elapsed += delay;
  }
  assert.deepEqual(waits.slice(0, 5), [1500, 3000, 5000, 5000, 5000]);
  assert.ok(elapsed <= PROFILE_MEDIA_WATCH_LIMIT_MS && elapsed > PROFILE_MEDIA_WATCH_LIMIT_MS - 5000, String(elapsed));
});

test("the pictures to load first are the new, non-empty URLs only", () => {
  const current = { core: { profilePicture: "https://m/a.jpg" }, banner: { bannerPicture: "https://m/b.jpg", backgroundImage: "" } };
  const next = { core: { profilePicture: "https://m/a2.jpg" }, banner: { bannerPicture: "https://m/b.jpg", backgroundImage: "https://m/c.jpg" } };
  assert.deepEqual(changedProfileVisuals(current, next), ["https://m/a2.jpg", "https://m/c.jpg"]);
  assert.deepEqual(changedProfileVisuals(current, current), []);
  assert.deepEqual(changedProfileVisuals(current, { core: {}, banner: {} }), []);
});

test("a fresh read changes only the pictures and the pending view; loaded posts stay", () => {
  const items = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const current = {
    core: { userId: 5, name: "N", profilePicture: "a" }, banner: { bannerPicture: "b", backgroundImage: "c", extra: 1 },
    content: { items }, savedContent: { items: [] }, pendingMedia: { pfp: view("checking") },
  };
  const next = { core: { userId: 5, name: "stale?", profilePicture: "a2" }, banner: { bannerPicture: "b", backgroundImage: "c2" }, content: { items: [{ id: 1 }] } };
  const merged = withPublishedProfileVisuals(current, next);
  assert.equal(merged.content.items, items);
  assert.equal(merged.core.name, "N");
  assert.deepEqual([merged.core.profilePicture, merged.banner.bannerPicture, merged.banner.backgroundImage, merged.banner.extra], ["a2", "b", "c2", 1]);
  assert.equal("pendingMedia" in merged, false);
  assert.deepEqual(withPublishedProfileVisuals(current, { ...next, pendingMedia: { banner: view("checking") } }).pendingMedia, { banner: view("checking") });
  assert.equal(withPublishedProfileVisuals(null, next), null);
});
