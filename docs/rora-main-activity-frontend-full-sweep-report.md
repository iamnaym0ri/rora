# Rora Main Activity Frontend Full Sweep Report

Date: 2026-03-04
Scope: Frontend-only analysis of all activity-related surfaces in `rora-frontend` (Main shell, legacy activity page, verse overlay, overview/profile surfaces, and activity-adjacent widgets).

---

## 1. Executive Summary

Rora Main currently has multiple activity experiences running in parallel:

1. Legacy Main notifications page at `/activity` (`src/pages/Activity.jsx`), fed by `/rora/main/newNotifications`.
2. Verse-native activity overlay (`src/blocks/features/overlays/activityBlock.jsx`), opened via verse intents (`OPEN_ACTIVITY_OVERLAY`) and backed by `/verses/activity*` endpoints.
3. Overview activity surfaces (`src/main/sections/OverviewSection.jsx`) with two modes:
   - Aesthetic-native activity UI (reusing activity overlay class system).
   - Generic panel/profile activity rows for non-aesthetic verses.
4. Profile and feed activity summaries (cards and friend activity widgets), which are not full inboxes but still part of activity UX in Main.

The frontend behavior is functionally rich, but split across old and new paradigms with duplicated UI patterns and partially diverged styling contracts.

---

## 2. Entry Points and Surface Map

| Surface | User Entry | Frontend Entry Point | Primary Data Source |
|---|---|---|---|
| Main mail shortcut | Mail button in Main top chrome | `src/main/MainShell.jsx` | `GET /rora/main/newNotifications` (count only) |
| Legacy Activity page | `/activity` route | `src/pages/Activity.jsx` | `GET /rora/main/newNotifications` |
| Verse activity popover | Verse nav activity icon/intent | `src/blocks/features/navBarBlock.jsx` + `src/verseNav.jsx` + `src/blocks/features/overlays/activityBlock.jsx` | `GET/POST /verses/activity*` |
| Overview activity panel | Main -> Overview -> Activity panel | `src/main/sections/OverviewSection.jsx` | `GET /rora/main/overview/panel-data/:verse/:panelKey` |
| Overview profile activity list | Main -> Overview -> Profile panel -> Activity tab (non-aesthetic) | `src/main/sections/OverviewSection.jsx` | `GET /rora/main/overview/subaccount/:id/content?contentType=activity` |
| Overview aesthetic activity surface | Main -> Overview -> aesthetics subaccount -> Activity panel | `src/main/sections/OverviewSection.jsx` | `GET /verses/activity` + read/read-all mutations |
| Profile activity cards | Main -> Profile section | `src/main/sections/ProfileSection.jsx` | `profile.activity.*` payload |
| Friends Corner activity | Main -> Feed section right rail | `src/main/sections/FeedSection.jsx` | `friends-corner` endpoints |

---

## 3. Main Shell Mail Entry (Legacy Notification Count)

Source: `src/main/MainShell.jsx`

- `loadMail()` calls `GET /rora/main/newNotifications` and sets `mailCount` to `notification.length`.
- `mailCount` is displayed in `.main-mail-btn` and clicking the button routes to `/activity`.
- Polling behavior:
  - Presence heartbeat polls every 60s.
  - Mail count does not run on an interval; it loads once on mount.

UI details (`src/main/main.css`):
- `.main-mail-btn`: rounded rectangular button, icon + count text.
- Hover behavior shared with other chrome buttons (`transform: translateY(-1px)`).

---

## 4. Legacy `/activity` Page (Main Notifications)

Source: `src/pages/Activity.jsx` + styles in `src/index.css`

### State and flow

- Loads notifications via `GET /rora/main/newNotifications` (`fetchNotifications`).
- Refresh trigger:
  - On mount when `user?.id` exists.
  - On `location.pathname` change.
- There is a 60-second interval that only clones state (`setNotification((prev) => [...prev])`) to re-render relative time labels; it does not re-fetch from server.

### Item behavior

- Renders each row from `notification.map(...)`.
- Core row content:
  - avatar (`n.pfp` fallback to `DEFAULT_PFP_URL`)
  - message text (`n.message`)
  - relative time via `getRelativeTime(n.created_at)`
