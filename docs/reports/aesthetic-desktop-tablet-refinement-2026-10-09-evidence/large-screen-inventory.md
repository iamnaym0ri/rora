# Aesthetic Verse — large-screen (desktop + tablet) code inventory and defect audit

Date: 2026-10-09. Worktree: `/home/iamnaym0ri/projects/rora-aesthetic-parity` (branch `fable/aesthetic-desktop-tablet-parity`, HEAD `1605270d`). Read-only; no source file was edited. All paths below are relative to `rora-frontend/src/` unless written in full. `verse.css` = `rora-frontend/src/verse.css` (18 413 lines).

Out of scope (protected): the phone path `verses/aestheticPhone/**` (`AestheticPhoneShell`, `verse-aesthetic-phone.css`). It appears here only where a shared primitive or a global selector reaches it (section 4).

Method: direct reads of `verseNav.jsx`, `Verse.jsx`, `layout.jsx`, `blocks/blockShell.jsx`, `blocks/blockPayload.js`, every Aesthetic block, and the tablet ranges of `verse.css`; mechanical scans of `verse.css` (selector clustering, `!important`, `position`, `z-index`, `overflow`, `:hover`/`:focus`, px sizes, hex colours, fonts, bare/generic selectors, dead classes); one read-only `SELECT` against the live database for the predefined payload (section 1.2); three parallel sweeps (payload sources, tests, shared primitives) whose findings are folded in with their file:line provenance.

Worktree note: the evidence folder already held `phone-reference-atlas.md` and `captures/` from a parallel track, and `rora-frontend/` holds untracked in-progress files from that track (`playwright.aesthetic.config.ts`, `scripts/aestheticCaptureDiff.mjs`, `tests/visual/aesthetic-large-screen-capture.spec.ts`, `aesthetic-large-screen-explore.spec.ts`, `aesthetic-large-screen.fixture.json`, `aesthetic-phone-guard-capture.spec.ts`, `aestheticLargeScreenMock.ts`). None was touched; the fixture is byte-equal to the live payload (section 1.2) and is cited as the in-repo copy.

**Provenance baseline / concurrent edits.** While this inventory was being produced, the parallel track modified three tracked files in the same worktree (`git diff --stat` at 14:47: `verseNav.jsx` +16, `navBarBlock.jsx` +66/−5, `grunge/AestheticProfile.jsx` +34/−1, mtimes 14:37–14:47) and added `src/verses/aestheticLarge/verse-aesthetic-large.css` (imported at the new `verseNav.jsx:93`; every selector hangs off `.rora-verse-runtime[data-aesthetic-large]`, a hook stamped only when the verse is Aesthetic and not phone — `verseNav.jsx` hunks at HEAD 89, 653, 5909, 5973, 5990). None of those edits were made by this audit. **All line numbers in this document for those three files are against HEAD `1605270d`** (verified: HEAD `verseNav.jsx:2551` = `case "OPEN_PROFILE"`, working tree = `case "OPEN_GRUNGE_BOARD"`). To map to the current working tree add: `verseNav.jsx` lines 90–653 → +4, 654–5909 → +13, 5910–5973 → +14, 5974–5990 → +15, ≥ 5991 → +16; `navBarBlock.jsx` 56–474 → +33, 475–562 → +35, ≥ 563 → +58; `AestheticProfile.jsx` 22–958 → +4, ≥ 959 → +32. Every other cited file (`verse.css`, `Verse.jsx`, `layout.jsx`, all other blocks, CSS, tests) is unchanged between HEAD and the working tree.

---

## 1. ROUTE → LAYOUT → BLOCKS

### 1.1 Form-factor selection (`verseNav.jsx`)

| Concern | Provenance |
|---|---|
| Phone branch: `isAestheticPhone = normalizedVerseName === "aesthetics" && isVersePhone` (`useMobileViewport`, `(max-width: 599.98px)`) | `verseNav.jsx:613`, `:622` |
| Runtime root classes `rora-verse-runtime` + `is-phone` + `is-aesthetic-phone`; `data-verse-phone`, `data-archetype="aesthetic"` only on phone | `verseNav.jsx:623-637`, rendered `:5985-5992` |
| Phone shell replaces `<Routes>` entirely | `verseNav.jsx:6004-6009` |
| Tablet query `AESTHETIC_TABLET_MEDIA_QUERY = "(min-width: 600px) and (max-width: 1099px)" + MAIN_TABLET_MEDIA_QUERY` | `verseNav.jsx:94-97` |
| `MAIN_TABLET_MEDIA_QUERY` = `(min-width: 600px) and (max-width: 1399px)` × `(pointer: coarse) | (hover: none) | (any-pointer: coarse) | (any-hover: none)` | `main/utils/tabletMedia.js:1-17` |
| `isTabletViewport` state + `matchMedia` listener | `verseNav.jsx:603-607`, `:639-651` |
| `isAestheticTablet = normalizedVerseName === "aesthetics" && isTabletViewport` | `verseNav.jsx:653` |
| `tabletSection = getAestheticTabletSection(pathname)` → `viewBoard | viewProfile | explore | messages | board | profile | feed`; bare `/verse/<slug>` = `feed` | `verseNav.jsx:115-130`, `:654-657` |
| `body.is-aesthetic-tablet-ui` toggled | `verseNav.jsx:662-666` |
| `.verse-surface.is-aesthetic-tablet` stamped by the renderer | `Verse.jsx:698`, `:638` (Switchboard branch) |
| Desktop = everything else (≥ 1100 px fine-pointer, or ≥ 1400 px any pointer). No desktop-specific class exists; desktop CSS is the un-prefixed default. | — |
| The same 5-part query is repeated verbatim in CSS | `verse.css:14176` (a third copy of the rule lives in JS + `tabletMedia.js`; keep all three in sync) |

### 1.2 The live predefined payload (the only source of truth)

No repo file defines the predefined Aesthetic payload (confirmed by a full-repo sweep: `backend-logic` has no seed, migration, fixture or doc containing `aestheticFeed`; `git log -S aestheticFeed` is empty). The backend serves `verses.compiled_payload` unchanged for predefined rows:

- Handler `POST /verses/enter/:verseId` → `backend-logic/verseArch/verseController.js:437` → `verseService.verse` at `backend-logic/verseArch/verseService.js:7953`; row load `:7995-7998`; predefined projection passthrough `backend-logic/verseArch/configCore/configProvider.js:190-197` (`legacy.storedCompiledPayload`), `configCoreModel.js:325`.
- Read-only receipt: `select … from verses where template_key='aesthetics' and is_predefined=true` → `verse_id=1, slug='aesthetics', status='active', jsonb object, 4401 chars` (run 2026-10-09 via the backend `pg` module with `backend-logic/.env` `DATABASE_URL`; nothing written). The payload is byte-equal to the untracked `rora-frontend/tests/visual/aesthetic-large-screen.fixture.json`.

The payload has exactly **three routes**: `feed`, `messages`, `settings`. There is **no** `explore`, `profile`, `board`, `aesthetic`, `profile/:id` route object.

#### Route `feed` (`id: "grunge"`) — `layout {type: grid, gap 1rem, padding 16px, maxWidth 100%, leftWidth 320px, rightWidth 360px}`, regions `topbar, left, center, right`

| order | type | region | shell (`props.ui`) | notable props |
|---|---|---|---|---|
| 1 | `navbar` | topbar | chrome card, pad sm | `title "✨Aesthetics Verse✨"`, `titlePlacement left`, `userSearch {enabled, limit 8, debounceMs 200, placeholder "Search users…", verseType aesthetics}`, `rightItems`: `userProfile→OPEN_PROFILE`, `activity→OPEN_ACTIVITY_OVERLAY (ActivityI)`, `settings→OPEN_VERSE_SETTINGS (Settings)`, `exit→EXIT_VERSE (Xt, variant danger)` |
| 10 | `aestheticDiscovery` | left | chrome surface, pad none, join top | `title "Discover"`, `variant rail`, `columns 1`, `density compact`, `showLabels`, `mode "filter"` |
| 20 | `aestheticFeed` | center | chrome surface, pad none, join none | `title "Aesthetic Feed"`, `lanes [fits, bands, albums, textures, tattoos, photos]`, `behavior {limit 48, filters {verseKind aesthetics}, endpoint /verses/feed, verseType aesthetics}` |
| 40 | `chatLobby` | right | chrome card, pad sm | `title "Aesthetic ChatRooms"`, `subtitle "Pick a room → enter"` |

#### Route `messages` (`id: "aesthetics"`) — `layout {type: chat}`, regions `topbar, center, footer`

| order | type | region | shell | notable props |
|---|---|---|---|---|
| 1 | `navbar` | topbar | card, sm | `title "Messages"`, `userSearch.enabled false`, `rightItems`: `feed→NAVIGATE_TO_FEED (Home)`, `userProfile→OPEN_PROFILE`, `activity`, `settings`, `exit` |
| 10 | `messages` | center | (defaults: card, md) | `mode "dm"`, `height "520px"` → legacy `MessagingBlock` (`blocks/features/messageBlock.jsx`) |

#### Route `settings` (`id: "settings"`) — `layout {grid, gap 1rem, padding 16px, maxWidth 100%, leftWidth 320px, rightWidth 0px}`, regions `topbar, left, center`

| order | type | region | shell | notable props |
|---|---|---|---|---|
| 1 | `navbar` | topbar | card, sm | `title "Settings"`, `rightItems`: `back→CLOSE_VERSE_SETTINGS (LeftI)`, `exit→EXIT_VERSE` |
| 5 | `navbar` | left | (defaults) | `mode "vertical"`, `title "User Settings"`, `subtitle "Configure your verse experience"`, `activeFrom "settings.section"`, `verticalItems`: header `Controls`; `general`, `feed`, `discovery`, `notifications`, `privacy` → `OPEN_VERSE_SETTINGS_SECTION {section}` |
| 10 | `settings` | center | chrome surface, pad none, title null | `verseType aesthetics` |

Shell resolution: `Verse.jsx:97-123 resolveBlockShell` reads `props.ui.chrome|pad|join|title` (defaults `card`, `md`, `none`); `blocks/blockShell.jsx:22-43` renders `<section class="v-block chrome-* join-* block-<type>" data-block-mode><div class="v-block-b pad-*">`. `chrome:"none"` renders children bare.

Layout defaults when the payload omits them: `GridLayout` leftW 300px, rightW 360px, gap 12px, pad 16px (`layout.jsx:11-12`, `:47-49`); `ChatLayout` `--chatH` 95vh (`layout.jsx:95`, never read by CSS — see D-30); `PanelLayout` maxW 1200px (`layout.jsx:171`).

### 1.3 Desktop React routes → payload key → what actually renders

`routeEl(key)` = `<Verse payload={verse.routes[key]}>` or `<MissingRoute>` ("This section is unavailable.") when the key is absent (`verseNav.jsx:1428-1434`, `MissingRoute` ~`:521-528`).

| URL (`/verse/aesthetics/…`) | Desktop element (`verseNav.jsx:6010-6056`) | Result with the live payload |
|---|---|---|
| `/` | `routeEl(defaultSurface="feed")` (`:931-934`, `:6018-6024`) | feed grid |
| `feed` | `routeEl("feed")` `:6028` | feed grid |
| `explore` | `<Navigate to feed>` `:6029` | redirect; Explore exists only as a center override |
| `messages` | `routeEl("messages")` `:6030` | chat layout + navbar + legacy `messages` block |
| `profile`, `profile/:id` | `routeEl("profile")` `:6033-6034` | **MissingRoute** — no `profile` route in payload |
| `aesthetic/:id` | `hasRoute("aesthetic") ? … : <div>Focused Aesthetic View</div>` `:6037` | placeholder div |
| `news`, `watchlist`, `art`, `series/:id`, `project/*` | `routeEl(...)` `:6040-6052` | **MissingRoute** |
| `board`, `viewProfile`, `viewBoard` | board → `routeEl("board")`; others `<Navigate feed>` `:6043-6045` | board → **MissingRoute**; others redirect |
| `settings` | `routeEl("settings")` `:6055` | settings grid |
| `*` | `<Navigate defaultSurface>` `:6056` | feed |

Consequence: on desktop every Aesthetic surface other than feed/messages/settings is a **region override on the feed grid** or an **overlay** (1.4, 1.5).

### 1.4 Desktop region overrides set by `handleIntent` (all stay on the current route unless noted)

Region overrides are applied by `Verse.jsx:261-300` (`clear:true` empties a region; `type` replaces its contents with one `BlockShell`). Unknown regions are dropped silently (`:264`).

| Intent (`verseNav.jsx`) | left | center | right | notes |
|---|---|---|---|---|
| `OPEN_PROFILE` `:2551-2599` | — | — | `aestheticProfile` (card, md, title "Profile", `ui.showClose`, `data.userId`) | replaces the chat lobby column |
| `CLOSE_PROFILE_PANEL` `:2790` | — | — | restored | — |
| `OPEN_DISCOVER_ROOMS` `:2801`, `OPEN_ROOMS` `:2816` | — | — | `discoverRooms` (card/surface) | self-verse rooms UI; reachable from dmThreads menu |
| `ENTER_CHAT_ROOM` `:2979-3107` (from `chatLobby`) | `chatroomMembers` (surface, none) | `chat` (surface, none; `ui.showLeave`) | `clear` (reason `chat-expanded`) | no navigation; `chatMode null`, `activeRoomId/Key` set |
| `LEAVE_CHAT_ROOM` `:3108` | restored | restored | restored | — |
| `OPEN_PRIVATE_MESSAGES` `:4216-4290` | `dmThreads` (card, none) | `dmEmpty` (surface, none) | `clear` | `chatMode "dm"`, `activeRoomKey "__pm__"` |
| `OPEN_DM_THREAD` `:4329-4425` | `dmThreads` | `chat` (kind dm) | `clear` | — |
| `LEAVE_DM_THREAD` `:4426` | — | `dmEmpty` | — | — |
| `CLOSE_PRIVATE_MESSAGES` `:4291` | restored | restored | restored | — |
| `OPEN_POST_FOCUS` / `OPEN_POST` `:4646-4811` | — | `postFocus` (surface, none; `data {postId, verseType, initialLeftView, post}`, `behavior.endpoints {getPost /verses/feed/item, toggleLike, getComments, addComments}`) | — | remembers `prevCenterOverrideBeforePostFocus`; if center was `explore`, restores the pre-explore center |
| `OPEN_SEED_ASSET_FOCUS` `:4521-4594` | — | `postFocus` (same shell) | — | `seedAssetFocus` block type is registered (`blockPayload.js:177`) but never opened — dead |
| `PROFILE_EXPANDED_GO_TO_POST` `:2692-2789` | — | `postFocus` (`ui.title "Post"`) | — | also closes the overlay |
| `CLOSE_POST_FOCUS` `:4812-4913` | — | restored | — | may `navigate` to feed |
| `OPEN_EXPLORE` `:5166-5226` | — | `explore` (surface, none; `ui.title "Explore"`) | — | restores postFocus first; `CLOSE_EXPLORE :5227-5253` restores |
| `SET_AESTHETIC_FILTER` `:4954`, `SET_FEED_SEED` `:4999`, `CLEAR_FEED_SEED` `:5062` | — | may tear down explore/postFocus center | — | feed re-keys via `feedNonce` |
| `OPEN_MESSAGES` `:2021`, `OPEN_THREAD` `:2026`, `OPEN_CHAT_ROOM` `:2045-2096` | — | — | — | **navigate** to `/messages` (legacy chat layout) via `nav()` `:1570-1600`; `OPEN_CHAT_ROOM` is emitted by `dmThreadBlock.jsx:317` |
| `OPEN_VERSE_SETTINGS` `:5298-5340` | — | — | — | **navigate** to `/settings` with `settingsReturnTo`; `CLOSE_VERSE_SETTINGS :5373-5401` navigates back |
| `NAVIGATE_TO_FEED` `:2337`, `OPEN_HOME` `:2342` | — | — | — | navigate |

