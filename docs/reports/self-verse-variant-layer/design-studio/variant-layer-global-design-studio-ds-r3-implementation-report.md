# Variant Layer — Global Verse Design Studio — DS-R3 Implementation and Certification Report

**doc_key:** `variant_layer_global_verse_design_studio_ds_r3_implementation_certification_report`

**Executor:** Claude Code Opus 5 · one continuous execution · three internal passes

**Predecessors:** DS-R0 recon · DS-R1 logical foundation GREEN · DS-R2 static registries GREEN · DS-RP Channel Hub ten-preset GREEN (D-034) · approved DS-R3 Claude Design blueprint

**Binding design artifact:** `docs/parking.html` — *Design Studio Blueprint DS-R3 (standalone)*

**Binding brief:** `docs/parking3.md`

---

## 1. Executive verdict

> **DS-R3 GREEN.**

The global Design Studio overlay is implemented, materializes entirely from validated
Shape Contract and registry truth, serves the twenty-nine-property switchboard proof
contract and the four-property minimal recipe through **one component tree with zero
recipe branching**, and is proven by 78 DS-R3 Node contract assertions on top of an unchanged
208-assertion predecessor floor, plus 96 real-browser assertions and 33 natural-scale
evidence frames. axe reports **zero violations** on
desktop presets, desktop inspector, all three paint modes, both phone stages and the
discard dialog. The production bundle contains no Studio code, no fixture marker and
no synthetic identity, verified against a real `dist`.

Nothing persists, fetches, stores, polls or infers authority. No production entry
imports the Studio. No commit, push, deploy, migration, flag change or production
access occurred.

---

## 2. Baseline and dirty-worktree ownership

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD at start | `ec6dadd9` — *canonical ID* |
| HEAD at end | `ec6dadd9` (unchanged — nothing was committed) |

Pre-existing dirty paths and their classification:

| Path | Owner | DS-R3 action |
| --- | --- | --- |
| `docs/parking.md`, `docs/parkingLot.md`, `docs/variant-layer/DECISIONS.md` | owner working notes | untouched |
| `docs/parking3.md`, `parking3.md`, `docs/parking.html` | owner-supplied briefs/blueprint | read-only |
| `backend-logic/verseArch/shapeContracts/**` | DS-R1/R2/RP | **modified** — boundary shims (§7) |
| `backend-logic/verseArch/configCore/presentation*.js` | DS-R1 | **modified** — boundary shims (§7) |
| `backend-logic/tests/designStudio*.mjs`, `backend-logic/tests/fixtures/**` | DS-R1/R2/RP | one narrow assertion update + one fixture shim; two new suites |
| `shared/designStudio/**` | DS-R2/DS-RP | **added to** — `logic/`, `fixtures/` |
| `rora-frontend/src/designStudio/**` | DS-R2 | **added to** — all DS-R3 UI |
| `rora-frontend/tests/visual/ds-rp-*` | DS-RP | untouched |
| `docs/self-verse-design/.../channel_hub_visual_presets_v1.md` | owner ledger | untouched |

No reset, clean, stash, checkout, rebase or amend was performed. Channel Hub source,
CSS, runtime, account components, recipe defaults, `docs/designSpecs.html`, the archived
legacy recipe, live Config Core modules, Creator and Command Panel were **not edited** —
confirmed by the isolation suite (§20) and by repository-wide diff inspection.

---

## 3. Sources read and conflict order

Conflict order applied exactly as §2 of the brief: owner direction → approved blueprint
→ locked architecture/`AGENTS.md` → current source and executable tests → DECISIONS.md
→ predecessor reports → older prose.

Read before editing: `AGENTS.md`; the complete brief; the complete blueprint including
all eighteen sections and its fourteen live frames (decoded from the bundled page);
DS-R0/DS-R1/DS-R2/DS-RP reports; every module under
`backend-logic/verseArch/shapeContracts/`, `backend-logic/verseArch/configCore/presentation*`,
`shared/designStudio/**` and `rora-frontend/src/designStudio/registries/**`; the
Switchboard preset catalog and token projection; both synthetic contract fixtures; the
DS-R1/R2/RP suites; `vite.config.js`; `playwright.config.ts`; the DS-RP visual spec; and
the existing frontend harness conventions.

### 3.1 Blueprint binding statement

The blueprint is the binding visual and interaction authority and has been implemented
in full. Its **embedded demonstration JavaScript is not implementation authority** and
none of it was ported: `CH_PRESETS`, `CH_CONTRACT`, `dsResolve`, `dsSet`, `dsDelete`,
`dsApplyPreset`, `dsContrast`, the fixed `dsTargets` list, the `prop.ctl` switch and the
illustrative palettes appear nowhere in this implementation. Every equivalent is bound to
repository truth.

---

## 4. Pre-edit integration map

```
sealed synthetic Shape Contract (shared/designStudio/fixtures)
        │
        ├── registry catalog projection (shared/designStudio/registryCatalog.mjs)
        │        ├── createDesignControlRegistry ──▶ studioControlLoaders  (literal, lazy)
        │        └── createDesignPreviewRegistry ──▶ studioPreviewLoaders  (literal, lazy)
        │
        ├── designStudioMaterializer ──▶ sections · groups · targets · presets
        │
        └── DesignStudioOverlay
                 ├── ContractDrawer
                 ├── PreviewCanvas ─▶ RegistryPreviewBoundary ─▶ recipe-owned preview
                 ├── Inspector     ─▶ RegistryControlBoundary ─▶ control family module
                 ├── PresetBrowser ─▶ expandNamedPreset            (DS-RP authority)
                 └── designStudioDraftStore
                          ├── generateControlOperation             (DS-R2 authority)
                          ├── parseLocalPresentationDraft          (DS-R1 authority)
                          └── resolvePresentation + whole-field contrast (DS-R1 authority)

production frontend entry graph        ✕  no import edge  (proven, §20)
```

