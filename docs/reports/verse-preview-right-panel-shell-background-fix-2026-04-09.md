# Verse Preview Right Panel Shell Background Fix

Date: 2026-04-09

## Summary

This pass revisits the preview-page blur issue after the first card-surface patch did not change the real Brave result.

The actual problem was deeper than a missing blur declaration on the right panel itself:
- the working shell blur surfaces on the embedded preview route were blurring the root shell background layer
- the right preview details card was inside a different, preview-local backdrop chain
- that preview-local backdrop chain was created by a dedicated fixed background node inside an isolated preview section

As a result, the right details card did not share the same backdrop/compositing path as the navbar and bottom dock that visibly blurred correctly in Brave.

## Exact Preview Page Implementation

Route:
- `rora-frontend/src/pages/VersePreviewPage.jsx`

Right-side details panel node:
- `article.main-myverses-showcaseInfoCard.is-preview-page`

Relevant wrappers:
- `section.main-section.main-verses-section.main-verse-preview-page`
- `div.main-verse-preview-showcaseWrap`
- `div.main-myverses-panel.main-verse-preview-panel`
- `aside.main-myverses-showcaseRail.is-preview-page`

Source references:
- `rora-frontend/src/pages/VersePreviewPage.jsx:150`
- `rora-frontend/src/pages/VersePreviewPage.jsx:162`
- `rora-frontend/src/pages/VersePreviewPage.jsx:192`

## Working Blur Components On The Same Page

Working shell blur surfaces:
- `.main-top-left`
- `.main-top-right`
- `.main-top-search`
- `.main-bottom-dock-inner`

Relevant selectors:
- `rora-frontend/src/main/main.css:449`
- `rora-frontend/src/main/main.css:642`
- `rora-frontend/src/main/main.css:682`

Important difference:
- those shell surfaces live as siblings of the stage content under `MainShell`
- they blur the existing root shell background stack (`.main-shell-bg-layer`)

Shell background pipeline:
- `rora-frontend/src/main/MainShell.jsx:1022`
- `rora-frontend/src/main/MainShell.jsx:1137`
- `rora-frontend/src/main/MainContext.jsx:46`
- `rora-frontend/src/main/sections/VersesSection.jsx:617`

## Exact Root Cause

### 1. Why `backdrop-filter` appeared crossed out

The preview wrapper the user was likely inspecting really does disable blur:
- `.main-verse-preview-showcaseWrap` sets `backdrop-filter: none`
- `.main-verse-preview-panel` sets `backdrop-filter: none`

Selectors:
- `rora-frontend/src/main/main.css:6749`
- `rora-frontend/src/main/main.css:6766`

That crossed-out property was real, but it was only part of the story.
Those wrappers were intentionally reset to layout-only shells.

### 2. Why the visible right card still failed to blur correctly

The actual visible details card still had blur on the base selector:
- `.main-myverses-showcaseInfoCard`

Selector:
- `rora-frontend/src/main/main.css:6781`

But on the embedded shell route, the card was not blurring against the same backdrop as the working shell glass.

Instead, the preview route was doing this:
- rendering its own preview-only fixed background node: `.main-verse-preview-viewportBg`
- placing that node inside `.main-verse-preview-page`
- making `.main-verse-preview-page` isolated with `isolation: isolate`

Selectors:
- `rora-frontend/src/main/main.css:6722`
- `rora-frontend/src/main/main.css:6738`

And source:
- `rora-frontend/src/pages/VersePreviewPage.jsx:151`

So the blur paths diverged:

- Working chrome blur path:
  - `MainShell` root background stack
  - `.main-shell-bg-layer`
  - top chrome / bottom dock blur that root shell background directly

- Broken right card path:
  - preview-local fixed background node inside the section
  - isolated preview subtree
  - right card blur sampled a different local backdrop chain

This is why the first “strengthen the card surface” patch did not solve the real Brave issue.
The card already had blur declarations; it was attached to the wrong backdrop/compositing path for the embedded preview route.

## Minimal Fix

Files changed:
- `rora-frontend/src/pages/VersePreviewPage.jsx`
- `rora-frontend/src/main/main.css`

### What changed

1. Embedded preview now reuses the existing Verse shell background pipeline:
- `VersePreviewPage` reads `setVerseShellBackground` from `MainContext`
- when the preview is rendered inside `MainShell`, it pushes `backgroundImageUrl` into the shell background stack

Source:
- `rora-frontend/src/pages/VersePreviewPage.jsx:43`
- `rora-frontend/src/pages/VersePreviewPage.jsx:86`
- `rora-frontend/src/pages/VersePreviewPage.jsx:141`

2. The preview-local fixed viewport background is now only rendered for standalone preview mode:
- embedded shell route no longer mounts `.main-verse-preview-viewportBg`
- standalone route keeps the existing local background behavior

Source:
- `rora-frontend/src/pages/VersePreviewPage.jsx:151`

3. Preview-section isolation is now limited to standalone mode:
- `.main-verse-preview-page` no longer isolates by default
- `.main-verse-preview-page.is-standalone` keeps `isolation: isolate`

Selector:
- `rora-frontend/src/main/main.css:6722`
- `rora-frontend/src/main/main.css:6727`

### Why this is the smallest correct fix

- It reuses the same root shell background system already used by the working blur components on this page
- It keeps the layout and markup of the preview grid intact
- It does not restore blur to the intentionally transparent wrappers
- It keeps standalone preview behavior local and unchanged

## Why The Working Components Were Different

The navbar and bottom dock were already working because they blur the shell-level background stack owned by `MainShell`.

The right preview details card was different because it lived inside a preview-local isolated background subtree instead of sharing that shell-level background.

Once the embedded preview route was moved onto the existing `verseShellBackground` path, the right card and the working shell glass surfaces should all be sampling the same backdrop source again.

## Verification

### Fixed

- Traced the embedded preview route to the actual right card node and its wrappers
- Confirmed the wrapper-level `backdrop-filter: none` selectors that explain the crossed-out property
- Confirmed the embedded preview route was bypassing the existing shell background pipeline
- Updated the embedded preview route to use `setVerseShellBackground`
- Limited `.main-verse-preview-viewportBg` to standalone mode only
- Limited preview-section isolation to standalone mode only
- Ran `npm run build` in `rora-frontend`
- Result: success

### Partially Fixed

- The source-level backdrop-chain mismatch is corrected
- The first speculative card-surface pseudo-layer approach was removed because it did not address the real backdrop source mismatch

### Deferred

- Manual Brave normal-mode confirmation is still required on a machine with Brave available:
  - right panel visibly blurs
  - navbar still blurs
  - bottom dock still blurs
  - no layout shift
  - standalone preview still keeps its full-screen local background
  - Firefox remains acceptable

## Audit Mismatch

- The earlier report that focused only on the card surface was incomplete.
- The wrapper reset and the card blur declarations were both real, but the embedded preview route’s background/compositing path was the actual missing piece.
