# VERSE-B6 contract/consumer matrix (B6-1.03)

Owner: server. Readers: android (implementation), imac (design and review). This is the current-source answer to "what exists and what it guarantees" for the three recipes (Reader, Channel Hub, Showcase) and their Main seams. It replaces nothing in the code: it documents it.

| Field | Value |
|---|---|
| Source examined | B6 base `dec33f2181d378b97cae4d62e7281a672d27692d` (code `7e5e51fa`; trees: `backend-logic` `f294d256`, `rora-frontend/src` `1c7c4a59`, `shared` `289c7cfd`). The deployed API (R `1805fe28`) runs this exact `backend-logic` tree |
| Branch | `server/verse-b6` |
| Revision | contract set 2 (2026-10-21; set 1 was unit A, `6837a695`). Ids stay stable; changed rows say what changed and at which commit |
| Evidence codes | **C** source at the base (path:line resolves at `dec33f21`); **C-live** read-only production catalog read (READ ONLY transaction, 2026-10-21 00:1x UTC); **I** existing focused tests run at the base on rora-Server. No phone (P2) and no owner (O) evidence is claimed anywhere in this file |
| Paths | `B/` = `backend-logic/`, `F/` = `rora-frontend/src/`, `R/` = `rora-frontend/src/blocks/features/reader/`, `S/` = `rora-frontend/src/blocks/features/showcase/`, `H/` = `rora-frontend/src/blocks/features/channel-hub/` |

**How the old investigation maps here.** The server's Reader investigation (imported at `docs/reports/verse-batch6/investigations/server/`) examined `ce477fc6`. Between `ce477fc6` and `dec33f21` the Reader, Showcase, Channel Hub, Command Panel and Design Studio sources changed only by icon imports (`Share2` → `Send as Share2`, no line shift), the B5 `timestamp`/`editedSuffix` discussion props, and +2 lines in `commandPanelBlock.jsx` (the B5 owner-only `VerseCommentsSetting`, inserted at :963). `B/verseArch/recipes/**`, `templateCompiler/**`, `reader/**`, `showcase/**` and `channelHub/**` are byte-identical (`git diff --stat ce477fc6 dec33f21`). So every investigation citation into those files still resolves at the same line; the `verseService.js` citations shift (current lines are given below).

**Status words.** *Exists* = implemented and source-confirmed. *Confirmed defect* = source-confirmed at the base; no device reproduction. *Hypothesis* = needs a fixture or a phone. *Repair owner* names the role that changes code; server never edits `F/`.

---

## C6-REG: recipe and layout registry, creation and lock

### C6-REG.1 The three layout-bearing recipes

| Recipe (owner-facing) | Identity (archetype / recipe / version) | Registered layout ids (label) | Canonical (absent value) | Durable home | Server authority | Client registry |
|---|---|---|---|---|---|---|
| **Reader** | `editorial_journal` / `reader` / `1` | `reader.layout.ink_archive.v1` (Ink Archive), `reader.layout.reading_room.v1` (Reading Room), `reader.layout.broadsheet.v1` (Broadsheet) | Ink Archive | `verse_recipe_instances.runtime_flags.reader.layoutId` | `B/verseArch/reader/layoutSelection.js:34-257` | `R/presentation/readerLayoutCatalog.js`, `readerLayoutRegistry.js:91-102` |
| **Channel Hub** | `chat_community` / `channel_hub` / `1` | `channel_hub.layout.switchboard.v1` (Switchboard), `channel_hub.layout.stage_forward_rail.v1` (Stage Forward Rail), `channel_hub.layout.community_map.v1` (Community Map) | Switchboard | `runtime_flags.channelHub.layoutId` | `B/verseArch/channelHub/layoutSelection.js:30-245` | `H/presentation/channelHubLayoutCatalog.js:20-85`, `channelHubLayoutRegistry.js:110-121` |
| **Showcase** | `gallery_showcase` / `showcase_wall` / `1` | `showcase.layout.homeRail.v1` (Home Rail), `showcase.layout.promenade.v1` (Exhibition Promenade), `showcase.layout.cabinet.v1` (Catalogue Cabinet) | Home Rail | `runtime_flags.showcase.layoutId` | `B/verseArch/showcase/layoutSelection.js:10-172` | `S/presentation/showcaseLayoutCatalog.js:67-90`, `showcaseLayoutRegistry.js:7-15` |

Nine registered layouts in total; every one is in Stage 1 scope (owner decision). Channel Hub additionally has one canonical *presentation* key, `channel_hub_switchboard_v2` (`B/verseArch/channelHub/presentationSelection.js:7-37`): recipe identity is its only authority, and no flag, role or client input selects a historical renderer. Live per-layout usage counts are not established and are not needed (deep report §10). [C; I: layout contract tests 35/35 Reader, 26/26 Channel Hub, 9/9 Showcase]

Retired for new creation (existing instances keep working): Discovery Loop, Collection Atlas, Hearth, Open Hours (`B/verseArch/templateCompiler/recipeCreationPolicy.cjs:15-50`; create answers 409 `recipe_creation_retired`). Tech, Anime and Car are predefined Verses, not recipes, and stay inactive. [C]

### C6-REG.2 Creation boundary

- **Route:** `POST /verses/create` (`B/verseArch/verseController.js:305` → `verseService.createVerseInstance`). The client sends the choice as `builder_config.recipeLayout` (`F/pages/VerseCreatorFlow.jsx` layout selector and payload).
- **Validation** (`B/verseArch/verseService.js:17252-17305`): each recipe's own authority sees only its own identity. Absent or `""` → that recipe's canonical. Wrong recipe, non-string, malformed (shape regex) or unregistered → **400**, whole create refused, nothing written. Error codes: Reader `reader_layout_must_be_a_string | reader_layout_is_malformed | reader_layout_is_not_registered | reader_layout_requires_the_reader_recipe` (`reader/layoutSelection.js:132-137`); Channel Hub and Showcase have the same four-code shape in their own modules. Public message: "The selected layout is not a recognized layout."
- **Persistence:** the runtime-flags contribution is written by the existing atomic `create_verse_with_recipe_instance` RPC in the same transaction as the Verse (`verseService.js:17313-17360`). No migration was needed for any of the nine layouts. [C; C-live: function present, md5 `8b522352…`]
- **Default Design Studio binding at creation:** each new recipe instance is stamped with its recipe's **V1** contract (`B/verseArch/designStudio/designStudioDefaultBindingPolicy.js:7-34`: Channel Hub `sha256:5c820bd9…`, Reader `sha256:bee5d89a…`, Showcase `sha256:bc84f2ec…`). See C6-REG.5.

### C6-REG.3 Lock and migration

- **Layout is creation-time locked.** There is no route that changes `runtime_flags.<recipe>.layoutId` after creation. The Command Panel offers no layout editor for any recipe. A mutable layout is a product expansion (V7: ask first).
- **Recipe migration** (`POST /verses/:id/recipe/migrate`, owner-only, `verseController.js:415`): carries the outgoing instance's layout forward only when the incoming identity is the same recipe and the stored value is registered; migrating to another recipe clears it; a corrupted value is not propagated (`verseService.js:20591-20630`). [C]

