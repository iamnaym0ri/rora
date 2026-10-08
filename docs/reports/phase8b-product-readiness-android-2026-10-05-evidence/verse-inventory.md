# Verse + Command Panel inventory (prepared for stage 3, read-only survey)

## C7 refresh — 8 October 2026

Rechecked against client C `f489267a4a880f18618bd6e473f41e50339fa352`. This remains preparation, not Verse acceptance. The original source survey and line references below remain historical.

- Diffed the surveyed `20480424` against C for Verse generation, hub/entry helpers, profile library/activity, renderer blocks, command providers, Verse shell/navigation/configs and backend Verse/moderation code. Only the Command Panel design-image pending UI and its helper changed in those application paths. It now distinguishes checking, human review and refusal and keeps the current live image while a replacement is screened (C6 media-safety contract). Include owner/non-owner old-asset visibility, post-release replacement and refusal recovery in later design-image acceptance; A9 fixtures remain server-coordinated.
- C7 changes Main send recovery, finite-index Back and cold-start reconnect. The local shared-card → Verse → Back check preserves the reading anchor; the old A16 offset remains an exact-R native retest. Risk R1 below is historical, partly addressed by Back hardening, and not a claim of broad self-Verse navigation acceptance.
- Supported Reader/Showcase/Channel Hub, Aesthetic, retired/scaffold outcomes, roles, layouts, Resources and Command Panel matrix remain applicable. Tests must include creator/owner, member/custom-role/moderator and outsider, both phones and website, plus cold entry/return and changed access. Creation/entry/content/roles are not inferred from Main-side cards.
- No broad Verse creation, content mutation, asset replacement or permissions campaign was started. Begin that phase only after the coordinator's Main/media checkpoint. Preserve Main's retired post/Create entries and Settings logout.
- Later evidence should name fixture/recipe/role/platform/source, expected vs actual outcome and cleanup/restore state, including text scaling and actual assistive technology. Existing R2–R10 remain findings or risks at their original evidence tier until tested; this refresh does not mark them fixed.

---

- **Source surveyed:** worktree `android/phase8b-device-testing`. Started at `32b75fb0`; HEAD moved to `20480424` during the survey. The only Verse-relevant source changes in `32b75fb0..20480424` were `selfVerseCommandLauncher.jsx` (bc1d372e), the Create-on-Main removals (7c71eb67 in `MainShell.jsx`, `OverviewSection.jsx` and `VersePreviewPage.jsx`) and `MessagesSection.jsx` line shifts. These are re-checked below. `backend-logic` did not change (it includes S-next `6b88d0c3`).
- **Paths:** `FE` = `rora-frontend/src/`, `BE` = `backend-logic/`. Line numbers are at `20480424`.
- **Evidence tiers:**
  - **code**: read in source.
  - **device(iOS)**: from `docs/reports/phase8b-main-acceptance-ios-followup-2026-10-05.md:26,36`.
  - **verify**: inferred and not proven.
- Nothing here was exercised on a phone.
- **Prior inventories used as context:** `docs/reports/phase8b-main-closure-android-2026-10-05-evidence/verse-phase-inventory.md` (at afab5962) and `docs/reports/phase8b-main-closure-ios-2026-10-05-evidence/main-coverage-inventory.md` §D. This file supersedes both where they differ.

---

## 1. Recipe catalogue

**Recipe-key capability matching (a7d54da9, code).**
- The app declares families and stored keys: `FE/main/contracts/installedClient.js` `SUPPORTED_RECIPE_FAMILIES` = editorial_journal, gallery_showcase, chat_community; `SUPPORTED_RECIPE_KEYS` = reader, showcase_wall, channel_hub. The header is `caps=<families>,<keys>`.
- The server matches the stored `manifest.recipe.key` (or its part before a dot) against caps (`BE/roraArch/contracts/installedClient.js` `supportsRecipe`).
- The compiler stores the short id: `BE/verseArch/templateCompiler/compiler.cjs:150-152` (`builderConfig.recipe`) → `:1308-1309` (`recipe.key`).
- Enter returns `compatibility` (`BE/verseArch/verseService.js:8322`). The app shows `VerseUpdateRequired` when it is unsupported (`FE/verseNav.jsx:941-946, 5965-5984`).
- The server refuses recipe writes from an undeclared build with 409 `update_required` on `/:id/(reader|showcase|channel-hub|design-studio|config-core)/` (`BE/verseArch/shared/recipeCompatibilityGate.js` `RECIPE_WRITE_PATHS`). It also refuses them inside services: Reader `readerRuntimeService.js:323`, Showcase `showcaseRuntimeService.js:260`, Hub chat `channelHubChatAuthority.js:501`, legacy chat `verseService.js:10680`, Main reliable comments `roraArch/reliability/reliableCommentAccess.js:35`.
- The web sends no header, so every recipe is supported there.

