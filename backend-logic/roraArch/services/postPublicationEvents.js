// POST PUBLICATION EVENTS (release 2.2.19k, owner brief H2, client contract S5)
// ============================================================================
// Owner, 19 Nov: "when i posted a work and it was still being proccessed and it
// was blank i had to exit and re enter for the verse to update so add a
// automatic reload whenever posts are done getting screened".
//
// A held post is decided where no request is waiting: the embed worker's scan,
// a person in the portal, the Reader work-file release in the database. None of
// them could tell the app. Migration 63 records every change of a post's
// EFFECTIVE publication state (published | held | removed) in
// `post_publication_events`, in the same transaction as the moderation write,
// whoever made it. This loop drains that outbox onto the realtime stream:
//
//   posts.publication.changed  → the poster (self-scoped `posts.publication`):
//                                { postId, verseId|null, surface, state }
//   verse.feed.changed         → the Verse's members (`verse.feed:<verseId>`),
//                                only for a post now published that members may
//                                list: { verseId, postId, state: "published" }
//
// Both are doorbells: the app refetches the post or the list, and those reads
// apply every filter. A lost event costs a pull-to-refresh, never correctness,
// so a row is marked emitted once its emits have been handed to the bus.
//
// Every instance runs it: rows are leased under FOR UPDATE SKIP LOCKED, so two
// instances never take the same row, and a crashed lease is re-offered after it
// expires (at most 10 offers). It never throws into the API: every failure is
// logged and retried on a later tick, and a schema without migration 63 is read
// as "not installed yet" and checked again every 5 minutes.
import { randomUUID } from "node:crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { isMissingSchemaObject } from "../../shared/schemaCapabilities.js";
import { emitPostPublicationChanged, emitVerseFeedChanged } from "../../realtimeArch/realtimeEmit.js";
import { POST_PUBLICATION_STATE, POST_SURFACE } from "../../realtimeArch/realtimeContract.js";

/** The outbox functions this API calls (PLATFORM_SWEEP_2026-11-19_63_post_publication_events.sql). */
export const PUBLICATION_EVENTS_RPC = Object.freeze({
  // (p_owner text, p_limit int = 50, p_lease_seconds int = 30) → SETOF post_publication_events
  //   due rows (not emitted, lease free or expired, fewer than 10 offers), leased to p_owner, attempts + 1.
  claim: "claim_post_publication_events_v1",
  // (p_owner text, p_ids bigint[]) → integer — the owner's leased rows, marked emitted.
  complete: "complete_post_publication_events_v1",
  // (p_limit int = 1000) → integer — emitted rows older than a day, undelivered ones older than 7 days, deleted.
  prune: "prune_post_publication_events_v1",
});

const LEASE_SECONDS = 30;
const INTERVAL_MS = 2_000;
const PRUNE_EVERY_MS = 10 * 60_000;
const MISSING_SCHEMA_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 30_000;
const ID_RE = /^[1-9][0-9]{0,17}$/;
// The visibilities the Showcase and Reader runtimes list to a member who is not the owner
// (showcaseRuntimeService.visibilitiesFor("member"), readerRuntimeService.baseReaderWorksQuery).
const MEMBER_VISIBILITIES = new Set(["public", "followers", "members"]);
const STATES = new Set(Object.values(POST_PUBLICATION_STATE));
// Only what the event needs; `metadata` carries the surface markers.
const POST_COLUMNS = "id, user_id, verse_id, verse_type, visibility, metadata";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const idOf = (value) => (value != null && ID_RE.test(String(value).trim()) ? String(value).trim() : null);

