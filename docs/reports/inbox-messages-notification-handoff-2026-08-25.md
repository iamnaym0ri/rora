# Inbox + Messages notification system — handoff

**Date:** 2026-08-25 (revised same day — items 3.1–3.4 now CLOSED)
**State:** three migrations **APPLIED live**; all code **uncommitted and undeployed**
**Suites:** `cd backend-logic && npm run test:inbox` → 29/29 + 15/15 + **8/8**
**Browser:** `cd rora-frontend && npx playwright test tests/visual/inbox-self-verse.spec.ts` → 6/6

> **Revision note.** Everything in §3 except web push has since been done. The
> items are kept with their original diagnosis so the reasoning survives, each
> marked ✅ with what actually changed. §3.5 is the only open item.

Read this whole file before touching the inbox, the Messages badge, or anything
that emits a notification. Section 3 is the work that is actually left; sections
1–2 are the context that makes it safe to do.

---

## 1. What this system now is

### 1.1 The problem it was in

Rora Main's inbox was written for a post/tweet surface that no longer exists.
`MainComposerOverlay` is unmounted, `scope='shell'` authoring stopped
2026-08-17 (34 rows), and 2,983 of the 3,017 rows in `rora_posts` are
`scope='verse'` — verse-runtime content, not Main. The Content bucket pointed
at a dead surface.

Main's actual content is now the **Verse post**: a Verse published to a profile
through `profile_verse_publications` (56 live), engaged via
`profile_verse_likes` and `profile_verse_comments`. Neither table wrote a
single inbox row before this pass.

### 1.2 The trap that had silently broken three event types

`inbox_events` carried **TWO** CHECK constraints on `event_type`
(`inbox_events_event_type_check` and `inbox_events_valid_event_type`). Both must
pass, so the live vocabulary was their **intersection**:

| type | in constraint A | in B | result |
|---|---|---|---|
| `verse_invite_received` | no | no | inbox Verse invites had **never** delivered one row |
| `moderation_notice` | no | no | every moderation notice rejected |
| `content_shared` | yes | no | every share rejected |

Every emitter call site is fire-and-forget `.catch()`, so the 23514 vanished.

> **Rule:** before adding an inbox event type, check for **more than one** CHECK
> on the column. Dropping only one leaves the trap.

`createInboxEvent` now guards the type in Node first, so an unknown type throws
locally instead of disappearing into a swallowed DB error.

### 1.3 One vocabulary, five consumers

`backend-logic/roraArch/contracts/inboxEventVocabulary.js` is the single
authority for bucket, notification setting, actionable, actions, label, icon.

Derived from it: `inboxModel.classifyBucket`, `inboxService.gateEvent`,
`inboxActionSchema`, the SQL CHECK, and a **mirror** at
`rora-frontend/src/main/inbox/inboxEventRegistry.js`.

`tests/inboxEventVocabulary.contract.mjs` parses the frontend file textually and
fails on any drift. The two cannot share a module — separate builds.

20 event types. Legacy `post_*`/`tweet_*` are marked `retired: true`: kept
renderable for the 57 rows already in people's inboxes, emitted by nothing.

### 1.4 Request-to-join for invite-only Verses

Was a dead end: preview CTA read `invite_required` with nothing behind it, and
the entry gate answered 403.

Flow now:

```
preview CTA "Request access"
  → verse_join_requests row (pending)
  → owner's Requests bucket: verse_join_requested (approve/decline)
  → APPROVE mints a single-use verse_invites token
  → requester receives verse_invite_received (an INVITATION)
  → /join/<token> forwards to /verse/:slug/preview?invite=<token>
  → existing "Accept invite" CTA joins
```

**Approval mints an invitation; it does not force a membership.** There is
deliberately no `verse_join_approved` event — the invitation *is* the
notification. The decision has exactly ONE authority: `handleInboxAction`.
**Do not add an approve/decline HTTP route** — it would bypass the ownership
check.

`verse_join_requests` has a partial unique index on `status='pending'`, so a
decline never bars a re-ask, and **no DELETE grant for `authenticated`** — a
withdrawal is `status='cancelled'`, not an erase.

### 1.5 Badges and realtime

| badge | source | realtime | poll |
|---|---|---|---|
| Inbox | `inbox_events` | ✅ `user_id=eq.<me>` | 15s |
| Messages | `/messages/unread-summary` | ✅ via `message_unread_signals` | 20s |
| Open DM thread | `main_messages` | ✅ pre-existing, `thread_id` scoped | — |
| Open Look Into thread | `dm_messages` | ✅ pre-existing, `thread_id` scoped | — |

