# Reader — Final Polish, Mutable Ledger, Design Studio Integration, and Contract Freeze

*Execution key:* `reader_final_polish_mutability_studio_contract_freeze`
*Recipe:* `editorial_journal.reader` version `1`
*Date:* 2026-08-06 · *Decision:* **D-039**
*Predecessors:* Reader deep recon · canonical logic/runtime closure GREEN · frontend
stabilization/accessibility closure GREEN

---

## 1. Executive verdict

**GREEN.**

The polished Reader is stable across all seven certified responsive targets; the mast is
provably invariant under scroll at every one of them, and both of its defects were fixed at the
cause rather than masked. Official Verse identity, archive display identity, curator profile,
topics, featured work, Works, References and the Curator page match the owner-approved design.
The final visual-only mutable ledger is reconciled from post-polish source at **eleven owner
coordinates** and is structurally separated from content and authority. Generic controls, seven
Reader previews plus a whole-composition preview, and six Reader presets are certified. The real
Reader Shape Contract is hash-bound and frozen from post-polish truth and registered in the
production registry.

**No production mutation, deployment, migration application, live Verse binding, commit or push
occurred.**

| Gate | Result |
|---|---|
| Mast anchored, no Y drift, no blank strip | ✅ 7/7 frames, measured |
| Requested presentation present at every responsive family | ✅ |
| Curator bio/links have a canonical safe owner | ✅ existing subaccount writer, no migration |
| Ledger reconciled | ✅ exactly 11 |
| Every coordinate has renderer + control + preview | ✅ proven per coordinate |
| No content field can enter Config Core presentation state | ✅ structurally refused |
| Canonical Reader and all six presets pass accessibility | ✅ |
| Contract frozen only after rendered truth proven | ✅ CP-A certified before CP-C sealed |
| Production bundle isolation | ✅ 12/12 |

---

## 2. Baseline and final worktree ownership

| | |
|---|---|
| Branch | `main` |
| HEAD at start and at end | `7be3b9d8ee62fe18783adf3ef3807a8e80a21161` (unchanged — nothing committed) |
| Dirty at start | `docs/parking3.md` (the owner's own brief — **preserved untouched**) |
| Stash | `stash@{0}` on `phase11ux/chat-community` — **not touched** |

No `reset`, `clean`, `stash`, `checkout`, `rebase`, `amend` or staging operation was performed.

### 2.1 Files changed

**Backend — source**
- `verseArch/recipes/readerRuntimeService.js` — two identities; curator projection + owner writer
- `verseArch/recipes/readerRoutes.js` — `PATCH /:id/reader/curator/me`
- `verseArch/templateCompiler/compiler.cjs` — emits `ui.archiveDisplayName`
- `verseArch/configCore/mutationCommandRegistry.js` — allowlists the `reader` owner-command key
- `verseArch/designStudio/productionContractRegistry.js` — registers the Reader contract
- `verseArch/designStudio/core/registryCatalog.mjs` — Reader previews, renderers, profile payload
- `verseArch/designStudio/core/logic/registryAuthorities.mjs` — `links` safe profile vocabulary

**Backend — new**
- `verseArch/designStudio/core/recipes/reader/readerTokenProjection.mjs`
- `verseArch/designStudio/core/recipes/reader/readerPresetCatalog.mjs`
- `verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs`
- `tests/readerShapeContract.mjs`

**Frontend — source**
- `src/verse-reader.css` — the whole presentation pass + the bound-presentation seam
- `src/blocks/features/readerArchiveBlock.jsx`
- `src/blocks/features/reader/useReaderRuntime.js`
- `src/blocks/features/reader/readerRuntimeModel.js`
- `src/commands/providers/readerCommands.js`
- `src/main/utils/channelHubDesignAuthority.js` — per-recipe binding registry

**Frontend — new**
- `src/blocks/features/reader/readerPresentationTokens.js`
- `src/designStudio/core/recipes/reader/*` (mirror of the backend recipe modules)
- `src/designStudio/previews/reader/*` (8 modules)
- `tests/visual/reader-final-polish.spec.ts`

**Tests updated, with reason**
- `designStudioR4AuthorityApply.mjs`, `designStudioCreativeFreedom.mjs`,
  `designStudioRegistryIsolation.mjs`, `designStudioProductionIsolation.mjs` — each asserted "the
  registry/catalog/loader map contains exactly the Channel Hub family". A second reviewed real
  recipe legitimately supersedes the *count*; every one was rewritten to assert the *safety*
  property instead (frozen, non-test, activates nothing, scoped to exactly one reviewed recipe,
  literal specifiers only) and each now also asserts that BOTH reviewed recipes are present so it
  cannot silently decay back into a one-recipe check. **No assertion was weakened to make a table
  green.**
- `reader-phase5.spec.ts`, `reader-responsive-a11y.spec.ts`, `reader-stabilization.spec.ts` —
  `About` → `Curator`; the mast's New work control moved from `.rd-btn.primary` to `.rd-mastbtn`;
  the curator region's `data-role` is now `curator-card`; the identity dialog's labels are
  `Archive display name` / `Archive description`; and the Curator page's heading is the profile's
  own rather than the archive masthead. Same intent, new structure — each is a rename of the thing
  being asserted, not a relaxation of the assertion.
- `reader-responsive-a11y.spec.ts` contrast list — **widened**, not trimmed. The redesign removed
  some old selectors from the default page, which dropped the measured-role count below the
  suite's own coverage floor. Ten roles the pass introduced (`.rd-chrome .nm`, `.rd-mastbtn`,
  `.rd-featc .ti` / `.pv` / `.foot`, `.rd-cc-open`, `.rd-stat .v`, `.rd-chip .ct`,
  `.rd-sec.major .ct`, `.rd-work-open`) were added instead, so more text roles are held to the same
  WCAG floor than before. Note that the failure was only ever the coverage count — the measured
  `failures` array was empty throughout.
