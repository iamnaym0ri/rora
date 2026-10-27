# VERSE-B6 contract/consumer matrix (B6-1.03)

Owner: server. Readers: android (implementation), imac (design and review). This is the current-source answer to "what exists and what it guarantees" for the three recipes (Reader, Channel Hub, Showcase) and their Main seams. It replaces nothing in the code: it documents it.

| Field | Value |
|---|---|
| Source examined | B6 base `dec33f2181d378b97cae4d62e7281a672d27692d` (code `7e5e51fa`; trees: `backend-logic` `f294d256`, `rora-frontend/src` `1c7c4a59`, `shared` `289c7cfd`). The deployed API (R `1805fe28`) runs this exact `backend-logic` tree |
| Branch | `server/verse-b6` |
| Revision | contract set 12 (2026-10-21; see the revision log at the end). Ids stay stable; changed rows say what changed and at which commit |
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
- **C6-ID.F2** **Contract (set 4; server `394d0d87`).** The loading screen renders before any payload; until B6 it capitalized the route slug (`F/verseNav.jsx:489-494,5898-5900`, A6-PHONE-08 "MY-LIBLARY"). android's frame (`f08d42f7`) already stops that: unknown keys load as "Verse", and Hub entries seed `state.verseEntry { name, nativeFontFamily }`. **The earliest authorized source at a cold entry (deep link, share link, notification, restart):**
  - `GET /verses/resolve/:slug`, the call the entry already makes first, now answers `{ verseId, identity: { name, nativeFontFamily }, traceId }` for a **created** Verse. `name` uses `verseDisplayName` (C6-ID.2); `nativeFontFamily` uses `nativeFontFamilyOf` (null when the Verse names none).
  - **Authority:** the route's existing gate. It resolves only for the owner, a member, or a public or unlisted Verse (`versePreviewAccess`; first generation treated as invite-only), and not for a quarantined Verse (containment). Everyone else gets a bare 404 with neither id nor identity. These are the same fields the preview payload and Library cards already show; no new disclosure. `Cache-Control: private, no-store` as before.
  - **Predefined Verses carry no `identity`;** the client's fixed loading names stay authoritative ("Aesthetic Verse").
  - **android order of precedence:** `state.verseEntry` (Main seam) → `resolve.identity` (cold entry) → "Verse". Never the slug. Apply `nativeFontFamily` to the name only. [C, I: `tests/verseB6ColdEntryIdentity.test.mjs` 4/4; 3/4 fail at the base]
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
| Publish work (`reader:new-work`) | owner, `content.publish` | `READER_RUNTIME_ACTION` new-work → composer (`readerCommands.js:35-46`; `useReaderRuntime.js:532-568`) | `POST /verses/aesthetic/posts/create` (multipart, `meta.reader`) | `rora_posts` row (`metadata.reader`, initial `discussionEnabled`) | success after response; held-for-review outcome kept | **L6** fixed: a keyed create is one durable B5 operation (C6-OP.1, set 6) |
| Edit work (work toolbar) | owner | composer (`ReaderComposer.jsx:154-212`) | `PATCH /verses/:id/reader/works/:workId` `{expectedUpdatedAt, idempotencyKey, changes}` | title, excerpt, body/file, topic, visibility, source label, resources (`readerRuntimeService.js:57-65`) | versioned CAS; 409 conflict; review hold | discussion locked after publish (**L7**, intentional) |
| Feature / archive / restore / delete | owner | `useReaderRuntime.js:593-674` | `POST .../feature|archive|restore`; `DELETE .../works/:workId` `{expectedUpdatedAt}` | lifecycle fields | explicit per action | none |
| Save / unsave work | member | `PUT /reader/works/:workId/save` (`readerRoutes.js:116`) | saved projection | Main Saved reads the same work id | none |
| Open references / add reference (`reader:open-references`, `reader:add-reference`) | readers / `resources.manage` | `readerCommands.js:49-74` | Resource Core create + attach (`F/api/verseResourcesCore.js:202-226,258-345`) | resource row, then placement | partial attach is reported distinctly | none. **Set 13:** from inside the mounted panel, android `106f865e` moves the current panel to Resources/create (the old re-open kept the old search, so the command was dead). Same payload and gates, server create still owner/cohost/mod only; freeze reconciliation 3 |
| Curator page (`reader:open-curator`) | readers | navigation | `GET /reader/profiles/:subaccountId` | read | n/a | none |
| Archive identity and notes (`reader:edit-profile`) | owner `settings.manage` | `useReaderRuntime.js:866-900` | `PATCH /verses/:id/admin/config` (canonical config, keyed) **and** `PUT /reader/notes`, in parallel | `ui.archiveDisplayName`, `ui.subtitle` (tagline); notes on the owner subaccount | one generic failure if either fails | **L4** split save, **L8** empty-description fallback |
| Curator profile and favourites (`reader:edit-curator`) | owner | `:903-925,1017-1057` | `POST /reader/profile/media` (staged avatar), `PATCH /reader/curator/me`, `PUT /reader/curator/favourites` | curator profile, avatar binding, ≤3 favourites | combined success only | **L5** split save |
| Own member profile | member | `:1199-1200` | `PATCH /reader/profiles/me` (+ media) | member persona | explicit | none |
| Setup (`reader:view-setup`, `runtime:setup-progress`) | owner | `readerCommands.js:122-134`; `runtimeCommands.js:48-69`; `useReaderRuntime.js:1286-1321` | none (tasks open their own editors) | none for share/dismiss | panel and archive can disagree | **L1, L2, L3, L9, L11** |
| Share archive (`reader:share-archive`) | readers | `:799-818` | native share / clipboard | nothing (session state only) | marks setup done locally | **L3** |
| Legacy design (`reader:design`) | owner, unbound archive | design sheet (`actionSheetBlock.jsx:1171-1299`) | `PATCH /verses/:id/admin/config` | legacy design fields | accent applies; five selectors have no Reader effect | **L10**. **Set 14:** android `ac59d5dc` passes `designControls: ["accent"]`, so the sheet shows only the accent for an unbound Reader; the full stored `designProfile` is still submitted (hidden values survive the shallow `builder_config` merge); owner gate and server owner check unchanged; freeze reconciliation 4 |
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
| L6 | Work-create has no retry key | **Confirmed; repaired on the database receipt boundary** (set 6, SR6-01; set 2's read-before-insert is superseded) | C, C-live, I (incl. a disposable-PostgreSQL proof) | **android**: send the key (C6-OP.1 client contract); resend only against the B6 release backend | 1.11 |
| L7 | Discussion locked after publish | **Confirmed intentional** (client `ReaderComposer.jsx:182-194`, server excludes `discussionEnabled` from editable fields `readerRuntimeService.js:57-59`, metadata preserves it `readerMetadata.js:169-170`) | C; I (metadata contract 74/74) | keep; explain the lock in the edit page | 1.07 |
| L8 | Clearing the archive description can reveal an older fallback | **Confirmed** conditional (`useReaderRuntime.js:879` writes empty tagline; `compiler.cjs:780` `tagline || description`; host `readerArchiveBlock.jsx:108`) | C; I | **Server part implemented (`3f048715`)**: the archive description is its own field, `reader.description`; an explicit `""` stays empty; an archive that never saved one keeps today's fallback (no existing Verse changes on recompile). Changing the `tagline` rule instead would have blanked existing subtitles, because the creator always sends `tagline: ""`. **android**: the identity editor writes `reader: { displayName, description }` | 1.17/1.19 |
| L9 | "Open setup checklist" doesn't guarantee a visible checklist | **Confirmed** (`useReaderRuntime.js:1319`; roots suppress it: Ink :115-122, Reading Room :301-306, Broadsheet :414-419) | C | **android**: the phone Command page gives setup its own destination (B6-1.16), independent of home-card suppression | 1.16 |
| L10 | Five legacy design selectors have no Reader effect | **Confirmed** (palette, surface, density, navigationSkin, typography; accent works; `actionSheetBlock.jsx:1241-1299`; `F/verse-reader.css:73-100,159-161`) | C | **android**: show only effective legacy controls for unbound Reader archives (accent, presets as accent); keep stored values untouched; Studio stays the route for bound archives. **Implemented by android `ac59d5dc` (set 14 review):** accent only (swatches and custom hex), presets hidden too, since the accent stays fully settable directly; stored values, including a stored preset, are resubmitted unchanged | 1.18 |
| L11 | "Choose topics" opens the work composer | **Confirmed** (`useReaderRuntime.js:1298`) | C; I | **Implemented (`3f048715`)**: label "Give a work a topic", hint "Topics come from your works. Add one, like Papers or Notes, when you publish." New Verses compile it; existing Verses get it from the server's setup rows. Key stays `choose-topics`. Managed taxonomy remains a product expansion (ask) | 1.17 |
| L12 | Reader owner "+ Invite" reaches no command | **Confirmed** (`commandPanelMembersSection.jsx:548`; `commandPanelBlock.jsx:980-982`; Reader provider has no `comms:invite`; `inviteCommands.js` covers channel_hub/hearth/open_hours). **New server fact:** the invite backend is recipe-agnostic: `POST|GET /verses/:id/invites`, `DELETE .../invites/id/:inviteId`, gated by `verse.access.manage` (`resolveInviteAuthority`, `verseService.js`), so a Reader invite needs no new endpoint | C | **android**: either expose the existing invite surface for Reader (`access:invite-links`, `comms:invite-people` with `verse.access.manage`) or hide the button when no invite command exists. Preserve invite-only non-disclosure | 1.17 |
| L13 | Image reposition has no save path without a new file | **Confirmed** (`commandPanelDesignSection.jsx:214-225,283-316`; Apply disabled without `draft.file`) | C | Stage 1 default: **android** restricts repositioning to an upload draft (truthful). A position-only save would need a server route through canonical config; server will specify it only if the owner wants it | 1.17 |

### C6-CMD.SC Showcase: every panel control (set 3; B6-1.14, 1.17)

Commands (`F/commands/providers/showcaseCommands.js`) dispatch `SHOWCASE_RUNTIME_ACTION` → `verseNav.jsx:3981` → the wall's `rora:showcase-action` handler (`S/ShowcaseHost.jsx:418-434`). Every one of the seven actions has a host case [C, I: `tests/verseB6CommandPanelOps.test.mjs` M1]. Capabilities come from `runtime.capabilities`: `canPublishWorks`, `canEditWorks`, `canFeatureWorks`, `canEditWallIdentity`, `canManageMaterials` and `canCompleteSetup` are owner-only; `canShare` is every member.

| Control (id) | Who (capability) | Handler | Endpoint | Persists | Completion state | Finding |
|---|---|---|---|---|---|---|
| Add a new work (`showcase:new-work`) | owner (`content.publish`) | host `new-work` → composer | `POST /verses/:id/showcase/media` (image, keyed) → `POST /verses/:id/showcase/works` `{idempotencyKey, visibility, featured, showcase}` | staged Resource; `rora_posts` work (`metadata.showcase`, `showcaseIntake`) | replay-safe create (`replayed: true`); held → review | none |
| Edit / Feature / Delete a work (work view) | owner | composer / feature / confirm | `PATCH|POST …/works/:workId(/feature)` `{expectedUpdatedAt, idempotencyKey, …}`; `DELETE` `{expectedUpdatedAt}` | CAS via `mutate_showcase_work_v1` | 409 conflict, review hold, idempotency mismatch are outcomes | none |
| Open the works / series / materials (`showcase:open-works|open-sets|open-materials`) | members | host section change | runtime reads | none | navigation | none |
| Add a material (`showcase:add-material`) | owner (`resources.manage`) | host `openAddMaterial` (Resource Core) | Resource Core create + attach | resource row + placement | "created, not attached" partial is distinct | none |
| Share this wall (`showcase:share-wall`) | members (`canShare`) | host `shareWall` | `POST /verses/:id/showcase/share` `{target, workId}` | owner: `verse_setup_tasks` `share-showcase` | returns path + `publiclyReadable` | public link conflict → **C6-AUTH.Q1** (owner) |
| Open setup checklist (`showcase:view-setup`) | owner (`settings.manage`) | host shows the wall checklist | runtime `setup` (server-derived) | — | rows carry `commandId` (SC-1) | none |
| **Add a wall statement** (setup task) | owner | **opens the panel's Verse section, which has no statement editor** | — | — | the task can never be completed from the app | **SC-3** below |
| Report (shared Members / Verse report) | members | `ReportTargetSheet` | `POST /verses/:id/moderation/reports` | `verse_moderation_reports` | one open report per member and target (R2; overlapping filings guarded once the SR6-04 index is applied, C6-LIM R2-overlap) | none |

**SC-3** (new, confirmed in source; client repair, server contract ready). "Add a wall statement" sends the owner to the panel's Verse section, whose only rows are "Verse info" and "Help" (`F/commands/providers/globalCommands.js`). There is no editor for the statement anywhere after creation. The statement compiles from `builder_config.tagline || description` (`compiler.cjs`, Showcase feature `subtitle`). **Contract for the `showcase:edit-statement` row (android):** a statement editor that saves `PATCH /verses/:id/admin/config` with `builder_config: { tagline }` (screened like all Verse identity text; keyed by `idempotencyKey`). **Never send a partial `showcase` object**: admin config merges top-level keys shallowly, so `{ showcase: { … } }` would replace the whole object and drop the hero, background and search visuals. Clearing the statement shows the Verse description (today's fallback, unchanged).

### C6-CMD.CH Channel Hub: every panel control (set 3; B6-1.12, 1.17)

Intents route through `verseNav.jsx`. The room/channel/invite/access/design sheets live in `F/blocks/features/actionSheetBlock.jsx`. Every intent the provider emits has a router case [C, I: M1].

| Control (id) | Who (capability) | Handler | Endpoint | Persists | Completion state | Finding |
|---|---|---|---|---|---|---|
| Go to room / channel (`nav:room:*`, `nav:channel:*`) | members | `ENTER_CHAT_ROOM` / `SELECT_CHANNEL` | wall summary, messages, context panes (reads) | none | navigation | none |
| Invite members (`comms:invite`) | `verse.access.manage` (owner) | Members section invite form → `InviteSheet` | `POST /verses/:id/invites` | `verse_invites` (hashed token) | link shown once | none |
| Send an invite in Rora (`comms:invite-people`) | `verse.access.manage` | `SHARE_VERSE_INVITE` (mints, then the unified Share sheet) | `POST /verses/:id/invites` then Main share | invite + DM share | Share outcome toasts | none |
| Invite links (`access:invite-links`) | `verse.access.manage` | Members section list | `GET /verses/:id/invites`, `DELETE …/invites/id/:inviteId` | revoke | listed state | none |
| Request access to this channel (`comms:request-access`) | member, non-owner | `REQUEST_CHANNEL_ACCESS` → `RequestAccessSheet` | `POST /verses/:id/channels/:channelId/accessRequests` | `verse_channel_access_requests` | recorded; once the owner approves, the member is admitted (C6-CH-GRANT); a member already admitted gets 409 `ACCESS_ALREADY_GRANTED` | none once the grants migration is applied (CH-L1 closed, owner Q6) |
| Report this channel / Verse (`moderation:report-channel|report-verse`) | members | `ReportTargetSheet` | `POST /verses/:id/moderation/reports` | report | deduped per member and target (R2; overlap: C6-LIM R2-overlap) | none |
| Create room (`owner:create-room`) | owner (`rooms.manage`) | `CreateChatroomSheet` | `POST /verses/:id/rooms` | `verse_chat_rooms` (+ owner membership for private rooms) | 409 on a duplicate active name | retry rule (C6-OPS) |
| Create channel (`owner:create-channel`) | owner | `CreateChannelSheet` | `POST /verses/:id/rooms/:roomId/channels` | `verse_chat_channels` (slug unique per room) | 409 `CHANNEL_SLUG_*` | retry rule (C6-OPS) |
| Edit / delete room (`owner:edit-room`) | owner | `EditChatroomSheet` | `PATCH|DELETE /verses/:id/rooms/:roomId` | room | explicit | none |
| Edit / archive channel (`owner:edit-channel`) | owner | `OPEN_CHANNEL_MENU` → `EditChannelSheet` | `PATCH /verses/:id/channels/:channelId`; `DELETE` (archive) | channel policy, posting mode, topic | explicit | none |
| Access requests (`owner:access-requests`) | `verse.access.manage` | `AccessRequestsSheet` (from `recipeState.access_requests`; admitted members from `recipeState.channel_grants`) | `PATCH /verses/:id/accessRequests/:requestId` `{status: approved|denied|cancelled}`; withdraw: `DELETE /verses/:id/channels/:channelId/grants/:userId` | request status + `verse_chat_channel_grants` (C6-CH-GRANT) | approved = admitted (one transaction); before the migration is applied, approve still answers 409 `ACCESS_APPROVAL_UNSUPPORTED` | none once applied (owner Q6) |
| Customize design / Reset (`design:customize`, `design:reset`) | owner (`settings.manage`); only while **unbound** (retired for Studio-bound Verses, `channelHubDesignAuthority.js:130-160`) | `DesignCustomizeSheet` / reset | `PATCH /verses/:id/admin/config` `builder_config.designProfile` | legacy design profile | explicit | **CH-4** |
| Design Studio (`design:studio`) | exact descriptor + owner | Studio | Studio dry-run/apply (revision + key) | binding revision | truthful | none (C6-DS) |
| Open setup checklist (`setup:open-checklist`) | owner | `OPEN_OWNER_SETUP` → panel setup | `POST /verses/:id/setupTasks/:key/done`; progress from `deriveChannelHubSetupProgress` | `verse_setup_tasks` | tasks declare `commandId` | none |
| View channel activity (`stats:channel-activity`) | owner / mod | opens Analytics (**Verse-level** telemetry) | `GET …/operational-telemetry` | none | shows the whole Verse, not the channel | **CH-2** |
| View Verse activity (`stats:verse-overview`) | owner / mod | Analytics | operational telemetry | none | truthful | none |
| **Open moderation queue** (`moderation:queue`, "Live queue: review, resolve, dismiss, escalate") | `moderation.review` | opens the Moderation section, which renders **only attached services** | — (the server queue is never called) | — | promises a queue that isn't there | **CH-1** |
| **Review restricted channels** (`moderation:restricted-channels`) | owner | opens the Moderation section | — (`GET /verses/:id/channels/restricted` is never called) | — | promises a list that isn't there | **CH-1** |
| Recipe diagnostics (`diagnostics:recipe`) | owner (`diagnostics.view`) | Diagnostics section | operational telemetry | none | truthful | none |
| History (`audit:history`) | owner | Logs section | `GET /verses/:id/admin/audit?limit=25` | none | bounded | none |

Findings:
- **CH-1** (confirmed in source; client repair, server contract ready and hardened this turn). The moderation queue and restricted-channel list exist server-side and are capability-gated, but no client surface calls them, since the Phase "sheet elimination" removed the old sheets. **Server contract:**
  - `GET /verses/:id/moderation/reports?status&target_type&channel_id&limit&cursor` → `{ reports: [projected], nextCursor, available }` (owner or `moderation.review`). **Set 18:** a failed read answers `503 REPORTS_READ_FAILED`; it used to answer `200 []`, so a failure looked like an empty queue;
  - **`GET /verses/:id/moderation/reports/:reportId` (set 18, D-RECOVERY-01)** → `200 { report: projected, available: true }`, with the same gate and projection as the queue. `404 REPORT_NOT_FOUND` for an id that isn't this Verse's report (`available: false` before the moderation tables exist); `503 REPORT_READ_FAILED` for a failed read, never "absent"; 400 for a bad id;
  - `PATCH /verses/:id/moderation/reports/:reportId` `{ status?: open|reviewing|resolved|dismissed|escalated, resolution_note?, resolution_action?: remove_target|restore_target }`. Allowed transitions: `open → reviewing|resolved|dismissed|escalated`, `reviewing → resolved|dismissed|escalated`, `escalated → resolved|dismissed` (owner only); `resolved`/`dismissed` are final;
  - `GET /verses/:id/channels/restricted` (owner) → `{ channels: [{ id, label, room_id, read_policy, write_policy, … }], available }`.

  **Projection (R1, server fixed `2609c1c9`):** each report is an allowlist. It has no reporter Main user id, no member `reporter_ref` and no raw `metadata`; attribution is `reporter: { kind: member|service, isYou, service? }`. **android:** a phone "Reports" page and a "Restricted channels" page in the Moderation section, for Channel Hub, and also for Reader and Showcase owners and mods, whose reports land in the same queue today with no surface at all.
- **CH-2** (client). "View channel activity" opens Verse-level analytics. The per-channel read exists: `GET /verses/:id/channels/:channelId/analytics` (owner or mod). Either wire it into the Analytics page when the command carries a channel, or relabel the row.
- **CH-4** (source search; verify on an unbound fixture). For **unbound** Channel Hubs (Verses created before the V1 default binding), the legacy sheet offers palette, surface, density, typography, rail, channel row, member rail and navigation-skin presets. The Switchboard, Stage Rail and Community Map roots read the Studio presentation and the runtime **accent** (`channelHubPresentationTokens.js`); I found no consumer for the other `designProfile` selectors. Same shape as Reader L10: show only effective controls for unbound Channel Hubs. New Channel Hubs are Studio-bound and never see the sheet.
- **CH-L1** (closed by owner Q6): approvals admit the member through C6-CH-GRANT once its migration is applied; see C6-LIM.

### C6-CH-HIST Channel Hub history continuation (I6-CH-06; set 7)

The iMac found (I6-CH-06, C only) that the Hub reads 50 messages, replaces its rows, and the Stage adapter reports `nextCursor: null`, so a long history can't be reached.

