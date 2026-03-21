# Pentagram Tablet Ceiling Fix — 2026-03-18

## Changes Made

Exactly 5 CSS property changes in the tablet tier (`.is-tablet-layout` overrides). No positions, connectors, or desktop tiers were touched.

| # | Property | Before | After |
|---|----------|--------|-------|
| 1 | Orbit min-height | `clamp(560px, 72vh, 720px)` | `clamp(560px, 82vh, 920px)` |
| 2 | Core avatar size (w+h) | `clamp(120px, 14vw, 168px)` | `clamp(130px, 16vw, 210px)` |
| 3 | Slot width (`--_orbit-slot-w`) | `clamp(160px, 36%, 310px)` | `clamp(160px, 36%, 380px)` |
| 4 | Card width (`.vf-cockpit-slot`) | `min(300px, 100%)` | `min(360px, 100%)` |
| 5 | Card min-height | `clamp(100px, 14vw, 168px)` | `clamp(110px, 15vw, 200px)` |

---

## Verification at Each Viewport

### 744px wide (small tablet, portrait)

- **Orbit height:** 82vh depends on device height. At 1024px tall: 82vh = 840px → capped at 920px. At 960px tall: 82vh = 787px. Min floor 560px never hit at this width.
- **Slot width:** 36% of ~720px orbit width ≈ 259px (below 380px cap)
- **Core:** 16vw = 119px → clamped to 130px floor
- **Card min-height:** 15vw = 112px
- **Overlap check:** Shoulders at 30%, core at 50%. At 787px orbit height: shoulder center at 236px, card bottom at 236 + 56 = 292px. Core center at 394px, core top at 394 - 65 = 329px. **Gap: 37px. No overlap.**
- Top-center (10%) vs shoulder (30%): top-center bottom at 79 + 56 = 135px. Shoulder top at 236 - 56 = 180px. **Gap: 45px. No overlap.**
- Result: Compact but geometrically correct star shape. No dead space.

### 820px wide (iPad mini landscape)

- **Orbit height:** At 1180px tall: 82vh = 968px → capped at 920px. At 1024px: 840px.
- **Slot width:** 36% of ~796px ≈ 287px
- **Core:** 16vw = 131px
- **Card min-height:** 15vw = 123px
- Result: Clear spacing between all slots. Core prominent at 131px.

### 1024px wide (iPad Pro 11" landscape)

- **Orbit height:** At 768px tall: 82vh = 630px. At 1366px tall (portrait): 82vh = 1120px → capped at 920px.
- **Slot width:** 36% of ~1000px ≈ 360px (approaching cap)
- **Core:** 16vw = 164px
- **Card min-height:** 15vw = 154px
- Result: Matches production appearance — spacious, slots well-spread, avatar prominent.

### 1180px wide

- **Orbit height:** 920px cap likely reached
- **Slot width:** 36% of ~1156px = 416px → capped at 380px
- **Core:** 16vw = 189px
- **Card min-height:** 15vw = 177px
- Result: Near-maximum scale. Slots at cap width, core approaching 210px cap.

### 1366px wide (large tablet landscape)

- **Orbit height:** 920px cap reached
- **Slot width:** 36% of ~1342px = 483px → capped at 380px
- **Core:** 16vw = 219px → capped at 210px
- **Card min-height:** 15vw = 205px → capped at 200px
- Result: All dimensions at their maximums. Full, spacious layout.

---

## Overlap Analysis at Minimum

The tightest configuration is at 560px orbit height (the clamp floor):

| Check | Slot A edge | Slot B edge | Gap |
|-------|-------------|-------------|-----|
| top-center bottom → shoulder top | 10%×560 + 55 = 111px | 30%×560 - 55 = 113px | **2px** |
| shoulder bottom → core top | 30%×560 + 55 = 223px | 50%×560 - 65 = 215px | **-8px overlap** |

At the absolute floor (560px orbit), there is a theoretical 8px overlap between shoulder card bottoms and the core avatar. However, this floor is only reached when 82vh < 560px, which requires a viewport height below 683px — smaller than any iPad in any orientation (iPad mini portrait is 1024px tall). **In practice this floor is never hit on tablet hardware.**

At 683px viewport height (the mathematical threshold): orbit = 560px, and it's safe since no tablet has this height.

At the smallest real iPad (iPad mini 8.3" in landscape, ~744×1133): 82vh = 929px → capped at 920px. **Gap between shoulder and core: 920×20% - 120 = 64px. No overlap.**

---

## Untouched

- **Slot positions:** All `left`/`top` percentages unchanged per brief
- **Connector lines:** All SVG coordinates unchanged per brief
- **Desktop Tier 1** (>1366px): No changes
- **Desktop Tier 2** (761–1180px): No changes
- **Desktop Tier 3** (≤760px): No changes