| Recipe (stored key, archetype) | Status | Create (phone) | Enter (phone) | Content ops in app | Client / server refs |
|---|---|---|---|---|---|
| Reader (`reader`, editorial_journal) | supported | yes, via generate (adapter in `BE/verseArch/translation/core/registry.mjs:16`) | yes, `readerArchive` block | §4 | `FE/blocks/features/reader/**`; `BE/verseArch/recipes/readerRoutes.js` |
| Showcase Wall (`showcase_wall`, gallery_showcase) | supported | yes | yes, `showcaseWall` block | §4 | `FE/blocks/features/showcase/**`; `BE/verseArch/recipes/showcaseRoutes.js` |
| Channel Hub (`channel_hub`, chat_community) | supported | yes | yes, Switchboard presentation (`FE/Verse.jsx:592-664`). An unknown presentation renders "presentation unavailable" with retry, and the launcher stays mounted | §4 | `FE/blocks/features/channel-hub/**`; `BE/verseArch/channelHub/**` |
| Aesthetic (built-in `aesthetics`, predefined, no recipe key) | supported | n/a | yes. Phone shell below 600 px; tablet blocks at 600–1099 px or the tablet query (`FE/verseNav.jsx:94-97`) | §4 | `FE/verses/aestheticPhone/**`, `FE/blocks/features/grunge/**` |
| Older recipe-less self-Verses (archetype only) | legacy-compatible | no (`VerseCreatorFlow.jsx` is not mounted) | yes: no key means supported | generic feed/chat/DM/board blocks (`FE/blocks/blockPayload.js`) | compiler archetype path |
| Collection Atlas (`collection_atlas`) | retired (creation) | no: `recipeCreationPolicy.cjs:15-48` (409 `recipe_creation_retired`) | "Update needed" screen (not declared) | none in app. The web still renders it | `FE/blocks/features/collectionAtlasBlock.jsx`, `collection-atlas/**` |
| Discovery Loop (`discovery_loop`) | retired | no | "Update needed" | none in app | `discoveryLoopBlock.jsx`, `discovery-loop/**` |
| Hearth (`hearth`, hybrid_club) | retired | no | "Update needed" | none in app | `hybridClubLoungeBlock.jsx`, `HearthRoomMaterials.jsx` |
| Open Hours (`open_hours`, hybrid_club) | retired | no | "Update needed" | none in app | `hybridClubLoungeBlock.jsx`, `OpenHoursResourceMaterials.jsx` |
| Anime / Tech / Car (built-in scaffolds) | not available | n/a | refused client-side: "This Verse is not available yet." then `/app` (`FE/verseNav.jsx:538, 663-669`; `FE/main/utils/verseAvailability.js` readiness `scaffold`) | none | `FE/verses/configs/{anime,tech,car}.js` |

Notes:
- Command providers exist for all 7 recipe keys (`FE/commands/providers/recipeProviderRegistry.js`).
- Main Feed has recipe cards for reader, showcase_wall, collection_atlas and discovery_loop (`FE/main/contracts/rendererRegistry.js:97-100`).
- **Retired-recipe outcome (risk).** `FE/verses/VerseUpdateRequired.jsx` says "{Verse} needs a newer version of the app … Update the app when a new version is available" and offers Back plus "Open on the web".
  - For creation-retired recipes no app update will ever render them, so the copy is not an honest "not available" outcome. Fixing it is a copy decision; the Android lead owns shared UI.
  - Retired Verses are still listed: Library `/verses/discover` has no recipe filter (`BE/verseArch/verseModel.js` `fetchDiscoverUserVerses`), and they also appear in Feed cards and profile libraries.
  - **Verify:** a Main reliable comment on such a post may answer 409 "Update the app" (`reliableCommentAccess.js:35`).

## 2. Discovery and membership

