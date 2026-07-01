# Showcase Wall Recipe Phase 4 Commands / Setup / Resource Pack Report

## 0. Phase Context Packet
- **Recipe:** `gallery_showcase.showcase_wall` (Showcase Wall)
- **Current phase:** Phase 4 — Commands / Setup / Resource Pack
- **Previous reports read:**
  - `docs/recipes/showcase_wall/reports/phase_minus1_recipe_definition_recon.md`
  - `docs/recipes/showcase-wall/reports/phase0_preflight_audit.md`
  - `docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md`
  - `docs/recipes/showcase-wall/reports/showcase-wall-phase2-catalog-compiler-foundation-report-2026-06-30.md`
  - `docs/recipes/showcase-wall/reports/phase3_frontend_product_surface_report.md`
- **Source docs read:** `docs/parking3.md` (phase brief), `docs/blueprint.md` + `docs/designSpecs.html` (per Phase 3, unchanged here), Reader command precedent via source (`readerCommands.js`, `readerArchiveBlock.jsx`, `recipeProviderRegistry.js`, `verseNav.jsx` `READER_RUNTIME_ACTION`).
- **Repo branch / commit:** `main` / `a450a4c2`
- **Date:** 2026-06-29
- **Executor:** Claude Code (Opus 4.8)
- **Implementation writes made:**
  - NEW `rora-frontend/src/commands/providers/showcaseCommands.js` (Showcase command provider)
  - EDIT `rora-frontend/src/commands/providers/recipeProviderRegistry.js` (register provider for `showcase_wall`)
  - EDIT `rora-frontend/src/verseNav.jsx` (add `SHOWCASE_RUNTIME_ACTION` → `rora:showcase-action` bridge)
  - EDIT `rora-frontend/src/blocks/features/showcaseWallBlock.jsx` (data-backed setup completion; remove faked click-completion)
  - EDIT `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js` (add `showcase-wall-starter-kit`)
  - EDIT `backend-logic/tests/resourcePacksContract.mjs` (5→6 packs + showcase pack assertions)
  - NEW `backend-logic/tests/showcaseCommandsContract.mjs` (command provider contract)
  - NEW this report

## 1. Executive Verdict
- **Overall result:** GREEN. Owners can operate Showcase Wall from the Command Panel; commands map 1:1 to the already-wired runtime bridge; setup completion is now data-backed (no longer faked on click); a low-risk `verse.library`-only starter pack ships. Build + all backend contracts pass.
- **Command provider status:** Implemented (`showcaseCommands.js`), registered for `showcase_wall`, label "Showcase Wall".
- **Runtime action bridge status:** Wired end-to-end — provider emits `SHOWCASE_RUNTIME_ACTION`; `verseNav.jsx` forwards to the existing `rora:showcase-action` window event; the Phase 3 block already handles all seven actions (no block-handler changes needed).
- **Setup task status:** Improved — five tasks are now data-backed and persisted once when truly satisfied; two (statement/share) remain honest acknowledgements. Click-completion faking removed.
- **Resource pack status:** Added — `showcase-wall-starter-kit` (7 text items, `verse.library` only, owner_only), mirroring the Reader pack precedent.
- **Resource/add-material status:** Reuses the existing Resource Core / Command Panel `resources` "create" flow (no new scope).
- **Role gating status:** Owner-workflow commands (`new-work`/`add-material`/`view-setup`) declare `requiredRole`; open/share commands are member/visitor-safe. Uses the shared `commandNormalize.filterByRole` model — no parallel permission system.
- **Migration / SQL used:** None.
- **Biggest blocker:** None for Phase 4. The single remaining gap is live in-browser proof (the command→panel→block round-trip and setup persistence on a real Showcase verse), which is explicitly Phase 5.
- **Recommended next phase:** Phase 5 — Live E2E QA + Hardening.
- **Recommended next executor:** Claude Code.

