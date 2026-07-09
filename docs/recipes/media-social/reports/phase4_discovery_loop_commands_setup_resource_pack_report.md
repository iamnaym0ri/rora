# Discovery Loop Phase 4 — Commands / Setup / Resource Pack Report

## 0. Context

- **Date:** 2026-07-07
- **Executor:** Claude Code (Opus 4.8)
- **Branch:** `main`
- **Commit (base):** `e9d0094f` (working tree; Phase 3 + Phase 4 changes uncommitted)
- **Scope:** Operational wiring only for `media_social.discovery_loop` — command provider, recipe-registry registration, runtime command bridge (`verseNav` + block listener), data-backed setup completion verification, and the actual `discovery-loop-starter-kit` Resource Pack. **No** self-verse signal tables, **no** vector/media-feature tables, **no** adaptive ranking, **no** Python worker change, **no** new Resource Core scope, **no** new/video resource type, **no** live multi-member E2E, **no** UI redesign, **no** adaptive/personalization copy.
- **Files changed (this phase):**
  - `rora-frontend/src/commands/providers/discoveryLoopCommands.js` — **new**, the recipe command provider (11 commands).
  - `rora-frontend/src/commands/providers/recipeProviderRegistry.js` — registered `discovery_loop → discoveryLoopCommands` + `RECIPE_LABELS.discovery_loop = "Discovery Loop"`.
  - `rora-frontend/src/verseNav.jsx` — added the `DISCOVERY_LOOP_RUNTIME_ACTION` → `rora:discovery-loop-action` bridge case; recompacted the recipe focus guard to one line (functionally identical, keeps the Showcase one-line-regex contract green while carrying `discovery_loop`).
  - `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx` — added the `rora:discovery-loop-action` listener (with cleanup), the `goToLane` / `openMediaLibrary` / `importStarterKit` / `featureActiveMedia` handlers, and two render-synced refs (`signalsRef` / `activeSignalRef`) so the stable listener can read live state safely.
  - `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js` — added the `discovery-loop-starter-kit` official pack.
  - `backend-logic/tests/discoveryLoopCommandsContract.mjs` — **new**, 88-assertion command/bridge/setup/safety/copy contract.
  - `backend-logic/tests/discoveryLoopResourcePackContract.mjs` — **new**, 29-assertion pack preview/import/rollback contract.
  - `rora-frontend/tests/visual/discovery-loop-phase4.spec.ts` — **new**, 6-test real-runtime command-bridge Playwright proof.
  - `backend-logic/tests/resourcePacksContract.mjs` — bumped the pack-count assertion 7 → 8 and added a `getPack("discovery-loop-starter-kit")` resolve assertion.
  - `backend-logic/tests/discoveryLoopBackendWiringContract.mjs` — flipped the stale Phase-1-negative "no starter pack" assertion → Phase-4 positive.
  - `backend-logic/tests/discoveryLoopCatalogCompilerContract.mjs` — flipped the two stale Phase-3-negative assertions (command-provider registration; starter-pack registry item) → Phase-4 positives; kept the Python-worker-untouched assertion.
  - `docs/recipes/media-social/reports/phase4_discovery_loop_commands_setup_resource_pack_report.md` — this report.
- **Tests run:** see §8. Headline: `discoveryLoopCommandsContract` 88/88, `discoveryLoopResourcePackContract` 29/29, DL Phase 1/2/3 (241 + 21 + 99 + 158) all green, `resourcePacksContract` 56/56, `resourcePackFileBackedContract` 32/32, Reader/Showcase/Collection Atlas/Builder all green, frontend `commandRegistry.contract` 153/153, `vite build` clean, `discovery-loop-phase4.spec` 6/6, `discovery-loop-phase3.spec` 17/17.

---

## 1. Executive Verdict

