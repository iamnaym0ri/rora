# Admin Portal Input Theme + Review Queue Bulk Clear

Date: 2026-04-19

## Scope

Address two admin-portal issues:
- remove mismatched grey-filled text inputs so admin controls match the portal's transparent input treatment
- verify whether flagged-post bulk clear exists, and make that workflow discoverable for mods/admins/root

## Fixed

### Transparent input styling in portal panels

Updated the shared admin portal CSS so text-like controls inside portal panels inherit the transparent, underline-only treatment instead of falling back to browser default grey field fills.

What changed:
- expanded the shared control selector in `rora-admin-portal/src/index.css`
- covered `input`, `select`, `textarea`, and inline selects inside:
  - `.screen-panel`
  - `.form-panel`
  - `.secret-panel`
  - `.step-up-panel`
  - `.overlay-panel`
  - `.emergency-panel`
- added matching focus and placeholder styling so bare controls now visually align with existing `.field` inputs

Impact:
- fixes the grey backgrounds shown in the backer-code admin screens
- also catches other bare admin-portal inputs that were missing the shared transparent theme
- intentionally does not change the gate/login screen styling

### Review queue bulk clear discoverability

Verified that bulk moderation already existed before this change:
- frontend batch-selection flow was already implemented in `rora-admin-portal/src/screens/QueueScreen.jsx`
- backend batch endpoint already existed at `POST /actions/batch`
- backend permissions already allowed `batch_action` at mod tier in `backend-logic/moderationArch/privilege/privilegePolicyGate.js`

What changed:
- added an explicit `Bulk clear flagged` call-to-action on the flagged queue when the operator has batch clear capability
- added clearer inline guidance while selection mode is active
- kept the existing batch bar flow, but made the entry point obvious
- tightened frontend gating so selection-based batch tooling now respects `batch_action`
- normalized the batch confirmation copy to singular/plural item wording

Impact:
- mods, admins, and root users can still bulk clear flagged false positives
- the workflow is now easier to find:
  1. open flagged queue
  2. click `Bulk clear flagged`
  3. select one or more items
  4. click `Clear` in the batch bar
  5. confirm

## Verification

Ran:
- `npm run build` in `rora-admin-portal` — passed
- `npm run test:visual -- --grep "queue quarantine and remove confirmations require a reason code|flagged queue exposes bulk clear for false positives"` in `rora-admin-portal` — attempted, but Playwright could not launch Chromium in this environment because `libnspr4.so` is missing

Additional verification:
- updated portal visual-test mocks so `batch_action` is included for mod/admin/root test sessions
- added a batch-action mock for `POST /actions/batch`

## Partially fixed

- Bulk clear already existed in the product logic; this pass focused on discoverability rather than redesigning the entire queue action flow.

## Deferred

- No backend moderation contract changes were made because the required batch-clear capability already existed and was properly permission-gated.

## Audit mismatch

- None found for the reviewed bulk-clear path. Frontend, router, and privilege policy all support batch clear after aligning the UI affordance with the existing capability.