## 2. What Showcase Wall Is
Showcase Wall is a self-verse recipe under archetype `gallery_showcase` (recipe key `showcase_wall`). It turns a creator's image-dominant posts into framed **works** — each with a title, statement, medium, year, series, credits, featured placement, and attached `verse.library` materials — arranged on a calm, full-bleed gallery wall ("The Atrium") with a left gallery **spine**, a featured **hero**, a hung masonry **wall grid**, a **materials/press-kit** shelf, an **About/artist** panel, a dedicated **Work View**, and a bottom **caption bar**. Its thesis: remove likes/comments and a meaningful presentation must remain (titles, statements, credits, materials, featured work, sets). It is **not** an image feed, Pinterest, Reader-with-images, a Reference Library, or a marketplace. MVP rides entirely on existing posts/media/visibility, Feed V2, Resource Core `verse.library`, share routes, and `focusPostId` — no new tables, no new resource scopes. Phase 4 adds the Command Panel control surface, honest setup completion, and an optional starter pack — without touching the route, data contract, or wall architecture.

## 3. Phase 1-3 Contract Summary
- **Phase 1 (backend/data):** `metadata.showcase` normalized/validated/preserved on create + update behind the manifest guard (`manifest.recipe.key === "showcase_wall"`), projected on feed-list + feed-item as top-level `item.showcase` (+ `metadata` + `visibility`), same-verse resource-validated, used for public share title/statement. No SQL/migrations/tables/scopes. **Preserved.**
- **Phase 2 (catalog/compiler):** `gallery_showcase.recipes.showcase_wall` with variants/starters/seven setup tasks; compiled `manifest.recipe.key === "showcase_wall"`; one-region full-bleed route with a single `showcaseWall` feature; `SELF_VERSE_BLEED_BLOCKS` + `blockPayload` registration; friendly "Showcase Wall" label registered in `recipeProviderRegistry.RECIPE_LABELS`. **Preserved** (only added the provider map entry alongside the existing label).
- **Phase 3 (frontend):** real `ShowcaseWallBlock`, `showcaseWork` adapter, Work View, Composer (`meta.showcase`), Materials shelf, owner/member/visitor + empty/loading/error states, mobile tabs, `focusPostId` → Work View, and a `rora:showcase-action` window-event bridge already listening for `new-work`/`open-works`/`open-sets`/`open-materials`/`add-material`/`share-wall`/`view-setup`. **Preserved**; Phase 4 builds the provider on top of this bridge and only refines setup-task completion logic inside the block.

## 4. Recon Summary
Files/areas inspected before coding:
- **Command system:** `commands/commandRegistry.js` (provider chain, `buildPanelContext`, role/capability filters, recipe-provider dispatch), `commands/commandNormalize.js` (`normalizeCommand`, `filterByRole` rank model owner>mod>member>visitor, `filterByCapabilities`), `commands/commandTypes.js` (`COMMAND_SOURCE`), `commands/commandGroups.js` (`GROUP_KEYS`), `commands/providers/recipeProviderRegistry.js` (key→provider map + `RECIPE_LABELS`), `commands/providers/readerCommands.js` (the precedent: `READER_RUNTIME_ACTION` bridge + role gating), `commands/providers/resourceCommands.js` (Resource Core panel commands + `importPack`), `commands/providers/manifestCommands.js`.
- **Runtime bridge:** `verseNav.jsx` `READER_RUNTIME_ACTION` case (the `rora:reader-action` forward pattern) and `readerArchiveBlock.jsx` listener; `showcaseWallBlock.jsx` `rora:showcase-action` listener + `onTaskClick` + `openAddMaterial`/`shareWall`.
- **Setup:** `diversityCatalog.cjs` showcase `setupChecklist`/`firstRunTasks` (the seven task keys + intents), block `setupTasks`/`setupDone`/`recipeState.setup_tasks` reads.
- **Resource packs:** `resourcePacks/resourcePackRegistry.js` (the Reader/OH/Hearth/Channel pack precedents), `resourcePacks/resourcePackSchemas.js` (item/placement/visibility validation), `resourcePacks/resourcePackPlacementResolver.js` (`evaluatePackCompatibility`), `tests/resourcePacksContract.mjs`.
- **Test precedent:** `tests/showcaseWorkAdapterContract.mjs` + `tests/showcaseCatalogCompilerContract.mjs` (how backend node tests import pure frontend modules and read frontend source).

