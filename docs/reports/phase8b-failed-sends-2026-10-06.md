# Phase 8B: a DM that did not go vanished, and one was later sent by itself

Status: **FIXED LOCALLY. Device verification is pending (lead).** Only node tests, source reading and a local build were used. No phone, adb, DevTools or live API was touched while the physical test window ran.

Worktree `C:\rw\failsend`, branch `helper/failed-sends`, based on `5bb6a4eb` (local C6 preparation). Fix: **`f2bedeeb`**. Nothing was pushed or merged, and no server change was made. Not legal-bound: none of the changed paths is in `shared/legal/release.json`, and `legalArtifactGuard` passes 2/2.

## Defect

- **Owner, iPhone, C5, 6 Oct (DM iamnaym0ri ↔ mr.jj).** A video send was refused, and then a plain text did not go either. The owner sent a message in another conversation, came back, and both unsent messages were gone. The server had neither.
- **A16 reproduction** (`runs/wm1/owner-failed-persist.json`). A text whose POST was answered `413 { message: "File too large" }`:
  1. showed "Not sent · File too large Tap to try again", with `action:message:main:2` in the store;
  2. had **no row** after another conversation was opened and conversation 2 reopened, while the journal still held it;
  3. was **posted by itself** after Messages was left and reopened, and the server stored it as id 277.

## Causes (verified, at `5bb6a4eb`)

1. **The journal and the policy disagreed about 413.**
   - `rora-frontend/src/platform/reliableSendPolicy.js:30` refuses 400, 403, 404, 409, 410, 413 and 422 ("Not sent", never retried in the session).
   - `rora-frontend/src/platform/reliableActions.js:67-68` released a first POST only on 400, 403, 404 and 422. So a 413 was saved as `unknown` (`:73`), and `clear()` refused to drop it.
   - The kept operation then did two things:
     - It held the conversation's only slot. The next message got `operation_pending`, and `resolveHeldSlot` (`MessagesSection.jsx:2733-2752`) **re-posted the refused message** (`:2740`). That was refused again, so the new message stopped "Not sent · An earlier message is still waiting." (`:2800`). This is the owner's text behind the video.
     - After a remount, the leftover-send effect resumed any `unknown` journal row (`:3047-3052`): a GET check, then a POST under the same ID. That is A16 step 3 (id 277).
2. **A stopped row lived only in the open conversation's `messages`.**
   - Stopping wrote the job to `failedSendsRef` (`:2821-2825`) and patched the row in `messages`.
   - Conversation memory keeps server rows only (`conversationMemory.js:31`), and the memory restore replaced the list with `setMessages(remembered)` (`:1252`).
   - The full load kept own rows only if they were **still in `prev`** (`:900`, `sendLive` at `:880`).
   - So after a conversation switch the row was gone, while its job and journal row stayed. That is A16 step 2.
   - After a remount nothing brought back a released refusal, because the journal no longer held it.
3. **A stopped row could not be removed.** `canDelete={mine && !message.pending && !message.failed}` (`:4399`).
4. Found on the way:
   - A journal row left in `failed` state became a JSON text-only payload (`:3038`, `:3043`). Its tap would have sent the text without its attachments or GIF.
   - `operation_format` mapped to "refused, send as new" (`reliableSendPolicy.js:50`). When a remounted screen's leftover run lost the race to the earlier screen's run of the **same operation**, it said "Not sent" for a message that had been sent, and its tap would duplicate it. This was latent before, but kept rows would have made it persist.

## 409 and 410: left kept, why

The send route (`backend-logic/roraArch/mainController.js:1400`) answers 409 for three reasons:
- `legal_version_stale`: middleware before the handler (`middlewares/legalReleaseBoundary.js:72`).
- `conversation_closed`: a BEFORE INSERT trigger refusing the insert (`messagingService.js:1057`; `scripts/sql/2026-09-08_legal_media_invalidation.sql:113`).
- `idempotency_conflict`: thrown when a **receipt already exists** under the operation ID with another request hash (`reliability/operationIdentity.js:40`).

It answers 410 only as `operation_expired` (an expired receipt exists, `:42`) or `operation_committed_unavailable` (committed, `:50`; `messagingService.js:805`).

