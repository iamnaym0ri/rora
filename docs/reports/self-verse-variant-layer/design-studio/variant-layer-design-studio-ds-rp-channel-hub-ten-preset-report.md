# Variant Layer — Design Studio DS-RP — Channel Hub Ten-Preset Report

**doc_key:** `variant_layer_design_studio_ds_rp_channel_hub_ten_preset_report`
**Executor:** Claude Code Opus 5 · one execution
**Predecessors:** DS-R0 recon · DS-R1 GREEN · DS-R2 YELLOW
**Date:** 2026-07-27 · **Amended in place:** 2026-07-27 (DS-RP closure)

---

## 1. Executive verdict

> **DS-RP GREEN.**

*(Amended in place at the DS-RP closure, 2026-07-27. The original execution
returned YELLOW on one open owner decision; that decision has been made, the
gradient gap it exposed has been closed, and this report now records the final
state. No new phase was created.)*

The branch is complete:

- the DS-R2 named-preset YELLOW is **closed** — Shape Contract schema **1.1.0**
  carries reviewed, hash-bound, recipe-owned `presentation.namedPresets`;
  `TEST_VERIFIED`
- the owner-approved **29-property** visual-only mutable ledger is reclassified
  `OWNER_APPROVED_MUTABLE` v1 and recorded as **D-034**; `OWNER_DECISION_REQUIRED`
  → **RESOLVED**
- **ten** official v1 presets — frozen identities at `1.0.0` — plus one separate
  canonical base reference, all structurally distinct and complete;
  `TEST_VERIFIED`
- a strict **solid / linear / radial paint** foundation replaces the three flat
  gradient approximations, with canonical angle equivalence (`360` → `0`) and a
  conservative **whole-field** contrast bound evaluated across every
  interpolation segment — not merely the declared stops — plus fail-closed
  alpha; `SCHEMA_VERIFIED` `TEST_VERIFIED`
- profile styling is closed: every preset gives the profile card a coherent
  treatment, with no change to any profile field, viewer rule, or authority;
  `TEST_VERIFIED`
- **220/220** preset contrast pairs pass WCAG 2.2 AA (22 pairs × the ten
  presets), re-measured in a real browser; the canonical base is characterized
  separately and still carries its two known weak-edge pairs (F-5);
  `TEST_VERIFIED` `BUILD_VERIFIED`
- **107/107** focused checks, **61/61** DS-R1, **40/40** DS-R2, **14/14**
  Playwright with **105** evidence frames, **26/26** Switchboard R6A floor, and
  **1,575** adjacent assertions (746 builder + 238 Channel Hub backend + 246
  Config Core/Variant Layer + 345 Channel Hub frontend, plus 5 pass/fail-style
  suites) pass with zero regressions; `TEST_VERIFIED`
- the production bundle contains no preset, paint token, fixture, probe, or
  synthetic identity. `BUNDLE_VERIFIED`

"Official v1" is preset-identity lifecycle, **not** production activation. The
containing contract is still synthetic, `draft`, test-only, and ineligible for
canonical use or new Verse creation, and there is no Apply path, Command entry,
Creator entry, route, or Config Core writer.

## 2. Baseline and dirty-worktree ownership

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD at start | `ec6dadd9ef8b8ced2d880b692550cc1124613305` |
| Modified at start | `docs/parking.md`, `docs/parking3.md`, `docs/parkingLot.md` (owner briefs) |
| Untracked at start | DS-R1/DS-R2 artifacts (`shapeContracts/`, `configCore/presentation*.js`, `shared/`, `rora-frontend/src/designStudio/`, `designStudio*` tests, DS-R0/R1/R2 reports), `parking3.md` (root, stale DS-R2 brief) |

Owner brief files were read, never written. The three modified docs are
untouched by DS-RP.

One incident, disclosed: running the Switchboard **R6A** regression regenerated
8 owner-accepted R6A evidence PNGs as a side effect of that spec — once in the
original execution and once in the closure re-run. Both times they were restored
with `git checkout --` on that directory only; the final worktree shows no
modification to them.

Final worktree: the only modified tracked files are the three owner parking
briefs (untouched by DS-RP) and `docs/variant-layer/DECISIONS.md` (**D-034**,
added by this closure). Everything else DS-RP produced is new, untracked, and
under authorized paths. No Channel Hub Switchboard component or CSS file,
Channel Hub account/profile component, Channel Hub runtime, Config Core
production module, Creator, Command Panel, or `docs/designSpecs.html` was
touched — verified by `git status` on each of those paths.

Nothing was committed, pushed, or deployed.

---

## 3. Sources read

Brief `docs/parking3.md`; `AGENTS.md`; DS-R0/DS-R1/DS-R2 reports;
`docs/variant-layer/DECISIONS.md` (D-001…D-034, this closure adding **D-034**); all 16 DS-R1 `shapeContracts/**`
modules; `presentationOverridesSchema.js`, `presentationResolver.js`,
`presentationDiagnostics.js`; all 9 `shared/designStudio/*` modules; frontend
control/preview registries, loaders, and 20 probe fixtures; all DS-R1/DS-R2
suites and synthetic fixtures; the complete Switchboard source
(`switchboard/*.jsx`, `switchboardViewModel.js`, `switchboardPresentationAdapter.js`,
`contextPresentationAdapter.js`, `focusContainment.js`) and all 9 namespaced CSS
files; `switchboardScenes.js` (47 fixture scenes) and the R3A harness;
`rora-frontend/index.html` font registry; `vite.config.js`,
`playwright.config.ts`; Channel Hub / Config Core / builder / recipe-instance
regression owners.

Verified in source, not from reports. The DS-R2 YELLOW was confirmed by reading
the actual guard in `compoundOperations.mjs`, not its description.
`SOURCE_VERIFIED`

---

## 4. Current Switchboard visual recon

The canonical presentation is fully token-driven under an isolated `.sbw` root
(`switchboard.tokens.css`): a near-black dark-neutral base (`--sbw-bg #0a0b0e`),
layered wall/stage/panel/elevated/sunken surfaces, three hairline weights, a
restrained ember accent (`--sbw-ember #f07a4b`) plus semantic live/gold/rose/
iris/danger hues, a four-step text ramp (`text` / `dim` / `mute` / `faint`, the
last two raised in R6A for AA), three type families (Space Grotesk identity,
IBM Plex Sans body, IBM Plex Mono signage), five radii, two shadows, a two-tone
focus ring, reference geometry, and capped motion with a reduced-motion block.

