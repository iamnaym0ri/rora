// Release 2.2.19y (owner, 23 Nov): live counts for the built-in Verses' posts on the Joined feed (android).
// The server names the Verse whose `verse.stats:<id>` topic carries a post's counts in `packet.verse.statsVerseId`: the
// predefined row's id for a built-in Verse (Aesthetic etc.), the verseId for a user Verse. The feed card's
// `data-count-verse-id` and the open post take it first, then the identity's verseId; getPacketVerseIdentity is unchanged.
// Run: node --test src/main/contracts/refine2219yAndroid.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COUNTS_POLL_MS,
  LIVE_COUNTS_FALLBACK_MS,
  LIVE_STATS_MAX_VERSES,
  countReadDue,
  liveStatsVerseIds,
  packetStatsVerseId,
  visibleCountPosts,
} from "../feed/postCounts.js";
import { getPacketVerseIdentity, joinedVerseBundleKey } from "../feed/joinedVerseBundles.js";
import { createVerseStatsHub } from "../../verses/verseLiveStats.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const like = (postId) => ({ endpoint: `/rora/main/feed/posts/${postId}/like` });

// A built-in Verse's post as the Joined feed carries it: a verseKey, no numeric verseId.
const builtIn = (postId, statsVerseId) => ({
  packetId: `p${postId}`,
  verse: { verseKey: "aesthetics", slug: "aesthetics", verseName: "Aesthetic", verseId: null, isSelfVerse: false,
    ...(statsVerseId === undefined ? {} : { statsVerseId }) },
  nav: { verseKey: "aesthetics", params: {} },
  payload: { actions: [like(postId)], extra: {} },
});
// A user Verse's post: its numeric verseId (the server also sends statsVerseId equal to it from 2.2.19y on).
const userVerse = (postId, verseId, statsVerseId) => ({
  packetId: `p${postId}`,
  verse: { verseKey: "self", slug: `v${verseId}`, verseName: "A Verse", verseId, isSelfVerse: true,
    ...(statsVerseId === undefined ? {} : { statsVerseId }) },
  nav: { verseKey: "self", params: { verseId } },
  payload: { actions: [like(postId)], extra: {} },
});

// The feed's cards as FeedSection renders them: data-count-verse-id = packetStatsVerseId(packet) || undefined.
function renderedFeed(packets, { height = 300, viewport = { width: 384, height: 832 } } = {}) {
  const nodes = packets.map((packet, index) => {
    const verse = packetStatsVerseId(packet) || undefined;
    const top = index * height;
    return {
      dataset: { countPostId: packet.payload.actions[0].endpoint.split("/")[5], ...(verse === undefined ? {} : { countVerseId: String(verse) }) },
      getClientRects: () => [1],
      getBoundingClientRect: () => ({ top, bottom: top + height, left: 0, right: viewport.width }),
    };
  });
  return {
    viewport,
    root: { getClientRects: () => [1], closest: () => null, getBoundingClientRect: () => ({ top: 0, bottom: 99999, left: 0, right: viewport.width }), querySelectorAll: () => nodes },
  };
}

// The hook's subscription step (useVisiblePostCounts.js sync), with a recording hub.
function subscribeShown(packets, options) {
  const subs = [];
  const hub = createVerseStatsHub({
    subscribe: (id, handlers) => { const sub = { id, handlers, closed: false, unsubscribe() { this.closed = true; } }; subs.push(sub); return sub; },
    apply: () => {}, read: async () => null, connected: () => true,
  });
  const { root, viewport } = renderedFeed(packets, options);
  const posts = visibleCountPosts(root, viewport);
  const wanted = liveStatsVerseIds(posts);
  for (const id of wanted) hub.attach(id, {});
  return { hub, subs, posts, wanted };
}

test("2.2.19y: a built-in Verse post with statsVerseId is subscribed on verse.stats:<that id>", () => {
  const { subs, posts, wanted } = subscribeShown([builtIn("5440", "3"), builtIn("5439", "3")]);
  assert.deepEqual(posts, [{ postId: "5440", verseId: "3" }, { postId: "5439", verseId: "3" }]);
  assert.deepEqual(wanted, ["3"], "one Verse, one subscription");
  assert.deepEqual(subs.map((sub) => sub.id), ["3"]);
  // A number is taken too (the agreed field is a numeric string).
  assert.equal(packetStatsVerseId(builtIn("1", 3)), "3");
});

test("2.2.19y: a built-in Verse post without statsVerseId (or with an unusable one) is not subscribed and stays on 30 s", () => {
  for (const bad of [undefined, null, "", "0", "-3", "1.5", "aesthetics", "3x", {}, ["3"], true]) {
    assert.equal(packetStatsVerseId(builtIn("5440", bad)), null, `statsVerseId ${JSON.stringify(bad)}`);
  }
  const { subs, posts, wanted } = subscribeShown([builtIn("5440"), builtIn("5439", null)]);
  assert.deepEqual(posts, [{ postId: "5440", verseId: null }, { postId: "5439", verseId: null }], "still read: the post id is on the card");
  assert.deepEqual(wanted, []);
  assert.equal(subs.length, 0);
  // Not covered, so every timed tick reads it.
  assert.equal(countReadDue({ covered: false, lastReadAt: 0, now: COUNTS_POLL_MS }), true);
});