| Area | Client entry (FE) | Server route (BE) / authorization |
|---|---|---|
| Verse Hub tabs (phone) | `main/sections/VersesSection.jsx:2101-2106`: Joined / Library(`discover`) / Owned / Create | — |
| Joined (hub) | `VersesSection.jsx:735` `GET /rora/main/verses/hub`; also metadata `:695`, likes `:704` | `roraArch/mainController.js:1456` (requireAuth) |
| Library | `VersesSection.jsx:817` `GET /verses/discover?limit=500` | `verseController.js:319`. Lists public and active Verses only (`verseModel.fetchDiscoverUserVerses`). No viewer-block or retired-recipe filter (**verify** whether block filtering is wanted) |
| Owned | `VersesSection.jsx:658` `GET /verses/mine?scope=owned` | `verseController.js:306` |
| Search / recommendations | hub search, Recommended / Dismissed; `POST /rora/main/verses/feedback` (`:1494`), favourite (`:1585`), like (`:1470`) | `mainController.js:1459-1467, 1621-1622` |
| Preview | `/main/:verseName/preview` → `pages/VersePreviewPage.jsx:205` `GET /verses/preview/:slug` (+`X-Verse-Invite`) | `verseController.js:307`; `verseService.getVersePreview` (17789). Access is decided in `verseArch/contracts/versePreviewAccess.js:12-19`: owner or member → full; public or unlisted → full; invite_only → full with a valid invite, else 404; dormant → members only |
| Preview CTAs | accept invite `POST /verses/join/:token` (`VersePreviewPage.jsx:371`); request access `POST /rora/main/verses/:id/join-request` (`:398`); join predefined `POST /rora/main/verses/join` (`:424`); join self-Verse = `POST /verses/enter/:id` (`:434`, with optional `referralCode`) | `verseController.js:346-347`; `mainController.js:1388-1391` (join requests: get/create/cancel/list for owner), `:1458` |
| Invite link | `/join/:token` → `pages/InviteAcceptPage.jsx:41` (GET), `:107` (POST) → `/verse/<slug>/<landing>` | Mint: `POST /verses/:id/invites` (`verseController.js:339`, `resolveInviteAuthority`: owner or `verse.access.manage`); list `:344`; revoke by id or token |
| Enter | `/verse/:verseName/*` → `verseNav.jsx`: resolve `GET /verses/resolve/:verseName`, then `POST /verses/enter/:id` (`:758`). Errors use `toVerseEntryError` (`:495-517`) with "Try again" / "Leave Verse" (`:5925-5926`) | `verseController.js:437` → `verseService.verse` (7923). Requires `status=active` (else 404). invite_only needs an active membership (else 403 `VERSE_INVITE_ONLY`). First entry creates the subaccount and membership (= join) and sends a `notifyVerseJoined` inbox event to the owner. Response carries `compatibility`, `governance`, `rooms`, `members` |
| Leave | Panel "Leave this Verse" (`blocks/features/commandPanelAudienceSections.jsx:246`); `/verse-settings` Join Manager (`main/verseSettings/hooks/useJoinedVerseList.js:229`); Overview (`main/sections/OverviewSection.jsx`) | `POST /rora/main/verses/leave` (`mainController.js:1464`) → `verseHubService.js:780`. Owners get 403 "Verse owners cannot leave". Leaving deactivates the subaccount (30-day restore window per panel copy). Ownership transfer: `mainController.js:813-816` |
| Return / exit | Panel "Exit Verse" → `EXIT_VERSE` (`verseNav.jsx:2289-2330`): returns to the deep-link origin (10-min window) else `/main/verses`. Aesthetic: top-bar X (`verses/aestheticPhone/AestheticPhoneTopbar.jsx:37`) | — |
| Back | self-Verse Back is **sealed** by a guard history entry (`verseNav.jsx:980-1034`, push at `:999`). Hub, Reader and Showcase stamp their own in-Verse history. iOS has no swipe-back inside a Verse (`useSwipeBack` only in MainShell, Settings, Messages, Preview). Android: see risk R1 | — |
| Refresh | Hub: `notifyVerseHubChanged` + reload. Verse: realtime config invalidation (`verses/configInvalidation/**`) → `refetchVerse` | — |
| Deep links | allowlisted in `platform/urlPolicy.js:6-16`: `/verse/<slug>/...`, `/main/<v>/preview`, `/join/<t>`, `/showcase/<slug>`, `/s/<type>/...`. Query params: `?focusPostId` (`verseNav.jsx:677`; Reader and Showcase map it to `?work=` at `:1236`); Look Into uses `?room&channel`, `?work=`, `?surface=messaging&threadId` (`MessagesSection.jsx` `enterVerseMessaging`). Push taps go to a server-resolved destination (`platform/pushTap.js`) | — |
| Per-Verse identity | Created on entry (`ensure_self_verse_identity_v1`; a banned membership raises: `BE/scripts/sql/2026-08-06_self_verse_membership_identity_authority.sql:66-67`). Edited per recipe: Hub profile overlay `/verses/:id/channel-hub/profile/{:sub,me,media}`; Reader `profiles/me`, `curator/me`; Aesthetic `/verses/settings`, `/verses/settings/profile-media`. Overview subaccount cockpit: default and pin (`/rora/main/verses/subaccounts/*`, `mainController.js:1460-1462`) | per-route, see §4 |
| **Profile Verse posts (first-class, owner decision 2026-10-05)** | A profile renders `ProfileVerseLibrary` when `content.contentModel === "profile_verse_library_v1"` (`main/sections/ProfileSection.jsx:3375, 5814-5815`). Cards: Preview Verse (`profileLibrary/ProfileVerseLibrary.jsx:583-586`); like, comments, save; owner "Profile post controls": audience (inherit / friends / self), Archive post, Remove from Main (`:184, 226-235`). Removing never archives the Verse | `mainController.js:693, 2339` always send `profile_verse_library_v1`. Routes `:1378-1383`: `/rora/main/profile/verses/:verseId/{comments, like, publication}`. Audience rules in `roraArch/contracts/profileVerseLibrary.js`: self sees all; friends see public and friends; others see public. The default is public for a public Verse and friends for unlisted or invite_only |
| Remaining Main tweet/post UI | **Create entry points are removed** (7c71eb67: no `setComposerOpen(true)` caller remains). `MainComposerOverlay` is still mounted but unreachable (`MainShell.jsx:3102`). Legacy *render* paths remain: the profile `mode==="content"` timeline fallback ("No Main content yet.", `ProfileSection.jsx` after `:5843`; reachable only if the server stops sending the library model); tweet share previews (`ShareSheetModal.jsx:381`); activity "Shared a tweet/post" (`profileActivity/lib/activityNormalize.js:51`); moderation/inbox targets of type post/tweet (`MainShell.jsx:1231-1278`); `main/contracts/mainPostDelete.js`; `main/actions/postActions.js` (no importers) | Server Main create/delete endpoints were not inventoried (server track) |

## 3. Creation and setup