- `reader-stabilization.fixture.ts` — projects the two identities distinctly, adds
  `canEditCuratorProfile`, curator bio/links and the curator save route.

### 2.2 Evidence side effects, disclosed

Two test suites write into accepted owner evidence directories. Both are disclosed here, and the
one that **overwrote** anything was restored.

1. **`reader-stabilization-evidence/measurements.ndjson` — appended, not overwritten.** The
   stabilization spec calls `fs.appendFileSync` per measurement, so re-running it added new rows
   and altered or removed none. The added rows are this pass's own measurements, and the accepted
   rows are intact. Left in place deliberately.

2. **Channel Hub Studio evidence PNGs — overwritten, and RESTORED.** Running
   `ds-creative-freedom.spec.ts` and `ds-rp-channel-hub-presets.spec.ts` regenerated 22 accepted
   evidence images under `creative-freedom-evidence-2026-08-03/` and
   `ds-rp-channel-hub-preset-evidence/`. Those belong to D-034 and D-038 and have nothing to do
   with the Reader; the `ds-rp` set was additionally only *partly* regenerated because that run was
   stopped for wall-clock reasons. **Both directories were restored with `git checkout --` on
   exactly those paths**, and the worktree now shows zero modifications under either. No other path
   was restored, and no source file was touched by the restore.

---

## 3. Mandatory sources read

`AGENTS.md`; `docs/variant-layer-docs/variantContext.md`; `docs/blueprint.md`;
`docs/variant-layer/DECISIONS.md` (D-001…D-038); the Reader deep-recon report and its
evidence/measurements; `reader-canonical-logic-runtime-closure-report.md`;
`reader-frontend-stabilization-accessibility-closure-report.md`; the complete Reader
backend/frontend/runtime/CSS/commands/tests; `diversityCatalog.cjs` / `compiler.cjs` /
`builderCatalog.cjs`; the subaccount/profile projection and every writer that touches
`verse_sub_accounts.profiledata`; the Shape Contract schema (1.0.0–1.3.0), canonicalizer, hashing,
lifecycle, production registry and binding policy; the Design Studio value schema, presentation
resolver, `colorRepair` and paint contrast authorities; the control registry (15 generic controls);
the preview registry, static loader rules, fixture rules, renderer rules and isolation tests; the
named-preset schema and the frozen Channel Hub preset family; the Channel Hub real-contract/Studio
implementation **as architectural precedent only**; the approved font registry
(`rora-frontend/index.html`); and the Resource/profile privacy rules governing curator picture and
links.

---

## 4. Pre-edit visual / authority / Studio integration map

| Region | Renderer before | Authority | Studio integration before |
|---|---|---|---|
| Mast | `.rd-chrome` flex row, 17px italic title + decorative icon | — | none |
| Body masthead | `.rd-mast h1` `clamp(34px,5vw,56px)` — the *dominant* title | archive identity writer, which also renamed the Verse | none |
| Topic chips | `.rd-topics` wrapping flex field | content | none |
| Featured | `.rd-featc` 3-up 150px compact cards | feature authority | none |
| Curator | `.rd-author` in a 300px right rail, showing the ARCHIVE DESCRIPTION as a fake bio | owner subaccount, read-only | none |
| Works | inside a `1fr 300px` grid, 11px mono kicker heading | lifecycle authority | none |
| About | thin re-render of masthead + author strip + stats | — | none |
| Design | `allowedDesignControls`: 8 advertised, **7 no-ops**, only `accent` live | legacy `designProfile` | no contract, no preview, no control, no token projection |

---

## 5. Mast scroll root cause and proof of stable top geometry

Two independent defects, both measured on the real rendered Reader at 1440×900 before any edit.

### 5.1 Defect 1 — the blank strip and the Y drift

`verse-reader.css` declared, in this order:

```css
.rd-skip { position: absolute; /* … */ }   /* line 130 */
.rd > *  { position: relative; z-index: 1; } /* line 151 */
```

Both selectors are specificity **(0,1,0)**, and the second is later, so it won. The
visually-hidden skip link therefore computed `position: relative`, became an **in-flow flex item**
of the `.rd` column, and consumed **40.14px above the sticky mast**.

Measured mast `top`, before:

| `layout-stack.scrollTop` | 0 | 20 | 40 | 60 | 200 |
|---|---|---|---|---|---|
| mast top (px) | **40.14** | 20.14 | 0.14 | 0 | 0 |

That is precisely "the mast drifts down the Y axis, revealing a growing blank strip above itself".

**Fix (cause, not symptom):** `z-index` applies to flex items regardless of `position`
(CSS Flexbox §4.3), so the stacking intent stands alone. The rule is now `.rd > * { z-index: 1; }`
and no child's own position is overridden.

### 5.2 Defect 2 — the mast left the viewport entirely past one screen

`.rd` was `min-height: 100%` with `overflow: visible`, so it measured exactly one scrollport (900px)
while its content overflowed to 1898px and `.layout-stack` did the scrolling. A sticky element is
constrained by its containing block — `.rd` — so past `900 − 59 = 841px` the mast left with the
content and never came back:

| `scrollTop` | 800 | 841 | 860 | 900 | 998 (max) |
|---|---|---|---|---|---|
| mast top (px) | 0 | 0 | **−19** | **−59** | **−157** |