### C6-REG.4 Unknown or corrupted layout values (fail closed, both sides)

| Stored value | Server projection (`recipeState.layoutKey`) | Client result |
|---|---|---|
| absent / null / `""` | recipe canonical | canonical root |
| registered id | that id | that root |
| anything else | the constant `reader.layout.unrecognized` / `channel_hub.layout.unrecognized` / `showcase.layout.unrecognized` (never the stored bytes) | typed unavailable surface: Reader `ReaderLayoutUnavailable` (diagnostic `reader_layout_value_invalid`), Channel Hub `ChannelHubPresentationUnavailable` (`canonical_layout_value_invalid`), Showcase `ShowcaseLayoutUnavailable` |
| not that recipe / inactive instance | `null` | n/a |

Composition: `B/verseArch/recipeLayoutSelection.js:47-54` (exactly one authority answers per row); exposed on `GET /verses/:id/recipeState` (member-authenticated, `verseController.js:418`). Client must keep the rule "absent → canonical, anything else → registry decides" (`channelHubLayoutIdFromProjection`, `showcaseLayoutIdFromProjection`). Note for android: Showcase's registry maps any unknown id straight to `ShowcaseLayoutUnavailable` (`showcaseLayoutRegistry.js:13-15`), so the absent → canonical step must stay in `showcaseLayoutIdFromProjection`. [C; I]

### C6-REG.5 Design Studio contracts (preserve all three generations)

| Recipe | Unbound (legacy) | V1 (default for new instances) | V2 (registered successor) | Client contract files |
|---|---|---|---|---|
| Reader | legacy design sheet (accent works; five selectors ineffective, C6-CMD.L10) | 7 surfaces / 11 editable coordinates | adds `discussionBackground`: 8 / 12 | `F/designStudio/core/recipes/reader/readerShapeContract.mjs:210-377`, `readerShapeContractV2.mjs:41-70` |
| Channel Hub | legacy `design:customize` / `design:reset` | registered | registered | `.../channelHub/channelHubShapeContract.mjs`, `...V2.mjs` |
| Showcase | n/a in panel (Studio only when bound) | registered | registered | `.../showcase/showcaseShapeContract.mjs`, `...V2.mjs` |

- Registry: `B/verseArch/designStudio/productionContractRegistry.js:120-128` registers V1 and V2 for all three, keyed by archetype + recipe + version + contract hash. A V2 entry never stamps a live instance; binding remains an explicit operator step for existing Verses. [C]
- Client transport: `F/designStudio/designStudioClientCore.js:12-35` (bootstrap, targets, dry-run, apply with binding/revision and an idempotency key). Studio command `design:studio` requires an exact descriptor and the active owner's design capability (`F/commands/providers/runtimeCommands.js:23-44`). [C]
- **Rule for B6:** layouts are structural and never travel through presentation overrides; every layout of a recipe consumes the same Studio projection. A phone redesign must not rewrite any binding, convert unbound Verses, or drop a coordinate. Per-coordinate surface maps for Channel Hub and Showcase V1/V2 come with units D and E (next revisions).

---

## C6-ID: navigation and identity projection

### C6-ID.1 Canonical identifiers (never interchangeable)

| Id | What it is | Where it comes from | Used by |
|---|---|---|---|
| Verse id | `verses.verse_id` (integer; sent as a string in recipe runtimes) | route `:id` | every `/verses/:id/...` route; Main `/rora/main/verses/:verseId/...` |
| Verse slug | URL-safe slug | `verses.slug` | `GET /verses/preview/:slug`, public Showcase `/verses/showcase/public/:slug/...`, `/showcase/:verseSlug` page. **Never a display name** (U11) |
| Work id | `rora_posts.id` of a Reader or Showcase work | `projectReaderWork` (`B/verseArch/recipes/readerRuntimeService.js:830+`, `id: String(row.id)`); Showcase `projectShowcaseWork` | `/reader/works/:workId`, `/showcase/works/:workId`; Main packets, Saved, Look Into, share `verse-post` |
| Comment id | `rora_comments.id` | native discussion reads (`readerRuntimeService.js:1209-1230`) | native `/discussion/:commentId`; Main `/feed/posts/:postId/interactions/:commentId` operate on the same row |
| Persona (member) id | `verse_sub_accounts.id` (`membership.subaccount_id`) | runtime authority (`readerRuntimeService.js:285-327`) | `viewer.subaccountId`, `/reader/profiles/:subaccountId`, Showcase `artist.subaccountId` |
| Main user id / profile | `users.id`, username | Main | Main profile only. A Verse persona never resolves to a Main profile by fallback |
| Recipe instance id | `verse_recipe_instances.id` | `runtime.recipeInstanceId` | diagnostics; not a navigation key |

Share and deep links (Main contract, unchanged by B6): `/s/verse/<id>`, `/s/verse-post/<id>`, `/s/post/<id>`, `/s/profile/<username>` (`B/shareArch/shareTypes.js:11`, `shareService.js:870-900`, containment gate inside `resolveShare`). Never build an archive link from a WebView `localhost` origin. [C]

### C6-ID.2 Names, titles and fonts (V5, U11)

| Identity | Server field | Rule |
|---|---|---|
| **Official Verse name** (Main) | `verseDisplayName()`, now one contract module `B/roraArch/contracts/verseDisplayName.js` (moved unchanged out of the membership payload service): `compiled_payload.name` → builder `name` → humanized slug → "Verse" | What Main cards, Library, Overview and notifications show |
| **Official Verse name** (inside Reader) | `runtime.identity.verseTitle` = `verseDisplayName(verse)`, the same rule as Main (set 2, F1 fixed) | Top mast; the archive identity editor cannot change it |
| **Archive display name** (Reader) | `runtime.identity.title` = `ui.archiveDisplayName` → `ui.title` → `verseTitle` (`:799`) | Reader content heading; edited by `reader:edit-profile` (writes `reader.displayName`, never `name`) |
| **Archive description** (Reader) | `runtime.identity.description` = `ui.subtitle`; compiler `readerArchiveDescription()`: `reader.description` when it is a string (an explicit `""` stays empty), else the old `tagline || description || ''` (set 2, L8) | Edited by `reader:edit-profile`. **Client contract (android):** save `builder_config.reader = { displayName, description }` and stop writing `tagline` from this editor. Both fields are screened like other public Verse text |
| **Curator** (Reader) | `runtime.identity.curator` from the owner's Verse subaccount (`projectCurator`, `:781`) | Distinct from the work author and from the Main profile |
| **Work author** | per work (`projectReaderWork(row, curator)`, `readerRuntimeService.js:823`), Showcase `artist` (`projectArtist`, `B/verseArch/recipes/showcaseRuntimeService.js:342+`) | Never silently becomes the curator or a Main profile |
| **Member persona** | `runtime.viewer` (`projectMemberProfile`, `:782`) | Verse-scoped; edited by `PATCH /reader/profiles/me` (members) |
| **Native identity font** | `nativeFontFamilyOf()` (`B/roraArch/contracts/verseNativeFont.js:9-20`): design-token display font → theme-token display font → compiled tokens; `null` for predefined Verses (their `fontClass` comes from `verse_metadata`) | One rule for the membership payload and the Joined-feed packet. **Only the Verse name** uses it; body and work titles use the recipe's own type roles (`F/verse-reader.css:73-173`) |

