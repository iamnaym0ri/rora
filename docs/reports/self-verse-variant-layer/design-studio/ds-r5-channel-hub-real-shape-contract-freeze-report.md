# Variant Layer — Design Studio DS-R5 — Real Channel Hub Shape Contract, Ingestion and Freeze

*Execution key:* `variant_layer_channel_hub_ds_r5_real_shape_contract_ingestion_freeze`
*Date:* 2026-08-01 · *Branch:* `main` · *Baseline HEAD:* `ec6dadd9ef8b8ced2d880b692550cc1124613305`
*Closure amendment:* 2026-08-01 —
`variant_layer_channel_hub_ds_r5_in_place_contract_closure`. This is the ONE authoritative DS-R5
report; §24 records the closure in full, and the sections above it were corrected in place where the
closure changed the truth.

---

## 1. Executive verdict

**GREEN.**

The final owner-approved **14-property** Channel Hub presentation ledger, a real responsive-aware
Shape Contract on schema **1.3.0**, ten real recipe presets, the profile surface/payload authority,
production preview/renderer/runtime registry boundaries, exact Design Studio ingestion, and a
frozen deterministic contract hash are implemented and certified.

Current real Channel Hub instances remain **unbound and inactive**; the profile mutation migration
remains **unapplied** outside disposable proof; **no deployment, production mutation, commit, or
push occurred**.

Frozen contract hash:
`sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`

The provisional digest `sha256:1c9854ec…dd623` is **superseded**. It was never committed, deployed,
or stamped on any recipe instance, so nothing external depended on it; the closure resealed the
contract when the profile payload compatibility descriptor was completed (§24.3).

Four distinct states, deliberately kept apart:

| state | status |
|---|---|
| contract frozen and source-registered | **yes** |
| test-owned exact binding certified end to end | **yes** |
| real current instances bound or activated | **no** |
| profile mutation migration applied | **no** (authored + disposable-PostgreSQL-proven only) |

---

## 2. Baseline and dirty-worktree ownership

Branch `main`, HEAD `ec6dadd9…`, worktree intentionally dirty (242 entries at start, 250 at end).
All 16 pre-existing `designStudio*` suites were **GREEN before any edit** (three of them require
`node --env-file=backend-logic/.env`).

Dirty paths were classified before editing:

| owner | paths | DS-R5 action |
|---|---|---|
| Channel Hub R8 (context island / inline node stream) | `switchboard/*.css`, `Switchboard*.jsx`, `runtime/context/**`, deleted `runtime/dock/**` | edited only `switchboard.tokens.css`, `.mast.css`, `.wall.css`, `.stage.css`, `.states.css`, `SwitchboardShell.jsx`, `SwitchboardRuntime.jsx`, in bounded hunks |
| Channel Hub Profile Overlay V1 | `channelHub/profile/**`, `channel-hub/profile/**`, the profile SQL | **read only** |
| DS-R1…DS-R4 | `shared/designStudio/**`, `verseArch/{shapeContracts,designStudio}/**`, `src/designStudio/**` | extended additively |
| owner briefs / parking | `docs/parking*.md`, `docs/parkingLot.md` | **untouched** |

No `reset`, `clean`, `stash`, broad `checkout`/`revert`, `rebase`, `amend`, or broad stage was run.
No predecessor report was rewritten. One pre-existing whitespace nit is reported rather than fixed,
because the file is owner-owned: `docs/parking2.md:796: new blank line at EOF` (`git diff --check`).

---

## 3. Sources read

`AGENTS.md`; the DS-R5 owner brief (`docs/parking3.md`); the DS-R0/R1/R2/RP/R3/R4 reports; the
Channel Hub pre-DS-R5 preflight closure, parallel integration gate, responsive parity closure and
profile logical/Resource closure reports; every module under `shared/designStudio/**`,
`backend-logic/verseArch/{shapeContracts,designStudio,configCore}/**`,
`backend-logic/verseArch/channelHub/profile/**`, `rora-frontend/src/designStudio/**`, and
`rora-frontend/src/blocks/features/channel-hub/**`; the eight Switchboard stylesheets; `Verse.jsx`;
`presentationSelection.js`; the recipe-instance identity helpers; and the frontend font registry in
`rora-frontend/index.html`.

---

## 4. Pass 1 — recon and integration map

Repository identity was taken from source, never from prose:

| field | value | source |
|---|---|---|
| archetype | `chat_community` | `verseArch/shared/verseInstanceRef.js`, `controlPlane/controlTaxonomy.js` |
| recipe | `channel_hub` | `channelHub/presentationSelection.js` |
| recipe version | `1` | `summarizeRecipeInstanceForPublic` |
| canonical presentation | `channel_hub_switchboard_v2` | `presentationSelection.js` |
| profile payload | `channel_hub.member_profile` v1 | `channelHub/profile/profileContract.js` |

Responsive authority: `switchboard.responsive.css` already owns a reviewed boundary at
**1279.98px** on the shell's own inline size (`@container sbw`), introduced so "BOTH canonical
desktop captures (1440 and 1280) remain byte-identical". That is the repository's real wide/compact
split and maps the owner's frames exactly — `desktop_1440`/`desktop_1280` wide;
`tablet_1024`/`tablet_768`/`phone_390`/`phone_320`/`zoom_200` compact (200% zoom halves the
effective CSS px width, so a zoomed desktop lands in `compact` by the same rule). No user-agent
test, no arbitrary new gap.

---

## 5. Schema verdict and prior-hash parity

**ADDITIVE_SUCCESSOR_REQUIRED → `1.3.0`.**

Schema 1.2.0 can declare that a property is mutable but has no normative place to say *where* it
applies. Preview definitions carry `supportedFrames`, which is preview compatibility, not property
applicability. Successor `1.3.0` adds exactly one optional region,
`presentation.responsiveApplicability`:

* `authorityKey` — the recipe-owned runtime class rule identity
* `classes[]` — `{ classKey, frames[] }`; a frame belongs to exactly one class
* `properties[]` — every declared property exactly once, with a non-empty `classKeys`
* `contrastPairs[]` — class-specific pairs a single `accessibility.contrastAgainst` cannot express

Validation is exact and fail-closed: unknown class/frame/surface/property, a frame in two classes,
incomplete accounting, a non-colour foreground, a cross-surface pair outside the sanctioned
allowlist, or a pair whose ends are not both live in its own class all reject. Every field is
normative and participates in the hash (the hash input is the whole canonicalized contract).

`1.0.0`, `1.1.0` and `1.2.0` may **not** carry the region, so prior canonical bytes are unchanged.
Proven directly:

| contract | hash after 1.3.0 | verdict |
|---|---|---|
| DS-RP synthetic switchboard (1.1.0) | `sha256:da1dbaa0…4275ec` | unchanged |
| DS-R4 display-order successor (1.2.0) | `sha256:0df085ae…8eb33a` | unchanged |

---

## 6. The final 14-property ledger

Full detail, including base values and the preset value matrix, is in the recipe design ledger:
`docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md`.

