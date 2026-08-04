# Global Design Studio — Creative Freedom, Legibility and Guidance Correction

**Execution key:** `global_design_studio_creative_freedom_legibility_correction_v1`
**Date:** 2026-08-03
**Repository:** `iamnaym0ri/rora@main` (working tree; **nothing committed, pushed or deployed**)
**Brief:** `docs/parking3.md`
**Owner decision:** D-038 in `docs/variant-layer/DECISIONS.md`

---

## 1. Executive verdict

| Track | Verdict |
| --- | --- |
| Contract-neutral corrections (freedom policy, diagnostics, guidance, repair, signal distinction) | **GREEN** |
| Normative expansion (large-text threshold, typography vocabulary) | **GREEN — successor authored, certified, source-registered, unbound** |
| Combined | **GREEN_WITH_CONTRACT_SUCCESSOR** |

The Studio now refuses only invalid data, missing authority, structural violations, genuinely
unreadable combinations, and semantic signals that have stopped doing their job. Everything it
refuses, it explains in ordinary language, names both conflicting values, states the numbers, and
offers a deterministic way out. The frozen v1 contract is byte-identical; a reviewed successor
carries the two changes that were genuinely normative and is bound to nothing.

**No commit, push, deployment, production Apply, migration, binding mutation, sealing operation,
SQL, or production data mutation occurred. Verse 151 was not touched.**

---

## 2. Branch, HEAD and worktree ownership

- Branch `main`, HEAD `859af60d10c58e7f1dbc47f04a01f241c922ba76` at start.
- The tree was dirty at exactly one path when this execution began:

| Path | Owner | Disposition |
| --- | --- | --- |
| `docs/parking3.md` | owner (this brief) | **read only, untouched** |

Nothing was reset, cleaned, rebased, amended or broadly formatted. One pre-existing stash belonging
to another branch (`phase11ux/chat-community`, "local settings noise") was left exactly as found.

**One correction worth recording.** Re-running `ds-r5-closure.spec.ts` and
`ds-rp-channel-hub-presets.spec.ts` as part of the regression sweep **rewrote** their committed
evidence PNGs in place — those suites write into `docs/reports/.../ds-r5-closure-evidence/` and
`.../ds-rp-channel-hub-preset-evidence/` as a side effect of running at all. The deltas were
re-render noise (±300–400 bytes on every frame, including presets this execution provably does not
touch, such as Midnight), not a visual regression. All 100+ files were restored to their committed
bytes with a path-scoped `git checkout` of those two directories only. No file authored by this
execution, and no unrelated dirty change, was involved. **Anyone re-running those two suites should
expect the same side effect and restore the same way.**

---

## 3. Sources read

`AGENTS.md`; `docs/blueprint.md`; `docs/variant-layer-docs/variantContext.md`;
`docs/variant-layer/DECISIONS.md` (D-001…D-037); the DS-R1/R2/RP/R3/R4/R5 reports and the DS-R5
closure; the production realignment report; the frozen Channel Hub contract, its preset catalog and
its token projection; the complete `designStudio/core/logic` graph on both sides of the mirror;
every Studio control, inspector, diagnostic, review, draft, runtime and style source; the real
Switchboard stylesheets (`tokens`, `mast`, `stage`, `wall`, `shell`, `design`, `responsive`); the
frontend entry document; and the existing backend and Playwright suites.

---

## 4. Restriction ledger

Every constraint capable of blocking Review/Apply, with its owner, its real purpose, and the
verdict this execution reached.

