# Phase 6 Block Mutability Report

Date: 2026-04-05

## 1. Executive Summary

Phase 6 should be a mutability-hardening pass, not a block proliferation pass.

The current frontend already has enough raw primitives to avoid block explosion, but there are four contract-level gaps that must be closed before user-created Verse payloads can render reliably:

- The template compiler emits `verseIdentity`, but the frontend registry does not register any `verseIdentity` block (`backend-logic/verseArch/templateCompiler/compiler.cjs:37-54`, `rora-frontend/src/blocks/blockPayload.js:59-117`).
- The template compiler emits `verseSettings`, but the registry key is `settings`, not `verseSettings` (`backend-logic/verseArch/templateCompiler/compiler.cjs:134-142`, `rora-frontend/src/blocks/blockPayload.js:61-76`).
- The compiler emits feed mutability props `ui.displayMode`, `ui.cardWeight`, and `ui.contentDensity`, but `FeedBlock` only reads `ui.title`, `ui.dense`, `ui.variant`, and `ui.card` (`backend-logic/verseArch/templateCompiler/compiler.cjs:79-90`, `rora-frontend/src/blocks/features/feedBlock.jsx:242-250`).
- The compiler emits chat tone through `tone.chat`, but `ChatBlock` does not consume `ui.atmosphere` or `behavior.atmosphere` at all (`backend-logic/verseArch/templateCompiler/compiler.cjs:150-163`, `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:75-78`, `rora-frontend/src/blocks/features/chatBlock.jsx:105-113`).

The strongest Phase 6 direction is:

- Deepen `FeedBlock` into a real multi-domain feed primitive.
- Deepen `ChatBlock` into a tone-aware messaging primitive.
- Refactor `NavbarBlock` toward a generic header shell with an internal search surface, not a new public block family.
- Treat `ExploreBlock` and much of `AestheticDiscoveryBlock` as template-specific specializations, not the basis for a generic discovery system.
- Keep `VerseSettingsBlock` as a personal-settings engine, but extract its section/group/field machinery so a separate owner/admin surface can reuse it later.
- Add `VerseIdentityBlock` as a new public block type, but build it composition-first from existing identity, hero, and summary patterns rather than inventing an unrelated surface.

Theme wiring is present at the verse-surface level, but it is still too shallow for domain differentiation because many feature blocks use hardcoded colors instead of verse tokens (`rora-frontend/src/Verse.jsx:253-261`, `rora-frontend/src/verse.css:6652-7738`, `rora-frontend/src/verse.css:405-780`, `rora-frontend/src/verse.css:5325-5344`, `rora-frontend/src/verse.css:6443-6475`).

## 2. Mutability Scorecard

| Area | Current state | Score | Phase 6 judgment |
| --- | --- | --- | --- |
| FeedBlock | Existing but shallow-to-medium | 7/10 | Deepen into a primary primitive |
| ChatBlock | Existing but shallow in tone | 6/10 | Deepen into a tone-aware primitive |
| NavbarBlock | Existing, adaptable with contained refactor | 6/10 | Keep one block, extract internal search/header helpers |
| ExploreBlock | Existing but aesthetics-specialized | 4/10 | Keep specialized/internal |
| AestheticDiscoveryBlock | Mixed: generic shell plus aesthetics specialization | 5/10 | Split shell internally, keep public specialization |
| VerseSettingsBlock | Strong personal-settings engine, weak owner/admin fit | 6/10 | Reuse engine, do not force owner mode into current contract |
| Block registry | Functional but contract-misaligned for Phase 6 | 3/10 | Fix registration/alias gaps first |
| Renderer/context | Sufficient for current handcrafted routes, thin for builder-created domain meta | 5/10 | Add shared domain meta/runtime contract |
| Theme wiring | Surface-level only | 4/10 | Explicit theming work still needed |
| Reusable surfaces | Strong internal composition inventory | 8/10 | Reuse aggressively to avoid new blocks |
| VerseIdentityBlock decision | Missing public block, existing composition ingredients available | 7/10 | New block type, composition-first implementation |

## 3. Detailed Area Reports

### Area 1: FeedBlock

- Current prop interface: `FeedBlock({ verseId: verseIdProp, mode = "media", data, ui, behavior, interaction })` and it pulls `emitIntent`, `verseId`, `routeState`, `routeParams`, `userSubAccount`, `verseName`, and `verseSettings` from context (`rora-frontend/src/blocks/features/feedBlock.jsx:214-223`).
- Current appearance props:
  - `ui.title`
  - `ui.dense`
  - `ui.variant`
  - `ui.card`
  These are the only UI knobs merged into `uiCfg` (`rora-frontend/src/blocks/features/feedBlock.jsx:242-250`).
- Current data/behavior props:
  - `behavior.verseType` or `data.verseType`
  - `behavior.aestheticId` or `data.aestheticId`
  - `behavior.filters`
  - `behavior.autoFetch`
  - `behavior.endpoint`
  - `behavior.limit`
  - runtime feed seed and route-state filter inputs
  (`rora-frontend/src/blocks/features/feedBlock.jsx:225-240`, `rora-frontend/src/blocks/features/feedBlock.jsx:252-290`).