- Friend request rows:
  - No `friend_status`: show `Review` button.
  - `friend_status === "rejected"`: show `Rejected` status chip.
  - `friend_status === "accepted"`: show `Accepted` status chip.

### Actions

- Accept flow:
  - `POST /rora/main/friendsList`
  - then `POST /rora/main/updateTag` with `{ state: "accept" }`
  - re-fetch notifications
- Reject flow:
  - `POST /rora/main/updateTag` with `{ state: "reject" }`
  - re-fetch notifications
- Remove friend flow:
  - overflow menu per row
  - confirmation modal
  - `POST /rora/main/remove`
  - re-fetch notifications

### UI structure and style details

- Main container: `.subPages.activity` (column centered layout).
- Top back button routes to `/app`.
- Empty state: `No activity yet.` centered inside `.listBox`.
- Row container classes:
  - `.outerNotificationBox`
  - `.notificationBox`
  - `.glow` hover accent for accepted rows
- Modals:
  - Accept/reject modal and remove-friend modal both use `.displayBox` overlay.
  - Background blur on page uses `.blurred`.
- Overflow menu:
  - ellipsis icon (`Elipse`) opens `.eclipseMenuBox` with remove action.

---

## 5. Verse Activity Overlay (Modern Verse Notification UX)

Sources:
- Open trigger/badge: `src/blocks/features/navBarBlock.jsx`
- Intent handler: `src/verseNav.jsx`
- Overlay body: `src/blocks/features/overlays/activityBlock.jsx`
- Styles: `src/verse.css`

### Opening sequence

1. Verse nav polls unread count (`GET /verses/activity/unread-count`) every 12s.
2. Activity nav item shows `v-nav-dot` when unread > 0.
3. Clicking activity item emits `OPEN_ACTIVITY_OVERLAY` with anchor rect and verse type.
4. `VerseNav` handles intent and mounts overlay block type `activity` as popover shell (`670x430`, anchored).

### Overlay data and controls

- Data load: `GET /verses/activity?verseType&unreadOnly&limit=60`.
- Tabs:
  - `forYou` (all)
  - `unread` (server filter)
- Batch modes:
  - mark selected read (`POST /verses/activity/read`)
  - mark selected unread (`POST /verses/activity/unread`)
  - delete selected (`POST /verses/activity/delete`)
- Single-item optimistic read on click: `POST /verses/activity/read` with one id.

### Activity type rendering

Handled types:
- `follow`, `follow_user`
- `follow_request`
- `follow_request_result`
- `like_post`
- `comment_post`
- `board_save`
- fallback generic text from payload

Visual behavior:
- Accent tint color per type (`pickAccentColor`).
- Icon per type (`pickIcon`).
- Actor stack avatar rendering for rollups.
- Relative time via local `timeAgo()`.

### Inline actions

- `follow_request` rows render `Accept` and `Deny` buttons.
- Action endpoint: `POST /verses/users/follow/request/respond`.

### Navigation from item click

- Follow-related: opens user overlay (`OPEN_USER_OVERLAY`) when subaccount id can be resolved.
- Post-related (like/comment/save): opens post focus (`OPEN_POST_FOCUS`), comment type preselects comments view.
- Generic fallback: executes embedded intent payload if present.

### UI style details (`src/verse.css`)

- Container: `.activity-pop` dark, full-height column.
- Header: `.activity-top`, title `.activity-title`.
- List: `.activity-list` with scroll.
- Row card: `.activity-item`, unread variant `.activity-item.unread` uses accent variable.
- Substructure: `.activity-left`, `.activity-mid`, `.activity-right`.
- Follow request CTA row: `.activity-inlineActions` + `.activity-inlineBtn`.
- Avatar rollup stack: `.activity-avatarStack`, `.activity-avatarMini`.

---

## 6. Overview Activity in Main

Source: `src/main/sections/OverviewSection.jsx` + `src/main/main.css`

Overview has three activity-related layers.

### 6.1 Cockpit-level unread signals

