# Channel Hub — Responsive Visual and UX Parity Closure

**Execution key:** `channel_hub_responsive_visual_ux_parity_closure`
**Executor:** Claude Code Opus 5
**Date:** 2026-07-31
**Canonical visual authority:** the current desktop Switchboard presentation (1440/1280) rendered from the FIXTURE_ONLY harness — no owner-supplied screenshot files were present in the worktree, so live desktop renders at 1440/1280 are the canonical capture (§2 fallback: "If you don't see screenshots then just do live comparisons of the actual UI in browser").
**Canonical behaviour authority:** current Switchboard source + accepted R3A/R3B/R4B/R5B/R6A/R7/R8 contracts.
**Status:** **SCOPED_GREEN / PARALLEL_INTEGRATION_GREEN** (second finisher — the combined gate was run; see §12)

---

## 1. Baseline and dirty-worktree classification

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD at start | `ec6dadd9ef8b8ced2d880b692550cc1124613305` ("canonical ID") |
| Worktree | dirty (owner work + parallel Codex work already in progress) |
| Commit / push / deploy | **not performed — not authorized** |

Dirty-path ownership at baseline (abridged; full `git status` captured in §11):

| Path family | Owner | Opus action |
| --- | --- | --- |
| `backend-logic/**` | owner / Codex | untouched |
| `shared/**` | Codex | untouched |
| `rora-frontend/src/blocks/features/channel-hub/profile/**` | Codex | untouched |
| `rora-frontend/src/blocks/features/channel-hub/switchboard/**` | **Opus** | edited (bounded) |
| `rora-frontend/src/verseNav.jsx`, `verseController.js`, `actionSheetBlock.jsx` | Codex | untouched |
| `rora-frontend/src/selfVerseCommandLauncher.css` | global shell chrome | **untouched — dependency recorded (§4, D-LAUNCHER)** |
| `rora-frontend/src/designStudio/**`, Design Studio, Shape Contract, Config Core | out of scope | untouched |

Evidence ports/paths are Opus-unique: dev server `127.0.0.1:4191` (the default `4173` and `4174` were already occupied by the parallel worktree), evidence under
`docs/reports/self-verse-variant-layer/channel-hub/responsive-parity-evidence/`.

---

## 2. Sources read

- `AGENTS.md`
- `docs/variant-layer-docs/variantContext.md`, `docs/blueprint.md`, `docs/variant-layer/DECISIONS.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md` (+ `.html`) — **source of the accepted 44px touch floor**
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r1b…`, `…-r3a…`, `…-r3b…`, `…-r4b…`, `…-r5b…`, `…-r6a…`, `…-r6b…`, `…-r7…`, `…-r8…`
- Every current Switchboard component, token sheet, namespaced stylesheet, presentation adapter, view-model, fixture scene, responsive test and browser harness
- `rora-frontend/src/selfVerseCommandLauncher.css` (read-only — geometry dependency)
- `rora-frontend/src/verse-channel-hub.css` — **proven NOT to own any Switchboard rule** (`grep -c "sbw" → 0`), so no bounded hunk in that file was required or taken.

No owner-supplied desktop or tablet/phone screenshot files exist in the repository worktree; the live-render fallback was used and every canonical value below is source-backed plus computed-style-backed.

---

## 3. Canonical desktop inventory (the parity target)

Captured at 1440 and 1280 from `SB-CORE-OWNER-NORMAL-1440` and 14 sibling scenes.

| Role | Canonical value | Owner |
| --- | --- | --- |
| Base / wall / stage / panel / elevated / sunken | `#0c0c0d` / `#0e0e0f` / `#101011` / `#151516` / `#1a1a1c` / `#080809` | `switchboard.tokens.css` |
| Hairlines | `--sbw-line #252527`, `--sbw-line-soft #1c1c1e`, `--sbw-line-strong #333336` | tokens |
| Accent / status | ember `#f07a4b`, live `#84d6a4`, gold `#dcab5e`, rose `#d0708a`, iris `#9aa0ec`, danger `#e0616e` | tokens |
| Text ladder | `#eaedf3` → `#a3abba` → `#9298ab` → `#878ea1` | tokens |
| Domain title | Cormorant Garamond 500, `clamp(40px,3.2vw,50px)`, `-0.025em` | `switchboard.mast.css` |
| Channel identity | Space Grotesk 600 · 15px (node) / 18px (stage mast) | wall / stage |
| Signage | IBM Plex Mono 600, `0.08–0.22em`, uppercase | wall / context |
| Body | IBM Plex Sans, 13.5px / 1.55 | stage |
| Radius family | 5 / 8 / 11 / 14 / 999 (+ 12px island) | tokens |
| Focus ring | `0 0 0 2px var(--sbw-bg), 0 0 0 4px var(--sbw-ember)` — needs **4px of clearance on every side** | `switchboard.shell.css` |
| Motion | 150 / 200 ms, `cubic-bezier(.22,.61,.36,1)`; reduced motion immediate | tokens |
| Selected channel | ember-dim border + 3px ember left rail + ember kind glyph + gradient card | wall |
| Unread | ember dot **+** count (never colour alone) | wall |
| Restricted / read-only | mono `PolicyChip` (rose read / mute post) | wall + stage mast |
| Touch floor (accepted) | **44px on mobile / tablet**, 32px desktop | `channel_hub_blueprint_v1` |