Surfaces audited: Verse shell, domain mast (+ crest), Floor/node wall, room
groups, channel nodes (title, topic, latest line, unread badge, presence minis,
policy chip, media tag, tombstone, locked placeholder), channel ribbon, stage,
stage mast, message list, composer (+ attachment chip, pending overlay, failure
row), People / Material / Reference context, live dock, status/skeleton, and the
profile card. States audited across the 47 accepted fixture scenes: default,
selected, unread, dense, private member/outsider, posting-disabled, archived,
typed denial, loading, stale, offline, recoverable error, failed send, long
content, removed/restricted, and the context surfaces.

**Recon finding — geometry is not colour.** Wall width, stage measure,
breakpoint recomposition, entity order, visibility, and dock behaviour are
structural and were classified `FIXED_NOT_MUTABLE`, per DS-R0's standing
guidance. `SOURCE_VERIFIED`

**Recon finding — nine hardcoded literals.** Most appearance flows through
`--sbw-*`, but three gradients (mast, stage mast, selected node), the crest
radial gradient, the resting node's transparent background/border/elevation, the
node title type, three text-role colours, the composer surface/radius, and the
context surface are component-literal today. They are listed in §14.3 as the
exact prerequisite for any live Apply path. `SOURCE_VERIFIED`

---

## 5. Mutability readiness ledger

Full ledger: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_visual_presets_v1.md` §2.

| Classification | Count | Effect |
|---|---|---|
| `OWNER_APPROVED_MUTABLE` | **29** | The approved v1 set — every formal preset entry. |
| `OWNER_CANDIDATE_MUTABLE` | 0 | — |
| `FIXED_NOT_MUTABLE` | 12 groups | Structurally refused by the contract. |
| `NOT_YET_DECIDED` | 0 | — |

**Reconciled count — correction to DS-RP's own earlier reporting.** The closure
brief anticipated "31 approved visual properties, subject to the final
reconciled ledger count". The true total is **29**. The original DS-RP summary
double-counted: it reported 29 `OWNER_CANDIDATE_MUTABLE` *plus* 2
`NOT_YET_DECIDED`, while the 29-row detail table already contained the two
profile rows. 27 previously-candidate + 2 profile = **29** declared visual
coordinates. Nothing the owner approved was dropped; the earlier summary line
was simply wrong, and it is corrected here and in the specification.

Recorded as **D-034** in `docs/variant-layer/DECISIONS.md`: the approval is
presentational only and grants no mutability over structure, layout, responsive
recomposition, visibility, behaviour, permissions, privacy, membership,
moderation, data projection, profile content/fields/viewer scope/placement/
dimensions/roles/editability, or renderer ownership. Approving mutable
coordinates does not freeze the canonical Switchboard base.

Each of the 29 candidate rows records surface, property key, current canonical
value, DS-R1 value kind, DS-R2 control key, permitted scopes, accessibility and
contrast dependency, base participation, and its evidence source (the exact
token or component literal). No property was promoted to mutable because it
exists in CSS — §3.4 of the brief was applied literally. `SOURCE_VERIFIED`

---

## 5b. Files changed (complete)

**New — backend / shared**
`backend-logic/verseArch/shapeContracts/namedPresetSchema.js` ·
`backend-logic/tests/fixtures/designStudioSwitchboardContract.mjs` ·
`shared/designStudio/presetExpansion.mjs` ·
`shared/designStudio/recipes/switchboard/switchboardPresetCatalog.mjs` ·
`shared/designStudio/recipes/switchboard/switchboardTokenProjection.mjs`

**New — tests**
`backend-logic/tests/designStudioNamedPresetSchema.mjs` ·
`backend-logic/tests/designStudioPresetExpansion.mjs` ·
`backend-logic/tests/designStudioSwitchboardPresetCatalog.mjs` ·
`backend-logic/tests/designStudioPaintFoundation.mjs` *(closure)* ·
`rora-frontend/src/designStudio/__tests__/switchboardPresetPreview.contract.mjs` ·
`rora-frontend/tests/visual/ds-rp-channel-hub-presets.spec.ts` ·
`rora-frontend/tests/visual/ds-rp-preset-binding.css`

**New — fixtures**
10 switchboard preview probes + `paintSurfaceProbe.mjs` under
`rora-frontend/src/designStudio/__fixtures__/`

**Edited — bounded hunks only**
`shapeContractSchema.js` (schema `1.1.0`, preset gating) ·
`presentationCapabilitySchema.js` (optional `namedPresets`, paint contrast
target) · `shapeContractErrors.js` (8 diagnostics) · `valueSchema.js` (`paint`
kind) *(closure)* · `presentationResolver.js` (paint-aware conservative
contrast) *(closure)* · `shapeContracts/index.js` (export) ·
`shared/designStudio/registryCatalog.mjs` (1.1.0 versions, switchboard
previews/renderers, `paint.surface.v1`) · `previewFixtureFactory.mjs`
(composition fixture) · `compoundOperations.mjs` (`presetOrigin`) ·
`registryDiagnostics.mjs` (6 diagnostics) · `staticPreviewLoaders.js` ·
`staticControlLoaders.js` *(closure)* ·
`designStudioLogicalFoundationIsolation.mjs` (module manifest)

**Docs**
`docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_visual_presets_v1.md` ·
this report · `docs/variant-layer/DECISIONS.md` (**D-034**) ·
`docs/reports/self-verse-variant-layer/design-studio/ds-rp-channel-hub-preset-evidence/` (105 PNGs + INDEX)

**Untouched:** every Channel Hub Switchboard component and CSS file, Channel Hub
account/profile components and runtime, Config Core production modules, Creator,
Command Panel, `docs/designSpecs.html`, and the owner's parking briefs.

---

## 6. Named-preset schema design

New module `backend-logic/verseArch/shapeContracts/namedPresetSchema.js`, wired
into `presentationCapabilitySchema.js` and `shapeContractSchema.js`.

```js
{ presetKey, version, status, labelKey, descriptionKey, kind,
  surfaceCompatibility, allowedScopes, entries, inheritance, compatibility }
