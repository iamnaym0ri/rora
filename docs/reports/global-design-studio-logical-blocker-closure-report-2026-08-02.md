# Global Design Studio logical blocker closure

Date: 2026-08-02  
Repository: `/home/iamnaym0ri/projects/rora`  
Branch / starting revision: `main` / `9ba86246ee5c6268e1ccfb835d26352107c189ee`  
Scope: L-001, L-002, and L-003 from the production-refinement recon  
Verdict: **LOGIC_GREEN / VISUAL_REFINEMENT_STILL_REQUIRED**

## Outcome

The P1 rollback blocker and both P2 logical/interaction blockers identified by the recon are closed in source and targeted certification:

| Finding | Prior status | Closure status | Result |
|---|---:|---:|---|
| L-001: rollback validated only stored-delta surfaces | P1 | **FIXED** | Rollback now re-resolves every declared surface after exact scope and Resource authority checks. The recorded cross-surface contrast counterexample rejects with `invalid_config`. |
| L-002: preview UI hid declared frames/states | P2 | **FIXED (logic)** | Preview navigation is an exact projection of each registry definition. All 7 Channel Hub frames and all 20 states are selectable; silent priority subsets are gone. |
| L-003: target read rejection was swallowed | P2 | **FIXED** | Runtime tracks bounded per-surface loading/ready/empty/unavailable states, maps failures safely, suppresses stale/aborted responses, exposes retry, and withholds unavailable narrow targets. |

This is deliberately not a visual-green verdict. The recon's viewport containment, inspector reachability, control-density, and information-architecture findings remain inputs to the later accepted design blueprint. No CSS geometry or visual redesign was attempted here.

## Safety and invariant result

- Frozen Channel Hub Shape Contract bytes and recorded hash remain unchanged: `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`.
- No service signature, Config Core schema/RPC, migration, database row, binding lifecycle state, canary, Resource, or production setting changed.
- Owner-only authority, exact binding, CAS/idempotency, Config Core atomicity, runtime bundle isolation, and synthetic preview privacy remain green.
- No production request, dry-run, Apply, rollback, SQL, deployment, restart, commit, push, or PR operation was performed.
- The pre-existing user modification to `docs/parking3.md` was not edited.
- The recon report and recon evidence directory were preserved and not regenerated.

## L-001 — complete rollback semantic validation

### Defect

The rollback concern decoded and authority-validated the historical document, but runtime projection covered only contexts corresponding to stored deltas. That was insufficient for the frozen Channel Hub accessibility model because a foreground on one surface can depend on a background owned by another surface/presentation class.

The exact recon counterexample stored only:

```json
{
  "scope": { "kind": "verse", "surfaceKey": "verse_shell" },
  "values": { "compactBackground": "#EAEDF3" }
}
```

Verse shell alone resolved, while Stage rejected the resulting `stage.channelTitleColor` relationship under the current 4.5:1 rule. The old rollback validator accepted that document even though current dry-run rejected its complete composition.

### Implementation

`designStudioRollbackValidator.js` retains the existing ordering:

1. resolve current instance and active owner membership;
2. require exact frozen recipe identity;
3. decode the historical presentation region;
4. resolve every stored concrete scope through target authority;
5. batch-validate every Resource descriptor;
6. project every exact resolved context;
7. **new:** project the final historical document at canonical Verse context for every declared contract surface;
8. only then return the Config Core concern outcome.

This mirrors the existing all-surface dry-run rule without widening client or server authority. Projection remains pure. A null/blocked projection calls the existing generic `invalid_config` failure path, so no concrete target, Resource, or diagnostic detail is exposed.

### Regression proof

The real-contract R5 ingestion test now proves all of the following in one owning seam:

- recipe base remains rollback-valid;
- all ten reviewed production presets remain rollback-valid (no all-surface false positives);
- the recorded `#EAEDF3` cross-surface counterexample rejects with `invalid_config`;
- non-owner rollback remains rejected.

