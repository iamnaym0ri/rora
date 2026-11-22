// RORA REALTIME GATEWAY — FROZEN PUBLIC CONTRACT
// ============================================================================
// The browser's entire realtime vocabulary. Everything here is what Codex
// migrates against, so it changes by explicit decision and never as a side
// effect of an implementation edit.
//
// The governing rule, inherited from the Media Gateway: the browser talks to
// Rora, and Rora talks to the infrastructure. A browser must never need to know
//
//     the Supabase Realtime hostname, the anon key, a Supabase JWT,
//     a Postgres table name, or the private data-plane host
//
// in order to learn that something changed.
//
// TRANSPORT: Server-Sent Events, plus ordinary HTTP for subscription changes.
//
// That is a deliberate choice over WebSocket, on three grounds:
//
//   1. Security. A WebSocket `upgrade` bypasses the ENTIRE Express middleware
//      chain — helmet, CORS, the CSRF double-submit guard, `sessionTimeout` and
//      `emergencyMiddleware` all fail to run. Every one of those would have had
//      to be re-implemented by hand at the upgrade boundary. SSE is plain HTTP,
//      so the hardened boundary applies by construction, and a subscription
//      change is a POST that carries the existing CSRF token — strictly more
//      protection than the current Supabase socket has.
//   2. Shape. Browser realtime is receive-only today: nine subscription call
//      sites, one broadcast receive, and ZERO client sends. That is exactly what
//      SSE is. A bidirectional need later is served by SSE + HTTP mutations,
//      which is the shape this contract already has.
//   3. Deployment. `ws` is present in node_modules only through `vitest`, a
//      devDependency. A production `npm ci --omit=dev` would not install it, so
//      building the gateway on it would be a latent crash.
//
// One stream per tab carries every topic that tab is subscribed to, matching the
// single multiplexed socket the Supabase client uses today.

export const REALTIME_PROTOCOL_VERSION = 1;

export const REALTIME_ROUTE_MOUNT = "/rora/realtime";
export const REALTIME_STREAM_PATH = "/v1/stream";
export const REALTIME_SUBSCRIBE_PATH = "/v1/subscriptions";
export const REALTIME_HEALTH_PATH = "/v1/health";

// ─── Frames ──────────────────────────────────────────────────────────────────
// SSE named events. `ev` is the only one that carries product meaning; the rest
// are connection lifecycle.
export const FRAME = Object.freeze({
  READY: "ready",       // { protocolVersion, connectionId, heartbeatSeconds, limits }
  EVENT: "ev",          // { topic, event, at, data? }
  SUBSCRIBED: "subscribed",   // { topics: [...], refused: [{ topic, code }] }
  RESYNC: "resync",     // { topic, reason } — "you may have missed something; reread"
  ERROR: "error",       // { code, message }
  HEARTBEAT: "hb",      // {} — also keeps proxies from idling the connection out
});

// ─── Semantic events ─────────────────────────────────────────────────────────
// Product vocabulary. No table name is a public contract; `verse_chat_messages`
// is `verse.chat.changed` and nothing in the browser needs to know otherwise.
export const EVENT = Object.freeze({
  INBOX_CHANGED: "inbox.changed",
  MESSAGES_UNREAD_CHANGED: "messages.unread.changed",
  MESSAGES_THREAD_CHANGED: "messages.thread.changed",
  MESSAGES_THREAD_MESSAGE: "messages.thread.message",
  PROFILE_ACTIVITY_CHANGED: "profile.activity.changed",
  VERSE_CONFIG_INVALIDATED: "verse.config.invalidated",
  VERSE_CHAT_CHANGED: "verse.chat.changed",
  VERSE_PRESENCE_CHANGED: "verse.presence.changed",
  // 2.2.19k (client contract S5, owner brief H2): a post's screening finished.
  POSTS_PUBLICATION_CHANGED: "posts.publication.changed",
  VERSE_FEED_CHANGED: "verse.feed.changed",
  // REFINEMENT List 01 S2: someone in a Main thread started or stopped typing (see below).
  MESSAGES_TYPING: "messages.typing",
  // REFINEMENT List 02 S1: a Verse post's stats changed (see below).
  VERSE_STATS_CHANGED: "verse.stats.changed",
  // REFINEMENT List 03 part 2: this account's incoming/active Main calls changed (see below).
  CALLS_INCOMING_CHANGED: "calls.incoming.changed",
  // REFINEMENT List 03 part 2: one of this account's held texts was decided (see below).
  HELD_TEXT_CHANGED: "held.text.changed",
});

