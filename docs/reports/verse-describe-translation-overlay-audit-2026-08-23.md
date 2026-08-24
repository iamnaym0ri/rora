# Describe-it Verse translation audit and first polish pass

**Date:** 2026-08-23  
**Scope:** Describe-it overlay, translation planner/resolver, manual Verse Creator comparison, result explanation, and reroll loop  
**Database writes:** None  
**Live model calls in this pass:** None; current source was compared with the checked-in directed/live audit evidence from 2026-08-18, then exercised through the standing offline suites.

## Outcome

The Describe-it path covers every **recipe kind currently open to new creation** and every discrete layout/presentation option registered to the translation layer. It does **not** yet create every combination exposed by the manual Creator because the two paths choose different dimensions.

- **Fixed:** active recipe-kind parity is now guarded: Reader, Showcase, and Channel Hub are present in both the manual catalog and translation registry.
- **Fixed:** the frontend no longer rejects meaningful short descriptions such as `sculpture` before the backend can interpret them.
- **Fixed:** the ready screen states the chosen kind, layout, finish, the curated reason for the kind, the semantic description for layout/finish, the actual reroll address, and any deterministic readability repair.
- **Fixed:** generated Showcase and Channel Hub navigation no longer stamps `recipeKey: "reader"` into fresh-creation state.
- **Fixed:** reroll suffixes preserve the person's original address, preserve numeric names such as `studio-54`, and remain unique at the 40-character slug limit.
- **Fixed:** the manual Creator now offers the same global `invite_only | unlisted | public` privacy choices as Describe-it. This was verified against the builder schema, active recipe postures, and persistence writer before editing.
- **Partially fixed:** the classifier prompt now explicitly forbids asking for privacy as missing detail and treats terse creative media, writing, and named groups as complete descriptions. A new paid live matrix is still required to measure the stochastic improvement.
- **Deferred:** generated plans do not choose the manual Creator's `variant`, `mode`, or `recipeStarter`; they compile to each recipe's defaults. Adding those fields would change the plan and response contracts and needs a deliberate follow-up.
- **Audit mismatch:** several controls shown by the manual Creator are preview-only and never enter `builder_config`; they are not real created-Verse combinations today.

## 1. What the live Describe-it path actually does

```text
name + slug + privacy + description
                  |
                  v
     recipe/sufficiency classifier
          / writing | work | people \
         v           v               v
      Reader      Showcase       Channel Hub
         \           |               /
          +-- shape + framing in parallel --+
                          |
                 chosen-preset override pass
                          |
                 closed-plan validation
                          |
               create with recipe defaults
                          |
            Design Studio dry-run + repair/apply
                          |
              recipe-specific empty scaffolding
                          |
                  ready screen / reroll
```

The four user-controlled fields remain authoritative:

- `name`, `slug`, and `privacy` are never model-authored.
- Privacy is a global builder enum and is not inferred from the description.
- The description is first classified by the primary object: prose to read, work to view, or people talking.
- `clarify` is intended only for a brief that names no primary object; `out_of_scope` is for a tool Rora does not build.
- Shape and framing are generated separately. Layout/tone/palette/preset are closed identifiers; framing creates the Verse's description and empty container names, never posts, messages, works, or bodies.
- A separate override pass sees the selected preset's concrete values and can add at most the validator's bounded number of presentation accents.
- Every plan is validated against the exact registered Shape Contract before creation.
- Presentation is dry-run before apply. Repairable contrast failures are corrected deterministically to the unchanged contract floor and reported to the caller.

Primary implementation evidence:

- `rora-frontend/src/pages/VerseGenerateFlow.jsx`
- `backend-logic/verseArch/translation/translationRoutes.js`
- `backend-logic/verseArch/translation/core/planner.mjs`
- `backend-logic/verseArch/translation/core/planValidator.mjs`
- `backend-logic/verseArch/translation/core/resolver.mjs`
- `backend-logic/verseArch/translation/core/presentationRepair.mjs`

## 2. Translation-layer combination coverage

The choice spaces are derived from live layout authorities, frozen Design Studio contracts, and the current builder catalog.

| Generated kind | Layouts | Frozen finishes | Layout × finish | Tones | Hero palettes | Presentation coordinates |
|---|---:|---:|---:|---:|---:|---:|
| Reader | 3 | 6 | 18 | 4 | 7 | 12 |
| Showcase | 3 | 8 | 24 | 4 | 7 | 13 |
| Channel Hub | 3 | 10 | 30 | 4 | 7 | 14 |
| **Total** | **9** | **24** | **72** | | | **39** |

