# Round 2 — canonical held edits and operation-status recovery

Task android-fix-continue, execution android-mvuczrav-g1sl9.a1. Base: `22dafa0d6d09b274d57a118ec0d4b387d092875e` (#1291). Source is this containing commit on `android/platform-sweep`. Four validated input artifacts verified by hash. Original twelve untracked entries preserved.

**Proposed state:** PS-SAFE-API-011 stays **open P0**. Common-comment and Main DM canonical held-edit identities and action-status recovery are source implemented and fixture verified. This is `client-work`, not a complete client candidate, independent review, installed proof or launch clearance. Pinboard PS-3.04 remains in_progress. Criterion: Apple App Review Guidelines 1.2 / Google Play UGC, pinned 28 October 2026; ASVS 5.0.0 L2 for recovery and isolation.

## Contract and changes

Fetched exact server `f8835044db98f8925e3aa102fede24ea601a6e4e` (#1288). Its `held-text-2026-10-30.4` contract is pinned in this evidence folder as a fixture reference only. It is **not merged**. Backend, admin, shared contracts/legal, embed-worker, server reports and iOS bytes equal the base. Current imported server remains fc6c3cf7; old responses without canonical context are conservatively rejected, preserving the draft/journal.

- `src/platform/heldText.js`: comment scopes now include parent post/Verse/work context. Held edits identify the edited comment, not its parent. Own-list projection supports both create and edit targets, rejects invalid records in this context, and excludes foreign parent/Verse records even when work or comment IDs coincide.
- `src/components/discussion/useCommentController.js`: all common consumers (Main, Profile/Verse cards, Reader, Showcase) use the edit target and contextual list. A held edit leaves the published row unchanged. No endpoint, request body, CSRF or existing operation namespace changes.
- `src/main/messages/lib/heldMainMessage.js` and `MessagesSection.jsx`: a Main DM edit matches the explicit message ID. The server edit context has only messageId, so list projection requires that ID in the current thread's canonical loaded rows. Pending/failed copies, equal text and foreign threads never establish ownership. Unloaded edits are a stated completeness limit.
- `src/platform/reliableActions.js`: status and peek recognize the actual root `202 content_held` action response (no `result`, no `ok`). The adapter checks status, held state, held ID, kind and original operation ID before normalizing it for the surface parser. Ordinary committed wrappers remain unchanged. A mismatched operation retains its journal and cannot trigger another write. No unkeyed retry or text matching was introduced.
- Both actual-component browser fixtures now supply independent literal server shapes. They no longer derive the tested target from the client mapper or wrap a held GET inside a fictitious committed `result`.

The authoritative server locations are `backend-logic/moderationArch/textSafety/heldTextService.js` (route maps, ownItem, heldOperationStatus) and `backend-logic/roraArch/reliability/operationService.js` (getOperationResult/cancelOperationRequest) at f8835044. Their source was read before adapting the client. The contract documents the root 202 shape in `answers.#1281 held operation GET and cancel`.

## Evidence

I / isolated fixtures: **39 Node tests passed**: 20 held identity/receipt tests, 7 focused existing recovery tests, 12 existing send-policy tests. Root-202 lost acknowledgement, wrong operation, canonical cancellation, original payload preservation, account retirement and normal committed paths are covered. This is not a full backend runner. The six previously recorded broader historical failures carry without rerun.

I / actual-component Chromium: **131 comment assertions** across five surfaces and **67 Main DM assertions**, desktop/mobile widths. Creates, canonical edits, reload, foreign parent/Verse/thread exclusion, delayed replies and reads, lost acknowledgement, malformed receipts, unchanged normal delivery, refusal/unavailability, decisions and session retirement passed. Each run records **0 external and 0 real API requests**. Only local canary fixtures were used. The browser tests preserve the existing legacy wrapped-receipt cancellation case as a compatibility regression; the new canonical held cancellation is proven separately in Node, not represented as live server proof.

C / source: 11-file ESLint reports zero errors and warnings; `git diff --check` passes. `verify.mjs --staged` binds all 11 source/test file hashes to the tested bytes, checks the four input artifacts, untouched territories, original untracked paths, legal bindings and deployment guards. The initial added foreign-context browser fixture included one record with an unchanged Main postId; correcting that fixture produced the final passing run. No product defect was hidden by weakening the identity check.

Legal guard still correctly refuses exactly Auth.jsx, Login.jsx and main/utils/oauthErrorCopy.js. Cumulative `legal-binding-request.json` is byte-unchanged. No binding refresh requested at this intermediate checkpoint. `activationAllowed=false`; all three Vercel deployment guards remain false. check_go(android-build) granted only the local fixture serve work; no ordinary build, APK/AAB or install was made. Owned browser sessions and Vite 4228/4229 were closed; listeners absent at cleanup.

P2 / physical: none this turn. D / disposable DB: none (server territory). O / owner or deployment acceptance: none. No live behavior claim.

## Remaining limits and next work

1. Separately incorporate the corrected server source. iMac #1289 requires durable uncertain-release handling (R1/R2) and preserved final context (R4); .4 attempts R3 operation GET/cancel, but no review-pass is inferred here. Normal held-status response support does not prove release exactly once.
2. Server reads still cap each surface at 50. Context filtering/pagination is needed for complete recovery. Main edit reads additionally need parent thread context; this implementation intentionally shows only edits tied to loaded canonical message IDs.
3. Unkeyed/lost edit and send recovery still need durable, exact operation results. The server's suggested equal-text matching or replaying an old edit is not adopted: either can associate the wrong action or overwrite a newer edit. Existing unkeyed paths remain an open limitation.
4. Remaining 011 renderers: ChatBlock/tablet, Channel Hub reliable composer, Main Look Into/Verse DM, bios and legacy comments. Then cumulative source review, candidate-only legal binding refresh/ordinary build, and physical A16/iPhone proof. Do not repeat Release 1 upload/cleanup.

MAIN UI TOUCHED: owner-approved 011 common-comment and Main DM held-edit recovery/list behavior, including original-operation status recovery. No layout or visual redesign.

SWEEP-SOCIAL ledger delta: zero. Phone untouched; no fresh preservation claim. Findings and ledger bytes unchanged. Skills used: playwright (local actual-component browser fixtures). No subagents, production writes, deploys or environment changes.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-identities.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-identities/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
