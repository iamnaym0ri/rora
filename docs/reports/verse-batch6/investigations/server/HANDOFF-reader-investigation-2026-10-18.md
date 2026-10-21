# Reader investigation — handoff to the next agent

From: Claude (server WSL host), stopped mid-investigation at the owner's request on 2026-10-18.
To: Codex, taking over the Reader contract and integration investigation.
Status: investigation about 60% done. **No coordinator report has been written yet.** Nothing was committed, pushed, deployed or installed.

---

## 1. The assignment (unchanged)

The owner's brief, in short:
- Locate and extract the received kit.
- Read its README, 01, 02 and 03 files, the local instructions and `verse-lane-notice.md`.
- Map these for Reader: layouts and configuration, permissions, native identity, fonts and media, work, discussion and resources, and the Command Panel controls.
- For each control, record its purpose, which roles and recipes it applies to, whether it can change, its read and write paths, and how it saves.
- Keep presentation defects separate from functional miswiring. Log the logic problems for the later Command Panel logic phase.
- Say what the existing contracts already support and which dependencies are genuinely missing.
- Ownership: the iMac leads design, and Android owns the shared-client implementation. Preserve B5's work.
- Forbidden: production SQL, deployment, environment changes, phone operations and competing frontend edits.
- **Deliverable:** one exact-source coordinator report covering contracts, findings, B5 overlaps and implementation dependencies.

## 2. What was done, and what changed on disk

| Item | State |
|---|---|
| Kit ZIP | Only one copy exists: `/mnt/c/Users/roras/Downloads/rora-verse-claude-design-kit-2026-10-18.zip` (Windows profile `roras`), sha256 `8fd6406ba30f543254dbe308e0a111b04ed31dd9aefcb3eb301358ee5887e9fb`, 1,519,896 bytes. |
| Kit extraction | `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/` holds `received.zip` (copy) and `extracted/rora-verse-claude-design-kit/`. All 123 entries in `SHA256SUMS.txt` verified with 0 mismatches. No vendor scripts were run. |
| Investigation checkout | `/home/iamnaym0ri/projects/rora-verse-reader-investigation/`: a local clone of `~/projects/rora-main-b4` (hardlinked objects), with origin re-pointed to `git@github.com:iamnaym0ri/rora.git` and fetched. It uses a **non-cone sparse checkout** (code only; media, zips and most of the native projects are excluded; patterns are in `.git/info/sparse-checkout`). It is on local branch `verse/reader-investigation` at `ce477fc694f2805db541b2a8eec67dae869cd584`. No commits. **Not pushed** (B5 agents report any `verse/*` branch they see on origin, so push only deliberately). |
| B5 worktree `~/projects/rora-main-b4` | Read-only git commands only (branch, status, refs). It is now on `server/main-batch5` `c27eca4c`. Nothing was edited. Do not use it. |
| Network | `git fetch` / `ls-remote` from GitHub (read). One `GET https://api.rorasocial.com/health` returned `deployedSha 4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35` (R2 is still live). |
| Not done | No SQL, sessions, deploys, environment changes, phone work, relay posts or report. |

`verse-lane-notice.md` **is not on this host.** The B5 launch doc places it at `C:\Users\Joshua\rora-coordinator\b5\verse-lane-notice.md` on the laptop (`~/rora-relay-b5-context/docs/batch5/launch.md`, Step 5). Its embedded equivalent was read: `~/rora-relay-b5-context/docs/batch5/coexistence.md`, which defines the territory: the Verse lane owns `src/blocks/features/**`, `src/commands/**`, `src/designStudio/**`, `backend-logic/verseArch/**` and `pages/ShowcasePublicPage.jsx`; B5 owns `src/main/**`, `src/components/**` and the backend outside verseArch. **Still to do:** get the actual notice from the owner (or the laptop) and reconcile it.

Local instructions: the repo root `AGENTS.md`. It requires reports under `docs/reports/`, says environment changes and deploys belong to the operator, and asks for every completion message to end with the report's absolute path. There is no `CLAUDE.md`.

## 3. Exact source identities

