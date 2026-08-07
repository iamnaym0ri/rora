# Reader Design Studio reconciliation, integration and certification

Date: 2026-08-07

Execution key: `variant_layer_reader_design_studio_reconciliation_integration_certification`

Recipe: `editorial_journal.reader` version `1`

## Executive verdict

**GREEN / CANARY_READY — source-side integration is complete.**

The frozen Reader successor is recognized by the production Shape Contract registry, ingests through the generic Design Studio, exposes exactly 12 visual coordinates across seven mutable surfaces, supplies a deterministic preview for all eight declared surfaces plus the whole composition, expands all six Reader presets, projects semantic values into the shipped Reader renderer and persists only through Config Core. Accepted and replayed Apply outcomes now close the Studio and reload the current deep Verse URL once through one recipe-agnostic host boundary. Dry-run, rejection, conflict, offline and network failures neither refresh nor destroy the draft.

The final Reader, Design Studio, Config Core, Resource Core and Channel Hub regression state is green. No production Reader was bound, mass-bound, sealed, rotated, migrated, deployed or otherwise mutated. The next authorized activation is one owner-selected real Reader canary.

| State | Result |
| --- | --- |
| Source integration | Complete in the current worktree |
| Production migration state | Not changed or asserted by this execution; no migration was applied |
| Deployed state | Not deployed |
| Contract registration | Both Reader v1 and v2 resolve by exact identity/hash in the source/build production registry |
| Bound Reader instance | None created or changed by this execution |
| Sealed Reader instance | None created or changed by this execution |
| Live canary | Deliberately pending owner selection |

## Baseline and dirty-worktree ownership

- Baseline branch: `main`.
- Baseline HEAD: `7be3b9d8ee62fe18783adf3ef3807a8e80a21161` (`reader logic`).
- The worktree was already substantially dirty before this execution. It contained the Reader polish, participation, work-file, contract, registry, preview and report work produced by the owner/predecessor. Those changes were preserved; no broad reset, clean or stash was used.
- This execution treated the existing Reader contract/runtime work as predecessor-owned truth, reconciled it against current source, and made only bounded integration, certification and stale-gate corrections.
- No commit or push was performed.

Paths changed by this execution:

- `rora-frontend/src/main/utils/designStudioApplyConvergence.mjs`
- `rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx`
- `rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx`
- `rora-frontend/src/designStudio/registries/studioRecipeCopy.js`
- `rora-frontend/src/designStudio/fixtures/studioFixtureScenes.js`
- `rora-frontend/src/designStudio/fixtures/DesignStudioHarnessApp.jsx`
- `backend-logic/tests/designStudioApplyConvergence.mjs`
- `backend-logic/tests/readerDesignStudioCertification.mjs`
- `backend-logic/tests/readerParticipationContract.mjs` — one stale post-polish geometry assertion only
- `rora-frontend/tests/visual/reader-design-studio-certification.spec.ts`
- `rora-frontend/tests/visual/ds-r4-design-studio-apply.spec.ts`
- `rora-frontend/tests/visual/channel-hub-design-studio-authority.spec.ts`
- `backend-logic/scripts/verifyDesignStudioServiceBoundaries.mjs` — mirrored-core count reconciliation
- `docs/reports/self-verse-variant-layer/reader/reader-design-studio-certification-evidence/*.png`
- This report.

## Mandatory sources actually read

Governing and Variant Layer truth:

- `AGENTS.md` and `docs/parking3.md` in full.
- `docs/variant-layer-docs/variantContext.md`.
- `docs/blueprint.md`.
- `docs/variant-layer/DECISIONS.md` through D-040/EOF.

Design Studio and Channel Hub reports:

- `variant-layer-global-design-studio-ds-r0-current-state-recon-report.md`.
- `variant-layer-global-design-studio-ds-r1-logical-foundation-report.md`.
- `variant-layer-global-design-studio-ds-r2-static-control-preview-registry-foundation-report.md`.
- `variant-layer-global-design-studio-ds-r3-implementation-report.md`.
- `variant-layer-global-design-studio-ds-r4-authority-persistence-apply-report.md`.
- `ds-r5-channel-hub-real-shape-contract-freeze-report.md`.
- `variant-layer-design-studio-ds-rp-channel-hub-ten-preset-report.md`.
- `global-design-studio-creative-freedom-report-2026-08-03.md`.
- `global-design-studio-production-realignment-report-2026-08-03.md`.
- `backend-packaging-design-studio-binding-operator-report.md`.
- `channel-hub-design-studio-fleet-binding-report.md` and the Channel Hub pre-R5 closure/gate reports.

Reader reports:

- `reader-recipe-deep-recon-and-studio-readiness-report.md`.
- `reader-canonical-logic-runtime-closure-report.md`.
- `reader-frontend-stabilization-accessibility-closure-report.md`.
- `reader-final-polish-studio-contract-freeze-report.md`.
- `reader-participation-presence-discussion-successor-implementation-report.md`.
- `reader-final-ui-ux-closeout-report.md`.
- `docs/reports/reader-work-file-upload-2026-08-07.md`.
- `docs/reports/reader-topic-rail-ui-fix-2026-08-07.md`.

Current source was then inspected across both mirrored Shape Contract trees; canonicalization/hash code; Reader preset/token projection; production registry and eligibility; control/preview descriptors and literal loader maps; Studio materialization, draft, resolver, contrast, persistence and runtime boundaries; Command integration; Config Core Apply/CAS/idempotency/rollback; binding operator; Reader metadata/runtime/model/tokens/CSS/components; Resource-backed work flow; font registry; paint schema; and the current Reader/Studio/Channel Hub tests. When report prose differed from source, current source controlled.

## Twelve-coordinate reconciliation ledger

All coordinates are `verse` scope. Durable access requires an active non-predefined `editorial_journal.reader` v1 instance, active owner membership and an exact active Reader v2 binding. Each row is covered by all six presets through an explicit set/inherit decision and applies to every certified frame.

| Contract coordinate | Kind / compatible control | Canonical base | Runtime token and rendered consumer | Preview / literal loader | Status |
| --- | --- | --- | --- | --- | --- |
| `reader_shell.interfaceFontFamily` | font / `typography.family.v1` | `inter` | `--rdz-ui-font` → `--rd-ui`; mast controls, labels, metadata and chips | `reader.preview.reader_shell.v1` / `loader.reader.preview.reader_shell.v1` | Certified |
| `reader_shell.readerBackground` | colour / `color.solid.v1` | `#0A0908` | `--rdz-bg` → `.rd` archive canvas plus deterministic readable chrome | Reader shell preview/loader | Certified |
| `top_mast.mastBackground` | colour / `color.solid.v1` | `#100E0C` | `--rdz-mast-bg` → `.rd-chrome` mast bed | `reader.preview.top_mast.v1` / matching literal loader | Certified |
| `top_mast.verseTitleColor` | colour / `color.solid.v1` | `#F1ECE0` | `--rdz-verse-title` → official Verse name in `.rd-chrome .nm` | Top-mast preview/loader | Certified |
| `archive_identity.displayNameColor` | colour / `color.solid.v1` | `#F1ECE0` | `--rdz-archive-name-color` → `.rd-mast h1` | `reader.preview.archive_identity.v1` / matching literal loader | Certified |
| `archive_identity.displayNameFontFamily` | font / `typography.family.v1` | `cormorantGaramond` | `--rdz-archive-name-font` → `.rd-mast h1` | Archive-identity preview/loader | Certified |
| `archive_identity.displayNameScale` | number / `number.range.v1` | `0.86`; min `0.55`, max `1`, step `0.01` | `--rdz-archive-name-scale` → the shared Verse-title ramp, structurally preventing archive-name oversizing | Archive-identity preview/loader | Certified |
| `topic_rail.railBackground` | colour / `color.solid.v1` | `#16130F` | `--rdz-topicrail-bed` plus derived chip roles → `.rd-topics` / `.rd-chip` | `reader.preview.topic_rail.v1` / matching literal loader | Certified |
| `curator_card.cardBackground` | structured paint / `paint.surface.v1` | solid `#100E0C`; solid or exactly two-stop linear only | `--rdz-curator-bed` plus derived ink/button/border roles → `.rd-author` and `.rd-curator` | `reader.preview.curator_card.v1` / matching literal loader | Certified |
| `curator_card.curatorNameFontFamily` | font / `typography.family.v1` | `cormorantGaramond` | `--rdz-curator-name-font` → curator names in card and profile surfaces | Curator-card preview/loader | Certified |
| `works.workTitleFontFamily` | font / `typography.family.v1` | `cormorantGaramond` | `--rdz-work-title-font` → featured/open work titles, works index and profile saves | `reader.preview.works.v1` / matching literal loader | Certified |
| `discussion.discussionBackground` | colour / `color.solid.v1` | `#100E0C` | `--rdz-discussion-bg` plus derived ink/line roles → `.rd-discussion` | `reader.preview.discussion.v1` / matching literal loader | Certified |

