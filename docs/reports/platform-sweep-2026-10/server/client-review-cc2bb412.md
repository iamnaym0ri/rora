# Server client-contract review: android cc2bb412 (delta from 3eef61b3)

PLATFORM-SWEEP revision 3, task `server-review-client`, execution `server-mvwahof3-blhw1` (attempt a3). Attempt a2 ended on the usage limit with no side effects, and no earlier verdict existed for this source. Input #1540 (`1fdc756b-2841-4cff-a425-2caa4140cc54`): client-source `cc2bb412aac9d47ced8d639497f15286aff5d0a2` on `android/platform-sweep`. Base of the review is my last client-contract verdict, CHANGES-REQUIRED on `3eef61b3` (#1426, `client-review-3eef61b3.md`); its passing facets carry.

**Criteria:**
- OWASP ASVS 5.0.0 L2 and MASVS v2.1.0;
- the published contracts: parent-link `.5`, minor-mode `.2`, cs1-scan `.1`, cs6-send `.3`, report-reasons `.2`, call-report `.1`;
- the owner's rule "promise only what the code does";
- the coordinator's scope note for this turn.

**Verdict: REVIEW-PASS.** R3C-1 and R3C-2 close. Every facet the coordinator named passes:
- the CS-1 refusal consumers;
- CS-6 item 2 sender behaviour, including the #264 fallbacks;
- 719;
- grooming routing (global and Verse-local);
- bindings and locks.

One non-blocking P3 copy note (R3C-4) is recorded below.

## 1. What was reviewed