| Rule key | Owner | Current truth | Protects | Real renderer relationship | False-positive risk | Classification | Correction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `valueSchema/color/formats` | value schema | `hex6` only, any of 16,777,216 opaque sRGB values | security (no executable string) | n/a | none | **hard invariant** | kept; certified in `designStudioCreativeFreedom` |
| `valueSchema/paint/modes` | value schema | solid · linear · radial | determinism | n/a | none | **hard invariant** | kept |
| `valueSchema/paint/stops` | value schema | 2–5, strictly increasing; recipe bounds to exactly 2 | determinism | n/a | none | **hard invariant** | kept |
| `valueSchema/paint/angle` | value schema | integer 0–360, 360→0 canonical | determinism | n/a | none | **hard invariant** | kept |
| `valueSchema/fontFamily/values` | **contract** | closed enum, 9 keys (v1) | determinism, renderer support | n/a | **proven** — five near-neighbours, no expressive register | **overly narrow, normative** | **§9.2 successor**: 12 keys, role-split |
| `valueSchema/length` (`cardTitleSize`) | contract | 13–17px step 0.5 | layout determinism | card geometry | none | **hard invariant** | kept |
| `accessibility.minimumContrastRatio` — `verseTitleColor` | **contract** | 4.5 (normal text) | accessibility | `.sbw-mast-name`, min 24px/500 across all bands | **proven** — role is large text | **stale/mis-declared, normative** | **§9.2 successor**: 3.0 + `text.readable.large` |
| `accessibility.minimumContrastRatio` — `channelTitleColor` | contract | 4.5 | accessibility | `.sbw-stage-mast-name` 18px/600 | none | **hard invariant** | kept, asserted |
| `accessibility.minimumContrastRatio` — `cardTitleColor` | contract | 4.5 | accessibility | `.sbw-node-name` 13–17px | none | **hard invariant** | kept, asserted |
| `responsiveApplicability.contrastPairs[compact]` — `verseTitleColor` | **contract** | 4.5 | accessibility | compact `.sbw-mast-name`, min 24px | **proven** — same role, same evidence | **normative** | **§9.2 successor**: 3.0 |
| `responsiveApplicability.contrastPairs[compact]` — `channelTitleColor` | contract | 4.5 | accessibility | compact stage mast | none | **hard invariant** | kept |
| `paintContrastLowerBound` (whole-field) | value schema | analytic enclosure over every interpolation segment | accessibility | any gradient bed | none | **hard invariant** | kept; it is still the single gradient authority |
| alpha / indeterminate → fail closed | value schema | any non-opaque input returns `contrast_indeterminate` | accessibility | composed beds | none | **hard invariant** | kept |
| duplicate diagnostics per foreground | **UI** | one row per declared relationship | nothing | two beds, one colour | **proven** | **UX-only** | grouped by foreground coordinate |
| contrast failure copy | **UI** | "…below the contract floor. This can never apply as-is" | nothing | n/a | **proven** | **UX-only** | replaced with a named, measured, repairable block |
| invalid hex copy | **UI** | "use #RRGGBB" | nothing | n/a | low | **UX-only** | "Enter a six-digit colour such as #7C3AED." |
| swatch row framing | **UI** | `aria-label="Suggested colours"` | nothing | n/a | **proven** — reads as the allowed set | **UX-only** | "Colour shortcuts — or type any hex value" |
| unread mark fill | **renderer** | fixed literal `#E0616E` on an owner-chosen bed | *should* protect distinction, did not | `.sbw-node-unread` on card + Floor | **proven** — vanishes on a near-identical red bed | **implementation bug** | two-sided derivation, 3:1 fill / 4.5:1 ink |
| selection edge · focus ring · active · hover | renderer | derived from the accent, already walked to 4.5:1 | distinction | every approved bed | none | **hard invariant** | kept; now proven per preset |
| `generateAtomicOperationBatch` refuses caller `presetDescriptor` | Apply | unchanged | authority | n/a | none | **hard invariant** | kept |
| target authority validation | server | unchanged | authority | n/a | none | **hard invariant** | kept |
| binding / CAS / idempotency / rollback | Config Core | unchanged | authority, durability | n/a | none | **hard invariant** | kept |

**Nothing else can block Review or Apply.** No rule was found that refused a value for being
unconventional, outside a curated palette, aesthetically discordant, or unlike a preset — and none
was added.

---

## 5. Exact root cause of the pictured two failures

Reproduced against the real frozen contract, not inferred from the screenshot.

Setting `domain_mast.verseTitleColor = #6B7280` on the canonical base produces **two**
`contrast_failure` diagnostics, both on the same coordinate:

| # | Declaration | Background | Class | Measured | Required |
| --- | --- | --- | --- | --- | --- |
| 1 | `accessibility.contrastAgainst` | `verse_shell.hubBackground` (`#0C0C0D`) | every layout | **4.0444:1** | 4.5 |
| 2 | `responsiveApplicability.contrastPairs` | `verse_shell.compactBackground` (`#0C0C0D`) | compact | **4.0444:1** | 4.5 |

Two defects, not one:

1. **The count was right and the presentation was wrong.** Two declared relationships were judged,
   which is correct — a Verse title really does land on the wide Hub bed and on the compact shared
   bed. But the owner typed one colour into one field, and the diagnostic carried no background, no
   ratio and no class, so the UI rendered two byte-identical, unactionable messages. Grouping by the
   coordinate the owner would **edit** makes this one issue listing two beds.