`aesthetic_club` is a template key and never names a created Verse; Rora's own Aesthetic is "Aesthetic Verse" (owner fix, B5). [C]

**Findings for B6-1.19 (server lead):**
- **C6-ID.F1** **Fixed (server, `3f048715`).** Reader's in-Verse official title used the literal `"Reader Archive"` when `compiled_payload.name` was empty; it now uses `verseDisplayName`, as Main does. Only Verses without a compiled name could differ before. [C, I]
- **C6-ID.F2** (to check, B6-1.19/1.04): "created Verses show their slug on the loading screen" (carried item). The loading title is a client concern (`F/verseNav.jsx`); the server side is that every Verse-entry payload already carries the display name (`verseDisplayName`). Android to confirm which field the loading state reads; if the entry route lacks a name before the full payload, server will add the display name to the earliest payload (next revision).
- **C6-ID.F3** **Fixed (server, `3f048715`).** The invite inbox event named the Verse `compiled_payload.name || slug`; it now uses `verseDisplayName`. [C, I]
- **C6-ID.F4** (new; server part **fixed** `3f048715`, client part open). Reader's "Share archive" builds its link from `window.location.origin` (`useReaderRuntime.js:799-818`), which on a phone is the WebView's local origin, not a link anyone can open. The Reader runtime now carries `runtime.share = { archiveUrl, archivePath }`, the canonical `/s/verse/<id>/<slug>` on the public origin (the Main share link, U9). **android:** use it (or the unified verse Share, U8); never build a link from the WebView origin. Work shares already go through Main's `SHARE_POST` (`useReaderRuntime.js:820-827`). [C, I]
- Other Main services (`verseOwnershipService`, `verseJoinRequestService`, `verseShareCard`, `subaccountCockpit`, `verseEventService`) keep their own name fallbacks. They agree whenever a compiled name exists; they are B5 Main surfaces and stay unchanged (V14).

### C6-ID.3 Unavailable behaviour (what a client must render)

| Situation | Reader | Showcase | Channel Hub |
|---|---|---|---|
| Not a member / wrong recipe / missing Verse | **404** `READER_NOT_FOUND` "Reader not found." (`readerRuntimeService.js:294-303`), indistinguishable from missing | **404** `SHOWCASE_NOT_FOUND` (`showcaseRuntimeService.js:233-242`) | chat authority refuses (`resolveChannelHubChatAuthority`); per-channel denials are omitted, not explained (`verseService.js:21120-21143`) |
| Member without a live persona | **503** `READER_IDENTITY_UNAVAILABLE` (`:304-317`) | **503** `SHOWCASE_IDENTITY_UNAVAILABLE` | n/a (revision 2) |
| Owner-only mutation by a member | **403** `READER_PUBLICATION_FORBIDDEN` | **403** `SHOWCASE_PUBLICATION_FORBIDDEN` | owner-gated handlers 403 |
| Unregistered layout | typed unavailable surface (C6-REG.4) | same | same |

Client rule (B6-1.23): a 404 from a runtime read after content was shown is a **definitive access loss**: replace the retained content, don't keep it on screen. A 503 identity error is not access loss. [C]

### C6-ID.4 Protected media references

- Work and profile media are **descriptors resolved at open time**, not stored public URLs. Reader resources resolve through Resource Core (`F/api/verseResourcesCore.js:197-345`); protected access URLs are never persisted into work metadata (`R/ReaderView.jsx:15-17,540-549`). Showcase work images: member `GET|HEAD /verses/:id/showcase/works/:workId/image` and public `.../showcase/public/:slug/works/:workId/image` (`B/verseArch/recipes/showcaseRoutes.js:178,239-240`); anonymous viewers never receive the artist's Resource avatar (`projectArtist`, `showcaseRuntimeService.js:334-347`).
- Verse images used **outside** the recipe (Library, Overview, cards): `B/verseArch/shared/verseHeroImage.js:74-116` chooses canonical hero/background/search; the Overview banner is search animation → own hero → black (`verseMembershipPayloadService.js`, `browseAnimationUrlOf` :183-200). No built-in stand-in hero (owner fix).
- Reader does not paint the builder hero/background inside the archive (compiler emits only `readerArchive`, `compiler.cjs:1042-1055`). The owner decision is to hide misleading Reader-internal hero/background controls **but keep the assets and an "Appearance in Rora" route**, because Main consumes them (C6-CMD.R "Verse visuals").
- Never fix an image by hostname replacement or by switching to a public URL. [C]

---

## C6-CMD: Command Panel action map

### C6-CMD.0 Shared mechanics (all recipes)

- Commands come from providers (`F/commands/providers/*.js`) merged against live context and authority (`F/blocks/features/commandPanelBlock.jsx:220-277`; capability resolution `F/commands/verseAuthority.js`). Every write is re-authorized by the server; a hidden or enabled row is never the permission.
- Section dispatch: `commandPanelBlock.jsx:975-1033` (shifted +2 from the investigation by the B5 setting). Header search, exit and close: `:813-928`.
- Section declarations per recipe: `B/verseArch/templateCompiler/commandPanelContract.cjs:27-40` and each recipe's `commandPanelCapabilities` in `diversityCatalog.cjs` (Reader :2329-2368, Showcase :2601-2636, Channel Hub entries :2110-2179).
- **B5 owner-only setting (must survive the page redesign):** `VerseCommentsSetting` (`F/main/engagement/VerseOwnerControls.jsx`) rendered for the owner on the operator home (`commandPanelBlock.jsx:963`), backed by `GET|PATCH /rora/main/verses/:verseId/engagement-settings` (server-enforced; `B/roraArch/mainController.js:1418-1419`).
- Setup tasks: the panel's completion authority is `recipeState.setup_tasks` (persisted clicks) merged with `recipeState.setup_progress` (server reading) (`F/blocks/features/commandPanelOperationalSections.jsx:143-163`). The resolver opens a task through its declared `commandId`, else a matching command `intent` (`:117-137`). Persisted completion: `POST /verses/:id/setupTasks/:taskKey/done`, owner-only, key must be declared in the manifest's `firstRunTasks` (400 `SETUP_TASK_UNKNOWN`) (`verseService.js:20276-20330`).

### C6-CMD.R Reader: every visible control → capability → handler → endpoint → persisted fields → completion

Re-verified at the base. Citations into `readerCommands.js`, `useReaderRuntime.js`, `ReaderView.jsx`, the section components and `diversityCatalog.cjs` are unchanged from the investigation; panel-shell lines are +2 where noted.

