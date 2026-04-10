# Aesthetic Verse Scrollbars and Post-Focus Tracker Follow-up

Date: 2026-04-09

## Scope
- Thin the remaining oversized Aesthetic Verse scrollbars in:
  - post focus
  - discovery filters/history
  - the right chat/tracker rail shell
- Investigate the bug where opening the Aesthetic Tracker from post focus and then closing it makes the focused post appear to vanish until reload

## Fixed

### 1. Remaining oversized Aesthetic Verse scrollbars

Updated:
- `rora-frontend/src/verse.css`

Code-level root cause:
- The repo already had a shared thin-scrollbar block, but the specific scrollers the user was still seeing were not all covered by that selector set.
- The missing paths were the actual left/right region scroll shells and the post-focus scroll hosts:
  - `.verse-surface .region-left:has(> .block-aestheticDiscovery)`
  - `.verse-surface .block-aestheticDiscovery .aest-disc__history`
  - `.verse-surface .block-aestheticDiscovery .aest-disc__list`
  - `.verse-surface .region-center:has(> .block-postFocus)`
  - `.verse-surface .block-postFocus .v-postFocus-scroll`
  - `.verse-surface .block-postFocus .v-postFocus-panelScroll`
  - `.verse-surface .block-postFocus .v-postFocus-rightScroll`
  - `.verse-surface .region-right:has(> .block-chatLobby)`

What changed:
- Added those selectors to the existing thin-scrollbar treatment block instead of creating a new scrollbar system.
- Reused the same existing values:
  - `scrollbar-width: thin`
  - `scrollbar-color: rgba(255,255,255,0.18) transparent`
  - `::-webkit-scrollbar { width: 4px; height: 4px; }`

Result:
- Discovery/filter, post-focus, and the chat/tracker rail now share the same thin scrollbar treatment already used elsewhere in the Aesthetic Verse.

### 2. Post-focus media frame collapse guard when closing tracker

Updated:
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`

Best-supported root cause from code audit:
- I did not find a route-state teardown path that should remove post focus when the tracker overlay closes.
- `OPEN_AESTHETIC_TRACKER` only adds `overlayOverride`.
- `CLOSE_OVERLAY` uses `patchState({ overlayOverride: null })`, which preserves `regionOverride.center`, `postFocus`, and the existing post-focus shell state.
- The weaker point was the post-focus carousel frame itself:
  - `PostMediaCarousel` computes a measured `normalizedFrameHeight`
  - when that measurement is unavailable, the frame previously had no fallback height or aspect ratio
  - that means the media frame can collapse to zero height and make the focused media look like it disappeared

What changed:
- Added a fallback aspect-ratio style to the post-focus carousel frame when no measured height is available:
  - `aspectRatio: 1 / POST_FOCUS_FALLBACK_RATIO`

Why this is the smallest safe fix:
- It does not touch overlay logic
- It does not touch route/state contracts
- It keeps the existing measured-height path intact
- It prevents the media frame from collapsing when the measurement path blips during an overlay open/close cycle

Result:
- The focused post media should remain visible even if the carousel briefly loses its measured height after tracker overlay interaction.

## Partially Fixed / Needs Browser Validation

### Tracker close -> post focus appears to vanish

Status:
- Code path audited
- Guard patch applied
- Still needs a real browser click-through validation

Why this remains partially validated:
- This container cannot launch Playwright Chromium because the runtime is missing `libnspr4`, and there is no usable system browser installed.
- Because of that, I could not complete the final visual/click reproduction in a live browser session.

What I was able to prove:
- The overlay-close path in `VerseNav` does not obviously delete post-focus route state.
- The post-focus carousel did have a real zero-height fallback hole.
- The served remote source on `http://100.70.158.44:5173` now includes the fallback frame style.

Recommended live check:
- Open a media post in post focus
- Open the Aesthetic Tracker
- Close the tracker
- Confirm the focused post media remains visible without a reload

## Audit Mismatch

### Earlier scrollbar pass was incomplete

Mismatch:
- A prior report said the remaining Aesthetic Verse scrollers were already covered by the thin-scrollbar system.
- The actual selector audit showed the outer discovery rail shell, outer chat/tracker rail shell, and core post-focus scroll hosts were still missing from that shared block.

Correction:
- This pass extends the existing scrollbar system to those exact live paths instead of adding another parallel styling rule.

## Deferred
- Full live visual confirmation in a real browser runtime

## Verification

### Completed
- `npm run build` in `rora-frontend`
  - Passed
- Remote served-asset verification against `http://100.70.158.44:5173`
  - confirmed `/src/verse.css` contains the new thin-scrollbar selectors
  - confirmed `/src/blocks/features/grunge/postFocusBlock.jsx` contains the fallback `aspectRatio` for the post-focus carousel frame

### Not completed in this pass
- True live browser visual verification on `100.70.158.44`
  - blocked by missing browser runtime dependencies in this container (`libnspr4` missing for Playwright Chromium)

## Files Touched In This Pass
- `rora-frontend/src/verse.css`
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`
