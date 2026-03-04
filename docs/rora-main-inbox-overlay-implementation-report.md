# Rora Main Inbox Overlay Implementation Report

Date: 2026-03-04
Scope: Frontend implementation pass for replacing Main Activity as primary UX with a top-right Inbox overlay using `/rora/main/inbox*` APIs.

## 1. What You Changed

### Added files

- `rora-frontend/src/main/inbox/inboxEventRegistry.js`
  - Added event-type registry for inbox rendering strategy.
  - Added status helpers (`isUnreadLikeStatus`, `isActionableStatus`).
  - Added nav-target normalization helper.
  - Added message/actor helpers for consistent row rendering.

- `rora-frontend/src/main/inbox/inboxTime.js`
  - Added relative timestamp formatter for inbox rows.

- `rora-frontend/src/main/inbox/useMainInbox.js`
  - Added dedicated data/state hook for inbox.
  - Handles:
    - unread badge polling (`GET /rora/main/inbox/unread-count`)
    - event list fetching with filters (`GET /rora/main/inbox?filter=all|unread`)
    - read one (`POST /rora/main/inbox/read`)
    - read all (`POST /rora/main/inbox/read-all`)
    - dismiss (`POST /rora/main/inbox/dismiss`)
    - action (`POST /rora/main/inbox/action`)
  - Includes optimistic state transitions, pending-id guards, load-more scaffold, and periodic refresh while overlay is open.

- `rora-frontend/src/main/components/MainInboxItem.jsx`
  - Added per-row inbox item component.
  - Supports:
    - actor avatar + event icon
    - message + optional secondary/resolved text
    - unread dot + time
    - inline actions (Accept/Reject for actionable friend requests)
    - mark-read + dismiss controls

- `rora-frontend/src/main/components/MainInboxOverlay.jsx`
  - Added anchored overlay shell for Main inbox.
  - Includes:
    - header + close/refresh
    - `All` / `Unread` tabs
    - mark-all-read utility
    - loading skeleton rows
    - empty state
    - error retry state
    - load-more footer scaffold
  - Includes outside-click + Escape close behavior.

### Modified files

- `rora-frontend/src/main/MainShell.jsx`
  - Replaced legacy mail count flow (`/rora/main/newNotifications`) with new inbox hook.
  - Mail button now toggles overlay instead of navigating to `/activity`.
  - Mail count now uses `/rora/main/inbox/unread-count`.
  - Wired overlay event interactions and `nav_target`-aware navigation handling.

- `rora-frontend/src/main/main.css`
  - Added full style system for `main-inbox-*` classes.
  - Added `main-mail-btn.has-unread` state styling.
  - Added responsive rules so overlay stays usable on mobile widths.

- `rora-frontend/src/pages/Activity.jsx`
  - Marked page as legacy/deprecated in-surface.
  - Added direct CTA to return to Main and use inbox from top-right mail icon.
  - Changed 60s interval behavior from local re-render-only to real re-fetch polling.

- `rora-frontend/src/index.css`
  - Added styling for legacy deprecation banner and CTA button on Activity page.

- `rora-frontend/src/main/components/MainTopBar.jsx`
  - Updated stale `/activity` route reference on sparkle button to `/app` (legacy adapter cleanup).

## 2. New Inbox Architecture

### Structure

- `MainShell` owns overlay open/close and anchor reference (`mailButtonRef`).
- `useMainInbox` is the single data/mutation layer.
- `MainInboxOverlay` is the shell/panel container.
- `MainInboxItem` is the reusable event row.
- `inboxEventRegistry` is the event taxonomy map and helper layer.

### State flow

- Open overlay -> fetch inbox list (`all` or `unread`) + keep count synced.
- Unread count polls in background even when overlay is closed.
- While overlay is open, list auto-refreshes periodically.
- Row mutations are optimistic and then reconciled with API on failure.

### Event extensibility model

- Event rendering behavior is keyed off `event_type` registry metadata.
- New event types can be added by extending the registry + icon mapping without rewiring the overlay shell.