2. **The threshold was the wrong rule for the role.** `4.5:1` is the WCAG 2.2 AA floor for
   normal-size text. The coordinate colours `.sbw-mast-name`, whose size token
   `--sbw-domain-size` takes these values across every shipped band:

   | band | declaration | floor |
   | --- | --- | --- |
   | base (desktop) | `clamp(40px, 3.2vw, 50px)` | 40px |
   | ≤ 1279.98 | `clamp(30px, 3.4cqi, 40px)` | 30px |
   | tablet | `clamp(30px, 4.4cqi, 36px)` | 30px |
   | tablet (tight) | `clamp(29px, 4cqi, 34px)` | 29px |
   | < 620 (phone) | `clamp(24px, 7.2cqi, 30px)` | **24px** |

   Minimum rendered size **24px**, weight **500** — WCAG 2.2 large-scale text (18pt) at *every*
   applicable viewport, whose floor is **3:1**. `#6B7280` measures 4.04:1: comfortably past the rule
   its role actually requires, and just under a rule that never applied to it.

Answering §6.4 directly: two semantic pairs failed; both at 4.0444:1; both against the 4.5 floor;
the title **does** qualify as large text at every viewport; the colour **is** checked against
backgrounds it really overlays; the two are **not** a client/server duplicate — they are two real
declarations of one conflict, which the UI was presenting as two problems.

---

## 6. The actual overlap and semantic-role graph

```
domain_mast.verseTitleColor            (min 24px / 500 — LARGE TEXT)
  -> verse_shell.hubBackground         wide desktop   [declared]
  -> verse_shell.compactBackground     compact        [declared, cross-surface allowlisted]
  -> no scrim exists over the mast

stage.channelTitleColor                (18px / 600 — normal text)
  -> stage.stageBackground             wide desktop   [declared, same surface]
  -> verse_shell.compactBackground     compact        [declared, cross-surface allowlisted]
  -> never the message bed

channel_node.cardTitleColor            (13–17px — normal text)
  -> channel_node.cardBackground       wide desktop   [declared, same surface]
  -> the derived selected/hover bed is a ≤3.7% shift of it
  -> NOT evaluated in compact: both ends are wide-only

context_pane.islandBackground          (a bed, not a foreground)
  -> carries no contrast declaration; decorative-to-text relationships on it are
     handled by the derived chrome ladder, which is recipe-fixed

unread mark  (fixed #E0616E fill + #1A0C0F ink — SEMANTIC SIGNAL)
  -> channel_node.cardBackground       wide desktop   [derived, 3:1 non-text]
  -> floor.floorBackground             wide desktop   (the 2px halo ring)
  -> derived compact wall / bed        compact        [derived, 3:1 non-text]
  -> redundant cues: pill shape, 1px border, halo ring, numeric count

selection edge  (3px `--sbw-ember` bar + ember glyph + ember-dim border)
  -> the selected card bed and the adjacent resting bed
  -> the accent is already walked to 4.5:1 against every bed, past the 3:1 floor
  -> redundant cues: the bar itself, the glyph colour change, aria state

focus ring  (`0 0 0 2px var(--sbw-bg), 0 0 0 4px var(--sbw-ember)`)
  -> every bed focus can appear on; both the gap and the ring track the design
  -> the accent's 4.5:1 derivation carries it past the 3:1 floor everywhere
```

No hidden or unrelated surface participates. Verified: moving `islandBackground` produces no
diagnostic for `cardTitleColor`; a wide-only coordinate produces no compact observation.

---

## 7. Hard invariants retained vs unnecessary constraints removed

**Retained, unchanged, and re-asserted by tests:** exact contract binding and server-issued owner
authority; strict parsing and canonicalization; no arbitrary CSS, selectors, URLs, code, functions,
external fonts, animation payloads or unbounded gradients; opaque-paint / fail-closed alpha;
`paintContrastLowerBound` as the single gradient authority; dry-run before Apply; atomic Apply, CAS,
idempotency, history, rollback and current-rule revalidation; production bundle isolation and
literal loader maps; no client-computed authority; no layout, permission, membership, moderation,
profile-content or product-logic mutation.

**Removed:** exactly two things, and neither was protecting anything —
(a) a body-text threshold applied to a display-sized role, and
(b) a font vocabulary narrower than the reviewed, already-loaded, renderer-supported set.

**Neither was a relaxation of accessibility.** (a) applies the correct WCAG rule for the role and is
guarded by a stylesheet-reading test; (b) touches no threshold at all.

---

## 8. Existing exact-hex and paint freedom: certification result

Exact `#RRGGBB` entry **already existed** (`HexField` in `controls/controlPrimitives.jsx`, used by
`color.solid.v1` and by every paint stop). This execution verified and certified it rather than
building a second colour system. No new picker, colour model or format was introduced.