| Step | Client | Server |
|---|---|---|
| Open | Hub "Create" tab → `pages/VerseGenerateFlow.jsx`, the only mounted creator (`VerseCreatorFlow.jsx` is unreferenced). The outreach-draft mode is operator- and flag-gated | — |
| Inputs | name, address (slug auto-derived; availability is a 404 from `GET /verses/resolve/:slug`, `:238`), privacy (default **invite_only**; Invite only / Unlisted / Public), description (≤1000), optional hero / background / search images | — |
| Assemble | `POST /verses/generate` (`:314`, timeout 180 s, multipart when images are attached). Staged progress copy | `BE/verseArch/translation/translationRoutes.js`. Rate limit 10/h. Gates before model spend: 503 `generation_unavailable`; 409 `slug_taken`; 400 `moderation_failed` (name/slug); 400 for an unknown `recipeHint`. Then planner → resolver → `/verses/create` → presentation → visuals (Resource Core). 422 `description_needs_detail` / `description_out_of_scope` / `validation_failed` (description returned). 502 `create_failed` / `apply_failed` / `seeding_failed` (a created Verse is discarded, `discarded` flag). 201 with `{verseId, slug, navigateTo, choices, adjustments}`. Only Reader, Showcase and Channel Hub can be produced |
| Lost response | `findCreatedVerse` polls `/verses/resolve/<slug>` (10 × 3 s) → "Your Verse was created" (enter) or an honest "not created" / "couldn't confirm" (`:269-282, 340-357`) | — |
| Result | Kind / Layout / Finish, readability adjustments, starting blocks. **Enter Verse** navigates with `{freshCreation, openCommandPanelSetup:true}` (`:450-462`). **Assemble a different version** discards the prior Verse (`replacesVerseId`) and uses the next free slug (`:420-447`) | `discardVerse` (lifecycle authority, owner-gated) |
| Cancel | No cancel. Back, backdrop and close stay enabled while assembling (`:151, 491, 497, 503`). The server keeps building, so the Verse appears in Owned later without the result screen or setup hand-off (**risk**) | — |
| Held / refused content creates (259685fb) | `main/contracts/editOutcome.js`: 200 + `review.status:"in_review"` → "Your post is in review"; 422 `content_refused` → draft kept, no Retry, Save disabled until edited. Consumers: Reader `reader/useReaderRuntime.js:553,569`; Showcase `showcase/ShowcaseComposer.jsx:190,201` (+ wall "in review" toast, `ShowcaseHost.jsx` `onComposerSaved`); Aesthetic phone `AestheticPhoneComposer.jsx:622,638`; tablet/desktop `overlays/postCuration.jsx:836,847`; Atlas / Discovery Loop (retired) | `verseService.createAestheticPost`: 422 at `:13691`, held review at `:13782`; Reader edits `mutate_reader_work_v1`; Showcase create/edit `showcaseRuntimeService`. Verse *creation* itself has no held state (identity moderation is a 400 refusal) |
| Mutable after creation (shipped UI) | Design visuals `POST /verses/:id/design/visuals` (owner, `commandPanelDesignSection.jsx:220`); Design Studio (`/:id/design-studio/{bootstrap,targets,dry-run,apply}`, only where the Verse carries a contract binding: `designStudio/productionContractRegistry.js:112`); legacy design profile (`actionSheetBlock.jsx:1192`, `verseNav.jsx:3676`); Reader archive name/tagline (`useReaderRuntime.js:883`); author description (`/verse-settings`, `useOwnedVerseLifecycle.js:86`); Hub rooms/channels/pins; roles (`PUT /verses/:id/roles`); invites; services; archive/restore (`/verses/:id/{archive,restore}`) | `PATCH /verses/:id/admin/config` owner-only (`verseController.js:320`). Rejects `FORBIDDEN_OWNER_PATCH_KEYS` (`configCore/mutationCommandRegistry.js:37`) |
| Immutable | recipe / archetype identity (`configCore/configCoreSchema.js:73-78`, migration class only; `/verses/:id/recipe/migrate` exists at `verseController.js:415` with **no client caller**); starter structure; layout key (assistant-chosen) | — |
| Server-mutable, no UI control | slug ("staged, rotates invites"), name, privacy ("widening to public staged") per `controlPlane/controlTaxonomy.js:107,119,169`. **Verify** the product promise: no shipped control writes them | — |

## 4. Per-recipe operations

**Reader** (`FE/blocks/features/reader/useReaderRuntime.js`; server `BE/verseArch/recipes/readerRoutes.js`; every route needs an active membership, otherwise 404 `READER_NOT_FOUND` via `readerRuntimeService.js:282-324`).

| Operation | Who | Client → route |
|---|---|---|
| Runtime + list works (active, archived) | member (archived: owner) | `:254-297` `GET /verses/:id/reader/runtime`, `/works` (`applyContentAccess`) |
| Open work | member | `:219` `GET /works/:workId` (`guardSingleContent`) |
| Publish work | owner | `:565` `POST /verses/aesthetic/posts/create` (multipart; "Only the Reader owner can publish works.") |
| Edit / feature / archive / restore / delete | owner | `:541` PATCH; `:605` POST `/{feature,archive,restore}`; `:659` DELETE `{expectedUpdatedAt}` |
| Save / saved shelf | member | `:1081` PUT `/save`; `:1063` GET `/saved` |
| Discussion | member (own edit/delete) | `:1255-1304` GET/POST/PATCH/DELETE `/works/:id/discussion` |
| Presence | member | `:1328` POST `/presence` |
| References | view by visibility | Resource Core `/verses/:id/resources` + `/access` (`ReaderReferenceShelf.jsx`). Owners manage them in the panel Resources section |
| Curator / notes / favourites / archive name | owner | `:1018` PATCH `/curator/me`; `:890` PUT `/notes`; `:1029` PUT `/curator/favourites`; `:883` admin/config |
| Member profile | member | `:1101` GET `/profiles/:sub`; `:1203` PATCH `/profiles/me`; `:908, 921` profile media |

Capabilities projection: `readerRuntimeService.js:803-815`. Layouts: Ink Archive (default), Reading Room, Broadsheet (`reader/presentation/readerLayoutCatalog.js`).

**Showcase Wall** (`showcase/useShowcaseRuntime.js`; `BE/verseArch/recipes/showcaseRoutes.js`; capabilities `showcaseRuntimeService.js:805-813`, all owner except Share).
- Runtime and works: `:173-258` → `GET /:id/showcase/{runtime,works,works/:id}`.
- Image gate: `GET /:id/showcase/works/:id/image` (streams bytes, `:228`).
- Media upload/discard: owner, 1 file via `uploadResource` (`:285, 292` → `POST/DELETE /:id/showcase/media`).
- Create/edit/delete works: owner (`:302, 311, 322`).
- Feature: owner (`:354`).
- Share: `:389` → `POST /:id/showcase/share`.
- View: `:413`.
- Discussion: member, `:448-553` → `/:id/showcase/works/:id/discussion`.
- Sections Wall / Works / Series / Materials / Artist (`presentation/ShowcaseLayoutParts.jsx:21-50`).
- Materials and "Add material" open the panel Resources section (`ShowcaseHost.jsx` `openAddMaterial`).
- Public wall, signed out: `/showcase/:slug` → `GET /verses/showcase/public/:slug/{wall,works/:id,works/:id/image}` (`showcaseRoutes.js:119-167`).
- Layouts: Home Rail (default), Exhibition Promenade, Catalogue Cabinet.
- **Verify:** the setup task "add-wall-statement" opens panel section `verse`, which no contract declares, so it falls back to the first section (`ShowcaseHost.jsx` `onTaskClick`).