- **Server trees:** `backend-logic`, `shared`, `rora-admin-portal`, `infra` and `embed-worker` at `cc2bb412` have the same tree ids as my server-source `7bff04a5`, which the iMac passed (#1539). No path outside `rora-frontend` and `docs` differs from `7bff04a5`. No server bytes were reviewed here.
- **Client delta:** 112 files under `rora-frontend/src` and 97 under `rora-frontend/tests`. Nothing else under `rora-frontend` changed:
  - no native project changes (`android`, `ios`);
  - no change to `package.json`, `package-lock.json` (sha256 `2105a67b…37be631e`, as in `3eef61b3`) or `vercel.json`.
- **Method:**
  - read the source diff against the server code at `7bff04a5`, not only against the contract text;
  - ran a git archive of `cc2bb412` for the legal check, the bindings and the client node tests;
  - wrote one new closure check for R3C-1 that runs the real controller.
- **Evidence:** `evidence/r3-client-cc2bb412/mechanical.txt` and `data-delete-retry.check.{mjs,txt}`.

## 2. Closures from the last verdict

### R3C-1 (PS-AGE-API-904): CLOSED

**What changed in `parentDataController.js` (commit `59b410e4`):**
- A recovery status read that answers exactly `404 parent_link_operation_not_found` sets `retryAllowed` (parent only).
- `retry()` first reads the status again. Only if that read again answers 404 does it dispatch the saved row, with the same id as `Idempotency-Key` and the exact saved body. No new id is created.
- POST refusals are settled only by exact (status, code):
  - `409 data_deletion_unavailable`;
  - `inactiveParentLink` = `404 parent_link_not_found` or `409 parent_link_not_active`.
  - Each clears the request with copy that claims no deletion.
- Anything else goes back to the status read and stays pending.
- `ParentDataPanel.jsx` shows "Retry original deletion" only while `retryAllowed` is set, and lists the scopes being retried.

**Server side (`7bff04a5` `parentControlsService.js` `deleteData()`):** the recorded-operation replay runs before the link check. `parent_link_delete_data_v1` replays and fingerprints under the link's row lock. So a same-key retry cannot erase twice, and a request that was in transit and committed late is found by the pre-retry status read.

**Closure check:** `data-delete-retry.check.mjs` runs the real controller against a fake API. 5/5 pass:

| Case | Result |
|---|---|
| A: lost send → 404 → retry | Same key and body, preceded by a status read; the receipt settles and the row is removed. |
| B: original committed after the 404 | The pre-retry status read settles it; no POST. |
| C: retry refused `parent_link_not_active` | Cleared; no deletion result. |
| D: retry answered 503 | Stays pending; no automatic resend; no new id. |
| E: status read answered 503 | Retry is not offered. |

The last review's reproduction (`r3-client-3eef61b3/data-delete-404.repro.mjs`) no longer holds: the controller now exposes `retryAllowed`.

### R3C-2 (PS-SAFE-API-014 / PS-LEGAL-API-041): CLOSED, with the P3 precision note R3C-4

New `privacy.directMessagePolicy.description`: "Who can start a new conversation with you. Existing Rora Main conversations are unaffected by this setting; minor mode limits them to friends unless a linked parent allows more. Verse direct messages check this setting on every send."

Checked against `7bff04a5`:

| Phrase | Server fact |
|---|---|
| New Main conversations | `checkDirectMessagePolicy` at thread creation (`messagingService.js:718`, `:898`). |
| Existing Main conversations | Only `checkMinorDirectThread` (`:946`): the follow rule both ways. `mainFollows` = friends (`directMessagePolicy.js`), lifted by a parent who switched off `minorMode.dmsFromFollowedOnly`. |
| Verse 1:1 DMs | `assertDirectMessagePersonas` at create (`verseService.js:8959`) and on every send (`:9161`). |

The broad overpromise is gone.

### Server follow-ups S-1, S-2 and R3C-3 (mine)

These are in the published parent-link contract as `fixedWithoutVersionChange` entries:
- S-1: the wire `kind` and `result` shape;
- S-2: a 404 doesn't exclude a request still in transit;
- R3C-3: the 503 time-limit screen is optional presentation.

No client change was needed.

## 3. Facets in this delta

| Facet | Result | Server truth read |
|---|---|---|
| **CS-1 refusals (PS-SAFE-API-906)** | Pass. | cs1-scan `.1` answers and surfaces; `shared/mediaClasses.js`. |
| **CS-6 item 2: Main DM** | Pass. | cs6-send `.3` `failed` example; the ordinary owned-message delete. |
| **CS-6: native Verse/Look Into DM** | Pass. | `stagedLookIntoMessage.js` receipt (`refreshThread: true`, `resultId`); `verseService.js` `mutateDmMessage` (`:9416`). |
| **CS-6: Channel Hub (Switchboard and Look Into channels)** | Pass. | `getChatMessages` routing and cursor shape (`verseService.js:10693-10702`); delete answer (`:11288`). |
| **CS-6: native rooms** | Pass. | Same routes; `requestedChannelKey`/`resolvedChannelKey` routing for predefined rooms (`:10788`). |
| **CS-6: sender presentation** | Pass. | cs6-send `.3` sender states and posts. |
| **CS-2 call admission and in-call report (PS-AGE-API-907)** | Pass. | `callService.js:196`, `:304`, `:404` (403 `call_not_allowed`); the `callService` token identities; contract call-report `.1`; `reportCatalog` subject types `user_profile` / `verse_profile`. |
| **Grooming, global (PS-SAFE-API-908)** | Pass. | report-reasons `.2` `listOrder`. |
| **Grooming, Verse-local (PS-SAFE-API-908)** | Pass. | `moderationRoutes.js:167`; `REPORT_STATUSES` (`moderationArch/shared/contracts.js:277`); report-reasons `.2` `verseLocal`. |
| **719 (Settings lifecycle dialog)** | Pass. Presentation only. | — |
| **Interim privacy renderer (PS-LEGAL-API-042)** | Pass. | — |
| **Security sweep of added `src` lines** | Pass. | — |
| **Legal bindings and guards** | Pass. | — |
| **Tests** | Pass. | — |

Detail per facet:

- **CS-1 refusals.**
  - `mediaRefusal.js` adds `file_too_large_to_check`, with its own copy "This file is too large to check." The other definite refusals keep the owner's generic copy (decision 028), and no scanner reason is shown.
  - `reliableActions.js` records a durable `fileRefusal`, so a refused row never re-POSTs.
  - The 503 `media_upload_transient` keeps its same-operation retry and Retry-After.
  - The consumers of `unusableFileError` and `unusableFileMessage` are 37 source files: Main DM and composer, Reader, Showcase, Aesthetic, legacy Verse rooms, Look Into, Channel Hub stage and profile, Verse resources and Command Panel. A Hub stage 400 is definite (the contract's surfaces line).
  - `invalid_media_bytes` (deliberately the same answer for a known-content match) is always generic: "This upload couldn't be posted." / "This message was removed.", with no guidelines link and no Retry (`definiteMediaRemoval`).
- **CS-6 item 2, Main DM** (`MessagesSection.jsx` `retryScannedMainMessage`, `finishScanRetry`; `lib/admissionRetry.js`).
  - **Retry:** a fresh read confirms the source is still failed and owned before anything else. Retry is then a NEW reliable operation in a deterministic local scope `scan_retry_<sourceId>`, saved by `actions.prepare` before dispatch. A second replacement is refused while the journal row or the receipt exists.
  - **Cleanup:** the replacement receipt (`media-retry:<thread>:<source>`, `mutation`, flushed) is saved before the failed copy's DELETE. A lost DELETE leaves cleanup only, never a new send.
  - **Receipt save failure:** the confirmed operation stays in its journal (`retry: false`).
  - **Held replacement text:** recorded as `held:<uuid>`.
  - **Reselected files:** a picker is offered only when no local copy exists. The files must match name, type and size. The new operation pins the bytes and the server scans them again.
  - **Remove:** deletes the owned failed copy only.
- **CS-6, native Verse/Look Into DM** (`useNativeDmFailureRecovery.jsx`, `nativeDmAdmissionRetry.js`).
  - The same shape: a new operation per source UUID (`scan_retry_<uuid>`).
  - `handle.retry` reads the exact operation status first.
  - Before the DELETE, the receipt must be committed: `operationId` equal to the saved row, `resultId` a UUID different from the source, `refreshThread: true`, and the target fields equal. It is stored and flushed first.
  - The DELETE must answer `{ok:true, deleted:true, messageId}`, which matches the server.
  - Source rows are read on creation-time `before` pages, at most four. Absent means unknown, never permission to send.
- **CS-6, Channel Hub** (`channelAdmissionRetry.js`).
  - One durable row per source, with a fresh `actionKey` saved before any stage. The stage receipts are parsed against the action.
  - Before any replay of the same action, `transport.readReview` runs. A known review never turns absence into a resend.
  - Bounded: 6 attempts, 24 hours and Retry-After.
  - The receipt is flushed before the failed-copy DELETE.
  - **#264:** `channelReleasedWithoutReceipt` (a saved action, no receipt, review released and committed) offers only Remove of the still-failed original and keeps the saved replacement.
  - The `nextCursor`/`hasMore` reads match the server's opaque cursor.
- **CS-6, native rooms** (`roomFailureRemoval.js`).
  - Remove only. It cannot upload, stage or send (#264, CS6-ROOM-RETRY deferred).
  - One fresh 100-row read. Ownership, failed state and routing must match before the owned DELETE. Absent means unknown (stated as a limit).
- **CS-6, sender presentation.**
  - `admissionState.js` retires the scan labels: `CHECKING_LABEL_DELAY_MS` and "Checking media…" / "Awaiting review" / "Not delivered" are gone. `checking` / `awaiting_review` render as a normal sent message. On a 404 they render as still loading (`loadingOnError`), per the contract's `untilG1` rule.
  - `refused` / `removed_notice` render as a removal. The guidelines link appears only for `adult_policy_violation`; a child-safety removal is generic even if a reason leaked. `failed` renders "Couldn't be sent".
  - Posts: `isAutomaticPostCheck` / `isAutomaticPostHold` hide only the machine hold. A person's hold keeps the author's under-review notice.
  - Command Panel resource notice: "Uploaded." The internal pending state is kept for recovery.
  - A search of the final tree finds no media scan-state copy. The remaining "Checking…" strings are busy buttons and held-text review.
  - The recipient side is unchanged; held rows are never returned.
- **CS-2 call admission and in-call report.**
  - Only `403 call_not_allowed` ends admission (`isCallAdmissionRefused`), with the server's own copy. Other failures keep their recovery.
  - `callReportSubject` accepts only server-issued LiveKit identities: `user:<id>` for Main, `sub:<id>` for Verse, matching the `callService` token identity. It never uses display names or tile SIDs. It refuses self and scope mismatches, and sends `call_session_id` as a positive integer string.
  - Any 201 with a receipt is "sent", whatever `callContext` says.
- **Grooming, global.** `child_grooming` sits directly after `csam` with the owner's label.
- **Grooming, Verse-local** (`actionSheetBlock.jsx` `ReportTargetSheet`).
  - Both reasons are offered only for `message`, `post` and `user`.
  - Sent only when the selected reason is in the filtered list.
  - Success requires all of: 201, `childSafety: true`, a report id, and a status in `REPORT_STATUSES`. A legacy Verse-queue 2xx is NOT accepted as a receipt.
  - `409 report_duplicate` counts as sent.
  - Errors show "Report not confirmed. Your details are kept." (429 has its own copy). No server text, and no Verse-moderator wording while a child-safety reason is selected. The intro, placeholder and success copy are exactly the contract's.
- **719.** `SettingsLifecycleDialog.jsx` (31 lines) wraps the existing dialogs. No request, endpoint, confirmation or payload changed (`SettingsDangerZone.jsx`).
- **Interim privacy renderer.** `CurrentPolicy.jsx` sha256 `ef4d35b2…` is byte-identical to the live interim web release `e3fe4906`, so release 2 carries the same notice. It is bound and the hash matches.
- **Security sweep of added `src` lines.**
  - No new `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval`, `window.open`, `location.*` redirect, `postMessage`, cookie or IndexedDB use.
  - `new Function` appears only in `CurrentPolicy.test.mjs`. `localStorage` appears only in the existing text-only Aesthetic post draft (media still stripped).
  - Media `src` values come from `resolveMediaUrl` or `ProtectedImage/Video` (cookie-bearing; `referrerPolicy="no-referrer"` kept).
  - Hub attachment access now aborts late capabilities on unmount and passes through no reason, URL or response body.
  - Recovery rows hold identifiers, text, file names, sizes and digests only. No token, URL or credential.
  - The only `src` import from `tests/fixtures` is in `parentData.test.mjs`.
- **Legal bindings and guards.**
  - **Bindings:** 349/349 source bindings match on the archive.
  - **Activation:** `activationAllowed=false`.
  - **`checkLegalRelease`:** only the 4 inherited readiness issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`); no binding mismatch.
  - **Deploy guards:** all three `vercel.json` have `git.deploymentEnabled=false`.
  - **Locks:** exact and unchanged (frontend `2105a67b…`; backend `c71cf5a5…` = my 025).
- **Tests.** The 28 changed `*.test.mjs` files on the exact archive: 425/425 pass. The parent-link set (`parentData`, `parentControls`, `parentLink`): 58/58. The existing `rora-frontend/node_modules` was linked; nothing was installed. Android's ordinary build receipt is carried as android's evidence.

## 4. Note (non-blocking)

### R3C-4: "Verse direct messages check this setting on every send" also covers Verse group threads (PS-SAFE-API-014 / PS-LEGAL-API-041; P3; android; Main settings copy) OPTIONAL

- **Fact (`7bff04a5`):** the per-send check of this Main setting (`assertDirectMessagePersonas`, `verseService.js:9161`) runs only when the thread has two members. A Verse group thread (more than two) checks the setting at creation (`:8959`). On each send it checks only the Verse persona's own `privacy.allowDMs` (`:9157-9180`).
- **Already published:** minor-mode contract `.2` lists this as a limit ("Verse group sends with more than two members are not re-checked").
- **Effect:** after someone picks "Nobody", members of an existing Verse group they belong to can keep messaging there.
- **Why not blocking:** the 1:1 claim is exact, the case is narrow, group membership is the user's own separate choice, and `settingsRegistry.js` is not a bound file.
- **Fix when android next touches the file:** a two-word change, e.g. "Verse one-to-one direct messages check this setting on every send." If android changes this file before release-2 assembly (for example on an iMac parity request), fold it in then. Otherwise it carries to the post-release-2 round.
- **For the coordinator:** the Round 4 privacy and terms text should state the group limit, not "every send".

## 5. Not claimed

- No physical phone check. iMac parity is blocked on the owner's iPhone prerequisite (#1543).
- No build by this role.
- No live API, production read, deploy, environment change, migration, install or social action. SWEEP-SOCIAL delta zero.
- Recipient-visible timing, real calls and store/provider sign-in remain android's and the iMac's stated limits.
- Fixture and source proofs are not live proofs. No register item is promoted to verified by this review.

Skills used: none (direct source review, git archive, node:test).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/client-review-cc2bb412.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/r3-client-cc2bb412/mechanical.txt
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/r3-client-cc2bb412/data-delete-retry.check.mjs
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/r3-client-cc2bb412/data-delete-retry.check.txt
