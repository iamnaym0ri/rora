Verse System V2 Data Report

Inspection-only pass executed on 2026-04-06. No product code was patched in this pass.

1. EXECUTIVE SUMMARY

- This request is not a bugfix pass. In system terms it is a bounded Verse System V2 expansion across four contract layers at once: feed item schema + viewer routing, navbar composition schema, multi-room chat modeling, and verse builder/compiler expressiveness. The current Verse stack is payload-driven and extensible, but the live compiler/template/builder contract is still hardcoded around one template and one narrow route family (`backend-logic/verseArch/templateCompiler/compiler.cjs:6-178`, `backend-logic/verseArch/templateCompiler/validator.cjs:6-67`, `rora-frontend/src/Verse.jsx:7-277`).
- The data gathered here is sufficient for a second-stage architecture synthesis and a staged implementation plan. It is not sufficient for blind direct implementation without first locking three new contracts: Feed V2 item/viewer taxonomy, Navbar V2 slot schema, and Chat V2 room/channel schema. The current code already contains reusable route, overlay, region, and block plumbing, but the data models underneath several requested features are still too shallow.
- Work that absolutely requires backend changes is concentrated in four places:
  - Feed V2 needs new item semantics beyond the current post-or-seed normalization and likely new viewer route semantics for longform text, watch-page video, and shortform rails (`rora-frontend/src/blocks/features/feedBlock.jsx:214-257,334-427,445-552,706-863`, `backend-logic/verseArch/verseService.js:6913-6975,8002-8185`).
  - Chat V2 needs a real room/channel/topic model. The current room chat model is flat `channel_key` messaging plus presence, with only partial reuse from DM groups (`rora-frontend/src/blocks/features/chatBlock.jsx:109-117,290-316,359-382,496-512`, `backend-logic/verseArch/verseService.js:3291-3300,6442-6827`, `backend-logic/verseArch/verseModel.js:846-1005`).
  - Hub redesign becomes backend-involved once My Verses and Browse need per-verse-instance analytics, owner labels, and richer hero metadata; current browse stats are keyed to predefined verse metadata, not user-created verse instances (`backend-logic/verseArch/verseService.js:11076-11089`, `backend-logic/verseArch/verseModel.js:2765-2768`, `backend-logic/roraArch/contracts/verseMetadataRegistry.js:21-40,93-98,213-233,250-307`).
  - Invite/share is an independent contract bug: the backend returns `invite_url`, but the owner panel ignores it and reconstructs a different URL from `window.location.origin`, so canonical-host sharing can fail even when invite creation succeeds (`backend-logic/verseArch/verseService.js:11198-11246`, `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:83-112,280-302`).

2. REQUEST-TO-SYSTEM MAP

- Feed system redesign maps to:
  - frontend feed rendering: `rora-frontend/src/blocks/features/feedBlock.jsx:214-257,334-427,645-863`
  - existing focus viewer: `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:274-348,637-720,1664-1994`
  - intent routing and deep-links: `rora-frontend/src/verseNav.jsx:2024-2173,2668-2784`
  - feed APIs: `backend-logic/verseArch/verseService.js:6913-6975,8002-8185`
- Navbar redesign maps to:
  - current navbar schema and item model: `rora-frontend/src/blocks/features/navBarBlock.jsx:13-27,333-390,439-533,551-863`
  - builder/compiler route output: `backend-logic/verseArch/templateCompiler/compiler.cjs:25-121`
  - builder schema allowlist: `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:64-99`
- Chat block redesign maps to:
  - chat frontend state machine: `rora-frontend/src/blocks/features/chatBlock.jsx:109-117,290-316,340-382,436-518,714-760`
  - chat router endpoints: `backend-logic/verseArch/verseController.js:117-130`
  - chat service/model contract: `backend-logic/verseArch/verseService.js:3291-3300,5135-5195,6442-6827`, `backend-logic/verseArch/verseModel.js:846-1005`
- Region / route model evolution maps to:
  - renderer and region overrides: `rora-frontend/src/Verse.jsx:19-108,181-255`
  - layout primitives: `rora-frontend/src/layout.jsx:6-149`
  - route state and deep-link orchestration: `rora-frontend/src/verseNav.jsx:664-945,2024-2784`