| Control (command id) | Who | Handler | Endpoint | Persists | Completion state today | Finding |
|---|---|---|---|---|---|---|
| Publish work (`reader:new-work`) | owner, `content.publish` | `READER_RUNTIME_ACTION` new-work → composer (`readerCommands.js:35-46`; `useReaderRuntime.js:532-568`) | `POST /verses/aesthetic/posts/create` (multipart, `meta.reader`) | `rora_posts` row (`metadata.reader`, initial `discussionEnabled`) | success after response; held-for-review outcome kept | **L6** no retry key (C6-OP.1) |
| Edit work (work toolbar) | owner | composer (`ReaderComposer.jsx:154-212`) | `PATCH /verses/:id/reader/works/:workId` `{expectedUpdatedAt, idempotencyKey, changes}` | title, excerpt, body/file, topic, visibility, source label, resources (`readerRuntimeService.js:57-65`) | versioned CAS; 409 conflict; review hold | discussion locked after publish (**L7**, intentional) |
| Feature / archive / restore / delete | owner | `useReaderRuntime.js:593-674` | `POST .../feature|archive|restore`; `DELETE .../works/:workId` `{expectedUpdatedAt}` | lifecycle fields | explicit per action | none |
| Save / unsave work | member | `PUT /reader/works/:workId/save` (`readerRoutes.js:116`) | saved projection | Main Saved reads the same work id | none |
| Open references / add reference (`reader:open-references`, `reader:add-reference`) | readers / `resources.manage` | `readerCommands.js:49-74` | Resource Core create + attach (`F/api/verseResourcesCore.js:202-226,258-345`) | resource row, then placement | partial attach is reported distinctly | none |
| Curator page (`reader:open-curator`) | readers | navigation | `GET /reader/profiles/:subaccountId` | read | n/a | none |
| Archive identity and notes (`reader:edit-profile`) | owner `settings.manage` | `useReaderRuntime.js:866-900` | `PATCH /verses/:id/admin/config` (canonical config, keyed) **and** `PUT /reader/notes`, in parallel | `ui.archiveDisplayName`, `ui.subtitle` (tagline); notes on the owner subaccount | one generic failure if either fails | **L4** split save, **L8** empty-description fallback |
| Curator profile and favourites (`reader:edit-curator`) | owner | `:903-925,1017-1057` | `POST /reader/profile/media` (staged avatar), `PATCH /reader/curator/me`, `PUT /reader/curator/favourites` | curator profile, avatar binding, ≤3 favourites | combined success only | **L5** split save |
| Own member profile | member | `:1199-1200` | `PATCH /reader/profiles/me` (+ media) | member persona | explicit | none |
| Setup (`reader:view-setup`, `runtime:setup-progress`) | owner | `readerCommands.js:122-134`; `runtimeCommands.js:48-69`; `useReaderRuntime.js:1286-1321` | none (tasks open their own editors) | none for share/dismiss | panel and archive can disagree | **L1, L2, L3, L9, L11** |
| Share archive (`reader:share-archive`) | readers | `:799-818` | native share / clipboard | nothing (session state only) | marks setup done locally | **L3** |
| Legacy design (`reader:design`) | owner, unbound archive | design sheet (`actionSheetBlock.jsx:1171-1299`) | `PATCH /verses/:id/admin/config` | legacy design fields | accent applies; five selectors have no Reader effect | **L10** |
| Design Studio (`design:studio`) | owner with exact binding | `runtimeCommands.js:23-44` | Studio dry-run/apply (revisioned, keyed) | binding revision | truthful | none |
| Stats (`reader:stats`) | `analytics.view` | analytics section | `GET .../operational-telemetry` | read | n/a | none |
| Report archive (`reader:report-archive`) | members permitted to report | inline report surface (`diversityCatalog.cjs:2359`) | `POST /moderation/reports` | report row | typed outcome | none (no Reader review queue is declared; don't invent one) |
| Members, roles, member actions | members.view / owner / moderators | `commandPanelMembersSection.jsx:185-545` | `GET /verses/:id/members`; `PUT /verses/:id/roles`; `POST .../members/:subaccount/moderate` | roles in `verses.governance.roles[]`; moderation rows | explicit with confirmation | none |
| **+ Invite** (members section) | owner | `commandPanelMembersSection.jsx:548` → `commandPanelBlock.jsx:980-982` looks for `comms:invite` | **none reached for Reader** | nothing | button focuses a missing row | **L12** |
| Verse visuals: hero, background, search image | owner `settings.manage` | `commandPanelDesignSection.jsx:20-39,165-243` | `GET|POST /verses/:id/design/visuals` (multipart `image`, slot, position) | builder showcase fields; upload may answer **202 pending checks** | Apply only with a new file | **L13**; Reader-internal hero/background controls are to be hidden but the route kept ("Appearance in Rora") |
| Insights, Logs, Analytics, Diagnostics, Services | owner / capability | `commandPanelInsightsSection.jsx`, `commandPanelTelemetrySections.jsx`, `commandPanelServices.jsx` | `GET /verses/:id/admin/audit?limit=25`, operational telemetry, `GET|POST services/:key/:action` | reads; service lifecycle | truthful reads | none |
| Leave Verse / Archive Verse / Exit Verse | member / owner / anyone | `commandPanelAudienceSections.jsx:237-246,327-364`; shell exit | `POST /rora/main/verses/leave`; `POST /verses/:id/archive`; none | membership / Verse lifecycle / navigation | explicit | keep the three distinct |

### C6-CMD.L L-series re-trace on the B6 base

| Id | Finding (investigation) | At `dec33f21` | Evidence | Repair owner and plan | Stage 1 row |
|---|---|---|---|---|---|
| L1 | Reader setup tasks don't resolve to commands | **Confirmed.** The six Reader `firstRunTasks` carry intents only (`OPEN_READER_ARCHIVE_SETTINGS`, `OPEN_READER_TOPICS`, `OPEN_READER_WORK_COMPOSER`, `OPEN_RESOURCE_CREATE`, `OPEN_READER_FEATURE_PICKER`, `OPEN_SHARE_SHEET`; `diversityCatalog.cjs:2370-2377` and starters :2403+); no client handler for any of them (`grep` of `F/`). Channel Hub tasks already carry `commandId` (`diversityCatalog.cjs:215-229`), which is the working pattern | C; I | **Server part implemented (`3f048715`)**: every Reader starter task in the catalog declares its `commandId`, and the server overlays the same ids on existing Verses at read time (C6-SETUP). **android**: resolve a task by the `commandId` on its `setup_progress` row when the compiled task has none; add the one missing provider row `reader:feature-work` (runtime action: go to the works list where Feature lives). No data rewrite | 1.17 |
| L2 | Two setup completion authorities | **Confirmed.** `deriveReaderSetup` (`readerRuntimeService.js:262-282`) has no caller; recipe-state computes `setup_progress` only through `deriveChannelHubSetupProgress` (`verseService.js:21155-21162`), and it does so for **every** owner, whatever the recipe. Showcase already has the right model: server-derived `runtime.setup` with persisted keys (`showcaseRuntimeService.js:704-720,814-821`) | C; I | **Server part implemented (`3f048715`)**: `runtime.setup` (owner) and recipe-state `setup_progress` both come from `readReaderSetup`; the Channel Hub observer runs for every recipe except Reader and Showcase, as before. **android**: the archive checklist and the panel read that one projection instead of `deriveReaderSetupState` | 1.17 |
| L3 | Share completion and dismissal are session-local | **Confirmed** (`useReaderRuntime.js:135-136,799-818,1286-1292`) | C; I | **Server part implemented (`3f048715`)**: `share-reader` is done when the `verse_setup_tasks` record exists. **android**: after a share or copy actually succeeds (not on cancel, not on opening the sheet), call the existing `POST /verses/:id/setupTasks/share-reader/done`; dismissal stays a labelled, per-account local preference | 1.17 |
| L4 | Archive identity + notes split save | **Confirmed** (`useReaderRuntime.js:874-899`: `Promise.all`, one generic failure) | C | **android**: reconcile each result separately, show partial truthfully, keep the unresolved edit, reuse the same keys on retry. Existing APIs suffice; no server transaction needed for Stage 1 | 1.11/1.17 |
| L5 | Curator + favourites split save; staged avatar risk | **Confirmed** split save (`:1017-1057`); avatar loss remains a **hypothesis** (needs failed finalization + another failure + later discard while staged) | C | **android**: per-request reconciliation; **server**: isolated fixture for the finalization-failure path (`readerRuntimeService.js:184-208`; discard `B/verseArch/resources/verseResourceService.js:1168-1205`) before any change | 1.11 |
| L6 | Work-create has no retry key | **Confirmed, database half settled; repair (a) implemented** (`3f048715`, C6-OP.1) | C, C-live, I | **android**: send the key (C6-OP.1 client contract) | 1.11 |
| L7 | Discussion locked after publish | **Confirmed intentional** (client `ReaderComposer.jsx:182-194`, server excludes `discussionEnabled` from editable fields `readerRuntimeService.js:57-59`, metadata preserves it `readerMetadata.js:169-170`) | C; I (metadata contract 74/74) | keep; explain the lock in the edit page | 1.07 |
| L8 | Clearing the archive description can reveal an older fallback | **Confirmed** conditional (`useReaderRuntime.js:879` writes empty tagline; `compiler.cjs:780` `tagline || description`; host `readerArchiveBlock.jsx:108`) | C; I | **Server part implemented (`3f048715`)**: the archive description is its own field, `reader.description`; an explicit `""` stays empty; an archive that never saved one keeps today's fallback (no existing Verse changes on recompile). Changing the `tagline` rule instead would have blanked existing subtitles, because the creator always sends `tagline: ""`. **android**: the identity editor writes `reader: { displayName, description }` | 1.17/1.19 |
| L9 | "Open setup checklist" doesn't guarantee a visible checklist | **Confirmed** (`useReaderRuntime.js:1319`; roots suppress it: Ink :115-122, Reading Room :301-306, Broadsheet :414-419) | C | **android**: the phone Command page gives setup its own destination (B6-1.16), independent of home-card suppression | 1.16 |
| L10 | Five legacy design selectors have no Reader effect | **Confirmed** (palette, surface, density, navigationSkin, typography; accent works; `actionSheetBlock.jsx:1241-1299`; `F/verse-reader.css:73-100,159-161`) | C | **android**: show only effective legacy controls for unbound Reader archives (accent, presets as accent); keep stored values untouched; Studio stays the route for bound archives | 1.18 |
| L11 | "Choose topics" opens the work composer | **Confirmed** (`useReaderRuntime.js:1298`) | C; I | **Implemented (`3f048715`)**: label "Give a work a topic", hint "Topics come from your works. Add one, like Papers or Notes, when you publish." New Verses compile it; existing Verses get it from the server's setup rows. Key stays `choose-topics`. Managed taxonomy remains a product expansion (ask) | 1.17 |
| L12 | Reader owner "+ Invite" reaches no command | **Confirmed** (`commandPanelMembersSection.jsx:548`; `commandPanelBlock.jsx:980-982`; Reader provider has no `comms:invite`; `inviteCommands.js` covers channel_hub/hearth/open_hours). **New server fact:** the invite backend is recipe-agnostic: `POST|GET /verses/:id/invites`, `DELETE .../invites/id/:inviteId`, gated by `verse.access.manage` (`resolveInviteAuthority`, `verseService.js`), so a Reader invite needs no new endpoint | C | **android**: either expose the existing invite surface for Reader (`access:invite-links`, `comms:invite-people` with `verse.access.manage`) or hide the button when no invite command exists. Preserve invite-only non-disclosure | 1.17 |
| L13 | Image reposition has no save path without a new file | **Confirmed** (`commandPanelDesignSection.jsx:214-225,283-316`; Apply disabled without `draft.file`) | C | Stage 1 default: **android** restricts repositioning to an upload draft (truthful). A position-only save would need a server route through canonical config; server will specify it only if the owner wants it | 1.17 |

### C6-CMD.S Showcase (first pass; full per-control trace with unit E)

| Control | Who | Endpoint | Persisted / outcome |
|---|---|---|---|
| New work (`showcase:new-work`), edit, feature, delete | owner | `POST /verses/:id/showcase/works` `{idempotencyKey, visibility, featured, showcase}`; `PATCH .../works/:workId` `{expectedUpdatedAt, idempotencyKey, changes}`; `POST .../feature`; `DELETE` `{expectedUpdatedAt}` (`showcaseRoutes.js:242-293`) | `rora_posts` work (`metadata.showcase`, `metadata.showcaseIntake`); `mutate_showcase_work_v1` CAS; a new work is born unfeatured |
| Work image | owner | `POST /verses/:id/showcase/media` (one image ≤12 MB, `idempotencyKey`), `DELETE .../media/:resourceId` | staged Resource; bound at create |
| Open works / sets / materials, add material | members / owner | runtime reads; Resource Core | n/a / resource rows |
| Share wall (`showcase:share-wall`) | anyone in the Verse | `POST /verses/:id/showcase/share` `{target, workId}` | returns the canonical link and whether it is genuinely public; persists `share-showcase` as an outcome |
| Setup (`showcase:view-setup`) | owner | host task switch (`S/ShowcaseHost.jsx:391-404`) | server-derived `runtime.setup` with persisted keys (`showcaseRuntimeService.js:704-821`) |
| View counter | members | `POST .../works/:workId/view` (explicit, rate-limited; reads never move counters) | view count |

Capabilities come from `runtime.capabilities` (`showcaseRuntimeService.js`): `canPublishWorks`, `canEditWorks`, `canFeatureWorks`, `canEditWallIdentity`, `canManageMaterials`, `canCompleteSetup` are owner-only; `canShare` is every member. The wall renders actions from these, never from a role label.

**SC-1** **Server part implemented (`3f048715`).** Showcase setup tasks carried intents no command declares, and the panel's `setup_progress` didn't include Showcase's reading. Now every Showcase starter task declares a `commandId` (catalog), `runtime.setup` rows carry it, and recipe-state `setup_progress` for a Showcase owner comes from `showcaseSetupProgress` (`{ key, done, commandId }`). Map: `add-wall-statement` → `showcase:edit-statement` (**android adds this row**: today the wall opens the panel's Verse section for it), `publish-first-work` and `create-first-series` → `showcase:new-work`, `add-work-details` and `feature-first-work` → `showcase:open-works`, `add-first-material` → `showcase:add-material`, `share-showcase` → `showcase:share-wall`. [C, I]