Live chat state (`chatMode`, `activeRoomKey`, `activeDmThreadId`, chat/dm overrides) is stripped whenever the pathname changes to a non-messages path (`verseNav.jsx:1897-1914`), so the chat columns on the feed grid survive only until the next navigation.

### 1.5 Desktop overlays (`routeState.overlayOverride`, rendered by `Verse.jsx:517-596`)

Overlay root: `<div class="v-overlay-root variant-modal|variant-popover" role="dialog" aria-modal data-phase>` + `.v-overlay-backdrop.backdrop-blur|dim|none` + `.v-overlay-panel [shell.className]` (`Verse.jsx:566-593`). Panel default style: `width 560px, maxWidth 92vw, height 90vh, maxHeight 100vh` (`:541-550`). Modal: body scroll lock (`:453`), focus trap + Escape → `CLOSE_OVERLAY` (`:457-508`), native back → `CLOSE_OVERLAY` (`:513`), `.verse-surface` gets `aria-hidden` + `inert` (`:699-700`). Popover: `computePopoverStyle` positions `fixed` from `shell.anchorRect` (viewport px → layout px via `toLayoutLength`), default size 360×520, flips above when clipped, clamps to an 8 px edge (`:311-369`).

| Intent (`verseNav.jsx`) | overlay type | variant | width / maxWidth / height | className / notes |
|---|---|---|---|---|
| `OPEN_PROFILE_EXPANDED` `:2601-2691` (`:2668`), `OPEN_ACTIVITY_TARGET` `:2399` | `aestheticProfileExpanded` | modal | 60vw / 96vw / min(88vh, 900px) | — |
| `OPEN_USER_OVERLAY` `:4473-4520` (`:4506`) | `userDisplay` | modal | 60vw / 96vw / min(88vh, 900px) | tablet → `navTabletSection("viewProfile")` instead |
| `OPEN_AESTHETIC_TRACKER` `:2876-2930` | `aestheticTrackerOverlay` | modal | desktop 850px / 96vw / min(88vh, 920px); tablet min(850px, 100vw-48px) / … / min(1040px, 100dvh-16px) | tablet className `v-overlay-panel--aesthetic-tracker-tablet` (CSS `verse.css:5513-5519`, `position:fixed; 50%/50%`) |
| `OPEN_ACTIVITY_OVERLAY` `:5254-5297` | `activity` | **popover** | 670px × 430px, `backdrop none`, offset 5, nudgeX 15, nudgeY 60, anchored to the navbar button | — |
| `OPEN_POST_MODAL` `:5067-5133` (`:5109`) | `postCuration` | modal | 860px / 96vw / (default 90vh), maxHeight 90vh | — |
| `OPEN_BOARD_CREATION` `:5403-5435` | `boardCreation` | modal | 640px / 92vw / min(760px, 88vh) | — |
| `OPEN_ROOM_GATE` `:2931-2945` | `roomRulesOverlay` | modal | 520px / — / fit-content | — |
| `OPEN_REPORT_TARGET_SHEET` `:4185-4204` | `actionSheet` (`sheet: reportTarget`) | modal | min(480px, 92vw) / 92vw / fit-content | emitted by `chatBlock.jsx` |
| `EXIT_VERSE` `:2289-2336` | self-verse only opens the command sheet; predefined **navigates** to `/main/verses` | — | — | — |
| `CLOSE_OVERLAY` `:2970` | clears | — | — | — |

### 1.6 Tablet (600–1099 px, or 600–1399 px coarse/no-hover)

Routing: `explore`, `messages`, `profile`, `board`, `viewProfile`, `viewBoard` all render `routeEl("feed")` (`verseNav.jsx:6029-6045`); the section is read from the URL and the **center of the feed grid is overridden**, left and right are cleared (`buildAestheticTabletCenterOverride :1619-1729`; `navTabletSection :1731-1764`; `useLayoutEffect` sync `:1766-1851`; non-tablet cleanup `:1853-1895`). Every tablet override uses `shell {title "", chrome "surface", pad "none"}`.

| `tabletSection` | center block (`key`) | props | when |
|---|---|---|---|
| `feed` | payload `aestheticFeed` (no override) | — | `/feed`, `/verse/aesthetics` |
| `explore` | `explore` (`aesthetic-tablet-explore`) | `ui.title "Explore"`, `behavior.verseType` | `/explore` |
| `messages` | `aestheticTabletMessages` (`aesthetic-tablet-messages-<thread|room|empty>`) | — (reads `routeState`) | `/messages` |
| `board` | `aestheticTabletBoard` (`aesthetic-tablet-board-<boardId|placeholder>`) or `aestheticTabletViewer` when `tabletViewer.section==="board"` | — | `/board` |
| `profile` | `aestheticProfile` (`aesthetic-tablet-profile-<id>`), or `aestheticTabletViewer` when `tabletViewer.section==="profile"` | `subAccId`, `ui {showClose false, showExpand false, defaultTab posts, tabletSection true}` | `/profile`, `/profile/:id` |
| `viewProfile` | `aestheticTabletViewProfile` (`…-<viewProfileSubAccId>`) or `aestheticTabletViewer` | — | `/viewProfile` (from `OPEN_USER_OVERLAY`) |
| `viewBoard` | `aestheticTabletViewBoard` (`…-<viewBoardId>`) | — | `/viewBoard` (from `OPEN_AESTHETIC_TABLET_BOARD` while in viewProfile, `OPEN_AESTHETIC_TABLET_VIEW_BOARD`) |
| any | `postFocus` is preserved as center while the section stays the same (`:1805`) | — | `OPEN_AESTHETIC_TABLET_POST_FOCUS :5571` navigates with `?focusPostId=` |

Tablet-only intents: `OPEN_AESTHETIC_TABLET_BOARD :5450`, `…_BOARD_SECTION :5493`, `…_VIEWER :5502`, `CLEAR_AESTHETIC_TABLET_VIEWER :5523`, `…_FEED_SEED :5528`, `CLOSE_VIEW_PROFILE :5541`, `…_VIEW_BOARD :5551`, `CLOSE_VIEW_BOARD :5562`, `…_POST_FOCUS :5571`.

Tablet chrome mounted by `verseNav.jsx:6058-6108` (outside `.verse-surface`, inside `.rora-verse-runtime`):

- `AestheticTabletTrackerRail` (`:250-469`): `position:fixed` right rail (`.aest-tablet-tracker-rail`, CSS `verse.css:15039-15163`), draggable puck (`top` state default 210, clamped `[108, viewport-176]`), opens a 320 px widget with `AestheticTrackerCard variant="tabletMini"`; widget sets `body.is-aesthetic-tablet-tracker-widget-open`, `inert`s `.verse-surface` and the dock, traps Tab, Escape closes (`:318-359`); "Open Tracker" → `OPEN_AESTHETIC_TRACKER`.
- `AestheticTabletBottomDock` (`:195-248`): reuses Main's `.main-bottom-dock / .main-bottom-dock-inner / .main-dock-btn.is-verse` plus `.aest-tablet-bottom-dock*`; items Chats (`messages`), Explore, Feed, Boards, Profile (pfp). Every button has `aria-label` + `title`.
- Both hide when `aestheticTabletFullDetailOpen` (`:5946-5963`): messages with an active DM thread or room (`activeRoomKey !== "__pm__"`), board with `tabletBoardSelection.boardId`, `viewProfile`, `viewBoard`. The dock is also hidden by CSS while the tracker widget or the post-focus comments sheet is open (`verse.css:14957-14967`).
- Feed-section extras portalled to `document.body` by `grunge/aestheticFeedBlock.jsx:273-336`: discovery FAB (`.aest-tablet-feed-fab-shell`), left drawer (`.aest-tablet-drawer-left` hosting `AestheticDiscoveryBlock tabletDrawer`), backdrop, long-press hide menu (`.aest-tablet-hideMenu`). All close on `rora:aesthetic-tablet-close-ui` (`:93`, `:175-179`) and when any overlay opens (`:181-185`).
- Grid collapse: `body.is-aesthetic-tablet-ui .verse-surface .layout-grid` → single column, left/right `display:none !important` (`verse.css:14184-14202`); settings' left navbar is replaced by a fixed drawer trigger (`.vs-drawer-triggerOverlay`, `verse.css:7960`).

### 1.7 Test mocks vs live payload

- `tests/visual/helpers.ts:1174-1200` mocks `feed|messages|profile|settings` with `features: []` and `leftWidth 280px / rightWidth 340px` — not the live shape (no `profile` route exists live).
- `tests/visual/aesthetic-settings-layout.spec.ts:16-83` mocks `settings` (navbar vertical with only Controls/General/Profile, `leftWidth 320px`) and `feed` (navbar `mode horizontal`, `userSearch`, `aestheticDiscovery ui {variant rail, columns 1, discoveryLimit 16}`; no center block). Its search placeholder expectation `"search @users or aesthetics"` (`:316`) differs from the live `"Search users…"`.
- The untracked `tests/visual/aestheticLargeScreenMock.ts` serves the live payload from `aesthetic-large-screen.fixture.json` (byte-equal).
- Self-verse compiler (`backend-logic/verseArch/templateCompiler/compiler.cjs`) builds a different `aesthetic_club` shape (grid 300/320, `verseSettings`, stack settings) — not the predefined payload.

---

## 2. BLOCK INVENTORY

Columns: root / major child classes; data attributes; intents emitted; endpoints; states; `verse.css` ranges (clusters found by root-class grep; `[T]` = tablet override cluster).