---

## 5. File ledger

### 5.1 New — neutral logical boundary (`shared/designStudio/logic/`)

`shapeContractErrors.mjs`, `schemaUtilities.mjs`, `shapeContractCanonicalize.mjs`,
`scopeSchema.mjs`, `valueSchema.mjs`, `namedPresetSchema.mjs`, `profileSurfaceSchema.mjs`,
`presentationCapabilitySchema.mjs`, `compatibilityUpgrades.mjs`, `compatibility.mjs`,
`shapeContractSchema.mjs`, `registryAuthorities.mjs`, `presentationOverridesSchema.mjs`,
`presentationResolver.mjs`, `contractHashInput.mjs`, `utf8.mjs` — 16 modules.

### 5.2 New — neutral contract fixtures (`shared/designStudio/fixtures/`)

`syntheticSwitchboardContract.mjs` (moved from `backend-logic/tests/fixtures/`),
`syntheticMinimalContract.mjs`, `syntheticResourceContract.mjs`.

### 5.3 Modified — backend boundary shims

`backend-logic/verseArch/shapeContracts/{shapeContractErrors, schemaUtilities,
shapeContractCanonicalize, scopeSchema, valueSchema, namedPresetSchema,
profileSurfaceSchema, presentationCapabilitySchema, compatibilityUpgrades, compatibility,
registryAuthorities, shapeContractHash, shapeContractSchema}.js`;
`backend-logic/verseArch/configCore/{presentationOverridesSchema, presentationResolver}.js`;
`backend-logic/tests/fixtures/designStudioSwitchboardContract.mjs`;
`backend-logic/tests/designStudioRegistryIsolation.mjs` (three narrow assertions, §20.3).

### 5.4 New — Studio UI (`rora-frontend/src/designStudio/`)

Shell: `DesignStudioOverlay.jsx`, `StudioHeader.jsx`, `ContractDrawer.jsx`,
`PreviewCanvas.jsx`, `Inspector.jsx`, `PresetBrowser.jsx`, `DraftActionBar.jsx`,
`RegistryPreviewBoundary.jsx`, `RegistryControlBoundary.jsx`.

State: `state/designStudioMaterializer.js`, `state/designStudioDraftStore.js`,
`state/designStudioProvenance.js`, `state/designStudioCopy.js`,
`state/designStudioEvents.js`.

Controls: `controls/controlPrimitives.jsx`, `controls/enumControls.jsx`,
`controls/colorControls.jsx`, `controls/typographyControls.jsx`,
`controls/rangeControls.jsx`, `controls/shadowAndResourceControls.jsx`,
`controls/paintSurfaceEditor.jsx`, plus 15 per-key modules under `controls/modules/`.

Registries: `registries/studioControlLoaders.js`, `registries/studioPreviewLoaders.js`.

Recipe-owned previews: `previews/switchboard/switchboardPreviewPrimitives.jsx` plus nine
registry-addressed modules, and `previews/minimal/canvasPreview.jsx`.

Fixtures/harness: `fixtures/{DesignStudioHarnessApp.jsx, harnessEntry.jsx,
studioFixtureScenes.js, studioTargetAuthority.js, studioCopyDictionaries.js,
previewContent.js}`, `rora-frontend/designStudioHarness.html`.

Styles: `designStudio.css`, `designStudio.responsive.css`.

### 5.5 New — tests and evidence

`backend-logic/tests/designStudioR3ContractSnapshot.mjs`,
`backend-logic/tests/designStudioProductionIsolation.mjs`,
`rora-frontend/src/designStudio/__tests__/designStudioMaterialization.contract.mjs`,
`rora-frontend/src/designStudio/__tests__/designStudioDraftStore.contract.mjs`,
`rora-frontend/tests/visual/ds-r3-design-studio.spec.ts`,
`rora-frontend/tests/visual/ds-r3-design-studio-evidence.spec.ts`,
`docs/reports/self-verse-variant-layer/design-studio/ds-r3-design-studio-evidence/**`.

---

## 6. Final component topology

```
DesignStudioOverlay            focus containment · Escape routing · dirty-close ·
                               responsive mode · focus restoration · no recipe rules
├── StudioHeader               identity · draft status · issue count · undo/redo ·
│                              compare · close
├── ContractDrawer             materialized map · dirty/issue aggregation ·
│                              recipe-owned marker · no-preview marker · arrow traversal
├── StudioWorkspace
│   ├── PreviewCanvas          frame/state pickers from the preview envelope ·
│   │   ├── PreviewToolbar     shrink-only bench fit · standing fixture + scope tags
│   │   ├── RegistryPreviewBoundary   exact lookup · lazy load · loader-key check ·
│   │   │                             error boundary · retry
│   │   └── ComparisonFrame    base beside draft, same specimen and state
│   ├── ResizeDivider          focusable separator, arrow keys, 220–460px, dbl-click reset
│   └── Inspector
│       ├── TargetScopeControl APPLY PREVIEW TO · contract-derived · consequence copy
│       ├── PropertyGroup      Surface · Typography · Signals · Rhythm · Edges & depth
│       ├── RegistryControlBoundary   compatibility first, then lazy load
│       ├── PropertySource     provenance of the *visible* value
│       ├── ValidationMessage  whole-field contrast, honest indeterminate
│       └── ResetControl       deletion semantics with an announced outcome
├── DraftActionBar             truth line · Discard · reserved inert Apply
└── DiscardDialog              focus-trapped, Keep editing default, Escape = keep
```

---

## 7. Browser-safe logical boundary decision

**Strategy 3 of §10 — bounded neutral extraction — was necessary and used.**

Strategy 1 was unavailable: no browser-safe parser or resolver projection existed.
Strategy 2 (inject through the harness) does not solve the problem, because the harness
*is* a browser page — an injected validator still has to run there.