- **Overall verdict:** 🟢 **GREEN**
- **Command provider status:** GREEN — `discoveryLoopCommands.js` exists, registered for `discovery_loop`, 11 real commands, all dispatch `DISCOVERY_LOOP_RUNTIME_ACTION` with a wired action; no fake adaptive command.
- **Runtime bridge status:** GREEN — `verseNav` forwards `DISCOVERY_LOOP_RUNTIME_ACTION` → `rora:discovery-loop-action`; the block listens, handles all 11 actions, no-ops unknowns, and cleans up on unmount (real-runtime proven).
- **Setup completion status:** GREEN — the seven required setup keys are data-backed where possible (media post / interest tags / prompt-drop / featured-pinned / first resource) via the existing `COMPLETE_SETUP_TASK` intent + a persisted-set dedupe (idempotent); the two non-derivable tasks (`add-loop-description`, `share-loop`) use the existing acknowledgement path; owner-only enforcement preserved (backend-authoritative).
- **Resource Pack status:** GREEN — `discovery-loop-starter-kit` exists, compatible with `media_social.discovery_loop`, `verse.library`-only, existing types only (3 × `text` + 1 × `link`), no new scope, no video/file bytes; previews/imports/rolls-back deterministically through the existing Cross-Verse Resource Pack service.
- **Feature/pin safety status:** GREEN (hardened) — the `feature-media` command only features a post **currently open in the gated detail AND still present in the loaded, viewable feed**; with no active post it opens the Featured lane and mutates nothing; the frontend mutation stays `canManage`-gated and the backend independently re-gates manager role + the manifest guard. Clearing flags on moderation removal remains a documented Phase 5 / moderation-hook follow-up (unchanged from Phase 1 §9).
- **Copy honesty status:** GREEN — no forbidden adaptive/personalization copy in any command, label, keyword, action, or pack resource; contract + Playwright both scan for the ban.
- **Regression status:** GREEN — DL Phase 1/2/3, Reader, Showcase, Collection Atlas, base `media_social`, Resource Core, command system, and setup system all pass.
- **Phase 4A readiness:** ✅ Ready. The loop is fully operable through the platform's command/setup/resource controls with zero adaptive surface area; Phase 4A can now build the generic self-verse signal foundation before any durable hide/not-interested/adaptive claim.

---

## 2. What Was Implemented

- **Command provider** (`discoveryLoopCommands.js`): 11 commands built on the shared provider contract (`buildCommands(ctx) → loose command objects`), each carrying `intent: "DISCOVERY_LOOP_RUNTIME_ACTION"` and a `payload.action` that matches a case in the block's bridge switch. Modeled directly on `collectionAtlasCommands.js` / `readerCommands.js`.
- **Registry registration**: `RECIPE_COMMAND_PROVIDERS.discovery_loop` + `RECIPE_LABELS.discovery_loop = "Discovery Loop"`. `getRecipeCommandProvider("discovery_loop")` (case-insensitive) resolves; the label never returns `aesthetic_club`.
- **Runtime bridge**: `verseNav.jsx` gains a `DISCOVERY_LOOP_RUNTIME_ACTION` case that re-dispatches the action as a `rora:discovery-loop-action` `CustomEvent` (guarded on `typeof window`, empty-action no-op) — the identical honest-bridge pattern used by Reader / Showcase / Collection Atlas.
- **Block action handling**: `DiscoveryLoopBlock` adds a single `useEffect` window listener that maps each action to an existing safe path (`openCompose`, `goToLane`, `featureActiveMedia`, `openMediaLibrary`, `setView("setup")`, `shareLoop`, `importStarterKit`), ends the switch with `default: break;`, and removes the listener on cleanup. Two refs (`signalsRef`, `activeSignalRef`) are synced each render so the stable listener never re-subscribes on data churn and reads live feed/active-post state.
- **Setup completion**: verified the existing data-backed derivations (`add-first-media-post`, `choose-interest-tags`, `create-first-prompt-label`, `feature-first-post`, `add-first-resource`) fire once each through `COMPLETE_SETUP_TASK` behind a `persistedSetupRef` dedupe; `add-loop-description` + `share-loop` use `markAck` (acknowledgement) — no click-only optimism for data-backed tasks.
- **Resource Pack**: `discovery-loop-starter-kit` — `Loop posting guide` (text), `Prompt ideas` (text), `Source and credit checklist` (link, placeholder guidance URL), `Signal Room rules` (text). `members` visibility (no private-by-default), `verse.library` placement only, validated once at module load.
- **Resource Core integration**: `open-media-library` and `import-starter-kit` reuse the global Resource Core Command Panel flow (`OPEN_COMMAND_PANEL` → Resources browse / `resourceAction: "importPack"`). No resource CRUD is duplicated inside the loop provider.
- **Feature/pin safety hardening**: see §7.
- **Tests**: two new backend contracts + one new Playwright spec; three stale negative contracts flipped to Phase-4 positives; one pack-count assertion bumped.