- Optional drawer model maps to:
  - aesthetic tablet settings drawer: `rora-frontend/src/blocks/features/settingsBlock.jsx:1096-1165`
  - drawer styling and shell primitives: `rora-frontend/src/verse.css:6841-7025`
  - current main-shell verse settings drawer: `rora-frontend/src/main/MainShell.jsx:1454-1629`, `rora-frontend/src/main/main.css:2147-2160,2375-2389`
- Hub redesign maps to:
  - current My Verses and Discover UI: `rora-frontend/src/main/sections/VersesSection.jsx:1152-1254,1256-1425`
  - current hub CSS: `rora-frontend/src/main/main.css:6283-6892`
  - owned/joined contract: `backend-logic/verseArch/verseService.js:11076-11089`, `backend-logic/verseArch/verseModel.js:2765-2768`
  - browse metadata/stats contract: `backend-logic/roraArch/mainController.js:705-730`, `backend-logic/roraArch/contracts/verseMetadataRegistry.js:21-40,93-98,213-233,250-307`
- Owner control panel redesign maps to:
  - current owner panel UI and save actions: `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:18-202,218-392`
  - overlay mounting and sizing: `rora-frontend/src/verseNav.jsx:513-531`, `rora-frontend/src/Verse.jsx:181-233`
  - verse admin update endpoint: `backend-logic/verseArch/verseService.js:11096-11195`
- Invite/share bug trace maps to:
  - invite create/resolve/accept/revoke services: `backend-logic/verseArch/verseService.js:11198-11438`
  - invite persistence helpers: `backend-logic/verseArch/verseModel.js:2782-2893`
  - owner panel response handling and copy/share logic: `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:83-123,280-302`

3. DETAILED AREA REPORTS

Area 1 — FeedBlock V2 readiness

- Existing now:
  - The live feed supports two practical families, not five requested content types:
    - editorial seed assets normalized into image-led cards with metadata (`rora-frontend/src/blocks/features/feedBlock.jsx:44-183,334-404`)
    - ordinary posts normalized into a single generic post shape with `id`, `postType`, `text`, `coverUrl`, counts, author, and `sensitive` (`rora-frontend/src/blocks/features/feedBlock.jsx:406-427`)
  - Layout controls are present but shallow. The UI contract exposes `variant`, `displayMode`, `cardWeight`, and `contentDensity`, with a masonry-vs-grid default derived from `variant` (`rora-frontend/src/blocks/features/feedBlock.jsx:242-257`).
  - Feed fetching already accepts route-derived inputs such as `verseId`, `verseType`, `mode`, `cursor`, `lane`, and seed filters (`rora-frontend/src/blocks/features/feedBlock.jsx:445-515`), and the backend feed path already handles recommendation/discovery inputs (`backend-logic/verseArch/verseService.js:6913-6975`).
- Partially present / adaptable:
  - Grid vs masonry image display is partially expressible today because the feed block already toggles `displayMode`/`variant` and the compiler tone defaults already produce `grid`, `stack`, or `masonry` feed modes (`rora-frontend/src/blocks/features/feedBlock.jsx:242-257,645-703`, `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:37-62`).
  - The current `mode` prop can distinguish media-like vs non-media defaults, but it still resolves to one card renderer instead of distinct content families (`rora-frontend/src/blocks/features/feedBlock.jsx:214-257,706-863`).
- Missing but contained:
  - `text_only` does not have a dedicated content schema or full-page read state. Text-only posts merely fall through to the non-media card body with a truncated `item.text?.slice(0, 80)` title (`rora-frontend/src/blocks/features/feedBlock.jsx:840-861`).
  - `text_image` composition styles (`text-first`, `image-first`) do not exist. The current contract has only `coverUrl` plus optional text overlay/caption, so composition order is not explicit anywhere in the item schema or card renderer (`rora-frontend/src/blocks/features/feedBlock.jsx:406-427,795-839`).
