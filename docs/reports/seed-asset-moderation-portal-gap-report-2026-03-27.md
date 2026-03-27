# Seed Asset Moderation Portal Gap Report

Date: 2026-03-27

## Purpose

This report briefs an external engineer on the current moderation-control gap for editorial seed assets and the related privileged-portal UX defects discovered during review.

The primary product requirement is:

- the admin portal must have moderation visibility and control across every content surface in the app
- flagged or blocked editorial seed images must be reviewable in the portal
- privileged operators must be able to clear, quarantine, remove, or overturn those decisions from the portal

## Executive Summary

The current seed-asset moderation flow stops at the worker and seed-asset tables. It does not enter the privileged moderation review system that powers the admin portal.

Today:

- the Python worker can mark a seed asset as `review` or `blocked`
- normal app reads correctly hide non-approved seed assets
- the privileged portal cannot list those assets in the review queue
- the privileged portal cannot inspect their image payloads as moderation subjects
- the privileged portal cannot overturn their decisions in a way that restores app visibility

This is not a single missing UI list. It is an end-to-end integration gap between:

- `verse_seed_assets.moderation_status`
- the `moderation_subject_state` review system
- the privileged portal queue/detail/actions pipeline

There are also separate portal UX bugs that make bug reports and feedback appear "not cleared" after action, even when the backend update succeeds.

## System Snapshot

### Seed asset moderation today

- Seed assets are stored in `verse_seed_assets`.
- The worker writes seed-asset moderation decisions directly to `verse_seed_assets.moderation_status`.
- Seed assets marked `review` or `blocked` are hidden from normal feed/read access.

Worker evidence:

- `remove` path updates seed assets to `blocked`
  - file: `embed-worker/rora_embed_worker.py`
  - lines: 1224-1229 in current repo state
- `review` path updates seed assets to `review`
  - file: `embed-worker/rora_embed_worker.py`
  - lines: 1234-1235

Read-side evidence:

- feed/query sources only include approved seed assets
  - file: `backend-logic/verseArch/seedAssetModel.js`
  - line 183 filters `moderation_status = 'approved'`
- single-item seed asset access rejects anything not `processed` and `approved`
  - file: `backend-logic/verseArch/verseService.js`
  - line 7040 checks `asset.moderation_status !== "approved"`

### Privileged moderation portal today

- The portal review queue is driven by `moderation_subject_state`.
- Queue item detail depends on `fetchAndNormalize(subjectType, subjectId)`.
- Supported moderation subject types are the standard user-content entities only.

Evidence:

- supported subject types are defined in `backend-logic/moderationArch/shared/contracts.js` at line 13
- the portal uses the same type list in `rora-admin-portal/src/lib/constants.js` at line 1
- retrospective normalization is implemented in `backend-logic/moderationArch/moderation/subjectNormalizer.js` at line 229
- no `seed_asset` case exists there
- queue listing is implemented in `backend-logic/moderationArch/moderation/repository.js` at line 205
- queue detail calls `fetchAndNormalize(...)` in `backend-logic/moderationArch/privilege/privilegeRouter.js` at line 306

## Main Findings

### 1. Seed asset moderation is not integrated into the portal review system

Severity: high

The worker updates `verse_seed_assets.moderation_status`, but seed assets are not represented as first-class moderation subjects in the portal stack.

What this means:

- a seed asset flagged by Google Vision can become `review`
- a seed asset blocked by Google Vision can become `blocked`
- operators cannot see that asset in the portal queue as a seed-asset subject
- operators cannot open a proper review detail page for it

Why this happens:

- `seed_asset` is not a supported moderation `subject_type`
- `fetchAndNormalize()` has no seed-asset loader/normalizer
- the portal subject-type filters and labels do not include seed assets

Impact:

- moderation coverage is incomplete
- editorial assets can be hidden or blocked without privileged review tooling
- the admin portal does not currently provide "control in every corner of the app"

### 2. Portal overturn actions would still be incomplete even if seed assets were merely added to the queue

Severity: high

The portal action system currently updates `moderation_subject_state` only.

Evidence:

- generic moderation updates are performed by `updateSubjectState(...)` in `backend-logic/moderationArch/moderation/repository.js` at line 108
- restore behavior also resolves through `moderation_subject_state` in `restoreSubject(...)` at line 135

Problem:

- app visibility for seed assets is enforced by `verse_seed_assets.moderation_status`
- portal actions do not currently synchronize that table

So even after adding `seed_asset` to the portal queue:

- `clear` or `restore` would not automatically make the asset available again unless `verse_seed_assets.moderation_status` is also changed back to `approved`
- `remove` or `quarantine` would need a corresponding update on the seed-asset record to preserve consistency

Impact:

- a portal-only fix would be misleading
- operators could think they overturned a decision while the app still treats the asset as unavailable

### 3. The worker’s moderation-state helper is hardcoded for posts and cannot be reused for seed assets as-is

Severity: medium

The worker does contain a moderation-state upsert helper, but it is post-specific.

Evidence:

- `UPSERT_MODERATION_SUBJECT_STATE_SQL` is hardcoded to `subject_type = 'post'` in `embed-worker/rora_embed_worker.py` at line 777
- `upsert_moderation_subject_state(...)` accepts `post_id` semantics in the same file at line 1066
- current calls to that helper occur in the regular post-processing path at lines 481 and 510

Impact:

- seed assets cannot simply call the existing helper
- a seed-asset-safe moderation-state write path must be added explicitly

### 4. Bug reports and feedback appear stale after action because the portal defaults to all statuses

Severity: medium

This explains the prior operator experience where clearing or resolving items looked like it "didn't clear."

Backend behavior is correct:

- bug reports are marked `resolved` in `backend-logic/moderationArch/bugReport/bugReportService.js` at line 281
- feedback threads are marked `closed` in `backend-logic/moderationArch/feedback/feedbackService.js` at line 127

Portal behavior is misleading:

- bug reports default `statusFilter` to empty string in `rora-admin-portal/src/screens/BugReportsScreen.jsx` at line 19
- the bug report filter UI explicitly labels this as `All statuses` at line 100
- feedback defaults `statusFilter` to empty string in `rora-admin-portal/src/screens/FeedbackScreen.jsx` at line 12
- the feedback filter UI also defaults to `All statuses` at line 74

Dashboard mismatch:

- the dashboard cards are labeled `Open Bug Reports` and `Open Feedback`
- but they route to `/bug-reports` and `/feedback` without an open-only status filter
- evidence in `rora-admin-portal/src/screens/DashboardScreen.jsx` lines 66-67

Impact:

- operators click an "open" metric
- land on a list containing open and closed/resolved items
- conclude the item did not clear even though persistence succeeded

### 5. Feedback cannot currently be unassigned from the detail screen

Severity: low

The backend appears capable of storing `assigned_to = null`, but the portal detail screen blocks that interaction.

Evidence:

- the feedback detail assignment button is disabled when `assignmentDraft` is empty in `rora-admin-portal/src/screens/FeedbackDetailScreen.jsx` at line 199
- bug report assignment already handles `assignmentDraft || null` in `rora-admin-portal/src/screens/BugReportDetailScreen.jsx` at line 223

Impact:

- an operator can assign feedback
- but cannot clear the assignment back to unassigned from the portal detail view

## Root Cause Summary

The portal moderation model was built around user-content subject types and was never extended to editorial seed assets.

The app now has two moderation systems touching seed assets:

1. seed-asset state in `verse_seed_assets.moderation_status`
2. privileged moderation state in `moderation_subject_state`

For posts and other legacy subject types, these concepts are already integrated.
For seed assets, they are not.

The result is a hidden moderation lane with no privileged review surface.

## Recommended Solution

### Phase 1: Make seed assets a first-class moderation subject

Implement `seed_asset` as a supported moderation subject type across the full moderation stack.

Required changes:

- add `seed_asset` to `backend-logic/moderationArch/shared/contracts.js`
- add `seed_asset` to `rora-admin-portal/src/lib/constants.js`
- add `formatSubjectType` friendliness for the new type if desired
- add a `normalizeSeedAsset(...)` path in `backend-logic/moderationArch/moderation/subjectNormalizer.js`
- extend `fetchAndNormalize(subjectType, subjectId)` to load from `verse_seed_assets`

Implementation caveat:

- no repo-visible migration for `moderation_subject_state` was located during this review, so any DB-side `subject_type` constraint should be verified before rollout

The normalized payload should include:

- `subject_type`
- `subject_id`
- `origin_architecture`
- `verse_type`
- image URL and thumbnail URL
- storage object key
- caption or text payload
- moderation status
- source platform and source asset id
- metadata snapshot needed by the portal detail view

### Phase 2: Write moderation subject state for seed assets at worker decision time

When the worker flags or blocks a seed asset, it should also upsert a `moderation_subject_state` row for `subject_type = 'seed_asset'`.