So neither status proves that nothing was stored under the operation. Both stay refusals the journal keeps (unchanged). The first two 409 codes are provably pre-commit; a code-level release for them is possible but was not done, so the rule stays per status.

413 and 415 never follow a commit on this route:
- `express.json({ limit: "2mb" })` answers them before any handler (`server.js:177`).
- multer maps an oversized file to 400 (`middlewares/multer.js:99-106`).
- No handler answers 413 or 415.
- A proxy in front of the API answers before the server.

## Fix

**`rora-frontend/src/platform/reliableActions.js`**
- `DEFINITE_REFUSALS = [400, 403, 404, 413, 415, 422]` (`:12`) is used by the first-POST release (`:78`). The comment says why 409 and 410 are not in it.
- New `discard(account, scope)` (`:120`). It is used only by an explicit delete. It drops the row without any request, and it is refused while a request of that operation is in flight (that answer would write the row back).

**`reliableSendPolicy.js`**
- `REFUSED_STATUSES = DEFINITE_REFUSALS + 409 + 410` (`:37`), so the two lists agree by construction.
- `operation_format` → `{ action: "gone" }` (`:65`).
- A proxy's 413 or 415 without a JSON body gets a readable reason (`:47`).
- `stoppedSendLabel` (`:90`) adds a full stop to a bare server reason ("File too large." before "Tap to try again"). It can also omit the tap.

**`useReliableAction.js`**: new `saved()` (the journal row now) and `discard()`.

**`src/main/messages/lib/unsentSends.js`** (new, pure)
- One recovery-store row per account and conversation: key `unsent:message:main:<threadId>`, type `unsent`, value `{ v: 1, rows: [...] }`.
- Each row is a message that stopped **"Not sent"**:
  - **refused**: if its operation was released, the row is the only record; if the journal keeps it, the row carries that operation's ID;
  - or **held back** behind an earlier message.
- It stores words, reply and GIF, and **files by name only**: no bytes, no blob URL.
- At most 20 per conversation. It expires with the store's 7-day TTL.
- Also holds the row, meta and payload builders, plus `liveSendRows`.

**`MessagesSection.jsx`**
- **Rows travel with their jobs.**
  - `sendMainMessage` hands its row to the job (`:3047`), and an effect keeps `job.row` equal to what is shown (`:1301`).
  - The full load (`:910`) and the memory restore (`:1268`, in the **same** render as the remembered rows, so `useMessageScroll` does not pull the view down) give a conversation back the rows of its sends that are queued, pending or stopped.
- **Stop** (`:2860-2876`):
  - The journal row is read before release.
  - The failed job records `op` (when the journal keeps it), `refused`, and its patched row.
  - Refused or held-back messages are kept with `unsentSends.keep`. Unknown, `rate` and `auth` outcomes are not kept there (see Deferred).
- **Adoption** (`adoptUnsentSendsRef`, `:3094`, called on every conversation open, `:1253`)
  - Each kept message gets back its row and a failed job.
  - If the journal slot still holds its operation, the job is `recovering`, so the leftover send skips it (existing guard). A tap retries it under that operation.
  - If its operation is gone, or its files did not survive, it is `final`: it can be read and deleted, and has no tap.
