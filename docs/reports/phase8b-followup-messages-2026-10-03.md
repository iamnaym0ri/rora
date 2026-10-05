# Phase 8B follow-up: the read answer's `changed` flag and the since cursor (2026-10-03)

**Status: done on branch `server/phase8b-f-messages` (worktree `rora-p8b-f-messages`), not pushed, nothing
applied or deployed.** One server fix needs a migration that the lead applies; it is rehearsed. No production
write, deploy, environment change or HTTP request to `api.rorasocial.com`/`rorasocial.com` was made. The only
production contact was one catalog-only, read-only query (`BEGIN READ ONLY` + rollback; `pg_catalog` and
`pg_get_functiondef` only, no row data), §3.4.

| | Verdict |
|---|---|
| Return `changed` from `POST /messages/threads/:id/read` (Android §8.1) | **Not returned. Unsafe with the installed client.** With it, 3 of 23 end-to-end interleavings leave a peer's edit on screen unedited indefinitely (CE1–CE3, §2.3). As deployed (no `changed`) all 23 converge. The precise shared-client change that makes the saving safe is specified and proven (§2.4). |
| Since cursor misses a message stamped earlier but committed later (Android §8.2) | **Proven defect, fixed.** Reproduced on the production schema (Main and Look Into, app level and transaction level, plus the unread badge). Also found and fixed: an instant cut by a since page boundary skipped its remaining rows. Fix = migration (commit-ordered `created_at`) + `(created_at, id)` keyset. Old tree 2/9, fixed tree 9/9 (§3). |
| A16's duplicate for ~2.2 s after a lost send (owner window A) | **Client-only presentation defect**; no server response or cursor detail causes it. Reproduced end to end (two copies for 1.3 s locally); two precise fixes measured (§4). |

## 1. Sources and environment