```

- `kind` ∈ `verse_theme` | `surface_preset`. A Verse theme may span several
  declared surfaces but is restricted to `verse`/`surface` scope kinds, because
  V1.1 has no reviewed cross-surface group precedence model — the ambiguous
  shape is rejected rather than invented. A surface preset must declare exactly
  one surface.
- `entries[]` = `{ surfaceKey, propertyKey, value }`. Each references a declared
  surface and an independently declared, still-post-creation-mutable property,
  and each value is parsed by that property's own DS-R1 `valueSchema`. Bounds,
  enum vocabularies, units, and scopes are never widened.
- `inheritance.inherited[]` and `inheritance.excluded[]` (the latter carrying a
  stable `reasonKey`) complete the accounting: **every theme-eligible property
  on every compatible surface must appear exactly once** across set / inherit /
  exclude, or the contract fails to seal with `incomplete_preset_accounting`.
  Omission can never silently mean "forgotten".
- Preset scopes must be independently permitted by **every** entry's property, so
  a preset can never reach a scope a property refuses.
- No concrete Verse/room/channel/member ID can be expressed: preset scopes are
  scope *kinds* only, and `parseAllowedScope` rejects an ID field outright.
- Every human-facing string is a stable key (`labelKey`, `descriptionKey`,
  `reasonKey`), which structurally excludes CSS, HTML, JavaScript, selectors,
  URLs, and module paths from preset data.

New typed diagnostics: `invalid_named_preset`, `unknown_preset_key`,
`unsupported_preset_capability`, `incompatible_preset_surface`,
`incompatible_preset_scope`, `ineligible_preset_status`,
`incomplete_preset_accounting`, `duplicate_preset_coordinate`. All carry the
existing safe public form (no stack, path, or input body). `SCHEMA_VERIFIED`

---

## 7. Compatibility, hash, and lifecycle

**Version.** `SHAPE_CONTRACT_SCHEMA_VERSIONS = ["1.0.0", "1.1.0"]`. The successor
is additive and exact; `1.2.0` fails closed with
`unsupported_contract_schema_version`. There is no nearest-version fallback.

**Gating.** `namedPresets` requires contract schema `1.1.0` **and** presentation
capability `1.1.0`. A `1.0.0` contract that declares presets is rejected. The
region is **absent**, not empty, on `1.0.0` contracts, so every existing DS-R1
contract hash is byte-identical after the successor landed — proven by the
unchanged DS-R1 suite. `SCHEMA_VERIFIED` `TEST_VERIFIED`

**Hash.** Presets participate in the Shape Contract hash through the normal
canonicalisation path. Proven: object insertion order and semantic-set ordering
do not change the hash; a changed preset value, an added/removed preset, and a
changed `labelKey` all do; a tampered stored hash fails `parseShapeContract`.

**Normative-field rule (explicit).** *Every* descriptor field, including
`labelKey` and `descriptionKey`, is normative. There is no non-normative preset
field; renaming a label is a reviewed contract change.

**Lifecycle.** `draft` | `frozen` | `deprecated`. `frozen` is the only
production-eligible status; `draft` is reachable only under explicit
draft/test eligibility; `deprecated` can never be applied again and must record
`compatibility.deprecatedIn` (which a non-deprecated preset must not carry). All
ten presets ship as `draft` — they are structurally incapable of production
application today. `TEST_VERIFIED`

---

## 8. Preset expansion topology

`shared/designStudio/presetExpansion.mjs` — pure, React-free, transport-free.

```text
validated 1.1.0 contract + presetKey + authority-validated target
        -> expandNamedPreset (injects the DS-R1 parser, never duplicates it)
        -> generateAtomicOperationBatch (presetOrigin, allowMixedScopes)
        -> parseLocalPresentationDraft  [DS-R1 is the single validator]
        -> { ok, presetKey, presetVersion, batchKey, operations[],
             affectedProperties[], inheritedProperties[], excludedProperties[] }
```

Guarantees, each individually tested: exact contract and preset identity
(optional `expectedBinding` rejects a stale contract hash); status eligibility;
surface and scope compatibility; only declared entries expand; the batch is
atomic — one bad coordinate yields **zero** operations; DS-R1 owns the
deterministic order; affected properties are reported; the duplicate-coordinate
rule is unchanged; nothing is persisted; no actor authority is inferred, and a
target without `authorityValidated === true` is refused.

**The DS-R2 guard is preserved, not weakened.** A caller-supplied ad-hoc
`presetDescriptor` still returns `preset_schema_unavailable` — the global
registry may never invent recipe-specific values. Named presets reach the batcher
only through `presetOrigin`, which the expander reads back out of the validated
contract. A malformed `presetOrigin` is refused.

Proven interplay with granular editing: apply a preset → change one property →
reset that property (a `delete`, revealing the recipe base, never a copied
fallback) → switch presets → remove preset-created entries → and an entity
created *after* a Verse-scope preset inherits it (`source: "verse"`).
`TEST_VERIFIED`

---

## 8b. Background paint foundation (closure)

The Studio's approved background-paint capability is DS-R1 value kind `paint`,
added alongside — never replacing — the single-colour `color` kind:

```js
{ mode: "solid",           color }
{ mode: "linear_gradient", angle, stops[] }
{ mode: "radial_gradient", shape, focalPoint: { x, y }, stops[] }
```

Bounds, all schema-enforced and tested: 2–5 stops; positions finite, within 0…1,
**strictly increasing**; integer angle 0…360 **canonicalized so 360 becomes 0**;
shape ∈ `circle` | `ellipse`; focal point within 0…1; colours in the property's
declared formats; exact keys everywhere; deterministic, insertion-order
independent, deeply frozen, and hash-participating.

**Angle canonical equivalence.** `0deg` and `360deg` are the same rendered
paint, so the parser normalizes `360` to `0` before canonicalization. Two
identical gradients therefore cannot produce two different canonical values or
two different contract hashes. Proven end to end: the normalized values are
deep-equal, their canonical bytes match, their projected CSS matches, and
sealing a contract at `360` yields byte-identical `contractHash` to sealing at
`0` — while `90` still changes it and `361` is still rejected (normalization is
not wrap-around). `TEST_VERIFIED` Rejected outright: arbitrary CSS gradient strings, conic
gradients, URLs, images, remote values, custom functions, selectors, animation,
executable data, and unbounded stop lists. `SCHEMA_VERIFIED`

**Six** coordinates accept paint (`shellBackground`, `mastSurface`,
`floorSurface`, `nodeSelectedSurface`, `stageSurface`, `stageMastSurface`).
Every other colour coordinate — text, topic, accent, borders, hairlines, focus,
and the small utility surfaces — stays a single `color`, so a gradient can never
land where it would harm legibility. A test asserts both directions: the paint
control refuses a `color` property and `color.solid.v1` refuses a paint one.

**Contrast is conservative across the whole interpolated field, not the stops.**
An earlier revision of this work judged a gradient by its declared stops. That
was **unsound**, and the regression test now records why: mid-grey text on a
`#000000 → #FFFFFF` gradient clears 3:1 at *both* endpoints — stop-only
reasoning reports ~3.95:1 — while the interpolation passes straight through the
text's own luminance and renders at **1:1**.