// ─── Payload discipline ──────────────────────────────────────────────────────
// A DOORBELL says "something changed, reread from the authoritative endpoint".
// CONTENT carries an application object the UI may render directly.
//
// Nine of the ten flows are doorbells, and that is not laziness — it is the
// property that makes the whole gateway safe to drop events from. A dropped
// doorbell costs one refetch; a dropped content frame would cost correctness.
//
// Only ONE flow carries content: an inbound message on an open Main thread,
// where the extra round trip is the product's core latency. Even there the
// payload is a Rora application message, never a Postgres row.
export const PAYLOAD_KIND = Object.freeze({ DOORBELL: "doorbell", CONTENT: "content" });

// ─── 2.2.19k: publication events (client contract S5) ────────────────────────
// Added by decision, release 2.2.19k (owner brief H2: "add a automatic reload
// whenever posts are done getting screened"). Both are DOORBELLS: their data
// names which post changed and to what, so the client knows what to refetch,
// and nothing else. No body, no media, no reason code, no column name.
//
//   posts.publication.changed  → the poster only, on the self-scoped topic
//     `posts.publication`: { postId, verseId|null, surface, state }
//   verse.feed.changed         → the Verse's members, on `verse.feed:<verseId>`,
//     only when a post members may see became published:
//     { verseId, postId, state: "published" }
//
// Ids are strings. `state` is the post's EFFECTIVE publication state, as every
// read decides it (moderation readFilter): a reader that refetches sees exactly
// that. Both are emitted by the API's drainer of the database outbox that
// migration 63 fills in the same transaction as every moderation decision.
// ─── REFINEMENT List 01 S2: typing (ephemeral, never stored) ─────────────────
// `POST /rora/main/messages/threads/:threadId/typing` { typing } publishes
//   messages.typing  on `messages.typing:<threadId>`, to each other participant
//   (audienceUserId), never to a pair where either side blocked or restricted the other:
//   { threadId, userId, displayName, typing, expiresInMs: 6000 }
// Ids are strings; displayName is the sender's Main name as DMs show it, or null
// (never a username or email). A client shows "typing" until `typing: false`,
// the next ping, or expiresInMs passes, whichever comes first. A dropped frame
// costs nothing: the indicator expires on its own.
// Its own topic on purpose: installed store builds treat every unknown event on
// `messages.thread:<id>` as a doorbell and refetch the thread, so typing must
// never reach that topic. Subscribing needs the same authority as that topic.
export const TYPING_EXPIRES_IN_MS = 6000;

// ─── REFINEMENT List 02 S1: live post stats inside a Verse ──────────────────
// Owner, 21 Nov 2026: "you have to reload the whole Verse" to see a new star,
// comment or view. Every stat write on a post in a Verse publishes
//   verse.stats.changed  on `verse.stats:<verseId>`, to whoever may read that
//   Verse's posts (the verse.feed audience: its owner, or an active member
//   with a canonical role):
//   { verseId, postId, surface, counts? }
// - Ids are strings; `surface` is POST_SURFACE (showcase_work | reader_work |
//   verse_post). Only posts members are listed (visibility public, followers or
//   members; a Reader work not archived; not held or removed) are announced.
// - Writers: stars and likes (every like route), comments created, edited or
//   deleted (Verse, Showcase, Reader and the Joined feed routes), views
//   (record_post_view), shares (in-app, external, public link opens), Reader
//   saves and board saves, and moderation decisions on a comment.
// - Coalesced per post (List 02 follow-up 2): the first change goes out at once
//   (leading edge); changes in the next second fold into one trailing event
//   read when it is sent, so it carries the latest values. At most one event
//   per post per second per API instance.
// - `counts` is ABSOLUTE and keyed by the engagement object's member names
//   (postEngagement.buildEngagement): stars | likes | comments | views | saves
//   | shares, each the value of `engagement.<key>.count` (a verse_post read
//   names them like_count, comment_count, view_count, save_count, share_count).
//   A count is present only when it is the same for every viewer: views and
//   shares always (they are the post's own counters); stars, likes, comments
//   and Reader saves only while none of the people behind them is in a block
//   (the engagement read hides a blocked person's like, comment or save from
//   the other side, so such a count differs by viewer). An absent key means
//   "re-read this post"; `counts` itself is absent when no count qualifies or
//   the read failed. Never a "by me" flag, never a person.
// - Its own topic on purpose: installed builds reload the whole list on any
//   event on `verse.feed:<id>`, so stats never go there.

