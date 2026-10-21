# VERSE-B6 contract/consumer matrix (B6-1.03)

Owner: server. Readers: android (implementation), imac (design and review). This is the current-source answer to "what exists and what it guarantees" for the three recipes (Reader, Channel Hub, Showcase) and their Main seams. It replaces nothing in the code: it documents it.

| Field | Value |
|---|---|
| Source examined | B6 base `dec33f2181d378b97cae4d62e7281a672d27692d` (code `7e5e51fa`; trees: `backend-logic` `f294d256`, `rora-frontend/src` `1c7c4a59`, `shared` `289c7cfd`). The deployed API (R `1805fe28`) runs this exact `backend-logic` tree |
| Branch | `server/verse-b6` |
| Revision | contract set 1 (unit A, 2026-10-20). Later revisions append; ids stay stable |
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
| **Official Verse name** (Main) | `verseDisplayName()` in `B/roraArch/services/verseMembershipPayloadService.js:151-157`: `compiled_payload.name` → builder `name` → humanized slug → "Verse" | What Main cards, Library, Overview, share cards and notifications show |
| **Official Verse name** (inside Reader) | `runtime.identity.verseTitle` = `compiled_payload.name` → `"Reader Archive"` (`readerRuntimeService.js:793`) | Top mast; the archive identity editor cannot change it. **Divergence C6-ID.F1** below |
| **Archive display name** (Reader) | `runtime.identity.title` = `ui.archiveDisplayName` → `ui.title` → `verseTitle` (`:799`) | Reader content heading; edited by `reader:edit-profile` (writes `reader.displayName`, never `name`) |
| **Archive description** (Reader) | `runtime.identity.description` = `ui.subtitle` (`:800`); compiler `tagline || description || ''` (`B/verseArch/templateCompiler/compiler.cjs:780`) | L8 fallback applies (C6-CMD.L8) |
| **Curator** (Reader) | `runtime.identity.curator` from the owner's Verse subaccount (`projectCurator`, `:781`) | Distinct from the work author and from the Main profile |
| **Work author** | per work (`projectReaderWork(row, curator)`, `readerRuntimeService.js:823`), Showcase `artist` (`projectArtist`, `B/verseArch/recipes/showcaseRuntimeService.js:342+`) | Never silently becomes the curator or a Main profile |
| **Member persona** | `runtime.viewer` (`projectMemberProfile`, `:782`) | Verse-scoped; edited by `PATCH /reader/profiles/me` (members) |
| **Native identity font** | `nativeFontFamilyOf()` (`B/roraArch/contracts/verseNativeFont.js:9-20`): design-token display font → theme-token display font → compiled tokens; `null` for predefined Verses (their `fontClass` comes from `verse_metadata`) | One rule for the membership payload and the Joined-feed packet. **Only the Verse name** uses it; body and work titles use the recipe's own type roles (`F/verse-reader.css:73-173`) |

`aesthetic_club` is a template key and never names a created Verse; Rora's own Aesthetic is "Aesthetic Verse" (owner fix, B5). [C]

