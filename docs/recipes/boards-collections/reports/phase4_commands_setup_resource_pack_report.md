# Collection Atlas Recipe Phase 4 Commands / Setup / Resource Pack Report

## 0. Phase Context
- **Recipe:** `boards_collections.collection_atlas` (Collection Atlas — "The Field Table")
- **Phase:** Phase 4 — Commands / Setup / Resource Pack
- **Date:** 2026-07-04
- **Executor:** Claude Code
- **Branch / commit:** `main` @ `3832c64d` (working tree; not committed)
- **Source docs read:** `docs/parking3.md` (this phase brief); repo-root `docs/blueprint.md` + `docs/designSpecs.html` (Collection Atlas authoritative docs); Phase 0–3 + Phase −1A/−1B reports; Showcase Phase 4 command/setup/pack precedent (`showcaseCommands.js`, `showcaseCommandsContract.mjs`); Reader provider precedent (`readerCommands.js`); current repo source (authority order #1).
- **Files changed:**
  - **New** `rora-frontend/src/commands/providers/collectionAtlasCommands.js`
  - **Edit** `rora-frontend/src/commands/providers/recipeProviderRegistry.js` (register provider + label)
  - **Edit** `rora-frontend/src/verseNav.jsx` (add `COLLECTION_ATLAS_RUNTIME_ACTION` bridge)
  - **Edit** `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx` (data-back `import-starter-kit` via pack-import provenance)
  - **Edit** `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js` (add `collection-atlas-starter-kit`)
  - **New** `backend-logic/tests/collectionAtlasCommandsContract.mjs`
  - **New** `backend-logic/tests/collectionAtlasResourcePackContract.mjs`
  - **Edit** `backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs` (flip Phase-2 "no provider/pack yet" negatives → positive)
  - **Edit** `backend-logic/tests/collectionAtlasBackendWiringContract.mjs` (flip Phase-2 forbidden pack-registry guard → positive)
  - **Edit** `backend-logic/tests/resourcePacksContract.mjs` (pack count 6→7 + Collection Atlas assertions)
- **Tests run:** all Collection Atlas contracts + Reader/Showcase regressions + central Resource Pack contract + frontend build + `git diff --check` (see §9).

## 1. Executive Verdict
- **Overall status:** ✅ GREEN (in-contract; no live E2E yet — that is Phase 5)
- **Command provider status:** ✅ Registered, 8 commands, all lockstep with the block's wired actions.
- **Runtime bridge status:** ✅ `COLLECTION_ATLAS_RUNTIME_ACTION` added, forwards to `rora:collection-atlas-action`; Reader/Showcase bridges untouched.
- **Setup completion status:** ✅ Idempotent + honest; `import-starter-kit` is now data-backed by real pack-import provenance (no fake completion).
- **Resource pack status:** ✅ `collection-atlas-starter-kit` — 7 text items, `owner_only`, `verse.library`-only, `boards_collections`/`collection_atlas`.
- **Resource command integration:** ✅ Reused, not duplicated — `add-source` bridges into the block, which reuses the global Resource Core `OPEN_COMMAND_PANEL` create flow; actual library/import lives in `resourceCommands.js`.
- **Backend/frontend compatibility:** ✅ Frontend build passes; all backend contracts pass.
- **New tables/scopes:** None. No SQL, migrations, routes, share types, or Resource Core scopes.
- **Biggest blocker:** None.
- **Recommendation:** Proceed to Phase 5 (Live E2E QA + Hardening).

## 2. Implementation Summary
Phase 4 wires the operating layer around the already-built Phase 3 Collection Atlas surface, without touching the product surface's visual architecture, the backend metadata contract, or the catalog/compiler.

1. **Command provider** (`collectionAtlasCommands.js`) exposing the eight recipe intents, each dispatching a single honest bridge intent `COLLECTION_ATLAS_RUNTIME_ACTION`, mirroring the Reader/Showcase provider style.
2. **Registry registration** — `collection_atlas → collectionAtlasCommands` in `RECIPE_COMMAND_PROVIDERS` and `RECIPE_LABELS.collection_atlas = "Collection Atlas"`.
3. **Runtime bridge** — a `COLLECTION_ATLAS_RUNTIME_ACTION` case in `verseNav.jsx` that forwards `payload.action` to the mounted block as a `rora:collection-atlas-action` window event (parallel to `SHOWCASE_RUNTIME_ACTION` / `READER_RUNTIME_ACTION`).
4. **Setup hardening** — the block already emitted data-backed `COMPLETE_SETUP_TASK` idempotently (via a persisted-set guard). Phase 4 makes the seventh task, `import-starter-kit`, honestly data-backed by inspecting `metadata.provenance.source_pack_slug` on `verse.library` resources — the pack-import history the frontend already receives.
5. **Resource pack** — `collection-atlas-starter-kit` added to the existing official static registry (no new pack system).
6. **Tests** — two new contracts + three flipped/updated existing contracts.

## 3. Command Provider
File: `rora-frontend/src/commands/providers/collectionAtlasCommands.js`. Registered in `recipeProviderRegistry.js`; label map `RECIPE_LABELS.collection_atlas = "Collection Atlas"`.

| Command ID | Label | Group | Runtime action | Role gate |
|---|---|---|---|---|
| `collection-atlas:new-entry` | Log a new entry | recipe | `new-entry` | owner |
| `collection-atlas:open-atlas` | Open the atlas | recipe | `open-atlas` | all viewers |
| `collection-atlas:open-sections` | Open the section map | recipe | `open-sections` | all viewers |
| `collection-atlas:open-sources` | Open the source cabinet | recipe | `open-sources` | member+ |
| `collection-atlas:add-source` | Add a source | resources | `add-source` | mod (gated by `caps.resources`) |
| `collection-atlas:manage-sections` | Manage sections | recipe | `manage-sections` | owner |
| `collection-atlas:share-atlas` | Share this atlas | navigation | `share-atlas` | all viewers |
| `collection-atlas:view-setup` | Open setup checklist | setup | `view-setup` | owner (gated by `caps.setup`) |

- **Intent:** every command uses `intent: "COLLECTION_ATLAS_RUNTIME_ACTION"` with `payload = { action, recipe: "collection_atlas", source: "command-panel" }`.
- **Action lockstep:** the eight `action` values are exactly the eight cases the block handles in its `rora:collection-atlas-action` switch — no fabricated / unhandled actions.
- **Role model:** uses the shared `commandNormalize.filterByRole` hierarchy (owner > mod > member > visitor). No parallel permission model; no Variant Layer.
- **Capability gating:** `add-source` drops when `capabilities.resources === false`; `view-setup` drops when `capabilities.setup === false`. `open-sources` intentionally survives `resources:false` (browsing the cabinet stays available), matching Showcase's `open-materials`.

## 4. Runtime Bridge
- **Provider → intent:** all eight commands emit `COLLECTION_ATLAS_RUNTIME_ACTION`.
- **verseNav handler:** new `case "COLLECTION_ATLAS_RUNTIME_ACTION"` reads `payload.action`, and (when a browser + action exist) dispatches `new CustomEvent("rora:collection-atlas-action", { detail: { ...payload, action } })`. If the atlas block isn't mounted (wrong route), the event no-ops — no crash, no fake success.
- **Block listener compatibility:** `collectionAtlasBlock.jsx` already registers `window.addEventListener("rora:collection-atlas-action", …)` and switches its own view for all eight actions; `add-source` calls `openAddSource()`, which reuses the Resource Core `OPEN_COMMAND_PANEL` (`resourceAction: "create"`) flow.
- **No regressions:** the `READER_RUNTIME_ACTION` and `SHOWCASE_RUNTIME_ACTION` cases and their `rora:reader-action` / `rora:showcase-action` dispatches are unchanged. The Phase 3 `focusPostId` guard/capture was **not** moved or reworked (it already excludes `collection_atlas`).

## 5. Setup Completion
The seven setup tasks are unchanged (keys defined in `diversityCatalog.cjs`, compiled into `manifest.recipe.firstRunTasks`). Completion persists through the existing owner-gated endpoint `POST /verses/:id/setupTasks/:key/done` (`verseModel.upsertVerseSetupTask` — an **upsert**, so duplicate emits are inherently idempotent at the source of truth).

| Task key | How it completes | Backing |
|---|---|---|
| `add-atlas-description` | curator note exists in compiled data → data-backed; else owner acknowledges from the setup strip | data-backed + ack fallback |
| `add-first-entry` | ≥1 atlas entry exists | data-backed |
| `create-first-section` | ≥1 entry has a non-`uncategorized` `sectionKey` | data-backed |
| `add-first-source` | ≥1 `verse.library` resource or an entry with `resourceIds` | data-backed |
| `pin-or-feature-entry` | ≥1 entry has `pinned`/`featured` true | data-backed |
| `import-starter-kit` | a `verse.library` resource carries `metadata.provenance.source_pack_slug === "collection-atlas-starter-kit"` | **data-backed (Phase 4)** |
| `share-atlas` | owner triggers the atlas share/copy action (acknowledgement) | ack-backed |

- **Idempotency:** a `persistedSetupRef` set is seeded once from the already-persisted `recipeState.setup_tasks`; each derived-complete key emits `COMPLETE_SETUP_TASK` at most once per mount, and the backend upsert makes repeats a no-op. Ack tasks flip an optimistic `pendingTasks` flag and hit the same idempotent endpoint.
- **Phase 4 change (honest data-backing):** previously `import-starter-kit` had no durable completion signal — the block only opened the resources tab with a toast. Because a real pack import stamps `metadata.provenance` on each created resource and that metadata reaches the frontend via `shapeResource`, the block now completes `import-starter-kit` *only* when that provenance is actually present. The import itself still runs through the **global** Resource Pack Command Panel flow, not this block — so nothing is faked from a click.
- **Limitation (documented):** `add-atlas-description` and `share-atlas` remain acknowledgement-backed (the description is edited in the Command Panel design/settings surface, and share is a client copy action) — there is no new backend analytics table, per scope. This is unchanged from Phase 3 and consistent with Showcase/Reader.

## 6. Resource Pack
Added to `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js` (the existing official static registry — no new pack system, no table).

- **key/slug:** `collection-atlas-starter-kit`  ·  **version:** `1.0.0`  ·  **label:** `Collection Atlas Starter Kit`
- **compatible archetype:** `boards_collections`  ·  **compatible recipe:** `collection_atlas`
- **placement:** every item declares `verse.library` only → resolves to `scope_type: verse`, `scope_id: null` (no new Resource Core scope).
- **default visibility:** `owner_only` for all items (private owner drafts).
- **item types:** `text` only (no link/file/image/pdf for MVP; no `asset` bytes, no signed-URL items, no external URLs).
- **items (7):** `atlas-brief-template`, `section-plan-template`, `source-log-template`, `credit-rights-checklist`, `first-entry-checklist`, `saved-import-notes` (all six required) + `collection-method-note` (the optional 7th, kept as text to avoid dead/external links). `saved-import-notes` honestly documents that saved import is deferred.
- **import behavior:** imports through the existing `resourcePackService.importResourcePack` path — validated once at registry load, compatibility-gated, manager-only, duplicate-safe, provenance-stamped, landing as local Resource Core rows in `verse.library`. Verified end-to-end against the in-memory DB seam (see §9).

## 7. Resource Commands Integration
- **Reused:** the global Resource Core provider (`resourceCommands.js`) still owns library open/search, add-link, add-text, upload, and **starter-pack import** (`resourceAction: "importPack"`). Collection Atlas does not re-declare any of those command IDs or intents.
- **Bridged, not rebuilt:** `collection-atlas:open-sources` routes to the block's in-surface source-cabinet view; `collection-atlas:add-source` routes into the block, which then reuses the global `OPEN_COMMAND_PANEL` (`initialSection: "resources"`, `resourceAction: "create"`) flow. The provider never issues `OPEN_COMMAND_PANEL` itself and never carries a `resources:*` id.
- **Net:** Collection Atlas commands are recipe navigation/intent commands only — the Resource Core management surface stays global (asserted by the command contract).

## 8. Compatibility / Regression Notes
- **Reader:** provider/label/registry mapping and `READER_RUNTIME_ACTION` bridge unchanged; metadata + catalog/compiler contracts green.
- **Showcase:** provider/label/registry mapping and `SHOWCASE_RUNTIME_ACTION` bridge unchanged; metadata + backend-wiring + catalog/compiler + command contracts green; Showcase Wall pack still text-only + `verse.library`-only.
- **Resource Packs:** central registry now loads **7** packs; all prior packs (generic / open-hours / hearth / channel-hub / reader / showcase) still validate, resolve, preview, import, dedupe, and report unchanged.
- **Command Panel:** brought into the *current* architecture only (registry map + shared normalize/role/capability filters). No full Command Panel evolution.
- **Frontend build:** `npm run build` passes (only the pre-existing chunk-size advisory).

## 9. Tests
All run from `backend-logic/`.

| Test | Result |
|---|---|
| `collectionAtlasCommandsContract.mjs` (new) | 57/57 ✅ |
| `collectionAtlasResourcePackContract.mjs` (new) | 24/24 ✅ |
| `collectionAtlasCatalogCompilerContract.mjs` (flipped negatives) | 97/97 ✅ |
| `collectionAtlasBackendWiringContract.mjs` (flipped forbidden-guard) | 17/17 ✅ |
| `collectionAtlasMetadataContract.mjs` | 160/160 ✅ |
| `collectionAtlasFrontendSourceContract.mjs` | 68/68 ✅ |
| `resourcePacksContract.mjs` (6→7 + atlas assertions) | 55/55 ✅ |
| `readerMetadataContract.mjs` | 59/59 ✅ |
| `showcaseMetadataContract.mjs` | 106/106 ✅ |
| `showcaseBackendWiringContract.mjs` | 8/8 ✅ |
| `readerCatalogCompilerContract.mjs` | 66/66 ✅ |
| `showcaseCatalogCompilerContract.mjs` | 63/63 ✅ |
| `showcaseCommandsContract.mjs` | 45/45 ✅ |
| `cd rora-frontend && npm run build` | ✅ built in ~22s |
| `git diff --check` | ✅ clean |
| `node --check` on changed pure-JS + new .mjs | ✅ all OK |

## 10. Acceptance Gates
| # | Gate | Status |
|---|---|---|
| 1 | Required docs/reports read | ✅ |
| 2 | Current repo source inspected before edits | ✅ |
| 3 | `collectionAtlasCommands.js` exists | ✅ |
| 4 | `collection_atlas` provider registered | ✅ |
| 5 | Recipe label map includes Collection Atlas | ✅ |
| 6 | All 8 command IDs exist | ✅ |
| 7 | Command actions match block listener action names | ✅ |
| 8 | Role gates match owner/member/viewer expectations | ✅ |
| 9 | Provider dispatches current runtime action pattern | ✅ |
| 10 | `COLLECTION_ATLAS_RUNTIME_ACTION` exists | ✅ |
| 11 | `verseNav.jsx` handles Collection Atlas runtime action | ✅ |
| 12 | Runtime bridge dispatches `rora:collection-atlas-action` | ✅ |
| 13 | Block receives command actions (source/test proof) | ✅ |
| 14 | Reader/Showcase command bridges unchanged | ✅ |
| 15 | Setup task keys remain the seven required keys | ✅ |
| 16 | Setup completion idempotent/duplicate-safe | ✅ |
| 17 | Data-backed setup completion works where data exists | ✅ |
| 18 | `import-starter-kit` tied to real pack import | ✅ (provenance-backed) |
| 19 | `collection-atlas-starter-kit` exists | ✅ |
| 20 | Pack placement is `verse.library` | ✅ |
| 21 | Pack default visibility is `owner_only` | ✅ |
| 22 | Pack uses only text/link items | ✅ (text-only) |
| 23 | Required starter item keys exist | ✅ |
| 24 | Resource Pack registry tests pass | ✅ |
| 25 | Resource commands reused, not duplicated | ✅ |
| 26 | No new Resource Core scope | ✅ |
| 27 | No SQL/migrations/tables/routes/share types | ✅ |
| 28 | No saved import | ✅ (documented as deferred) |
| 29 | No legacy board import | ✅ |
| 30 | No Variant Layer implementation | ✅ |
| 31 | Collection Atlas metadata/backend tests pass | ✅ |
| 32 | Collection Atlas catalog/compiler tests pass | ✅ |
| 33 | Collection Atlas frontend/source tests pass | ✅ |
| 34 | Reader/Showcase regression tests pass | ✅ |
| 35 | Frontend build passes | ✅ |
| 36 | `git diff --check` passes | ✅ |
| 37 | Phase 4 report written | ✅ (this file) |
| 38 | Phase 5 handoff included | ✅ (§13) |

## 11. Known Deferrals
- **Live E2E / fresh-user UX:** Phase 5 (real verse: build → create/edit entries → feed round-trip → source cabinet → cross-role resource access → share/focus route → commands open the right views → setup completes honestly → starter kit imports into `verse.library` → zero residue).
- **Saved import** and **legacy board import:** deferred (a starter item documents this to the owner).
- **Section-level share**, **drag/drop ordering**, **Variant Layer / permission-model evolution**, **full Command Panel evolution**: out of scope.
- **User-authored packs / marketplace:** unchanged system-wide deferral.

## 12. Risks / Watch Items
| Severity | Item | Note / mitigation |
|---|---|---|
| Low | `import-starter-kit` completion depends on `metadata.provenance` reaching the frontend | Verified: `shapeResource` includes `metadata`; the resource-pack contract asserts provenance is stamped. Confirm live in Phase 5. |
| Low | `add-atlas-description` / `share-atlas` remain acknowledgement-backed | By design (no analytics table in scope); consistent with Showcase/Reader. Documented in §5. |
| Low | `open-sources`/`add-source` assume `verse.library` resources resolve for the viewer | Resource Core remains the permission authority; commands are intent-only. Verify cross-role visibility live in Phase 5. |
| Info | Command Panel capabilities for `collection_atlas` enable `recipe/resources/setup/navigation` | Confirmed by catalog/compiler contract; provider groups line up with enabled capability families. |

## 13. Phase 5 Handoff Packet
- **Recipe:** `boards_collections.collection_atlas`. Default surface `board`; full-bleed block `collectionAtlasBlock.jsx` (chrome-less via `SELF_VERSE_BLEED_BLOCKS`).
- **Commands:** provider `collectionAtlasCommands.js` (8 intents) → `COLLECTION_ATLAS_RUNTIME_ACTION` → `verseNav.jsx` → `rora:collection-atlas-action` window event → block view switch. `add-source` reuses global Resource Core create flow.
- **Setup:** 7 tasks; 6 data/provenance-backed, `share-atlas` ack-backed; persisted via `POST /verses/:id/setupTasks/:key/done` (owner-only upsert). `import-starter-kit` completes only on real pack-import provenance.
- **Resource pack:** `collection-atlas-starter-kit` (7 text `owner_only` items, `verse.library`) — import via the standard Command Panel Resources "Import starter pack" flow; imported rows are owner-only and hidden from members.
- **What to prove live (real verse):** builder/create flow → recipe/variant/starter compile → create/edit atlas entries → metadata round trip → feed list/item projection → source cabinet over Resource Core → resource access across owner/member/visitor → share/focus route → each command opens the correct view → setup tasks complete honestly (esp. `import-starter-kit` after a real import) → starter kit lands in `verse.library` → **zero DB/storage residue** after cleanup.
- **Guardrails:** no new architecture unless live proof reveals a true blocker; fix live bugs surgically; do not rework the block's visual surface, the metadata contract, or catalog/compiler.
- **Precedent proofs to mirror:** Showcase Phase 5/6 and Reader Phase 4/5 live-E2E reports (self-cleaning probes; multi-member gate — see the self-verse verification-gap lesson).