| Check | Result |
| --- | --- |
| `#000000`, `#FFFFFF`, saturated primaries, low-saturation neutrals | pass |
| ten arbitrary non-swatch values (`#7C3AED`…`#0E7490`) parse and preview | pass |
| case canonicalization is deterministic (`#7c3AeD` → `#7C3AED`) | pass |
| invalid lengths / digits fail with usable guidance | pass |
| CSS functions, `var()`, URLs, selectors, braces, scripts, `javascript:`, `expression()`, bare keywords, whitespace-padded values, non-strings | **all rejected** (23 hostile inputs) |
| gradient stops accept arbitrary sanctioned colours inside existing bounds | pass |
| structural bounds (angle range, strictly-increasing stops) still refuse | pass |
| a colour is blocked only for what it does, never for how it looks | pass |
| invalid input stays in the field, never silently discarded | pass |
| no new browser storage authority | pass — draft stays in memory |

---

## 9. Text contrast and functional distinction results

**Semantic boundary matrix** (`designStudioCreativeFreedom.mjs`):

| Assertion | Result |
| --- | --- |
| normal text just under 4.5:1 refused, just over allowed — against the worst of its real beds | pass |
| qualifying large text just under 3:1 refused, just over allowed | pass |
| large-text classification reads the real stylesheet minimum, not the desktop value | pass |
| the two normal-size title coordinates are asserted to be *below* the large-text floor | pass |
| gradient endpoints pass while an interpolation segment fails | pass |
| the failing gradient **segment** is identified, not just "the gradient" | pass |
| alpha / indeterminate paint fails closed | pass |
| unrelated surface pairs are not evaluated | pass |
| real cross-surface dependencies remain evaluated | pass |
| wide-only coordinates create no compact phantom failure | pass |
| decorative / zero-property surfaces get no fabricated threshold | pass |
| nearly identical highlight/bed → mark repaired to 3.07:1, ink to 4.63:1, still red | pass |
| same-hue but distinct (`#3A0E14` bed) → mark left completely alone | pass |
| the unread mark keeps shape, border, halo and count cues | pass |
| selection edge and focus ring clear 3:1 on every bed of all ten presets | pass |
| all ten presets still pass their full matrix under **both** contracts | pass |

**Unread mark emission**, proving the correction is minimal:

| preset | emitted |
| --- | --- |
| canonical base | *nothing* |
| midnight · foundry · porcelain · signal · basalt · emberCourt · meridian · kiosk | *nothing* |
| terrace | `--chdz-c-unread: #D35B67` |
| vellum | `--chdz-c-unread: #D75D6A` |

---

## 10. Typography: inventory, expansion and proof

**Available in the entry document today** (no new network byte was added): Inter, IBM Plex Sans,
IBM Plex Mono, Montserrat, Archivo, Space Grotesk, Space Mono, JetBrains Mono, Newsreader, Spectral,
Cormorant Garamond, Pacifico, Courgette, Delius Swash Caps, Playwrite IS, Edu AU VIC WA NT Pre.

**v1 declared 9**, of which five sit in the same sans-serif register.

**v2 declares 12, split by role:**

| role | keys | rationale |
| --- | --- | --- |
| interface (11–13px, dense chrome) | + `spaceMono` | a characterful mono that still scans small |
| card / channel titles (13–18px, scanning) | + `spaceMono` | same |
| **Verse identity only** (≥24px every layout) | + `deliusSwashCaps`, `pacifico` | the one genuinely display-sized role |

Categories now covered: neutral grotesk (Inter, Archivo), humanist sans (IBM Plex Sans), geometric
sans (Montserrat, Space Grotesk), editorial serif (Newsreader, Spectral), display serif (Cormorant
Garamond), technical mono (IBM Plex Mono, Space Mono), expressive display (Delius Swash Caps,
Pacifico).

**Deliberately not added:** JetBrains Mono (too close to IBM Plex Mono — the brief asks for
categories, not a longer undifferentiated list); Courgette (redundant with Pacifico); Playwrite IS
and Edu AU VIC WA NT Pre (handwriting faces whose legibility is not defensible even at display
size).

**Deferred, and stated rather than silently skipped:** a **rounded/friendly sans** category has no
candidate among the already-loaded faces. Adding one (e.g. Nunito) means a new entry-document
`<link>`, which is a critical-path cost for the whole application and an owner call — not something
to slip into a Design Studio change. It is the one §8.1 category not delivered.

Proven per key: every declared key maps to a real stack; every stack's lead family is actually
loaded by the entry document; every stack ends in a generic family; no two stacks lead with the same
family; unknown keys fail closed at both the schema and the projection; and in the browser, every
specimen resolves to a distinct computed `font-family`.

---

## 11. Before / after guidance

**Before**

> The minimum guaranteed contrast across the complete paint is below the contract floor. This can
> never apply as-is — adjust the paint or the text colour.