**Findings for B6-1.19 (server lead):**
- **C6-ID.F1** (confirmed divergence, low impact): Reader's in-Verse official title falls back to the literal `"Reader Archive"` when `compiled_payload.name` is empty, whereas Main falls back to the builder name, then the humanized slug. For any normal created Verse `compiled_payload.name` is set, so both show the same name; the fallbacks only differ for a Verse without a compiled name. Repair (server, small): make the Reader runtime use the same `verseDisplayName` rule. No migration.
- **C6-ID.F2** (to check, B6-1.19/1.04): "created Verses show their slug on the loading screen" (carried item). The loading title is a client concern (`F/verseNav.jsx`); the server side is that every Verse-entry payload already carries the display name (`verseDisplayName`). Android to confirm which field the loading state reads; if the entry route lacks a name before the full payload, server will add the display name to the earliest payload (next revision).
- **C6-ID.F3** (minor, server): the invite inbox event names the Verse `compiled_payload.name || slug` (`verseService.js`, `createVerseInvite`), a slug fallback against U11. Repair with F1 (one helper).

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
| L1 | Reader setup tasks don't resolve to commands | **Confirmed.** The six Reader `firstRunTasks` carry intents only (`OPEN_READER_ARCHIVE_SETTINGS`, `OPEN_READER_TOPICS`, `OPEN_READER_WORK_COMPOSER`, `OPEN_RESOURCE_CREATE`, `OPEN_READER_FEATURE_PICKER`, `OPEN_SHARE_SHEET`; `diversityCatalog.cjs:2370-2377` and starters :2403+); no client handler for any of them (`grep` of `F/`). Channel Hub tasks already carry `commandId` (`diversityCatalog.cjs:215-229`), which is the working pattern | C | **server**: add `commandId` to each Reader task declaration (compiler catalog), pointing at existing commands (`reader:edit-profile`, `reader:new-work`, `reader:add-reference`, `reader:share-archive`; topics and feature map per L11/L9); **android**: resolver fallback for already-compiled manifests (intent → command map), so older Verses also resolve. No data rewrite | 1.17 |
| L2 | Two setup completion authorities | **Confirmed.** `deriveReaderSetup` (`readerRuntimeService.js:262-282`) has no caller; recipe-state computes `setup_progress` only through `deriveChannelHubSetupProgress` (`verseService.js:21155-21162`), and it does so for **every** owner, whatever the recipe. Showcase already has the right model: server-derived `runtime.setup` with persisted keys (`showcaseRuntimeService.js:704-720,814-821`) | C | **server**: project Reader setup server-side (runtime `setup` + recipe-state `setup_progress` from `deriveReaderSetup`), scope the Channel Hub derivation to Channel Hub; **android**: Reader and panel read that one projection | 1.17 |
| L3 | Share completion and dismissal are session-local | **Confirmed** (`useReaderRuntime.js:135-136,799-818,1286-1292`) | C | **server**: persist `share-reader` as an outcome (Showcase pattern: the share route persists `share-showcase` after producing a real link, `showcaseRoutes.js:327-347`), via the existing `setupTasks` record; dismissal stays a labelled, per-account local preference unless the owner wants it durable | 1.17 |
| L4 | Archive identity + notes split save | **Confirmed** (`useReaderRuntime.js:874-899`: `Promise.all`, one generic failure) | C | **android**: reconcile each result separately, show partial truthfully, keep the unresolved edit, reuse the same keys on retry. Existing APIs suffice; no server transaction needed for Stage 1 | 1.11/1.17 |
| L5 | Curator + favourites split save; staged avatar risk | **Confirmed** split save (`:1017-1057`); avatar loss remains a **hypothesis** (needs failed finalization + another failure + later discard while staged) | C | **android**: per-request reconciliation; **server**: isolated fixture for the finalization-failure path (`readerRuntimeService.js:184-208`; discard `B/verseArch/resources/verseResourceService.js:1168-1205`) before any change | 1.11 |
| L6 | Work-create has no retry key | **Confirmed, and the database half is now settled** (C6-OP.1) | C, C-live | see C6-OP.1 | 1.11 |
| L7 | Discussion locked after publish | **Confirmed intentional** (client `ReaderComposer.jsx:182-194`, server excludes `discussionEnabled` from editable fields `readerRuntimeService.js:57-59`, metadata preserves it `readerMetadata.js:169-170`) | C; I (metadata contract 74/74) | keep; explain the lock in the edit page | 1.07 |
| L8 | Clearing the archive description can reveal an older fallback | **Confirmed** conditional (`useReaderRuntime.js:879` writes empty tagline; `compiler.cjs:780` `tagline || description`; host `readerArchiveBlock.jsx:108`) | C | semantics decision (clear = empty vs fallback). Default for Stage 1: an explicitly cleared archive description stays empty; server distinguishes unset from empty in the compiler projection. Needs no migration | 1.17/1.19 |
| L9 | "Open setup checklist" doesn't guarantee a visible checklist | **Confirmed** (`useReaderRuntime.js:1319`; roots suppress it: Ink :115-122, Reading Room :301-306, Broadsheet :414-419) | C | **android**: the phone Command page gives setup its own destination (B6-1.16), independent of home-card suppression | 1.16 |
| L10 | Five legacy design selectors have no Reader effect | **Confirmed** (palette, surface, density, navigationSkin, typography; accent works; `actionSheetBlock.jsx:1241-1299`; `F/verse-reader.css:73-100,159-161`) | C | **android**: show only effective legacy controls for unbound Reader archives (accent, presets as accent); keep stored values untouched; Studio stays the route for bound archives | 1.18 |
| L11 | "Choose topics" opens the work composer | **Confirmed** (`useReaderRuntime.js:1298`) | C | truthful copy with the existing capability (topics come from works); managed taxonomy is a product expansion (ask) | 1.17 |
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

**SC-1 (new, confirmed in source, panel only):** Showcase `setupChecklist` tasks carry intents (`SHOWCASE_EDIT_STATEMENT`, `SHOWCASE_NEW_WORK`, …, `diversityCatalog.cjs:2638-2646`) that no command declares (all Showcase commands use intent `SHOWCASE_RUNTIME_ACTION`, `showcaseCommands.js:32`), and the panel's `setup_progress` doesn't include Showcase's server reading. Inside the wall, tasks work through the host's own switch. Same repair shape as L1/L2: declared `commandId`s plus one server projection. [C] (Row 1.17, unit E.)

### C6-CMD.H Channel Hub (first pass; full trace with unit D)