---

## 4. Deep comparison ledger

Every row was measured with content, identity, permissions, unread counts, selection and data state held constant across breakpoints (same fixture scene, same harness props, only shell inline-size varied).

Legend: **PCR** PARITY_CHANGE_REQUIRED · **ROD** RESPONSIVE_OWNED_DIFFERENCE · **STD** SHARED_TOKEN_DRIFT · **HRL** HARDCODED_RESPONSIVE_LITERAL · **UPD** UX_PARITY_DEFECT · **FLA** FIXED_LAYOUT_ARCHITECTURE · **OOS** OUT_OF_SCOPE_LOGIC

| # | Surface / selector | Desktop (1440/1280) | Tablet L (1024) | Tablet P (768) | Phone (390/320) | Desired parity result | Owning file | Class | Evidence scene |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L-01 | `.sbw-ribbon-chip-name` font | n/a (wall node uses Space Grotesk 600) | n/a | **Arial 12.5/500** (UA button default) | **Arial** | Space Grotesk 600 — the canonical channel-identity role | `switchboard.wall.css` | **PCR / STD** | overview-768/390 |
| L-02 | `.sbw-ribbon-chip` / `.sbw-ribbon-floor` font family | n/a | n/a | **Arial** | **Arial** | `--sbw-font-body` like every other Switchboard control | `switchboard.wall.css` | **PCR / STD** | overview-768/390 |
| L-03 | Ribbon chip semantic content | wall node shows kind glyph + name + **PolicyChip** (restricted / read-only) + unread ember | same | chip shows **name + unread only** | same as tablet | chip carries kind glyph + name + policy chip + unread — same semantic state as the node it replaces | `SwitchboardChannelRibbon.jsx`, `switchboard.wall.css` | **PCR / UPD** | overview-768, posting-disabled-768 |
| L-04 | Ribbon chip hover / press | `.sbw-node:hover` background + border lift | same | **no `:hover` rule at all**; no `:active` | same | hover parity + a real press state on coarse pointers | `switchboard.wall.css`, `switchboard.responsive.css` | **PCR / UPD** | grep: 0 `:active` / 0 `@media (hover` in the whole Switchboard sheet set |
| L-05 | Ribbon focus ring | n/a | n/a | **clipped** — `.sbw-ribbon-scroll` computes `overflow-y: auto`, chip head-room top `0px` / bottom `2px` vs a 4px ring | same | ring fully visible inside the scroller | `switchboard.wall.css` | **PCR (a11y)** | probe3 |
| L-06 | Loading skeleton composition | `332px + 1fr` two-column, matches the shell it precedes | correct | **still `332px + 436px`** — promises a wall that never appears at this band | **`332px + 58px`** at 390; **`332px + 0px`** and **8 overflowing elements** at 320 | skeleton adopts the band it is loading into (ribbon+stage at ≤999, single column at <620) | `switchboard.states.css` + `switchboard.responsive.css` | **PCR / UPD** | loading-1440/768/390/320 |
| L-07 | Network status (stale / offline / recoverable error / typed denial) on the **Floor** | banner + full panel always visible above the stage | visible | visible | **completely invisible** — `SwitchboardStatus` lives inside `.sbw-stagewrap`, which `[data-phone-view="floor"]` sets to `display:none` | status stays visible on the phone Floor without moving it out of its owning region | `switchboard.responsive.css` | **UPD (honesty)** | stale-390, offline-390, denied-503-390 |
| L-08 | Context surface positioning at phone | docked third column (`relative`, non-modal) | overlay island (`absolute`, modal) | overlay island (`absolute`, modal) | **`position: fixed`** → escapes the shell entirely (measured **872px wide inside a 390px shell**) | bottom sheet stays inside the Switchboard shell (`absolute`), same sheet architecture, same modality | `switchboard.responsive.css` | **PCR / UPD** | ctx-people-390 |
| L-09 | Modal expression | docked → genuinely non-modal, background live | **`aria-modal=true` + `inert` background with no scrim** | same | same | a restrained scrim wherever the pane is modal, so inert background is visible as well as programmatic | `switchboard.responsive.css` | **UPD** | ctx-people-1024/768/390 |
| L-10 | Domain title (`.sbw-mast-name`) | 48.6px, full name legible | 40px (name truncates) | 40px → `Fixture Verse · Atel…` | 40px → `Fixture Vers…` / `Fixture Ve…` — the identity anchor is destroyed | a banded type scale so the domain serif keeps its **role** (full, legible identity) at every width | `switchboard.mast.css` + `switchboard.responsive.css` (new `--sbw-domain-size`) | **HRL / PCR** | overview-1440 vs 768/390/320 |
| L-11 | Critical touch targets | 28–34px is correct for a fine pointer | **coarse pointer, still 28–34px** | same | ribbon 40px, ctx toggles 34px, island dismiss 31px, context close 30px, composer attach/gif 34px, room toggle 23px, `+ Channel` chip 28px | ≥ 44px (accepted floor) on every coarse-pointer device; desktop density untouched | `switchboard.responsive.css` | **PCR / UPD** | audit-before.json |
| L-12 | Composer textarea font at phone | 13.5px (correct for desktop) | 13.5px | 13.5px | **13.5px → iOS Safari force-zooms the page on focus** | 16px on coarse pointers only; desktop unchanged | `switchboard.responsive.css` | **UPD** | source + composerInput probe |
| L-13 | Nested scroll regions | wheel-scoped by pointer | — | — | wall / stage / ribbon / context body all chain their overscroll to the host page | `overscroll-behavior: contain` on the four owned scroll regions | `switchboard.responsive.css` | **UPD** | source |
| L-14 | Message gutter at 320 | 42px for a 32px avatar (13% of a 320px shell) | 42px | 42px | 42px | trimmed at ≤360 so the message measure is not starved | `switchboard.responsive.css` | **HRL** | msgGutter probe |
| L-15 | Mast descriptor | visible ≥1300 | hidden | hidden | hidden | **preserve** — documented compact-header adaptation | `switchboard.responsive.css` | **ROD** | — |
| L-16 | `.sbw-mast-context` breadcrumb | visible | visible | visible | hidden (stage masthead carries it) | **preserve** | `switchboard.responsive.css` | **ROD** | — |
| L-17 | Presence word / Invite label / ctx toggle labels | full | full | full | progressively reduced at <620 and ≤360 | **preserve and polish** (touch sizing applied) | `switchboard.responsive.css` | **ROD** | — |
| L-18 | Wall → ribbon at ≤999; sequential floor/stage at <620 | vertical wall | vertical wall | ribbon | ribbon + sequential | **do not change** | `switchboard.responsive.css` | **FLA** | — |
| L-19 | Context island docks as a third column only ≥1300 | docked | floats | floats | sheet | **do not change** | `switchboard.responsive.css` | **FLA** | — |
| L-20 | Locked / private placeholders absent from the ribbon | wall shows `Private channel · restricted` | shows | **absent** (ribbon lists navigable channels only) | phone Floor shows them on the wall | tablet loses the "a private channel exists here" signal because it has no wall at all; restoring it means changing what the tablet nav *is* | `SwitchboardChannelRibbon.jsx` | **FLA** (recorded, not changed) | private-768 |
| L-21 | Floor-home guide copy: "The wall keeps the rest of the community in view" | true | true | **false — no wall exists at 620–999** | true | copy is breakpoint-blind; product copy change was **not** taken (outside presentation refinement) | `SwitchboardStage.jsx` | **OOS** (recorded) | floor-768 |
| L-22 | `.sbw-node-topic` / `-author` / `-preview` / `-quiet` / `-tomb-text` font | **Arial** (UA button default — the card is a `<button>`) | Arial | n/a | **Arial** — identical to desktop | drift is **identical at every breakpoint**, so parity holds; correcting it would move the accepted desktop baseline | `switchboard.wall.css` | **STD — recorded, deliberately not changed** (§10 residual) | audit-before.json |
| L-23 | Command puck geometry | `--sbw-mast-h`, `--sbw-island-inset`, `--sbw-control-island-w`, `--sbw-mast-launcher-gutter*` are mirrored as literals in `selfVerseCommandLauncher.css` | — | — | — | **D-LAUNCHER**: none of those four tokens may move inside this closure without editing global shell chrome | `selfVerseCommandLauncher.css` | **OOS (dependency)** | source §137–164, §200–225 |
| L-24 | Ribbon horizontal overflow affordance | wall shows every channel vertically | — | strip scrolls 1025→658px with no edge affordance | same | recorded; no new decoration introduced | `switchboard.wall.css` | **ROD** (recorded) | probe3 |