`featured_work` is the eighth contract surface and intentionally declares zero properties. It remains previewed and protected; its work-title voice is inherited from `works.workTitleFontFamily`. This reconciles “seven Reader surfaces” in activation prose as seven **mutable** surfaces, not seven total contract surfaces.

Reader work upload, Resource IDs, filenames, storage paths, signed URLs, work/comment/profile content, moderation, availability, nesting, pagination, presence and save authority are absent from the Shape Contract and remain product behavior/content authority.

## Frozen-contract verdict

**`FROZEN_CONTRACT_VALID`; no Shape Contract edit was required or made.**

- Frozen predecessor: `sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`.
- Selected final successor: `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`.
- Identity: archetype `editorial_journal`, recipe `reader`, recipe version `1`.
- Shape Contract schema: `1.3.0`.
- Presentation capability: `1.1.0`.
- V2 preserves v1 byte truth and adds exactly `discussion.discussionBackground`, one surface and one coordinate.
- Both hashes re-derived exactly, parse under current authorities and resolve independently in the production registry. Registration stamps no Verse.

## Preview catalog certification

| Surface | Production preview | Contract role |
| --- | --- | --- |
| Reader shell | `reader.preview.reader_shell.v1` | Mutable, 2 coordinates |
| Top mast | `reader.preview.top_mast.v1` | Mutable, 2 coordinates |
| Archive identity | `reader.preview.archive_identity.v1` | Mutable, 3 coordinates |
| Topic rail | `reader.preview.topic_rail.v1` | Mutable, 1 coordinate |
| Curator card | `reader.preview.curator_card.v1` | Mutable, 2 coordinates; synthetic safe curator fixture |
| Featured work | `reader.preview.featured_work.v1` | Protected/preview-only |
| Works | `reader.preview.works.v1` | Mutable, 1 coordinate |
| Discussion | `reader.preview.discussion.v1` | Mutable, 1 coordinate |
| Entire Reader | `reader.compositionPreview.v1` | Whole-contract compatible composition |

Every mapping uses a static literal loader, construction is side-effect-free, and no contract-supplied path can be imported. The real frozen successor was exercised through the generic Studio harness rather than a Reader-specific control screen. All 12 local edits changed their real specimen; all controls remained visible at desktop 1440/1280, tablet 1024/768, phone 390/320 and 200% zoom.

The final evidence frames were visually inspected as well as checked by Playwright/axe:

- `reader-design-studio-certification-evidence/desktop_1440.png`
- `reader-design-studio-certification-evidence/tablet_768.png`
- `reader-design-studio-certification-evidence/phone_390.png`
- `reader-design-studio-certification-evidence/zoom_200.png`

They show the real Studio chrome, Reader composition, preset catalog, local-only fixture notice and responsive plate without horizontal overflow, clipped controls or serious/critical accessibility findings.

## Control catalog certification