- Fetch logic: `axios.get(cfg.endpoint)` defaults to `/verses/feed` and sends `verseId`, `verseType`, `mode`, `limit`, `cursor`, `aestheticId`, `lane`, `seedId`, `seedKind`, `seedText`, `seedTags`, plus `cfg.filters` (`rora-frontend/src/blocks/features/feedBlock.jsx:280-290`, `rora-frontend/src/blocks/features/feedBlock.jsx:435-459`).
- Variant switching and card composition:
  - `mode === "media"` defaults the block to `variant: "masonry"` and `card: "media"`.
  - non-media mode defaults to `variant: "list"` and `card: "default"`.
  - `FeedCard` then branches almost entirely on `card === "media"` versus the fallback text-card path.
  (`rora-frontend/src/blocks/features/feedBlock.jsx:242-250`, `rora-frontend/src/blocks/features/feedBlock.jsx:661-680`, `rora-frontend/src/blocks/features/feedBlock.jsx:696-855`).
- Mapping to compiler mutability concepts:
  - `displayMode`: partially exists under `ui.variant`, but the names and surface area do not match the compiler contract. `variant` currently gives at most masonry/list styling, not a broader semantic layout contract (`backend-logic/verseArch/templateCompiler/compiler.cjs:79-84`, `rora-frontend/src/blocks/features/feedBlock.jsx:242-247`).
  - `contentDensity`: partially exists under `ui.dense`, but that is a boolean, not a domain-meaningful density scale like `comfortable/normal/compact/dense` (`backend-logic/verseArch/templateCompiler/compiler.cjs:81-84`, `rora-frontend/src/blocks/features/feedBlock.jsx:244-246`).
  - `cardWeight`: missing as an explicit concept. The closest thing is `ui.card`, which switches renderer family, not visual weight (`backend-logic/verseArch/templateCompiler/compiler.cjs:81-84`, `rora-frontend/src/blocks/features/feedBlock.jsx:246-247`, `rora-frontend/src/blocks/features/feedBlock.jsx:704-708`).
- Existing and usable now:
  - Infinite scroll, seed-aware fetching, hidden-item handling, view/open analytics, and user-overlay hooks are already in place (`rora-frontend/src/blocks/features/feedBlock.jsx:430-633`).
  - This is enough for current aesthetic media feed behavior.
- Existing but shallow:
  - The fallback non-media card is a single title/text shell with almost no alternative density, metadata hierarchy, or domain-specific structure (`rora-frontend/src/blocks/features/feedBlock.jsx:830-851`).
  - The block still assumes post-oriented statistics and author treatment even when the feed concept could be an archive, pulse, or creator-drop stream (`rora-frontend/src/blocks/features/feedBlock.jsx:819-825`, `rora-frontend/src/blocks/features/feedBlock.jsx:833-850`).
- Adaptable with contained refactor:
  - A contained refactor can split `FeedCard` into internal renderer families keyed by display mode and card weight without replacing the fetch/state engine, because the fetch path and normalized item model are already centralized (`rora-frontend/src/blocks/features/feedBlock.jsx:324-417`, `rora-frontend/src/blocks/features/feedBlock.jsx:661-680`, `rora-frontend/src/blocks/features/feedBlock.jsx:696-855`).
- Too aesthetics-specific:
  - `aestheticId` is a first-class filter input.
  - default fallback `verseType` is `"aesthetics"`.
  - sort fallback comes from `verseSettings.feed.defaultSort`, which is good, but the current block still expects aesthetics-specific feed lanes and seed semantics.
  (`rora-frontend/src/blocks/features/feedBlock.jsx:226-240`, `rora-frontend/src/blocks/features/feedBlock.jsx:445-457`).
- Inference: realistic domain coverage today
  - Moodboard feed: close. The media renderer already supports this best.
  - Discussion stream: weak. The fallback text card is too thin for conversational density.
  - Archive stream: plausible after a list/stack renderer split with metadata-heavy cards.
  - Creator drop stream: plausible after heavier hero-card variants and event metadata.
  - Club pulse: not convincing yet because there is no announcement/event-oriented card family.
- Recommendation:
  - Deepen the existing block.
  - Split internal card renderers by semantic family.
  - Add helper sub-renderers for `media`, `discussion`, `archive`, and `pulse/drop` families.
  - Do not add separate public blocks like `MoodboardFeedBlock` or `ArchiveFeedBlock` yet.

### Area 2: ChatBlock