…shown twice, identically, with a footer reading `2 checks failing`.

**After**

> **Hard to read**
> "Verse title colour" blends into "Hub background" and "Compact background".
> Current contrast: **4.0:1** · Needed: **4.5:1**
>
> [◼ Use nearest readable lighter shade] [Try white] [Edit "Hub background" instead]
> ▸ Technical details

…shown once, with a footer reading
`1 design issue · 1 readability issue — One combination is hard to read or tell apart. Your preview
is safe to explore — this has to be fixed before applying.` and a **Show me the first issue**
button that navigates and lands focus on the offending card.

Non-legibility families were given their own posture: invalid hex → *"Enter a six-digit colour such
as #7C3AED."*; unsupported font → an honest disabled row; recipe-fixed property → *"This surface is
contract-fixed"*; target unavailable → *"…Your local draft is preserved"* + Retry; stale revision →
*"This Verse's design changed elsewhere. Reload…"*; authority denial → the action, never the policy.

---

## 12. Contract-neutral vs normative

**Contract-neutral (v1 hash unchanged):** the diagnostic detail model; issue grouping,
classification and navigation; the repair module; all Studio UI, copy and styles; the grouped font
control; the unread-mark derivation and its CSS wiring; the fixture scene and every test.

**Normative (successor required, §9.2):** the `verseTitleColor` threshold and its compact pair; the
four `fontFamily` enums.

| | hash |
| --- | --- |
| v1 before | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` |
| v1 after | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` — **identical** |
| v2 (new) | `sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1` |

`v2 changes exactly two things and nothing else` asserts, field by field, that identity, structure,
behavioural metadata, compatibility, base values, protected semantic keys, the cross-surface
allowlist, the profile surface, every preset, and responsive applicability are **deep-equal** to v1,
and that the only differing fields are the five listed above.

**Compatibility:** every value any v1 preset can produce still parses under v2 (widening only, so
nothing is coerced); a v1-bound override document is **refused** by v2 with
`contract_override_identity_mismatch` rather than silently upgraded — moving a Verse across is an
operator decision.

---

## 13. Test ledger

No overlapping counts. Suites unchanged in scope are listed at their own totals.

| Suite | Result | Note |
| --- | --- | --- |
| `designStudioCreativeFreedom.mjs` | **45 passed** | new |
| `designStudioShapeContractFoundation.mjs` | 27 passed | unchanged |
| `designStudioPaintFoundation.mjs` | 24 passed | unchanged |
| `designStudioPresentationResolver.mjs` | 22 passed | unchanged |
| `designStudioNamedPresetSchema.mjs` | 29 passed | unchanged |
| `designStudioPresetExpansion.mjs` | 25 passed | unchanged |
| `designStudioR3ContractSnapshot.mjs` | 15 passed | unchanged |
| `designStudioR5ChannelHubContract.mjs` | 38 passed | 1 assertion re-expressed (§14) |
| `designStudioR5Closure.mjs` | 26 passed | 1 assertion re-expressed and strengthened (§14) |
| `designStudioR5RuntimeProjection.mjs` | 28 passed | unchanged |
| `designStudioR5Ingestion.mjs` | 23 passed | unchanged |
| `designStudioR4AuthorityApply.mjs` | 12 passed | 1 assertion generalized (§14) |
| `designStudioR4HttpContract.mjs` | 5 passed | unchanged |
| `designStudioProductionIsolation.mjs` | 12 passed | unchanged |
| `designStudioRegistryIsolation.mjs` | 12 passed | unchanged |
| `designStudioRegistryAuthorities.mjs` | 9 passed | unchanged |
| `designStudioLogicalFoundationIsolation.mjs` | 12 passed | unchanged |
| `designStudioSwitchboardPresetCatalog.mjs` | 17 passed | unchanged |
| `designStudioDisplayOrderSchema.mjs` | 5 passed | unchanged |
| `designStudioConfigCoreRegion.mjs` | 6 passed | unchanged |
| `designStudioBindingLifecycle.mjs` | 13 passed | unchanged |
| `ds-creative-freedom.spec.ts` | **25 passed** | new |
| Playwright Design Studio regression — `ds-r3-design-studio`, `ds-r5-channel-hub-contract`, `ds-r5-closure`, `ds-rp-channel-hub-presets`, `ds-r4-design-studio-apply`, `ds-realignment-plate`, `channel-hub-design-studio-authority` | **247 passed, 0 failed** | 2 assertions re-expressed and strengthened in `ds-r3` (§14) |
| `verify:design-studio-boundaries` | **passed** | mirror counts 22→25 backend / 36→39 frontend |
| `verify:production-layout` | **passed** | unchanged |
| frontend production build | **passed** | Studio still lazy, harness still out of `dist` (grep-verified) |
| `eslint src/designStudio/` | **0 errors** | 23 pre-existing warnings, unchanged |