### Checkpoint A gate

- every mismatch has a named owning file — **yes**
- layout architecture explicitly protected (L-18, L-19, L-20) — **yes**
- no Codex-owned path required — **yes** (L-23 recorded as a dependency and solved without touching the launcher)
- desktop authority unambiguous — **yes** (single canonical source; no conflicting screenshots)

→ continued automatically to implementation.

---

## 5. Files changed

Every edited path is inside the Opus-owned Switchboard presentation boundary declared in §1.1 of the brief.

| File | Change |
| --- | --- |
| `…/switchboard/switchboard.tokens.css` | Added the named responsive role `--sbw-domain-size` and the touch floor `--sbw-touch-min: 44px`; extended the reduced-motion rule to pseudo-elements. |
| `…/switchboard/switchboard.mast.css` | `.sbw-mast-name` now resolves its size from `--sbw-domain-size` instead of an inline clamp (desktop value byte-identical). |
| `…/switchboard/switchboard.wall.css` | Ribbon canonical typography, kind-glyph/policy-chip support, hover parity, selected-glyph tint, focus-safe scroller padding, overscroll containment. |
| `…/switchboard/switchboard.responsive.css` | Modal scrim, banded domain scale, tablet + phone skeleton recomposition, phone status row, phone sheet containment, `<= 360` message rhythm, scroll containment, and the whole coarse-pointer adaptation block. |
| `…/switchboard/SwitchboardChannelRibbon.jsx` | Chips now carry the kind glyph and the policy chip (same semantic state as the desktop node card) and name the posting state in their accessible label. |
| `…/switchboard/SwitchboardStage.jsx` | One bounded a11y correction: the conversation scroll region is a named, focusable `region` so it can be scrolled by keyboard. |
| `rora-frontend/tests/visual/switchboard-responsive-parity.spec.ts` | **New.** The parity certification suite + evidence matrix. |