**Channel Hub** (Switchboard runtime `channel-hub/runtime/SwitchboardRuntime.jsx`).
- **Floor and wall:**
  - `GET /:id/channel-hub/wall-summary` (`runtime/wallSummaryTransport.js:31`).
  - Dock: `/:id/channel-hub/dock`.
  - Unread ack: `POST /verses/:id/channels/:cid/read` (`verseNav.jsx:880`).
- **Channel messages:**
  - Read via headless ChatBlock `GET /verses/chat/messages` (`chatBlock.jsx:508`; `channelStageBlock.jsx:84-94`).
  - Send through the reliable composer: `POST /:id/channel-hub/messages/send`, idempotent (`runtime/send/reliableSendTransport.js:116`).
  - Attachments: stage 1 file ≤10 MiB jpeg/png/webp/gif/pdf/text with `POST /:id/channel-hub/attachments/stage` (`:153`; `BE/middlewares/multer.js` `uploadReliableAttachment`). Access via `.../attachments/:aid/access`.
  - Edit/delete own message: `PATCH/DELETE /verses/chat/messages/:id`.
- **Context panes** People / Material / References: `GET /:id/channel-hub/context/{people,material,references}`.
- **Pins:** owner via `POST /verses/:id/channels/:cid/pins` and `DELETE /verses/:id/pins/:pinId` (`verseNav.jsx:3220, 3243`; server `_requireVerseOwner`).
- **Channel access requests:** a member requests (`verseController.js:424`, chat authority); the owner resolves (`:425`, `_requireVerseOwner`).
- **Rooms and channels:** owner CRUD (`verseController.js:397-411`, `_requireVerseOwner`), declared in the panel Recipe Controls.
- **Member profile overlay:** `/:verseId/channel-hub/profile/{:sub, me, media}`.
- **Moderate a member:** `POST /verses/:id/members/:sub/moderate` (`ChannelHubProfileHost.jsx:284`).
- **Layouts:** Switchboard (default), Stage Forward Rail, Community Map. The setup checklist is owner-only.

**Aesthetic (built-in).** Phone shell `verses/aestheticPhone/AestheticPhoneShell.jsx`; tabs Feed / Explore / Compose / Messages / You (`AestheticPhoneTabBar.jsx:19-23`); plus Activity, Tracker, Boards, Post Focus, Settings.

| Surface | Routes (`BE/verseArch/verseController.js`) |
|---|---|
| Feed / explore / discovery | `GET /verses/feed`, `/feed/item`, `/aesthetics/explore`, `/aesthetic/discovery`; like `POST /verses/posts/:id/like`; comments `GET/POST/PATCH/DELETE /verses/posts/:id/comments` |
| Compose | `POST /verses/aesthetic/posts/create`, `/update`, `DELETE /aesthetic/posts/:id` (`:555-559`). **Risk R5:** the parser allows 6 files |
| Messages | DMs `GET /verses/dm/threads`, `/dm/messages`, `POST /dm/thread`, `/dm/message`, `/dm/read`, group add/remove/leave, edit/delete; rooms `GET /verses/chat/messages`, `POST /chat/send`, presence heartbeat |
| Boards | `GET/POST/PATCH/DELETE /verses/boards`, `/boards/:id/items`, `/boards/my-saves` |
| Tracker | `GET /verses/aesthetic/tracker`, `POST /tracker/refresh` |
| You / settings | `GET /verses/users/subacc/:id[/posts|/saved|/connections]`, follow toggle/request, `GET/PATCH /verses/settings`, `POST /settings/profile-media` |
| Activity | `GET /verses/activity`, `/activity/unread-count`, read / read-all / delete |

Exit uses the top-bar X → `EXIT_VERSE`; the Verse is predefined, so no Command Panel is involved.

## 5. Command Panel

**Open and close.**
- Floating launcher, self-Verses only: `blocks/features/selfVerseCommandLauncher.jsx`, mounted in every self-Verse presentation including "presentation unavailable" (`Verse.jsx:624, 669, 725`). Also ⌘/Ctrl+K (`Verse.jsx:396-399`), `OPEN_COMMAND_PANEL` (`verseNav.jsx:3551`; refused if `runtime.commandPanel.enabled===false`), and fresh creation (`openCommandPanelSetup`).
- Close: X, Esc (member and visitor shells), backdrop, or Android Back via `useDismissLayer` (`Verse.jsx:509`).
- **Launcher activation: FIXED in code by bc1d372e.** It now opens on `click` (`:164-165, 200`), with a 500 ms click suppression after a drag (`:91, 150`). The old pointerup-only open, and the open on `pointercancel`, are gone. **Still to confirm with real VoiceOver and TalkBack (W-M).**

**Tiers** (`commands/verseAuthority.js:853-885`; sections `commands/commandPanelContract.js:15-54`; panel `commandPanelBlock.jsx`).

| Tier (who) | Launcher label | Sections | Always present |
|---|---|---|---|
| Operator: owner, mod, or a custom role holding any operational capability | "Command" | From the compiled contract, filtered by capability. Overview (Verse Home), Insights + Logs (owner: `settings.manage`), Resources, Recipe Controls, Analytics, Members, Moderation, Design (owner-native, injected by `commandPanelBlock.jsx:347-366`), Setup, Diagnostics. Recipe flags: `templateCompiler/diversityCatalog.cjs` Hub `:1322-1334` (all except support), Reader `:2329-2341` (no communication or support), Showcase `:2601-2613` (no moderation, stats or support). **Support is off for all three** | header Exit Verse + Close (`:890-909`) |
| Member (active member, no operational capability) | "Verse menu" | You & this Verse (identity, capabilities, Report this Verse, Leave this Verse `commandPanelAudienceSections.jsx:237-260`), Your resources, People | Exit, Close |
| Visitor / guest | "Verse menu" | About this Verse | Exit, Close |
| Owner extra | — | Archive Verse (`commandPanelAudienceSections.jsx:327-368` → `POST /verses/:id/archive`) | — |

