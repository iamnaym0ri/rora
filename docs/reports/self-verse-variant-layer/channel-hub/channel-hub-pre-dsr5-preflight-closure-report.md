# Channel Hub — Pre-DS-R5 Preflight Closure Report

**Date:** 2026-07-31

**Execution key:** `channel_hub_pre_dsr5_preflight_closure`

**Branch / baseline HEAD:** `main` @ `ec6dadd9ef8b8ced2d880b692550cc1124613305`

**Final verdict:** **GREEN**

**Next owner input:** the final mutable-value ledger for DS-R5

## 1. Executive verdict

The pre-DS-R5 Channel Hub closure is **GREEN**.

P-1 through P-5 are fixed with bounded changes. The four inherited R7/R8 browser failures now pass under meaningful current invariants: tombstone privacy is target-scoped, channel changes keep and safely re-scope the context surface, the unchanged `<= 160` lifecycle render budget passes, and room-collapse motion is tested deterministically in normal and reduced-motion modes. The complete combined Channel Hub/profile gate passed: five profile backend suites, a 16-case disposable PostgreSQL proof, five Resource Core suites, seven Channel Hub backend groups, all 40 Channel Hub frontend contract files, 337 browser cases, the production build, bundle isolation, scoped lint, backend syntax, and diff checks.

No DS-R5 Shape Contract was authored, sealed, hashed, registered, stamped, or activated. No migration was applied outside the disposable PostgreSQL proof. No commit, push, pull request, deployment, branch operation, production read, or production write was performed.

## 2. Baseline and dirty-worktree ownership

Recon confirmed the expected branch and baseline:

- branch: `main`;
- HEAD: `ec6dadd9ef8b8ced2d880b692550cc1124613305`;
- worktree: intentionally dirty with owner work spanning Channel Hub, profile, Resource Core, Design Studio, reports, and evidence.

Relevant ownership was classified before editing:

| Baseline state | Paths | Handling |
| --- | --- | --- |
| Previously modified owner/parallel-closure files | `SwitchboardChannelRibbon.jsx`, `SwitchboardContextPane.jsx`, `SwitchboardStage.jsx`, `ContextHarnessApp.jsx`, `switchboard.wall.css`, `switchboard.stage.css`, `switchboard.responsive.css`, `switchboard-r3a.spec.ts`, `switchboard-r6a.spec.ts` | Existing diffs inspected; only bounded preflight hunks added. No prior hunk was reverted or reformatted broadly. |
| Previously clean tracked files | `contextController.js`, `useContextSystems.js`, `contextSystems.contract.mjs` | Small render-publication and initial-bind corrections plus one exact emission contract. |
| Previously untracked parallel-closure file | `switchboard-responsive-parity.spec.ts` | Preserved as the accepted responsive suite and extended with four preflight tests; no replacement or reconstruction. |
| Unrelated dirty paths | all backend/profile/Design Studio/other report and evidence paths outside the listed scope | Preserved. No cleanup, reset, stash, checkout, or broad staging. |

The verification suites intentionally refreshed existing evidence images already owned by the preceding browser phases. This report does not reclassify those pre-existing dirty evidence paths as preflight implementation edits.

## 3. Authoritative sources read

The following were read completely before implementation:

- `AGENTS.md`;
- `docs/parking3.md`;
- `docs/variant-layer-docs/variantContext.md`;
- `docs/blueprint.md`;
- `docs/variant-layer/DECISIONS.md`, including D-034 through D-036;
- the DS-R1, DS-R2, DS-RP, DS-R3, and DS-R4 reports;
- the final Channel Hub profile blueprint in `docs/parkingLot.md`;
- the Channel Hub profile implementation report;
- `channel-hub-profile-logical-resource-closure-report.md`;
- `channel-hub-responsive-parity-closure-report.md`;
- `channel-hub-pre-dsr5-parallel-integration-gate.md`;
- the current Switchboard components, styles, controller/hooks, harnesses, fixtures, and R3A/R6A/R6B/responsive tests involved in P-1 through P-5;
- profile/backend/frontend suites needed for the combined rerun.