- Poll endpoint: `GET /rora/main/overview/poll` (30s visible, 90s idle).
- `mainUnreadCount` shown in top stats strip and core badge.
- Per-slot badge (`dot` or `count`) derived from slot `badges` (`activityUnread + messageUnread` aggregate signal).

UI details:
- Top stat pill includes unread metric with bell icon.
- `.main-core-badge` overlays unread number on center core avatar.
- `.main-slot-badge-dot` / `.main-slot-badge-count` on orbit slots, with verse-specific color variants.

### 6.2 Generic activity panel data surface

When selected panel key is `activity` for non-aesthetic verse panels:

- Fetch path: `GET /rora/main/overview/panel-data/:verseKey/activity?subaccountId=...`
- Renders `rows.length` and `unreadCount` headline.
- Each row uses `.main-overview-activity-row` and unread highlight class.
- Read-only display (no inline mark-read controls in this branch).

### 6.3 Profile content activity slice (non-aesthetic profile mode)

When selected panel is `profile` on non-aesthetic verses and `contentType = activity`:

- Fetch path: `GET /rora/main/overview/subaccount/:id/content?contentType=activity`
- Renders list rows with:
  - title/body
  - timestamp
  - `Mark read` action (`POST /verses/activity/read`)
  - `Enter verse` action (opens enter prompt)

### 6.4 Aesthetic-native activity surface

When selected subaccount is aesthetics and panel is `activity`:

- Uses dedicated `AestheticActivitySurface`.
- Fetch: `GET /verses/activity` with `forYou/unread` tab filter.
- Actions:
  - mark single read (`POST /verses/activity/read`)
  - mark all read (`POST /verses/activity/read-all`)
  - enter verse prompt
- Reuses many activity block CSS classes for visual parity.

Enter verse flow:
- Confirmation modal appears.
- Confirm navigates with full page load using `window.location.assign(...)` to `/verse/<verseKey>?surface=activity`.

---

## 7. Profile Section Activity Cards

Source: `src/main/sections/ProfileSection.jsx` + styles in `src/main/main.css`

This is summary-level activity, not inbox behavior.

Cards shown in `main-profile-activity-shell`:

- `Verse activity`
  - from `profile.activity.verseActivity.recentActivity`
  - displays per-verse signal counts
- `Connector activity`
  - from `profile.activity.connectorActivity.recentActivity`
  - displays summary text
- `Friends activity` (self-view only)
  - from `profile.activity.friendsActivity.recentActivity`
  - auto-rotates every 5 seconds when multiple entries exist

UI details:
- Glass-like cards (`backdrop-filter`) in a 3-card row on desktop.
- Responsive collapse to single column on smaller screens.

---

## 8. Feed Section Activity-Adjacent Surface

Source: `src/main/sections/FeedSection.jsx`

Friends Corner is separate from the formal activity inbox, but it exposes activity-like signals:

- Per-friend unseen count.
- Latest unseen friend activity preview.
- On expand, marks seen via `POST /rora/main/friends-corner/:id/seen`.

This is best described as feed-adjacent social activity, not notification inbox activity.

---

## 9. Activity Endpoint Usage Matrix (Frontend)

| Endpoint | Called From | Purpose |
|---|---|---|
| `GET /rora/main/newNotifications` | `MainShell.jsx`, `Activity.jsx` | Legacy notification count/list |
| `POST /rora/main/friendsList` | `Activity.jsx` | Accept friend request (legacy flow step) |
| `POST /rora/main/updateTag` | `Activity.jsx` | Set friend request status (`accept`/`reject`) |
| `POST /rora/main/remove` | `Activity.jsx` | Remove friend from legacy activity menu |
| `GET /verses/activity/unread-count` | `navBarBlock.jsx` | Verse nav badge polling |
| `GET /verses/activity` | `activityBlock.jsx`, `OverviewSection.jsx` | Activity list retrieval |
| `POST /verses/activity/read` | `activityBlock.jsx`, `OverviewSection.jsx`, `verseNav.jsx` | Mark specific activity item(s) read |
| `POST /verses/activity/unread` | `activityBlock.jsx` | Mark selected items unread |
| `POST /verses/activity/delete` | `activityBlock.jsx` | Delete selected activity items |
| `POST /verses/activity/read-all` | `OverviewSection.jsx` | Mark all activity read (aesthetic overview surface) |
| `POST /verses/users/follow/request/respond` | `activityBlock.jsx` | Accept/deny verse follow requests |
| `GET /rora/main/overview/poll` | `OverviewSection.jsx` | Cockpit unread summaries + active panel preload |
| `GET /rora/main/overview/panel-data/:verse/:panel` | `OverviewSection.jsx` | Generic panel activity rows |
| `GET /rora/main/overview/subaccount/:id/content` | `OverviewSection.jsx` | Profile content slice including activity tab |

