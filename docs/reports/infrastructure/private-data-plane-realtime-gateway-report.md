# Rora Private Data Plane — Delegated Image Closure + Realtime Gateway

**Date:** 2026-08-30
**Phase:** Private Data Plane, nuanced slice 2 (Step 1 preflight + Step 2 Realtime)
**Executor:** Claude Opus
**Status:** **GREEN — Realtime contract frozen**
**Production changes:** none. No Railway env, no frontend env, no DNS, no Tailscale, no credential rotation, no cutover.

---

## Executive Summary

**Step 1** closed the last place a signed Storage URL reached a browser. The
Showcase Work-image gate was answering `302` with the Storage URL in a `Location`
header — easy to miss, because nothing in the response *body* mentions Storage.
For a private object that handed the browser a bearer credential that outlived
the visibility check which produced it. Three routes had this shape; all three
now stream through the frozen `streamStorageObject()` after the same domain
authority, re-run per byte request. **13/13 live checks**, including a real
revocation and a real moderation hide, both restored and re-verified.

**Step 2** replaced browser-direct Supabase Realtime with a Rora-owned contract.
The browser opens one **Server-Sent Events** stream on its ordinary session
cookie and subscribes to **semantic topics** — `inbox`, `messages.thread:<id>`,
`verse.chat:<verseId>:<scope>`. There is no Supabase hostname, no anon key, no
JWT, and no table name anywhere in the public contract.

Three decisions carry this phase.

**SSE, not WebSocket.** A WebSocket `upgrade` bypasses the *entire* Express
middleware chain — helmet, CORS, the CSRF double-submit guard, `sessionTimeout`
and `emergencyMiddleware` — every one of which would have had to be
re-implemented by hand at the upgrade boundary. SSE keeps the hardened boundary
by construction. Proven on the booted server: the subscription POST answers
`{"code":"csrf_invalid"}`, i.e. Rora's CSRF guard is protecting a realtime
operation that Supabase's socket never had. Two supporting facts: browser
realtime is **receive-only** today (nine subscriptions, zero client sends), and
`ws` reaches `node_modules` only through `vitest`, a devDependency — a production
`npm ci --omit=dev` would not install it.

**Doorbell by default.** Nine of the ten flows carry no payload; the client is
told which topic changed and rereads the endpoint that was already
authoritative. That is what makes the gateway safe to drop events from under
backpressure — a dropped doorbell costs one refetch — and it means a realtime bug
can never show a viewer data they are not entitled to. Only one flow carries
content: an inbound message on an open Main thread, where the round trip is the
product's core latency, and even there the payload is a Rora application message,
never a Postgres row.

**A subscription is a lease, not a grant.** Authorization runs at subscribe time
*and* on a recurring sweep, so a revoked membership stops delivery within one
sweep instead of when the tab closes. This is the realtime counterpart of the
Media Gateway rule that a private byte route re-runs its authority on every
request. Proven live by deleting a real participant row: the sweep dropped the
subscription, a subsequent event reached nobody, and the row was restored and
re-verified.

The gateway is a **security improvement**, not a port. Three activity flows
currently subscribe with **no server-side filter at all**, scoped only by RLS;
`verse_chat_presence` is subscribed with no filter under a policy that admits
anyone holding any subaccount of the same verse type. The gateway refuses to fan
out on those terms.

Verification: **29/29** contract, **17/17** realtime live against the real
database, **13/13** delegated-image live, and the Media Gateway's **36/36 +
23/23** still green. The contract test caught a real backpressure bug — a frame
was dequeued before the write and therefore lost whenever the socket applied
backpressure.

Shipped **off**: `RORA_REALTIME_ENABLED` and `VITE_RORA_REALTIME` both default to
false, and every existing poll and Supabase path is untouched.

---

## Program State Consumed

- `docs/parking2.md` — this brief.
- `docs/reports/infrastructure/private-data-plane-recon.md` — the ten-flow
  topology and backend coverage matrix.
- `docs/reports/infrastructure/private-data-plane-media-gateway-report.md` — the
  frozen media contract, which this phase reuses and does not modify.
- `docs/reports/infrastructure/private-data-plane-security-closure-report.md` —
  Codex's closure, GREEN; untouched here.

The media contract was treated as frozen. `streamStorageObject()`, the public
reference format, Resource Core authority and Channel Hub authority were reused
verbatim; Step 1 added a `…Target` resolver beside an existing `…Access` one
rather than changing either.

---

## Coordination With Codex

`git status` / `git diff` before every edit. Codex's media projection work is
visibly landing — `inboxModel.js` now calls `canonicalizeMediaDeep`/
`canonicalizeMediaUrl`, the inverse this phase's predecessor introduced — and
none of it was touched, reverted or reformatted.

Collision avoidance was deliberate:

- **New modules first.** All gateway logic is in `backend-logic/realtimeArch/`
  and two new frontend files. Nothing in `mediaArch/` changed.
- **Emitters hooked at MODEL choke points**, not in the service files Codex is
  projecting: `inboxModel`, `messageSignalModel`, `messagingModel`, `verseModel`,
  plus `invalidationBroadcast` and `reliableSendService`. Each is a single
  fire-and-forget line after a durable write, far from any media-shaping hunk.
- **`verseService.js` was left alone** in Step 2. Its chat/presence emit points
  are enumerated for Codex rather than taken.