- Current prop interface: `ChatBlock({ verseId: verseIdProp, data, ui, behavior })` and it derives runtime state from `emitIntent`, `verseId`, `userSubAccount`, and `verseName` (`rora-frontend/src/blocks/features/chatBlock.jsx:82-113`).
- Practical meaning of the main inputs:
  - `kind` chooses between room chat and DM chat (`rora-frontend/src/blocks/features/chatBlock.jsx:106`, `rora-frontend/src/blocks/features/chatBlock.jsx:289-311`).
  - `channelKey` identifies the room channel (`rora-frontend/src/blocks/features/chatBlock.jsx:107`, `rora-frontend/src/blocks/features/chatBlock.jsx:303-306`).
  - `threadId` identifies the DM thread (`rora-frontend/src/blocks/features/chatBlock.jsx:109`, `rora-frontend/src/blocks/features/chatBlock.jsx:289-293`).
  - `verseType` scopes every API request (`rora-frontend/src/blocks/features/chatBlock.jsx:108`, `rora-frontend/src/blocks/features/chatBlock.jsx:291-292`, `rora-frontend/src/blocks/features/chatBlock.jsx:304-305`, `rora-frontend/src/blocks/features/chatBlock.jsx:363-366`, `rora-frontend/src/blocks/features/chatBlock.jsx:382-384`).
  - `verseId` only gates reload effects today; it is not itself sent to chat endpoints (`rora-frontend/src/blocks/features/chatBlock.jsx:105`, `rora-frontend/src/blocks/features/chatBlock.jsx:332-334`).
- Polling, heartbeat, and fetch logic:
  - DM fetch uses `GET /verses/dm/messages` with `verseType`, `threadId`, `limit: 50` (`rora-frontend/src/blocks/features/chatBlock.jsx:289-300`).
  - Room fetch uses `GET /verses/chat/messages` with `verseType`, `channelKey`, `limit: 50` (`rora-frontend/src/blocks/features/chatBlock.jsx:303-311`).
  - Polling is interval-based and best-effort, guarded by visibility state (`rora-frontend/src/blocks/features/chatBlock.jsx:336-353`).
  - Room heartbeat posts to `/verses/chat/presence/heartbeat` (`rora-frontend/src/blocks/features/chatBlock.jsx:355-378`).
  - DM open can mark read via `/verses/dm/read` if `behavior.markReadOnOpen` is enabled (`rora-frontend/src/blocks/features/chatBlock.jsx:380-388`).
- Send path:
  - Emits `SEND_CHAT_MESSAGE` intent first (`rora-frontend/src/blocks/features/chatBlock.jsx:463-470`).
  - DM send goes to `/verses/dm/message` with JSON or `FormData` (`rora-frontend/src/blocks/features/chatBlock.jsx:473-491`).
  - Room send goes to `/verses/chat/send` with JSON or `FormData` (`rora-frontend/src/blocks/features/chatBlock.jsx:492-508`).
- Message rendering structure:
  - Avatar/profile open wrapper
  - message meta row
  - inline reply preview
  - attachment region
  - message text
  - reply composer bar
  - file staging strip
  - bottom compose bar
  (`rora-frontend/src/blocks/features/chatBlock.jsx:782-979`).
- Existing and usable now:
  - The transport/state model is already generic enough for room and DM messaging.
  - Attachments, replies, optimistic sending, back/leave actions, and optional group controls are all present (`rora-frontend/src/blocks/features/chatBlock.jsx:432-515`, `rora-frontend/src/blocks/features/chatBlock.jsx:517-655`, `rora-frontend/src/blocks/features/chatBlock.jsx:710-1067`).
- Existing but shallow:
  - Visual structure is mostly one layout regardless of tone or role.
  - The only obvious UI-level mutators are `ui.title`, `ui.placeholder`, `ui.enableGroupMenu`, `ui.showLeave`, `ui.showBack`, and `ui.backIntent` (`rora-frontend/src/blocks/features/chatBlock.jsx:528`, `rora-frontend/src/blocks/features/chatBlock.jsx:657-663`, `rora-frontend/src/blocks/features/chatBlock.jsx:665-692`, `rora-frontend/src/blocks/features/chatBlock.jsx:762-779`, `rora-frontend/src/blocks/features/chatBlock.jsx:956-960`).
- Atmosphere support:
  - The compiler emits `tone.chat` into `ui`, not `behavior`, for the generated chat block (`backend-logic/verseArch/templateCompiler/compiler.cjs:152-160`).
  - The allowlist says `behavior.atmosphere` is configurable (`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:75-78`).
  - `ChatBlock` reads neither `ui.atmosphere` nor `behavior.atmosphere` anywhere (`rora-frontend/src/blocks/features/chatBlock.jsx:82-1070`).
  - Conclusion: atmosphere is currently missing, not merely shallow.
- Inference: support by target chat mode
  - Intimate lounge: plausible with softer spacing, lower density, and quieter header/composer treatment.
  - Open room: already closest to current behavior.
  - Announcement hall: not supported well today because the block assumes everyone can reply in the same renderer and no announcement-specific message framing exists.
  - Focused group channel: partly supported behaviorally through group controls, but visually still indistinguishable from the base room shell.
- Recommendation:
  - Deepen the existing block rather than adding multiple chat blocks.
  - Add an explicit atmosphere contract and internal render/layout variants.
  - Distinct atmosphere prop alone is not enough; internal renderer/state behavior must also adapt for announcement/read-only or focused-group modes.

### Area 3: NavbarBlock