Total: **405 backend checks** (392 above + 13 binding-lifecycle) **+ 272 browser checks**, 0 failures.

**Not run — environment-bounded:** `designStudioBindingLifecyclePgProof.mjs` and
`designStudioR4PgProof.mjs` need a disposable PostgreSQL instance that is not available here.
Reported as **skipped**. Non-blocking under §10.4: this execution changed **no** durable schema, SQL,
RPC, migration or write authority, and both proofs' source lineage already has an owning green run.

---

## 14. Existing tests changed, and why each invariant survived

| Test | Was | Now | Invariant |
| --- | --- | --- | --- |
| `R5ChannelHubContract` › "registered exactly once" | `list().length === 1` | *this* contract appears exactly once, and every registered digest is distinct | **strengthened** — a row count could not distinguish "one contract" from "one duplicate"; the new form can |
| `R5Closure` › "one contract, old digest resolves nothing" | `list().length === 1` | v1's digest resolves to v1 *and to v1's own source revision*; the superseded provisional digest still resolves to nothing | **strengthened** — now proves the digest is what keeps two same-binding contracts apart |
| `R4AuthorityApply` › "registration activates no Verse" | asserted the single row | asserts frozen / non-test / recipe-correct across **every** registered contract, then the unchanged no-activation proof | **strengthened** — the guarantee now covers any future successor automatically |
| `ds-r3` › "invalid colour refused" | copy contained `#RRGGBB` | copy contains the example `#7C3AED`, **and** the rejected text is asserted to remain in the field | **strengthened** — adds the "never silently discarded" guarantee the brief requires |
| `ds-r3` › "whole-field contrast failure" | copy contained "minimum guaranteed contrast" | asserts the headline, the named blend, both ratio labels, the gradient note, a repair button, the details disclosure being **closed by default**, and the stable code inside it | **strengthened** — from one string match to nine assertions |
| `ds-r3` › "no Apply authority" | unchanged assertions | unchanged | the new legend line was reworded so the fixture still makes no apply/save claim |

No assertion was deleted or weakened. Nothing was `.skip`ped.

---

## 15. Changed files

**Shared logic (mirrored byte-for-byte to `rora-frontend/src/designStudio/core/`)**
- `core/logic/shapeContractErrors.mjs` — whitelisted public-safe diagnostic `detail`
- `core/logic/presentationResolver.mjs` — emit that detail at both contrast call sites
- `core/logic/designIssues.mjs` — **new**, owner-facing issue grouping and classification
- `core/logic/colorRepair.mjs` — **new**, deterministic gamut-bounded repair
- `core/recipes/channelHub/channelHubTokenProjection.mjs` — v2 font vocabularies, stacks, `deriveUnreadMark`
- `core/recipes/channelHub/channelHubShapeContractV2.mjs` — **new**, the successor
- `productionContractRegistry.js` — registers both identities

**Studio UI**
- `Inspector.jsx`, `DesignStudioOverlay.jsx`, `DraftActionBar.jsx`, `DesignMap.jsx`,
  `StudioHeader.jsx`, `state/designStudioDraftStore.js`,
  `state/designStudioIssueCopy.js` (**new**), `controls/typographyControls.jsx`,
  `controls/colorControls.jsx`, `controls/controlPrimitives.jsx`,
  `registries/studioRecipeCopy.js`, `fixtures/studioFixtureScenes.js`, `designStudio.css`

**Recipe renderer**
- `switchboard.design.css` — the unread mark reads `--sbw-unread` / `--sbw-unread-ink`, re-pointed
  per presentation class beside the existing derived-chrome tokens

**Tests, docs**
- `backend-logic/tests/designStudioCreativeFreedom.mjs` (**new**),
  `rora-frontend/tests/visual/ds-creative-freedom.spec.ts` (**new**),
  four existing suites amended as tabulated in §14, `docs/variant-layer/DECISIONS.md` (D-038),
  this report.

**Untouched:** Config Core durable schema/RPC, binding operator and live instance state,
profile/avatar source, Command Panel architecture, Creator, Resource Core, Channel Hub
layout/behaviour architecture, owner documents, historic evidence, migrations and SQL.

---

## 16. Accessibility, responsive and evidence index

