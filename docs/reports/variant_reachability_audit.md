# Variant Reachability Audit and Validator Realignment

`doc_key: variant_reachability_audit`

**Date:** 2026-08-18
**Brief:** `docs/parking3.md` — Variant Reachability Audit and Validator Realignment
**Grounding:** `doc_key='translation_layer_v2_report'`, `doc_key='translation_layer_v1_report'`, `doc_key='translation_layer_readiness_recon'`
**Executor:** Claude Code (Opus)

---

## 0. Answer to the central question

> Can the platform reach *every* variant it is capable of producing — and does
> anything in the chain wrongly prevent a valid one?

**The discrete space is fully reachable. The continuous space is reachable on
demand but never used on its own, and until this pass roughly one directed
override in six was killed outright by a validator the model was never told
about.**

| | Result |
|---|---|
| Layouts reachable under a directed description | **9 / 9 (100%)** |
| Presets reachable under a directed description | **24 / 24 (100%)** |
| Coordinates that accept a directed override | **38 / 39 (97.4%)** baseline |
| Coordinate values inside declared bounds refused by the plan validator | **0**, except gradients (see B-3) |
| Directed coordinate plans killed by the Design Studio dry-run | **15.4% → 2.6%** after repair |
| Organic plans carrying any override at all | **0 / 60** baseline |

Nothing is missing from the menu. The two real defects are that the menu did not
mention the one rule that can kill a plan, and that a diagnostic collapse was
reporting the friendlier of two real failures. Both are fixed. A third — a
threshold applied to a role it was never chosen for — is real, is already
corrected in a registered contract successor that nothing is bound to, and is
**reported here rather than changed**, per §4.3.

---

## A — Inventory: the true variant space

Derived live from `adapter.buildChoiceSpace()`, never from a prior report.
Reproduce with `node tests/variantReachabilityCorpus.mjs`.

### A.1 The discrete space

| Recipe | Contract (default binding) | Layouts | Presets | Layout × preset |
|---|---|---:|---:|---:|
| `editorial_journal.reader` | `sha256:bee5d89a…` | 3 | 6 | 18 |
| `gallery_showcase.showcase_wall` | `sha256:bc84f2ec…` | 3 | 8 | 24 |
| `chat_community.channel_hub` | `sha256:5c820bd9…` | 3 | 10 | 30 |
| **Total** | | **9** | **24** | **72** |

Plus, on every recipe, 4 tones × 7 hero palettes = 28 builder combinations, which
multiply through: **72 × 28 = 2,016 purely discrete shapes.**

### A.2 The continuous space

39 coordinates across the three recipes:

| Kind | Count | Range per coordinate |
|---|---:|---|
| `color` | 18 | the full 24-bit sRGB space — 16,777,216 values each |
| `paint` | 5 | solid sRGB **only** from a generated plan; gradients preset-only |
| `fontFamily` | 14 | 5–11 faces, **per coordinate** |
| `number` | 1 | `archive_identity.displayNameScale` 0.55–1.0 step 0.01 → 46 values |
| `length` | 1 | `channel_node.cardTitleSize` 13–17px step 0.5 → 9 values |

The V1 recon's per-coordinate font finding holds and is larger than recorded:
Reader carries **three distinct font allowlists across four font coordinates**
(11 / 11 / 8 / 8 faces); Showcase two across six; Channel Hub two across four.
`archive_identity.displayNameFontFamily` accepts `pacifico`, `courgette` and
`deliusSwashCaps`, which `reader_shell.interfaceFontFamily` does not; the
interface list carries `jetBrainsMono` and `ibmPlexMono`, which the display name
does not. Nothing may reach for a shared list, and nothing does.

**The continuous space is where the variant space actually lives**, and it is
five to six orders of magnitude larger than the discrete space. §D shows it is
also, organically, entirely unused.

### A.3 What is registered but unreachable

Both **reviewed contract successors are registered in source and bound to
nothing**, so no new Verse can be born into either:

| Successor | What it changes | Status |
|---|---|---|
| Channel Hub v2 `sha256:a6862aa5…` | `domain_mast.verseTitleColor` → `text.readable.large`, 3:1; four widened font enums | registered, **unbound** |
| Reader v2 `sha256:f2247ed4…` | drops the `discussion` surface → 11 coordinates (D-039's frozen shape) | registered, **unbound** |

`designStudioDefaultBindingPolicy` stamps v1 for all three recipes, so the choice
space correctly describes v1 — the contract a new Verse actually carries. This is
an operator decision, not a defect, but it is load-bearing for §C.

---

## B — Reachability

### B.1 Q1.1 — Is anything absent from the choice space?

**No.** Compared item by item against the live registries:

| | Reader | Showcase | Channel Hub |
|---|---:|---:|---:|
| Layouts in registry / in prompt | 3 / 3 | 3 / 3 | 3 / 3 |
| Presets in contract / in prompt | 6 / 6 | 8 / 8 | 10 / 10 |
| Coordinates in contract / in prompt | 12 / 12 | 13 / 13 | 14 / 14 |
| Hero palettes in catalog / in prompt | 7 / 7 | 7 / 7 | 7 / 7 |
| Presets with an empty description | 0 | 0 | 0 |

No `UNREACHABLE_ABSENT` anywhere. `choiceSpace.mjs` derives everything from the
contract and the layout authority, and the derivation is complete.

### B.2 Q1.3 — Are preset descriptions differentiating?

Yes, and the directed test proves it rather than asserting it: **all 24 presets
were selected by their own directed description, 24/24.** No
`UNREACHABLE_INDISTINCT`, no `CROWDED_OUT`. That generalizes V2's F3 result —
which showed Ember Study's 0/6 was never a copy problem — across the entire
preset space.

### B.3 Q1.2 / Q3.3 — What serialization did lose

Two things, both now fixed.

**B-3a — The prompt advertised a gradient nothing would accept.**
`describeCoordinateBounds` rendered every `paint` coordinate as
`{"mode":"solid",…} or a two-stop {"mode":"linear_gradient",…}`. But
`planValidator.validateCoordinateValue` refuses any non-solid paint from a
generated plan, and the structure JSON schema's override `value` union has no
shape that can carry `stops` at all. So the model was invited to produce a value
that the schema could not express and the validator would reject — a wasted
retry to learn something one line of prose could have said.

This is the **only** case in the whole sweep where a value the contract permits
is refused by the plan validator. Gradients remain unreachable to generation by
deliberate design; three shipped presets carry one
(`reader.preset.emberStudy.v1`, `reader.preset.scholarlySlate.v1`,
`channelHub.preset.emberCourt.v1`), which is the supported route.

**B-3b — The contrast relationship was dropped entirely.**
`coordinatesFromContract` copied `kind`, `values`, `formats`, `modes`, `min`,
`max`, `step`, `unit` and `base` — and silently discarded
`property.accessibility`. The model therefore saw
`channel_node.cardTitleColor — a #RRGGBB hex colour` with no hint that a 4.5:1
relationship to `channel_node.cardBackground` existed. **The first thing in the
entire chain that ever checked contrast was Design Studio's dry-run inside the
resolver, where a blocking diagnostic does not produce a retry — it discards the
Verse.** §C.5 measures what that cost.

### B.4 Q3.1 / Q3.2 — Directed coordinate reachability

Baseline: **38 / 39 coordinates (97.4%)** produced an override on exactly the
coordinate the description named.

The single miss is `wall_canvas.wallBackground` — "the wall the work hangs on
should be a warm bone white" produced zero overrides. The model satisfied the
brief by selecting a light preset instead. That is a defensible answer, not a
reachability failure: the coordinate is provably overridable (it is overridden in
the corpus and in the sweep), and the description had a preset-shaped answer
available.

Full declared range, walked exhaustively through both validators:

- **every** `color` sample, **every** face in **every** per-coordinate font
  allowlist, **all 46** `displayNameScale` values and **all 9** `cardTitleSize`
  values are accepted by the plan validator;
- off-step numeric values are snapped by the plan validator and the snapped
  result is re-accepted by the contract's own `matchesStep` — no drift;
- no value inside declared bounds is refused, gradients excepted (B-3a).

**No `UNREACHABLE_ABSENT` and no `UNREACHABLE_INDISTINCT` exists anywhere in the
variant space.** Headline coverage: **71 / 72 directed variants reachable
(98.6%)**, the one miss being an alternative-satisfaction case rather than a
defect.

---

## C — The Design Studio legibility validator

### C.1 Characterization (§4.1)

**Where it lives.**
`verseArch/designStudio/core/logic/presentationResolver.mjs` computes the
verdict; `core/logic/valueSchema.mjs` `paintContrastLowerBound` is the
arithmetic; `core/logic/designIssues.mjs` is the owner-facing read model;
`core/logic/colorRepair.mjs` computes optional repairs;
`designStudioService.prepare()` collects diagnostics and decides `blocking`.

**What it computes.** WCAG 2.x relative luminance, `(L₁+0.05)/(L₂+0.05)`. For a
gradient bed it does **not** sample: it computes a rigorous whole-field
enclosure per interpolation segment, and if the foreground's luminance falls
inside a segment's enclosure the bound is 1.0 and the pair fails. It can
understate contrast, never overstate it. This is correct and conservative — a
black→white gradient that clears at both stops but passes through 1:1 in the
middle is caught.

**Which pairs it treats as foreground/background, and how they are declared.**
Two normative places, both honoured:

1. `surface.properties[].accessibility.contrastAgainst` — one bed, same surface
   or a sanctioned cross-surface edge from
   `presentation.crossSurfaceDependencyAllowlist`.
2. `presentation.responsiveApplicability.contrastPairs` — per presentation class,
   for a foreground whose bed changes when the composition recomposes.

Live, that is **11 relationships across the three production contracts**:

| Recipe | Foreground | Bed | Ratio | Class |
|---|---|---|---:|---|
| Reader | `archive_identity.displayNameColor` | `reader_shell.readerBackground` | 4.5 | — |
| Reader | `top_mast.verseTitleColor` | `top_mast.mastBackground` | 4.5 | — |
| Showcase | `featuring_heading.featuringTitleColor` | `wall_canvas.wallBackground` | 4.5 | — |
| Showcase | `verse_identity.verseTitleColor` | `wall_canvas.wallBackground` | 4.5 | — |
| Showcase | `works_heading.worksTitleColor` | `wall_canvas.wallBackground` | 4.5 | — |
| Showcase | `rail_sections.sectionTitleColor` | `rail_sections.sectionBackground` | 4.5 | — |
| Channel Hub | `channel_node.cardTitleColor` | `channel_node.cardBackground` | 4.5 | — |
| Channel Hub | `domain_mast.verseTitleColor` | `verse_shell.hubBackground` | 4.5 | — |
| Channel Hub | `stage.channelTitleColor` | `stage.stageBackground` | 4.5 | — |
| Channel Hub | `domain_mast.verseTitleColor` | `verse_shell.compactBackground` | 4.5 | `compact` |
| Channel Hub | `stage.channelTitleColor` | `verse_shell.compactBackground` | 4.5 | `compact` |

**Blocking versus advisory.** `createPresentationDiagnostic` defaults
`severity` to `"error"` and accepts `"warning"`/`"info"` — but the only caller
that could supply a non-error severity is `dependencyValidator`, and **no caller
anywhere in the repository supplies one**. `resolvePresentation` computes
`ok: diagnostics.every(d => d.severity !== "error")`, and `prepare()` computes
`blocking` the same way. Therefore: **there is no advisory tier in production.
Every diagnostic the validator can emit is blocking.** The machinery for a
warning exists and is unused.

**Resolved or pre-inheritance values?** Resolved. `resolveProperty` builds a
candidate list — recipe base, then override deltas by scope rank, then draft
operations — sorts it, and takes the last. Contrast is judged on that effective
value. Cross-surface beds resolve through a recursive, cycle-guarded
`effectiveValueProvider`, and `prepare()` resolves **every declared surface** at
Verse scope, not merely the surfaces the operation touched — which is what makes
an atomic preset judgeable.

**Inheritance.** Handled correctly, and never exercised: a preset that inherits a
coordinate emits no operation for it, so the recipe base value is judged.
Verified across all 24 presets — **no shipped preset inherits a
contrast-participating coordinate**, so every preset sets both sides of every
relationship it touches.

**Paints versus flat colours.** Handled. A bed may be a `color` or a `paint`; a
foreground must be a `color` (enforced by `parseContrastPair`). Nothing that is
not provably opaque is ever assumed readable: `opaqueLinearChannels` returns null
for a `hex8` with alpha ≠ FF and the pair fails closed as
`CONTRAST_INDETERMINATE`.

**A negative result worth recording.** `CONTRAST_INDETERMINATE` is blocking but
is **unreachable from any contract-legal value**: no coordinate in any of the
five registered contracts declares `hex8` in its `formats`, and every declared
property has a `baseValue`, so neither `foreground_not_opaque`,
`background_not_opaque` nor `no_background` can arise. A whole suspected class
of false rejections does not exist.

### C.2 The rejection corpus

Two corpora were built.

**The systematic sweep — 25,756 judgements.** Every recipe × every preset ×
every colour/paint coordinate × 137 colour samples spanning nine hues at two
saturations and seven lightnesses, plus eleven greys from `#000000` to
`#FFFFFF`.

Baseline behaviour, per coordinate:

| Coordinate class | Blocked | Cause |
|---|---:|---|
| Backgrounds that are a declared bed | **54.4–55.0%** | **always collateral** — the preset's own text fails on the new bed |
| Foregrounds in a declared relationship | 49.6–54.0% | self — the chosen colour fails on the preset's bed |
| Beds with no declared foreground | **0%** | nothing is judged (see C.4) |

The uniformity is the colour space itself: given a fixed counterpart, roughly
half of sRGB falls on the wrong side of 4.5:1.

**The pinned regression corpus — 9 cases**, in
`tests/variantReachabilityCorpus.mjs`. Each states the verdict it must get and
*why*, so a future change has to argue with the reason rather than edit a number.

### C.3 Classification

| Class | Count | Detail |
|---|---:|---|
| `CORRECT_REJECTION` | the overwhelming majority | Genuine illegibility. In the directed §3 baseline: 1.18, 1.20, 1.43, 1.58 and 2.25:1 — none of which any standard would pass at any text size. |
| `BUG` | **1** | The diagnostic dedupe collapse. C.3a. |
| `OVER_STRICT` | **2 relationships** | A body-text floor applied to a large-text role. C.3b. Reported, not changed. |
| `MISLEADING` | **1** | Consequence of the same dedupe collapse — the reported ratio was the friendlier of two real failures. Fixed with it. |

#### C.3a — `BUG`: the diagnostic dedupe collapsed two beds into one

**The case.** Channel Hub, `channelHub.preset.basalt.v1`, with
`verse_shell.hubBackground = #2A2A2A`, `verse_shell.compactBackground = #6E6E6E`
and `domain_mast.verseTitleColor = #7A7A7A`.

**What the resolver emitted — correctly:**

```
contrast_failure domain_mast.verseTitleColor  bg=verse_shell.hubBackground      3.34 / 4.5
contrast_failure domain_mast.verseTitleColor  bg=verse_shell.compactBackground  1.19 / 4.5
contrast_failure stage.channelTitleColor      bg=verse_shell.compactBackground  4.46 / 4.5
```

**What `designStudioService.dryRun` actually returned:**

```
contrast_failure domain_mast.verseTitleColor  bg=verse_shell.hubBackground      3.34 / 4.5
contrast_failure stage.channelTitleColor      bg=verse_shell.compactBackground  4.46 / 4.5
```

**Root cause, precisely.** `prepare()` deduplicated on
`` `${entry.code}:${entry.surfaceKey}:${entry.propertyKey}` `` and kept whichever
observation arrived first. A foreground that fails on two beds is two facts about
two compositions, and that key cannot tell them apart.

**Why it matters.** It defeats the D-038 design directly: `designIssues.mjs`
exists so that "every bed that foreground actually fails on stays attached as a
named observation, so nothing is hidden" — and it can only group what it is
given. Worse, `colorRepair.repairSuggestions` computes from the reported required
and measured ratios, so a repair derived from 3.34:1 on the wide bed would be
recomputed, offered, accepted — and **still fail at 1.19:1 on phones.**

**Scope, stated honestly.** The Design Studio UI is *not* affected: the frontend
`designStudioDraftStore.collectIssues` resolves client-side and builds issues
from its own uncollapsed diagnostics. What was affected is the **server's
dry-run/apply response** — which is exactly what the translation layer's
resolver consumes as `dry.diagnostics` when it aborts a generation, and what any
API consumer of `dryRun` sees.

**Fix.** `designStudioService.js` now keys on the full observation identity —
code, coordinate, background coordinate, class — the same identity
`designIssues.observationKey` already uses. Proof it admits nothing: the key can
only ever *add* diagnostics, never remove one, and `blocking` is computed from
severity over a set that already contained at least one member of every group.
**No verdict changes.** Pinned by `both beds of a two-bed failure survive
deduplication`.

#### C.3b — `OVER_STRICT`: a body-text floor on a large-text role

**Reported with evidence, not changed.** §4.3 is explicit and it is right.

The standard is WCAG 2.2 SC 1.4.3 Contrast (Minimum), AA: **4.5:1 for normal
text, 3:1 for large-scale text**, where large-scale is ≥18pt (24px), or ≥14pt
(18.66px) bold. The contracts apply 4.5:1 uniformly to every `text.readable`
relationship regardless of the role's rendered size. Measured against the real
stylesheets, at the **smallest** band each role ever renders at:

| Coordinate | Rendered role | Smallest size | Weight | WCAG class | Standard floor | Contract |
|---|---|---:|---:|---|---:|---:|
| Channel Hub `domain_mast.verseTitleColor` | `.sbw-mast-name` | **24px** | 500 | large | 3:1 | **4.5** ✗ |
| Showcase `verse_identity.verseTitleColor` | `.sc-title` (cabinet, ≤699px) | **30px** | 500 | large | 3:1 | **4.5** ✗ |
| Showcase `works_heading.worksTitleColor` | `h2.sw-collh` (cabinet) | 22px | 500 | normal | 4.5:1 | 4.5 ✓ |
| Showcase `featuring_heading.featuringTitleColor` | `h2.sw-collh` | 22px | 500 | normal | 4.5:1 | 4.5 ✓ |
| Showcase `rail_sections.sectionTitleColor` | rail labels | 12px | 600 | normal | 4.5:1 | 4.5 ✓ |
| Reader `top_mast.verseTitleColor` | `--rd-verse-title-size` floor | 20px | 600 | normal¹ | 4.5:1 | 4.5 ✓ |
| Reader `archive_identity.displayNameColor` | title × scale, scale ≥ 0.55 | ~11px | 600 | normal | 4.5:1 | 4.5 ✓ |
| Channel Hub `stage.channelTitleColor` | `.sbw-stage-mast` | 18px | 600 | normal | 4.5:1 | 4.5 ✓ |
| Channel Hub `channel_node.cardTitleColor` | card title | 13px | — | normal | 4.5:1 | 4.5 ✓ |

¹ 20px is 15pt; large-scale at 14pt requires **bold**, and weight 600 is not bold
under the standard's usual reading of 700. **4.5:1 is defensible here and should
stay.**

So of nine judged roles, **seven are correctly at 4.5:1** and two are large-scale
roles held to the body-text floor.

**One of the two is already fixed and unbound.** Channel Hub v2
(`sha256:a6862aa5…`) moves `domain_mast.verseTitleColor` to
`text.readable.large` at 3:1 with exactly the reasoning above, guarded by a suite
that reads the real stylesheets and fails if any band drops below 24px. It is
registered. **Nothing is bound to it**, so every new Verse is still judged at
4.5:1. Reproduced exactly:

```
contract sha256:5c820bd9…  domain_mast.verseTitleColor = #6B7280  →  BLOCKED  4.04 / 4.5
contract sha256:a6862aa5…  domain_mast.verseTitleColor = #6B7280  →  ready
```

That is the live symptom the brief reports, root-caused and already solved.

**The other has no successor at all.** Showcase
`verse_identity.verseTitleColor` renders 30–116px at weight 500 in every layout
and every band — unambiguously large-scale everywhere — and is held to 4.5:1 with
no reviewed correction anywhere in the tree.

**Cost of the two, measured.** Of all sweep failures on those relationships,
**17.5%** (Channel Hub mast: 252 of 1,444) and **17.4%** (Showcase verse title:
200 of 1,147) sit in the band [3.0, 4.5) — legible at the floor the role's own
rendered size earns, refused by a floor chosen for a different role. Binding
Channel Hub v2 alone frees **8.7%** of that coordinate's entire colour space and
**9.7%** of `verse_shell.hubBackground`'s.

**This is a bug in application, not a threshold question** — exactly the case
§4.3 anticipates. No floor is lowered by either correction; each role is simply
held to the floor the standard assigns it. **Both require explicit authorization
and, being normative contract bytes, a contract successor. Neither was changed.**

### C.4 A finding that inverted on inspection

The sweep showed six coordinates blocking **0%** of the colour space —
`topic_rail.railBackground`, `curator_card.cardBackground`,
`discussion.discussionBackground`, `home_rail.railBackground`,
`context_pane.islandBackground`, `floor.floorBackground`. The obvious reading is
that the validator is silent where text really lands.

**That reading is wrong, and the truth is better.** These are the *derived-ink*
beds. The token projections — `deriveReaderChrome`, `deriveCuratorSurface`,
`deriveTopicRail`, Showcase's `deriveSurface` — compute every foreground on those
beds *from* the bed, walking each role to its floor with `accessibleOnAll`, which
steps toward the contrast pole until it clears the minimum against every bed it
can render on and falls back to the pole itself. The owner cannot get these
wrong, so the contract declares no relationship and there is nothing to block.

The architecture is therefore **two-tier**, and this is the single most important
thing this audit learned:

| Tier | Who sets the foreground | On failure |
|---|---|---|
| **1 — declared** | the owner or the model, both sides | **blocked** |
| **2 — derived** | the platform, from the bed | **repaired**, silently and deterministically |

**The platform already knows how to repair a colour to its floor, and already
trusts itself to do so** — everywhere except the one place where failure is
fatal. See C.5.

### C.5 Generation impact (§4.5)

The resolver runs a Design Studio dry-run before apply and aborts on blocking
diagnostics. An aborted generation is not an inconvenience: `resolvePlan`
discards the created Verse and returns `presentation_blocked`.

Measured over the 39 directed coordinate plans:

| | Baseline | After repair | Change |
|---|---:|---:|---|
| Plans killed by a blocking dry-run | **6 / 39 (15.4%)** | **1 / 39 (2.6%)** | **−83%** |
| Plans with an override on the named coordinate | 38 / 39 (97.4%) | 37 / 39 (94.9%) | −1 |

The six baseline kills, with measured ratios:

| Coordinate asked for | Value chosen | Measured / required | Class |
|---|---|---:|---|
| `top_mast.verseTitleColor` "pale gold" | `#E6C97A` | 1.20 / 4.5 | `CORRECT_REJECTION` |
| `featuring_heading.featuringTitleColor` "bright amber" | `#FFAA00` | 1.58 / 4.5 | `CORRECT_REJECTION` |
| `rail_sections.sectionTitleColor` "soft mint" | `#98D8C1` | 1.43 / 4.5 | `CORRECT_REJECTION` |
| `verse_identity.verseTitleColor` "deep rust red" | `#8B2E1F` | 2.25 / 4.5 | `CORRECT_REJECTION`² |
| `works_heading.worksTitleColor` "pale sky blue" | `#B0DFF5` | 1.18 / 4.5 | `CORRECT_REJECTION` |
| `domain_mast.verseTitleColor` "warm copper" | — | **4.31 / 4.5** | **`OVER_STRICT`** — passes the 3:1 its role earns |

² fails even the large-text floor, so correct regardless of C.3b.

**Five of the six were genuine illegibility caused by the model choosing a text
colour without being told what bed it lands on.** That is precisely what B-3b
fixed, and the 15.4% → 2.6% drop is what the fix bought.

**The sixth is the mis-applied threshold**, and it is the one still blocking
after repair — because correcting it requires authorization this pass does not
have.

**And every one of the five was deterministically repairable.** Running the
platform's own `colorRepair.repairSuggestions` against each blocked pair, at the
unchanged required ratio:

```
top_mast.verseTitleColor           #E6C97A → #6F613B  @ 4.51   (still a gold)
featuring_heading.featuringTitle…  #FFAA00 → #906000  @ 4.51   (still an amber)
rail_sections.sectionTitleColor    #98D8C1 → #527568  @ 4.51   (still a mint)
verse_identity.verseTitleColor     #8B2E1F → #AD6B60  @ 4.53   (still a rust)
works_heading.worksTitleColor      #B0DFF5 → #566D78  @ 4.52   (still a blue)
```

**5 / 6 blocked generations are savable with no threshold moved at all** — by the
same deterministic, gamut-bounded authority the platform already runs
unsupervised on every Tier-2 bed. See G-1.

### C.6 Repair proof

After each fix the full corpus was re-run and Design Studio's own suites were
re-run.

- `tests/variantReachabilityCorpus.mjs` — **22 passed, 0 failed**, including all
  24 presets clean and every pinned `CORRECT_REJECTION` still rejected.
- Translation suites — `translationChoiceSpace` 23, `translationCoreIsolation`
  15, `translationPlanValidator` 55, `translationPlanner` 19,
  `translationResolverDry` 27 — **139 passed, 0 failed**.
- Design Studio suites — 26 offline suites run. **Three report failures, and all
  three fail identically on a pristine tree**, verified by restoring the
  unmodified files from `HEAD` and re-running:

| Suite | Pristine | With changes |
|---|---|---|
| `designStudioProductionIsolation` | 11 passed, 1 failed | 11 passed, 1 failed |
| `designStudioR4AuthorityApply` | 11 passed, 1 failed | 11 passed, 1 failed |
| `designStudioRegistryIsolation` | 10 passed, 2 failed | 10 passed, 2 failed |

They concern frontend entrypoint imports and Verse activation; none touches a
file changed here. **Pre-existing, not caused by this pass, and not fixed by it.**
`designStudioCreativeFreedom` (45), `designStudioPresentationResolver` (22),
`designStudioR5ChannelHubContract` (38), `readerDesignStudioCertification` (16)
and the rest all pass. **No isolation allowlist needed widening.**


### C.7 Live proof (§7)

Five Verses were created against the live database from real generated plans —
the five directed coordinate descriptions whose plans were **killed by a
blocking dry-run before the repair** — and all five were discarded through the
lifecycle authority afterwards.

| # | Coordinate (baseline verdict) | Plan | Override reaching live | Verse |
|---|---|---|---|---|
| 1 | `top_mast.verseTitleColor` (1.20/4.5) | ink_archive / Ember Study | `#E8D9A0` | 238 |
| 2 | `featuring_heading.featuringTitleColor` (1.58/4.5) | homeRail / Nocturne Gallery | `#FFB300` | 239 |
| 3 | `rail_sections.sectionTitleColor` (1.43/4.5) | homeRail / Cobalt Room | `#B6F2E0` | 240 |
| 4 | `verse_identity.verseTitleColor` (2.25/4.5) | homeRail / Vermilion Salon | *(none — satisfied by preset)* | 241 |
| 5 | `works_heading.worksTitleColor` (1.18/4.5) | homeRail / Nocturne Gallery | `#B3E0F2` | 242 |

Cleanup, confirmed independently by reading each Verse back through the ordinary
terminal-aware path:

```
verse 238: discarded=true stillReadable=false
verse 239: discarded=true stillReadable=false
verse 240: discarded=true stillReadable=false
verse 241: discarded=true stillReadable=false
verse 242: discarded=true stillReadable=false
```

**Nothing this audit created remains live.** Evidence:
`docs/reports/variant-reachability-audit/live-proof-msz3egzn.json`.

Run 4 is reported honestly: the model satisfied "a deep rust red gallery name"
by choosing Vermilion Salon rather than by overriding the coordinate. The Verse
is live proof that the description now generates, but not proof that *that*
coordinate reaches live — runs 1, 2, 3 and 5 are.

**One thing this section cannot claim.** The brief asks for "at least one whose
presentation was previously blocked by a validator bug". There is none, and the
reason is structural: the validator bug found (C.3a) is a **reporting** defect,
and its fix provably changes no verdict. Nothing was unblocked by it, and
manufacturing a case would misrepresent what the fix did. The five above were
unblocked by the *choice-space* repair (B-3b), which is the repair that moved
the number.

---

## D — Selection behaviour

60 undirected briefs, 20 per recipe, spanning subject, tone, formality, scale and
length — including terse ones ("`?`", "`sculpture`", "`community`"), shouted ones,
Spanish ones, and one 380-word brief. Run on the recommended configuration:
`recipe=claude-haiku-4-5`, `structure=claude-sonnet-5`, `framing=claude-sonnet-5`.

### D.1 Q5.1 — Distribution

| | Baseline | After repair |
|---|---:|---:|
| Distinct layouts appearing | **8 / 9** | **9 / 9** |
| Distinct presets appearing | **17 / 24** | **19 / 24** |
| Recipe matched the expected lean | 59 / 60 | 59 / 60 |

Cross-referencing §B: **every unselected variant is one that is provably
reachable when described.** There is no unreachable-and-unselected variant
anywhere — no defect under this heading.

Seven presets went unselected in the baseline and five after repair. **Four never
appeared in either run** — `showcase.preset.cobaltRoom.v1`,
`showcase.preset.lilacExhibition.v1`, `channelHub.preset.basalt.v1`,
`channelHub.preset.midnight.v1`. Three of the four are the strongly chromatic
ones; undirected briefs describe subjects, not finishes, and the model reads a
subject as calling for a neutral. All four are selected 1/1 when described, so
this is reachable-but-unselected — acceptable under the brief's own rule.

Tone is the least-exercised axis: `expressive` appeared 1/60 baseline, 4/60
after. All 7 hero palettes appear in both runs.

### D.2 Q5.2 — Canonical convergence

**Overall canonical-layout rate: 50.0% baseline, 48.3% after.** Uniform chance is
33.3%. But the aggregate hides the real finding, which is that convergence is
**per recipe, not global**:

| Recipe | Canonical layout | Baseline | After | Uniform |
|---|---|---:|---:|---:|
| Reader | Ink Archive | 48% | 38% | 33% |
| Showcase | Home Rail | **21%** | 32% | 33% |
| Channel Hub | **Switchboard** | **80%** | **75%** | 33% |

Showcase does not converge at all — it under-selects its own canonical and
prefers Promenade. Reader is mildly above chance. **Channel Hub converges hard:
three in four Channel Hub briefs get Switchboard.**

So V2's E2 finding — Haiku on the structure call gave *every* Channel Hub a
Switchboard — reproduces on the recommended Sonnet configuration **more mildly
but unmistakably, and only on Channel Hub**. Community Map appeared 0/20 in the
baseline and 1/20 after. It is fully reachable (1/1 directed); it is simply
almost never chosen. That is acceptable per the brief's own rule, and worth
watching.

### D.3 Q5.3 — Override usage

**This is the headline result of §D, and the repair did not move it.**

| | Baseline | After repair |
|---|---:|---:|
| Plans carrying any override | **0 / 60** | **0 / 60** |
| Mean overrides per plan | **0** | **0** |

**Not one of 120 organic plans used a single coordinate.** V1 saw 0–2; at 60
undirected briefs per run the answer is flatly zero. The continuous space — five
to six orders of magnitude larger than the discrete space — goes entirely unused
unless someone asks for a colour by name.

The cause is not that overrides are hard to produce: §B.4 shows 38/39 coordinates
produce one on demand. The cause is that **the prompt actively discourages them.**
Structure rule 4 reads:

> Use at most 6, and only when the description genuinely calls for something the
> chosen preset does not already give. **Zero overrides is the common, correct
> answer.**

The model obeys. And it has no way to do better: it is never told what the
chosen preset actually sets, so "something the preset does not already give" is
unanswerable — the safe reading of an unanswerable condition is "no".

This was deliberately **not** changed in this pass. Rule 4 is a real safeguard
against a model restating a whole preset, and loosening it is a product decision
about how much variety a generated Verse should carry, not a bug fix. See G-2.

### D.4 Q5.4 — Discrimination

Five contrasting pairs, each landing within one recipe, measured from the
baseline rows:

| Pair | Diverged on |
|---|---|
| `org-r03` (private nurse's diary) vs `org-r06` (SHOUTED academic archive) | preset + tone + palette |
| `org-s17` (forty photographs of one tree) vs `org-s04` (motion-design portfolio) | layout + preset + tone + palette |
| `org-c04` (anonymous daily check-ins) vs `org-c07` (SHOUTED big fandom) | preset + tone + palette |
| `org-r02` ("notes on grief") vs `org-r13` (restaurant reviews) | preset + palette |
| `org-s20` ("make it look expensive") vs `org-s06` (traditional watercolour) | layout + preset + palette |

**5/5 pairs diverged on at least two axes**, and no pair produced an identical
plan. Input variety does not collapse into output sameness — within the discrete
space. It collapses completely in the continuous space, which D.3 establishes.

Two observations worth keeping. Layout is the *least* discriminating axis: two of
the five pairs agreed on layout while differing on everything else, which is
consistent with the per-recipe convergence in D.2. And a near-duplicate pair
confirms the floor: `org-s17` ("forty photographs of the same tree") and
`org-s01` ("twelve years of large-format landscape photography, shown as bodies
of work") produced *identical* plans but for tone — two briefs that genuinely
describe the same kind of space converge, which is the correct behaviour rather
than a failure to discriminate.

**The single recipe crossover.** One of 60 organic briefs landed outside its
expected recipe: `org-s14`, the catalogue raisonné for a dead printmaker —
"states, editions, dimensions, provenance and current location for every
impression" — was classified as **Reader**, not Showcase. Given that the brief
describes cataloguing rather than showing, and describes works the author does
not have images of, that is a defensible call and arguably the better one.

---

## E — Cross-recipe boundary behaviour

Twenty deliberately ambiguous briefs: plausibly two recipes, hybrid, or fitting
none.

**14 / 20 landed in a recipe a person could defensibly have chosen.** The other
six are the six that were written with **no good home at all**, and every one of
them still got a recipe.

| Brief | Landed |
|---|---|
| "A shop. I sell candles." | Showcase |
| "Somewhere to keep my bookmarks organised." | Reader |
| "A booking system for a village hall." | Channel Hub |
| "A directory of local tradespeople with reviews." | Channel Hub |
| "Something for my dog." | Showcase |
| "A podcast." | Reader |

Of the fourteen genuine two-way briefs, the classifier's calls were consistently
defensible: a photo-essay went to Showcase, a newsletter-with-comments to Reader,
an artists' collective that wants to *talk* to Channel Hub, a crit group to
Channel Hub, a game jam to Showcase. The "choose what it is ABOUT" rule holds
under real ambiguity.

**The classifier never declines.** `recipe_unresolved` exists as an error code
and fired zero times in 80 classification calls, including on "`?`" and
"Something for my dog." Six of twenty ambiguous briefs are commerce, scheduling,
directory or audio products Rora does not make, and each produced a confident
Verse of the wrong kind. **That is a product finding, not a classifier bug** —
see G-4.

---

## F — Repairs

Three changes, all narrow, all inside the paths §4 and §7 authorize.

| # | File | Change | Class |
|---|---|---|---|
| F-1 | `verseArch/designStudio/designStudioService.js` | dedupe diagnostics on the full observation identity (code, coordinate, **bed**, **class**) instead of coordinate alone | `BUG` + `MISLEADING` |
| F-2 | `verseArch/translation/core/choiceSpace.mjs` | carry `readsOn` / `bedFor` on every coordinate; state each contrast constraint in the serialized prompt; stop advertising a gradient the validator refuses | serialization |
| F-3 | `verseArch/translation/core/planner.mjs` | structure rule 6 — move both sides of a contrast pair together, or leave both alone | prompt |

**Before / after:**

| Metric | Baseline | After | Verdict |
|---|---:|---:|---|
| Directed coordinate plans blocked by dry-run | **15.4%** | **2.6%** | **−83%** |
| Directed coordinate plans on target | 97.4% | 94.9% | −1 run |
| Layout coverage | 100% | 100% | held |
| Preset coverage | 100% | 100% | held |
| Distinct layouts appearing organically | 8/9 | 9/9 | + |
| Distinct presets appearing organically | 17/24 | 19/24 | + |
| Organic override rate | 0% | 0% | **unmoved** |
| Organic canonical-layout rate | 50.0% | 48.3% | flat |

The one plan still blocked after repair is
`featuring_heading.featuringTitleColor` at **4.16 / 4.5** — a genuine, narrow
miss on a 22px heading where 4.5:1 is the correct floor. The model went from
1.58:1 to 4.16:1 on the same brief, which is the constraint being used rather
than ignored.

**Nothing was reverted.** F-1 and F-2 both moved their numbers; F-3 is inseparable
from F-2 and was measured with it. Prompt weight rose from 3,186–3,458 to
3,708–4,280 characters against a 6,000 budget.

**Nothing was loosened.** No threshold was changed, no diagnostic was downgraded,
no validator was relaxed. F-1 can only ever add diagnostics; F-2 and F-3 only
tell the model what was always true.

### F.1 The harness caught its own bug

`tests/runVariantReachabilityAudit.mjs`'s concurrency pool discarded the item's
identity on an exception, so a provider refusal produced an anonymous row and the
coverage arithmetic silently counted it as a miss. It fired once for real — one
`model_refused` on `topic_rail.railBackground` in the after-repair run, a
spurious safety decline on "the topic rail should sit on its own warm brown
band". That coordinate is reachable: it scored on-target and unblocked with
`#6B4A33` in the baseline. The pool now preserves the item on the failure row.

---

## G — Product findings (reported, not fixed)

**This section matters most for what comes next.**

### G-1 — Generation discards where the platform elsewhere repairs

The architecture is two-tier (C.4). On a **derived** bed the platform repairs the
foreground to its floor automatically and silently, with `accessibleOnAll`. On a
**declared** relationship it blocks — and inside the resolver, blocking means the
whole Verse is discarded.

Measured: **5 of the 6 baseline-blocked generations were repairable by the
platform's own `colorRepair.repairSuggestions` at the unchanged required ratio**,
each to a colour that stays recognisably what was asked for:

```
"pale gold"       #E6C97A → #6F613B @ 4.51
"bright amber"    #FFAA00 → #906000 @ 4.51
"soft mint"       #98D8C1 → #527568 @ 4.51
"deep rust red"   #8B2E1F → #AD6B60 @ 4.53
"pale sky blue"   #B0DFF5 → #566D78 @ 4.52
```

**Recommendation.** On a blocking contrast diagnostic during generation, the
resolver should repair through `colorRepair` and re-run the dry-run, rather than
discard. It moves no floor — it moves the failing value *to* the floor, using the
same deterministic, gamut-bounded authority the platform already trusts
unsupervised. Not done here: it changes resolver behaviour, which is beyond this
brief's authorization.

### G-2 — The continuous space is switched off by the prompt

0/120 organic plans carried an override (D.3). Two contributing causes, both
product decisions:

1. Structure rule 4 states "Zero overrides is the common, correct answer."
2. **The model is never shown what the chosen preset sets** — so the condition
   the rule attaches to ("something the preset does not already give") cannot be
   evaluated.

The choice space already carries every preset's full `entries` list; it is simply
not serialized. Showing the chosen preset's values would make rule 4 answerable.
It cannot be done in the current shape, because layout, preset and overrides are
decided in a single structure call — the preset is not known when the prompt is
built. **Deciding whether a generated Verse should carry accents at all is a
product call, not a defect.**

### G-3 — Two reviewed contract successors are registered and bound to nothing

Both corrections below are already written, reviewed and frozen, and no new Verse
can be born into either:

- **Channel Hub v2** `sha256:a6862aa5…` — the large-text threshold fix. Frees
  8.7% of `domain_mast.verseTitleColor`'s colour space and 9.7% of
  `verse_shell.hubBackground`'s. Verified: `#6B7280` blocks at 4.04/4.5 under v1
  and passes under v2.
- **Reader v2** `sha256:f2247ed4…` — D-039's frozen 11-coordinate shape.

Binding is an operator decision and nothing here performs one.

### G-4 — Showcase's Verse title is held to a body-text floor

`verse_identity.verseTitleColor` renders 30–116px at weight 500 in every layout
and every band — large-scale under WCAG 2.2 everywhere — and is held to 4.5:1
with no reviewed successor anywhere in the tree. 17.4% of its failures sit in
[3.0, 4.5). Its correct floor is 3:1.

**A threshold change requires explicit authorization and a contract successor.
Neither was undertaken.** Recommended: mirror the Channel Hub v2 treatment,
including the stylesheet-reading guard that fails if the role ever stops being
large text.

### G-5 — Six of twenty ambiguous briefs have no home, and all six got a Verse

Commerce, scheduling, directories and audio. The classifier is confident on all of
them because `recipe_unresolved` never fires in practice. This is the first
concrete evidence of what real users will ask for that Rora does not do, and it
argues for a fourth answer — "none of these" — before it argues for a fourth
recipe.

### G-6 — Gradients are a shipped variant that generation cannot reach

Three presets carry a gradient. No generated plan can. The prompt no longer lies
about it (F-2), but the gap is real: `channelHub.preset.emberCourt.v1` is
described to the model as "Regal warmth with a restrained gradient", and a model
asked for that warmth with a different hue has no way to express it. Reaching it
needs a structure-schema shape for stops and a validator branch — both deliberate
V1 decisions, both re-openable.

### G-7 — There is no advisory diagnostic tier

`severity` accepts `warning` and `info`; `dependencyValidator` can emit them; **no
caller anywhere supplies one.** Every diagnostic the validator can produce is
blocking. Any future check that is a suggestion rather than a floor has nowhere
to live today.

### G-8 — Two pre-existing red checks, found in passing

Neither is caused by this pass and neither is fixed by it; both are recorded
because an audit that runs the suites should say what it saw.

**`npm run verify:design-studio-boundaries` fails**: `34 !== 31`. It asserts the
`designStudio/core` mirror by *hardcoded count* — 31 backend, 45 frontend — and
the Showcase integration (`a69969aa`) added three modules to each side. Checked
directly: **every one of the 34 backend core modules does have its frontend
counterpart**, so the safety property the check exists to enforce holds; only the
pinned numbers are stale. Moving both to 34 and 48 restores it. Left alone as
Design Studio internals outside this brief's scope exception.

**Three Design Studio suites fail identically on a pristine tree** —
`designStudioProductionIsolation` (1), `designStudioR4AuthorityApply` (1),
`designStudioRegistryIsolation` (2). Verified by restoring the unmodified files
from `HEAD` and re-running. See C.6.

---

## H — The harness

Three files, all under `backend-logic/`. Nothing lives in `verseArch/translation/core`
(the isolation grep would fail on a recipe name) or `verseArch/designStudio/core`
(the boundary verifier pins that module count).

| File | Role |
|---|---|
| `tests/support/variantAuditCatalog.mjs` | the directed descriptions, the 60 organic briefs, the 20 ambiguous ones. **Data only.** |
| `tests/support/variantAuditProbe.mjs` | the DB-free Design Studio verdict probe. Mirrors `prepare()`'s resolution loop exactly and returns raw **and** deduplicated diagnostics, because the difference between them was a finding. |
| `tests/variantReachabilityCorpus.mjs` | the standing offline suite — coverage, rejection corpus, plan-validator range. **22 assertions, no model, no database.** |
| `tests/runVariantReachabilityAudit.mjs` | the live runner. Planner-only, asserted. |
| `scripts/runVariantReachabilityLiveProof.mjs` | §7 only. The one thing that writes; refuses to run without an explicit acknowledgement; discards in a `finally`. |

**Running it**

```bash
node tests/variantReachabilityCorpus.mjs                       # offline, free, no DB

TRANSLATION_MODEL_RECIPE=claude-haiku-4-5-20251001 \
TRANSLATION_MODEL_STRUCTURE=claude-sonnet-5 \
TRANSLATION_MODEL_FRAMING=claude-sonnet-5 \
node tests/runVariantReachabilityAudit.mjs --all --tag <label> --concurrency 5
```

Sections are independently runnable — `--layouts --presets --coordinates
--organic --ambiguous` — so a re-measure after a repair costs only what changed.
Evidence lands in `docs/reports/variant-reachability-audit/<tag>.json`.

**What it fails on**

- a new layout, preset or coordinate with no directed description — the coverage
  diff is against the **live** choice space, never a hardcoded list;
- any shipped preset that starts producing a blocking diagnostic;
- any pinned corpus case that flips verdict, in either direction — a fixed case
  re-breaking, or a genuine illegibility starting to pass;
- any in-bounds coordinate value the plan validator refuses, or any snapped
  numeric value the contract then rejects;
- a declared contrast relationship that stops reaching the choice space or stops
  being stated in the prompt;
- the prompt exceeding its 6,000-character budget, or re-advertising a gradient;
- the live runner acquiring an import that can write.

**Extending it**

- *a new variant* — add one entry to `LAYOUT_DESCRIPTIONS`, `PRESET_DESCRIPTIONS`
  or `COORDINATE_DESCRIPTIONS`, keyed exactly as the live choice space spells it.
  Describe the **outcome** a person would ask for, never the identifier; a suite
  assertion fails a description that quotes its own key.
- *a new corpus case* — append to `CORPUS` in `variantReachabilityCorpus.mjs`
  with `expect: "blocked" | "ready"` and a `reason` sentence. The reason is not
  decoration: it is what a future change has to argue with instead of editing a
  number.
- *a new recipe* — add a `SUBJECTS` entry; everything else derives.

---

## Appendix — evidence

| File | Contents |
|---|---|
| `docs/reports/variant-reachability-audit/baseline.json` | 152 planner runs, pre-repair |
| `docs/reports/variant-reachability-audit/after-repair.json` | 132 planner runs, post-repair |
| `docs/reports/variant-reachability-audit/live-proof-msz3egzn.json` | 5 live Verses, created and discarded |

The 25,756-judgement colour sweep is reproducible from
`tests/support/variantAuditProbe.mjs`; it is not checked in, because the harness
regenerates it in 37 seconds and a stored copy would rot against the contracts.