- Current prop interface: `NavbarBlock({ ui = {} })` plus context access to `emitIntent`, `verseName`, `userSubAccount`, `routeState`, and `isAestheticTablet` (`rora-frontend/src/blocks/features/navBarBlock.jsx:8-9`).
- Left/right/vertical item shape is implicit but clear:
  - `id`
  - `label`
  - `icon` or `iconKey`
  - `intent`
  - `payload`
  - `variant`
  - `disabled`
  - `ariaLabel`
  - `badge`
  - optional `kind: "header"` in vertical lists
  (`rora-frontend/src/blocks/features/navBarBlock.jsx:333-390`, `rora-frontend/src/blocks/features/navBarBlock.jsx:439-533`, `rora-frontend/src/blocks/features/navBarBlock.jsx:583-605`).
- Exact aesthetics-only coupling:
  - `tabletUnifiedSearch` hardcodes the aesthetics tablet route check (`rora-frontend/src/blocks/features/navBarBlock.jsx:25-26`).
  - Placeholder becomes `"@users or aesthetics…"` in that mode (`rora-frontend/src/blocks/features/navBarBlock.jsx:35-39`).
  - Fallback `verseType` is `"aesthetics"` (`rora-frontend/src/blocks/features/navBarBlock.jsx:44-50`).
  - Local storage history key is literally `rora:aesthetic:tablet:user-history:${verseType}` (`rora-frontend/src/blocks/features/navBarBlock.jsx:50`).
  - Content search opens `OPEN_AESTHETIC_TABLET_FEED_SEED` (`rora-frontend/src/blocks/features/navBarBlock.jsx:110-149`, `rora-frontend/src/blocks/features/navBarBlock.jsx:151-173`).
- Search behavior flow:
  - Search config comes from `ui.userSearch` (`rora-frontend/src/blocks/features/navBarBlock.jsx:33-42`).
  - Activity unread count polls `/verses/activity/unread-count` (`rora-frontend/src/blocks/features/navBarBlock.jsx:207-229`).
  - Tablet content history loads from `/verses/search/history` (`rora-frontend/src/blocks/features/navBarBlock.jsx:247-283`).
  - User search debounces to `/verses/users/search` (`rora-frontend/src/blocks/features/navBarBlock.jsx:285-328`).
  - Tablet content search posts to `/verses/search/submit` and turns the result into a feed-seed intent (`rora-frontend/src/blocks/features/navBarBlock.jsx:110-149`).
- Intent/navigation model:
  - All item clicks route through `handle(intent, payload, meta)` (`rora-frontend/src/blocks/features/navBarBlock.jsx:68-71`).
  - Activity overlay clicks add `anchorRect` and `verseType` at dispatch time (`rora-frontend/src/blocks/features/navBarBlock.jsx:459-476`).
- Existing and usable now:
  - One block already supports horizontal nav, vertical settings nav, embedded search, profile icon, and activity badge (`rora-frontend/src/blocks/features/navBarBlock.jsx:551-863`).
- Existing but shallow:
  - The header shell and search surface are mixed together.
  - Domain-generic copy is possible through props, but the search mode still changes based on aesthetics/tablet heuristics instead of explicit config (`rora-frontend/src/blocks/features/navBarBlock.jsx:25-60`, `rora-frontend/src/blocks/features/navBarBlock.jsx:620-846`).
- Adaptable with contained refactor:
  - This can become fully prop-driven without a rewrite if the aesthetics-specific tablet search mode becomes an explicit search strategy prop instead of inferred from `verseName` and `isAestheticTablet`.
- Recommendation:
  - Keep this as one public block.
  - Internally split it into:
    - a domain header shell
    - an embedded search surface
    - an actions rail
  - Do not create three new public blocks yet unless a second domain proves the composition boundary is stable.

### Area 4: ExploreBlock

- Current prop interface: `ExploreBlock({ data, ui, behavior })` with context access to `emitIntent`, `verseSettings`, `userSubAccount`, `verseName`, and `isAestheticTablet` (`rora-frontend/src/blocks/features/exploreBlock.jsx:77-85`).
- Hardcoded endpoints:
  - default explore endpoint is `/verses/aesthetics/explore`
  - default feed event endpoint is `/verses/feed/event`
  (`rora-frontend/src/blocks/features/exploreBlock.jsx:94-98`).
- Hardcoded aesthetics strings:
  - `"Aesthetic Feed"`
  - `"Your top 3 aesthetics"`
  - `"New Styles"`
  - `"Popular posts weighted toward your current aesthetic taste."`
  (`rora-frontend/src/blocks/features/exploreBlock.jsx:226-233`, `rora-frontend/src/blocks/features/exploreBlock.jsx:310-312`).
- Emitted intent names:
  - `CLOSE_EXPLORE`
  - `SET_FEED_SEED`
  - `OPEN_POST_FOCUS`
  - `OPEN_AESTHETIC_TABLET_FEED_SEED`
  - `OPEN_AESTHETIC_TABLET_POST_FOCUS`
  (`rora-frontend/src/blocks/features/exploreBlock.jsx:131-188`, `rora-frontend/src/blocks/features/exploreBlock.jsx:193-224`).