No Codex-owned path was touched. `rora-frontend/src/verse-channel-hub.css` was proven not to own any Switchboard rule, so no bounded hunk was taken there.

## 6. Token and style consolidation

| Consolidation | Before | After |
| --- | --- | --- |
| Domain title scale | one inline `clamp()` in the mast sheet, no responsive role | one named role `--sbw-domain-size`, re-pointed per band |
| Compact navigation typography | UA `Arial` fallback (buttons do not inherit `font-family`) | `--sbw-font-body` for the chip, `--sbw-font-identity` for the channel name — the same roles the desktop wall uses |
| Touch sizing | absent | one `--sbw-touch-min` token, applied in exactly one `@media (hover: none) and (pointer: coarse)` block |
| Press feedback | absent (hover-only everywhere) | `:active` states reusing the existing hover tokens, coarse-pointer only |
| Scrim | absent | one rule pair on already-positioned pseudo-elements, `rgba(0,0,0,0.52)` |

No gradient, accent, font, glass effect or animation outside the recipe's existing paint was introduced, and every selector remains under `.sbw`.

## 7. UX and motion changes

| Change | Why | Scope |
| --- | --- | --- |
| Modal scrim below 1300 | `aria-modal` + `inert` were applied with zero visual expression | tablet + phone only; the docked desktop pane is asserted **not** scrimmed |
| Phone context sheet `fixed` → `absolute` | a fixed sheet is laid out against the viewport and escaped the shell (872px wide inside a 390px shell) | phone only; modality, role, focus behaviour and inset treatment unchanged |
| Network status kept on the phone Floor | stale/offline/error/typed-denial were entirely invisible there | phone only |
| Skeleton recomposition | the startup skeleton promised a layout the band never renders (and overflowed at 320) | tablet + phone only |
| 44px coarse-pointer floor | the accepted floor was documented and claimed but never met | coarse pointers only |
| `:active` press feedback | nothing gave feedback on touch between "resting" and "the view changed" | coarse pointers only |
| Composer field 16px on touch | 13.5px force-zooms the whole Verse on iOS Safari focus | coarse pointers only |
| `overscroll-behavior: contain` | flicks chained out of the wall/stage/context into the host page | all bands, behaviour only |
| Reduced motion covers pseudo-elements | `.sbw *` never reached `::before`/`::after` | all bands |