## 5. Command Provider Implementation
- **File:** `rora-frontend/src/commands/providers/showcaseCommands.js` (`buildCommands(ctx)`).
- **Registration:** `recipeProviderRegistry.js` — `RECIPE_COMMAND_PROVIDERS.showcase_wall = showcaseCommands`. The `commandRegistry.runProviders` chain already dispatches the recipe layer through `getRecipeCommandProvider(ctx.recipeKey)`, so no core edit was needed.
- **Provider label:** "Showcase Wall" (`RECIPE_LABELS.showcase_wall`, already present from Phase 2; reused, not duplicated).
- **Command ids + groups + role + action payload:**
  | id | group | requiredRole | intent | `payload.action` |
  |---|---|---|---|---|
  | `showcase:new-work` | recipe | owner | `SHOWCASE_RUNTIME_ACTION` | `new-work` |
  | `showcase:open-works` | recipe | — (all) | `SHOWCASE_RUNTIME_ACTION` | `open-works` |
  | `showcase:open-sets` | recipe | — (all) | `SHOWCASE_RUNTIME_ACTION` | `open-sets` |
  | `showcase:open-materials` | recipe | — (all) | `SHOWCASE_RUNTIME_ACTION` | `open-materials` |
  | `showcase:add-material` | resources | mod | `SHOWCASE_RUNTIME_ACTION` | `add-material` |
  | `showcase:share-wall` | navigation | — (all) | `SHOWCASE_RUNTIME_ACTION` | `share-wall` |
  | `showcase:view-setup` | setup | owner | `SHOWCASE_RUNTIME_ACTION` | `view-setup` |