---

## 10. UI Contract Notes and Inconsistencies Observed

1. Main mail count staleness:
- `MainShell` loads `/newNotifications` once on mount; no periodic refresh path for count.

2. Legacy activity pseudo-refresh:
- `Activity.jsx` 60s interval re-renders time labels only; it does not call backend again.

3. Legacy timestamp class mismatch:
- `Activity.jsx` uses `className="notif-time"`, but no `.notif-time` class exists in `index.css`.

4. Verse overlay tab styling mismatch:
- `ActivityOverlayBlock` uses `.activity-btn active` for tab toggles, while CSS styling emphasis exists for `.activity-tab`/`.activity-tabs`.

5. Verse overlay selection styling gaps:
- Classes like `.activity-item.selected` and `.activity-select-circle.on/.off` are applied in JSX but have no explicit styles in `verse.css`.

6. Query param handoff gap:
- Overview enter-verse action appends `?surface=activity`, but no consumer for this query param is present in frontend verse routing code.

7. Fragmented UX stack:
- Main still routes to legacy `/activity` page while verse/overview surfaces implement newer activity models.

8. Unused legacy component references:
- `MainTopBar.jsx` still contains `/activity` routing control, but `MainShell` is the active top chrome.

---

## 11. Current Frontend Architecture Conclusion

Rora Main activity UX is currently a hybrid of:

- Legacy Main notification page (`/activity`) for friend-request style notifications,
- Modern verse-level activity overlay with richer event taxonomy and actions,
- Overview/profile-level activity summaries and per-panel activity slices.

The frontend implementation is broad and mostly functional, but not yet unified into one activity/inbox paradigm. Most complexity now lives in the verse activity system and Overview's adaptive rendering logic, while the `/activity` page remains a separate legacy lane.

---

## 12. Key File References

- `rora-frontend/src/main.jsx` (routing; `/activity` route at line 27)
- `rora-frontend/src/main/MainShell.jsx` (mail count + route handoff; `loadMail` at line 94, mail button at line 235)
- `rora-frontend/src/pages/Activity.jsx` (legacy activity page implementation; main component starts line 10)
- `rora-frontend/src/index.css` (legacy activity page styles; activity block around lines 263-510)
- `rora-frontend/src/blocks/features/navBarBlock.jsx` (verse unread badge poll + activity trigger; unread poll at line 89, activity click handling around line 251)
- `rora-frontend/src/verseNav.jsx` (`OPEN_ACTIVITY_OVERLAY` intent handler around line 1447)
- `rora-frontend/src/blocks/features/overlays/activityBlock.jsx` (verse activity overlay; component starts line 171)
- `rora-frontend/src/verse.css` (verse activity styles around lines 5609-5716; nav unread dot at line 2038)
- `rora-frontend/src/main/sections/OverviewSection.jsx` (overview activity logic and UI; activity helpers around 289/544, activity surfaces around 1043/1177/2320, mark-read actions around 1863)
- `rora-frontend/src/main/main.css` (overview/profile activity styling around lines 1882-1985 and 3052-3097; unread badge styles around 1600-1661)
- `rora-frontend/src/main/sections/ProfileSection.jsx` (profile activity cards and friend activity rotation around lines 970-981 and 1630-1666)
- `rora-frontend/src/main/sections/FeedSection.jsx` (friends-corner unseen activity behavior around lines 194-205 and 282-335)