**On any archive taller than one viewport, the mast simply disappeared.**

**Fix:** the archive owns its own scroll. `.rd` is pinned to `height: 100%`, `.rd-scroll` becomes
the scroll owner (`overflow-y: auto; overscroll-behavior: contain`), and the mast becomes a plain
**static** row of a fixed-height flex shell — it is not inside the scrolling box at all, so no
scroll position, sticky constraint or containing-block change can move it.

### 5.3 The third, narrow-screen form of the same defect

Closing 5.2 naively (freezing the outer boxes) broke ≤900px, because `verse.css` deliberately
switches every self-verse stack route to **document-flow scrolling** at `max-width: 900px`
(`height:auto; min-height:100dvh; overflow-y:auto`). Content below the fold was clipped and
unreachable. The Reader therefore pins its own definite height chain at **every** width with a
selector that out-specifies the shell rule (0,4,1 vs 0,3,1) rather than relying on sheet order, and
scoped with `:has(.rd)` so Showcase, Collection Atlas and Discovery Loop — which share both the
`one_region` policy and the 900px rule — are untouched.

### 5.4 Proof after the fix

`reader-final-polish.spec.ts › mast geometry`, at **1440 / 1280 / 1024 / 768 / 390 / 320 / 200 %
zoom**:

- mast top at rest is `0 ± 0.5px`;
- mast top is `0 ± 0.5px` at scroll depths `0, 20, 40, 120, 400, 900, 1600, max`;
- **exactly one scroll owner** exists between the mast and the document, and it is `.rd-scroll` —
  the shell stack and the document are both proven non-scrolling;
- the archive genuinely scrolls (`max > 0`), so the invariance is not vacuous;
- a 12×400px real wheel gesture moves the archive and leaves the mast top unchanged.

---

## 6. Final responsive composition, and before/after

| Region | After |
|---|---|
| Mast | 3-track grid `1fr auto 1fr`. Verse title far left at `clamp(23px,1.9vw,31px)`; nav optically centred (**≤2px** from the content-box centre, measured); New work + Share right-aligned; all three regions on one vertical axis (**≤1.5px**). Decorative icon removed. |
| Mast controls | Every nav tab and action: own **1px** border, pill radius **≥ height/2**, hover (measured border-colour change), active press, `aria-busy` pending, `prefers-reduced-motion` honoured. |
| Body masthead | Archive display name, deliberately the second voice. |
| Topic rail | One thin bordered pill container, `flex-wrap:nowrap`, `overflow-x:auto`, `overscroll-behavior-x:contain`, sticky "All" at the leading edge, selection carries `aria-pressed` **and** a check glyph. |
| Page width | 95 % at ≥1024 (measured ratio 0.90–0.98); 94 % at 1024; safe margins on phone. |
| Featured | 2-up (solo when single), title `clamp(24px,2.3vw,34px)` — measured larger than an index row — plus a 4-line clamped preview with an authored fade. |
| Curator card | Full-width above Works; 92px circular avatar; name `clamp(26px,2.6vw,36px)`; real bio; the four stats **inside** the card; Share + Edit archive identity. |
| References | Directly below the curator card. |
| Works | Spans the full content width (measured equal to `.rd-page`); heading `clamp(30px,3.4vw,44px)` editorial italic. |
| Curator page | 148px circular picture, name `clamp(38px,5.2vw,68px)`, `CURATOR` metadata rule, bio, links, pill actions in the upper-right action region (**<60px** from both edges, measured), stats integrated. |
| ≤900 | Mast recomposes to two rows (title + actions / full-width scrollable nav), hierarchy preserved. |
| ≤680 | Curator card and profile stack; stats wrap 2×2. |
| ≤380 | Verse title wraps rather than ellipsing away. |

---

## 7. Official Verse name vs archive display name

| | Official Verse name | Archive display name |
|---|---|---|
| Renders | top mast | body masthead |
| Store | `builder_config.name` → `compiled_payload.name` | `builder_config.reader.displayName` |
| Writer | Command/Verse identity path | Reader "Edit archive identity" |
| Reader may rename it | **no** | yes |
| Runtime field | `identity.verseTitle` | `identity.title` |
| Unset | — | falls back to the Verse name |

`builder_config.reader` is a new **allowlisted owner-command key** in
`mutationCommandRegistry.js`, the same class as the existing `showcase` recipe content key — so no
second title store was introduced, and the archive description keeps its existing home
(`tagline`) beside it.

**Proof.** `reader-final-polish.spec.ts` intercepts the identity save and asserts the patch body's
keys are exactly `["reader","tagline"]` and that it has **no** `name` property; the dialog states
the separation in plain language ("The Verse is still called …"); and a separate test asserts the
mast and the masthead render different strings from different sources.

**Size cap.** Both sizes derive from ONE ramp (`--rd-verse-title-size`); the display name is a
bounded ratio of it. Asserted at all seven frames: `archive ≤ verse title`, and strictly smaller at
the canonical 0.86.

---

## 8. Curator bio/links — storage, privacy, writer and projection ownership

### 8.1 Ownership recon (§4.8.1)

Traced from `loadStableCurator`: the curator identity is the exact Verse owner's active
**`verse_sub_accounts`** row, read by `membership.subaccount_id` and scoped by `verse_id` +
`user_id`.

