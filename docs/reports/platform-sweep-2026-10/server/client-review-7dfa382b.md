# Server client-contract review: android 7dfa382b (release 2.2.2 final client-source), cumulative from 9b6e919c

- Task: `server-review-client`, exec `server-mvym3iyg-i860x`, PLATFORM-SWEEP r3, 1 Nov 2026.
- Input: android client-source #1739, `7dfa382b983809ab185d643ccb4bc4066b3ffba0`.
- Scope (coordinator): the contract delta `9b6e919c..7dfa382b` against the server contracts `cs6-send-2026-10-31.5`, `composer-stage-2026-11-01.1` (now .2) and `cs6-presend .3`, plus the Reader work-file stage `.2`. My earlier client passes carry.
- Criteria: owner rule #286 (1 Nov, scanning invisible; posts show as posted); 066 (one operationId per post or message; stage on pick; Create/Send with `stagedMedia` and no files; rooms use operationId = Idempotency-Key); `composer-stage-2026-11-01.2` `rules.lostResponse`; R221-A2; ASVS 5.0.0 L2.
- Evidence: `evidence/r22-client-7dfa382b/` (probe, outputs, test run, bindings). Labels: I (mock fixtures), C (source).

## Verdict: CHANGES-REQUIRED (client-contract). One P2 defect: PS-FUNC-WEB-068

Everything else in the delta passes (table below). The one defect sits in the new shared staging hook used by every Verse post composer.

## PS-FUNC-WEB-068 (P2, android): a Verse post composer locks after any unconfirmed Create with media

**Where (C):**
- `rora-frontend/src/platform/useComposerStages.js:31` freezes the stage row (`row.submitted = true`) before the Create.
- Lines 34-42 release it only on `422 content_refused`; every other outcome keeps the freeze. That includes a lost response, a timeout, a 5xx, and definite refusals that wrote nothing: the create's own `429` rate limit (5 per minute, `verseController.js:103`), a `400` meta validation, a `403`.
- `rora-frontend/src/platform/composerStages.js:31`: while the row is frozen, every `select()` throws `Publication is not confirmed. Check the saved post before sending again.`. It throws before any status read and before the 24-hour renewal, whatever the files.
- The row is a `draft` record in the recovery store, so only `RECOVERY_TTL` (7 days, `recoveryStore.js:4`) or an account switch removes it.
- The scope is shared by every new post in that composer:
  - `aesthetic:1:<verseId>:new` (`AestheticPhoneComposer.jsx:194`);
  - `rora:aesthetics:postDraft:<verseId>` (`postCuration.jsx:184`);
  - `atlas:1:<verseId>:new` (`AtlasComposer.jsx:80`);
  - `discovery:1:<verseId>:new` (`DiscoveryLoopComposer.jsx:87`).

**Failure (I, `lockout.out.txt`):**
- A Create's response is lost after the server consumed the stage.
- The next post with NEW media in the same Verse composer is refused, and six days later it still is. The frozen slot gets zero status reads.
- Only after the TTL is a post allowed again.
- A definite 429 leaves the slot `stored` (nothing consumed) and locks the composer the same way, for the same file and for a new one.
- Negative control: text-only posts bypass staging (`useComposerStages.js:26`).
- The copy sends the member to "the saved post", but no surface shows one.
- The Main post composer (`useContentCreate.js`, no freeze, reliable action), rooms and the Reader file stage are NOT affected.

**Why it's a contract defect:**
- `composer-stage-2026-11-01.2` `rules.lostResponse` says: "a lost create/send response: the existing recovery of that surface (keyed receipt / operation status); never a second create with the same stages".
- The Verse post create has no keyed receipt. The surface's recovery is therefore the slot status, which the contract answers as `published` + `reconciliationRequired`, `stored`, `absent` or `410 expired`.
- The client never reads it. 066's retry guarantee ("retry/replacement guarantees kept") is lost for Verse posts with media.