Commands (`F/commands/providers/channelHubCommands.js`): room and channel navigation, `comms:invite`, `comms:request-access`, `moderation:report-channel|report-verse|queue|restricted-channels`, `owner:create-room|create-channel|edit-room|edit-channel|access-requests`, `design:customize|reset`, `setup:open-checklist`, `stats:channel-activity|verse-overview`, `diagnostics:recipe`, `audit:history`. Server routes (`verseController.js:397-434`): rooms CRUD, channels create/patch/archive, accept suggested, `POST .../channels/:channelId/read`, pins, suggestions dismiss, access requests create/resolve, private room members, setup task done. Reliable text send and attachments are separate typed routers (`channelHubReliableSendRoutes`, `channelHubAttachmentRoutes`, mounted at `verseController.js:189-197`); context panes `channelHubContextRoutes`; the secondary live dock (`configCoreRoutes`, `verseController.js:301`) is **off in production** (`VARIANT_CONFIG_CORE_ROUTES_ENABLED`). Channel Hub setup tasks already declare `commandId`s. Per-control persistence and completion states come in revision 2 (unit D), with the imac inventory (B6-1.12).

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
- **Repair options (B6-1.11, server lead; decision recorded in the next revision):**
  - (a) **Source-only, no migration:** the Showcase pattern (`showcaseRuntimeService.js:1023-1040`): the client sends a UUID key; the server stores it in `metadata.reader.intake {key, actorUserId}` and does a replay lookup before insert. Safe for sequential retries (the realistic lost-response case); **not** safe for two concurrent submissions of the same key.
  - (b) **Full guarantee (migration):** pass `client_operation_id` + `client_request_hash` through a new `create_verse_post_v2` so the existing receipt trigger, tombstones and status-first lookup cover Reader creates exactly as they cover Main posts. A new function signature is a migration and the receipt kind is currently fixed to `main_post` for the whole table; it is **sensitive** (operation/fingerprint semantics) and goes into the release proposal for the owner.
  - Server recommendation for Stage 1: (a), with an isolated ambiguous-response fixture; propose (b) for Stage 2 (B6-2.07) unless the owner wants it now.
- **Showcase create:** already keyed and replay-safe for sequential retries (`showcaseIntake`), same concurrency limit as (a). [C]

### C6-OP.2 Native discussion create

Reader and Showcase native comment creates carry an operation identity (`B/verseArch/recipes/discussionOperation.js:16-86`: `p_operation_id`, `p_request_hash`, fail-closed when the receipted function is missing). RPCs `create_reader_comment_v1`, `create_showcase_comment_v1` exist live (md5 `1e6cd8ba…`, `828d6732…`). [C, C-live]

### C6-OP.3 Native comment edit and delete

- **Inside the Verse** (Reader `PATCH|DELETE /verses/:id/reader/works/:workId/discussion/:commentId`, Showcase equivalent): `mutateOwnedComment` **without** a receipt → `mutate_owned_rora_comment_v1` (`B/shared/commentMutationModel.js:26-47`; callers `readerRuntimeService.js:1284`, `showcaseRuntimeService.js:1642`). Unkeyed.
- **From Main** (`/rora/main/feed/posts/:postId/interactions/:commentId`): keyed receipts through `mutate_owned_rora_comment_v2` (`B/roraArch/services/mainContentService.js:750`).
- **Meaning:** B5's Main/Profile edit receipts do **not** apply to in-Verse native edits. An edit retry with the same text is harmless (same final state); a delete retry answers not-found. The visible risk is a misleading failure after a committed edit, not duplication. Stage 1 client rule: on an ambiguous edit response, re-read the comment before showing failure. Keyed native edits are B6-2.07 unless a fixture shows harm.

---

## C6-MAIN: Main integration consumers (pointers; verify per recipe as each unit lands)