Conflict resolution followed the brief: current accepted implementation and D-036 overrode the stale close-on-channel-change assertion; tests were treated as evidence, not automatic authority.

## 4. Checkpoint A issue ledger

| Item | Owning files | Baseline evidence | Classification | Bounded disposition and proof | DS-R5 / migration needed? |
| --- | --- | --- | --- | --- | --- |
| P-1 node body typography | `switchboard.wall.css`; responsive browser suite | `.sbw-node` is a native button; topic/author/preview/quiet/tomb copy resolved to the UA button face instead of `--sbw-font-body` | **DEFECT** | Bind `font-family: var(--sbw-font-body)` at `.sbw-node`; preserve identity and mono overrides; computed-style proof at 1440/768/390/320 | No |
| P-2 tablet Floor guide | `SwitchboardStage.jsx`; stage/responsive CSS; responsive suite | 620–999 hides the wall and shows the ribbon while guide copy still said the wall remained visible | **DEFECT** | Render semantic wall and ribbon copy variants; select the ribbon copy only at the existing 620–999 container boundary; prove desktop/tablet/phone truth | No |
| P-3 tablet locked awareness | `SwitchboardChannelRibbon.jsx`; wall/responsive CSS; responsive suite | Ribbon filtered to readable channels, erasing any supplied content-free locked shape | **DEFECT** | Preserve canonical order; render a generic `role="note"` locked item with lock marker, `Private channel`, and `restricted`; no action, IDs, private fields, or tab stop; privacy/axe/order proof | No |
| P-4 tombstone assertion | `switchboard-r3a.spec.ts` | Test required zero `.sbw-node-preview` nodes globally, overmatching legitimate safe previews on other cards | **STALE_ASSERTION** | Scope proof to `.sbw-node-streamline-tomb`; require generic tombstone; prohibit author/avatar/preview and the synthetic removed marker | No |
| P-4 context assertion | `switchboard-r6a.spec.ts` | Test expected close, while D-036 and `SwitchboardShell.jsx` explicitly keep context open and re-scope between channels | **STALE_ASSERTION** | Hold a new-scope request, prove one surface remains, title changes, old material is cleared before response, focus stays valid, then fail the new target with typed 503 and prove safe unavailable state | No |
| P-4 render budget | controller, context hook/pane, context harness, controller contract | Predecessor pristine-responsive isolation and current pre-edit run both measured 181 against cap 160 | **IMPLEMENTATION_DEFECT** | Guard identical modality reports, capture the request-free initial bound snapshot, and collapse redundant controller publications; retain cap 160; exact unit emission proof and full R6B stress | No |
| P-4 room collapse | `switchboard-r3a.spec.ts` | Fixed 90 ms sample could miss the active interval under worker contention | **FLAKY_ASSERTION** | Inspect declared transition, capture the actual `CSSTransition`, set it deterministically to 50%, await completion, and separately prove reduced-motion duration/final state | No |
| P-5 unread hit area | responsive browser suite | Geometry union was measured, but actual browser hit ownership was not | **DEFECT (coverage gap)** | At coarse-pointer 1024 and 390, prove the outward ring targets unread, the first point outside it targets the channel card, the adjacent room control retains ownership, and real click targets match | No |

Checkpoint A passed automatically: all edits were inside the Switchboard/context test boundary, no owner choice changed architecture or privacy, dirty overlap was reconcilable, and no migration or DS-R5 work was needed.

## 5. Files changed and why

### Production/runtime

- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardChannelRibbon.jsx`
  - retains supplied locked shapes in canonical order;
  - renders identity-free, non-navigable locked awareness.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardStage.jsx`
  - supplies semantic wall/ribbon Floor-guide variants.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardContextPane.jsx`
  - suppresses duplicate identical modality-state dispatches from layout/observer reports.
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextController.js`
  - folds settled `inFlight: false` into the settled publication;
  - avoids a redundant shell-only publication when the load publication already carries `activePane`.
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/useContextSystems.js`
  - performs the synchronous, request-free initial bind before capturing the first snapshot.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.wall.css`
  - owns the node body font at the button root;
  - styles the locked ribbon note with existing tokens.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.stage.css`
  - defaults the tablet-only guide variant to hidden.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.responsive.css`
  - switches guide variants at the existing tablet boundary;
  - keeps locked ribbon geometry aligned under coarse pointers.

