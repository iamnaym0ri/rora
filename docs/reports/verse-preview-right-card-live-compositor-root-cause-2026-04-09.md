# Verse Preview Right Card Live Compositor Root Cause

Date: 2026-04-09

Scope: determine why `article.main-myverses-showcaseInfoCard.is-preview-page` still showed no visible blur in the embedded preview route after the shell-background-path patch.

## Result

Exact live root cause:

The shell-background-path patch was applied correctly in the embedded route, but the right card still lived under an animated ancestor:

- node: `aside.main-myverses-showcaseRail.is-preview-page`
- generic source rule: [rora-frontend/src/main/main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css#L6623)
- generic keyframes: [rora-frontend/src/main/main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css#L6916)

That rail animation was the remaining compositor boundary in the broken path. In Brave-style compositor behavior, the card kept its `backdrop-filter` property but did not visibly sample the shell background while its ancestor rail was still animated/composited.

This was verified live against:

- `http://100.70.158.44:5173/main/aesthetics/preview`

using Playwright on the live page with only the auth/legal endpoints stubbed so the real embedded shell branch mounted.

## Live Verification

Verified in the embedded render path:

- `.main-verse-preview-viewportBg` was not rendered.
- `.main-verse-preview-page` had `isolation: auto`, not `isolate`.
- `setVerseShellBackground(backgroundImageUrl || null)` was active from [rora-frontend/src/pages/VersePreviewPage.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/VersePreviewPage.jsx#L141).
- `.main-shell-bg-layer` held the preview background image.
- the shell background was truly behind the card inside `.main-shell-root`.
- the right card still looked sharp until the rail ancestor animation was disabled.

Embedded-route DOM facts from the live probe:

- preview page class: `main-section main-verses-section main-verse-preview-page is-shell-embedded`
- preview page isolation: `auto`
- shell root class: `main-shell-root has-shell-background`
- shell background image: `AestheticBackGrnd.jpg`
- right card selector: `article.main-myverses-showcaseInfoCard.is-preview-page`

## Working Vs Broken Paths

Working blur nodes:

- `.main-top-left`
- `.main-top-right`
- `.main-top-search`
- `.main-bottom-dock-inner`

Broken node:

- `article.main-myverses-showcaseInfoCard.is-preview-page`

Working nodes sampled:

- the shell background image from `.main-shell-bg-layer`
- the root dark overlay from `.main-shell-root::before`

Broken node sampled from the same shell root only after the rail animation was removed.

Key ancestor-chain difference:

- working top chrome nodes live under `header.main-top-chrome`, a fixed shell sibling.
- the broken card lives under `section.main-verse-preview-page > ... > aside.main-myverses-showcaseRail.is-preview-page > article.main-myverses-showcaseInfoCard.is-preview-page`.

Important nuance:

- `transform` alone was not the whole story. `nav.main-bottom-dock` also has a transform and still blurs correctly.
- the incomplete earlier assumption was that fixing the background source would be sufficient.
- the live experiments showed the remaining blocker was the animated preview rail ancestor in the embedded content subtree.

## Proof Sequence

1. Embedded route before final fix:

- no local preview viewport background
- no preview-page isolation
- shell background image present on `.main-shell-bg-layer`
- right card still not visibly blurred
- rail ancestor had a live computed transform from the shared fade-in animation

2. Browser-side experiment:

- applied `rail.style.animation = 'none'`
- applied `rail.style.transform = 'none'`
- result: the right card immediately showed visible blur

3. Isolation test:

- CSS override set rail `transform: none`
- blur was still visually absent until the animation itself was disabled

4. Final fix:

- disabled the preview rail animation only in the embedded preview route
- forced `transform: none` there as belt-and-suspenders
- live probe then showed the card blurring correctly

## Why The Property Existed But The Effect Was Absent

`backdrop-filter` on the card was valid and active the whole time.

The missing effect was not a declaration problem. It was a compositor-path problem:

- the card sat under an animated ancestor rail
- that rail stayed on its own animated/composited path in the embedded subtree
- Brave-style rendering kept the card from visibly sampling the shell background through that ancestor path

So the property existed, but the visible backdrop being sampled was effectively wrong for the card until the rail animation was removed.

## Minimal Patch

Applied at:

- [rora-frontend/src/main/main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css#L6738)

Patch:

```css
.main-verse-preview-page.is-shell-embedded .main-myverses-showcaseRail.is-preview-page {
  animation: none;
  transform: none;
}
```

This is intentionally narrow:

- only the embedded preview rail is changed
- no blur values were increased
- no unrelated layout or design changes were made
- the shell-background-path work in [rora-frontend/src/pages/VersePreviewPage.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/VersePreviewPage.jsx#L141) remains in place because it was correct

## Fixed / Partially Fixed / Audit Mismatch / Deferred

Fixed:

- embedded preview route now uses the shell background path
- embedded preview right rail no longer keeps the blur card behind the animated compositor boundary

Partially fixed:

- the earlier shell-background patch fixed the background source mismatch, but it did not fully fix the visible blur issue by itself

Audit mismatch:

- the previous root-cause report over-attributed the failure to the background-source path
- live DOM/compositor testing showed that hypothesis was incomplete

Deferred:

- the left hero column still uses the shared `main-owned-showcase-fade-in` animation
- it was not implicated in the broken right-card blur after live verification, so it was left unchanged

## Verification

Code verification:

- `npm run build` in `rora-frontend` passed

Live-path verification:

- embedded route checked on `http://100.70.158.44:5173/main/aesthetics/preview`
- Playwright live probe confirmed:
  - `.main-verse-preview-viewportBg` absent
  - preview page isolation removed in embedded mode
  - shell background image present on `.main-shell-bg-layer`
  - preview rail override active
  - visible blur returned on the right card after the final rail animation fix
