# iPad Tablet Media Query Detection Fix Report

Date: 2026-04-11

## Scope
- Investigate why the tablet/iPad UI looked correct in desktop responsive emulation but failed on a real iPad.
- Focus on the main shell, Overview, Verse Hub, and related tablet-only layout gates.
- Preserve existing request/response behavior and limit the change to frontend tablet detection/layout wiring.

## Problem
- In Chrome responsive mode, the iPad-oriented layouts appeared to activate correctly for:
  - Overview orbit/widget layout.
  - Verse Hub tablet layout.
  - The newer self-verse / verse-adjacent tablet surfaces.
- On a real iPad, the same screens reportedly fell back to non-tablet behavior:
  - Overview overflowed and clipped.
  - Verse Hub layout did not take the intended tablet form.
  - The issue reproduced outside the original browser profile, which suggested the tablet rules were not dead code and the problem was not a local browser cache artifact.

## Discovery
- The frontend had a repeated tablet gate built around the same media-query pattern:
  - `(min-width: 600px) and (max-width: 1399px) and (pointer: coarse)`
  - `(min-width: 600px) and (max-width: 1399px) and (hover: none)`
- That pattern was used in both JavaScript layout activation and CSS layout styling.
- Relevant locations before the fix included:
  - [`rora-frontend/src/main/MainShell.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/MainShell.jsx)
  - [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx)
  - [`rora-frontend/src/main/sections/VersesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/VersesSection.jsx)
  - [`rora-frontend/src/main/sections/FeedSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx)
  - [`rora-frontend/src/main/sections/ProfileSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx)
  - [`rora-frontend/src/main/messages/MessagesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/messages/MessagesSection.jsx)
  - [`rora-frontend/src/verseNav.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verseNav.jsx)
  - [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css)
  - [`rora-frontend/src/verse.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verse.css)
- Overview also had extra height-band detection for the 1000px / 1080px / 1200px ranges, and those queries were separately evaluated in JavaScript in [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx).
- I ruled out the simplest viewport-meta failure because [`rora-frontend/index.html`](/home/iamnaym0ri/projects/rora/rora-frontend/index.html:6) already includes `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`.

## Likely Cause
- Best current explanation:
  - Real iPad Safari can present more desktop-class pointer/hover characteristics than Chrome responsive emulation.
  - In that case, `pointer: coarse` and/or `hover: none` may not be the right primary signals even though the device is still touch-capable.
  - The same device can still expose touch through `any-pointer: coarse` or `any-hover: none`.
- Why this likely broke the layout so completely:
  - JavaScript state did not enter tablet mode because the media query did not match.
  - CSS tablet blocks also did not apply because they used the same narrow gate.
  - That meant the app lost both the `.is-tablet-layout` class-level structure and the tablet-only CSS rules at the same time.
- Extra contributing risk:
  - Some media-query listeners were still using `MediaQueryList.addEventListener()` without a fallback to `addListener()`.
  - That is not the main root-cause guess, but it was a Safari-compatibility weakness worth removing while touching the same code.

## Guesses And Outside-Analysis Context
- Highest-confidence hypothesis:
  - The mismatch is between emulated pointer/hover media features and real iPad Safari’s reported input model.
- Secondary hypothesis if the problem persists after this fix:
  - The broad tablet gate may start matching, but the Overview height sub-ranges may still miss on-device because Safari’s effective viewport height can differ from emulator values once browser chrome and dynamic viewport behavior are involved.
  - If that happens, the next measurements to log on-device are:
    - `window.innerWidth`
    - `window.innerHeight`
    - `window.visualViewport?.width`
    - `window.visualViewport?.height`
    - `document.documentElement.clientWidth`
    - `document.documentElement.clientHeight`
    - `matchMedia('(pointer: coarse)').matches`
    - `matchMedia('(hover: none)').matches`
    - `matchMedia('(any-pointer: coarse)').matches`
    - `matchMedia('(any-hover: none)').matches`
    - `matchMedia('(min-width: 810px) and (max-width: 1032px) and (min-height: 1080px) and (max-height: 1199px)').matches`
- Why this context matters:
  - The current fix addresses the strongest shared failure mode across Overview, Verse Hub, and the verse tablet surface.
  - If device retest still shows a problem, the next branch is likely viewport-height banding rather than the general tablet gate.

## Fixed
- Added a shared tablet-query helper in [`rora-frontend/src/main/utils/tabletMedia.js`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/utils/tabletMedia.js:1).
- That helper now treats a viewport as tablet-like when the width range matches and any of these media signals match:
  - `pointer: coarse`
  - `hover: none`
  - `any-pointer: coarse`
  - `any-hover: none`
- Replaced the duplicated JavaScript tablet gates with the shared query in:
  - [`rora-frontend/src/main/MainShell.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/MainShell.jsx:314)
  - [`rora-frontend/src/main/sections/FeedSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx:1098)
  - [`rora-frontend/src/main/messages/MessagesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/messages/MessagesSection.jsx:280)
  - [`rora-frontend/src/main/sections/ProfileSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx:978)
  - [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx:1528)
  - [`rora-frontend/src/main/sections/VersesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/VersesSection.jsx:431)
  - [`rora-frontend/src/verseNav.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verseNav.jsx:405)
- Broadened the Overview height-range matching to use the same tablet-like detection model in:
  - [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx:1543)
- Broadened the CSS tablet gates so the actual tablet styling can apply when the browser only exposes touch through `any-*` features:
  - [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css:14681)
  - [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css:16869)
  - [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css:16984)
  - [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css:17229)
  - [`rora-frontend/src/verse.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verse.css:12847)
