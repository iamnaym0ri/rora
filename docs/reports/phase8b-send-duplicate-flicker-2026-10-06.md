# Phase 8B — a lost or late send answer showed the message twice (open conversation)

Status: **FIXED LOCALLY — device verification pending (lead).** Node tests, source reading and a local build only; no phone, adb, DevTools or live API was used while the A16 test window ran.

Worktree `C:\rw\sendup`, branch `helper/send-dup`, base `a60312e6` (local C6 preparation). Fix: **`aee38373`** (`fix(messages): a lost or late send answer no longer shows the message twice in an open conversation`). Not pushed, not merged. Not legal-bound (no changed path is in `shared/legal/release.json`).

## Defect (W-A, Galaxy A16, C5, 6 Oct)

Conversation open on screen (phone layout), one send whose answer is cut after the server's 201 (`1-rst-…T1532.json`) or held 4 s (`1-late-…T1532.json`): the cue showed `["sent","pending"]` for 910 ms / 886 ms before merging into `["sent"]`. The server held exactly one message per operation (`count: 1`, operation `confirmed`). With the conversation behind the phone's list (`1-rst-…T1515.json`) there was never a second copy. Twins (`1-twins-…T1516.json`, `1-twins-rst-…T1516.json`) correctly ended as two.

## Root cause

`rora-frontend/src/main/messages/MessagesSection.jsx` at `a60312e6`:

- The send's doorbell makes the open conversation reread in full. `loadThread`'s full merge (**:890–895**) puts the snapshot, which already holds the server's copy, next to every pending row whose send is live (`sendLive`, **:874**; kept at **:894**). The list then held the copy *and* the pending row.
- Only after that merge does `loadThread` notice one of our messages it had not shown (**:905**) and ask `reconcileSends` (**:2852**), which asks the server by operation ID (`job.actions.peek()`, **:2865**, one more `GET /rora/main/actions/main_message/<op>`). The two rows merge only when that answer comes back and `settleSentMessage` (**:2700**) drops the pending row: about 0.9 s on the A16 (in the T1532 run the check took ~0.9 s; operation checks at +2.21/+2.43/+3.15 s, merge at +3.19 s).
- The render (**:4304**) drew `messages` as held.

Behind the phone's list, rereads are deferred (`rereadOpenConversation`), so the copy only arrived after the send had settled — hence no double there.

**What identifies the copy.** Nothing in the thread's rows. The send stores the operation in `main_messages.client_operation_id` (`backend-logic/roraArch/reliability/operationIdentity.js:54–58`), but every read selects `id, thread_id, sender_id, body, body_enc, meta, attachments, created_at, edited_at` (`backend-logic/roraArch/models/messagingModel.js:350, :396, :800`), `meta` carries no operation or client ID, and the Main thread stream is a doorbell with no payload (`backend-logic/realtimeArch/realtimeEmit.js:139`). Only the operation check, or the send's own answer, names the message ID. No server change was made.

## Fix

**`rora-frontend/src/main/messages/lib/sendCopies.js`** (new, pure). `withoutSendCopies(rows, viewerId)` leaves a send's server copy out of what is *rendered* while that send's pending (or stopped-unconfirmed) row is in the list. The row on screen is the pending row itself, so it keeps its words, place, local attachment preview and state. Its copy takes over in the same render that settles the send by ID, through the unchanged `settleSentMessage`. A server row counts as a send's copy only if all of these hold:

1. It is ours, in that conversation, and neither forwarded nor shared.
2. It is newer, in the server's own `(created_at, id)` order, than every message the conversation showed when the send was posted (`postedAfter`, from `newestShown`). The server stamps a message as it stores it (`messagingModel.js:727`), which is after the POST. The commit-order trigger (`TRACK_B_2026-10-03_message_commit_order.sql`; recorded as live in `phase8b-main-acceptance-messages-2026-10-05.md`) makes that order strict. So an earlier identical message is never taken.
3. It has the same words, the same reply target and the same number of attachments.
4. No earlier pending row has taken it already (oldest pending row first).

**`MessagesSection.jsx`** (`aee38373`):

