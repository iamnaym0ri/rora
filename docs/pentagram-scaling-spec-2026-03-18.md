# Pentagram Slot System — Scaling Specification

**Date:** 2026-03-18
**Files:** `rora-frontend/src/main/sections/OverviewSection.jsx`, `rora-frontend/src/main/main.css`

---

## 1. Architecture Overview

The Overview section uses a **pentagram (5-point star) layout** to display the user's verse subaccount slots around a central avatar core. Five slots are absolutely positioned within a `.main-cockpit-orbit` container using percentage-based coordinates, with `transform: translate(-50%, -50%)` centering each slot on its position point.

### Component hierarchy

```
.main-cockpit-layout
  .main-cockpit-orbit          (position: relative, contains the star)
    .main-orbit-links           (SVG overlay for connector lines)
      <polyline> x5             (one line per slot, all converge at core center)
    .main-account-core          (circular avatar, absolutely positioned at center)
    .main-orbit-slot x5         (absolutely positioned cards)
      .main-orbit-label         (verse name label above card)
      .vf-cockpit-slot          (the card itself)
  .main-cockpit-detail         (detail panel, desktop only)
```

### Slot order (same for all tiers)

| Index | className      | Pentagram position |
|-------|----------------|--------------------|
| 0     | bottom-left    | Lower-left arm     |
| 1     | top-left       | Upper-left shoulder |
| 2     | top-center     | Top apex           |
| 3     | top-right      | Upper-right shoulder |
| 4     | bottom-right   | Lower-right arm    |

### Positioning model

All slots use `position: absolute` with `transform: translate(-50%, -50%)`. This means `left` and `top` define the **center point** of the slot, not its top-left corner. A slot at `left: 18%; top: 30%` has its visual center at 18% from the orbit's left edge and 30% from the top.

---

## 2. Tier Definitions

The pentagram has **4 distinct CSS tiers** that cascade. Each tier adjusts slot width, positions, and orbit dimensions for its viewport range.

### Tier 1: Desktop Full (viewport > 1366px)

**Trigger:** Base CSS + `@media (min-width: 1367px)`
**Layout:** 2-column grid — orbit panel + detail panel side-by-side

| Property | Value |
|----------|-------|
| Orbit min-height | `clamp(580px, 72vh, 860px)` |
| Core position | `left: 55%; top: 55%` |
| Core size | `clamp(176px, 11vw, 240px)` |
| Slot width | `min(clamp(340px, 22vw, 480px), 58%)` |
| Card width | `clamp(320px, 20vw, 460px)` |
| Card min-height | `164px` |

**Slot positions (base CSS, intentionally asymmetric to accommodate detail panel):**

| Slot | left | top |
|------|------|-----|
| top-center | 55% | 9% |
| top-left | 16% | 37% |
| top-right | 92% | 37% |
| bottom-left | 16% | 84% |
| bottom-right | 92% | 84% |

**Connector lines (SVG %):** Converge at offset center to match asymmetric core.
```
top-center → core:   55,20  → 55,45
top-left → core:     16,37  → 45,50
top-right → core:    92,37  → 65,50
bottom-left → core:  16,80  → 45,62
bottom-right → core: 92,80  → 65,62
```

**Notes:** The 55% horizontal offset and asymmetric connector endpoints account for the detail panel consuming the right portion of the layout. This is the only tier with intentional asymmetry.

---

### Tier 2: Desktop Narrow (viewport 761–1180px)

**Trigger:** `@media (max-width: 1180px)`
**Layout:** Grid collapses to `1fr` (single column). Orbit takes full section width. Detail panel stacks below.

| Property | Value |
|----------|-------|
| Orbit min-height | `620px` (fixed) |
| Core position | `left: 50%` (centered; top inherits 55% from base) |
| Slot width | `clamp(160px, 36%, 310px)` |
| Slot min-width | `140px` |
| Card width/height | Inherited from base (`min(325px, 100%)` / `164px`) |

**Slot positions (symmetric, self-adjusting):**

| Slot | left | top |
|------|------|-----|
| top-center | `50%` | `10%` |
| top-left | `max(half, 18%)` | `34%` |
| top-right | `min(100% - half, 82%)` | `34%` |
| bottom-left | `max(half, 18%)` | `84%` (inherited) |
| bottom-right | `min(100% - half, 82%)` | `84%` (inherited) |

**Self-adjusting position logic:**
- `--_orbit-slot-half` = half of computed slot width
- `max(half, 18%)` — if the slot half-width exceeds 18% of the orbit, the position shifts inward to prevent the slot's left edge from going past the orbit boundary
- At 36% slot width: half = 18%, so `max(18%, 18%) = 18%` — exact edge alignment
- At narrower orbits where pixel min kicks in (e.g., 160px slot on large orbit): half < 18%, position stays at 18%

