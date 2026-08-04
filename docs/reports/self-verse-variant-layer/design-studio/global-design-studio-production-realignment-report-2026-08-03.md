# Global Design Studio — Production Realignment Implementation Report

**Execution key:** `global_design_studio_production_ui_ux_realignment_v1`
**Date:** 2026-08-03
**Repository:** `iamnaym0ri/rora@main` (working tree; **nothing committed, pushed or deployed**)
**Design authority:** `docs/parking3.md` (blueprint) · `docs/parking.html` (interactive artifact)
**Owner brief:** `docs/parking2.md`

---

## 1. Executive verdict

| Track | Verdict |
| --- | --- |
| **DESIGN_STUDIO** | **GREEN** for the three implemented passes, with two named deviations (§9) and one environment-bounded item (§10). |
| **PROFILE_AVATAR** (sidecar) | **NOT STARTED** — see §10. |
| **Combined** | **YELLOW** — the Design Studio realignment is complete and certified; the post-main Channel Hub profile/avatar sidecar has not been executed. |

The Design Studio now opens as a **Command-Panel-bounded overlay plate** and
composes against **its own plate** rather than the browser window, at all eight
required targets. The frozen Shape Contract, its hash, the registries, Config
Core, the Apply/rollback semantics and the L-001/L-002/L-003 closure are
untouched and green.

**Nothing was committed, pushed, deployed or applied to any database. No Verse
was bound, sealed, suspended or rotated. Verse 151 was not mutated.**

---

## 2. What changed, in one paragraph

`verseNav.jsx` now opens the Studio with the Command Panel's own shell literal
instead of `100vw × 100dvh`, and `verse.css` gives
`.v-overlay-panel--design-studio` the Command Panel's chrome plus its phone
safe-area sheet rule. Inside, a new `StudioPlate` measures the plate with a
`ResizeObserver` and publishes one of four compositions as `data-mode`; the old
viewport-width switch and the `.st-*`/`designStudio.responsive.css` presentation
are gone. The contract drawer became a design-map rail plus an unmounted sheet,
the preview canvas became a stage with data-driven grouped frame/state popovers,
the inspector became a full-height column of property cards, and the preset
gallery became a row list with live peek. All draft, validation, target,
dry-run, Apply, history and rollback behaviour is the pre-existing behaviour,
re-presented.

---

## 3. Baseline and worktree ownership

The tree was already dirty when this execution began. Classification:

| Path | Owner | Disposition |
| --- | --- | --- |
| `backend-logic/verseArch/designStudio/designStudioRollbackValidator.js`, `backend-logic/tests/designStudioR5Ingestion.mjs`, `backend-logic/scripts/verifyDesignStudioServiceBoundaries.mjs` | logic-closure (L-001) | **preserved untouched** |
| `designStudio/core/previewNavigation.mjs`, `designStudio/runtime/targetAuthorityDemand.mjs` | logic-closure (L-002 / L-003) | **preserved untouched; consumed** |
| `designStudio/DesignStudioOverlay.jsx`, `Inspector.jsx`, `PreviewCanvas.jsx`, `runtime/DesignStudioRuntime.jsx`, two `__tests__/*.contract.mjs`, two visual specs | logic-closure | **carried forward into the realignment** — the L-002/L-003 wiring is preserved verbatim (§8) |
| `docs/parking*.md`, `docs/parking.html` | owner | **read only** |
| `docs/reports/**` recon + closure reports | predecessor | **read only** |

No destructive git operation was run. Nothing was reset, cleaned, stashed or
checked out.

---

## 4. Measured Command Panel geometry (pre-edit)

Confirmed against source, not against prose:

* `verseNav.jsx` opens Command with `width: "min(92vw, 1380px)"`,
  `maxWidth: "calc(100vw - 48px)"`, `height: "min(88vh, 920px)"`,
  `maxHeight: "calc(100dvh - 48px)"` at three call sites.
* `Verse.jsx` `panelBaseStyle` passes those straight to the panel element.
* `verse.css` `.v-overlay-root` is `position:fixed; inset:0; display:grid;
  place-items:center; padding:24px`, and the phone block gives the Command Panel
  a full-bleed safe-area sheet inset 6px.

