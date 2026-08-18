---
doc_key: empty_state_activation_report
title: First-Run and Empty-State Activation Report
date: 2026-08-18
status: fixed
scope: presentation-only
---

# First-Run and Empty-State Activation Report

## Outcome

All nine Reader, Showcase, and Channel Hub layouts now have a native first-run composition for zero content. Each composition has a distinct owner and visitor posture, uses real generated identity or structural material, exposes one owner activation action, and returns to the established populated layout at one and two items.

The stopping condition in `docs/parking2.md` is met: every layout scores 16/16 after no more than two implementation/refinement passes, with no criterion at zero.

Status summary:

- **Fixed:** all nine owner-zero states; all nine visitor-zero states; one-item and two-item transitions; duplicate first-run controls; Reader visitor setup leakage; Reader scroll focusability; responsive containment; Channel responsive-band drift; evidence generation.
- **Partially fixed:** none.
- **Deferred:** none.
- **Audit mismatch, fixed during this pass:** Promenade and Cabinet already had strong prepared-space compositions, but the surrounding shell still exposed standing New/Share actions beside the contextual first action. The prior composition was preserved and the duplicate-action condition was corrected.
- **Backend/contract change required:** none. No backend, Shape Contract, compiler, Config Core, Design Studio, Resource Core, layout registry, permission, or request behavior was changed.
- **Brief mismatch:** none encountered.

## Audit baseline

The worktree was already dirty when this pass began. In particular, Showcase Promenade and Cabinet contained an in-progress/complete prepared-hall and prepared-catalogue empty-state pass plus evidence. Those layout-native compositions were audited and retained rather than rebuilt. Home Rail still used the generic canonical empty panel. Reader layouts shared generic absence language/geometry, and Channel Hub treated generated rooms/channels as sufficient “content,” so a newly generated but silent Verse did not receive a true first-run composition.

Unrelated concurrent changes under `backend-logic/**`, the translation layer, `rora-frontend/src/pages/VerseGenerateFlow.jsx`, settings/generation files, and the parking documents were left untouched by this work.

## Implementation by layout

### Reader

Shared Reader changes:

- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx` now seeds setup-task celebration only after owner authority and Reader projections have settled. This prevents an async identity load from looking like a completed task and prevents owner setup copy from appearing in visitor first-run states.
- `rora-frontend/src/blocks/features/reader/presentation/ReaderLayoutUnavailable.jsx` and all three roots make `.rd-scroll` a named, keyboard-focusable scroll region.
- `rora-frontend/src/verse-reader.css` adds the shared first-run label primitive; each layout stylesheet owns its own composition and responsive rules.

Per layout:

- **Ink Archive** — `ReaderInkArchiveRoot.jsx`, `verse-reader-ink-archive.css`: an opening leaf and prepared filing folder; the real archive description; generated topic presets labelled “Suggested filing · rename or ignore”; owner action “Publish the first work”; visitor copy remains quiet and non-directive.
- **Reading Room** — `ReaderReadingRoomRoot.jsx`, `verse-reader-reading-room.css`: a reserved reading desk, empty desk plane, and standing suggested index; owner action “Publish the first work”; visitor sees a room waiting for its curator rather than setup instructions.
- **Broadsheet** — `ReaderBroadsheetRoot.jsx`, `verse-reader-broadsheet.css`: an Edition Zero lead, folio/column structure, and suggested desks; owner action “Publish the first work”; the duplicate empty catalogue is removed at true zero.

All three suppress the general Reader checklist and standing New/Share controls at true zero. One and two works use the existing populated branches without alternate data or service behavior.

### Showcase

Shared Showcase changes:

- `rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx` suppresses the general onboarding rail when zero works make the layout-native first-run composition authoritative.
- `rora-frontend/src/blocks/features/showcase/presentation/ShowcaseLayoutParts.jsx` remains the shared absence-state semantic seam used by the alternative layouts; it does not impose a shared visual placeholder.

Per layout:

- **Home Rail** — `ShowcaseHomeRailRoot.jsx`, `verse-showcase.css`: replaces the dashed generic empty panel with a prepared wall route and three honest structural stops (wall identity, works rail, series rooms). It uses the real wall identity and exposes “Hang the first work” only to publishers.
- **Exhibition Promenade** — `ShowcasePromenadeRoot.jsx`, `verse-showcase-promenade.css`: preserves the already-present prepared exhibition hall, hanging rail, empty frames, and vacant promenade. This pass removes competing standing New/Share controls and the optional secondary empty-state action at true zero.
- **Catalogue Cabinet** — `ShowcaseCabinetRoot.jsx`, `verse-showcase-cabinet.css`: preserves the already-present unfilled catalogue sheet and real front matter. This pass removes competing standing New/Share controls and the optional secondary empty-state action at true zero.

The empty frame and ruled sheet are structural architecture, not fake works: they contain no title, image, creator, count, or activity. At one and two works, all three layouts return to their existing work cards, rails, lead handling, and catalogue records.

### Channel Hub

Shared Channel changes:

- `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubPresentationModel.js` derives `quietStart` from projected message/activity material, not from generated readable channels. Generated rooms and channels are structure; they no longer falsely imply conversation.
- `rora-frontend/src/blocks/features/channel-hub/presentation/__harness__/ChannelHubLayoutsHarnessApp.jsx` adds fixture-only one-activity and two-activity scenes for both actors. No production fixture, envelope, or contract changed.

Per layout:

- **Switchboard** — `switchboard/SwitchboardLayoutRoot.jsx`, `SwitchboardStage.jsx`, `SwitchboardWall.jsx`, `switchboard.wall.css`: a native Suggested Floor plus a quiet central stage. Generated channel structure is explicitly labelled suggested; the sole owner action uses the existing Verse setup command.
- **Stage Forward Rail** — `presentation/layouts/stageRail/StageRailLayoutRoot.jsx`, `stageRail.css`: a stage-line routing diagram and suggested room runway. Zero activity gets “Route the first conversation”; one/two activities resume the existing digest and rail.
- **Community Map** — `presentation/layouts/communityMap/CommunityMapLayoutRoot.jsx`, `communityMap.css`: a ground-plan/compass composition over the real generated room/channel map, with “suggested structure” labelling. The new composition uses the established `619.98px` phone band; no independent semantic breakpoint remains.

All three hide standing Invite/Create/Setup duplicates at quiet zero. Visitors see the same real structure without owner guidance or creator controls.

## Honesty and generated material

- No production branch fabricates a work, image, post, message, member, avatar, count, or activity.
- Reader uses the real archive name, description, curator framing, and generated topic presets. Presets are labelled as suggestions the owner may rename or ignore.
- Showcase uses the real wall/artist identity. Its empty frames and catalogue rules are explicitly decorative structure and hidden from assistive technology where appropriate.
- Channel Hub uses the real Verse identity and generated room/channel envelopes. Those names are marked as suggested structure and do not close `quietStart` until projected message/activity material exists.
- Synthetic one/two-item material exists only in visual harness code and is labelled fixture-only/non-production.

## Rubric and refinement log

Legend: **L** layout-native, **A** single action, **O** ownership, **H** honesty, **V** visitor dignity, **N** near-zero grace, **D** doctrine, **X** accessibility. Each vector is in that order, with each criterion scored 0–2.

| Layout | Pass | Score | Vector | Evidence / criterion that motivated the next pass |
|---|---:|---:|---|---|
| Ink Archive | Audit | 10 | 0/1/2/2/1/1/2/1 | Shared placeholder posture; duplicate setup affordances; scroll owner not keyboard focusable. |
|  | Native pass | 14 | 2/2/2/2/1/2/2/1 | Axe found `.rd-scroll`; screenshot review found setup-completion copy leaking into the quiet visitor state. |
|  | Refinement | **16** | 2/2/2/2/2/2/2/2 | Named focusable scroll region, settled-owner celebration gate, no shell CTA duplication. Stop. |
| Reading Room | Audit | 10 | 0/1/2/2/1/1/2/1 | Generic absence inside a strong shell; standing Share and setup UI competed with activation. |
|  | Native pass | 14 | 2/2/2/2/1/2/2/1 | Same shared scroll and visitor setup-toast defects found by cross-layout review. |
|  | Refinement | **16** | 2/2/2/2/2/2/2/2 | Quiet visitor phone capture, exact one owner CTA, accessible scroll owner. Stop. |
| Broadsheet | Audit | 10 | 0/1/2/2/1/1/2/1 | Generic empty catalogue did not use edition/folio grammar. |
|  | Native pass | 14 | 2/2/2/2/1/2/2/1 | Shared visitor toast and bounded-scroll focus remained. |
|  | Refinement | **16** | 2/2/2/2/2/2/2/2 | Edition Zero plus quiet visitor and verified one/two-work transition. Stop. |
| Home Rail | Audit | 12 | 0/1/2/2/2/1/2/2 | Generic dashed panel; no rail-native prepared state. |
|  | Native pass | 15 | 2/1/2/2/2/2/2/2 | Nine-up exposed sidebar/compact New/Share controls beside “Hang the first work.” |
|  | Refinement | **16** | 2/2/2/2/2/2/2/2 | True-zero wall tools and compact Share are suppressed for both actors. Stop. |
| Exhibition Promenade | Audit | 15 | 2/1/2/2/2/2/2/2 | Prepared hall already complete; lintel New/Share and secondary empty action competed with the contextual CTA. |
|  | Integration refinement | **16** | 2/2/2/2/2/2/2/2 | One contextual action; prepared hall preserved. Stop. |
| Catalogue Cabinet | Audit | 15 | 2/1/2/2/2/2/2/2 | Prepared catalogue already complete; mast New/Share and secondary empty action competed with accession CTA. |
|  | Integration refinement | **16** | 2/2/2/2/2/2/2/2 | One contextual action; unfilled catalogue preserved. Stop. |
| Switchboard | Audit | 12 | 1/1/2/2/1/1/2/2 | Generated channels made the floor look populated and duplicated setup controls. |
|  | Native pass | **16** | 2/2/2/2/2/2/2/2 | Activity-sensitive quiet start, Suggested Floor, owner/visitor split, one/two activity verified. Stop. |
| Stage Forward Rail | Audit | 12 | 1/1/2/2/1/1/2/2 | Quiet floor used populated digest grammar and did not distinguish scaffolding from activity. |
|  | Native pass | **16** | 2/2/2/2/2/2/2/2 | Native route/runway, suggested-room labels, and clean populated transition. Stop. |
| Community Map | Audit | 12 | 1/1/2/2/1/1/2/2 | Map structure existed, but no intentional quiet gathering posture. |
|  | Native pass | 15 | 2/2/2/2/2/2/2/1 | Responsive contract found a new `760px` CSS-only boundary not present in the shared band vocabulary. |
|  | Band refinement | **16** | 2/2/2/2/2/2/2/2 | Boundary changed to established `619.98px`; contract 80/80 and visual matrix passed. Stop. |

## Evidence

- [Nine-up owner-zero comparison](./empty-state-activation-evidence/owner-zero-nine-up.png)
- [All 108 zero/one frames](./empty-state-activation-evidence/frames/)

The frame set contains, for every layout:

- desktop 1440×900, tablet 768×1024, and phone 390×844;
- owner and visitor;
- zero content and one item/activity.

The nine-up is deliberately ordered Reader, Showcase, Channel Hub. The silhouettes remain distinct: leaf/folder, desk, folio; rail, hall, catalogue; switchboard, runway, map. No shared placeholder composition survives across recipes.

Two-item behavior is verified separately for all nine layouts and both actors at desktop. Reader asserts both titles are visible; Showcase asserts both work identities are mounted; Channel Hub uses two real fixture activity envelopes and asserts the first-run branch is absent. All assert horizontal containment.

## Verification

Final successful checks:

- `npx playwright test tests/visual/empty-state-activation.spec.ts --grep 'Reader:' --reporter=line` — 1 passed; 36 final frames plus six axe scans.
- `npx playwright test tests/visual/empty-state-activation.spec.ts --grep 'Showcase:' --reporter=line` — 1 passed; 36 final frames plus six axe scans.
- `npx playwright test tests/visual/empty-state-activation.spec.ts --grep 'Channel Hub:' --reporter=line` — 1 passed; 36 final frames plus six axe scans.
- `npx playwright test tests/visual/empty-state-activation.spec.ts --grep 'two items' --reporter=line` — 1 passed; all nine layouts, owner and visitor.
- `npx playwright test tests/visual/empty-state-activation.spec.ts --grep 'comparison sheet' --reporter=line` — 1 passed; reproducible nine-up generated from final captures.
- `npx playwright test tests/visual/reader-layouts.spec.ts tests/visual/showcase-layouts.spec.ts --grep 'below 980|Promenade is art-first' --reporter=line` — 2 passed; modal focus containment, Escape close, exact trigger restoration, and destination focus.
- `node src/blocks/features/channel-hub/presentation/__tests__/channelHubLayoutRegistry.contract.mjs` — 80 passed, 0 failed.
- `node src/blocks/features/channel-hub/switchboard/__tests__/focusContainment.contract.mjs` — 15 passed, 0 failed.
- `npm run build` — passed (Vite, 2407 modules). Existing large-chunk warnings remain.
- Focused ESLint over all changed production components — 0 errors; three pre-existing `react-refresh/only-export-components` warnings in Channel layout roots.
- `git diff --check` — passed.

The new visual contract also checks, on every zero frame, that the native first-run hook is present, the generic setup slab is absent, owner/visitor action counts are correct, duplicate New/Share controls are absent, Reader task toasts are absent, and the document/layout root does not overflow horizontally. Axe runs at owner desktop and visitor phone for each of the nine layouts: 18 scans total, with no serious or critical violations.

## Files added for this pass

- `rora-frontend/tests/visual/empty-state-activation.spec.ts` — reproducible 108-frame matrix, axe/containment/action assertions, two-item contract, and comparison-sheet generation.
- `docs/reports/empty-state-activation-evidence/` — final frames and owner-zero nine-up.
- `docs/reports/empty_state_activation_report.md` — this report.

Existing visual support changed alongside it:

- `rora-frontend/tests/visual/reader-layouts.spec.ts` now expects each Reader layout's native first-run hook instead of the removed generic empty panel.
- `rora-frontend/tests/visual/showcase-layouts.spec.ts` now asserts Home Rail's prepared route and keeps canonical/alternative isolation checks current.
- `rora-frontend/tests/visual/showcase-polish.fixture.ts` waits for the native empty composition and no longer waits for Share in the intentionally quiet visitor-zero branch.