One shared file was edited twice for good reason: `package.json` (four npm
scripts) and `server.js`/`routes.js` (mount + lifecycle). No conflict occurred.
**No collision was found, so no work was stopped.**

---

## Preflight Step 1 — Delegated Image Authority Closure

### The runtime path, traced

```text
<img src={workImageSrc(work.image)}>            image.kind === "resource"
        │                                        → a backend gate PATH, resolved
        ▼                                          against the API origin
GET /verses/:id/showcase/works/:workId/image     requireAuth + rate limit
        │
        ▼
resolveShowcaseRuntimeAuthority  → fetchWorkRow  → evaluateSelfVersePostVisibility
        │                          (Verse predicate shares the lookup, so a
        │                           guessed cross-Verse id is indistinguishable
        │                           from a missing one)
        ▼
resolveDelegatedImageAccess      exact Verse · image · Showcase authority marker
        │                        · active · moderation-clean
        ▼
sendImageAccess → res.redirect(302, access.url)   ◄── THE LEAK
```

**Yes, it reached a browser.** The signed Storage URL travelled as a `Location`
header, and the browser then connected to Storage directly.

**Three routes had this shape, not one:**

| Route | Auth | Authority |
|---|---|---|
| `GET /verses/:id/showcase/works/:workId/image` | `requireAuth` | Work row |
| `GET /verses/showcase/public/:slug/works/:workId/image` | `optionalAuth` | Work row via public slug context |
| `GET /verses/:id/resources/:resourceId/renditions/:renditionKey` | `requireAuth` | Resource Core |

The third was already half-closed by the media phase — `getResourceAccess` now
returns a Rora URL — so it was redirecting to a Rora route. It was converted
anyway: a redirect hop is wasted, and a gate that streams cannot drift back.

### What changed

`resolveDelegatedImageTarget()` sits beside `resolveDelegatedImageAccess()` with
byte-identical checks in the same order, returning object coordinates instead of
a URL. `getShowcaseWorkImageTarget()` / `getPublicShowcaseWorkImageTarget()` do
the same for the recipe layer. `sendImageAccess` became `streamImageAccess`,
delegating to the frozen `streamStorageObject()`. HEAD is registered on all
three. `resolveDelegatedImageAccess` is retained — it is the tested minting path
and still right for a server-side caller.

**Work authority did not move into `mediaArch`,** and no replacement token was
issued. The two deliberate headers were preserved exactly — `private, no-store`
(or `private, max-age=60` on the public wall) and
`Cross-Origin-Resource-Policy: cross-origin`, the latter because helmet's global
`same-origin` default would otherwise stop the app origin's `<img>` from using an
authorized response at all.

### Proof — 13/13 live

Against real data (Work 2898 in Verse 214, a **private** `image/png` cover):
bytes SHA256-identical to Storage; no redirect; no Storage host, bucket, key or
`token=` anywhere in the response; content type from the resource row; GET/HEAD;
Range → 206; outsider refused; unauthenticated refused; cross-Verse and missing
answer identically; **hiding the Work denies the outsider on the very next byte
request**; **a moderated cover goes dark without saying why**; a replayed gate
path grants an outsider nothing; extra query parameters are inert. Both mutations
were restored, and the restoration itself asserted.

The one contract test that pinned the redirect was strengthened rather than
deleted: it now asserts the gate **streams**, that `redirect` is never called, and
that the bucket/key reach the streamer instead of the wire.

---

## Realtime Target Architecture

```text
BROWSER
  │  EventSource, session cookie, no token of any kind
  │  GET  /rora/realtime/v1/stream?topics=…      one stream per tab
  │  POST /rora/realtime/v1/subscriptions        full-set replace, CSRF-guarded
  ▼
api.rorasocial.com  ── helmet · CORS · session · sessionTimeout · CSRF · emergency
  │
  ├── realtimeRoutes    SSE framing, heartbeat, bounded lifetime
  ├── realtimeHub       connections · subscriptions · bounded queues · AUTHORITY SWEEP
  ├── realtimeTopics    per-flow authorization → the DOMAIN's own authority
  ├── realtimeBus       local delivery + Redis pub/sub across instances
  └── realtimeEmit      semantic emitters called after a durable write
  │
══════════════ PRIVATE TRUST BOUNDARY ══════════════
  │
  └── (no browser path) Supabase Realtime is no longer part of the browser contract
```

Events are **application-emitted**: the backend already owns every write, so no
change-data-capture relay is needed and Supabase Realtime disappears from the
browser's world entirely rather than being proxied.

---

## Focused Realtime Recon

Re-traced from runtime code, not filenames. The findings that shaped the design:

1. **All ten flows share ONE Supabase socket and ONE `setAuth` slot.** Only the
   messages adapter ever mints a token; verse chat, presence and config
   invalidation subscribe with whatever is on the socket — the **anon key**, if
   the messages adapter never ran.
2. **`clearRealtimeToken` has zero callers.** After logout the previous
   account's JWT stays on that shared socket until it expires, and its refresh
   timer keeps firing. The gateway has no token to leak and `closeRealtime()`
   ends the stream.
3. **Only 3 of 10 consumers use the payload at all** — Main thread INSERT,
   friend activity, connector activity. The other seven ignore it and refetch.
4. **Three activity flows subscribe with NO server-side filter**, relying
   entirely on RLS, while their HTTP reads apply real privacy filters
   (friendship, blocks, per-field visibility).