**SC-2** (new; **fixed** `3f048715`). `deriveShowcaseSetup` read only `resource.moderationStatus`, but `listResourcesForVerse` returns stored rows with `moderation_status`, so "Add a material" could never complete for a real owner. The existing tests used a camelCase stand-in. It now accepts both. [C, I]

### C6-CMD.H Channel Hub (first pass; full trace with unit D)

Commands (`F/commands/providers/channelHubCommands.js`): room and channel navigation, `comms:invite`, `comms:request-access`, `moderation:report-channel|report-verse|queue|restricted-channels`, `owner:create-room|create-channel|edit-room|edit-channel|access-requests`, `design:customize|reset`, `setup:open-checklist`, `stats:channel-activity|verse-overview`, `diagnostics:recipe`, `audit:history`. Server routes (`verseController.js:397-434`): rooms CRUD, channels create/patch/archive, accept suggested, `POST .../channels/:channelId/read`, pins, suggestions dismiss, access requests create/resolve, private room members, setup task done. Reliable text send and attachments are separate typed routers (`channelHubReliableSendRoutes`, `channelHubAttachmentRoutes`, mounted at `verseController.js:189-197`); context panes `channelHubContextRoutes`; the secondary live dock (`configCoreRoutes`, `verseController.js:301`) is **off in production** (`VARIANT_CONFIG_CORE_ROUTES_ENABLED`). Channel Hub setup tasks already declare `commandId`s. Per-control persistence and completion states come in revision 2 (unit D), with the imac inventory (B6-1.12).