**Connector lines:** Inherited from desktop base (asymmetric). This tier doesn't switch to tablet connectors since `isTabletOverviewLayout` is false on desktop.

---

### Tier 3: Desktop Very Narrow (viewport ≤ 760px)

**Trigger:** `@media (max-width: 760px)` (cascades on top of ≤1180px)
**Layout:** Single column, tighter padding, smaller core.

| Property | Value |
|----------|-------|
| Orbit min-height | `560px` |
| Core position | `left: 50%` (inherited from ≤1180px) |
| Core size | `130px x 130px` |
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
| top-right | `min(100% - half, 82%)` | `30%` |
| bottom-left | `max(half, 18%)` | `80%` |
| bottom-right | `min(100% - half, 82%)` | `80%` |

**Notes:** At 34% slot width, half = 17%. `max(17%, 18%) = 18%`, so the edge guard provides 1% (≈6px at 600px) clearance from the orbit edge.

---

### Tier 4: Tablet (600–1399px, touch device)

**Trigger:** `@media (min-width: 600px) and (max-width: 1399px) and (pointer: coarse), (hover: none)` + `.is-tablet-layout` class (set via JS `matchMedia`)
**Layout:** Flex column. No detail panel. Cockpit layout switches from grid to `flex-direction: column`.

| Property | Value |
|----------|-------|
| Orbit min-height | `clamp(560px, 72vh, 720px)` |
| Core position | `left: 50%; top: 50%` |
| Core size | `clamp(120px, 14vw, 168px)` |
| Slot width | `clamp(160px, 36%, 310px)` |
| Slot min-width | `140px` |
| Card width | `min(300px, 100%)` |
| Card min-height | `clamp(100px, 14vw, 168px)` |
| Card min-width | `140px` |
| Label width | `min(290px, 100%)` |
| Label font | `clamp(.62rem, .7vw, .68rem)` |
| Layout gap | `clamp(1.65rem, 2.5vw, 2.2rem)` |
| Layout padding | `15px 12px 92px` |

**Slot positions (symmetric, self-adjusting):**

| Slot | left | top |
|------|------|-----|
| top-center | `50%` | `10%` |
| top-left | `max(half, 18%)` | `30%` |
| top-right | `min(100% - half, 82%)` | `30%` |
| bottom-left | `max(half, 18%)` | `82%` |
| bottom-right | `min(100% - half, 82%)` | `82%` |

**Connector lines (SVG %):** All converge at core center `(50, 50)`.
```
top-center → core:   50,10  → 50,50
top-left → core:     18,30  → 50,50
top-right → core:    82,30  → 50,50
bottom-left → core:  18,82  → 50,50
bottom-right → core: 82,82  → 50,50
```

**Notes:** The tablet tier has the highest specificity due to the `.is-tablet-layout` class selector, so it overrides any desktop breakpoint rules that would otherwise apply. The JS detection uses `matchMedia` with the same query as the CSS media rule, ensuring the class and CSS activate together.

---

## 3. Scaling Mechanics

### CSS `clamp()` for continuous sizing

All dimensions use `clamp(min, preferred, max)` to scale continuously:

```
clamp(160px, 36%, 310px)
       │       │      │
       │       │      └── Maximum: caps growth on large orbits
       │       └────────── Preferred: percentage of orbit width, scales linearly
       └────────────────── Minimum: hard floor, prevents slots from becoming unreadably small
```

At different orbit widths (tablet tier):
- **600px orbit** → 36% = 216px → clamp picks **216px**
- **800px orbit** → 36% = 288px → clamp picks **288px**
- **862px orbit** → 36% = 310px → clamp picks **310px** (cap reached)
- **1200px orbit** → 36% = 432px → clamp picks **310px** (capped)

### CSS `max()`/`min()` for edge safety

Left-side slots use `left: max(var(--_orbit-slot-half), 18%)`:
- If the slot half-width > 18% of orbit → position = half-width (slot left edge at orbit edge)
- If the slot half-width < 18% of orbit → position = 18% (slot has clearance from edge)

Right-side slots use the mirror: `left: min(100% - half, 82%)`.

At 36% slot width, half = 18%, so `max(18%, 18%) = 18%` — the slot left edge exactly touches the orbit boundary. This is the tightest fit before the self-adjustment kicks in.

### Overlap prevention via vertical stagger