`paintContrastLowerBound` in `valueSchema.js` is now the single authority, and
it is analytic rather than sampled. Browsers interpolate each sRGB channel
linearly between adjacent stops and the sRGB→linear transfer is monotonic, so
within one segment every channel's linear-light value stays between its two
endpoint values. Relative luminance is a positive weighted sum of three
independently bounded terms, giving a guaranteed enclosure for all `t`:

```text
L(t) ∈ [ Σ wᵢ·min(lᵢ₀, lᵢ₁) , Σ wᵢ·max(lᵢ₀, lᵢ₁) ]
```

The bound is evaluated **per interpolation segment**. If the foreground
luminance falls inside a segment's enclosure the segment can render text on its
own luminance, so the bound is `1.0` and the pair fails. The enclosure can
under-state contrast but can never over-state it.

`validateOpaqueContrast` delegates to it, so the resolver, the certification
suite, and the preset catalog all use one implementation — the weaker
stop-based helper that briefly existed in the recipe projection was **deleted**
rather than left to drift. Anything not provably opaque (any alpha anywhere)
returns `contrast_indeterminate` and fails closed.

Two independent proofs back the analytic bound: a **dense sampling check** that
walks 257 points per segment across five real foreground/gradient pairs and
asserts no sample ever beats the bound, and browser measurement in the
Playwright suite. Browser sampling **supplements** the proof; it is never the
logical authority. `TEST_VERIFIED`

**Canonical gradients replace the flat approximations.** The three real
production gradients are recorded structurally and project to exactly the CSS
production paints today:

| Coordinate | Projected CSS |
|---|---|
| `domain_mast.mastSurface` | `linear-gradient(180deg, #101319 0%, #0B0D12 100%)` |
| `stage.stageMastSurface` | `linear-gradient(180deg, #101319 0%, #0E1014 100%)` |
| `channel_node.nodeSelectedSurface` | `linear-gradient(180deg, #15130F 0%, #121216 100%)` |

Serialization happens **only** in the recipe-owned projection; a test asserts
the canonicalized contract contains no `linear-gradient(`, `radial-gradient(`,
`url(`, or `deg,` anywhere. `TEST_VERIFIED`

**Gradients are not gratuitous.** Nine presets keep solid paints so their
accepted character is preserved; **Ember Court** carries the family's single
gradient on the domain mast (`#1A140E` → `#14100C`, 180°). A test locks that
count at exactly one.

**Latent bug found and fixed during this work:** `rawSyntheticSwitchboardContract()`
shallow-copied base values, so a caller mutating a returned paint reached back
into the shared `SWITCHBOARD_CANONICAL_BASE` constant and silently corrupted it
for every later reader. The canonical base is now deep-frozen and the fixture
deep-clones. Found because one test's mutation leaked into another's
expectations. `TEST_VERIFIED`

---

## 8c. Profile-surface closure

Profile styling is approved as visual-only, so the two coordinates moved from
*excluded* to *set* in all ten presets: the card surface follows the preset's own
channel card and the radius follows its radius language. Dark presets keep a
coherent dark card; Porcelain, Terrace, and Vellum get coherent light cards,
closing the earlier "dark blob on a light theme" mismatch.

Nothing else about profile changed, and tests prove it: only the two declared
`mutablePropertyKeys` are ever touched; preset data contains none of
`display_name`, `avatar`, `bio`, `viewerScopes`, `requiredFields`,
`optionalFields`, `payloadContractKey`, `placementKey`, or `rendererKey`; viewer
scopes remain `member`/`public`/`self`; and each card's tone must match its
shell's tone with profile text at ≥4.5:1. Evidence:
`11-profile-specimen-*.png` for the canonical base, two dark presets, and all
three light presets. `TEST_VERIFIED`

---

## 9–13. Catalog, base, distinctiveness, value and inheritance maps

The complete catalog — ten preset dossiers, the canonical base reference, the
distinctiveness matrix, the full 29-coordinate × 11-column value map, and the
inheritance/exclusion maps — is the specification document:

`docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_visual_presets_v1.md`

Summary:

| Preset | Luminance | Typography | Radius | Elevation | Accent | Character |
|---|---|---|---|---|---|---|
| **Midnight** | 20.4 dark | Cormorant Garamond 600/16 | 12 | lifted | moonlight blue-grey | calm nocturnal |
| **Foundry** | 18.7 dark | Archivo 700 | 2 | flat | ember | industrial |
| **Porcelain** | 1.1 light | Inter 600 | 10 | hairline | deep teal | clinical daylight |
| **Terrace** | 1.2 light | Spectral 500 | 14 | hairline | burnt sienna | human, unhurried |
| **Signal** | 19.5 dark | IBM Plex Mono 500 | 4 | flat | cyan | technical console |
| **Vellum** | 1.2 light | Newsreader 600/14.5 | 6 | hairline | ink blue | reading-first |
| **Basalt** | 18.7 dark | Montserrat 600 | 16 | lifted | desaturated slate | soft stone |
| **Ember Court** | 20.0 dark | *inherited* 700/14 | 8 | hairline | gold | regal warmth |
| **Meridian** | 16.4 dim | IBM Plex Sans 600 | 10 | lifted | mint | airy middle ground |
| **Kiosk** | 19.6 dark | Inter 700/15 | 0 | flat | amber | utilitarian |

Three light, one dim, six dark. Automated gate: all **45** preset pairs differ on
≥4 of 6 structural axes, and no two presets resolve to the same presentation —
this family is not recolours. `TEST_VERIFIED`

**Canonical base.** Not a preset, never applicable as an override; it is the
contract's recipe layer and every surface's `baseValues`. Since the closure its
three gradient coordinates are **structured paint values**, not flat
transcriptions, so the base reproduces the real production appearance (§8b).

**Accounting (closure).** Set/inherit/exclude per preset: 29/0/0, 28/1/0,
27/2/0, 28/1/0, 27/2/0, 28/1/0, 28/1/0, 27/2/0, 28/1/0, 29/0/0 — each totalling
the 29 approved coordinates. Inheritance is still used where the canonical value
is genuinely right (Ember Court inherits both font families on purpose). With
profile styling approved, nothing remains outside preset authority, so the v1
family uses **no exclusions**; the exclusion mechanism stays in the schema and
is covered by the schema suite.

**Status.** All ten are `frozen` at `1.0.0` — the official v1 identities. A test
proves the pair of facts that matter: a frozen preset passes the lifecycle gate,
*and* the containing contract remains `draft`, `testOnly`, and freeze-ineligible,
so nothing can be applied to production or used to create a Verse.

---

## 14. Preview architecture

### 14.1 Registry