5. **Two flows are dead today.** `verse_chat_messages` RLS joins
   `verse_chat_memberships`, which is **empty**; `verse_chat_presence` has RLS
   enabled **with no policies**. Both report `SUBSCRIBED` and deliver nothing,
   which is why their fast polls never stand down.
6. **Presence has no TTL column.** "Active" means `last_seen_at` inside a
   60-second read window, and the read additionally re-filters through live
   membership because the table has no `verse_id`.
7. **`main_messages` already has a `since` cursor** returning ascending appends —
   the cheapest correct catch-up primitive, and the reason no replay log is
   needed.
8. **No WebSocket or SSE server existed.** `app.listen()` returns `httpServer`;
   `sessionMiddleware` is a named module-scope const; `shutdown()` has a
   10-second force-exit that an open SSE response would hit every deploy.

---

## Public Protocol Decision

**Server-Sent Events + HTTP subscription mutations.**

| Criterion | SSE (chosen) | WebSocket |
|---|---|---|
| Middleware | helmet, CORS, session, `sessionTimeout`, **CSRF**, emergency all run | `upgrade` bypasses **all** of them |
| Current shape | receive-only — exactly SSE | bidirectional, unused |
| Auth | session cookie, `withCredentials` | manual session resolution at upgrade |
| Reconnect | browser-native, with backoff | hand-rolled |
| Dependency | none | `ws`, present only via a **devDependency** |
| Bidirectional later | SSE + HTTP POST (already the shape) | native |

The deciding argument is the first row, and it is not theoretical: on the booted
server the subscription POST returns `{"code":"csrf_invalid"}`. A realtime
operation is now CSRF-protected, which the Supabase socket never was.

HTTP/1.1's six-connection limit does not bite: one multiplexed stream per tab,
and production is TLS/HTTP-2.

---

## Authentication

The Rora session cookie, and nothing else.

- `requireAuth` on all three routes — the same middleware every other endpoint
  uses, including its account-moderation block check.
- `withCredentials: true` on `EventSource`. `rorasocial.com` →
  `api.rorasocial.com` is same-site, and the production cookie is
  `SameSite=None; Secure`, so the handshake carries the session in both
  production and local dev (verified: anonymous stream → **401**).
- **No new browser-visible credential.** `realtimeTokenService` still exists for
  the Supabase path during rollout and becomes dead once migration completes.
- A connection id is **not** a capability: a POST whose `connectionId` belongs to
  another account is answered `409`, identical to an unknown connection.

---

## Semantic Topic Contract — FROZEN

```
GET  /rora/realtime/v1/stream[?topics=a,b,c]
POST /rora/realtime/v1/subscriptions   { connectionId, topics: [...] }
GET  /rora/realtime/v1/health
```

Frames (SSE event names): `ready`, `ev`, `subscribed`, `resync`, `error`, `hb`.

Topic grammar: `<flow>` or `<flow>:<param>[:<param>]`, parameters matching
`[A-Za-z0-9_.:-]{1,128}`, wrong arity refused, unknown flow refused. **There is
no `subscribe(table, filter)`.** A client cannot express a column, a predicate or
a schema — `main_messages`, `thread_id=eq.1` and `*` are all `invalid_topic`,
proven live.

| Topic | Params | Authority |
|---|---|---|
| `inbox` | — | self (topic *is* the caller) |
| `messages.unread` | — | self |
| `profile.activity` | — | self |
| `messages.thread:<threadId>` | 1 | `main_message_participants` via `getThreadForUser` |
| `lookinto.thread:<threadId>` | 1 | `dm_members` ∩ caller's active subaccounts |
| `verse.config:<verseId>` | 1 | `getInvalidationCapability` (owner + capability + flag) |
| `verse.chat:<verseId>:<room-N\|chan-N>` | 2 | `resolveChannelHubChatAuthority` (`read`) |
| `verse.presence:<verseId>:<room-N\|chan-N>` | 2 | `resolveChannelHubChatAuthority` (`presence`) |

Refusals are `invalid_topic`, `forbidden`, `limit_exceeded`, `unavailable`.
"You may not" and "it does not exist" both answer `forbidden`, so a topic cannot
enumerate threads, Verses or rooms — proven live by comparing a real forbidden
thread with a nonexistent one.

The scope key names *which* coordinate it is (`room-9` vs `chan-7`), because
guessing is how a room id ends up being checked as a channel id.

---

## Per-Flow Contract Matrix

