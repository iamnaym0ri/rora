# Channel Hub — Creator Layout Selection and Real-Verse Activation

**Execution key:** `channel_hub_creator_layout_selection_real_verse_activation`
**Executor:** Claude Code (Opus 5)
**Date:** 2026-08-14
**Recipe:** `chat_community.channel_hub/1`
**Brief:** `docs/parking2.md`

---

## 1. Executive verdict

**GREEN / REAL_VERSE_LAYOUT_SELECTION_ACTIVE**

The current Creator can create a real Channel Hub Verse using any of the three
registered Channel Hub layouts. The server validates the selection and durably
owns it; the real runtime preserves it across navigation, reload and a fresh
page; existing Verses with no stored value remain canonical; Design Studio
remains appearance-only; and Creator V2 refinement is the only deferred
selection work.

| User-facing label | Semantic layout id | Status |
| --- | --- | --- |
| Switchboard | `channel_hub.layout.switchboard.v1` | canonical default |
| Stage Forward Rail | `channel_hub.layout.stage_forward_rail.v1` | alternative A |
| Community Map | `channel_hub.layout.community_map.v1` | alternative B |

**No migration was required and none was authored.** The durable coordinate is a
namespace inside the pre-existing `verse_recipe_instances.runtime_flags` jsonb
column, written by the pre-existing atomic creation RPC in the same transaction
that writes the Verse. No new table, column, RPC, permission, public endpoint or
second authority exists.

Headline numbers: **24/24** new real-Verse browser certification tests,
**26/26** server adversarial/parity contract assertions, **11/11** Postgres
creation-transaction proofs, **9/9** existing Creator browser tests, **84/84**
alternative-layout certification, **64/64 + 138/138** canonical Switchboard
regression floor, **59/59** Design Studio Channel Hub suites, **33/33** Channel
Hub frontend contract files, a clean production build, and a bundle proven free
of every fixture marker.

One pre-existing failure was found, proven to predate this work, and then
repaired at the owner's instruction — `designStudioR5RuntimeProjection` is now
**28/0** (§14.4). **The whole scoped gate is green.**

---

## 2. Branch, HEAD, dirty-worktree classification and authorization

- Branch: `main`
- HEAD at start and end: `feb320d8` — **no commit was created.**
- **Nothing was committed, pushed, deployed, migrated, applied to any database,
  bound, sealed, or mutated in production.** No live Verse was created.
- Every database assertion in this report ran against a **throwaway embedded
  Postgres**, seeded from the repository's own RPC SQL file.

The worktree was already dirty on arrival. Ownership was classified before any
edit and preserved:

| Path | Owner | Action by this execution |
| --- | --- | --- |
| `docs/instructions.md`, `docs/parking*.html`, `docs/parking2.md`, `docs/parking3.md` | **owner** (supplied artifacts) | untouched |
| `rora-frontend/src/blocks/features/channel-hub/switchboard/**` | **prior execution** (alternative-layouts frontend pass) | untouched |
| `rora-frontend/src/selfVerseCommandLauncher.css` | prior execution | untouched |
| `rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/switchboardContextMount.contract.mjs` | prior execution | untouched |
| `rora-frontend/channel-hub-layouts-harness.html`, `tests/visual/channel-hub-alt-layouts*.spec.ts` | prior execution (fixture-only) | untouched |
| `rora-frontend/src/blocks/features/channel-hub/presentation/**` | prior execution | **extended** (§13) |
| `rora-frontend/src/Verse.jsx`, `.../runtime/SwitchboardRuntime.jsx` | prior execution | **bounded additive hunks** (§13) |
| `backend-logic/**`, `rora-frontend/src/pages/VerseCreatorFlow.jsx`, `rora-frontend/src/index.css` | **clean on arrival — now this execution** | edited / created |

### 2.1 Dirty-worktree discipline

No `git stash`, `git stash pop`, `git reset --hard`, `git clean`, checkout
restoration, rebase or broad staging was performed. Only read-only git commands
(`status`, `diff`, `show`, `ls-files`, `check-ignore`, `rev-parse`, `log`) were
used. Every edit was a bounded patch; every edited path is listed in §13.

### 2.2 `.claude/settings.local.json` cannot enter a commit — verified

The prior execution's stash incident (documented in its own report §2.1) left
that file in an unmerged index state, which it then cleared. Verified here, with
read-only commands and **no mutation required**:

| Check | Result |
| --- | --- |
| `git ls-files --error-unmatch .claude/settings.local.json` | **not tracked** ("did not match any file(s) known to git") |
| `git check-ignore -v .claude/settings.local.json` | **ignored** by `.gitignore:68` |
| `git ls-files -s .claude/` | only `.claude/settings.json`; no entry for the local file |
| `git diff --cached --name-only -- .claude/` | empty — nothing staged |
| `git diff --name-only -- .claude/` | empty — the tracked `settings.json` is unmodified |
| `git ls-files -u` | empty — **no unmerged paths remain anywhere** |

The file is untracked *and* explicitly gitignored, and the index holds no entry
for it, so no `git add`, `git add -A` or `git commit -a` can pick it up. It was
neither edited nor staged by this execution.