- Missing and likely backend-heavy:
  - `video_long` vs `video_short` is not represented meaningfully. The frontend only infers video by matching file extensions on `coverUrl`, and the normalized feed item does not carry duration, playback mode, viewer type, or rail semantics (`rora-frontend/src/blocks/features/feedBlock.jsx:721-722`, `backend-logic/verseArch/verseService.js:8007-8025`).
  - Feed items today do not carry an explicit viewer contract. Clicking any feed item emits `OPEN_POST_FOCUS`, which routes everything into the same viewer family (`rora-frontend/src/blocks/features/feedBlock.jsx:518-552`, `rora-frontend/src/verseNav.jsx:2024-2096`).
  - Minimum required Feed V2 change surface:
    - add feed item schema fields such as `contentFamily`, `layoutFamily`, `focusMode`, `mediaAspect`, `videoDurationClass`, `readerMode`, and optional composition metadata
    - extend feed APIs so `getFeed` and `getFeedItem` return those semantics instead of leaving the frontend to infer them from `coverUrl` and generic post packets
    - extend payload/compiler schema so routes can declare allowed feed families and default viewer family
    - add viewer routing targets beyond `postFocus`

Area 2 — Post focus / viewer systems

- Existing now:
  - The dominant viewer is `PostFocusBlock`, a unified multi-panel post reader with desktop left/center/right panels, related grid, save-to-board flow, and tablet-only comments/media overlays (`rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:274-348,637-720,1664-1994`).
  - There are reusable route-state primitives for:
    - center-region override
    - overlay override
    - backstack-aware post focus replacement
    - query-driven `?focusPostId=` deep links
    (`rora-frontend/src/Verse.jsx:68-108,181-233`, `rora-frontend/src/verseNav.jsx:2024-2173,2714-2784`)
- Partially present / adaptable:
  - Tablet-specific alternate viewers already exist for explore, board, profile, and post focus (`rora-frontend/src/verseNav.jsx:713-824,2547-2699`), so route/viewer switching is already natural in the navigation layer.
  - Media overlay and carousel navigation already exist inside post focus (`rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:544-565,1907-1994`), which can be reused for image-focused experiences.
- Missing but contained:
  - There is no text-only full-page reading route. Long text still opens the same post focus shell, and there is no reader layout or article page family (`rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1694-1858`).
  - There is no dedicated watch-page viewer. Video is handled as media inside the same post focus presentation and tablet overlay, without a watch-specific metadata/comments/stats layout (`rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1924-1946`).
- Missing and likely backend-heavy:
  - Continuous shortform vertical rails do not exist. The current viewer logic always targets one active `postId` in one post focus instance, with related items rendered as a click grid rather than an infinite rail (`rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:282-320,1826-1858`, `rora-frontend/src/verseNav.jsx:2024-2173`).
  - Feed/item APIs would need to expose enough metadata to choose among new focus modes cleanly rather than routing everything to `postFocus`.

Area 3 — Navbar slot-container readiness

- Existing now:
  - The navbar already has left/center/right visual regions in the renderer (`rora-frontend/src/blocks/features/navBarBlock.jsx:614-861`).
  - The current item model supports button intents, payloads, icon-only buttons, badges, activity anchors, title click intent, and user search (`rora-frontend/src/blocks/features/navBarBlock.jsx:68-71,439-533,620-847`).
- Partially present / adaptable:
  - Left/right arrays already exist conceptually as `ui.leftItems` and `ui.rightItems`, and title placement can switch left vs center (`rora-frontend/src/blocks/features/navBarBlock.jsx:13-24`).
  - A vertical navigation mode already exists and is used for settings-style side navigation (`rora-frontend/src/blocks/features/navBarBlock.jsx:333-390,551-609`).
- Missing but contained:
  - The center slot is not a general component container. Today it only holds the title when `titlePlacement === "center"`, while search is hardwired into the left side rather than modeled as a movable slot component (`rora-frontend/src/blocks/features/navBarBlock.jsx:614-861`).
  - Builder/compiler schema has no slot composition object. The template compiler only writes `ui.title`, `ui.subtitle`, `ui.verseType`, and `ui.userSearch` for navbar blocks (`backend-logic/verseArch/templateCompiler/compiler.cjs:55-73`), and the allowlist only marks `ui.title`/`ui.subtitle` as configurable (`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:64-68`).