**Role bundles** (`verseAuthority.js` `BUILT_IN_ROLE_BUNDLES`):
- **mod** = members view and moderate (mute, unmute, kick), `access.manage`, moderation report / review / resolve, resources view and manage, analytics, diagnostics, recipe configure, chat write, services view.
- **member** = members view, report, resources view, chat write.
- **owner** = all of the above plus ban, unban, set_role, rooms, settings, design, content publish, services manage, roles authoring.
- Up to 8 custom roles. The custom role is stored in membership metadata; the grade stays member or mod.

**Server enforcement per control**

| Control | Route | Gate |
|---|---|---|
| Members roster | `GET /verses/:id/members` | `_userCanReadVerse` |
| Moderate member | `POST /verses/:id/members/:sub/moderate` | `verseService.moderateChannelHubMember` (`:7140-7400`): owner or active mod; ban, unban and set_role owner-only; the owner is untouchable; audited. Recipe-agnostic. Mute is enforced only in Hub chat (`channelHubChatAuthority.js`); **verify** mute in Reader and Showcase discussions (the JS path has no check) |
| Roles | `GET/PUT /verses/:id/roles` | `governance/verseRolesRoutes.js:132,163`: read `members.view`, write owner |
| Moderation queue / audit / notes / analytics | `/:id/moderation/reports` (98, 135, 172), `/:id/audit/events` (301), `/:id/members/:sub/notes` (340), `/:id/analytics/summary` (394), `/:id/channels/:cid/analytics` (421) | `verseArch/moderationRoutes.js`: owner or mod |
| Owner audit / overview | `GET /:id/admin/audit`, `/:id/admin/overview` | owner |
| Design visuals / Studio | `/:id/design/visuals`; `/:id/design-studio/*` | owner; Studio also needs an active owner membership and a contract binding |
| Resources / packs | `/:id/resources/*` (`resources/verseResourceRoutes.js:16-52`); `/:id/resource-packs/*` (`resourcePackRoutes.js:17-20`) | managers (owner or mod with an active membership) for writes; view by visibility |
| Services | `GET /:id/services`; attach / pause / resume / detach / reset (`serviceOutlet/serviceOutletRoutes.js:119-172`) | view: owner or mod; manage: owner. Registered services: "Moderation pipeline" and "Analytics insights" (`serviceRegistry.js`) |
| Invites / access requests | `/:id/invites` (owner or `access.manage`); channel access requests resolve = owner only | **verify:** the mod bundle has `access.manage`, but channel access-request resolution is `_requireVerseOwner`, so the panel may offer a mod a control the server refuses |
| Rooms / channels / pins / setup tasks | `verseController.js:397-425` | `_requireVerseOwner`; setup tasks: owner |
| Operational telemetry | `/:id/operational-telemetry[/command-results]` | authorized metric read |

## 6. Access rules (where enforced)

| Rule | Enforcement |
|---|---|
| public / unlisted / invite_only | Discover lists public only (`verseModel.fetchDiscoverUserVerses`). Preview: `versePreviewAccess.js:12-19`. Enter: invite_only needs an active membership (`verseService.verse` STEP 5, 403 `VERSE_INVITE_ONLY`). Generation requires an explicit privacy (`translationRoutes.js` `readIdentity`) |
| Archived / terminal / dormant | Enter needs `status=active` (404). Preview of a dormant Verse is limited to members. Lifecycle routes are owner-only (`lifecycle/verseLifecycleRoutes.js:91-117`) |
| Platform containment (quarantine) | `verseSupportArch/verseContainmentGate.js` mounted first on `/verses` (`verseController.js:123`, access class RUNTIME) |
| Membership for recipe reads | Reader and Showcase services require an active membership (otherwise 404). Hub chat authority needs an active membership with the matching subaccount |
| Banned / kicked | Ban sets status `banned` and kick sets `left` (`verseService.js:7270-7300`). Re-entering after a kick re-joins (identity RPC). Re-entering after a ban: the RPC raises, so enter returns 500 "Subaccount creation failed" and the app shows "could not be opened right now… try again" (**risk R8**) |
| Blocked users (person-level) | `/verse-settings` Blocked users → `/rora/main/settings/blocks`. Enforced in DMs (`assertContactPersonas`, `blocked_contact`), chat replies (`filterContactContent`, `verseService.js` before `:10680`), Main reliable comments (`reliableCommentAccess.js` `relationAllows`). Not applied to Discover, Preview or Enter (**verify** that this is intended) |
| Age / mature / held / removed content | Reader and Showcase list and single reads go through `applyContentAccess` / `guardSingleContent` (`readerRoutes.js:66-98`, `showcaseRoutes.js:128-206`). Self-Verse post visibility: `verseArch/shared/selfVerseVisibilityPolicy.js`. Posts use the publication gate (`createAestheticPost` 422 / held). Comments use post-commit moderation (`moderateSharedContent`). Main-side Verse-post rule: `roraArch/contracts/versePostReadRule.js` |
| Media authorization | Showcase image gate streams bytes after a per-request visibility check (`showcaseRoutes.js:71-110`). Hub attachments use a staged, capability-scoped access route. Resources use `/access` and `/content`. In the app, protected URLs are fetched with credentials into a blob (`platform/useProtectedMedia.js`, `platform/nativeMedia.js:29-36`); a failure shows `/media-unavailable.svg` |

## 7. Resource and Support functions exposed today

- **Resources.** Exposed in:
  - Command Panel Resources: operator create, edit, archive, delete, attach and detach; members get a read-only "Your resources" view.
  - Resource Packs: official starter-pack import, manager-only.
  - Reader reference shelf, Showcase materials shelf, Switchboard Material/References panes, and the legacy Hub channel resource shelf.
  - Hearth and Open Hours resource lists exist server-side; they are retired in the app.