- Conceptually, this block is not a generic “explore” primitive. It is an aesthetic retuning surface plus a trending-post opener for the aesthetics domain.
- Existing and usable now:
  - Good for the current aesthetic-tablet and aesthetic-feed flow.
- Missing as a generic primitive:
  - There is no abstracted domain-neutral seed vocabulary.
  - There is no generic content shelf model.
  - All copy and affordances point to aesthetic taste retuning.
- Recommendation:
  - Treat this as template-specific.
  - It can become a deeper internal primitive for the aesthetics template, but it should not be generalized into a cross-domain `ExploreBlock` for Phase 6.

### Area 5: AestheticDiscoveryBlock

- Current prop interface: `AestheticDiscoveryBlock({ mode = "filter", data, ui, behavior, tabletDrawer = false })` with context access to `emitIntent`, `routeState`, `userSubAccount`, `verseName`, and `verseSettings` (`rora-frontend/src/blocks/features/aestheticDiscovery.jsx:144-185`).
- Hardcoded endpoints and defaults:
  - `historyList: "/verses/search/history"`
  - `search: "/verses/search/submit"`
  - `historyDelete: "/verses/search/history"`
  - `discovery: "/verses/aesthetic/discovery"`
  - placeholder `"Search vibes…"`
  (`rora-frontend/src/blocks/features/aestheticDiscovery.jsx:154-170`).
- Generic discovery shell elements:
  - search box
  - search-history storage/render
  - suggestion dropdown
  - search execution and seed application
  (`rora-frontend/src/blocks/features/aestheticDiscovery.jsx:300-429`, `rora-frontend/src/blocks/features/aestheticDiscovery.jsx:470-569`).
- Aesthetic-specific elements:
  - route state key is `aestheticFilter`
  - click intents are `SET_AESTHETIC_FILTER` and `FOCUS_AESTHETIC`
  - section title is `"Aesthetics Filters"`
  - placeholder copy is vibe/aesthetic specific
  - discovery endpoint is explicitly aesthetic-specific
  (`rora-frontend/src/blocks/features/aestheticDiscovery.jsx:197-203`, `rora-frontend/src/blocks/features/aestheticDiscovery.jsx:431-444`, `rora-frontend/src/blocks/features/aestheticDiscovery.jsx:571-650`).
- Contract mismatch worth noting:
  - Compiler-generated discovery routes expect `/verses/aesthetic/history`, `/verses/aesthetic/search`, and `/verses/aesthetic/history/delete` (`backend-logic/verseArch/templateCompiler/compiler.cjs:100-107`).
  - The block defaults to `/verses/search/history` and `/verses/search/submit`, and deletion is `DELETE ${historyDelete}/${id}` with the default base still pointing to `/verses/search/history` (`rora-frontend/src/blocks/features/aestheticDiscovery.jsx:164-169`, `rora-frontend/src/blocks/features/aestheticDiscovery.jsx:396-404`).
- Recommendation:
  - Do not make the whole block generic in one pass.
  - Split it internally into:
    - a generic discovery/search-history shell
    - an aesthetics specialization that maps discovery cards to `SET_AESTHETIC_FILTER` and `FOCUS_AESTHETIC`
  - Keep the public block specialized for now.

### Area 6: VerseSettingsBlock

- Current schema structure:
  - `sections[]`
  - `groups[]`
  - `fields[]`
  - field objects use `path`, `kind`, `label`, `desc`, `defaultValue`, and optional `options`
  (`rora-frontend/src/blocks/features/settingsBlock.jsx:83-437`).
- Dirty-path patch mechanism:
  - `setField()` updates `draft` and records the changed path in `dirtyRef`
  - `buildPatchFromDirtyPaths()` then builds a sparse patch from those paths
  (`rora-frontend/src/blocks/features/settingsBlock.jsx:40-47`, `rora-frontend/src/blocks/features/settingsBlock.jsx:964-970`, `rora-frontend/src/blocks/features/settingsBlock.jsx:973-989`).
- Endpoint interactions:
  - load: `GET /verses/settings`
  - save: `PATCH /verses/settings`
  - reset: `POST /verses/settings/reset`
  - profile media upload: `POST /verses/settings/profile-media`
  (`rora-frontend/src/blocks/features/settingsBlock.jsx:541-542`, `rora-frontend/src/blocks/features/settingsBlock.jsx:890-907`, `rora-frontend/src/blocks/features/settingsBlock.jsx:973-1012`).
- Field kind support today is limited to:
  - `toggle`
  - `select`
  - `text`
  - `number`
  - `profileEditor`
  (`rora-frontend/src/blocks/features/settingsBlock.jsx:748-842`).
- Existing and usable now:
  - This is already a strong personal-settings form engine with reusable section/group/field composition and sparse patching.
