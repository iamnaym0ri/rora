# Main Navbar Post Label

Date: 2026-06-18

## Fixed

- Changed the visible desktop top-navbar posting action from `Create` to `Post`.
- Preserved the existing composer click behavior and `Create on Main` accessible contract.

## Verification

- `npx eslint src/main/MainShell.jsx`
- The focused Verse Preview Playwright regression asserts that `.main-top-create-btn` displays `Post`.
- `git diff --check` passed for the touched files.

## Partially Fixed

- None.

## Deferred

- None.

## Audit Mismatch

- None.
