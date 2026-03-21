# Pentagram Scaling Logic — Current State Report

**Date:** 2026-03-18
**Source files:** `rora-frontend/src/main/main.css`, `rora-frontend/src/main/sections/OverviewSection.jsx`

---

## 1. System Overview

The Overview section renders a pentagram (5-point star) layout: five verse slot cards arranged around a central user avatar, connected by SVG lines radiating from the core. All elements are absolutely positioned inside a `.main-cockpit-orbit` container using percentage coordinates with `transform: translate(-50%, -50%)` centering.

The system has **4 CSS tiers** that cascade by viewport width, plus a JS-driven tablet detection that applies a `.is-tablet-layout` class for touch devices.

---

## 2. Current Values — All Tiers

### Tier 1: Desktop Full (viewport > 1366px)

**Trigger:** Base CSS + `@media (min-width: 1367px)` upscaling

| Property | Value |
|----------|-------|
| Orbit min-height | `clamp(580px, 72vh, 860px)` |
| Core position | `left: 55%; top: 55%` |
| Core size | `clamp(176px, 11vw, 240px)` |
| Slot width | `min(clamp(340px, 22vw, 480px), 58%)` |
| Card width | `clamp(320px, 20vw, 460px)` |
| Card min-height | `164px` |

**Slot positions (asymmetric — offset for adjacent detail panel):**

| Slot | left | top |
|------|------|-----|
| top-center | 55% | 9% |
| top-left | 16% | 37% |
| top-right | 92% | 37% |
| bottom-left | 16% | 84% |
| bottom-right | 92% | 84% |

**Connectors:** Spread-center pattern — endpoints vary across (45–65, 45–62) region.
```
55,20 → 55,45    16,37 → 45,50    92,37 → 65,50    16,80 → 45,62    92,80 → 65,62
```

---

### Tier 2: Desktop Narrow (viewport 761–1180px)

**Trigger:** `@media (max-width: 1180px)` — grid collapses to single column

| Property | Value |
|----------|-------|
| Orbit min-height | `620px` |
| Core position | `left: 50%` (top inherits 55%) |
| Core size | `176px` (inherited) |
| Slot width | `clamp(160px, 36%, 310px)` |
| Slot min-width | `140px` |
| Card width | `min(325px, 100%)` (inherited) |
| Card min-height | `164px` (inherited) |

**Slot positions (symmetric, self-adjusting):**

| Slot | left | top |
|------|------|-----|
| top-center | `50%` | `10%` |
| top-left | `max(half, 18%)` | `34%` |
| top-right | `min(100%-half, 82%)` | `34%` |
| bottom-left | `max(half, 18%)` | `84%` (inherited) |
| bottom-right | `min(100%-half, 82%)` | `84%` (inherited) |

**Connectors:** Inherited from Tier 1 (desktop spread-center).

---

### Tier 3: Desktop Very Narrow (viewport ≤ 760px)

**Trigger:** `@media (max-width: 760px)` — cascades on top of Tier 2

| Property | Value |
|----------|-------|
| Orbit min-height | `560px` |
| Core position | `left: 50%` (inherited) |
| Core size | `130px × 130px` |
| Slot width | `clamp(140px, 34%, 270px)` |
| Slot min-width | `130px` |
| Card width | `min(260px, 100%)` |
| Card min-height | `clamp(90px, 12vw, 152px)` |
| Card min-width | `130px` |

**Slot positions:**

| Slot | left | top |
|------|------|-----|
| top-center | `50%` | `8%` |
| top-left | `max(half, 18%)` | `30%` |
| top-right | `min(100%-half, 82%)` | `30%` |
| bottom-left | `max(half, 18%)` | `80%` |
| bottom-right | `min(100%-half, 82%)` | `80%` |

**Connectors:** Inherited from Tier 1 (desktop spread-center).

---

### Tier 4: Tablet (600–1399px, touch device)

**Trigger:** CSS media query `(min-width: 600px) and (max-width: 1399px) and (pointer: coarse), (hover: none)` + JS-applied `.is-tablet-layout` class.