Nine new preview definitions (one per declared surface plus a whole-composition
preview) and nine renderer identities, all `testOnly`, all bound to the synthetic
recipe key `synthetic_switchboard_recipe`. Seven DS-RP frames
(`desktop_1440`…`zoom_200`) and seventeen states (including `dense`, `private`,
`postingDisabled`, `stale`, `offline`, `denied`, `people`, `material`,
`reference`, `focus`) are registered as stable keys. Literal loader entries map
to nine new `.mjs` probe modules. Production eligibility lists **zero** of them.

### 14.2 Fixture and envelope

One stable synthetic content set (`fixture.synthetic.switchboardComposition.v1`)
is shared by every preset, so a comparison shows styling and never content drift.
It is byte-deterministic, bounded, and free of real identity, private fields,
URLs, emails, clocks, randomness, and transports. The DS-R2 safe envelope accepts
a preset-generated draft unchanged and still rejects an injected `actorId` or a
URL-shaped string. `TEST_VERIFIED`

### 14.3 Visual wrapper and the production-literal finding

Preset values reach the **real** Switchboard components through the recipe-owned
token projection (`switchboardTokenProjection.mjs`), which emits `--sbw-*`
properties the production CSS already consumes, plus `--dsrp-*` binding tokens
for the nine places production still hardcodes a literal (§4). A small test-only
binding stylesheet applies those nine. No production component or CSS file was
modified; the binding layer is also the exact prerequisite list for a future
live Apply path.

**Real defect found by looking at the evidence, then fixed:** elevation and the
keyboard focus ring are both painted with `box-shadow`. Binding elevation without
re-asserting `:focus-visible` **silently erased the focus ring on every `flat`
preset** (canonical base, Foundry, Signal, Kiosk). Caught by the focus-visibility
check, fixed by giving the focus ring higher precedence, and recorded as a
collision any live implementation must solve. `TEST_VERIFIED`

**Second defect found by eye:** the mast crest is a hardcoded dark radial
gradient and stayed a black blob on all three light presets. Bound to the card
surface and certified title ink.

---

## 15. Visual evidence catalog

`docs/reports/self-verse-variant-layer/design-studio/ds-rp-channel-hub-preset-evidence/`
— **105 PNGs** + `INDEX.md`, all fixture-only, identical content/target/viewport
per row.

Per row (canonical base + ten presets): `01-overview-1440`,
`02-floor-specimen`, `03-phone-390`, `04-states-focus` (unread + selected +
keyboard focus), `05-posting-disabled`, `06-error`. Plus a full seven-viewport
sweep for Midnight and Porcelain, People/Material/Reference frames, loading /
empty / stale frames, a reduced-motion frame, and (closure) six `11-profile-specimen-*`
frames covering the canonical base, two dark presets, and all three light
presets. `BUILD_VERIFIED`

---

## 16. Accessibility and contrast results

22 certified pairs × the **ten presets** = **220/220 pass** at 4.5:1 for text and
3:1 for non-text indicators. Paint backgrounds are judged by the conservative
**whole-field lower bound** across every interpolation segment (§8b), not by
their declared stops.

The **canonical base is deliberately excluded from that pass count**. It is not
a preset, and it does not clear all 22 pairs: its selection edge fails two of
them (F-5, quantified below). A separate test pins that fact so it cannot drift
silently. Claiming "242/242" across eleven rows would have been false.

| Preset | min ratio | max ratio |
|---|---|---|
| terrace | 4.50 | 15.17 |
| foundry | 4.92 | 16.64 |
| meridian | 4.94 | 14.15 |
| porcelain | 5.24 | 18.11 |
| basalt | 5.47 | 15.87 |
| vellum | 5.50 | 16.15 |
| signal | 5.98 | 16.53 |
| midnight | 6.34 | 19.99 |
| emberCourt | 6.53 | 16.80 |
| kiosk | 7.28 | 18.42 |

Pairs cover mast identity, room heading, channel title on card / Floor /
selected, topic on card and selected, unread count on card / Floor / selected,
focus ring on shell, selection edge on two beds, message body and author, stage
mast, composer typed text and note, context body and heading, and sunken/disabled
text.

Also certified: keyboard focus visible in a real browser after `Tab` for all 11
rows; selected/unread/private/disabled/error distinguishable without colour
alone (selection edge 5.6–8.5:1 against the resting card, plus a surface shift
and a shape marker); reduced motion honoured; **no horizontal overflow** for all
11 rows at all 7 viewports (77 checks); rendered colours and font stacks in the
browser match the projected tokens exactly; rendered channel-title contrast
re-measured in-browser ≥4.5:1 for all ten presets.

**Honest finding on the canonical base**, which is *not* a preset: its selected
edge (`--sbw-ember-dim`) is 2.50:1 against the Floor and 2.39:1 against the
selected card, below the 3:1 non-text minimum. Production also draws a 3px
`#F07A4B` bar at 5.9:1 and a background shift, so selection is not colour-alone
and this is a weak-edge observation, not a conformance failure. Every DS-RP
preset raises it above 3:1. A test locks this observation so it cannot silently
change. `TEST_VERIFIED`

**Midnight typography.** The registry's script faces (Pacifico, Courgette,
Playwrite IS, Delius Swash Caps, Edu AU) are all unsafe for channel-name scanning
at UI sizes. Resolution: Cormorant Garamond — the closest approved expressive
face — at a raised 16px measure, with body/UI text left in the highly readable
canonical families. Nothing was installed or downloaded. `FONT_REGISTRY_GAP`
recorded in §21.

---

## 17. Focused tests

| Suite | Checks |
|---|---|
| `backend-logic/tests/designStudioNamedPresetSchema.mjs` | **29** |
| `backend-logic/tests/designStudioPresetExpansion.mjs` | **25** |
| `backend-logic/tests/designStudioSwitchboardPresetCatalog.mjs` | **17** |
| `backend-logic/tests/designStudioPaintFoundation.mjs` *(closure)* | **24** |
| `rora-frontend/src/designStudio/__tests__/switchboardPresetPreview.contract.mjs` | **12** |
| `rora-frontend/tests/visual/ds-rp-channel-hub-presets.spec.ts` (Playwright) | **14** |
| **Total new** | **107 node + 14 browser** |

Commands:

```bash
node backend-logic/tests/designStudioNamedPresetSchema.mjs
node backend-logic/tests/designStudioPresetExpansion.mjs
node backend-logic/tests/designStudioSwitchboardPresetCatalog.mjs
node backend-logic/tests/designStudioPaintFoundation.mjs
node rora-frontend/src/designStudio/__tests__/switchboardPresetPreview.contract.mjs
cd rora-frontend && npx playwright test ds-rp-channel-hub-presets.spec.ts
DS_RP_CONTRAST_REPORT=1 node backend-logic/tests/designStudioSwitchboardPresetCatalog.mjs  # full matrix
```