Ignoring privacy and continuous overrides, that is `72 × 4 × 7 = 2,016` discrete translation combinations. Privacy is a separate consequential user choice, so including its three values produces 6,048 discrete creation selections before coordinate overrides.

The continuous presentation space includes colour, solid paint, per-coordinate font allowlists, one numeric scale, and one pixel-length coordinate. It is much larger than the discrete count. Gradients remain reachable only through the three frozen presets that contain them; generated override objects intentionally accept solid paint only.

The standing audit evidence records:

- directed layout reachability: 9/9;
- directed preset reachability: 24/24;
- every option is serialized into the relevant prompt with its exact identifier;
- all 24 shipped presets resolve without blocking diagnostics;
- the offline range walk accepts the declared values for every generated coordinate, with gradients as the documented deliberate exception.

This proves that no registered translation option is absent or rejected by a mismatched allowlist. It does **not** prove that a stochastic model will select every option at equal frequency or always make the subjectively best choice.

## 3. Manual Creator comparison

### 3.1 Where the paths match

| Dimension | Describe-it | Manual Creator | Result |
|---|---|---|---|
| Active kinds | Reader, Showcase, Channel Hub | Reader, Showcase, Channel Hub | **Match; now guarded by test** |
| Structural layouts | Three per active kind, from backend authorities | Same three per active kind, projected in frontend catalogs | **Match** |
| Name/slug limits | 40/40 | 40/40 | **Match** |
| Privacy | invite-only, unlisted, public | invite-only, unlisted, public | **Fixed to match** |
| Compiler/template | `aesthetic_club` | `aesthetic_club` | **Match** |
| Default surface/style/accent | Derived from catalog | Derived from selected catalog recipe | **Match at recipe-default level** |
| Creation authority | `/verses/create` handler through resolver bridge | `/verses/create` directly | **Same writer** |

### 3.2 Where the paths do not match

The manual Creator exposes behavior identities the generated plan does not contain:

| Kind | Manual variants | Manual modes | Manual starters | Generated result today |
|---|---:|---:|---:|---|
| Channel Hub | 5 | 3, variant-gated | 3 | `public_community` / `large` / `topic_network` |
| Reader | 3 | 1 | 3 | `research_archive` / `archive` / `research_archive` |
| Showcase | 3 | 1 | 3 | `artist_portfolio` / `wall` / `starter_portfolio_wall` |

The adapter builder configs omit `variant`, `mode`, and `recipeStarter`. The compiler therefore resolves the catalog defaults above. A description such as “a private friend group” can correctly become Channel Hub and receive a fitting layout/finish, while its underlying recipe identity still resolves as the default public-community/large/topic-network combination. The explicit privacy control remains invite-only if the person chose it, but privacy does not change the variant.

That is the largest remaining parity gap. It is not safe to hide it behind a claim that Describe-it can create every manual combination.

The design dimensions also use different authorities:

- The manual Creator selects legacy catalog `designProfile` values and eight catalog starting profiles.
- Describe-it selects frozen Design Studio named presets: 6 Reader, 8 Showcase, and 10 Channel Hub, then applies contract-bounded overrides.
- These are parallel layers, not a shared list with different labels. A direct item-for-item parity assertion would be false.
- Describe-it has broader tone selection (four values); the manual builder currently hardcodes `tone: "expressive"`.

### 3.3 Manual controls that are not real creation combinations

The manual overlay maintains `behaviorProfile` and `lookProfile` state for:

- participation energy;
- response shape;
- stricter-access visibility in preview;
- motion;
- empty-state feel.

None of those state objects enters `builderConfig`. The “Member permissions” and “Moderation level” segmented controls are also rendered with fixed values and no-op change handlers. These controls can change or imply preview state without changing the created Verse. They are an **audit mismatch**, not extra architecture that Describe-it must reproduce.

## 4. Can translation always choose the best combination?

No system based on a stochastic classifier can honestly promise “always,” and the checked-in live corpus gives concrete counterexamples.

The most recent sufficiency run accepted 17/20 descriptions marked sufficient and incorrectly asked for clarification on:

- `my paintings` — it asked who could see them, although privacy is a separate explicit control;
- `sculpture` — the prompt itself says this is a complete gallery-shaped request;
- `A place for my street to organise.` — a named group should be enough for a community.

The same run classified `A small poetry press.` as Showcase instead of Reader. Earlier organic evidence found 59/60 recipe choices agreed with the expected lean and all genuine two-way ambiguous choices were defensible, but those numbers still do not establish perfection.

This pass strengthened the classifier at the exact failure boundary:

- never clarify for public/private/who-can-see information;
- treat a terse work medium as Showcase without requiring the word “gallery”;
- treat a press, journal, poetry, essays, or notes as Reader;
- treat a named group asking for a place as Channel Hub without demanding what it will organize.

The change is structurally tested by the stub planner suite. Its real selection-rate effect remains **partially verified** until the paid sufficiency/organic corpus is rerun against the configured production models.

## 5. Result explanation and user trust

Before this pass, the response already carried recipe label, layout, finish, and readability adjustments, but the UI showed only a sentence naming layout/finish and silently ignored `adjustments`. The recipe-classification rationale was retained only as internal telemetry and was intentionally not safe for direct display.

The route now returns a curated, recipe-owned reason in `choices.recipe`; it does not expose raw model reasoning. The result screen renders:

- actual Verse name and address;
- chosen kind and why that semantic kind fits;
- chosen layout and the layout authority's summary;
- chosen finish and its frozen Design Studio description;
- model-written Verse tagline;
- every deterministic readability adjustment;
- empty scaffolding, where the recipe can honestly create it.

This preserves the existing response keys and adds one nested projection, so existing consumers remain compatible.

## 6. Reroll behavior

Current lifecycle order:

1. Find a free suffixed address.
2. Submit the prior Verse ID as `replacesVerseId`.
3. The server rechecks configuration, slug, and identity moderation.
4. It owner-gates and discards the prior Verse.
5. It generates and resolves the replacement.
6. The UI shows the new choices and can repeat.

This pass fixes address drift and truncation:

- `studio-54` rerolls to `studio-54-2`, not `studio-2`;
- a 40-character base reserves suffix room rather than retrying the same truncated slug 25 times;
- later rerolls continue from the original base, not from whichever suffix is currently displayed.

Two deliberate limits mean “over and over” is not literally unlimited:

- the server permits 10 generate requests per authenticated user per hour, including the first roll;
- one client-side search scans 25 suffix candidates before asking the person to change the base address.

One lifecycle risk remains: the previous Verse is discarded before model generation. If the new plan or later resolution fails, the old result is already discarded. Moving to create-then-discard, or a transactional replacement authority, is deferred because it changes lifecycle semantics and the duplicate-vs-data-loss tradeoff.

## 7. Files changed

### Fixed

- `rora-frontend/src/pages/VerseGenerateFlow.jsx`
- `rora-frontend/src/pages/verseGenerateLogic.js`
- `rora-frontend/src/pages/__tests__/verseGenerateLogic.contract.mjs`
- `rora-frontend/src/verse-generate.css`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `backend-logic/verseArch/translation/translationRoutes.js`
- `backend-logic/verseArch/translation/core/planner.mjs`
- `backend-logic/verseArch/translation/recipes/reader/index.mjs`
- `backend-logic/verseArch/translation/recipes/showcase/index.mjs`
- `backend-logic/verseArch/translation/recipes/channelHub/index.mjs`
- `backend-logic/tests/translationPlanner.mjs`
- `backend-logic/tests/variantReachabilityCorpus.mjs`

### Deferred

- Extend the validated plan with catalog-derived `variant`, `mode`, and `starter` choices.
- Decide whether generated plans should choose manual legacy `designProfile` values, or explicitly declare Design Studio presentation as the only generated appearance authority.
- Replace the reroll discard-then-generate sequence with an explicit replacement transaction or another reviewed lifecycle policy.
- Remove or persist the manual Creator's preview-only behavior/look/safety controls.
- Rerun the paid `--sufficiency`, `--organic`, `--layouts`, and `--presets` matrices after the prompt change.

## 8. Verification

Completed during this pass:

- `verseGenerateLogic.contract.mjs`: **13 passed, 0 failed**
- `variantReachabilityCorpus.mjs`: **38 passed, 0 failed**
- `translationPlanner.mjs`: **20 passed, 0 failed**
- `translationChoiceSpace.mjs`: **23 passed, 0 failed**
- `translationCoreIsolation.mjs`: **15 passed, 0 failed**
- `translationPlanValidator.mjs`: **55 passed, 0 failed**
- `translationResolverDry.mjs`: **27 passed, 0 failed**
- `verseLifecycleAuthority.mjs`: **34 passed, 0 failed**
- targeted ESLint for the Describe-it component/helper/test: **passed**
- frontend production build: **passed** (`2433` modules transformed)
- build preflight Command Panel suites: isolation passed; operations **18/18**; freeze **9267/9267**
- `git diff --check`: **passed**

The build retains its pre-existing large-chunk warning; it is unrelated to this overlay change.