`ds-creative-freedom.spec.ts` writes **19 frames** to
`docs/reports/self-verse-variant-layer/design-studio/creative-freedom-evidence-2026-08-03/` — beside
the report, deliberately **not** under `test-results/`, which Playwright clears at the start of
every run. It also runs axe at 1440, 1280, 1024, 768, 390, 320 and 200% zoom **with a blocked value
on screen**: 0 serious or critical violations and ≤1px horizontal overflow at every frame. All
previously accepted Studio evidence sets are preserved untouched.

| Frame | Evidence |
| --- | --- |
| `01` | an arbitrary non-swatch colour accepted and previewing |
| `02` | an invalid value kept in the field and explained by example |
| `03` | the pictured failure, explained once, with both beds named |
| `04` | the same colour allowed under the successor (large text) |
| `05` | the normal-size channel title still refused at the same colour |
| `06`–`07` | repair offered, then chosen, preview passing |
| `08` | two genuinely independent issues |
| `09` | gradient interpolation failure, stated as a floor |
| `10` | typography grouped by category, each specimen in its own face |
| `11` | design-map posture and badge legend |
| `12` | technical details expanded |
| `13-*` | the guidance block at all seven frames |

---

## 17. Fixed · partially fixed · deferred · audit mismatch

**Fixed**
- one root conflict is one issue, with every failing bed named;
- diagnostics carry public-safe semantics and friendly, actionable copy;
- deterministic optional repairs, plus one-click navigation to the other half of the conflict;
- classified, navigable, cycling issue summary and a review footer that says preview is safe;
- exact-hex freedom preserved, certified and honestly labelled as unrestricted;
- the unread mark can no longer be made invisible by an owner's bed;
- typography grouped by category with real specimens;
- design-map posture line and badge legend, session-only, no storage;
- the large-text threshold and the font vocabulary, via a certified successor.

**Partially fixed**
- **Typography categories.** Seven of the eight §8.1 categories are delivered. *Rounded/friendly
  sans* has no already-loaded candidate; delivering it requires an entry-document font link, which
  is an application-wide critical-path cost and an owner decision. Deferred deliberately, not
  overlooked.

**Deferred**
- **Binding Verse 151 to v2.** Authored, certified and registered; **not** bound. §18.
- **The two PostgreSQL proofs.** Skipped for want of a disposable instance; non-blocking (§13).

**Audit mismatch**
- **None.** No case was found where the implementation and the frozen contract disagreed about the
  same fact. The one threshold that was wrong was wrong *in the contract*, consistently, and is
  corrected by a successor rather than by reinterpreting v1 in place.

---

## 18. Migration, binding, deployment and rollback posture

- **Migration:** none. No SQL, no migration file, no durable schema or RPC change.
- **Binding:** unchanged everywhere. Registration is source authority and stamps nothing;
  `resolveForRecipeInstance` still returns `null` for every instance without an exact stamped
  binding, asserted for Verse 151's shape specifically.
- **Operator handoff (separate, not performed here):** to adopt the successor on a Verse, stamp
  `runtime_flags.designStudio` with
  `sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1`
  (archetype `chat_community`, recipe `channel_hub`, version `1`, schema `1.3.0`, capability
  `1.1.0`) through the existing binding CLI. A Verse already bound to v1 keeps resolving to v1 and
  is unaffected until deliberately moved; because a v1 override document is refused by v2 rather
  than coerced, any existing durable design must be re-expressed as part of that move.
- **Rollback:** v1 remains registered and byte-identical, so reverting a stamped Verse is a binding
  operation, not a data migration. L-001 all-surface rollback validation is untouched and still
  green — narrowing a false relationship was never used as licence to return to stored-delta-only
  rollback, and no relationship was narrowed at all.
- **Deployment:** none. Frontend builds clean; the Studio remains lazily loaded and the harness
  remains out of `dist`.

---

## 19. Explicit no-operations statement

No commit. No push. No deployment. No production Apply. No dry-run against production. No SQL, no
migration, no schema change. No production data mutation. No binding created, changed, sealed,
suspended, unsealed or rotated. No Verse activated. **Verse 151 was not mutated in any way.** No
destructive git operation was performed, and the pre-existing unrelated stash was left untouched.

---

**CREATIVE_FREEDOM_GREEN (with certified contract successor)** — the Global Design Studio preserves
unrestricted sanctioned hexadecimal authoring, treats presets and swatches as starting points rather
than limits, offers meaningfully distinct approved typography, and blocks only invalid, unauthorized,
structurally forbidden, genuinely illegible, or functionally indistinguishable combinations. Text,
highlight, selection, focus, unread and active-state relationships are evaluated only against their
actual rendered surroundings with correct semantic thresholds; same-hue combinations remain allowed
whenever they are measurably distinct. Gradient safety, authority, atomic Apply, rollback,
frozen-contract lifecycle and production isolation remain intact. Owners receive clear conflict
explanations and explicit repair options while retaining their local draft and creative control. No
commit, push, deployment, production Apply, migration, binding mutation, sealing operation, or
production data mutation occurred.

