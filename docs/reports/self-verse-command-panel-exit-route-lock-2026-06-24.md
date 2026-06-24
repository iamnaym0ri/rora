# Self-Verse Command Panel Exit And Route Lock - 2026-06-24

## Scope
- Added subtle floating motion to the self-verse command launcher.
- Added a dark command-panel `Exit Verse` button with an icon in the panel header.
- Routed explicit verse exit through the existing `EXIT_VERSE` intent.
- Blocked same-app browser back/outside-route attempts while inside a self-verse with command panel enabled.

## Fixed
- The launcher now has a reduced-motion-safe drift animation and pauses the drift while dragged.
- The launcher is available to every active self-verse user so the Command Panel can host universal chrome like exit; command rows remain role-gated by the existing registry.
- The command panel header now includes `Exit Verse` with a `LogOut` icon and responsive dark styling.
- `EXIT_VERSE` marks the exit as intentional, clears verse route state, and replaces the current entry with the main app route.
- In self-verses, `EXIT_VERSE` intents from outside the command panel open the command panel instead of leaving.
- Browser `popstate` attempts that leave the current self-verse are intercepted before React Router consumes them and are restored to the current verse route.

## Partially Fixed
- Hard browser-level exits such as closing the tab, typing a new URL, or cross-document navigation cannot be fully suppressed by web apps. A native `beforeunload` guard is installed while route lock is active.

## Deferred
- No backend contract or Supabase changes were required.
- No recurring route-lock telemetry was added.

## Audit Mismatches
- Existing launcher behavior hid the command launcher from ordinary members. That conflicted with making the Command Panel the universal exit surface, so the launcher is now visible to members while protected commands stay disabled/hidden by role.

## Verification
- `npx playwright test tests/visual/self-verse-command-launcher.spec.ts` passed: 3 tests.
- `npm run build` passed.
- `npx eslint src/blocks/features/commandPanelBlock.jsx src/blocks/features/selfVerseCommandLauncher.jsx src/verseNav.jsx` passed with 0 errors and 2 pre-existing hook dependency warnings in `verseNav.jsx`.
- `git diff --check -- rora-frontend/src/selfVerseCommandLauncher.css rora-frontend/src/blocks/features/selfVerseCommandLauncher.jsx rora-frontend/src/blocks/features/commandPanelBlock.jsx rora-frontend/src/verse-channel-hub.css rora-frontend/src/verseNav.jsx rora-frontend/tests/visual/self-verse-command-launcher.spec.ts` passed.