The disposable PostgreSQL Apply proof separately stayed 8/8 green, confirming rejected authority remains zero-row and Config Core commit/CAS/idempotency behavior is unchanged.

## L-002 — exact preview declaration/materialization parity

### Defect

`PreviewCanvas.jsx` maintained generic priority lists that exposed only 4 of 7 declared frames and 7 of 20 declared states. Registry/envelope truth said the other keys were supported, but the interactive navigation silently hid them.

### Implementation

A new pure `core/previewNavigation.mjs` projection returns frozen copies of the selected preview definition's exact `supportedFrames` and `supportedStates` arrays. `PreviewCanvas` now consumes those arrays directly and no longer owns a second priority/subset authority.

The change preserves:

- registry-owned order;
- exact preview-envelope validation;
- fixture-only/no-transport preview authority;
- local draft bytes and history;
- existing renderer loading and unsupported-preview boundaries.

It intentionally exposes the full current catalog in the existing segmented control. How those 7/20 choices should be grouped or progressively disclosed is still a visual-design decision; silently hiding them is no longer available as an implementation shortcut.

### Regression proof

- Pure registry test compares materialized navigation arrays to declarations for every test and production preview definition and verifies frozen results.
- Browser test renders the real frozen Channel Hub contract, finds exactly 7 frame radios and 20 state radios, keyboard-selects every option, and verifies the draft remains `RECIPE DEFAULT` with a supported specimen.
- Existing preview-envelope mismatch tests continue to reject foreign frame/state keys.
- Production build emits all nine literal production preview chunks without importing fixture/synthetic identities.

The service-boundary inventory now expects 36 frontend core modules (one new frontend-only pure navigation module); the 22 backend-authoritative mirrored modules remain byte-identical.

## L-003 — explicit target-authority demand state

### Defect

`DesignStudioRuntime.loadTargets` previously used an empty rejection handler. A future group/entity-scoped contract could therefore render as if it simply had no narrow targets, with no loading, failure, or retry truth.

### Implementation

The new pure `runtime/targetAuthorityDemand.mjs` owns the bounded state model:

- `idle`
- `loading`
- `ready`
- `empty`
- `unavailable`

It also owns:

- exact demand detection from declared `group:*` / `entity:*` scopes;
- one-pending-request and explicit-retry predicates;
- target-page shape checks;
- calm 401, 403, 404, 429, offline, malformed-response, and dependency failure mapping;
- stale-generation and aborted-response suppression;
- generic messages that never echo transport/server/private error detail.

`DesignStudioRuntime` stores the state per surface, resets pages/state and aborts requests on each generation, publishes pages only after the page passes the bounded check, and offers retry only from `unavailable`. A successful `empty` page remains an explicit terminal state rather than becoming an automatic request loop.

`DesignStudioOverlay` now demands pages only when the selected section actually declares a group/entity scope. This leaves the present Verse-only Channel Hub UI behavior unchanged while avoiding unnecessary target HTTP calls. If a surface is explicitly `empty` or `unavailable`, group/entity choices are filtered out even if a stale/materialized caller attempted to supply them. Broad Verse/surface choices remain usable because they do not depend on remote target enumeration and are revalidated by the server on Apply.

`Inspector` renders existing calm status language for loading, empty, and unavailable; unavailable includes `RETRY TARGETS`. A remote-only section with no authorized target renders an explicit no-target/no-edit state instead of omitting the inspector.

### Regression proof

- Dynamic-scope demand and one-pending-request matrix.
- Explicit retry predicate from `unavailable` only.
- 401/403/404/429/offline/dependency mapping without raw error reflection.
- Ready/empty/malformed-page classification.
- Stale-generation and abort suppression: neither page nor terminal state publishes.
- Empty runtime authority materializes zero remote-only targets.
- Browser failure notice is visible, retry is emitted, and a local broad-scope draft survives.
- Production-shaped Channel Hub browser seam selects Verse shell and performs zero target-page requests because all current scopes are Verse-only.

## Files changed

### Production source