| Global control | Reader coordinates | Result |
| --- | --- | --- |
| `color.solid.v1` | Six: Reader bed, mast bed, Verse title, archive name, topic rail, discussion | Exact hex schema; invalid colour and CSS strings fail closed |
| `typography.family.v1` | Four: interface, archive name, curator name, work titles | Reviewed already-loaded Reader font keys only; role-specific 8/11-option sets |
| `number.range.v1` | Archive display-name scale | Exact `0.55..1.00`, `0.01` step, ratio semantics |
| `paint.surface.v1` | Curator-card background | Solid or two-stop linear; radial/image/URL/raw CSS absent |

Labels, help, surface blurbs, class name, preset copy, font labels/categories and font stacks are recipe-owned vocabulary selected by contract recipe key. The generic Studio runtime contains no Reader condition or Reader surface/property/preset name.

## Reader preset certification

The frozen catalog contains exactly six presets plus the non-applicable canonical-base reference:

- Ivory Dossier
- Scholarly Slate
- Independent Press
- Field Notes
- High Legibility
- Ember Study

Each preset explicitly accounts for all 12 coordinates exactly once through set/inherit, expands into ordinary validated Verse-scope operations, previews deterministically, clears current contrast/dependency authority, permits a subsequent granular edit/reset/switch, and does not write merely by being selected. V2 deterministically assigns the discussion bed from the preset topic-rail bed while leaving every v1 decision unchanged. Production dry-run for every preset was zero-write; the fixture remains local and non-persistent.

## Runtime semantic projection proof

- Config Core remains the sole durable Verse-presentation writer.
- The Design Studio service resolves only the exact registered/bound contract, validates operations and returns semantic presentation values, never CSS/selectors/URLs.
- `readerPresentationStyle` selects the v1/v2 pure token projector from the presence of the successor discussion coordinate, validates a fixed allowlist and emits only repository-owned `--rdz-*` names.
- A bound-clean Reader emits the complete contract base; an unbound Reader returns `null` and leaves accepted stylesheet literals untouched.
- A simulated accepted Apply followed by canonical re-entry reconstructed the changed Reader semantic value. Unknown/unsafe token names and malformed projections cannot half-paint the Reader.
- The final stylesheet consumes all 12 coordinate tokens and derives readability-only ink, line, chip and button roles rather than making them extra mutable properties.

## Global post-Apply convergence

Implementation:

- `designStudioApplyConvergence.mjs` classifies only accepted/replayed server outcomes as authoritative and owns a one-shot consumed latch.
- `DesignStudioRuntime` calls the host success boundary only from `persistence.onApplied`, after Apply has resolved. It keeps bootstrap revision/override state coherent for the same response.
- `DesignStudioRuntimeHost` supplies one generic callback for every recipe: close the transient Studio, then call `window.location.reload()`. Reload preserves the current path/query/hash and re-bootstraps canonical Config Core truth.

Certified outcome matrix:

| Outcome | Close/reload | Draft |
| --- | --- | --- |
| Accepted Apply | Exactly once | Cleared only after success |
| Idempotent replay | Same one-shot path; no loop | Cleared after truthful replay |
| Dry-run/review | Never | Preserved |
| Validation/contrast rejection | Never | Preserved |
| Stale revision/conflict | Never | Preserved with reload affordance |
| Offline/rate/dependency/network failure | Never | Preserved |
| Fixture/local Studio | Never invokes production convergence | Local only |

The production-shaped Channel Hub test proves one top-level document reload request, the identical deep Verse URL after reconstruction, one Apply request and a closed Studio. The pure convergence contract independently proves a duplicate accepted/replayed callback cannot create another refresh.

## Command, eligibility and registry result

- The production registry recognizes the exact Reader predecessor and successor. A Reader binding cannot resolve a Channel Hub contract or vice versa.
- Registration alone emits no Command and changes no instance stamp.
- Exact active owner binding exposes one `OPEN_DESIGN_STUDIO` Command and a private bootstrap.
- Unbound, inactive, suspended, wrong recipe/version/hash, predefined, anonymous and member cases expose no Command and cannot Bootstrap/Apply.
- All eight surfaces, 12 controls, literal previews, six presets and the composition preview materialize through the generic registry/catalog path.
- Production core mirror verification now correctly expects 31 backend-authoritative modules and 45 frontend core modules after the six Reader modules were added, and still byte-compares every backend counterpart.