- Missing and likely backend-heavy:
  - Navbar V2 requires a new schema such as:
    - `ui.slots.left[]`
    - `ui.slots.center[]`
    - `ui.slots.right[]`
    - plus a typed slot-item vocabulary (`title`, `search`, `action`, `inbox`, `settings`, `profile`, `exit`, `customIntent`)
  - That is mostly frontend + compiler/schema work, not DB-heavy, but it needs contract changes before implementation.

Area 4 — Chat room / channel system readiness

- Existing now:
  - ChatBlock supports two families only: `kind === "room"` and `kind === "dm"` (`rora-frontend/src/blocks/features/chatBlock.jsx:109-117`).
  - Room chat uses `/verses/chat/messages`, `/verses/chat/send`, `/verses/chat/presence/heartbeat`, `/verses/chat/summary`, and `/verses/chat/active` (`backend-logic/verseArch/verseController.js:117-130`).
  - DM group/thread infrastructure already exists and is more advanced than room chat in one respect: there are dedicated DM tables, participant membership operations, and group management endpoints (`backend-logic/verseArch/verseController.js:83-104`, `rora-frontend/src/blocks/features/chatBlock.jsx:521-760`, `backend-logic/verseArch/verseModel.js:840-843` plus the existing `dm_*` tables referenced there).
- Partially present / adaptable:
  - The service layer already has a contained scoping function for user-created verse chat keys, `scopeChatChannelKey({ verseId, channelKey, isPredefined })`, which prefixes user-created verse channels as `${verseId}:${channelKey}` (`backend-logic/verseArch/verseService.js:3291-3300`).
  - The current model can likely be extended rather than rewritten if the team treats the present room chat as the "message log" layer and adds room/channel entities on top.
- Missing but contained:
  - There is no room table, no channel table, no topic/theme object, no owner-invited private-room membership model, and no route schema for multiple rooms/channels. Current room chat is just `verse_type + channel_key` message rows plus a presence table (`backend-logic/verseArch/verseModel.js:846-1005`).
  - The current compiler hardcodes exactly one room route: `messages` with `kind: "room"` and `channelKey: "main"` (`backend-logic/verseArch/templateCompiler/compiler.cjs:145-164`).
- Missing and likely backend-heavy:
  - Discord-like room/channel behavior requires new persisted entities, likely at minimum:
    - `verse_chat_rooms`
    - `verse_chat_room_members`
    - optionally `verse_chat_channels` if rooms and channels are separate
    - plus owner/private access rules and topic metadata
  - There is a current contract asymmetry that should be treated as technical debt before expansion:
    - `getChatMessages` and `sendChatMessage` both accept `verseId` and can scope user-created room keys (`backend-logic/verseArch/verseService.js:6446-6488,6527-6618`)
    - ChatBlock does not send `verseId` in its room fetch/send requests (`rora-frontend/src/blocks/features/chatBlock.jsx:307-316,496-512`)
    - `heartbeatChatPresence`, `getChatSummary`, and `getActiveChatMembers` do not scope by `verseId` at all (`backend-logic/verseArch/verseService.js:6667-6827`)
  - Conclusion: Chat V2 is the clearest Claude Code / backend-heavy area in this audit.

Area 5 — Route/layout compiler readiness

- Existing now:
  - The renderer is already payload-and-route driven. `Verse.jsx` buckets features into declared regions, applies `regionOverride`, and mounts overlay blocks through `overlayOverride` (`rora-frontend/src/Verse.jsx:19-108,181-233`).
  - The layout primitives already support:
    - single-center grid with optional left/right collapse
    - stack
    - chat
    - panel
    - freeform
    - masonry
    (`rora-frontend/src/layout.jsx:6-149`)
- Partially present / adaptable:
  - One-region vs three-region is already feasible at renderer level because `GridLayout` computes columns dynamically from whether left/right regions actually have children (`rora-frontend/src/layout.jsx:6-60`).
  - Route-based feature residency is also already natural because `payload.routes` exists and `verseNav` already navigates between feed/profile/settings/messages while also layering section-specific overrides (`backend-logic/verseArch/templateCompiler/compiler.cjs:166-176`, `rora-frontend/src/verseNav.jsx:664-945,2024-2784`).
