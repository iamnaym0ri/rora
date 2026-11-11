# Desktop feed, Verse library and comment overlays

Owner request: 10 November 2026. Baseline: `99026d7c2` on `main`.

## Implemented

| Request | Result |
| --- | --- |
| Center the feed loading state | The loader centers within the feed column below its heading, rather than the whole browser viewport. Pagination loading is centered as well. |
| Central desktop comment overlays | Feed comments, Verse hub/library comments and expanded profile comments use a centered, rounded dialog. The title is centered, the X sits at the top right, the comments scroll independently, and the composer stays at the bottom with send on its right. |
| Verse hero actions beside favourite | Like, comment and share occupy the top-right row alongside favourite. Removed the action row's background pill. Icons match the favourite's 30px size, with smaller counts, hover/press feedback and a like animation. |
| Library heading | The real “The Verse Library” heading is rendered into the top chrome; “Rora.Verses” is hidden only while that desktop library heading is present. |
| Wider library cards | Regular cards use a 504–640px width, twice the previous 252–320px range, capped by the available width. Artwork extends behind the title and description. Actions sit beneath the image, with Enter/Preview at the far right. Removed the redundant footer access label and added a 12px corner radius. |
| Four predefined cards | Aesthetic joins Anime, Car and Tech in a desktop presentation shelf. Four equal columns fill the available library width; narrower desktop windows use two columns below 1200px and one below 761px. |
| Profile comment carousel | The rotating comment preview is hidden on desktop profile Verse cards. The inline thread and its expand control remain available. |

All requested items are implemented. Nothing is deferred from this desktop batch.

## Implementation and boundaries

The desktop implementation lives in `rora-frontend/src/desktop/`:

- `installDesktop.js` loads the stylesheet and maintains `data-rora-desktop` as the window crosses Rora's existing phone and tablet queries. Every presentation rule is scoped to that attribute.
- `desktop.css` handles loader placement, comments/share dialog presentation, hero actions, profile preview removal and library styling. While a profile comments dialog is open, the profile's ancestor animation and backdrop filter stop creating a local containing block, allowing the fixed dialog to center on the viewport.
- `VersesRoute.jsx` retains the existing shared hub and selects the separate desktop library when Library is active.
- `VerseLibrary.jsx` uses the existing catalog endpoints, cursor validation, row merging, identity/title components, engagement controls, preview/entry helpers, Creator flow and account-scoped read cancellation. It preserves server search/filtering, errors, retry, entry guards and membership-based Enter/Preview actions.
- `libraryShelves.js` changes shelf placement only. The canonical Aesthetic ID/slug joins the server's predefined shelf in desktop presentation; its admission, visibility and membership fields remain unchanged.

The only shared-source edits are the desktop entry gates in `src/App.jsx` and `src/main/MainContent.jsx`. Both include the app-build and desktop-disable flags and Rora's phone/tablet viewport tests. These gates compile out of both frozen reference builds. Fresh phone/tablet visits do not import desktop modules; resizing a desktop window down also removes the desktop styles and switches back to the original renderer.

The comment controller, shared comment rendering, draft storage, send/reply/edit/delete handling, engagement store, share delivery flow, modal focus handling and native files were not modified. Escape and focus return were verified. Existing local proxy/CSRF/UUID development changes and other workspace reports were retained.

No backend code, production environment, database, dependency lockfile, freeze reference or `prod-pin` change. No commit, push, deployment or phone installation was performed.

## Verification

- **Nine Playwright browser checks: PASS.** Actual application routes and shared components were exercised with synthetic API fixtures. No test sent a real comment, like or share to the hosted backend.
  - Four equal predefined cards, six catalog rows across paginated reads, wide regular cards, title placement, artwork/copy bounds and action alignment.
  - Like/unlike, centered Verse comments, draft retention across dismissal, correct comment POST target/body, composer clearing after acknowledgment, and correct copied Verse share URL.
  - Hub action alignment with favourite and transparent action background.
  - Feed loading placement and central feed comments.
  - Expanded profile comments, hidden rotating preview, usable composer, Escape dismissal and focus return.
  - Desktop → phone → desktop resize behavior.
  - Fresh authenticated phone and touch-tablet routes requesting no desktop modules.
  - Server search, empty results, service errors and successful retry.
- **Scoped ESLint: PASS**, for `src/App.jsx`, `src/main/MainContent.jsx` and `src/desktop/`.
- **`git diff --check`: PASS.**
- **Final `phone:freeze-check`: PASS.** App bundle: 152 byte-identical files (`cacdad7a943aa6d5`); web-phone/tablet reference: 192 byte-identical files (`ee650808577419f7`). Native shells and locked dependencies unchanged, against release 2.2.13 (`c1e0562f6075`).
- **Final `phone:freeze-gate`: PASS.** Three desktop output files; none requested at the five phone/tablet sizes, loaded at desktop size. The production website build completed as part of this gate. The documented temporary legal-renderer dep-scan shutdown messages were non-fatal; final command exit was zero.

Screenshots were inspected at 1440×900 and 1920×1080. The test suite covers Chromium; an owner-authenticated live-data smoke test in other browsers was not performed.

## Local preview and evidence

Local development server: **http://100.70.158.44:5173/**. The Windows-host URL and desktop stylesheet both returned HTTP 200 after the server was restarted. The frontend continues using the previously configured hosted backend through the local proxy.

Evidence directory: `/home/iamnaym0ri/rora-maintenance/2026-11-10-desktop-ui/`

- `browser-tests.log`, `freeze-check.log`, `freeze-gate.log`, `lint.log`, `final-verification.json`
- `library-1440.png`, `library-1920.png`
- `feed-loading-1440.png`, `verse-comments-1440.png`, `verse-share-1440.png`, `profile-comments-1440.png`

Browser checks can be rerun with the local frontend running:

```bash
cd /home/iamnaym0ri/projects/rora/rora-frontend
RORA_DESKTOP_EVIDENCE_DIR=/home/iamnaym0ri/rora-maintenance/2026-11-10-desktop-ui \
  npx playwright test --config tests/desktop-ui.config.ts
npm run phone:freeze-check
npm run phone:freeze-gate
```

Use the installed Node 22.23.4 toolchain, as used for this verification. Never re-record the phone freeze for desktop changes.