| Main surface | Server source | Verse data it reads | B6 obligation |
|---|---|---|---|
| Joined Feed packets | `B/roraArch/services/contentDeliveryService.js`; `GET /rora/main/feed/posts/:postId/packet` | work id, recipe packet, `verse.identity` (native font via `nativeFontFamilyOf`) | Reader/Showcase renderers' exports and props stay compatible (`ReaderDiscussionEntry` `timestamp`/`editedSuffix`, `ShowcaseDiscussionComment`) |
| Shared discussions | `mainContentService.js` interactions routes (`mainController.js:1389-1392`) | same `rora_comments` rows as native | same comment ids and permissions both ways (C6-OP.3) |
| Look Into | `inboxService.js`, `inboxVerseAccess.js`, `lookIntoMessageAttachments.js`; client imports `normalizeWork` from `R/readerWork.js` | canonical work, conversation, discussion | no parallel store; keep `normalizeWork` field semantics |
| Overview | `verseMembershipPayloadService.js` (`GET /rora/main/overview`) | membership, official name, native font, banner (search → hero → black), activity | refresh after a legitimate change; never show stale restricted content after access loss |
| Saved / Profile | `profileVerseLibraryService.js`; Reader save `PUT /reader/works/:workId/save` | the same work ids | no saved-row rewrite |
| Library / Joined / Owned | `discoverVerses` (`verseService.js:19468+`), `verseModel.fetchDiscoverUserVerses` (library sections), `verseCatalogPreview.js` | permitted catalog metadata | all nine layouts stay discoverable; metadata never exposes private work content |
| Preview | `GET /verses/preview/:slug` (`getVersePreview`, `verseService.js:18054`; payload `buildVersePreviewPayload` :553) | restricted preview payload (no runtime layout key) | read-only, distinct from member runtime |
| Join requests | `verseJoinRequestService.js` (D11/D12), `/rora/main/verses/:verseId/join-request(s)` | membership | unchanged |
| Share cards and links | `verseShareCard.js`, `shareArch/` | canonical ids, display name, privacy | unchanged (U8, U9) |
| Activity | `verseActivityService.js`, `friendActivityService.js` | presence (Reader `POST /reader/works/:workId/presence`) | activity dots rule (owner fix) unchanged |
| Engagement settings | `verseEngagementService.js` (`/rora/main/verses/:verseId/engagement-settings`) | members-only comments etc. | the panel setting keeps capability and server enforcement |

Deeper two-direction traces (Verse change → Main projection; Main action/access change → Verse state) are delivered per recipe in later revisions (B6-1.20–1.22).

---

## C6-AUTH: authorization

| Rule | Source | Notes |
|---|---|---|
| Recipe runtime reads require an **active membership** with a live Verse persona; outsiders get a 404 indistinguishable from a missing Verse | Reader `readerRuntimeService.js:285-327`; Showcase `showcaseRuntimeService.js:226-283` | the UI never decides access |
| Owner-only writes (works, archive identity, curator, favourites, notes) | `requireOwner` in the same resolvers; Reader capabilities projected in `runtime.capabilities` (`:805-822`) | `canEditOwnProfile` is false for the owner by design (one curator identity) |
| Custom roles and capabilities | `F/commands/verseAuthority.js`; server `resolveVerseActor` + `can(actor, VERSE_CAPABILITY.*)` (e.g. invites, `resolveInviteAuthority`); roles API `verseRolesRoutes` | write of roles is owner-exclusive (`verse.members.assign_role`) |
| Channel-level authority | `resolveChannelHubChatAuthority`; denials omitted from pins/projections (`verseService.js:21120-21143`) | |
| Anonymous public Showcase | `resolvePublicShowcaseContext` (`showcaseRuntimeService.js:286-322`): only `verses.visibility = 'public'`; invite-only/private indistinguishable from missing; no seat created; artist avatar withheld | **C6-AUTH.Q1 (open, server next):** confirm this anonymous wall honours every B5 privacy mode (anonymous author mode, members-only comments) and U9's "no signed-out content view" for shared links. It is an existing pre-B5 contract (`/showcase/:verseSlug`); no change proposed until checked |
| Members-only comments (B5) | `verseEngagementService.js`; owner setting in the panel | server-enforced |
| First-generation / invite-only | `B/verseArch/shared/firstGenerationAdmission.js`, `legacyVerseCatalog.js` (B5) | locked card for non-members (owner decision 4) |
| Media gates | Resource Core visibility; protected descriptors; anonymous viewers get no profile media | |

Never relax a permission to obtain data for a design.

---

## C6-SCHEMA: conditional schema needs (explicit)

| Need | Required for Stage 1? | Position |
|---|---|---|
| Layout storage for all nine layouts | No | exists (`runtime_flags`) |
| Reader setup authority (L1–L3) | No | source-only: catalog `commandId`s, server projection, existing `verse_setup_tasks` record via the `setupTasks` route |
| Reader create dedup (L6) | No for option (a); **yes** for option (b) | (b) = new `create_verse_post_v2` passing `client_operation_id`/`client_request_hash` to the existing receipt trigger: **sensitive**, separate owner decision, proven on disposable Postgres first |
| Keyed native comment edits | No (Stage 2 candidate) | would use existing `mutate_owned_rora_comment_v2` from the native routes: source-only if the receipt kinds fit; to be checked |
| Image position-only save (L13) | No (default: restrict to upload drafts) | a route through canonical config if the owner wants it |

No migration is written or proposed in this revision.

---

## Revision log

| Revision | Date | Commit | What changed |
|---|---|---|---|
| 1 | 2026-10-20 | this file's first commit on `server/verse-b6` | registry and creation (all three recipes), identity projection, Reader Command Panel map, L1–L13 re-trace, Showcase/Channel Hub first pass, split saves, create/edit recovery with the live catalog read, Main consumer pointers, authorization, schema position |