- Added Safari-safe `MediaQueryList` listener fallback where it was still missing:
  - [`rora-frontend/src/main/MainShell.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/MainShell.jsx:318)
  - [`rora-frontend/src/main/messages/MessagesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/messages/MessagesSection.jsx:284)
  - [`rora-frontend/src/verseNav.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verseNav.jsx:408)

## Partially Fixed
- The codebase now recognizes more real iPad/browser input-reporting combinations as tablet layouts.
- I could not confirm the behavior on an actual iPad from this environment, so the device-side result is still pending physical retest.

## Deferred
- I did not retune the actual 1000px / 1080px / 1200px Overview height numbers themselves.
- I did not add device telemetry/logging UI for on-device viewport diagnostics.
- I did not resolve unrelated pre-existing lint errors elsewhere in the frontend.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
- Ran `npm run lint` in `rora-frontend`.
- Result: failed due unrelated pre-existing lint errors in untouched files such as:
  - [`rora-frontend/src/blocks/features/grunge/aestheticTabletBoardBlock.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/blocks/features/grunge/aestheticTabletBoardBlock.jsx)
  - [`rora-frontend/src/main/messages/components/SharedPostCard.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/messages/components/SharedPostCard.jsx)
  - [`rora-frontend/src/main/sections/FeedSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/FeedSection.jsx)
  - [`rora-frontend/src/main/sections/ProfileSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx)
  - [`rora-frontend/src/main/sections/VersesSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/VersesSection.jsx)
  - [`rora-frontend/src/main/utils/verseVisuals.js`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/utils/verseVisuals.js)
  - [`rora-frontend/src/verseNav.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/verseNav.jsx)
- I also attempted a Playwright/browser-level check to inspect pointer and hover media-feature behavior, but the local browser runtime could not launch because required system libraries were missing (`libnspr4.so`), so that verification path was blocked in this environment.

## Recommended Device Retest
- Retest on a real iPad in both portrait and landscape for:
  - `/main/overview`
  - `/main/verses`
  - the self-verse / verse-adjacent tablet flow you called out
- Specifically confirm:
  - Overview enters tablet layout instead of desktop/fallback layout.
  - Overview orbit no longer clips or overflows.
  - Verse Hub uses the tablet structure instead of the non-tablet fallback.
  - The newer self-verse UI now inherits the tablet gate correctly.
- If any one of those still fails, collect the viewport and `matchMedia()` values listed in the “Guesses And Outside-Analysis Context” section before making another layout pass.
