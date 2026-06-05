# Aesthetic Verse — Mobile UI Blueprint

Companion to **Aesthetic Verse Mobile UI.html** (the design source of truth, also rendered in-canvas as the Blueprint Reader). This is the engineering handoff for the Aesthetic Verse phone layer inside the **Verse Runtime** — *not* Main.

> **Version:** 1 · 2026-05-31
> **Audience:** implementation agent (frontend/runtime). Read Part 1 + Part 4 first, then Part 3 before opening a PR.
> **Grounding:** every file / intent / API / CSS-root name below is taken from `aesthetic_verse_mobile_context_packet_2026-05-31.md`. Anything new is tagged **PROPOSED** and is frontend-only.
> **Hard rule:** this is the *Aesthetic Verse* surface. Main already has a phone layer (`.main-shell-root.is-phone`). Do **not** import Main chrome, the Main dock, or MainContext here.

---

## Part 1 — Design Verdict

The Aesthetic Verse becomes its **own phone product surface inside the Verse Runtime**, with a runtime-owned shell that is visually and architecturally separate from Main. The desktop three-column layout (left = search vibes + Aesthetics Filters, center = Aesthetic Feed, right = ChatRooms + Aesthetic Tracker) collapses into a **five-destination bottom tab bar** owned by the runtime:

**Feed · Explore · Compose (center) · Rooms & DMs · You**

- **Feed** is the home: the embedding-ranked media masonry. Active `aestheticFilter`/`feedSeed` shows as a dismissible **context chip** in the feed header.
- **Explore** absorbs the desktop left rail: search (content/users segmented) + search history + Aesthetics discovery grid + trending.
- **Compose** is the elevated center action → full-screen staged-media composer.
- **Rooms & DMs** absorbs the desktop right ChatRooms rail: public rooms (`main` pinned, `softgirl`, `y2k`) + Private Messages, Rooms/DMs segmented.
- **You** is the profile, and the home for the things that don't deserve a tab: **Boards**, **Aesthetic Tracker**, **Activity**, **Settings**.