---

## 3. Mandatory source gathering

Read before editing: `AGENTS.md`; `docs/parking2.md` (this brief);
`docs/parking3.md` and the prior report
`layouts/channel-hub-alternative-layouts-frontend-implementation-report.md`;
`docs/variant-layer/DECISIONS.md` (D-001…D-040); the whole current Creator
(`src/pages/VerseCreatorFlow.jsx`, `src/verseBuilderCatalog.js`, its CSS block in
`src/index.css`, and `tests/visual/verse-studio.spec.ts`); the complete Verse
creation path (`verseController.js` → `verseService.createVerseInstance` →
`recipeInstanceService` → `verseModel.createVerseWithRecipeInstance` → the RPC
SQL in `backend-logic/scripts/sql/2026-08-04_channel_hub_design_studio_default_binding.sql`);
`channelHub/presentationSelection.js`; the recipe-state projection
(`getVerseRecipeStateHandler`); `verseNav.jsx`'s `recipeState` fetcher; `Verse.jsx`;
`SwitchboardRuntime.jsx`; the whole `presentation/` tree; the Design Studio
default-binding policy; and the existing contract suites that constrain all of
the above.

---

## 4. Recon reader/writer graph (Checkpoint A)

```
VerseCreatorFlow.jsx  (step 3 "Shape how it works")
  → builder_config { …, recipe, variant, mode, recipeStarter, recipeLayout }
  → POST /verses/create        { template_key:"aesthetic_club", builder_config }
      verseController.js:197
      → verseService.createVerseInstance
          compileAndValidate(template_key, builder_config)      (unchanged)
          extractRecipeIdentity({builderConfig, compiledPayload})(unchanged)
          validateChannelHubLayoutSelection(...)                ← NEW, authoritative
          recipeRuntimeFlags = { ...designStudioDefaults, ...channelHubLayoutRuntimeFlags(...) }
          → verseModel.createVerseWithRecipeInstance(recipeIdentity.runtime_flags)
              → RPC create_verse_with_recipe_instance  (ONE transaction)
                  INSERT verses …
                  INSERT verse_recipe_instances (…, runtime_flags)
                  INSERT verse_chat_rooms / verse_chat_channels
          ‖ fallback: createRecipeInstanceForNewVerse({ runtimeFlags })
                  → insertRecipeInstance → same runtime_flags column
          → 201 { verse: { …, layoutKey } }                     ← server-projected truth

GET /verses/:id/recipeState  (the canonical authenticated Verse bootstrap)
  → getVerseRecipeStateHandler
      out.presentationKey = projectRecipeStatePresentation(instance)   (unchanged)
      out.layoutKey       = projectRecipeStateLayout(instance)         ← NEW
  → verseNav.jsx `recipeState`
      → Verse.jsx    .verse-surface[data-channel-hub-layout=<launcherKey>]
      → SwitchboardRuntime.jsx  layoutId={channelHubLayoutIdFromProjection(recipeState?.layoutKey)}
          → ChannelHubPresentationHost
              → channelHubLayoutRegistry (fixed allowlist, static imports)
                  → exactly one of SwitchboardLayoutRoot | StageRailLayoutRoot | CommunityMapLayoutRoot
```

### 4.1 Every reader/writer of `verse_recipe_instances.runtime_flags`

| Site | Direction | Effect of this execution |
| --- | --- | --- |
| `recipeInstanceService.insertRecipeInstance({runtimeFlags})` | write | unchanged signature; now receives a composed object |
| `verseService.createVerseInstance` (RPC + fallback) | write | composes the layout namespace into `recipeRuntimeFlags` |
| `verseService.migrateVerseRecipeHandler` (canonical + legacy lanes) | write | carries a Channel Hub layout forward (§9) |
| RPC `create_verse_with_recipe_instance` | write | **unchanged** — it already persisted `p_recipe_identity.runtime_flags` |
| `designStudioBindingService` / binding lifecycle | read+write | unchanged; its sibling-retention is already proven by `designStudioBindingLifecyclePgProof` |
| `channelHub/presentationSelection.js` | — | deliberately does **not** read `runtime_flags`; unchanged |
| `summarizeRecipeInstanceForPublic` | projection | unchanged — raw `runtime_flags` is still never exposed |
| `channelHub/layoutSelection.js` | read | **new**, the only layout reader |

---

## 5. The chosen durable field, and why it is canonical

```
verse_recipe_instances.runtime_flags.channelHub.layoutId  (jsonb)
```

1. **It is the recipe instance's own coordinate.** Layout is structural
   configuration of a recipe instance, exactly like `variant_key`,
   `mode_key` and `starter_key`, and it is scoped to one Verse's one active
   instance.
2. **It is already written atomically.** The RPC
   `create_verse_with_recipe_instance` has persisted
   `p_recipe_identity.runtime_flags` in the same transaction as the Verse row
   since `2026-08-04`. No SQL change was needed; the function's signature,
   grants, `SECURITY DEFINER` posture and search-path pin are untouched.
