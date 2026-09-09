# Phone profile action-button height alignment

Date: 2026-09-04

## Scope

- Match the Edit Profile and Share button heights in the phone profile header.
- Reduce both buttons slightly without changing the circular ellipsis control.

## Fixed

- Replaced the shared 38px minimum with an explicit 36px height and minimum height for the rectangular profile actions.
- Added border-box sizing so the border cannot produce a visual height mismatch.
- Retained shared vertical centering, pill radius, typography, and spacing.
- Preserved the ellipsis as a distinct 38px circular icon button.

## Partially fixed

- None.

## Deferred

- None.

## Audit mismatches

- None found.

## Verification

- `npx playwright test tests/visual/mobile-profile-phase5.spec.ts --grep "identity, stats, activity"` — 1/1 passed and confirmed Edit Profile and Share both measure exactly 36px high.
- `git diff --check` — passed.