| # | Semantic flow | Current Supabase mechanism | New Rora topic → event | Authority | Payload | Resync source | Migrated? |
|---|---|---|---|---|---|---|---|
| 1 | Owner config invalidation | `broadcast` on an opaque HMAC capability topic | `verse.config:<id>` → `verse.config.invalidated` | `getInvalidationCapability` (owner + flag) | **doorbell** + `configRevision` only | `/config-core/invalidation-capability` + config refetch | **emitter wired**; client adapter ready |
| 2 | Main inbox | `postgres_changes` INSERT `inbox_events` `user_id=eq.` | `inbox` → `inbox.changed` | self (audience-scoped) | **doorbell** | `/inbox/unread-count`, `/inbox` | **emitter wired**; adapter ready |
| 3 | Message unread signal | `postgres_changes` INSERT `message_unread_signals` | `messages.unread` → `messages.unread.changed` | self | **doorbell** | `/messages/unread-summary` | **fully migrated** (client + server) |
| 4 | Main thread messages | `postgres_changes` `*` `main_messages` `thread_id=eq.` | `messages.thread:<id>` → `messages.thread.message` / `.changed` | `main_message_participants` | **CONTENT** (Rora message) on insert; doorbell on edit/delete | `/messages/threads/:id` (`since` cursor) | **emitter wired**; adapter ready |
| 5 | Look Into DM thread | `postgres_changes` `*` `dm_messages` `thread_id=eq.` | `lookinto.thread:<id>` → `messages.thread.changed` | `dm_members` ∩ own subaccounts | **doorbell** | `/messages/look-into/thread` (cursor) | **emitter wired**; adapter ready |
| 6 | Friend activity | `postgres_changes` INSERT, **no filter** (RLS only) | `profile.activity` → `profile.activity.changed` | self | **doorbell** *(was content)* | `/profile/:id/activity` — applies the real privacy filter | emitter **not** wired — Codex |
| 7 | Connector activity | `postgres_changes` INSERT, **no filter** | `profile.activity` → `profile.activity.changed` | self | **doorbell** *(was content)* | `/connectors/activity` | emitter **not** wired — written by an out-of-process poller |
| 8 | Verse activity | `postgres_changes` INSERT, **no filter** | `profile.activity` → `profile.activity.changed` | self | **doorbell** | `/profile/:id/activity` | emitter **not** wired — Codex |
| 9 | Verse chat messages | `postgres_changes` `*` `verse_chat_messages` | `verse.chat:<verseId>:<scope>` → `verse.chat.changed` | `resolveChannelHubChatAuthority` read | **doorbell** | `/verses/chat/messages` | **emitter wired** (reliable send); legacy path → Codex |
| 10 | Verse chat presence | `postgres_changes` `*` `verse_chat_presence`, **no filter** | `verse.presence:<verseId>:<scope>` → `verse.presence.changed` | `resolveChannelHubChatAuthority` presence | **doorbell** | `/verses/chat/active` (60 s window + membership re-filter) | emitter **not** wired — Codex |

**Flows 6, 7 and 8 change from content to doorbell.** That is a deliberate
strengthening. Today the browser receives raw rows scoped only by RLS with no
server-side filter; the authoritative reads apply friendship, block-list and
per-field visibility rules. Routing through the read means the gateway *cannot*
fan out an actor's row to a viewer the HTTP path would have hidden it from. The
cost is one debounced refetch on a low-volume feed that already polls every 30 s.

---

## Authority Model

Every authorizer calls the authority that already owns the question — it
re-derives nothing:

- `messages.thread` → `messagingModel.getThreadForUser` (opens with the
  participant lookup; `null` means not a participant)
- `lookinto.thread` → `verseModel.getDmThreadMemberSubAccIds` intersected with
  the caller's own active subaccounts. Asked this way it needs **no Verse
  coordinate**, which removes the self-verse `verseId` ambiguity from the topic
  grammar entirely.
- `verse.chat` / `verse.presence` → `resolveChannelHubChatAuthority`, the same
  chokepoint every HTTP chat read uses: Verse active, room/channel cross-binding,
  active membership, role, private-room membership (404-not-403 on purpose), and
  the read/presence policy.
- `verse.config` → `getInvalidationCapability`, owner-gated and flag-gated,
  failing closed.
- Self-scoped topics carry **no parameter at all** — there is no id to forge, and
  the hub keys delivery on the connection's own account.

`realtimeHub.js` contains no domain import and no authority token; the contract
test asserts both.

**The sweep.** `sweepAuthority()` re-checks every live subscription on a timer
(default 60 s, bounded 15–600). An `unavailable` verdict is explicitly *not*
treated as revocation, or a database blip would become a mass unsubscribe — also
tested.

---

## Private Event Ingestion

**Application-emitted (option B), by choice.** The backend owns every write, so a
change-data-capture relay would add a moving part and keep Supabase Realtime in
the architecture. Emitting where the write happens removes it.

Every emitter obeys two rules, both tested: **nothing throws** (a `sendMessage`
must never fail because a notification could not be delivered) and **doorbell by
default**. A content emit whose row cannot be shaped degrades to a doorbell
rather than sending half a message.

Wired at model choke points, after the durable write:

| Emitter | Site |
|---|---|
| `emitInboxChanged` | `inboxModel.createInboxEvent` — one point for ~19 emitters |
| `emitMessagesUnreadChanged` | `messageSignalModel.signalUnread` |
| `emitMainThreadMessage` | `messagingModel.addMessageInDb` — send **and** forward |
| `emitLookIntoThreadChanged` | `verseModel.insertDmMessage` |
| `emitVerseChatChanged` | `reliableSendService` — after commit, skipped on idempotent replay |
| `emitVerseConfigInvalidated` | `invalidationBroadcast.broadcastVerseConfigInvalidation` — **beside** the Supabase broadcast, so both transports run through the whole rollout |

---

## Multi-Instance Strategy

One Redis channel, `rora:realtime:v1`, carrying `{from, topic, event, data,
audienceUserId}`. Each instance publishes and subscribes; frames tagged with the
originating instance id are not re-delivered locally. Fan-out is O(instances),
not O(topics), and each instance filters against the subscriber map it must
consult anyway.

