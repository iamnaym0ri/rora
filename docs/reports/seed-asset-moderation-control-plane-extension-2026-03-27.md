# Seed Asset Moderation Control-Plane Extension

Date: 2026-03-27

## Summary

This pass makes editorial seed assets first-class moderation subjects in the privileged portal, synchronizes worker and portal decisions across both `moderation_subject_state` and `verse_seed_assets`, tightens app-facing seed visibility to `approved + processed + feed_eligible`, preserves builder/training eligibility at `approved + processed`, fixes the stale bug-report and feedback landing views, and hardens the legacy Rora Main feed path so it stays inside the existing moderation control plane.

## Moderation Flow Before vs After

### Before

- The worker wrote seed-asset moderation only into `verse_seed_assets.moderation_status`.
- `review` and `blocked` seed assets were hidden from normal reads, but they did not become first-class moderation subjects in the privileged queue/detail flow.
- Portal moderation actions only updated `moderation_subject_state`, so even if seed assets were later surfaced there, portal actions would not have reliably restored or blocked the app-side seed asset.
- Feed visibility and direct seed-item reads were not both explicitly guarded by `feed_eligible`.
- Bug-report and feedback dashboard cards looked stale because the destination screens defaulted to all statuses.
- Feedback could not be cleanly unassigned from the detail screen.
- A legacy main-feed service path bypassed the canonical moderation write/read hooks.

### After

- `seed_asset` is now a supported moderation subject type across the shared contracts, portal filters, and retrospective normalization chain.
- Worker seed moderation now upserts `moderation_subject_state` rows for approved, review, and blocked outcomes using a generalized helper.
- Seed assets flagged by the worker now enter the same privileged moderation queue/detail/action loop as the other supported subject types.
- Portal clear/quarantine/remove/restore actions for `seed_asset` now synchronize both:
  - `moderation_subject_state`
  - `verse_seed_assets`
- New and re-queued seed assets always begin with `feed_eligible = false`.
- Worker completion now automatically promotes only `approved + processed` seed assets to `feed_eligible = true`.
- App-facing feed blending and direct seed-item fetches require `feed_eligible = true`.
- Builder/training still consumes only `approved + processed` seed assets through the existing builder source view.
- Bug-report and feedback landing views now default to active/open work instead of all statuses.
- Feedback can now be unassigned back to an empty owner state.
- The legacy main-feed compatibility path was brought back under the moderation write/read chain.

## Files Changed

### Backend

- `backend-logic/moderationArch/shared/contracts.js`
- `backend-logic/moderationArch/moderation/subjectNormalizer.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/seedAssetModerationService.js`
- `backend-logic/moderationArch/bugReport/bugReportService.js`
- `backend-logic/moderationArch/feedback/feedbackService.js`
- `backend-logic/roraArch/services/feedService.js`
- `backend-logic/scripts/licensedAssetFetcher.js`
- `backend-logic/verseArch/verseService.js`

### Worker

- `embed-worker/rora_embed_worker.py`

### Portal

- `rora-admin-portal/src/lib/constants.js`
- `rora-admin-portal/src/lib/format.js`
- `rora-admin-portal/src/components/ModerationActionBar.jsx`
- `rora-admin-portal/src/screens/QueueScreen.jsx`
- `rora-admin-portal/src/screens/ContentDetailScreen.jsx`
- `rora-admin-portal/src/screens/BugReportsScreen.jsx`
- `rora-admin-portal/src/screens/FeedbackScreen.jsx`
- `rora-admin-portal/src/screens/FeedbackDetailScreen.jsx`
- `rora-admin-portal/src/screens/DashboardScreen.jsx`

### Migrations

- `backend-logic/migrations/044_seed_asset_moderation_portal_sync.sql`
- `supabase/migrations/20260327000040_seed_asset_moderation_portal_sync.sql`

### Generated Portal Bundle

- `backend-logic/priv-portal-dist/index.html`
- `backend-logic/priv-portal-dist/assets/index-xXRmoy89.js`
- removal of the previous hashed JS bundle file

## Migrations Added

The new migration/backfill pair does all of the following:

