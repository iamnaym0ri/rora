// Refinement list 02 (owner, 22 Nov 2026): "u have to reload the whole verse for one post … all verse recipes".
//
// The server rings `verse.stats.changed` on `verse.stats:<verseId>` with `{ verseId, postId, surface, counts? }`:
// absolute counts, coalesced to one event a second per post. This hub is the one place an open Verse hears it.
//
//   · Every consumer of one Verse (its shell, its recipe's host, an open discussion, the Joined feed's open post)
//     shares one subscription; the last to leave closes it.
//   · With `counts`: applied in place at once (`apply`), never a list reload.
//   · Without `counts`: that one post is re-read (`read`), coalesced: a burst for one post is one read, and an event
//     that arrives while its read is running asks for exactly one more afterwards.
//   · The stream's first resync after subscribing only confirms the subscription (the Verse has just read what it
//     shows); a later one is a reconnect: every consumer re-reads what it shows, quietly, once. A return to the front
//     (`resume`) does the same. Both are throttled to one re-read per Verse in five seconds.
//
// Pure: the subscription, the apply and the read are handed in, so it runs under plain node.

const POST_ID = /^[1-9]\d{0,18}$/;
const VERSE_ID = /^[1-9]\d{0,18}$/;
const isCount = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const asCount = (value) => (isCount(value) ? value
  : value && typeof value === "object" && isCount(value.count) ? value.count : undefined);

/** The event's absolute counts, the fields it carries only; null when it carries none. */
export function liveStatsCounts(raw) {
  if (!raw || typeof raw !== "object") return null;
  const first = (...keys) => {
    for (const key of keys) {
      const value = asCount(raw[key]);
      if (value !== undefined) return value;
    }
    return undefined;
  };
  const counts = {
    // A Showcase star is the post's like (one engagement object, contract S1).
    likeCount: first("likeCount", "starCount", "reactionCount", "stars", "likes"),
    commentCount: first("commentCount", "comments"),
    shareCount: first("shareCount", "shares"),
    saveCount: first("saveCount", "saves"),
    viewCount: first("viewCount", "views"),
  };
  const present = Object.fromEntries(Object.entries(counts).filter(([, value]) => value !== undefined));
  return Object.keys(present).length ? present : null;
}

/** A delivered event for this Verse, or null when it is not one. */
export function verseStatsEvent(data, verseId) {
  if (!data || typeof data !== "object") return null;
  const verse = String(verseId ?? "");
  if (data.verseId != null && String(data.verseId) !== verse) return null;
  const postId = String(data.postId ?? "");
  if (!POST_ID.test(postId)) return null;
  return {
    verseId: verse, postId,
    surface: typeof data.surface === "string" ? data.surface : null,
    counts: liveStatsCounts(data.counts),
  };
}

/** The counts as a postStatsLink patch (recipe-stats vocabulary). Absolute, so `exact`. */
export function liveStatsPatch(counts) {
  if (!counts) return null;
  const patch = { exact: true };
  if (counts.likeCount !== undefined) patch.reactionCount = counts.likeCount;
  for (const field of ["commentCount", "shareCount", "saveCount", "viewCount"]) {
    if (counts[field] !== undefined) patch[field] = counts[field];
  }
  return patch;
}

/** The counts as the shared per-post count store's fields (verses/postCountsStore.js). */
export function storeCountFields(counts) {
  if (!counts) return {};
  return Object.fromEntries(["likeCount", "commentCount", "shareCount", "saveCount"]
    .filter((field) => counts[field] !== undefined).map((field) => [field, counts[field]]));
}

export const LIVE_READ_DELAY_MS = 200;
export const LIVE_REFRESH_THROTTLE_MS = 5000;