| Block (file) | Root / key classes | data-* | Intents emitted | Endpoints | States rendered | CSS ranges |
|---|---|---|---|---|---|---|
| **navbar** (`navBarBlock.jsx`, 981 l.) | `.v-navbar[.is-aesthetic-unified-search]`, `.v-nav-left/center/right`, `.v-nav-titleBtn/titleText`, `.v-nav-searchWrap > .v-nav-search + .v-nav-searchDrop > .v-nav-searchRow[--cta]`, `.v-nav-btn[.v-nav-iconOnly] .v-nav-ic .v-nav-badge .v-nav-dot`, vertical: `.v-navbar-vertical.is-settings-navigation .v-nav-vertHeader/.v-nav-vertList/.v-nav-vertItem` | `data-conversation-posture`, `data-conversation-surfacing` | rightItems/verticalItems intents from payload (`OPEN_PROFILE`, `OPEN_ACTIVITY_OVERLAY`, `OPEN_VERSE_SETTINGS`, `EXIT_VERSE`, `NAVIGATE_TO_FEED`, `CLOSE_VERSE_SETTINGS`, `OPEN_VERSE_SETTINGS_SECTION`), search → `SET_FEED_SEED`/`OPEN_USER_OVERLAY` style intents | `/verses/users/search`, `/verses/search/history`, `/verses/search/submit`, `/verses/activity/unread-count` | search loading/error/empty rows; unread dot; Escape closes dropdown (`:597`) | 2748-2790, 2766-3080, 2904-3045, 3146-3213; `[T]` 14885-14921; 16484-16519, 16790-16795 |
| **aestheticFeed** (`grunge/aestheticFeedBlock.jsx`, 340 l.) wraps **feed** (`feedBlock.jsx`, 1166 l.) | `.aesthetic-feed-block > .af-toolbar (.af-left .af-chip .af-chip-x / .af-center .af-title / .af-right .af-btn.af-btnIcon[.is-on])`; feed: `.feed-block.mode-* variant-masonry display-* weight-* density-* [.feedBlock-empty] > .feed-header .feed-scroll .feed-list > .feed-card[.card-media|.is-hideMode] .fc-media .fc-img .fc-overlay .fc-meta .fc-user .fc-stats .fc-caption .fc-hideBadge .fc-sensitive-overlay .fc-textImage* .feed-skeleton .feed-error .feed-empty` | `data-feed-entity-id`, `data-feed-entity-kind` | `OPEN_EXPLORE`, `OPEN_POST_MODAL`, `SET_AESTHETIC_FILTER`, `CLEAR_FEED_SEED`, `OPEN_POST_MODAL`; feed: `OPEN_POST_FOCUS` (via interaction) | `/verses/feed`, `/verses/feed/event`, `/verses/feed/seed-event`, `/verses/posts/:id/view` | skeleton, error (`role=alert`), empty, sensitive blur overlay, hide mode; tablet: FAB/drawer/hide menu portals | 1459-1535, 1725-1891, 9010-9053, 15893-15985 (displayMode), 16174-16266/16533-16547 (self-verse archetypes), 16797-16888, 18204-18219; `[T]` 14205-14207, 14660-14883, 14923-14948, 15825-15827 |
| **aestheticDiscovery** (`aestheticDiscovery.jsx`, 731 l.) | `.aest-disc[--masonry] .aest-disc__searchWrap .aest-disc__search .aest-disc__go .aest-disc__suggest/__suggestItem .aest-disc__history/__historyRow/__historyBtn/__historyX .aest-disc__sectionT/__sectionTitle/__sectionHint .aest-disc__list > .aest-disc__card[.is-active] .aest-disc__thumb .aest-disc__label/__labelText/__pill .aest-disc__notice[.is-error] .aest-disc__empty .aest-disc__skeleton .aest-disc__drawerHeader*` | — | `SET_AESTHETIC_FILTER`, `SET_FEED_SEED`, `OPEN_POST_MODAL` | `/verses/aesthetic/discovery`, `/verses/search/history`, `/verses/search/submit` | skeleton cards, error notice (`role=alert`), empty, suggestion dropdown (Escape `:506`) | 647-1067 (dual desktop+tablet selectors), 11715-11833 (scrollbars); `[T]` 737-836, 921-1001, 14691-14744 |
| **chatLobby** (`chatLobby.jsx`, 108 l.) | `.v-lobby > .v-lobby-head (.v-lobby-title .v-lobby-sub) .v-lobby-list > .v-lobby-roomRow[.is-active] > .v-lobby-roomMain (.v-lobby-roomTop .v-lobby-roomName[-pr] .v-lobby-roomKey .v-lobby-roomDesc) .v-lobby-empty .v-lobby-trackerSlot(-title)` | — | `ENTER_CHAT_ROOM`, `OPEN_PRIVATE_MESSAGES` | — (rooms from context) | empty; embeds `AestheticTrackerCard variant="discover"` when predefined aesthetics and `settings.tracker.showWidget !== false` (`:25-28`, `:99-104`) | 5522-5623, 11732-11833, 16375-16417, 16890-16896 |
| **aestheticTrackerCard** (`aestheticTrackerCard.jsx`, 915 l.; not a registered block, used by chatLobby + tracker rail) | `.atrk-card[.atrk-card--v3][.variant-discover|profile|tabletMini] .atrk-head .atrk-kicker .atrk-title .atrk-badges .atrk-badge .atrkV3__* (glow, head, identityPanel, pulse*, sparkline, sparkBar, blendList) .atrkMini__* .atrk-actions .atrk-openBtn .atrk-refreshBtn .atrk-shareBtn .atrk-message[.is-error] .atrk-requestState .atrk-srOnly` | `data-role` | `OPEN_AESTHETIC_TRACKER`, `SHARE_TRACKER` | `/verses/aesthetic/tracker` | loading, error, stale (`is-stale`), empty/unavailable, refresh busy | 18-30, 124-202, 11154-11176, 11920-12232; `[T]` 15165-15294 |
| **chat** (`chatBlock.jsx`, 1746 l.) | `.v-chat[.atmosphere-*] .v-chat-head (.v-chat-back .v-chat-title .v-chat-memberCount .v-chat-headActions .v-chat-menuBtn .v-chat-menu .v-chat-leave) .v-chat-list > .v-chat-msg (.v-chat-avatarWrap .v-chat-name .v-chat-time .v-chat-text .v-chat-attachments .v-chat-replyPreview .v-chat-edited) .v-chat-replybar* .v-chat-compose (.v-chat-attach .v-chat-attachInput .v-chat-files .v-chat-sendBtn .v-chat-sendError) .v-chat-groupModalRoot/Backdrop/Card/* (portal) .v-chat-mutationError` + shared `MessageRow` (`.rora-msg-*`) | `data-aesthetic-local-modal` | `OPEN_USER_OVERLAY`, `OPEN_REPORT_TARGET_SHEET`, `OPEN_CHANNEL_HUB_ACCOUNT` | `/verses/chat/messages`, `/verses/chat/send`, `/verses/chat/presence/heartbeat`, `/verses/dm/messages`, `/verses/dm/message`, `/verses/dm/read`, `/verses/dm/thread/delete`, `/verses/dm/group/*`, `/verses/users/search` | loading, empty (`channelEmptyStateBlock`), error, restricted composer (`restrictedComposerBlock`), send error, pending attachments; Escape closes menus/modal (`:1169`, `:1472`) | 1069-1458, 6141-6283, 11729-11833, 15992-16032, 16374-16424, 16480-16482; `[T]` 15430-15443 |
| **dmThreads** (`dmThreadBlock.jsx`, 740 l.) | `.v-dmThreads[--tablet] .v-dmThreads-head/-tabletHead/-tabletTop/-tabletActions .v-dmThreads-title/-sub .v-dmThreads-close .v-dmThreads-search .v-dmThreads-selectionBar .v-dmThreads-menuBtn .v-dmThreads-menu .v-dmThreads-list[--tablet] > .v-dmThread[.is-danger] (.v-dmThread-avatar .v-dmThread-title .v-dmThread-last .v-dmThread-time .v-dmThread-badge .v-dmThread-unreadDot) .v-dmThreads-empty .v-dmThreads-error .v-dmThreads-modalRoot/Backdrop/Card (portal)` | `data-aesthetic-local-modal` | `OPEN_DM_THREAD`, `OPEN_CHAT_ROOM`, `CLOSE_PRIVATE_MESSAGES`, `OPEN_DISCOVER_ROOMS`-family (via `intent()`) | `/verses/dm/threads`, `/verses/dm/thread`, `/verses/dm/thread/delete`, `/verses/chat/summary` | loading, empty ("You don't have any chats yet."), error (`role=alert`), search "No results"; Escape `:431` | 5639-5732, 5919-6034, 6037-6139, 16414-16417 |
| **dmEmpty** (`dmEmptyBlock.jsx`, 11 l.) | `.v-dmEmpty .v-dmEmpty-title .v-dmEmpty-sub` | — | — | — | static | 6121-6139, 16378-16382 |
| **messages** (`messageBlock.jsx`, 107 l., **live `messages` route**) | `.v-messaging.mode-dm` (inline styles only), `.messages` | — | `OPEN_THREAD`, `SEND_MESSAGE` (**no handleIntent case**) | `GET /verses/messages?verseId=`, `POST /verses/messages/send` | "Select a conversation"; `console.error` on failure | **none** (no CSS) |
| **chatroomMembers** (`chatroomMembersBlock.jsx`, used by `ENTER_CHAT_ROOM` left override) | `.v-roomMembers .v-roomMembers-head/-title/-sub .v-roomMembers-list > .v-roomMembers-row .v-roomMembers-meta/-name/-handle .v-roomMembers-dot .v-roomMembers-hint` | — | `OPEN_USER_OVERLAY` | `/verses/chat/active`, `/verses/chat/presence/heartbeat` | loading, "No one active" hint | 6290 (list) and nearby |
| **explore** (`exploreBlock.jsx`, 454 l.) | `.aesthetic-explore-block .af-ex .af-explore .af-exploreHero .af-heroCard .af-exploreSection[Head] .af-trendingCard[.is-skeleton] .af-exploreGrid > .af-exploreTile[.is-skeleton] .af-exploreTileOverlay .af-exploreNotice .af-exploreRetry .af-exploreEmpty .af-carousel .af-postCarousel .af-chip-ex` | `data-section-state` | `SET_FEED_SEED`, `OPEN_POST_FOCUS`, `CLOSE_EXPLORE`, `OPEN_AESTHETIC_TABLET_FEED_SEED`, `OPEN_AESTHETIC_TABLET_POST_FOCUS` | `/verses/...` (`behavior.endpointBase`, trending/emergent) | LOADING skeletons, SUCCESS_EMPTY notice, ERROR notice + Retry, STALE_REFRESH | 1578-1760, 7530-7620, 11725-11833 |
| **postFocus** (`grunge/postFocusBlock.jsx`, 2998 l.) | `.v-postFocus .v-postFocus-scroll .v-postFocus-grid (.v-postFocus-left .v-postFocus-center .v-postFocus-right) .v-postFocus-head/-back/-close .v-postFocus-authorRow .v-carousel (.v-carouselViewport .v-carouselSlide .v-carouselNav .v-carouselDots .v-carouselHud) .v-postFocus-caption .v-postFocus-tags .v-postFocus-stats/-statRow .v-postFocus-breakdown/-breakCard .v-postFocus-related/-relatedViewport/-relatedGrid/-relatedCard .v-postFocus-saveFlow/-saveDropdown/-saveList .v-postComments* .v-postSaves* .v-postFocus-ownerActions`; tablet: `.v-postFocus-tabletTop/-tabletGrid/-tabletPost/-tabletBreakdown/-tabletActions/-tabletAction .v-postFocus-commentsSheetLayer/-commentsSheet .v-postFocus-mediaOverlay*` | — | (uses `useVerse().emitIntent` for share/user/board intents) | `/verses/feed/item`, `/verses/aesthetic/posts/:id`, `/verses/boards`, `/verses/boards/:id/items`, `/verses/boards/my-saves`, `/verses/posts/:id/comments[/…]`, `/verses/feed/seed-event` | loading (`LoadingState`), "No post selected.", boards error, comments error; Escape handlers `:822, :916, :1243, :2638` (save dropdown, comments sheet, media overlay) | 6307-6503, 6586-7179, 7183-7400, 7394-7509, 7513-7527, 11718-11833; `[T]` 14210-14648 |
| **aestheticProfile** (`grunge/AestheticProfile.jsx`, 1037 l.) | `.aprof .aprof__topbar/__topActions/__iconBtn .aprof__scroll .aprof__banner/__bannerShade/__bannerVibe .aprof__pfpRing/__pfp .aprof__meta/__display/__user/__bio .aprof__stats/__stat .aprof__tabs/__tab .aprof__section/__sectionHead .aprof__carousel > .aprof__boardCardWrap[--create] .aprof__boardCard .aprof__boardRemoveBtn .aprof__boardPrivateBadge .aprof__feed > .aprof__media/__mediaOverlay/__mediaStats .aprof__tweetRow .aprof__empty/__emptyCta .aprof__privateState* .aprof__loadMore` | `data-role`, `data-tracker-status` | `OPEN_PROFILE_EXPANDED`, `OPEN_POST_MODAL`, `OPEN_BOARD_CREATION`, `BOARD_CONTENT_UPDATED`, `CLOSE_PROFILE_PANEL`, `OPEN_AESTHETIC_TABLET_BOARD[_SECTION]`, `OPEN_AESTHETIC_TABLET_VIEWER` | `/verses/users/subacc/:id`, `/verses/users/subacc/:id/posts`, `/verses/boards[/ :id]`, `/rora/main/cockpit` | loading, "Profile unavailable", "Account is private", empty boards/posts (+ CTA) | 3266-3970, 4134-4227, 9479-9483; `[T]` 3896-3898, 15301-15370 |
| **aestheticProfileExpanded** (`grunge/AestheticProfileExpandedBlock.jsx`, 3328 l.; overlay) + **aestheticProfileSharedView** (1419 l.) + **userDisplay** (`overlays/userDisplayOverlayBlock.jsx`, 648 l.) | `.aprofX2 .aprofX2__topbar/__topActions/__iconBtn .aprofX2__split > .aprofX2__left(.__leftScroll) + .aprofX2__right(.__rightScroll) .aprofX2__profileCard .aprofX2__banner .aprofX2__pfp .aprofX2__stats .aprofX2__tabs/__tab .aprofX2__carousel .aprofX2__boardGrid/__boardGridItem .aprofX2__compactGrid/__compactTile .aprofX2__pane[--post] .aprofX2__viewer/__viewerMediaWrap/__viewerMeta/__viewerStats .aprofX2__commentsDrop/__commentsList/__commentRow/__commentCompose .aprofX2__connectionsPane/__connectionRow .aprofX2__editBoardPane .aprofX2__empty .aprofX2__privateState*`; `.userDisplayReadOnly` | — | `OPEN_USER_OVERLAY`, `PROFILE_EXPANDED_GO_TO_POST`, `SHARE_POST`, `SHARE_BOARD`, `BOARD_CONTENT_UPDATED`, `CLOSE_OVERLAY`, `OPEN_DM_THREAD`, tablet viewer/board intents | `/verses/users/subacc/:id[/posts|/connections]`, `/verses/users/follow/toggle`, `/verses/boards[/ :id[/items/:postId]]`, `/verses/feed/item`, `/verses/posts/:id/like`, `/verses/posts/:id/comments[/ :cid]`, `/rora/main/cockpit`, `/verses/dm/thread` | loading, error, empty, private, follow request pending; Escape `:3312` / `:1396` | 9055-10803, 10812-11152 (edit pane), 11721-11833, 10775 (`.userDisplayReadOnly`); desktop-only `body:not(.is-aesthetic-tablet-ui)` 9661-9677, 10173-10193; `[T]` 15794-15823 |
| **aestheticTrackerOverlay** (`overlays/aestheticTrackerOverlay.jsx`, 1893 l.) | `.atrkOverlay.atrkOverlay--v3[.is-aesthetic-tablet-modal][.is-section-*] .atrkOverlay__top/__title/__topActions/__close/__refresh/__share .atrkOverlay__tabs/__tab .atrkOverlay__body > .atrkV3ov__body .atrkV3ov__panelStage .atrkV3ov__sectionGrid[--timeline|--people|--recs|--skeleton] .atrkV3ov__heroCard .atrkV3ov__relationshipStrip .atrkV3ov__latelyCard .atrkV3ov__insight* .atrkV3ov__laneCard/__laneScroller .atrkV3ov__peopleCard/__matchGrid/__matchWidget .atrkV3ov__recCard/__recCategory/__mediaRail/__mediaTrack .atrkV3ov__emptySurface .atrkV3ov__sk*` | — | `CLOSE_OVERLAY`, `OPEN_POST`, `OPEN_PROFILE_EXPANDED`, `SHARE_TRACKER` | `/verses/aesthetic/tracker` | loading skeleton, error + Retry, empty surface, locked tab (timeline), pending refresh | 32-202, 11342-11917 (v1/v2, mostly dead), 12234-13795, 13883-14167; `[T]` 13974-14167, 5513-5519 |
| **activity** (`overlays/activityBlock.jsx`, 623 l.; popover) | `.activity-pop .activity-top/-title .activity-list > .activity-item (.activity-left .activity-avatar[Stack|Mini] .activity-mid .activity-line1/2 .activity-right .activity-time .activity-inlineActions .activity-inlineBtn .activity-select-circle) .activity-empty .activity-error .activity-btn` | — | `OPEN_POST_FOCUS`, `OPEN_USER_OVERLAY`, `CLOSE_OVERLAY` | `/verses/activity[/read|/unread|/delete]`, `/verses/users/follow/request/respond` | loading, empty, error (`role=alert`) | 7617-7754, 11738-11833 |
| **postCuration** (`overlays/postCuration.jsx`, 1758 l.) | `.pc-root .pc-header .pc-stageRail/.pc-stageTab .pc-body .pc-card[--media] .pc-preview[--framed] .pc-thumbs/.pc-thumb .pc-fileBtn .pc-field/.pc-input/.pc-textarea .pc-chipRow/.pc-chip .pc-vibes .pc-sliders/.pc-slider .pc-toggles/.pc-switch .pc-metaGrid .pc-actions .pc-btn[--primary|--ghost|--danger] .pc-alert[--error] .pc-empty[--inline] .pc-dragOverlay` | `data-role` | `POST_CREATED`, `CLOSE_OVERLAY` | `/verses/aesthetic/posts/*` (from `behavior` endpoints) | loading, error alert, discard confirm (`role=alertdialog`), empty media, edit-unavailable + Retry, in-review; Escape `:418` | 4390-5223, 7507-7509 |
| **boardCreation** (`overlays/boardCreation.jsx`, 424 l.) | `.boardCreate .boardCreate__topbar/__title .boardCreate__scroll .boardCreate__panel .boardCreate__input/__label .boardCreate__upload/__uploadBtn/__preview .boardCreate__toggleRow/__toggle .boardCreate__list > .boardCreate__row .boardCreate__privateBadge .boardCreate__footer/__actions/__btn .boardCreate__error .boardCreate__empty` | — | `BOARD_CREATED`, `BOARD_CONTENT_UPDATED`, `CLOSE_OVERLAY` | `/verses/boards[/ :id]` | loading, error, empty | 9419-9430, 10812-11152 |
| **roomRulesOverlay** (`overlays/roomConfirm.jsx`, 41 l.) | `.v-roomGate .v-roomGate-top/-title/-sub .v-roomGate-body/-rule .v-roomGate-actions/-cancel/-enter` | — | (enter/cancel via `emitIntent`) | — | static | 5605-5651 |
| **actionSheet** (`actionSheetBlock.jsx`, 1713 l.; `reportTarget` sheet on Aesthetic) | `.v-sheet .v-sheet-head/-title/-close .v-sheet-body .v-sheet-row[--inline] .v-sheet-label/-input/-checkbox/-hint/-error .v-sheet-foot .v-sheet-btn.primary|secondary|danger` | `data-sheet`, `data-role`, `data-state`, `data-status`, `data-target-type`, … | `CLOSE_OVERLAY`, `UNPIN_MESSAGE`, `COMPLETE_SETUP_TASK`, … | `/verses/:id/moderation/reports`, channel-hub admin endpoints | pending/error/restricted | **not in verse.css** — styled by `verse-channel-hub.css:565-578, 2455-2667, 3704-3744, 6311-6324, 7348-7572` |
| **settings** (`settingsBlock.jsx`, 1339 l.) | `.verse-settings-root[data-testid=verse-settings][.is-aesthetic-tablet-settings] .vs-root .vs-shell[.vs-shell-noAside] .vs-nav/.vs-nav-item .vs-right/.vs-right-header .vs-content[.is-profile-section] .vs-group[.is-profile-editor]/.vs-group-heading/-title/-description/-body .vs-field/-label/-desc/-text/-action .vs-input .vs-select .vs-toggle .vs-btn .vs-profCard* .vs-profEdit* .vs-drawer-triggerOverlay/-backdrop/-shell/-header/-close .vs-state .vs-error` | `data-testid="verse-settings"` | `OPEN_VERSE_SETTINGS_SECTION` | `/verses/settings`, `/verses/settings/profile-media`, `/verses/settings/reset` | loading, error; drawer Escape `:1010` | 7757-9024 (tokens 7770-7818), light/accents 8903-9000; `[T]` 7937-7950, 7960-8100 (drawer) |
| **seedAssetFocus** (`grunge/seedAssetFocusBlock.jsx`, 251 l.) | `.v-seedAssetFocus .v-seedAssetFocus-head/-title/-close .v-seedAssetFocus-scroll/-grid .v-seedAssetFocus-mediaWrap/-image .v-seedAssetFocus-meta/-credits .v-seedAssetFocus-actions/-action .v-seedAssetFocus-state[.is-error]` | — | `CLOSE_OVERLAY` | `/verses/feed/seed-item`, `/verses/feed/seed-event` | loading, error | 1893-2139 — **registered but never opened (dead)** |
| **grungeBoard** (`grunge/grungeBoardBlock.jsx`, 121 l.), **outfitRegistry** (`grunge/outfitRegistryBlock.jsx`, 240 l.), **aestheticGuidance** (`aestheticGuidanceBlock.jsx`, 64 l.), **aestheticProfileCanvas** (`aestheticProfileCanvas.jsx`, 103 l.), **posts** (`postBlock.jsx`, 223 l.) | `.gr-board/.gr-lane/.gr-pin`; `.outfit-registry-block .aest-reg__*`; `.v-guidance*`; `.aesthetic-canvas .canvas-*`; `.v-posts/.v-post*` | — | — | — / `/verses/posts[/ :id/like]` | empty/loading | 2299-2472, 4233-4388, 2622-2746, 425-472, 2143-2297 — **not in the live payload; dead on predefined Aesthetic** (used by self-verse compiler templates only) |
| **aestheticTabletMessages** (`grunge/aestheticTabletMessagesBlock.jsx`, 74 l.) | `.aest-tablet-section.aest-tablet-section--messages[.is-detailOpen] > .aest-tablet-messages[.is-detailOpen]` → `DmThreadsBlock` or `ChatBlock` (dm/room with `showBack`) | — | — | (children) | — | `[T]` 15374-15443 |
| **aestheticTabletBoard** (`grunge/aestheticTabletBoardBlock.jsx`, 380 l.) | `.aest-tablet-section--board[.is-detailOpen] .aest-boardShelf (__head __title __status __loading __list > __card __shade __privateBadge __meta __name __count __empty) .aest-boardDetail (__head __title __actions __action __iconAction __body __grid > __item/__itemFallback __loading __status __empty)` | — | `OPEN_AESTHETIC_TABLET_BOARD[_SECTION]`, `OPEN_AESTHETIC_TABLET_POST_FOCUS`, `OPEN_HOME`, `SHARE_BOARD` | `/verses/boards[/ :id]`, `/rora/main/cockpit` | loading, error status, "No boards yet.", "This board is empty." | `[T]` 15411-15421, 15445-15711 |
| **aestheticTabletViewer** (`grunge/aestheticTabletViewerBlock.jsx`, 186 l.) | `.aest-tablet-section--viewer .aest-tablet-viewer__header/__back/__title/__headerSpacer .aest-tablet-viewer__body > .aest-tablet-viewer__stream` (post panes from shared view) | — | `CLEAR_AESTHETIC_TABLET_VIEWER`, `OPEN_AESTHETIC_TABLET_POST_FOCUS`, `SHARE_POST` | `/rora/main/cockpit` | — | `[T]` 15378-15384, 15714-15827 |
| **aestheticTabletViewProfile** (44 l.) / **aestheticTabletViewBoard** (130 l.) | `.aest-tablet-section--viewProfile|--viewBoard .aest-tablet-viewProfile-header/-title/-back .aest-tablet-viewProfile-body` / `.aest-tablet-viewBoard-body` (+ boardDetail grid classes) | — | `CLOSE_VIEW_PROFILE` / `CLOSE_VIEW_BOARD`, `OPEN_AESTHETIC_TABLET_POST_FOCUS`, `SHARE_BOARD` | — / `/verses/boards/:id` | — / loading, error, empty | `[T]` 15831-15885 |
| **Tablet chrome** (`verseNav.jsx:195-469`, `grunge/aestheticFeedBlock.jsx:273-336`) | `.aest-tablet-bottom-dock(__inner) .aest-tablet-dock-btn[--icon|--profile](__icon/__pfp)`, `.aest-tablet-tracker-rail(__hitbox/__button[data-has-change]/__widget/__actions) .aest-tracker-pulse .aest-tablet-tracker-card`, `.aest-tablet-backdrop[.is-visible] .aest-tablet-tracker-backdrop`, `.aest-tablet-feed-fab-shell[.is-hidden] .aest-tablet-feed-fab`, `.aest-tablet-drawer-left[.is-open] .aest-tablet-drawer-close`, `.aest-tablet-hideMenu(__action)` | `data-has-change`, `data-role="tracker-change-indicator"` | `OPEN_AESTHETIC_TRACKER`, section nav | — | widget open / change pulse / hidden states | `[T]` 14173-14181, 14660-14883, 14923-15163; Main dock base `main/main.css:2924-3031` |