The inbox badge was cheap because `inbox_events` **is recipient-scoped** — it
has a `user_id` column, so the RLS predicate is one equality. `main_messages`
and `dm_messages` have only `thread_id` and a sender, so they cannot offer that
shape. Hence `message_unread_signals`: a doorbell carrying `user_id`, `source`,
`thread_id` and **no message content**. The client re-reads
`/messages/unread-summary` on a signal — realtime removes latency without
becoming a second, drifting source of truth.

**The polls are deliberately kept.** Every realtime failure mode is silent
(token expiry, dropped channel, missing secret), so the floor must be "a few
seconds late", never "never updates again".

### 1.6 Verified live, not asserted

- inbox channel: `SUBSCRIBED`, own row delivered, **another user's row not
  delivered** (RLS scopes the stream)
- message signals: fan-out excludes the sender, delivered over realtime,
  isolation holds, `clearUnreadSignals` removes exactly its own rows
- badge counts exact against SQL ground truth for both rails, including the
  `last_read_at IS NULL` case
- `identityModel.resolveUsernames` resolves mixed-case handles (the old
  resolver returned `[]` for all four tested)

---

## 2. Traps that cost real time — do not rediscover these

### 2.1 Mixed-case usernames broke every mention

`mainContentModel.resolveUsernames` did `.in("username", lowerNames)` — an
exact match on lowercased input. **11 of 40 live accounts** store a mixed-case
username, so `@Mwask` resolved to nothing and no notification fired.

Replaced by `identityModel.resolveUsernames` using PostgREST
`or=(username.ilike.…)`, returning canonical casing. `.in()` has **no**
case-insensitive form in PostgREST. Handles must be charset-filtered first —
`,` `.` `(` `)` are `or=` separators.

### 2.2 WSL cannot reach Supabase over `fetch`

This host resolves Supabase to an unroutable AAAA and burns **~13.7s** failing
over to IPv4, past undici's 10s default. It surfaces as a bare
`TypeError: fetch failed` and reads like a code bug. `pg` over `DATABASE_URL` is
unaffected.

`dns.setDefaultResultOrder("ipv4first")` does **NOT** fix it — undici does its
own lookup. What works, installed **before** `shared/db.js` is imported
(supabase-js binds `globalThis.fetch` at construction):

```js
const realLookup = dns.lookup;
dns.lookup = (h, o, cb) => (typeof o === "function"
  ? realLookup(h, { family: 4 }, o)
  : realLookup(h, { ...(o || {}), family: 4 }, cb));
```

Takes the same request from timeout to ~1.4s. See the header of
`tests/inboxSelfVerseEvents.pgproof.mjs`. Production (Railway) routes IPv6
fine, so `shared/db.js` is deliberately untouched.

### 2.3 UI selector traps

- Inbox filter chips carry **`role="tab"`, not `role="button"`**. Asking for a
  button matches nothing and the test **hangs to its timeout** rather than
  failing usefully.
- The Unread chip wraps a nested count `<span>`, so `{ exact: true }` on its
  name will not match.
- `.main-dock-btn` was `position: static`; a badge inside it anchors to the
  page unless the button is made `relative`.

### 2.4 The pg proof must stay concurrency-safe

Its synthetic ids feed idempotency keys. When they were fixed constants, two
concurrent runs wrote the same keys and deleted each other's rows
mid-assertion — which looked like random load sensitivity and was neither.