// ─── REFINEMENT List 03 part 2: calls (a doorbell for the incoming-call poll) ──
// `GET /rora/main/calls/incoming` was 47% of all GETs (a poll every few seconds
// on every open app). Every change to a Main call's ring publishes
//   calls.incoming.changed  on the SELF-SCOPED topic `calls.incoming`, to each
//   account it concerns (audienceUserId):
//   { callId, threadId, state }
// - Ids are strings (either may be null in a future resync-style event; never
//   today). `state` is the call's lifecycle state after the change, exactly as
//   the reads report it (CALL_STATE): ringing | waiting | answered | ended.
// - A ring starting (POST /calls/create, a new call) goes to the people it rings
//   only: the thread's other members. Never to the caller, never to anyone else.
// - Answer, decline, cancel, hang-up, miss (the unanswered deadline) and the
//   provider ending the call go to every member of the thread, caller included,
//   so `GET /calls/incoming` and `GET /calls/active` both reread on it.
// - Each recipient passes the same gates as `GET /calls/incoming` (thread
//   membership, the contact boundary and the minor rule); a member who may not
//   see the call gets nothing.
// - Main calls only (the scope `GET /calls/incoming` covers). A doorbell: the
//   client rereads the endpoint; it never renders from the payload alone. A
//   dropped event costs nothing worse than today's poll interval.
// Installed builds do not subscribe to this topic and keep polling, unaffected.
export const CALL_STATE = Object.freeze({
  RINGING: "ringing",
  WAITING: "waiting",
  ANSWERED: "answered",
  ENDED: "ended",
});

// ─── REFINEMENT List 03 part 2: held texts (a doorbell for the held-text poll) ─
// When moderation decides one of this account's held texts (released, refused,
// release_failed, expired or unresolved), the sender's notice path
// (heldTextService.notifySender) publishes
//   held.text.changed  on the SELF-SCOPED topic `held.text`, to the sender only:
//   { heldId, state }
// - `heldId` is the held item's id as GET /rora/main/held-text lists it, a
//   string; `state` is its decided state (HELD_TEXT_STATE). A doorbell: reread
//   GET /rora/main/held-text (or /held-text/:heldId). A notice the job re-sends
//   rings again; a reread is idempotent. The sender's own withdraw does not ring
//   (the device that withdrew already knows).
export const HELD_TEXT_STATE = Object.freeze({
  RELEASED: "released",
  REFUSED: "refused",
  RELEASE_FAILED: "release_failed",
  EXPIRED: "expired",
  UNRESOLVED: "unresolved",
});

export const POST_PUBLICATION_STATE = Object.freeze({
  PUBLISHED: "published",
  HELD: "held",
  REMOVED: "removed",
});

export const POST_SURFACE = Object.freeze({
  SHOWCASE_WORK: "showcase_work",
  READER_WORK: "reader_work",
  VERSE_POST: "verse_post",
  MAIN_POST: "main_post",
});

// ─── Topic grammar ───────────────────────────────────────────────────────────
// `<flow>` or `<flow>:<param>[:<param>]`. Flow names are semantic; parameters
// are identities the caller already possesses (a thread it is in, a Verse it is
// looking at). Nothing here is a capability: possession of a topic string grants
// nothing, because every subscription is authorized against live domain state.
export const TOPIC = Object.freeze({
  INBOX: "inbox",
  MESSAGES_UNREAD: "messages.unread",
  MESSAGES_THREAD: "messages.thread",
  LOOKINTO_THREAD: "lookinto.thread",
  PROFILE_ACTIVITY: "profile.activity",
  VERSE_CONFIG: "verse.config",
  VERSE_CHAT: "verse.chat",
  VERSE_PRESENCE: "verse.presence",
  POSTS_PUBLICATION: "posts.publication",   // 2.2.19k: self-scoped, the poster's own posts
  VERSE_FEED: "verse.feed",                 // 2.2.19k: <verseId>, the Verse's members
  MESSAGES_TYPING: "messages.typing",       // List 01 S2: <threadId>, the Main thread's participants
  VERSE_STATS: "verse.stats",               // List 02 S1: <verseId>, whoever may read the Verse's posts
  CALLS_INCOMING: "calls.incoming",         // List 03 part 2: self-scoped, this account's calls
  HELD_TEXT: "held.text",                   // List 03 part 2: self-scoped, this account's held texts
});

const TOPIC_SHAPES = Object.freeze({
  [TOPIC.INBOX]: 0,
  [TOPIC.MESSAGES_UNREAD]: 0,
  [TOPIC.PROFILE_ACTIVITY]: 0,
  [TOPIC.MESSAGES_THREAD]: 1,
  [TOPIC.LOOKINTO_THREAD]: 1,   // <threadId> — thread membership needs no Verse
  [TOPIC.VERSE_CONFIG]: 1,
  [TOPIC.VERSE_CHAT]: 2,        // <verseId>:<scopeKey>
  [TOPIC.VERSE_PRESENCE]: 2,    // <verseId>:<scopeKey>
  [TOPIC.POSTS_PUBLICATION]: 0,
  [TOPIC.VERSE_FEED]: 1,        // <verseId>
  [TOPIC.MESSAGES_TYPING]: 1,   // <threadId>
  [TOPIC.VERSE_STATS]: 1,       // <verseId>
  [TOPIC.CALLS_INCOMING]: 0,
  [TOPIC.HELD_TEXT]: 0,
});