3. **Sibling namespaces are an established, tested pattern.** Design Studio
   already owns `runtime_flags.designStudio`, and
   `designStudioBindingLifecyclePgProof.mjs` already asserts that the binding
   writer preserves unrelated sibling keys.
4. **It reaches both writers through one composition point.**
   `recipeRuntimeFlags` feeds the RPC path and its sequential fallback, so there
   is no second writer.
5. **It is invisible to every other recipe.** `channelHubLayoutRuntimeFlags`
   returns `{}` for any identity that is not exactly
   `chat_community.channel_hub/1`, for predefined and synthetic instances, and
   for non-active instances — the same gating posture
   `defaultDesignStudioRuntimeFlagsForRecipeInstance` uses.

### 5.1 Migration verdict

**NO MIGRATION.** Proven mechanically in `channelHubLayoutCreationPgProof.mjs`:
after applying the repository's own RPC SQL, the schema contains **zero**
functions, tables or columns matching `%layout%`, and `runtime_flags` is the
pre-existing `jsonb` column. No new RPC, permission, grant, RLS policy, public
endpoint or authority was added.

---

## 6. The semantic allowlist and its validation boundaries

### 6.1 One vocabulary, two hardcoded copies, one parity test

The repository has no single cross-app package: `backend-logic/` and
`rora-frontend/` are separate ESM apps, and the existing shared logic
(`designStudio/core/**`) is hand-mirrored rather than imported across the
boundary. The established repository pattern for exactly this problem is
`channelHubProfileContractParity.mjs`: *the frontend keeps its own hardcoded copy
of every vocabulary, because it must not trust a value merely because the server
sent it, and a contract test makes divergence impossible.*

This execution follows that pattern:

| Side | Module | Holds |
| --- | --- | --- |
| server | `backend-logic/verseArch/channelHub/layoutSelection.js` | ids, canonical default, labels/summaries, validation, runtime-flag composition, fail-closed read |
| client | `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js` | ids, canonical default, labels/summaries — **data only**, zero imports |
| parity | `backend-logic/tests/channelHubLayoutSelectionContract.mjs` | imports both and asserts identical ids, order, labels, summaries and canonical flag |

`channelHubLayoutRegistry.js` now *binds* the catalogue: it maps each catalogued
id to a **static component import**, its focus-recovery selectors and its
launcher key, and throws at module load if a catalogued id has no binding. The
Creator imports only the catalogue, so no presentation module enters the Creator
chunk. Component ownership did not move into the shared vocabulary, and no
dynamic module resolution exists anywhere.

### 6.2 Server validation (authoritative)

`validateChannelHubLayoutSelection({archetypeKey, recipeKey, recipeVersion, requestedLayoutId})`:

| Case | Result |
| --- | --- |
| absent / `null` / `""` on Channel Hub | `ok`, canonical Switchboard |
| absent on any other recipe | `ok`, `layoutId: null` (the field does not exist there) |
| **any** layout on a non-`chat_community.channel_hub/1` identity | `400 channel_hub_layout_requires_the_channel_hub_recipe` |
| non-string (number, boolean, array, object, function, symbol) | `400 channel_hub_layout_must_be_a_string` |
| >96 chars, or not matching `^channel_hub\.layout\.[a-z0-9_]{1,48}\.v[0-9]{1,3}$` | `400 channel_hub_layout_is_malformed` |
| well-formed but not on the exact allowlist | `400 channel_hub_layout_is_not_registered` |
| one of the three exact ids | `ok`, that id |

The shape check runs **before** the allowlist, so a path (`../../../etc/passwd`),
a module specifier (`./layouts/stageRail/StageRailLayoutRoot.jsx`), a URL, a CSS
class (`chx-rail`, `.sbw-shell`), a script payload, a case-变 variant and any
leading/trailing-whitespace variant are all refused as malformed. **No refusal
echoes the submitted value back to the client** (asserted).

Nothing trusts a label, an array position, a role claim, a query parameter,
local storage, a cookie or any client-computed authority: the request body's
`builder_config.recipeLayout` is the *only* client input, and it is compared
against a frozen `Set` of three literals.

### 6.3 Fail-closed read of the durable value

`resolveChannelHubLayoutSelection({instance})`:

```
not an active Channel Hub instance -> null                (coordinate does not apply)
no stored value                    -> canonical Switchboard (compatibility)
a registered value                 -> that value
anything else                      -> "channel_hub.layout.unrecognized"
```

The last case deliberately does **not** repair to canonical — silently healing a
corrupted durable value would hide the fault — and deliberately does **not** echo
the stored bytes. `channel_hub.layout.unrecognized` is a bounded constant that no
frontend registry knows, so the client renders the existing typed
`ChannelHubPresentationUnavailable` surface with **zero** roots mounted. Verified
against a value tampered with by direct `UPDATE` in Postgres, and in a browser.

---

## 7. Creator UX implemented

**Placement.** A `Layout` section inside the existing step 3, *Shape how it
works* — the step that already owns the structural recipe choices (variant,
community size, day-one setup). It renders **only** when the selected recipe
resolves to `channel_hub`, and is reflected in the step 6 launch review before
submission.