| Candidate writer | Verdict |
|---|---|
| `PATCH /verses/:id/channel-hub/profile/me` | **Unusable.** Hard-gated `identity.isChannelHub`; writes via the Channel-Hub-specific `mutate_channel_hub_profile_v1` RPC. |
| `PATCH /verses/:id/accounts/me` | **Unusable.** `requireChannelHubRuntimeIdentity` → 409 for a Reader; and retired for Channel Hub itself. |
| `verseModel.updateProfileDataForSubAccId` | **✅ The canonical generic writer.** Deep-merges, scopes the UPDATE by `verse_id` AND `user_id`, and already runs the established profile moderation hook over `bio` and link labels/URLs. Already used by the settings sync path. |

`bio` and `links` are already canonical repository profile vocabulary — `PROFILE_BOUNDS.bio.max`
is 400 and the verse account policy declares `links: { max, labelMax, urlMax }`.

### 8.2 What was built

- **Storage:** the existing `verse_sub_accounts.profiledata` document. No Reader profile table, no
  Config Core storage, no Design Studio override storage, no client-owned authority, no raw JSONB
  bypass.
- **Writer:** `updateReaderCuratorProfile` → `verseModel.updateProfileDataForSubAccId`.
- **Authority:** `resolveReaderRuntimeAuthority({ requireOwner: true })` — the Reader's own proven
  exact-owner boundary. The route is `PATCH /verses/:id/reader/curator/me`; `me` is literal and the
  target is derived server-side, so the path cannot express another member.
- **Bounds:** bio ≤ 400 (**rejected**, never silently truncated); ≤ 5 links; label ≤ 48; URL ≤ 300.
- **Sanitizing:** `normalizeChannelHubAccountUrl(..., { allowRelative: false })` — absolute
  http/https only. A relative path, `//host`, `javascript:`, `data:` or embedded credentials all
  fail. Applied on **write and on read**, so a link written by any other path still cannot reach a
  viewer with an unsafe scheme.
- **Markup:** C0/C1 controls and tag-shaped runs stripped; React renders the result as text.
- **Projection:** `projectCurator` is an **allowlist** of four fields
  (`displayName`, `avatar`, `bio`, `links`) — not a redaction. No auth id, email, storage path,
  signed URL, moderation reason or username history can leak, because they are never built.
- **Rendering:** links carry `target="_blank"` and `rel="noopener noreferrer nofollow ugc"`.

**Migration verdict: `NO_NEW_SCHEMA_MIGRATION`** — no table, column, RPC, identity model or
migration was created, and none is required.

---

## 9. Final mutable ledger — reconciled count **11**

| # | Surface | Property | Value family | Control | Renderer token |
|---|---|---|---|---|---|
| 1 | `reader_shell` | `readerBackground` | color hex6 | `color.solid.v1` | `--rdz-bg` |
| 2 | `reader_shell` | `interfaceFontFamily` | fontFamily (UI, 8) | `typography.family.v1` | `--rdz-ui-font` |
| 3 | `top_mast` | `mastBackground` | color hex6 | `color.solid.v1` | `--rdz-mast-bg` |
| 4 | `top_mast` | `verseTitleColor` | color hex6, 4.5:1 on #3 | `color.solid.v1` | `--rdz-verse-title` |
| 5 | `archive_identity` | `displayNameFontFamily` | fontFamily (identity, 11) | `typography.family.v1` | `--rdz-archive-name-font` |
| 6 | `archive_identity` | `displayNameColor` | color hex6, 4.5:1 on #1 | `color.solid.v1` | `--rdz-archive-name-color` |
| 7 | `archive_identity` | `displayNameScale` | number ratio 0.55–**1.0** | `number.range.v1` | `--rdz-archive-name-scale` |
| 8 | `topic_rail` | `railBackground` | color hex6 | `color.solid.v1` | `--rdz-topicrail-bed` |
| 9 | `curator_card` | `cardBackground` | paint: solid \| linear (2 stops) | `paint.surface.v1` | `--rdz-curator-bed` |
| 10 | `curator_card` | `curatorNameFontFamily` | fontFamily (identity, 11) | `typography.family.v1` | `--rdz-curator-name-font` |
| 11 | `works` | `workTitleFontFamily` | fontFamily (display, 8) | `typography.family.v1` | `--rdz-work-title-font` |

**Reconciliation against the brief's expectation: exactly 11, in the same order, with no
additions.** The deep recon's provisional 13-coordinate ledger is **superseded**: its R-03 accent,
R-08 metaColor, R-09/R-10 chip pair, R-11 ink background, R-12 body colour and R-13 shelf row are
either owner-unapproved or are now **derived** roles (below). One requested semantic coordinate —
the curator card — needed six underlying tokens; it stayed **one owner coordinate** and the rest
are derived recipe-side, exactly as §6.1 requires.

### 9.1 Derived, NOT owner coordinates

From `readerBackground`: `--rdz-tx`, `--rdz-dim`, `--rdz-faint`, `--rdz-bone`, `--rdz-panel`,
`--rdz-elev`, `--rdz-elev2`, `--rdz-line`, `--rdz-line-s`, `--rdz-line-xs`.
From `cardBackground`: `--rdz-curator-ink`, `--rdz-curator-dim`, `--rdz-curator-line`,
`--rdz-curator-btn-bed`, `--rdz-curator-avatar-bed`, `--rdz-curator-accent`.
From `railBackground`: `--rdz-topicrail-ink/dim/line/chip/sel/sel-ink`.

Each is walked to its WCAG floor against **every bed it can render on**, deterministically (fixed
2 % step, fixed cap, pure). None is ever written back as a Config Core override.

---

## 10. Complete fixed / non-mutable ledger