- `deliverQueuedMessage` sets `postedAfter` (`markPosted`, **:2748**, called at **:2768**) just before a new submission's POST. It is never re-marked on a retry of the same operation. It is not set while the conversation has not loaded here (`loadedThreadRef`).
- A stop that releases the journal (refused outright, or never posted) clears it (**:2821**).
- The conversation renders `shownMessages` (**:1327**, **:4320**), and the scroll hook counts what is shown (**:1328**, **:1331**).

Settling is still by operation ID only. `reconcileSends`, the journal, retries, the idempotency key, the request/response contracts and `rora.recovery.v1` are untouched. The content match only decides what is hidden for that one round trip, never what is settled. The row therefore turns from pending to sent at the same moment as before (when the check or the answer confirms it). Only the second copy is gone.

## Why twins stay two and nothing is dropped

- **Twins.** A conversation's journal holds one submission at a time (`useReliableAction` scope per conversation). A second send is therefore posted only after the first is settled. The second's `postedAfter` is taken at its POST, so it already covers the first twin's copy, and a queued send that has not posted stands for nothing. The tests include a negative control: a baseline taken when the second twin was typed would have hidden the first twin.
- **Nothing dropped.** The copy is never removed from state. It is hidden only while its pending row is in the list (conversation memory keeps server rows only, so a pending row exists only on the screen that sent it). If the send settles as a different message (an identical message from another device was taken by mistake), the pending row becomes that message and the earlier one shows again: both are visible. A send refused outright, or never posted, hides nothing.

Expected on the A16 (prediction, not measured): rst and late show `["pending"]` until the operation check answers (about +3.2 s / +2.9 s in the T1532 runs), then `["sent"]`. There is no `["sent","pending"]` sample. Twins and twins-rst stay as recorded.

## Edges left as they were (deferred, not regressions)

| Case | Behaviour |
|---|---|
| A submission left from an earlier session (`tmp_saved_*`) | It has no `postedAfter`, so it is shown as before: a double for one check, which its retry runs at once. |
| A send posted before the conversation's first load landed here | No baseline is taken, so it behaves as before. |
| An identical message of ours sent from another device in the same seconds | It may be the one hidden until the send settles by ID, then both show. The count can be off for that one round trip; nothing is lost. |
| A peer message stored between the copy and the reread | At settle the message moves to its server position, as before. |
| Look Into (Verse) sends | A different send path; not in scope. |

Audit note: the evidence's `operationsResolved[].messageId: null` comes from the script, not the product. The check answers `{ state, operationId, result: { payload: { id } } }`, with no top-level `messageId` (`operationService.js:30–40`).

## Tests run (in `C:\rw\sendup`)

| Command | Result |
|---|---|
| `node --test src/main/contracts/sendCopies.test.mjs` (new) | **13/13** pass |
| same tests against `a60312e6`'s `MessagesSection.jsx` (negative control) | the 2 wiring tests fail, as intended |
| `npm run -s test:account-state` | **228/228** pass (215 existing + 13 new; includes `messagesSendReconcile` and `threadPaging`) |
| `npm run -s test:mobile` | **165 pass, 3 skipped, 0 fail** |
| `npx eslint` on the 3 changed files (+ `messagesSendReconcile.test.mjs`) | clean |
| `node --test tests/legalArtifactGuard.test.mjs` (backend-logic) | **2/2** pass |
| `npm run -s build` (with prebuild command-panel check and postbuild private-data-plane assertion) | passes; bundle assertion 0 forbidden findings |

The new tests replay the component's own state changes (full reread with `sendLive`, since merge, stream insert, `settleSentMessage`, stop), pinned by source assertions, and count copies the way `wa-send-cases.mjs` does. They cover:

- a lost answer and a late answer;
- since loads and stream inserts;
- twins, and twins with the first or the second answer lost;
- an attachment message (the local preview is kept until settled);
- an older identical message never being taken;
- refused, stopped-unconfirmed, and settled as another message;
- baseline ordering, including microsecond stamps.

## Not verified

- Device behaviour on the A16 or the iPhone: phone layout, the frame-by-frame copy timeline, and an attachment send. This is for the lead's device pass.
- That the commit-order trigger is live today. That rests on the 5 Oct report; no live catalog was read. Without it the rule still holds unless API clocks are out of step by more than a network round trip, and a missed match only brings back the old one-round-trip double.

## Files

- `rora-frontend/src/main/messages/lib/sendCopies.js` (new)
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/contracts/sendCopies.test.mjs` (new)
- this report