## 3. Mail Icon Integration

- Top-right mail button now:
  - fetches unread count from `GET /rora/main/inbox/unread-count` via `useMainInbox`
  - displays count (capped to `99+`)
  - enters unread visual state (`has-unread`) when count > 0
  - opens/closes anchored inbox overlay (no `/activity` navigation)

- Overlay anchor behavior:
  - positioned from mail button rect
  - updates on resize/scroll
  - closes on outside click and Escape

## 4. Event Support Coverage

Current event types mapped:

- `friend_request_received`
  - actionable row
  - inline `Accept` / `Reject`
  - `POST /rora/main/inbox/action`
  - transitions out of actionable state optimistically (resolved/removed depending on filter)

- `friend_request_accepted`
  - social confirmation row

- `friend_request_rejected`
  - social confirmation row

- `post_liked`
  - like row

- `tweet_liked`
  - like row

- `post_commented`
  - comment row

- `tweet_replied`
  - reply row

Common row capabilities:

- mark read (`POST /rora/main/inbox/read`)
- dismiss (`POST /rora/main/inbox/dismiss`)
- all/unread filtering
- relative timestamps
- unread/read/actionable visual states

## 5. Legacy Cleanup / Migration

### Primary UX migration

- Main shell no longer uses `/activity` as primary inbox access path.
- Inbox overlay from top-right mail control is now the active path.

### Preserved compatibility

- `/activity` route remains available for temporary fallback compatibility.
- Page is now explicitly marked legacy/deprecated.

### Cleaned stale areas

- Removed active-shell dependency on `/rora/main/newNotifications` for badge count.
- Updated old adapter top bar `/activity` reference.
- Legacy page polling no longer does re-render-only interval behavior.

## 6. Navigation Behavior

### Implemented now

Using `nav_target` + event metadata in `MainShell`:

- `nav_target.route === "profile"`
  - opens profile via existing Main context (`openProfileForUser`)

- `nav_target.route === "post"` or `"tweet"`
  - routes user context to Main feed section (`setActiveSection("feed")`)

- fallback by `target_type`:
  - `user` -> open profile
  - `post` / `tweet` / `comment` -> feed section

### Why this is safe

- Reuses existing Main navigation/context primitives.
- Avoids introducing a new navigation system.

### Remaining partial area

- Deep-focus into a specific Main post/comment thread from inbox event metadata is not fully implemented yet because Main feed currently does not expose a stable post-focus deep-link contract in this surface.

## 7. Styling Notes

Applied style direction:

- dark/near-black surface
- subtle white/gray borders
- restrained hover and unread state contrast
- compact, flat rows
- limited accent use
- no bright gradients for card identity treatment
- no verse-themed pastel carryover

Inbox-specific styling lives under `main-inbox-*` classes in `main.css`, so it aligns with existing Main shell language and remains isolated from Verse activity styles.

## 8. Known Limitations / Next Steps

1. Friend-request action backend completeness:
- Frontend uses `/rora/main/inbox/action` as required.
- If backend later expands action handling (e.g., full social graph mutation in this endpoint), UI is already wired to consume it.

2. Deep-link precision:
- Current handling routes profile events directly, and post/comment events to feed section.
- Next: add explicit post/comment focus targeting once Main feed exposes stable focus API/state contract.

3. Buckets beyond all/unread:
- Overlay is architected for additional filters (Requests/Mentions/etc.) but only ships `All` and `Unread` now to stay honest to available backend filtering.

4. Pagination sophistication:
- Includes load-more scaffold based on page-size heuristic.
- Next: add explicit backend hasMore/nextCursor contract if desired.

5. Grouping/aggregation:
- Current view is event rows in descending order.
- Next: optional grouping by day/source/verse with same row renderer strategy.

6. Legacy route retirement:
- `/activity` is preserved as compatibility fallback.
- Next: once confidence is high, route can be hard-deprecated or redirected into Main shell inbox behavior.