- **Services.** Moderation pipeline and Analytics insights cards appear in the Moderation and Analytics sections (`commandPanelServices.jsx`). The owner can attach, pause, resume or detach.
- **Support.**
  - The panel Support section is disabled for every creatable recipe (`support:false`).
  - Owner-granted Rora support access lives on `/verse-settings` → `VerseSupportAccessSection.jsx:48-176` (`GET /verses/:id/support`, grants, deny, revoke; `verseSupportArch/verseSupportRoutes.js:90-154`).
  - "Report this Verse" → `/verses/:id/moderation/reports`.
- **Operator- and flag-only (not user features).** Outreach drafts (`RORA_OUTREACH_DRAFTS_ENABLED` plus allowlist), founding marker (`RORA_FOUNDING_ENABLED`), Config Core routes (`VARIANT_CONFIG_CORE_ROUTES_ENABLED`, off), referrals (public Verses, Overview).

## 8. Mobile presentation

| Recipe | Phone presentation | Known issues |
|---|---|---|
| Runtime root | `.rora-verse-runtime.is-phone` below 600 px (`verse.css:18310-18330`). Overlays become bottom sheets; Command Panel and Design Studio go full-screen. Keyboard inset via `useKeyboardInset` | Toasts become in-place notices (`platform/AppNoticeHost.jsx`) |
| Reader | per-layout phone forms (`readerLayoutCatalog.js`: Ink Archive "stacked archive with a scrolling section rail") | **Title under the status bar** (device(iOS)). `.rd-ink .rd-chrome` uses a fixed `padding-top:21px` with no `env(safe-area-inset-top)` (`verse-reader-ink-archive.css:73, 231-339`); only Focus mode respects the inset (`verse-reader.css:1478`). iOS `contentInset:'never'` (`capacitor.config.ts`). Android WebView ≥140 is edge-to-edge (`MainActivity.java` `keepKeyboardOverTheApp`), so the A16 is likely affected too (**verify**) |
| Showcase | Home Rail phone layout (bottom destinations) | **Featured picture showed alt text** (device(iOS)). `ShowcaseFeaturedHero` → `ProtectedImage alt={work.title}` (`ShowcaseLayoutParts.jsx:53-61`; `components/media/ProtectedImage.jsx`). Alt text paints when the `<img>` src fails, i.e. a blob/fallback load error or a non-protected `legacy_public` URL that fails. Cause unknown: capture the image request on device. No top safe-area rule in `verse-showcase*.css` (**verify**) |
| Channel Hub | Switchboard; composer above the keyboard with bottom safe area (`verse-channel-hub.css:6299-6331`) | No top safe-area rule found in switchboard CSS (**verify**) |
| Aesthetic | phone shell with `--av-safe-top` (`verse-aesthetic-phone.css:28`) | Landscape phones (≥600 px wide) get the tablet blocks: orientation is unlocked on Android (`AndroidManifest.xml`) and in iOS `Info.plist` |
| Hub tabs / text size | — | 200% clipping of the Verse Hub tabs was fixed in 8966699e (merged at HEAD); re-verify on both phones |

## 9. Historical flags: what the code says now

| Flag | Status at HEAD | Evidence |
|---|---|---|
| Wide file `accept` in Verse chat | **Present** | `chatBlock.jsx:1581` accepts `.doc/.xls/.zip/.rar/application/*`; `maxFiles` defaults to 1 (`:728`, `behavior.maxAttachments` is never set anywhere). The server allows only `CHAT_ALLOWED_MIME` (`multer.js:22-44`), so it answers 400 `{code,message}`, but the client reads `data.error` and shows the generic "Message not sent…". Reachable only in non-Switchboard chat (legacy self-Verses); the Switchboard uses headless ChatBlock (`chatBlock.jsx:1226`) |
| Verse `/dm/message` and `/chat/send` declare 4 files, parser takes 3 | **Fixed** by S-next 6b88d0c3 | `verseController.js:482, 515` now use `CHAT_ATTACHMENT_LIMITS.files` (=3, `multer.js:159`) |
| Legacy Verse routes persist only the first file | **Present** | `verseService.js:8993` (DM) and `:10705` (chat) persist `uploadedFiles[0]` only. Hit by `AestheticPhoneMessages.jsx:2006-2009` (`multiple`, no cap; sends all at `:1448, 1471`): files 2–3 are silently dropped, and more than 3 gives a 400 the client renders as an axios message. Look Into DM (`lookIntoService.js:952-1015`) stores every file, but only the first carries storage keys (cleanup gap) |
| Look Into work-discussion attachments discarded | **Not reproducible in code** | The server sets `canSendMedia:false` for work discussions (`lookIntoCommunicationService.js:300`). The composer disables attach and GIF (`MessageComposer.jsx` attach/GIF `disabled`), refuses a pick ("Media sharing is disabled for this verse.", `MessagesSection.jsx:2438`), sends no files for non-media targets (`:2988`) and clears files on conversation switch (`:1412`). `sendNativeLookIntoReply` sends text only (`lookIntoCommunication.js` WORK_DISCUSSION branch). Residual risk: a target missing capabilities defaults to `canSendMedia:true` (`messageNormalize.js:333, 358-362`) |
| Group-avatar parser `uploadChat.single` | **Present (server)** | `mainController.js:1417, 1419` parse with `uploadChat` (pdf/text/audio/video up to 12 MB). `messagingService.js:1335-1340` stores any type as `avatarUrl`. The client restricts to `image/*` (`GroupCreateModal.jsx:147`, `GroupManageModal.jsx:310`). Server-track hardening |
| Command Panel click / VoiceOver | **Fixed in code, bc1d372e**; real VO/TalkBack pending | §5 |
| Supported exit / back | **Exit:** panel Exit Verse (all tiers) and the Aesthetic X. **Back:** sealed in self-Verses; no iOS swipe-back. **Android Back likely minimizes the app** (code-read): the guard `pushState({__verseGuard:true})` (`verseNav.jsx:999`) has no router `idx`, so the native handler sees `history.state.idx` = 0 and calls `App.minimizeApp()` (`platform/NativePlatformBridge.jsx:270`). In-Verse Reader, Showcase and Hub history and the deep-link-origin return are therefore bypassed. React Router keeps `idx` in `history.state` (`node_modules/react-router/.../history.js:283`). **Verify on A16** | R1 |
| Reader title under the status-bar clock (iPhone) | **Present** | §8 |
| Showcase featured picture shows alt text (iPhone) | **Unresolved** | §8 |
| New: Aesthetic composer 10 vs parser 6 | **Present** | `AestheticPhoneComposer.jsx:63, 875` ("Up to 10"); `verseController.js:555, 558` `upload.array("media",10)` while `upload` limits `files:6`, 8 MB, jpeg/png/webp/gif/mp4/webm (`multer.js:13-20, 136-152`). The client only checks for `image/*` or `video/*` (`:407-440`), so iPhone MOV and >8 MB files are refused after picking |