| # | shipped key | control | bounds | applies | base |
|---|---|---|---|---|---|
| W-01 | `verse_shell.hubBackground` | `paint.surface.v1` | solid / 2-stop linear / 2-stop radial | wide | `#0C0C0D` |
| W-02 | `floor.floorBackground` | `paint.surface.v1` | as above | wide | `#0E0E0F` |
| W-03 | `stage.stageBackground` | `paint.surface.v1` | as above | wide | `#101011` |
| W-04 | `channel_node.cardBackground` | `paint.surface.v1` | as above | wide | `#0E0E0F` |
| W-05 | `channel_node.cardTitleFontFamily` | `typography.family.v1` | 9 display faces | wide | `spaceGrotesk` |
| W-06 | `channel_node.cardTitleSize` | `length.range.v1` | 13–17px step 0.5 | wide | `15` |
| W-07 | `channel_node.cardTitleColor` | `color.solid.v1` | `#RRGGBB` ≥4.5:1 on W-04 | wide | `#EAEDF3` |
| A-01 | `verse_shell.interfaceFontFamily` | `typography.family.v1` | 6 UI faces | all | `ibmPlexSans` |
| A-02 | `stage.channelTitleFontFamily` | `typography.family.v1` | 9 display faces | all | `spaceGrotesk` |
| A-03 | `stage.channelTitleColor` | `color.solid.v1` | ≥4.5:1 on W-03 and on C-01 | all | `#EAEDF3` |
| A-04 | `context_pane.islandBackground` | `color.solid.v1` | `#RRGGBB`, no gradient | all | `#151516` |
| A-05 | `domain_mast.verseTitleFontFamily` | `typography.family.v1` | 9 display faces | all | `cormorantGaramond` |
| A-06 | `domain_mast.verseTitleColor` | `color.solid.v1` | ≥4.5:1 on W-01 and on C-01 | all | `#EAEDF3` |
| C-01 | `verse_shell.compactBackground` | `color.solid.v1` | `#RRGGBB`, no gradient | compact | `#0C0C0D` |

All fourteen are **Verse scope only**. Font sets are split by semantic role and contain only
families the frontend entry document already loads; no script/handwriting face is offered, and
nothing is downloaded, imported or self-hosted.

W-06's range is derived from the real 332px Floor column, the 11px card inset, the ellipsing
single-line name and the three-row inline stream: at 17px the card grows ~3px, and nothing clips,
collides with the unread marker or the policy chip, or reconstructs the deterministic card height.

### Fixed / excluded ledger

Layout, region order, breakpoint recomposition, Floor/ribbon/phone navigation, context
docking/overlay/sheet behaviour, radii, borders, hairline widths, shadows, spacing, density, message
measure, avatar size, composer geometry, focus-ring construction, motion, message-body font,
message content/attachments/authorship/timestamps/visibility/unread logic, permissions, roles,
membership, moderation, posting policy, profile content/media/music/name/bio/avatar/banner, and any
arbitrary CSS, custom or remote font, URL, image, filter, animation, selector or code. The legacy
design overlay's palette/layout/density/rail/navigation controls were **not** carried forward.

---

## 7. Real surface, renderer, payload and preview topology

Eight declared surfaces — `verse_shell`, `domain_mast`, `floor`, `channel_node`, `stage`, `composer`
(zero mutable properties; a real fixed-text and contrast consumer), `context_pane`,
`profile_overlay` (zero mutable properties) — plus a whole-composition preview.

Keys: `channelHub.renderer.<surface>.v1`, `channelHub.preview.<surface>.v1`,
`channelHub.recipeRenderer.v1`, `channelHub.compositionPreview.v1`,
`channel_hub.member_profile@1.0.0`, fixture `fixture.channelHub.composition.v1`.

These are the **first non-`testOnly` preview/renderer/payload entries** in the catalog. They are
still fixture-only, `syntheticIdentitiesOnly`, and transport-free (`network`/`storage`/`timers`/
`randomness`/`clock` forbidden, `mutationAuthority: none`). Contract data supplies keys only; the
loader map holds literal specifiers; construction imports nothing and one selected preview pulls one
chunk.

---

## 8. Runtime tokenization and hardcoded-literal closure

A complete literal recon was run for the 14 approved roles. Only the bounded literals that would
otherwise block an approved value were tokenized:

| edit | file | reason |
|---|---|---|
| `--sbw-font-ui` added, defaulting to `var(--sbw-font-body)`; shell root retargeted | `switchboard.tokens.css` | A-01 needs an interface face that is not the message face |
| six interface roles retargeted `--sbw-font-body` → `--sbw-font-ui` | `.mast.css`, `.wall.css`, `.stage.css`, `.states.css` | node body/topic, ribbon controls, invite, context toggles, composer field |
| `.sbw-msg-text` pinned to `var(--sbw-font-body)` | `switchboard.stage.css` | makes `messageBodyTypography.immutable` structural, not incidental |
| new `switchboard.design.css`, imported last by the shell | `switchboard/` | the one applicability + projection consumer |
| `designStyle` prop → root `style` | `SwitchboardShell.jsx` | a bounded `{"--chdz-*": value}` map; the shell reads and branches on nothing in it |

`switchboard.design.css` is the **single** responsive authority: exactly two container queries
(`min-width: 1280px`, `max-width: 1279.98px`), no `innerWidth`/`matchMedia`/user-agent test
anywhere, and it never restyles `.sbw`/`.sbw-shell` (an element is never its own query container —
the outer bed is painted by the mast, the body and the skeleton, which cover the shell completely).
Every declaration falls back to the accepted literal.

**Unbound reproduces the polished UI exactly; bound realizes the contract base.**
*(Corrected by the closure — see §24.1. The original text claimed a delta-only projection in which a
bound-clean Verse also emitted an empty token map. That could not realize the base values the owner
ledger normalizes, and it made "bound and clean" indistinguishable from "unbound".)*

An **unbound** Verse never reaches the projection at all: `channelHubPresentationStyle` returns
`null`, no `data-design-bound` marker and no token map reach the Switchboard, and every declaration
in `switchboard.design.css` falls back to that role's own accepted literal. A **bound** Verse
projects **all fourteen coordinates**, at the frozen contract base as well as under an override.
Only the derived neutral chrome stays delta-only, because it is recipe-fixed vocabulary rather than
an owner coordinate.

`switchboard-r3a` (33) and `switchboard-responsive-parity` (138) pass unchanged. Neither compares
screenshots — the original text was wrong to call them "screenshot-comparing"; they write evidence
frames and assert structure, semantics, overflow, focus and axe. Unbound byte-level parity is
instead proven by explicit computed-style assertions at all seven frames in `ds-r5-closure.spec.ts`.

Derived, and only when an approved background actually moves:

* selected/hovered card bed — from W-04 by a fixed mix (2.9% / 1.66% toward white), reproducing the
  accepted `#151515 → #121212` as `#151516 → #121213` (1/255 on blue) and tracking a light theme
  instead of staying a dark literal;