| Scenario | Behaviour |
|---|---|
| Client on instance 1, event on instance 2 | Redis carries it; instance 1 delivers |
| No `REDIS_URL` | Single-instance fan-out. Clients on this instance work; others fall back to polling and reads, which are authoritative. Reported as `bus.multiInstance: false` — **surfaced, not hidden** |
| Redis drops mid-flight | Local delivery is unaffected: `emit()` calls `publishLocal` **first and unconditionally**; the hop is best-effort |
| Rolling deploy | `drainAll()` sends every client a `resync` and closes the stream. `server.close()` does **not** end an SSE response, so without this every deploy would hit the 10-second force-exit |
| Subscribe POST lands on the wrong instance | `409` → client reopens the stream with topics on the URL. Self-healing, no cross-instance command routing |

Its own ioredis connections, never the rate limiter's: a `SUBSCRIBE`d connection
enters subscriber mode and can no longer serve `INCR`/`EXPIRE`. Sharing it would
silently break rate limiting.

---

## Reconnect / Resync

There is **no replay log, and none is needed** — every flow has an authoritative
read behind it.

| Event | Behaviour |
|---|---|
| Connect / reconnect | `ready`, then a `resync` to **every** handler → each flow rereads |
| Reconnect after a gap | Missed events recovered by that reread, using existing cursors (`since` on Main threads, cursor on DM/inbox) |
| Topic set changes | Full-set replace — idempotent, so a retry or two racing UI changes converge and a lost unsubscribe cannot leak a subscription |
| Backend restart / drain | `resync` then close; the browser reconnects |
| Bounded lifetime | Streams close after 15 min (bounded 60 s–1 h) so a deploy drains predictably and no proxy has to decide |
| Slow client overflow | Backlog dropped, one `resync` in its place |
| Session expiry | Next request fails `requireAuth`; the stream ends |

---

## Backpressure / Fanout

Every bound is env-tunable and clamped:

| Bound | Default | Range |
|---|---:|---|
| topics per connection | 48 | 4–512 |
| connections per account | 8 | 1–64 |
| connections per instance | 5000 | 16–100k |
| queued frames per connection | 64 | 8–1024 |
| heartbeat | 25 s | 5–120 s |
| connection lifetime | 900 s | 60–3600 s |

`write()` returns Node's own backpressure signal; the hub stops filling the queue
and resumes on `drain`. When the queue fills, the backlog is dropped and replaced
by **one** `resync` — correct precisely because nine of ten flows are doorbells.
Drops are counted, not hidden. A ninth stream for one account displaces the
**oldest**, so the tab you are looking at keeps realtime. Closing a connection
releases every index it appears in; there are no orphaned subscriptions.

**A real bug the contract test caught:** `flush()` dequeued a frame *before*
writing it, so any frame hitting backpressure was silently lost — the one case
the queue exists to survive. It now peeks, writes, then dequeues.

---

## Failure Semantics

| Condition | Behaviour |
|---|---|
| Gateway disabled | `503 realtime_disabled`; product fully correct on existing polls |
| Redis unavailable | Single-instance fan-out; reads/polling authoritative; reported in health |
| Authority throws | `unavailable` — never permission, never a revocation |
| Client disconnects | Connection closed, all indices released |
| Session expires | `requireAuth` refuses the next request |
| Membership revoked | Dropped within one sweep; client told, falls back to polling |
| Invalid / forged topic | `invalid_topic`, never a partial grant |
| Malformed POST | `400`; nothing partially applied |
| Deploy / restart | Drain → `resync` → close → browser reconnects |
| Emitter failure | Swallowed; the write already succeeded and is readable over HTTP |

A realtime outage is never a product outage: every flow's polling floor and read
API are untouched.

---

## Security Threat Model

| Threat | Mitigation | Proven |
|---|---|---|
| Cross-user subscription | Self-scoped topics have no id; parameterized topics are domain-authorized | live §2.2, §3.2 |
| **Self-scoped broadcast** | A self-scoped topic with no named audience reaches **nobody** — `inbox` is one string shared by every account | contract §2.2 |
| Cross-verse subscription | `resolveChannelHubChatAuthority` cross-binds room/channel to Verse | contract §5.3 |
| Topic enumeration | `forbidden` for both "may not" and "does not exist" | live §2.3 |
| Forged topic | Closed vocabulary, strict arity, character allowlist | contract §1.3/§1.4, live §2.4 |
| **Table-name subscription** | No `subscribe(table, filter)` exists at either end | live §2.4 |
| Connection-id theft | Bound to the session; another account gets `409` | live §4.1 |
| Connection after logout | `closeRealtime()` ends the stream; no token exists to leak | contract §5.4 |
| Revoked membership | Authority sweep, with a **real** row deletion | live §5.1 |
| Slow-client exhaustion | Bounded queue, drop + resync, counted | contract §3.3 |
| Subscription flooding | Per-connection cap, refused whole | contract §3.2, live §4.3 |
| Event spoofing | Emission is server-side only; the browser has no send path | protocol |
| Private table/schema leakage | No table name in the vocabulary; message frames carry no column names | contract §1.5/§4.3, live §3.3 |
| Supabase credential leakage | No token, key or hostname in the browser contract | contract §5.4 |
| CSRF on a realtime operation | Ordinary POST → the double-submit guard applies | **booted server: `csrf_invalid`** |

---

## Representative Frontend Integration

Two new files:

- `rora-frontend/src/main/lib/roraRealtimeClient.js` — one SSE stream per tab,
  singleton like the Supabase client. Topics ride the stream URL so a reconnect
  restores the whole set in one round trip. `409` → reopen. Emits `resync` on
  every connect. `closeRealtime()` for logout — the thing the Supabase path never
  had.
- `rora-frontend/src/main/lib/roraRealtimeAdapter.js` — the **drop-in adapter**.
  Every function returns `{ ok, reason, unsubscribe }` and reports the same
  status vocabulary (`SUBSCRIBED` / `CHANNEL_ERROR` / `CLOSED`) the existing
  consumers already parse, so migrating a call site is changing an import, not
  rewriting a state machine. It holds the only topic builders a browser uses.

**Migrated:** `useMessagesUnread.js` — behind `VITE_RORA_REALTIME`, falling back
to the Supabase path when off. Same callback either way, because both deliver the
same thing: a doorbell.

The remaining eight call sites are contract-preserving repetition and are
enumerated below.

---

## Backend Implementation

| File | Role |
|---|---|
| `realtimeArch/realtimeContract.js` | frozen protocol, topic grammar, events, bounds, flag |
| `realtimeArch/realtimeTopics.js` | per-flow authorization → domain authorities |
| `realtimeArch/realtimeHub.js` | connections, subscriptions, bounded delivery, sweep, drain |
| `realtimeArch/realtimeBus.js` | local + Redis fan-out, degradation, counters |
| `realtimeArch/realtimeRoutes.js` | SSE stream, subscriptions, health |
| `realtimeArch/realtimeEmit.js` | semantic emitters + the Rora message contract |

Modified: `server.js` (bus start, drain on shutdown), `routes.js` (mount),
`package.json` (4 scripts), six emit call sites, one frontend hook. Step 1:
`verseResourceService/Controller/Routes`, `showcaseRuntimeService`,
`showcaseRoutes`, one strengthened test.

**New environment, all optional, all defaulting off or safe:**

| Variable | Default | Effect |
|---|---|---|
| `RORA_REALTIME_ENABLED` | **off** | master switch |
| `VITE_RORA_REALTIME` | **off** | client switch |
| `RORA_REALTIME_AUTHORITY_SWEEP_SECONDS` | 60 | re-authorization cadence |
| `RORA_REALTIME_MAX_*` / `HEARTBEAT_SECONDS` / `MAX_CONNECTION_SECONDS` | see bounds | clamped |
| `REDIS_URL` | existing | cross-instance fan-out |

---

## Observability

`GET /rora/realtime/v1/health` (authenticated) returns connections, distinct
accounts, distinct topics, **subscriptions grouped by flow**, counters
(opened/closed, granted/refused/revoked, delivered/dropped, resyncs, slow
clients, sweeps), the active limits, and the bus snapshot including
`multiInstance`.

Counts and coarse shapes only: **no account identity, no topic parameter, no
payload**. An operational view must not become a directory of who is reading
which thread — asserted live.

The observer's existing `supabase.realtime_canary` collector is the template for
a gateway probe; wiring it is left for the observability phase.

---

## Tests

| Suite | Checks | Command |
|---|---:|---|
| `realtimeGateway.contract.mjs` | **29 / 29** | `npm run test:realtime` |
| `realtimeGateway.liveproof.mjs` | **17 / 17** | `npm run test:realtime:live` |
| `delegatedImageClosure.liveproof.mjs` | **13 / 13** | `npm run test:delegated-image:live` |
| **This phase** | **59 / 59** | |

Live coverage: anonymous refused; session connects; **the stream flushes
incrementally** (a buffered handler would look identical without this); own
thread granted; foreign thread refused against real rows; forbidden and
nonexistent answer identically; table names refused; doorbell delivered over the
wire; cross-account isolation; the content frame carries no column names; a
stolen connection id is refused; flood refused; **real revocation via row
deletion**; an outage is not a revocation; drain sends `resync` then closes;
health leaks nothing.

Both live suites refuse to run against a `*.supabase.co` host, and every fixture
mutation is restored with the restoration asserted.

---

## Regression

| Suite | Result |
|---|---|
| `mediaGateway.contract` | **57/57** |
| `mediaGateway.liveproof` | **36/36** |
| `mediaGatewayPrivate.liveproof` | **23/23** |
| `verseResourcesContract` | **131/131** |
| `verseResourcePrivateStorageContract` | **29/29** |
| `channelHubPrivateAttachmentLifecycle` | **13/13** |
| `showcaseCanonicalRuntimeContract` | **36/36** |
| `mainFeedReliabilityContract` | **ok** (strengthened) |

Media Gateway, Resource Core authority and Channel Hub authority are all
unchanged and green. Every existing poll, poll floor and Supabase path is intact;
nothing was removed.

Booted the real server with the gateway enabled: routes attached, stream
`401` anonymous, health `401`, subscriptions `403 csrf_invalid`.

---

## Known Limitations

1. **Four emitters unwired** — friend activity, verse activity, presence, and the
   legacy `verseService.sendChatMessage` chat path. Named below.
2. **Connector activity is written by an out-of-process poller**
   (`scripts/pollSpotifyActivity.js`), so it cannot emit in-process. It needs
   either an internal emit endpoint or continued polling.
3. **Subscribe has instance affinity.** A POST to the wrong instance answers
   `409` and the client reopens. Correct and self-healing, but a reconnect rather
   than a routed command.