The DS-R1 parser/resolver graph was Node-only for exactly two reasons, both incidental:

1. `Buffer.compare` / `Buffer.byteLength` in four call sites (canonical ordering and
   capacity limits);
2. `node:crypto` `createHash` reached transitively through `shapeContractSchema.js`.

The fix keeps **one implementation**:

- The pure subset moved **verbatim** to `shared/designStudio/logic/`. `backend-logic`
  re-exports it, so every DS-R1/R2/RP import path, public interface, schema version,
  error code and canonical byte string is unchanged.
- `Buffer` was replaced by `shared/designStudio/logic/utf8.mjs`, which uses `TextEncoder`.
  A parity test compares `compareUtf8Bytes` against `Buffer.compare` across 169 string
  pairs including multi-byte and emoji input.
- The digest is **injected, not imported**. The neutral core exports
  `parseShapeContractWithDigest` / `sealShapeContractWithDigest`; `backend-logic` binds
  them to the real sha256 and continues to export `parseShapeContract` /
  `sealShapeContract` with identical behaviour. Only `computeShapeContractHash` remains
  Node-side, so no hashing implementation can enter a browser bundle.
- The browser uses `parseSealedShapeContractSnapshot`, which runs the **identical
  structural parse** — unknown fields, foreign control keys, undeclared scopes and
  unsupported versions all still fail closed with the same diagnostic codes — and only
  skips recomputing the sha256 self-hash, whose format is still enforced. This is exactly
  the sanctioned "already validated/frozen contract snapshot".
- Snapshot hashes are recorded as constants and **re-derived on every backend test run**;
  editing a contract without regenerating the constant fails immediately.

Every set/delete the UI generates still passes `parseLocalPresentationDraft` before it
enters the effective preview document. No actor or Verse authority is inferred anywhere.

| Proof | Result |
| --- | --- |
| `shared/designStudio/logic/**` contains no `Buffer`, no `node:` import, no `createHash`, no `process.` | `TEST_VERIFIED` |
| `compareUtf8Bytes` ≡ `Buffer.compare` over 169 pairs | `TEST_VERIFIED` |
| snapshot vs Node seal are byte-identical for all three contracts | `TEST_VERIFIED` |
| Node `parseShapeContract` accepts the browser snapshot unchanged | `TEST_VERIFIED` |
| snapshot path still rejects unknown field / foreign control key / undeclared scope / malformed hash | `TEST_VERIFIED` |
| DS-R1/R2/RP suites pass with identical assertion counts | `TEST_VERIFIED` |

---

## 8. Contract materialization behaviour

The drawer, groups, targets, preset list and property rows are produced by
`materializeContract()` from contract data only. Channel Hub naturally produces
`Presets · Verse · Domain mast · Floor · Channel cards · Stage · Composer · Context pane
· Profile card`; the minimal recipe naturally produces one entry, no Presets row, three
groups and a pinned disabled target selector.

Concern groups are derived from the **declared schema**, never from a property name:

| Rule (in order) | Group |
| --- | --- |
| control is `typography.family.v1` / `typography.weight.v1` / `length.range.v1` | Typography |
| control is `radius.range.v1` / `shadow.preset.v1` | Edges & depth |
| control is `spacing.range.v1` / `number.range.v1` | Rhythm |
| control is `boolean.toggle.v1` / `enum.*` | Signals |
| `accessibility.contrastAgainst` names a **different** surface | Signals |
| `accessibility.contrastAgainst` names its own surface | Typography |
| otherwise | Surface |

That produces, for `channel_node`: Surface {nodeBackground, nodeBorderColor,
nodeSelectedEdge, nodeSelectedSurface} · Typography {titleColor, titleFontFamily,
titleSize, titleWeight, topicColor} · Signals {unreadAccent} · Edges & depth
{nodeElevation, nodeRadius} — and, for the minimal recipe, three groups of one or two
rows, from the same rules.

Required contract states implemented: loading (chrome renders first, canvas shows a quiet
placeholder), valid, empty (`This recipe does not offer visual editing after creation.`
with a working close), incompatible/invalid (registry compatibility failures degrade the
affected row or canvas and never render dead controls), partially unsupported, unknown
control key, unknown preview key, missing loader, preview render error.

---

## 9. Preview registry behaviour

Lookup is exact and compatibility-checked before any loader runs. `RegistryPreviewBoundary`
invokes the literal loader map explicitly, verifies the module's self-reported `loaderKey`
against the definition, and contains render failures so the drawer, inspector and action
bar survive. Frame and state pickers come from the definition's declared envelope.

`TEST_VERIFIED`: selecting Channel cards loads
`loader.synthetic.switchboard.preview.channel_node.v1` and **not** the stage loader;
selecting Stage then loads the stage chunk. Registry construction invokes no loader at all.

Recipe-owned previews import only React and sibling recipe modules — proven by an import-edge
assertion — and receive only a safe view model: resolved values, a frame, a state and
deterministic synthetic content.

---

## 10. Control registry behaviour

Fifteen registry families are addressable through per-key modules and a literal loader
map. Dispatch is by validated `controlKey`, never by a fixture field. `length.range.v1`,
`radius.range.v1` and `spacing.range.v1` stay distinct families sharing one primitive.
`color.solid.v1` and `color.palette.v1` are distinct: the palette family renders only
recipe-declared stable options and states plainly when a recipe has published none.

Compatibility is resolved **before** loading: an incompatible property never executes a
control loader and never emits an operation. A control that throws is caught by
`RegistryControlBoundary` and degrades that row only.

No control widens anything. Bounds, steps, units and option lists are rendered from the
property's own value schema — `nodeRadius` shows `0–20 px`, `titleSize` shows `13–17 px`,
`nodeElevation` shows exactly three chips, `titleFontFamily` exactly nine faces,
`titleWeight` exactly four weights — all `TEST_VERIFIED`.