* neutral chrome (text tiers, hairlines, panel/elevated/sunken, workspace frame) — from the class's
  beds, each tier walked toward the contrast pole until it clears 4.5:1 against the **worst** bed it
  renders on;
* the accent — overridden **only** when the Verse's own accent would otherwise be unreadable, so
  every dark preset leaves `--sbw-runtime-accent` alone.

---

## 9. Responsive applicability behaviour

Contract-driven end to end, with no recipe-specific branch anywhere in the Studio shell:

* the materializer reads the region and exposes `applicableClassKeys` + `responsiveClasses`;
* the Inspector refuses an inapplicable property using the **same reviewed pattern** as an
  out-of-scope property — visible, explained, un-editable — never silently hidden;
* the preview view model withholds inapplicable values, so a compact specimen cannot promise an
  effect the real renderer will not produce;
* a contract with no region behaves exactly as before 1.3.0; an unmapped frame applies nothing.

Browser-proven at all seven frames: wide-only coordinates editable at 1440/1280 and refused at
1024/768/390/320/zoom_200; C-01 the mirror image; A-01…A-06 editable everywhere.

---

## 10. The ten real presets

`channelHub.preset.{midnight, foundry, porcelain, terrace, signal, vellum, basalt, emberCourt,
meridian, kiosk}.v1`, version `1.0.0`, status `frozen`, kind `verse_theme`, Verse scope. They cannot
collide with the frozen DS-RP `switchboard.preset.*` family, which is untouched and still verifies.

Every preset accounts for all 14 coordinates exactly once (set / inherit / exclude — none uses
exclude), sets C-01 so no preset is desktop-only, keeps its compact background solid even where a
wide surface uses a gradient, and touches no fixed radius/shadow/border/spacing/accent/layout or
message typography. Ember Court carries the family's one gradient — a restrained two-stop linear on
the outer Hub — and inherits every face, proving a preset need not touch type to feel different.

Distinctiveness after downscoping from 29 to 14 coordinates: all ten signatures are unique and each
differs from the base on ≥10 of 14 coordinates. Luminance diversity spans >10× between the lightest
and darkest stage bed, with three genuinely light and seven dark.

**Pairwise (closure C-4, §24.4).** All 45 unordered pairs were generated after complete contract
resolution and certified both semantically and as *rendered* presentations in a real browser. The
minimum is **10 of 14** differing coordinates; every pair moves on ≥3 perceivable axes, differs on
its wide surface paints and on its compact background, and no pair collides semantically or in the
rendered signature. Matrix: `ds-r5-closure-evidence/preset-pairwise-matrix.csv`.

Contrast minima (analytic whole-field lower bound; full table in the design ledger): worst pair per
preset ranges **4.54:1 – 5.57:1**, all above the 4.5:1 floor, and every accent clears 3:1. The
canonical base has **no** exception. All ten additionally pass real server dry-run review with zero
blocking diagnostics.

---

## 11. Profile surface, viewer and action boundary

`channel_hub.member_profile` v1, overlay placement, `standard` size class,
`channelHub.profileRecompose.v1`. Viewer scopes are `member` and `self` only — every profile route
is authenticated, so there is no public audience; owner / moderator / restricted / removed /
unavailable stay **server-derived relationship and state** coordinates, not payload audiences.

*(Corrected by the closure — see §24.3. The original descriptor declared only `display_name`,
`avatar` and `bio`, which was a fragment of what the shipped serializer emits and the shipped
renderer consumes, not an abbreviation of a complete delegated authority.)*

The descriptor now names the **complete** viewer-safe surface, in the serializer's own shipped
paths — 7 required, 11 optional:

| family | required (present on every branch, tombstone included) | optional (omitted when absent) |
|---|---|---|
| identity | `identity.displayName` · `identity.avatarAvailability` · `identity.bannerAvailability` | `identity.publicIdentifier` · `identity.avatarDescriptor` · `identity.bannerDescriptor` |
| content | — | `content.bio` · `content.bioAvailability` · `content.music` · `content.musicAvailability` |
| membership | `membership.membershipState` | `membership.displayRole` · `membership.joinedAt` · `membership.presence` |
| appearance | `appearance.appearanceSource` | `appearance.profileBackgroundPaint` |
| freshness | `freshness.generatedAt` · `freshness.profileRevision` | — |

`viewer.relationship`, `viewer.editableFields` and `viewer.availableActions` are **not** declared:
they carry authority, stay server-derived, and are refused by the safe profile vocabulary, so a
contract that named one cannot be sealed. `kind` / `version` / `verseId` / `subaccountId` are
envelope transport identity, not presentation fields.

`mutablePropertyKeys` is empty. The member canvas remains subaccount appearance persisted by the
profile writer. Precedence is **recipe default → member override → local unsaved preview**:
`verse_resolved` exists in the appearance vocabulary but is never produced by `profileProjection.js`,
so DS-R5 declares no Verse-resolved profile treatment and invents no fifteenth control. Proven that
no profile content, editable-field list, or member canvas key appears anywhere in the contract or in
any Config Core mutation payload.

---

## 12. Design Studio ingestion and end-to-end Apply/rollback

Against an **isolated, test-owned exact binding** with a fake model and Config Core — no database,
no stamping, no production data:

| behaviour | result |
|---|---|
| exact owner-bound instance exposes exactly one Studio launcher | ✓ |
| unbound / non-owner / spoofed role / predefined / inactive / wrong hash → no launcher | ✓ |
| Bootstrap returns the exact frozen binding and the ordered real surfaces | ✓ |
| the Studio lists only contract-declared surfaces, in reviewed order | ✓ |
| all 14 properties select the correct existing control, all available and reset-capable | ✓ |
| every surface has a supported real preview; construction invokes no loader | ✓ |
| responsive applicability understood from contract metadata alone | ✓ |
| the ten presets listed, described safely, expanded atomically at Verse scope | ✓ |
| stale binding / unknown preset → zero operations | ✓ |
| dry-run is zero-write and reports a safe diff | ✓ |
| an inaccessible combination is blocked; the same colours pass when the bed moves with them | ✓ |
| a **compact-only** accessibility failure is caught by the class-specific pair | ✓ |
| one invalid coordinate in a batch → zero operations | ✓ |
| a gradient cannot be written to the solid-only compact coordinate | ✓ |
| confirmed Apply = exactly one CAS/idempotent Config Core mutation, `touchedPaths: ["/presentationOverrides"]` | ✓ |
| stale binding / stale revision refused before any write | ✓ |
| reload resolves applied values into the real Switchboard renderer | ✓ |
| an unbound instance yields no runtime presentation at all | ✓ |
| rollback revalidates under the current frozen contract; a non-owner is refused | ✓ |

One behavioural strengthening was required and made in `designStudioService.prepare()`: validation
now resolves the **final combined candidate** across *every* declared surface at Verse scope, not
only the surfaces an operation happened to touch. Without it, changing C-01 alone could not have
surfaced the A-03/C-01 compact contrast failure, because A-03 lives on another surface. The pass is
pure (no I/O) and diagnostics are de-duplicated by code+surface+property.

---

## 13. Contract lifecycle, hash, registry, and the no-binding proof