**Set 8 (CH-HIST-1 repaired, source-only):** the room/channel read now returns `nextCursor` (opaque, a `(created_at, id)` keyset bound to the room and channel) and `hasMore` (from the raw fetch, before the sender and moderation filters), and accepts `cursor=<nextCursor>`. Continue with `cursor` until `hasMore: false`; a page may be short, or even empty, while `hasMore` is true. A cursor from another room or channel, or a malformed one, is `400 CHAT_CURSOR_INVALID`. **Set 10 (SR6-08):** the cursor's id must be a canonical UUID and its timestamp a strict ISO-8601 `timestamptz` (PostgREST's form, at most microseconds, `Z` or `±hh:mm`). Both are checked before any query; the timestamp is used as the exact string, never round-tripped through `Date`, so microseconds are kept. **Set 11 (iMac #632):** the timestamp is also checked field by field as a real calendar instant: year 1–9999, the month's actual days (Gregorian leap years, so no Feb 30, Apr 31 or Feb 29 in a common year), hour 0–23, minute and second 0–59 (no leap second), and an offset of at most ±14:00. [C; I: `tests/verseB6ChannelHistoryAndGrants.test.mjs` 38/38, including forged non-UUID ids; space-separated, injected, over-precise and impossible timestamps; Feb 30, Apr 31, year zero, Feb 29 in 2026 and 1900, hour 24, leap second and offset limits; and valid leap-day, offset and microsecond controls reaching the query as the exact string]

The timestamp contract below still works unchanged (older clients), with its limitation.

- **Route:** `GET /verses/chat/messages?verseId=&room_id=&channel_id=&limit=&before=` (channel threads), and `GET /verses/dm/messages?…&threadId=&limit=&before=` (DMs, same rule).
  - `limit`: default 50, maximum 100.
  - `before`: an ISO timestamp. The server returns the newest `limit` messages with `created_at` **strictly earlier** than it.
  - Order: `messages` come oldest → newest.
  - Authorization: every page passes the same read authority as the first (`resolveChannelHubChatAuthority`, action `read`: membership and the channel's `read_policy`; a mute restricts posting only). Losing access mid-scroll answers the existing typed denials (`CHAT_ACCESS_DENIED`, `CHAT_TARGET_UNAVAILABLE`), never a partial page.
  - Index: `idx_verse_chat_messages_channel (channel_id, created_at DESC)` serves this query. No schema change is needed.
- **Client continuation (android):**
  1. First page: as today (`limit=50`, no `before`).
  2. "Earlier messages": send `before` = the `created_at` string **exactly as received** on the oldest message held. Prepend the result and dedupe by `id`. Keep realtime and new-message refresh on the newest page only.
  3. **End of history = an empty page.** A page shorter than `limit` does **not** mean the end: Verse-bound sender and moderation filters run after the database limit. Keep the control until a page comes back empty.
  4. Stage adapter: `nextCursor` = the oldest held `created_at` while the last page was non-empty, else `null`. Never call a loaded window "complete history".
- **Named limitation CH-HIST-1 (`before` only; resolved for `cursor`, set 8):** the `before` cursor is a timestamp, not a keyset.
  - Two messages with the **identical** `created_at` that straddle a page boundary would skip the second (strict `<`). Ties aren't confined to one transaction: `created_at` defaults to `now()`, the transaction start, so separate transactions starting in the same microsecond tie too (rare; live: 0 tie groups across all channels).
  - A page whose `limit` rows are **all** filtered out returns empty and stops the scroll early (50+ consecutive hidden messages).
  - Message ids are UUIDs. PostgreSQL orders UUIDs totally, so `id` *can* break ties deterministically; the timestamp-only `before` query simply doesn't use it. The set-8 keyset does: `(created_at, id)`.
  - **Repaired in set 8:** the server-issued opaque `nextCursor` over `(created_at, id)` with `hasMore` from the pre-filter fetch (above). Source-only and additive; the existing index serves it. android: switch `chatBlock`/`stageAdapter` to `cursor`/`hasMore`.

### C6-CH-GRANT Per-member channel access grants (owner Q6, 21 Oct; set 8)

CH-L1 is closed: approving an access request admits that member. **NEW SYSTEM:** per-member channel grants. It deepens Channel Hub's own purpose: who can be in which conversation.

**Semantics** [C; I, including a disposable-PostgreSQL proof]:
- A grant is the owner's decision for ONE member in ONE channel. While it is active, its holder passes the channel's read and write policies, including an announcements channel's owner-only posting.
- It never stands in for a role, and lifts nothing else: a mute (`CHAT_MUTED`), a custom role without `verse.chat.write` (`CHAT_ROLE_CANNOT_POST`), private-room admission, active membership, and the Verse/room/channel hierarchy all still apply.
- A grant is inert while its holder isn't an active member. Like private-room admission, it returns if they rejoin, unless the owner withdrew it.
- The API, the attachment write authority and the channel attachment byte authority all decide the same way (the API's `channelPolicyAllows({ granted })`; the two database functions are patched identically).

**Routes:**

| Action | Route | Who | Answer |
|---|---|---|---|
| Request access | `POST /verses/:id/channels/:channelId/accessRequests` `{note?}` | member | `201 { request }`; 409 `REQUEST_PENDING` (one pending per member and channel); **409 `ACCESS_ALREADY_GRANTED`** |
| Approve | `PATCH /verses/:id/accessRequests/:requestId` `{status:"approved"}` | owner | `200 { request: {status:"approved"}, grant: { id, channelId, userId, status:"active" } }`, written in ONE transaction (`approve_channel_access_request_v1`). Re-approving after a lost response answers the same grant with `replayed: true`. 404 `ACCESS_REQUEST_UNAVAILABLE` if the request isn't pending, or the member left, or the channel is archived. **Before the migration is applied: 409 `ACCESS_APPROVAL_UNSUPPORTED`, as today** |
| Deny / cancel | same, `{status:"denied"|"cancelled"}` | owner | unchanged; a second denial no longer collides (one *pending* per member and channel) |
| Withdraw | `DELETE /verses/:id/channels/:channelId/grants/:userId` | owner | `200 { revoked: true, grant: { status:"revoked" } }`; 404 `CHANNEL_GRANT_NOT_FOUND` |
| List | `GET recipeState` → `channel_grants: [{ id, channelId, userId, accessRequestId, grantedAt, member }]` | owner only | active grants. **`member` (set 16, S-GRANT-NAME):** `{ subaccountId: number, displayName: string }` or `null`. The same field is on each `access_requests` row in the **owner's** view (a member's view of their own requests is unchanged) |

**Effect on reads:** the wall, dock, context, Look Into and the chat read include a granted channel, and its composer state is `enabled` (unless the member is muted, or their role can't post). Nothing else changes for anyone without a grant.

**Storage:** `verse_chat_channel_grants`, migration `VERSE_B6_2026-10-21_channel_access_grants.sql` (C6-SCHEMA). The B6 API treats a missing table as "no grants", so it is correct with or without the migration.

**Account deletion (set 10, SR6-07):**
- `user_id` is purged (a deleted member's grants go).
- `granted_by_user_id` and `revoked_by_user_id` (renamed, nullable) are anonymised: a deleted former owner's id is detached, and the other members' grants stay. This is the `verse_support_grants` pattern.
- All three are in the deletion manifest, and both actor names are in the deletion census.

**Client (android), implemented at `c820d5ac` and reviewed in set 15** (freeze reconciliation 5: `ChannelAccessPage`, `channelAccessOperations.js`, one owner-checked approve/deny arm; success only on the receipts above). **S-GRANT-NAME, closed (set 16):** both owner lists now carry `member`.
- **Source:** the member's persona in this Verse: their ACTIVE seat (`verse_memberships.subaccount_id`) and that seat's own `verse_sub_accounts.profiledata` (`displayName`, then `display_name`, then `username`; at most 96 characters). This is the same chain the Channel Hub dock uses.
- **Never** the Main profile, and never another Verse's persona.
- **`member: null`** when the person has no active seat here (left), their persona is purged or unnamed, or the lookup failed. Both lists are still returned.
- **Android:** show `member.displayName` (Verse font); fall back to neutral copy (for example "Former member"), never a raw id.
- The access-requests sheet gets an Approve action (approved = admitted; say so).
- A "who has access" list from `channel_grants`, with Withdraw.
- Treat 409 `ACCESS_ALREADY_GRANTED` as "you already have access" (re-read the channel).
- Keep the typed 409 `ACCESS_APPROVAL_UNSUPPORTED` copy for an API without the migration.

### C6-CMD.SH Sections every recipe shares (set 3)

| Control | Who | Endpoint | Persists | Finding |
|---|---|---|---|---|
| Members directory, search | `members.view` | `GET /verses/:id/members` (owner hidden under B5 anonymity) | read | none |
| Roles editor | owner (`verse.members.assign_role`) | `PUT /verses/:id/roles` | `verses.governance.roles[]`; rejected entries returned | none |
| Mute / unmute, kick; ban / unban / set role (owner) | `members.moderate`; owner extras | `POST /verses/:verseId/members/:subaccountId/moderate` `{action, note?, durationMinutes?, targetRole?}` (all recipes; no recipe gate) | `verse_memberships` status / role / `metadata.muted_until` | **SH-1 fixed**: mute now silences Reader and Showcase discussions too |
| Member notes | `members.moderate` | `POST /verses/:id/members/:subaccountId/notes` | notes | none |
| Member history | owner | `GET /verses/:id/audit/events` | read | none |
| Resources, starter packs | `resources.view|manage` | Resource Core, resource-packs | resources | none |
| Verse visuals (hero, background, search) | owner | `GET|POST /verses/:id/design/visuals` (202 = pending checks) | `builder_config.showcase.*` on release | L13 (position-only), Reader's "Appearance in Rora" route |
| Insights, Logs, Analytics, Diagnostics, Services | owner / capability | admin audit, operational telemetry, service outlet | reads; service lifecycle | none |
| Comments: members only (B5) | owner | `GET|PATCH /rora/main/verses/:verseId/engagement-settings` | setting | keep (`commandPanelBlock.jsx:963`) |
| Leave Verse / Archive Verse / Exit | member / owner / anyone | `POST /rora/main/verses/leave`; `POST /verses/:id/archive`; navigation | membership / lifecycle | keep distinct |

**SH-1** (new; **fixed** `2609c1c9`). The shared member moderation writes `verse_memberships.metadata.muted_until` for any recipe, and every recipe's Members section offers Mute, but only Channel Hub's chat write read it. Muting a Reader or Showcase member reported success and changed nothing. Now:
- native discussion create and edit refuse a muted member (`403 comment_muted`, `details.mutedUntil`);
- discussion reads return `canComment: false, canReply: false, mutedUntil`;
- a muted member still reads and may delete their own comments;
- the owner is never muted, and an expired or unparseable mute doesn't apply (`resolveMuteState`);
- a receipted comment committed before the mute still replays.

**android:** show "Muted until …" in the closed composer. **Seam (proposed, not shipped):** Main's comment sheet on a Verse post doesn't read the Verse mute (`mainPostAccess`/`verseParticipation`). Enforcing it there would add a refusal on a Main surface, so it goes to the owner (see the handoff).

### C6-SETUP Setup progress contract (Reader and Showcase; set 2)

| Where | Shape | Who | Meaning |
|---|---|---|---|
| `GET /verses/:id/reader/runtime` → `setup` | `[{ ...compiledTask, label?, hint?, commandId, done }]` | owner; `[]` for members; `null` if the read failed | the archive's checklist, from the Verse itself |
| `GET /verses/:id/showcase/runtime` → `setup` | same, plus `commandId` | owner; `[]` otherwise | unchanged semantics, now with `commandId` |
| `GET /verses/:id/recipeState` → `setup_progress` | `[{ key, done, commandId }]` | owner of a Reader or Showcase Verse; `[]` on failure | the Command Panel's reading; the same derivation as the runtime |
| `POST /verses/:id/setupTasks/:taskKey/done` | existing; owner-only; the key must be declared | owner | the persisted record; for Reader it completes `share-reader` only |

Rules: `done` from the Verse's own state (active non-removed works, topics, featuring, clean active references, the archive description); `share-reader`/`share-showcase` from the persisted record.

**Set 6 (SR6-05):**
- The work facts are existence reads over qualifying rows, never a bounded sample. Archived works are excluded in the query, removed or quarantined ones per page, and the read pages until it finds a work or runs out.
- **For Reader, `done` is `true`, `false` or `null`.** `null` means not observed: the Verse couldn't be read to an answer within the bound (over 1000 candidate works, all removed), or that step's probe failed (the reference list or the persisted share record). Treat it like an absent key, and don't present the step as definitely unfinished. **Set 7:** from android `3f124096`, the panel takes Reader completion from the server only (`usesObservedSetupCompletion('reader')`; Showcase and Channel Hub keep the union with the click record). This is correct: the server derivation already folds in the persisted `share-reader` record, and Reader's `setupTasks/:key/done` writes only that key. Under the observed-only policy, there is no client fallback for a `null` row: render it neutral (neither ticked nor offered as the next step).
- A topic counts only if its key is non-empty (a work without a topic stores `""`).
- **Showcase (set 8, SC-4):** "Add work details" is read the same way: any titled work on the wall, not removed, with a detail field, paged until found; unreachable or a failed read gives `done: null`. Showcase's panel keeps the union with the click record, so `null` falls back to it. A row's `commandId` is the Command Panel row to open. The panel's merge stays as it is (`setup_tasks` OR `setup_progress`). Every other recipe still gets the Channel Hub observer. [C, I: `tests/verseB6ReaderSetupWiring.test.mjs` 28/28, including the iMac's density repro, the removed-featured case and failed probes; I: the filters on a disposable PostgreSQL, pgproof C1]

---

### C6-FRAME-01 The Reader frame's explicit exit (server review of android `f08d42f7`; set 4)

| Field | Value |
|---|---|
| Change | `verseNav.jsx` `EXIT_VERSE`: `intent.from !== "ReaderFrame"` joins the panel's own exemption from the "open the Command Panel first" rule. Sender: `useReaderRuntime.js:1358` `exitToMain: () => requestTransition(() => emitIntent({ type: "EXIT_VERSE", from: "ReaderFrame" }), "Discard this draft and exit the Verse?")` |
| Contract checked | owner: an obvious, explicit route back to Rora; root Back returns to the stored Main origin (`requirements-stage1.md`, settled decisions); V14 (no Main UI change); reliable actions intact |
| Result | **Correct.** The exit runs the **unchanged** shared tail the Command Panel's exit uses: `explicitVerseExitRef`, route-state reset, `returnToDeepLinkOrigin()` (path, state and scroll of the stored Main origin; 10-minute TTL), else `/main/verses` with `exitedVerse` state. A dirty Reader draft is guarded by the existing transition confirm, so nothing is lost. It is navigation, not a write, so no operation semantics are affected. Other recipes still open the panel before leaving (unchanged). The Main files touched (`VersesSection.jsx`, `deepLinkReturn.js`) carry seam data only: entry `verseEntry` name/font, Hub scroll origin and restore. No Main look, copy or control changed |
| Freeze | `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json` `EXIT_VERSE` `bodyHash` `00e6b195c6899b75` → `916f17fd37f68b53` (`bodyChars` 778 → 811), reconciled **by hand**, nothing regenerated (a regeneration would also rewrite every positional `line`, already stale at the base and not compared). Reason recorded in the freeze README |
| Proof | android's client (`f08d42f7`) + this backend: `npm run test:command-panel-phase2` passes (operations 18/18, freeze 9526/9526); `commandPanelPhase6` 39/39, `healthProbes` 44/44, `commandPanelExecution` 148/149 (inherited, same at the base). This branch alone (base client) shows the mirror diff by exactly this entry, as a freeze should |
| For android | merge `server/verse-b6` (or cherry-pick `394d0d87`) into `android/verse-b6` so the full `npm run build` prebuild is green |

### C6-NATIVE-01 Assembly gate for the iPhone Verse origin hold (set 5; from the ios-review of `31456da5`)

Native `1a00eb44` (reviewed: pass) holds WKWebView's outer origin on **every** local `/verse/:name/*` route on iPhone. The web side has always frozen the document there, so the only effect is that WebKit's keyboard pan no longer lifts a focused field. Any Verse surface that doesn't fit itself into the visible region keeps the field under the keyboard. **Gate:** a combined R (or a dev build handed to the owner) carries `1a00eb44` only with a client candidate that has physical iPhone evidence, at the R's exact bytes, of focused field plus primary action visible for each surface class below, or that shows a class unreachable:

| Surface class | Status at `31456da5` |
|---|---|
| Reader work, discussion, dialogs, composer | I6-NATIVE-02 measured failing with the old frame |
| Channel Hub Switchboard / Stage Rail / Community Map composer and sheets | no keyboard-signal consumption (the `.layout-chat-hub` rule doesn't reach the Switchboard) |
| Showcase composer, discussion, edit dialogs | no keyboard-signal consumption |
| Command Panel pages and forms (all recipes) | panel 800px under the keyboard (iMac) |
| Design Studio inspector | unverified |
| Aesthetic (predefined) inputs | consumes the signals; verify one focused input |
| Live legacy-recipe Verses | unverified |

android: every Verse input surface consumes `--mobile-visible-top/height` (or `--mobile-keyboard-inset`) once and reveals inside its own scrollport; never re-enable the outer pan or add a second keyboard bridge. Full review: `docs/reports/verse-batch6/server/ios-review-31456da5.md`.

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

- **Client (at the base):** `POST /verses/aesthetic/posts/create` with multipart `meta` and no operation id (`useReaderRuntime.js:565`). [C]
- **Service (at the base):** `createAestheticPost` validates Reader metadata and authority (`verseService.js:13619-13750`), runs the publication gate, then `verseModel.createVersePost` → `sharedModels.createVersePost` → RPC `create_verse_post` (`B/shared/sharedModels.js:326-359`) with no retry coordinate. [C]
- **Database (C-live, read-only, 2026-10-21 UTC):** `public.create_verse_post(integer,integer,text,text,text,jsonb,text[],text,jsonb,text,text,text,text,text)` (md5 of definition `9cbade6f…`) is a **plain `INSERT … RETURNING`** into `rora_posts`. `rora_posts` has no unique index other than its primary key. It does carry an `AFTER INSERT` trigger `record_client_operation` (`record_client_operation_v1('main_post','user_id')`) that writes a `client_operation_receipts` row **only when `client_operation_id` is set**, and `create_verse_post` never sets it.
- **Conclusion (at the base, and on the deployed API):** a Reader work create that the server commits but whose response is lost **will publish twice if retried**. There is no deduplication anywhere on this path. This is a data-integrity gap, not a hypothesis. Until it is repaired, the client must never auto-retry a create after an ambiguous response; it must check status first (list the archive for the just-published title) and tell the owner.
- **Set 2's repair (a)** (`3f048715`: a read-before-insert keyed on `metadata.readerIntake`) was **not atomic**. The iMac's review (SR6-01) showed that a retry arriving while the original is still running can pass the read and commit a second work. **Superseded in set 6** by the database boundary below. No `readerIntake` key is written any more; set 2 was never deployed, so no stored row carries one.
- **Set 6 repair (SR6-01..03), no migration:** a keyed Reader create is a **B5 operation of kind `main_post`**, the existing boundary on the same table.
  - **Server:** `readerCreateReplay.js` plus `sharedModels.createVersePost({ operation })`. A keyed create is inserted directly with `client_operation_id`/`client_request_hash`, using exactly the `create_verse_post` column mapping (proven equal on a disposable PostgreSQL, I: A7). The live `record_client_operation` trigger takes a per-operation advisory lock and writes the receipt under the receipts primary key `(user_id, 'main_post', operation_id)` **in the inserting transaction**. So an original and a retry can never both commit: the second waits, fails on the key and reads the committed row back (`insertOperationRow`). Unkeyed creates keep the RPC exactly as before.
  - **Recovery is status-first and runs before any new-create admission** (references, body limits, the publication gate; SR6-03). It reports the **current** publication truth (SR6-02): `review` is the live moderation state (`getRecipePublicationReview`), never the stored hold. An unreadable state is `review: { status: "unknown" }`, never plain success.
  - **Fingerprint:** B5's keyed digest over the parsed `meta` and the other fields (canonical, so key order and spacing don't matter), the route params, and each file's name, type, size and sha256. **Key scope:** the author and kind `main_post`. A committed row for another Verse, or a non-Reader row, answers 409.
  - **Uploads:** a keyed create stages files under `<key>:<index>` (B5's staged upload), so a racing retry reuses the same objects instead of orphaning a second set.
- **Client contract (android):**
  - **The key:** a fresh UUID per publish operation, sent as the standard `Idempotency-Key` header **or** as `meta.idempotencyKey`. Both are accepted; if both are sent they must be equal. Keep the key, the draft fields and the files with the draft. A new publish gets a new key.
  - **On any ambiguous outcome** (timeout, network loss, app killed, a 5xx, or `503 READER_CREATE_STATE_UNKNOWN`), resend the **same key with the same content**: the same `caption`, `visibility`, `meta.reader` and `mediaMeta`, and the same file bytes. This is safe under concurrency: at most one work is ever created per key.
  - **Only against a backend that says it honours keys (E-CREATE-RECOVERY-01, set 20).** The deployed API (`1805fe28`) ignores the key, so a same-key resend there publishes twice.
    - **The signal:** the B6 backend projects `operations: { keyedCreateReplay: true }` on the Reader runtime (`GET /verses/:id/reader/runtime` → `runtime.operations`) and the Showcase runtime (`GET /verses/:id/showcase/runtime` → `runtime.operations`). It is a backend fact, the same for every viewer; the signed-out public wall has none, because visitors don't create. The pre-B6 API has no `operations` field. The flag is defined beside the replay itself (`readerCreateReplay.js` `CREATE_OPERATION_SIGNAL`), so it cannot outlive it.
    - **The rule:** before ANY resend of a create, re-read that runtime fresh (no cache). Resend the same key and content only if the fresh read says exactly `operations.keyedCreateReplay === true`.
    - **Otherwise** (field absent, `false`, the read failed, or a 404): **read-only recovery, never a resend.** Re-read the archive or wall, and let the person decide with the draft kept.
    - The same applies to a draft keyed under an older session: the key is only honoured where the flag says so.
    - **Rollback window:** an API rollback after the fresh read could reach the old API in the moments between the read and the resend. Re-reading per resend keeps that window to one request; the release proposal schedules no rollback without the owner.
    - **Ordering:** none needed. The client may ship before or after the B6 API: until the flag reads `true`, it only recovers read-only.
  - **Outcomes:**

    | Answer | Meaning | Client |
    |---|---|---|
    | `200 { ok, postId, post, review? }` | created now | success (`review.status: "in_review"` = held) |
    | `200 { ok, replayed: true, postId, post, review? }` | this key already created this work | success with the current state. `review.status: "in_review"` = held. `"unknown"` = it is published, but its review state couldn't be read: don't claim "live" |
    | `409 READER_IDEMPOTENCY_MISMATCH` | the key was used for different content (or another Verse) | definitive; never resend under this key |
    | `410 READER_CREATE_COMMITTED_UNAVAILABLE` `{ committed: true, postId? }` | it was published, then removed or made unavailable | definitive; don't republish automatically |
    | `410 READER_CREATE_KEY_EXPIRED` | the receipt is past B5's 30-day retention | definitive; read the archive |
    | `400 READER_IDEMPOTENCY_KEY_INVALID` | not a UUID, or the header and the alias disagree | client bug |
    | `503 READER_CREATE_STATE_UNKNOWN` `{ retryable: true }` | the server couldn't learn the answer | resend the same key (bounded, with backoff) |
    | **SR6-06:** `400 invalid_media_bytes` (or another definite file refusal) `{ definite: true, retryable: false, operation: { state: "not_committed" } }` | a file in this request can never be accepted; nothing was published | fix the file; a new publish is a new key |
    | **SR6-06:** `410 media_upload_expired` `{ retryable: false, operation: { state: "not_found" } }` | this key's upload reservation expired; nothing was committed under the key when checked | pick the file again; before starting a replacement submission (a new key, the person's choice), reconcile: read the archive |
    | **SR6-06:** `409 media_upload_key_conflict` `{ retryable: false, operation: { state: "not_found" } }` | this key's upload slot holds *different* bytes: another submission under the same key is in flight, and it may still commit | never resend changed content under this key. Reconcile first: resend the original unchanged (it replays if it committed) or read the archive; only then start a replacement (new key) |
    | **SR6-06:** `503 media_upload_transient` `{ retryable: true }` + `Retry-After` | the upload layer was briefly unavailable | resend the same key and content after `Retry-After` |

    **SR6-06, set 10 (iMac #624):** a mislabeled or undecodable image reaches the Reader from the REAL upload path as the byte inspector's `AttachmentInspectionError`. `typedUploadRefusal` (`shared/mediaErrors.js`) maps every inspector code onto the permanent vocabulary: content mismatch, empty and bad name → `invalid_media_bytes`; unsupported type → `unsupported_media_type`; too large → `file_too_large`; `reason: "content_inspection"`. Nothing else becomes a definite 400. A real decode failure was already `invalid_media_bytes`. [I: `tests/verseB6ReaderUploadRefusals.test.mjs` 12/12 through the real `uploadToBucket` → `stageMediaUpload` → inspector/decoder, only the account-lifecycle RPC and bucket lookup doubled; the iMac's exact `bad.png` probe gives 503 on `57f162fc`, 400 now]

    **SR6-06 (server):** before any typed media 4xx is answered, the receipt is re-read. If a racing original committed under the key, ITS outcome is the answer: the replay, or `409 READER_IDEMPOTENCY_MISMATCH` when this request's content differs. The server never mints a key. [I: `tests/verseB6ReaderCreateReplay.test.mjs` 25/25, including invalid bytes, an expired stage, changed bytes racing a running original, a committed winner reconciled, and transient; 5 of these fail on `a52c6cbf`]

  - **Proof:**
    - [I] `tests/verseB6ReaderCreateReplay.test.mjs`, 20/20, runs the real handler, writer, operation identity and gate. It uses an in-memory receipts trigger modelled on the live one. Cases: pause/retry/resume, racing files, racing different content, an unreadable receipt, a failed insert then a safe retry, approved since, unknown state, removed since, a reference that became unavailable, re-serialized `meta`. Against the pre-fix code, 11 of these fail.
    - [I] `tests/verseB6Sr6Boundaries.pgproof.mjs` A0–A7, a disposable PostgreSQL proof (isolated evidence; P2 means physical evidence on both phones, so it does not apply), on PostgreSQL 17 with the **live** trigger function (md5 `c71d5b2d…`) and `create_verse_post` (md5 `9cbade6f…`). On two real connections, paused, retried and resumed in both orders, the result is one row and one receipt. An aborted original releases the key; tombstones and missing fingerprints are refused; unkeyed creates are unchanged.
- **Showcase create (set 8, SC-OP fixed):** the same B5 receipt boundary as Reader (kind `main_post`; fingerprint over the body and the Verse id). Recovery runs before admission; a work the deployed API created under `showcaseIntake` still replays (and new works still carry it). The same key with different content is now 409 `SHOWCASE_IDEMPOTENCY_MISMATCH` (it used to replay silently). Removed since: 410 `SHOWCASE_CREATE_COMMITTED_UNAVAILABLE` `{committed:true}`. Unreadable review: `review.status:"unknown"`. Ambiguous failure: 503 `SHOWCASE_CREATE_STATE_UNKNOWN` `{retryable:true}` (resend the same key and body). [C; I: `tests/verseB6ShowcaseOwnerDecisions.test.mjs`]

### C6-OP.2 Native discussion create

Reader and Showcase native comment creates carry an operation identity (`B/verseArch/recipes/discussionOperation.js:16-86`: `p_operation_id`, `p_request_hash`, fail-closed when the receipted function is missing). A keyed create calls `create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)` (live, md5 `658bf57c…`), with replay on `23505`; the unkeyed RPCs `create_reader_comment_v1`, `create_showcase_comment_v1` also exist live (md5 `1e6cd8ba…`, `828d6732…`). [C, C-live]

### C6-OP.3 Native comment edit and delete

- **Inside the Verse** (Reader `PATCH|DELETE /verses/:id/reader/works/:workId/discussion/:commentId`, Showcase equivalent): `mutateOwnedComment` **without** a receipt → `mutate_owned_rora_comment_v1` (`B/shared/commentMutationModel.js:26-47`; callers `readerRuntimeService.js:1284`, `showcaseRuntimeService.js:1642`). Unkeyed.
- **From Main** (`/rora/main/feed/posts/:postId/interactions/:commentId`): keyed receipts through `mutate_owned_rora_comment_v2` (`B/roraArch/services/mainContentService.js:750`).
- **Meaning:** B5's Main/Profile edit receipts do **not** apply to in-Verse native edits. An edit retry with the same text is harmless (same final state); a delete retry answers not-found. The visible risk is a misleading failure after a committed edit, not duplication. Stage 1 client rule: on an ambiguous edit response, re-read the comment before showing failure. Keyed native edits are B6-2.07 unless a fixture shows harm.

---

## C6-DS: Design Studio check on the B6 base (set 3; B6-1.18 partner)

| Generation | What exists | Proof [I] |
|---|---|---|
| Legacy / unbound | Reader design sheet (accent works; L10), Channel Hub sheet (accent works; CH-4), retired at the intent level once a Verse is Studio-bound (`isLegacyRecipeDesignIntentRetired`) | `readerShapeContract` 60/60, `designStudioR5ChannelHubContract` 38/38 |
| V1 (default for new instances) | Channel Hub `sha256:5c820bd9…`, Reader `sha256:bee5d89a…`, Showcase `sha256:bc84f2ec…` stamped at creation by `create_verse_with_recipe_instance` | `designStudioDefaultBindingPolicy` 7/7, **`designStudioDefaultBindingCreationPgProof` 8/8** |
| V2 (registered successor) | registered for all three; never stamps a live instance; binding is an operator step | `readerShapeContractV2` 10/10, `showcaseShapeContractV2` 10/10, `designStudioRegistryAuthorities` 9/9 |
| Binding lifecycle, revisions | exact descriptor, binding revision, suspend, rollback validator | `designStudioBindingLifecycle` 13/13, **`designStudioBindingLifecyclePgProof` 10/10** |
| Dry-run / apply / idempotency | revision-checked apply with idempotency key; convergence | `designStudioApplyConvergence` 7/7, `designStudioR4HttpContract` 5/5, **`designStudioR4PgProof` 8/8**, `designStudioR5Closure` 26/26 |
| Runtime projection (every reader) | `recipeState.presentation` for bound instances; null for unbound | `designStudioR5RuntimeProjection` 28/28, `designStudioPresentationResolver` 22/22 |
| Fonts | every declared font key leads with a self-hosted face (`public/fonts/rora-fonts.css`, linked by `index.html`) | `designStudioCreativeFreedom` 45/45 (stale assertion repointed this turn) |

The bold rows ran on a disposable embedded Postgres. No server defect was found; no B6 server change touches Design Studio. Inherited, unchanged and identical at the base: `designStudioR4AuthorityApply` 11/12, `designStudioRegistryIsolation` 10/12 and `designStudioProductionIsolation` 10/12, all asserting **client** file structure (which client files import the Studio). android owns those files. Each recipe's Studio surfaces and coordinates are unchanged from C6-REG.5.

## C6-OPS: operation contract map (set 3; B6-1.23 partner)

Classes:
- **K (keyed):** same key plus the same payload replays; a different payload is a conflict.
- **C (CAS):** carries `expectedUpdatedAt`; a stale value is a 409 conflict, never a blind overwrite.
- **I (idempotent by value):** repeating it yields the same state.
- **U (unkeyed):** a retry may repeat the effect; the client must check status first (read before resending).
- **D (definitive conflict):** a retry after a lost response gets a typed 409; read to confirm.

| Operation | Endpoint | Class | After an ambiguous response | Definitive denials |
|---|---|---|---|---|
| Reader work create | `POST /verses/aesthetic/posts/create` + `Idempotency-Key` or `meta.idempotencyKey` | **K (receipt, set 6)**: atomic, concurrency-safe | resend same key + content → `replayed: true` (B6 release backend only; see C6-OP.1) | 403 `READER_PUBLICATION_FORBIDDEN`, 404 `READER_NOT_FOUND`, 409 `READER_IDEMPOTENCY_MISMATCH`, 410 `READER_CREATE_COMMITTED_UNAVAILABLE` / `READER_CREATE_KEY_EXPIRED`, 422 `content_refused`; typed media (SR6-06): 400 `invalid_media_bytes` (definite), 410 `media_upload_expired`, 409 `media_upload_key_conflict` (reconcile; never resend changed content under the key); retryable: 503 `READER_CREATE_STATE_UNKNOWN`, 503 `media_upload_transient` |
| Reader work edit / feature / archive / restore | `PATCH|POST /verses/:id/reader/works/:workId…` | K + C | resend same key | 409 conflict (reload), review hold |
| Reader / Showcase work delete | `DELETE …/works/:workId` `{expectedUpdatedAt}` | C | read the work; 404 means it's gone | 404, 409 |
| Showcase work create | `POST /verses/:id/showcase/works` | **K (receipt, set 8)**: atomic, concurrency-safe | resend same key + body → `replayed: true` (B6 release backend only) | 409 `SHOWCASE_IDEMPOTENCY_MISMATCH`, 410 `SHOWCASE_CREATE_COMMITTED_UNAVAILABLE` / `SHOWCASE_CREATE_KEY_EXPIRED`; 503 `SHOWCASE_CREATE_STATE_UNKNOWN` is retryable |
| Showcase / Reader profile media | `POST …/showcase/media`, `…/reader/profile/media` | K | same key | 413/415 typed media errors |
| Save / unsave a work | `PUT /verses/:id/reader/works/:workId/save {saved}` | I | resend | 404 |
| Reading presence | `POST …/reader/works/:workId/presence` | I (heartbeat) | ignore | 404 |
| Showcase work view | `POST …/showcase/works/:workId/view` | **U** (counter, rate-limited) | **do not retry** | — |
| Native comment create | Reader/Showcase `POST …/discussion` with `Idempotency-Key` + `operationId` | K (receipt) | resend same operation | 403 `comments_disabled`, **403 `comment_muted`** (set 3), 410 `operation_committed_unavailable` |
| Native comment edit / delete | `PATCH|DELETE …/discussion/:commentId` | I (edit: same text); delete → 404 on repeat | re-read the comment | 403 `comment_muted` (edit), 404 |
| Main comment on a Verse post | `/rora/main/feed/posts/:postId/interactions…` | K (B5 receipts) | B5 contract | B5 contract; **403 `comment_muted` `{details:{mutedUntil}}`** for a muted member's comment, reply or edit (owner Q5); delete allowed |
| Archive identity / notes / curator / favourites | `PATCH /admin/config` (keyed) · `PUT /reader/notes` · `PATCH /reader/curator/me` · `PUT /reader/curator/favourites` | K · I · I · I | resend each part; reconcile per part (L4/L5) | 400 screening refusal |
| Admin config (identity, statement, design) | `PATCH /verses/:id/admin/config` + `idempotencyKey` | K | same key | 400 screening, 409 slug taken |
| Design visuals | `POST /verses/:id/design/visuals` | **U** (a retry re-uploads; the newer admission supersedes) | read `GET …/design/visuals` (pending slot) first | 202 = pending, not failure |
| Design Studio apply | Studio apply (binding revision + idempotency key) | K + C | same key | revision conflict → reload |
| Setup task done | `POST /verses/:id/setupTasks/:key/done` | I (upsert) | resend | 400 `SETUP_TASK_UNKNOWN`, 403 |
| Room create | `POST /verses/:id/rooms` | D (unique active name) | on 409, read rooms; the same name means it was created | 409 name taken |
| Channel create | `POST /verses/:id/rooms/:roomId/channels` | D (slug unique per room) | on 409, read channels | 409 `CHANNEL_SLUG_*` |
| Room / channel edit, archive | `PATCH|DELETE …` | I | resend | 403, 404 |
| Pin a message | `POST /verses/:id/channels/:channelId/pins` | D (unique channel + message; the 23505 used to surface as a 500, fixed `db2626d1` → 409 `PIN_EXISTS`) | read pins | 409 `PIN_EXISTS` |
| Channel Hub message send | reliable send route (`channelHub/send`) with idempotency key + intent hash | K (receipt) | same key | 403 `CHAT_ACCESS_DENIED`, 403 `CHAT_MUTED`, 403 `CHAT_ROLE_CANNOT_POST`, 429 |
| Channel access request | `POST …/channels/:channelId/accessRequests` | D (one pending per member and channel) | on 409 the request already exists | 409 `REQUEST_PENDING`, 409 `ACCESS_ALREADY_GRANTED` |
| Channel access approve | `PATCH /verses/:id/accessRequests/:requestId {status:"approved"}` | **K by request** (one transaction; a re-approval answers the same grant, `replayed: true`) | resend | 404 `ACCESS_REQUEST_UNAVAILABLE`; 409 `ACCESS_APPROVAL_UNSUPPORTED` before the migration |
| Channel grant withdraw | `DELETE /verses/:id/channels/:channelId/grants/:userId` | D (a repeat is 404) | on 404 it is already withdrawn | 403, 404 `CHANNEL_GRANT_NOT_FOUND` |
| Channel history page | `GET /verses/chat/messages?…&cursor=` | I (read) | resend | 400 `CHAT_CURSOR_INVALID`, the chat read denials |
| Verse report | `POST /verses/:id/moderation/reports` | **D once the SR6-04 index is applied**: one open report per member and target, and an overlapping filing answers `200 duplicate` with the first. **Until then, sequential only**: a repeat answers `200 duplicate`, but two overlapping filings can both file | **don't auto-resend** until the index is live (release proposal); after a timeout, a manual resend is safe sequentially. `503 report_check_unavailable` / `report_state_unknown` = this request filed nothing new: say so, don't claim it was sent | 403, 10/hour rate limit |
| Report resolve | `PATCH …/moderation/reports/:reportId` | transition-checked (`ALLOWED_TRANSITIONS`) | **read that report by id** (`GET …/moderation/reports/:reportId`, set 18): one bounded read gives its current `status`/`resolved_by`/`resolution_note`, however old it is. If its status is the decision you sent, it committed; if it's unchanged, it didn't, so offer the decision again. A 503 means "unknown": keep the journal entry and Retry the read. Never infer from the queue's pages. Repeating a final transition is 409 `Cannot transition …` | 403 (escalated needs the owner), 404, 409 |
| Invite create | `POST /verses/:id/invites` | **U** (each call mints a new token) | list invites before minting again | 403, 429 |
| Member moderation | `POST /verses/:verseId/members/:subaccountId/moderate` | I for mute/unmute/set role (rewrites the same state); a repeated kick or ban answers 404 (the membership is no longer active) | read the members list | 400 self, 403, 404 |
| Roles | `PUT /verses/:id/roles` | I (replace) | resend | 400 rejected roles |

Rules for the client:
- A **K** retry always reuses the original key and payload.
- A **U** operation is never auto-retried.
- A **D** 409 after an ambiguous attempt triggers a read, not an error toast.
- A **404 from a runtime read** after content was shown is a definitive access loss (C6-ID.3). A **503** identity error and a **429** are transient.

## C6-LIM: named serious limitations (Command Panel; V16)

| ID | What | Reason | Consequence | Owner path |
|---|---|---|---|---|
| ~~**CH-L1**~~ **closed (owner Q6, set 8)** | Channel Hub access requests cannot be approved: **closed by C6-CH-GRANT**. The text below is the history; until the grants migration is applied, approve still answers 409 `ACCESS_APPROVAL_UNSUPPORTED` | Channel access is role-policy based (`read_policy`/`write_policy`: members, mod, owner). There is no per-member grant row, and an approve that changed only a status would grant nothing | members can ask; the owner sees the queue and can only dismiss. To admit someone, the owner changes the channel's policy or the member's role. The sheet already says so | **NEW SYSTEM (proposal, not shipped):** per-channel member grants (a `verse_chat_channel_grants` table, approve = grant, read by `channelPolicyAllows`). It deepens Channel Hub's own purpose (channels and conversations), but it is a migration plus an authority change: an owner decision |
| **R2-overlap** (until the SR6-04 index is applied) | two **overlapping** filings of one member's report of one target can both file | the duplicate read can't be atomic without a database boundary; the boundary is the partial unique index in `VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` | a duplicate row in the owner's queue (no data loss). Sequential repeats are already deduplicated, and a failed check files nothing | the migration is in the release proposal for the owner's grant; the client must not auto-resend a report until it is live |
| ~~**SC-OP**~~ **fixed (set 8)** | two **overlapping** Showcase work creates with one key can both insert: **fixed**, Showcase create is on the B5 receipt boundary (C6-OP.1) | `showcaseIntake` is a read-before-insert (the set-2 Reader pattern) | a second identical work if a client resends while the first is still running | client single-flight and status-first resend now. The server fix is the same B5 receipt boundary as Reader (source-only): a Stage 1 candidate if the owner or coordinator wants it |

Not limitations (fixed or with a ready contract): L1–L3, L6 (set 6), L8, L11, SC-1, SC-2, SH-1, R1, R2 sequential repeats (server, fixed); CH-1, CH-2, CH-4, SC-3, L4, L5, L9, L10, L12, L13 (client, contracts above).

## C6-MAIN: Main integration, traced both ways (set 2; B6-1.20–1.22)

**Server facts that hold for every row** [C]:
- Main's Verse projections are read **live per request**. No server cache holds a Verse's identity, membership or media across users. The exceptions are founder-Verse totals (60 s), predefined Verse metadata in Look Into (5 min) and the catalog's content ETag (`shared/contentEtag.js`, which is not a staleness window). So a Verse change is visible on the next Main read; staleness can only come from a **client** cache.
- Verse configuration changes (admin config, Design Studio apply, recipe migration, and a released design visual, which goes through the same writer) broadcast `verse.config:<verseId>` over the Rora gateway (`configCore/invalidationBroadcast.js`; client `useVerseConfigInvalidation`, `roraRealtimeAdapter.js:34`).
- Access loss is enforced at read: a left or banned member's next runtime read is a 404; Main's Verse-post reads go through `mainPostAccess.js`/`versePostReadRule.js`, which share `evaluateSelfVersePostVisibility` with the Reader runtime.

| Main surface | Verse change → Main | Main action or access change → Verse | B6 obligation (owner) |
|---|---|---|---|
| **Overview** (`GET /rora/main/overview`, `overviewService.js`, `verseMembershipPayloadService.js`) | name (`verseDisplayName`), native font (`nativeFontFamilyOf`), banner (search animation → own hero → black) are read from the `verses` row each request; renames and released visuals also broadcast `verse.config`. A Reader archive display name or description is **not** the Verse name and never reaches Overview (V5) | per-Verse mute (`/rora/main/verses/…` mute) and persona standing (`dormant` when `deactivated_at`) are Main's; leaving (`POST /rora/main/verses/leave`) ends the membership, so the next Verse runtime read is 404 | android: on `verse.config` or a resume, refetch quietly (U2); on 404 from a Verse read, drop retained content (C6-ID.3). Server: none |
| **Joined Feed** (`contentDeliveryService.js`, `feedInstancePlan.js`) | Reader/Showcase works appear as packets for **active** memberships only (`verse_memberships.status = 'active'`, live personas); `verse.identity` carries the native name and font; a work's lifecycle (archive, delete, hold) applies on the next read | a save or comment from Main writes the same rows the Verse reads (`saved_content`, `rora_comments`) | android: keep the real renderer path and B5 props (`ReaderDiscussionEntry`, `ShowcaseDiscussionComment`) |
| **Shared discussions** (`mainContentService.js`, interactions routes) | native comments are the same `rora_comments` rows. **Owner Q5 (set 8):** the Verse's member mute holds on Main's comment path for that Verse's posts: comment, reply and edit answer `403 comment_muted` `{details:{mutedUntil}}`; delete is allowed; a receipted write committed before the mute still replays. `GET …/posts/:postId/interactions` for a Verse post adds `canComment` (seat, the post's comment setting, Reader opt-in, not muted) and `mutedUntil` when muted; Main-native posts are unchanged | a Main edit is keyed (`mutate_owned_rora_comment_v2`); an in-Verse edit is unkeyed (C6-OP.3) | android: re-read after an ambiguous in-Verse edit. **Approved Main UI change ("owner Q5 21 Oct"):** Main's comment sheet for a Verse post shows the muted state from `canComment:false` + `mutedUntil` (composer closed, "Muted in this Verse until …"), and a `403 comment_muted` gets the same message; no other Main change |
| **Saved** (`savedContentService.js`) | one store both ways: Reader `PUT /reader/works/:workId/save` writes `saved_content (content_type 'reader_work', nav_target {kind:'reader_work', verseId, workId})`; Main reads it through `visiblePostReferences`, so a work the viewer can no longer read **drops out without deleting the row** | unsaving in Main deletes the same row, so the Verse's saved list agrees on the next read | none (no saved-row rewrite) |
| **Profile** (`profileVerseLibraryService.js`, `/rora/main/profile/verses/:verseId/…`) | the profile Verse post shows the Verse card (name, hero) and its own comments; B5 anonymity hides the owner from viewers outside the post's audience | publication audience changes (`PATCH …/publication`) change who sees the owner, including in notifications (`inboxVerseAccess.js`) | none |
| **Library / Joined / Owned** (`discoverVerses`, `verseModel.fetchDiscoverUserVerses`, `verseCatalogPreview.js`) | permitted catalog metadata only, sectioned (Predefined → Public → Invite-only → First generation), ETag over the content; all nine layouts discoverable (the layout key is not in the catalog) | join request → accept (D12 `accept_verse_join_request_v1`) creates the membership and persona atomically, so the runtime becomes readable on the next read | none |
| **Look Into** (`lookIntoService.js`; shared posts `GET /rora/main/messages/threads/:threadId/messages/:messageId/shared-post`) | a shared Reader/Showcase work is resolved through `mainPostAccess` at read time (the B5 locked card for invite-only and first-gen non-members); the client renders it with Reader's `normalizeWork` | Verse DM threads are per-persona; Main reads the same threads (no parallel store) | android: keep `normalizeWork` field semantics |
| **Activity dots** (`verseActivityService.js`) | "in a Verse now" = an `enter_verse` event within 10 min plus platform presence; events come from Main's entry seams (`emitVerseEnter` in Feed, Overview, Verses, Messages) to `POST /rora/main/verses/event`. Reader's in-work presence (`verse_chat_presence`, 25 s heartbeat) is Verse-internal and does **not** feed the dot | — | android: the new phone frame and `verseNav` keep emitting `emitVerseEnter` at every Main → Verse entry, or Main's dots go grey |
| **Notifications** (`inboxVerseAccess.js`) | every Verse event carries `verse_identity` (name, font) when the reader can see the card; withheld when they can't, or when it carries comment text they may not read | — | invite events now use `verseDisplayName` (F3) |
| **Engagement settings** (`/rora/main/verses/:verseId/engagement-settings`) | — | "Comments: members only" changes Main comment access to counts-only for non-members; members inside the Verse are unaffected | the panel keeps the owner-only setting (`commandPanelBlock.jsx:963`) |

Known differences (recorded, not defects): Reader's runtime and Main's Verse-post reads are two implementations over one shared visibility policy. Reader's member read lists `public, followers, members`, owners all. Any change to either must update both and be tested on both (B6-1.21).

### C6-MAIN-UPLOAD The byte inspector's refusal is typed on every staged upload (owner Q10, 21 Oct; set 12)

**Approved Main change ("owner Q10 21 Oct").** `shared/stagedMediaUpload.js` now types the byte inspector's refusal where it already typed every other byte failure: `throw typedUploadRefusal(error) || error` (it was `toTypedMediaError(error) || error`). The inspector (`attachmentInspection.js`, run by `uploadBytes` before an image is decoded) refuses an image whose bytes are not the type it claims. Through the stage, the reachable case is that content mismatch: empty and oversize files are refused earlier, the inspector's name is synthetic, and its image types equal the media-class table's.

**The answer (client contract).** `400 {code: "invalid_media_bytes", message, reason: "content_inspection"}`, with no `Retry-After`. It is a **definite permanent refusal of the refused file's bytes** (`DEFINITE_REFUSALS`): nothing was reserved, uploaded or admitted **for that file**, and resending the same file can never succeed. The other inspector codes map the same way if ever reached (`unsupported_media_type`, `file_too_large`, same `reason`). `invalid_media_bytes` without `reason` is the decoder's refusal (unchanged). The client keys on `code`; `reason` is diagnostic only.

**The refusal is about one file, not the whole request (SR6-09).** Whether the rest of the request already took effect, and which receipt fields come back, is per surface, exactly as the handlers already behave (none were changed to match this text):
- A request carrying several files refuses at the first bad one. Files staged before it may already have stage rows; they reuse the same request key on a retry, or expire. A message is never inserted (inline sends).
- Profile media stages and admits the slots in order (picture, banner, background). A good earlier slot's **pending admission** may already be written when a later slot is refused. The live profile fields are not written.
- A group **update** saves the name and description **before** the avatar: a 400 for the avatar does **not** roll them back. Re-read the group.
- A group **create** is never refused for its avatar: `201` with the group created and the picture refused (`avatar.admission`).
- Only Main DM inline sends add B5's receipt fields; Look Into sends do not (rows below).

| Surface (endpoint) | Before (mislabeled image) | Now | Evidence |
|---|---|---|---|
| Main DM attachment staging (`POST /rora/main/messages/threads/:threadId/uploads/:operationId/:slot`) | `503 media_upload_transient` + `Retry-After` (the client retried) | the typed 400 above; no stage row, no upload | **I**: the registered route with the real transport, stage, `uploadBytes` and inspector (`tests/mainBatch4MainMessageAttachments.test.mjs`) |
| Look Into attachment staging (`POST /rora/main/messages/look-into/:verseKey/threads/:threadId/uploads/:uploadId/:slot`) | `503 media_upload_transient` | the typed 400 | **I** (`tests/mainBatch4LookIntoMessageAttachments.test.mjs`) |
| Profile media: picture, banner, background (`POST /rora/main/updateProfile`) | untyped error escaped the handler (500) | the typed 400. For the refused slot: no stage, no admission. No live profile write. An earlier good slot in the same request may already hold a pending admission | **I**: the real `updateProfile` handler and real upload path, one slot (`tests/verseB6Q10ProfileMediaRefusal.test.mjs`); multi-slot order C (`identityService.js:513-519`) |
| Main DM send with inline files (`sendMessage`) | `500` | the typed 400 **plus** B5's receipt fields: refused in its prepare phase, it carries `definite: true`, `operation: {state: "not_committed"}`. No message insert | C (`messagingService.js:1099-1102`, `afterReceiptBeforeInsert`); I in the iMac's #652 probe |
| Look Into send with inline files | `500` | the typed 400 as `{code, message, reason, error}` (`error` repeats `message`). **No `definite` and no `operation` field**: `sendLookIntoTypedError` passes no receipt option. No message insert | C (`lookIntoService.js:1078-1083`); I in the iMac's #652 probe |
| Group update with an avatar (`updateGroup`) | `500 "Could not update the group"` | the typed 400 for the avatar. The name and description in the same request **were already saved** (`updateThread` runs first); no avatar admission | C (`messagingService.js:1793-1803`); I in the iMac's #652 probe |
| Group create with an avatar (`createGroup`) | `201`, `avatar.admission.reasonCode: "avatar_unavailable"` (the group is created without the picture) | `201`, the group created, `avatar.admission: {state: "refused", reasonCode: "invalid_media_bytes"}` | C (`messagingService.js:1733-1743`) |
| Verse anonymous persona picture | `500 anonymous_picture_failed` | the typed 400 | C (`verseEngagementService.js`) |
| Reader create | already the typed 400 (SR6-06, its own boundary) | unchanged | I (`verseB6ReaderUploadRefusals` 12/12) |
| **Unchanged:** Main post create (`mainContentService.createContent`) and the legacy Feed post (`feedService`) | `500` | `500`: their catch maps no media error. Not part of Q10, so not changed | C |
| **Unchanged:** Channel Hub attachments | `400 CHANNEL_HUB_ATTACHMENT_*` | unchanged: they call the inspector directly, not the stage | C |

**Android (Main's only change):** wherever Main shows these surfaces, map `400 invalid_media_bytes` (and the other two definite codes) to "this file can't be used", and never offer a retry of the same file. Message sends already map it (`platform/reliableSendPolicy.js`: "This file couldn't be read. Try another."). Profile media and group avatar need the same mapping. Treat the refusal as about the file only: don't read a missing `definite`/`operation` on a Look Into send as "unknown"; after a group update's avatar 400, re-read the group (its name and description may have changed); after a profile 400, the next profile read shows any pending slot. Nothing else in Main changes.

### C6-DEL-TRACKA Track A audience-token deletion classification (owner Q11, 21 Oct; set 12)

`audience_token_verse_grants.granted_by_user_id` (the operator who granted an audience token a Verse; nullable, no FK, never read by the API) is now in the deletion manifest as **anonymise** (`roraArch/contracts/accountDeletion.js`). No SQL: the live `purge_account_database_v2` (md5 `9772ff20…`, unchanged) walks the manifest the API passes it, so the fix ships with the API's bytes. Proof **I**: `tests/verseB6TrackADeletion.pgproof.mjs` 6/6 on PostgreSQL 17.11 (the Track A migration run verbatim; the live purge loop run verbatim). A deleted operator's id leaves every grant. Every grant row stays, with its owner binding, times and revocation, and the effective grants are identical. Negative control: the old manifest leaves the id. Release: a **separate SENSITIVE (account deletion) item**; rollback is the API rollback (later purges stop anonymising; already-cleared ids stay cleared). **Siblings, fixed in set 21 (owner pre-approval, 22 Oct, #96)**, inside the same SENSITIVE item:
- `audience_service_tokens.created_by_user_id` (the operator who minted a token; nullable; never read by the API) → **anonymise**.
- `audience_token_verse_grants.granted_owner_user_id` (NOT NULL) → **purge**. A grant counts only while its recorded owner still owns the Verse (`authorizedVerseIds`), so once that owner is deleted every such row is void (the Verse changed hands) or goes with their Verse (FK cascade). No effective grant is removed.
- Proof **I** `tests/verseB6TrackADeletion.pgproof.mjs` **7/7** on PostgreSQL 17.11: the migration and the live purge loop run verbatim; an operator's and a former owner's deletions each remove exactly their ids; effective grants are unchanged except a deleted owner's own Verse; the old-manifest negative control leaves every id.
- Neither name is in the census name list (adding `created_by_user_id` would also flag unrelated tables), so the proof checks coverage for these two tables directly. The remaining census findings are named follow-ups (index).

---

## C6-AUTH: authorization

| Rule | Source | Notes |
|---|---|---|
| Recipe runtime reads require an **active membership** with a live Verse persona; outsiders get a 404 indistinguishable from a missing Verse | Reader `readerRuntimeService.js:285-327`; Showcase `showcaseRuntimeService.js:226-283` | the UI never decides access |
| Owner-only writes (works, archive identity, curator, favourites, notes) | `requireOwner` in the same resolvers; Reader capabilities projected in `runtime.capabilities` (`:805-822`) | `canEditOwnProfile` is false for the owner by design (one curator identity) |
| Custom roles and capabilities | `F/commands/verseAuthority.js`; server `resolveVerseActor` + `can(actor, VERSE_CAPABILITY.*)` (e.g. invites, `resolveInviteAuthority`); roles API `verseRolesRoutes` | write of roles is owner-exclusive (`verse.members.assign_role`) |
| Channel-level authority | `resolveChannelHubChatAuthority`; denials omitted from pins/projections (`verseService.js:21120-21143`) | |
| Anonymous public Showcase | `resolvePublicShowcaseContext` (`showcaseRuntimeService.js`): only `verses.visibility = 'public'`; invite-only/private indistinguishable from missing; no seat created; artist avatar and adult-only works withheld; containment router-gated | **C6-AUTH.Q1 decided: option B (owner, 21 Oct), implemented set 8; see below** |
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

**Decided: B (owner, 21 Oct). Implemented in set 8, source-only** [C; I: `tests/verseB6ShowcaseOwnerDecisions.test.mjs`]:
- **Signed-out wall:** the artist follows B5's anonymous-author rule. The same `loadVerseCard(verseId, null)` reading Main and shared links use decides it. When the Verse is anonymous to a visitor, the wall and every work name the anonymous author (the owner's anonymous name, else the default), with no persona id, avatar, bio or links. If that reading fails, the wall fails closed to the anonymous author.
- **Share:** `POST /verses/:id/showcase/share` hands out Rora's canonical links. The wall gets `/s/verse/<id>/<slug>`, a work gets `/s/verse-post/<workId>/<slug>`, with `url` absolute on the public origin. The wall's own address (`/showcase/<slug>`) is never handed out; it stays reachable only by its direct address. The runtime projection's `share` is `{ slug, path, url, publiclyReadable }` (`wallPath` removed).
- **Nothing else is relaxed.**
- **android:** use `data.url` (never `window.location.origin + path`, which is the WebView's origin on a phone).
- **E-PUBLIC-SHARE-01 (set 19): the signed-out wall's own Share.** `GET /verses/showcase/public/:slug/wall` now carries **`share: { wallUrl: string | null }`**.
  - `wallUrl` is the same canonical `/s/verse/<id>/<slug>` link members share (`shareTargets`), absolute on the public origin.
  - It is `null` when no public site origin is configured, never a relative path.
  - The value is identical for every viewer, so the wall stays shared-cacheable (`max-age=30`).
  - It names only the public Verse already shown and grants nothing. No new personal data, no slug invented.
  - An invite-only or private Verse has no public wall (404), so it has no share.
  - **android:** a visitor's Share uses `share.wallUrl`; when it is `null`, refuse Share locally. The work link is the client's `/s/verse-post/<workId>` on that same origin (`publicShowcaseShareUrl`).

---

## C6-SCHEMA: conditional schema needs (explicit)

| Need | Required for Stage 1? | Position |
|---|---|---|
| Layout storage for all nine layouts | No | exists (`runtime_flags`) |
| Reader setup authority (L1–L3) | No | source-only: catalog `commandId`s, server projection, existing `verse_setup_tasks` record via the `setupTasks` route |
| Reader create dedup (L6) | No migration | set 6: the existing B5 receipt trigger `record_client_operation` (kind `main_post`) on `rora_posts` is the boundary; the B6 writer inserts with the operation columns (source-only). Set 2's option (b) is no longer needed |
| **Report open uniqueness (SR6-04)** | **Yes, for the overlap guarantee** (without it the B6 API is correct for sequential repeats only) | See the notes below the table. **Written and proven, not applied: one item in the release proposal for the owner's grant** |
| **Channel access grants (owner Q6)** | **Yes, for approvals** (without it approve answers the typed 409, as today) | `VERSE_B6_2026-10-21_channel_access_grants.sql`; see the notes below. **SENSITIVE (authorization + account deletion). Written and proven (9/9), not applied; apply BEFORE the B6 API deploy** |
| Archive description field (L8) | No | `builder_config.reader.description` is a key inside the existing `reader` config object (jsonb), already allowlisted by `mutationCommandRegistry.js:128` |
| Keyed native comment edits | No (Stage 2 candidate) | would use existing `mutate_owned_rora_comment_v2` from the native routes: source-only if the receipt kinds fit; to be checked |
| Image position-only save (L13) | No (default: restrict to upload drafts) | a route through canonical config if the owner wants it |

**Report open uniqueness (SR6-04) in detail:**
- **Files:** `backend-logic/scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` (sha256 `d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59`); rollback `…rollback.sql` (sha256 `0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f`).
- **What it adds:** a new **partial unique index** on `(verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id) NULLS NOT DISTINCT WHERE reporter_type = 'user' AND status IN ('open','reviewing','escalated')`.
- **Impact:** no row is rewritten and RLS and grants are unchanged. The live table is empty (0 rows, 0 duplicate groups, PostgreSQL 17.6). The build takes a SHARE lock, bounded by `lock_timeout 5s`.
- **Order:** apply **after** the B6 API is live; the old API would answer a repeat report with a 500.
- **Proof:** PostgreSQL 17, pgproof B0–B8.

**Channel access grants (owner Q6, C6-CH-GRANT) in detail:**
- **Files (set 10):** `backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql`, sha256 `6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92`, and `…rollback.sql`, sha256 in `server/set10-2026-10-21.md` (set 8's `6b72dc06…`/`f92230e3…` are superseded).
- **What it adds:** a new table `verse_chat_channel_grants` (RLS on; anon and authenticated nothing; service_role SELECT and UPDATE only; FKs cascade from the Verse and the channel); the atomic `approve_channel_access_request_v1` (service_role only); `verse_channel_access_requests` UNIQUE `(channel_id, user_id, status)` replaced by one pending per member and channel; and two anchored, exactly-once patches, so that `assert_channel_hub_attachment_write_authority` and `authorize_owned_media_v4` honour an active grant.
- **Live state:** 0 request rows; both function md5s match the fixtures.
- **Sensitivity:** SENSITIVE, on two counts. Authorization: two SECURITY DEFINER authorities change, and a new admission path exists. Account deletion: three account references (`user_id` purge; `granted_by_user_id`/`revoked_by_user_id` anonymise), reached only through the manifest.
- **Order:** apply **before** the B6 API, whose manifest lists the table. It is safe under the deployed API (with no grants, every rule answers as today).
- **Rollback (set 10):** restores both production md5s exactly, restores the old request key only when history fits, and **DROPS the grants table**, because an older API's manifest can't clean it. Order: roll the API back first, then this at once.
- **Proof:** PostgreSQL 17, `tests/verseB6ChannelGrants.pgproof.mjs` **G0–G8 (9/9)**, including the D-066 runtime read and **G7 account deletion**. G7 runs the live purge's manifest loop (`purge_account_database_v2`, md5 `9772ff20…`) verbatim with the real manifest: a deleted grantee's grants go; a former owner who granted and withdrew grants, then transferred the Verse and deleted their account, is detached from the members' grants; every account column is classified.

These are the two migrations written and proven; **neither is applied**. Both go to the single release proposal for the owner's grant, with opposite orders: grants **before** the API, report uniqueness **after**.

## C6-S2: Stage 2 contracts (Command Panel completion; server set 1, 22 Oct; revision 2 from 25 Oct)

Source: `server/verse-b6-s2`. Audit and evidence: `docs/reports/verse-batch6/stage2/cp-settings-audit.md`; revision 2: `docs/reports/verse-batch6/stage2/server/cp-r2-turn1.md`. These need the Stage 2 release backend (R2); the live R `9a2ca7cc` answers as before.

### C6-S2-POS Position-only save for a live hero or background (closes L13)

`PATCH /verses/:id/design/visuals/position`, JSON `{ slot: "hero" | "background", imagePosition: "x% y%", expectedUrl?: string }`. The `search` slot has no position.

| Answer | Meaning | Client |
|---|---|---|
| `200 {ok, slot, imagePosition, changed: true, verse?}` | written through `PATCH /admin/config`'s writer as the owner; `verse` is the recompiled Verse when the writer returns it; `verse.config` is broadcast | apply `verse` if present, else re-read `GET …/design/visuals` |
| `200 {…, changed: false}` | already at that position; nothing written | done |
| `400 INVALID_VISUAL_SLOT` / `INVALID_IMAGE_POSITION` / `INVALID_POSITION_REQUEST` | definite; malformed positions are refused, never centred | fix the input |
| `403 NOT_VERSE_OWNER` | owner only | hide the control (it already is) |
| `409 VISUAL_SLOT_EMPTY` | no live image in that slot | position goes with an upload (`POST …/design/visuals`) |
| `409 VISUAL_SLOT_CHANGED {currentUrl}` | `expectedUrl` is not the live image (released or replaced meanwhile) | re-read the visuals, let the owner position the image they now see |
| any status the config writer returns (e.g. maintenance) | relayed with its code | as for `PATCH /admin/config` |

The position is normalised to one decimal (`"30.0% 72.3%"`). Class **I**: a resend with the same body is safe. A pending upload's own position still applies at its release; a position-only save never touches the URL fields.

**URL form (S2-13, turn 14).** `GET …/design/visuals` answers `showcase.heroImageUrl`, `backgroundImageUrl` and `browseAnimationUrl` on the approved media path (projected, like every Verse read). Until now it answered the stored canonical storage-origin URL, which a phone can't load. `expectedUrl` is compared in canonical form, so either form of the live image matches, and `409 VISUAL_SLOT_CHANGED`'s `currentUrl` is projected. The client needs no change: it renders what the GET answers and sends no `expectedUrl` today.

### C6-S2-RNOTES Reader notes are screened

`PUT /verses/:id/reader/notes` screens each new or changed note before writing. A refusal is `422 {ok:false, code:"content_refused", error, details:{noteId}}`: definite, and nothing on the board changed. Unchanged notes are not re-screened. The notes half of "Edit archive identity" can now refuse definitively. Show it as a refusal of that note, not as "could not be confirmed" (finding S2-CF-02).

### C6-S2-RFAV Curator favourites the archive can save back

`runtime.identity.curator.favouriteWorkIds`, and the `curator` returned by `PATCH …/reader/curator/me`, now list only works that `PUT …/reader/curator/favourites` accepts (this Verse, a Reader work, not archived), in stored rank order. The stored list is untouched, so a restored work is a favourite again. If the check itself fails, the stored IDs are returned as before. No client change is needed: resubmitting the projected list always passes.

### C6-S2 bundle v1 (revision 2, server turn 1, 25 Oct)

Versioned as `cp-v1`. Machine-readable parts live in `shared/contracts/verseCommandPanel/v1/`:
- `result-states.json`: the result-state vocabulary and its classification rules (C6-S2-RS);
- `fixtures/*.json`: wire answers captured from the real router, controllers and serializers. `backend-logic/tests/verseB6S2ContractFixtures.test.mjs` regenerates every fixture and fails if a committed file differs, so the fixtures can't drift from the code.

Bundle parts and their state in v1:

| Part (brief §3 CP-01) | v1 | Contracts |
|---|---|---|
| 1 Command execution and result states | **published** | C6-S2-RS |
| 3 Resources and media (library vs managed, visibility vs bytes, held, paging/search, invalidation) | **published** (turns 1 and 3) | C6-S2-RES-MANAGED, -NARROW, -RESERVED, -PENDING, -PAGING, -SCOPES; held = `pending_review` in C6-S2-RS |
| 4 Information (recipe metrics, freshness, structured audit, setup, description) | **published** (turns 1–3; S2-25 adds two) | C6-S2-CHA, -ACT, -DRIFT, -SETUP-SCOPE, -METRIC-NA, -PUBLISH, -HEALTH, -ABOUT, **-INSIGHTS**, **-SETUP-SUMMARY** |
| 5 Recovered Stage 2 set 1 | **published** (pushed this turn) | C6-S2-POS, C6-S2-RNOTES, C6-S2-RFAV below |
| 2 Governance (role ids, assignment, rank O7, timeout projection, history, report targets, queue actions) | **published (turn 2)** | C6-S2-GOV-ASSIGN, -RANK, -RESTRICTION, -ROLES, -REPORTS, -ACCESS |
| 6 W-2 five-image send | **published (turn 3)**; migration written and proven, NOT applied | C6-S2-W2 |

#### C6-S2-RS Result states at the command boundary

One state per command answer, scoped to that command's operation and view (a receipt never follows the user to another page):

| State | Server signal | Present |
|---|---|---|
| `navigated` | no request | no toast, no receipt (O17) |
| `confirmed` | 2xx with the saved state, `changed:false`, or `outcome.state:"completed"` | Rora toast naming the outcome; re-read or apply the returned entity |
| `refused_invalid` | 400, 404, 409 (not stale), 413, 415, 422 with a `code` | in place, plain words, input kept; never "could not be confirmed"; after a 404, re-read |
| `refused_permission` | 401, 403 | in place; no retry; the tier shouldn't see the control |
| `stale` | 409 `READER_STALE_WRITE`, `READER_LIFECYCLE_CONFLICT`, `VISUAL_SLOT_CHANGED`, `SHOWCASE_STALE_WRITE`, `REVISION_CONFLICT` | re-read, show the current value, let the person re-apply |
| `pending_review` | 202, or `pending:true` with `_moderation.admission.state` `checking` (automated) / `awaiting_review` (a person) | "Uploaded. It appears once it has been checked." Never "created" |
| `partial` | 2xx with `outcome.state:"partially_applied"`, `applied[]`, `notApplied[]`, `reason` | say what saved and what didn't; offer only the missing step |
| `unavailable` | 429, or 503 with a `code` | "Not available right now"; retry per the operation's class |
| `uncertain` | no answer, timeout, 500/502/504, 503 without a code | "We couldn't confirm this"; status-first recovery per C6-OPS class (I/K/C/U) |

A 404 is `refused_invalid` because the server answers "gone" and "not yours to see" alike, on purpose. Fixtures: every `resources.*` fixture names its state, and the test checks the classification.

#### C6-S2-RES-MANAGED Managed images are not library items (LG-ALL-res-13, S25)

Rows whose `metadata.authority` is `channel_hub.profile` (member profile avatar/banner, Channel Hub and Reader), `gallery_showcase.work` (a Showcase work's image) or `verse_creation_visual` (the hero, background or search image chosen at creation) belong to their feature.
- `GET /verses/:id/resources` never lists them, for any tier, filter or search. The exclusion is in the query (`NOT (metadata @> {"authority": X})`, null-safe because `metadata` is NOT NULL).
- `PATCH`, `POST …/archive`, `DELETE`, `POST …/links` and `POST …/open-hours/cadences/:cadenceId/resources/:resourceId/links` on one answer `409 {code:"RESOURCE_MANAGED_ELSEWHERE", error, details:{managedBy}}` before any write or purge. `managedBy` is `profile_image`, `showcase_work_image` or `design_visual`; `error` is the sentence to show.
- A non-manager still gets `403 FORBIDDEN` first (the feature is not revealed).
- `DELETE …/links/:linkId` (detach) stays open: it removes a placement, never the image.
- Showcase work images are read only through the Work gate: the generic detail, `/access`, `/content` and `/renditions/work.main` answer `404 RESOURCE_NOT_FOUND`. Profile renditions and a private Verse's creation hero keep their generic byte routes.
- Every shaped resource carries `managedBy` (null on library rows). Additive.
- Each feature's own replace and discard path is unchanged (profile and Showcase intakes, Design visuals).

#### C6-S2-RES-NARROW A Public file can't be narrowed in place (LG-ALL-res-05)

`PATCH /verses/:id/resources/:rid {visibility}` that changes a stored file (`file|image|pdf` with an object) whose bytes are in public storage to `members` or `owner_only` answers `409 {code:"RESOURCE_VISIBILITY_NARROWING_REFUSED", error, details:{currentVisibility, requestedVisibility, storageAccessMode:"public"}}` and writes nothing. Why: the public bytes don't move, copies already fetched stay out, and the members it was narrowed to would also lose the file (its URL is the public one). Allowed: an unchanged visibility (the edit form resends it), members → public (the private bytes are then served to the wider audience by the byte route), private → private, and any text or link. Client: don't offer the narrowing for a Public file; say "To limit it, upload it again for members, then remove this copy."

#### C6-S2-RES-RESERVED Server-owned metadata

A request can't set `metadata.authority`, `mediaAdmission`, `bindingStatus`, `profileSlot`, `showcaseSlot`, `visualSlot`, `cleanupStatus` or `bytesDisposition`: `422 {code:"RESERVED_RESOURCE_METADATA", details:{key}}` on `POST` (JSON or multipart) and `PATCH`. A `PATCH` that replaces `metadata` keeps the stored reserved keys (a held file stays held and keeps its marker).

#### C6-S2-CHA Channel activity (S18, LG-C-recipe-03)

`GET /verses/:id/channels/:channelId/analytics?window=7d` (owner or active mod) answers `{ summary: { available, window, window_start, channel_id, metrics: { messages, active_senders, pins } }, traceId }`. Each metric is a three-state envelope: `{available:true, value, state:"ok"}` or `{available:false, value:0, state:"unavailable"|"not_applicable", reason}`. Read `data.summary.metrics`, and draw nothing (not 0) unless `state` is `ok`. Fixtures: `channel.analytics.summary.ok.json`, `channel.analytics.summary.read-failed.json`.

#### C6-S2-GOV-ASSIGN Custom roles through the HTTP layer (LG-ALL-members-07)

`POST /verses/:verseId/members/:subaccountId/moderate {action:"set_role", targetRole}`: `targetRole` is `member`, `mod` or a custom role id this Verse defines (shape `^[a-z][a-z0-9_]{0,31}$`, trimmed and lower-cased). Owner only.
- A custom role is stored as `metadata.custom_role` on the membership; the row's `role` stays `member`.
- `400 {reason:"unknown_role"}` for an id the Verse doesn't define; `400 {reason:"reserved_id"}` for `owner`, `guest`, etc.; `400 {reason:"invalid_field", field:"targetRole"}` for a malformed id; `400 "Member already has that role"`.
- Every refusal from this route carries `reason` (additive; S2-5 completes it): `invalid_request`, `unauthenticated` (401), `not_authorized`, `owner_only`, `owner_untouchable`, `rank_peer_or_higher` (403), `target_not_found` (404), `self`, `member_not_active`, `member_not_banned`, `role_unchanged`, `unknown_role`, `reserved_id`, `invalid_field` (400), `role_removed` (409), `apply_failed` (500). The client words a refusal from `reason`, never from `error`.
- `409 {reason:"role_removed"}` (S2-5, with migration #2): the role was removed while the assignment was on its way (the database refuses RL001). Reload `GET /roles` and choose again; nothing was written.
- The answer's `membership.metadata` keeps its earlier contract, the keys this action wrote (e.g. `muted_until`, `mute_note`; `ban_note`; `role_previous`; `removal_reason`), plus `custom_role`. Notes already stored on the row by an earlier action are not returned.
- **Fixed with it (proposed LG-ALL-members-14):** every action on this route used to rewrite the member's metadata from `{}` (the row was read without it and the RPC replaces the column), so a timeout removed a custom role. Each action now starts from the stored metadata.
- **Custom roles are honoured** where the membership is read for authority: member moderation, the reports queue and its analytics/audit routes, operational telemetry, services, the roles route, Resource Core and (S2-7) resource packs. Not yet: the Hybrid Club recipes.
- **Correction (S2-7):** until S2-7, Resource Core honoured a custom role only in its viewer projection (`canManage: true`). Its create, update, archive, delete and attach gates re-normalized the context without the role definitions and refused (403). They now agree.

#### C6-S2-GOV-RANK Who may act on whom (owner O7)

| Actor → target | member | moderator (mod or a custom role with `verse.members.moderate`) | owner | self |
|---|---|---|---|---|
| owner | yes | yes | — | 400 |
| moderator | yes | **403 `rank_peer_or_higher`** | 403 | 400 |
| member | 403 | 403 | 403 | 400 |

- Rank is the authority the target holds now; a member who left or was banned ranks as a member.
- `mute` and `kick` need an active target (`400 {reason:"member_not_active"}`, also for kicking a member who already left: SR-D55-04); `ban` works on a departed member (it stops a rejoin); `unban` needs a banned one (`400 {reason:"member_not_banned"}`).
- ban, unban and set_role stay owner-only. When the owner removes a custom role, its holders stop being moderators at once (revoked).

#### C6-S2-GOV-RESTRICTION A running timeout, for operators (S20)

`GET /verses/:id/members`: for the owner and for anyone whose role carries `verse.members.moderate`, every row has `restriction: {mutedUntil} | null` (null when no timeout is running). Other members get no `restriction` key at all. The owner-facing notes (`mute_note`, `ban_note`, `removal_note`) are never on the roster. Historical rows (`include_historical=true`: left and banned) stay owner-only.

#### C6-S2-GOV-ROLES Role identity (LG-ALL-members-04/05)

`PUT /verses/:id/roles {roles:[{id,label,capabilities}], removeRoleIds?:[id]}`, owner only. A role's **id is its identity**: label and capabilities are editable; an "id edit" is a removal plus a creation and is treated as both.

| Case | Answer |
|---|---|
| a removed role still has active holders, not in `removeRoleIds` | `409 {code:"ROLE_IN_USE", roles:[{id,label,holderCount}]}`, nothing written |
| confirmed in `removeRoleIds` | `200`; holders keep their membership as members; the id is cleared from their rows (any status) with `custom_role_previous`; `clearedHolders:{id:n}` |
| a new role reuses an id former holders still carry | `409 {code:"ROLE_ID_HAS_HOLDERS", roles:[{id,holderCount}]}`: pick another id |
| `removeRoleIds` names a role the change keeps | `400 REMOVE_ROLE_ID_NOT_REMOVED` |
| holders can't be read (API-side path only) | `503 ROLE_HOLDERS_UNAVAILABLE`, nothing written |
| a holder couldn't be cleared | `200` with `outcome.state:"partially_applied"`, `notApplied:["removed_role_cleared_from_holders"]`, `uncleared:{id:n}` |
| otherwise | `200 {roles, removedRoleIds, clearedHolders, outcome:{state:"completed"}, …}` |

Client: lock the id field after creation; edit the label instead. Before saving a removal, show `holderCount` (GET `/roles`) and ask; send `removeRoleIds` only after the owner confirms.

**Revision: optional compare-and-set (S2-19, SR-ROLES-CAS-01; additive).** `PUT` replaces the whole list, so a save from a stale read (another of the owner's devices added a role meanwhile) used to remove what it didn't know about.
- `GET /roles` and a saved `PUT` carry `rolesRevision`: 16 lowercase hex, the hash of the stored list (canonical JSON). Any write path moves it, including `PATCH /admin/config` `governance.roles`.
- `PUT {…, expectedRolesRevision}`: when it no longer matches, the answer is `409 {code:"REVISION_CONFLICT", reason:"roles_changed", roles:[current], rolesRevision}` and **nothing is written**. That is the `stale` class in C6-S2-RS: re-read, show the current roles, let the owner re-apply. Malformed → `400 ROLES_REVISION_INVALID`.
- **Without it, nothing changes** (an older client keeps last-writer-wins).
- **Atomic with migration #2:** the API compares its read, and the database function compares the stored list with that read again under the Verse row lock, so two saves from the same read can't both land (two-connection proof R10). Without #2 only the API's read-time check runs; the release applies #2 first.
- Client (android, **the CP-04 round**; coordinator, 26 Oct, turn 22: roles are CP-04): send the `rolesRevision` the editor read with every save; on `REVISION_CONFLICT`, reload, keep the draft, and say the roles changed. Fixture `roles.refused.revision-conflict`.

**How it's enforced (S2-5, iMac SR-D55-01/02):**
- With migration #2 (`apply_verse_custom_roles_v1`) the checks, the role save and the holder clears are **one database transaction**. Holders are counted inside it (any number of rows; no response cap). A confirmed removal deletes only the `custom_role` key from rows that still carry that id, so a timeout, a note or a reassignment written meanwhile is kept. An assignment of the removed id arriving during the removal is refused (`409 role_removed`, C6-S2-GOV-ASSIGN).
- **Without the migration** (S2-8, iMac SR-D55-01 fallback): clearing holders can't be made atomic there, so **a change that would clear any holder is refused before anything is written**: `503 {code:"ROLE_REMOVAL_UNAVAILABLE", reason:"holder_clear_requires_upgrade", roles:[{id, holderCount}]}`. Everything that clears nobody still saves: new roles, label and capability edits, removing a role nobody holds. The read-only answers (`ROLE_IN_USE`, `ROLE_ID_HAS_HOLDERS`, `REMOVE_ROLE_ID_NOT_REMOVED`, `ROLE_HOLDERS_UNAVAILABLE`) are unchanged. Fixture `roles.removal-unavailable.json`. **Release order: migration #2 before the API.** *(S2-9, directive #127: the earlier wording "the API works with or without #2", and S2-8's "safe without it, only less capable", are withdrawn.)* Without #2 the API never clears a holder outside the database function's transaction: it refuses every holder-clearing removal, so **the owner can't remove a role that members hold until #2 is applied**. That is a missing capability, not a compatible mode.
- *Superseded (S2-5 to S2-7):* the fallback used to clear each holder from a fresh read of its row. That narrowed, but didn't close, the window in which a concurrent timeout or reassignment could be erased.
- `GET /roles` `holderCount` is counted from the same complete read (it was capped at 1,000 rows); `null` still means "couldn't count".

**What each switch grants (S2-9, android CP04-CONTRACT-01 R3).** `GET`/`PUT /roles` `grantableCapabilities[]` is `{key, label, grantedByStanding, requiresActiveMembership, recipeApplicable}`:
- Two labels now say what the endpoints give a role that isn't the owner: `verse.access.manage` → **"Create and revoke invite links"** (access-request decisions are the owner's, C6-S2-GOV-ACCESS); `verse.diagnostics.view` → **"Read this Verse's health and diagnostics"** (member history and audit events are the owner's, C6-S2-GOV-HISTORY). The other labels are unchanged.
- `recipeApplicable` (additive): `false` when the Verse's recipe has nothing the grant acts on. Today: `verse.chat.write` is `true` only in Channel Hub (manifest recipe key `channel_hub`). A Verse whose recipe can't be read answers `true` (no switch hidden on a guess). Client: hide a `false` switch in the role editor, but keep the capability on a role that already holds it (removing it would be an unrequested change).
- Render labels from this answer, not from the shared authority file. Its descriptors keep the old two labels until android and the server change both byte-identical copies together (the parity test enforces that); a later round can do it with exactly the two strings above.
- **The analytics summaries are `verse.analytics.view` (S2-10, CP04-AUTH-ANALYTICS-01; coordinator decision under O15: each Insights part has its own permission).** `GET /verses/:id/analytics/summary` and `…/channels/:channelId/analytics` used the moderation review gate. They now check `verse.analytics.view`, as the operational-telemetry analytics scope already did; otherwise `403 {code:"ANALYTICS_VIEW_REQUIRED", reason:"not_authorized"}`.

  | Who | before | after |
  |---|---|---|
  | owner | 200 | 200 |
  | mod (built-in) | 200 | 200 |
  | member (built-in) | 403 | 403 |
  | not a member | 403 | 403 |
  | custom role with review, without analytics | **200** | **403** |
  | custom role with analytics, without review | **403** | **200** |

  The same in Reader, Channel Hub and Showcase (the gate doesn't read the recipe). Proven through both real routes, and for every built-in role spelling and status: the old and new gates agree for every one. No built-in role gains or loses anything. Fixture `analytics.refused.permission`. The client's Channel Hub stats commands and `ChannelActivityPage` still check review: android aligns them (finding to android). The shared authority file's `authority` note for `verse.analytics.view` ("canonical owner or active mod/moderator") stays true for built-in roles; it changes with the next coordinated edit of both copies.

#### C6-S2-GOV-REPORTS What each report is about (S20, LG-C-mod-02)

`GET /verses/:id/moderation/reports` and `GET …/reports/:reportId` carry `target_summary` on every row (owner and moderators only, as the queue itself):

| `target_type` | `target_summary` |
|---|---|
| `user` | `{kind:"member", displayName, subaccountId}`: the persona in this Verse, never the Main identity |
| `message` | `{kind:"message", excerpt, held, author, channel}`; `excerpt` ≤ 140 characters; `null` with `held:true` while the message waits for media review; `gone:true` if it no longer exists |
| `post` | `{kind:"post", title, excerpt}` (Reader or Showcase title, else an excerpt; `gone:true` if missing) |
| `resource` | `{kind:"resource", title}` (recorded when reported) |
| `channel` / `verse` | `{kind, name}` |
| others | `{kind}` |

`target_summary` is `null` when its read failed; the queue still answers. The reporter is never named (unchanged).

**Reading and deciding (S2-9, android CP04-CONTRACT-01 R1).**
- **Gates.** Reading (`GET …/reports`, `GET …/reports/:reportId`) needs `verse.moderation.review`; otherwise `403 {code:"MODERATION_REVIEW_REQUIRED", reason:"not_authorized"}`. **Deciding (`PATCH …/reports/:reportId`) needs review AND `verse.moderation.resolve`** (S2-11, iMac SR-EE2-01): without review → `403 MODERATION_REVIEW_REQUIRED`, with review but without resolve → `403 MODERATION_RESOLVE_REQUIRED`, nothing written either way. History: until S2-9 the PATCH checked review only (a review-only custom role could decide); S2-9 checked resolve only (a resolve-only role could decide a report it can't read: 200 with 2 writes). The built-in moderator holds both, so nothing changes for it, and no role gains a capability.
- **Transitions.** open → reviewing, resolved, dismissed, escalated; reviewing → resolved, dismissed, escalated; escalated → resolved, dismissed (owner only); resolved and dismissed are final. `PATCH {status?, resolution_note? (≤ 2,000), resolution_action?: "remove_target"|"restore_target"}` (the action applies to `resource` targets only).
- **Replay or conflict (S2-11, iMac SR-EE2-02).** A decision is written only against the status it was made from (compare-and-set on the status read), so a decision committed meanwhile is never overwritten, and neither are its decider or its history. The answer, read fresh:
  - **`replayed: true`** (200, nothing written) only when the report already holds **exactly this decision**: the same status, the same note when one is sent, and **the same person** who committed it (the decider for resolved/dismissed, the latest action's actor otherwise). `resolved_at`, `resolved_by` and the history stay as they were.
  - **`409 {code:"REVISION_CONFLICT", reason:"decided_elsewhere", report}`**, nothing written, when the report holds **someone else's** decision: decided earlier, or committed while this request was in flight. `report` is the committed report through the queue projection. Show that decision ("Already resolved by …"), don't resend. `REVISION_CONFLICT` is a stale code (C6-S2-RS), so it classifies as `stale`.
  - **Who decided (S2-15, clarification; S2-16).** The only decider fact is `resolved_by`, a user id, set **only for resolved and dismissed**. No role or name is projected. Say "you" when it equals the reader, "the owner" when it equals the Verse's owner, otherwise "someone else". Never "another moderator": the owner and custom roles with review and resolve decide too. For `reviewing` and `escalated` no decider is projected, so a status read attributes nobody ("The report is now escalated to the owner."). A `409 REVISION_CONFLICT` is different: there the server itself established that someone else decided.
  - **Decision answers carry no target summary (S2-15, clarification).** The report in a decision answer (200, `replayed`, 409) comes through the queue projection **without** its target summary: `target_summary` is `null` there and means "not included", not "the read failed". Keep the summary from the read the page already showed, or read `GET …/reports/:reportId`, which carries it.
  - A different note on the same status is a note change (`note_added`), whoever decided.
  - A target action on a decided report is sent on its own: `PATCH {resolution_action}` (no status). The report is untouched; `resourceModeration` is the outcome.
  - **`replayed` describes the report only.** The target half is `resourceModeration: {ok, changed, …}`. A removal that finds the held resource already withdrawn writes nothing (`changed:false`, iMac SR-EE2-04). A failed target effect is still retried by resending.
  - **One transaction (S2-14, iMac #851; migration #4).** The report change and its history row commit together through `decide_verse_moderation_report_v1`, or neither does. Nothing is ever compensated:
    - a failed decision or note edit (`500`) leaves the report and its history exactly as they were, so it can't erase a later person's note;
    - a report row that shows a decision is final, so `replayed` is answered only for a decision that committed with its history;
    - a second decision on the same report waits for the first one's transaction (milliseconds), then re-checks the status.
  - **Before migration #4 is applied**, every decision answers `503 {code:"MODERATION_DECISION_UNAVAILABLE", reason:"unavailable", available:false}`, nothing written (S2-16: the code makes it `unavailable`, "Not saved", under C6-S2-RS; fixture `reports.refused.decision-unavailable`). Reading the queue and filing still work. The S2-11 compensation is gone.
- **After an uncertain decision** (no answer): read `GET …/reports/:reportId`, or resend the same PATCH. It is `replayed` if your decision committed, and `409 REVISION_CONFLICT` with the report if someone else's did.
- **Refusals carry `reason`** (the PATCH, and the service refusals of the POST; a schema refusal from the validator keeps its own shape): `invalid_transition` (409), `owner_only` (403, an escalated report), `report_not_found` (404, also another Verse's id), `target_not_found`, `not_authorized` (403), `invalid_request` (400), `unavailable` (503), `lookup_failed` (500).
- **Filing.** `POST …/reports {target_type, reason, …}` → `201 {report}`. The same member's still-open report of the same target → `200 {report, duplicate:true}`, never a second filing.
- **Paging.** Newest first; `limit` ≤ 100 (default 50); `cursor` = the last id seen; `nextCursor:null` at the end. A failed read is `503 REPORTS_READ_FAILED`, never an empty queue.
- **Targets per recipe.** One queue per Verse, whatever the recipe; each target is validated against this Verse. Channel Hub: `message`, `channel`, `user` (a member persona), `verse`, `resource`. Reader: `post` (a work), `user`, `verse`, `resource`. Showcase: `post` (a work), `user`, `verse`, `resource`. Native discussion comments are not a target type of this queue (unchanged since B5).
- **Declaration delta, specified, not applied (R1, the Showcase queue).** The Showcase recipe declares `commandPanelCapabilities.moderation: false` (`diversityCatalog.cjs`, `gallery_showcase`), so the panel offers no queue for Showcase although the server serves one; Reader declares `true`. The delta is `gallery_showcase` → `moderation: true`. The server applies it in the round where android builds the CP-04 pages, with the freeze delta named then. Before applying it, the server checks whether it changes the recipe definition hash. If it does, each Showcase Verse records one drift entry (C6-S2-DRIFT, `system` in Activity) on its next read.
- Fixtures: `reports.decide.resolved`, `reports.decide.replayed`, `reports.refused.resolve-required`, `reports.refused.review-required`, `reports.refused.transition`, `reports.refused.owner-only`, `reports.create.member`, `reports.create.duplicate`. Database proof: panel-writes D1–D5. S2-11: `reports.refused.resolve-only`, `reports.refused.decided-elsewhere` (stale); the race on real SQL: panel-writes D8–D9, resolve-only D10.

#### C6-S2-DECL Declaration deltas (CP-07 part APPLIED in S2-25, turn 29)

**The prepared patch** (S2-12; rebuilt in S2-17 on the CP-04 catalog): `stage2/server/decl-deltas/cp07-declarations.patch` (sha256 `23fe141883db02c0d87192ebc6654aba14e3c284ee52fdbd57cc7e5c7d84695b`; was `02a814ea…`). It is checked, without being applied to the source, by `tests/verseB6S2DeclarationDeltaCheck.mjs` (11/11), which patches a scratch copy and compiles with the real compiler:
1. ~~**Showcase moderation**~~ (S2-9, owner O1): **applied in the source in S2-17** with the CP-04 declarations (C6-S2-CP04-DECL); no longer in the patch.
2. **LG-C-recipe-05** (Channel Hub "Content and identity" raises the keyboard): drop `autoFocus: true` from the Create room name field (`diversityCatalog.cjs:1399`) and the Create channel name field (`:1485`). The client half is android's: ignore `autoFocus` on a page that renders several forms.
3. **LG-S-recipe-02** (owner O13): Showcase `operationalControls` gains `wall-identity` (`showcase:edit-statement`, `showcase:share-wall`), `works` "Works, series and featured" (`showcase:open-works`, `showcase:open-sets`) and `materials` (`showcase:open-materials`, `showcase:add-material`). A series is a label on each work, and featuring is the work's own action (`POST …/showcase/works/:workId/feature`), so these are links into the wall's own operations, which return to the panel (android). No second management surface, and no new endpoint.

**Applied (S2-25, turn 29, code `f42ddca0`)** for increment 4:
- Items 2 and 3 are now in the catalog. Every command they name already exists in android `890ddcbc`; freeze 9813/9813, operations 18/18.
- `verseB6S2DeclarationDeltaCheck` **14/14** now proves the applied state against a reverse-applied "before".
- **Item 14** reaches existing Verses: an existing Showcase or Hub Verse differs only in the refresh script's `ALLOWED_PATHS` (`/manifest/runtime/commandPanel`, `/manifest/recipe/firstRunTasks`), and the refresh patch equals a fresh compile.
- Fixture `cp07.manifest-capabilities.json` (existing vs new, real compiler).
- Recipe hashes are unchanged (no drift).

**Compatibility, measured (when prepared):**
- Every patched payload is valid.
- Reader is unchanged.
- **The stored recipe hash is unchanged** (`computeCompiledRecipeHash` covers key, variant, mode, starter and structure only), so applying the patch **records no drift**.
- **Freeze:** 9603/9603 on android `047c0189` with the patch applied (freeze-neutral).
- **Stored manifests:** the declarations travel in `compiled_payload.manifest.runtime.commandPanel.capabilities`, and the config provider serves a Verse's stored payload while it is valid and revision-matched. So **an existing Verse sees the change only when its projection is next compiled** (any config save); new Verses get it at creation. Reaching every existing Showcase and Hub Verse at once would mean recompiling their stored payloads at release: a row rewrite, **named for the owner's decision** in the release proposal, not done here.

#### C6-S2-GOV-INVITES Invite links (owner O3, LG-ALL-members-11, LG-C-recipe-04)

Who: `verse.access.manage` (the owner, the built-in moderator, a custom role granted it). Anyone else gets `403` with one message for "not a member" and "member without the capability".
- `POST /verses/:id/invites {expires_in_days?: 1–30 (default 7), max_uses?, recipient_user_id?}` → `201 {id, token_tail, token, invite_url, expires_at, max_uses, recipient_user_id, inbox_emitted}` (`id` and `token_tail` new in S2-9). **The token appears only in this answer**; the row stores its hash and tail.
- **Creation is not delivery.** A link reaches no one until someone shares it. `inbox_emitted:true` only when `recipient_user_id` named a contact and the inbox invite was written; otherwise `false`, and the link still works. Say "Link created. Copy it to share it", never "Invite sent", unless `inbox_emitted` is true.
- **Each POST mints a new link (not idempotent).** After an uncertain create (no answer), don't resend. Re-read `GET /invites`: a new `active` row of yours from that moment is a link whose token you never received. It can't be shared; revoke it by `id` (or let it expire), then create one deliberately.
- `GET /verses/:id/invites` → `{invites:[{id, token_tail, status:"active"|"revoked"|"expired"|"exhausted", revocable, created_by, created_by_name, created_by_username, created_at, expires_at, max_uses, use_count}], active_count}`: newest first, at most 100, never a token or hash.
- `DELETE /verses/:id/invites/id/:inviteId` → `200 {revoked:true, id, message:"Invite revoked"}`; again → `200 {…, message:"Invite already revoked"}` with no write; another Verse's id → `404`. The token-keyed `DELETE …/invites/:token` stays for someone holding a link; a list never uses it.
- Refusals: `429 INVITE_RATE_LIMIT_ACTOR` (5 links per person per hour) and `429 INVITE_RATE_LIMIT` (per Verse) are `unavailable`: "Try again later". For a recipient: `403 {code:"blocked_contact"|"dm_policy_blocked", reason:"contact_unavailable"}` or `503 {code:"contact_authority_unavailable", reason:"unavailable"}` (S2-9 adds `reason` and `traceId`).
- **No token in logs or telemetry (SR-CE9-01, S2-9).** Error logs name the route template (`/verses/join/:token`), never the requested path. The shared log boundary also removes credential path segments: `/join/…`, `/invites/<token>`, `/draft-preview/…`, `/delivery-status/…`, and any opaque segment of 32+ characters that isn't a UUID. The request log already recorded only the template. No audit or telemetry event carries a token; a directed invite seals it for its recipient. The client keeps the token out of telemetry, analytics and bug reports too: it goes to the share sheet only.
- Fixtures: `invites.create.confirmed` (token placeholders), `invites.list.owner`, `invites.revoke.confirmed`, `invites.refused.rate-limit`, `invites.refused.permission`. Database proof: panel-writes I1–I5.

#### C6-S2-GOV-HISTORY One member's history and the owner's notes (owner O7, R3)

- `GET /verses/:id/audit/events?subaccount_id=<id>&type=&limit=&cursor=`: **owner only** (403 otherwise). `subaccount_id` (S2-9) returns only events about that member (`metadata.target_subaccount_id`): notes and moderation of them. Newest first; `limit` ≤ 100 (default 50); `cursor` = the last id. The answer adds `complete` (true once no older event matches) and `filter: {type, subaccountId}`. A malformed id → `400 INVALID_REQUEST`. **A failed read → `503 {code:"AUDIT_READ_FAILED", reason:"unavailable"}`**, never an empty history (it used to answer 200 with `events:[]` and `error`).
- `POST /verses/:id/members/:subaccountId/notes {note}`: **owner only**. `201 {ok, auditEventId}`; the note reads back in that member's history. A moderator → `403`, nothing written. Notes never appear on the roster or to the member (C6-S2-GOV-RESTRICTION).
- **Rank is read fresh** (C6-S2-GOV-RANK): a member given a custom role with `verse.members.moderate` becomes a peer at once (`403 rank_peer_or_higher`); when the owner removes that role, they rank as a member again.
- Fixtures: `members.history.page`, `members.history.read-failed`, `members.note.saved`, `members.refused.rank-custom-peer` (with `members.refused.rank`). Database proof: panel-writes D6–D7.

#### C6-S2-GOV-ACCESS One access tool (owner O9)

The approve/deny tool is the canonical one (it matches the server since C6-CH-GRANT):
- Requests: `recipeState.access_requests` (owner; each with `member: {subaccountId, displayName}`).
- `POST /verses/:id/channels/:channelId/accessRequests {note?}`: a member asks. `409 ACCESS_ALREADY_GRANTED`, `409 REQUEST_PENDING`. The owner is **not** notified (S15); the note is cut to 240 characters.
- `PATCH /verses/:id/accessRequests/:requestId {status: "approved"|"denied"|"cancelled"}`: owner only. `approved` creates the grant and is safe to resend. `404 ACCESS_REQUEST_UNAVAILABLE` once decided, or when the channel, room or requester is gone.
- Grants: `recipeState.channel_grants`; `DELETE /verses/:id/channels/:channelId/grants/:userId` revokes one.
- A requester can't withdraw their own request (no route). The dismiss-only declared queue is not a decision tool.

**One ChannelAccessPage (S2-9, android CP04-CONTRACT-01 R4).** One page, owner only, three decisions. A moderator gets `403` for each, with nothing changed.
- **Approve:** `PATCH … {status:"approved"}` → `200 {request, grant:{id, channelId, userId, status:"active"}}`. Resending it after a lost answer → the same answer with `replayed:true`, from the committed grant; no second audit.
- **Decline:** `PATCH … {status:"denied"}` → `200 {request}`. **Resending the same decline → `200 {request, replayed:true}`, nothing written** (S2-9; it used to answer 404). `cancelled` works the same way. Approving a declined request → `404 ACCESS_REQUEST_UNAVAILABLE`.
- **Withdraw an existing grant:** `DELETE …/grants/:userId` → `200 {revoked:true, grant:{id, channelId, userId, status:"revoked"}}`. Resending it → `404 CHANNEL_GRANT_NOT_FOUND` (no active grant).
- **After an uncertain withdrawal (S2-11, iMac SR-EE2-03):** read the grant exactly: `GET /verses/:id/channels/:channelId/grants/:userId` (owner only) → `200 {grant:{channelId, userId, status:"active"|"revoked"|"none", id, revokedAt}}`; `503 {code:"CHANNEL_GRANT_READ_FAILED", reason:"unavailable"}` when the read fails, **whatever the failure, a missing table or a schema-cache miss included** (S2-14, iMac #851: those answered `none` before). The outcome stays unknown. `revoked` means the withdrawal holds; `active` means it didn't, so withdraw again; `none` means there was never a grant. **Absence from `recipeState.channel_grants` proves nothing:** that list is capped at 500 (newest first), and `recipeState.channel_grants_complete` (owner, S2-11) says whether it is whole. It used to be read as a confirmation, which was wrong when the list was cut. **`recipeState.channel_grants_available`** (owner, S2-14) is `false` when the list couldn't be read (any failure, a missing table included): then `channel_grants` is absent and `channel_grants_complete` is `false`. Show "couldn't load", never "no grants". A successful empty read is `available: true, complete: true, channel_grants: []`.
- Before the grants migration, approval answers `409 ACCESS_APPROVAL_UNSUPPORTED` (unchanged).
- Fixtures: `access.request.created`, `access.request.already-granted`, `access.approve.confirmed`, `access.approve.replayed`, `access.decline.confirmed`, `access.decline.replayed`, `access.refused.unavailable-request`, `access.grant.withdrawn`, `access.grant.not-found`, `access.refused.owner-only`. Database proof: the B6 grants proof (`verseB6ChannelGrants.pgproof.mjs`, the approve function and rollback); the decline replay is handler-level (I). S2-11: `access.grant.status-revoked`, `access.grant.status-unavailable`.

#### C6-S2-ACT Activity entries (LG-ALL-LOG-01/02)

Every entry of `GET /verses/:id/admin/audit` carries `activity` (additive): `{kind:"authored"|"system", action, actor:{kind:"person", userId, subaccountId} | {kind:"system"}, target:{type,id}, at}`. `system` = Rora's own bookkeeping: `owner.recipe.drift.detected`, `owner.recipe.starter.seeded`, `owner.recipe.instance.created`, `owner.recipe.instance.migrated`, and (S2-5, SR-D55-03) `resource.resource_created`, with or without an actor (brief CP-06 places it in the technical view). **Every entry without an actor is `system`** with `actor:{kind:"system"}`, whatever its action (S2-5; it used to be `authored`). The Activity page lists `authored` entries; `system` ones belong in a technical view.

#### C6-S2-DRIFT Drift is recorded when it changes (S26)

`GET …/recipeState` still answers `drift` on every read. It records a "Recipe drift detected" owner-audit entry, and persists `drift_state`, only when the drift differs from the instance's recorded one: the missing starter rooms and channels (any order), a recipe definition change, or the live hash. A repeat read records nothing. "Drift" here means starter rooms or channels the owner archived or removed, or a changed recipe definition; rooms the owner added are not drift.

#### C6-S2-SETUP-SCOPE Setup progress is the owner's (S8)

`recipeState.setup_progress` is derived for the owner only. Anyone else receives `[]`, which means "not observed", **not** "to do". Client: hide Setup for moderators, or show it read-only with "Only the owner sets up this Verse."

#### C6-S2-RES-PENDING Your own uploads while they're checked (LG-ALL-res-04, L-9)

`GET /verses/:id/resources` (first page only: no `cursor`, no `scope_type`) carries `pendingMine: [resource…]`: the **caller's own** stored files still held for media review, newest first, at most 20, each with `moderationStatus:"pending"` and, when the admission ledger is readable, `_moderation: {admission:{state:"checking"|"awaiting_review"|"refused", since, reasonCode?}, review:{stage:"automated"|"human"}}`. Nobody receives anyone else's held upload (a manager doesn't see a member's). Later pages carry no `pendingMine`. The same search and type filters apply. Show these as "Being checked" / "A person checks this kind of file" on the uploader's own list.
- **`pendingMineState`** (S2-6, iMac SR-C00-04), beside `pendingMine` on the first page:
  - `ok`;
  - `partial`: the uploads were read but their review state wasn't, so items come without `_moderation`;
  - `unavailable`: they couldn't be read, so `pendingMine` is **`null`**, never `[]`.
  The shelf itself still answers. Say "Your uploads being checked couldn't be loaded" and offer a retry; never treat `null` as "none". Fixture `resources.list.pending-unavailable.json`.
- **`admission: {state}` per item** (S2-26, SR-PENDINGMINE-ADMISSION-01, additive), only when `pendingMineState` is `ok`. The states are the operation read's (C6-S2-RES-OPS):
  - `queued`: being checked or awaiting a person (`_moderation` says which);
  - `not_queued`: stored and held, and its check hasn't started (say "Its check hasn't started");
  - `decided`: the check closed;
  - `withdrawn`: removed by the Verse while held.
  When `pendingMineState` is `partial`, items carry no `admission`: say the check status couldn't be read. Fixture `resources.list.pending-mine.json` (`queued`).

#### C6-S2-RES-PAGING Paging and search (LG-ALL-res-01)

`limit` (1–100, default 50), `cursor` (from `nextCursor`), `q` (title or description contains), `resource_type`, `visibility`, `status`, `includeArchived`: all honoured by the server. The cursor is bound to the caller and the filters: reusing it with another search answers `422`. A page may hold fewer than `limit` rows; continue while `nextCursor` is non-null. Managed images never appear on any page. Fixture `resources.list.search-page.json`.

#### C6-S2-RES-SCOPES What a write changed (LG-ALL-res-08, -10)

`POST …/links`, `DELETE …/links/:linkId`, `POST /resources` (with a placement) and the resource-pack import answer `changedScopes: [{scopeType, scopeId}]` (additive; `[]` when none). Refresh the shelves named there (the Reader Reference Shelf and Showcase Materials are `verse`/null; a channel shelf is `channel`/id).

#### C6-S2-METRIC-NA Metrics a recipe can't have (L-11, LG-ALL-HOME-01, -INS-01)

In the operational snapshot (Home, Insights), `platform.rooms.active`, `platform.pins.total`, `platform.access_requests.total` and `platform.access_requests.pending` are `{state:"not_applicable", reason:"recipe_declares_no_such_entity"}` for **Reader** and **Showcase**. Hide them; never draw a 0. Channel Hub keeps them; it also keeps post counts (nothing refuses a Verse post into a Channel Hub Verse). New snapshots carry the state at the next refresh after deploy.
- **S2-25:** in Reader and Showcase, `platform.posts.total` is `not_applicable` too: every post there is a work, and `entity.works.count` is the count. Showing both gave two numbers for one idea (LG-ALL-INS-01).

#### C6-S2-PUBLISH A first publication counts (LG-ALL-DIAG-01)

A Reader or Showcase work published through `POST /verses/aesthetic/posts/create` (or updated through `…/update`) is now observed as the recipe's "Publishing work" health signal. Before, the observer dropped the request as not a recipe runtime path, so a Reader's Diagnostics never saw a publication.

#### C6-S2-HEALTH The Health summary (O14, LG-ALL-DIAG-02)

`GET /verses/:id/operational-telemetry?scope=diagnostics` → `health.summary` (additive), read FIRST by the Health page; everything else in `health` is the technical detail behind it:
- `verdict: {state:"fine"|"attention"|"unknown", text}`. **`unknown` whenever monitoring isn't current**, whatever the rules say: a stale "287 of 287 missed" can never read as fine. `attention` when a rule stands; `fine` when every rule was evaluated and none stands (or history is still short).
- `monitoring: {state:"current"|"stale"|"never"|"unknown", reason, lastCheckInAt, lastCheckInBefore, staleForSeconds, text}`. Current means a check-in within 15 minutes (3 heartbeat slots).
  - **S2-6, iMac SR-C00-03:** `lastCheckInAt` is the newest check-in the coverage read saw, not only one inside the selected window. A 25-hour outage in the 24-hour view is `stale` with its last time, never "hasn't checked yet".
  - `reason`:
    - `checking_in`;
    - `no_recent_check_in` (stale; `lastCheckInBefore` = the read's horizon when the last check-in is older than the read could see);
    - `no_history` (`never`: the read succeeded and nothing was ever retained);
    - `read_failed` / `unattested` (`unknown`).
  - Fixture `health.summary.outage.json`, from the real coverage reader and health builder.
- `checks: {state:"fresh"|"stale"|"never"|"unknown", newestAt}` (the automatic probes).
- `signals: [{key, label, about:[recipe signal labels, e.g. "Publishing work"], state, freshness}]`.
- `health.coverage.lastCheckInAt` is also new. Still no score (the §5.2 decision stands). Fixtures `health.summary.stale.json`, `health.summary.fine.json`.

#### C6-S2-INSIGHTS One read per recipe for Insights (owner O15, LG-ALL-INS-01, LG-R/C-ANA-01; S2-25)

**The read:** `GET /verses/:id/operational-telemetry?scope=analytics&window=24h|7d|30d|all` (needs `verse.analytics.view`, else `403`). Insights renders it, and so does Analytics until O15 merges the two pages.
- **Rows:** each row is `{metricKey, family, kind, label, bucket:{kind, start}, values:{value|events: envelope}, sliced?}`. Labels are the server's, in the recipe's words.
- **Rendering:** draw `ok`; say `unavailable` with its reason; hide `not_applicable`. A `sliced` row belongs to a breakdown, not the metric list.

**Per recipe** (fixtures `insights.reader.json`, `insights.showcase.json`, `insights.channel-hub.json`, from the real metric sources and serializer):

| | Reader | Showcase | Channel Hub |
|---|---|---|---|
| The recipe's own counts | `entity.works.count` "Works" (archived excluded), `entity.topics.count` | `entity.works.count`, `entity.series.count` | rooms, channels, messages (sliced by channel) |
| `platform.posts.total` "Posts" | `not_applicable` (S2-25) | `not_applicable` (S2-25) | ok |
| `platform.posts.likes` | **"Likes on works"** | **"Likes on works"** | "Likes on posts" |
| rooms, pins, channel requests | `not_applicable` | `not_applicable` | ok; `platform.access_requests.pending` is **"Channel requests waiting"** (it counts requests to join a channel) |
| people, reports, last activity | ok | ok | ok |

Views (S22) are not a metric here: the live census found Showcase views and no Reader views. "Top works / most viewed" is shown only where data exists (owner rule S22).

#### C6-S2-SETUP-SUMMARY The one true Setup count (LG-ALL-SETUP-02, S8; S2-25)

`GET /verses/:id/recipeState` carries `setup_summary` (additive) **for the owner only**. Everyone else receives `null`, which means "not observed", never "nothing left".

`{total, done, remaining, unknown, steps:[{key, label, commandId, done: true|false|null, basis:"observed"|"recorded"}]}`:
- the steps are the stored manifest's `firstRunTasks` (deduplicated);
- `done` comes from the server's own reading (`setup_progress`) when it has one, else from the recorded completion (`setup_tasks`), as for Channel Hub's copy-invite, which leaves no trace on the Verse;
- a reading of `null` couldn't be made: it counts as `unknown`, never "to do";
- `label` and `commandId` are the reading's when present, which is current copy for Reader and Showcase, else the stored ones.
- **Remaining** = total − done − unknown.

**Use it for "Continue setup (N remaining)".** `setup_tasks` rows are recorded completions (`task_key`, `completed_at`), so counting them gave the number of finished steps. Stored step labels of existing Verses are also refreshed by item 14 (`firstRunTasks` is in its `ALLOWED_PATHS`). Proof: I `verseB6S2Increment4` SETUP (the real handler over a real Channel Hub compile: 5 steps, copy-invite recorded, 4 observed; a moderator gets `null`).

#### C6-S2-ABOUT Where About's text comes from (S5, LG-ALL-AUD-07)

`POST /verses/enter/:verseId` carries no separate `description`. A visitor's About reads, in order: the recipe surface's own subtitle in the projection (Reader: the archive description, `reader.description`, else tagline, else description; Showcase and Channel Hub: tagline, else description), then the `verseIdentity` feature's `ui.tagline`. A non-member of an invite-only Verse gets `403 VERSE_INVITE_ONLY` (no About at all).

#### C6-S2-WORK-HELD Why a work shows no picture, for its author (W-1, LG-S-work-held-01)

`GET /verses/:id/showcase/works` and `GET …/works/:workId`: a work whose cover image is waiting for review, or was refused, carries `image: {kind:"unavailable", reason:"media_held", _moderation:{admission:{state:"checking"|"awaiting_review"|"refused", since, reasonCode?}, review:{stage:"automated"|"human"}}}`. This is the owner view uploads already use (C6-S2-RES-PENDING).
- **Only the work's own author** (`rora_posts.user_id`) receives it. Everyone else keeps `{kind:"unavailable", reason:"media_unavailable"}` and learns nothing new.
- No child-safety reason ever reaches the author.
- If the review state can't be read, the author also gets `media_unavailable`: no claim either way.
- Client: "Waiting for a review" (human), "Being checked" (automated) or "Not accepted" (refused). Never an empty frame.
- Fixture `showcase.work-image.held-author.json`.

#### C6-S2-CP04-DECL CP-04 declarations for Reader and Showcase (S2-17; android CP04-DECL-01; owner O1/O3/O9, item 14)

**Declared** (`diversityCatalog.cjs`, compiled into `manifest.runtime.commandPanel.capabilities`):

| Recipe | Control (section) | Command ids | Surfaces and HTTP (existing) | Who |
|---|---|---|---|---|
| Reader | `access` "Access controls" (members) | `comms:invite`, `access:invite-links` | the shared invite mint (`POST /verses/:id/invites`) and ledger (`GET …/invites`, revoke `DELETE …/invites/id/:inviteId`), option source `invite-links`; no setup step | `verse.access.manage` |
| Showcase | `access` (members) | the same | the same | the same |
| Showcase | `reporting` "Report" (moderation) | `showcase:report-wall` | the shared report intake `POST /verses/:id/moderation/reports`, `target_type` from the command payload (`verse`) | any member (as `reader:report-archive`) |
| Showcase | `moderation: true` | the moderation section (embedded) | the shared staff queue (C6-S2-GOV-REPORTS) | read: `verse.moderation.review`; decide: review and resolve |

- `communication`, `rooms`, `channels` and `chat` stay `false`, and Channel Hub is unchanged.
- The Members section carries no capability key, so invites need no chat.

**The client supplies the commands.** Reader: `comms:invite`, `access:invite-links`. Showcase: those two plus `showcase:report-wall` (`OPEN_REPORT_TARGET_SHEET`, `{target_type:"verse", contextLabel:"this wall"}`), and the staff Reports content of the moderation section. Until they exist, `backend-logic/tests/commandPanelOperationsContract.mjs` refuses the combined tree (`DECLARED_CONTROL_UNSUPPLIED`). With exactly these ids supplied, the real validator accepts both recipes. At runtime a declared but unsupplied control is simply not rendered.

**Existing Verses (owner item 14):**
- A new Verse has the declarations from creation.
- An existing Verse serves its stored manifest until its next compile (its next owner configuration save), or until the owner's optional refresh at release (`refreshActiveCommandPanelManifests.mjs`; release proposal §4).
- The recipe hash is unchanged, so no drift is recorded.

**Client rules:**
- Offer a CP-04 control only when **this Verse's own manifest** declares it **and** the actor holds its capability. Never infer it from the recipe key, and never call its endpoint for an undeclared control.
- If a stored manifest lacks it, show nothing, or "Not available in this Verse yet." Make no promise of when.

**Fixture:** `cp04.manifest-capabilities.json` gives `existing` (stored, compiled by `55927c6a`) and `new` capabilities for a Reader and a Showcase Verse, from the real compiler.

#### C6-S2-RES-LIFE Archive and restore a library item (LG-ALL-res-06, -07; S2-20)

- **Archive:** `POST /verses/:id/resources/:resourceId/archive` → `200 {ok, resource}` with `status:"archived"`. The item leaves every shelf and list (members and staff), and nothing is purged. Fixture `resources.archive.confirmed`.
- **Restore** (there was no visible way back; the route existed): `PATCH /verses/:id/resources/:resourceId {status:"active"}` → `200 {ok, resource}` with `status:"active"`, `archivedAt:null`, listed again. Owner or manager; a member gets 403 with no write (I-PG resource integrity P8b). Fixture `resources.restore.confirmed`.
- **Find archived items:** `GET …/resources?includeArchived=true` lists them with `status:"archived"` (managers). Fixture `resources.list.archived`.
- **Remove from library** is different: `DELETE …/resources/:resourceId` → `200 {ok, resource:{status:"deleted"}, removal:{…}}`. The stored file is deleted (`removal.storedBytes`), its placements go, and there is no restore. Fixture `resources.delete.confirmed`. Client copy must say so (LG-ALL-res-07: the static note said the bytes remain).
- Managed images refuse all three (C6-S2-RES-MANAGED).

#### C6-S2-PACKS Starter packs: compatible only (owner O10, LG-ALL-res-10; S2-20)

- `GET /verses/:id/resource-packs` (managers) lists **only packs compatible with this Verse's recipe** (or recipe-neutral ones), each with `compatible:true`. It adds `withheldIncompatible: n` (additive): don't show the others, and don't say there are none if `n > 0` and the list is empty.
- `GET …/resource-packs/:slug/preview?mode=` and `POST …/resource-packs/:slug/import {mode}`: an incompatible pack is not importable in **any** mode. Preview `canImport:false` with `blockedReason`; import `422 {code:"PACK_INCOMPATIBLE"}`, nothing written.
- **Changed (O10):** `library_only` was an escape that imported another recipe's kit. It still imports a *compatible* pack into the Verse Library without recipe placements.
- **Client:** remove the "Switch to Library only to import anyway" hint. After an import, refresh the shelves named in `changedScopes` (C6-S2-RES-SCOPES).
- **The Verse Starter Kit is Channel Hub's (S2-21, SR-PACK-GENERIC-01, coordinator decision under O10).** Its words name a chat community's features (Channel Hub's pin-welcome step, moderators, saying hello). So it is offered only where the recipe is `channel_hub`; the archetype stays open. Every supported recipe keeps a compatible pack (Reader, Showcase, Hearth, Open Hours, Collection Atlas and Discovery Loop have their own). Earlier imports are untouched.

#### C6-S2-SVC-OFFER Add-ons only where the panel hosts them (S11, owner O1/O15, LG-ALL-SVC-01; S2-20)

- `GET /verses/:id/services` (`services.view`): `services.available` lists an add-on only when the Verse's stored manifest declares its `panelSection` `available`. Each recipe's offer:
  - **Showcase:** moderation only (it has no Analytics section);
  - **Reader and Channel Hub:** both.
- Additive `services.offer: {scope:"declared_sections"|"unfiltered", withheld:[{serviceKey, panelSection, reason:"section_not_in_this_verse"}]}`. `unfiltered` means the manifest couldn't be read, so the earlier full offer stands.
- `POST …/services/:serviceKey/attach` for an add-on the panel can't host → `409 {code:"SERVICE_NOT_OFFERED", reason:"section_not_in_this_verse", panelSection}`, before the outlet (nothing written). Pause, resume and detach of an existing binding are unchanged.
- Host each add-on in its `panelSection`. Showcase's Moderation section now exists (S2-17).
- Fixtures `services.list.showcase`, `services.attach.not-offered`. The outlet's own writes: I-PG `serviceBindingOutletPgProof` 17/17.
- **Existing Showcase Verses:** until their manifest is refreshed (release item 14), their stored manifest may not declare Moderation, and then nothing is offered (`scope:"declared_sections"`, both withheld).

#### C6-S2-LIFE Archive, restore and leave a Verse (owner O6, LG-ALL-LIFE-01, LG-ALL-AUD-04; S2-20)

The owner's Danger zone and a member's Leave use the existing routes. Each was proven on postgres:17 through the real handlers (panel-writes L1–L7, A1–A9), and the fixtures were captured there (times and trace ids scrubbed):

| Action | Route | Answers (fixture) |
|---|---|---|
| Archive | `POST /verses/:id/archive` (owner) | `200 {ok, verseId, slug, status:"archived", previousStatus, changed}` (`lifecycle.archive.confirmed`); a moderator → `403 {code:"not_verse_owner"}`, nothing written (`lifecycle.archive.refused-permission`). Archived: not routable, nobody can enter; members' lists exclude it |
| Restorable list | `GET /verses/archived` (owner) | `200 {ok, verses:[…]}` (`lifecycle.archived.list`) |
| Restore | `POST /verses/:id/restore` (owner) | `200 {…, status:"active", previousStatus:"archived", changed:true}` (`lifecycle.restore.confirmed`); again → `changed:false`, nothing written (`lifecycle.restore.unchanged`) |
| Leave | `POST /rora/main/verses/leave {verseId, reason?}` (member) | `200 {message, verseKey, deactivatedAt, purgeAfter, canRejoinBefore}` (30 calendar days; the persona is kept and returns on rejoin) (`lifecycle.leave.confirmed`); the owner → `403 {code:"VERSE_OWNER_CANNOT_LEAVE"}` (`lifecycle.leave.refused-owner`); again → `400 {message, code:"VERSE_ALREADY_LEFT"}` (S2-21, additive; `lifecycle.leave.already-left`) |

Restore belongs in the panel's Danger zone (O6), not only in Main. Leave stays separate from Exit (UX-ALL-LIFE-03).

#### C6-S2-RES-OPS Settling a lost answer (CP05-RECOVERY-01; S2-22, revised S2-23)

**The rule** is the same as C6-S2-RS for every write in this family. When an answer is lost (`uncertain`), the client reads first, and resends only what the read proves is safe to resend. It never blind-resends a create.

**Resource create (text, link, upload) gets an operation key, because no read can settle it.** A title isn't unique, and the item may be held, refused or still in flight.

- **Request:** `POST /verses/:id/resources` may carry `Idempotency-Key: <uuid>` (B5's header). The key is journaled with the draft before the first send.
- **Fingerprint:** the server takes the body, plus the file's name, type, size and sha256. It stores the key and a keyed digest of that fingerprint on the row (migration #5). The key is unique per Verse and creator.
- **Lookup order:** the server looks the key up **before** any storage write.
- **Answers:**

| Case | Answer | C6-S2-RS |
|---|---|---|
| The same key and the same request, already committed | `200 {ok, replayed:true, resource, permissions, links, changedScopes, outcome}`. **Nothing is uploaded or written again** (`resources.create.replayed`). The answer describes the **whole command**, as S2-23 sets out below: the requested placement's result, and for a held upload its check (`pending:true, _moderation, admission`) | confirmed / partial / pending_review |
| The same key with a different body or file | `409 {code:"idempotency_conflict"}`, nothing written (`resources.create.idempotency-conflict`). Recover the original; don't resend | refused_invalid |
| The same key, committed then removed | `409 {code:"operation_committed_unavailable", details:{committed:true, resourceId}}` (409, not B5's 410, which C6-S2-RS reads as uncertain) | refused_invalid |
| A key that isn't a UUID | **ignored**: an unkeyed create, exactly as before (`resources.create.legacy-key`). Since `6beda348`, the shared client has added `Idempotency-Key` to every multipart request, and where `crypto.randomUUID` is missing that key is `client-<time>-<hex>`. Refusing it would break uploads that work today | confirmed |
| A keyed create before migration #5 is applied | `503 {code:"reliable_operation_unavailable"}`, **before any write**. Today's client keys every multipart upload (above), so **without #5 every resource upload is refused**: #5 must precede the API | unavailable |
| Two sends of one key racing | one row. The loser's uploaded object is deleted, and it answers the replay (I-PG P11) | confirmed |

- **No key:** the request is unchanged from today (class N: unconfirmed; check the library).
- **Adoption:** set the header explicitly, with a UUID journaled with the draft. The axios interceptor keeps an explicit key, but its automatic key is per `FormData` object, so a rebuilt form gets a new key and isn't a replay.
- **The settlement read** refuses a malformed id: `400 invalid_operation_identity`.

**The settlement read:** `GET /verses/:id/resources/operations/:operationId` returns the creator's own operation:
- `{state:"committed", resource, links, changedScopes, outcome, pending?, _moderation?, admission?}` (`resources.operation.committed`; S2-23 below);
- `{state:"not_found"}` (`resources.operation.not-found`): nothing committed. Resend **the same key and the same payload**. For a file, that's only while its bytes are still held; otherwise discard with the draft kept;
- `{state:"committed_removed", resourceId}`.

**Who may read it (S2-23, SR-RESOPS-03):**
- Only someone who may create resources in this Verse **now** (owner, co-host, moderator, or a custom role with `verse.resources.manage`). That is exactly who could resend.
- A committed item is disclosed only through the ordinary read's gate (`canViewResource`; managed images excluded).
- Anyone else (a member, a creator who left or was demoted) gets the create route's own `403 {code:"FORBIDDEN"}` (`resources.operation.refused-permission`). The answer is the same whether or not the operation committed, so it is no oracle, and nothing about the item is disclosed. Settle it as `refused_permission`: stop and don't resend (a resend gets the same 403).
- Another manager reading someone else's key gets `not_found`: keys are per creator. The usual Verse access gate applies first.

**S2-23 (iMac #916 on `e0854ff5`): the whole command, exactly what changed for the client.**

| Case | Before (S2-22) | Now (S2-23) | C6-S2-RS |
|---|---|---|---|
| **SR-RESOPS-03.** A settlement read by someone who can't create resources here now | `200 committed` with the resource's title, body and ids | `403 {code:"FORBIDDEN", error}`, identical for committed and never-committed keys (`resources.operation.refused-permission`) | refused_permission |
| **SR-RESOPS-01.** Replay of a create whose requested placement failed | `200 … outcome:{state:"completed", notApplied:[]}` | `200 {…, replayed:true, links:[], changedScopes:[], outcome:{state:"partially_applied", reason:"REQUESTED_PLACEMENT_NOT_ATTACHED", message, applied:["resource_created"], notApplied:["requested_placement_attached"]}}` (`resources.create.replayed-partial`). Nothing is attached again | partial |
| Replay of a create whose placement is attached | `outcome.applied:["resource_created"]`, `changedScopes:[]` | `outcome.applied:["resource_created","requested_placement_attached"]`, `changedScopes:[{scopeType, scopeId}]` (refresh that shelf) | confirmed |
| The placement list can't be read (replay or read) | `links:[]`, completed | `links:null`. If a placement was asked: `outcome:{state:"partially_applied", reason:"PLACEMENT_STATE_UNAVAILABLE", notApplied:[], unknown:["requested_placement_attached"]}`. If none was asked: completed | partial (asked) |
| The settlement read of a committed create | `{state, resource, _moderation?}` | adds `links`, `changedScopes`, `outcome` (the same rules as the replay), and `admission` for a held upload (`resources.operation.committed-partial`) | the read is 200; settle from `operation.outcome` / `pending` |
| **SR-RESOPS-02.** The first create: the file is stored but its check can't be queued | `503 {code:"MEDIA_ADMISSION_UNAVAILABLE"}` | the same 503, plus `details:{committed:true, resourceId, held:true}` (additive; `resources.create.admission-unavailable`) | unavailable |
| Replay of that upload (the same key, body and file) | `200 replayed, completed`, no `pending` (**false**) | The server **re-queues the check from the exact stored bytes**: no second upload, nothing released. Answer `200 {…, replayed:true, pending:true, _moderation, admission:{state:"queued"}, outcome:{state:"completed", …, recovered:["media_check_queued"]}}` (`resources.create.replayed-requeued`). If re-queuing fails: `503 MEDIA_ADMISSION_UNAVAILABLE` with the same `details` | pending_review / unavailable |
| The settlement read of that upload | `committed`, no admission detail | `{state:"committed", admission:{state:"not_queued"}, outcome:{state:"partially_applied", reason:"MEDIA_CHECK_NOT_QUEUED", notApplied:["media_check_queued"]}}`, no `pending` (`resources.operation.not-queued`). Next: resend the same upload (it re-queues), or remove the item. The read itself queues nothing | the read is 200 |
| The check state can't be read (replay or read of a held upload) | treated as no check, completed | `503 {code:"MEDIA_ADMISSION_STATE_UNAVAILABLE", details:{committed:true, resourceId, held:true}}`; nothing re-queued. Read again later | unavailable |
| A held upload withdrawn by the Verse | n/a | never re-queued; `admission:{state:"withdrawn"}` | confirmed |

**`admission.state` values** (held uploads only):
- `queued`: an open check, with `pending:true` and `_moderation`;
- `decided`: the check has finished, and `_moderation` says how;
- `withdrawn`: removed by the Verse while held;
- `not_queued`: no check is recorded.

The stored placement (`client_requested_placement`) and the request digest are never returned.

**Every other write in the family settles with a read, so it needs no key:**

| Write | Settling read | Resend |
|---|---|---|
| Remove (`DELETE …/resources/:id`) | `GET …/resources/:id` (the owner): status `deleted` | Safe: a repeat answers `200 {replayed:true, resource, removal}`. The row isn't rewritten, `deleted_at` is unchanged, no event is emitted, and byte cleanup reruns only if it isn't complete (`resources.delete.replayed`) |
| Archive (`POST …/archive`) | the detail's `status:"archived"` | Safe: a repeat answers `{replayed:true, resource}` with no write |
| Restore an item (`PATCH {status:"active"}`) | the detail's `status:"active"` | Safe: the same value is written again (the outcome is the same; it isn't a replay) |
| Visual upload (`POST …/design/visuals`) | `GET …/design/visuals` `pending.<slot>` / the live URL | A resend supersedes the earlier pending image (class U, U8). That is never a duplicate, and the latest one decides |
| Visual position (`PATCH …/position`) | `GET …/design/visuals` | Idempotent (with `expectedUrl`) |
| Archive or restore a Verse | `GET /verses/archived` / the Verse | Safe: `changed:false` with nothing written (A9, `lifecycle.restore.unchanged`) |
| Leave | none needed | Safe: a resend answers `400 VERSE_ALREADY_LEFT` (settled: left), or 200 |

**Proof:** I-PG resource integrity **P11** on postgres:17 covers:
- the 503 before #5, with no write; #5 applying twice;
- the keyed create, its replay with no write, and the conflict;
- the settlement read (committed, `not_found`, and another user's `not_found`);
- the two-way race, which commits one row;
- archive and remove repeated with no write;
- `committed_removed` and the 409 on resend.

The fixtures come from the real controller (`verseB6S2ContractFixtures`). In that test, a keyed PNG sent twice uploads once, and a PNG sent twice under a non-UUID key uploads twice (unkeyed, as before).

**S2-23 proof:**
- **I-PG P12** (postgres:17; resource integrity 74/74, twice): the failed placement and the attached one on the real link table; the left creator through a real membership change; the held upload queued into the **real** admission ledger (MS01's table) from the stored bytes. The ledger's sha256 is the stored object's, not the request's; one upload; still held. A second failure is 503 again.
- **I** `verseB6S2ResourceOpsRecovery` 17/17 (real router; storage stores different bytes than the request).
- **Negative controls on `e0854ff5`:** 14 of 17 fail, and 8 of 9 P12 checks fail (with the new migration file).

#### C6-S2-DESIGN-VISUALS fixtures (S2-20)

The design-visual answers (contract: C6-S2-POS and its URL form, S2-13) were captured from the real handler on a disposable database (`verseB6S2DesignVisualUploadPgProof` UF):
- `design.visuals.upload.pending`: `202 {pending:true, slot, _moderation}`;
- `design.visuals.read.checking`, `design.visuals.read.live`, `design.visuals.read.refused`: the owner's `GET`;
- `design.visuals.refused.permission`: `403 NOT_VERSE_OWNER`;
- `design.visuals.refused.paused`: `503 media_uploads_paused`.

Media references are scrubbed to `<media reference>`. The hero and background slots answer the same shapes.

#### C6-S2-W2 Channel Hub: up to five attachments in one message (W-2; owner 24 Oct)

**API (this source):**
- Stage: `POST /verses/:id/channel-hub/attachments/stage` accepts `ordinal` **0–15**: a slot within the action, never reused. Everything else unchanged.
- Send: `POST …/channel-hub/messages/reliable` accepts **0–5** `attachments`, distinct, in the order arranged. Bindings are at positions 0–4 in that order. Replay needs the same ordered list (else `409 CHANNEL_HUB_IDEMPOTENCY_CONFLICT`). The receipt `attachments` has 0–5 items `{id, stageId, ordinal, name, mediaClass, mimeType, sizeBytes}` in message order. Refusals are unchanged (`CHANNEL_HUB_ATTACHMENT_UNAVAILABLE`, `CHANNEL_HUB_SEND_INVALID`).
- New: `503 CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE` when 2–5 attachments reach a database without the migration (nothing written).
- **No attachment, or one in slot 0, uses the unchanged 12-argument function**, so old clients and an unmigrated database behave exactly as before.
- **One attachment left in a slot above 0** (after removing or replacing a file; S2-6, iMac SR-C00-01) goes to v2, because v1 accepts only slot 0. The API reads that stage's own slot (the caller's stage only), so a replay takes the same function. Without the migration it is the same typed 503; a failed slot read is `503 CHANNEL_HUB_SEND_TEMPORARY_FAILURE` with nothing written, and is safe to retry with the same action.

**Database:** `backend-logic/scripts/sql/B6S2_2026-10-26_channel_hub_multi_attachment.sql` (sha256 `4c0c76cf5704bd20f598ea499d49d3e58fd6294773fc636bcb55f974a12fa777`, S2-6; was `7386eb32…`).
- Changes, additive and widening: the ordinal CHECKs become 0–15 / 0–4 (the old CHECKs are replaced by DROP CONSTRAINT + ADD; **no data is dropped or rewritten**); new nullable `channel_hub_send_receipts.attachment_stage_ids uuid[]`, with no backfill; the allocator and the byte-access target are patched by exact token; new `apply_channel_hub_message_send_v2`, service_role only.
- **The receipt list CHECK** (S2-6, iMac SR-C00-02) is NULL-safe. The list is NULL, or one-dimensional, 1-based, 2–5 entries, none NULL, all distinct (helper `channel_hub_stage_ids_distinct(uuid[])`), with a non-NULL legacy `attachment_stage_id` equal to its first.
- Proven on disposable Postgres, **47/47** (`stage2/evidence/s2-w2-multi-attachment-pgproof.txt`). That includes:
  - the CHECK negatives on the real table;
  - one file left in slot 1;
  - **the real admission chain**: three bindings build one open cumulative admission and supersede the two partial ones; no attachment's bytes are served while it is checking or refused; only the real release exposes all three.
  **Not applied.** Applied only at release under the owner's grant.

**Enabling:** the client keeps `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles = 1` until the owner's live receipt for this migration exists. Then it sets 5 together with the iPhone build. The admission behaviour with 2–5 bindings is now proven on the real trigger chain (above). The release smoke check stays: one three-image send on a fixture Verse.

---

## Revision log

| Revision | Date | Commit | What changed |
|---|---|---|---|
| S2-29 | 2026-10-27 | `625ad32b` (`server/verse-b6-s2`; the final server-source correction) | Revision 2 turn 40 (iMac #977). **S2-28 clarified, no new wire:** each channel-create field has one effective value, used by both the check and the insert. The snake-case key wins over its camel-case alias (`write_policy`/`writePolicy`, `read_policy`/`readPolicy`, `posting_mode`/`postingMode`); `undefined`, `null` and `""` mean "not given" and take the default (`text`, `members`, `members`, `free`). So an empty snake key with an invalid alias is `400 CHANNEL_FIELD_INVALID` for that field, before any insert. |
| S2-28 | 2026-10-27 | `7fee5a87` (`server/verse-b6-s2`; the final server-source candidate) | Revision 2 turn 36. **Channel creation checks its fields (SR-CHANNEL-KIND-01, additive refusal):** `POST /verses/:id/rooms/:roomId/channels` answers `400 {code:"CHANNEL_FIELD_INVALID", field, allowed, error}` for an unknown `kind` (`text`, `announcements`, `rules`, `media`) or `write_policy`/`read_policy`/`posting_mode` value, before any write. A declared form never sends one; C6-S2-RS classes it `refused_invalid`. PW G23 (turn 35) and the vocabulary drift check. |
| S2-27 | 2026-10-27 | turn 33 (`server/verse-b6-s2`; the increment-4 server-source) | Revision 2 turn 33 (android #948, CP03-FREEZE-07): **no wire change.**<br>• The command freeze is reconciled with android `c5ba947e` (product `7817cd69`), 9813/9813. The generator context now carries the server's own `setup_summary` (owner only, from `summarizeSetup`) in place of an undone `setup_tasks` row the server never sends. The 56 About fields, 4 legacy-intent fields and 5 destination summaries trace to the source.<br>• New `commandPanelSetupSummary.contract.mjs` (8/8): no invented count on an old API, unknown, malformed, all-done or non-owner input.<br>• S2-26 is first published in this source. |
| S2-26 | 2026-10-26 | turn 32 (`server/verse-b6-s2`; server-progress, not yet a server-source) | Revision 2 turn 32 (CP-10 and CP-09 readiness):<br>• **C6-S2-RES-PENDING:** an additive `admission:{state}` per `pendingMine` item (`queued` / `not_queued` / `decided` / `withdrawn`, the RES-OPS words; omitted when `partial`). SR-PENDINGMINE-ADMISSION-01.<br>• **Release step item 14** (`refreshActiveCommandPanelManifests.mjs`): no wire change. On an abort it now prints `{"mode","aborted"}` with its own reason on stderr, because the logger's privacy serializer keeps only the frames. Proven on a disposable database (K1–K7). |
| S2-25 | 2026-10-26 | `f42ddca0`, `900ee608` (`server/verse-b6-s2`) | Revision 2 turn 29 (increment 4 prepared; server-progress, published with the CP-05 round-contract):<br>• **C6-S2-DECL applied:** Showcase O13 controls; Hub autoFocus 2 → 0; item-14 propagation proven; fixture `cp07.manifest-capabilities`.<br>• **C6-S2-INSIGHTS** (new): per-recipe fixtures from the real serializer. Reader/Showcase `platform.posts.total` is `not_applicable`; "Likes on works"; "Channel requests waiting".<br>• **C6-S2-SETUP-SUMMARY** (new): `recipeState.setup_summary`, owner-only.<br>• Map: `stage2/server/cp0607-contract-map.md`. |
| S2-24 | 2026-10-26 | `daf34a5d` (`server/verse-b6-s2`) | Revision 2 turn 28 (android #918, CP03-FREEZE-06): **no wire change.**<br>• The freeze is reconciled with android `890ddcbc`: `embedded.resources.http.viaImportedHelper` gains `recoverResourceAddition` (the C6-S2-RES-OPS read-first recovery, explicit UUID key) and `useDurableDraft`. 9813/9813.<br>• S2-23 is first published in this source.<br>• The desk check of the client recovery against S2-23 gives findings CP05-RESOPS-CLIENT-01..04 for android (`stage2/server/cp-r2-turn28.md`). |
| S2-23 | 2026-10-26 | `7a50a15b` (`server/verse-b6-s2`) | Revision 2 turn 27 (iMac #916 on `e0854ff5`). **C6-S2-RES-OPS revised; the client delta is tabled in the contract:**<br>• SR-RESOPS-03: the settlement read requires current create authority plus the ordinary read's gate (else `403 FORBIDDEN`, no oracle).<br>• SR-RESOPS-01: replay and read rebuild the placement result (`partially_applied` / `REQUESTED_PLACEMENT_NOT_ATTACHED`; `links:null` + `unknown[]` when unreadable).<br>• SR-RESOPS-02: a held upload's check is re-queued from the stored bytes on replay; `503 MEDIA_ADMISSION_UNAVAILABLE` / `MEDIA_ADMISSION_STATE_UNAVAILABLE` with `details:{committed, resourceId, held}`; the read reports `admission:{state}`.<br>• Migration #5 amended before any application (`client_requested_placement jsonb`).<br>• 6 new fixtures; `resources.operation.committed` gains `links`, `changedScopes`, `outcome`.<br>• CP05-PHASE6-02 control fixed. |
| S2-22 | 2026-10-26 | `961b472f` (`server/verse-b6-s2`; with `9587e45a`) | Revision 2 turn 26 (android #909/#911, CP05-RECOVERY-01): **C6-S2-RES-OPS**. The resource create accepts an optional UUID `Idempotency-Key` (replay, `409 idempotency_conflict`, `409 operation_committed_unavailable`, `503 reliable_operation_unavailable` before migration #5). A non-UUID key (the shared client's automatic multipart fallback) is ignored, so today's uploads are unchanged. New settlement read `GET …/resources/operations/:operationId`. A repeated remove or archive is a replay with no write (additive). Migration #5 is written and proven (P11), not applied. Also: the command freeze reconciled with `6992502c` (CP03-FREEZE-05), and Phase 6 reads the owner-gated Danger zone (CP05-PHASE6-01) |
| S2-21 | 2026-10-26 | `471d20c6` (`server/verse-b6-s2`) | Revision 2 turn 25 (the CP-05 server-source): C6-S2-PACKS, the Verse Starter Kit is Channel Hub's (SR-PACK-GENERIC-01, O10); C6-S2-LIFE, Leave again carries `code:"VERSE_ALREADY_LEFT"` (SR-LIFE-CODE-01, additive); D links for CP-04 access decisions and Verse-target reports (panel-writes X, V). With S2-20, first published in this source |
| S2-20 | 2026-10-26 | `3c279eef` (`server/verse-b6-s2`) | Revision 2 turn 23 (CP-05 readiness; iMac #897): C6-S2-RES-LIFE (restore = PATCH status active), C6-S2-PACKS (O10: compatible packs only; library_only no longer imports another recipe's kit; `withheldIncompatible`), C6-S2-SVC-OFFER (S11/O1: add-ons only where the panel declares their section; `409 SERVICE_NOT_OFFERED`), C6-S2-LIFE (archive/restore/leave fixtures from postgres:17), C6-S2-DESIGN-VISUALS fixtures. Map: `stage2/server/cp05-contract-map.md` |
| S2-19 | 2026-10-26 | `478c6674` (`server/verse-b6-s2`) | Revision 2 turn 21 (SR-ROLES-CAS-01; published in the CP-04 server-source of turn 22, android adopts it in the CP-04 round): C6-S2-GOV-ROLES gains `rolesRevision` and the optional `expectedRolesRevision` (409 `REVISION_CONFLICT`, nothing written; additive). Migration #2 amended before any application (`p_expected_roles`, checked under the row lock; re-hashed). Fixture `roles.refused.revision-conflict`; `roles.removed.confirmed` gains `rolesRevision` |
| S2-18 | 2026-10-26 | `b7a7c941` (`server/verse-b6-s2`) | Revision 2 turn 20 (android #881, CP03-FREEZE-04): **no wire change.** The command freeze is reconciled with the CP-04 family round (207 commands; 9813/9813 on `aa9a7b8a`), and its scanner reads the members task pages (review step, inline errors, imported requests). Desk check of the CP-04 adapters against S2-9/11/14/16/17: all pass; findings CP04-ROLES-COPY-01 (android, P3) and SR-ROLES-CAS-01 (server, P3, later). Report `stage2/server/cp-r2-turn20.md` |
| S2-17 | 2026-10-26 | `c51ab57f` (`server/verse-b6-s2`) | Revision 2 turn 19 (android #875, CP04-DECL-01): C6-S2-CP04-DECL (Reader/Showcase invites, Showcase moderation and member report entry; propagation per owner item 14; client rules). Fixture `cp04.manifest-capabilities.json`. The C6-S2-DECL prepared patch keeps only CP-07 |
| S2-16 | 2026-10-26 | `55927c6a` (`server/verse-b6-s2`) | Revision 2 turn 17 (android #864): `MODERATION_DECISION_UNAVAILABLE` on the pre-#4 decision refusal (SR-S214-01) with fixture `reports.refused.decision-unavailable`; who decided, for non-final statuses and for the reader's own decision |
| S2-15 | 2026-10-26 | `80ce6ce4` (`server/verse-b6-s2`) | Docs only (round-contract on android `33f64105`): C6-S2-GOV-REPORTS, who decided (`resolved_by` only, "someone else" or "the owner") and decision answers' `target_summary: null` = not included. No code or fixture change |
| S2-14 | 2026-10-26 | `6110956a` (`server/verse-b6-s2`) | Revision 2 turn 15 (iMac #851): C6-S2-GOV-REPORTS, a decision and its history in one transaction (migration #4, `decide_verse_moderation_report_v1`); the compensation removed; `503 available:false` until #4 is applied. C6-S2-GOV-ACCESS, the exact grant read fails (503) on a missing table or schema-cache miss; `recipeState.channel_grants_available` (new, owner) |
| S2-13 | 2026-10-26 | `74f50e47` (`server/verse-b6-s2`) | Revision 2 turn 14: C6-S2-POS's URL form. `GET …/design/visuals` projects the live image URLs to the approved media path (it answered the storage origin); `expectedUrl` compared canonically; the 409's `currentUrl` projected. Found by the design-02 upload/admission proof |
| S2-12 | 2026-10-26 | `e02f653f` (`server/verse-b6-s2`) | Revision 2 turn 13: C6-S2-DECL, the prepared CP-07 declaration patch (O13 Showcase controls, Showcase moderation, LG-C-recipe-05 `autoFocus`), checked 11/11, not applied |
| S2-11 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 12 (iMac #832 SR-EE2-01..04): C6-S2-GOV-REPORTS (deciding needs review and resolve; compare-and-set decisions; replay only of the same person's identical decision, otherwise 409 REVISION_CONFLICT with the report; replay apart from the target effect; no rewrite of a withdrawn held resource); C6-S2-GOV-ACCESS (the exact grant read, `channel_grants_complete`). 4 fixtures |
| S2-10 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 10: C6-S2-GOV-ROLES. The analytics summaries are gated on `verse.analytics.view` (CP04-AUTH-ANALYTICS-01, coordinator decision under O15), with a before/after matrix: no built-in role changes. Fixture `analytics.refused.permission` |
| S2-9 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 8 (android #812 R1–R4, iMac #813 SR-CE9-01, directive #127):
- C6-S2-GOV-REPORTS: deciding needs `verse.moderation.resolve`; typed 403s; `reason` on every refusal; the same decision is `replayed`; the per-recipe target matrix; the Showcase declaration delta (specified, not applied).
- C6-S2-GOV-INVITES (new): `id`/`token_tail` on create; creation is not delivery; no token in logs (SR-CE9-01).
- C6-S2-GOV-HISTORY (new): `subaccount_id` filter, `complete`, `503 AUDIT_READ_FAILED`.
- C6-S2-GOV-ACCESS: the decline replay; withdrawal retry semantics.
- C6-S2-GOV-ROLES: truthful labels and `recipeApplicable`; the migration #2 wording corrected; CP04-AUTH-ANALYTICS-01 named.
- 27 new fixtures and one changed (`roles.removed.confirmed`). |
| S2-8 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 7 (iMac #805): C6-S2-GOV-ROLES. Without migration #2, holder-clearing removals are refused before any write (`503 ROLE_REMOVAL_UNAVAILABLE`); the unsafe fallback clear is removed; release order: #2 before the API. Fixture `roles.removal-unavailable` |
| S2-7 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 6:
- C6-S2-WORK-HELD (new);
- C6-S2-GOV-ASSIGN: custom roles in resource packs, and the correction that Resource Core writes refused custom roles until now;
- the account deletion manifest classifies `verse_engagement_settings.updated_by` (S2-DEL-02) |
| S2-6 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 5, the iMac's SR-C00-01..04:
- C6-S2-W2: one attachment in a slot above 0 goes to v2; the receipt CHECK is NULL-safe; migration #1 hash refreshed; the admission chain proven 47/47.
- C6-S2-HEALTH: `monitoring.reason` and `lastCheckInBefore`; the last check-in is no longer limited to the window.
- C6-S2-RES-PENDING: `pendingMineState`, and `pendingMine: null` when unavailable.
- New fixtures `health.summary.outage`, `resources.list.pending-unavailable`; additive `reason`/`lastCheckInBefore` in the two health fixtures. |
| S2-5 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 4, the iMac's SR-D55-01..04: C6-S2-GOV-ROLES enforced in one transaction (migration #2, written and proven, not applied) with a complete API-side fallback; complete `holderCount`; C6-S2-GOV-ASSIGN `409 role_removed` and the full `reason` list; C6-S2-GOV-RANK kick of a departed member → `member_not_active`; C6-S2-ACT actorless and `resource.resource_created` are `system`; fixture `members.refused.not-active` |
| S2-4 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 3: C6-S2-RES-PENDING, -PAGING, -SCOPES; C6-S2-METRIC-NA, -PUBLISH, -HEALTH, -ABOUT; C6-S2-W2 (migration written and proven, not applied); bundle parts 3, 4 and 6 published |
| S2-3 | 2026-10-26 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 2: bundle part 2 governance (C6-S2-GOV-ASSIGN, -RANK, -RESTRICTION, -ROLES, -REPORTS, -ACCESS), C6-S2-ACT, C6-S2-DRIFT, C6-S2-SETUP-SCOPE; fixtures for each (governance, reports, Showcase wall image) |
| S2-2 | 2026-10-25 | this revision's commit (`server/verse-b6-s2`) | Revision 2 turn 1: bundle `cp-v1` (C6-S2-RS result states; C6-S2-RES-MANAGED, -NARROW, -RESERVED; C6-S2-CHA) with real-code fixtures in `shared/contracts/verseCommandPanel/v1/`; set 1 (S2-1) pushed |
| S2-1 | 2026-10-22 | this revision's commit (`server/verse-b6-s2`) | Stage 2 set 1: C6-S2-POS (L13 closed: position-only visual save), C6-S2-RNOTES (Reader notes screened), C6-S2-RFAV (live favourites projection); Command Panel settings audit for Reader and the shared panel |
| 1 | 2026-10-20 | `6837a695` | registry and creation (all three recipes), identity projection, Reader Command Panel map, L1–L13 re-trace, Showcase/Channel Hub first pass, split saves, create/edit recovery with the live catalog read, Main consumer pointers, authorization, schema position |
| 2 | 2026-10-21 | backend `3f048715`, docs `9ef733b7` | server repairs L1/L2/L3/L8/L11, SC-1, SC-2 (new), F1/F3/F4 (F4 new), C6-OP.1 (a) implemented with its client contract; new C6-SETUP; C6-MAIN traced both ways; C6-AUTH.Q1 resolved to an owner question; keyed native create RPC recorded |
| 3 | 2026-10-21 | backend `2609c1c9` + `db2626d1` (pin 409); docs `c0e456cd` | full C6-CMD.SC and C6-CMD.CH maps; C6-CMD.SH shared sections; SH-1 (mute ignored in Reader/Showcase discussions) fixed; R1 report-queue projection (no reporter id) and R2 report dedupe; CH-1, CH-2, CH-4, SC-3 client contracts; C6-DS (Design Studio check incl. 3 disposable-Postgres proofs); C6-OPS operation map; C6-LIM named limitations (CH-L1 with a NEW SYSTEM proposal); F2 answered (client-only) |
| 4 | 2026-10-21 | backend `394d0d87`; this revision's docs commit | C6-FRAME-01 (android's Reader frame exit reviewed, frozen `EXIT_VERSE` reconciled); C6-ID.F2 contract: cold-entry `identity` on `/verses/resolve/:slug` |
| 5 | 2026-10-21 | docs `48d078d8` | C6-NATIVE-01 assembly gate from the ios-review of `31456da5` (native `1a00eb44` passes; release only with every /verse input surface proven on iPhone) |
| 21 | 2026-10-22 | this revision's commit | C6-DEL-TRACKA: Q11 siblings classified (`created_by_user_id` anonymise, `granted_owner_user_id` purge), proof 7/7; the FINAL backend contract set before assembly |
| 20 | 2026-10-21 | `8a35c216` | E-CREATE-RECOVERY-01: `operations: { keyedCreateReplay: true }` on the Reader and Showcase runtimes as the trusted keyed-create signal; C6-OP.1 resend rule (fresh read, exactly `true`, else read-only recovery) |
| 19 | 2026-10-21 | `432aa608` | E-PUBLIC-SHARE-01: `share: { wallUrl }` on the public Showcase wall (C6-AUTH.Q1); command freeze reconciliation 8 (`showcase:view-setup` embedded Setup; `EXIT_VERSE` ShowcaseFrame sender) |
| 18 | 2026-10-21 | `01fc78ab` | D-RECOVERY-01: `GET /verses/:id/moderation/reports/:reportId` (by-id status read) and the queue's failed read as `503 REPORTS_READ_FAILED`; C6-OPS report-resolve recovery; freeze reconciliation 7 (`owner:access-requests` → embedded access page) |
| 17 | 2026-10-21 | `2b0b72a7` | S-GRANT-NAME: owner-only `member: {subaccountId, displayName} \| null` on `recipeState.channel_grants` and the owner's `access_requests` (Verse persona only) |
| 16 | 2026-10-21 | `9cbeab7f` | Android B6-D-FREEZE-01: C6-CH-GRANT client implementation reviewed (S-GRANT-NAME opened); CH-4 accent-only Channel Hub legacy design; command freeze reconciliation 5 (11 comparisons) |
| 15 | 2026-10-21 | `b1ad95e7` | Android B6-C-FREEZE-02: L10 implemented by android `ac59d5dc` (accent-only legacy Reader design editor) and reviewed; command freeze reconciliation 4 (`reader:design` payload shape; `designCustomize` imports `useEffect`) |
| 14 | 2026-10-21 | `ad661a16` | Android B6-C-FREEZE-01: C6-CMD.R add-reference note (in-panel Resources/create, android `106f865e`); command freeze reconciliation 3 (nine Reader entries) |
| 13 | 2026-10-21 | `889bf5c2` | iMac #652 SR6-09 (docs only): C6-MAIN-UPLOAD limits the refusal to the refused file; Main DM and Look Into inline sends split (receipt fields only on Main DM); group update saves its name/description before the avatar refusal; profile multi-slot pending admissions; group create's 201 kept |
| 12 | 2026-10-21 | `c9963f51` | Owner Q10: C6-MAIN-UPLOAD (the stage types the byte inspector's refusal; approved Main change "owner Q10 21 Oct"; every staged surface mapped). Owner Q11: Track A `audience_token_verse_grants.granted_by_user_id` anonymised in the deletion manifest (separate SENSITIVE release item) |
| 11 | 2026-10-21 | `3ea20bb2` | iMac #632: SR6-08 calendar validation of history cursors (C6-CH-HIST); nothing else changed |
| 10 | 2026-10-21 | `d36df7d9` | iMac #624: SR6-06 (real byte-inspector refusals typed, `typedUploadRefusal`); SR6-07 (grant actor columns renamed `granted_by_user_id`/`revoked_by_user_id`, nullable, anonymised; census extended; rollback drops the table; new migration sha256); SR6-08 (cursor UUID and strict timestamp validation, microseconds kept) |
| 9 | 2026-10-21 | `57f162fc` | iMac #606: SR6-06 (typed permanent upload outcomes in C6-OP.1/C6-OPS, committed-winner reconciliation); wording: UUIDs can break ties, timestamp ties aren't confined to one transaction; disposable-PostgreSQL proofs labelled I, not P2 |
| 8 | 2026-10-21 | same commit as 9 (set 8 recovered from the interrupted turn) | Owner Q4–Q6 and the approved repairs. C6-AUTH.Q1 decided B and implemented (anonymous artist; canonical /s share links). Q5: the Verse mute on Main's comment path (C6-MAIN; approved Main UI change "owner Q5 21 Oct"). Q6: new C6-CH-GRANT (NEW SYSTEM, migration written and proven, not applied; CH-L1 closed). SC-4 (Showcase setup existence, C6-SETUP). SC-OP (Showcase create on the B5 receipt, C6-OP.1/OPS; C6-LIM). CH-HIST-1 keyset (C6-CH-HIST). C6-SCHEMA |
| 7 | 2026-10-21 | `a52c6cbf` | Command freeze reconciled to android `3f124096` (reader:feature-work added; reader:view-setup → embedded Setup section; embedded.setup's observed-completion helper), each reviewed against L1/C6-SETUP; C6-SETUP Reader observed-only note; new C6-CH-HIST (I6-CH-06) with named limitation CH-HIST-1 |
| 6 | 2026-10-21 | `f74dc0b6` | iMac review #593 (SR6-01..05) addressed. C6-OP.1 rewritten on the B5 receipt boundary (atomic; typed outcomes; client contract). C6-OPS: Reader create, Verse report and Showcase create classes corrected. C6-SETUP: `done: null`. C6-LIM: "none in practice" removed; R2-overlap and SC-OP named. C6-SCHEMA: the report-uniqueness migration (written, proven, not applied) |