The two render vocabularies a control cannot invent — which CSS stack a font key means and
which shadow an elevation key means — are **injected** through the copy adapter rather
than imported, so no global control family reaches into a recipe module. This was a real
defect found by the isolation suite during Pass 2 and fixed (§22, F-2).

---

## 11. Draft, preset, history and reset semantics

The draft store owns operations-by-scope, preset lineage, history and derived aggregates —
and nothing else. Validation, contrast, target authority and registry metadata are all
delegated.

| Behaviour | Implementation | Evidence |
| --- | --- | --- |
| valid edit | `generateControlOperation` → `parseLocalPresentationDraft` → one canonical operation | `TEST_VERIFIED` |
| invalid value | zero operations, typed diagnostics, field keeps the rejected text | `TEST_VERIFIED` |
| out-of-bounds number | refused with a reason; never clamped silently | `TEST_VERIFIED` |
| reset | removes the local operation at the editing scope; the next authoritative layer becomes visible | `TEST_VERIFIED` |
| reset over a preset | restores the preset's own operation, so deletion reveals the preset layer, not the base | `TEST_VERIFIED` |
| section reset | clears that section's local deviations only | `TEST_VERIFIED` |
| preset select | `expandNamedPreset` → validated verse-scope operations, atomic | `TEST_VERIFIED` |
| preset switch | replaces the expansion wholesale; zero stale coordinates survive | `TEST_VERIFIED` |
| preset modified | per-row `EDITED · PREVIEW` while untouched rows keep `PRESET · <NAME>` | `TEST_VERIFIED` |
| canonical base | clears the draft; labelled a reference; never counted as an eleventh preset | `TEST_VERIFIED` |
| undo/redo | 50-deep bounded stack, disabled at exhausted ends, `Ctrl/⌘Z` and `Ctrl/⌘⇧Z` | `TEST_VERIFIED` |
| gesture coalescing | five slider steps collapse to one history entry | `TEST_VERIFIED` |
| dirty continuity | switching section, frame, state or target discards nothing | `TEST_VERIFIED` |
| discard | confirmation, then a clean local draft; nothing was ever persisted | `TEST_VERIFIED` |

All ten frozen presets expand cleanly. A preset accounts for all 29 theme coordinates as
set / inherited / excluded, and **an inherited coordinate deliberately emits no operation** —
so operation counts vary by preset by design, and the suite asserts
`set + inherited + excluded === 29` for each.

---

## 12. Scope and target behaviour

`APPLY PREVIEW TO` renders the contract's declared scopes for the selected surface,
ordered **broadest first** (the contract canonicalizes them alphabetically, which is not a
reading order), with the concrete group/entity coordinates supplied only by the fixture
target authority. The client never invents an ID or a hierarchy.

Consequence copy is generated from real semantics, not from an assumption that
`verse` means "everything": a surface-bound property at Verse precedence reads
*All channel cards in this Verse*, and a surface-scope target reads *All channel cards on
this surface*.

- A property that refuses the selected target is disabled with a reason, never written
  broader than chosen — `TEST_VERIFIED` (`nodeElevation` at the channel target).
- Switching targets is non-destructive; independent per-scope drafts survive a round trip
  — `TEST_VERIFIED`.
- The canvas repeats the target as a standing chip — `TEST_VERIFIED`.
- The fixture authority refuses a coordinate it never declared, and a forged target
  therefore cannot resolve or publish — `TEST_VERIFIED`.
- The minimal recipe collapses to one pinned, disabled target — `TEST_VERIFIED`.

### 12.1 Recorded resolver truth

A `surface`-scope value belongs to the surface itself, so it is what that surface renders
at **every** target; narrowing the target only adds the group and entity layers. The
provenance tag therefore names the source of the value the user can *see*: a broad edit
shadowed by a narrower one shows the narrower source while Reset stays available for the
local operation at the editing scope. This is resolver truth, not a UI convenience, and it
is asserted directly.

---

## 13. Paint editor and whole-field contrast proof

`paint.surface.v1` is implemented against the repository value schema exactly: modes
`solid` / `linear_gradient` / `radial_gradient`, 2–5 strictly increasing stops with
`{position, color}` in 0–1 space, integer degrees 0–360 with 360 canonicalized to 0, and
`circle`/`ellipse` with a `focalPoint` in 0–1 space.

| Requirement | Result |
| --- | --- |
| mode conversion preserves colour intent and revalidates | solid seeds a two-stop ramp; linear ↔ radial keep stops; gradient → solid takes the first stop — `TEST_VERIFIED` |
| 2–5 stops enforced | REMOVE disabled at 2, + STOP disabled at 5 — `TEST_VERIFIED` |
| strict ordering | a move or a typed position that would cross a neighbour is refused, not clamped — `TEST_VERIFIED` |
| keyboard-only stops | Tab to a handle, ←/→ 1%, Shift+←/→ 10%, Del removes — `TEST_VERIFIED` |
| numeric twin | every drag has an exact field; no drag-only control exists |
| 360° → 0° | typing 360 yields 0 with no phantom state — `TEST_VERIFIED` |
| 361° | inline invalid, value preserved for correction, never reduced to 1° — `TEST_VERIFIED` |
| radial | circle/ellipse, 3×3 focal grid, exact x%/y% fields, all keyboard reachable |
| phone 390/320 | 28px rail, 22px handles, full mode switching, add/remove, angle and focal editing — `TEST_VERIFIED` |

**Contrast authority.** The blueprint's "weakest stop" language and its local
`dsContrast` helper were **not** implemented. The single authority is
`paintContrastLowerBound` reached through the resolver, and there is no second contrast
implementation in any component, preview, fixture or projection.