async function checked(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** The post's Verse id, or null for a Main post (or a legacy template-literal `verse_id`, which names no Verse). */
export function verseIdOf(post) {
  return idOf(post?.verse_id);
}

/**
 * Which list shows this post, by the runtimes' own predicates:
 *   showcase_work  metadata.showcase.kind = "work"   (showcaseRuntimeService WORK_PREDICATE)
 *   reader_work    metadata.reader                   (readerRuntimeService: reader.kind = "work")
 *   verse_post     any other post in a Verse
 *   main_post      a post with no Verse
 */
export function postSurface(post) {
  const metadata = isObject(post?.metadata) ? post.metadata : {};
  if (isObject(metadata.showcase) && metadata.showcase.kind === "work") return POST_SURFACE.SHOWCASE_WORK;
  if (isObject(metadata.reader) && (metadata.reader.kind == null || metadata.reader.kind === "work")) return POST_SURFACE.READER_WORK;
  if (post?.verse_id != null && String(post.verse_id).trim()) return POST_SURFACE.VERSE_POST;
  if (post?.verse_type != null && String(post.verse_type).trim()) return POST_SURFACE.VERSE_POST;
  return POST_SURFACE.MAIN_POST;
}

/**
 * Would a member who is not the owner see this post in the Verse's list?
 * Its visibility is one members are shown, and a Reader work is not archived.
 * (Moderation is the event's own state; the feed read applies the rest.)
 */
export function visibleToMembers(post) {
  if (!MEMBER_VISIBILITIES.has(String(post?.visibility ?? "").trim())) return false;
  const reader = isObject(post?.metadata) && isObject(post.metadata.reader) ? post.metadata.reader : null;
  return !(reader && reader.archivedAt != null && String(reader.archivedAt).trim() !== "");
}

/** The events for one outbox row, given its post as it is now. */
export function publicationEventsFor(row, post) {
  const postId = idOf(row?.post_id);
  const state = String(row?.state || "");
  if (!postId || !STATES.has(state) || !post || idOf(post.id) !== postId) return { poster: null, feed: null };
  const verseId = verseIdOf(post);
  const userId = idOf(post.user_id);
  const poster = userId ? { userId, postId, verseId, surface: postSurface(post), state } : null;
  const feed = state === POST_PUBLICATION_STATE.PUBLISHED && verseId && visibleToMembers(post) ? { verseId, postId } : null;
  return { poster, feed };
}

export const defaultEmitters = Object.freeze({ emitPostPublicationChanged, emitVerseFeedChanged });

/**
 * Claim one batch, emit it, mark it emitted.
 *
 * Within a batch only a post's LATEST transition is announced: an app that
 * refetches once sees the current state, and a post decided twice in two
 * seconds does not ring twice. Every claimed row is completed, announced or
 * not. A failed claim or post read throws to the loop and the lease expires,
 * so the rows are offered again; a failed completion is logged, and the rows
 * are offered (and announced) again after the lease, which a doorbell allows.
 */
export async function drainPublicationEvents({
  db = supabase, owner = randomUUID(), limit = 50, emitters = defaultEmitters, log = logger,
} = {}) {
  const claimed = await checked(db.rpc(PUBLICATION_EVENTS_RPC.claim, { p_owner: owner, p_limit: limit, p_lease_seconds: LEASE_SECONDS }));
  const rows = (Array.isArray(claimed) ? claimed : claimed ? [claimed] : [])
    .filter((row) => row && row.id != null)
    .sort((a, b) => Number(a.id) - Number(b.id));
  const result = { claimed: rows.length, announced: 0, doorbells: 0, skipped: 0, superseded: 0 };
  if (!rows.length) return result;

  const latest = new Map();
  for (const row of rows) {
    const postId = idOf(row.post_id);
    if (!postId) { result.skipped += 1; continue; }
    if (latest.has(postId)) result.superseded += 1;
    latest.set(postId, row);
  }
  const posts = latest.size
    ? await checked(db.from("rora_posts").select(POST_COLUMNS).in("id", [...latest.keys()].map(Number)))
    : [];
  const byId = new Map((Array.isArray(posts) ? posts : []).map((post) => [idOf(post?.id), post]));

  for (const [postId, row] of latest) {
    const { poster, feed } = publicationEventsFor(row, byId.get(postId));
    // Deleted since (nothing to refetch), or a post with no owner to tell.
    if (!poster && !feed) { result.skipped += 1; continue; }
    if (poster) { emitters.emitPostPublicationChanged(poster); result.announced += 1; }
    if (feed) { emitters.emitVerseFeedChanged(feed); result.doorbells += 1; }
  }

  const { error } = await db.rpc(PUBLICATION_EVENTS_RPC.complete, { p_owner: owner, p_ids: rows.map((row) => Number(row.id)) });
  if (error) {
    log.warn({ context: "posts.publication", err: error, claimed: rows.length },
      "Publication events were emitted but not marked; they are offered again after the lease");
  }
  return result;
}

// ─── The loop ────────────────────────────────────────────────────────────────

/**
 * Start the drain loop in this process: every ~2 s, up to `maxBatchesPerTick`
 * batches, plus a prune every 10 minutes. `RORA_POST_PUBLICATION_EVENTS=false`
 * turns it off. Returns `{ tick, wake, stop }`; nothing here throws.
 */
export function startPostPublicationEvents({
  enabled = String(process.env.RORA_POST_PUBLICATION_EVENTS || "").trim().toLowerCase() !== "false",
  db = supabase, emitters = defaultEmitters, intervalMs = INTERVAL_MS, batch = 50, maxBatchesPerTick = 4,
  pruneEveryMs = PRUNE_EVERY_MS, log = logger, now = () => Date.now(), owner = `api-${randomUUID()}`,
} = {}) {
  if (!enabled) return { enabled: false, tick: async () => null, wake() {}, stop() {} };
  let running = false, stopped = false, wakeRequested = false, timer = null;
  let failures = 0, backoffUntil = 0, warnedMissing = false, lastPrune = now();

  const delay = () => {
    if (now() < backoffUntil) return Math.max(intervalMs, backoffUntil - now());
    return failures ? Math.min(MAX_BACKOFF_MS, intervalMs * 2 ** Math.min(failures, 8)) : intervalMs;
  };
  const schedule = (ms = delay()) => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void tick(); }, ms);
    timer.unref?.();
  };

  // Retention is housekeeping: its failure is logged and never slows the drain.
  async function prune() {
    if (now() - lastPrune < pruneEveryMs) return;
    lastPrune = now();
    try {
      const { data, error } = await db.rpc(PUBLICATION_EVENTS_RPC.prune, { p_limit: 1000 });
      if (error) throw error;
      if (Number(data) > 0) log.info({ context: "posts.publication", pruned: Number(data) }, "Publication events pruned");
    } catch (error) {
      log.warn({ context: "posts.publication", err: error }, "Publication events prune failed; it runs again later");
    }
  }

  async function tick() {
    if (stopped) return null;
    if (running) { wakeRequested = true; return null; }
    running = true;
    const total = { claimed: 0, announced: 0, doorbells: 0, skipped: 0, superseded: 0 };
    try {
      for (let i = 0; i < maxBatchesPerTick && !stopped; i += 1) {
        const result = await drainPublicationEvents({ db, owner, limit: batch, emitters, log });
        for (const key of Object.keys(total)) total[key] += result[key] || 0;
        if (result.claimed < batch) break;
      }
      await prune();
      failures = 0;
      warnedMissing = false;
      if (total.claimed) log.debug({ context: "posts.publication", ...total }, "Publication events drained");
    } catch (error) {
      if (isMissingSchemaObject(error)) {
        backoffUntil = now() + MISSING_SCHEMA_MS;
        if (!warnedMissing) log.warn({ context: "posts.publication" }, "Publication events outbox is not in this schema (migration 63); checking again later");
        warnedMissing = true;
      } else {
        failures += 1;
        // Once, then every 30th consecutive failure, so a long outage is visible without flooding the log.
        if (failures === 1 || failures % 30 === 0) {
          log.warn({ context: "posts.publication", err: error, failures }, "Publication events drain failed; it retries");
        }
      }
    } finally {
      running = false;
      if (wakeRequested) { wakeRequested = false; schedule(0); } else schedule();
    }
    return total;
  }

  const handle = {
    enabled: true,
    tick,
    wake() { if (now() >= backoffUntil) schedule(0); },
    stop() { stopped = true; clearTimeout(timer); },
  };
  schedule(Math.min(intervalMs, 1_000));
  return handle;
}