4. **No durable replay.** Deliberate, per the brief — resync through
   authoritative reads. Any flow that later needs at-least-once delivery would
   need an outbox, and that should be an explicit decision.
5. **The sweep is O(subscriptions) per interval.** Fine at current scale;
   `verse.chat` authority is the most expensive check.
6. **Flows 8 and 9 will get *faster* when enabled**, because their poll retune is
   keyed on *delivery* and they currently never deliver. Verse chat drops 2.5 s →
   30 s and presence 3 s → 30 s the moment the gateway works, which makes gateway
   delivery load-bearing for perceived latency in a way it is not today. Canary
   accordingly.
7. **`clearRealtimeToken` is still dead code** on the Supabase path; the leak it
   would have fixed persists until that path is removed.
8. **Emergency containment applies to the stream**, so a full lockdown ends
   realtime — consistent with the rest of the product.
9. **No observer/Admin wiring yet**; health is exposed but not collected.

---

## Mechanical Realtime Handoff To Codex

### Frozen contract

```
GET  /rora/realtime/v1/stream[?topics=a,b,c]      SSE, session cookie
POST /rora/realtime/v1/subscriptions              { connectionId, topics: [...] }
GET  /rora/realtime/v1/health
```
Frames: `ready` · `ev` · `subscribed` · `resync` · `error` · `hb`.
**Do not add routes to `realtimeArch/`, and do not add a WebSocket.**

### Client API — the only thing call sites should touch

```js
import {
  subscribeToInbox, subscribeToMessageSignals, subscribeToProfileActivity,
  subscribeToThreadInserts, subscribeToVerseChat, subscribeToVersePresence,
  subscribeToVerseConfig, roraTopics, closeRealtime,
} from "@/main/lib/roraRealtimeAdapter.js";
```
Each returns `{ ok, reason, unsubscribe }` and reports `SUBSCRIBED` /
`CHANNEL_ERROR` / `CLOSED`. **Never build a topic string by hand** — use
`roraTopics`.

### Backend emitters still to wire

| Emitter | Site | Notes |
|---|---|---|
| `emitProfileActivityChanged(userId)` | `friendActivityModel.insertFanout` | once per recipient row |
| `emitProfileActivityChanged(userId)` | `verseActivityModel.insertEvent` | the acting user |
| `emitVersePresenceChanged({verseId, roomId, channelId})` | `verseService.heartbeatChatPresence`, after `resolveAuthorizedPresenceLane` | the lane has the coordinates |
| `emitVerseChatChanged({verseId, roomId, channelId})` | `verseService.sendChatMessage`, legacy path | reliable send already emits |
| `emitMainThreadChanged({threadId})` | message edit/delete/read-marker paths | doorbell |
| connector activity | `scripts/pollSpotifyActivity.js` | out-of-process; needs an internal endpoint or keeps polling |

Rules: emit **after** the durable write, **never `await`**, never inside a
transaction, and never on an idempotent replay.

### Frontend call sites still to migrate

| File | Swap to |
|---|---|
| `main/inbox/useMainInbox.js:334` | `subscribeToInbox` |
| `main/messages/MessagesSection.jsx:1164-1270` | `subscribeToThreadInserts` — `payload.new` is already the shape `toMainMessage` reads |
| `main/profileActivity/hooks/useProfileActivityRealtime.js` | `subscribeToProfileActivity` — **now a doorbell**: call the existing `refreshProfileActivity` for all three |
| `blocks/features/chatBlock.jsx:578-683` | `subscribeToVerseChat` — keep the delivery-keyed poll retune |
| `blocks/features/chatroomMembersBlock.jsx:93-201` | `subscribeToVersePresence` — keep the heartbeat and the 60 s window |
| `verses/configInvalidation/verseConfigInvalidationAdapter.js` | `subscribeToVerseConfig` — the capability fetch is no longer needed; keep the revision compare and the refetch-on-connect |
| `Auth.jsx` logout | call `closeRealtime()` |

Two traps: `chatBlock`/`chatroomMembersBlock` call `channel.unsubscribe()` rather
than `removeChannel`, leaking channel objects on room switches — the gateway's
`unsubscribe` is complete, so just replace it. And flows 6/7/8 lose their content
payload by design; wire them to the existing refetch, not to a row.

### Supabase removals — only after parity

In order: prove every flow on the gateway with polling still on → remove the
Supabase subscription from each call site → delete `supabaseClient.js`,
`realtimeAdapter.js`, `realtimeProfileAdapter.js` → remove `VITE_SUPABASE_URL`,
`VITE_SUPABASE_ANON_KEY`, the four realtime flags and `@supabase/supabase-js` →
retire `realtimeTokenService` and its route → add a bundle assertion that no
build contains a Supabase hostname, anon key or `/realtime/v1`.

### Tests to extend

`realtimeGateway.contract.mjs` (a case per newly wired emitter),
`realtimeGateway.liveproof.mjs` (a flow per migration), and a **new** bundle/
network assertion. Run `test:media` + `test:media:live` unchanged.

### Do NOT redesign

`realtimeArch/*` (all six) · the topic grammar and event vocabulary ·
`authorizeTopic` and its per-flow authorizers · `sweepAuthority` and the
`unavailable`-is-not-revocation rule · the bounded queue and drop-then-resync
policy · `publishLocal`'s self-scoped audience check · the two frontend gateway
files · everything in `mediaArch/` · `resolveDelegatedImageTarget` and
`getShowcaseWorkImageTarget`.

