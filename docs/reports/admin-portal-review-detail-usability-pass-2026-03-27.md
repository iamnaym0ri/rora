# Admin portal review detail usability pass

## Scope

This pass implemented three operator-facing improvements for the privileged moderation portal:

1. review-detail image viewing without manually copying image URLs into a separate browser
2. a back button from subject detail back to the originating queue/report context
3. preservation of existing moderation behavior while clarifying the meaning of queue actions

## Fixed

### 1. In-portal image viewing for moderation detail

Files:

- [ContentDetailScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/ContentDetailScreen.jsx)
- [index.css](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/index.css)

What changed:

- The review detail screen now normalizes media entries into usable portal preview objects.
- Image entries render as clickable preview tiles.
- Clicking an image opens a proper in-portal overlay/lightbox instead of forcing manual URL copy/paste.
- The overlay supports:
  - close
  - previous / next navigation for multi-image subjects
  - keyboard shortcuts:
    - `Escape` closes
    - `Left Arrow` and `Right Arrow` move between images
- Video-like media entries now render as `<video controls>` instead of being treated like broken images.

Why this matters:

- Moderators can visually inspect image subjects directly inside the portal.
- The review flow no longer depends on external browser tabs for basic media inspection.

### 2. Back button for review detail

Files:

- [QueueScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/QueueScreen.jsx)
- [ReportsScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/ReportsScreen.jsx)
- [ContentDetailScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/ContentDetailScreen.jsx)

What changed:

- Queue and reports navigation now pass the originating path and search state into the detail route.
- The detail screen now renders a context-aware back button.
- When opened from the queue, detail returns to the same queue path and filter state.
- When opened from reports, detail returns to reports.
- If no origin state is available, detail falls back to `/queue`.

Why this matters:

- Review flow no longer dead-ends at detail view.
- Operators can return to the same queue context instead of manually rebuilding filters/tabs.

## Partially fixed

- Media viewing is fully improved for subjects whose normalized `media_payload` contains usable image/video URLs.
- If a moderation subject’s backend normalization omits usable media, the portal still cannot invent a preview by itself.
- For the current seed-asset path this is not a blocker, because seed-asset normalization already emits `media_payload`.

## Deferred

- This pass did not add queue-row thumbnail previews directly inside the queue table.
- It focused on making the existing detail flow usable for review rather than expanding table density.
- It also did not change moderation action semantics or permissions.

## Audit mismatch

- The detail screen already had a minimal raw `<img>` render path, but it was not a complete moderator-friendly viewer.
- In practice that still left operators needing to open raw URLs externally for closer inspection.
- This pass resolves that usability gap without altering moderation backend logic.

## Files changed

- [ContentDetailScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/ContentDetailScreen.jsx)
- [QueueScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/QueueScreen.jsx)
- [ReportsScreen.jsx](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/screens/ReportsScreen.jsx)
- [index.css](/c:/Users/Joshua/projects/rora/rora-admin-portal/src/index.css)
- [admin-portal-review-detail-usability-pass-2026-03-27.md](/c:/Users/Joshua/projects/rora/docs/reports/admin-portal-review-detail-usability-pass-2026-03-27.md)

## Verification

Executed:

- `npm --prefix rora-admin-portal run build`

Result:

- build passed successfully
- updated portal bundle was emitted into `backend-logic/priv-portal-dist/`