- Existing but shallow for owner/admin use:
  - `defaultSectionsFor()` is overwhelmingly aesthetics-personal-settings specific (`rora-frontend/src/blocks/features/settingsBlock.jsx:87-406`).
  - The backend contract it calls is explicitly user-settings oriented, not owner/admin Verse management (`rora-frontend/src/blocks/features/settingsBlock.jsx:890-1012`).
- Can `adminMode` be added cleanly?
  - Structurally, yes, because `props.sections` can replace the section schema (`rora-frontend/src/blocks/features/settingsBlock.jsx:861-865`).
  - Contract-wise, no, not cleanly inside the current block without new endpoint wiring, new field kinds, and different permission semantics. That support is not present today.
  - Inference: forcing owner/admin responsibilities into the current `VerseSettingsBlock` would blur personal settings and Verse governance state, which are separate concerns in the product brief.
- Recommendation:
  - Keep `VerseSettingsBlock` personal-settings-first.
  - Extract its reusable settings-form engine and field renderer patterns for future reuse.
  - Put owner/admin controls beside it as a separate block or owner-panel surface, rather than burying them as an `adminMode` branch in the current block.

### Area 7: Block Registry

- Registry file is a static eager-import map with no lazy loading (`rora-frontend/src/blocks/blockPayload.js:1-119`).
- Registered keys include:
  - core: `feed`, `chat`, `news`, `settings`, `aestheticDiscovery`, `aestheticProfileCanvas`, `aestheticGuidance`, `posts`, `messages`, `navbar`, `chatLobby`, `discoverRooms`, `dmThreads`, `dmEmpty`, `chatroomMembers`, `explore`
  - overlays: `roomRulesOverlay`, `userDisplay`, `postCuration`, `activity`, `aestheticProfileExpanded`, `boardCreation`, `aestheticTrackerOverlay`
  - specialized domain keys: `grungeBoard`, `aestheticProfile`, `outfitRegistry`, `postFocus`, `seedAssetFocus`, `aestheticFeed`, `aestheticTabletMessages`, `aestheticTabletBoard`, `aestheticTabletViewer`, `aestheticTabletViewProfile`, `aestheticTabletViewBoard`, plus anime/tech/car blocks
  (`rora-frontend/src/blocks/blockPayload.js:59-117`).
- `verseIdentity` does not exist in the registry (`rora-frontend/src/blocks/blockPayload.js:59-117`).
- Hidden/specialized blocks that should not be builder-reachable:
  - overlay-only blocks like `roomRulesOverlay`, `userDisplay`, `activity`
  - tablet routing internals like `aestheticTabletViewer`, `aestheticTabletBoard`, `aestheticTabletMessages`
  - highly template-specific domain blocks like `grungeBoard`
  Their specialized nature is reinforced by how `verseNav` injects them as route/overlay overrides rather than as stable template payload blocks (`rora-frontend/src/verseNav.jsx:671-760`, `rora-frontend/src/verseNav.jsx:1606-1889`, `rora-frontend/src/Verse.jsx:60-99`, `rora-frontend/src/Verse.jsx:173-227`).
- Safest registration path:
  - Add `verseIdentity` as a new key.
  - Either rename `settings` to `verseSettings` or add a compatibility alias so compiled payloads resolve.
  - Avoid exposing internal override-only blocks to the builder.

### Area 8: Verse Renderer / Context / withVerseId

- Renderer expects `payload.layout`, `payload.features`, and `payload.regions` (`rora-frontend/src/Verse.jsx:6-10`).
- Each feature is sorted by `order`, resolved by `feature.type`, wrapped in `BlockShell`, and receives `verseId={payload.id}` plus `...feature.props` (`rora-frontend/src/Verse.jsx:24-58`).
- Region overrides:
  - `routeState.regionOverride` can replace region contents with a new block type and props (`rora-frontend/src/Verse.jsx:60-100`).
- Overlay overrides:
  - `routeState.overlayOverride` can render modal/popover blocks with shell config and injected props (`rora-frontend/src/Verse.jsx:173-227`).
- `withVerseId()` only ensures `payload.id` exists so blocks receive `verseId` (`rora-frontend/src/verseNav.jsx:507-518`).
- Context values already available to blocks:
  - `verseName`
  - `verseId`
  - `userSubAccount`
  - `patchUserSubAccount`
  - `navigate`
  - `emitIntent`
  - `routeParams`
  - `routeState`
  - `setRouteState`
  - `isAestheticTablet`
  - `tabletSection`
  - `verseSettings`
  - `refetchVerseSettings`
  (`rora-frontend/src/verseNav.jsx:2800-2815`, `rora-frontend/src/verseContext.js:4-11`).
- Missing from shared runtime metadata:
  - Verse display/tagline/hero/accent data at context level
  - membership role
  - owner/admin/invite capability state
  - builder/domain meta object
  None of these are injected globally today; blocks only get what their feature props explicitly carry (`rora-frontend/src/Verse.jsx:51-54`, `rora-frontend/src/verseNav.jsx:2800-2815`).
