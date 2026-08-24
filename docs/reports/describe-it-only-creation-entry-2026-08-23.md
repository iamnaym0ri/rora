# Describe-it-only creation entry

Date: 2026-08-23

## Outcome

Fixed: the Describe it overlay is now the only user-facing Verse creation flow. The manual creation link, state transition, and `VerseCreatorFlow` import were removed from `VerseGenerateFlow.jsx`.

Fixed: the generation-unavailable message no longer directs users to a manual path that is not exposed.

Intentionally retained: `VerseCreatorFlow.jsx` and its supporting manual-creation code remain in the repository. They are not imported or mounted by the production Describe it flow, matching the decision to leave the component dormant for now.

Deferred: legacy tests and catalogs that directly exercise or describe the manual component remain available for its existing implementation coverage. Removing the component, its backend contracts, or those tests is outside this access-only change.

## Implementation

- Removed the `VerseCreatorFlow` import from `VerseGenerateFlow.jsx`.
- Removed `handBuild` state and the conditional manual Creator mount.
- Removed the `onHandBuild` form contract and “Build one by hand instead” control.
- Reworded the generation-unavailable error to offer retry guidance only.
- Added a source contract assertion that fails if the Describe it flow regains the legacy component name, manual link copy, or hand-build wiring.

## Reachability check

Repository search confirms that production frontend code has no `VerseCreatorFlow` import or JSX mount outside the dormant component itself. Remaining mentions are documentation comments, legacy test coverage, and the source contract assertion.

## Verification

- `node src/pages/__tests__/verseGenerateLogic.contract.mjs`: 14/14 passed.
- Targeted ESLint for `VerseGenerateFlow.jsx` and its contract test: passed with no findings.
- `npm run build`: passed; the prebuild command-panel contracts passed 18/18 and 9,267/9,267 before Vite built 2,432 modules.
- Production-entry search: no manual Creator import, mount, link copy, or hand-build wiring remains in `VerseGenerateFlow.jsx`.
- `git diff --check`: passed.
