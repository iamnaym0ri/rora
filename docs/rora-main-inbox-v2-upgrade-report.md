# Rora Main Inbox V2 Frontend Upgrade Report

## 1. What You Changed

### Added/Created
- `rora-frontend/src/main/inbox/inboxEventRegistry.js` updates for:
  - `mentions` filter support
  - `normalizeFocusTarget`
  - bucket helpers (`normalizeInboxBucket`, `getInboxBucketLabel`)
  - row preview helper (`getInboxBodyPreview`)
- `rora-frontend/src/main/inbox/inboxTime.js` updates for list grouping support:
  - `getInboxDateGroupLabel`
- `docs/rora-main-inbox-v2-upgrade-report.md` (this report)

### Modified
- `rora-frontend/src/main/MainContext.jsx`
  - Added inbox focus bridge state:
    - `inboxFocusIntent`
    - `pushInboxFocusIntent(intent)`
    - `clearInboxFocusIntent()`
- `rora-frontend/src/main/MainShell.jsx`
  - Replaced coarse inbox click routing with `nav_target` + `focus_target` aware routing.
  - Added precise section navigation behavior for `profile`, `messages`, and content notifications.
  - Added profile-content fallback routing when feed-level deep focus is not currently possible.
- `rora-frontend/src/main/inbox/useMainInbox.js`
  - Kept cursor pagination contract.
  - Improved request action behavior: resolved request rows are removed immediately in `requests` filter.
- `rora-frontend/src/main/components/MainInboxOverlay.jsx`
  - Upgraded filter UI to: `All`, `Unread`, `Requests`, `Social`, `Content`, `Mentions`.
  - Added filter-specific empty states.
  - Added date separators (`Today`, `Yesterday`, etc.) for grouping-ready list composition.
  - Added end-of-list state (`End of inbox`).
- `rora-frontend/src/main/components/MainInboxItem.jsx`
  - Upgraded row rendering:
    - `resolved_message` handling
    - `body_preview` rendering
    - bucket label + source domain metadata
    - clearer event hierarchy
- `rora-frontend/src/main/main.css`
  - Added inbox maturity styles for:
    - expanded tab rail
    - date separators
    - richer rows and previews
    - bucket distinctions
    - polished footer states
  - Added focus-hit visuals for profile post/comment targeting.
  - Added incoming friend-request reject button styling.
- `rora-frontend/src/main/sections/ProfileSection.jsx`
  - Migrated incoming friend accept/reject to `/rora/main/inbox/action`.
  - Reworked friend-request state loading:
    - incoming from inbox requests
    - outgoing pending retained via legacy lookup fallback
  - Added profile-level inbox focus consumer:
    - open target post
    - expand comments/replies when needed
    - scroll to target comment when possible
    - temporary highlight flash on focused post/comment
  - Updated incoming friend-request UI to explicit `Accept` + `Reject` actions.
- `rora-frontend/src/main/sections/MessagesSection.jsx`
  - Added inbox focus consumer for messages:
    - consumes messages focus intent
    - opens target thread id when provided
- `rora-frontend/src/main/actions/friendActions.js`
  - Migrated accept path to inbox-first behavior:
    - resolve pending actionable request event
    - call `/rora/main/inbox/action` with `accept`
    - keep legacy fallback only if inbox event cannot be resolved
- `rora-frontend/src/main.jsx`
  - Removed `/activity` route.
- `rora-frontend/src/index.css`
  - Removed now-unused legacy Activity page heading styles.

### Removed
- `rora-frontend/src/pages/Activity.jsx`

## 2. Inbox Behavior Upgrades

- Filter system now reflects backend buckets and status filters in one coherent rail:
  - `All`, `Unread`, `Requests`, `Social`, `Content`, `Mentions`.
- Cursor-driven list UX now feels more complete:
  - stable load-more button
  - no-duplicates merge behavior retained
  - proper reset by filter
  - actionable request rows removed immediately in `requests` view after accept/reject
  - explicit end-of-list state
- Overlay list composition is now grouping-ready:
  - date separators added (without faking backend aggregation)