Frozen, `testOnly: false`, canonical-eligible, new-instance-eligible, exact-versioned with no
nearest-version fallback, fully canonicalized, deeply frozen, deterministically hashed, and present
in `PRODUCTION_SHAPE_CONTRACT_REGISTRY` under one exact hash. A tampered hash, a draft, a test-only
or a deprecated variant are all refused entry.

Registration is **source** authority only. `runtime_flags.designStudio` is untouched on every recipe
instance, no automatic instance-binding writer was added, and `resolveForRecipeInstance` returns
null for an unbound instance, a wrong hash, a wrong schema version, another recipe, or an inactive
row. The one previously-existing assertion that read "production registry is deliberately empty" was
narrowed to what it actually protects — *registration activates nothing* — and now additionally
proves an unbound but otherwise perfectly eligible Channel Hub instance receives no command.

---

## 14. Contrast, accessibility and responsive results

The analytic `paintContrastLowerBound` is the sole deciding authority; it judges the whole
interpolated gradient field, not the declared stops, and anything not provably opaque fails closed.
Both regressions are still covered (a black→white gradient bounds to exactly 1.0 against mid-grey;
alpha and null backgrounds return indeterminate).

Certified for the base and all ten presets: W-07 on W-04, A-03 on W-03, A-06 on W-01, A-06 on C-01,
A-03 on C-01, and every derived text tier on every bed it renders on (4.5:1) plus every accent
(3:1).

Browser: `ds-r5-channel-hub-contract.spec.ts` — **47 passed**, zero serious/critical axe findings at
all seven frames, no horizontal overflow at any frame, keyboard-only reach and Escape close.

Two accessibility defects were introduced by the new refusal UI and fixed rather than waived:

1. a blanket `opacity: 0.45` on a refused row dimmed the label, source badge and reason below 4.5:1;
   the dimming now applies to the inert control only, so the explanation stays readable;
2. a section whose properties are all refused left the scrolling inspector body — and the face list —
   with no focusable content; both now own a tab stop and an accessible name, so a keyboard user can
   still scroll and read the refusals.

---

## 15. Authority, security and adversarial matrix

Unauthenticated, non-owner and spoofed-role actors receive no Studio command; unbound, wrong-hash,
wrong-version, inactive and predefined lanes receive none either. Dry-run is zero-write; Apply is one
CAS/idempotent mutation; stale conflict, stale binding and rollback all behave. No profile content or
member canvas reaches Config Core. Previews own no transport, storage, timer, clock or randomness and
receive no real identity. Resource descriptors remain stable IDs — no URL, path or storage key.

Isolation allowlists were extended **narrowly** for the authorized DS-R5 transition, each paired with
a *stricter* replacement assertion:

| allowance | paired proof |
|---|---|
| the Channel Hub runtime may bind to its own recipe token projection | it may reach **only** `shared/designStudio/recipes/channelHub/`, and no registry, authority, catalog, overlay, draft store, client, transport, storage or Config Core edge |
| `registries/studioRecipeCopy.js` may name a recipe | it is looked up by recipe key; the generic shell still names no recipe, surface, property or preset |
| the catalog may name `channel_hub` | exactly one real recipe; every other entry is still synthetic and test-only; real previews are still fixture-only and transport-free |
| production previews exist | every synthetic/test-only definition is still excluded from production eligibility |

---

## 16. Performance and bundle results

* unbound Channel Hub and unrelated recipes: no Studio command, no Bootstrap, no preview chunk;
* Bootstrap: one request; target pages: one request per section, aborted on generation change;
* registry construction invokes **zero** loaders; one selected preview loads one lazy chunk;
* no per-property, per-preset, per-font or per-stop request; no polling; no N+1 profile/Resource query;
* one dry-run request and one confirmed Apply mutation; no duplicate invalidation on replay.

Production build succeeds. The bundle now legitimately contains the real
`channelHubPreviewPrimitives` chunk and the lazy `DesignStudioRuntime` chunk, and contains **none**
of: `synthetic_switchboard_recipe`, `synthetic_minimal_recipe`, `DS_R3_STUDIO_FIXTURE__`,
`DS_R2_CONTROL_PROBE__`, `DS_R2_PREVIEW_PROBE__`, `designStudioHarness`, `DesignStudioHarnessApp`,
`switchboard.preset.midnight.v1`.

Achieving that required two real fixes, not assertion edits: the synthetic loader map moved to
`studioFixturePreviewLoaders.js` (which the shipped runtime never imports), and
`createProductionRegistryCatalogProjection()` now references dedicated production arrays instead of
filtering the combined list. A lazy specifier inside a module the runtime imports becomes a build
input even when it is never called — filtering at runtime is not isolation.

---

## 17. Verification counts

### DS-R5 (new)

| suite | result |
|---|---|
| `designStudioR5ChannelHubContract.mjs` | 38 passed, 0 failed |
| `designStudioR5RuntimeProjection.mjs` | 28 passed, 0 failed |
| `designStudioR5Ingestion.mjs` | 23 passed, 0 failed |
| `designStudioR5Closure.mjs` *(closure)* | 26 passed, 0 failed |
| `ds-r5-channel-hub-contract.spec.ts` | 47 passed, 0 failed |
| `ds-r5-closure.spec.ts` *(closure)* | 66 passed, 0 failed |

### Predecessor Design Studio floors

`designStudioConfigCoreRegion` 6 · `designStudioDisplayOrderSchema` 5 ·
`designStudioLogicalFoundationIsolation` 12 · `designStudioNamedPresetSchema` 29 ·
`designStudioPaintFoundation` 24 · `designStudioPresentationResolver` 22 ·
`designStudioPresetExpansion` 25 · `designStudioProductionIsolation` 12 ·
`designStudioR3ContractSnapshot` 15 · `designStudioR4AuthorityApply` 12 ·
`designStudioR4HttpContract` 5 · `designStudioR4PgProof` 8 · `designStudioRegistryAuthorities` 9 ·
`designStudioRegistryIsolation` 12 · `designStudioShapeContractFoundation` 27 ·
`designStudioSwitchboardPresetCatalog` 17 — **all 0 failed**, re-run after the closure.

Frontend Studio contracts: `designControlRegistry` 12 · `designPreviewRegistry` 9 ·
`designStudioClient` 6 · `designStudioDraftStore` 35 · `designStudioMaterialization` 16 ·
`switchboardPresetPreview` 12 · `designStudioCommand` 5 — **all 0 failed**.

### Adjacent regression

Channel Hub backend + frontend contracts (profile projection 52, profile save 26, profile parity 20,
profile model RPC 1, profile adversarial 37 matrix rows, profile PG proof 16, wall 19, context 10,
and the composer/attachment/view-model/focus/isolation suites), all Variant Layer Config
Core suites (offline 104, model query 6, PG proof 134, mutation command registry 17),
builder catalog 591 / consistency 99 / compile-preview 56, recipe-instance helpers 35,
Resource Core (moderation 23, private storage 27, channel cleanup 12, packs 56, R1 core 127), and the
vitest Channel Hub account route suite (37) — **all passing**, re-run after the closure.