**Semantics.** A native `<fieldset>` / `<legend>` radio group with three
`<label>` cards, each wrapping a real `<input type="radio">`. That gives, for
free and correctly: one tab stop for the group, arrow-key roving, a programmatic
group name, a real `checked` state, and no nested interactive controls.

| Label | Copy |
| --- | --- |
| Switchboard | Balanced community wall and conversation stage. *(Default)* |
| Stage Forward Rail | Conversation-forward layout with a compact navigation rail. |
| Community Map | Spatial community overview with a summoned conversation stage. |

No "experimental", "fixture", "harness", filename, hash or internal identifier is
shown. No preview art was built — a clean text-led card selector, as instructed.

**Behaviour.**
- Defaults to Switchboard when the owner changes nothing.
- Choosing any recipe resets the value to canonical, so it can never leak into
  another recipe's payload; the key is omitted entirely from a non-Channel-Hub
  `builder_config`.
- Survives moving backward and forward through the steps.
- Survives a failed submission and its retry.
- A server refusal (`channel_hub_layout_*`) restores the canonical default,
  returns the owner to step 3 and shows the server's own message; because the
  create was rejected, **no Verse exists** and no navigation happens.
- All existing Creator loading, back, cancel, retry, duplicate-submit and draft
  behaviour is unchanged (proven by the untouched `verse-studio.spec.ts`).

**UX floor certified** at 1440 / 1024 / 768 / 390 / 320: no page-level horizontal
overflow (≤2px), exactly three radios with exactly one checked, a programmatic
group label, no nested interactive control, ≥44px card height on coarse
pointers (56px), keyboard-only selection movement, a non-colour selected signal
(a check mark plus a doubled inset border), and **zero serious/critical axe
findings** scoped to the selector.

---

## 8. Creation transaction and idempotency behaviour

- The layout is validated **before** the writer is reached
  (`validateChannelHubLayoutSelection` precedes `createVerseWithRecipeInstance`
  in source order — asserted by contract), so a rejected layout produces a clean
  `400` and **no partially created Verse**. Proven in Postgres: for seven
  distinct rejected selections, the Verse and recipe-instance row counts were
  byte-identical before and after.
- The layout and the Verse commit under the **existing atomic semantics** — one
  RPC call, one transaction. There is no create-then-patch second request.
- `/verses/create` has no idempotency key today; its replay guard is the
  `verses.slug` uniqueness constraint, which is unchanged. Proven: a duplicate
  slug rejects the whole call and leaves no partial Verse and no orphan
  recipe-instance row.
- The ID-first (`D-028`) fail-closed birth path is untouched: the layout is part
  of the same recipe-instance row that path already gates on, so a Verse that
  fails finalization is still left hidden and cleanable, never 201.
- The 201 response now carries `verse.layoutKey`, **read back from the durable
  row** through the same resolver the bootstrap uses — server-projected truth,
  not an echo of the request body.

---

## 9. Recipe migration (bounded, no post-creation editor)

`migrateVerseRecipeHandler` changes a Verse's *recipe identity*, archiving the
old instance and activating a new one. Left alone, that would silently discard an
owner's creation-time layout. This execution carries it forward:

```js
carriedLayoutFlags = channelHubLayoutRuntimeFlags({
  ...newIdentity, layoutId: resolveChannelHubLayoutSelection({ instance: oldInstance }), …
})
```

The value is read from the **outgoing instance's durable flags**, never from the
request body, and `channelHubLayoutRuntimeFlags` drops it unless the *incoming*
identity is Channel Hub and the value is registered. Therefore: migrating away
from Channel Hub clears the coordinate; migrating into Channel Hub from another
recipe starts canonical; a corrupted stored value is not propagated.

This is preservation, not an editor: **no route, command, sheet or Design Studio
control can change a layout after creation.** The legacy migration lane receives
*only* the carried layout — that lane's pre-existing Design Studio runtime-flag
behaviour is deliberately unchanged.

---

## 10. Runtime / bootstrap resolution path

```js
// SwitchboardRuntime.jsx — the ONE production caller
layoutId={channelHubLayoutIdFromProjection(recipeState?.layoutKey)}
```

`channelHubLayoutIdFromProjection` treats **absent** (`undefined`/`null`/`""`) as
the canonical Switchboard and passes everything else through **unchanged**, so
the fixed registry — and only the fixed registry — decides whether a value names
a real root. The container reads no storage, cookie, query parameter, owner
preference, role or viewport, and it names no alternative layout (asserted).

`Verse.jsx` stamps the *same* resolved layout's `launcherKey` as
`data-channel-hub-layout` on `.verse-surface`, via
`channelHubLauncherKeyForLayout(...)` over the *same* registry — so the launcher
anchor and the mounted root cannot disagree. An unresolvable id falls back to the
canonical anchor on purpose: the host is already showing the typed unavailable
surface and the Command launcher is the only way out of a sealed self-verse.

### 10.1 One latent defect corrected