- normalizes legacy seed `verse_type = 'aesthetic'` to `aesthetics`
- backfills `feed_eligible = true` only for `status = 'processed'` and `moderation_status = 'approved'`
- fills missing `published_at` for approved processed assets
- backfills `moderation_subject_state` rows for existing seed assets
- broadens any live `moderation_subject_state.subject_type` check constraint to include `seed_asset`
- tightens authenticated RLS reads for `verse_seed_assets` and `verse_seed_asset_features` to require:
  - `moderation_status = 'approved'`
  - `status = 'processed'`
  - `feed_eligible = true`

## Fixed

### 1. `seed_asset` is now a first-class moderation subject

Delivered changes:

- added `SUBJECT_TYPES.SEED_ASSET`
- added portal subject filter coverage
- added retrospective normalization for seed assets in `fetchAndNormalize(subjectType, subjectId)`
- normalized seed-asset detail payload now includes:
  - subject type/id
  - `origin_architecture = 'verse'`
  - normalized `verse_type = 'aesthetics'`
  - image preview payload
  - caption text
  - source metadata
  - storage object key
  - moderation/feed state
  - feature snapshot

Result:

- queue/detail pages can now render seed assets as real moderation subjects instead of failing on an unsupported subject type

### 2. Worker moderation is now integrated into `moderation_subject_state`

Delivered changes:

- generalized the worker moderation upsert helper so it is no longer post-hardcoded
- worker seed processing now writes `moderation_subject_state` with `subject_type = 'seed_asset'`
- worker mapping:
  - approved -> `visible` + `clean`
  - review -> `quarantined` + `pending_review`
  - blocked -> `removed` + `pending_review`

Result:

- worker-flagged and worker-blocked seed assets now surface in the pending review queue

### 3. Seed assets no longer fall into a blocked/error split

Delivered changes:

- removed the old safety-blocked early-exit behavior for seed assets
- blocked assets now still finish through the moderation subject path instead of being turned into a generic processing error solely due to safety classification
- worker completion now leaves blocked assets as:
  - `status = 'processed'`
  - `moderation_status = 'blocked'`
  - `feed_eligible = false`

Result:

- an admin can overturn a blocked seed asset without needing a manual reprocessing cycle just to make the asset visible to the portal again

### 4. Automatic feed eligibility now works without manual SQL

Delivered changes:

- new and re-queued seed assets now always start with `feed_eligible = false`
- worker completion automatically promotes only:
  - `status = 'processed'`
  - `moderation_status = 'approved'`
  to `feed_eligible = true`
- worker review/blocked outcomes keep `feed_eligible = false`
- the new migration backfills the same rule onto existing rows

Result:

- approved processed assets automatically become feed-eligible
- review/blocked assets remain stored but unavailable until explicitly approved

### 5. Portal moderation actions now synchronize app-side seed state

Delivered changes:

- added `seedAssetModerationService.js` as the backend synchronization layer
- portal actions now branch cleanly for `subject_type = 'seed_asset'`
- action mapping:
  - clear / restore -> `moderation_status = 'approved'`, `feed_eligible = true` only if already processed
  - quarantine -> `moderation_status = 'review'`, `feed_eligible = false`
  - remove -> `moderation_status = 'blocked'`, `feed_eligible = false`
- soft-hide is explicitly rejected for seed assets
- owner notification is explicitly rejected for seed assets because they are system-owned

Result:

- privileged portal actions now actually change app behavior for seed assets instead of only changing admin-side moderation state

### 6. Seed-asset queue/detail review UX now works

Delivered changes:

- queue subject filters include `seed_asset`
- batch bar hides soft-hide when any selected item is a seed asset
- detail view renders:
  - image preview
  - source platform
  - asset status/moderation/feed state
  - metadata snapshot
  - audit trail
- seed assets are labeled as system-owned in the detail rail

Result:

- flagged seed assets are visible and actionable inside the privileged portal

### 7. App-facing seed visibility is now correctly gated

Delivered changes:

- feed blending now continues to request only seed assets with `feedEligibleOnly: true`
- direct seed-item reads now reject anything not:
  - `processed`
  - `approved`
  - `feed_eligible = true`
- affected app reads now send `Cache-Control: no-store` and related no-cache headers

Result:

- removed/reviewed assets do not linger in app-facing seed reads
- restored assets become visible again on the next normal uncached fetch

### 8. Builder/training gating remains correct