- **Action payload shape:** `{ action, recipe: "showcase_wall", source: "command-panel" }` (mirrors Reader's `ARCHIVE(...)` helper via a local `WALL(...)` helper). Every `action` value is in lockstep with the block's switch cases.
- **Capability gating:** `add-material` is emitted only when `ctx.capabilities.resources !== false`; `view-setup` only when `ctx.capabilities.setup !== false` (mirrors Reader). `open-materials` (read/browse) is always present even if `resources` create is disabled.
- **Commands intentionally NOT added (no real handler / out of scope):** `showcase:feature-work`, `showcase:edit-featured`, `showcase:manage-wall`, `showcase:design-wall` (the block's `rora:showcase-action` switch has no handler for these — adding them would violate the "no command without a runtime handler" non-goal; featuring/editing a work requires selecting a work first, which the global command context cannot supply). `showcase:share-work` (requires a selected work id). `showcase:report-wall`, `showcase:create-exhibit`, `showcase:commission-inquiry`, `showcase:download-press-kit`, `showcase:add-cover-resource` (deferred per the brief's "avoid unless real handler" list — marketplace/exhibit/press-kit/cover are out of MVP scope). Design/stats/report sheets are intentionally left to the generic manifest/global providers rather than re-emitted here, to keep the recipe provider strictly the seven wired wall actions.

## 6. Runtime Action Bridge
- **Event name:** `rora:showcase-action` (Phase 3, unchanged).
- **Intent → event forward (NEW):** `verseNav.jsx` gains a `SHOWCASE_RUNTIME_ACTION` case (placed immediately after `READER_RUNTIME_ACTION`) that trims `payload.action` and dispatches `new CustomEvent("rora:showcase-action", { detail: { ...payload, action } })`. If `window` is undefined or `action` is empty it no-ops; if the wall isn't mounted the event simply has no listener (honest no-op).
- **Existing actions verified (block `showcaseWallBlock.jsx` switch):**
  - `new-work` → `openCompose(null)` (composer create mode). ✓
  - `open-works` → `setView("wall"); setSection("works")`. ✓
  - `open-sets` → `setView("wall"); setSection("sets")`. ✓
  - `open-materials` → `setView("wall"); setSection("materials")`. ✓
  - `add-material` → `openAddMaterial()` → sets materials section + `emitIntent(OPEN_COMMAND_PANEL, { initialSection: "resources", resourceAction: "create" })` (reuses Resource Core). ✓
  - `share-wall` → `shareWall()` → copies the current wall URL to clipboard (honest toast fallback). ✓
  - `view-setup` → `setView("wall"); setSection("wall"); setSetupDismissed(false)` (reveals the setup strip). ✓
- **New/fixed block actions:** none required — all seven were already handled in Phase 3. No fake/toast-only actions exist.
- **Limitations:** the bridge is fire-and-forget (no ack back to the panel). If the user is on a non-wall route the event no-ops; in practice the Command Panel opens over the mounted wall so the listener is present. `Needs live verification` in Phase 5.

## 7. Setup Task Wiring
- **Tasks handled (from `manifest.recipe.firstRunTasks`):** `add-wall-statement`, `publish-first-work`, `add-work-details`, `feature-first-work`, `add-first-material`, `create-first-series`, `share-showcase`.
- **Completion logic (CHANGED — the core Phase 4 setup improvement):** Phase 3 emitted `COMPLETE_SETUP_TASK` + optimistic pending for **every** task on click — which faked completion for the data-backed ones (e.g. clicking "Feature one work" marked it done before anything was featured). Phase 4 splits the tasks:
  - **Data-backed (5):** `publish-first-work` (≥1 work), `add-work-details` (a work with a title AND ≥1 of medium/year/credits/statement/process/client/location/dimensions — `workHasDetails`), `feature-first-work` (a work with `featured`), `add-first-material` (≥1 `verse.library` resource), `create-first-series` (≥1 series facet). These are computed from live data in `derivedSetup` and merged into `setupDone`. Clicking them only **opens the workflow** (composer/section/add-material) — it never marks them done.
  - **Acknowledgement (2):** `add-wall-statement` (the statement is the Verse subtitle, edited in design/settings — no in-surface data signal) and `share-showcase` (the share itself is the action). These complete via `markAck()` on click (optimistic pending + persisted `COMPLETE_SETUP_TASK`).
- **Persisted vs optimistic completion:**
  - **Persisted (data-backed):** a one-shot effect emits `COMPLETE_SETUP_TASK` for each data-backed task the first time its real condition holds and it isn't already persisted (seeded from `recipeState.setup_tasks` via `persistedSetupRef`), so the backend `setup_tasks` row stays in sync with what the owner actually built. Honest by construction — it fires only for a genuinely-true condition.
  - **Persisted (acknowledgement):** `add-wall-statement` + `share-showcase` persist on click via `markAck`.
  - **Optimistic:** the `pendingTasks` overlay flips the checkmark instantly for the two acknowledgement tasks before the server confirms; the data-backed checkmarks reflect live data immediately (no optimism needed).
- **One-click vs guided:** `publish-first-work`/`add-first-material`/`create-first-series` open the composer / resources flow directly. `add-work-details`/`feature-first-work` are **guided** (route to Works + honest toast: "Open a work and tap Edit/Feature") because both require selecting an existing work first — and they complete from the resulting data, not the click.
- **Deferred setup behavior:** a one-click "pick a work" affordance for `add-work-details`/`feature-first-work` is deferred (guidance is sufficient for MVP and the completion is now honest regardless).

## 8. Resource / Add Material Flow
- **Resource Core reuse:** yes. The `showcase:add-material` command and the `add-first-material` setup task both route to the block's `openAddMaterial`, which switches to the Materials section and emits `OPEN_COMMAND_PANEL` with `{ initialSection: "resources", resourceAction: "create" }` — the canonical Resource Core create path (same one `resourceCommands.js` uses). No new resource scope, no new endpoint.
- **Materials section open:** `showcase:open-materials` (and the spine/tab nav) switch to the materials section; `add-material` does the same plus opens the create flow.
- **Add material triggered safely:** the command is `mod`-gated and capability-gated (`resources !== false`); the backend Resource Core remains the authority for the actual create permission.
- **Signed URL / resource safety:** unchanged from Phase 3 — the block never renders a signed/private URL; resource access is always re-fetched fresh through Resource Core at open time. Phase 4 added no resource-rendering code.

## 9. Starter Resource Pack
- **Added:** yes — `showcase-wall-starter-kit` in `resourcePacks/resourcePackRegistry.js`.
- **Pack key / version / scope:** slug `showcase-wall-starter-kit`, version `1.0.0`, `sourceType: official`, `compatibleArchetypes: ["gallery_showcase"]`, `compatibleRecipeKeys: ["showcase_wall"]`, `sortIndex: 60`.
- **Items (7, all `resourceType: text`, `visibility: owner_only`, single placement `{ intent: "verse.library" }`):** `wall-statement-template`, `artist-bio-note`, `credits-template`, `press-contact-note`, `usage-licensing-note`, `process-note-template`, `exhibit-statement-template`.
- **Safety:** text-only inline content (no `asset`, no file/image/pdf, no signed URLs), `verse.library` only (no work scope, no exhibit scope, no recipe-specific scope), no SQL/migration/table. Validated at module load by `validatePackDefinition` (same gate as every other pack). Importable through the existing Command Panel `resources:import-pack` flow; compatibility-filtered to Showcase verses (importable into others only via `library_only` mode, the platform default).
- **Tests:** `resourcePacksContract.mjs` extended — pack count 5→6, plus assertions that the kit resolves by slug, is 7 text items all `verse.library`-only, is compatible with `gallery_showcase.showcase_wall`, and is incompatible with `reader`.

## 10. Tests Added / Updated
- **NEW `backend-logic/tests/showcaseCommandsContract.mjs`** — drives the pure frontend provider + registry + `filterByRole` from node and reads block/verseNav source. Proves: provider registered for `showcase_wall` (incl. case-insensitive); label "Showcase Wall" (never `aesthetic_club`); exactly the seven commands, no extras; every command uses `SHOWCASE_RUNTIME_ACTION` with a wired action + `recipe`/`source`; emitted actions === the seven wired block actions (no fake action); per-action mapping; role gating (owner enabled; member/visitor get owner/mod commands disabled, open/share enabled); capability gating (resources:false drops add-material but keeps open-materials; setup:false drops view-setup); add-material reuses the Resource Core create flow; the block listens for `rora:showcase-action` and handles all seven actions; verseNav forwards `SHOWCASE_RUNTIME_ACTION`; Reader provider unchanged. **Result: 43/43 passed.**
- **UPDATED `backend-logic/tests/resourcePacksContract.mjs`** — 5→6 packs + 4 new showcase assertions. **Result: 49/49 passed** (no existing assertion weakened — only the count constant changed to reflect the new pack).

## 11. Commands Run
| Command | Result | Proves | Limitations |
|---|---|---|---|
| `cd rora-frontend && npm run build` | ✓ built in ~22s, exit 0 | Whole app (incl. new provider, verseNav bridge, block setup changes) compiles/bundles | Pre-existing chunk-size + `verse-reader.css` comment warnings only (not new) |
| `node tests/showcaseCommandsContract.mjs` | ✓ 43/43 | New command provider contract | Source-level bridge proof; live round-trip is Phase 5 |
| `node tests/resourcePacksContract.mjs` | ✓ 49/49 | Starter pack validates + is compatibility-correct; existing pack behavior intact | In-memory db |
| `node tests/showcaseMetadataContract.mjs` | ✓ 106/106 | Phase 1 metadata unregressed | — |
| `node tests/showcaseBackendWiringContract.mjs` | ✓ 8/8 | Guarded wiring unregressed | — |
| `node tests/showcaseCatalogCompilerContract.mjs` | ✓ 63/63 | Catalog/compiler + registry label unregressed | — |
| `node tests/showcaseWorkAdapterContract.mjs` | ✓ 37/37 | Adapter unregressed | — |
| `node tests/readerMetadataContract.mjs` | ✓ 59/59 | Reader metadata unregressed | — |
| `node tests/readerCatalogCompilerContract.mjs` | ✓ 66/66 | Reader catalog/compiler unregressed | — |
| `node tests/readerWorkAdapterContract.mjs` | ✓ 26/26 | Reader adapter unregressed | — |
| `npm run check:syntax` (backend) | ✓ exit 0 | Backend syntax intact | — |
| `git diff --check` | ✓ exit 0 | No whitespace errors | — |
- **Not run:** live in-browser proof against a real Showcase verse (no live verse + auth harness here) — deferred to Phase 5. No frontend unit runner exists (the repo has only Playwright visual + node contracts); the command provider is covered by the node contract above.

## 12. Exact Files Changed
- **NEW `rora-frontend/src/commands/providers/showcaseCommands.js`** — Showcase command provider (7 commands, `WALL()` runtime-action helper, role + capability gating).
- **EDIT `rora-frontend/src/commands/providers/recipeProviderRegistry.js`** — import + register `showcaseCommands` for `showcase_wall` (label already present).
- **EDIT `rora-frontend/src/verseNav.jsx`** — add `SHOWCASE_RUNTIME_ACTION` case forwarding to the `rora:showcase-action` window event (mirrors `READER_RUNTIME_ACTION`).
- **EDIT `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`** — `workHasDetails` helper; `derivedSetup` data-backed completion; `setupDone` now merges derived; `markAck` for the two acknowledgement tasks; rewritten `onTaskClick` (no faked click-completion); one-shot persistence effect (+ `persistedSetupRef`). No change to the wall layout, Composer, Work View, Materials shelf, or the `rora:showcase-action` switch.
- **EDIT `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`** — add `showcase-wall-starter-kit` (7 text items, `verse.library` only).
- **EDIT `backend-logic/tests/resourcePacksContract.mjs`** — pack count 5→6 + showcase pack/compat assertions.
- **NEW `backend-logic/tests/showcaseCommandsContract.mjs`** — command provider contract.
- **NEW `docs/recipes/showcase-wall/reports/phase4_commands_setup_resource_pack_report.md`** — this report.

## 13. Deferred / Not Done
- **Full live multi-role E2E proof** — Phase 5 (`Needs live verification`): command→panel→`SHOWCASE_RUNTIME_ACTION`→`rora:showcase-action`→block round-trip on a real verse; setup persistence (`COMPLETE_SETUP_TASK`) reload-survival; starter-pack import producing 7 owner_only library rows.
- **Browser/visual proof** of the Command Panel showing the Showcase section with correct role gating.
- **`coverResourceId` composer picker** — still deferred (Phase 3 carry-over).
- **One-click `add-work-details` / `feature-first-work`** ("pick a work" affordance) — guided + data-backed for now.
- **Owner sheets beyond the seven wired actions** — `feature-work`/`edit-featured`/`manage-wall`/`design-wall`/`share-work`/`report-wall`/exhibit/commission/press-kit/cover commands NOT added (no runtime handler / out of MVP scope).
- **Board-backed sets, drag/drop ordering, marketplace/discovery/chat** — out of scope (non-goals).

## 14. Risks / Watch Items
- **Data-backed completion auto-persist (NEW path)** — *Severity: low.* The one-shot effect emits `COMPLETE_SETUP_TASK` when a derived condition first becomes true. It's guarded by `persistedSetupRef` (seeded from `recipeState.setup_tasks`) so it fires at most once per task per mount, but a remount with stale `recipeState` could re-emit; the backend `COMPLETE_SETUP_TASK` handler should be idempotent (it was for Reader). *Handling:* live-confirm idempotency + reload-survival in Phase 5. *Phase: 5.*
- **Command bridge no-op off-route** — *Severity: low.* `SHOWCASE_RUNTIME_ACTION` is fire-and-forget; if the wall block isn't mounted the event is dropped silently. In practice the panel opens over the mounted wall. *Handling:* verify in Phase 5; acceptable honest no-op otherwise. *Phase: 5.*
- **Role disabled-vs-hidden convention** — *Severity: low (by design).* Per the shared `filterByRole` model (and Reader's precedent), owner/mod commands are shown **disabled with a reason** to lower roles rather than removed. This is the platform convention, not a leak — the intent can't execute. *Handling:* none; documented. *Phase: closed.*
- **Pack import into non-Showcase verses via `library_only`** — *Severity: low.* As with every recipe pack, the kit can be force-imported into any verse in `library_only` mode; its content is generic-enough text templates and `verse.library`-only. *Handling:* none needed. *Phase: closed.*

## 15. Acceptance Gate Status
1. Required docs/reports read or missing paths documented — **passed**.
2. Phase 3 report read — **passed**.
3. Reader command/provider precedent inspected — **passed**.
4. Showcase command provider exists — **passed** (`showcaseCommands.js`).
5. Provider registered for recipe key `showcase_wall` — **passed**.
6. Provider label is "Showcase Wall" — **passed**.
7. Owner/admin commands available — **passed** (new-work/add-material/view-setup + opens/share).
8. Visitor/member commands role-gated — **passed** (owner/mod disabled; open/share enabled).
9. No fake/unhandled commands exposed — **passed** (emitted actions === the seven wired block actions).
10. Commands dispatch `rora:showcase-action` correctly — **passed** (via `SHOWCASE_RUNTIME_ACTION` → verseNav forward).
11. Existing runtime action bridge handles dispatched actions — **passed** (all seven handled in Phase 3 block).
12. new-work opens composer — **passed**.
13. open-works focuses works — **passed**.
14. open-sets focuses sets — **passed**.
15. open-materials focuses materials — **passed**.
16. add-material uses the Resource Core flow — **passed** (`OPEN_COMMAND_PANEL` resources/create).
17. share-wall uses existing safe share/copy — **passed**.
18. view-setup reveals setup — **passed**.
19. Setup task actions improved or honestly documented — **passed** (data-backed split + guidance).
20. Setup completion is not faked — **passed** (click-completion removed for data-backed tasks).
21. Resource pack added safely or explicitly deferred — **passed** (added, `verse.library`/text/owner_only only).
22. No SQL/migration used — **passed**.
23. No new table added — **passed**.
24. No new Resource Core scope added — **passed**.
25. Frontend build passes — **passed** (exit 0).
26. Backend Showcase/Reader/catalog/resource tests pass — **passed** (all green).
27. Command/provider tests pass — **passed** (43/43).
28. Phase 4 report written — **passed** (this file).
- **Not tested:** live in-browser round-trip + persistence — **not tested** (deferred to Phase 5). All other gates passed.

## 16. Handoff Packet For Phase 5 (Live E2E QA + Hardening)
**Objective:** prove the Showcase Wall command surface, setup completion, and starter pack work on a real Showcase verse, and harden anything the in-memory contracts couldn't catch.

**What Phase 4 delivered (rely on it):**
- Command provider `showcaseCommands.js` registered for `showcase_wall` ("Showcase Wall" label). Seven role-gated commands, each emitting `SHOWCASE_RUNTIME_ACTION` with a wired action.
- `verseNav.jsx` forwards `SHOWCASE_RUNTIME_ACTION` → `rora:showcase-action`; the Phase 3 block handles all seven actions (no further block wiring needed).
- Setup completion is now **data-backed** for 5 tasks (work / work-with-details / featured / material / series), acknowledgement for 2 (statement / share); a one-shot effect persists data-backed completion via `COMPLETE_SETUP_TASK`.
- `showcase-wall-starter-kit` (7 text, `verse.library`, owner_only) importable via the Command Panel `resources:import-pack` flow.

**Do this in Phase 5 (live, on a real Showcase verse — adapt the Reader Phase 4 live proof):**
1. Open the Command Panel on a Showcase verse as owner → confirm the seven commands appear under Recipe/Resources/Navigation/Setup; run each and confirm the wall reacts (composer opens, sections switch, materials create flow opens, link copies, setup strip reveals).
2. As member then anonymous visitor → confirm owner/mod commands are disabled (with reason) and open/share are enabled and functional.
3. Setup: publish a work / add details / feature / add material / create series → confirm each checkmark flips from real data and `COMPLETE_SETUP_TASK` persists (survives reload); confirm clicking a data-backed task before the condition is met does **not** mark it done.
4. Import `showcase-wall-starter-kit` → confirm 7 owner_only `verse.library` text rows land and appear on the Materials shelf for the owner only.
5. Confirm `COMPLETE_SETUP_TASK` is idempotent under the new auto-persist path (no duplicate rows on remount).

**Do not:** add tables/migrations/scopes; add commands without a runtime handler; rebuild the wall/Composer/Work View/Materials shelf; add marketplace/discovery/drag-drop/chat. Those remain out of scope.