The counterexample is asserted directly: a `#000000 → #FFFFFF` ramp behind `#767676` text
clears 4.5:1 at **both** endpoints, and the whole-field bound correctly reports
`contrast_failure`. A stop-only implementation would have passed it. User copy reads
*Minimum guaranteed contrast across the complete paint*, and an unverifiable composition is
reported as honestly indeterminate — previewable, and blocking a future Apply.

Cross-surface dependencies resolve through the same resolver: `unreadAccent` is checked
against the **Floor** surface, as the contract declares — `TEST_VERIFIED`.

---

## 14. Recipe-agnostic proof

| Concern | Switchboard (29 properties) | Minimal (4 properties) |
| --- | --- | --- |
| Drawer | Presets + Verse + seven surfaces + recipe-owned profile | one section, **no Presets row** |
| Preview | eight registry specimens + whole composition | one generic specimen, same registry path |
| Inspector | four concern groups, four scope levels | three groups, scope pinned and disabled |
| Presets | ten frozen + reference | section does not materialize |
| Empty risk | progressive disclosure carries 29 values | shell shrinks; nothing invented |

The static anti-hardcoding suite asserts that the generic shell contains **none** of:
`channel_hub`, `switchboard`, `switchboardTokenProjection`, either synthetic recipe key,
any surface name, any property key, or any official preset name — and no
`recipeKey === "…"` or `surfaceKey === "…"` conditional. Those words exist only in
contract fixtures, copy dictionaries and recipe-owned preview wrappers.

---

## 15. Responsive matrix

| Width | Mode | Behaviour | Overflow |
| --- | --- | --- | --- |
| 1440 | desktop | full 236px drawer, canvas above, inspector below, working divider | 0px |
| 1280 | desktop | same composition, tighter inspector columns | 0px |
| 1024 | tablet | drawer retained, groups tighten | 0px |
| 768 | tablet | labelled rail, canvas keeps meaningful height, groups stack | 0px |
| 720 | zoom 200% | design map behind ☰, DOM order preserved, groups stack | 0px |
| 390 | phone | two-stage flow, pinned preview, scrolling inspector | 0px |
| 320 | phone | same capability, tighter fields | 0px |

Width alone cannot distinguish a 720px tablet from a desktop at 200% zoom, so the rule is
stated in terms of what actually changes: **below 768 a persistent rail would starve the
workspace, so the map moves behind a menu** — which is precisely the zoom recomposition.
At 768 and above the labelled rail stays visible, which is the tablet requirement.

Phone `Back to all sections` preserves the draft and the dirty dots — `TEST_VERIFIED`.
The gradient editor keeps every capability at 390 with a measured handle width ≥20px.

---

## 16. Focus, keyboard and accessibility results

| Requirement | Result |
| --- | --- |
| opening focuses the current design-map entry | `TEST_VERIFIED` |
| overlay contains focus (60 consecutive Tabs stay inside) | `TEST_VERIFIED` |
| Escape requests close; dirty Escape opens the dialog | `TEST_VERIFIED` |
| dialog traps focus; Keep editing is default; Escape keeps | `TEST_VERIFIED` |
| close restores the exact invoker | `TEST_VERIFIED` |
| design map is one tab stop with ↑/↓ traversal | `TEST_VERIFIED` |
| divider is a focusable `separator` with value/bounds and arrow resize | `TEST_VERIFIED` |
| landmarks: `nav` Design map, `region` Preview, `region` "{Section} properties", action bar | `TEST_VERIFIED` |
| headings h1 → h2 → h3 | `TEST_VERIFIED` |
| radiogroups for segmented choices, `switch` for boolean, `aria-current` for selection | `TEST_VERIFIED` |
| polite live regions on the status chip and the truth line | `TEST_VERIFIED` |
| non-colour state (dot **and** described count, tag words, `aria-current`) | `TEST_VERIFIED` |
| reduced motion respected | `VISUAL_VERIFIED` (frame 33) |
| the thirteen keyboard-only flows | `TEST_VERIFIED` |

**axe** (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) reports **zero violations** on
desktop presets, desktop inspector, all three paint modes, phone stage 1, phone stage 2 and
the discard dialog. No rule is suppressed and no result is waived.

Real axe caught a genuine defect during Pass 3 (§22, F-4): every muted chrome token sat
between 3.19:1 and 4.44:1. The tokens were recomputed against the AA floor for all six
Studio panel colours and the three-level hierarchy was preserved.

---

## 17. State atlas

| Domain | States implemented and exercised |
| --- | --- |
| Contract | loading · valid · empty · partially unsupported · unknown control · unknown preview · missing loader · preview render error |
| Drawer | default · hover · selected · keyboard focus · dirty · issue · recipe-owned · no-preview · long label · nine sections · one-section recipe · rail · phone list |
| Preview | loading · ready · canonical base · local draft · side-by-side compare · empty · unsupported · error + retry · desktop/tablet/phone/zoom · declared content states (default, selected, unread, dense, private, empty, posting-disabled) |
| Controls | inherited · preset-derived · locally edited · valid · invalid · contrast failure · contrast indeterminate · scope-refused · unsupported · Resource unavailable · reset available · reset unavailable |
| Presets | base reference · previewed · selected · modified · dense ten-preset catalogue |
| Draft/exit | clean · dirty custom · preset clean · preset modified · issue-bearing · undo unavailable · redo unavailable · clean close · dirty close · discard dialog · Keep editing · confirmed discard · focus return |

No state is claimed from static source alone; each is exercised in a browser assertion, an
evidence frame, or both.

---

## 18. Visual evidence catalogue

33 natural-scale frames plus `INDEX.md` under:

```
docs/reports/self-verse-variant-layer/design-studio/ds-r3-design-studio-evidence/
```

The index records scene, reproducing URL, viewport, contract, surface, target, draft state
and any known limitation for every frame. Earlier phases' evidence directories were not
touched.