## Security and adversarial certification

| Probe | Result |
| --- | --- |
| Unauthenticated/member/browser-role spoof | Denied; zero Config Core calls |
| Wrong Verse/recipe/version/instance/lifecycle | Denied |
| Unbound or wrong contract hash | Denied |
| Unknown surface/property | Typed refusal; zero write |
| Wrong value kind, raw CSS, URL/image attempt | Refused; zero write |
| Forbidden/narrower scope or layout/logic attempt | Refused; zero write |
| Invalid contrast/dependency | Blocking diagnostic; zero write |
| Stale revision/CAS | Conflict; zero write |
| Same idempotency key + changed payload | Conflict |
| Accepted/replayed same payload | One canonical mutation result per request; replay-safe |
| Rollback | Revalidates current Reader binding/authority |
| Work Resource/content data as presentation | Absent from contract and presentation envelope |

## Final regression totals

All results below were produced after the final product edit.

| Gate | Final result |
| --- | --- |
| Reader backend contracts: canonical runtime, catalog/compiler, metadata, participation, participation PG, v1/v2 Shape Contracts, work adapter/work PG, Reader Studio certification | **295/295** suite-owned assertions; 10/10 `node:test` files |
| Current post-closeout Reader browser floor: closeout, final polish, stabilization, responsive/a11y, phase 5, participation, work-file upload and work-header | **241/241** |
| Reader Design Studio ingestion/accessibility/evidence | **34/34** |
| Design Studio Apply + production-shaped Channel Hub activation/reload | **12/12**; combined focused browser command **46/46** |
| Design Studio registry/authority/Apply/preset/projection/binding sweep | **43/43** `node:test` runner units across 27 files; dedicated Reader counter **16/16** |
| Config Core supplemental offline/model/PG/rollback/registry/resolver region | **301/301** suite-owned assertions |
| Resource Core/work-file dependency floor | **178/178** |
| Frontend Design Studio/Command/Resource contracts | **138/138** suite-owned assertions across 9 files |
| Fresh-build production/bundle isolation | **24/24** |

The two archival `reader-deep-recon*` files were listed but not executed because they are evidence-generation audits that rewrite the already-owned deep-recon packet; §22 explicitly forbids regenerating unrelated evidence. Their current post-closeout replacements and all active Reader behavior/accessibility suites are included in the 241-test floor.

Count reconciliation:

- Reader participation is now 11 rather than the stale 10-test expectation because the existing assertion was updated to the completed bounded slide-deck geometry.
- The new Reader Studio suite contributes 34 tests; the global refresh regression adds one server-failure draft test and one real Channel Hub deep-route reload test.
- An exploratory browser run initially reported nine probe failures: eight ambiguous label/range selectors and a count of Router lifecycle events rather than document reloads. The probes were corrected without product changes; the required full command was rerun and passed 46/46.

## Build, lint and bundle isolation

- Frontend production build: passed; 2,336 modules transformed. Vite reported its existing large-chunk advisory, not a build failure.
- Scoped ESLint on changed production/fixture sources: zero errors. The repository has no ESLint configuration for the three Playwright TypeScript files, so ESLint reported them as ignored; Playwright compiled and executed all 46 tests.
- Backend `check:syntax`: passed.
- `verify:design-studio-boundaries`: passed with exact 31/45 mirrored-core counts and byte parity.
- `verify:production-layout`: passed; 446 local modules resolved, deliberate missing-module failure detected, direct start/degraded health and fatal paths behaved correctly.
- Fresh-dist isolation: one sanctioned lazy Studio edge; no fixture, probe or synthetic identity marker in the production bundle.
- Scoped `git diff --check`: passed.

## Fixed, partially fixed, deferred and residual-risk classification

Fixed:

- Reader recipe vocabulary/font mapping and fixture contract/composition ingestion were completed.
- Generic authoritative post-Apply close/reload convergence was added and certified.
- Apply-stage network failure now has explicit browser proof that the draft survives and no success is reported.
- Reader's full 12-coordinate/8-surface/6-preset Studio certification and responsive evidence were added.
- The stale participation slide-deck assertion and stale mirrored-core module counts were reconciled to current source.

Partially fixed:

- None.

Deferred by scope:

- Real production migration-state inspection/application, deployment, live binding, live persistence proof, sealing, fleet/default binding and mass binding.
- The generic runtime-presentation response currently retains the historical envelope version string `channel_hub_runtime_presentation_v1` even for Reader. The payload is semantically recipe-generic and the Reader consumer does not branch on that string. Renaming it would change an existing response contract, so it is recorded as a non-blocking audit nomenclature mismatch rather than changed in this certification.

Residual risk:

- Source/fixture/disposable-database proof cannot replace one real deployed Reader canary. Live routing, production credentials, deployed migration state and actual persistence across a production reload remain the bounded owner-controlled gate below.

## Production mutation statement

This execution did not run the binding operator, apply production SQL/migrations, write a production instance stamp, deploy, seal, rotate, mass-bind, commit or push. PostgreSQL proofs used disposable embedded clusters. Frontend fixtures used in-memory persistence. Import-time Supabase client initialization occurred in existing tests, but the certification harnesses supplied mock/in-memory authorities and made no production mutation.

## Exact unexecuted Reader canary handoff

Selected identity and contract:

- Archetype: `editorial_journal`
- Recipe: `reader`
- Recipe version: `1`
- Shape Contract schema: `1.3.0`
- Presentation capability: `1.1.0`
- Exact digest: `sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`
- Registry result: recognized by exact identity/hash in the source/build production registry; predecessor remains independently registered
- Expected lifecycle before binding: `UNBOUND`, with no Design Studio descriptor; successful bind enters `TESTING`

The owner must substitute one real Reader Verse ID. First inspect:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id <reader-canary-verse-id> \
  --json
```

Run the bind in explicit dry-run mode:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs bind \
  --verse-id <reader-canary-verse-id> \
  --expected-contract-hash sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25 \
  --dry-run
```

If inspect reports compatible dormant presentation overrides, review them and add `--acknowledge-dormant-overrides` only with explicit owner approval. After the dry-run output and deployed release are reviewed, bind the single canary:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs bind \
  --verse-id <reader-canary-verse-id> \
  --expected-contract-hash sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25 \
  --confirm
```

Inspect again:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id <reader-canary-verse-id> \
  --json
```

Live certification checklist:

1. Pre-bind inspect says unbound and shows no descriptor.
2. Exact bind succeeds and post-bind inspect says `TESTING` with the exact digest.
3. The owner receives one Design Studio Command; member/non-owner authority remains absent.
4. Studio opens against the real Reader successor and shows eight surfaces, seven mutable surfaces and 12 expected controls.
5. All six Reader presets preview; representative granular edits/reset remain deterministic.
6. Apply writes through Config Core, closes Studio and reloads the same deep Verse URL immediately once.
7. The reloaded real Reader matches the intended preview; a second manual reload preserves it.
8. Failure/conflict preserves the draft; reset/delete and rollback behavior are correct.
9. Work upload/content, layout, participation, moderation, presence and save authority remain unchanged.
10. Record the deployed release, evidence, Config Core revision and approval reference.

If live certification fails while the binding is still `TESTING`, unbind the single canary with a bounded reason:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs unbind \
  --verse-id <reader-canary-verse-id> \
  --expected-contract-hash sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25 \
  --reason "Reader live certification failed: <bounded summary>" \
  --confirm
```

Seal only after the live checklist passes and an approved certification/release record exists:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs seal \
  --verse-id <reader-canary-verse-id> \
  --expected-contract-hash sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25 \
  --certification-ref "<approved Reader canary certification record>" \
  --release-ref "<deployed commit or release>" \
  --confirm
```

Do not mass-bind existing Reader instances or configure future default binding until this one real canary has passed and been approved. These commands were documented only and were **NOT EXECUTED**.