Browser: `switchboard-r3a` 33 · `switchboard-responsive-parity` 138 ·
`switchboard-r3b`+`r5b`+`r6a`+`r6b` 89 · `ds-r3`+`ds-r4`+`ds-rp`+`ds-r5` 123 ·
`channel-hub-profile-p1`+`p2` 110 · `ds-r5-closure` 66 — **all passing**.
(The original text recorded `switchboard-responsive-parity` as 33; the suite is 138 tests and needs
its own dev server on `127.0.0.1:4191`, which the earlier count had not exercised.)

PostgreSQL: `channelHubProfilePgProof` 16 · `designStudioR4PgProof` 8 ·
`variantLayerConfigCorePgProof` 134 — all passing, all in the disposable proof cluster.

Build/lint/syntax: `npm run build` succeeds; `npm run check:syntax` OK; `node --check` on every
touched backend module OK; ESLint on `src/designStudio` and `src/blocks/features/channel-hub`
reports **0 errors** (12 `react-refresh/only-export-components` warnings, the same pattern the
accepted DS-R3 preview primitives already carry); `git diff --check` clean except two pre-existing
owner-owned brief nits (`docs/parking2.md:796`, `docs/parking3.md:754` — new blank line at EOF).

Bundle isolation re-scanned after the closure: `dist` contains `channelHubPreviewPrimitives`, the
lazy Studio chunk, the real `channelHub.preset.*` family and the new `--chdz-c-wall` token, and
contains **none** of `synthetic_switchboard_recipe`, `synthetic_minimal_recipe`,
`DS_R3_STUDIO_FIXTURE__`, `DS_R2_CONTROL_PROBE__`, `DS_R2_PREVIEW_PROBE__`, `designStudioHarness`,
`DesignStudioHarnessApp`, `SwitchboardHarnessApp`, `switchboard.preset.midnight.v1`, or the
closure's fixture-only binding hook `__DS_R5_HARNESS_PRESENTATION__`.

---

## 18. Files changed

**New**

```
shared/designStudio/logic/responsiveApplicabilitySchema.mjs
shared/designStudio/recipes/channelHub/channelHubTokenProjection.mjs
shared/designStudio/recipes/channelHub/channelHubPresetCatalog.mjs
shared/designStudio/recipes/channelHub/channelHubShapeContract.mjs
rora-frontend/src/designStudio/previews/channelHub/channelHubPreviewPrimitives.jsx
rora-frontend/src/designStudio/previews/channelHub/{verseShell,domainMast,floor,channelNode,stage,composer,contextPane,profileOverlay,composition}Preview.jsx
rora-frontend/src/designStudio/registries/studioRecipeCopy.js
rora-frontend/src/designStudio/registries/studioFixturePreviewLoaders.js
rora-frontend/src/blocks/features/channel-hub/runtime/channelHubPresentationTokens.js
rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.design.css
rora-frontend/tests/visual/ds-r5-channel-hub-contract.spec.ts
rora-frontend/tests/visual/ds-r5-closure.spec.ts                        (closure)
backend-logic/tests/designStudioR5{ChannelHubContract,RuntimeProjection,Ingestion}.mjs
backend-logic/tests/designStudioR5Closure.mjs                           (closure)
docs/reports/.../design-studio/ds-r5-closure-evidence/                  (closure)
docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md
docs/reports/self-verse-variant-layer/design-studio/ds-r5-channel-hub-real-shape-contract-freeze-report.md
```

**Edited (bounded hunks)**

```
shared/designStudio/logic/{shapeContractSchema,presentationCapabilitySchema,presentationResolver,shapeContractErrors}.mjs
shared/designStudio/registryCatalog.mjs
backend-logic/verseArch/designStudio/{productionContractRegistry,designStudioService}.js
backend-logic/verseArch/verseService.js                      (recipeState.presentation)
backend-logic/tests/{designStudioNamedPresetSchema,designStudioR4AuthorityApply,
                     designStudioRegistryIsolation,designStudioProductionIsolation}.mjs
rora-frontend/src/designStudio/{DesignStudioOverlay,Inspector}.jsx
rora-frontend/src/designStudio/designStudio.css
rora-frontend/src/designStudio/controls/typographyControls.jsx
rora-frontend/src/designStudio/state/designStudioMaterializer.js
rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx
rora-frontend/src/designStudio/registries/studioPreviewLoaders.js
rora-frontend/src/designStudio/fixtures/{studioFixtureScenes.js,DesignStudioHarnessApp.jsx}
rora-frontend/src/designStudio/__tests__/{designPreviewRegistry,switchboardPresetPreview}.contract.mjs
rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx
rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardShell.jsx
rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.{tokens,mast,wall,stage,states}.css
docs/variant-layer/DECISIONS.md                              (D-037 appended, then amended in place
                                                              by the closure; nothing renumbered)
shared/designStudio/logic/registryAuthorities.mjs            (closure: safe profile vocabulary)
shared/designStudio/registryCatalog.mjs                      (closure: real payload definition)
backend-logic/verseArch/channelHub/profile/profileContract.js(closure: PROFILE_PAYLOAD_FIELDS ledger)
rora-frontend/src/blocks/features/channel-hub/switchboard/__harness__/SwitchboardHarnessApp.jsx
                                                             (closure: fixture-only design binding)
rora-frontend/tests/visual/switchboard-r3a.spec.ts           (closure: dev-module request exclusion)
docs/self-verse-design/.../channel_hub_shape_contract_v1.md  (closure: hash + payload ledger)
```

---

## 19. Migration result

**No migration was authored, applied, or required.** The contract is code/config authority and the
presentation region already exists in Config Core. No production database access occurred.
`backend-logic/scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql` remains authored
and disposable-PostgreSQL-proven, and was **not** applied to shared or production Supabase.

---

## 20. Findings