- **Never posted by itself.**
  - `resolveHeldSlot` returns early for a refused held message (`:2765`).
  - A leftover in `failed` state is kept "Not sent" and adopted, with its files and GIF (`:3135`).
  - A leftover in `unknown` state is still resumed (today's behaviour). It now shows its files by name and carries its operation (`:3157`).
  - `gone` (`:2815`) drops that run's row and rereads, so the server's copy or the earlier run's kept row is what shows, once.
- **Retry tap** (`:3054`) forgets the kept copy. A new submission is journaled before it is posted.
- **Delete** (`:3073`):
  - `canDelete={mine && !message.pending}`; the menu label is "Delete message" and the confirmation reads "Confirm: Delete message" (`:4510-4532`).
  - Nothing is sent. The journal row is dropped only if the slot holds this message's operation.
  - The conversation is reread, so a copy the server took after all shows as sent.
- **Reconcile**: a kept message found committed is forgotten (`:2948`).
- **No tap where it cannot send**: a row that cannot be sent as it stands renders its label as plain text (`:4717`; `main.css:36839`). Its text is "Not sent · Attach the same files again to send this."

Store compatibility: `action:*` rows are unchanged. The new rows add a key prefix and type that older builds ignore and the store's TTL expires. Account change, logout and session end clear them with everything else (`attachRecoveryBoundary`). Reads are per account.

## Why nothing can arrive twice

- Every submission still has one operation ID. It is journaled before its first POST, and every retry of that operation uses the same Idempotency-Key.
- An operation is released only on a **first-POST** answer that proves no row was written (see above). A tap on a released message is a new submission, and the server has nothing under the old ID.
- A refusal the journal keeps (409/410, or any refusal after an unanswered try) is retried only by a tap, and only under its own ID. The server replays a stored result for a repeated ID.
- Nothing posts a "Not sent" message by itself:
  - the leftover send skips adopted ones;
  - `resolveHeldSlot` does not post them;
  - `gone` never creates a submission.
- Delete sends nothing. `discard` cannot run while a request is in flight, so no late answer brings the operation back.
- Unknown outcomes are unchanged: check by `GET /rora/main/actions/main_message/<id>` first, and post again under the same ID only if the server does not have it.

## Tests (in `C:\rw\failsend\rora-frontend`)

| Command | Result |
|---|---|
| `node --test src/platform/sendRefusalRelease.test.mjs` (new) | **5/5** |
| `node --test src/main/contracts/failedSendsPersist.test.mjs` (new) | **17/17** |
| `node --test src/platform/reliableSendPolicy.test.mjs` | **12/12** (9 existing, `operation_format` updated, +3) |
| `npm run -s test:account-state` | **260/260** (243 before + 17) |
| `npm run -s test:mobile` | **173 pass, 3 skipped, 0 fail** (168 before + 8) |
| Negative control: old release list `[400,403,404,422]` | 4 fail: A16 case, owner's case, 413/415 release, free slot |
| Negative control: `5bb6a4eb` `MessagesSection.jsx` | the wiring pins fail |
| `npx eslint` on the 9 changed files | clean |
| `node --test tests/legalArtifactGuard.test.mjs` (backend-logic) | **2/2** |
| `npm run -s build` (prebuild command-panel checks, Vite, postbuild bundle assertion) | passes; 0 forbidden findings |

`failedSendsPersist.test.mjs` replays the component's decisions on the real journal, recovery store, session boundary, policy and `unsentSends.js`. It runs on one phone whose storage outlives Messages and restarts, against a fake API that stores once per operation. Wiring assertions pin the replay to the component. It covers:

- **A16 case:** a 413 "Not sent" row survives another conversation, Messages left, and a restart. It is posted once and never again; the server has no copy; its tap sends it once, as a new operation.
- **Owner's case:** a refused video does not block the text after it. After a restart the video says to attach the file again and has no tap; delete removes it; no bytes or blob URLs are stored.
- **409 kept:**
  - it says "Not sent" after a restart and is never posted by itself;
  - a later message waits honestly;
  - delete frees the slot.
- **Kept refusal tap:** it goes under its own operation, and one copy is stored.
- **Unknown outcome:** visible while pending; resumed **once** after a restart, under the same ID; stored once.
- **Lost answer:** found by its operation, not posted again.
- **Order:** stopped and pending rows come back in order after a switch.
- **`gone`:** shows one kept row, never its own "Not sent".
- **Account isolation.**
- **Per-conversation cap and op de-duplication.**
- **Payload and row building:** GIF, reply, held back, and an operation that is gone.

## Deferred and known limits

| Item | Behaviour |
|---|---|
| 409/410, or a refusal after an unanswered try | Kept by the journal, so it keeps its conversation's slot. A later message says "Not sent · An earlier message is still waiting." until the kept one is retried or deleted. Delete frees the slot at once. Never posted by itself. |
| 429 (`rate`) and 401 (`auth`) | Unchanged: the label says "Not sent" but the journal keeps them as unknown. They stay visible across conversation switches. After Messages is left or a restart they are resumed under the same ID (today's behaviour). 401 usually ends the session, which forgets all recovery data. Follow-up: a journal rule that releases when *every* POST got a definite answer (sound, because no earlier try can still be in flight, and covers 429). |
| Window after a retry tap | Between the tap and the new submission being journaled (milliseconds, or while it waits behind another send), a kill loses the message. A freshly typed message has the same window today. |
| Files after a restart | A refused message with files can be read and deleted, not re-sent: a DM row has no reselect flow. The user attaches the file again in the composer. |
| Ordering and retention | Stopped rows stay at the bottom of their conversation (unchanged rule). Kept rows expire 7 days after their last write; at most 20 per conversation. |
| Web, two tabs | A kept row retried in one tab still shows in the other until it reopens the conversation. |
| Look Into (Verse) sends | A different path, not in scope. |

Audit: no mismatch. Both causes named in the brief were confirmed; the further causes are listed under 4.

## Device test for the lead (A16 first, then iPhone)

Use a build with `f2bedeeb`.

1. **Rerun the A16 script** `scripts/wm-failed-persist.mjs` unchanged. Expected:

   | Step | Row | Store keys |
   |---|---|---|
   | "refused send" | `failed: Not sent · File too large. Tap to try again` (the full stop is new) | `draft:message:main:2`, `unsent:message:main:2`, and **no** `action:message:main:2` |
   | "back in conversation 2" | the same row | the same keys |
   | "Messages left and reopened" | the same row (**not** "sent") | |
   | "after a restart" | the same row | still includes `unsent:message:main:2` |
   | "server copies (expected none)" | `[]` | |

   Then tap the row. It turns sent, the server shows one copy, and the `unsent:` key is gone.
2. **Delete.** Repeat the refused send. Open the row's ⋮ menu, choose **Delete message**, then **Confirm delete**. Check frame by frame:
   - the row is gone at once;
   - no POST is made;
   - the `unsent:` key is gone;
   - after a restart the row is still gone.
   Also check that the menu item and the plain "Not sent" label meet the owner's visual standards.
3. **The owner's case.**
   - Set the harness to answer 413 only for `multipart/form-data` POSTs to `/rora/main/messages/send` and to continue everything else.
   - Send a video, then a text. The text sends at once; the video row says "Not sent · File too large. Tap to try again".
   - Send in conversation 209, then come back. Both rows are there: the text sent, the video "Not sent" with its preview.
   - After force-stop and relaunch, the video row reads "Not sent · Attach the same files again to send this." with no tap, its file named. Delete it through the menu.
   - The server has only the text.
4. **Unknown outcome.**
   - With airplane mode on, send a text and wait for "Not confirmed · Tap to retry".
   - Switch conversations and come back: the row is still there.
   - Force-stop, turn the network back on, relaunch, and open the conversation. The row shows pending, then sent. The server has exactly one copy, and every POST in the trace carries the same Idempotency-Key.
5. **iPhone:** repeat steps 1 to 4 in the DM iamnaym0ri ↔ mr.jj (shared code; the iPhone's localStorage persists like the A16's).

**On the owner's iPhone, check first: the C5 leftover.**
- The old build saved the refused video's operation as `unknown`. Its text went nowhere: blocked, in memory only, so it is lost. The new build cannot tell that row from a genuine unknown outcome.
- If `action:message:main:2` is still in `rora.recovery.v1` for account 28, opening the DM resumes it once:
  - it is checked by its ID;
  - it is **not posted**, because its file did not survive the restart (`attachment_reselect`);
  - it then shows "[file name] · Not confirmed · Attach the same files again to send this. Tap to retry".
- Until that row is deleted (⋮ → Delete message), it keeps the DM's slot, so a new text there says "An earlier message is still waiting." This is honest for an unknown outcome, and the leftover cannot arrive twice.
- **Delete it before testing step 3 in that DM**, or test in another DM.

## Files

- `rora-frontend/src/platform/reliableActions.js`
- `rora-frontend/src/platform/reliableSendPolicy.js`
- `rora-frontend/src/platform/useReliableAction.js`
- `rora-frontend/src/main/messages/lib/unsentSends.js` (new)
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/platform/sendRefusalRelease.test.mjs` (new)
- `rora-frontend/src/main/contracts/failedSendsPersist.test.mjs` (new)
- `rora-frontend/src/platform/reliableSendPolicy.test.mjs`
- `rora-frontend/src/main/contracts/messagesSendReconcile.test.mjs`
- this report