| Name | Full SHA | Notes |
|---|---|---|
| R3 (B4 delivered build) | `410590b876cda4a004462c2a02d66b242d098b1c` | packet baseline |
| B5 branch base | `ce477fc694f2805db541b2a8eec67dae869cd584` | tip of `server/main-batch4-r`; **the investigation base** |
| Production (R2) | `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35` | confirmed via /health; an ancestor of R3 |
| origin `main` | `b4642c052118e47f296f9373b494e0deb673d1ae` | 2026-10-08 C7 merge; ancestor of R3 |
| `android/main-batch5` | `9bede78cb3121aa77d67715f95008fdb9e0b1bc2` | 16 commits on ce477fc6 |
| `ios/main-batch5` | `ec19d603937fae926b34d98ffd03e721540610bd` | 10 commits on ce477fc6 |
| `server/main-batch5` | `c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0` | 18 commits on ce477fc6 |
| Packet commits (all resolved) | 740ae3e995b7b5ce74e472457de1b2caa547f653, 4caa4523cee29c410809fd03655908d0b3d43e5a, 954aa8c385b1e0e405f2e3bd63a1a55fb3da6ce9, 795734ee6c9afeff18cdf2a17d5d047f02f23996 | |

No `verse/*` branches existed on origin when checked.

## 4. B5 overlaps (verified by diffing ce477fc6 against each B5 tip)

**Android `9bede78c`** touches Verse-relevant files:
- `src/blocks/features/reader/ReaderView.jsx`: `ReaderDiscussionEntry` gains `timestamp` and `editedSuffix` props (from 740ae3e9). Preserve them.
- `src/blocks/features/showcase/ShowcaseDiscussion.jsx`: the matching props.
- **`src/components/discussion/*`**: `useCommentController.js` (+123/−? lines), plus new files `CommentDelivery.jsx`, `CommentTime.jsx`, `commentTime.js`, `readCommentWindow.js`, `useBackgroundRefresh.js`, `useCommentScrollAnchor.js`, `failureReport.js`, `reportCommentFailure.js`, and changes to `discussion.css` and `ReplyGroup.jsx`. **This is Reader's discussion engine.** `ReaderView` renders `components/discussion/NativeWorkDiscussion.jsx`, which uses `useCommentController` with `main/feed/commentModel.js#commentResource`, whose endpoint is `/verses/:id/reader/works/:workId/discussion`. It is B5 territory, so the Verse lane should restyle only through Reader's `rd-*` classes and the `renderComment` prop, never by editing the controller.
- Main side: `main/feed/MainCommentsSheet.jsx` (imports ReaderView), `useVersePresentation.js`, `JoinedPostChrome.jsx`, `NativeVerseTitle.jsx`, `useFeedMediaZoom.js`, `pinchGeometry.js`, `shareDelivery.js`, `main/components/renderers/RendererFamilies.jsx`, and `src/verse-generate.css`.

**iOS `ec19d603`:** no changes under the Verse paths checked (blocks, commands, designStudio, verseArch, components/discussion, verses, main/feed, the renderers, verse*.css, Verse.jsx, verseNav.jsx, verseContext.js).

**Server `c27eca4c`** changes these Verse-lane files:
- `verseArch/shared/firstGenerationAdmission.js`
- `verseArch/shared/legacyVerseCatalog.js`
- `verseArch/verseModel.js`
- **`verseArch/verseService.js`**: the `discoverVerses` Library section list and ETag (commit 4ac457d0). **This file is not in the owner's packet list.** Report it as a new overlap. It is not Reader logic.

Main reuses Reader in two places: `MainCommentsSheet.jsx` imports ReaderView, and `main/messages/lib/lookIntoWorkPreview.js` imports `readerWork.js`.

## 5. Reader source map (at ce477fc6; paths are under `rora-frontend/src` unless noted)

### Layouts: there are THREE, not two
The brief says Reader has "two current layouts". The code registers three, and the Creator offers all three:

| Layout | ID | Root component | Canonical |
|---|---|---|---|
| Ink Archive | `reader.layout.ink_archive.v1` | `blocks/features/reader/roots/ReaderInkArchiveRoot.jsx` | yes |
| Reading Room | `reader.layout.reading_room.v1` | `ReaderReadingRoomRoot.jsx` | no |
| Broadsheet | `reader.layout.broadsheet.v1` | `ReaderBroadsheetRoot.jsx` | no |

- **Catalog:** `reader/presentation/readerLayoutCatalog.js`. **Registry:** `readerLayoutRegistry.js` (fails closed). **Unknown value:** `ReaderLayoutUnavailable.jsx`.
- **Server authority:** `backend-logic/verseArch/reader/layoutSelection.js`. It is stored in `verse_recipe_instances.runtime_flags.reader.layoutId` (no migration involved), projected as `recipeState.layoutKey`, and has its own contract test (`backend-logic/tests/readerLayoutSelectionContract.mjs`).
- **Choice:** made only at creation, in `pages/VerseCreatorFlow.jsx` (`ReaderLayoutSelector`, `recipeLayout`). There is no control to change it after creation. An absent value means Ink Archive; an unknown value shows the unavailable surface.
- **Still to do:** find out which layouts live Verses actually use. That needs an owner-approved read, because SQL is not allowed. My guess is that the owner's "two" refers to the layouts actually in use, but this is unverified.
- **Bands:** `reader/presentation/readerLayoutBands.js` sizes by the root element's own width. Reading Room bands: ≥1360, 1180, 980, 700, 380, 0; the phone dock appears below 700. Broadsheet bands: ≥1400, 1200, 1000, 700, 360, 0. The Ink Archive phone layout is "stacked archive with a scrolling section rail".
- **Styles:** CSS is loaded once in `blocks/features/readerArchiveBlock.jsx`: `verse-reader.css` (1894 lines), `verse-reader-ink-archive.css`, `verse-reader-reading-room.css` and `verse-reader-broadsheet.css`.

### Runtime chain
1. `blocks/blockPayload.js` maps `readerArchive` to `ReaderArchiveBlock` (`blocks/features/readerArchiveBlock.jsx`). The legacy `verseReader` modal maps to `verseReaderBlock.jsx`.
2. `useReaderRuntime.js` (1373 lines) is the single runtime: transport, cache, drafts, polling, presence and actions.
3. The host derives presentation and then mounts exactly one root.
4. The compiler emits only `readerArchive` for the Reader route (`backend-logic/verseArch/templateCompiler/compiler.cjs`, around line 1045). `ownerSetup` is not mounted, so owner setup lives inside the surface.

Supporting pieces:
- **Sections:** `archive`, `saved`, `references`, `curator`, `archived` (`readerRuntimeModel.js`). `about` is a legacy alias for `curator`.
- **Navigation state:** Reader owns its URL and history (`applyUrl`, pushState/replaceState, and a `popstate` listener in `useReaderRuntime.js`).
- **Overlays:** all go through `reader/ReaderDialog.jsx`, rendered in place rather than portalled. `reader/parts/ReaderOverlays.jsx` holds the identity editor, curator editor, profile, note and confirmations.
- **Reading surface:** `reader/ReaderView.jsx` covers the work view, its toolbar, Ink/Paper, Focus mode, paged multi-column body, attached references and discussion.
- **Composer:** `reader/ReaderComposer.jsx`. **References:** `reader/ReaderReferenceShelf.jsx`. **Shared parts:** `reader/parts/ReaderParts.jsx` (setup panel, topic index and others).

### Server contract (`backend-logic/verseArch/recipes/readerRoutes.js` → `readerRuntimeService.js`)
- **Authority (`resolveReaderRuntimeAuthority`, service around line 285):**
  - The Verse must be non-predefined, carry a Reader manifest, and have an active `reader` / `editorial_journal` recipe instance.
  - The viewer needs an **active membership** and a live subaccount, or the server answers 404. Non-members cannot read the Reader runtime at all.
  - **Only the owner** can manage works, archive identity, the curator profile, notes and favourites. Members get `canEditOwnProfile`.
  - Capabilities are projected in `getReaderRuntimeProjection` (around line 776).