| # | severity | status | finding |
|---|---|---|---|
| F-1 | medium | **fixed** | Refused property rows were dimmed wholesale, pushing label/source/reason below 4.5:1. Dimming now applies to the inert control only. |
| F-2 | medium | **fixed** | A section of entirely refused properties left the scrolling inspector body and face list with no focusable content. Both own a tab stop and a name. |
| F-3 | medium | **fixed** | Dry-run validated only the surfaces an operation touched, so a class-specific cross-surface contrast failure could pass review. Validation now resolves the final combined candidate across every declared surface. |
| F-4 | medium | **fixed** | Wiring the real preview loaders pulled the DS-RP synthetic preview modules into the production bundle. Synthetic loaders moved to a fixture-only module; the production catalog projection references dedicated production arrays. |
| F-5 | medium | **fixed (closure)** | `.sbw-msg-author` kept the fixed identity face instead of joining A-01. That was not owner-approved. It — and `.sbw-status-title` and `.sbw-wall-title` — now follow A-01 through a role-aware fallback, so an unbound Verse is unchanged and a bound Verse renders every A-01-owned role in one interface face. `.sbw-floor-title` joined A-05, which it always semantically belonged to. No fifteenth property; no change to coordinate count or authority. |
| F-6 | low | **documented** | Three base normalizations forced by the owner ledger's single-value/solid-only rules: A-04 island gradient → one solid (≤1/255), W-04 selected bed → derived flatten (1/255 on blue), C-01 compact stage `#101011` → shared `#0C0C0D` (4/255). |
| F-7 | low | **documented** | Neutral chrome (text tiers, hairlines, panel/elevated/sunken, accent) is derived from an approved background by one reviewed rule. Without it the owner's own light presets would be unreadable. §6.5 sanctions accessibility derivation; the rule changes no geometry, spacing, motion or message typography. |
| F-8 | informational | **reported, not fixed** | `docs/parking2.md:796` and `docs/parking3.md:754`: new blank line at EOF (`git diff --check`). Owner-owned brief files; DS-R5 does not edit owner briefs. |
| F-9 | **high** | **fixed (closure)** | The runtime projection was delta-only, so a bound-clean Verse emitted an empty token map — structurally identical to unbound — and could not realize the base values the owner ledger normalizes (the shared island solid, the shared compact bed). A bound instance now projects all fourteen coordinates. |
| F-10 | **high** | **fixed (closure)** | The compact bed rule made `.sbw-stage` fall back to `--sbw-bg`, silently repainting the compact channel bed of every **unbound** Verse from `#101011` to `#0C0C0D`. The two groups now carry their own accepted fallbacks and converge only when bound. |
| F-11 | **high** | **fixed (closure)** | The profile payload compatibility descriptor declared three field keys (`display_name`, `avatar`, `bio`) while the shipped serializer emits eighteen and the shipped renderer consumes them. It was genuine incompleteness, not abbreviation. Completed to the full viewer-safe surface; contract resealed. |
| F-12 | **high** | **fixed (closure)** | Every light preset rendered with dark literal beds a coordinate could not reach — the channel masthead band, and the whole compact Floor/ribbon/card family — beneath the light-polarity ink the same preset derives. All are now derived from an approved background by the reviewed rule, reproducing the accepted literals at base to within 1/255. The analytic contrast matrix could not see this, because those beds are not coordinates it certifies. |
| F-13 | low | **fixed (closure)** | The R3A isolation detector treated any request path containing `/rora/` as a backend call. The checkout directory is itself named `rora`, so a Vite `/@fs/.../rora/shared/...` dev module fetch matched by accident. Dev module requests are now excluded before the API pattern is applied; the "no backend call" invariant is unchanged and still enforced. |
| F-14 | informational | **documented (closure)** | Fixed **mono signage** (timestamps, counts, badges, room names, kickers) is classified as its own recipe-owned role and stays outside A-01. The owner brief permits this explicitly — "message metadata/timestamps *where current semantic role permits a family override*" — and the role carries deliberate tabular/uppercase tracking that a proportional face would not preserve. Named as a bucket in the exhaustive inventory rather than left unclassified. |
| F-15 | **high** | **fixed (closure)** | The five fixed semantic status hues (`live`, `gold`, `rose`, `iris`, `danger`) and the accent were never derived for a moved bed, and the neutral tiers were judged against the approved backgrounds only — not against the `panel` / `elevated` / `sunken` tiers the same rule produces, nor against the 10–12% wash each hue is painted on. Real axe runs found **19 serious contrast violations on Porcelain at 1440 alone** (down to 1.41:1). All three gaps are closed: the structural tiers and each hue's own wash now join the bed list, the accent is held to the 4.5:1 **text** floor because this recipe uses it as text, and the hues are walked to the same floor. Base and unbound emit nothing, so nothing moves there. |
| F-16 | medium | **fixed (closure)** | The unread pill is a *filled* alert mark with its own fixed near-black ink. Following the text-floor hue derivation darkened its fill until its own ink stopped reading (3.32:1). Its fill is pinned to the canonical danger colour, which is what it already resolved to on every dark theme. |

---

## 21. Residual risks

1. **Derived-chrome polarity constraint.** Every preset's approved beds must sit on one side of the
   light/dark boundary; a deliberately mixed-polarity theme would be rejected by the authoring guard.
   This is enforced at module load and asserted, but it is a real constraint on future presets.
2. **Accent identity on light themes.** A Verse with a custom accent gets an accessibility-darkened
   variant on a light preset. Hue is preserved and the override happens only when required, but the
   accent will not be pixel-identical to the Verse's configured value there.
3. **The composer field joins A-01.** Owner-selected interface typography reaches the field a member
   types into, though never the posted message body. This follows the owner's §6.2 wording; if it
   proves undesirable in live use it is a one-line retarget.
3b. **Bound activation normalizes five roles.** Binding a Verse — even with no override — moves the
   two context islands to one solid, the compact channel bed to the shared compact colour, and
   `.sbw-msg-author` / `.sbw-status-title` / `.sbw-wall-title` onto the one interface face. Each is
   the owner ledger's own rule made real, each is ≤4/255 or a deliberate face change, and **unbound
   Verses are untouched**. It is reported here rather than hidden because a bound Verse is not
   pixel-identical to the same Verse unbound.
3c. **Fixed beds are derived, not literal.** The compact Floor/ribbon/card beds and the channel
   masthead band now track an approved background by a fixed offset. They remain non-mutable — the
   owner cannot set them separately — but they are no longer constants, so a future preset changes
   them implicitly.
4. **Live authenticated certification is still outstanding** by design — DS-R5 certifies against an
   isolated exact binding only, because no real instance may be stamped in this phase.
5. **The bound-state browser evidence runs through the fixture harness.** `ds-r5-closure.spec.ts`
   drives the REAL Switchboard components, the REAL `channelHubPresentationStyle` module and the
   REAL `designStyle` prop, but the resolved presentation is injected by the evidence run rather
   than fetched from `recipeState.presentation`. The server half of that path is proven separately
   by `designStudioR5Ingestion.mjs` against an isolated exact binding. Only a live authenticated run
   joins the two ends.

---

## 22. Activation, deployment and rollback handoff

Nothing below was performed.

1. Review and approve `2026-07-31_channel_hub_profile_mutation_authority.sql`; apply it to the
   intended release environment.
2. Deploy the backend canonical profile writer/Resource routes and the DS-R5 contract authorities.
3. Deploy the frontend runtime and the lazy Studio chunks.
4. Stamp `runtime_flags.designStudio.shapeContractBinding` — with **exactly** archetype
   `chat_community`, recipe `channel_hub`, version `1`, schema `1.3.0`, capability `1.1.0`, hash
   `sha256:5c820bd9…b55c0c` — on intentionally eligible Channel Hub instances only. The superseded
   `sha256:1c9854ec…dd623` resolves nothing and must never be stamped.
5. Run live authenticated Studio and profile certification.
6. Activate through the reviewed release mechanism.
7. Monitor CAS conflicts, idempotency mismatch, dependency failures, staged Resources, Apply latency
   and typed denials, without logging bodies or private data.