| Item | Value |
|---|---|
| Server base | `e5a0297c` (= live `1410cd82` + docs) |
| Installed shared client | Android head `9324bdf2` (installed `b56eb442`), iOS head `8d23fc8b` (iPhone's last recorded install `e2a67c00`). Every file this work drives is the **same blob** at all four: `ownReadEcho.js` `b5718374`, `coalescedRuns.js` `878a9e95`, `threadLoadOrder.js` `69929fdf`, `roraRealtimeAdapter.js` `4104ad2b`, `roraRealtimeClient.js` `bc397a87`, `MessagesSection.jsx` `4ef1b6b4`, `cursorUtils.js` `af85782e`, `messageNormalize.js` `b9ded601` (and the three platform test files). Between `b56eb442` and `9324bdf2` only `backStack.js`, `FeedSection.jsx`, native iOS files and tests changed |
| Web client (main `1410cd82`) | has no echo fold and ignores the read answer (`MessagesSection.jsx` 1031); unaffected by everything here |
| Database | fresh clones of the current-schema proof template (`schema_current`) brought to production's state (`TRACK_B_2026-10-03_media_invalidation_closure`, `_push_session_ref`, `_media_byte_authority_closure`, `_ban_hides_content`), each with its own PostgREST v14.12 on the proof network; clones `msg_*` dropped after each run |
| Production fidelity | read-only catalog query (§3.4): production's six neighbouring functions have the clone's md5s, the same BEFORE INSERT triggers and indexes on `main_messages`/`dm_messages`, PostgreSQL 17.6, and no `message_commit_order_v1` yet |

How the client was driven (`backend-logic/tests/helpers/`): `sharedClient.mjs` extracts the client modules from git
and loads one independent copy per simulated phone (its own SSE stream, cookie jar, axios), with gates to park a
request or its answer, lose an answer, and hold, reorder, discard or inject SSE frames or drop the stream.
`mainConversationHarness.mjs` mirrors, line by line with references, what `MessagesSection.jsx` does around those
modules (MessagesSection is JSX with assets and cannot run in node). The server is the real Main and realtime
routers in Express (only `requireAuth` is doubled: no session user, no route), the real services, model, hub and
SSE stream, PostgREST and the database's own triggers, `RORA_PROTECTED_CONVERSATIONS=dual` as in production.

## 2. The read answer's `changed` flag

### 2.1 What the installed client does (9324bdf2)

- `roraRealtimeAdapter.js` 128-140: a Main thread frame without a message (every frame since content events
  became doorbells, `realtimeEmit.js` 135-147) is handed over as `onUpdate({ eventType: "UPDATE" })`. Insert,
  edit, delete and read-mark doorbells are indistinguishable; resyncs come as `RESYNC` with a reason (143).
- `MessagesSection.jsx` 1274-1306, the read credit: when the newest message from someone else changes and the
  conversation is on screen, `expect(threadKey)` arms the fold if this view credited before (1285), the read is
  posted (1286), and its answer calls `settle(threadKey, res?.data?.changed === true)`; a `true` return rereads
  (1290). A failed read calls `cancel` (1303).
- `MessagesSection.jsx` 1644-1669, a doorbell: `classifyThreadEvent` (1664) → `"echo"` → a since load only (1665),
  otherwise a coalesced full reread (1668; 200 ms leading delay, one in flight plus one trailing,
  `coalescedRuns.js`; a hidden conversation is marked and reread when shown, 1526-1552, 1564-1571).
- `ownReadEcho.js`:
  - 27-31 `expect` sets the thread's one entry and **erases the record of a fold an earlier read made**;
  - 33-45 `settle` acts on **whatever entry the thread has now, whichever read armed it**: `moved === true`
    confirms it and erases the fold record; otherwise it deletes it and rereads only if a record survives;
  - 47-55 `consume` folds the first `UPDATE` inside 1.5 s; 65-68 a `RESYNC` is never folded **and leaves the
    entry armed**.

As deployed the server answers the read with `{ message }` only (`messagingService.js` 1162), so every `settle`
receives `false` and every fold made in its window is reread: correct, at the cost of one full reread per own
read. The server already computes `changed` (`messagingModel.js` 944-987) and rings only when it is true (1027-1028).

### 2.2 Why `changed: true` does not make the next doorbell the echo

`changed: true` proves this read rang one doorbell. The fold assumes that doorbell is the next one to arrive. A
misattribution is harmless only if the real echo arrives later, separately, while no other entry is armed. Three
installed behaviours break that, and each was turned into a reproduction:

1. **One read's answer settles another read's fold** (CE1). Two credits in a row share one key; `expect` for the
   second erases the first's fold record and `settle` for the first confirms the second's entry. With delayed
   answers and a coalesced reread, an edit's doorbell is folded into a since load, the first read's echo is folded
   by the second read's entry, and neither answer rereads.
2. **The echo can be lost while the entry stays armed** (CE2, CE3). The stream is closed (app in the background:
   `suspendRealtime`/`resumeRealtime`, `roraRealtimeClient.js` 302-313) or the hub drops a slow client's backlog
   and sends one resync (`realtimeHub.js` 172-191). The read's echo rings into the gap, the resync rereads but does
   not consume the armed entry (`ownReadEcho.js` 65-66), `changed: true` confirms it, and the next unrelated
   doorbell inside the window — a peer's edit — is folded into a since load and never reread.
3. A cross-instance hop (`realtimeBus.js` 136) can lose a doorbell with no resync at all. Production runs one API
   replica, so this applies during rolling deploys only; it is the same failure as (2) without the resync.

### 2.3 End-to-end interleavings (23 cases, `messagesReadEcho.pgproof.mjs`)

Each case ends with every gate released and asserts one property: once nothing is in flight, the open
conversation equals the server (bodies, edits, deletions). `changed` was injected by a test-only middleware that
adds the model's own computed `marker.changed` to the answer (exactly Android's ask).