- Row richness improved:
  - better primary/secondary message hierarchy
  - `resolved_message` support
  - `body_preview` support
  - bucket + event + domain metadata labels
  - request actions remain inline and state-aware
- Empty states are now filter-specific rather than one generic message.

## 3. Focus/Navigation Implementation

### Input contracts used
- `nav_target` is normalized and parsed on click.
- `focus_target` is normalized and parsed on click.

### Routing behavior now
- `surface: messages` or `route: messages`
  - opens messages section
  - if thread id is present, writes `main.messages.openThreadId` and opens that thread
- `surface/route/entity: profile/user`
  - opens exact profile user when id is available
- Content events (`post`/`tweet`/`comment` + feed-focused payloads)
  - resolve target content id from `focus_target` + `nav_target`
  - route into profile content focus mode (exact post-first behavior)
  - pass focus payload through shared context intent bridge

### Focus application
- `ProfileSection` now consumes focus intents and applies strongest available native behavior:
  - switches into content mode
  - opens focused post panel
  - loads interactions
  - expands comments/replies when specified
  - scrolls to target comment (`focusCommentId`) when present
  - flashes a temporary highlight for focused post/comment

### Important implementation note
- Backend can emit `surface: feed`; Main currently has no stable feed-native post/thread focus primitive for exact post/comment targeting.
- To avoid vague routing, frontend now uses a deterministic profile-content fallback path for precise targeting instead of generic feed landing.

## 4. Legacy Migration Status

### Removed
- `/activity` route removed from router.
- `Activity.jsx` removed.
- Main UX no longer depends on the legacy Activity page.

### Preserved/Isolated
- Verse activity systems (`/verses/activity`) in Overview/Verse flows remain untouched (separate domain from removed legacy `/activity` page).

### Result
- Legacy Main Activity page is no longer part of the active primary frontend path.

## 5. Profile Friend Flow Migration

### ProfileSection migration
- Incoming friend request acceptance/rejection now uses:
  - `GET /rora/main/inbox?filter=requests`
  - `POST /rora/main/inbox/action` (`accept` / `reject`)
- Removed profile-side dependency on old split `friendsList + updateTag` choreography for incoming resolution.
- Incoming UI now exposes explicit `Accept` and `Reject` actions.

### Shared helper migration (`friendActions.js`)
- `acceptFriendRequest` now uses inbox action as primary path.
- Legacy fallback is retained only when a pending inbox event cannot be resolved.

### Remaining partial legacy dependency
- Outgoing-sent friend request state detection still uses `previousFrndReq` as a compatibility fallback because there is no dedicated modern outgoing-request status endpoint in this pass.

### Unblock status
- Legacy Activity-era accept/reject choreography is no longer the primary path for profile incoming requests.
- Full elimination of outgoing legacy lookup requires a newer backend-facing status contract for sent requests.

## 6. Styling Notes

- Kept existing Main language:
  - near-black surfaces
  - restrained borders
  - compact typography
  - low-accent utility style
- Inbox visuals were matured, not re-themed:
  - improved row structure
  - subtle metadata chips
  - cleaner tabs and spacing
  - no pastel/gradient drift
  - no Discord skinning
- Focus feedback is deliberate and minimal:
  - temporary bright edge highlight only on targeted post/comment surfaces.

## 7. Remaining Limitations

- Feed-native exact post/comment focus is still limited by current feed primitives.
  - Current implementation uses profile-content fallback for precision.
- `mentions` filter is implemented honestly but depends on backend mention event emission volume.
- No fake aggregation was added.
  - Backend `group_key` exists; query-level grouped responses are not yet live.
- Notification preferences, realtime push, and cross-verse inbox spillover were not faked and remain backend/foundation future work.
- Outgoing friend-request status still relies on a compatibility lookup (`previousFrndReq`) pending a cleaner backend status endpoint.

## Verification

- Frontend build passed:
  - `npm run build` in `rora-frontend`
- Lint run reports pre-existing unrelated errors outside this migration surface (`src/blocks/blockShell.jsx`).