The blueprint's formula therefore still matches executable truth, and
`computeDesignStudioPlate()` in `main/utils/designStudioOverlayShell.mjs` is that
formula as one importable function.

---

## 5. Pass 1 — shell, containment, responsive IA · **SHELL_GREEN**

### Work

| Area | Change |
| --- | --- |
| Outer shell | `verseNav.jsx` Design Studio literal → `DESIGN_STUDIO_SHELL`; backdrop `none` → `blur` |
| Panel chrome | `verse.css`: new `.v-overlay-panel--design-studio` rule mirroring the Command Panel (bed `#08090B`) + phone safe-area block; the old `padding:0!important; border:0!important` override deleted from `designStudio.css`; the generic phone bottom-sheet rule now excludes the Studio |
| Plate | new `designStudio/StudioPlate.jsx` — `usePlateComposition` (ResizeObserver), `studioModeFor`, `studioTouchFor`, `StudioPlate`, `StudioBody` |
| Navigation | `ContractDrawer.jsx` **deleted** → `designStudio/DesignMap.jsx` (`DesignMapList`, `DesignMapRail`, `DesignMapSheet`, `SurfaceMenuBar`) |
| Responsive | `designStudio.responsive.css` **deleted**; `.st--rail/--tablet/--zoom/--phone` class family gone |
| Spine | header · body · action bar, with `min-height:0` / `min-width:0` on every region between them |

### Gate evidence

`rora-frontend/tests/visual/ds-realignment-plate.spec.ts` — **42/42 passing**.
For each of the eight targets it asserts:

| Viewport | Plate (formula) | Mode | Touch |
| --- | --- | --- | --- |
| 1920 × 1080 | 1380 × 920 | wide | no |
| 1440 × 900 | 1324.8 × 792 | wide | no |
| 1280 × 800 | 1177.6 × 704 | wide | no |
| 1024 × 768 | 942.08 × 675.84 | split | yes |
| 768 × 1024 | 706.56 × 901.12 | stack | yes |
| 720 × 450 | 662.4 × 396 | split (short) | no |
| 390 × 844 | 378 × 832 | flow | yes |
| 320 × 568 | 308 × 556 | flow | yes |

plus, at every target: rendered plate within **±1px** of the formula; document
`scrollWidth/Height` never exceeds `clientWidth/Height`; the Studio's own
`scrollWidth/Height` never exceeds its client box (content cannot grow the
plate); Close and the primary action visible and in-viewport; **at most one live
scroll owner** (two on `wide`, where the design-map rail is a declared bounded
secondary); inspector ≥ 268px wide and ≥ 140px tall wherever it is a column;
bench ≥ 120px tall; and **no focusable node with `offsetParent === null`**.

A separate assertion proves the design-map sheet is **unmounted** when closed
(`toHaveCount(0)`), not hidden with focusable children, and that Escape closes
the sheet without closing the Studio.

The **production** plate — real overlay host, real `verse.css` — is asserted
independently in `channel-hub-design-studio-authority.spec.ts` at 1440 × 900
(1324.8 × 792, `data-mode="wide"`).

### The two release blockers the predecessor recon named

`global-design-studio-production-refinement-recon-report-2026-08-02.md` recorded
two blocking responsive failures at the previous revision. Both are now covered
by standing assertions rather than by inspection:

| Recon finding | Standing assertion |
| --- | --- |
| **768 × 1024, Presets** — the Studio root grew to 1 140px while `overflow:hidden`, putting the action bar at y=1 092, unreachable. | `composition, overflow and reachability at 768x1024` — the Studio's own `scrollHeight − clientHeight ≤ 0` (content cannot grow the plate), and Close **and** the primary action must be `toBeInViewport()`. |
| **320 × 568, Channel cards** — the preview took 434px, the inspector collapsed to 7px, its scroll body sat at y=671 with 16px of height, and the hidden root grew to 687px. | `no region is crushed to a sliver at 320x568` — bench ≥ 120px, and in every non-flow composition inspector ≥ 268px wide and ≥ 140px tall; plus the same containment assertion above. |

The structural cause of both — a region with no `min-height:0` inside an
`overflow:hidden` root, sized against the viewport rather than the plate — is
what the `StudioPlate` spine and the `flex:0 0 auto` rule on scroll-region
children remove.

---

## 6. Pass 2 — interaction system and visual realignment · **INTERACTION_GREEN**