**Highest specificity** — the `.is-tablet-layout` class selector overrides any desktop breakpoint rules.

| Property | Value |
|----------|-------|
| Orbit min-height | `clamp(560px, 72vh, 720px)` |
| Core position | `left: 50%; top: 60%` |
| Core size | `clamp(160px, 18vw, 215px)` |
| Slot width | `clamp(160px, 35%, 320px)` |
| Slot min-width | `140px` |
| Card width | `min(300px, 100%)` |
| Card min-height | `clamp(130px, 19vw, 225px)` |
| Card min-width | `140px` |
| Label width | `min(290px, 100%)` |
| Label font | `clamp(.62rem, .7vw, .68rem)` |
| Layout gap | `clamp(.7rem, 2.5vw, .5rem)` |
| Layout padding | `15px 12px clamp(80px, 12vh, 120px)` |

**Slot positions (symmetric, self-adjusting):**

| Slot | left | top |
|------|------|-----|
| top-center | `50%` | `10%` |
| top-left | `max(half, 18%)` | `35%` |
| top-right | `min(100%-half, 82%)` | `35%` |
| bottom-left | `max(half, 18%)` | `85%` |
| bottom-right | `min(100%-half, 82%)` | `85%` |

**Connectors:** Single-center star — all converge at core `(50, 60)`.
```
50,10 → 50,60    18,35 → 50,60    82,35 → 50,60    18,80 → 50,60    82,80 → 50,60
```

---

## 3. Connector Line Alignment Analysis

Connector SVG polylines use percentage coordinates relative to the orbit container. The start point should match each slot's CSS `left`/`top` position; the end point should match the core's CSS position.

### Tablet Tier

| Slot | CSS position | Connector start | Aligned? |
|------|-------------|-----------------|----------|
| top-center | 50%, 10% | 50, 10 | Yes |
| top-left | ~18%, 35% | 18, 35 | Yes |
| top-right | ~82%, 35% | 82, 35 | Yes |
| bottom-left | ~18%, 85% | 18, **80** | **No — 5% drift** |
| bottom-right | ~82%, 85% | 82, **80** | **No — 5% drift** |
| Core | 50%, 60% | 50, 60 | Yes |

**Finding:** The bottom slot positions were adjusted from `80%` to `85%` but the connector start points still reference `80`. At a 700px orbit height this is a 35px vertical misalignment — the connector lines will appear to start above the bottom slot cards rather than from their centers.

### Desktop Tier

Desktop connectors use the spread-center pattern matching the asymmetric base positions (55%, 16%/92%). These have not been modified and remain aligned with the base slot positions.

---

## 4. Scaling Behavior at Key Viewports

### Tablet Tier

| Viewport | Orbit height | Slot width | Core size | Card height | Notes |
|----------|-------------|------------|-----------|-------------|-------|
| 600px | 560px (floor) | 35% = 210px | 160px (floor) | 130px (floor) | Tightest fit |
| 744px | 72vh ≈ varies by device height | 35% = 260px | 18vw = 134px → 160px floor | 19vw = 141px | |
| 820px | 72vh ≈ varies | 35% = 287px | 18vw = 148px → 160px floor | 19vw = 156px | |
| 1024px | 72vh ≈ varies | 35% = 320px (cap) | 18vw = 184px | 19vw = 195px | Slots hit cap |
| 1180px | 72vh ≈ varies | 320px (capped) | 18vw = 212px → 215px cap | 19vw = 224px | Near max |
| 1366px | 720px (cap) | 320px (capped) | 215px (capped) | 225px (capped) | All maxed |

**Note on orbit height:** `72vh` depends on viewport *height*, not width. On an iPad Pro 11" in landscape (1194×834): 72vh = 600px. In portrait (834×1194): 72vh = 860px → capped at 720px. The orbit height varies significantly by device orientation.

### Overlap Check at Minimum (560px orbit height, ~584px orbit width)