**Activity** is the topbar bell (full-screen route, not a popover). **Post focus** is a **route-like full-screen** state with a media hero + pull-up metadata drawer; comments / save-to-board / post-actions are the only sheets allowed to stack on it. **Tracker** is a dedicated screen reached from You (not a tab — it's a destination people visit, not switch between).

Identity: pure-black / glass base shared with Rora, but a distinct **editorial-grunge** dialect — Cormorant Garamond italic display, the **peach-coral ✦ sparkle** accent, **gold** for featured/tracker, **bone** for primary buttons, film-grain + moodboard-collage texture. Entering the verse must feel like crossing into a separate social world.

**Backend verdict (see Part 4): no backend changes required.** Every screen maps to an existing endpoint.

---

## Part 2 — Complete Mobile UX Design

### 2.1 Navigation architecture

| Concern | Decision |
|---|---|
| **Shell owner** | Verse Runtime. Root marker `.rora-verse-runtime.is-phone` + **PROPOSED** `[data-archetype="aesthetic"]` (the packet confirms `data-archetype` is already stamped on `.verse-surface` by `Verse.jsx`). |
| **Primary nav** | Runtime-owned **bottom tab bar** (`AestheticPhoneTabBar`), 5 slots, flush edge-to-edge glass — deliberately **not** Main's floating pink pill and **not** the tablet `AestheticTabletBottomDock`. |
| **Destinations** | Feed · Explore · Compose · Messages · You. |
| **Secondary (in You)** | Boards · Tracker · Activity · Settings. |
| **Contextual (topbar)** | Search trigger, Activity bell (+ unread badge from `GET /verses/activity/unread-count`), Exit (the desktop red ✕). |
| **Back behaviour** | Hardware/gesture back closes the **top overlay first** (sheet → drawer → full-screen route → tab). Tab switches do not stack. |
| **Direct URLs (first-class)** | `/verse/aesthetics/feed`, `/explore`, `/messages`, `/profile`, `/feed/item?...` (post focus), `/activity`. Each restores a sensible phone state via existing `routeState`. |
| **Entry from Main** | Main routes to `/verse/aesthetics/*`; `verseNav.jsx` resolves → enters → phone shell mounts. Main's shell unmounts; **no** Main chrome leaks in. |

The tab model is justified — not a "tab bar pasted on complexity": the Aesthetic Verse genuinely has 5 co-equal browse destinations (the desktop already separates feed / discovery / rooms / tracker into rails). Tabs map 1:1 onto those rails; nothing is invented.

### 2.2 Overlay / sheet hierarchy (strict — avoids nested-sheet soup)

| Surface | Treatment | Why |
|---|---|---|
| Post focus, Composer, Profile, Chat detail (room/DM), Activity, Tracker, Boards, Settings | **Full-screen route** (`regionOverride`/route-like) | Media-first; needs the whole viewport, keyboard room, clean back. |
| Save-to-board, Post actions, Attachment picker, Group manage, Board create, Account/subaccount, Search-seed confirm | **Bottom sheet** | Quick contextual actions over a kept-alive parent. |
| Destructive confirms (delete post/board, leave group/verse, remove member) | **Action sheet** | Native-feel confirmation. |
| Comments | **Bottom sheet over post focus** (the *one* allowed stack) | Keyboard-safe; parent media stays visible. |

**Rule:** one sheet at a time. Opening another replaces it and pushes one history entry. Body scroll-locks whenever any layer ≥ backdrop is mounted. Feed scroll position survives close of post focus / profile / search / composer.

### 2.3 Screen-by-screen

Each screen below is drawn in the canvas. Format: **purpose · layout · actions · states · data**.

**Feed (`/feed`)** — Verse home. Header: "Aesthetic Feed" + ranked kicker, hide-mode (eye-off) + layout toggle; context chip row when filter/seed active. Body: 2-col masonry of media cards (author chip + like/comment counts overlaid, caption below, board badge for editorial seeds). Actions: tap → post focus (`OPEN_POST_FOCUS`), heart (`like`), bookmark (save sheet), long-press → post actions, hide-mode tap → `feed/event` hide. States: home / filtered / seeded / empty / loading (masonry skeleton) / error / hide-curation. Data: `GET /verses/feed` (+cursor), `POST /verses/feed/event` (view/open/hide), `GET /verses/feed/seed-item` for editorial seeds.

**Explore (`/explore`)** — Discovery + search. Top: search field (→ history overlay). Body: Aesthetics grid (Ethereal/Pink/Soft Girl/Scene/Grunge/Y2K/…) → tap sets `aestheticFilter` and returns to Feed; trending hashtags. Search active: content/users **segmented**; content = masonry results + "Make this my feed" (creates `feedSeed`); users = follow rows. Data: `GET /verses/aesthetic/discovery`, `GET /verses/aesthetics/explore`, `POST /verses/search/submit`, `GET /verses/search/history`, `DELETE /verses/search/history/:id`, `GET /verses/users/search`.

**Post Focus (`/feed/item`)** — Full-screen. Media hero (~52%, swipe gallery + dots, immersive floating back/more), pull-up metadata drawer (author + follow, caption, vibe tags, action bar like/comment/share/save, "more like this" related strip). Immersive **Media Viewer** sub-state hides metadata for pinch-zoom. Comments sheet (keyboard-safe). Save-to-board sheet. Post actions sheet. Data: `GET /verses/feed/item`, `POST /verses/posts/:id/view`, `like`, `GET/POST .../comments`, `GET /verses/posts/:id/saves`, `GET /verses/boards/my-saves`, `POST/DELETE /verses/boards/:id/items`.

**Composer (`/compose`)** — Full-screen, route-like (`OPEN_POST_MODAL` → `postCuration`). Author + "posting to ✦ Aesthetics Verse" context, staged media strip (cover + reorder + add), caption, vibe tags, visibility + content-warning rows, media toolbar above keyboard. States: create / uploading (progress) / upload-failure (per-file retry) / edit (existing media preserved + delete). Data: `POST /verses/aesthetic/posts/create` (multipart), `/update`, `GET /verses/aesthetic/posts/get`. On `POST_CREATED` → refresh feed nonce, return to Feed.

**Messages (`/messages`)** — Rooms/DMs segmented. Rooms: `main` pinned (✦), `softgirl`, `y2k`, with live counts / unread; Private Messages entry. DMs: thread rows (online dot, group glyph, unread). Room chat + DM thread are full-screen with keyboard-safe composer (no tab bar). Attachment sheet, group-manage sheet. Data: `GET /verses/:id/rooms`, `/chat/messages`, `/chat/send`, `/chat/presence/heartbeat`, `/chat/summary`/`active`; `GET /verses/dm/threads`, `/dm/messages`, `POST /dm/message`, `/dm/read`, group endpoints.

**Activity (`/activity`)** — Full-screen route from the bell. Follow requests (Accept/Decline) section, then grouped events (likes/comments/saves/follows/mentions) with media thumb + unread dot. Selection mode → read/unread/delete bar. Data: `GET /verses/activity`, `unread-count`, `read`/`read-all`/`unread`/`delete`, `POST /verses/users/follow/request/respond`.

**Profile** — Own ("You" tab) and other-user (full-screen stack). Collage banner, rounded-square avatar overlap, name + vibe chip, stats, edit/share (own) or message/follow (other). Own adds a quick-access rail (Tracker/Activity/Boards/Settings) + Posts/Boards/Saved tabs → 3-col grid. **Private/restricted** is a first-class state (lock panel, pending request). Data: `GET /verses/users/subacc/:id` (+`/posts`,`/connections`), `POST /verses/users/follow/toggle`, `POST /verses/dm/thread`.

**Boards** — Grid of 4-up board covers; board detail = masonry of saved items + share/edit/more. Data: `GET /verses/boards`, `/boards/:id`, `POST /verses/boards`, `PATCH/DELETE`, item add/remove.

**Tracker** — Aesthetic Tracker V2 screen: status hero ("core aesthetic is still forming"), CORE vs LATELY meter columns (TRUST/UNIQUENESS/STATUS/PULSE/DRIFT), "reading your taste as" aesthetic chips, refresh. Data: `GET /verses/aesthetic/tracker`, `POST /verses/aesthetic/tracker/refresh`.

**Settings** — Grouped rows (identity / privacy / notifications) + leave verse. Data: `GET /verses/settings`, `PATCH/PUT /verses/settings`, `POST /verses/settings/profile-media`.

**System states** — Resolving (collage splash), enter failure (retry), broken/legacy media (post stays openable), offline + polling fallback banner, session expired (returns to exact post).

### 2.4 Interaction model

- **Tap** media → post focus; **double-tap** → like; **long-press** → post actions sheet.
- **Swipe** horizontally in post focus → gallery next/prev; **swipe down** → close to feed (scroll restored).
- **Keyboard open** in comments / chat / composer / search → composer pins above keyboard, **tab bar hides** (`visualViewport` shrink), inputs ≥ 16px (no iOS zoom).
- **Search submit** → `feedSeed` set → returns to Feed with a blue "search" context chip; clearing the chip = `CLEAR_FEED_SEED`.
- **Aesthetic chip tap** in Explore → `aestheticFilter` set → Feed with a peach "vibe" chip (clears any `feedSeed`).
- **Follow/Message from profile** → `follow/toggle` / open `dm/thread`. **Save-to-board** → sheet → `boards/:id/items` → `BOARD_CONTENT_UPDATED` toast.
- **Browser back** unwinds top overlay first; never strands the user without a visible close/back.

---

## Part 3 — Authoritative Implementation Blueprint

### 3.1 State / intent map (use the packet's real intent names)

| Mobile action | Existing intent / state / API | New state needed? | Implementation notes |
|---|---|---|---|
| Switch tab (Feed/Explore/Messages/You) | runtime `routeState` section routes | **PROPOSED** `routeState.phoneTab` (frontend-only) | Mirror tablet section routing; derive from URL so direct links restore. |
| Tap aesthetic chip | `SET_AESTHETIC_FILTER` | No | Clears seed/post focus/explore, as today. Render chip in Feed header. |
| Submit search | `SET_FEED_SEED` via `POST /verses/search/submit` | No | Returns to Feed tab; chip = seed. |
| Clear chip | `CLEAR_FEED_SEED` | No | Back-restores default feed. |
| Open Explore | `OPEN_EXPLORE` | No | Phone maps to the Explore **tab**, not a center override. |
| Compose | `OPEN_POST_MODAL` → `postCuration` | No | Full-screen on phone instead of desktop overlay. |
| Post created | `POST_CREATED` | No | Refresh nonce + return to Feed tab. |
| Open post | `OPEN_POST_FOCUS` / `OPEN_POST` → `routeState.postFocus` | No | Full-screen route; preserve feed scroll on `CLOSE_POST_FOCUS`. |
| Open profile | `OPEN_USER_OVERLAY` / `OPEN_PROFILE` / `OPEN_PROFILE_EXPANDED` | No | Phone = full-screen stack (not the desktop popover); honor privacy gate. |
| Profile post → focus | `PROFILE_EXPANDED_GO_TO_POST` | No | Viewer→post transition. |
| Open messages | `OPEN_PRIVATE_MESSAGES` | No | Messages tab. |
| Open/leave DM | `OPEN_DM_THREAD` / `LEAVE_DM_THREAD` | No | List→detail; back returns to list. |
| Open/leave room | `OPEN_CHAT_ROOM` / `ENTER_CHAT_ROOM` / `LEAVE_CHAT_ROOM` | No | Room picker = Messages "Rooms" segment. |
| Open activity | `OPEN_ACTIVITY_OVERLAY` | No | Full-screen route on phone, not popover. |
| Open tracker | `OPEN_AESTHETIC_TRACKER` | No | Dedicated screen from You. |
| Board create / save | `OPEN_BOARD_CREATION` / `BOARD_CREATED` / `BOARD_CONTENT_UPDATED` | No | Sheets; avoid nesting past save sheet. |
| Tablet intents `OPEN_AESTHETIC_TABLET_*` | tablet-only | **Untouched** | Do not fire on phone; keep `isAestheticTablet` path intact. |

### 3.2 Component / file implementation map

| Feature | Existing file (packet) | Proposed change | New file (PROPOSED, frontend-only) | Notes |
|---|---|---|---|---|
| Runtime router/state | `verseNav.jsx` | Add a **phone Aesthetic branch** beside `isAestheticTablet`: `isAestheticPhone = normalizedVerseName==='aesthetics' && useMobileViewport()` | — | Route phone sections via center/route override; never reuse tablet dock/rail. |
| Payload renderer | `Verse.jsx` | Honor a phone region policy for archetype=aesthetic; route `overlayOverride` → phone full-screen/sheet | — | Reuse existing override pipeline; add `data-archetype="aesthetic"` consumption. |
| Region layouts | `layout.jsx` | Add a phone single-column path for the aesthetic archetype | — | Don't squeeze grid/panel columns onto phone. |
| Context | `verseContext.js` | Read-only; expose `useMobileViewport()`/keyboard hooks | — | No new globals; use existing behavior hooks. |
| Block registry | `blockPayload.js` | Register phone block variants behind the phone branch | — | Additive entries only. |
| Shell | — | — | `AestheticPhoneShell.jsx`, `AestheticPhoneTopbar.jsx`, `AestheticPhoneTabBar.jsx` | The runtime-owned chrome. |
| Feed | `feedBlock.jsx`, `grunge/aestheticFeedBlock.jsx` | Reuse the **data layer** (fetch/cursor/events); add phone masonry render | `AestheticPhoneFeed.jsx` | Keep all `feed/event` calls wired. |
| Discovery/search | `aestheticDiscovery.jsx`, `exploreBlock.jsx` | Phone search/discovery entry | `AestheticPhoneExplore.jsx` | Segmented content/users + history. |
| Post focus | `grunge/postFocusBlock.jsx`, `seedAssetFocusBlock.jsx` | Phone full-screen viewer + drawer | `AestheticPhonePostFocus.jsx` | Comments sheet keyboard-safe. |
| Composer | `overlays/postCuration.jsx` | Phone full-screen staged composer | `AestheticPhoneComposer.jsx` | Multipart unchanged; upload progress/retry. |
| Messages | `chatBlock.jsx`, `dmThreadBlock.jsx` | Phone inbox + chat stack | `AestheticPhoneMessages.jsx` | Rooms/DMs segmented; `main` pinned. |
| Activity | `overlays/activityBlock.jsx` | Full-screen phone inbox | `AestheticPhoneActivity.jsx` | Was popover; resize for phone. |
| Profile | `overlays/userDisplayOverlayBlock.jsx`, `grunge/AestheticProfile*.jsx` | Phone full-screen profile stack | `AestheticPhoneProfile.jsx` | Privacy gate first-class. |
| Boards | (board endpoints) | Phone boards list/detail + save
 sheet | `AestheticPhoneBoards.jsx` | — |
| Tracker | (tracker endpoints) | Phone tracker screen | `AestheticPhoneTracker.jsx` | — |
| Nav bar | `navBarBlock.jsx` | Provide phone topbar slots (search/activity/exit) | — | Don't reuse desktop slot layout. |

**Do not touch:** `aestheticTablet*` blocks, `body.is-aesthetic-tablet-ui`, `AestheticTabletBottomDock`, `AestheticTabletTrackerRail`, Channel Hub `verse-channel-hub.css`, Main `mobile/*`.

### 3.3 CSS / layout strategy

- **Root:** scope everything to `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]` (**PROPOSED** marker; `data-archetype` already exists). New file `verse-aesthetic-phone.css`.
- **No broad globals, no `body.*` selectors** (the tablet path uses `body.is-aesthetic-tablet-ui` — do not extend it; phone CSS must not leak to Main or other verses).
- **Breakpoints:** phone = `useMobileViewport()` (`< 600px`, coarse pointer). Validate at **360 / 390 / 430**.
- **Geometry:** topbar 50px, tab bar 58px + `env(safe-area-inset-bottom)` (~20px), bottom scroll clearance `AVTABCLEAR ≈ 86px` constant.
- **Scroll surfaces:** one scroll container per screen; `overscroll-behavior: contain`; overlays scroll internally; never `scrollIntoView`.
- **Keyboard:** `useKeyboardInset()` (`visualViewport`) → composer pins above keyboard, tab bar hidden; inputs `font-size: 16px` minimum.
- **Media:** feed 4:5 / natural masonry (2 col); grids square; post-focus hero full-bleed; cap concurrent decode — lazy/windowed masonry, no unbounded preload on scroll.
- **z-layers:** base 0 · chrome 20 · tabbar 30 · backdrop 40 · sheet 45 · full-screen route 50 · modal 60 · call 80.
- **Texture:** film-grain + collage are CSS/SVG data-URIs at low opacity; no raster assets, no hand-drawn SVG art (real photography is the user's media).

### 3.4 Implementation phases (mergeable PRs — do not bundle)

1. **Phone shell + nav** — `isAestheticPhone` branch in `verseNav.jsx`, `AestheticPhoneShell/Topbar/TabBar`, root CSS, safe-area + keyboard hooks. Empty tab bodies OK.
2. **Feed + Explore/Search** — masonry feed reusing `feedBlock` data + events; explore discovery/search/history; seed/filter chips.
3. **Post focus + media + comments + save** — full-screen viewer, gallery, comments sheet, save-to-board, post actions. Preserve `view`/`open` events + feed scroll restore.
4. **Composer** — staged media, metadata, visibility/CW, upload progress + per-file retry, edit mode, `POST_CREATED` return.
5. **Messages** — rooms/DMs inbox, room + DM chat (keyboard-safe), attachments, group manage, presence/polling fallback.
6. **Profile + Boards + Activity + Tracker + Settings** — full-screen stacks, privacy gate, board save flow, activity selection, tracker screen.
7. **QA / parity / stability** — viewport proofs, direct-URL restore, no-Main-dock + no-zoom assertions, tablet path regression check.

---

## Part 4 — Backend Requirement Verdict

> **Backend changes are not required based on current repo evidence.**

Every designed screen and action maps to an endpoint already enumerated in the packet's §8 API map (feed, feed/item, seed-item, feed/event, search submit/history, discovery, explore, posts create/update/get, like, comments, saves, view, users search/profile/posts/connections, follow toggle/respond, dm threads/messages/read/groups, chat messages/send/presence/summary/active, activity + read actions, boards CRUD + items + my-saves, tracker get/refresh, settings + profile-media, media upload). The gap the packet identifies is **product/frontend architecture** (phone nav, sheet hierarchy, media viewer, chat/composer ergonomics, route restoration, performance), all of which this blueprint resolves frontend-side.

**Therefore this is a single Frontend / Runtime Implementation Brief** (Part 3). No separate backend brief is produced.

Optional, explicitly **deferred** (only if a future product requirement appears — none needed for v1): background/offline upload retry telemetry, phone-specific analytics events, richer media metadata for pinch/zoom video variants. Verify the self-verse *Aesthetic Club* discovery endpoint aliases (`/verses/aesthetic/history` vs `/verses/search/history`) against the live compiled payload **before** extending this shell to self-verse (predefined Aesthetic is v1 scope).

---

## Part 5 — Testing + QA Plan

Add phone Playwright projects beside existing specs (do not edit tablet specs):

- **Viewports:** 360×740, 390×844, 430×932 for every primary screen.
- **Direct URLs restore:** `/verse/aesthetics/feed`, `/explore`, `/messages`, `/profile`, `/feed/item?...`, `/activity` each render the right phone state.
- **Main → Verse entry:** no `.main-shell-root` / Main dock nodes inside the Aesthetic runtime tree.
- **Feed → post focus → back:** feed scroll position preserved; `feed/event` view/open fired.
- **Search:** submit creates `feedSeed`, chip shows in Feed, clear restores default.
- **Composer:** staged media → multipart create → `POST_CREATED` returns to Feed; upload-failure retries only the failed file.
- **Chat keyboard:** composer stays above keyboard; tab bar hidden; inputs ≥16px (no zoom).
- **Profile/follow/message:** follow toggle + open DM thread from profile; private gate shows pending state.
- **Activity:** read/read-all/delete; follow request accept/decline.
- **Boards:** save-to-board adds item; board detail reflects it.
- **No-zoom + overlay internal scroll:** all text inputs 16px; sheets scroll internally without moving the page.
- **Tablet regression:** `isAestheticTablet` path + `body.is-aesthetic-tablet-ui` unchanged.

---

## Part 6 — Risks, Deferrals, Decision Log

**Risks / fragile areas**
- `verseNav.jsx` route-state is complex (overrides, return states, post-focus restoration). Add the phone branch *beside* the tablet branch; design the back/restore stack before coding (Phase 1).
- Overlay stacking can nest (post focus → comments → save → board create). Enforce one-sheet-at-a-time; only comments may stack on post focus.
- Media-heavy masonry on constrained devices — window the list, lazy-decode, no unbounded preload.
- Media inconsistency: posts vs seed assets normalize from different origins; legacy storage paths may fail → broken-media state keeps the post openable.
- Ranking depends on `feed/event` + search events — never bypass them for UI convenience.
- Chat polling on tab-background: pause/resume presence + polling on visibility change.
- CSS scope leak: keep everything under the phone+archetype marker; never `body.*`.

**Deferred (out of v1 scope unless requested)**
- Self-verse *Aesthetic Club* phone shell (verify discovery alias contracts first).
- Avatar/3D identity systems.
- Command panel (`OPEN_COMMAND_PANEL`) — desktop-centric; revisit if needed on phone.
- Any feed-ranking, Supabase-schema, or API-contract change.

**Decision log**
- **Nav = runtime-owned 5-tab bar**, not Main dock, not tablet dock → the verse has 5 real browse destinations that map to the desktop rails.
- **Post focus = full-screen route**, not sheet → media-first, keyboard room, clean back.
- **Activity = full-screen route** from bell, not popover → phone-appropriate inbox.
- **Tracker = dedicated screen in You**, not a tab → visited, not switched.
- **Messages = one tab, Rooms/DMs segmented, `main` pinned** → mirrors desktop ChatRooms rail.
- **Block strategy = new phone block wrappers + phone route branch**, reusing data layers → desktop/tablet untouched, contracts preserved.
- **Backend = none** → existing endpoints cover v1.