| Interleaving (all with real frames, real answers) | Deployed | `changed` returned | Proposed protocol |
|---|---|---|---|
| Insert, edit or delete ringing **before** the read's answer, change first / echo first (6) | 6 pass | 6 pass | 6 pass |
| The same **after** the read's answer (6) | 6 pass | 6 pass | 6 pass |
| Coalesced bells: edit, delete, new message and echo released in one burst | pass | pass | pass |
| Two rapid incoming messages, both reads' answers delayed and returned in reverse order | pass | pass | pass |
| The stream drops while the read is on its way, reconnects, then an edit | pass | pass (the resync's 200 ms reread happened to cover the edit; timing-dependent web form of CE2) | pass |
| Hidden → visible: changes while in the background; and hidden right after an armed read | 2 pass | 2 pass | 2 pass |
| The account's other device reads at the same time (both of the account's phones checked); the other device sends | 2 pass | 2 pass | 2 pass |
| **CE1** delayed answers + a coalesced reread: one read's confirmation covers another read's fold | pass | **FAIL: the edit never shows** | pass |
| **CE2** background and back inside the 1.5 s window; the echo rang while away | pass | **FAIL** | pass |
| **CE3** slow-client resync drops the echo; an edit rings inside the window | pass | **FAIL** | pass |
| Smoke (one incoming message credited) | pass | pass | pass |
| **Total** | **23/23** | **20/23** | **23/23** |

CE1 as recorded (`read-echo-changed.json`): M2 lands by a full load F0 whose answer is delayed while M3's
doorbell coalesces a trailing full load F; the fold is armed for read r; P's edit of M1 rings first and is folded
(since load S brings M3); S lands, the fold is armed again for read r'; r's echo is folded by r''s entry; r answers
`changed: true` (no reread), r' answers `changed: false` (the record was erased: no reread); F (queried before the
edit) lands last. The phone shows "first from P"; the server holds "first from P, edited". With the deployed answer
the same sequence rereads at r's answer.

Also run: the proposed server with the installed client (23/23: rings are ignored), the proposed client with the
deployed server (23/23: it never folds, every doorbell rereads), and the proposed **server diff itself** applied
to `dd945a78` with both clients (23/23 each; `read-echo-server-diff-*.json`).

Cost, per incoming message on an open conversation (smoke case, evidence): deployed **2 full rereads + 1 since
load**; with `changed` 1 full + 1 since (but unsafe); proposed **1 full reread, 0 since loads**. Over the 23
cases the proposed client folded 45 echoes with no fetch at all (deployed: 18 folds, each a since load settled by a full reread).

### 2.4 Verdict and the precise shared-client change

`changed` is **not** returned (the server answer is unchanged). The safe saving needs causal correlation, not a
flag. Specified as reviewable diffs with tests (`backend-logic/tests/fixtures/readEchoProposal/`):

- **Server** (`server.readEcho.diff`, not applied; touches bound `realtimeEmit.js` and `messagingService.js`, so
  applying it needs a legal re-record): every Main thread doorbell carries `data.ring`, a random id in one shape for
  every kind of change. The read route accepts an optional `{ echo }` (validated `[A-Za-z0-9_-]{16,64}`), and only
  that read's own doorbell carries it as its ring. Frames stay content-free; a ring tells a participant nothing
  about what changed or who read. The answer does not change. Installed clients ignore both.
- **Client** (`ownReadEcho.readEcho.diff`, `roraRealtimeAdapter.readEcho.diff`, `MessagesSection.readEcho.diff`):
  the adapter passes `ring` to `onUpdate`; `ownReadEcho.js` mints a fresh id per read and folds **only** the frame
  whose ring it minted (any order, any number of reads in flight, no settle); the credit effect posts `{ echo }` on
  every read and the echo is not fetched at all. A lost or late echo costs one reread, never a loss.
- **Tests that prove it:** `messagesReadEcho.pgproof.mjs` with `RORA_READ_ECHO_SERVER=ring
  RORA_SHARED_CLIENT_VARIANT=proposed` (23/23, including CE1–CE3) and with the server diff applied (23/23);
  `fixtures/readEchoProposal/ownReadEcho.test.mjs` (6/6).
- Ship order if adopted: server first (inert), then the client in a C build. Until then: keep the extra reread.

## 3. The since cursor