---

## 18. Predecessor and adjacent regressions

| Group | Result |
|---|---|
| DS-R1 (foundation, resolver, isolation) | **61/61** |
| DS-R2 (authorities, isolation, control, preview) | **40/40** |
| DS-RP focused (schema, expansion, catalog, paint, preview) | **107/107** |
| Builder catalog / compiler / preview | **746/746** |
| Config Core, canonical provider, runtime projection, canonicaliser, D-023, mutation registry, client invalidation, recipe instances | **246/246** |
| Channel Hub backend (account, context, dock, wall, phase 2/3, runtime, adapters, presentation selection, variant validation) | **238/238** |
| Channel Hub frontend contracts (30 suites) | **345** numeric across 25 suites + 5 pass/fail-style suites, all green |
| Switchboard R6A browser floor | **26/26** |

Zero regressions.

Existing tests edited, all to track owner-approved reality rather than to relax
a rule:

1. `designStudioLogicalFoundationIsolation.mjs` — the dormant-module manifest
   gained `namedPresetSchema.js`. The assertion demands an **exact** list, so it
   stays exactly as strict.
2. `designStudioPresetExpansion.mjs` — operation counts 27 → **29** (profile is
   now approved and set); the "excluded profile" assertion became an
   "approved and set" assertion; the draft-status test was **split and
   strengthened** into (a) frozen presets pass the lifecycle gate while the
   contract stays production-ineligible and (b) draft *and* deprecated presets
   are both refused.
3. `designStudioSwitchboardPresetCatalog.mjs` — paint-aware contrast and value
   assertions; the profile test was rewritten from "must be excluded" to "must
   be coherent", and a **new** test asserts preset data cannot touch profile
   content, viewer rules, or authority.
4. `switchboardPresetPreview.contract.mjs` — the resolved `floorSurface`
   expectation became a structured paint value.

The hostile-token scan in the catalog suite was narrowed from `/gradient/` to
`/gradient\(/` so the structured `linear_gradient` **mode enum** is allowed while
a CSS gradient **function call** is still forbidden. That is the intended
boundary, and the surrounding assertions (no `url(`, no `https?:`, no braces,
no parentheses anywhere in leaf values) are unchanged.

---

## 19. Lint, build, and bundle isolation

- Backend syntax: `node --check` clean on all touched backend and shared modules.
- Frontend lint: `npx eslint src/designStudio` clean. The repository-wide run
  reports 25 errors / 48 warnings, **all in pre-existing feature files**; no
  DS-RP path appears. The Playwright spec is outside the eslint config's scope
  (reported as ignored, not failing).
- Production build: `npm run build` succeeded (19.0s on the closure re-run).
- **Post-build isolation scan: clean.** `rora-frontend/dist/` contains no match
  for `DS_R2_PREVIEW_PROBE__`, `DS_R2_CONTROL_PROBE__`, `synthetic_switchboard_recipe`,
  `synthetic_channel_recipe`, `switchboard.preset.`, `fixture.synthetic.`,
  `namedPresets`, `expandNamedPreset`, `paint.surface.v1`, `designStudio`, or
  any `--dsrp-*` token. `BUNDLE_VERIFIED`
- No Studio route, mount, Command entry, or Creator entry was created. The
  harness page and binding stylesheet are not Vite build inputs.

---

## 20. Findings by severity

| # | Severity | Finding | State |
|---|---|---|---|
| F-1 | P0 | Zero owner-approved mutable Channel Hub properties. | **CLOSED** — owner approved all 29; recorded as D-034 |
| F-2 | P1 | Elevation and the focus ring share `box-shadow`; binding elevation erased the keyboard focus ring on all `flat` presets. | **FIXED** in the binding layer + regression test |
| F-3 | P1 | Nine production literals block preset expression. | **OPEN BY DESIGN** — documented prerequisite for live Apply; not required for DS-R3 |
| F-4 | P2 | The mast crest stayed a dark blob on all light presets. | **FIXED** in the binding layer |
| F-5 | P2 | Canonical base selection edge is 2.50:1 (below 3:1 non-text); mitigated in production by a 5.9:1 bar and a surface shift. | **REPORTED** + locked by test |
| F-6 | P2 | No approved font is safe for "cursive-like" channel titles at UI size. | **ACCEPTED** — Cormorant Garamond approved; `FONT_REGISTRY_GAP` retained as non-blocking polish |
| F-7 | P2 | Profile card stayed canonical dark on light presets. | **CLOSED** — profile styling approved; coherent per-preset treatments + evidence |
| F-8 | P3 | Gradients were outside the DS-R1 value families; three canonical values were flat transcriptions. | **CLOSED** — strict `paint` family; structured canonical gradients |
| F-9 | P3 | Running the R6A regression rewrote 8 accepted evidence PNGs. | **RESTORED** (both times); worktree clean |
| F-10 | P2 | `rawSyntheticSwitchboardContract()` shallow-copied base values, letting a caller mutate the shared canonical constant. | **FIXED** — deep-frozen base + deep-cloning fixture |
| F-11 | P3 | DS-RP's own ledger summary double-counted the profile rows (29 + 2 read as 31). | **CORRECTED** — reconciled to 29 in report and spec |
| F-12 | **P1** | Gradient contrast was judged by declared stops only. Unsound: a `#000000→#FFFFFF` gradient reports ~3.95:1 against mid-grey text yet renders **1:1** between the stops. | **FIXED** — analytic per-segment enclosure in `paintContrastLowerBound`; weaker duplicate deleted; regression + dense-sampling proofs added |
| F-13 | P2 | `0deg` and `360deg` are the same paint but produced different canonical values and contract hashes. | **FIXED** — `360` canonicalized to `0` at parse; hash equivalence proven, `361` still rejected |

---

## 21. Owner decisions — resolved

All five decisions the original YELLOW depended on were made in the closure
brief and are recorded as **D-034**:

| Decision | Outcome |
|---|---|
| Mutability ledger | **APPROVED** — 29 visual-only properties as the v1 set |
| Profile-card styling | **APPROVED** — visual-only; content/privacy/authority unchanged |
| Ten-preset family | **ACCEPTED** as official v1, frozen at `1.0.0` |
| Midnight's expressive face | **ACCEPTED** — Cormorant Garamond; `FONT_REGISTRY_GAP` non-blocking |
| Solid + gradient backgrounds | **APPROVED** — implemented as the strict `paint` family |

Nothing is left blocking. Two items remain scheduled, not open questions:
tokenizing the nine production literals before any **live Apply** path (not
required for DS-R3), and the owner's continuing freedom to polish canonical base
values until the real Channel Hub Shape Contract is frozen.