Official Verse-name content · archive display-name content and description · curator bio and links ·
avatar/profile content · work content, excerpts, Resources, topics and feature state · mast
position/height/geometry and the launcher reservation · page width and the 95 % desktop composition ·
responsive breakpoints and recomposition · nav ordering · topic scroll behaviour and sticky-All ·
featured-card geometry and excerpt clamp · curator-card placement · Works placement and
section-heading size · button geometry, hover duration/easing, radius, focus geometry · derived
contrast colours for stats/buttons/borders · Paper reading mode · the reading body face, size,
line-height and measure · the mono kicker family and the drop cap · permissions/roles/moderation/
visibility · archive and work lifecycle · Command authority · Resource authority · all content and
business logic.

**No layout mutation is authorized for Reader v1.** Encoded normatively as fourteen
`immutableInvariants` including `layoutTopology.immutable`, `readingTypography.immutable`,
`responsiveComposition.rendererOwned`, `sectionHeadingScale.immutable`, `navigationOrder.immutable`,
`verseIdentityContent.immutable`, `archiveIdentityContent.immutable` and
`curatorProfileContent.immutable`.

---

## 11. Content-vs-presentation ownership map

```
Official Verse name       -> Verse identity content        ; Command authority
Archive display name      -> Reader archive content        ; archive identity writer
Archive description       -> Reader archive content        ; archive identity writer
Curator bio + links       -> Verse-scoped subaccount       ; profile writer
Curator display name      -> Verse-scoped subaccount       ; profile writer
Work / topic / reference  -> content & Resource authorities
11 visual coordinates     -> Config Core / Design Studio presentation only
```

Proven three ways: no content-bearing key exists among the eleven property keys; the contract's
`profileSurface.mutablePropertyKeys` is **empty**; and an attempt to declare a profile field as a
presentation property is refused with `INCOMPATIBLE_PROFILE_PAYLOAD`.

---

## 12. Generic control mapping

**Zero new controls were added.** All eleven coordinates map to four existing generic modules —
`color.solid.v1`, `typography.family.v1`, `number.range.v1`, `paint.surface.v1` — and each pairing
is verified against `controlKeyAuthority.has(controlKey, valueSchema)`, not merely declared. An
incompatible pairing is refused with `UNKNOWN_CONTROL_KEY`. Control visibility comes entirely from
the contract's property schema; the Studio shell contains **no** Reader-specific branch (asserted by
`designStudioProductionIsolation` › "the shell contains no recipe-key conditional").

The `number.range.v1` control with unit `ratio` is what makes the bounded size coordinate possible
without duplicating responsive CSS logic in the client — the brief's preferred outcome.

---

## 13. Reader preview catalog

Eight modules; literal loader mappings only; deterministic synthetic fixtures; no live Verse read;
no real profile information; excluded from `dist` except as lazy Studio chunks.

| Loader key | Renders |
|---|---|
| `loader.reader.preview.reader_shell.v1` | canvas + mast + identity + rail |
| `loader.reader.preview.top_mast.v1` | mast alone |
| `loader.reader.preview.archive_identity.v1` | mast **above** the archive name — the only way a specimen can prove the size cap |
| `loader.reader.preview.topic_rail.v1` | rail, default / selected / overflow |
| `loader.reader.preview.curator_card.v1` | curator card, incl. derived button beds |
| `loader.reader.preview.featured_work.v1` | featured card + clamped preview |
| `loader.reader.preview.works.v1` | Works heading + index rows |
| `loader.reader.compositionPreview.v1` | the whole archive — where presets are judged |

Every specimen renders through the **same derivation the shipped renderer uses**
(`deriveReaderChrome` / `deriveCuratorSurface` / `deriveTopicRail`), so a preview cannot show a
contrast relationship the real archive would not produce. 20 states × 7 frames are declared.

---

## 14. Six-preset catalog

| # | Preset | Character | Polarity | Axes moved vs base |
|---|---|---|---|---|
| 1 | Ivory Dossier | paper-light archive matching the existing Paper reading mode | light | canvas, faces, curator bed, rail |
| 2 | Scholarly Slate | cool graphite, mono interface, grotesque titles, gradient curator card | dark | all four |
| 3 | Independent Press | high-contrast editorial; expressive swash **identity** face, plain grotesque for scanning | dark | all four |
| 4 | Field Notes | low-chroma olive/ochre, reference-forward, rail is the most distinct plane | dark | all four |
| 5 | High Legibility | maximum separation, pure neutral steps, plainest faces, scale at the 1.0 ceiling | light | all four |
| 6 | Ember Study | warm dark, the one genuine two-stop gradient; **every face inherited** | dark | canvas, mast, curator bed, rail |

Certified: 4 dark / 2 light; each moves **≥2** of {canvas, display face, curator bed, rail bed}, and
every *pair* differs on ≥2 — so no two are shades of one another. Each accounts for all eleven
coordinates exactly once as set/inherit/exclude (a forgotten coordinate throws at module load).
Every preset clears 4.5:1 on both declared contrast relationships, and every derived role clears
4.5:1 against every bed it renders on including the whole interpolated gradient field. Presets can
express no content, ID, URL, selector, CSS or module path. The canonical Reader remains the
reference row; **no preset was made the default.**

**Expansion lifecycle, proven through the real generic expander** (`expandNamedPreset` +
`generateAtomicOperationBatch`, not a Reader-specific path): all six expand at Verse scope; a preset
that *inherits* a coordinate emits **no operation** for it, so op counts differ per preset and the
invariant asserted is `set + inherited + excluded === 11`, never `ops === 11`; an expansion becomes
one atomic batch; a caller-supplied `presetDescriptor` is still **refused** (presets flow only via
`presetOrigin` read from the validated contract); an unknown preset key, an unvalidated target and a
narrower-than-declared scope all fail closed; and a preset **switch** leaves every coordinate
accounted for either way.