Delivered changes:

- verified `verse_builder_feature_sources` already filters seed assets to:
  - `status = 'processed'`
  - `moderation_status = 'approved'`
- left builder/training on that rule
- did not add an unnecessary `feed_eligible` requirement to the builder view

Result:

- builder/training uses approved processed seed assets
- review/blocked seed assets are excluded
- feed eligibility remains stricter than builder eligibility, which matches the requested policy split

### 9. Bug-report and feedback stale landing UX is fixed

Delivered changes:

- backend list services now support `status = 'active'`
- bug-report active statuses:
  - `open`
  - `in_progress`
  - `needs_info`
  - `escalated`
- feedback active statuses:
  - `open`
  - `under_review`
- portal bug-report and feedback screens now default to `active`
- dashboard cards deep-link to `?status=active`

Result:

- resolved/closed items stop looking uncleared from the default landing experience

### 10. Feedback can now be unassigned cleanly

Delivered changes:

- feedback detail now sends `assigneeAccountId: null` when the operator clears the owner
- feedback assignment service now supports null assignment
- unassign behavior:
  - `under_review` or `open` -> `open`
  - `responded` and `closed` remain unchanged
- account-label formatting now supports explicit fallback text so the UI reads as `Unassigned`

Result:

- feedback assignment can be cleared without a broken detail-screen state

### 11. Legacy Rora Main moderation drift was fixed

Delivered changes:

- legacy `feedService.post()` now routes newly uploaded main posts through `moderateMainPost(...)`
- legacy `feedService.fetchPosts()` now filters its payload through `filterPosts(...)`
- metadata counts were adjusted to reflect visible items after filtering

Result:

- the compatibility main-feed path no longer bypasses the canonical moderation write/read chain

## Partially Fixed

### 1. Audit notes are backend-supported but there is still no dedicated portal note field

Delivered:

- moderation action routes now accept optional `note`
- moderation events and privileged audit payloads now preserve previous/new seed-asset state and note values when supplied

Not delivered in this pass:

- no dedicated operator note input was added to the generic moderation action UI

Impact:

- API-level and future-client note support is in place
- today’s portal UI still relies mainly on reason-code actions rather than freeform operator notes

## Deferred

### 1. Public report / appeal expansion for seed assets

Deferred by design:

- public report schemas and appeal schemas were left unchanged
- seed assets remain portal-controlled moderation subjects in this pass

### 2. Rich operator-entered note UX for moderation actions

Deferred:

- the backend audit path is ready for notes
- the generic portal action bar still does not expose a dedicated note entry surface

## Audit Mismatch

### Resolved mismatches

- The dashboard “Open Bug Reports” and “Open Feedback” cards no longer drop operators onto all-status lists.
- Seed-asset moderation is no longer hidden outside the privileged review system.
- Legacy main-feed writes/reads no longer sit outside the canonical moderation chain.

### Remaining mismatch to be aware of

- The audit model can now store moderation notes, but the portal still does not expose a first-class freeform note entry box for every moderation action.

## How Automatic Feed Eligibility Now Works

### On ingest / queue

- all new and re-queued seed assets are written with `feed_eligible = false`

### On worker completion

- if the asset finishes as:
  - `status = 'processed'`
  - `moderation_status = 'approved'`
  then the worker promotes `feed_eligible = true`

- if the asset finishes as:
  - `moderation_status = 'review'`
  - or `moderation_status = 'blocked'`
  then `feed_eligible` remains `false`

### On portal overturn / approval

- portal clear/restore on a processed seed asset sets:
  - `moderation_status = 'approved'`
  - `feed_eligible = true`

- if the asset is not processed yet, clear/restore leaves:
  - `feed_eligible = false`
  until the worker later completes it as approved

## How Builder/Training Gating Now Works

- builder/training continues to source seed assets through `verse_builder_feature_sources`
- that view requires:
  - `status = 'processed'`
  - `moderation_status = 'approved'`
- it does not require `feed_eligible = true`

This means:

- feed eligibility is stricter and controls app/feed visibility
- builder/training eligibility remains exactly `approved + processed`
- review/blocked/quarantined/removed seed assets are excluded from builder/training

## How Admin Overturn Now Restores Seed Assets