---

## 22. Owner review catalog

| Preset | Character | Major changes | Deliberately inherits | A11y | Gap | Recommendation |
|---|---|---|---|---|---|---|
| **Midnight** | Calm nocturnal, near-black | shell/Floor/card black staircase, Cormorant titles @16px, blue-grey accent, lifted 12px | — | 6.34–19.99 | `FONT_REGISTRY_GAP` (accepted) | **APPROVED** |
| **Foundry** | Warm industrial, border-led | warm browns, 2px radius, flat, Archivo 700, ember | title size | 4.92–16.64 | — | **APPROVED** |
| **Porcelain** | Cool daylight | full light system, white cards, deep teal, hairline | title size, weight | 5.24–18.11 | — | **APPROVED** |
| **Terrace** | Warm clay, unhurried | warm light, Spectral 500, 14px radius, sienna | title size | 4.50–15.17 | — | **APPROVED** |
| **Signal** | Technical console | cool dark, mono titles, 4px, flat, cyan | title size, mast family | 5.98–16.53 | — | **APPROVED** |
| **Vellum** | Reading-first paper | warm light, brightest stage, Newsreader, ink blue | title weight | 5.50–16.15 | — | **APPROVED** |
| **Basalt** | Soft cool stone | low saturation, 16px radius, lifted, slate | title size | 5.47–15.87 | — | **APPROVED** |
| **Ember Court** | Regal warmth | warmest dark, gold accent, 700/14px | both font families | 6.53–16.80 | — | **APPROVED** |
| **Meridian** | Airy middle ground | dim slate, mint, lifted, largest card lift | title size | 4.94–14.15 | — | **APPROVED** |
| **Kiosk** | Utilitarian legibility | zero radius, heavy borders, Inter 700/15, amber | — | 7.28–18.42 | — | **APPROVED** |

Recommendations:

- **Strongest default alternative:** **Basalt** — closest in spirit to the
  canonical base, calmer, and the least risky switch for existing members.
- **Most expressive:** **Midnight** (with **Ember Court** as the warm runner-up).
- **Most minimal:** **Porcelain**.
- **Most readable for dense communities:** **Signal**, with **Kiosk** for
  low-vision or shared-screen contexts.
- **Best demonstration of the Studio's range:** **Midnight → Porcelain →
  Kiosk** shown in sequence: near-black expressive, full light, and utilitarian
  high-contrast, all from the same contract with no renderer change.

All ten are **APPROVED** as the official v1 family. Ember Court additionally
carries the family's single gradient (domain mast) and all three light presets
now carry coherent light profile cards.

No new canonical default is selected; that remains an owner decision.

---

## 23. Deviations

1. **All ten presets are `verse_theme`.** The brief allows either kind. Ten
   coherent systems each need cross-surface coordination; `surface_preset` is
   fully implemented and proven by test (including a single-surface catalog
   entry and its wrong-surface rejection) rather than shipped in the ten.
2. **The DS-R2 §11 DS-R1.1 sketch was same-surface only.** DS-RP §9.2 requires
   Verse themes to span surfaces, so the implemented descriptor is broader than
   that sketch while staying strictly narrower than DS-R1's scope model (no
   cross-surface group/entity precedence). The brief outranks the sketch.
3. **Presets are encoded against a synthetic contract**, not `channel_hub` —
   required by §19, which forbids registering or freezing the unfinished real
   contract.
4. **The visual wrapper is a Playwright-side projection plus a test-only binding
   stylesheet**, not a React preview component. The DS-R2 isolation contract
   asserts that no `.jsx`/`.tsx`/`.css` file exists under
   `src/designStudio/`; this approach honours that, keeps the dormant tree
   React-free, and still renders the **real** Switchboard components. **This is
   a DS-RP dormancy assertion only — see §26 for DS-R3's authorization to
   transition it.**
5. **Closure deviation — reconciled property count.** The closure brief expected
   31 approved properties; the reconciled truth is 29, because DS-RP's own
   earlier summary double-counted the two profile rows (F-11). No approved
   property was dropped.
6. **Closure deviation — the profile card has no production surface in the R3A
   harness**, so its evidence is a bounded specimen driven only by the projected
   tokens and the synthetic profile fixture, clearly watermarked
   `FIXTURE_ONLY — PROFILE SPECIMEN`. It renders no real profile field, viewer
   rule, badge, or authority.

---

## 24. Migration result

**No migration.** No SQL was written or executed, no table, column, RPC, policy,
or default was touched, and no stored data was read or rewritten. The schema
successor is additive and in-memory; existing `1.0.0` contracts are byte-identical.

---

## 25. Rollback / removal posture

DS-RP is additive and dormant. Deleting `namedPresetSchema.js`,
`presetExpansion.mjs`, `shared/designStudio/recipes/switchboard/`, the synthetic
contract fixture, the five new suites, the spec, the evidence, and the two
Playwright assets — and reverting the small hunks in `shapeContractSchema.js`,
`presentationCapabilitySchema.js`, `shapeContractErrors.js`, `valueSchema.js`
(the `paint` kind), `presentationResolver.js` (paint-aware contrast),
`registryCatalog.mjs`, `previewFixtureFactory.mjs`, `compoundOperations.mjs`,
`registryDiagnostics.mjs`, `staticControlLoaders.js`, `staticPreviewLoaders.js`,
and the DS-R1 manifest test — returns the repository to the DS-R2 state.

The `paint` value kind is purely additive: no existing property uses it outside
the synthetic contract, and the `color` kind is untouched, so reverting cannot
change any current recipe's behaviour. **D-034** would need to be marked
superseded. No production behaviour depends on any of it.

---

## 25b. Residual risks

| Risk | Likelihood | Mitigation / status |
|---|---|---|
| The nine hardcoded Switchboard literals are never tokenized, so a live Apply would only half-apply a preset. | Medium | Documented as an explicit prerequisite (F-3, §14.3). The test-only binding layer proves exactly which rules are needed. Not required for DS-R3. |
| The owner keeps polishing the canonical base, drifting it away from the recorded values here. | High (expected, sanctioned) | D-034 explicitly permits it. Base values live in one constant; the certification suite re-runs against whatever it holds and will fail loudly if a contrast pair breaks. |
| Preset visual character is certified against the R3A fixture harness, not a live Verse. | Medium | Deliberate — no live transport is permitted in this phase. Fidelity is high because the **real** Switchboard components render the presets, but a live pass is still owed before production activation. |
| Cormorant Garamond's small x-height remains a scanning risk at dense sizes. | Low | Compensated by a 16px title measure and locked by a test; `FONT_REGISTRY_GAP` retained as non-blocking polish. |
| Gradient stops interact badly with a future alpha-capable surface. | Low | Alpha already returns `contrast_indeterminate` and fails closed; no approved coordinate declares `hex8` today. |
| A future recipe copies this preset shape and assumes cross-surface group/entity precedence. | Low | The schema refuses it: Verse themes are restricted to `verse`/`surface` scope kinds, with a typed diagnostic. |