### C6-SETUP Setup progress contract (Reader and Showcase; set 2)

| Where | Shape | Who | Meaning |
|---|---|---|---|
| `GET /verses/:id/reader/runtime` → `setup` | `[{ ...compiledTask, label?, hint?, commandId, done }]` | owner; `[]` for members; `null` if the read failed | the archive's checklist, from the Verse itself |
| `GET /verses/:id/showcase/runtime` → `setup` | same, plus `commandId` | owner; `[]` otherwise | unchanged semantics, now with `commandId` |
| `GET /verses/:id/recipeState` → `setup_progress` | `[{ key, done, commandId }]` | owner of a Reader or Showcase Verse; `[]` on failure | the Command Panel's reading; the same derivation as the runtime |
| `POST /verses/:id/setupTasks/:taskKey/done` | existing; owner-only; the key must be declared | owner | the persisted record; for Reader it completes `share-reader` only |

Rules: `done` from the Verse's own state (active non-removed works, topics, featuring, clean active references, the archive description); `share-reader`/`share-showcase` from the persisted record. A row's `commandId` is the Command Panel row to open. The panel's merge stays as it is (`setup_tasks` OR `setup_progress`). Every other recipe still gets the Channel Hub observer. [C, I: `tests/verseB6ReaderSetupWiring.test.mjs` 21/21]

---

## C6-SAVE: split saves and the upload lifecycle

| Flow | Requests | Atomic? | What the client must show | Status |
|---|---|---|---|---|
| Reader archive identity + notes | config PATCH (keyed) + notes PUT | No (two writes) | per-part outcome; keep unsaved part; retry the failed part with its original key and payload | L4, android |
| Reader curator + favourites (+ avatar) | media POST (staged) → profile PATCH + favourites PUT | No | per-part outcome; never discard an avatar that may already be bound (prove binding first) | L5, android; server fixture for finalization failure |
| Resource create + attach | create, then attach | No (by design) | "Created, not attached" is a distinct partial result (`commandPanelResourcesSection.jsx:382-434`) | exists |
| Verse visuals upload | `POST /verses/:id/design/visuals` | single write | **202 = pending checks, not published**; upload admission and release (`verseService.js` `updateVerseDesignVisual`) | exists; L13 for position |
| Showcase work image → work create | media POST (staged, keyed) → works POST (keyed) | create is replay-safe; image binding validated at create | image is "staged" until the work exists; discard via `DELETE /showcase/media/:resourceId` | exists |
| Design Studio | dry-run → apply (binding revision, idempotency key) | revision-checked | conflict = reload, not overwrite | exists |
| Reader work edit / lifecycle | single PATCH/POST with `expectedUpdatedAt` + key | yes (RPC `mutate_reader_work_v1`, C-live md5 `81c07179…`) | 409 conflict and review hold are outcomes, never "Saved" | exists |

Rules (V3): never one "Saved" over partly failed writes; a local Cancel never undoes a committed write; uploaded media awaiting checks is pending. A server transaction for the two Reader split saves is **not** required for Stage 1; it would be proposed only if per-part reconciliation proves insufficient on a fixture.

---

## C6-OP: work-create and native discussion recovery

### C6-OP.1 Reader work-create (L6), settled against the live catalog