The registry's `launcherKey` for Stage Forward Rail was the string
`"stage_rail"`, while `channelHubLauncherGeometry.js` and
`selfVerseCommandLauncher.css` both use `"stage_forward_rail"`. The field was
dead data in the prior pass (nothing read it), so the mismatch was invisible;
the moment `Verse.jsx` began consuming it, that layout would have shipped an
unanchored Command puck. All three entries now take their key **from**
`CHANNEL_HUB_LAUNCHER_KEY`, and a contract assertion forbids a hand-typed string.

### 10.2 Layout is not viewport-dependent

The projection is the only input; each root owns its documented responsive
recomposition internally. Nothing in the resolution path reads `matchMedia` or a
width.

---

## 11. Existing-Verse compatibility proof

| Case | Result | Evidence |
| --- | --- | --- |
| Channel Hub instance whose `runtime_flags` has no `channelHub` key (every Verse created before today) | canonical Switchboard | PG proof + browser |
| `recipeState` with **no** `layoutKey` field at all (older server) | canonical Switchboard, `data-channel-hub-layout="switchboard"` | browser |
| `recipeState.layoutKey === null` | canonical Switchboard | browser |
| `runtime_flags` malformed (`[]`, `"nonsense"`, `{channelHub:null}`, `{channelHub:{layoutId:""}}`) | canonical Switchboard | contract |
| archived / other-recipe / predefined instance | `layoutKey: null`; coordinate does not apply | contract |
| non-Channel-Hub Verse created through the Creator | no `channelHub` namespace written at all | PG proof |
| pinned-legacy and predefined lanes | untouched — the resolver returns `null` for every non-active, non-Channel-Hub row, exactly like the presentation selector | contract |

The canonical Switchboard's own regression floor is unchanged: **64/64**
(`r3a`+`r6a`+`r6b`) and **138/138** (responsive parity).

---

## 12. Design Studio separation and Apply stability

- **No Design Studio control, preview, coordinate, preset or persistence was
  added or changed.** No Shape Contract term was added; **no contract hash was
  rotated or rewritten**; no presentation-override document carries a layout.
- `layoutSelection.js` contains no reference to Design Studio, a shape contract,
  a contract hash or a presentation override (asserted by regex over the module's
  code with comments stripped).
- Design Studio Apply is proven in a browser against a **Stage Forward Rail**
  Verse: the Studio offers no layout control (its rendered text contains none of
  the three layout names), a custom `islandBackground` value applies, the Verse
  **reconciles through the existing invalidation path with no manual refresh**,
  the URL is unchanged, exactly one apply request is issued, the apply payload
  contains no `channel_hub.layout.*` string, and `.chx-rail` is still the mounted
  root afterwards.
- The alternative-layout Design Studio projection floor is unchanged: the
  `--chdz-*` map lands on all three roots at the frozen contract base and at a
  preset override (84/84 alt-layout suite, plus 59/59 Design Studio Channel Hub
  suites).

---

## 13. Files changed, classified by ownership

### 13.1 This execution — new files

| Path | Purpose |
| --- | --- |
| `backend-logic/verseArch/channelHub/layoutSelection.js` | the server-side layout authority (pure data + pure functions) |
| `backend-logic/tests/channelHubLayoutSelectionContract.mjs` | 26 assertions: client/server parity, adversarial validation, fail-closed read, application-graph placement |
| `backend-logic/tests/channelHubLayoutCreationPgProof.mjs` | 11 Postgres proofs of the creation transaction |
| `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js` | the data-only client vocabulary (zero imports) |
| `rora-frontend/tests/visual/channel-hub-layout-selection.spec.ts` | 24 real-Creator + real-Verse certification tests |
| `docs/reports/.../channel-hub-creator-layout-selection-real-verse-activation-report.md` | this report |

### 13.2 This execution — edits to files that were **clean** on arrival

| Path | Bounded change |
| --- | --- |
| `backend-logic/verseArch/verseService.js` | import the layout authority; validate at the create boundary; compose the layout namespace into `recipeRuntimeFlags`; add `verse.layoutKey` to the 201; add `out.layoutKey` to `recipeState`; carry the layout across recipe migration |
| `rora-frontend/src/pages/VerseCreatorFlow.jsx` | `LayoutSelector` component; `recipeLayout` state + reset-on-recipe-change; Channel-Hub-only payload key; review-summary row; typed refusal handling |
| `rora-frontend/src/index.css` | the `.vs-layout*` selector block, plus `.vs-layoutGrid` in the existing mobile one-column rule |

### 13.3 This execution — bounded hunks inside files the **prior execution** left dirty

Both hunks are additive and preserve the prior pass's work verbatim.

| Path | Bounded hunk |
| --- | --- |
| `rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx` | one import swap and one prop expression: `layoutId={CHANNEL_HUB_CANONICAL_LAYOUT}` → `layoutId={channelHubLayoutIdFromProjection(recipeState?.layoutKey)}` |
| `rora-frontend/src/Verse.jsx` | two imports, one derived `channelHubLauncherKey`, and the `data-channel-hub-layout` value |
| `.../presentation/channelHubLayoutRegistry.js` | re-based onto the catalogue; launcher keys sourced from `CHANNEL_HUB_LAUNCHER_KEY`; added `channelHubLauncherKeyForLayout` |
| `.../presentation/index.js` | re-export the catalogue; refresh the stale "Creator V2 will later" note |
| `.../presentation/__tests__/channelHubLayoutRegistry.contract.mjs` | §14.3 |