---

## 19. Performance and lazy-loading proof

- Registry construction imports nothing: both loader-invocation logs are empty at mount.
- Selecting one surface loads exactly one preview chunk; the others stay unloaded.
- Resolution is memoized per draft/target/section, so editing one property does not
  re-materialize unrelated registry definitions.
- Ten live preset thumbnails render from deterministic expansions and stay responsive; no
  static images were introduced.
- History is bounded at 50 entries and slider gestures coalesce.
- No timer, poller, `requestAnimationFrame` loop, `Date.now`, `Math.random` or unbounded
  fixture array exists anywhere in Studio source — asserted per file.
- Preview errors are contained by an error boundary and do not propagate.

---

## 20. Production isolation

| Case | Result |
| --- | --- |
| production frontend entry imports the Studio, its state or its harness | none |
| Verse runtime, Command provider or Creator path exposes it | none |
| backend route or service exposes a Studio endpoint | none |
| harness page is a Vite build input | no — default single-entry build; `vite.config.js` and `index.html` never name it |
| route, mount, `createRoot`, router or feature flag in Studio production source | none |
| transport, storage, timer or clock in Studio source | none |
| loader maps use anything but literal specifiers | no |
| `dist` contains Studio code, fixture markers or synthetic identities | none, against a real build |

### 20.3 DS-R2 dormancy assertion transition

Three assertions were updated as narrowly as possible:

1. the "no JSX/CSS under the Studio root" assertion — DS-R3 is explicitly authorized to
   add UI files, and every production-import, route, bundle and activation prohibition is
   retained;
2. two Config Core scans now exclude the three **DS-R1-owned, dormant** presentation files
   by exact path, because DS-R3 turned them into shims over the shared implementation.
   Every other Config Core file is still scanned.

No assertion was broadened beyond that.

---

## 21. Security, privacy and adversarial matrix

| Case | Required | Result |
| --- | --- | --- |
| unknown contract field | fail closed | ✓ |
| incompatible schema/registry version | unavailable, no controls | ✓ |
| contract-supplied import path | impossible | ✓ — contracts carry keys only |
| arbitrary dynamic import | absent | ✓ — literal specifiers asserted |
| unknown control key | one row unavailable | ✓ |
| unknown preview key | one preview unavailable | ✓ |
| invalid value | no operation | ✓ |
| invalid scope | no operation | ✓ |
| unvalidated / foreign / stale target | no operation, no publication | ✓ |
| bad preset coordinate | atomic zero-operation failure | ✓ |
| deprecated/ineligible preset | unavailable | ✓ |
| Resource set without authority | blocked | ✓ — `operationEligible` false |
| URL or file path in a Resource value | rejected | ✓ — no URL is accepted anywhere |
| arbitrary CSS/HTML/JS from contract data | rejected | ✓ |
| alpha contrast | indeterminate, fail closed | ✓ |
| stop-only gradient false pass | rejected by the whole-field bound | ✓ |
| local draft | memory only | ✓ |
| close/discard | no persistence | ✓ |
| fixture profile | safe declared fields only (`display_name`, `avatar`, `bio`) | ✓ |
| real user/account data | absent | ✓ |
| production import edge | absent | ✓ |
| fixture marker in bundle | absent | ✓ |
| timer/poller | absent | ✓ |
| network request | zero | ✓ |

Diagnostics carry stable codes and safe messages only — no stack, no filesystem path, no
SQL, no session data and no rejected document body reaches the UI.

---

## 22. Findings

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| F-1 | **P1** | `.st button { width: auto }` out-specified every sized control class (`.st button` beats `.stc-sw`), silently collapsing colour swatches, focal cells and gradient handles to zero width. Found by eye in a real screenshot. | **Fixed** — width removed from the element-scoped reset; class-scoped rules already defeat a bare global `button { width: … }`. |
| F-2 | **P1** | Two *global* control families imported the recipe-owned token projection for font stacks and elevation shadows — a recipe leak into the generic shell. Found by the anti-hardcoding suite. | **Fixed** — both vocabularies are injected through the copy adapter; the shell imports no recipe module. |
| F-3 | **P2** | The fault fixtures mutated a sealed contract, which broke `isValidatedShapeContract` and blanked the overlay — and would have proved only that an invalid contract is invalid. | **Fixed** — faults now remove an entry from *this Studio build's* catalog projection, which is the honest shape of "unknown key": the contract stays valid. |
| F-4 | **P1** | Every muted chrome token measured 3.19–4.44:1 against the Studio panels — below WCAG AA. Found by real axe, not by inspection. | **Fixed** — tokens recomputed against a 4.5:1 floor for all six panel colours, hierarchy preserved; axe now reports zero violations. |
| F-5 | **P2** | On phone the toolbar clipped declared states out of view, the specimen was cut off, the truth line wrapped into a six-line column, and the two standing tags overlapped the specimen. Found by eye. | **Fixed** — wrapping toolbar, shrink-only bench fit, single-line compact truth copy, dedicated tag row. |
| F-6 | **P3** | The Shape Contract canonicalizes surfaces alphabetically and declares no display order, so "contract order" is not a reading order — a chat recipe would open on *Channel cards* rather than the Verse layer everything inherits from. | **Adapted and recorded** — the recipe supplies an optional order of surface keys, exactly as it supplies labels; unknown or omitted keys keep their canonical position. See §23. |
| F-7 | **P2** | The global font-family control hardcoded the sample phrase `Night Signal` — a Verse name belonging to one fixture — so the minimal recipe rendered another recipe's words. Found by eye in evidence frame 18. | **Fixed** — the specimen phrase is recipe-supplied through the copy adapter with a neutral generic fallback; the isolation suite now guards both Verse names. |
| F-8 | **P2** | A frame or state carried over from another surface could survive onto a preview that does not declare it, leaving the picker with nothing highlighted. Found by eye in evidence frame 18. | **Fixed** — the overlay clamps both to the selected preview's declared envelope. |
| F-9 | — | Preset cards render in the contract's canonical (alphabetical) order rather than the catalog's authoring order. | **Accepted** — alphabetical is the better order for a browsable catalogue and scales past ten, which the blueprint requires. |