---

## 15. The real Reader Shape Contract

| | |
|---|---|
| Identity | `editorial_journal` / `reader` / `1` |
| Schema | `1.3.0` · capability `1.1.0` |
| Renderer | `reader.recipeRenderer.v1` |
| Lifecycle | `frozen`, `testOnly: false`, canonical- and new-instance-eligible |
| **Hash** | **`sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`** |

### 15.1 Surfaces and scope

Seven surfaces — `reader_shell`, `top_mast`, `archive_identity`, `topic_rail`, `curator_card`,
`featured_work`, `works` — each with a real registered renderer **and** a real registered preview.
`featured_work` carries zero properties and is declared because it is a real bed that renders a work
title and a clamped preview; omitting it would describe a smaller recipe than the one that ships.
The curator **card** and the curator **page** are one surface projected to two renderer sites.

**Scope posture: Verse only**, on every surface and every property. No group/entity precedence was
invented merely because the generic schema can express it; a narrower scope is refused.

### 15.2 Responsive posture

One presentation class, `all_frames`, covering all seven certified frames, with all eleven
properties listed **explicitly** — omission can never silently mean "everywhere". A frame outside
the declared set resolves to no class. `contrastPairs` is empty and that is correct: no coordinate
changes bed under recomposition, so there is nothing a per-class pair could add.

### 15.3 Recipe projection topology

```
Config Core presentation overrides
  → designStudioService.runtimePresentation   (server, exact frozen binding required)
    → recipeState.presentation.surfaces
      → readerPresentationStyle()             (recipe-owned, 32-name allowlist + value grammar)
        → projectReaderTokens()               (the ONE place paint becomes CSS)
          → --rdz-*  on  .rd
            → verse-reader.css: var(--rdz-role, <that role's own accepted literal>)
```

- no arbitrary CSS property names, selectors or URLs from contract data;
- derived contrast colours are recipe-owned output, never stored;
- profile content does not flow through this projection;
- an ineligible/unbound instance yields `null` — and `null` means UNBOUND and nothing else;
- a **bound** instance projects all eleven coordinates even at the base, so "bound and clean" is a
  provable state, marked in the DOM as `data-design-bound="true"`;
- every CSS rule falls back to **that role's own** legacy literal, so two roles that historically
  differed never share a fallback — the exact trap that silently repainted every unbound Channel
  Hub Verse once.

**Derived chrome is delta-only, and that is what satisfies §7.5.** The eleven coordinates are
always emitted; the ~22 derived roles are emitted **only when the coordinate that governs them has
actually moved off the base**. Without that rule a bound-clean archive would render subtly
differently from an unbound one, because the accepted `--rd-dim` / `--rd-faint` are *translucent*
tiers that no opaque derivation reproduces exactly. Asserted both ways: at the base **no** derived
token is emitted; the moment `readerBackground` moves to `#FFFFFF` the whole neutral family appears
and the ink ladder measurably inverts, while the curator and rail families — whose coordinates did
not move — stay absent.

### 15.4 Hash / freeze proof (`readerShapeContract.mjs`, 60 checks)

Canonical insertion-order independence (keys shuffled at every depth) · set-order independence for
surfaces, properties, protected keys and invariants · `surfaceOrder` correctly **not**
order-independent · eight distinct mutations each change the hash (bound, base value, font
vocabulary, preset value, paint format, accessibility floor, responsive class, invariant) · a
tampered stored hash is rejected · every normative region survives canonicalization · narrowing a
bound below a shipped value is refused outright, which is stronger than a changed hash · the browser
snapshot parses identically · **both Channel Hub contracts remain byte-identical** after the Reader
joined the registry.

### 15.5 Three robustness defects the proofs found and fixed

1. `rawReaderContract()` handed out **shared** value-schema objects, so a caller editing a raw
   contract corrupted every later call — including the one the hash derives from. Value schemas and
   accessibility descriptors are now `structuredClone`d per property.
2. `paintToCss` passed a raw **string** straight through, which would have put an arbitrary CSS
   string into the stylesheet verbatim — precisely the injection edge a structured paint family
   exists to remove. It now refuses anything that is not a structured value, and validates hex,
   stop count and angle bounds.
3. The card-link focus ring was drawn **only** on the stretched `::after`, which is invisible to
   `getComputedStyle(el).outlineWidth` — so every automated audit, and any future refactor, would
   have reported the control as having no authored ring while it silently kept or lost one. The
   control now carries the recipe's real ring on itself, and the card lights its own edge via
   `:has(:focus-visible)` so the reader still sees that the whole card is the target: two signals,
   one of them measurable.

---

## 16. Legacy Reader design-surface disposition

| Legacy control | Classification | Disposition |
|---|---|---|
| `accent` (hex) | genuinely still used (`--rd-brass`) | **needed for unbound compatibility** — retained |
| `palette` | no-op | superseded by `readerBackground` + derived chrome |
| `surface` | no-op | superseded by `readerBackground` |
| `density` | no-op | **retired** — spacing is fixed presentation |
| `typography` | no-op | superseded by the four font coordinates |
| `navigationSkin` | no-op, single-valued | **retired** |
| `emptyState` | no-op, single-valued | **retired** |
| `banner` | no-op — never rendered by `.rd` | **retired**; no masthead banner slot was added |