### 3.1 Defects reproduced (`messagesSinceCursor.pgproof.mjs`, production schema, real concurrency)

| Case | Old tree `e5a0297c` | Old app + migration | New app only | **Fixed** (`dd945a78`) |
|---|---|---|---|---|
| Main, two senders: P1's insert held at the PostgREST gateway after the API stamped it, P2 commits, the reader's since load runs, P1 commits | **FAIL** (skipped) | pass | FAIL | **pass** |
| Main, two transactions: T2 (later stamp) holds the conversation lock and commits first; T1 (earlier stamp) commits after a reader's since load | **FAIL** | pass | FAIL | **pass** |
| Main, unread: the reader reads after the early commit; the late message must count in the rail and the badge | **FAIL** (0 unread) | pass | FAIL | **pass** |
| Main, an instant cut by a since page boundary (3 rows share one historical millisecond, `limit=2`) | **FAIL** (a row skipped) | FAIL | pass | **pass** |
| Main, dedup: two overlapping since loads plus the sender's own copy merge to one row each | pass | pass | pass | pass |
| Main, an edit keeps its place; a message after a deleted newest one is delivered past its cursor | pass | pass | pass | pass |
| The installed client on its polling fallback (frames lost, 4.5 s since poll) shows the late message | **FAIL** | pass | FAIL | **pass** |
| Look Into, two transactions (T1 starts first, commits last) | **FAIL** | pass | FAIL | **pass** |
| Look Into, an instant cut by a page boundary | **FAIL** | FAIL | pass | **pass** |
| **Total** | **2/9** | 7/9 | 4/9 | **9/9** |

The first case also proves the coordinator's caveat: the late message's id (allocated by
`allocate_main_message_id_v1` before the insert) is **smaller** than the early one's, so an insertion-order (id)
cursor would skip it too. On Main the guard trigger already serialises inserts per conversation
(`guard_media_thread_removal_v1` takes the thread row `FOR UPDATE`), but the stamp is taken before the lock.

### 3.2 Strategy

Make visibility order and timestamp order the same thing, then page by `(created_at, id)`:

1. **`TRACK_B_2026-10-03_message_commit_order.sql`**: one `BEFORE INSERT` trigger per message table assigns
   `created_at := greatest(the stamp it came with, newest in the conversation + 1 µs)` under a per-conversation
   lock held to commit. PostgreSQL releases locks only after the commit is visible, so every message's
   `created_at` is later than every message that was visible before it: the visible messages of a conversation are
   always a prefix in `(created_at, id)` order, a cursor taken from what a reader saw cannot be overtaken, and new
   rows never tie. The same order fixes the read mark (`mark_*_thread_read` set it to the newest visible
   `created_at`) and therefore the unread counts. Main reuses the thread row lock the guard already takes (the
   trigger fires after the guards; same lock order). `dm_messages` gets a transaction-scoped advisory lock, first
   among its triggers — not the `dm_threads` row, because `mutate_owned_dm_message_v1` locks a message and then
   updates `dm_threads` while a reply's foreign-key check waits on that message (a cycle; the rehearsal shows the
   chosen design does not deadlock). Inserts only; edits keep `created_at`.
2. **`contracts/messageCursor.js`** (Main `messagingModel.js`, Look Into `lookIntoService.js`): order by
   `(created_at, id)` and select rows after the cursor in that order; the id settles historical ties. Cursor format,
   response shape and the bare-timestamp path are unchanged.

Either half can ship first; each closes its own defects (table above). Rejected: an overlap window (no bound on a
late commit; overlap rows can fill a page and stall a client that does not loop on `hasMore`); an id cursor (not
commit order); an `xid8` watermark (needs a new column and a cursor the client does not build after full loads).
Remaining edge, documented in the migration: if the newest message is deleted, a later insert whose stamp is older
than that deleted message (a clock stepping back, or a dm transaction that began before the deleted message was
written and inserted only after it was deleted) is ordered after the remaining newest, behind a cursor taken at
the deleted one. Writers must run READ COMMITTED (every API path does).