---

## 26. Exact DS-R3 handoff

**Imports**

```js
// contract + presets (backend / node)
import { makeSyntheticSwitchboardContract }
  from "backend-logic/tests/fixtures/designStudioSwitchboardContract.mjs";
import { isNamedPresetEligible, getNamedPreset }
  from "backend-logic/verseArch/shapeContracts/namedPresetSchema.js";
// expansion + read model (shared, React-free)
import { expandNamedPreset, describeNamedPreset }
  from "shared/designStudio/presetExpansion.mjs";
// recipe-owned data + projection
import { SWITCHBOARD_PRESETS, SWITCHBOARD_CANONICAL_BASE,
         resolveSwitchboardPresentation }
  from "shared/designStudio/recipes/switchboard/switchboardPresetCatalog.mjs";
import { projectSwitchboardTokens, contrastRatio }
  from "shared/designStudio/recipes/switchboard/switchboardTokenProjection.mjs";
// registries (frontend, dormant factories)
import { createDesignPreviewRegistry } from "src/designStudio/registries/previewRegistry.js";
import { createDesignControlRegistry } from "src/designStudio/registries/controlRegistry.js";
import { createStaticPreviewLoaderMap } from "src/designStudio/registries/staticPreviewLoaders.js";
```

**Ten preset keys** (all `1.0.0`, all `status: frozen`). The containing
synthetic Shape Contract remains `draft`, `testOnly`, and production-ineligible:
`switchboard.preset.{midnight|foundry|porcelain|terrace|signal|vellum|basalt|emberCourt|meridian|kiosk}.v1`

**Canonical base:** `SWITCHBOARD_CANONICAL_BASE` — a reference row, never an
override.

**Preview keys:** `synthetic.switchboard.preview.{verse_shell|domain_mast|floor|channel_node|stage|composer|context_pane|profile_card}.v1`
and `synthetic.switchboard.compositionPreview.v1`. Loaders are literal entries in
`staticPreviewLoaders.js`; production eligibility returns none.

**Frames:** `desktop_1440`, `desktop_1280`, `tablet_1024`, `tablet_768`,
`phone_390`, `phone_320`, `zoom_200`.
**States:** `default`, `selected`, `unread`, `dense`, `private`,
`postingDisabled`, `loading`, `empty`, `stale`, `offline`, `error`, `denied`,
`people`, `material`, `reference`, `focus`, `unsupported`.

**Local-draft behaviour:** a preset produces `set` operations only; inherited and
excluded coordinates produce nothing; reset is `delete`; switching presets
replaces shared coordinates deterministically; granular edits survive.

**Unsupported/error behaviour:** every failure is a typed diagnostic with zero
operations — `unknown_preset_key`, `ineligible_preset_status`,
`incompatible_preset_surface`, `incompatible_preset_scope`,
`preset_target_not_authority_validated`, `invalid_preset_expansion`,
`preset_schema_unavailable`, `invalid_operation_batch`.

**Focus/accessibility requirement for DS-R3:** the focus ring must outrank any
elevation binding (F-2), and any Apply path must tokenise the nine literals in
§14.3 first.

**Production isolation requirement — CORRECTED.** The original handoff said to
keep `src/designStudio/` free of `.jsx`/`.tsx`/`.css`. That was wrong as a
standing rule: it is a **DS-RP dormancy assertion only**, expressing that *this*
phase created no UI.

DS-R3 is explicitly authorized to:

- create the fixture-only Design Studio overlay components and styles under
  `src/designStudio/` (`.jsx`, `.tsx`, `.css`);
- **narrowly** transition the corresponding assertion in
  `backend-logic/tests/designStudioRegistryIsolation.mjs` ("no live route,
  migration, production registry, or Studio mount was created") so it permits
  those files while still forbidding a route, mount, or production import edge.

DS-R3 must still preserve, without exception:

- zero production import edge (no current frontend or backend entrypoint may
  import the registries, the expander, or the recipe catalog);
- zero Command activation, zero Creator activation, zero live Apply path, zero
  Config Core writer, zero production route;
- literal loader mappings only — no contract-supplied path, no arbitrary dynamic
  import;
- synthetic fixtures only, and complete exclusion of presets, fixtures, probes,
  paint tokens, and synthetic identities from the production bundle;
- the focus ring outranking any elevation binding (F-2).

**Paint additions for DS-R3:** the `paint.surface.v1` control is registered and
compatible with the six paint coordinates. Its visual editor — mode switch,
angle dial, radial shape/focal control, and stop add/remove/recolour/reposition
— is DS-R3's to design and build; DS-RP implemented only the metadata,
compatibility, normalization, and operation generation behind it.

Two paint contracts DS-R3 must honour:

1. **Angle is canonicalized.** An angle dial may hand back `360`; the parser
   normalizes it to `0`. The editor must not treat the two as distinct states,
   and must not attempt its own wrap-around — `361` is out of bounds, not
   `1`.
2. **Contrast is decided by `paintContrastLowerBound`, not by the stops.** A
   gradient editor must call that single authority to decide whether a proposed
   paint is accessible. Sampling stop swatches — or sampling the rendered
   canvas — is a supplement, never the authority, and an `ok: false` result
   (any alpha) must surface as indeterminate and block, not silently pass.

**Unresolved owner decisions:** none. All DS-RP owner decisions are resolved in
§21.

DS-R3 designs and implements the global Studio overlay (choices on the right,
selected preview above, compatible controls below, contract-driven, fixture-only
first). **DS-RP did not begin it.**

---

## 27. Production statement

No commit, no push, no pull request, no deployment, no flag change, no
environment change, no migration, no SQL, no production read or write, no Config
Core Apply integration, no Command or Creator activation, no Channel Hub source
or CSS modification, and no real recipe contract registration or freeze occurred.

---

> **DS-RP GREEN — the owner-approved Channel Hub mutable-property ledger, official ten-preset v1 family, strict solid/linear/radial paint foundation, deterministic preset expansion, coherent profile styling, accessibility evidence, and production isolation are complete. The bounded preset branch is closed, and the project is ready to proceed directly to DS-R3. No Design Studio overlay, live Config Core Apply integration, Creator/Command activation, real Channel Hub Shape Contract freeze, migration, deployment, or production mutation occurred.**