- **Reads:**
  - `GET /verses/:id/reader/runtime`
  - `GET .../reader/works` (`lifecycle`, `limit`, `cursor`)
  - `GET .../works/:workId`
  - `GET .../reader/saved`
  - `GET .../works/:workId/discussion` and `.../discussion/:commentId/replies`
  - `GET .../reader/profiles/:subaccountId`
- **Writes:**

  | Endpoint | Body / notes |
  |---|---|
  | `PATCH .../works/:workId` | edit: `{expectedUpdatedAt, idempotencyKey, changes:{body, visibility, reader}}` |
  | `POST .../works/:workId/feature` · `/archive` · `/restore` | `{expectedUpdatedAt, idempotencyKey, ...}` |
  | `DELETE .../works/:workId` | body must be exactly `{expectedUpdatedAt}` |
  | `PUT .../works/:workId/save` | `{saved}` |
  | `POST .../works/:workId/presence` | presence heartbeat |
  | `POST/PATCH/DELETE .../discussion[...]` | discussion writes |
  | `PATCH .../reader/profiles/me` | member's own profile |
  | `POST .../reader/profile/media` · `DELETE .../profile/media/:resourceId` | staged avatar; the server refuses to discard a bound image (409, `verseArch/resources/verseResourceService.js` around line 1168) |
  | `PUT .../reader/notes` | body must be exactly `{notes}` |
  | `PUT .../reader/curator/favourites` | body must be exactly `{workIds}` |
  | `PATCH .../reader/curator/me` | owner only |

- **New work:** created through `POST /verses/aesthetic/posts/create` (multipart `meta` with `reader:{kind:"work",…, discussionEnabled}`), not through a Reader route.
- **Archive identity:**
  - Write: `submitOwnerConfigMutation` with ops `reader:{displayName}` and `tagline`, or legacy `PATCH /verses/:id/admin/config`.
  - Read back: `props.ui.archiveDisplayName` and `subtitle` from the compiler, where `subtitle = tagline || description`.