- Inference: builder-created verses will likely need a shared `domainMeta` or `verseMeta` object in context so identity, owner surfaces, and generic blocks do not have to duplicate builder config in every feature prop.
- Recommendation:
  - Keep `withVerseId`.
  - Add a clean shared domain-meta contract rather than growing ad hoc prop duplication across every compiled feature.

### Area 9: Theme Wiring

- Verse-level theme application happens on the outer `.verse-surface` via `data-theme`, `data-accent`, `reduce-motion`, and `compact-mode` classes derived from `verseSettings.ui.*` (`rora-frontend/src/Verse.jsx:253-261`).
- Scoped settings tokens are defined in `.vs-root` and then overridden for light/system themes and accent variants (`rora-frontend/src/verse.css:6652-6673`, `rora-frontend/src/verse.css:7657-7716`).
- Reduce motion and compact mode are also surface-level hooks (`rora-frontend/src/verse.css:7718-7738`).
- Good news:
  - `VerseSettingsBlock` actually consumes these tokens deeply, especially `--vs-accent`, `--vs-text`, `--vs-muted`, and related border/panel tokens (`rora-frontend/src/verse.css:6682-7650`).
- Bad news:
  - `AestheticDiscoveryBlock` styles are mostly hardcoded `rgba(...)` values, not verse tokens (`rora-frontend/src/verse.css:405-780`).
  - `ChatRoomMembersBlock` styles are mostly hardcoded (`rora-frontend/src/verse.css:5325-5344`).
  - `ExploreBlock` styles are custom aesthetics-specific styles (`rora-frontend/src/verse.css:6443-6475`).
  - `AestheticProfileBlock` styles are also mostly custom aesthetic styling (`rora-frontend/src/verse.css:2751-2795` and the surrounding `aprof__*` section).
- Builder accent-color flow:
  - The compiler emits `ui.accentColor` only on `verseIdentity` (`backend-logic/verseArch/templateCompiler/compiler.cjs:42-48`).
  - The actual surface theme reads `verseSettings.ui.accent`, not any payload-level block prop (`rora-frontend/src/Verse.jsx:260-261`).
  - Conclusion: builder accent color does not flow automatically into verse-surface theming today.
- Recommendation:
  - Theme wiring exists, but it is not deep enough yet for domain differentiation.
  - Phase 6 needs explicit work to propagate domain accent/theme data and to convert key primitives away from hardcoded colors toward shared tokens.

### Area 10: Reusable Existing Patterns That Reduce New Block Count

- `ChatRoomMembersBlock` is a reusable live-member-list shell with polling, heartbeat-adjacent room context, title/subtitle props, and profile-open intent wiring (`rora-frontend/src/blocks/features/chatroomMembersBlock.jsx:8-133`).
- `DmThreadsBlock` already implements a summary/list primitive, including thread normalization and a global summary fetch from `/verses/chat/summary` when running in tablet mode (`rora-frontend/src/blocks/features/dmThreadBlock.jsx:96-181`).
- `VerseSummaryWidget` is an existing compact summary-card family that already accepts accent metadata and click behavior (`rora-frontend/src/main/components/renderers/RendererFamilies.jsx:155-175`).
- `VerseHeroCard` is an existing hero/banner entry surface with accent support (`rora-frontend/src/main/components/renderers/RendererFamilies.jsx:248-264`).
- `AestheticProfileBlock` contains a strong identity header stack:
  - own/remote identity derivation
  - banner + pfp framing
  - display name + handle + bio + stats
  (`rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx:94-186`, `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx:203-257`, `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx:644-678`).
- `ChatLobbyBlock` is a domain-arrival surface pattern, but it is tightly coupled to the aesthetic tracker and current chat flow, so it is better treated as inspiration than as a directly reusable generic arrival block (`rora-frontend/src/blocks/features/chatLobby.jsx:32-110`).
- Synthesis:
  - Member summary, invite summary, and domain-arrival work should start by composing these existing summary, hero, member-list, and identity patterns rather than minting unrelated new blocks.

### Area 11: Should VerseIdentityBlock Be New or Composed?

- The block must be new at the public block-type level because the compiler already emits `type: 'verseIdentity'`, and the frontend cannot currently render that payload (`backend-logic/verseArch/templateCompiler/compiler.cjs:37-54`, `rora-frontend/src/blocks/blockPayload.js:59-117`).
- It should not be designed from scratch visually because the codebase already has the main pieces:
  - identity/header stack from `AestheticProfileBlock` (`rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx:94-186`, `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx:644-678`)
  - hero/banner card treatment from `VerseHeroCard` (`rora-frontend/src/main/components/renderers/RendererFamilies.jsx:248-264`)
  - compact summary treatment from `VerseSummaryWidget` (`rora-frontend/src/main/components/renderers/RendererFamilies.jsx:155-175`)
- Recommendation:
  - `VerseIdentityBlock` should be a hybrid:
    - new block type
    - composed from existing identity/hero/summary patterns
    - stripped of aesthetics-only subaccount/profile assumptions
  - It should represent Verse identity, not user profile identity, so it should not inherit boards/posts/timeline responsibilities from `AestheticProfileBlock`.

## 4. Deep Primitives Recommendation