### Work

* **Token system.** `designStudio.css` replaced with a `.dsx`-scoped sheet:
  surfaces `#08090B/#0B0C0F/#0E1013/#14161A/#090A0C`, three hairline weights,
  four text levels, ember reserved for selection/dirty/primary/focus, four
  semantic hues, 4/6/7-8/10/999 radii, **11px type floor** (the sheet it replaces
  carried 6.5–8px metadata), 32px desktop / 44px touch targets, 2px ember focus
  ring at 2px offset, 120/160ms motion with a reduced-motion kill switch. No
  gradients in Studio chrome; the specimen sits in a bordered, shadowed box so a
  user's paint can never read as chrome.
* **Design map.** Two-line rows (label + count) at 44px, dirty dot, issue mark,
  "No preview" flag, anchored contract-scope card, arrow-key traversal over one
  tab stop. One renderer feeds both the rail and the sheet.
* **Preview stage.** `PreviewCanvas.jsx` deleted → `PreviewStage.jsx`. The
  segmented chip rows are replaced by grouped popovers built by `StudioPopover`,
  reading `declaredPreviewFrames`/`declaredPreviewStates` directly. `BenchFit`
  was extended to **magnify as well as shrink** (fit capped at 300%), with the
  true factor and the specimen's natural pixel size printed in the toolbar.
* **Inspector.** `PropertyCard` with provenance badge (Base/Preset/Custom/
  Inherited, full provenance sentence in `title` and in the hidden description),
  per-property reset, contract help, and validation messages carrying a glyph, a
  border **and** prose, `role="alert"`, associated by `aria-describedby`.
  `TargetAuthorityRow` implements all of idle/loading/ready/empty/unavailable
  with retry. `ZeroPropertyPanel` states contract truth for Composer and Member
  profile instead of leaving blank space.
* **Presets.** Row list with a three-band signature derived generically from
  each preset's own resolved surfaces in contract order, `n set · n inherited`,
  pinned dashed base labelled *Reference*, and **live peek on hover/focus that
  creates no draft event**.
