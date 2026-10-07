# C6 shared-client contract: media admission, typed errors and reliable-send recovery

**Owner of the shared JS:** Android (C6). **iOS native:** iMac, only where noted. **Server lead:** prepares this contract and a reviewable patch **against the actual C6 head** once it can be fetched (blocked: the Git key must be unlocked; see the ledger, M01.4/M01.5). This document describes the server behaviour on branch `server/media-safety-implementation`. Nothing here is a competing implementation; the patch is applied by the Android lead.

File anchors: the C5-equivalent files on the server, to be re-resolved against C6.
- `rora-frontend/src/platform/reliableActions.js`
- `useReliableAction.js`
- `reliableSendPolicy.js`
- `recoveryStore.js`
- `main/messages/MessagesSection.jsx`
- `main/messages/lib/attachmentTypes.js`
- `messageNormalize.js`
- `conversationMemory.js`
- `installedClient.js`

## 1. Server responses C6 can rely on

### 1.1 `POST /rora/main/messages/send` (and Look Into send)

| Response | Meaning | Journal action |
|---|---|---|
| 201 `{payload:{id:<number>, …, _moderation?:{admission:{state, since, reasonCode?}, review:{stage}}, visibleAt?}}` | Committed. Media may be held (`admission.state` ∈ `checking`, `awaiting_review`) | `confirmed`; render from `_moderation.admission` (§2) |
| 400 `{code:'unsupported_media_type'\|'invalid_media_bytes'\|'file_too_large'\|'too_many_files', definite:true, operation:{state:'not_committed'}}` | Refused before commit, **after** the server checked the receipt | **Definite on any attempt** when `definite:true` and `operation.state === 'not_committed'`. Row "Not sent" + reason; draft restored |
| 409 `{code:'operation_cancelled', definite:true}` | The operation was cancelled earlier | Remove the row; restore the draft |
| 409 `{code:'idempotency_conflict'}` | Payload differs under the same key | Stop; offer "Recover original" (GET) |
| 409 `{code:'media_upload_key_conflict'}` / 410 `{code:'media_upload_expired'}` | The stage can't be reused | Stop; offer re-pick as a **new** submission after cancelling the old one |
| 503 `{code:'media_upload_transient'\|'temporarily_unavailable'}` + `Retry-After` | Transient, before commit | Retry with the same key after `Retry-After` |
| 503 `{code:'outcome_unknown'}` | The server may have committed | Reconcile (GET status) before any retry |
| 503 `{code:'media_uploads_paused'}` | Rollback mode `refuse_new` | Stop media ("Sending photos and videos is paused for now. Text still works."); text unaffected |
| 500 (unexpected) | Unknown | Reconcile, then retry under the same key |

### 1.2 `GET /rora/main/actions/:kind/:operationId`

| Response | Meaning |
|---|---|
| 200 `{state:'committed', committed:true, result:<owner view including _moderation + admission>}` | Committed, including the owner's held or removed message (no more 410 for the owner) |
| 404 `{code:'operation_not_found'}` | Not committed and not cancelled. Unchanged, for C5 |
| 404 `{code:'operation_cancelled', state:'cancelled'}` | A tombstone exists |

### 1.3 `POST /rora/main/actions/:kind/:operationId/cancel`

| Response | Meaning |
|---|---|
| 200 `{state:'cancelled'}` | A tombstone is written; a later POST under this key gets 409 `operation_cancelled`. **The server serializes this against an in-flight insert**: either the insert committed first (then the answer is `committed`) or it can never commit |
| 200 `{state:'committed', result}` | Already committed. **Never shown as "recalled".** Offer normal delete only |

Old C5 behaviour against the new server stays safe: no duplicates, and no recipient exposure before release.

## 2. Message state model (sender)

| Source | Shown |
|---|---|
| Journal `pending` / `sending` | "Sending…" with local preview |
| `admission.state === 'checking'`, for up to `CHECKING_LABEL_DELAY_MS = 2500` after send | "Sending…" (ordinary progress; no moderation wording) |
| `admission.state === 'checking'` after the delay | "Checking media…" (unobtrusive) |
| `admission.state === 'awaiting_review'` or `viewerVisibility === 'under_review_notice'` (C5 field) | "Awaiting review" |
| `admission.state === 'refused'` or `viewerVisibility === 'removed_notice'` | "Not delivered" + reason; actions Remove / Replace |
| Journal `unknown` | "Not confirmed" + Check again / Retry / Remove from this phone (§3.4) |
| `admission.state === 'released'`, or no `_moderation` | Normal sent (separate from read receipts) |

A **bare media 404** shows "Attachment unavailable" and never "review". `toMainMessage` (messageNormalize) must pass `_moderation` and `visibleAt` through. Since-paging uses the server's `nextSince` verbatim. The server's since order is by delivery (`visible_at`), so a released message can arrive in a since page while its `createdAt` keeps its original position.

Recipient: held items are never returned. A released item arrives through the normal doorbell → since fetch, exactly once logically.

## 3. Reliable-send changes (patch targets)