Motion durations and easing are unchanged (`--sbw-motion` / `--sbw-ease`); the scrim reuses them. No layout-shifting animation was added, and no state is expressed by opacity alone.

## 8. Layout-invariance proof

Asserted by `switchboard-responsive-parity.spec.ts` › *layout architecture is unchanged*:

- desktop keeps the vertical wall and the ribbon stays hidden;
- tablet still recomposes the wall into the live ribbon;
- phone still uses the sequential floor/stage model and swaps on selection;
- the ribbon's channel ORDER equals the wall's channel order;
- the context pane keeps its per-band ownership: `relative` (docked column) at 1440, `absolute` (overlay) at 1024, `absolute` (sheet) at 390.

Region count, semantic ownership, breakpoint families, navigation model, target identities and data contracts are untouched. No renderer or route selection changed.

## 9. Desktop-stability proof

A computed-style diff of 24 surfaces × 15 scenes × 7 targets between the pre- and post-closure trees reports **zero visible desktop regressions** at 1440 and 1280. The only desktop-band deltas are on `.sbw-ribbon` / `.sbw-ribbon-chip`, which are `display: none` with a 0×0 box at those widths.

`coarse-pointer adaptation › desktop density is untouched` additionally pins the fine-pointer values: ctx toggle 34px, Invite 28px, composer attach 34px, unread marker 20px, composer font 13.5px.

## 10. Certification results

### 10.1 Scoped suites