Shared chrome rules used by all of the above: `.verse-surface` `verse.css:1-16`; layouts `262-373`; `.v-block*` `557-644`; overlay system `5225-5334`, `5495-5519`, phone band `18310-18413`; scrollbar skin `11712-11833`; theme/accent `8903-9028`.

---

## 3. CSS HEALTH AUDIT (`verse.css`, Aesthetic ranges; `[T]` = inside the tablet query 14176-15886)

### 3.1 Totals (whole file; Aesthetic ranges are ~75 % of it)

`!important` 89 · `position: fixed` 13 · `position: sticky` 9 · `overflow: auto|scroll` 75 · `:hover` rules 136 · `:focus-visible` rules 14 · `z-index` declarations 61 · `@media`/`@container` 36 · fixed px width/height ≥ 50 px 153 (≥ 240 px: 38) · hex colours 218 across 47 distinct values · `vh/dvh` 42.

### 3.2 `@media` breakpoints present (all 36, with scope)

| line | query | scope |
|---|---|---|
| 184, 5294, 5490, 7172, 11235, 15150 | `(prefers-reduced-motion: reduce)` | tracker, overlay, ds-boot, postFocus, tracker, `[T]` rail |
| 1474 | `(min-width: 1100px)` | feed masonry `column-count: 3` |
| 1740 | `(max-width: 1100px)` | `.af-exploreGrid` 2 cols |
| 2126 / 2132 | `(max-width: 960px)` / `(max-width: 640px)` | seedAssetFocus |
| 2397 | `(min-width: 1100px)` | grunge board |
| 3044 | `(max-width: 980px)` | unified navbar search |
| 5213 / 5218 | `(max-width: 920px)` / `(max-width: 520px)` | postCuration |
| 5472 / 5476 / 5485 | `1195.98px` / `673.98px` / `599.98px` | design-studio boot frame |
| 5593 | `(hover: none)` | `.v-lobby-roomRemove` (dead markup) |
| 6889 / 6892 | `(max-width: 1100px)` / `(max-width: 720px)` | `.v-postFocus-relatedGrid` columns |
| 7506 | `(max-width: 860px)` | `.pc-root .pc-grid` (`!important`, dead class) |
| 7513 / 7525 | `(max-width: 1350px)` / `(max-width: 900px)` | `.v-postFocus-grid` 2-col / 1-col |
| 8785 / 8821 | `(max-width: 980px)` / `(max-width: 720px)` | settings profile editor / `.vs-shell` |
| 8935 | `(prefers-color-scheme: light)` | `[data-theme="system"]` |
| 10780 / 10800 / 10806 | `980px` / `720px` / `420px` | `.aprofX2__split` stack, compact grids, `.aprof__feed` |
| 11905 | `(max-width: 860px)` | tracker v2 (dead) |
| 13882 / 13904 | `(min-width: 940px)` / `(max-width: 860px)` | tracker V3 section grid |
| **14176** | the 5-part tablet query (see 1.1) | `[T]` 14176-15886 (1 710 lines) |
| 16426 | `(max-width: 900px)` | self-verse `[data-block-mode="self_verse"]` only |
| 18203 | `(max-width: 980px)` | `.vop-*` owner panel |
| 18314 | `(max-width: 599.98px)` | `.rora-verse-runtime.is-phone` band (phone-reaching, see 4) |

Observation: with desktop defined as ≥ 1100 px fine-pointer, every `max-width ≤ 1100` desktop query above is dead on desktop except at exactly 1100 px, and 1350 px (`:7513`). Tablet behaviour depends almost entirely on the one 14176 block plus the un-gated `body.is-aesthetic-tablet-ui` rules at 650-1001, 3896, 5513, 7944, 9661-9677, 10173-10193.

### 3.3 `!important` (89)

- 9 — `.atrk-srOnly` (20-28): legitimate SR-only.
- 11 — `.atrkV3ov__insightDot*` (146-175): overriding its own earlier rule.
- 8 — reduced-motion kills (189-201).
- 5 — `.v-block.join-*` radius (619-629).
- 1 — `.block-aestheticFeed .feed-card.card-media { padding:0 }` (1811).
- 1 — `.v-dmThread--global` avatar hide (5949).
- 1 — `.pc-root .pc-grid` (7508, dead class).
- 4 — `.verse-surface.reduce-motion` (8993-8996).
- 1 — `.userDisplayReadOnly …` hide (10776).
- 3 — `.atrkV3ov__sectionGrid--skeleton > *` (12410-12412).
- 9 `[T]` — grid collapse 14185-14201, `.aest-tablet-dock-btn--profile { padding:0 }` 15010, viewer masonry `column-count:1` 15826.
- 3 — `[data-archetype="chat_community"]` panel columns (16306-16314, self-verse).
- 3 — self-verse `@media 900px` (16429-16435).
- 30 — phone band 18328-18411 (`.rora-verse-runtime.is-phone …`).

### 3.4 `position: fixed` (13) and `sticky` (9)

Fixed: `.verse-nav-loading-screen` 206 (also `verseNav.css:2`, duplicate); `.v-chat-groupModalRoot` 1340 (z 100050); `.v-overlay-root` 5228; `[T]` `.v-overlay-panel--aesthetic-tracker-tablet` 5514; `.v-dmThreads-modalRoot` 6037 (z 100050); `.vs-drawer-triggerOverlay` 7960; `[T]` `.v-postFocus-mediaOverlay` 14517, `.aest-tablet-drawer-left` 14661, `.aest-tablet-drawer-right` 14748 (dead), `.aest-tablet-backdrop` 14805, `.aest-tablet-feed-fab-shell` 14828, `.aest-tablet-hideMenu` 14924, `.aest-tablet-tracker-rail` 15040. Plus Main's `.main-bottom-dock` (`main/main.css:2924`) reused by the tablet dock.

Sticky: `.af-toolbar` 1492 (z 30), `.aprof__tabs` 3700, `.pc-header` 4521, `.v-postFocus-related` 6748 and `[T]` 14221, `.vs-right-header` 8159, `.vs-profEdit-previewWrap` 8424, `.aprofX2__editBoardPane .boardCreate__topbar` 9427.

### 3.5 z-index ladder (61 declarations; distinct tiers)

`100050` chat/dm local modals (1342, 6039) › `99999` `.v-overlay-root` (5230) **= `[T]` postFocus media overlay 14519, drawer-left 14667, drawer-right 14754** › `99998` `[T]` backdrop 14813 › `99997` `[T]` hideMenu 14925 › `999`/`100` `.v-nav-searchDrop` (2767 **then 2939 — the later 100 wins**) › `420` `[T]` comments sheet 14389 › `330/328/320/279` `[T]` tracker rail / tracker backdrop / dock / feed FAB › `210` `.v-navbar` 2762 › `200` `.region-topbar` 2751, loading screen 208 › `50` discovery suggest 885 › `40` chat/dm menus › `30` `.af-toolbar`, `.vop-overlayFrame` › `24` save dropdown 7044 › `13/12/11` settings drawer › `5` `.pc-header`, `.vs-right-header`, `.fc-sensitive-overlay` › `4…0` badges/overlays. Also `verseNav.css:4` `.verse-nav-loading-screen { z-index: 2147483000 }` competing with `verse.css:208` (`200`).

### 3.6 Nested scroll containers per surface (overflow auto/scroll)