1. **One journal entry per submission.**
   - Key `action:message:main:<thread>:<operationId>`, plus a per-thread index row (`message:main:<thread>:index`, bounded to 10 entries).
   - A text submission never waits on a media entry.
   - `operation_pending` is raised only for the *same* submission.
2. **Per-conversation queues.**
   - Replace the single global drain worker with one worker per conversation.
   - Retry waits are timers outside the worker, so a failing media send can't delay other conversations.
   - Ordering is safe server-side: the commit-order trigger plus delivery order.
3. **Draft preservation.**
   - Clear the composer only after `store.put` of the new journal entry returns true.
   - If the entry can't be saved (`operation_storage_unavailable`) or is refused before journaling, put the text back into the durable draft.
   - Failed and unknown rows stay in conversation memory across navigation.
4. **Exit from exhausted unknown.** The actions are:
   - **Check again:** GET status. Consumes no attempts.
   - **Retry:** same operation and files, if attempts remain or the server answered `outcome_unknown` / transient.
   - **Remove from this phone:** POST `/cancel`. As integrated with C6 (`301af7af`), this is the row's one delete action in its actions menu (C6's "Delete message" for a "Not sent" row, which sends nothing). An API without the cancel route answers a bare 404, and the row is then dropped locally.
     - `cancelled` → remove the row and restore the text to the composer.
     - `committed` → show the real message state; offer delete.
     - Offline → mark the row `remove_pending` (hidden) and resolve on reconnect. Copy: "Removed from this phone. If Rora already received it, it will still appear."
5. **Definite refusals on any attempt.** Treat `definite:true` + `operation.state:'not_committed'` as clearable regardless of attempt count. The server emits this only after its receipt check, which serializes against commit.
6. **Retry-After.** Honour the header for 503 transient; for `outcome_unknown`, GET before retrying.
7. **Capability header.** Add `dm-media-admission-1` to `X-Rora-Client` caps.

## 4. Attachments across restart (choose A for C6; B optional later)

**A. Explicit re-pick with verification (no native work).**
- After a restart, a submission with media and no live files shows "Pick the same file again to finish sending, or remove it".
- A re-pick is accepted only if `type`, `size` and the SHA-256 `digest` all equal the journal snapshot.
- A mismatch never replaces the old operation's bytes. The user is told it is a different file, and can cancel the old submission and send the new file as a new one.

**B. App-private persistence (optional; Capacitor `@capacitor/filesystem`, already a dependency).**

| Constraint | Value |
|---|---|
| Location | `Directory.Data/rora-outbox/<accountId>/<operationId>/<ordinal>` |
| Backup exclusion | iOS: set the excluded-from-backup resource value (needs a tiny native helper on iMac); Android: no-backup storage |
| Limits | ≤3 pending media submissions per account; **≤36 MiB aggregate per account**; ≤12 MiB per file |
| Expiry | 24 h |
| Account isolation | Directory per account; wiped on sign-out, account switch and `sessionBoundary.onReset` |
| Cleanup | On confirm, cancel or expiry; a startup sweep removes orphans |
| Integrity | Digest re-checked before send; mismatch → treat as A |

## 5. Recovering the stuck iPhone operation `779e7900…` (thread 2, account 28)

- **Server facts:** nothing was committed. The reserved stage expires at 2026-10-07T17:57Z and is then cleaned, so the server keeps no bytes.
- **Do not** clear app data, uninstall, or resend under a new key.
- **With C6 installed:**
  1. Open thread 2. The row shows "Not confirmed".
  2. Tap the row to show its actions and choose **Remove from this phone**.
  3. The server answers `cancelled` (no receipt exists), the row is removed, and the six-character caption returns to the composer.
  4. To send the video, pick it again. That is a new submission and passes through admission with QuickTime now allowed.
- **Before C6:** use a different conversation for tests, or wait for the C5 journal TTL (about 2026-10-13 17:57Z).
- **Evidence to capture:** the journal row before and after (`id`, `attempts`, `state`, `at`, `snapshot.files` digest only); the server status and cancel responses; no new message under the old operation id.

## 6. Tests the C6 patch must include (shared-JS, Node runnable)

| Area | Cases |
|---|---|
| `reliableActions` | Definite refusal on attempt ≥2 clears only with `definite:true` + `not_committed`; `outcome_unknown` GETs before retry; cancel → cancelled / committed / offline |
| Queue | A media submission failing 6× does not delay a text send in the same or another conversation |
| Draft | Composer text survives a pre-journal refusal and navigation |
| Re-pick | Digest mismatch is refused; a match resumes the same operation |
| Normalize | `_moderation` / `admission` / `visibleAt` survive; 404 renders "Attachment unavailable" |
| Labels | `checking` label appears only after 2.5 s; `awaiting_review`; `refused` |
| B (if chosen) | Aggregate cap, expiry, account wipe |

## 7. iOS native (iMac)

Only option B's backup exclusion needs native work. Picker MIME is unchanged (`video/quicktime` was already accepted client-side; the server and storage now agree). Rotation and playback of iPhone HEVC/H.264 MOV on Android and the website must be measured in the device rerun.