---

## 20. Addendum — UI/UX polish pass (2026-08-03, same execution)

A follow-up owner request: bigger title and cleaner identity metadata, real borders
and separation in the design map, a friendlier preset panel, an appropriate plate
radius, clear labels instead of bare symbols, cleaner error and action-bar
treatment, nuanced motion, and a better boot state. **Presentation only — no
contract, resolver, authority, threshold, diagnostic or Apply behaviour changed.**

### 20.1 The bug this pass uncovered

`.dsx button { border: none }` is `(0,1,1)` — element plus class — so it
out-specified **every** `(0,1,0)` component class in the sheet regardless of
source order. The design-map rows, the preset cards, the icon buttons' hover
edge, the stage toolbar and the repair actions all computed to
`border-width: 0px`. They had been declaring borders that never rendered.

The reset is now `.dsx :where(button)`, which contributes zero specificity, so
component classes below simply win by order — the behaviour a reset should have
had. This is the same family as the recorded `width` trap in the same reset, and
the header comment now states the rule for both. Verified by computed style, not
by eye: `.dsx-item` and `.dsx-pcard` return `1px` and `rgba(255,255,255,0.1)`.

### 20.2 What changed

| Area | Before | After |
| --- | --- | --- |
| Header | 13.5px title; `SAMPLE VERSE · CHANNEL HUB` in uppercase mono | 17px/600 title; Verse name as prose; recipe as a bordered chip; 60px band |
| Design map | rows stacked with no separation | one structural hairline (`rgba(255,255,255,0.1)`) between every row, region and column; selection is a filled row with a 3px accent edge |
| Presets | `13 SET · 1 INHERITED`, `V1.0.0` chips, dashed base row, an explanatory notice panel | "Changes 13 values · keeps 1"; version as quiet unboxed `v1`; base row flagged not dashed; 46px theme swatch; the notice replaced by one line |
| Plate radius | 4px (inherited from the Command list) | 14px desktop / 10px phone sheet, mirrored in the harness |
| Symbols | `↺ ◫ ◉ ◐ ● ✕ ↻` as UI glyphs | `Reset` and `Retry` as words; one drawn icon set (`StudioIcons.jsx`) for info/alert/check/refresh/revert; the segmented selection dot removed (state was already carried three ways) |
| Action bar | Discard and Review both neutral | Discard warning-toned outline, Review filled with an ember halo, a distinct neutral issue-nav button, and a sweep animation while busy |
| Motion | ad-hoc `120ms`/`160ms` literals | three durations and two curves as tokens, used everywhere; `prefers-reduced-motion` honoured once, globally |
| Boot | `<div role="status">Loading Design Studio…</div>` — an unstyled sentence on a 1380×920 black plate | a full skeleton of the composition about to arrive (`designStudioBootFrame.jsx`) |

### 20.3 The boot state

The visible boot window is the **lazy chunk download**, not the plate
measurement — `usePlateComposition` measures in `useLayoutEffect`, so the
pre-measurement commit is never painted (confirmed: unreachable even at 20×
CPU throttling). `StudioBoot` is retained as a correct fallback for that path;
the real work went into the Suspense fallback.

`designStudioBootFrame.jsx` lives **outside** `src/designStudio/` and imports
nothing from it — a single static import there would pull the chunk it exists to
cover into the main bundle. The isolation suite now asserts exactly that, which
is strictly stronger than the name-pattern rule it is listed under. Its
breakpoints are derived from the plate formula (`W ≥ 1100 ⟺ vw ≥ 1196`,
`W < 620 ⟺ vw < 674`) so the rail does not appear or vanish at the moment the
real plate replaces the skeleton. Verified at 1440, 1024 and 390.

### 20.4 Verification

392 backend checks green (unchanged). 216 browser checks across the six Design
Studio suites green. `verify:design-studio-boundaries` green. Build clean; the
Studio remains a lazy chunk with no leak into the main bundle (grep-verified).
0 lint errors. 0 serious/critical axe violations with a blocked value on screen
at all seven frames. Evidence regenerated under
`creative-freedom-evidence-2026-08-03/`.

One existing assertion changed: `ds-creative-freedom` targeted the issue-nav
button by `.dsx-btn.ghostbad`, which became ambiguous once Discard adopted the
warning tone. It now targets a stable `[data-issue-nav]` hook — a selector that
does not depend on colour.

**Still no commit, push, deploy, Apply, SQL, migration or binding mutation.
Verse 151 untouched.**