Slots at the same horizontal band (e.g., top-left at 18% and top-center at 50%) have **diagonal separation**. Overlap requires BOTH horizontal AND vertical bounding-box intersection. The vertical stagger ensures this never happens:

**Tablet tier at minimum orbit (560px height, 584px width):**

| Check | Slot A bottom | Slot B top | Vertical gap |
|-------|---------------|------------|--------------|
| top-center ↔ top-left | 10% × 560 + 50 = 106px | 30% × 560 - 50 = 118px | **12px** |
| top-left ↔ bottom-left | 30% × 560 + 50 = 218px | 82% × 560 - 50 = 409px | **191px** |
| shoulder ↔ core | 30% × 560 + 50 = 218px | 50% × 560 - 60 = 220px | **2px** |
| core ↔ bottom | 50% × 560 + 60 = 340px | 82% × 560 - 50 = 409px | **69px** |

*(50px = estimated card half-height at min; 60px = core half-size at min)*

The tightest gap is between shoulder slots and the core (2px at absolute minimum orbit). As the orbit grows, all gaps scale proportionally.

**Horizontal gap between same-height slots (top-left ↔ top-right):**

At 584px orbit, 36% slots = 210px:
- top-left right edge: 18% × 584 + 105 = 210px
- top-right left edge: 82% × 584 - 105 = 374px
- **Gap: 164px** — no overlap risk

---

## 4. Connector Line Geometry

Connector lines are SVG `<polyline>` elements rendered inside an absolutely-positioned `<svg>` that fills the orbit container. Coordinates are percentages of the orbit's width and height.

### Tablet star pattern

All 5 lines radiate from the core center `(50%, 50%)` outward to each slot center:

```
         50,10 (top-center)
          /|\
         / | \
        /  |  \
  18,30    |    82,30 (shoulders)
       \   |   /
        \  |  /
         50,50 (core)
        /     \
       /       \
  18,82       82,82 (bottom)
```

### Desktop star pattern

Lines converge at an offset center to account for the detail panel:

```
         55,20 (top-center)
          /|\
         / | \
        /  |  \
  16,37    |    92,37
       \   |   /
    45,50  |  65,50 (spread center)
      |  55,45  |
      |    |    |
  16,80  45,62  92,80
         65,62
```

The desktop connector endpoints are intentionally spread across a small region (45–65 horizontal, 45–62 vertical) rather than converging at a single point, creating a slightly organic feel that matches the asymmetric slot layout.

---

## 5. Tablet Detection

**JS side:** `OverviewSection.jsx` uses `matchMedia` with the query:
```
(min-width: 600px) and (max-width: 1399px) and (pointer: coarse),
(min-width: 600px) and (max-width: 1399px) and (hover: none)
```

This sets `isTabletOverviewLayout` state, which:
1. Adds `.is-tablet-layout` class to the section element
2. Switches to `TABLET_ORBIT_POSITIONS` (same slot order, different layout)
3. Switches to `TABLET_ORBIT_CONNECTORS` (symmetric star pattern)

**CSS side:** The tablet media query block uses the same conditions, ensuring CSS and JS activate simultaneously.

**Why both JS and CSS?** The JS switches connector line coordinates and slot className order (which are data-driven, not CSS-driven). The CSS handles all visual positioning and sizing. This separation keeps the JSX simple — slots just get a className like `slot-top-left` and CSS does the rest.

---

## 6. Summary Table

| Property | Desktop Full | Desktop Narrow | Desktop Very Narrow | Tablet |
|----------|-------------|----------------|---------------------|--------|
| **Viewport** | >1366px | 761–1180px | ≤760px | 600–1399px (touch) |
| **Orbit min-h** | clamp(580,72vh,860) | 620px | 560px | clamp(560,72vh,720) |
| **Core left** | 55% | 50% | 50% | 50% |
| **Core top** | 55% | 55% | 55% | 50% |
| **Core size** | clamp(176,11vw,240) | 176px | 130px | clamp(120,14vw,168) |
| **Slot width** | min(clamp(340,22vw,480),58%) | clamp(160,36%,310) | clamp(140,34%,270) | clamp(160,36%,310) |
| **Slot min-w** | — | 140px | 130px | 140px |
| **Card width** | clamp(320,20vw,460) | min(325,100%) | min(260,100%) | min(300,100%) |
| **Card min-h** | 164px | 164px | clamp(90,12vw,152) | clamp(100,14vw,168) |
| **Symmetry** | Asymmetric (55%) | Symmetric (50%) | Symmetric (50%) | Symmetric (50%) |
| **Edge safety** | Fixed % | max/min | max/min | max/min |
| **Connectors** | Spread center | Spread center | Spread center | Single center (50,50) |