---

## 3. Command Provider

| Command ID | Label | Role gate | Runtime action | Behavior |
|---|---|---|---|---|
| `discovery-loop:new-media-post` | New media post | owner | `new-media-post` | opens the composer |
| `discovery-loop:open-discover` | Open Discover | all (route access) | `open-discover` | lane → Discover |
| `discovery-loop:open-featured` | Open Featured | all | `open-featured` | lane → Featured |
| `discovery-loop:open-fresh` | Open Fresh | all | `open-fresh` | lane → Fresh |
| `discovery-loop:open-prompts` | Open Prompts | all | `open-prompts` | lane → Prompt |
| `discovery-loop:open-signals` | Open Signals | all | `open-signals` | lane → Signals |
| `discovery-loop:feature-media` | Feature media | mod+ | `feature-media` | feature active post (safe) or open Featured lane |
| `discovery-loop:open-media-library` | Open media library | member+ | `open-media-library` | opens Resource Core browse |
| `discovery-loop:view-setup` | View setup | owner | `view-setup` | opens the setup panel |
| `discovery-loop:share-loop` | Share loop | all | `share-loop` | copies the verse-level `/feed` link |
| `discovery-loop:import-starter-kit` | Import starter kit | owner | `import-starter-kit` | opens the Resource Pack import flow |

- **Gating** (via `commandNormalize.filterByRole`, hierarchy owner > mod > member > visitor): owner-only = new-media-post / view-setup / import-starter-kit; mod+ = feature-media; member+ = open-media-library; the five transparent lanes + share-loop have no `requiredRole` (route-access safe). Disabled commands stay visible with a reason rather than vanishing (platform convention).
- **Capability gating:** `resources:false` drops `open-media-library` + `import-starter-kit` (keeps lanes/share/new-media-post/feature-media); `setup:false` drops `view-setup`.
- **Forbidden commands avoided:** none of `open-for-you`, `personalize-feed`, `tune-algorithm`, `adaptive-mode`, `find-similar`, `vector-search`, `train-taste`, `recommend-for-you` exist — asserted. No banned copy appears in any id/label/description/keyword/action.
- **Reuse:** the provider never re-implements `resources:*` management ids and never emits `OPEN_COMMAND_PANEL` directly (the block bridges resource actions).

---

## 4. Runtime Bridge

- **Event name:** `rora:discovery-loop-action` (payload `{ action, recipe: "discovery_loop", source: "command-panel" }`).
- **Intent:** `DISCOVERY_LOOP_RUNTIME_ACTION`.
- **verseNav changes:** one new `case "DISCOVERY_LOOP_RUNTIME_ACTION"` that trims `payload.action`, no-ops on empty/SSR, and re-dispatches the `CustomEvent`. Reader / Showcase / Collection Atlas bridges remain present and unchanged.
- **Block listener:** one `useEffect` adds `window.addEventListener("rora:discovery-loop-action", handler)` and returns `removeEventListener`. The switch handles all 11 actions; `default: break;` makes an unknown action a silent no-op.
- **Cleanup behavior:** proven at runtime — after navigating away, `.dl` unmounts and firing the loop action hits no handler and throws nothing (`discovery-loop-phase4.spec` "listener is cleaned up…"). Deps are stable callbacks + refs, so no duplicate listeners accrue on data changes.
- **Unknown-action behavior:** proven at runtime — firing `totally-unknown-action-xyz` and `""` leaves the current lane unchanged and produces no page error.

---

## 5. Setup Completion