### 3.3 Dedup, late arrivals, edit/delete

- Late arrivals: impossible within a conversation after the migration (proven at app and transaction level).
- Dedup: the server never returns a row twice for one cursor; overlapping loads and the send answer merge by id
  in the client (`mergeById`, `dedupeById`); proven above and in the client-level case.
- Edits and deletes still ring a doorbell and are shown by the full reread (unchanged); an edit keeps
  `created_at` (proven), a delete of the newest message does not strand the cursor (proven).

### 3.4 Migration rehearsal (`messageCommitOrder.restore.mjs`, fresh production-state clone)

**9/9 PASS** (`message-commit-order-rehearsal.json`): the gap before (main and dm); apply twice (function md5
`93e9083e1eb617feb059f177cdeaca6b` stable); `thread_commit_order` last among `main_messages`' BEFORE INSERT triggers,
`a_thread_commit_order` first among `dm_messages`'; EXECUTE on the function for none of anon, authenticated,
service_role (SECURITY DEFINER, `search_path` pinned); no column, table or table grant added; the six neighbouring
functions unchanged; the gap closed for main and dm (and a dm writer now waits for the conversation lock); a
writer whose stamp is newest keeps it, an older stamp moves exactly 1 µs past the newest, an edit keeps
`created_at`; a reply racing the delete of its target ends with `23503`, not a deadlock, and the delete's
`dm_threads` update never waits; an insert through PostgREST as `service_role` (the backend's identity) is
ordered; rollback twice restores the previous insert path and the gap returns; re-apply closes it.

Production read-only check (`production-catalog-readonly.json`, 23:56Z): PostgreSQL 17.6; the six neighbouring
functions have the clone's md5s; BEFORE INSERT triggers `main_messages` = guard_account_content_write,
guard_media_thread_removal, media_reference_fence, risk_block_contact and `dm_messages` = guard_account_content_write,
media_reference_fence, risk_block_contact (as in the clone); indexes `(thread_id, created_at DESC)` present on both;
owner `postgres`; `message_commit_order_v1` absent.

Files: `TRACK_B_2026-10-03_message_commit_order.sql` sha256 `0ccd1088e249c68d742647733d585f5bbc4cdc9b3e802bfeaa5ea5a5df7d7878`,
`.rollback.sql` sha256 `f012287f7cff4206d98c7de791e3de61dd596181e205b31f53fd42a5b4513f28`. Both idempotent,
`lock_timeout 5s`. The repo rule "apply every migration you write" yields to the brief: only the lead applies.

## 4. The lost send's transient duplicate (owner window A, step 2)

Reproduced end to end (`messagesLostSend.pgproof.mjs`, `lost-send.json`): the send commits, its answer is lost
(reset after the 201), the message's own doorbell rereads the conversation and the server copy lands next to the
pending row; the retry waits 1.5 s (`reliableSendPolicy.js` `SEND_RETRY_DELAYS_MS`), checks the operation
(`GET /rora/main/actions/main_message/:id`, answered from the receipt) and settles. **Two copies for 1,327 ms**
locally (2.2 s on the A16, whose check took ~0.9 s). The server held exactly one row.

Cause: `MessagesSection.jsx` 860-864 (the full merge keeps pending rows next to the snapshot, 863; a since merge,
`mergeById`, does the same) has no key that ties a pending row to its committed twin. **Client-only defect.** No
server response or cursor detail contributes; the server only lacks a correlation key in its rows.
`threadLoadOrder.js` and the since cursor are not involved. Fixes, both exact (by operation id, never by text):

| Fix | Change | Two copies on screen |
|---|---|---|
| Client only (recommended for C) | in `deliverQueuedMessage`, when a load brings an own message while a send's outcome is unknown, run that send's operation check at once instead of after the backoff | **39 ms** (one round trip) |
| Server additive + client | thread reads add `clientOperationId` to the **caller's own** rows (`main_messages.client_operation_id` already exists); the merge drops the pending row whose operation id is shown | **never** |

## 5. Other findings (not changed here)

1. **"Load older" disappears after any since load** (shared client and web): `MessagesSection.jsx` 867-868 merges
   a since answer's `{ hasMore, nextSince, limit }` into the state that `loadOlderMessages` (2347) and the button
   (4039) read, so "more newer rows: false" overwrites "more older rows: true". Observed on the real stack
   (`load-older-after-since.observation.txt`: `hasMore` true after opening a 46-message conversation, false after one
   since load). Client fix: merge only `nextSince` from since answers. (A server-side rename of the since flag would
   also work but is a response change; not done.)
2. **Subscription catch-up is since-only** (`MessagesSection.jsx` 1650-1653): an edit or delete made between a
   conversation's opening load and its subscription taking effect is not shown until the next full reread.
3. **Read positions of others are in the thread payload**: `shapeThreadSummary` returns every participant's
   `lastReadAt` to every participant (`messagingModel.js`, participants mapping). No client renders it, but the data
   is disclosed; relevant to "avoid disclosing readers". Product/owner decision.
4. Older pages (`before`) still compare `created_at` only: a historical instant cut by an older-page boundary can
   skip rows. New rows cannot tie after the migration.
5. A Look Into thread's first load returns the **oldest** page (ascending + limit, `lookIntoService.js`); noticed, not
   examined further. Verse chat unread counting also compares `created_at` (`verseModel.js` 1184); not examined.

## 6. Commits (`server/phase8b-f-messages`, on `e5a0297c`)

| SHA | What |
|---|---|
| `5428268d918739c696f64cf900cace6c904cff0a` | fix(messages): commit-order migration + rollback |
| `6e2131dedf970f7209262fa0ef560ed379c37aa1` | fix(messages): `(created_at, id)` since cursor (Main, Look Into) + unit test |
| `df5ee6a404c314377fbc7027d8cfdbe1aa3978b5` | fix(legal): re-record `lookIntoService.js` (no data collection change) |
| `c8d2c5a45997395afc52d294c43a360b0c265180` | test: the installed shared client in node, one copy per device |
| `8d67d6c21eba2ae80b5a55e093944bb0bb20dba9` | test: since-cursor proof + migration rehearsal |
| `dd945a78aab31910be318290b9328054ede22034` | test: echo-fold interleavings + lost-send proof |
| `d15b3d3b822d7574f2655a16c27e8f56cccf2856` | test: the exact read-echo protocol as diffs + unit tests |
| (this report's commit) | docs: report + evidence |

## 7. Tests and evidence (`phase8b-followup-messages-2026-10-03-evidence/`)

All docker proofs: `cd backend-logic && sg docker -c "RORA_PROOF_STATE=<state.json> node --experimental-test-module-mocks --test tests/<file>"`, one at a time.

| Run | Result | Evidence |
|---|---|---|
| `messagesSinceCursor.pgproof.mjs`, old tree `e5a0297c` | **2/9** (7 defects) | `since-cursor-old.*`, `old-tree-run-manifest.txt` |
| same, old app + migration | 7/9 | `since-cursor-old-app-with-migration.*` |
| same, new app without migration (`RORA_CURSOR_MIGRATION=off`) | 4/9 | `since-cursor-new-app-only.*` |
| same, fixed tree `dd945a78` | **9/9** | `since-cursor-new.*` |
| `node tests/messageCommitOrder.restore.mjs --state=...` | **9/9 PASS** | `message-commit-order-rehearsal.*` |
| `messagesReadEcho.pgproof.mjs` deployed / `changed` / ring+proposed / ring+installed / deployed+proposed | **23/23 / 20/23 / 23/23 / 23/23 / 23/23** | `read-echo-*.json/txt` |
| same with `server.readEcho.diff` applied: proposed / installed client | 23/23 / 23/23 | `read-echo-server-diff-*` |
| `messagesLostSend.pgproof.mjs` | 3/3 | `lost-send.*` |
| `node --test tests/messageCursor.test.mjs` | 5/5 | `unit-and-contract-tests.txt` |
| legal guard test 2/2; repository `assertLegalArtifactIntegrity()` ok; realtime gateway 29/29; mechanical backend 9/9; internal sharing 19/19; Look Into communication ok; `lookIntoSummaryConcurrency` (vitest) 8/8 | pass | same |
| installed client's own unit tests (ownReadEcho, threadLoadOrder, coalescedRuns) 20/20; proposed ownReadEcho 6/6 | pass | same |
| "Load older" after a since load (observation, `scripts/load-older-after-since.observation.mjs`) | 1/1 (hasMore true → false) | `load-older-after-since.observation.txt` |
| Production catalog, read-only (`scripts/production-catalog-readonly.mjs`) | matches the clone | `production-catalog-readonly.json` |

Tests vs live: everything above is proof-environment evidence. **No live evidence exists**; §9 lists what to run.

## 8. Protocol, response and schema changes

- **Schema:** one function `public.message_commit_order_v1()` and two triggers (`thread_commit_order` on
  `main_messages`, `a_thread_commit_order` on `dm_messages`). No table, column, index or grant. Not applied.
- **Responses:** none. The read answer is unchanged (no `changed`). Cursor format unchanged; a since page now
  continues inside an instant (strictly more complete). Bound file re-recorded: `lookIntoService.js`.
- **Proposed, not made:** the read-echo protocol (§2.4) and `clientOperationId` on own rows (§4).

## 9. For the lead: apply and live checks (test accounts 50/64/78 only)

1. Apply (any time; independent of the app deploy, which is backward compatible either way):
   `psql -v ON_ERROR_STOP=1 -f backend-logic/scripts/sql/TRACK_B_2026-10-03_message_commit_order.sql`
   (fails fast after 5 s of lock wait rather than queueing message writes).
2. Catalog (read-only): `to_regprocedure('public.message_commit_order_v1()')` present, md5 of its
   `pg_get_functiondef` = `93e9083e1eb617feb059f177cdeaca6b`; the two triggers exist; `has_function_privilege` false
   for anon/authenticated/service_role; the six neighbouring md5s still equal `production-catalog-readonly.json`.
3. Runtime: as test accounts 50 → 64, send two messages; both answer 201 and `GET /rora/main/messages/threads/:id`
   shows them in send order with distinct `createdAt`; `?since=<createdAt>|<id>` of the first returns the second;
   64's unread summary counts them and reading clears it; edit and delete of one still refresh.
4. Rollback if needed: the `.rollback.sql` (idempotent); the app change needs no rollback.

## 10. Phone retests

No contract changed, so these are regression checks after the deploy and the migration: (1) open DM on each phone,
the peer sends two messages a second apart: each appears once, unread clears; (2) the peer edits then deletes one:
both show without reopening; (3) a Look Into (Verse DM) conversation: an incoming message appears; (4) with the
stream down (airplane mode on and off inside the conversation) a message sent meanwhile appears after the poll or
the resync. Known and unchanged: "Load older" disappears after the first since load (§5.1); a lost send's answer
still shows a duplicate for ~1.5–2.2 s until a client fix (§4).

## 11. Remaining risks

- The echo fold stays as installed: one extra full reread per own read until the protocol is adopted. Returning
  `changed` without the client change would re-open CE1–CE3.
- Doorbells lost on a cross-instance hop (rolling deploys) are recovered only by the next full reread; the polling
  floor is since-only and does not show edits or deletes (independent of this work).
- The commit-order edge in §3.2 (deleted newest message plus a clock stepping back); READ COMMITTED writers only.
- The harness mirrors MessagesSection rather than running React; React's effect timing is approximated (one effect
  pass per batch). The client modules themselves are the installed bytes.

## 12. Decisions made here

- Did **not** return `changed` (correctness over request savings, per the brief); specified the protocol instead.
- Chose a database-side ordering (migration) over a cursor-format change, so installed clients are fixed without a
  client change; the lead applies it.
- Did not change the older-page (`before`) cursor or the since `hasMore` (both would change responses before C).