### Executable proof / fixture-only harness

- `rora-frontend/src/blocks/features/channel-hub/runtime/context/__tests__/contextSystems.contract.mjs`
  - locks one loading plus one settled publication for a fresh open and one refresh-only publication for a fresh cache reuse.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/__harness__/ContextHarnessApp.jsx`
  - aligns the stress harness with the production request-free initial-bind behavior.
- `rora-frontend/tests/visual/switchboard-r3a.spec.ts`
  - corrects tombstone scope and replaces the fixed-time motion sample with deterministic normal/reduced-motion proofs.
- `rora-frontend/tests/visual/switchboard-r6a.spec.ts`
  - replaces the stale close assertion with the accepted open/re-scope/fail-safe invariant.
- `rora-frontend/tests/visual/switchboard-responsive-parity.spec.ts`
  - proves node typography, responsive guide copy, locked privacy/order/semantics/axe, and real unread hit ownership.

No backend function, profile writer, Resource Core service signature, database schema, Shape Contract, Design Studio registry, or breakpoint architecture was changed.

## 6. P-1 through P-5 outcomes

### P-1 — fixed

`.sbw-node` now owns `font-family: var(--sbw-font-body)`. Descendant topic, author, preview, quiet, and tombstone copy inherit IBM Plex Sans; `.sbw-node-name` remains on `--sbw-font-identity`, and timestamp/policy signage remains mono. The real-browser computed-style loop passed at 1440, 768, 390, and 320, including hidden-but-mounted compact-band wall nodes.

### P-2 — fixed

The component now authors both truthful semantic variants. Desktop retains: “Pick a channel from The Floor…” and “The wall keeps…”. Tablet 620–999 states “from the ribbon” and that the ribbon keeps the community within reach. Phone retains the canonical wall wording because its sequential Floor makes the wall the visible navigation owner; the offscreen floor-stage copy does not inherit tablet wording. No JavaScript breakpoint detector or second state/data owner was added.

### P-3 — fixed with privacy preserved

When the authorized wall envelope supplies a content-free locked shape, the ribbon now retains it in canonical order as a non-interactive note. It exposes only a lock glyph, `Private channel`, and `restricted`. It has no button/link, no `tabindex`, no `aria-current`, no channel/room data attribute, no select intent, and no name/topic/latest/member/occupancy field. Axe reports zero serious/critical findings for the affected ribbon. The underlying contract still permits the server to omit inaccessible channels entirely; this change does not invent awareness the server did not supply.

### P-4 — all four inherited failures fixed

| Old assertion | Corrected invariant | Result |
| --- | --- | --- |
| No `.sbw-node-preview` anywhere in the removed scene | The actual tombstone is author/avatar/preview-free, the synthetic removed payload is absent, and unrelated authorized previews may remain | Pass |
| Context closes on channel switch | D-036: the same concern surface stays open, rebind clears prior scope synchronously, the mast target changes, focus remains valid, and a failed new target renders an honest unavailable state | Pass |
| 181 commits accepted by raising the cap | Redundant state/publication work removed; legacy cap remains `<= 160` | Pass |
| Height sampled exactly 90 ms after collapse | Declared transition plus actual midpoint and completion are deterministic; reduced motion is immediate and interaction-safe | Pass |

### P-5 — fixed as a browser proxy

At touch/coarse-pointer 1024 and 390:

- a point six pixels outside the painted unread pill resolves to `.sbw-node-unread` through its pseudo hit ring;
- a point two pixels beyond the hit ring resolves to the containing `.sbw-node`;
- the adjacent room toggle center resolves to `.sbw-room-toggle`;
- actual click events at the ring and card points report `unread` and `channel` owners respectively;
- phone card activation still advances from Floor to Stage.

This is deliberately described as a browser hit-testing proxy, not physical-device certification.

## 7. Render-budget investigation

The cap was not raised.

| Measurement | Commits | Meaning |
| --- | ---: | --- |
| Predecessor isolation with pristine responsive-closure files | 181 | Proved the regression was outside the preceding seven-file responsive diff. |
| Current preflight tree before correction | 181 | Reproduced exactly against the existing `<= 160` R6B assertion. |
| After identical-modality dispatch guard | 161 | Removed one redundant update per 20 open/remount cycles; exposed the remaining initial-scope correction. |
| Final direct 20-cycle profiler probe | 142 | Same open/unmount/remount/final-unmount journey after request-free initial bind and controller publication cleanup. |
| Full R6B lifecycle suite | `<= 160` assertion passed | Original budget and observer teardown assertions retained. |

Cause:

1. `SwitchboardContextPane` could receive the same modal result from the initial layout read, StrictMode effect probe, pane observer, and shell observer in one frame. Dispatch was attempted even when the resolved modality had not changed. A ref-backed equality guard now prevents the duplicate dispatch itself.
2. The context hook/harness captured a controller snapshot before the request-free initial scope bind, then corrected that scope after mount. Every stress remount therefore paid an avoidable scope-only render. A newly created controller now binds synchronously before its initial snapshot is captured; later scope changes remain effect-owned and generation-safe.
3. The controller separately published shell/open state and settled `inFlight` state even when the loading/settled pane publications could carry them. The bounded controller change emits one loading and one settled snapshot for a fresh successful open; the new unit contract locks that behavior.

No behavior, request count, freshness rule, abort/generation rule, focus rule, or budget threshold was weakened.

## 8. Focused verification

| Command / proof | Result |
| --- | --- |
| `node --test src/blocks/features/channel-hub/runtime/context/__tests__/contextSystems.contract.mjs` | 9/9 pass |
| Relevant privacy/context contract set (`adapterFixtureSend`, fixture privacy, view model, context systems/isolation) | 5/5 files pass; all internal assertions green |
| Playwright focused four-file grep for P-1 through P-5 and four inherited failures | 10/10 pass |
| Locked-order/privacy/axe focused rerun | 2/2 pass |
| Direct lifecycle profiler probe | 142 commits |
| Scoped production-source ESLint with `--no-warn-ignored` | clean |
| `git diff --check` over the preflight path set | clean |

The repository ESLint configuration does not select the Playwright TypeScript files; an initial explicit invocation reported three “ignored because no matching configuration” warnings and zero errors. This is an **audit mismatch**, not a claimed TypeScript lint pass. Those files were instead parsed, loaded, and executed by Playwright in the focused and complete browser runs.

## 9. Combined Channel Hub/profile gate

### Backend, persistence, and Resource Core

| Gate | Exact command shape | Result |
| --- | --- | --- |
| Profile projection/save/adversarial/parity/model | `node --test tests/channelHubProfile{Projection,Save,Adversarial,ContractParity,ModelContract}.mjs` (expanded explicitly) | 5/5 files pass: 52 + 26 + 37 + 20 + 1 cases |
| Disposable PostgreSQL profile proof | `node tests/channelHubProfilePgProof.mjs` | 16/16 pass; isolated PostgreSQL 18 cluster; clean shutdown |
| Resource Core profile-media/private-storage/moderation/cleanup/packs | five explicit `node --test` files | 5/5 pass: 127 + 27 + 23 + 12 + 56 cases |
| Channel Hub backend contracts | wall summary, context, presentation selection, private attachment lifecycle, moderation service, phase 2, phase 3 | 7/7 files pass; aggregate Node summary 34/34 where emitted, plus each suite’s internal assertions |
| Dirty/untracked backend syntax | `node --check` over discovered JS/MJS paths | 88 files clean |

Expected fail-path logger output occurred for forced audit rollback, missing private storage, moderation audit fail-soft behavior, and in-memory rate-limit warnings. Their failure-path assertions passed; no unhandled failure occurred.

### Frontend contracts and browser floor

| Gate | Result |
| --- | --- |
| Every `*.contract.mjs` under `rora-frontend/src/blocks/features/channel-hub/**` | 40/40 files pass |
| R3A browser | 33/33 pass |
| R5B browser | 25/25 pass |
| R6A browser | 26/26 pass |
| R6B browser | 5/5 pass |
| Responsive Switchboard browser | 138/138 pass |
| Profile P1 browser | 61/61 pass |
| Profile P2 browser | 49/49 pass |
| Unified browser total | **337/337 pass in 16.6 minutes** |

The unified run is the current equivalent of the integrated R3A/R5B/R6A/R6B/R7/R8 floor: the current tree has no standalone tracked R7/R8 spec, and the inherited R7/R8 assertions now live in the listed R3A/R6A/R6B suites. No missing historical file was recreated.

### Build and isolation

| Gate | Result |
| --- | --- |
| `npm run build` | pass; 2,288 modules transformed; existing large-chunk advisory only |
| Production input count | exactly one HTML input: `dist/index.html` |
| Fixture/harness marker scan | zero matches for `FIXTURE_ONLY`, `SwitchboardHarnessApp`, `ContextHarnessApp`, `ProfileHarnessApp`, `harnessScenes`, `buildSceneCatalog`, and the fixture sentinel |
| Production CSS presence | `sbw-ribbon-locked` found in the built production CSS |
| Runtime/source bundle isolation contracts | included in the 40/40 frontend contract pass |

## 10. Accessibility, responsive, and privacy findings

- Axe: zero serious and zero critical findings at 1024, 768, 390, and 320, both closed and with context open; profile P1/P2 axe matrices also passed.
- The private/locked tablet ribbon proof adds a dedicated axe scan and non-focusable semantic check.
- No horizontal overflow passed at 1440, 1280, 1024, 768, 390, 320, and 200% zoom, including context-open and long-content paths.
- Focus-ring clearance and modal-close hit ownership passed.
- Desktop still owns the vertical wall; tablet still owns the live ribbon; phone still owns sequential Floor/Stage; context remains docked desktop, overlay tablet, contained sheet phone.
- Fine-pointer desktop density remained pinned by the responsive suite. The only intended desktop visual correction is removal of the accidental UA font on node body copy.
- Locked awareness remains content-free and non-actionable. Existing backend/frontend negative contracts rejecting leaky locked shapes passed.
- Unread state remains text/shape-bearing rather than color-only, and its outward touch ring does not steal card or adjacent-control activation.

## 11. Fixed, partial, deferred, and audit-mismatch ledger

| Status | Items |
| --- | --- |
| **Fixed** | P-1 typography; P-2 guide truth; P-3 locked ribbon awareness; all four P-4 browser failures; P-5 hit ownership coverage |
| **Partially fixed** | None |
| **Deferred defect** | None inside this preflight |
| **Audit mismatch corrected** | Older close-on-channel-switch browser wording contradicted accepted D-036; predecessor integration report correctly recorded four inherited failures, which this report supersedes as resolved |
| **Tooling audit mismatch retained** | Playwright TypeScript files are ignored by current ESLint configuration; they passed real Playwright parsing/execution instead. No lint configuration expansion was authorized. |
| **Intentionally out of scope** | DS-R5 contract authoring/freezing/registration/activation; final mutable-value classification; migration activation; Design Studio ingestion changes; profile/Resource redesign |

## 12. Migration status and safety

`backend-logic/scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql` remains:

- **authored**;
- **proven** by the 16-case disposable PostgreSQL suite;
- **not applied** to shared or production Supabase;
- **unchanged by this preflight**.

The proof created a unique `/tmp/channel-hub-profile-pg-*` PostgreSQL cluster, applied the SQL only there, completed concurrency/rollback/grant/query-plan assertions, and shut the cluster down. Backend `.env` credentials were not used by that proof.

## 13. DS-R5 handoff and explicit stop

The implementation truth is ready for DS-R5, but DS-R5 has **not begun**. The next required owner input is the final mutable-value ledger. DS-R5 may then reconcile that list against the post-preflight components/tokens and perform contract drafting, ingestion proof, sealing, hashing, and controlled registry work under its own authorization.

This preflight deliberately does not encode or freeze profile-canvas precedence, select a new default/preset, or activate any production instance.

**Stop statement:** pre-DS-R5 closure complete; hand control back to the owner. No commit, push, pull request, deploy, migration application, shared/production database access, or DS-R5 registration/freezing action was performed.