test("2.2.19y: user Verse packets are unchanged (same id, with or without statsVerseId; identity and bundle keys untouched)", () => {
  const before = (packet) => { const id = getPacketVerseIdentity(packet).verseId; return id ? String(id) : null; };
  const cases = [
    userVerse("10", 340), userVerse("11", 340, "340"), userVerse("12", "77"),
    { ...userVerse("13", 5), verse: { verseKey: "self", verseName: "V" }, nav: { params: { verseId: 5 } } },
    { ...userVerse("14", 6), verse: { verseKey: "self", verseName: "V" }, nav: {}, payload: { actions: [like("14")], extra: { verseId: "6" } } },
  ];
  for (const packet of cases) assert.equal(packetStatsVerseId(packet), before(packet), JSON.stringify(packet.verse));
  // A bad statsVerseId on a user Verse falls back to its verseId.
  assert.equal(packetStatsVerseId(userVerse("15", 340, "nope")), "340");
  // getPacketVerseIdentity stays a user-Verse reading: statsVerseId never makes a built-in post a user Verse.
  const identity = getPacketVerseIdentity(builtIn("5440", "3"));
  assert.equal(identity.verseId, null);
  assert.equal(identity.isSelfVerse, false);
  assert.equal(joinedVerseBundleKey(builtIn("5440", "3")), joinedVerseBundleKey(builtIn("5440")), "bundle keys unchanged");
  assert.match(joinedVerseBundleKey(builtIn("5440", "3")), /^k:aesthetics\|/);
  assert.match(joinedVerseBundleKey(userVerse("10", 340, "340")), /^v:340\|/);
});

test("2.2.19y: the 8-Verse cap holds with built-in and user Verses mixed, in screen order", () => {
  assert.equal(LIVE_STATS_MAX_VERSES, 8);
  const packets = [
    builtIn("1", "3"), userVerse("2", 340, "340"), builtIn("3", "3"), builtIn("4"), userVerse("5", 341),
    builtIn("6", "4"), userVerse("7", 342, "342"), userVerse("8", 343), userVerse("9", 344), builtIn("10", "5"),
    userVerse("11", 345), userVerse("12", 346),
  ];
  const { wanted, subs } = subscribeShown(packets, { height: 60 }); // all twelve on screen
  assert.deepEqual(wanted, ["3", "340", "341", "4", "342", "343", "344", "5"]);
  assert.equal(subs.length, 8, "past 8: not subscribed (its posts stay on 30 s)");
});

test("2.2.19y: the cadence holds: a confirmed built-in Verse's posts fall back to 60 s; refused or unconfirmed stay 30 s", () => {
  assert.equal(COUNTS_POLL_MS, 30_000);
  assert.equal(LIVE_COUNTS_FALLBACK_MS, 60_000);
  const { hub, subs } = subscribeShown([builtIn("5440", "3"), userVerse("10", 340, "340")]);
  assert.equal(hub.covering("3"), false, "not before the confirm");
  subs.find((sub) => sub.id === "3").handlers.onResync({});
  subs.find((sub) => sub.id === "340").handlers.onStatus("CHANNEL_ERROR");
  assert.equal(hub.covering("3"), true);
  assert.equal(hub.covering("340"), false, "a refused topic stays on 30 s");
  const reads = (covered) => {
    let last = null, n = 0;
    for (let t = 30_000; t <= 600_000; t += 30_000) {
      const jitter = (t / 30_000) % 2 ? 40 : -40;
      if (countReadDue({ covered, lastReadAt: last, now: t + jitter })) { last = t + jitter; n += 1; }
    }
    return n;
  };
  assert.equal(reads(hub.covering("3")), 10, "built-in, live: 60 s");
  assert.equal(reads(hub.covering("340")), 20, "refused: 30 s");
});

test("2.2.19y: the feed card and the open post take statsVerseId; the identity helper does not", () => {
  const feed = read("../sections/FeedSection.jsx");
  assert.match(feed, /data-count-post-id=\{packetCountPostId\(packet\) \|\| undefined\}\n\s*data-count-verse-id=\{packetStatsVerseId\(packet\) \|\| undefined\}/);
  assert.doesNotMatch(feed, /data-count-verse-id=\{getPacketVerseIdentity/);
  const open = read("../feed/PostOpenView.jsx");
  assert.match(open, /useVerseLiveStats\(\{ verseId: packetStatsVerseId\(packet\), enabled: Boolean\(livePostId\),/);
  assert.doesNotMatch(read("../feed/joinedVerseBundles.js"), /statsVerseId/);
});