No finding is deferred. Nothing in the GREEN-blocking list of §34 of the brief is present.

---

## 23. Deviations and bounded adaptations

1. **Display order (F-6).** A `sectionOrder` presentation adapter, recipe-owned data
   injected like the copy dictionary. **DS-R4/DS-R1.1 candidate:** an optional
   `displayOrder` on `presentation.surfaces` would let the contract carry this itself.
2. **Human copy.** Contracts carry `labelKey`/`descriptionKey`, never prose, so a copy
   adapter resolves them, with a deterministic humanization fallback so an unknown recipe
   stays readable instead of showing raw keys.
3. **Recipe label.** The proving contract is a *synthetic switchboard-shaped* identity, so
   the header reads `CHANNEL HUB · SWITCHBOARD` while every fixture marker and the contract
   status keep the synthetic, test-only truth visible.
4. **A third fixture contract.** Neither proof recipe declares an image-backed value, so a
   small Resource-proof contract exists purely to certify the honestly-unavailable
   `resource.image.v1` family.
5. **Blueprint copy correction.** "Weakest stop" was replaced with *Minimum guaranteed
   contrast across the complete paint*, per §5.1 of the brief.

---

## 24. Test results

### 24.1 DS-R3 focused suites

| Suite | Result |
| --- | --- |
| `node backend-logic/tests/designStudioR3ContractSnapshot.mjs` | 15/15 |
| `node backend-logic/tests/designStudioProductionIsolation.mjs` | 12/12 |
| **DS-R3 Node subtotal** | **78** |
| `node rora-frontend/src/designStudio/__tests__/designStudioMaterialization.contract.mjs` | 16/16 |
| `node rora-frontend/src/designStudio/__tests__/designStudioDraftStore.contract.mjs` | 35/35 |
| `npx playwright test ds-r3-design-studio.spec.ts` | 56/56 |
| `npx playwright test ds-r3-design-studio-evidence.spec.ts` | 40/40 (33 evidence frames + index + 6 a11y) |

### 24.2 Predecessor regression floor

| Suite | Result |
| --- | --- |
| `designStudioShapeContractFoundation.mjs` | 27/27 |
| `designStudioPresentationResolver.mjs` | 22/22 |
| `designStudioLogicalFoundationIsolation.mjs` | 12/12 |
| `designStudioRegistryAuthorities.mjs` | 9/9 |
| `designStudioRegistryIsolation.mjs` | 10/10 |
| `designControlRegistry.contract.mjs` | 12/12 |
| `designPreviewRegistry.contract.mjs` | 9/9 |
| `designStudioNamedPresetSchema.mjs` | 29/29 |
| `designStudioPresetExpansion.mjs` | 25/25 |
| `designStudioSwitchboardPresetCatalog.mjs` | 17/17 |
| `designStudioPaintFoundation.mjs` | 24/24 |
| `switchboardPresetPreview.contract.mjs` | 12/12 |
| **Predecessor floor subtotal** | **208** |

Assertion counts are **identical to the pre-extraction baseline**, which is the parity
evidence for §7.

### 24.3 Adjacent regression

| Suite | Result |
| --- | --- |
| `builderCatalogContract.mjs` | 591/591 |
| `builderCatalogCompilerConsistency.mjs` | 99/99 |
| `variantLayerConfigCoreOfflineContract.mjs` | 104/104 |
| `variantLayerRuntimeProjectionContract.mjs` | 12/12 |
| `channelHubPresentationSelectionContract.mjs` | 8/8 |
| `channelHubAccountSerialization.mjs` | 24/24 |
| `resourcePacksContract.mjs` | 56/56 |

### 24.4 Lint, syntax, build, bundle

| Check | Result |
| --- | --- |
| `npx eslint src/designStudio` | 0 errors (7 pre-existing-style `react-refresh` warnings) |
| `node --check` over every changed JS/MJS path | clean |
| `npm run build` | `BUILD_VERIFIED` — built in ~20s |
| post-build bundle scan | `BUNDLE_VERIFIED` — no Studio code, marker or synthetic identity |

---

## 25. Internal pass gate ledger

| Gate | Criterion | Result |
| --- | --- | --- |
| Pass 1 | contract navigation is real, correct previews for both proof recipes, isolation passes, unknown/missing preview honest, no backend production import in the frontend graph, proportions match the blueprint, no unrelated regression | **passed** |
| Pass 2 | all supported properties editable locally, all ten presets work, minimal recipe materializes without Channel Hub assumptions, paint complete at desktop and phone widths, every operation validated, no duplicate schema/resolver/contrast implementation, source/reset labels reflect resolver truth, no test-only value in a bundle | **passed** |
| Pass 3 | all viewports without overflow, keyboard-only flows, focus containment and exact return, axe clean, deterministic evidence for every required state, both recipes in one shell, build and post-build isolation, predecessor suites green, no production activation, visual result matches the blueprint | **passed** |

---

## 26. Residual risks

1. **Snapshot hash constants** must be regenerated when a fixture contract changes. The
   parity suite fails loudly if they are not, so this is a maintenance duty rather than a
   drift risk.
2. **Display order** is presentation data until a contract can carry `displayOrder` (§23.1).
3. **The registry projection is the only "unknown key" simulation.** A genuinely foreign
   control key cannot exist in a valid contract, so the honest model is a Studio build that
   lacks an entry. A future cross-version test could add a second catalog version.