| Check | Calculation | Gap |
|-------|-------------|-----|
| top-center bottom → shoulder top | (10% × 560 + 65) vs (35% × 560 − 65) = 121 vs 131 | **10px** |
| shoulder bottom → core top | (35% × 560 + 65) vs (60% × 560 − 80) = 261 vs 256 | **−5px (overlap)** |
| core bottom → bottom top | (60% × 560 + 80) vs (85% × 560 − 65) = 416 vs 411 | **−5px (overlap)** |

*Card half-height estimated at 65px (130px min-height / 2). Core half-size at 80px (160px / 2).*

**Finding:** At the absolute floor orbit height (560px), there is a theoretical 5px overlap between shoulder cards and the core, and between the core and bottom cards. This floor requires a viewport height below 778px (560 / 0.72), which is shorter than any iPad in any orientation. The tightest real-world scenario is iPad mini landscape (~834px height → 72vh = 600px orbit), which yields positive gaps.

At 600px orbit height:
- Shoulder bottom vs core top: (35% × 600 + 65) vs (60% × 600 − 80) = 275 vs 280 → **5px gap**
- Core bottom vs bottom top: (60% × 600 + 80) vs (85% × 600 − 65) = 440 vs 445 → **5px gap**

These are tight but non-overlapping on real hardware.

---

## 5. Self-Adjusting Position Mechanics

Left-side slots use `left: max(var(--_orbit-slot-half), 18%)`:
- At 35% slot width: half = 17.5%. `max(17.5%, 18%) = 18%` — position is 18%, slot left edge sits 0.5% (≈3px at 600px orbit) from the orbit edge.
- If slot width increased above 36%: half > 18%, position shifts inward automatically.

Right-side slots use `left: min(100% - half, 82%)` — mirror logic.

This provides automatic edge-overflow protection without hard breakpoints.

---

## 6. Observations and Potential Issues

### 6a. Bottom connector misalignment (tablet)
Bottom slot CSS positions are at `top: 85%` but connector start points are at `y=80`. This creates a visible gap between where the line starts and where the card sits. **Recommend updating connectors to `18,85` and `82,85`.**

### 6b. Layout gap clamp inversion (tablet)
The cockpit layout gap is `clamp(.7rem, 2.5vw, .5rem)` — the minimum (.7rem ≈ 11.2px) is *larger* than the maximum (.5rem ≈ 8px). In CSS `clamp()`, when min > max, the min value wins and the preferred value is ignored. This effectively locks the gap at `.7rem` regardless of viewport. This may be intentional (fixed gap) but is an unusual pattern — typically the min should be smaller than the max.

### 6c. Core at 60% creates asymmetric star
The core sits at `top: 60%`, below vertical center. With top-center at 10% and bottom slots at 85%, the top arm (60% − 10% = 50% of orbit height) is substantially longer than the bottom arms (85% − 60% = 25%). This creates an intentionally top-heavy star shape rather than a regular pentagram. The connector lines reflect this — top lines are longer, bottom lines are shorter.

### 6d. Desktop Tier 2 bottom slots inherit base top: 84%
The ≤1180px breakpoint does not override `top` for bottom-left and bottom-right — they inherit `84%` from the base CSS. Meanwhile the tablet tier has them at `85%`. This 1% difference is minor but means the desktop narrow and tablet layouts have slightly different pentagram geometry.

---

## 7. Summary of Current State

| Aspect | Status |
|--------|--------|
| Slot symmetry (left ↔ right) | Correct — mirror positions via `max()`/`min()` |
| Core centering (horizontal) | Correct — `left: 50%` in all non-desktop-full tiers |
| Core vertical position | `60%` in tablet, `55%` in desktop — intentionally different |
| Slot width scaling | Continuous via `clamp()`, caps at 320px (tablet), 310px (desktop narrow) |
| Card proportions | Portrait-oriented — taller than wide (min-height 130–225px vs width 160–300px) |
| Connector alignment | Correct for top-center + shoulders; **5% drift on bottom slots** (tablet) |
| Edge overflow protection | Active via `max()`/`min()` self-adjusting positions |
| Overlap at min size | Safe on real iPad hardware; theoretical 5px overlap only at sub-778px viewport heights |
| Layout gap | Effectively fixed at .7rem due to clamp inversion |