- Page: `.verse-surface { overflow: hidden; overflow-y: auto }` 13 → `.layout-grid { height: 100dvh; overflow: hidden }` 284-290 → `.region-left/right` and `.layout-panel .region-*` `overflow: auto` 298 (`.layout-grid .region-center` is **not** in that list; blocks scroll themselves).
- Feed route: left `.aest-disc__list` 740 + `.aest-disc__history` 1018 (two scrollers inside one 320 px column); center `.feed-scroll` 1462 under sticky `.af-toolbar`; right `.v-lobby-list` 5528 (`max-height: 60vh`) inside a `region-right` that also scrolls.
- Explore center: `.af-explore { overflow: scroll; height: fit-content }` 1587 **+** `.af-carousel` 1627 **+** `.af-postCarousel` 7557 (x).
- PostFocus center: `.v-postFocus-scroll` 6392 → `.v-postFocus-panelScroll` 6432, `.v-postFocus-relatedViewport` 6781 (sticky rail with its own scroll — asserted by a test), `.v-postComments-list` 7191, `.v-postSaves-list` 7403, `.v-postFocus-saveList` 7076, `.v-carouselViewport` 6475 (x). Four nested vertical scrollers.
- Profile (right column): `.aprof__scroll` 3350 + `.aprof__carousel` 3574 (x) inside `region-right` (auto).
- Chat columns: `.v-chat-list` 1144, `.v-chat-groupModalList` 1399; `.v-dmThreads-list` 5635 (`max-height: 100vh; height: 100%`), `.v-dmThreads-modalCard` 6066; `.v-roomMembers-list` 6290.
- Navbar: `.v-nav-searchDrop` 3039 (`max-height: min(560px, 100dvh-120px)`), `.v-nav-vertList` 3115.
- Settings: `.vs-nav` 7853, `.vs-content` 8201, `.vs-profEdit-form` 8306 (`max-height: calc(100dvh - 290px)`), plus 8787/8871 responsive.
- Overlays: aprofX2 `__leftScroll/__rightScroll` 9164-9174, `__carousel` 9357 (x), `__editBoardPane` 9416, `__connectionsList` 9770, `__boardGrid` 10023, `__commentsList` 10426; `.boardCreate__scroll` 10858; tracker `.atrkOverlay__body` 11454 + `__tabs` 11599 (x) + `.atrkV3ov__laneScroller` 12972 (x) + `__mediaTrack` 13501 (x); `.pc-body` 4604 + `.pc-thumbs` 4812 (x); `.activity-list` 7632; `.v-seedAssetFocus-scroll` 1948; `.aest-reg__list` 4306.
- `[T]`: `.v-postFocus-scroll` 14212, `.v-postFocus-tabletBreakdownScroll` 14279, media overlay viewport 14563 (x), drawer `.aest-disc` 14694, drawer-right 14765, `.aest-boardShelf__list/.aest-boardDetail__body` 15520, `.aest-tablet-viewer__body` 15780, `viewProfile-body` 15876, `viewBoard-body` 15882, tracker tablet sections 14030-14154.

### 3.7 Hover-only affordances

Hover rules that change `opacity | visibility | display | transform | pointer-events` with **no** `:focus`/`:focus-visible`/`:focus-within` twin (36). The ones that hide or dim a control until hover: `.v-lobby-roomRow:hover .v-lobby-roomRemove` 5584 (base `opacity:0` 5568; `@media (hover:none)` fallback 5593; the markup no longer exists), `.aprofX2__commentReplyTrigger:hover {opacity:1}` 10537, `.aprofX2__commentActions button:hover:not(:disabled)` 10560, `.aprofX2__commentEdit button:hover:not(:disabled)` 10594, `.aprofX2__commentCancelReply:hover` 10625, `.v-nav-titleBtn:hover { opacity:.92 }` 2835. The remaining 30 are `translateY(-1px)`/scale lifts (feed card 1821/16545, `.gr-pin` 2423, `.aprof__emptyCta` 4204, `.pc-*` 4841-5089, `.v-lobby-roomMain` 5558, `.v-dmThread` 5653, `.action` 6635, `.activity-btn` 7622, `.aprof__hover` 9479, `.aprofX2__*` 10767, tracker 11941-13528, `[T]` `.aest-boardShelf__card:hover` 15556) — none is gated by `@media (hover: hover)`, so coarse-pointer tablets (1100–1399 px) keep the last-tapped card lifted.

Focus styling exists only at: 138-140 (tracker), 2065 (seed asset), 3156-3158 (navbar), 6836 (related card), 7657/7667 (activity), 9310/9797 (aprofX2), 14355 (`[T]` tablet action), 15084 (`[T]` rail buttons). Everything else relies on the global `index.css:131 button:focus-visible { outline: 4px auto -webkit-focus-ring-color }`; non-`<button>` clickables (`.feed-card`, `.aprof__media`, `.aest-boardShelf__card` is a button, `.aprofX2__compactTile`) get none.

### 3.8 Fixed pixel sizes that matter at 768–1099 px or 1920 px (≥ 240 px subset of 153)

Desktop: `.v-nav-searchWrap { width: 300px; max-width: 600px }` 2915-2916 and unified-search column `minmax(420px, 760px)` 3009; `.af-heroCard { min-width: 320px }` 1632; `.af-trendingCard { min-width: 260px; height: 340px }` 7563-7564; `.v-chat-attachmentImage { max-height: 420px }` 1233; `.v-seedAssetFocus-* { min-height: 320px }` 1994-2001; `.vs-profEdit-previewWrap { max-width: 620px }` 8428; `.vs-input/.vs-select { min-width: 240px }` 8624; `.aprofX2__empty { min-height: 260px }` 10679; tracker `.atrkV3ov__mediaCard { min-height: 250px }` 13510-13537, `.atrkV3ov__lockedSection { min-height: 260px }` 13700; `.v-postFocus-grid` 2-col `320px minmax(0,1fr)` at ≤ 1350 (7515); `.feed-block.display-stack .feed-card { max-width: 640px }` 15900; `.feed-list { columns: 280px }` 1470 (3 cols forced ≥ 1100, 1474).
Tablet `[T]`: tracker rail `width: 336px` 15043, widget `320px` 15159, mini card `min-height: 356px` 15167, drawer `min(360px, 100vw-80px)` 14665, drawer-right `min(380px, …)` 14752, `min-height: 400px` lane 14015, `252px` creators rail 14142-14144, `.aest-boardDetail__grid { columns: 2 240px }` 15678, viewer header spacer `min-width: 102px` 15739, dock `min(536px, 100vw-40px)` 14952.
1920 px: no `min-width ≥ 1400` rule exists; content stretches to `maxWidth 100%` (payload) — the feed masonry caps at 3 columns (1474), explore grid at 4 (1660), so ultra-wide screens get wide gutters inside `leftWidth 320 / rightWidth 360` fixed columns; `.verse-surface { width: 100vw }` (6) ignores the scrollbar.

### 3.9 Viewport-unit and magic-number sizing (42 `vh/dvh`)

`.verse-surface { height: 100dvh }` 7; `.layout-grid { max-height: 100vh }` 267 **and** `height/max-height: 100dvh` 284-285 (two units for the same box); `.v-nav-searchDrop max-height: min(560px, 100dvh-120px)` 3038; `.pc-preview.is-compact 46vh` 4781; `.v-lobby-list max-height: 60vh` 5528; `.v-dmThreads-list max-height: 100vh` 5635; `.vs-profEdit-form max-height: calc(100dvh - 290px)` 8304; `.aprofX2__left max-height: 44vh` 10788; desktop viewer `clamp(320px, 54vh, 620px)` 10191-10192. `[T]`: comments sheet `min(60dvh, 700px)` 14412-14413; media overlay `calc(100vh - 80px)` 14537, `min(78vh, 999px)` 14587; drawers `min(93vh, 1080px)` 14666/14753; backdrop `100dvh` 14808; **`calc(100vh - 170px)` ×6** (15297, 15380, 15402, 15414, 15419, 15834), `calc(100vh - 190px)` ×2 (15390-15391), `calc(100vh - 230px)` 15750 — all assume a fixed navbar + dock height; `padding-bottom: 108px` 15298/15376 assumes the dock height.

### 3.10 Colours and type vs the phone palette

Phone palette: bg `#020203`, panel `rgba(6,6,8,.94)`, glass `rgba(5,5,7,.88)`, surfaces `rgba(255,255,255,.024/.042/.066)`, border `rgba(255,255,255,.105/.065)`, ink `rgba(245,242,236,.96)`, ink-mute `rgba(228,224,216,.62)`, accent `#d96f68`, gold `#d6b56a`, bone `#efe6d8`, display "Playwrite IS"/Cormorant, body Inter.