---

## Private-Network / Tailscale Handoff

Nothing was configured — no Tailnet policy, tags, auth keys, DNS, bind addresses
or production env.

The gateway makes the private-network step **smaller**, because it removes the
one browser dependency that could not have been hidden behind Tailscale: a
browser holding a Supabase Realtime URL and anon key needs a publicly reachable
Realtime endpoint. After migration:

| Component | Reaches | Browser must reach |
|---|---|---|
| Realtime gateway | in-process; Redis for fan-out | `api.rorasocial.com` only |
| Supabase Realtime | **nothing** once migration completes — the backend never opened a product socket | **nothing** |
| Redis | backend only, needs a private grant | never |

Two carry-forward notes: the config-invalidation publisher still POSTs to
`${SUPABASE_URL}/realtime/v1/api/broadcast` during the dual-transport rollout and
will need a private grant until the Supabase path is removed (then it can go);
and Redis becomes load-bearing for multi-instance realtime, so `tag:data-redis`
must admit the backend before more than one instance runs with the gateway on.

---

## Verdict

**GREEN.**

**Step 1**

| Criterion | Result |
|---|---|
| Runtime behaviour conclusively traced | ✅ browser-facing via `302 Location`; **three** routes, not one |
| Signed Storage URL removed from the browser contract | ✅ streamed instead; 13/13 live |
| Work/Showcase authority preserved and re-run at byte access | ✅ same checks, same order, per request |
| No new generic bearer media token | ✅ none introduced |

**Step 2**

| Criterion | Result |
|---|---|
| A stable Rora-owned Realtime contract exists | ✅ frozen and versioned |
| Browser receives Rora realtime without direct Supabase | ✅ 17/17 live |
| Topic authorization is domain-owned | ✅ every flow delegates |
| Session auth replaces the Supabase token dependency | ✅ cookie only; no token exists |
| Reconnect / resync proven | ✅ resync on connect, drain, overflow |
| Existing polling/read fallbacks remain valid | ✅ untouched |
| Multi-instance explicitly safe/bounded | ✅ Redis bus; degradation surfaced |
| No unbounded queues or subscriptions | ✅ six bounds, all clamped and tested |
| No Supabase hostname/anon key/table contract in the browser | ✅ asserted both ends |
| Remaining migration mechanical | ✅ enumerated above |
| Media Gateway regressions green | ✅ 57/57, 36/36, 23/23 |
| No Tailscale / production / cutover change | ✅ none |

### Quantitative results

| Metric | Result |
|---|---:|
| Redirect-to-Storage gates closed | **3** |
| Public routes added (realtime) | **3** |
| Semantic topics | **8** covering **10** flows |
| Flows carrying content | **1** |
| Flows as doorbells | **9** |
| Flows with an emitter wired | **6 of 10** |
| Frontend call sites migrated | **1** representative (+ full drop-in adapter) |
| Domain authorities reused | **4** |
| Authorities re-implemented | **0** |
| Bounded limits | **6** |
| Contract checks | **29/29** |
| Realtime live checks | **17/17** |
| Delegated-image live checks | **13/13** |
| Media Gateway regression | **116/116** |
| Browser Supabase credentials required by the new contract | **0** |
| Schema changes | **0** |
| Real bugs caught by the new tests | **2** (SSE backpressure frame loss; the Step 1 redirect leak) |

**Stop condition reached.** The Realtime contract is frozen. No broad call-site
migration was performed, no frontend Supabase env or package was removed, no
Tailscale was configured, and no production state changed.

---

## Evidence Index

| Topic | Evidence |
|---|---|
| Brief | `docs/parking2.md` |
| Prior phases | `private-data-plane-recon.md`, `private-data-plane-media-gateway-report.md`, `private-data-plane-security-closure-report.md` |
| Step 1 leak | `verseArch/recipes/showcaseRoutes.js` (was `res.redirect(302, …)`), `verseArch/resources/verseResourceController.js` |
| Step 1 authority | `verseResourceService.resolveDelegatedImageTarget`, `showcaseRuntimeService.getShowcaseWorkImageTarget` |
| Step 1 proof | `tests/delegatedImageClosure.liveproof.mjs` — 13/13 |
| Frozen realtime contract | `realtimeArch/realtimeContract.js` |
| Topic authorization | `realtimeArch/realtimeTopics.js` |
| Hub, bounds, sweep, drain | `realtimeArch/realtimeHub.js` |
| Cross-instance bus | `realtimeArch/realtimeBus.js` |
| Routes | `realtimeArch/realtimeRoutes.js`; mounted `routes.js`; lifecycle `server.js` |
| Emitters | `realtimeArch/realtimeEmit.js` + six call sites |
| Frontend client / adapter | `rora-frontend/src/main/lib/roraRealtimeClient.js`, `roraRealtimeAdapter.js` |
| Migrated call site | `rora-frontend/src/main/messages/useMessagesUnread.js` |
| Contract proof | `tests/realtimeGateway.contract.mjs` — 29/29 |
| Live proof | `tests/realtimeGateway.liveproof.mjs` — 17/17 |
| CSRF on a realtime op | booted server: `POST /rora/realtime/v1/subscriptions` → `{"code":"csrf_invalid"}` |
| Backpressure bug | `realtimeHub.js` `flush()` — peek, write, then dequeue |