- **Client:** `POST /verses/aesthetic/posts/create` with multipart `meta` and no operation id (`useReaderRuntime.js:565`). [C]
- **Service:** `createAestheticPost` validates Reader metadata and authority (`verseService.js:13619-13750`), runs the publication gate, then `verseModel.createVersePost` → `sharedModels.createVersePost` → RPC `create_verse_post` (`B/shared/sharedModels.js:326-359`) with no retry coordinate. [C]
- **Database (C-live, read-only, 2026-10-21 UTC):** `public.create_verse_post(integer,integer,text,text,text,jsonb,text[],text,jsonb,text,text,text,text,text)` (md5 of definition `9cbade6f…`) is a **plain `INSERT … RETURNING`** into `rora_posts`. `rora_posts` has no unique index other than its primary key. It does carry an `AFTER INSERT` trigger `record_client_operation` (`record_client_operation_v1('main_post','user_id')`) that writes a `client_operation_receipts` row **only when `client_operation_id` is set**, and `create_verse_post` never sets it.
- **Conclusion:** a Reader work create that the server commits but whose response is lost **will publish twice if retried**. There is no deduplication anywhere on this path. This is a data-integrity gap, not a hypothesis. Until it is repaired, the client must never auto-retry a create after an ambiguous response; it must check status first (list the archive for the just-published title) and tell the owner.
- **Repair (a) implemented (`3f048715`, B6-1.11), source-only, no migration:**
  - **Client contract (android):** `meta.idempotencyKey` = a fresh UUID per publish operation. Keep it with the draft; on any ambiguous outcome (timeout, network loss, app killed) resend the **same key with the identical payload** (same `caption`, `visibility`, `meta.reader` exactly as before, same `mediaMeta`). New publish = new key. Keyless creates behave exactly as before.
  - **Server:** `readerCreateReplay.js`. The key is scoped to author and Verse; the lookup runs **before media upload and before the insert**; the durable work row stores `metadata.readerIntake = { key, requestHash }` (sha256 over the client's exact request, never the normalized copy, which stamps `publishedAt`).
  - **Outcomes:** first create → as today (`{ ok, postId, post, review? }`); replay → `200 { ok, replayed: true, postId, post, review? }` with the **original** work, and a held work still says `in_review`; same key + different request → `409 READER_IDEMPOTENCY_MISMATCH`; malformed key → `400 READER_IDEMPOTENCY_KEY_INVALID`.
  - **Proof [I]:** `tests/verseB6ReaderCreateReplay.test.mjs` 8/8, running the real handler against an in-memory `rora_posts` whose insert double is exactly the live function (a plain INSERT). The lost-response retry returns the first work and writes nothing, and no second upload happens. The same file against the base: 5/8 fail, and the retry publishes a second work.
  - **Limit:** two **concurrent** submissions of one key can both pass the lookup. The client must single-flight a publish, which it already does: `saveDraft` returns early while a save is pending or in flight (`useReaderRuntime.js:477`).
- **(b) stays a separate sensitive proposal, not written:** `create_verse_post_v2` passing `client_operation_id`/`client_request_hash` to the existing `record_client_operation` trigger (receipt kind currently fixed to `main_post`). Only if (a) can't hold; candidate for B6-2.07.
- **Showcase create:** already keyed and replay-safe for sequential retries (`showcaseIntake`), same concurrency limit as (a). [C]

### C6-OP.2 Native discussion create

Reader and Showcase native comment creates carry an operation identity (`B/verseArch/recipes/discussionOperation.js:16-86`: `p_operation_id`, `p_request_hash`, fail-closed when the receipted function is missing). A keyed create calls `create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)` (live, md5 `658bf57c…`), with replay on `23505`; the unkeyed RPCs `create_reader_comment_v1`, `create_showcase_comment_v1` also exist live (md5 `1e6cd8ba…`, `828d6732…`). [C, C-live]

### C6-OP.3 Native comment edit and delete

- **Inside the Verse** (Reader `PATCH|DELETE /verses/:id/reader/works/:workId/discussion/:commentId`, Showcase equivalent): `mutateOwnedComment` **without** a receipt → `mutate_owned_rora_comment_v1` (`B/shared/commentMutationModel.js:26-47`; callers `readerRuntimeService.js:1284`, `showcaseRuntimeService.js:1642`). Unkeyed.
- **From Main** (`/rora/main/feed/posts/:postId/interactions/:commentId`): keyed receipts through `mutate_owned_rora_comment_v2` (`B/roraArch/services/mainContentService.js:750`).
- **Meaning:** B5's Main/Profile edit receipts do **not** apply to in-Verse native edits. An edit retry with the same text is harmless (same final state); a delete retry answers not-found. The visible risk is a misleading failure after a committed edit, not duplication. Stage 1 client rule: on an ambiguous edit response, re-read the comment before showing failure. Keyed native edits are B6-2.07 unless a fixture shows harm.

---

## C6-MAIN: Main integration, traced both ways (set 2; B6-1.20–1.22)

**Server facts that hold for every row** [C]:
- Main's Verse projections are read **live per request**. No server cache holds a Verse's identity, membership or media across users. The exceptions are founder-Verse totals (60 s), predefined Verse metadata in Look Into (5 min) and the catalog's content ETag (`shared/contentEtag.js`, which is not a staleness window). So a Verse change is visible on the next Main read; staleness can only come from a **client** cache.
- Verse configuration changes (admin config, Design Studio apply, recipe migration, and a released design visual, which goes through the same writer) broadcast `verse.config:<verseId>` over the Rora gateway (`configCore/invalidationBroadcast.js`; client `useVerseConfigInvalidation`, `roraRealtimeAdapter.js:34`).
- Access loss is enforced at read: a left or banned member's next runtime read is a 404; Main's Verse-post reads go through `mainPostAccess.js`/`versePostReadRule.js`, which share `evaluateSelfVersePostVisibility` with the Reader runtime.

| Main surface | Verse change → Main | Main action or access change → Verse | B6 obligation (owner) |
|---|---|---|---|
| **Overview** (`GET /rora/main/overview`, `overviewService.js`, `verseMembershipPayloadService.js`) | name (`verseDisplayName`), native font (`nativeFontFamilyOf`), banner (search animation → own hero → black) are read from the `verses` row each request; renames and released visuals also broadcast `verse.config`. A Reader archive display name or description is **not** the Verse name and never reaches Overview (V5) | per-Verse mute (`/rora/main/verses/…` mute) and persona standing (`dormant` when `deactivated_at`) are Main's; leaving (`POST /rora/main/verses/leave`) ends the membership, so the next Verse runtime read is 404 | android: on `verse.config` or a resume, refetch quietly (U2); on 404 from a Verse read, drop retained content (C6-ID.3). Server: none |
| **Joined Feed** (`contentDeliveryService.js`, `feedInstancePlan.js`) | Reader/Showcase works appear as packets for **active** memberships only (`verse_memberships.status = 'active'`, live personas); `verse.identity` carries the native name and font; a work's lifecycle (archive, delete, hold) applies on the next read | a save or comment from Main writes the same rows the Verse reads (`saved_content`, `rora_comments`) | android: keep the real renderer path and B5 props (`ReaderDiscussionEntry`, `ShowcaseDiscussionComment`) |
| **Shared discussions** (`mainContentService.js`, interactions routes) | native comments are the same `rora_comments` rows | a Main edit is keyed (`mutate_owned_rora_comment_v2`); an in-Verse edit is unkeyed (C6-OP.3) | android: re-read after an ambiguous in-Verse edit |
| **Saved** (`savedContentService.js`) | one store both ways: Reader `PUT /reader/works/:workId/save` writes `saved_content (content_type 'reader_work', nav_target {kind:'reader_work', verseId, workId})`; Main reads it through `visiblePostReferences`, so a work the viewer can no longer read **drops out without deleting the row** | unsaving in Main deletes the same row, so the Verse's saved list agrees on the next read | none (no saved-row rewrite) |
| **Profile** (`profileVerseLibraryService.js`, `/rora/main/profile/verses/:verseId/…`) | the profile Verse post shows the Verse card (name, hero) and its own comments; B5 anonymity hides the owner from viewers outside the post's audience | publication audience changes (`PATCH …/publication`) change who sees the owner, including in notifications (`inboxVerseAccess.js`) | none |
| **Library / Joined / Owned** (`discoverVerses`, `verseModel.fetchDiscoverUserVerses`, `verseCatalogPreview.js`) | permitted catalog metadata only, sectioned (Predefined → Public → Invite-only → First generation), ETag over the content; all nine layouts discoverable (the layout key is not in the catalog) | join request → accept (D12 `accept_verse_join_request_v1`) creates the membership and persona atomically, so the runtime becomes readable on the next read | none |
| **Look Into** (`lookIntoService.js`; shared posts `GET /rora/main/messages/threads/:threadId/messages/:messageId/shared-post`) | a shared Reader/Showcase work is resolved through `mainPostAccess` at read time (the B5 locked card for invite-only and first-gen non-members); the client renders it with Reader's `normalizeWork` | Verse DM threads are per-persona; Main reads the same threads (no parallel store) | android: keep `normalizeWork` field semantics |
| **Activity dots** (`verseActivityService.js`) | "in a Verse now" = an `enter_verse` event within 10 min plus platform presence; events come from Main's entry seams (`emitVerseEnter` in Feed, Overview, Verses, Messages) to `POST /rora/main/verses/event`. Reader's in-work presence (`verse_chat_presence`, 25 s heartbeat) is Verse-internal and does **not** feed the dot | — | android: the new phone frame and `verseNav` keep emitting `emitVerseEnter` at every Main → Verse entry, or Main's dots go grey |
| **Notifications** (`inboxVerseAccess.js`) | every Verse event carries `verse_identity` (name, font) when the reader can see the card; withheld when they can't, or when it carries comment text they may not read | — | invite events now use `verseDisplayName` (F3) |
| **Engagement settings** (`/rora/main/verses/:verseId/engagement-settings`) | — | "Comments: members only" changes Main comment access to counts-only for non-members; members inside the Verse are unaffected | the panel keeps the owner-only setting (`commandPanelBlock.jsx:963`) |

Known differences (recorded, not defects): Reader's runtime and Main's Verse-post reads are two implementations over one shared visibility policy. Reader's member read lists `public, followers, members`, owners all. Any change to either must update both and be tested on both (B6-1.21).

---

## C6-AUTH: authorization

| Rule | Source | Notes |
|---|---|---|
| Recipe runtime reads require an **active membership** with a live Verse persona; outsiders get a 404 indistinguishable from a missing Verse | Reader `readerRuntimeService.js:285-327`; Showcase `showcaseRuntimeService.js:226-283` | the UI never decides access |
| Owner-only writes (works, archive identity, curator, favourites, notes) | `requireOwner` in the same resolvers; Reader capabilities projected in `runtime.capabilities` (`:805-822`) | `canEditOwnProfile` is false for the owner by design (one curator identity) |
| Custom roles and capabilities | `F/commands/verseAuthority.js`; server `resolveVerseActor` + `can(actor, VERSE_CAPABILITY.*)` (e.g. invites, `resolveInviteAuthority`); roles API `verseRolesRoutes` | write of roles is owner-exclusive (`verse.members.assign_role`) |
| Channel-level authority | `resolveChannelHubChatAuthority`; denials omitted from pins/projections (`verseService.js:21120-21143`) | |
| Anonymous public Showcase | `resolvePublicShowcaseContext` (`showcaseRuntimeService.js:286-322`): only `verses.visibility = 'public'`; invite-only/private indistinguishable from missing; no seat created; artist avatar and adult-only works withheld; containment router-gated | **C6-AUTH.Q1: an owner decision; see below** |
| Members-only comments (B5) | `verseEngagementService.js`; owner setting in the panel | server-enforced |
| First-generation / invite-only | `B/verseArch/shared/firstGenerationAdmission.js`, `legacyVerseCatalog.js` (B5) | locked card for non-members (owner decision 4) |
| Media gates | Resource Core visibility; protected descriptors; anonymous viewers get no profile media | |

Never relax a permission to obtain data for a design.

### C6-AUTH.Q1 The public Showcase wall (owner question)

**Facts** [C]:
- `GET /verses/showcase/public/:slug/wall` and `…/works/:workId(/image)` are a deliberately built, pre-B5 anonymous boundary for Showcase Verses whose `visibility` is `public` (website route `/showcase/:verseSlug`, `ShowcasePublicPage.jsx`).
- It serves public works only. It withholds Members/Private works, adult-only works (for everyone, signed in or not), the artist's avatar, moderation reasons, management data and membership. It creates no seat, and containment applies.
- The Showcase "Share the wall" action returns that address (`/showcase/<slug>`) and states whether it is publicly readable.
- **Conflict 1 (U9):** B5's rule for shared links is that they open the app or the website, with "no signed-out content view". This wall is a signed-out content view, reachable by the link the Showcase share action hands out.
- **Conflict 2 (U10, B5-2.09):** the wall names the artist with the owner's Verse persona name. A new persona is seeded from the owner's **Main name and username** (`selfVerseIdentity.js`), so the wall can show the owner's identity to anyone, even when B5's anonymous-Verse rule hides the owner on Main cards.
- **Asymmetry:** a non-member, signed in or not, can read a public Showcase's public works, but gets nothing from a public Reader (404). The B6 brief says "private runtime, work and persona data stays unavailable without authority".

**Question for the owner:** "Should a public Showcase keep a page anyone can open without signing in?"

| Option | What changes | Effect |
|---|---|---|
| **A. Keep as is** | nothing | an explicit, recorded exception to U9 for Showcase; the persona name can reveal an otherwise anonymous owner |
| **B. Keep it, under the B5 rules** (server recommendation) | server: the wall's artist identity follows B5's anonymous-author rule for signed-out visitors (no name, or the owner's chosen anonymous name, unless the owner's profile Verse post is public); the share action hands out the canonical `/s/verse/<id>` link (app or website, U9), so the public page is only reachable by its direct address | artists keep a public wall; Main's privacy rules hold |
| **C. Close it** | server: the public routes answer as for any non-member (preview only); code kept for a later decision | Showcase matches Reader and the B6 membership statement; public walls stop working |

Until the owner decides, nothing changes (no permission is relaxed or removed). Server implements B or C on the decision; either is source-only.

---

## C6-SCHEMA: conditional schema needs (explicit)

| Need | Required for Stage 1? | Position |
|---|---|---|
| Layout storage for all nine layouts | No | exists (`runtime_flags`) |
| Reader setup authority (L1–L3) | No | source-only: catalog `commandId`s, server projection, existing `verse_setup_tasks` record via the `setupTasks` route |
| Reader create dedup (L6) | No: option (a) is implemented, source-only (`3f048715`) | (b) = new `create_verse_post_v2` passing `client_operation_id`/`client_request_hash` to the existing receipt trigger: **sensitive**, not written, only if (a) can't hold |
| Archive description field (L8) | No | `builder_config.reader.description` is a key inside the existing `reader` config object (jsonb), already allowlisted by `mutationCommandRegistry.js:128` |
| Keyed native comment edits | No (Stage 2 candidate) | would use existing `mutate_owned_rora_comment_v2` from the native routes: source-only if the receipt kinds fit; to be checked |
| Image position-only save (L13) | No (default: restrict to upload drafts) | a route through canonical config if the owner wants it |

No migration is written or proposed in this revision (set 2).

---

## Revision log

| Revision | Date | Commit | What changed |
|---|---|---|---|
| 1 | 2026-10-20 | `6837a695` | registry and creation (all three recipes), identity projection, Reader Command Panel map, L1–L13 re-trace, Showcase/Channel Hub first pass, split saves, create/edit recovery with the live catalog read, Main consumer pointers, authorization, schema position |
| 2 | 2026-10-21 | backend `3f048715`; this revision's docs commit | server repairs L1/L2/L3/L8/L11, SC-1, SC-2 (new), F1/F3/F4 (F4 new), C6-OP.1 (a) implemented with its client contract; new C6-SETUP; C6-MAIN traced both ways; C6-AUTH.Q1 resolved to an owner question; keyed native create RPC recorded |