Desktop/tablet reality (`verse.css`):
- Background: `.verse-surface { --bg: #0b0b0d }` 2 (not `#020203`; `020203` has 0 uses); overlay panel `rgb(10,10,10)` 5278; navbar dropdown `rgba(10,10,10,.92)` 2940 / `rgba(12,12,12,.88)` 3175; tablet drawers `rgba(0,0,0,.82)` 14672/14759; hide menu `rgba(8,8,10,.88)` 14931; comments sheet `rgba(8,8,11,.98)` 14415; tracker card `#12151a` (8 uses) and `#3d4757`; command panel `#08090b`/`#000`.
- Surfaces/borders: pure-white alphas dominate — `rgba(255,255,255,0.10)` ×129, `.08` ×101, `.12` ×96, `.06` ×63, `.18` ×62, `.04` ×50, `.03` ×47, `.14` ×46, `.16` ×37, `.22` ×31 (none of the phone's `.024/.042/.066/.105/.065` steps appear).
- Ink: `rgba(255,255,255,0.92)` ×53, `.94` ×22, `.9` ×17, `.82` ×17; muted `.72` ×20, `.65` ×18 — the phone's warm `rgba(245,242,236,…)` / `rgba(228,224,216,…)` are absent. `#fff` ×55, `#ffffff` ×19.
- Accent: `#d96f68` ×14 (tablet tracker rail 15079-15155; navbar focus ring `rgba(217,111,104,…)` 3159-3160) matches the phone accent. **Divergent accents:** `#9cb5d8` ×54 (tracker request/focus blue, 72-141 and throughout `atrk*`), `#ff4d5e` ×2 (dm unread 5970/5994), `#ff3b3b`/`#ff3b6b` (nav dot 3065/7731), `#e2b3b8` settings accents 8968-8986, `#141414` chips 1510/7549, `#eee`/`#ddd` skeletons 7617-7629. Gold `#d6b56a` and bone `#efe6d8`: **0 uses**.
- Type: `"Playwrite IS", cursive` ×46 (display), misspelled `"PlayWrite IS"` ×3 (e.g. 15476) and `"Playwrite Is"` ×1 (case-insensitive so it still resolves); `"Delius Swash Caps", cursive` ×14 (section titles, comments sheet 14447, discovery 924, explore 1596) — not in the phone palette; **Cormorant 0, Inter 0**. No `font-family` is set on `.verse-surface`, so body text inherits `index.css:36` `"Sora", "Space Grotesk", system-ui` and buttons inherit `index.css:107` Sora. `verseNav.css:129` uses `"Edu AU VIC WA NT Pre"` for the loading name (same as Main's `--verse-font-aesthetics`).
- Light theme (`[data-theme="light"]` 8909-8933, `system` 8935-8960) only re-tokens `--bg/--panel/--text/--muted`, `.vs-root` and region borders; every hard-coded white alpha above ignores it.

### 3.11 UNSCOPED selectors (could reach Main or other verses)

`verse.css` is imported from `layout.jsx:2` and `aestheticTrackerCard.jsx:8`, so it is global for the whole SPA. Bare or generic top-level selectors (strict scan):

| line | selector | reach |
|---|---|---|
| **375** | `button { width: fit-content; }` | **every `<button>` in the app** (Main, all verses, phone). Documented trap (`af-exploreTile` comment 1666-1673). A backend contract pins its exact text (section 6). |
| 305 | `.no-border` | generic |
| 398, 417-430 | `.aesthetic-card`, `.aesthetic-label`, `.aesthetic-discovery`, `.density-compact/.density-spacious .aesthetic-card` | generic names, no JSX uses them |
| 457-466 | `.type-grid/.type-row .canvas-section-body` | generic prefix |
| 498 | `.car-card` | Car verse, not Aesthetic |
| 1752 | `.feedBlock-empty` | fine (feed-only) but unprefixed |
| 6136 | `.v-userOverlay-follow, .v-userOverlay-chat` | dead |
| 6447 | `.v-no-padding` | generic utility used by postFocus |
| 6635 | `.action:hover` | **generic** — any element with class `action` |
| 7724 | `.nav-dot` | generic (navbar uses `.v-nav-dot`) |
| **7736** | `.is-danger { background; border-color }` | **generic state class**; matches phone (11 uses, all currently overridden), Main and channel-hub `is-danger` buttons |
| 10328 | `.viewetStatsStyle` | typo'd one-off |
| 10775 | `.userDisplayReadOnly …` | unprefixed root |
| 18310 | `.rora-verse-runtime { display: contents }` | all verse runtimes incl. phone |
| 18314-18413 | `.rora-verse-runtime.is-phone …` | phone-reaching by design (section 4) |

Additionally the whole Aesthetic block vocabulary (`.v-chat*`, `.v-dm*`, `.v-lobby*`, `.v-post*`, `.aprof*`, `.atrk*`, `.pc-*`, `.activity-*`, `.boardCreate*`, `.af-*`, `.v-nav*`) is scoped only by prefix, not by `.verse-surface`; `.v-chat`, `.v-dmThreads`, `.v-nav*`, `.activity-*` are also rendered by self-verse recipes, so Aesthetic restyles leak into every Verse that uses those blocks. Only `.block-aestheticFeed`, `.block-aestheticDiscovery`, `.block-postFocus`, `.block-settings` rules are `.verse-surface`-qualified.

### 3.12 Dead CSS (Aesthetic-prefixed classes with no JSX/JS reference; 163 found, families)

`aprofX__*` (24 classes, 3972-4133 — the pre-X2 expanded profile), `atrkOverlay__*` v1/v2 (≈45, 11342-11917: `__insights`, `__timeline`, `__grid`, `__repImages`, `__chips`, `__list`, `__post*`, `__user*`, `__time*`), `atrk-metrics[-v2]`, `atrk-metric*`, `atrk-discoverSlot`, `atrkV3ov__insightControls/__insightGrid/__lock*/__locked*/__relationship*/__topChips/__sourceNote/__boardList`, `v-userOverlay-*` (10, ~6136), `v-lobby-roomRemove` (5568-5595), `v-chat-announcementBar/-avatar/-deleteConfirm/-empty/-ownActions/-replyAction`, `v-postFocus-action/-authorRight/-like/-media/-mediaItem/-pill/-quickActions/-saveFeedback/-sub`, `v-postComments-replyUser/-subhint`, `v-postSaves-chip(s)/-subhint`, `pc-grid/-footer*/-loading/-surface/-body-scroll`, `vs-left*/-savebar*/-back/-title/-subtitle/-drawer-trigger(Icon|Label)`, `aest-tablet-placeholder*`, `aest-tablet-board__*` (the board header/body/status/title classes are not rendered), `aest-tablet-drawer-right` (14747-14775), `aest-tablet-fab` (14173, 14866-14883), `aest-reg__actions/-btn`, `af-exploreContent/-exploreSectionTitle/-hint`, `fc-aesthetic`, `v-block-h/-title/-actions` (BlockShell renders no header), `v-overlay-ch-account`, `v-overlay-panel--verse-owner`. Dead blocks (registered, never opened or not in payload): `seedAssetFocus` (1893-2139), `grungeBoard`, `outfitRegistry`, `aestheticGuidance`, `aestheticProfileCanvas`, `posts`; `.v-messaging` has no CSS at all.

### 3.13 Duplicated / competing selectors

- `.verse-surface .layout-grid` declared at 262-269, 282-291, 362-365 (height `100vh` vs `100dvh`); `.verse-surface .region-center` border at 298 and 368.
- `.v-navbar` 2762-2765 / 2770-2781 / 3150-3153; `.v-nav-searchDrop` 2767 (z 999) / 2932-2944 (z 100 — wins) / 3173-3178 (new border/background).
- `.verse-nav-loading-screen` + spinner + `@keyframes verse-nav-loading-spin` defined in both `verse.css:205-260` and `verseNav.css:1-166` (different z-index, colours).
- Feed masonry columns: 1467-1477 (`columns: 280px`, 3 at ≥ 1100) vs `[T]` 14205 (2) vs `[T]` 15825 (1 `!important`).
- `.aest-disc__*` written twice as desktop+tablet selector pairs (649-1067) and again inside the tablet block (14691-14744).
- Tracker overlay styled three times: v1/v2 11342-11917 (dead), V3 12234-13911, tablet 13974-14167.
- `.v-postFocus-related` sticky at 6748 and `[T]` 14221; `.v-postFocus-grid` 7513-7527 responsive vs tablet flex grid 14229-14270.
- `body.is-aesthetic-tablet-ui` rules outside the tablet media block (650, 737-836, 921-1001, 3896, 5513, 7944, 9661, 10173) vs inside it (14176+): two gating models for the same mode.
- Tablet query text duplicated in `verseNav.jsx:94-97` + `tabletMedia.js:15-17` and `verse.css:14176`.

---

## 4. SHARED-PRIMITIVE RISK LIST (phone ↔ desktop/tablet)

### 4.1 JS modules imported by both paths (change = both form factors change)

| module | phone importers | desktop/tablet importers | notes |
|---|---|---|---|
| `main/mobile/useBodyScrollLock.js` | `AestheticBottomSheet.jsx:3` | `verseNav.jsx:34` (rail), `Verse.jsx:31` (overlay), `chatBlock.jsx:12`, `dmThreadBlock.jsx:9` | one module-level lock counter writing inline `overflow`/`touch-action` on `html`/`body` |
| `components/threadActions/MessageRow.jsx` | `AestheticPhoneMessages.jsx:59` | `chatBlock.jsx:5` | pulls `threadActions.css` (unscoped `.rora-msg-*`, 18-317) — phone has zero overrides, so styling is identical on both |
| `components/media/ProtectedVideo.jsx` | Feed:1, Composer:2, Profile:1, PostFocus:1 | `feedBlock.jsx:1`, `postFocusBlock.jsx:1`, `AestheticProfileExpandedBlock.jsx:1`, `aestheticProfileSharedView.jsx:1`, `postCuration.jsx:1`, `verseWatchBlock.jsx:1` | `.rora-media-state` styled globally in `mobile/mobileExperience.css:146-168` |
| `platform/NativeFileInput.jsx` | Composer:3, Boards:1, Settings:1, Messages:1 | `chatBlock.jsx:1`, `settingsBlock.jsx:1`, `boardCreation.jsx:1`, `postCuration.jsx:1`, commandPanel* | portals `.rora-device-*` to body (`mobileExperience.css:337-442, 513-517`); transitively `platform/useDismissLayer.js`, `backStack.js`, `main/mobile/useModalFocus.js` |
| `platform/useDismissLayer.js` | transitive (NativeFileInput:8) | `Verse.jsx:1` (`:513`) | shared back-stack |
| `verses/aestheticTrackerTag.js` | `AestheticPhoneProfile.jsx:31` | `grunge/AestheticProfile.jsx:6` | — |
| `verses/aestheticTrackerSignal.js` | `AestheticPhoneProfile.jsx:30` | `verseNav.jsx:41`, `aestheticTrackerCard.jsx:7` | shared localStorage "seen" key |
| `verses/trackerStore.js` | `AestheticPhoneTracker.jsx:2` | `aestheticTrackerCard.jsx:2`, `aestheticTrackerOverlay.jsx:2` | module-level maps |
| `verses/aestheticAccentChoices.js` | `AestheticPhoneSettings.jsx:3` | `settingsBlock.jsx:3` | contract-tested (section 6) |
| `main/contracts/editOutcome.js` | `AestheticPhoneComposer.jsx:54` | `postCuration.jsx:14`, `collectionAtlasBlock.jsx:33`, `discoveryLoopBlock.jsx:35` | contract-tested |
| `main/contracts/contentPacket.js` | Feed, PostFocus, `aestheticPhoneUtils.js` | `feedBlock.jsx:20`, `postFocusBlock.jsx:21`, `AestheticProfileExpandedBlock.jsx:9`, `aestheticProfileSharedView.jsx:6` | pure getters |
| `verseContext.js`, `axios.jsx`, `main/utils/verseAvailability.js` | 10-12 phone files each | verseNav/Verse/blockShell + ~60 blocks | context shape, interceptors |
| `lucide-react`, `react-hot-toast`, `react-dom` (`createPortal`), `react-router` | phone | `chatBlock`, `dmThreadBlock`, `postFocusBlock`, `aestheticFeedBlock`, overlays, verseNav | — |
| `displayScale/displayScale.js` | **not** imported by phone | `verseNav.jsx:10`, `Verse.jsx:14`, `postFocusBlock.jsx:3` | its sibling `installDisplayScale.js:4` loads `displayScale.css` globally |
| `main/mobile/useMobileViewport`, `commands/*`, `verses/configCore/*` | **phone-only / not imported** | verseNav | `useMobileViewport` gates `isAestheticPhone` (`verseNav.jsx:613-622`) |

Cross-imports: no phone file imports `blocks/**`; the only desktop file importing the phone path is `verseNav.jsx:40` (shell) and `:89` (phone CSS). Non-import coupling: the shared `handleIntent` reducer with 21 `if (isAestheticPhone)` branches (`verseNav.jsx:2053 … 5703`), `ShareSheetModal` (`:6110`) and `ChannelHubProfileHost` (`:5999`) mounted on all form factors, and the phone's portal root query `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]` (`AestheticBottomSheet.jsx:204-207`, `AestheticPhoneProfile.jsx:34-35`).

### 4.2 Global CSS files in the Verse runtime path (all eager from `main.jsx`) and whether they reach phone DOM

| file | imported at | phone-reaching selectors |
|---|---|---|
| `index.css` | `main.jsx:5` | `a` 53/58, `h1` 85, `button` 99, `button:focus-visible` 131, `button:focus:not(:focus-visible)` 135; `html:has(.rora-verse-runtime.is-phone)`, `body:has(…)`, `#root:has(…)` 76-78 (`overflow:hidden; height:100%`) |
| `mobile/mobileExperience.css` | `main.jsx:6` | `.rora-sr-only` 13 (intended), `.rora-media-state*` 146-168, `.rora-device-*` 337-442/513-517 |
| `displayScale/displayScale.css` | `installDisplayScale.js:4` | none |
| `theme/theme.css`, `theme/lightRefinements.css` | `installTheme.js:4-5` | none (`lightRefinements.css:116-120` is `.main-shell-root.is-phone`) |
| `components/threadActions/threadActions.css` | `ThreadMessageActions.jsx:18` | all `.rora-msg-actions*`, `.rora-msg-swipe*` 18-317 (phone MessageRow) |
| `App.css` | `App.jsx:2`, `MainComponents/CardContain.jsx:1` | `*` 10 (box-sizing), `p` 42 |
| `main/main.css` | `pages/ShareLandingPage.jsx:9` (+ Main) | `.rora-verse-runtime.is-phone .main-share-sheet-overlay/-card/-head` 31611-31643 (inside `@media 599.98px` 30063), 37093 (reduced motion) — the verseNav-mounted ShareSheetModal; the tablet dock base `.main-bottom-dock*` 2924-3031 (not phone) |
| **`verse.css`** | `layout.jsx:2`, `aestheticTrackerCard.jsx:8` | `button` 375; `.is-danger` 7736 (phone uses it 11×, all overridden by more specific phone rules); `.verse-nav-loading-*` 205-260; `.rora-verse-runtime { display: contents }` 18310; `@media (max-width: 599.98px)` 18314-18413: `.rora-verse-runtime.is-phone` 18315 sets `--verse-safe-*` and **`--mobile-keyboard-inset: 0px`** (read by `AestheticPhoneShell.jsx:300`, `AestheticPhonePostFocus.jsx:516`), `.rora-verse-runtime.is-phone .verse-nav-loading-screen` 18323, **`.rora-verse-runtime.is-phone :where(input…, textarea, select, [contenteditable]) { font-size: 16px !important }` 18327** (overrides phone `verse-aesthetic-phone.css:2780/2789` `0.8rem`), overlay rules 18339-18411 (inert on phone: no `.v-overlay-root` is mounted there). `[data-archetype=…]` 16305-16545 are `.verse-surface[data-archetype="chat_community|…"]` — never phone. |
| `verse-channel-hub.css` | `Verse.jsx:34` | `@media 599.98px` 6271-6350: `.rora-verse-runtime.is-phone .verse-surface[data-region-policy]…` and `.v-drawer*` — require DOM the Aesthetic phone never renders (inert) |
| `verseNav.css` | `verseNav.jsx:90` | `.verse-nav-loading-*`, `.verse-nav-entry-*` 1-169 render inside the phone root during entry (`verseNav.jsx:5905-5942`) |
| `verses/aestheticPhone/verse-aesthetic-phone.css` | `verseNav.jsx:89` | phone-owned; 1081/1083 selectors prefixed `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`; the one exception `L2438 .rora-verse-runtime[data-av-sheet-open] .av-phone-content` still needs phone-only DOM → **no desktop leak**; keyframes `av-*` collide with nothing |
| `components/LoadingState.css`, `BackerBadge.css`, `verse-reader*.css`, `verse-showcase*.css`, `verse-collection-atlas.css`, `verse-discovery-loop.css`, `verse-hybrid-club.css`, `selfVerseCommandLauncher.css`, channel-hub runtime/switchboard CSS, `platform/appNotices.css` | various blocks | none for the phone patterns (`av-`, `.is-aesthetic-phone`, `data-verse-phone`: **0 hits in any global CSS**) |

Selectors matching phone class tokens (`av-phone-*`, `av-sheet*`, `av-pf-*`, `av-board-*`, `av-chip-*`) in `verse.css`/`verseNav.css`/`main.css`/`theme.css`/`index.css`: **none** (only a comment at `index.css:72`). Phone `data-role`/`data-*` attributes: no global selector targets them.

---

## 5. DEFECT LEDGER

T = target-only (fixable in desktop/tablet UI/CSS). S = shared logic/global (must not be fixed here; flag to owner). C = frozen by a contract (section 6).

| id | file:line | symptom | class |
|---|---|---|---|
| D-01 | `verse.css:375` | bare `button { width: fit-content }` collapses any button whose only child is percentage-width (explore tiles needed a patch, 1666-1673); leaks to Main and phone | **S/C** (`pipelineReconstructionPhase4.contract.mjs:276` pins its exact text) |
| D-02 | `verse.css:7736` | generic `.is-danger` restyles every `is-danger` element app-wide (phone relies on 11 overrides) | S |
| D-03 | `verseNav.jsx:6033-6043` + live payload | desktop `/profile`, `/profile/:id`, `/board` render "This section is unavailable." (no route object); profile exists only as a right-column override | S (payload + routing) |
| D-04 | live payload `messages` route + `messageBlock.jsx` | desktop `/messages` (reached via `OPEN_CHAT_ROOM` from `dmThreadBlock.jsx:317`, `OPEN_MESSAGES`, `OPEN_THREAD`, or by URL) renders the legacy inline-styled `MessagingBlock`; it emits `SEND_MESSAGE` which has no `handleIntent` case and logs with `console.error` (`:31`, `:62`) | S (payload) / C (intent switch frozen) |
| D-05 | `Verse.jsx:541-550`, `verseNav.jsx:2668-2674`, `:4506-4512` | profile-expanded / userDisplay overlays are `width: 60vw` while `.aprofX2__split` only stacks at `@media (max-width: 980px)` (`verse.css:10780`) — at 1100–1300 px the two-pane split lives in a 660–780 px panel | T |
| D-06 | `verse.css:1584-1594` | `.af-explore { overflow: scroll; height: fit-content }` — permanent scrollbars (Windows/Linux) and a second scroller inside the already-scrolling center | T |
| D-07 | `verse.css:1-16`, `284-290` | `.verse-surface { width: 100vw; height: 100dvh }` + `.layout-grid { height: 100dvh; overflow: hidden }` — 100vw includes the scrollbar gutter (horizontal overflow when the document scrolls); the three regions each scroll independently with no shared page scroll | T |
| D-08 | `verse.css:2767` vs `2939` | `.v-nav-searchDrop` z-index 999 then 100 (later wins); the "appearing behind feed" fix comment at 2748 is defeated; relies on `.region-topbar` z 200 instead | T |
| D-09 | `verse.css:2915-2916`, `3007-3011` | navbar search `width: 300px` / unified grid `minmax(420px, 760px)` center column — at 1100 px with a long title and 4 right icons the center column cannot shrink below 420 px | T |
| D-10 | `verseNav.jsx:5278-5290`, `Verse.jsx:311-369` | activity popover is a fixed 670×430 px box with `nudgeY 60`; no viewport-relative sizing; `backdrop: none` leaves no visual scrim | T |
| D-11 | `grunge/aestheticFeedBlock.jsx:313-333`, `verse.css:14923-14948` | tablet long-press hide menu has no backdrop, no Escape and no outside-tap dismissal (backdrop renders only for the discovery drawer, `:275-280`) — it stays until another UI event fires `rora:aesthetic-tablet-close-ui` | T |
| D-12 | `grunge/aestheticFeedBlock.jsx:299-311` | tablet discovery drawer: no `role="dialog"`, no focus trap, no Escape; closes only via backdrop/close button | T |
| D-13 | `verse.css:14846-14864`, `15089-15115`, `15158-15163` | FAB, tracker puck and tracker widget run an infinite `aest-tablet-fab-drift` transform animation (`will-change: transform`); the puck is also the drag handle — moving target, and the project memory records `animation: infinite` making controls unclickable | T |
| D-14 | `verse.css:5230` vs `14519/14667/14754/14813/14925` | tablet media overlay, drawers, backdrop and hide menu use z 99997–99999, equal to `.v-overlay-root` (99999); ordering falls back to DOM order (portals to body win); chat/dm local modals sit above everything at 100050 (1342, 6039) | T |
| D-15 | `verse.css:15297, 15380, 15390-15391, 15402, 15414, 15419, 15750, 15834` | `calc(100vh - 170|190|230px)` section heights and `padding-bottom: 108px` encode the navbar+dock height; a wrapped navbar (600–760 px) or a hidden dock leaves gaps/overflow | T |
| D-16 | `verse.css:15386-15392`, `15374-15377` | tablet messages section: fixed `height: calc(100vh - 190px)` plus `padding: 6px 0 108px` — the chat composer can sit under the dock until `is-detailOpen` removes the padding | T (verify in capture) |
| D-17 | `verse.css` (36 hover lifts, 3.7) | `translateY(-1px)`/`scale` hover effects are not gated by `@media (hover: hover)`; coarse-pointer tablets at 1100–1399 px keep cards lifted after tap (e.g. `[T]` `.aest-boardShelf__card:hover` 15556) | T |
| D-18 | `verse.css:10537, 10560, 10594, 10625`, `2835` | comment controls in the expanded profile are dimmed until hover with no focus/`:focus-visible` twin | T |
| D-19 | `verse.css` (14 focus rules only, 3.7) | no block-level focus ring on `.aest-disc__card`, `.af-chip-x`, `.af-btn`, `.aprof__tab`, `.aprof__iconBtn`, dock buttons, `.aest-tablet-feed-fab`, `.aest-tablet-drawer-close`, `.aest-boardDetail__item`, `.v-lobby-roomMain`, `.v-dmThread`; `<button>`s fall back to `index.css:131`'s UA ring, non-buttons get none | T |
| D-20 | `grunge/AestheticProfile.jsx:1012`, `AestheticProfileExpandedBlock.jsx:3289`, `aestheticProfileSharedView.jsx:1373`, `aestheticFeedBlock.jsx:206`, `postFocusBlock.jsx:2615` | icon-only buttons with no `aria-label`/`title` (heuristic scan; `af-chip-x` "Exploring" chip, comment cancel-reply ×3, `aprof__tweet`) — verify each before fixing | T (shared view file also feeds tablet viewer) |
| D-21 | `verse.css:1070-1458`, `5523-6139`, `7617-7754` + self-verse recipes | `.v-chat*`, `.v-dm*`, `.v-lobby*`, `.activity-*`, `.v-nav*` are prefix-scoped only; the same blocks render in self-verses, so any Aesthetic restyle of them leaks across Verses | S (shared blocks) — scope new rules under `.verse-surface[data-block-mode="predefined"]` or the tablet body class |
| D-22 | `verse.css:3972-4133`, `11342-11917`, `~6136`, `5568-5595`, `14747-14775`, `14866-14883`, `1893-2139` + 3.12 list | ≈163 dead classes / 6 dead blocks (`aprofX__*`, tracker v1/v2, `v-userOverlay-*`, `v-lobby-roomRemove`, `aest-tablet-drawer-right`, `aest-tablet-fab`, `seedAssetFocus`, `grungeBoard`, `outfitRegistry`, `aestheticGuidance`, `aestheticProfileCanvas`, `posts`) | T (CSS) / S (block registry + `seedAssetFocus` case in the frozen switch) |
| D-23 | `verse.css:262-291/362`, `2762-2781/3150`, `205-260` vs `verseNav.css:1-166`, `649-1067` vs `14691-14744`, `1467-1477/14205/15825` | duplicated and competing declarations (3.13); the loading screen is defined in two files with z 200 vs 2147483000 | T |
| D-24 | `layout.jsx:95`, `verse.css:272-279/309-316` | `ChatLayout` sets `--chatH` (95vh) that no CSS reads; `.layout-chat` is sized by `height: 100%` | T (dead prop) |
| D-25 | `verse.css:8903-8960` | `data-theme="light"` / `system` only re-tokens settings and region borders; all block colours are hard-coded white alphas, so light theme is partial | T |
| D-26 | `verse.css:1470, 1474, 1660, 7563-7564, 15900` + payload `leftWidth 320 / rightWidth 360` | at 1920 px the center column is ~1200 px with feed capped at 3 masonry columns and explore at 4 fixed-ratio tiles; trending cards are fixed 260×340 px; no ≥ 1400 px rules exist | T |
| D-27 | `verse.css:7513-7524` | `.v-postFocus-grid` at ≤ 1350 px moves the related rail below the post (center spans both columns), so 1100–1350 px desktops get a very tall single scroll | T |
| D-28 | `verse.css:5635`, `5528` | `.v-dmThreads-list { max-height: 100vh; height: 100% }` and `.v-lobby-list { max-height: 60vh }` size lists against the viewport, not their column | T |
| D-29 | `verseNav.jsx:195-248`, `main/main.css:2924-3031` | tablet dock reuses Main's `.main-bottom-dock/.main-dock-btn.is-verse` (`!important` sizes, `transform: scale(1.08)`, hover lift) — Main dock changes restyle the Aesthetic tablet dock | S (Main) |
| D-30 | `verse.css:14176` vs `verseNav.jsx:94-97` / `tabletMedia.js:15-17` | the tablet media query is hand-copied in three places | T (CSS side) / S (JS side) |
| D-31 | `Verse.jsx:541-550` | overlay panel default `560px × 90vh` with `overflow: hidden` (`verse.css:5270-5281`); every Aesthetic overlay passes explicit sizes, but a `fit-content` height is only safe because `.v-overlay-root` is a grid with 24 px padding (5228-5236) — no max-height guard for tall `fit-content` sheets | T |
| D-32 | `verse.css:1340-1366`, `6037-6066` | chat group modal and dm modals are block-local fixed layers (portals, z 100050) outside the Verse overlay system — no `inert` on the surface, separate Escape handling (`chatBlock.jsx:1472`, `dmThreadBlock.jsx:431`) | S (chatBlock/dmThreadBlock are shared with self-verses; `useBodyScrollLock` is shared with phone) |
| D-33 | `verse.css:15476`, `aest-boardShelf__title` | `"PlayWrite IS"` / `"Playwrite Is"` spellings (3+1) vs `"Playwrite IS"` (46) | T |
| D-34 | `verse.css:72-141`, `atrk*` | tracker uses a `#9cb5d8` blue accent (54 uses) that matches neither the phone accent `#d96f68` nor the tablet rail accent | T |
| D-35 | `verse.css:18327` | `.rora-verse-runtime.is-phone` input `font-size: 16px !important` lives in `verse.css` and overrides phone CSS (`verse-aesthetic-phone.css:2780/2789`) | S (phone-reaching; do not touch here) |

---

## 6. EXISTING TESTS touching desktop/tablet Aesthetic

### 6.1 Playwright visual specs (`rora-frontend/tests/visual`, `playwright.config.ts`: Chromium, baseURL `http://127.0.0.1:4173`, `maxDiffPixelRatio 0.02`; viewports are per spec)

**`aesthetic-settings-layout.spec.ts`** — desktop 1905×863 (`:14`), tablet 820×1180 no-touch (`:338`), phone 390×844 tail (`:438`, excluded). URLs `/verse/aesthetics/settings` and `/feed`. Mocks at `:16-83` (own settings/feed payload), `:84` discovery, `:97` settings declaration. Asserts: `[data-testid='verse-settings']` visible `:161`; `.v-navbar-vertical.is-settings-navigation .v-nav-vertHeader` `:168`; `.v-nav-vertTitle/.v-nav-vertSubtitle` `textAlign === "center"` and centred within 1 px `:172-189`; `.vs-field` count 5 `:191`; children `.vs-field-label, .vs-field-desc, .vs-select, .vs-input, input[type='checkbox']` inside rows `:216`; every `.vs-field` `display:flex`, min height ≥ 72, no row/`.vs-group` overlap `:262-266`; `.vs-group-description` count 3 `:267`; button "Profile" → `.vs-profEdit`, `.vs-profEdit-form`, `.vs-profEdit-previewWrap` visible `:274-278`, heights > 300/450, no overlap, `scrollY === 0`, no document overflow `:280-308`; feed: placeholder `"search @users or aesthetics"` width ≥ 700, `borderTopLeftRadius ≥ 20`, `::placeholder` centred `:316-329`; `.aest-disc__card` "Dark Academia"/"Gilded Grunge" `.aest-disc__thumb img naturalWidth > 0` `:331-336`. Tablet: `[data-testid='verse-settings'].is-aesthetic-tablet-settings` `:340`; `.vs-drawer-triggerOverlay` `:341`; `{documentOverflowsX:false, escapedFields:0, groupOverlaps:0, rootEscapesViewport:false, rootStartsNearTop:true}` `:343-371`; drawer `.vs-drawer-shell.is-open` with 2 `.vs-nav-item`, left edge within 1 px `:373-381`; `.vs-profEdit` `{columnsOverlap:false, editorEscapesHorizontally:false, previewBelowForm:true}` `:387-409`; search width ≥ 280, `.v-nav-searchDrop` visible inside viewport on focus `:416-436`.

**`aesthetic-post-focus-related-scroll.spec.ts`** — desktop 1440×900 and tablet 900×1100 (`:18-21`) via `/src/blocks/features/grunge/__tests__/AestheticCarouselHarness.jsx` `mountAestheticPostFocusHarness` (tablet toggles `body.is-aesthetic-tablet-ui`). Asserts `.v-postFocus` `:15`; `.v-postFocus-scroll`, `.v-postFocus-related`, `.v-postFocus-relatedHead`, `.v-postFocus-relatedViewport` `:26-29`; related `position === "sticky"` `:32`; viewport `overflowY === "auto"` `:33`, images complete, `scrollHeight > clientHeight` `:34-37`; inner scroll leaves outer `scrollTop` and heading `top` unchanged `:39-51`.

**`joined-aesthetic-deep-link.spec.ts`** — 1440×900 `:59-81` (`/main/feed` → "Enter verse" → only `/verses/enter/501`, `.v-postFocus` visible, `.v-postFocus-text` contains "Aesthetic post reached from the joined feed", Back/Forward); `:94-104` `/verse/aesthetics?focusPostId=7201` with legacy history state → caption. Phone parts excluded.

**Phone specs with desktop/tablet guards** (`PHONE_ROOT_SELECTOR = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]'`): `aesthetic-phone-shell-phase1.spec.ts:238-271` (1440×900 and 900×1200: phone root count 0, `[data-role="phone-shell"]` 0, `.rora-verse-runtime` visible, `data-verse-phone !== "true"`); `aesthetic-phone-feed-explore-phase2.spec.ts:516-530`; `aesthetic-phone-post-focus-phase3.spec.ts:752-766` (`/feed/item?postId=7201`, `[data-role="phone-post-focus"]` 0); `aesthetic-phone-composer-phase4.spec.ts:204-241` (`gotoAestheticDesktop` → `.rora-verse-runtime:not(.is-phone) .verse-surface`; `mountDesktopEditComposer` pushes `overlayOverride {type:"postCuration", shell {width:"860px", maxWidth:"96vw", maxHeight:"90vh"}…}`), `:659-673` (`[data-role="post-curation-edit-error"]` contains "edit temporarily unavailable", `.pc-body` 0 → Retry → `.pc-body`, `.pc-textarea`, ≥ 2 `/verses/aesthetic/posts/get`), `:675-701` (`.pc-actions` Cancel → `.v-overlay-root` 0; dirty → `.v-overlay-backdrop` pointerdown → `[data-role="post-curation-discard-confirm"]`, "Keep editing", "Discard"), `:710-725`; `aesthetic-phone-messages-phase5.spec.ts:758-773`; `aesthetic-phone-phase7-blueprint-parity.spec.ts:213-224`. Negative tablet-class checks on phone viewports: `.aest-tablet-bottom-dock` and `.aest-tablet-tracker-rail` count 0 (composer `:286-287`, messages `:372-373`, post-focus `:305-306`); `mobile-final-qa-phase7.spec.ts:70` (`.aest-tablet-bottom-dock` 0 on Channel Hub phone), `:114-122` (`.legal-gate-overlay` z > 1000 on `/verse/aesthetics/feed`).

**Other specs on `/verse/aesthetics/feed` at 1440×900:** `phase10b-evidence.spec.ts:551-571` (`.v-identity-title` "Aesthetics Verse", `[data-block-mode='predefined']` visible, "Manage verse" count 0); `owner-control-room.spec.ts:1099-1160` (self-verse `aesthetic_club` on the aesthetics slug; full-page **pixel snapshot** `owner-control-room.spec.ts-snapshots/owner-control-room-1440x900-linux.png` — breaks on any `verse.css` chrome change); `channel-hub.spec.ts:515-527` (`[data-region-policy="four_region_chat"]` 0); `appearance-theme.spec.ts:128-163` (probe `div.verse-surface`: `--rora-ink-a08` contains "255, 255, 255", `--rora-text-primary === "#f6f8fc"`, `colorScheme === "dark"`).

**Named in the brief but not Aesthetic-runtime tests:** `tablet-layout.spec.ts` (Main shell; only `.main-messages-left.is-tablet-collapsed[data-verse-key="aesthetics"]` `:294`; snapshots in `tablet-layout.spec.ts-snapshots`), `verse-settings-managers.spec.ts` (Main `/verse-settings`), `large-display-scaling.spec.ts` (Main root zoom; `:314-328` checks `/main/aesthetics/preview` 4K = 2× 1920), `large-display-capture.spec.ts` (Main pixels), `aesthetic-sheet-unify.spec.ts` (phone only), `messages-profile-return-history.spec.ts` (phone only).

**Untracked in-progress (parallel track):** `playwright.aesthetic.config.ts` (port 4190, Chromium/WebKit/Firefox, matches `aesthetic-(desktop|tablet|large-screen|phone-guard).*\.spec\.ts`), `aestheticLargeScreenMock.ts` (`DESKTOP_ROOT = ".rora-verse-runtime:not(.is-phone) .verse-surface"`, `TABLET_ROOT = "… .verse-surface.is-aesthetic-tablet"`), `aesthetic-large-screen-explore.spec.ts`, `aesthetic-large-screen-capture.spec.ts`, `aesthetic-phone-guard-capture.spec.ts` ("not a regression test").

### 6.2 Frontend unit/browser tests under `src`

- `blocks/features/grunge/__tests__/aestheticCarousel.browser.spec.mjs` (config `playwright.carousel.config.mjs`, port 4177; harness `AestheticCarouselHarness.jsx` mounts `postFocusBlock.jsx`): desktop 1440×900 `:109-135` (`.v-postFocus .v-carousel`, "Next media" ×2 → `.v-carouselCount` "3/3", `.v-carouselViewport` snap/`scrollLeft`, axe clean on `.v-carousel`, "Go to media 2" `aria-current="true"`); tablet 900×1200 `:137-171` (click viewport → dialog "Media viewer", "Close media viewer" focused, `body.style.overflow === "hidden"`, ArrowRight → `.v-postFocus-mediaOverlay-indicator` "2/3", siblings `inert`, Tab trap, axe on `.v-postFocus-mediaOverlay`, Escape restores focus and overflow).
- `blocks/features/grunge/__tests__/aestheticCarouselController.test.mjs` (`node:test`, pure logic `:10-62`).
- `blocks/features/overlays/__tests__/aestheticTracker.browser.spec.mjs` (config `playwright.tracker.config.mjs`, port 4178; harness mounts `aestheticTrackerOverlay.jsx` in `.tracker-test-dialog[role=dialog] > .v-overlay-panel` and the card variant "profile"): text "Warm Minimal + Soft Vintage", statuses "last saved snapshot"/"ready to learn"/"Refreshing tracker signals"; dialog name "Ada's aesthetic tracker"; tabs "Your Aesthetic", `/Evolution \/ Timeline, locked/` (disabled, `tabindex=-1`), "Meet Like-Minded People", "Stuff You Might Be Into"; roving focus Arrow/End/Home, `aria-selected`, `tabpanel aria-labelledby`; meters "Core trust", "Core and lately alignment" (`aria-valuenow` 72), "Lately trust"; "Expand", "Show insight 1/2"; `.atrkV3ov__heroAura` `animationDuration ≤ 0.00001` under reduced motion; axe; "Close aesthetic tracker" → `CLOSE_OVERLAY`.
- `main/contracts/editOutcome.test.mjs:120-166` (`npm run test:account-state`) reads `overlays/postCuration.jsx` and requires the exact submit/catch shape (`editResponseOutcome`, `setInReview`, `editErrorOutcome`, `setRefusedFingerprint`, no `closeImmediately|emitIntent|removeItem` in catch), `{inReview.create ? CREATE_IN_REVIEW : EDIT_IN_REVIEW}`, `<div className="pc-body" ref={bodyScrollRef} style={inReview ? { display: "none" } : undefined}>`, `localStorage.removeItem(draftKey)` inside `finishReview`.
- `main/contracts/accessibility.test.mjs:186-195`: `feedBlock.jsx` must match `if (innerControlTarget(event.target, event.currentTarget)) return; onClick();`; `chatBlock.jsx` must include `rowAttrs={{ title: "Open profile" }}`, the `avatarOpensProfile` role/tabIndex/aria-label literal and `<div className="v-chat-avatarWrap" {...avatarOpensProfile}>`.
- `blocks/features/channel-hub/contracts/__tests__/semanticState.contract.mjs:309-316` and `runtime/__tests__/switchboardRuntimeIsolation.contract.mjs:37-64` pin strings in `verseNav.jsx` and `Verse.jsx` (`selectChannelHubPresentation({` once; `<SwitchboardRuntime payload={payload}`, `<ChatHubLayout`, `<SelfVerseCommandLauncher />`; `recipeStateRequestRef.current += 1`, …).
- `scripts/verifyDarkUnchanged.mjs:43` (`test:theme-dark-parity`) diffs `verseNav.css` dark render against ref `63e1c32c`; `scripts/checkMainType.mjs:58-63` pins `--verse-font-aesthetics: "Edu AU VIC WA NT Pre"` in `main.css`.

### 6.3 Backend contracts that read Aesthetic desktop/tablet source (`backend-logic/tests`)

- **`commandPanelFreeze.contract.mjs` + `commandPanelFreeze/intentSurface.mjs`** (runs in `rora-frontend` **`prebuild`** via `npm --prefix ../backend-logic run test:command-panel-phase2`): parses the `switch (intent.type)` in `verseNav.jsx` (`intentSurface.mjs:20/86`), hashes each case body ignoring comments/whitespace (`:186-196`), and compares with `commandPanelFreeze/frozen/intent-surface.json` (caseCount 139, armCount 128, emittedIntentCount **81**, `emittedIntentsWithoutCase: []`): no case added/removed/regrouped (`:160-169`), per-arm `bodyHash/destinationShapes/sheets/hasOwnerGate/callsAxios/surfacesOutcome/returnsTypedResult` (`:182`), counts (`:199-203`). `extractEmittedIntents` (`:285-325`) counts `emitIntent({ type: "X"` / `intent: "X"` across all `src` (except `__tests__`/`__harness__`). **Any new intent name or any edit inside an Aesthetic case body fails the build.** The frozen arms include every Aesthetic desktop/tablet intent listed in 1.4-1.6.
- **`pipelineReconstructionPhase4.contract.mjs`**: `exploreBlock.jsx` must contain `const CONTENT_BEARING = new Set([SECTION_STATE.SUCCESS, SECTION_STATE.STALE_REFRESH]);`, `function deriveSectionState(`, the `setErr(…); setTasteRow([]); setTrending([]); setEmergent([]);` sequence, `const hero = useMemo(() => (Array.isArray(tasteRow) ? tasteRow.slice(0, 3) : [])`, `Not enough activity yet to show what's trending.`, `af-exploreNotice` (also required in **`verse.css`**, `:244`), the abort/ticket literals (`:250-261`), `>Trending<`; must not contain `unsplash`, `FALLBACK_SEEDS`, `Trending For You`, `weighted toward…`. **`verse.css` must match `/^button \{\n  width: fit-content;\n\}/m` (`:276`)** and the text between `.af-exploreTile{` and `.af-exploreTile img{` must contain `width:100%;` and the phrase `absolutely positioned` (`:278-282`).
- **`verseSettingsDeclaration.contract.mjs`** (`npm run test:settings`): `Verse.jsx` includes `data-theme={verseSettings?.ui?.theme`, `data-accent={verseSettings?.ui?.accent`, `verseSettings?.ui?.reduceMotion`, `verseSettings?.ui?.compactMode` (`:52-55`); `feedBlock.jsx` `verseSettings?.feed?.defaultLane|defaultSort|autoplay|showSensitive` (`:65-68`); `exploreBlock.jsx` `verseSettings?.discovery?.showEmergentStyles|showTasteRow` (`:69-70`); `aestheticDiscovery.jsx` `saveSearchHistory` (`:71`); `aestheticTrackerCard.jsx` `trackerSettings?.showWidget|autoRefresh|refreshIntervalSec|showPulse|showExplanations|showBadges` (`:74-79`); `settingsBlock.jsx` includes `ACCENT_CHOICES` and no `goth-black` literal (`:196-205`); **`verse.css` must contain `[data-accent="<v>"]` for every accent in `verses/aestheticAccentChoices.js`** (`:225-231`: script, blackletter, decoserif, didone, oldstyle, bookish, slab, stencil, mono, geometric, humanist, pink, goth-black, y2k-chrome, neon-green, pastel-lilac — currently `verse.css:8968-8990`, 16 rules).
- **`pipelineReconstructionPhase5Frontend.contract.mjs`**: `aestheticTrackerCard.jsx`, `aestheticTrackerOverlay.jsx` (and the phone tracker) must import/use `projectTrackerSnapshot` from `trackerStore.js`, match `/metrics\?\.(core|lately)\?\.displayed != null/`, contain `Backend-authored when available` (`:122-145`); `verses/aestheticTrackerTag.js` must have `const formed = Boolean(label) && projected.mayDisplayIdentity;` (`:101-110`).
- **`overviewActionIntegrity.contract.mjs:72-81`**: `aestheticProfileSharedView.jsx` must `axios.patch`/`axios.delete` the comment endpoints with `encodeURIComponent` and include `(edited)`; `aestheticTabletViewerBlock.jsx` and `AestheticProfileExpandedBlock.jsx` must include `viewerSubAccId={userSubAccount?.id}`; `verseNav.jsx` `:51-57` (`overviewIntent`, `SHARE_VERSE_INVITE`, `delete nextState.overviewIntent`).
- **`confidence.mjs:235-265`** (`npm test`): `AestheticProfile.jsx` and `AestheticProfileExpandedBlock.jsx` include `<UsernameWithBadge`.
- **`contentWarning.contract.mjs:115-118`**: `feedBlock.jsx` contains `showSensitive={verseSettings?.feed?.showSensitive ?? false}`, `showSensitive = false,`, `const isSensitiveBlurred = item.sensitive && !showSensitive`.
- **`realtimeMechanicalFrontend.contract.mjs`** (`npm run test:realtime`): `chatBlock.jsx` includes `subscribeToVerseChat`, `setInterval`, `loadMessages()`, `roomId: topicRoomId`, `channelId,`, matches `/kind === "room"[\s\S]*\(channelId \|\| topicRoomId\)/`; `chatroomMembersBlock.jsx` `axios.get("/verses/chat/active"`, `axios.post("/verses/chat/presence/heartbeat"`, `(channelId || roomId)`, `windowSec`; no `src` file may contain `@supabase/supabase-js`, `VITE_SUPABASE_`, `postgres_changes`, `getSupabaseClient`, `roraRealtimeClient.js` (`:88-101`).
- **`recipeContentCrud.contract.mjs:37, 85-100`**: `chatBlock.jsx` matches `editMessage|saveMessageEdit|saveEdit`, `deleteMessage|removeMessage|confirmDelete`, `\(edited\)`, `<MessageRow`, `canDelete=`, `onConfirmDelete=`, `!m\.attachments\?\.length`.
- **`verseInviteDeepLink.contract.mjs:67, 280-292`**: the `SHARE_VERSE_INVITE` arm (cut at the next 8-space `case "`) must include `await axios.post`, `COMMAND_REASON.PERMISSION_DENIED`, `COMMAND_REASON.BACKEND_REJECTED`, `invite?.invite_url`, and not `window.location.origin`.
- **`commandPanelExecution.contract.mjs:203-204, 290-299, 335-344`**: `DESTRUCTIVE_ACTION.CHANNEL_ARCHIVE`; runtime-action arms contain `COMMAND_REASON.RUNTIME_NOT_MOUNTED` and no `window.dispatchEvent(`; case order `OPEN_OWNER_SETUP` → `RESET_DESIGN_TO_DEFAULT` with `rora:owner-setup:reveal`, `querySelector('[data-role="owner-setup-checklist"]')`, `COMMAND_REASON.SURFACE_ABSENT`.
- Recipe contracts pinning `verseNav.jsx`/`Verse.jsx` strings: `collectionAtlasCommandsContract.mjs:169-204`, `discoveryLoopCommandsContract.mjs:239-294`, `showcaseCommandsContract.mjs:154-191`, `readerCatalogCompilerContract.mjs:153-160` (**`/recipe\?\.key[\s\S]*?=== "reader"/` — "verseNav skips aesthetic post-focus for Reader verses"**), `readerCanonicalRuntimeContract.mjs:167/198`, `readerCommandsContract.mjs:194-219`, `collectionAtlasFrontendSourceContract.mjs:148/156`, `discoveryLoopFrontendSourceContract.mjs:212-223`, `*CatalogCompilerContract.mjs` (`SELF_VERSE_BLEED_BLOCKS` membership in `Verse.jsx:84`).
- Whole-tree scanners: `confirmationBoundary.contract.mjs:80-82, 322-338` (no `window.confirm(` in `blocks/features/**`; `confirmDestructive` must be awaited), `designStudioProductionIsolation.mjs:147-158, 217-248` (no `design-studio`/`DesignStudio` token in unsanctioned `src/blocks`, `src/verses`, CSS), `designStudioLogicalFoundationIsolation.mjs:196-202`, `channelHubPresentationSelectionContract.mjs:178-199` (no `archives/channel-hub-legacy` import), `moderationPlaneHardeningContract.mjs:293-300` (no `reporter_user_id` in `blocks/features/*.jsx` except `actionSheetBlock.jsx`).

### 6.4 How to run

Frontend: `npm run test:visual` (all `tests/visual`; single file `npx playwright test aesthetic-settings-layout`; `test:visual:update` for snapshots); `npm run test:account-state` (`node --test src/main/contracts/*.test.mjs`); `npm run test:theme-dark-parity`; `npm run test:main-type`; `npm run build` triggers the **prebuild freeze contract**. No npm script for: `npx playwright test -c src/blocks/features/grunge/__tests__/playwright.carousel.config.mjs`, `… -c src/blocks/features/overlays/__tests__/playwright.tracker.config.mjs`, `node --test src/blocks/features/grunge/__tests__/aestheticCarouselController.test.mjs`, the two channel-hub `.contract.mjs` scripts (the isolation one needs `dist`).

Backend (`backend-logic`): `test:command-panel-phase2` (operations isolation + contract + **freeze**), `test` (`confidence.mjs`), `test:settings` (incl. `verseSettingsDeclaration`), `test:realtime`, `test:account:contracts` (incl. `contentWarning`), `test:confirmation-boundary`, `test:verse-invite-deeplink`, `test:command-panel-phase5b1` (moderation plane). Run directly with `node tests/<file>`: `pipelineReconstructionPhase4.contract.mjs`, `pipelineReconstructionPhase5Frontend.contract.mjs`, `overviewActionIntegrity.contract.mjs`, `recipeContentCrud.contract.mjs`, `commandPanelExecution.contract.mjs`, `designStudioProductionIsolation.mjs`, `designStudioLogicalFoundationIsolation.mjs`, `channelHubPresentationSelectionContract.mjs`, and the collectionAtlas / discoveryLoop / reader / showcase contracts.

---

## Appendix — receipts

- Live payload read: `node readPayload.cjs` (scratchpad) using `backend-logic/node_modules/pg` and `backend-logic/.env` `DATABASE_URL`; query `select verse_id, slug, template_key, is_predefined, status, jsonb_typeof(compiled_payload), length(compiled_payload::text) from verses where template_key='aesthetics' and is_predefined=true` → `[{"verse_id":1,"slug":"aesthetics","template_key":"aesthetics","is_predefined":true,"status":"active","t":"object","len":4401}]`; the JSON was compared with `rora-frontend/tests/visual/aesthetic-large-screen.fixture.json` → EQUAL. No write was issued.
- Mechanical scans (Python, scratchpad): selector clustering by root class; `!important`/`position`/`overflow`/`z-index`/`:hover`/`:focus-visible`/px/hex/vh counters; strict bare/generic selector scan; hover-without-focus scan; dead-class scan (classes in `verse.css` selectors absent from every `.js/.jsx/.ts` under `src`, template-literal prefixes excluded); icon-button-without-label and `"Escape"` handler scan over all Aesthetic block files.
- Files read in full: `verseNav.jsx` (selected ranges 80-520, 590-680, 931-962, 1423-1456, 1570-1600, 1619-1960, 2021-2096, 2289-2336, 2551-2600, 2876-2930, 2979-3107, 4216-4290, 4646-4811, 5166-5402, 5930-6117), `Verse.jsx`, `layout.jsx`, `blocks/blockShell.jsx`, `blocks/features/chatLobby.jsx`, `messageBlock.jsx`, `grunge/aestheticFeedBlock.jsx`, `grunge/aestheticTabletMessagesBlock.jsx`, `grunge/aestheticTabletViewProfileBlock.jsx`, `verseNav.css`, `main/utils/tabletMedia.js`, `verse.css` 1-30, 262-373, 370-420, 557-644, 730-840, 921-1001, 1459-1535, 1578-1600, 1655-1760, 1831-1891, 2748-2790, 2904-2945, 3007-3045, 3146-3213, 3630-3680, 5225-5340, 5495-5521, 5560-5600, 6886-6900, 7505-7530, 8785-8830, 8903-8960, 10780-10810, 11712-11833, 11905-11918, 13882-13912, 13974-15890, 16426-16445, 18334-18413; `main/main.css` 1445-1512, 2920-3035, 22030-22045, 22105-22120, 22405-22420; `index.css` 1-20, 53-70, 95-140.
