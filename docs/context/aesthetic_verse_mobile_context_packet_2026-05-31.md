# Aesthetic Verse Mobile Context Packet

Date: 2026-05-31  
Audience: Claude Design / mobile product-design planning  
Scope: Reconnaissance and organization only. No implementation changes were made.  
Source of truth: local repo inspection under `/home/iamnaym0ri/projects/rora`.

## 1. Executive Summary

The Aesthetic Verse is implemented inside the generic Verse Runtime, not inside the Main app shell. It combines discovery/search, an embedding-ranked media feed, post focus, profile/board surfaces, direct messages, room chat, activity notifications, settings, and a tracker. The runtime is rendered by `rora-frontend/src/verseNav.jsx`, `rora-frontend/src/Verse.jsx`, the block registry in `rora-frontend/src/blocks/blockPayload.js`, and the styles in `rora-frontend/src/verse.css`.

The current repo has strong Main-app phone patterns and a phone-hardened Channel Hub recipe. Aesthetic Verse, however, appears to have a custom tablet experience rather than a completed phone experience. The clearest existing Aesthetic custom responsive mode is the tablet-only path toggled by `isAestheticTablet`, `body.is-aesthetic-tablet-ui`, Aesthetic tablet routes, bottom dock, tracker rail, drawers, tablet messages, tablet board, tablet viewer, and tablet profile/board view blocks.

On phones, Verse Runtime has a generic `.rora-verse-runtime.is-phone` marker, no-zoom form control guard, and generic overlay-to-bottom-sheet rules. Channel Hub has dedicated phone CSS under `verse-channel-hub.css` for `data-region-policy="four_region_chat"`. The predefined Aesthetic Verse does not currently have an equivalent phone-specific shell or navigation model. Any design blueprint should treat Aesthetic phone as a first-class product surface, not as a small CSS compression pass.

Backend coverage is broad. Existing APIs already support the major Aesthetic mobile jobs: feed, search, discovery, post creation/editing, post focus, likes/comments/saves, boards, profiles, follow requests, DMs, chat rooms, activity, tracker, settings, and media upload. The likely missing work is mostly frontend/product architecture: phone navigation, sheet hierarchy, media viewer behavior, chat/composer ergonomics, route restoration, and performance constraints. Backend work should be proposed only for new product requirements that the current endpoints cannot satisfy.

Important caution: this packet is repo-grounded but did not query the live production database. Database structure is inferred from service/model code, RPC calls, and route contracts. Live payload shape for the predefined Aesthetic Verse may include DB-seeded compiled data that is not fully represented as a durable repo migration.

## 2. Repo Map

Frontend runtime and shell files:

- `rora-frontend/src/verseNav.jsx` owns Verse Runtime route resolution, room/profile/settings fetches, Aesthetic tablet mode, route state, and intent handling.
- `rora-frontend/src/Verse.jsx` renders compiled payload regions, block layouts, route overrides, and generic overlays.
- `rora-frontend/src/verseContext.js` exposes runtime, manifest, capability, behavior, block mode, region policy, and support attachment hooks to blocks.
- `rora-frontend/src/layout.jsx` contains runtime layouts: grid, panel, chat, chat hub, stack, masonry, and freeform.
- `rora-frontend/src/blocks/blockPayload.js` maps payload feature types to React blocks.
- `rora-frontend/src/verse.css` contains generic Verse styles, Aesthetic feed/discovery/post/profile/board styles, tablet Aesthetic styles, and generic phone overlay rules.
- `rora-frontend/src/verse-channel-hub.css` contains the dedicated Channel Hub responsive/phone rules.
- `rora-frontend/src/main/MainShell.jsx`, `rora-frontend/src/main/main.css`, and `rora-frontend/src/main/mobile/*` contain Main-app mobile primitives that can be studied but should not be blindly imported into Verse.

Important Aesthetic frontend blocks:

- `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
- `rora-frontend/src/blocks/features/exploreBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
- `rora-frontend/src/blocks/features/overlays/postCuration.jsx`
- `rora-frontend/src/blocks/features/overlays/activityBlock.jsx`
- `rora-frontend/src/blocks/features/overlays/userDisplayOverlayBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletMessagesBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletBoardBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewerBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewProfileBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewBoardBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/seedAssetFocusBlock.jsx`

Backend files:

- `backend-logic/routes.js` mounts `app.use("/verses", verseController)`.
- `backend-logic/verseArch/verseController.js` defines Aesthetic, feed, search, DM, chat, profile, board, activity, tracker, settings, and post routes.
- `backend-logic/verseArch/verseService.js` holds business logic for Aesthetic feed/search/discovery, post creation, DMs, chat, boards, profiles, activity, tracker, media upload, embedding jobs, and settings.
- `backend-logic/verseArch/verseModel.js` wraps Supabase tables/RPCs for memberships, posts, feed features, search history, embedding jobs, seed assets, chat, DMs, activity, boards, and settings.
- `backend-logic/shared/mediaUpload.js` and `backend-logic/shared/storageUrl.js` handle Supabase media upload and public URL resolution.
- `backend-logic/shared/sharedModels.js` contains shared post RPC calls such as create/update/get/view.
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` and `backend-logic/verseArch/templateCompiler/compiler.cjs` define the self-verse Aesthetic Club compiler path.

Prior mobile/context reports worth keeping in view:

- `docs/reports/rora-current-frontend-mobile-context-2026-05-23.md`
- `docs/reports/mobile_phase7_verse_runtime_channel_hub_final_report_2026-05-24.md`
- `docs/reports/mobile_stability_native_feel_refinement_report_2026-05-25.md`
- `docs/reports/aesthetic-verse-data-outage-2026-05-19.md`
- `docs/reports/aesthetic-verse-data-alias-audit-2026-05-05.md`
- `docs/reports/aesthetic-channel-hub-compiler-handoff-2026-05-21.md`

## 3. Verse Runtime Architecture

Verse entry starts at `/verse/:verseName/*`. `verseNav.jsx` resolves the verse name through `/verses/resolve/:verseName`, enters it through `/verses/enter/:resolvedVerseId`, fetches rooms through `/verses/:id/rooms`, recipe state through `/verses/:id/recipeState`, and settings through `/verses/settings`. It then provides runtime data through `VerseContext.Provider` and renders route-specific `Verse` elements.

`Verse.jsx` is intentionally payload-driven. It receives a compiled payload, sorts features into layout regions, applies `routeState.regionOverride`, and renders each feature via `blockPayload.js`. It also renders `routeState.overlayOverride` as a generic overlay root/panel. The component stamps runtime design and behavior metadata onto `.verse-surface` with data attributes such as `data-theme`, `data-accent`, `data-block-mode`, `data-tone`, `data-archetype`, `data-style-profile`, `data-default-surface`, `data-region-policy`, `data-navigation-skin`, and `data-member-rail-layout`.

The runtime supports both predefined and self-verse modes. `useVerseRuntime()` exposes `userId`, `verseId`, `verseName`, `verseType`, `subaccountId`, `subaccount`, and `mode`. `useVerseBlockMode()` distinguishes `predefined` from `self_verse`. Blocks use `useVerseBehavior()` and related hooks to read compiled behavior settings without hard-coding all product decisions.

The current phone root marker is `.rora-verse-runtime.is-phone`, applied by `verseNav.jsx` using `useMobileViewport()`. It is explicitly separate from Main's `.main-shell-root.is-phone`. Generic phone CSS for Verse Runtime lives in `verse.css`; Channel Hub phone rules live separately in `verse-channel-hub.css`.

## 4. Aesthetic Verse Product Model

Aesthetic Verse is a media/social product surface built around taste discovery and community interaction. Its current product jobs are:

- Discover aesthetic categories, seeds, and search suggestions.
- Browse an embedding-ranked media feed.
- Open focused posts with media, comments, likes, saves, related content, and profile links.
- Create and edit posts with staged media curation.
- View profiles, expanded profiles, boards, and saved collections.
- Send DMs and group DMs.
- Enter chat rooms and global chat.
- Read activity notifications and respond to follow requests.
- Search users and content from the nav bar.
- Track aesthetic/taste state through the tracker surface.
- Manage settings and profile media.

The product model is both global/predefined and self-verse-aware. `verseService.js` defines `AESTHETIC_VERSE_TYPE = "aesthetics"` and aliases such as `aesthetic-global`, `aesthetics-global`, and `global`. The self-verse Aesthetic Club template uses related blocks and behaviors, but it compiles from recipe settings and may not match the predefined live Aesthetic payload exactly.

The feed is not just chronological. The backend scores posts using embeddings, seed text/tags, aesthetic vectors, user taste profiles, recency, popularity, social signals, and impression penalties. Search can update search history and taste profile state. Discovery suggestions are personalized from active canonical aesthetics and fallback pools.

## 5. Current Aesthetic Verse Layout

Desktop/tablet baseline:

- Payload regions are rendered into layout buckets such as topbar, left, center, right, overlay, drawer, and footer depending on layout type.
- Common Aesthetic desktop shape appears to be a top navigation/search bar, discovery or category content, central Aesthetic feed, profile/board/chat side surfaces, and overlays for deeper actions.
- The generic grid/panel CSS in `verse.css` uses fixed region columns and scrollable region panels.

Aesthetic tablet mode:

- `verseNav.jsx` detects `normalizedVerseName === "aesthetics"` plus tablet viewport and sets `isAestheticTablet`.
- It toggles `body.is-aesthetic-tablet-ui`.
- It routes tablet sections such as feed, explore, messages, profile, board, viewer, viewProfile, and viewBoard through a center override.
- It renders `AestheticTabletBottomDock` and `AestheticTabletTrackerRail`.
- Tablet-specific blocks include Aesthetic tablet messages, board, viewer, view profile, and view board.
- Tablet CSS in `verse.css` includes bottom dock, discovery drawers, backdrop, tracker rail, tablet section shells, tablet messages, board shelf/detail, viewer stream, and view profile/board surfaces.

Phone baseline:

- The runtime root can mark phone view with `.rora-verse-runtime.is-phone`.
- Generic runtime overlay panels become bottom sheets at phone width.
- Generic form controls are guarded at 16px to avoid mobile focus zoom.
- Channel Hub has a dedicated single-column phone experience.
- Aesthetic predefined phone does not show the same level of dedicated shell/navigation work in the inspected files.

## 6. Frontend Component Inventory

Core runtime:

| Component/File | Role | Mobile relevance |
| --- | --- | --- |
| `verseNav.jsx` | Runtime resolver, router, route state, intent dispatcher, Aesthetic tablet shell | Primary place where phone navigation/intents would be coordinated |
| `Verse.jsx` | Payload renderer, region overrides, overlays | Existing overlay pipeline can become phone sheets if scoped carefully |
| `layout.jsx` | Region layout components | Current grid/panel layouts are desktop-first and need phone strategy |
| `verseContext.js` | Runtime and behavior hooks | Mobile blocks should use existing context rather than new globals |
| `blockPayload.js` | Feature type to component registry | New mobile-specific blocks would need registry entries if chosen |

Aesthetic/content blocks:

| Component/File | Role | Mobile relevance |
| --- | --- | --- |
| `aestheticDiscovery.jsx` | Discovery cards, search, search history, seed generation | Needs phone-first search/discovery entry point |
| `feedBlock.jsx` | Shared feed fetch/render, infinite scroll, events | Core phone feed, performance-sensitive |
| `aestheticFeedBlock.jsx` | Aesthetic wrapper around FeedBlock with toolbar, hide mode, tablet discovery drawer | Likely phone home surface starting point |
| `exploreBlock.jsx` | Explore/taste/trending/emergent blocks | Could become a tab/sheet rather than a region |
| `postFocusBlock.jsx` | Focused post, comments, likes, saves, related content | Needs full-screen or sheet mobile treatment |
| `seedAssetFocusBlock.jsx` | Seed asset detail | Needs same media/detail pattern as post focus |
| `postCuration.jsx` | Staged media composer | Needs keyboard/media-safe mobile composer |
| `activityBlock.jsx` | Notification inbox and follow request actions | Current popover sizing is desktop/tablet-oriented |
| `userDisplayOverlayBlock.jsx` | Profile overlay with posts/boards/follow/message | Needs full-screen profile stack or sheet hierarchy |
| `AestheticProfile*.jsx` | Current/expanded profile surfaces | Can inform phone profile design |
| `aestheticTablet*.jsx` | Tablet-only messages, board, viewer, profile/board detail | Useful reference but not a phone solution |

Communication blocks:

| Component/File | Role | Mobile relevance |
| --- | --- | --- |
| `chatBlock.jsx` | Room chat and DM chat, attachments, polling, presence, read markers | Needs keyboard-safe composer and thread stack |
| `dmThreadBlock.jsx` | DM list, group creation/deletion, tablet global chat row | Needs phone inbox/DM stack design |
| `chatLobbyBlock.jsx` / room-related blocks | Room discovery/lobby surfaces | Needs phone room selection affordance if rooms remain prominent |

Navigation:

| Component/File | Role | Mobile relevance |
| --- | --- | --- |
| `navBarBlock.jsx` | Nav title, search, activity count, user/content search, settings/profile/exit slots | Could become phone topbar/search sheet, but current slot layout is not phone-specific for Aesthetic |
| `AestheticTabletBottomDock` in `verseNav.jsx` | Tablet dock for Aesthetic sections | Provides section taxonomy, not directly phone-ready |
| Main mobile primitives under `main/mobile/*` | Bottom sheets, action sheets, overlay stack, keyboard inset, mobile viewport | Useful implementation patterns, but Main chrome should remain separate |

## 7. Intent / Navigation Map

| Intent | Current behavior source | Current destination/effect | Mobile design implication |
| --- | --- | --- | --- |
| `FOCUS_AESTHETIC` | `verseNav.jsx` | Navigates to `aesthetic/:id` | Decide whether phone opens a feed filter, detail page, or explore stack |
| `SET_AESTHETIC_FILTER` | `verseNav.jsx`, discovery block | Sets `routeState.aestheticFilter`, clears feed seed/post focus/explore state | Core filter chip/state model for phone feed |
| `SET_FEED_SEED` | `verseNav.jsx`, search/explore | Sets seed text/tags/id, clears aesthetic filter | Search-driven feed state needs visible phone affordance |
| `CLEAR_FEED_SEED` | `verseNav.jsx` | Clears seed and returns feed to default state | Needs easy reset in phone feed header |
| `OPEN_EXPLORE` | `verseNav.jsx` | Tablet navigates to explore; desktop opens center override | Phone should choose tab, page, or sheet |
| `CLOSE_EXPLORE` | `verseNav.jsx` | Restores previous center/feed state | Phone back behavior must preserve feed seed/filter |
| `OPEN_POST_MODAL` | `verseNav.jsx` | Opens `postCuration` overlay with create/update/get endpoints | Phone composer likely should be full-screen or staged sheet |
| `POST_CREATED` | `verseNav.jsx` | Refreshes feed via nonce and closes overlay | Phone should show created post or return to feed predictably |
| `OPEN_POST_FOCUS` / `OPEN_POST` | `verseNav.jsx` | Opens `postFocus` center override, updates `postFocus` route state | Phone likely needs full-screen media/detail route-like stack |
| `CLOSE_POST_FOCUS` | `verseNav.jsx` | Restores prior center override or feed | Phone back/close should restore scroll/filter |
| `OPEN_USER_OVERLAY` | `verseNav.jsx` | Tablet may navigate to viewProfile; desktop opens user display overlay | Phone should decide full-screen profile vs sheet |
| `OPEN_PROFILE` | `verseNav.jsx` | Routes to profile surface | Phone may map to personal profile tab |
| `OPEN_PROFILE_EXPANDED` | `verseNav.jsx` | Opens expanded profile detail | Phone profile stack needs posts/boards/follow actions |
| `PROFILE_EXPANDED_GO_TO_POST` | `verseNav.jsx` | Opens selected profile post focus | Phone needs viewer-to-post transition |
| `OPEN_PRIVATE_MESSAGES` | `verseNav.jsx` | Opens messages/DM surface | Phone needs inbox tab/stack |
| `OPEN_DM_THREAD` | `verseNav.jsx`, DM blocks | Opens selected DM chat | Phone should navigate from thread list to chat view |
| `LEAVE_DM_THREAD` | `verseNav.jsx`, chat block | Leaves current DM detail | Phone back returns to thread list |
| `OPEN_CHAT_ROOM` / `ENTER_CHAT_ROOM` | `verseNav.jsx`, chat/DM blocks | Opens room chat | Phone room selector needs clear placement |
| `LEAVE_CHAT_ROOM` | `verseNav.jsx`, chat block | Leaves room chat state | Phone back returns to messages or room list |
| `OPEN_ACTIVITY_OVERLAY` | `verseNav.jsx`, navbar | Opens `activity` overlay as popover | Phone should be full-screen inbox or bottom sheet |
| `OPEN_AESTHETIC_TRACKER` | `verseNav.jsx` | Opens tracker overlay/rail state | Phone needs decide whether tracker is a tab, chip, or sheet |
| `OPEN_BOARD_CREATION` | `verseNav.jsx`, post/profile blocks | Opens board creation overlay | Phone board creation should avoid nested sheets |
| `BOARD_CREATED` | `verseNav.jsx` | Refreshes board/profile state | Phone should route to new board or return contextually |
| `BOARD_CONTENT_UPDATED` | `verseNav.jsx` | Refreshes board content and associated state | Phone saved-state feedback matters |
| `OPEN_AESTHETIC_TABLET_*` | `verseNav.jsx`, tablet blocks | Tablet-only section/viewer/profile/board behavior | These can inspire phone flows but are not phone contracts |
| `OPEN_COMMAND_PANEL` | `Verse.jsx` keyboard shortcut | Cmd/Ctrl+K opens command panel | Mostly desktop; phone likely needs visible entry if command panel matters |

## 8. Backend/API Map

| API route | Controller/service area | Used for | Mobile readiness notes |
| --- | --- | --- | --- |
| `GET /verses/resolve/:verseName` | Runtime | Resolve route slug/name | Required before any phone runtime route |
| `POST /verses/enter/:verseId` | Runtime | Enter verse and fetch runtime payload | Preserve request/response contract |
| `GET /verses/:id/rooms` | Runtime/chat | Load rooms | Needed for chat room picker |
| `GET /verses/:id/recipeState` | Runtime/self-verse | Load recipe state | Mostly self-verse/Channel Hub |
| `GET /verses/settings` | Settings | Load verse settings | Used by discovery/feed/profile media/settings |
| `GET /verses/aesthetic/discovery` | Discovery | Personalized Aesthetic suggestions | Good for phone explore/search entry |
| `GET /verses/feed` | Feed | Ranked feed items and cursor | Core phone feed endpoint |
| `GET /verses/feed/item` | Post focus | Detailed post item | Core phone post detail |
| `GET /verses/feed/seed-item` | Seed asset focus | Seed asset detail | Needed for editorial seed flows |
| `POST /verses/feed/event` | Feed events | View/open/hide impressions | Preserve for ranking quality |
| `POST /verses/feed/seed-event` | Seed asset events | Seed asset view/open/hide | Preserve for seed ranking |
| `GET /verses/search/history` | Search | Search history | Used by discovery and navbar |
| `POST /verses/search/submit` | Search | Submit query, create feed seed, update taste | Core phone search endpoint |
| `DELETE /verses/search/history/:id` | Search | Delete saved query | Needed if history remains visible |
| `GET /verses/aesthetics/explore` | Explore | Taste/trending/emergent data | Candidate phone Explore tab |
| `POST /verses/aesthetic/posts/create` | Composer | Create post with multipart media | Needs mobile upload UX, backend already exists |
| `POST /verses/aesthetic/posts/update` | Composer | Update post with multipart media | Edit UX if supported on phone |
| `GET /verses/aesthetic/posts/get` | Composer | Fetch post for edit | Contract already used by composer |
| `POST /verses/posts/:postId/like` | Post | Like/unlike | Used by feed/post/profile |
| `GET /verses/posts/:postId/comments` | Comments | Load comments | Phone detail/comments surface |
| `POST /verses/posts/:postId/comments` | Comments | Add comments/replies | Needs keyboard-safe comment composer |
| `GET /verses/posts/:postId/saves` | Boards/saves | Save state/options | Used by post focus |
| `POST /verses/posts/:postId/view` | Post analytics | Record view | Preserve on phone post open |
| `GET /verses/posts/:postId/watch` | Post watch | Watch metadata | If watch/video path is used |
| `GET /verses/users/search` | User search | User search and mention-like flows | Used by navbar and group management |
| `GET /verses/users/subacc/:subAccId` | Profile | Profile detail | Phone profile stack |
| `GET /verses/users/subacc/:subAccId/posts` | Profile posts | User post grid/list | Phone profile content |
| `GET /verses/users/subacc/:subAccId/connections` | Profile | Followers/following | Phone profile detail |
| `POST /verses/users/follow/toggle` | Follow | Follow/unfollow/request | Mobile profile actions |
| `POST /verses/users/follow/request/respond` | Activity/profile | Accept/reject follow request | Activity inbox |
| `GET /verses/dm/threads` | DM | List DMs/group DMs | Phone messages entry |
| `POST /verses/dm/thread` | DM | Create/open DM thread | Used by profile message action |
| `GET /verses/dm/messages` | DM | Load DM messages | Phone chat detail |
| `POST /verses/dm/message` | DM | Send DM message, supports attachments | Needs mobile file handling |
| `POST /verses/dm/read` | DM | Mark DM read | Preserve on thread open |
| `POST /verses/dm/thread/delete` | DM | Delete thread | Phone destructive action sheet |
| `POST /verses/dm/group/members/add` | DM groups | Add members | Phone group management if exposed |
| `POST /verses/dm/group/members/remove` | DM groups | Remove members | Phone group management if exposed |
| `POST /verses/dm/group/leave` | DM groups | Leave group | Phone group management if exposed |
| `GET /verses/chat/messages` | Room chat | Load room messages | Phone room chat |
| `POST /verses/chat/send` | Room chat | Send message, supports attachments | Needs keyboard/file UX |
| `POST /verses/chat/presence/heartbeat` | Room chat | Presence heartbeat | Preserve if room presence visible |
| `GET /verses/chat/summary` | Chat | Global/room summary | Used by tablet messages |
| `GET /verses/chat/active` | Chat | Active members | Useful if phone room roster is designed |
| `GET /verses/activity` | Activity | Notification feed | Phone activity inbox |
| `GET /verses/activity/unread-count` | Activity | Navbar unread badge | Phone topbar/badge |
| `POST /verses/activity/read` | Activity | Mark read | Preserve |
| `POST /verses/activity/read-all` | Activity | Mark all read | Could be phone menu action |
| `POST /verses/activity/unread` | Activity | Mark unread | Selection mode action |
| `POST /verses/activity/delete` | Activity | Delete activity | Selection mode action |
| `GET /verses/boards` | Boards | Board list/profile boards | Phone boards |
| `GET /verses/boards/my-saves` | Boards | Save destinations | Post save sheet |
| `GET /verses/boards/:boardId` | Boards | Board detail | Phone board detail |
| `POST /verses/boards` | Boards | Create board | Board creation sheet |
| `PATCH /verses/boards/:boardId` | Boards | Edit board | Board edit sheet |
| `DELETE /verses/boards/:boardId` | Boards | Delete board | Destructive confirmation |
| `POST /verses/boards/:boardId/items` | Boards | Save post to board | Post save action |
| `DELETE /verses/boards/:boardId/items/:postId` | Boards | Remove post from board | Board/post save state |
| `GET /verses/aesthetic/tracker` | Tracker | Aesthetic tracker data | Phone tracker decision needed |
| `POST /verses/aesthetic/tracker/refresh` | Tracker | Refresh tracker | Phone action if tracker exposed |
| `POST /verses/settings/profile-media` | Settings/media | Upload profile/banner media | Mobile profile edit/settings |
| `PATCH/PUT /verses/settings` | Settings | Update verse/profile settings | Preserve current schema |

## 9. Database / Data Model Summary

The following tables/RPC surfaces are inferred from `verseModel.js`, `verseService.js`, and shared model calls:

- Identity/membership: `verse_sub_accounts`, `verse_memberships`, owner/member role fields, subaccount profile media/settings.
- Posts: `rora_posts`, shared post RPCs such as `create_verse_post`, `update_verse_post`, `get_verse_post`, and `recordPostView`.
- Likes/comments/saves: `rora_post_likes`, comment-related RPC/model calls, `verse_boards`, `verse_board_items`.
- DMs: `dm_threads`, `dm_members`, `dm_messages`.
- Room chat: `verse_chat_messages`, `verse_chat_presence`, `verse_chat_rooms`, `verse_chat_channels`, `verse_chat_channel_reads`, `verse_chat_room_members`.
- Feed ranking: `verse_feed_post_features`, `verse_feed_user_profiles`, `verse_feed_events`, `verse_feed_impressions`.
- Aesthetic seeds: `verse_aesthetics_seed`.
- Search: `verse_search_history`.
- Embeddings/jobs: `verse_embedding_jobs`, seed embedding tables/jobs such as `verse_seed_assets`, `verse_seed_asset_features`, `verse_seed_embedding_jobs`.
- Activity: `verse_activity_events` and activity rollup RPC/model helpers.
- Moderation/audit/support/control: `verse_moderation_reports`, `verse_moderation_actions`, `verse_audit_events`, channel access request/support-related tables in the broader Verse architecture.
- Recipe/control state: `verse_recipe_instances`, `verse_setup_tasks`, `verse_invites`, channel pins/access/dismissed suggestion state.

Database caution: no live Supabase schema query was performed for this packet. Treat the table list as code-derived. If Claude Design proposes schema changes, engineering should first verify live schema and whether a durable migration file is required under the repo rules.

## 10. Media / Storage / Embeddings

Media upload:

- `backend-logic/shared/mediaUpload.js` uploads to Supabase storage bucket `SUPABASE_MEDIA_BUCKET || "rora-media"`.
- `uploadToBucket()` returns a public URL and object key.
- `backend-logic/shared/storageUrl.js` resolves storage object keys back to public URLs and can append cache busters.
- `createAestheticPost()` parses multipart `meta` and `media` files. New media is uploaded under a folder shaped like `verse/${verseType}/posts/${userId}`. Existing media URLs from edit mode can be preserved.
- Chat attachments use a shared upload path and have a fallback to local `uploads/chat/...` if bucket upload fails.

Media model implications:

- Posts can include multiple image/video media objects.
- Composer supports staged media selection and preview through local object URLs.
- Feed cards and post focus normalize media from both uploaded posts and editorial seed assets.
- A mobile design needs a clear rule for mixed image/video galleries, pinch/zoom expectations, video controls, save/share placement, and failure states for legacy or missing media URLs.

Embeddings/ranking:

- Feed ranking uses CLIP/query embeddings, aesthetic vectors, user taste vectors, keyword fallback vectors, recency, popularity, social affinity, and impression penalties.
- Search submission can update `verse_search_history`, `verse_feed_user_profiles`, and embedding jobs.
- `verse_embedding_jobs` and seed embedding job tables are part of the pipeline.
- Aesthetic discovery uses canonical/emergent aesthetics from `verse_aesthetics_seed` and personalized user taste where possible.

Mobile implication: view/open/hide/search events should remain wired on phone. Removing these event calls would degrade ranking quality and personalization.

## 11. Current Mobile / Responsive State

Confirmed existing mobile pieces:

- Main app has a dedicated phone shell rooted at `.main-shell-root.is-phone`.
- Main mobile primitives include `useMobileViewport`, `useKeyboardInset`, `MobileActionSheet`, `MobileBottomSheet`, `MobileOverlayStack`, mobile topbar/dock, and mobile search sheet.
- Verse Runtime has a separate phone marker `.rora-verse-runtime.is-phone`.
- Generic Verse Runtime phone CSS includes safe loading, no-zoom controls, and generic modal/popover panels becoming bottom sheets.
- Channel Hub has phone-specific layout in `verse-channel-hub.css` scoped to `[data-region-policy="four_region_chat"]`, including single-column conversation, hidden side rails, keyboard-safe composer, bottom-sheet overlays, and touch row density.
- Aesthetic has a custom tablet UI: bottom dock, tracker rail, discovery drawers, tablet messages, board, viewer, viewProfile, and viewBoard.

Likely incomplete for predefined Aesthetic phone:

- No dedicated Aesthetic phone bottom navigation was found.
- No phone-specific Aesthetic section router equivalent to the tablet section model was found.
- No phone-specific Aesthetic feed/discovery/search shell was found beyond generic runtime/overlay rules.
- Post focus, user display, activity, boards, composer, chat, and DMs appear to rely on desktop/tablet blocks plus generic responsive CSS.
- Channel Hub phone hardening is scoped to the Channel Hub region policy and should not be assumed to cover predefined Aesthetic surfaces.

## 12. Existing Rora Mobile Patterns to Reuse

Reuse as patterns, not as direct product chrome:

- Runtime-owned root markers: Main and Verse deliberately use different phone roots. Aesthetic should keep Verse ownership.
- `useMobileViewport()` and `useKeyboardInset()` already work in the runtime.
- `MobileBottomSheet`, `MobileActionSheet`, and `MobileOverlayStack` demonstrate sheet behavior, scroll locking, and keyboard-aware patterns.
- Main phone topbar/search/inbox/settings placement can inform density and interaction, but Aesthetic should keep its own identity.
- Channel Hub phone CSS shows how to collapse multi-region Verse layouts into a full-bleed single-column conversation while keeping payload and API contracts unchanged.
- Main mobile visual tests and Channel Hub Phase 7 tests show the verification approach: viewport-specific Playwright specs, direct URL checks, no Main chrome leakage inside Verse Runtime, and keyboard/no-zoom assertions.

Do not reuse blindly:

- Main's five-slot bottom dock should not be inserted into Verse Runtime.
- Main section state should not be moved into Verse route state or vice versa.
- Channel Hub's operational chat-first layout should not dictate Aesthetic's media-first product hierarchy.

## 13. Mobile Design Constraints

Architecture constraints:

- Preserve `/verse/:verseName/*` route contracts unless the task explicitly requires changes.
- Preserve existing API request/response contracts.
- Keep Main and Verse Runtime separate.
- Use `VerseContext`/runtime behavior rather than global Main state.
- Avoid backend changes unless a mobile product requirement cannot be met by existing endpoints.
- If backend changes are needed, reuse existing validation and rate-limit patterns.

Interaction constraints:

- Phone navigation needs one clear hierarchy for feed, explore/search, messages, profile/boards, activity, compose, and tracker.
- Avoid nested modal/sheet dead ends. Post focus, profile, saves, comments, and board creation can easily stack too deeply.
- Keyboard-safe chat, comments, search, and composer are mandatory.
- All text inputs must stay at 16px or higher on phone to avoid iOS zoom.
- Feed scroll position should survive closing post focus, profile, comments, search, and compose where possible.
- Direct URLs such as `/verse/aesthetics/feed`, `/messages`, `/profile`, and post/activity deep-link state should restore sensible mobile state.

Visual constraints:

- Aesthetic is media-first; avoid squeezing desktop side rails into phone.
- Use full-screen or full-width surfaces for media inspection.
- Avoid tiny side panels, nested cards, and region columns on phone.
- Keep tap targets touch-sized.
- Keep safe-area and keyboard inset handling.
- Do not let overlays overflow the viewport or hide primary close/back actions.

Data constraints:

- Preserve feed/search/impression event calls.
- Preserve privacy/follow gates on profiles and posts.
- Preserve moderation/report/support hooks where they already exist.
- Preserve existing media upload limits and multipart behavior.
- Avoid product designs that require unbounded media preloading on feed scroll.

## 14. Potential Missing Systems / Mobile-Relevant Gaps

Mostly frontend/product gaps:

- Dedicated Aesthetic phone navigation shell.
- Phone section mapping for feed, explore/search, messages, profile, board, activity, tracker, and compose.
- Full-screen post focus/media viewer suitable for image/video galleries.
- Phone comments drawer or detail mode.
- Phone profile stack with posts, boards, connections, message/follow actions, and privacy gates.
- Phone board browsing and save-to-board flow.
- Phone composer flow for staged media, metadata, visibility, content warning, and edit mode.
- Phone activity inbox with follow-request actions and post/profile routing.
- Phone DM and room chat stack with thread list, room picker, attachments, read state, and group management.
- Phone search model that reconciles user search, content search, history, and seed/filter state.
- Clear close/back behavior across feed seed, aesthetic filter, explore, post focus, profile, board, messages, and activity.
- Performance strategy for media feed, masonry, and focused media on constrained devices.

Potential backend or contract gaps only if product requires them:

- Dedicated mobile-only payload surfaces or route hints.
- New analytics events for phone-specific interactions.
- Offline upload/retry or background upload progress.
- More granular media metadata for pinch/zoom/video variants.
- Moderation/support/admin tools for predefined Aesthetic if they are expected in the phone surface.
- Avatar/3D identity systems if the postponed avatar work becomes active.

Specific mismatch to verify:

- The self-verse Aesthetic Club compiler appears to include older discovery behavior endpoint names such as `/verses/aesthetic/history` and `/verses/aesthetic/search`, while the current discovery component defaults to `/verses/search/history`, `/verses/search/submit`, and `/verses/aesthetic/discovery`. Verify actual compiled payload behavior before designing self-verse Aesthetic mobile around discovery/search contracts.

## 15. Risks / Fragile Areas

- Route state complexity: `verseNav.jsx` coordinates many overrides, return states, tablet paths, post focus restoration, and overlay states. Phone routing should be designed before implementation to avoid accidental state regressions.
- Overlay stacking: post focus, profile, comments, saves, board creation, activity, and composer can nest. The current generic overlay pipeline may need a stricter phone stack policy.
- Feed performance: A media-heavy infinite feed plus masonry behavior can become expensive on phone.
- Media inconsistency: posts and seed assets normalize media from different origins; some legacy URLs or storage paths may behave differently.
- Embedding freshness: ranking quality depends on search/feed events, taste vectors, and embedding jobs. UI should not bypass event calls.
- Chat polling: chat/DM blocks poll and send read/presence updates. Mobile tab switching and backgrounding may need careful behavior.
- Keyboard behavior: Channel Hub has a proven phone composer path; predefined Aesthetic chat/comments/composer should be checked independently.
- CSS scope: Aesthetic tablet CSS uses global `body.is-aesthetic-tablet-ui`; phone CSS should avoid leaking across Main or non-Aesthetic Verse surfaces.
- Payload variability: predefined Aesthetic and self-verse Aesthetic Club may not share identical payloads, routes, or behavior settings.
- Tests: existing mobile visual tests focus Main and Channel Hub. Aesthetic phone likely needs new route mocks and direct URL tests.

## 16. Claude Design Questions / Decision Points

Product hierarchy:

- What are the primary phone tabs or destinations: Feed, Explore/Search, Messages, Profile, Boards, Activity, Compose, Tracker?
- Is compose a persistent primary action or contextual action from feed/profile/board?
- Should Explore be its own destination, a search-first sheet, or a feed header expansion?
- Is the tracker a lightweight chip/sheet or a dedicated screen?

Navigation and restoration:

- Should post focus be route-like full-screen state or a bottom sheet?
- Should profile open as a full-screen stack or sheet from feed/post?
- How should back behave from comments, saves, boards, profile, and messages?
- Which direct URLs must be first-class on phone?

Media:

- Should image/video open in an immersive viewer separate from post metadata?
- What is the minimum viable gallery behavior for multi-media posts?
- Where do save, share, like, comment, and more actions live in the media view?

Search/discovery:

- Should phone search default to content search, user search, or a segmented mode?
- How visible should search history be?
- How does a feed seed/filter present in the feed after search?

Messaging:

- Are DMs and room chat peers in one Messages tab, or separate entry points?
- Should global chat be pinned as the first row, as in tablet messages?
- How much group management is required on phone?

Profile/boards:

- Should boards be part of profile, a separate tab, or both?
- Is save-to-board a quick action sheet or a full board picker page?
- Which private-account states need bespoke phone designs?

Implementation boundaries:

- Should phone use new mobile-specific blocks, existing blocks with CSS, or existing blocks plus phone route overrides?
- Is the Aesthetic phone shell predefined-only first, or should it cover self-verse Aesthetic Club too?
- Does Claude Design need to provide states for loading, empty, error, private, restricted, no media, upload failure, and offline/slow network?

## 17. Recommended Blueprint Scope for Claude Design

Recommended scope:

- Design Aesthetic Verse phone as its own Verse Runtime product surface.
- Keep Main mobile chrome out of Aesthetic Verse.
- Reuse existing runtime concepts: route state, intents, overlays, behavior settings, feed/search events, and block contracts.
- Define a phone section model before detailed screens.
- Cover these phone screens/states at minimum:
  - Feed home with active seed/filter state.
  - Explore/search with content/user modes and history.
  - Post focus with media, comments, related content, like/save/share/more actions.
  - Composer create/edit flow with media staging and metadata.
  - Messages entry with DMs, global/room chat, and chat detail.
  - Activity inbox with follow request and post/profile routing.
  - Own profile and other-user profile.
  - Boards list/detail and save-to-board.
  - Tracker access.
  - Settings/profile media if expected on phone.
  - Loading, empty, error, private/restricted, and upload failure states.

Recommended implementation direction to validate after design:

- Start with a frontend-only Aesthetic phone shell in Verse Runtime if existing endpoints satisfy the design.
- Prefer route/intent reuse over new backend APIs.
- Use phone-scoped CSS under `.rora-verse-runtime.is-phone` plus an Aesthetic-specific marker, not broad global selectors.
- Consider adding mobile-specific Aesthetic block wrappers only where the desktop/tablet block shape is structurally wrong for phone.
- Add Playwright mobile visual tests for direct URLs, feed-to-post restoration, search seed state, composer sheet, messages/chat keyboard, profile, boards, and activity.

Out of scope unless explicitly requested:

- Changing feed ranking algorithms.
- Changing Supabase architecture.
- Replacing post/profile/board API contracts.
- Merging Main app navigation into Verse Runtime.
- Building new avatar/3D systems.
- Reworking self-verse compiler contracts without verifying live payload impact.

## 18. Appendix: Commands / Search Terms Used

Repo/file discovery:

- `git status --short`
- `ls`
- `sed -n ... docs/parking2.md`
- `rg --files`
- `rg -n "aesthetic|Aesthetic|isAestheticTablet|is-phone|four_region_chat|postFocus|postCuration|activity"`
- `rg -n "router\\.|/verses|aesthetic|feed|dm|chat|boards|activity|tracker|settings" backend-logic/verseArch`

Frontend files inspected:

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseContext.js`
- `rora-frontend/src/layout.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/main/mobile/useMobileViewport.js`
- `rora-frontend/src/main/mobile/useKeyboardInset.js`
- `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`
- `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
- `rora-frontend/src/blocks/features/exploreBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
- `rora-frontend/src/blocks/features/overlays/postCuration.jsx`
- `rora-frontend/src/blocks/features/overlays/activityBlock.jsx`
- `rora-frontend/src/blocks/features/overlays/userDisplayOverlayBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/seedAssetFocusBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletMessagesBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletBoardBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewerBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewProfileBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletViewBoardBlock.jsx`

Backend files inspected:

- `backend-logic/routes.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/shared/mediaUpload.js`
- `backend-logic/shared/storageUrl.js`
- `backend-logic/shared/sharedModels.js`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`

Prior reports inspected:

- `docs/reports/mobile_phase7_verse_runtime_channel_hub_final_report_2026-05-24.md`
- `docs/reports/rora-current-frontend-mobile-context-2026-05-23.md`
- `docs/reports/mobile_stability_native_feel_refinement_report_2026-05-25.md`

Validation notes:

- The worktree was already dirty before this reconnaissance pass. Pre-existing modified files included `.claude/settings.local.json`, `docs/parking2.md`, multiple `rora-frontend/src/main/*` mobile files, `rora-frontend/src/verseNav.jsx`, `rora-frontend/src/verse.css`, and several untracked mobile report files under `docs/reports`.
- This pass intentionally created only `docs/context/aesthetic_verse_mobile_context_packet_2026-05-31.md`.
- No tests were run because the requested work was documentation-only and no runtime source was changed.