const PARAM_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
export const MAX_TOPIC_LENGTH = 320;

/**
 * Parse a topic string into `{ flow, params }`, or null.
 *
 * Strict by construction: an unknown flow, a wrong parameter count, an empty
 * parameter or a character outside the allowlist is refused here, before any
 * authorization code sees it. A caller can therefore never smuggle a filter, a
 * table name or a path through a topic.
 */
export function parseTopic(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > MAX_TOPIC_LENGTH) return null;

  const firstColon = raw.indexOf(":");
  const flow = firstColon < 0 ? raw : raw.slice(0, firstColon);
  const expected = TOPIC_SHAPES[flow];
  if (expected === undefined) return null;

  if (expected === 0) return firstColon < 0 ? { flow, params: [], topic: raw } : null;
  if (firstColon < 0) return null;

  const params = raw.slice(firstColon + 1).split(":");
  if (params.length !== expected) return null;
  for (const param of params) {
    if (!PARAM_RE.test(param)) return null;
  }
  return { flow, params, topic: raw };
}

/** Build a canonical topic string. The single minting path, server and client. */
export function buildTopic(flow, ...params) {
  const expected = TOPIC_SHAPES[flow];
  if (expected === undefined || params.length !== expected) return null;
  const parts = params.map((p) => String(p ?? "").trim());
  if (parts.some((p) => !PARAM_RE.test(p))) return null;
  return expected === 0 ? flow : `${flow}:${parts.join(":")}`;
}

// ─── Refusal vocabulary ──────────────────────────────────────────────────────
// A refused subscription says why only in terms the caller already knows.
// `FORBIDDEN` covers both "you may not" and "it does not exist" so a topic
// cannot be used to enumerate threads, Verses, rooms or channels.
export const SUB_ERROR = Object.freeze({
  INVALID_TOPIC: "invalid_topic",
  FORBIDDEN: "forbidden",
  LIMIT_EXCEEDED: "limit_exceeded",
  UNAVAILABLE: "unavailable",
});

export const STREAM_ERROR = Object.freeze({
  UNAUTHENTICATED: "unauthenticated",
  UNKNOWN_CONNECTION: "unknown_connection",
  CONNECTION_LIMIT: "connection_limit",
  ORIGIN_REFUSED: "origin_refused",
});

// ─── Bounds ──────────────────────────────────────────────────────────────────
// Every one of these exists so an abandoned tab, a slow client or a hostile one
// costs a fixed, known amount of memory and CPU.
function bounded(name, fallback, min, max) {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(raw)));
}

export function realtimeLimits() {
  return Object.freeze({
    // Topics one stream may hold. A busy tab needs inbox + unread + activity +
    // one thread + one Verse chat + presence + config + publication + feed +
    // stats ≈ 10.
    maxTopicsPerConnection: bounded("RORA_REALTIME_MAX_TOPICS", 48, 4, 512),
    // Streams one account may hold. Several tabs is ordinary; a hundred is not.
    maxConnectionsPerUser: bounded("RORA_REALTIME_MAX_CONNECTIONS_PER_USER", 8, 1, 64),
    // Streams this instance will hold at all.
    maxConnections: bounded("RORA_REALTIME_MAX_CONNECTIONS", 5000, 16, 100_000),
    // Frames buffered for one slow client before the connection is told to
    // resync instead. Small on purpose: nine of ten flows are doorbells, so
    // dropping and asking for a reread is both cheap and correct.
    maxQueuedFrames: bounded("RORA_REALTIME_MAX_QUEUED_FRAMES", 64, 8, 1024),
    heartbeatSeconds: bounded("RORA_REALTIME_HEARTBEAT_SECONDS", 25, 5, 120),
    // A stream is closed after this long so a load balancer never has to, and so
    // a rolling deploy drains predictably. The browser reconnects on its own.
    maxConnectionSeconds: bounded("RORA_REALTIME_MAX_CONNECTION_SECONDS", 900, 60, 3600),
  });
}

/** Is the gateway switched on? Off by default — this phase ships behind a flag. */
export function realtimeEnabled() {
  const raw = String(process.env.RORA_REALTIME_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}