### 13.4 Untouched by this execution

Backend routes/handlers/services other than the two named; database schema,
migrations, grants, RLS, RPCs and production data; Shape Contracts, frozen
hashes, contract registries, binding policy; Config Core persistence; Design
Studio controls, previews, apply payloads, presets, persistence; Verse bindings,
rotations, sealing, activation; message, membership, moderation, Resource Core,
profile, permission and Command semantics; the three approved layout geometries;
the fixture harness.

---

## 14. Exact test commands and numeric outcomes

### 14.1 Backend (`cd backend-logic`)

| Command | Result |
| --- | --- |
| `node tests/channelHubLayoutSelectionContract.mjs` | **26 passed, 0 failed** |
| `node tests/channelHubLayoutCreationPgProof.mjs` | **11 passed, 0 failed** |
| `node tests/channelHubPresentationSelectionContract.mjs` | 8 passed, 0 failed |
| `node tests/designStudioDefaultBindingPolicy.mjs` | 7 passed, 0 failed |
| `node tests/designStudioDefaultBindingCreationPgProof.mjs` | 8 passed, 0 failed |
| `node tests/builderCatalogContract.mjs` | 518/518 passed |
| `node tests/builderCatalogCompilerConsistency.mjs` | 99/99 passed |
| `node tests/retiredRecipeCreationContract.mjs` | 36 passed, 0 failed |
| `node tests/recipeInstanceHelpers.mjs` | 35/35 passed |
| `node tests/selfVerseIdentityLifecycleContract.mjs` | 5/5 passed |
| `node tests/variantLayerCanonicalizeVerseContract.mjs` | 6 passed, 0 failed |
| `node tests/builderCompilePreviewContract.mjs` | 56/56 passed |
| `node tests/builderSoftPresenceContract.mjs` | 209/209 passed |
| `node tests/channelHubRuntimeContract.mjs` | 7/7 passed |
| `node tests/designStudioR5ChannelHubContract.mjs` | 38 passed, 0 failed |
| `node tests/designStudioR5RuntimeProjection.mjs` | **28 passed, 0 failed** (was 27/1 on arrival — §14.4) |
| `node tests/designStudioR5Closure.mjs` | 26 passed, 0 failed |
| `node tests/designStudioR5Ingestion.mjs` | 23 passed, 0 failed |
| `node tests/designStudioCreativeFreedom.mjs` | 45 passed, 0 failed |
| `node tests/designStudioSwitchboardPresetCatalog.mjs` | 17 passed, 0 failed |
| `node --check verseArch/verseService.js` · `node --check verseArch/channelHub/layoutSelection.js` | clean |

### 14.2 Frontend (`cd rora-frontend`)

| Command | Result |
| --- | --- |
| `node <each of the 33 *.contract.mjs under src/blocks/features/channel-hub>` | **33/33 files pass** |
| `node .../presentation/__tests__/channelHubLayoutRegistry.contract.mjs` | **80 passed, 0 failed** (was 60 before this execution) |
| `npx playwright test tests/visual/channel-hub-layout-selection.spec.ts` | **24 passed, 0 failed** (5.4m) |
| `npx playwright test tests/visual/verse-studio.spec.ts` | **9 passed, 0 failed** (1.8m) |
| `npx playwright test tests/visual/channel-hub-alt-layouts.spec.ts` | **84 passed, 0 failed** (5.7m) |
| `npx playwright test tests/visual/switchboard-r3a.spec.ts tests/visual/switchboard-r6a.spec.ts tests/visual/switchboard-r6b.spec.ts` | **64 passed, 0 failed** (4.0m) |
| `npx playwright test tests/visual/switchboard-responsive-parity.spec.ts` | **138 passed, 0 failed** (8.4m) |
| `npx playwright test tests/visual/channel-hub-design-studio-authority.spec.ts tests/visual/ds-r4-design-studio-apply.spec.ts tests/visual/ds-r5-channel-hub-contract.spec.ts` | **59 passed, 0 failed** (5.1m) |
| `npx eslint src/pages/VerseCreatorFlow.jsx src/Verse.jsx src/blocks/features/channel-hub` | **0 errors** (4 pre-existing `react-refresh/only-export-components` warnings) |
| `npm run build` | succeeds (23.1s) |

Suites were run **serially** against the single dev server on port 4173 so no two
Playwright processes ever shared it — the contention flake the prior report
documented cannot recur here.

### 14.3 The one contract assertion this execution replaced (not weakened)

`channelHubLayoutRegistry.contract.mjs` previously asserted
`runtime.includes("layoutId={CHANNEL_HUB_CANONICAL_LAYOUT}")` — *"the production
container pins the canonical Switchboard layout."* That pin was the deliberate
scope limit of the prior frontend-only pass, and replacing it is the entire
purpose of this brief. It was replaced with **strictly stronger** assertions:

- the container's layout expression is exactly the server projection;
- **no other** `layoutId={…}` expression exists in the container;
- neither the container nor `Verse.jsx` has any line that mentions a layout **and**
  `localStorage` / `sessionStorage` / `document.cookie` / `URLSearchParams` /
  `matchMedia`;
- `Verse.jsx` stamps the launcher key of the *same* resolved layout;
- every registry launcher key comes from `CHANNEL_HUB_LAUNCHER_KEY`.

Every other assertion in that file was retained, and 20 new ones were added
(60 → 80). No assertion anywhere was weakened, skipped, deleted or rewritten to
obtain green.

### 14.4 The one pre-existing failure — diagnosed, then repaired on owner instruction

On arrival, `designStudioR5RuntimeProjection.mjs` failed 1 of 28:
*"the recipe stylesheet is loaded by the shell and paints no non-descendant"*
asserted that `SwitchboardShell.jsx` contains
`import "./switchboard.design.css";`.

Proof that it predated this execution and was not caused by it:

```
git show HEAD:…/switchboard/SwitchboardShell.jsx | grep '\.css'
  → line 29: import "./switchboard.design.css";      (assertion passes at HEAD)
grep '\.css' …/switchboard/SwitchboardShell.jsx      (working tree)
  → no stylesheet imports
grep -n '\.css' …/switchboard/SwitchboardLayoutRoot.jsx
  → 17–24 tokens…responsive, 28 design                (same set, same order)
```

The prior alternative-layouts execution turned `SwitchboardShell` into a thin
binding onto the presentation host and moved all eight stylesheet imports —
unchanged and in the same relative order — into the new
`SwitchboardLayoutRoot.jsx`, which is now the canonical presentation shell. The
stylesheet still loaded and still won last; only the assertion's file path was
stale.

**Repaired at the owner's explicit instruction** (it was initially left untouched
as out-of-scope). The assertion now reads `SwitchboardLayoutRoot.jsx`. Nothing
else changed: it still requires the design sheet to be imported, and still
requires it to come after `switchboard.responsive.css` so its declarations win.
The assertion was **not** weakened — it was pointed at the file its subject moved
to.

| Command | Before | After |
| --- | --- | --- |
| `node tests/designStudioR5RuntimeProjection.mjs` | 27 passed, 1 failed | **28 passed, 0 failed** |

No regression in the surrounding family, which reads the same sources:
`designStudioR5ChannelHubContract` 38/38, `designStudioR5Closure` 26/26,
`designStudioR5Ingestion` 23/23, `designStudioCreativeFreedom` 45/45,
`designStudioSwitchboardPresetCatalog` 17/17.

### 14.5 Production bundle isolation

`npm run build`, then a direct search of `dist/assets`:

| Marker | Files |
| --- | --- |
| the three semantic layout ids | 1 (present, intended) |
| `chx-rail`, `chx-map`, `sbw-shell`, `data-channel-hub-layout` | 2 each (present, intended) |
| `recipeLayout`, `layoutKey` | 1 each (present, intended) |
| `ChannelHubLayoutsHarnessApp`, `chxh-`, `layoutsHarness`, `chx-harness-root` | **0** |
| `FIXTURE_ONLY`, `harnessScenes`, `buildHarnessScenes`, `__DS_R5_HARNESS_PRESENTATION__` | **0** |
| `not_registered`, `channel-hub-layouts-harness` | **0** |
| `channel_hub.layout.unrecognized` | **0** — the client never declares the sentinel; it simply refuses it |

### 14.6 Diff check — no forbidden authority reached production

| Probe | Result |
| --- | --- |
| `localStorage` / `sessionStorage` / `document.cookie` / `URLSearchParams` / `import(` in the catalogue, registry, host or Creator | **0** |
| any line in `rora-frontend/src` mentioning a layout **and** a storage/cookie/URL/viewport read (harness excluded) | **0** |
| `import(` / `process.env` / `require(` in the server layout authority | **0** |
| test switch, query override, cookie or environment-variable layout authority | none introduced |

---

## 15. Request and runtime-identity ledger

- Resolving a layout costs **zero additional requests**: `layoutKey` rides on the
  `recipeState` call the Verse bootstrap already makes.
- No new endpoint, client, cache, poller, transport or controller exists. The
  Channel Hub still has exactly one runtime, one wall/selection model, one
  composer controller, one Context Systems controller, one Resource client and
  one globally injected Command launcher.
- Asserted in a browser for all three roots: exactly **one** `.verse-surface`,
  exactly **one** `[data-role="verse-command-launcher"]`, and at most one message
  scroller mounted.
- The presentation host is not remounted by the layout value: it is a prop, so
  the runtime, controllers and subscriptions are not recreated.

---

## 16. Real Creator-created Verse evidence (Checkpoint C)

The fixture layout harness was **not** used for any of this. Every frame below
comes from the ordinary Creator inside the real shell, or the real
`/verse/:slug/messages` route driving the real `SwitchboardRuntime`.

Evidence directory:
`rora-frontend/test-results/recipe-era/self-verse-variant-layer/layouts/real-verse-layout-selection/`