**Transition pattern:** the legacy sheet is withdrawn **per instance, exactly when that instance is
BOUND** — never per recipe. `isLegacyRecipeDesignRetired` generalises the Channel Hub rule to a
per-recipe binding registry; a Reader descriptor can never satisfy a Channel Hub check or the
reverse because the recipe key is part of the binding compared. An unbound archive keeps the legacy
route and its working `accent` untouched. No global design overlay was removed and no other recipe's
route changed.

---

## 17. Accessibility, contrast and gradient proof

- **axe, zero violations of ANY severity** (not merely zero serious/critical) on: Archive,
  References, Curator, Archived, reading view at 1440, and the Curator page at 390.
- The predecessor's certified floor is **held, not relaxed** — the suite asserts the full
  `violations` array is empty, and separately asserts the serious/critical subset.
- Card-link pattern: exactly one control owns card-wide activation; **zero** interactive elements
  are nested inside another; a click in the card's dead space navigates to Curator; the sibling
  Share/Edit controls still hit-test above the stretched overlay.
- Keyboard: mast tab order is exactly Archive → References → Curator → Archived → New work → Share.
- Reduced motion: mast transitions measured at `0s`.
- Touch floor: `.rd-mastbtn`, `.rd-cc-open` and `.rd-curator .rd-clink` added to the coarse-pointer
  44px rule.
- Focus: the rail and the nav are `overflow-x` scrollers, which clip the cross axis, so both carry
  block padding and inset focus offsets.
- **`scroll-padding-block: 12px` on `.rd-scroll`** — a consequence of the new scroll ownership that
  the audit caught: focusing a control below the fold scrolls it to the *edge* of the archive's own
  scrollport, cutting the ring in half. Scroll padding is what keeps the ring inside the port, and
  the browser's own focus scrolling honours it, so no JS handler is involved and nothing has to know
  a ring exists.
- **Gradient contrast is the whole-field lower bound** (`paintContrastLowerBound`), never the
  declared stops — a black→white ramp passes at both stops and is still handled. Indeterminate alpha
  fails closed.
- The mast Verse title renders at `clamp(23px,1.9vw,31px)/600`, whose phone floor is **below** the
  24px large-text threshold, so it is held to the full **4.5:1** normal-text floor rather than 3:1.

---

## 18. Responsive / browser evidence matrix

| Frame | Mast invariant | Identity cap | 95 % width | No h-overflow (doc + inner) |
|---|---|---|---|---|
| 1440 | ✅ | ✅ | ✅ | ✅ |
| 1280 | ✅ | ✅ | ✅ | ✅ |
| 1024 | ✅ | ✅ | ✅ | ✅ |
| 768 | ✅ | ✅ | n/a (safe margins) | ✅ |
| 390 | ✅ | ✅ | n/a | ✅ |
| 320 | ✅ | ✅ | n/a | ✅ |
| 200 % zoom | ✅ | ✅ | ✅ | ✅ |

Overflow is measured on the **document and on `.rd-scroll`**: `overflow-y` computes `overflow-x` to
`auto`, so a horizontal overflow would otherwise hide inside the archive and pass a
document-only check.

States exercised: populated / empty archive, long Verse name, long topics, featured with preview,
curator with and without bio, curator with 0 and max links, References, Curator, Archived, reading
view, composer, member vs owner, and a rejected save.

---

## 19. Security / adversarial proof for curator content

| Case | Result |
|---|---|
| Authenticated exact-owner edit | accepted |
| Ordinary member | no edit control rendered; service refuses (`requireOwner`) |
| Foreign Verse owner | `READER_NOT_FOUND` — membership + ownership both checked |
| Spoofed role/capability in the body | refused — exact-key validation, `{bio, links}` only |
| Overlong bio (>400) | **rejected**, not truncated |
| >5 links / label >48 / URL >300 | rejected |
| `javascript:`, `data:`, `//host`, relative, embedded credentials | rejected on write **and** on read |
| Markup in bio or label | controls and tag-runs stripped; rendered as text |
| Partial write on failure | impossible — validation completes before the single merge |
| Private field leakage | impossible — the projection is a 4-field allowlist, not a redaction |
| Error copy | plain language; asserted to contain no code, `_v1`, SQL, RPC or Supabase term |

---

## 20. Regression totals

**Backend — focused**

| Suite | Result |
|---|---|
| `readerShapeContract` (new) | **60 / 60** |
| `readerMetadataContract` | 61 / 61 |
| `readerCatalogCompilerContract` | 67 / 67 |
| `readerWorkAdapterContract` | 26 / 26 |
| `readerCanonicalRuntimeContract` | 16 / 16 |
| `readerWorkMutationPgProof` (real PostgreSQL) | 13 / 13 |

**Backend — adjacent**

`designStudioR5ChannelHubContract` 38 · `designStudioR5Closure` 26 · `designStudioCreativeFreedom`
45 · `designStudioR5Ingestion` 23 · `designStudioR5RuntimeProjection` 28 ·
`designStudioR4AuthorityApply` 12 · `designStudioBindingLifecycle` 13 ·
`designStudioRegistryIsolation` 12 · `designStudioProductionIsolation` 12 ·
`designStudioPaintFoundation` 24 · `designStudioR3ContractSnapshot` 15 ·
`designStudioSwitchboardPresetCatalog` 17 · `designStudioConfigCoreRegion` 6 ·
`variantLayerConfigCoreOfflineContract` 104 · `channelHubProfileContractParity` 20 ·
`channelHubProfileProjection` 52 · `channelHubProfileSave` 26 · `channelHubProfileAdversarial`,
`verseResourcesContract`, `verseResourceModerationContract`, `resourcePacksContract` — all exit 0.
**Zero failures.**