export function createVerseStatsHub({
  subscribe, apply, read, refreshAll = () => {}, onConfirm = () => {}, connected = () => true,
  delayMs = LIVE_READ_DELAY_MS, throttleMs = LIVE_REFRESH_THROTTLE_MS,
  setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id), now = () => Date.now(),
} = {}) {
  const verses = new Map();

  const notify = (entry, event) => {
    for (const consumer of [...entry.consumers]) {
      try { consumer.onPost?.(event); } catch { /* one consumer never stops another */ }
    }
  };

  const refreshShown = (entry) => {
    const at = now();
    if (at - entry.refreshedAt < throttleMs) return false;
    entry.refreshedAt = at;
    try { refreshAll(entry.verseId); } catch { /* quiet */ }
    for (const consumer of [...entry.consumers]) {
      try { void Promise.resolve(consumer.refreshShown?.()).catch(() => {}); } catch { /* quiet */ }
    }
    return true;
  };

  const runRead = async (entry, postId) => {
    const job = entry.reads.get(postId);
    if (!job || entry.closed) return;
    job.timer = null;
    job.running = true;
    let counts = null;
    try { counts = await read(postId, entry.verseId); } catch { counts = null; }
    job.running = false;
    if (entry.closed) return;
    if (counts) {
      const event = { verseId: entry.verseId, postId, surface: null, counts, read: true };
      try { apply(postId, counts, event); } catch { /* quiet */ }
      notify(entry, event);
    }
    if (job.again) {
      job.again = false;
      job.timer = setTimer(() => { void runRead(entry, postId); }, delayMs);
    } else entry.reads.delete(postId);
  };

  const queueRead = (entry, postId) => {
    let job = entry.reads.get(postId);
    if (!job) { job = { timer: null, running: false, again: false }; entry.reads.set(postId, job); }
    if (job.timer) return; // already waiting: this event joins it
    if (job.running) { job.again = true; return; }
    job.timer = setTimer(() => { void runRead(entry, postId); }, delayMs);
  };

  const handle = (entry, data) => {
    const event = verseStatsEvent(data, entry.verseId);
    if (!event) return;
    if (!event.counts) { queueRead(entry, event.postId); return; }
    try { apply(event.postId, event.counts, event); } catch { /* quiet */ }
    notify(entry, event);
  };

  return {
    attach(verseId, consumer = {}) {
      const id = String(verseId ?? "");
      if (!VERSE_ID.test(id)) return () => {};
      let entry = verses.get(id);
      if (!entry) {
        entry = { verseId: id, consumers: new Set(), reads: new Map(), resyncs: 0, refreshedAt: -Infinity, closed: false, subscription: null, live: false };
        verses.set(id, entry);
        const own = entry;
        entry.subscription = subscribe(id, {
          onChanged: (data) => handle(own, data),
          onResync: () => {
            own.resyncs += 1;
            own.live = true;
            // The first resync confirms the subscription; the Verse has just read what it shows. Only its counts are
            // read once (list 03 part 2: the count poll is a fallback from here on, see covering()).
            if (own.resyncs > 1) refreshShown(own);
            else { try { onConfirm(own.verseId); } catch { /* quiet */ } }
          },
          // The stream says whether the subscription stands: an event or a resync is SUBSCRIBED, a refusal is
          // CHANNEL_ERROR, a subscription that could not open is CLOSED.
          onStatus: (status) => {
            if (status === "SUBSCRIBED") own.live = true;
            else if (status === "CHANNEL_ERROR" || status === "CLOSED") own.live = false;
          },
        }) || null;
        if (entry.subscription?.ok === false) entry.live = false;
      }
      entry.consumers.add(consumer);
      const own = entry;
      return () => {
        own.consumers.delete(consumer);
        if (own.consumers.size || own.closed) return;
        own.closed = true;
        for (const job of own.reads.values()) if (job.timer) clearTimer(job.timer);
        own.reads.clear();
        try { own.subscription?.unsubscribe?.(); } catch { /* already closed */ }
        if (verses.get(own.verseId) === own) verses.delete(own.verseId);
      };
    },
    /** The app came back to the front: every open Verse re-reads what it shows, once. */
    resume() {
      let ran = 0;
      for (const entry of verses.values()) if (refreshShown(entry)) ran += 1;
      return ran;
    },
    openVerses() { return [...verses.keys()]; },
    /**
     * Refinement list 03 part 2: whether live stats cover what an open Verse shows: its subscription is confirmed and
     * still standing, and the stream is connected. With a `verseId`, that Verse only; without, any open Verse.
     */
    covering(verseId = null) {
      try { if (!connected()) return false; } catch { return false; }
      if (verseId != null) {
        const entry = verses.get(String(verseId));
        return Boolean(entry && !entry.closed && entry.live);
      }
      for (const entry of verses.values()) if (!entry.closed && entry.live) return true;
      return false;
    },
  };
}