| Frame | Shows |
| --- | --- |
| `creator-layout-selector-1440/1024/768/390/320.png` | the selector at all five certified widths |
| `creator-layout-selector-keyboard.png` | keyboard-moved selection with its non-colour selected treatment |
| `verse-{switchboard,rail,map}-first-navigation.png` | the corresponding production root immediately after navigation |
| `verse-{switchboard,rail,map}-after-reload.png` | the same root after a hard reload and a fresh navigation |
| `verse-existing-no-value-canonical.png` | an existing Verse with no stored value on the canonical Switchboard |
| `verse-unknown-layout-fails-closed.png` | the typed unavailable surface with zero roots |
| `verse-rail-after-design-studio-apply.png` | Stage Forward Rail retained after a Design Studio custom Apply |

Assertions behind each: exactly one of `.sbw-shell` / `.chx-rail` / `.chx-map`
in the DOM, the other two absent, and `.verse-surface[data-channel-hub-layout]`
equal to that layout's launcher key — repeated after `page.reload()` and after
navigating away to `/main/verses` and back.

**Scope of these frames, stated plainly.** They are *layout-identity* evidence.
The shared Channel Hub route mock (`channelHubPhase7Mock.ts`) has never supplied
a wall envelope, and the real runtime only requests one once it has a numeric
actor identity, so the Floor paints its loading skeleton — **in every layout,
including the canonical Switchboard.** That is a gap in a shared fixture this
brief does not own, not a difference between layouts, and no assertion in this
suite depends on wall content. An attempt to close it inside this execution was
made and then reverted rather than left as dead fixture code. Populated-state
review of the two alternatives already exists in the prior pass's 189-frame
`channel-hub-alt-layouts-evidence` catalog, and the owner's own acceptance run
(§20) supplies the real thing.

---

## 17. Fixed, partially fixed, deferred, pre-existing

**Fixed during this execution** (defects in code written here, found by the
browser floor):

1. **The layout radio was not clickable.** The first implementation hid each
   `<input type="radio">` with the standard 1px `clip-path` pattern. The card's
   own `<strong>` then intercepted every pointer event and the control could not
   be operated by pointer at all — a defect a real user hits before any test
   does. The input now covers the whole card at `opacity: 0`, so the card *is*
   the radio's hit target while the accessible name, checked state and keyboard
   behaviour stay native.
2. **The Stage Forward Rail launcher key was wrong** (`stage_rail` vs
   `stage_forward_rail`) — dead data in the prior pass, a broken Command puck the
   moment it was consumed. All keys now come from `CHANNEL_HUB_LAUNCHER_KEY`,
   with a contract assertion against hand-typed strings (§10.1).

**Deferred (out of scope, by instruction):** Creator V2's visual refinement of
the selector and the broader variant workflow; any post-creation layout editor;
a Config Core/Command workflow for changing a layout after creation.

**Pre-existing, repaired on owner instruction:** the
`designStudioR5RuntimeProjection` stylesheet-path assertion the prior pass
invalidated — repointed from `SwitchboardShell.jsx` to
`SwitchboardLayoutRoot.jsx`, taking that suite from 27/1 to **28/0** (§14.4).

**Pre-existing, untouched:** the repository's existing
`react-refresh/only-export-components` lint warnings.

**Not reproduced:** the five `switchboard-r4b` `setInputFiles` failures the prior
report isolated as pre-existing were not re-run here — that suite is unrelated to
layout selection and its baseline verdict stands.

---

## 18. The narrow Creator V2 handoff seam

Everything Creator V2 needs already exists and is stable:

```js
// data only — no React, no presentation module, safe in any chunk
import {
  CHANNEL_HUB_LAYOUT_CATALOG,      // [{ id, label, summary, canonical }]
  CHANNEL_HUB_CANONICAL_LAYOUT,
  isRegisteredChannelHubLayoutId,
} from ".../channel-hub/presentation/channelHubLayoutCatalog.js";

// the create payload coordinate
builder_config.recipeLayout = <a catalogue id>   // Channel Hub only; omit for others
```

Creator V2 owns only the **presentation** of that choice. The vocabulary, the
server validation, the durable field, the projection and the runtime resolution
are finished and certified. If Creator V2 adds a fourth layout, the only changes
are: one catalogue entry, one registry binding, one backend allowlist entry — and
the parity contract fails loudly until all three agree.

---

## 19. Explicit authorization statement

No commit, no push, no deployment, no migration application, no live Verse
creation, no binding, no sealing and no production mutation occurred. HEAD is
unchanged at `feb320d8`. Every database assertion ran against a throwaway
embedded Postgres seeded from the repository's own SQL. All work is present in
the working tree for owner review.

---

## 20. Owner acceptance checklist (brief §11)

Ready for the owner to:

1. run the current Creator locally;
2. create a Channel Hub Verse with **Stage Forward Rail**;
3. create a Channel Hub Verse with **Community Map**;
4. inspect both across desktop, tablet and phone;
5. exercise conversation, context, profile, Command, resources and Design Studio
   Apply;
6. approve or request bounded visual corrections;
7. only then commit, push, deploy and repeat the creation proof against
   production.

Nothing in this report substitutes for that acceptance.