**Rollback** removes or disables the binding stamp first — which alone returns every Verse to the
accepted pre-binding presentation, because an unbound instance projects nothing at all and every
declaration falls back to its own accepted literal. Append-only Config Core history and profile descriptors are preserved, compatibility
readers stay while persisted values exist, and the bypassing legacy profile writer is never restored.

The legacy Channel Hub design overlay was **not** activated or deleted globally; unbound instances
retain current behaviour until a separately reviewed change.

---

## 23. No-commit / no-push / no-deploy statement

DS-R5 performed **no** commit, **no** push, **no** deployment, **no** production database access,
**no** shared or production migration application, **no** environment or flag change, and **no**
recipe-instance binding stamp. The contract is frozen and registered in source; every current
Channel Hub Verse remains unbound and renders exactly as it did before this execution.

---

## 24. Closure amendment — 2026-08-01

*Execution key:* `variant_layer_channel_hub_ds_r5_in_place_contract_closure`
*Scope:* four bounded contract/evidence inconsistencies in the execution above. **Not** DS-R6, not a
redesign, not an activation. The 14-coordinate owner ledger, its controls, bounds, scopes and
responsive applicability are **unchanged**, and schema stays **1.3.0**.

### 24.0 Disposition ledger (Checkpoint A)

| concern | owning source | verdict before editing |
|---|---|---|
| C-1 bound base ≠ frozen base | `channelHubTokenProjection.mjs`, `channelHubPresentationTokens.js`, `switchboard.design.css`, `SwitchboardShell.jsx` | real contradiction; projection was delta-only |
| C-2 A-01 incomplete | `switchboard.design.css` + the rendered font inventory | real deviation; three roles outside A-01, one outside A-05 |
| C-3 profile payload | `registryAuthorities.mjs`, `registryCatalog.mjs`, `channelHubShapeContract.mjs` | **code/contract incompleteness**, not report abbreviation |
| C-4 preset pairwise | `channelHubPresetCatalog.mjs` | evidence gap only; **no preset needed editing** (minimum 10/14) |

Canonical contract bytes changed (C-3 only) → reseal required. Dirty-worktree ownership was
unchanged from §2: owner briefs untouched, predecessor reports not rewritten, no `reset`/`clean`/
`stash`/`rebase`/`amend`/broad stage, no commit or push.

### 24.1 C-1 — bound-clean now realizes the frozen contract base

The projection is **complete for a bound instance**: all fourteen coordinates are emitted, at base as
well as under an override. Three states are now structurally distinct and browser-proven at all seven
frames:

| state | signal | rendering |
|---|---|---|
| unbound | `channelHubPresentationStyle → null`; no `data-design-bound`; no `--chdz-*` | every role falls back to its own accepted pre-binding literal |
| bound, clean | complete 14-coordinate map; `data-design-bound="true"` | the frozen contract base, including the ledger's normalizations |
| bound, overridden / reset | the same tokens carry the resolved value | reset reveals the **bound base**, never a stylesheet literal or a derived wide value |

Derived neutral chrome deliberately stays delta-only: it is recipe-fixed vocabulary, not an owner
coordinate, so at the contract base the accepted tiers stand untouched.

Two supporting corrections were required:

* the compact bed rule was split, because the outer shell's accepted literal (`--sbw-bg`) and the
  compact channel bed's (`--sbw-stage`, `#101011`) differ. Sharing one fallback had silently
  repainted the compact stage of every **unbound** Verse (F-10). Bound, both resolve to the single
  `--chdz-c-bg`, which is C-01's own rule;
* the channel masthead band and the whole fixed compact Floor/ribbon/card family are now derived from
  an approved background instead of remaining dark literals (F-12). Each ratio reproduces the
  accepted literal at base to within 1/255 (`#0E0E0F` wall, `#151516 → #121213` selected card,
  `#121213 → #101011` masthead). "Fixed" in the owner ledger means *not separately mutable*; it
  cannot mean *dark beneath light ink*.

**Accessibility of the derived vocabulary (F-15 / F-16).** Real axe runs against the bound renderer —
not the analytic coordinate matrix — found 19 serious contrast violations on Porcelain at 1440 and
more on Vellum and Kiosk. Three modelling gaps caused all of them, and each is now closed inside the
one reviewed derivation rule:

1. the neutral text tiers were judged against the **approved backgrounds only**, then rendered on the
   `panel` / `elevated` / `sunken` tiers the same rule produces. Those derived surfaces are beds too,
   and now join the list every text colour must clear;
2. the five fixed semantic status hues (`live`, `gold`, `rose`, `iris`, `danger`) were never derived
   at all — every one was tuned against a near-black bed and fell to 1.4–3.0:1 on an approved light
   background. Each is now walked to the 4.5:1 text floor, **and** against its own 10–12% wash, which
   is what the recipe actually paints behind it;
3. the accent was derived to the 3:1 *non-text* floor while this recipe uses it as **text** (unread
   counts, room totals, the active ribbon chip name, avatar initials). It is now held to 4.5:1.
   `#F07A4B` already clears that on every approved dark bed, so no dark preset moves.

The unread pill is the one deliberate exception (F-16): it is a filled mark with its own fixed ink,
so its fill keeps the canonical danger colour rather than following the text-floor derivation.

Every one of these emits **nothing** at the contract base and nothing for an unbound Verse. Axe is
clean for the **canonical base and all ten presets, at 1440 and 390** — 22 runs, zero serious or
critical findings, zero horizontal overflow. The whole family is exercised rather than a light
sample, because the derived tiers, hues and accent move with any approved bed, light or dark.

**Proof.** `designStudioR5Closure.mjs` (5 C-1 assertions incl. the executable semantic parity check
that every one of the fourteen base coordinates is consumed by the bound renderer);
`designStudioR5RuntimeProjection.mjs` (28); `ds-r5-closure.spec.ts` — unbound computed styles at all
seven frames, bound-clean equal to the contract base at every applicable frame, A-04 identical on both
islands, C-01 identical on shell and stage, wide coordinates refused on compact, override → reset →
unbind. No Config Core or profile write occurs from binding or Bootstrap.

### 24.2 C-2 — A-01 implements the full owner-approved interface font

An exhaustive font inventory was taken from the **rendered DOM**, not from the stylesheets, across
five scenes and both responsive classes. Every element carrying direct text is classified, and the
browser test fails if any lands outside a bucket:

| bucket | roles |
|---|---|
| **A-01** interface | every inherited role, plus `.sbw-control-label`, `.sbw-ctxtoggle-label`, `.sbw-composer-input`, `.sbw-composer-note`, `.sbw-node-author`, `.sbw-node-topic`, `.sbw-node-preview`, `.sbw-node-quiet`, `.sbw-*-locked-label`, `.sbw-mast-descriptor`, `.sbw-mast-context-*`, `.sbw-mast-presence-*`, `.sbw-stage-mast-topic`, `.sbw-stage-empty-line`, `.sbw-status-body`, `.sbw-wall-empty`, `.sbw-floor-guide-*`, `.sbw-floor-descriptor`, `.sbw-visually-hidden`, the composer's GIF-picker heading — **and, new in the closure, `.sbw-msg-author`, `.sbw-status-title`, `.sbw-wall-title`** |
| **A-02** | `.sbw-stage-mast-name` |
| **W-05** wide / fixed compact | `.sbw-node-name` |
| fixed compact card | `.sbw-ribbon-chip-name` |
| **A-05** | `.sbw-mast-name` — **and, new in the closure, `.sbw-floor-title`**, which renders the Verse name |
| immutable message body | `.sbw-msg-text` |
| fixed mono signage | `.sbw-msg-time`, `.sbw-node-time`, `.sbw-node-unread-count`, `.sbw-room-name`, `.sbw-room-count`, `.sbw-room-total*`, `.sbw-ctxisland-title`, `.sbw-floor-kicker`, `.sbw-avatar-glyph`, `.sbw-ember-count`, `.sbw-policychip-read`, `.sbw-presence-*`, `.sbw-mono*`, `.sbw-role`, `.sbw-people-inactive` (F-14) |
| no text content | the icon-only controls (`.sbw-composer-send`, `.sbw-composer-attach-btn`, `.sbw-composer-gif-btn`, `.sbw-ctxisland-dismiss`, `.sbw-node-unread`, `.sbw-room-toggle`) and the hidden file input — asserted to stay textless |

Each newly-A-01 role uses the **role-aware fallback** the brief prescribes:
`var(--chdz-ui-font, <that role's own legacy face>)`. An unbound Verse is therefore visually
unchanged; a bound Verse — at base or overridden — renders every A-01-owned role in the one
owner-selected face. That is the small bound-activation normalization, reported honestly rather than
avoided by excluding a role. A-01 changes **family only**; no weight, size, line height, tracking,
case, hierarchy, geometry or state semantic moved, and **no fifteenth property was added**.

**Proof.** `ds-r5-closure.spec.ts`: the exhaustive inventory at 1440 / 768 / 390 both bound-clean and
under a visibly different face (Montserrat); every A-01 role follows, every non-A-01 role provably
does not; `.sbw-msg-text` stays on the canonical readable family; A-02 / W-05 / A-05 proven mutually
independent by setting four different faces at once; reset returns every A-01 role to the frozen
bound base; all six allowed UI faces exercised against dense content at the 200%-zoom band with zero
overflow and zero vertical clipping; zero serious/critical axe findings.

### 24.3 C-3 — the real profile payload compatibility is complete

Recon verdict: **code/contract incompleteness**, not report abbreviation. The registry entry did not
delegate to a complete versioned authority — it listed three field keys while the shipped serializer
emits eighteen.

The complete ledger now lives once, in `PROFILE_PAYLOAD_FIELDS`
(`verseArch/channelHub/profile/profileContract.js`), and the Shape Contract, the registry catalog
entry and the safe profile vocabulary are each proven equal to it (§11 carries the table).

* **required (7)** — emitted on every branch including the tombstone and the restricted viewer;
* **optional (11)** — genuinely omittable, `absence: { mode: "omit" }` throughout, so absence is a
  complete state and never an invented fallback;
* availability states (`identity.avatarAvailability` / `bannerAvailability`) are **required** and
  distinct from the raw descriptors, which are optional;
* banner, music, member canvas, public identifier, joined date and presence all survive — they were
  reachable by the renderer all along and are now named;
* `viewer.relationship` / `editableFields` / `availableActions` stay **server-derived** and are
  refused by the safe vocabulary, so a contract naming one cannot be sealed;
* the member canvas remains subaccount appearance: `mutablePropertyKeys` is still empty, the
  `profile_overlay` surface still has zero properties and zero base values, no preset touches it, and
  `appearance.profileBackgroundPaint` appears exactly **once** in the canonical bytes — as a payload
  field key.

**Proof.** `designStudioR5Closure.mjs` C-3 block over six viewer cases (self, owner-viewing-member,
moderator-viewing-member, ordinary member, restricted, removed/tombstone) plus a
moderation-withheld case and an empty-document case: every permitted field reaches the renderer,
every declared field is really emitted, every optional field is really omittable, no forbidden
pattern (email, auth identity, session/provider, token, bucket/storage/object key, signed URL,
moderation internals, policy reason, Config Core state) appears on the wire for any viewer, injected
unknown/private fields and a smuggled action are dropped before the DOM, only self is editable, and
no owner or moderator receives `profile.edit`. Existing floors re-run unchanged: profile projection
52, save 26, parity 20, model RPC 1, adversarial 37 rows, PG proof 16,
`channel-hub-profile-p1`+`p2` 110.

**This is the change that altered canonical bytes**, so the contract was resealed:
`sha256:1c9854ec…dd623` → `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`.
The registry holds exactly one contract, the superseded digest resolves nothing, and a tampered
self-hash is refused.

### 24.4 C-4 — all 45 preset pairs certified

All 45 unordered pairs were generated after complete contract resolution. **No preset required
editing**: the ten real presets already separate far above the gate.

| metric | result |
|---|---|
| pairs compared | 45 / 45 |
| minimum differing coordinates | **10 of 14** (gate: ≥4) |
| maximum differing coordinates | 14 of 14 |
| pairs sharing every wide surface paint | 0 |
| pairs sharing a compact background | 0 |
| semantic signature collisions | 0 |
| rendered projection collisions | 0 (browser-verified at 1440 **and** 390) |

Each pair additionally moves on ≥3 perceivable axes drawn from wide surface paint, compact
background, interface/identity typography, title colour, stage luminance/polarity and island
luminance — so no pair can pass on a single insignificant hexadecimal difference. All ten retain
their accepted named character, version `1.0.0`, status `frozen`, kind `verse_theme`.

Evidence: `ds-r5-closure-evidence/preset-pairwise-matrix.csv` (45 rows),
`preset-pairwise-summary.txt`, `rendered-signatures-{1440,390}.txt`, and 66 deterministic
identical-content captures — canonical base plus ten presets at desktop composition, desktop
Floor/card specimen, compact tablet, phone channel, representative context islands and a title/font
specimen. One safe fixture; no content drift, real identity, private data, URL, clock, randomness or
transport.

### 24.5 Closure gate results

`designStudioR5Closure` 26 · `designStudioR5ChannelHubContract` 38 ·
`designStudioR5RuntimeProjection` 28 · `designStudioR5Ingestion` 23 · `ds-r5-closure.spec.ts` 66 —
all 0 failed. The complete DS-R1…DS-R5 / Channel Hub / profile / Config Core / builder / Resource /
browser / build floor listed in §17 was re-run after the closure and is green.

### 24.6 Stop boundary — unchanged

The closure performed **no** commit, push, pull request, merge, tag or release; **no** deployment;
**no** shared or production migration application; **no** production database access; **no**
environment or flag change; **no** recipe-instance binding stamp; and **no** dirty-worktree
consolidation. `2026-07-31_channel_hub_profile_mutation_authority.sql` remains authored and
disposable-PostgreSQL-proven only. Every current Channel Hub Verse remains unbound and renders
exactly as it did before DS-R5 began.