When a privileged operator clears or restores a seed asset:

1. `moderation_subject_state` is updated back to visible/clean
2. `verse_seed_assets.moderation_status` is updated back to `approved`
3. `feed_eligible` is set to `true` if the asset is already processed
4. the asset becomes eligible for:
   - feed blending
   - direct seed-item reads
   - builder/training source selection
5. moderation events and privileged audit entries record the before/after transition

## Cache / Freshness Handling

This codebase did not expose a separate centralized feed/admin cache invalidation bus for seed moderation.

The implemented freshness strategy is:

- no-store headers on privileged queue/detail/stats/bug/feedback GETs
- no-store headers on app feed and direct seed-item GETs
- portal action flows reload queue/detail state immediately after mutation

Practical effect:

- removed or restored seed assets do not linger as cached ghosts on the next normal fetch

## Portal UX Fixes Shipped

- seed assets appear in moderation subject filters
- seed-asset detail view renders image and source metadata
- soft-hide is hidden for seed assets in row actions and blocked in the backend
- dashboard open-work cards deep-link to active-only bug/feedback filters
- bug-report screen defaults to active work
- feedback screen defaults to active work
- feedback detail supports unassigning back to no owner
- assignment display now renders `Unassigned` cleanly

## Moderation Flow Verification Across Rora Main and Normal Verse Content

### What Was Reviewed

- verse post moderation write hooks
- verse feed moderation read filtering
- main content moderation write/read services
- privileged portal queue/detail/action paths
- restore privilege boundaries in the moderation repository
- the legacy main-feed compatibility path

### What Currently Works

#### Normal verse posts

- verse post creation still routes through the moderation hooks
- verse feed reads still exclude non-visible moderated posts
- single post visibility still follows moderation-aware filtering
- privileged portal queue/detail/actions still operate against the same moderation state records

#### Rora Main content

- canonical main-content creation still routes through `moderateMainPost(...)`
- canonical main-content reads still route through `filterPosts(...)` and `filterSinglePost(...)`
- privileged portal actions still operate over the shared moderation control plane

#### Privilege boundaries

- root retains full restore authority
- admin cannot restore decisions made by admin/root actors other than itself
- mod can only restore its own decisions

### Gaps Found

- the legacy main-feed compatibility service (`feedService.js`) had drifted outside the canonical moderation write/read chain

### Targeted Fixes Made

- reattached legacy main post upload to `moderateMainPost(...)`
- reattached legacy main feed reads to `filterPosts(...)`

### Reliability Assessment

- flagged content for the supported subject types now reliably disappears from user-facing feeds through the existing moderation filters
- privileged queue/detail control remains coherent for the already-supported subject types
- privileged overturn/restore decisions propagate back into app visibility correctly for the canonical content paths
- after this pass, seed assets now join that same control plane instead of living in a parallel moderation lane

## Verification Performed

Executed successfully:

```powershell
npm --prefix backend-logic test
npm --prefix backend-logic run check:syntax
python -m py_compile embed-worker/rora_embed_worker.py
npm --prefix rora-admin-portal run build
```

Additional targeted syntax checks were also run during implementation on:

- `backend-logic/moderationArch/bugReport/bugReportService.js`
- `backend-logic/moderationArch/feedback/feedbackService.js`
- `backend-logic/moderationArch/moderation/subjectNormalizer.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/seedAssetModerationService.js`
- `backend-logic/moderationArch/shared/contracts.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/scripts/licensedAssetFetcher.js`
- `backend-logic/roraArch/services/feedService.js`

## Acceptance Criteria Check

1. Seed assets marked `review` or `blocked` by the worker now create moderation-subject rows and surface in the pending review queue.
2. Portal detail for seed assets now renders through the normalizer path.
3. Admin clear/restore on a processed seed asset now restores:
   - `moderation_status = 'approved'`
   - `feed_eligible = true`
4. Admin quarantine/remove now makes the asset ineligible again.
5. Approved processed seed assets now become `feed_eligible = true` automatically without manual SQL.
6. Review/blocked seed assets are excluded from feed and builder/training.
7. Builder with seed assets enabled still uses only approved processed seed assets.
8. Bug-report and feedback landing views no longer default to stale all-status results.
9. Feedback can now be unassigned from the detail screen.

