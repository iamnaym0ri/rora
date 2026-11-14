// Release 2.2.18 (owner item 22): "shuffle on reload" for GET /rora/main/feed/joined-verses.
//
// The app sends no seed on a cold open (newest first, exactly as before) and a new positive 31-bit `seed` on every
// pull to refresh, then that same seed with every following page and re-read. With a seed:
//   - page 1 takes the whole over-fetched window (batchSize = limit * 2 admitted posts) plus the representative rows,
//     and mixes them: a seeded, recency-weighted order (recent posts weighted first, older and representative rows
//     can surface);
//   - every later page is exactly the raw segment it would be without a seed (so pages never overlap or skip), only
//     reordered by the same rule;
//   - the cursor is always the raw scan's position, never the mixed order, and it carries the seed and the
//     representative rows page 1 pulled forward from below the window (`r`), which later pages leave out;
//   - the same seed and posts give the same order (cards don't jump on a re-read); two seeds give two orders.
//
// Release 2.2.19 (owner item 11: "it should really shuffle all posts and bring about new ones or older ones"): with one
// dominant joined Verse the app has one bundle to shuffle, so what a reload changes is which posts page 1 holds, and it
// always held the newest 2x window. Now a seeded page 1 reads a deeper window (DEEP_WINDOW_PAGES x limit admitted
// posts) and DRAWS its posts from it (2 x limit, seeded weighted sampling with a flatter recency weight, tau =
// 2 x limit), so a reload can bring older posts. Its cursor starts at the top of the feed and names everything page 1
// showed; later pages are the raw newest-first scan from there, leaving those out (what page 1 skipped comes next, in
// order), so pages still never repeat or skip. A page drops from the cursor the ids its scan has passed.
// Pure: no I/O.
import { createHash } from "node:crypto";

export const FEED_SEED_MAX = 2 ** 31 - 1;
const SEED_RE = /^[1-9]\d{0,9}$/;
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?$/;
const ID_RE = /^\d+$/;
const AHEAD_RE = /^[0-9a-z]{1,13}$/;
/** At most this many already-shown ids ride in a cursor (a seeded page 1 and its representative rows). */
export const MAX_SHOWN_AHEAD = 160;
/** A seeded page 1 reads this many pages' worth of admitted posts, and draws two pages' worth from them. */
export const DEEP_WINDOW_PAGES = 6;

/** A valid seed (a positive 31-bit integer, as a number or a decimal string), or null. */
export function parseFeedSeed(raw) {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!SEED_RE.test(text)) return null;
  const seed = Number(text);
  return Number.isSafeInteger(seed) && seed >= 1 && seed <= FEED_SEED_MAX ? seed : null;
}

/** `ts|id` (today's cursor) or `ts|id|s<seed>[|r<id36.id36…>]` (a seeded one). Null when malformed. */
export function parseSeededCursor(raw) {
  if (typeof raw !== "string" || !raw) return null;
  const [ts, id, ...rest] = raw.split("|");
  if (!TS_RE.test(ts || "") || !ID_RE.test(id || "")) return null;
  const out = { ts, id, seed: null, shownAhead: [] };
  for (const part of rest) {
    if (part.startsWith("s")) out.seed = parseFeedSeed(part.slice(1));
    else if (part.startsWith("r")) {
      out.shownAhead = part.slice(1).split(".").filter((x) => AHEAD_RE.test(x)).slice(0, MAX_SHOWN_AHEAD)
        .map((x) => parseBase36(x).toString());
    } else return null;
  }
  return out;
}

function parseBase36(text) {
  let n = 0n;
  for (const ch of text) n = n * 36n + BigInt(parseInt(ch, 36));
  return n;
}

/** The cursor after `last` (the raw scan's last row): today's shape without a seed. */
export function seededCursor(last, seed, shownAhead = []) {
  if (!last) return null;
  const base = `${last.created_at}|${last.id}`;
  if (!parseFeedSeed(seed)) return base;
  const ahead = [...new Set(shownAhead.map(String))].filter((x) => ID_RE.test(x)).slice(0, MAX_SHOWN_AHEAD)
    .map((x) => BigInt(x).toString(36));
  return `${base}|s${seed}${ahead.length ? `|r${ahead.join(".")}` : ""}`;
}

/**
 * 2.2.19: the cursor for "from the top of the feed, leaving out what was shown": the newest scanned row with its id
 * one higher, so the raw scan `created_at < ts or (created_at = ts and id < id+1)` starts AT that row.
 */
export function topOfFeedCursor(newest, seed, shownAhead = []) {
  if (!newest || !parseFeedSeed(seed) || !ID_RE.test(String(newest.id ?? ""))) return null;
  return seededCursor({ created_at: newest.created_at, id: (BigInt(String(newest.id)) + 1n).toString() }, seed, shownAhead);
}

/**
 * 2.2.19: `take` posts drawn from `posts` (a deeper window, any order) by the seed: weighted sampling without
 * replacement (Efraimidis–Spirakis), w = exp(-rank / tau) over the raw newest-first rank, so newer posts are likelier
 * but older ones surface. Returns the drawn posts in their drawn (shuffled) order. Same seed and posts, same draw.
 */
export function seededDraw(posts, seed, { take = 30, tau = 60 } = {}) {
  const raw = [...(posts || [])].sort((a, b) => (isAfterInRawOrder(a, b) ? 1 : isAfterInRawOrder(b, a) ? -1 : 0));
  const t = Math.max(4, Number(tau) || 60);
  return raw
    .map((post, rank) => ({ post, rank, key: Math.log(seededUnit(seed, post.id)) / Math.exp(-rank / t) }))
    .sort((a, b) => b.key - a.key || a.rank - b.rank)
    .slice(0, Math.max(0, Number(take) || 0))
    .map((entry) => entry.post);
}

/** Whether post `a` sits after post `b` in the raw order (created_at desc, id desc). */
export function isAfterInRawOrder(a, b) {
  const at = String(a?.created_at || ""), bt = String(b?.created_at || "");
  if (at !== bt) return at < bt;
  return BigInt(String(a?.id ?? 0)) < BigInt(String(b?.id ?? 0));
}

/** Deterministic uniform (0,1) for one post under one seed. */
export function seededUnit(seed, key) {
  const digest = createHash("sha256").update(`rora-joined-feed|${seed}|${key}`).digest();
  return (digest.readUIntBE(0, 6) + 1) / (2 ** 48 + 2);
}

/**
 * The seeded, recency-weighted order of `posts` (Efraimidis–Spirakis weighted sampling without replacement): each
 * post's key is U^(1/w), with w = exp(-rank / tau), rank its place in the raw newest-first order and tau
 * 0.75 * limit. `pulledForward` posts (representative rows) count at most at rank `limit`, so they surface within the
 * page instead of always last. Ties break on the raw order.
 */
export function seededFeedOrder(posts, seed, { limit = 30, pulledForward = new Set() } = {}) {
  const raw = [...(posts || [])].sort((a, b) => (isAfterInRawOrder(a, b) ? 1 : isAfterInRawOrder(b, a) ? -1 : 0));
  const tau = Math.max(4, Number(limit) * 0.75);
  return raw
    .map((post, rank) => {
      const effective = pulledForward.has(String(post.id)) ? Math.min(rank, Number(limit)) : rank;
      return { post, rank, key: Math.log(seededUnit(seed, post.id)) / Math.exp(-effective / tau) };
    })
    .sort((a, b) => b.key - a.key || a.rank - b.rank)
    .map((entry) => entry.post);
}