- Missing but contained:
  - The compiler cannot express those variations cleanly today because it only compiles `aesthetic_club` and hardcodes route shapes, feature sets, and layout types (`backend-logic/verseArch/templateCompiler/compiler.cjs:6-178`).
  - The validator allowlist only accepts `grid`, `stack`, `chat`, `freeform`, `panel`, `masonry`, and only the four regions `topbar`, `left`, `center`, `right` (`backend-logic/verseArch/templateCompiler/validator.cjs:6-8`).
- Minimum payload/schema additions required:
  - route schema should gain explicit layout presets or region presets instead of inferring them from template code
  - region occupancy should become builder/compiler-configurable rather than template-hardcoded
  - routes should be able to declare "feature lives in its own route" versus "feature lives in side region"

Area 6 — Builder/schema readiness

- Existing now:
  - The builder schema can express only verse identity, hero, accent color, tone, privacy, and three booleans for `boards`, `chat_room`, and `discovery_rail` (`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:3-35`).
  - The creation flow simply builds `builder_config` from those fields and posts it to `/verses/create` with `template_key: "aesthetic_club"` (`rora-frontend/src/pages/VerseCreatorFlow.jsx:108-143`).
- Partially present / adaptable:
  - Tone defaults already influence compiled feed layout style and chat atmosphere (`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:37-62`).
  - Admin updates already merge `builder_config`, recompile payload, validate, and patch verse rows (`backend-logic/verseArch/verseService.js:11114-11190`).
- Missing but contained:
  - Builder schema cannot express Feed V2 family choice, navbar slot composition, chat room/channel definitions, route layout choices, or drawer usage. None of those fields exist in the schema or allowlist (`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:3-35,64-99`).
  - Live preview does not exist in system terms. The "preview" is only a static hero card in the right rail of the creator flow, not a compiled Verse payload preview (`rora-frontend/src/pages/VerseCreatorFlow.jsx:363-374`).
- Minimum schema evolution:
  - add route/layout schema
  - add feed schema
  - add navbar slots schema
  - add chat room/channel schema
  - optionally add drawer schema
  - keep identity/hero/tone/privacy as the stable core
- Conclusion:
  - This is not a builder rewrite. It is a schema expansion plus a better preview surface. The live compiler path can stay if the schema broadens first.

Area 7 — My Verses + Browse Library current contracts

- Existing now:
  - My Verses renders as thin list rows for owned and joined verses, with "Invited" hardcoded to "No pending invites." (`rora-frontend/src/main/sections/VersesSection.jsx:1186-1250`).
  - Discover/Browse already uses a rich hero-card surface with dominant media, overlay copy, stats, join/like actions, and an adjacent recommendation column (`rora-frontend/src/main/sections/VersesSection.jsx:1256-1425`, `rora-frontend/src/main/main.css:6473-6892`).
  - The `/verses/mine` backend contract returns only `owned`, `joined`, and an empty `invited` array wrapper (`backend-logic/verseArch/verseService.js:11076-11089`).
- Partially present / adaptable:
  - My Verses can be remodeled into hero-card instance rows cleanly on the frontend because the design language for hero-driven cards already exists in the browse surface (`rora-frontend/src/main/sections/VersesSection.jsx:1271-1369`, `rora-frontend/src/main/main.css:6504-6892`).
  - Discover can be remodeled into row/shelf browsing on the frontend because the current discover screen already centralizes metadata and hero assets in one place.
- Missing but contained:
  - Owned/joined row data is sparse. The current My Verses RPC output is enough for list rows but not enough for richer hero-card rows with owner labels, weekly visits, likes, dominant imagery, and richer summaries unless those fields are either computed or joined in (`backend-logic/verseArch/verseService.js:11076-11089`, `backend-logic/verseArch/verseModel.js:2765-2768`).
- Missing and likely backend-heavy:
  - Browse stats are keyed to `verse_metadata` entries and refresh member counts from `verse_sub_accounts.versetype`, which maps predefined verse keys like `aesthetics`, not user-created verse instances (`backend-logic/roraArch/contracts/verseMetadataRegistry.js:213-233`).
  - Real per-instance fields for user-created verses would need aggregation from `verses`, `verse_memberships`, feed events, likes, and possibly a new visit metric. Right now `getBrowseStats()` is suitable for predefined verse shelves, not instance-level Verse System V2 hub cards (`backend-logic/roraArch/contracts/verseMetadataRegistry.js:250-307`).