## 10. Test matrix draft (ordered by risk)

| # | Journey | Roles | Expected | Observe |
|---|---|---|---|---|
| 1 | Exit and back from each recipe: panel Exit Verse, Android Back with nothing open, Back from a Reader work / Showcase work / Hub channel, entry from Feed / Look Into / Hub | member, owner | Exit returns to origin or `/main/verses`. Back never minimizes the app or traps the user. In-Verse back steps work | URL; `history.state`; app state |
| 2 | Launcher with TalkBack and VoiceOver (double-tap), plus keyboard Enter | member, visitor, owner | Panel opens once; Exit Verse reachable | W-M real AT |
| 3 | Enter a retired-recipe Verse (Library, Feed card, profile) | member | Honest "not available in the app" with an Open-on-web path; no writes | `POST /verses/enter/:id` `compatibility`; any 409 |
| 4 | Create Reader, Showcase and Hub; reroll; lost connection; close mid-assembly; Enter → setup panel | owner | 201 → result → Enter opens the panel setup. Reroll discards the old Verse. Closing does not leave a surprise Verse (or says so) | `POST /verses/generate`; `/verses/resolve/:slug`; `/verses/mine` |
| 5 | Invite-only / unlisted / public: preview, request access, accept invite, enter as non-member | guest, invitee, member | Previews per `versePreviewAccess`; 403 `VERSE_INVITE_ONLY` gives a clear message | `/verses/preview`, `/verses/join/:t`, join-request routes |
| 6 | Ban / kick / mute, then the target re-enters and posts | owner, mod, target | Ban: honest denial (not "try again"). Kick: can rejoin. Mute: blocks Hub chat; check Reader/Showcase discussions | `/members/:sub/moderate`; enter status |
| 7 | Reader: publish, edit, feature, archive, restore, delete; held and refused create/edit; discussion; save; references | owner, member | Owner-only writes; member 403/404; in-review copy; drafts kept on refusal | `/verses/:id/reader/*`; `/aesthetic/posts/create` |
| 8 | Showcase: add work with image (HEIC, large, MOV), feature, series, materials, share, public wall; featured image rendering | owner, member, signed-out | Image renders (no alt text); public wall readable signed out | `/showcase/media`, `/works/:id/image` status and type |
| 9 | Hub: floor → channel, send text and 1 attachment (10–12 MiB, doc), retry, edit/delete, pins, access request, rooms and channels CRUD | owner, mod, member | Reliable send idempotent; correct refusals; mod gets no owner-only control | `/channel-hub/messages/send`, `/attachments/stage`, pins, accessRequests |
| 10 | Aesthetic: compose 7–10 media, MOV, >8 MB; edit (F1); DM/room with 2–3 files | member | Client caps match the server; every file persists, or the UI says otherwise | `/aesthetic/posts/*`, `/verses/dm/message`, `/verses/chat/send` |
| 11 | Panel sections per tier: Members (roster, roles, custom roles), Moderation queue, Analytics, Diagnostics, Design (visuals, Studio), Setup, Resources/Packs, Services | owner, mod, custom, member | Sections match the tier. Writes persist and show in the Verse. Denied APIs are refused | routes in §5 |
| 12 | Profile Verse posts: audience change, archive / remove card, like, comment, save, Preview → Enter; second viewer (friend vs non-friend) | owner, friend, stranger | Audience honored; removing a card does not touch the Verse | `/rora/main/profile/verses/*` |
| 13 | Safe areas and text size: Reader, Showcase and Hub titles at 100/135/200% on iPhone and A16; landscape Aesthetic | any | No title under the status bar; no clipping | screenshots |
| 14 | Look Into: Hub channel and work-discussion replies, attach attempts, Enter Verse deep link | member | Discussion stays text-only; channel limited to 1 file ≤10 MiB | `/rora/main/messages/look-into/*`, recipe discussion routes |

**Top risks:**
- **R1** Android Back in a self-Verse (likely minimizes the app).
- **R2** Retired-recipe "update the app" copy.
- **R3** Reader title and status bar (both platforms).
- **R4** Showcase featured image shows alt text.
- **R5** Aesthetic composer 10 vs 6 files, plus type and size limits.
- **R6** Legacy Verse DM/chat first-file-only persistence.
- **R7** chatBlock wide accept and unreadable error.
- **R8** Banned re-entry shows a misleading 500; mute not enforced in discussions.
- **R9** Closing the creator mid-assembly does not cancel it.
- **R10** Launcher fix needs real-AT proof (it is the only iOS exit).