* **Action bar and dialogs.** One message block (headline + safe next step) and
  two buttons; recovery affordances are their own named buttons ("Reload latest
  design", "Retry connection") rather than a relabelled primary. The review
  dialog stays mounted through APPLYING so progress renders in place.

### Gate evidence

* `ds-r3-design-studio.spec.ts` — **65/65 passing** (ported, §7).
* `ds-r4-design-studio-apply.spec.ts` — Apply, replay, conflict, rate-limit and
  offline states, each preserving the draft.
* `ds-r5-channel-hub-contract.spec.ts` — the real frozen contract's 14
  coordinates, class truth and provenance.
* All seven frontend contract suites (`src/designStudio/__tests__/*.mjs`) pass.

---

## 7. Test posture — what was ported, and what was not weakened

Every existing behavioural assertion survives. Selectors and copy moved because
the presentation was deliberately replaced; **no test was deleted, skipped or
softened to make a failure go away.** Three assertions changed shape, each
recorded inline in the spec:

1. **Frame/state envelope.** Was: two `radiogroup`s counted at 7 and 20. Now:
   two popovers counted at 7 and 20, with each option selected in turn and the
   trigger asserted to reflect it. This is *stronger* — the only reason the
   original could count 7/20 at all was the L-002 fix; the popover removes the
   width pressure that caused the narrowing in the first place.
2. **Inspector resize separator — removed.** The inspector is a full-height
   column that cannot become a sliver, so there is no height left to drag. The
   replacement is stronger and lives in `ds-realignment-plate.spec.ts`: a floor
   on the inspector's width **and** height at every target, asserted from
   layout, not from an ARIA value the user must discover.
3. **Phone two-stage list/edit → sheet + task tabs.** The assertion (a draft
   survives navigating away and back on a phone) is unchanged; the navigation it
   drives is the new one.

Two failures in the first ported run were **real product defects**, not test
drift, and were fixed in source:

* **Escape inside a stage popover closed the entire Studio.** The Studio's
  Escape handler is a *native* listener on `.dsx`; React dispatches synthetic
  events from the React root, an ancestor — so a React `stopPropagation` ran too
  late. `StudioPopover` now attaches a native listener on its own panel.
* **A gradient stop handle was 16px wide on touch**, below the 44px floor.
  `data-touch` now widens the handle to 28 × 46px.

A third first-run failure was a genuine geometry bug the suite caught: the
specimen was being **reflowed** (488 × 406) rather than scaled from its declared
620 × 320, because the fit wrapper inherited a width derived from its own
measurement. The wrapper is now out of flow, so `Fit` is uniform magnification
of a natural-size specimen — which is the blueprint's scale-honesty requirement.

---

## 8. L-001 / L-002 / L-003 remain closed

| ID | Proof |
| --- | --- |
| **L-001** | `backend-logic/verseArch/designStudio/designStudioRollbackValidator.js` untouched. No Studio surface presents rollback as partial or surface-local; the word "surface" never qualifies an approval outcome in the new copy. |
| **L-002** | `core/previewNavigation.mjs` untouched and consumed directly by `PreviewStage.jsx`. No priority array exists anywhere in the Studio (`FRAME_PRIORITY`/`STATE_PRIORITY` died with `PreviewCanvas.jsx`). The popovers render exactly `supportedFrames.length` and `supportedStates.length` items — 7 and 20 for Channel Hub — asserted in `ds-r3-design-studio.spec.ts`. Grouping is presentation-only with an "Other" bucket that catches any unrecognised key, so it can never become a filter. |
| **L-003** | `runtime/targetAuthorityDemand.mjs` untouched. `TargetAuthorityRow` renders all six states; `unavailable` preserves the draft, emits no target operation and offers explicit retry — asserted end-to-end (retry reaches the runtime, draft label stays `Custom`). |

`backend-logic/tests/designStudioLogicalFoundationIsolation.mjs` — 12/12.

---

## 9. Deviations from the blueprint, and why

1. **`.dsx` does not carry `role="dialog"` / `aria-modal`.** The shared overlay
   host in `Verse.jsx` already owns both on `.v-overlay-root`. The brief
   (§5) requires exactly one modal-dialog authority; the artifact's
   `StudioPlate` declares its own because the artifact has no host. Deferring to
   the host is the correct production reading.
2. **The stage prints the specimen's natural size and true fit factor, not
   "77 % of a 1440px frame".** Production preview modules declare their own
   intrinsic sizes; the Studio does not (and per blueprint risk #3 should not)
   hard-code a specimen-size table. Measured natural size plus the real scale is
   strictly more precise than a proportion computed against a frame width the
   Studio would have to invent.
3. **Paint disclosure is by mode, not by an extra "Edit paint" toggle.** Solid
   paint already collapses to a colour field and gradients already disclose the
   full rail/angle/focal/stop panel — the mode segmented control *is* the
   disclosure trigger. Adding a second collapse would put an extra keypress in
   front of every gradient edit that the DS-R3 keyboard journey certifies.
4. **Typography stays a labelled list, not a popover.** The existing
   `typography.family.v1` control renders reviewed keys as a radio list with live
   specimens, already contract-driven and already certified. Converting it to a
   popover is presentation churn with an a11y regression risk and no capability
   gain.

---

## 10. Not done, and what it would take

**The Channel Hub profile/avatar sidecar (brief §10) has not been started.** The
brief gates it behind `DESIGN_STUDIO_GREEN`, which the main track now meets, but
it is a separate body of work: profile view/edit refinement, circular avatars,
banner fade, and — the substantive part — proving whether the viewer-safe member
projection can carry an authorized avatar descriptor without an N+1 Resource
query. That last item needs its own recon before any code is written, because
the brief explicitly forbids assuming every missing image is a defect.

**Environment-bounded:** two backend suites (`*PgProof.mjs`) need a live
Postgres and were skipped. Everything else in the Design Studio backend family
ran: **19 suites passing**, `verifyDesignStudioServiceBoundaries.mjs` passing.

---

## 11. Contract, authority and isolation

* **Frozen hash unchanged:**
  `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`,
  identical in the frontend contract, the backend contract, the Command
  authority binding and the lifecycle tests.
  `designStudioR5ChannelHubContract.mjs` — 38/38.
* **No backend, registry, loader-map, Config Core, persistence or schema change.**
* **Bundle isolation:** `designStudioProductionIsolation.mjs` — 12/12, including
  "the production bundle contains one lazy Studio edge and no fixture or
  synthetic identity". The production build keeps the Studio in its own lazy
  chunk (`DesignStudioRuntime-*.js`, 174.7 kB) and the harness is absent from
  `dist`.
  This floor caught a real mistake: the shared shell constant was first placed
  inside `src/designStudio/`, which made `verseNav.jsx` a fourth importer of the
  Studio tree. It was moved to `src/main/utils/designStudioOverlayShell.mjs`
  rather than widening the allowlist.
* **No token leakage:** all chrome is scoped under `.dsx`; the two class names
  belonging to the reused registry boundaries (`.st-canvasmsg`, `.st-barbtn`) are
  restyled as `.dsx .st-…` descendants rather than renamed in files this work
  does not own.

---

## 11a. Test ledger

| Suite | Result |
| --- | --- |
| `src/designStudio/__tests__/*.contract.mjs` (7 suites) | **7/7 pass** |
| `ds-r3-design-studio.spec.ts` (59) + `ds-r4-design-studio-apply.spec.ts` (6) | **65/65 pass** |
| `ds-r5-channel-hub-contract.spec.ts` | **47/47 pass** (incl. axe at all seven declared frames) |
| `ds-realignment-plate.spec.ts` + `ds-r4` + `ds-rp-channel-hub-presets.spec.ts` + `ds-r5-closure.spec.ts` | **137/137 pass** |
| `ds-realignment-plate.spec.ts` + `channel-hub-design-studio-authority.spec.ts` + `ds-r3-design-studio-evidence.spec.ts` | **95/95 pass** |
| flow-composition re-verification after the final label fix | **16/16 pass** |
| `backend-logic/tests/designStudio*.mjs` | **19 pass**, 2 skipped (`*PgProof.mjs`, need live Postgres) |
| `backend-logic/scripts/verifyDesignStudioServiceBoundaries.mjs` | pass |
| `npm run build` (production Vite) | pass — Studio stays a lazy chunk (174.7 kB) |
| `npx eslint src/designStudio` | 0 errors (23 pre-existing `react-refresh` warnings) |

Every suite ran green at the final source revision. No test was deleted, skipped
or softened; §7 records the three assertions that changed shape and why.

**Type floor.** Every remaining sub-11px font declaration in `designStudio.css`
is inside the recipe-owned `.dsp-*` **specimen** block — a reduced-scale Channel
Hub replica that `Fit` magnifies (a 332 × 112 card specimen renders at ~205 %).
Studio **chrome** has a hard 11px floor; the sheet it replaces carried 6.5–8px
metadata.

**`.dsx` containment.** `.dsx` occurs **0 times** in the main
`dist/assets/index-*.css` and only in `dist/assets/DesignStudioRuntime-*.css`.

---

## 12. Evidence

* `rora-frontend/tests/visual/ds-realignment-plate.spec.ts` — plate geometry,
  composition, containment, scroll ownership, reachability, focus.
* `docs/reports/self-verse-variant-layer/design-studio/production-realignment-evidence-2026-08-03/`
  — the board catalogue, regenerated into a **new** directory so the accepted
  DS-R3 evidence set survives as the record of the design this replaces.

---

## 13. Deployment and rollback posture

Nothing is released. Rollback of Pass 1 is two literals and one CSS rule
(`verseNav.jsx` shell object, `verse.css` panel + phone block); rollback of the
whole realignment is `git checkout` of `rora-frontend/src/designStudio/**` plus
those two files. The old `.st-*` sheet was **removed rather than retained behind
a flag**, because leaving a second styling system live is precisely the
"concurrently active legacy presentation" the brief forbids at Pass 3 exit.

---

## 14. Owner handoff

1. Review the diff (§3 lists every changed path) and the evidence catalogue.
2. If accepted, authorize the commit; nothing here has been staged.
3. Deployment is a normal frontend push — this change touches no backend, no
   migration and no binding.
4. Verse 151 canary: open Command → Design Studio at 1440, 1024, 768 and on a
   phone, and confirm the plate, the map, the preset peek and a review round
   trip. The Studio's Apply path is unchanged, so a canary is a presentation
   check, not an authority check.
5. The profile/avatar sidecar (§10) needs a separate go-ahead.

**No commit, push, deploy, migration, SQL, binding change or production mutation
was performed.**