- **Task keys (7, from the Phase 2 compiler `firstRunTasks`):** `add-loop-description`, `add-first-media-post`, `choose-interest-tags`, `create-first-prompt-label`, `feature-first-post`, `add-first-resource`, `share-loop`.
- **Data-backed completion rules** (`derivedSetup`, TRUE only when the loop's real data satisfies it):
  - `add-first-media-post` — ≥ 1 visible post with `metadata.discoveryLoop.kind === "media_post"` (feed length ≥ 1).
  - `choose-interest-tags` — some post has non-empty `interestTags`/`tags`.
  - `create-first-prompt-label` — some post has `promptKey`/`promptLabel`/`dropKey`/`dropLabel`.
  - `feature-first-post` — some post has `featured === true` or `pinned === true`.
  - `add-first-resource` — Resource Core `verse.library` has ≥ 1 resource **or** a post has non-empty `resourceIds` (a completed `discovery-loop-starter-kit` import satisfies this because the four rows land in `verse.library`).
- **Acknowledgement fallback** (documented gaps, not faked): `add-loop-description` and `share-loop` are not reliably derivable from feed data alone, so they complete through the existing `markAck` → `COMPLETE_SETUP_TASK` acknowledgement path (owner action), mirroring the Collection Atlas precedent — no click-only optimism for the data-backed tasks.
- **Persistence path:** the block emits the generic `COMPLETE_SETUP_TASK` intent (the same one Atlas uses), which the platform persists via `POST /verses/:id/setupTasks/:taskKey/done` → `verse_setup_tasks`. No new setup table is introduced.
- **Owner-only enforcement:** preserved — the completion effect early-returns unless `canManage`, and the backend remains the authority for the persistence endpoint.
- **Idempotence:** `persistedSetupRef` seeds from already-persisted rows and adds each key on first emit, so a task is completed at most once per session and re-paints never re-emit.

---

## 6. Resource Pack

- **Slug:** `discovery-loop-starter-kit` (version `1.0.0`, status `active`, `sourceType: "official"`).
- **Resources (4):**
  1. `loop-posting-guide` — **text** — how to post media, prompts, tags, and sources.
  2. `prompt-ideas` — **text** — a handful of reusable prompt/drop examples.
  3. `source-credit-checklist` — **link** — placeholder guidance URL (`rora.example`, same pattern as the shipped Open Hours / Hearth kits) + a reminder to credit references/sources.
  4. `signal-room-rules` — **text** — community tone/safety guidance (with a transparent, non-adaptive ranking note).
- **Compatibility:** `compatibleArchetypes: ["media_social"]`, `compatibleRecipeKeys: ["discovery_loop"]` — compatible with `media_social.discovery_loop`, incompatible with `collection_atlas` and with a recipe-less verse (asserted).
- **Placement:** every item declares exactly one `verse.library` placement → resolves to Resource Core scope `verse` / scope_id `null`. **No new scope.**
- **Types/visibility:** existing Resource Core types only (`text` + `link`); **no** `file`/`image`/`pdf`/**video**, **no** `asset` bytes, **no** signed-URL content. `members` visibility (no private-by-default).
- **Preview/import/rollback behavior:** preview resolves 4 verse-scope placements with `canImport: true`; owner import creates 4 local resources (3 text + 1 link) + 4 `verse.library` links with `provenance.source_pack_slug` stamped; a member import is `FORBIDDEN`; a second import is `alreadyImported` with zero new rows (the service's compensating rollback path is also exercised by the shared file-backed contract). All run network-free through the existing pack service.
- **No new scope/type guarantee:** asserted in `discoveryLoopResourcePackContract.mjs` (`verse.library` only; types ⊆ {text, link}; no `video`; no asset).

---

## 7. Feature / Pin Safety

- **Manager-only behavior:** the `feature-media` command is `mod+` gated; the block's `patchSignalMeta` (pin/feature mutation) early-returns unless `canManage`; the backend independently re-gates the manager role + the manifest guard on `featured`/`pinned`/`sortIndex` (Phase 1). Phase 4 did **not** weaken any of this.
- **Removed / quarantined / inaccessible protections:** `featureActiveMedia` only mutates when the target is **currently open in the gated detail** AND **still present in the loaded, viewable feed** (`signalsRef.current.some(x => x.id === s.id)`). Because the feed and the `/verses/feed/item` fetch are both visibility-gated, the frontend structurally cannot feature a post the viewer can't see; a post pulled from the feed after a moderation removal simply isn't in the set, so the command declines and opens the Featured lane instead of mutating. With no active post it also opens the Featured lane + owner guidance — never a blind mutation.
- **Remaining moderation-hook follow-up:** **clearing** `featured`/`pinned` when a post is later removed/quarantined belongs to the server-side moderation hooks, not a frontend command. That remains a documented **Phase 5 / moderation-hardening** follow-up (unchanged from Phase 1 §9). Phase 4 does not add an unsafe mutation to force it.

---

## 8. Tests

### Added
- **`backend-logic/tests/discoveryLoopCommandsContract.mjs`** (88 assertions) — provider registration + label; the 11 command ids (no extras); every command → `DISCOVERY_LOOP_RUNTIME_ACTION` + a wired action; specific action mappings; **no forbidden adaptive command/action/copy/keyword**; no duplicated global resource ids / no direct `OPEN_COMMAND_PANEL`; owner/mod/member/visitor role gating; `resources:false` / `setup:false` capability gating; **source-level bridge proof** (block listens + cleans up + handles all 11 + default no-op; verseNav forwards); **feature/pin safety proof** (active-and-present-only + Featured-lane fallback + `canManage` mutation gate); focus-guard + mount-capture regression guards; **setup proof** (COMPLETE_SETUP_TASK, `persistedSetupRef` dedupe, all seven `onTaskClick` keys, data-backed derivations, `markAck` fallback); Reader/Showcase/Atlas providers + bridges unchanged.
- **`backend-logic/tests/discoveryLoopResourcePackContract.mjs`** (29 assertions) — registry identity + item shape (types ⊆ {text, link}, no video, verse.library-only, no asset, members visibility, required keys, unique keys, link-has-url/text-has-body); re-validation; **copy honesty** (no banned words in title/description/body/url); compatibility policy; **real preview/import/rollback** through the existing pack service on an in-memory db (owner import → 4 rows + 4 links; provenance stamped; member `FORBIDDEN`; second import `alreadyImported`; rows visible to members).
- **`rora-frontend/tests/visual/discovery-loop-phase4.spec.ts`** (6 tests) — real mounted block + real compiled manifest, mocked network: lane actions switch to Featured/Fresh/Signals/Prompt/Discover with correct tile counts + active lane; `new-media-post` opens the composer; `view-setup` opens the setup panel; `feature-media` with no post open falls back to the Featured lane + guidance toast with no page error; `share-loop` copies the loop link; an unknown/empty action safely no-ops without crashing; the listener is cleaned up after unmount (no leaked handling).

### Results (all pass)
| Suite | Result |
|---|---|
| `discoveryLoopCommandsContract` | **88/88** |
| `discoveryLoopResourcePackContract` | **29/29** |
| `discoveryLoopMetadataContract` (P1) | 241/241 |
| `discoveryLoopBackendWiringContract` (P1) | 21/21 |
| `discoveryLoopCatalogCompilerContract` (P2) | 99/99 |
| `discoveryLoopFrontendSourceContract` (P3) | 158/158 |
| `resourcePacksContract` | 56/56 |
| `resourcePackFileBackedContract` | 32/32 |
| `collectionAtlasCommandsContract` | 57/57 |
| `collectionAtlasResourcePackContract` | 24/24 |
| Reader (catalog/metadata/work-adapter) | 66 + 59 + 26 |
| Showcase (commands/catalog/metadata/wiring/work-adapter) | 45 + 63 + 106 + 8 + 37 |
| Builder (catalog/consistency/preview/soft-presence) | 591 + 99 + 56 + 209 |
| frontend `commandRegistry.contract` | 153/153 |
| frontend `resourcePacks.contract` | 31/31 |
| `vite build` | clean (exit 0) |
| `eslint` (changed frontend files) | 0 errors / 0 warnings |
| `discovery-loop-phase4.spec` (Playwright) | **6/6** |
| `discovery-loop-phase3.spec` (Playwright regression) | 17/17 |

### Known environmental notes
- `npm --prefix backend-logic test` retains the pre-existing `backend-logic/migrations/` ENOENT documented in Phase 1/2/3 — unrelated to this change. Individual contracts were run directly with `node`.

### Untested areas (by design for Phase 4)
- Live multi-member E2E against a real prod `discovery_loop` verse (Phase 5). Like/save write mutations remain intentionally unwired (Phase 3 §10).

---

## 9. Regressions Checked

- **Discovery Loop Phase 1** — metadata (241) + backend wiring (21) green; the one Phase-1-negative pack assertion was flipped to a Phase-4 positive (pack now exists).
- **Discovery Loop Phase 2** — catalog/compiler (99) green; the two Phase-3-negative assertions (command provider registration; starter-pack registry item) were flipped to Phase-4 positives; the Python-worker-untouched assertion still holds.
- **Discovery Loop Phase 3** — frontend source contract (158) green; the real-runtime Phase 3 spec (17/17) still passes with the additive block changes.
- **Reader / Showcase / Collection Atlas** — command, catalog, metadata, wiring, and work-adapter contracts all green; the Showcase one-line focus-guard regex is green again after recompacting the guard.
- **Base `media_social`** — untouched; the loop block/commands/pack only apply under a compiled `discovery_loop` manifest.
- **Resource Core** — `resourcePacksContract` (56) + `resourcePackFileBackedContract` (32) green after the 7 → 8 pack-count bump.
- **Command system** — frontend `commandRegistry.contract` (153) green; the new provider composes cleanly through the registry.
- **Setup system** — the block reuses the existing `COMPLETE_SETUP_TASK` intent + `verse_setup_tasks`; no setup schema change.

---

## 10. Deferrals

Explicitly **not** implemented in Phase 4 (correctly out of scope):
- Self-verse signal foundation (`self_verse_signal_events`, `self_verse_interest_profiles`, `self_verse_target_signal_stats`).
- Vector / media-feature foundation (`self_verse_target_features`, `self_verse_media_clusters`).
- Generic KNN; clustering; adaptive ranking.
- Python embedding worker changes.
- Live multi-member E2E; production rollout.
- New Resource Core scope; new / video resource type.
- Like/save write mutations (still deferred from Phase 3).

---

## 11. Risks / Follow-Ups

- **Phase 4A must build the generic self-verse signal foundation** before any durable hide / not-interested / adaptive claim. Until then the loop must stay transparent (the copy ban + contracts enforce this).
- **Phase 4B must build the generic vector / media-feature foundation** before any similarity / "find similar" / adaptive-ranking claim.
- **Phase 5 must provide the live multi-member E2E** — per `self-verse-verification-gap`, in-memory + real-runtime-mocked proofs are strong but not a substitute for a live prod `discovery_loop` verse test (member import visibility, real setup-task persistence, real feature/pin round-trip, real share link).
- **Moderation-hook feature/pin clearing** — clearing `featured`/`pinned` on a post's removal/quarantine remains a server-side moderation-hook follow-up (Phase 5 / moderation hardening); Phase 4 hardened the command path so it never *applies* a flag to an inaccessible post, but does not add the removal-time *clear*.

---

## 12. Final Recommendation

- **Phase 4 is 🟢 GREEN.** All 25 acceptance-gate items are satisfied: `discoveryLoopCommands.js` exists and is registered for `discovery_loop`; the ten required commands (plus the optional, cleanly-wired `import-starter-kit`) exist and are role-gated; no fake adaptive command exists; `verseNav` forwards the runtime action and the block handles all actions safely with unknown-action no-op and listener cleanup; setup completion exists for the seven tasks, is data-backed or explicitly acknowledged, idempotent, and owner-only; `discovery-loop-starter-kit` exists, is `media_social.discovery_loop`-compatible, `verse.library`-only, existing-types-only, and previews/imports through the existing systems with no new scope and no video type; feature/pin paths never knowingly apply to removed/quarantined/inaccessible posts; no forbidden adaptive copy appears; Phase 1/2/3 + Reader/Showcase/Collection Atlas/base `media_social` regressions pass; this report exists and gives a clear readiness verdict.
- **Phase 4A can start.**
- **No blueprint correction required** — the recipe now has a full operational control surface with zero adaptive surface area, exactly as the blueprint's transparent-loop contract intends. The two flipped Phase-2/3 negatives and the pack-count bump are the only test-authority updates, each mirroring the established "flip the stale negative when the later phase ships it" convention.