Area 8 — Owner control panel redesign readiness

- Existing now:
  - The owner panel supports:
    - name
    - tagline
    - member count
    - active status
    - invite link
    - tone
    - access/privacy
    - moderation assist
    (`rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:18-202,218-392`)
  - The admin update path already supports merged `builder_config` plus governance and recompiles the verse on save (`backend-logic/verseArch/verseService.js:11114-11190`).
- Partially present / adaptable:
  - The overlay system can widen and restructure cleanly. `verseNav` already mounts owner panel overlays with shell width/height/maxHeight, and `Verse.jsx` can already honor arbitrary overlay sizing (`rora-frontend/src/verseNav.jsx:513-531`, `rora-frontend/src/Verse.jsx:181-233`).
  - That means the "wider than tall, sharper, more authoritative" part is mostly UI work.
- Missing but contained:
  - The panel still reads like a settings modal because its editable surface is narrow. There are no controls for:
    - route layout
    - feed family
    - navbar composition
    - drawer behavior
    - chat room definitions
    - feature route assignment
  - Those missing controls are not just UI omissions; they reflect missing builder/compiler schema.
- What exact admin-portal design pieces are safe to borrow:
  - thin 1px panel borders and black panel surfaces
  - uppercase eyebrow labels
  - header/action rows with strong horizontal organization
  - restrained toolbar/action density
  - sharp section cards rather than rounded consumer cards
  Evidence is only available from the built portal CSS bundle, not clean source modules: `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`.
- Product behaviors that need to change so it stops feeling weak:
  - stop auto-generating one invite as the defining action
  - promote panel sections around structure, access, discovery, chat, and governance
  - allow more than name/tagline/tone/privacy edits
  - keep current modal plumbing but use a wide control-plane layout instead of stacked inline rows

Area 9 — Theme/style contract

- Current public Rora language in implementation terms:
  - public Verse surfaces rely on `verse.css` tokens, route shells, overlay styling, drawer styling, and tone/data-theme switches (`rora-frontend/src/verse.css:4630-4679,6675-7025,7658-7706,14455-14710`)
  - main-hub surfaces rely on `main.css` for hero cards, discover columns, list rows, and settings drawer styling (`rora-frontend/src/main/main.css:2147-2160,2375-2389,6283-6892`)
- Current admin/control language in implementation terms:
  - the privilege portal bundle uses a black background, thin-line panels, uppercase eyebrow text, and terse panel-header/toolbar structures; however only compiled CSS is present (`backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css:1`)
- How to preserve both during redesign:
  - My Verses and Browse should stay in the public Rora visual language because they are discovery/navigation surfaces.
  - Owner control should borrow admin-panel grammar rather than public-card grammar.
  - The Verse surface itself should keep current tone/theme variables and not be visually re-skinned into the admin portal.
- Where styling is too scattered to trust blindly:
  - `rora-frontend/src/verse.css`
  - `rora-frontend/src/main/main.css`
  - `rora-frontend/src/index.css` through the creator flow
  - `backend-logic/priv-portal-dist/assets/index-CE6RmbHM.css`
  The implication is that V2 should define explicit target surfaces first, then restyle them deliberately instead of copying scattered existing selectors.

Area 10 — Invite/share bug trace

- Exact root cause:
  - The backend invite create endpoint returns `invite_url` built from `process.env.FRONTEND_URL` (`backend-logic/verseArch/verseService.js:11237-11244`).
  - The owner panel ignores that returned `invite_url`, stores the whole response in `invite`, and then derives its own URL as `${window.location.origin}/join/${invite.token}` (`rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:89-90,101-104`).
  - Copy/share then uses that frontend-derived URL only (`rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:106-112,286-290`).
- Classification:
  - This is a frontend/backend contract mismatch, not an invite-token-generation failure.
  - It is independently fixable before the larger redesign.