- **Design:** applied design is `recipeState.presentation.surfaces`, via `readerPresentationTokens.js`, the frozen Design Studio contract (8 surfaces, 12 coordinates).
- **Recipe theme tokens:** in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`, whose `editorial_journal` entry starts at line 2186. Fonts: display Cormorant Garamond, body Spectral, mono JetBrains Mono.
- **Not yet traced:** native Verse identity fonts (`src/verses/**`, and B5's `NativeVerseTitle` / `useVersePresentation`), plus the cover, banner and avatar sources beyond the Reader avatar path.

## 6. Command Panel (shared) as it applies to Reader

**Commands** come from `commands/providers/readerCommands.js`. Archive actions go through `READER_RUNTIME_ACTION`, which `verseNav.jsx` dispatches (around line 3956) to `registerRecipeRuntimeActions` in `useReaderRuntime.js` (around line 1307). If the Reader isn't mounted, the result is `unavailable`.

| Command id | Label | Role / capability | Path | Save model |
|---|---|---|---|---|
| reader:new-work | Publish a new work | owner · content.publish | opens the composer; create = aesthetic posts create (**no idempotency key**); edit = PATCH with key | explicit; draft recovery store per account |
| reader:open-references | Open the Reference Shelf | all | navigation only | – |
| reader:add-reference | Add a reference | mod · resources.manage | opens the panel's `resources` section in create mode (Resource Core) | Resource Core |
| reader:open-curator | Open the Curator page | all | navigation only | – |
| reader:edit-profile | Edit archive identity | owner · settings.manage | config mutation + `PUT notes`, **in parallel (Promise.all)** | explicit |
| reader:edit-curator | Edit curator profile | owner · settings.manage | `PATCH curator/me` + `PUT favourites` **in parallel**; avatar staged first | explicit |
| reader:view-setup | Open setup checklist | owner | local state only | – |
| reader:share-archive | Share this archive | all | `navigator.share` / clipboard | sets local `shareCompleted` |
| reader:design | Customize design | owner · settings.manage | `OPEN_DESIGN_CUSTOMIZE_SHEET`; offered only while the legacy design is not retired (an unbound archive) | legacy sheet |
| reader:stats | Open archive analytics | mod · analytics.view | `OPEN_COMMAND_PANEL` → analytics | read |
| reader:report-archive | Report this archive | all | reporting surface in the moderation section | report |

**Controls that exist only inside the surface (not in the panel):**
- feature toggle, archive, restore, delete, save, member profile and presence (writes from §5);
- Ink/Paper and Focus, which are local only;
- the layout, which is chosen at creation and can't be changed.

**Manifest:** Reader's `commandPanelCapabilities` sit in the `editorial_journal` entry of `diversityCatalog.cjs`. They declare:
- `operationalControls`: publishing → new-work; identity → edit-profile and edit-curator; reporting → moderation section;
- `healthSignals`;
- `memberAccount` unavailable and `memberMessaging` deferred;
- `support` not applicable.

The shared section vocabulary is in `templateCompiler/commandPanelContract.cjs` and `src/commands/commandPanelContract.js`. **Member tier:** You & this Verse, Your resources, People. **Visitor tier:** About.

**Phone shell:**
- `blocks/features/commandPanelBlock.jsx` (1147 lines) renders the header (search, Exit Verse, close), a section nav and the content area.
- Its CSS lives in **`verse-channel-hub.css`**, which `Verse.jsx` imports for every recipe. Phone rules start around line 5803: the section nav turns into a horizontal scroll strip.
- On phone the host is an overlay plate inset 6px, sized to 100dvh minus the safe areas (`verse.css` around lines 18361–18380). It is a modal overlay, not a page.

## 7. Findings so far (not yet reproduced on a device)

### Logic ledger (for the Command Panel logic phase)
- **L1.** None of Reader's six setup-task intents has a handler or command: `OPEN_READER_ARCHIVE_SETTINGS`, `OPEN_READER_TOPICS`, `OPEN_READER_WORK_COMPOSER`, `OPEN_RESOURCE_CREATE`, `OPEN_READER_FEATURE_PICKER`, `OPEN_SHARE_SHEET`. Grep found zero frontend matches. The tasks carry no `commandId`, so the panel's Setup section shows no "Open" button for any Reader step (`commandPanelOperationalSections.jsx`, `commandForSetupTask`).
- **L2.** The two setup checklists disagree on what is done.
  - The panel reads `recipeState.setup_tasks` (click records) plus `setup_progress`. For Reader, `setup_progress` only ever holds Channel Hub keys (`backend-logic/verseArch/verseService.js` around line 21113, `deriveChannelHubSetupProgress`).
  - Reader never emits `COMPLETE_SETUP_TASK`, although the route exists: `POST /verses/:id/setupTasks/:key/done`, handled in `verseNav.jsx` around line 3851.
  - Inside the surface, completion comes from the client-side `deriveReaderSetupState` (`readerRuntimeModel.js`).
  - The server's `deriveReaderSetup` (`readerRuntimeService.js` line 262) appears to have no non-test caller. Verify this.
- **L3.** "Share Reader" completion and the setup "Dismiss" are component state only (`useReaderRuntime.js` lines 135–136), so they reset on reload. The checklist can never be durably finished.
- **L4.** `saveIdentity` runs the config write and the notes PUT through `Promise.all`. If one succeeds and the other fails, the UI reports a total failure and doesn't record the half that was saved.
- **L5.** `saveCuratorProfile` has the same partial-success pattern. Cancelling after a partial success tries to discard the staged avatar. The server refuses to discard a bound image, but if `commitReaderAvatarChange` failed to finalize (it only logs), the image could still be staged and get deleted. This is a hypothesis.
- **L6.** Creating a new work sends no idempotency key (edits do), so a retry after an uncertain outcome could create a duplicate. Verify the server's dedup in the aesthetic posts create path.
- **L7.** `discussionEnabled` is sent only on create; the edit `changes` omit it. It is unverified whether discussion can be turned on or off after publishing.
- **L8.** Clearing the archive description may make it fall back to the Verse description, because the compiler uses `tagline || description`. This would also affect the done-state of "add-archive-description". Hypothesis.
- **L9.** `reader:view-setup` reports success with no visible effect when every step is done or on first run.
- **L10.** On unbound archives, the legacy design sheet may offer 7 controls that do nothing. A code comment says so (`readerCommands.js` line 153). Still to confirm: whether `blocks/features/actionSheetBlock.jsx` around line 1089 filters them.
- **L11.** "Choose topics" just opens the composer. There is no archive-level topic control; topic presets are fixed by the variant at creation.

### Presentation (phone)
- **P1.** The Command Panel is a full-screen modal plate, not a page with sub-pages. Its header is crowded. The Command Panel host override removes the `--mobile-keyboard-inset` padding, and the plate's height is fixed to 100dvh. Android never resizes the app for the keyboard (`capacitor.config.ts`: `SystemBars insetsHandling: 'disable'`; MainActivity keeps the keyboard over the app). Form fields low in the panel may therefore sit under the keyboard; this needs a device check. The panel's keyboard and overflow rules are scoped to `four_region_chat`, which is Channel Hub only.
- **P2.** Reader's CSS never reads `--mobile-keyboard-inset`. At ≤680px the Reader dialogs become bottom sheets pinned to the bottom edge (`verse-reader.css` around lines 1870–1893), so the identity and curator editors may be covered by the keyboard on Android. The sheet also shows a drag handle that doesn't drag.
- **P3.** The work toolbar can hold about 9 controls in one bar (Back, Archived, Ink/Paper, Focus, Save, Share, Edit, Archive/Restore, Delete; `ReaderView.jsx`). It wraps at ≤900px, so the owner sees several rows of chrome above the title.
- **P4.** The work body is a horizontal, paged, multi-column box of fixed height on phone (`clamp(400px, 62vh, 620px)`, `verse-reader.css` around line 1576) inside a vertically scrolling page. That nests two scroll directions, and the page turner sits in the byline row, away from the text.
- **P5.** The fixed Command button overlaps content. Narrow bands work around it with 56–64px of right padding (`verse-reader-reading-room.css` lines 350–352, `verse-reader-broadsheet.css` lines 440–442).
- **P6.** `useReaderLayoutBand` starts at band B1 (desktop) and keeps the last band when it measures a width of 0, so a Verse mounted while hidden could show the desktop layout. Hypothesis.

### Missing dependencies (so far)
None confirmed as needing a migration or a new endpoint.
- Durable setup progress could reuse the existing `setupTasks/:key/done` route, or the unused server `deriveReaderSetup`.
- Create idempotency needs a server check.

## 8. Remaining work, in order
1. Get the real `verse-lane-notice.md` and reconcile it with `coexistence.md`.
2. Finish the Command Panel inventory: the Members, Resources, Design, Insights, Logs, Analytics, Diagnostics and Moderation sections as they apply to Reader (`commandPanel*Section.jsx`, `commandPanelControlSurface.jsx`, `verseAuthority.js` roles). Confirm L10 in `actionSheetBlock.jsx`.
3. Trace native identity, fonts and media: `src/verses/**`, B5's native title font path, and the cover, banner and avatar sources.
4. Check the server side of L6 and L7 (the aesthetic posts create path for `reader` meta and its idempotency; whether the edit accepts `discussionEnabled`).
5. Read each root's phone composition in detail (Ink Archive section rail, Reading Room dock and summoned index, Broadsheet index-on-request).
6. Ask the owner for a read-only way to see which layouts live Reader Verses use. Do not run SQL.
7. Write the single coordinator report: the kit's `04-EVIDENCE-TEMPLATES.md` format, with sections for contracts, findings (logic and presentation kept separate), B5 overlaps and dependencies. Put it outside the B5 worktrees and give its absolute path, per AGENTS.md.

## 9. Standing constraints
- No production SQL, deploys, environment changes, phone or device operations, or edits in B5 worktrees.
- No pushing `verse/*` branches without the owner's say.
- Read-only git on `~/projects/rora-main-b4`, at most. The relay server agent works there.
- Keep local I/O light: rora-Server I/O pressure can drop the owner's SSH session (check `/proc/pressure/io`).
- The GitHub SSH agent is at `~/.ssh/rora-agent.sock` and the key expires after 24h.