| Suite | Result |
| --- | --- |
| `switchboard-responsive-parity.spec.ts` (new) | **134 passed** — 98 evidence frames + 36 assertions |
| Switchboard presentation/view-model contracts (15) | **all pass** |
| All Channel Hub frontend contracts (32) | **all pass** |
| axe scans, `.sbw` at 1024 / 768 / 390 / 320, closed and with a context surface open | **0 serious, 0 critical** |
| eslint on changed sources | clean |
| `vite build` (production) | **built** |
| Bundle isolation | `dist` has exactly one HTML input; no `FIXTURE_ONLY` / harness / scene / fixture symbol reaches `dist`; the parity tokens do ship in the production CSS |

### 10.2 Assertions proved

- desktop baseline did not regress (§9);
- no horizontal overflow at any of the seven targets across three scenes each;
- no clipped focus ring — the ribbon scroller now gives the 4px ring ≥4px of clearance on both edges;
- no covered controls — the modal close is hit-testable at 1024/768/390/320;
- touch targets meet the accepted 44px floor (painted box ∪ hit-area pseudo);
- typography roles match canonical desktop semantics, and no rendered compact-band text falls back to a non-token face;
- canonical colour tokens resolve correctly at every band;
- selected/unread/private/disabled/error remain shape- and text-bearing, never colour-only;
- focus containment and restoration remain valid (R6A/R6B modality suites);
- reduced motion removes the pane and scrim animations immediately;
- no hidden desktop-only affordance is required to complete an action;
- layout architecture and region ordering unchanged (§8).

### 10.3 Pre-existing failures (isolated, NOT caused by this closure)