The blocks that should become deep mutable primitives:

- `FeedBlock`
  - Highest leverage because the compiler already targets it.
  - Needs semantic layout and card-family depth, not more booleans.
- `ChatBlock`
  - Highest leverage because messaging is already structurally generic.
  - Needs tone/atmosphere variants and message-role rendering changes.
- `NavbarBlock`
  - Strong candidate for a deep primitive after extracting its embedded search surface and removing aesthetics heuristics from the default path.
- `VerseSettingsBlock` internals
  - Not as a single public primitive for all governance.
  - As a reusable settings-form engine underneath personal settings and future owner surfaces.

Blocks that should stay specialized/internal:

- `ExploreBlock`
- the aesthetics-specialized half of `AestheticDiscoveryBlock`
- tablet-only blocks such as `aestheticTabletViewer`, `aestheticTabletBoard`, and `aestheticTabletMessages`
- overlay-only blocks such as `roomRulesOverlay`, `userDisplay`, and `activity`

## 5. New Blocks: Necessary vs Tempting

### Truly necessary

- `VerseIdentityBlock`
  - Necessary because the compiler already emits it and the registry currently cannot resolve it (`backend-logic/verseArch/templateCompiler/compiler.cjs:37-54`, `rora-frontend/src/blocks/blockPayload.js:59-117`).

### Tempting but should not be added yet

- `MoodboardFeedBlock`
- `ArchiveFeedBlock`
- `ClubPulseBlock`
- `AnnouncementChatBlock`
- `MemberSummaryBlock`
- `InviteSummaryBlock`
- `DomainArrivalBlock`

Why these should wait:

- Feed variants should come from a deeper `FeedBlock`, not sibling feed blocks.
- Chat tone variants should come from a deeper `ChatBlock`, not separate chat blocks.
- Member and arrival surfaces can be composed from `ChatRoomMembersBlock`, `VerseSummaryWidget`, `VerseHeroCard`, and Verse identity primitives (`rora-frontend/src/blocks/features/chatroomMembersBlock.jsx:8-133`, `rora-frontend/src/main/components/renderers/RendererFamilies.jsx:155-264`).

## 6. Phase 6 Implementation Implications

Claude should brief for these highest-leverage frontend edit points first:

- `rora-frontend/src/blocks/blockPayload.js`
  - register `verseIdentity`
  - resolve `settings` versus `verseSettings`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
  - align with compiler mutability contract
  - extract internal card/layout families
- `rora-frontend/src/blocks/features/chatBlock.jsx`
  - add explicit atmosphere support
  - separate message renderer variations from transport logic
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
  - isolate search surface
  - remove aesthetics-only heuristics from the default path
- `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
  - separate generic search/history shell from aesthetic specialization
- `rora-frontend/src/blocks/features/settingsBlock.jsx`
  - preserve personal-settings contract
  - extract reusable settings-form engine for future owner work
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verseContext.js`
  - introduce shared verse/domain meta if Phase 6 needs builder-created contexts to feel first-class
- `rora-frontend/src/verse.css`
  - convert key primitives to shared theme tokens

The biggest hardcoded blockers before builder-created Verse instances can feel native:

- missing `verseIdentity` registration
- `verseSettings` registry/type mismatch
- ignored feed mutability props
- ignored chat atmosphere props
- discovery endpoint mismatch between compiler and frontend defaults
- theme tokens not consumed deeply enough outside settings

Work that can be deferred:

- full Explore generalization
- a generic domain-arrival block family
- owner/member/invite summary blocks as standalone public types
- deep genericization of all aesthetics-specialized blocks

## 7. What To Send Back To Claude

- Highest-priority files:
  - `rora-frontend/src/blocks/blockPayload.js`
  - `rora-frontend/src/blocks/features/feedBlock.jsx`
  - `rora-frontend/src/blocks/features/chatBlock.jsx`
  - `rora-frontend/src/blocks/features/navBarBlock.jsx`
  - `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
  - `rora-frontend/src/blocks/features/settingsBlock.jsx`
  - `rora-frontend/src/Verse.jsx`
  - `rora-frontend/src/verseNav.jsx`
  - `rora-frontend/src/verse.css`
- Biggest hardcoded blockers:
  - `verseIdentity` missing from the registry
  - compiler emits `verseSettings`, registry expects `settings`
  - `FeedBlock` ignores `displayMode`, `cardWeight`, `contentDensity`
  - `ChatBlock` ignores atmosphere entirely
  - `ExploreBlock` and `AestheticDiscoveryBlock` still carry strong aesthetics-only semantics
  - theme wiring is surface-level, not primitive-deep
- `VerseIdentityBlock` should be:
  - a new block type
  - composition-first
  - not a copy of `AestheticProfileBlock`
- `adminMode` should live:
  - beside the current `VerseSettingsBlock`
  - or on top of an extracted settings-form engine
  - not as a bolted-on branch inside the current personal-settings contract
- Theme wiring verdict:
  - existing surface hooks are useful
  - explicit work is still required before different Verse domains can feel genuinely distinct