Now: `synthetic(n)` derives from `process.pid`, the **recipient** is picked
per-process from the user pool, and the join-request check takes a **different
Verse per process** (it asserts the pending-unique index, so runs sharing a
Verse each see the other's pending row). Proven with 4 concurrent runs, 15/15
each. **Keep this property when adding checks.**

### 2.5 There is only one database

`.env` points at production. Every test in `npm run test:inbox` writes to real
data. Tests clean up by idempotency key — **a killed run skips its `cleanup()`
and leaves rows keyed `pgproof_<pid>_*` behind.** See item 3.2, which is the
same hazard with worse consequences.

---

## 3. What is actually left

Ordered by how much it will hurt.

### 3.1 ✅ CLOSED — Badge polling: 31 → 5 round trips per user per minute

**Where:** `rora-frontend/src/main/messages/useMessagesUnread.js:5`
(`const POLL_MS = 20000`) and `rora-frontend/src/main/inbox/useMainInbox.js:294`
(`setInterval(fetchUnreadCount, 15000)`).

**Measured:**

| | round trips | interval |
|---|---|---|
| `unread-summary` — DM half | 5 | 20s |
| `unread-summary` — Look Into half | 4 | 20s |
| inbox unread-count | 1 | 15s |

≈**31 DB round trips per minute, per logged-in user**. At 100 concurrent users,
~52 queries/second of pure badge polling. `useMessagesUnread` is mounted in
`MainShell`, so this runs on **every authenticated page**, not just Messages.

For scale: this computes a number derived from **66 messages sent in the
product's entire history**, newest 2026-06-10.

**Why it is now safe to fix:** the poll is no longer the delivery mechanism.
Realtime is proven working on both badges, so the poll is a safety net.

**What was done — both the waste and the cadence:**

1. **`countUnreadThreads` rewritten** (`messagingModel.js`). It folded
   `listThreadsForUser`, costing four round trips and building full thread
   summaries to sum one integer. Now two round trips — the caller's seats, then
   messages newer than the earliest seat's read position — floored and capped
   the same way the Look Into counter is. Verified **exact against SQL ground
   truth for every user with a DM seat**. File-mode fallback preserved.
2. **The two rails now run concurrently** in `getUnreadSummary` via
   `Promise.allSettled` — `allSettled`, not `all`, so a Look Into failure still
   reports `lookInto: 0` instead of blanking the DM count with it.
3. **Intervals raised**: `POLL_MS` 20s → **90s**, inbox 15s → **60s**. Safe
   because realtime is proven to carry delivery; the poll is now only the floor.

| | before | after |
|---|---|---|
| `unread-summary` round trips | 9 | **6** |
| per user per minute | 31 | **5** |
| at 100 concurrent users | ~52/sec | **~8/sec** |

Still worth doing if traffic ever justifies it: the Look Into half is 4 of the
6 remaining round trips and could be folded into one RPC.

---

### 3.2 ✅ CLOSED — the regression test no longer touches real user data

**Where:** `backend-logic/tests/inboxSelfVerseEvents.pgproof.mjs:424`
— `"your OWN messages never count as unread to you"`, line 454 writes
`last_read_at: "2000-01-01T00:00:00.000Z"` to a real
`main_message_participants` row and relies on `finally` to restore it.

**This already fired.** A killed run left **user 67, thread 5** stuck at
`2000-01-01`, which shows that person a phantom unread badge. It was restored
by hand to the value auto-mark-on-send would have produced
(`2026-06-08 21:45:55.034+00`, the thread's only message).

Does not ship — only fires when someone **runs** the suite. But the suite points
at production.

**What was done:** the test now creates its **own** thread, participants and
messages, measures that thread's contribution by marking it read and taking the
delta, then deletes everything and **asserts the deletion succeeded**. No real
participant is mutated, so a killed run can no longer strand anyone.

Proven to still catch the bug it guards: reintroducing the missing
`sender_id !== userId` check fails it with
`thread contributed 3 unread, expected 1`.

Trap found while writing it: `main_message_threads.kind` is CHECK-constrained
to **`dm` | `group`** — not `direct`.

**Guard query — run after any suite interruption:**
```sql
select user_id, thread_id, last_read_at
  from main_message_participants
 where last_read_at < '2001-01-01';
```
Expect zero rows. If not, restore to the newest message in that thread.

**The test itself is good** — it forces a condition normal data cannot reach
(sending auto-marks the sender read, so a fold that forgets to exclude your own
messages is right by luck). It caught a real bug: `listThreadsFromDb` never
checked `sender_id !== userId`, so **your own messages counted as unread to
you**. Fixed in both the DB and file-mode paths. Keep the coverage; change only
how it obtains its fixture.

---

### 3.3 ✅ CLOSED — retention script added and wired

One row is written **per message per unread recipient**. The only delete path is
`clearUnreadSignals` on mark-read. There is **no pruning job**, and no cleanup
for accounts that never read.

At current volume (66 messages ever, none since 2026-06-10) this takes years to
matter. **Defer.**

**Revisit when** messaging becomes active, or when
`select count(*) from message_unread_signals` exceeds ~50k.

**What was done:** `scripts/cleanupMessageSignals.js`, following the existing
retention pattern (`--days=`, `--dryRun=1`, Railway cron daily 03:00 UTC),
wired as `npm run cleanup:messageSignals`. Default cutoff 30 days. Verified
against seeded rows at 45d / 31d / fresh: deleted exactly the two stale ones.

**Scheduling — no new Railway service is needed.** This repo has **no cron
config of any kind**; periodic work runs as in-process `setInterval` workers in
`server.js` (seed promotion every 5 min, impression cleanup daily, tripwire
cleanup weekly). Signal pruning was wired the same way, beside them, and the
wired body was executed against seeded rows at 45d/fresh: deleted exactly the
stale one. The npm script remains the manual handle for a one-off sweep or a
different cutoff.

> ⚠️ **`cleanupInboxRetention.js` is deliberately NOT scheduled — your call.**
> It existed with no npm script and has evidently never run, so its backlog is
> unpruned. Running it **today would delete 60 of 73 inbox rows (82%)** —
> mostly the pre-June legacy `post_liked`/`tweet_liked` history. That is real
> user-visible data, so it is wired as `npm run cleanup:inboxRetention` (a
> manual, dry-runnable command) and nothing more. Check the blast radius before
> enabling it:
> ```sql
> select count(*) filter (where status in ('dismissed','archived')
>                           and created_at < now() - interval '30 days') as dismissed_over_30d,
>        count(*) filter (where created_at < now() - interval '90 days')  as any_over_90d,
>        count(*)                                                          as total
>   from inbox_events;
> ```

**Do NOT "fix" this with an upsert-per-thread.** It looks like the obvious
improvement (one row per thread instead of per message) but it breaks the
feature: with insert-on-conflict-ignore the 2nd..Nth message in an already
signalled thread fires **no INSERT event**, so the doorbell stops ringing until
the poll. One row per message is the correct choice for ring-on-every-message.

---

### 3.4 ✅ CLOSED — coverage gaps filled

Nothing guards these against regression; all three were verified by hand once:

- **`sendMessage` / `sendLookIntoMessage` actually invoking the fan-out.** The
  model functions are tested; the handlers calling them are not.
- **`markThreadRead` / `markLookIntoRead` actually clearing signals.**
- **The entire Look Into fan-out** (`lookIntoRecipients`) — it correctly
  resolves seats to owning users and excludes the sender, but nothing asserts
  it.

`tests/messageSignalRealtime.pgproof.mjs` went 4 → **8 checks**, adding:
`directRecipients` excludes the sender and finds the other party;
`lookIntoRecipients` resolves Verse seats to owning users without ringing the
sender; **both send paths ring and both mark-read paths clear** (asserted at
source — what regresses is someone adding a send path and forgetting to wire
it); and a clear removes exactly the reader's row without silencing anyone
else's badge.

Proven to catch a real regression: removing the Look Into fan-out fails it with
`sendLookIntoMessage does not ring the badge`.

---

### 3.5 ⚪ STILL OPEN — notifications when the tab is closed

Everything above is in-page only. There is no web push, no service worker.
This is the genuinely large remaining piece if the goal is "like a social app".

---

## 4. Known-good state, and how to confirm it

```bash
# backend: 29/29 contract + 15/15 live + 4/4 signal
cd backend-logic && npm run test:inbox

# browser: 6/6 (needs the dev server; playwright starts one on 4173)
cd rora-frontend && npx playwright test tests/visual/inbox-self-verse.spec.ts

# residue — all four must be 0 after any run
```
```sql
select
  (select count(*) from message_unread_signals)                             as signals,
  (select count(*) from verse_join_requests)                                as join_reqs,
  (select count(*) from main_message_participants
     where last_read_at < '2001-01-01')                                     as stuck_reads,
  (select count(*) from inbox_events
     where idempotency_key like 'pgproof%' or idempotency_key like 'rt_%')   as test_rows;
```

### Migrations (all applied)

| file | what |
|---|---|
| `2026-08-25_inbox_self_verse_realignment.sql` | one event-type CHECK, bucket CHECK, `verse_join_requests` |
| `2026-08-25_inbox_events_realtime.sql` | publishes `inbox_events` |
| `2026-08-25_message_unread_signals.sql` | signal table + publish |

All three are additive-only, which is why production is safe today running old
code against the new schema: the widened CHECK accepts everything old code
emits, and old code neither reads the new tables nor subscribes to the new
publications.

### Environment

`SUPABASE_JWT_SECRET` must be set or `/rora/main/realtime/token` returns **503**
and **every** subscription — including the pre-existing thread-message
realtime — silently degrades to polling with no error anywhere. It is now set
locally. **Confirm it is set on Railway.**

`useMainInbox` returns `realtimeState` (`off|connecting|on|unavailable`) and
warns once in DEV, so this failure is inspectable rather than invisible.

---

## 5. Fixture regeneration

`rora-frontend/tests/visual/inbox-self-verse.fixture.json` holds **real**
`inbox_events` rows, produced by running the actual emitters against the live
database, captured, then deleted. A hand-authored fixture drifts from the
server; this one cannot without deliberate regeneration.

If the event shape changes, regenerate rather than hand-editing: emit each type
via `roraArch/services/inboxService.js`, `select *` the rows, write the JSON,
delete the rows.