| Failure | Evidence it is pre-existing |
| --- | --- |
| `switchboard-r3a` › *removed message renders a content-free tombstone* — expects `.sbw-node-preview` count 0, gets 2 | `.sbw-node-preview` is emitted **only** by `SwitchboardChannelNode.jsx`, which was already dirty at baseline (+111/−65: the owner's R7/R8 inline-stream card). The assertion predates the inline stream and now over-matches any channel with a safe preview line. Not touched by this closure. |
| `switchboard-r6b` › *20 unmount/remount cycles* — 181 render commits vs a ≤160 budget | Reproduced at **exactly 181** with the pristine `HEAD` versions of all five files this closure edits restored in place. Owner's in-flight shell/context rework. |
| `switchboard-r6a` › *channel change while context is open closes it* — expects `.sbw-context` count 0 | `SwitchboardShell.jsx` (owner-dirty, untouched here) now documents the opposite behaviour in source: "Switching BETWEEN channels keeps the surface open and re-scopes it." The assertion encodes the superseded rule. |
| `switchboard-r3a` › *room collapse animates smoothly* | Passes in isolation; fails only under full-file parallelism. Timing-flaky (samples a transition at a fixed 90ms). |

None of these four touch a file this closure edited, and none concern tablet/phone presentation. They belong to the owner's uncommitted R7/R8 reconstruction and are left for that scope rather than weakened here.

## 11. Parallel ownership proof

- Files edited by this closure: 7, all under `rora-frontend/src/blocks/features/channel-hub/switchboard/**` plus one new spec and this report.
- Codex-owned paths (`backend-logic/**`, `shared/**`, `channel-hub/profile/**`, `verseNav.jsx`, `verseController.js`, `actionSheetBlock.jsx`, Design Studio / Shape Contract / Config Core, migrations, SQL): **zero edits**.
- `selfVerseCommandLauncher.css`: **read only.** Recorded as dependency **D-LAUNCHER** — that file hard-codes `--sbw-mast-h`, `--sbw-island-inset`, `--sbw-control-island-w` and `--sbw-mast-launcher-gutter*` as literals because a `position: fixed` puck cannot read `.sbw`-scoped custom properties. This closure therefore changed **none** of those four tokens. The phone mast grew ~5px from the two-line identity, which is below the puck's 8px top inset and cannot collide.
- No reset, clean, stash, checkout, rebase, amend or broad stage was performed. One temporary in-place experiment restored `HEAD` copies of five owned files to isolate the R6B budget failure; all five were restored from a saved copy immediately afterwards and verified.
- Opus-unique dev-server port `4191`, Opus-unique evidence path, and no other agent's evidence was deleted or regenerated.

## 12. Verdict

**SCOPED_GREEN** for every Checkpoint B condition:

- every `PARITY_CHANGE_REQUIRED`, `SHARED_TOKEN_DRIFT`, `HARDCODED_RESPONSIVE_LITERAL` and `UX_PARITY_DEFECT` in the §4 ledger is resolved;
- intentional responsive differences (L-15…L-19) are preserved and polished;
- no layout reconstruction;
- the desktop visual baseline is stable;
- tablet and phone now belong to the same recipe generation as the canonical desktop;
- scoped tests and evidence are green;
- no Codex-owned path was touched.

### Residual risks

1. **L-22 — breakpoint-invariant font drift.** `.sbw-node-topic` / `-author` / `-preview` / `-quiet` / `-tomb-text` render in the UA fallback (Arial) because the node card is a `<button>` and buttons do not inherit `font-family`. This is **identical on desktop and phone**, so it is not a parity defect, and correcting it would move the accepted desktop baseline. Recommended as a separate, owner-authorised one-line fix (`font-family: var(--sbw-font-body)` on `.sbw-node`).
2. **L-20 — tablet loses the "a private channel exists here" signal.** The ribbon lists navigable channels only, and 620–999 has no wall. Restoring it would change what the tablet navigation *is* (locked architecture).
3. **L-21 — the Floor-home guide copy** ("The wall keeps the rest of the community in view") is false at 620–999, where no wall exists. Product copy, left unchanged.
4. **Unread marker hit area on touch** is 44×44 via an outward hit ring on a 28px pill; the card's head row yields a matching 34px corner so it cannot steal taps meant for the card. Worth an owner eye on a real device.
5. The four pre-existing failures in §10.3 remain open in the owner's / R7-R8 scope.

### Authorisation statement

**No commit, no push, no deployment, and no branch operation was performed.** No DS-R5 contract, Design Studio registration, backend change, profile edit, migration or SQL was authored or applied.

### Parallel integration

The counterpart report `channel-hub-profile-logical-resource-closure-report.md` is already **SCOPED_GREEN / PARALLEL_INTEGRATION_PENDING**, so this closure is the second finisher and ran the combined gate. Result:
`docs/reports/self-verse-variant-layer/channel-hub/channel-hub-pre-dsr5-parallel-integration-gate.md`

## 13. Evidence index

`docs/reports/self-verse-variant-layer/channel-hub/responsive-parity-evidence/`

| Set | Frames | Naming |
| --- | --- | --- |
| Post-closure matrix | 77 | `<state>-<target>.png` for the 11 required states × 7 targets |
| Post-closure context surfaces | 21 | `ctx-{people,material,reference}-<target>.png` |
| Pre-closure baseline | 139 | `before/…` — the same fixtures rendered before any edit, including the interaction states (`before/ctx-*`, `before/floor-*`, `before/focus-*`, `before/loading-*`) |

Targets: `1440`, `1280`, `1024`, `768`, `zoom_200` (200%-zoom phone-equivalent), `390`, `320`.

The headline before/after pairs:

| Defect | Before | After |
| --- | --- | --- |
| Phone startup skeleton | `before/loading-390.png` (332px wall + 58px stage sliver) | `loading-390.png` |
| Tablet startup skeleton | `before/loading-768.png` (promises a wall this band never renders) | `loading-768.png` |
| Offline invisible on the phone Floor | `before/offline-390.png` | `offline-390.png` |
| Typed denial invisible on the phone Floor | `before/denied-503-390.png` | `typed-denial-390.png` |
| Phone sheet escaping the shell | `before/ctx-people-390.png` | `ctx-people-390.png` |
| Tablet modal with no scrim | `before/ctx-people-768.png` | `ctx-people-768.png` |
| Ribbon in Arial without kind/policy signage | `before/overview-768.png` | `default-overview-768.png` |
| Truncated domain identity | `before/overview-390.png` (`Fixture Vers…`) | `default-overview-390.png` |
