# Profile friends empty-state refinement

Date: 2026-08-26  
Status: implemented and verified

## Scope

Refined the empty-state message inside the collapsed Friends/Mutual Friends profile rail without changing panel behavior, copy, or data loading.

## Fixed

- Preserved the existing vertical writing mode required by the 128px collapsed rail.
- Increased the empty-state type from `.58rem` to `.92rem` and set a `600` weight for significantly stronger visual presence.
- Increased letter spacing from `.16em` to `.24em` and line height from `1` to `1.12`, allowing the message to occupy substantially more of the available vertical space while retaining the existing overflow guard.

## Verification

- Frontend production compilation completed successfully.
- `git diff --check` passed for the stylesheet and this report.

No API, state, persistence, or backend behavior changed.