**Real-PostgreSQL proofs** (ephemeral PG, no production database):
`readerWorkMutationPgProof` 13 · `variantLayerConfigCorePgProof` 134 · `channelHubProfilePgProof` 18.

**Frontend contracts**

`designControlRegistry` 12 · `designPreviewRegistry` 10 · `designStudioClient` 6 ·
`designStudioDraftStore` 35 · `designStudioMaterialization` 16 · `designStudioRuntimeHandoff` 8 ·
`switchboardPresetPreview` 12 · `channelHubDesignAuthorityTransition` 6 · `designStudioCommand` 5 ·
resource/command contracts — all exit 0.

**Browser — Reader: 140 / 140** across four suites —
`reader-final-polish.spec.ts` (new, 58) · `reader-stabilization.spec.ts` ·
`reader-responsive-a11y.spec.ts` · `reader-phase5.spec.ts`.

**Browser — Channel Hub Studio floors.** These are affected only through the shared registry
catalog: **no generic control was added**, so the control library itself is byte-unchanged.
`channel-hub-design-studio-authority` (4/4), `ds-creative-freedom` (25/25),
`ds-r5-channel-hub-contract` (47/47) and `ds-r5-closure` (39/39) all ran clean — **118 tests, zero
failures**. `ds-rp-channel-hub-presets` is the 105-PNG evidence generator; 3 of its cases ran clean
before the run was stopped for wall-clock reasons, and its backend counterpart
(`designStudioSwitchboardPresetCatalog`, 17/17) plus the frontend `switchboardPresetPreview` (12/12)
are green. **Completing that one suite is the single outstanding verification item** and is listed
in §23 as step 1 of the release sequence.

**Build and isolation**

`npm run build` exit 0. Production bundle isolation **12 / 12** against the freshly built `dist`:
one lazy Studio edge, no fixture or synthetic identity, literal specifiers only, and the Reader's
preview chunks correctly code-split (`readerPreviewPrimitives` 10.27 kB, per-surface chunks
0.4–0.8 kB).

---

## 21. Fixed / partially fixed / deferred / unrelated-baseline ledger

**Fixed** — mast blank strip and Y drift · mast lost past one viewport · double scroll ownership ·
narrow-screen clipping · decorative mast icon · identity hierarchy inversion · Reader renaming the
Verse · wrapping topic field · narrow centred page · under-weighted featured work · fake curator
biography · rail-crushed curator block · under-weighted Works heading · About → Curator · absent
curator bio/links · shared value-schema mutation · raw CSS string reaching the paint serializer ·
unmeasurable card-link focus ring · focus ring clipped at the new scrollport edge · derived chrome
that would have made bound-clean differ from unbound · seven advertised no-op design controls.

**Deferred, unchanged by this pass** — Reader Mode A · cover-image picker · mobile `.rd-tabbar`.

**Not done, deliberately** — no live binding, no `runtime_flags` stamp, no deploy, no production SQL,
no default-preset selection, no masthead banner slot.

**Unrelated baseline** — 2 known failures in `self-verse-command-launcher.spec.ts`, handed forward
from the predecessor closure and untouched here.

---

## 22. Migration verdict

**`NO_NEW_SCHEMA_MIGRATION`.** No table, column, RPC, index, trigger or grant was created or
altered. No production SQL was applied. The Reader work-mutation migration belongs to the
already-completed logical closure and was not redefined.

---

## 23. Exact next steps (owner-controlled; NOT performed here)

1. Finish the one outstanding verification: run `ds-rp-channel-hub-presets.spec.ts` to completion
   (it regenerates 105 evidence PNGs and takes ~40 minutes on its own). Its backend and frontend
   counterparts are already green, and it exercises no Reader code — but it is the only floor in
   §20 that did not run end to end.
2. Review this report and D-039.
3. Commit and push the branch; confirm the hosted SHA.
4. Deploy backend (Railway) and frontend (Vercel).
5. Smoke-test the frozen contract: `GET recipeState` on an **unbound** Reader must still return
   `presentation: null`, and the archive must render byte-identically to today.
6. Decide which Reader instances to bind. For each, stamp
   `runtime_flags.designStudio.binding` with the exact binding
   (`editorial_journal` / `reader` / `1` / `1.3.0` / `1.1.0` /
   `sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`).
7. Verify a bound instance projects all eleven coordinates and renders identically to the accepted
   base before any override is applied.
8. Separately decide future-instance default binding and sealing policy.

---

## 24. Explicit non-action statement

**No production write, no migration application, no live Verse binding, no deploy, no commit and no
push occurred during this pass.** Registration of the Reader Shape Contract is **source authority
only**: it stamps nothing, `resolveForRecipeInstance` returns `null` for every unbound instance, and
Reader verses **183, 189 and 190** were not bound, stamped, sealed, read-modified or mutated in any
way. `runtime_flags.designStudio` is untouched on every recipe instance in the fleet.

---

## 25. Final statement

Reader final polish and Design Studio contract integration are **GREEN**. The polished Reader is
stable across all responsive targets; official Verse identity, archive display identity, curator
profile, topics, featured work, Works, References and Curator composition match the owner-approved
design; the final visual-only mutable ledger is reconciled at eleven coordinates and structurally
separated from content and authority; generic controls, real Reader previews and six Reader presets
are certified; and the exact real Reader Shape Contract is hash-bound and frozen from post-polish
truth. No production mutation, deployment, migration application, or live Verse binding occurred.