- Additional weakness:
  - `copyInvite()` assumes `navigator.clipboard.writeText()` succeeds and exposes no fallback or persistent error state (`rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx:106-112`).

Area 11 — System split recommendation

- A. frontend-only
  - My Verses hero-card remodeling using richer existing card language
  - Discover shelf/row browsing presentation, once target data fields are available
  - Owner panel width/layout redesign
  - Invite/share bug fix in owner panel response handling
  - Visual borrowing from admin portal bundle into owner panel
- B. frontend + compiler/schema
  - Navbar V2 slot composition
  - route/region choice in builder/compiler
  - feed family selection in builder/compiler
  - optional drawer declaration in builder/compiler
  - better live preview surface in creator flow
- C. backend/API/model required
  - Feed V2 content family + viewer semantics
  - new watch/read/shortform feed item APIs if viewer families split
  - per-instance My Verses/Browse stats and analytics
  - multi-room public/private chatrooms with owner-controlled membership/topics
- D. likely best for Claude Code
  - chat room/channel DB design and API expansion
  - feed API/data-model evolution for longform/shortform/watch/read families
  - any RLS or membership model changes attached to chat/private rooms
  - per-instance browse analytics aggregation if it touches multiple services/tables
- E. likely safe for Codex
  - owner panel redesign after contracts are fixed
  - invite/share bug fix
  - hub visual remodeling
  - compiler/schema wiring after architecture synthesis picks the exact schema
  - navbar slot-container implementation after schema is frozen

4. MINIMUM VIABLE RESTRUCTURE PLAN

- This can be done incrementally. A rewrite is not required.
- Phase 1: lock V2 contracts before coding.
  - Define Feed V2 item taxonomy and viewer taxonomy.
  - Define Navbar V2 slot schema.
  - Define Chat V2 room/channel/topic schema.
- Phase 2: extend compiler/builder without changing every surface at once.
  - Expand `builder_config`.
  - Expand template allowlist and compiler output.
  - Keep existing renderer and route system.
- Phase 3: add new frontend surfaces on top of the route system.
  - new feed card families
  - new focus viewers
  - navbar slots
  - owner panel redesign
  - hub redesign
- Phase 4: land backend-heavy pillars.
  - chat rooms/channels/private-room access
  - per-instance browse analytics
  - feed-family-aware APIs
- Phase 5: clean up independent contract bugs and debt.
  - invite/share mismatch
  - room-chat `verseId` scoping asymmetry between message vs presence/summary/member flows

5. TOOLING SPLIT RECOMMENDATION

- Codex
  - Safe for the frontend-heavy and compiler-adjacent parts after the new contracts are agreed:
    - My Verses/Browse UI remodel
    - owner panel redesign
    - invite/share bug fix
    - navbar slot-container implementation
    - creator-flow preview upgrades
- Claude
  - Best used for second-stage architecture synthesis and contract authoring:
    - finalize Feed V2 item schema
    - finalize viewer routing taxonomy
    - finalize Navbar V2 slot schema
    - finalize the incremental implementation order
- Claude Code
  - Best used for backend-heavy multi-table or cross-service expansion:
    - chat room/channel/topic model
    - feed API/data-model split for video/text families
    - per-instance browse analytics aggregation
    - any auth/RLS/membership work attached to private rooms or channel access

6. WHAT TO SEND BACK TO CHATGPT

- The current Verse stack is payload-driven and incrementally extensible, but Verse System V2 is not a simple UI pass. The biggest blockers are contract-level: FeedBlock still collapses everything into generic post/seed cards and one `OPEN_POST_FOCUS` viewer; Navbar only has left/right items plus title placement, not a typed slot schema; ChatBlock is still flat `channelKey` room chat and needs a real room/channel/topic model; My Verses and Browse need per-instance data if they are going to become rich instance cards instead of predefined-verse shelves.
- Direct implementation is possible only after three contracts are frozen: Feed V2 item/viewer schema, Navbar V2 slot schema, and Chat V2 room/channel schema. The renderer/route system is already capable enough to host this incrementally.
- Independent bug: invite sharing is a frontend/backend contract mismatch. Backend returns `invite_url`, but the owner panel ignores it and rebuilds the link from `window.location.origin`, so sharing can break on non-canonical hosts.
