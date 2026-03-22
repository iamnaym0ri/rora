# Main Profile Delete Flow Report

Date: 2026-03-22

## Fixed
- Added owner-only Main content delete endpoints:
  - `DELETE /rora/main/content/:postId`
  - `POST /rora/main/content/delete-batch`
- Added batch delete request validation with unique positive post ids and a `100` item cap.
- Added backend owner/Main-content verification before deletion.
- Added backend dependent cleanup for:
  - `saved_content`
  - `rora_post_likes`
  - `rora_comments`
- Added desktop self-profile delete mode in Main profile:
  - owner ellipsis now exposes `Edit profile` and `Delete posts`
  - delete mode only targets self-profile `content` tab rows
  - post cards and tweet rows become selectable
  - delete button stays disabled until at least one item is selected
  - centered dark confirmation overlay added before batch delete
- Added iPad self-profile long-press delete flow:
  - works on self-owned content cards and tweet rows in the `content` tab
  - works on tablet focused-post media surfaces for self-owned posts
  - uses blurred dark overlay with `Delete` and `Cancel`
  - `Delete` immediately removes the item without a second confirm
- Added local profile-state pruning after delete:
  - content and saved lists are pruned locally
  - per-post interaction/comment/like UI maps are cleared for deleted ids
  - focused-post handoff moves to the next remaining post, then previous, then exits posts mode if none remain
- Added confidence-suite coverage that statically verifies the delete route/service/model/profile wiring.

## Partially Fixed
- Delete success is applied locally first and then refreshed from the profile endpoint.
  - This gives immediate UI feedback.
  - Final canonical state still depends on the follow-up profile reload succeeding.

## Deferred
- Derived inbox and friend-activity references to deleted Main content are not removed in this pass.
  - This was kept out of scope to avoid widening the delete diff into unrelated activity systems.

## Audit Mismatch
- None found during this implementation pass.

## Verification
- `npm --prefix backend-logic run check:syntax`
- `npm --prefix backend-logic run test`
- `npm --prefix rora-frontend run build`

## Notes
- No live authenticated browser session was run in this pass, so tablet and desktop behavior were code-verified plus build/test-verified, not manually session-verified.