- `backend-logic/verseArch/designStudio/designStudioRollbackValidator.js`
- `rora-frontend/src/designStudio/core/previewNavigation.mjs` (new)
- `rora-frontend/src/designStudio/PreviewCanvas.jsx`
- `rora-frontend/src/designStudio/runtime/targetAuthorityDemand.mjs` (new)
- `rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx`
- `rora-frontend/src/designStudio/DesignStudioOverlay.jsx`
- `rora-frontend/src/designStudio/Inspector.jsx`

### Tests and verification ownership

- `backend-logic/tests/designStudioR5Ingestion.mjs`
- `backend-logic/scripts/verifyDesignStudioServiceBoundaries.mjs`
- `rora-frontend/src/designStudio/__tests__/designPreviewRegistry.contract.mjs`
- `rora-frontend/src/designStudio/__tests__/designStudioRuntimeHandoff.contract.mjs`
- `rora-frontend/src/designStudio/fixtures/DesignStudioHarnessApp.jsx`
- `rora-frontend/tests/visual/ds-r3-design-studio.spec.ts`
- `rora-frontend/tests/visual/channel-hub-design-studio-authority.spec.ts`

## Verification

| Verification | Result |
|---|---:|
| Frontend runtime/client/control/preview/draft/materialization/preset/Command contracts | **110 passed, 0 failed** |
| Backend paint/preset/R4/R5/binding/registry suites plus production isolation | **227 passed, 0 failed** |
| Backend service-local boundary verifier | **4 gates passed** |
| Disposable PostgreSQL Config Core Apply/CAS/idempotency/role/index proof | **8 passed, 0 failed** |
| Browser DS-R3 + DS-R4 Apply + production-shaped Channel Hub authority | **68 passed, 0 failed** |
| Focused new browser cases | Included above; target failure was rerun independently **1 passed** |
| Production Vite build | **PASS**, 2,309 modules transformed |
| Targeted ESLint on changed JS/JSX/MJS | **0 errors** |
| `git diff --check` | **PASS** |

The Playwright TS files remain outside the repository ESLint configuration and were reported as ignored warnings when named explicitly; Playwright compiled and executed them successfully. Existing Vite large-chunk warnings remain non-blocking and were not introduced as a new architecture change.

One accidental duplicate full browser invocation was terminated after the authoritative 68/68 run had already completed successfully. It is excluded from the counts, performed no external writes, and left no running Playwright process.

## Required status accounting

### Fixed

- **L-001 / P1:** complete all-surface rollback semantic validation.
- **L-002 / P2 logic:** exact declared frame/state materialization and interactive reachability.
- **L-003 / P2:** explicit, recoverable, stale-safe target-authority status with unavailable target suppression.

### Partially fixed

- None of L-001 through L-003 is partially fixed.
- The visual presentation of 7 frames and 20 states is functionally complete but intentionally not visually realigned; that is a separate deferred design issue, not an incomplete logical closure.

### Deferred

- All recon V-series visual/UX realignment work, including the 768×1024 hidden action region, the 320×568 collapsed inspector/action region, preview scale/hierarchy, preset dominance, touch target/type density, drawer focus treatment, and complete responsive information architecture.
- Any new cursor-aggregation behavior beyond the existing bounded target-page contract; it was not a finding in this closure and no contract/service signature was widened.
- Deployment and live canary certification. Source is fixed locally but not claimed deployed.

### Audit mismatches retained from recon

- The owner-supplied old screenshot's document-wide horizontal overflow and single preset row did not reproduce in the inspected source revision; current responsive vertical/reachability blockers remain real.
- The brief's earlier “six paint-capable coordinates” wording differs from the four paint properties in the frozen current contract.
- The known `TESTING` canary state was not re-read here because no live owner session or production contact was needed for this source closure.

## Exit verdict

**LOGIC_GREEN.** L-001, L-002, and L-003 have owning source changes, exact counterexample/matrix coverage, browser behavior proof, atomic database regression proof, and build/isolation verification. The Design Studio is ready for review before the separate visual realignment pass; it is not yet visually production-ready at the recon's blocked tablet/phone viewports.