Recommended mapping:

- `review` -> `visibility_state = quarantined`, `decision_state = pending_review`
- `blocked` -> `visibility_state = removed`, `decision_state = actioned` or `pending_review` depending on policy preference

Suggested implementation notes:

- do not reuse the post-specific SQL helper unchanged
- add a seed-asset-specific upsert helper or generalize the helper to accept `subject_type`
- keep `origin_architecture = 'verse'` unless a new editorial origin is intentionally introduced

### Phase 3: Synchronize portal moderation actions with `verse_seed_assets.moderation_status`

This is required for overturns to matter in the actual app.

For `seed_asset` subjects:

- `clear` and `restore` should set `verse_seed_assets.moderation_status = 'approved'`
- `quarantine` should set `verse_seed_assets.moderation_status = 'review'`
- `remove` should set `verse_seed_assets.moderation_status = 'blocked'`

The portal action should update both:

- `moderation_subject_state`
- `verse_seed_assets`

This can be implemented by:

- branching in privileged action handlers for `subjectType === 'seed_asset'`
- or adding a dedicated moderation service that owns cross-table synchronization

The second option is cleaner and less fragile.

### Phase 4: Ensure queue detail and review UX fully support seed assets

Once the queue can list seed assets, the detail screen should work without special-casing failures.

Needed behavior:

- show image preview
- show source metadata
- show moderation reason codes and confidence
- show audit trail
- allow clear, quarantine, remove, restore
- reflect the updated asset state immediately after action

### Phase 5: Fix the stale portal UX for bug reports and feedback

Recommended UX fixes:

- make `BugReportsScreen` default to open statuses only
- make `FeedbackScreen` default to open and under-review statuses only
- or preserve `All statuses` as an explicit opt-in, but do not use it as the landing default from dashboard cards
- update dashboard routes so `Open Bug Reports` and `Open Feedback` land on filtered views

### Phase 6: Fix feedback unassign UX

Allow clearing feedback assignment from the detail page by:

- enabling the assignment button when the selection is blank and differs from current state
- sending `assigneeAccountId: null` to the backend

## Proposed Implementation Order

1. Add `seed_asset` subject-type support in moderation contracts, portal constants, and normalizer.
2. Add seed-asset moderation-state upsert in the worker when Vision marks `review` or `blocked`.
3. Extend privileged moderation actions to synchronize `verse_seed_assets.moderation_status`.
4. Verify queue listing, queue detail, and overturn flows for seed assets.
5. Fix bug-report and feedback list landing filters.
6. Fix feedback unassign UX.

## Risks and Tradeoffs

### If only the portal UI is changed

- seed assets may appear in the queue
- but portal actions will not restore app availability correctly

### If only the worker is changed

- seed assets may create moderation rows
- but the portal will still fail to normalize or display them

### If only `verse_seed_assets.moderation_status` is used

- app behavior remains correct
- but privileged moderation remains blind to editorial seed content

The integration must be end-to-end or the system will remain inconsistent.

## Fixed

- None in this report. This document is investigative and does not apply the portal or moderation changes.

## Partially Fixed

- The worker JSON logging UUID serialization bug was fixed separately on 2026-03-27.
- That fix improves observability but does not address the seed-asset moderation portal gap.

## Deferred

- End-to-end `seed_asset` moderation subject integration
- Portal action synchronization with `verse_seed_assets.moderation_status`
- Bug-report and feedback list default-filter correction
- Feedback unassign UX correction

## Audit Mismatch

- The dashboard exposes `Open Bug Reports` and `Open Feedback` counts, but the destination list pages default to `All statuses`, which misrepresents the meaning of those cards.
- The portal moderation system presents itself as the privileged control layer, but editorial seed assets currently sit outside that control plane.

## Verification Performed

- Code-path review of the worker moderation writes in `embed-worker/rora_embed_worker.py`
- Code-path review of seed-asset read gating in `backend-logic/verseArch/seedAssetModel.js` and `backend-logic/verseArch/verseService.js`
- Code-path review of portal queue/detail/action plumbing in `backend-logic/moderationArch/*` and `rora-admin-portal/src/screens/*`

## Recommended Next Action

If implementation is approved, the highest-value next step is:

1. add `seed_asset` as a first-class moderation subject across backend contracts, normalizer, and portal constants
2. wire worker safety outcomes into `moderation_subject_state`
3. make privileged actions synchronize both moderation state and `verse_seed_assets.moderation_status`