**Required fix (android):** a status-first reconciliation of a frozen row before refusing, never an automatic resend:
- Read `POST .../uploads/<operationId>/<slot>/status` with the same source, for every frozen slot.
- **All `published`:**
  - the earlier Create landed (migration 26 gives a stage exactly one consuming parent, and only this composer names this operationId);
  - clear the row (`consumed`) and confirm quietly, for example by refreshing the feed (the post shows as posted, #286);
  - send nothing.
- **All `stored`:**
  - nothing was consumed (the create consumes all its stages atomically with the insert);
  - unfreeze, and let the member post again with the same `stagedMedia`.
  - If the original was still in flight, the database refuses the second create: `409 media_upload_key_conflict`, reason `media_upload_already_used`, or `503 attachment_status_required`. For a frozen operation, either answer must lead back to the status read (`published`), never to re-staging the same files in a new slot.
- **`absent` / `410`:** nothing was consumed; unfreeze (new operation on the next pick).
- **Mixed, `503`, timeout or unreadable:** keep the fence, with truthful copy and a "Check again".
  - Optional: an explicit user exit (like 064's Dismiss) that starts a new operation, with copy that the earlier post may still appear.
- Negative controls:
  - `published` → zero creates;
  - `stored` → exactly one create with the same `stagedMedia`;
  - a raced 409/503 on a frozen operation → no new slot;
  - mixed or 503 → fence kept;
  - text-only, Main, rooms and Reader unchanged.

No server change is needed: the status route and its answers are live in 2.2.2 source (`backend-logic/shared/composerStagedMedia.js:183`).

## Accepted facets (carry into the next delta review)

| Requirement | Result | Basis |
|---|---|---|
| #286: every held post renders to its author as posted | PASS (C, android tests) | `postAdmission.js` / `editOutcome.js`: every accepted save is VISIBLE to its author; `postMediaView.unavailable` is set only for `removed`. `VersePostNotice.jsx` renders only for removed (its "under review" branch is unreachable: P3 dead code). `readLinkedMainPost.js` accepts own `in_review` only on the own profile. No Done step or scan state on any post surface |
| #286: only refusal/removal shows the generic notice in place | PASS (C) | `removed` → the generic notice; another viewer sees nothing (server read filter, `readerWorkFileParentRead.test.mjs`) |
| 066: one operationId per post/message at first attach; stage on pick | PASS (C) | `useComposerStages` selects on pick (errors silent); `composerStages.ensure` keys one `row.id`; rooms stage on pick in `chatBlock` / `AestheticPhoneMessages` |
| 066: Create/Send with `stagedMedia` and NO files | PASS (C) | `post()` sets `meta.stagedMedia` and deletes `media`; `useContentCreate.js` the same for Main; rooms send `stagedMedia` only |
| 066: rooms use operationId = Idempotency-Key | PASS (C) | `roomOperations.js`: `row.id = stagedMedia.operationId`, `headers: { 'Idempotency-Key': row.id }`; staged retries send no files; the replacement strips `stagedMedia` and stages under its own operation |
| 066: retry/replacement guarantees kept | FAIL for Verse posts with media (PS-FUNC-WEB-068); PASS for Main posts, rooms, Reader | above |
| Wire = server `composer-stage .2` | PASS (C) | routes, `POST .../status` (no-store), multipart `source` JSON + `file`, slot limits 6/6/1, typed-absence-only upload, refused codes, contract string |
| Reader work-file stage `.2` | PASS (C, android tests) | `readerWorkFileStage.js`: status-first; absent/in_flight re-stage same id and bytes; refused/expired → reselect; discard never deletes a consumed file; Publish sends `resourceIds` incl. the stage, never `stageClaims`; 409 `READER_WORK_FILE_PENDING` on edit polls then stops truthfully |
| Look Into = the end-to-end path | PASS (carried, C) | `rora-frontend/src/main/messages` unchanged in the delta; `composingAttachments.js` stages on pick to `/look-into/<verseKey>/threads/<id>/uploads/<op>/<slot>` with status-first reads; the server consumes from `stagedLookIntoMessage.js` |
| R221-A2 | PASS (C) | `verseNav.jsx`: delete clears focus and stack |
| No scanning shown | PASS on posts and messages; P3 below | |
| Server paths | PASS | `backend-logic`, `shared`, `infra`, `rora-admin-portal` equal server `700de4fb` (empty diff) |
| Bindings / activation | PASS | 352/352 `sourceBindings` match the combined tree (the note's 349 predates the folds #1709 +2 and #1717 +1); `activationAllowed=false`; `checkLegalRelease` only the 4 inherited pre-seal issues; `legalArtifactGuard` node:test 2/2 |
| Tests | PASS | the 14 test files changed in the delta re-run here: 158/158 |
| CI on the exact head | per android (Baseline 41374966633, Secret Scan 41374966627 green; Public Schema skipped); not independently readable from rora-Server (no token) | |
| Security | PASS | no new XSS sink, redirect, token handling or console logging in the client delta |

## Observations (P3, not blocking; fold into the same delta if convenient)

- `blocks/features/showcase/showcaseDraftRecovery.js:174` (unchanged file) still says "Image recovered and awaiting review. Review your draft before publishing." after a Showcase image-stage recovery. #286 / note item 2 says nothing about scanning is shown. Suggested: use the existing `Image upload recovered. Review your draft before publishing.` for both cases.
- `VersePostNotice.jsx`: the unreachable "This post is under review." branch can be deleted.
- Out of #286's scope (other decided contracts, unchanged): held comments' "Check review status" and the profile save review.

## Limits

- I and C only. No phone, build, install or production access.
- MAIN UI TOUCHED (this review): none; the server writes no client code. The required fix touches only the Verse post composers and the shared stage module, not Main's UI.