4. **Target vocabulary is fixture-scale** — one room, one channel. Real discovery, and the
   scale questions that come with it, are DS-R4.
5. **`aria-disabled` Apply** is inert by construction but is not a `<button disabled>`, so
   it remains in the accessibility tree deliberately: it is a visible statement about a
   future phase, not a control.

---

## 27. Migration and production posture

**No migration.** No SQL was created or altered, no production data was accessed, no
authenticated production UI was run, no bucket, environment variable or feature flag was
touched, no route was added, Command and Creator were not activated, no Config Core write
occurred and no Verse was mutated.

---

## 28. Rollback posture

DS-R3 is additive and removable:

1. delete `rora-frontend/src/designStudio/{shell, state, controls, previews, fixtures,
   registries/studio*Loaders.js, *.css}` and `designStudioHarness.html`;
2. delete the DS-R3 test suites and this evidence directory;
3. revert the three narrow DS-R2 isolation assertions;
4. the neutral extraction may stay — it is behaviour-identical and DS-R1/R2/RP already
   depend on it through re-exports. To revert it, restore the modules from git history and
   drop `shared/designStudio/logic/`.

No database rollback, Config Core rewrite, Resource cleanup or production flag rollback
exists, because none of those were touched. DS-R1/R2/RP foundations and D-034 are
preserved.

---

## 29. Exact DS-R4 handoff

| Item | Value |
| --- | --- |
| Studio mount component | `rora-frontend/src/designStudio/DesignStudioOverlay.jsx` |
| Local draft document shape | `{ schemaVersion: 1, operations: [ { operation: "set"\|"delete", scope, propertyKey, value? } ] }` — the DS-R1 local draft, unmodified |
| Validation boundary | `parseLocalPresentationDraft` via `shared/designStudio/logic/presentationOverridesSchema.mjs`; operations are generated by `generateControlOperation` and presets by `expandNamedPreset` |
| Apply payload candidate | the validated draft plus `shapeContractBinding(contract)`; `applyPresentationOverrideOperations` already folds a draft into a durable override document |
| Required binding | actor + Verse authority, plus the exact `{archetypeKey, recipeKey, recipeVersion, contractSchemaVersion, presentationCapabilityVersion, contractHash}` binding the draft was assembled against |
| Target authority interface | replace `fixtures/studioTargetAuthority.js` with a server-backed `createPresentationTargetAuthority(validate)`; the overlay needs only `validate`, `listTargets` and `parentGroupFor` |
| Resource authority gap | `resource.image.v1` declares `requiredAuthorityHooks: ["resourceCore.descriptorAuthority.v1"]`; supplying it flips `operationEligible` and the control replaces its unavailable state |
| Production literal/tokenization prerequisites | `switchboardTokenProjection.mjs` documents the `--dsrp-*` binding tokens that exist because production CSS still hardcodes literals; those literals must be tokenized before a live Apply |
| Command launch integration point | a Command entry that mounts `DesignStudioOverlay` and passes the invoker for focus return; the overlay already restores it |
| Rollback needs | none beyond §28 |

DS-R4 was **not** begun: no authenticated authority, no real target discovery, no Config
Core persistence, no dry-run, no Apply transaction, no conflict handling, no Resource
selection, no Command launcher, no Creator integration, no production contract
registration, no live token application, no production route and no telemetry.

---

## 30. Owner visual-review instructions

```
cd rora-frontend && npm run dev
# then open, in order:
/designStudioHarness.html                                   # preset browser
/designStudioHarness.html?section=channel_node               # inspector + scope
/designStudioHarness.html?section=floor                      # paint editor
/designStudioHarness.html?contract=minimal                   # anti-hardcoding proof
/designStudioHarness.html?contract=resource                  # Resource unavailability
/designStudioHarness.html?section=channel_node&fault=missingPreview
```

Resize the window through 1440 → 1280 → 1024 → 768 → 720 → 390 → 320 to see the
recomposition. Every frame is also captured under
`docs/reports/self-verse-variant-layer/design-studio/ds-r3-design-studio-evidence/`
with `INDEX.md`.

Against the §33 checklist: the preview is the protagonist at every width; neutral chrome
survives both dark and light presets; the map makes location and capability obvious; 29
properties are progressively disclosed; the minimal recipe reads as intentional; scope is
understandable without backend vocabulary; every value shows its source; Reset reveals
inheritance; presets are coordinated but editable; the canonical base is clearly a
reference; `Preset · modified` behaves correctly; paint editing is complete on desktop and
phone; validation failures are calm and actionable; Resource unavailability is honest;
there is zero fake saved/applied behaviour; compare is useful at both widths; dirty close
and focus return are trustworthy; and no Channel Hub logic leaks into the shell.

---

## 31. Confirmation and final statement

Channel Hub polish was untouched: no Channel Hub Switchboard source or CSS, no Channel Hub
account or profile component, no Channel Hub runtime, no recipe default, no owner polish
ledger and no `docs/designSpecs.html` was edited.

**No commit, no push, no deployment, no migration, no flag or environment change and no
production access occurred.**

> **DS-R3 GREEN — the global contract-driven Design Studio overlay materializes entirely
> from validated Shape Contract and registry truth, serves both proof recipes through one
> recipe-agnostic component tree, implements every declared control family and all ten
> frozen presets with complete accessible paint editing and authoritative whole-field
> contrast, passes 174 Node and 96 browser assertions with zero axe violations and zero
> horizontal overflow across seven viewports, and remains absent from every production
> entry and bundle graph. The global contract-driven Design Studio overlay is ready for
> owner visual acceptance and the DS-R4 authority/Apply phase. The approved DS-R3
> blueprint has been implemented in one continuous execution across three internal passes,
> with no production mount, Apply path, Config Core write integration, Command/Creator
> activation, migration, deployment, commit, push, or production mutation.**

Stop after DS-R3.
