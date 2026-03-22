# Rora Main Overview — iPad/Tablet Scaling Logic Report

**Date:** 2026-03-21
**Scope:** How the Main Overview section detects, lays out, and scales its UI for iPad / tablet devices

---

## 1. Device Detection Strategy

The system uses **JavaScript media-query matching** — not user-agent sniffing — to detect tablet devices at runtime.

### Media Query Definitions

**OverviewSection.jsx (line 104):**
```js
const TABLET_OVERVIEW_MEDIA_QUERY =
  "(min-width: 600px) and (max-width: 1399px) and (pointer: coarse), " +
  "(min-width: 600px) and (max-width: 1399px) and (hover: none)";
```

**MainShell.jsx (line 61):**
```js
const TABLET_MAIN_MEDIA_QUERY =
  "(min-width: 600px) and (max-width: 1399px) and (pointer: coarse), " +
  "(min-width: 600px) and (max-width: 1399px) and (hover: none)";
```

**Breakdown:**
| Condition | Purpose |
|-----------|---------|
| `min-width: 600px` | Excludes phones |
| `max-width: 1399px` | Excludes desktop monitors |
| `pointer: coarse` | Detects touch-primary input (iPad, Android tablets) |
| `hover: none` | Fallback for devices that don't report pointer precision |

The two selectors are comma-separated (logical OR) — either `pointer: coarse` or `hover: none` triggers tablet mode within the 600–1399px viewport range.

### Runtime Detection Hook

Both components use the same pattern with `window.matchMedia()`:

**OverviewSection.jsx (lines 1492–1506):**
```js
useEffect(() => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
  const mediaQueryList = window.matchMedia(TABLET_OVERVIEW_MEDIA_QUERY);
  const syncLayout = () => setIsTabletOverviewLayout(mediaQueryList.matches);

  syncLayout();                                      // set initial value

  if (typeof mediaQueryList.addEventListener === "function") {
    mediaQueryList.addEventListener("change", syncLayout);
    return () => mediaQueryList.removeEventListener("change", syncLayout);
  }
  // legacy fallback for older WebKit
  mediaQueryList.addListener(syncLayout);
  return () => mediaQueryList.removeListener(syncLayout);
}, []);
```

**MainShell.jsx (lines 277–286):** Identical pattern, setting `isTabletChromeLayout`.

Both components react live to viewport/input changes (e.g., connecting an external keyboard toggles `hover: none` off on some iPads). There are **no resize listeners** — the media query API handles it natively.

---

## 2. React State for Tablet Layouts

### OverviewSection state (lines 1391–1393)

| State | Type | Purpose |
|-------|------|---------|
| `isTabletOverviewLayout` | boolean | Master flag: tablet orbit + widget layout vs desktop layout |
| `tabletDetailOpen` | boolean | Whether the full-screen detail overlay modal is open |
| `tabletActionsOpen` | boolean | Whether the FAB actions drawer is expanded |

When `isTabletOverviewLayout` flips back to `false` (e.g., user rotates to landscape on a large tablet exceeding 1399px), both detail and actions states are cleaned up:

```js
useEffect(() => {
  if (isTabletOverviewLayout) return;
  setTabletDetailOpen(false);
  setTabletActionsOpen(false);
}, [isTabletOverviewLayout]);
```

### MainShell state (lines 196–197)

| State | Type | Purpose |
|-------|------|---------|
| `isTabletChromeLayout` | boolean | Tablet navigation chrome mode |
| `quickAccessDropdownOpen` | boolean | Quick-access pill expanded state |

A composite flag (line 882) controls when to show the tablet quick-access UI:
```js
const useTabletQuickAccess = isTabletChromeLayout && showPinnedWorkbench;
```

---

## 3. Orbit Positioning System

The Overview features a "cockpit orbit" — a circular arrangement of verse slots around a central account avatar. Tablet mode uses different connector-line geometry to accommodate the taller, narrower viewport.

### Desktop Orbit (lines 78–102)

```js
const ORBIT_POSITION_ORDER = [
  { className: "bottom-left" },
  { className: "top-left" },
  { className: "top-center" },
  { className: "top-right" },
  { className: "bottom-right" },
];

const ORBIT_CONNECTOR_LINES = [
  "55,20 55,45",     // top-center → core
  "16,37 45,50",     // top-left → core
  "92,37 65,50",     // top-right → core
  "16,80 45,62",     // bottom-left → core
  "92,80 65,62",     // bottom-right → core
];
```

### Tablet Orbit (lines 105–118)

```js
const TABLET_ORBIT_POSITIONS = [
  { className: "bottom-left" },
  { className: "top-left" },
  { className: "top-center" },
  { className: "top-right" },
  { className: "bottom-right" },
];

const TABLET_ORBIT_CONNECTORS = [
  "50,10 50,60",     // top-center → core (more vertically centered)
  "18,35 50,60",
  "82,35 50,60",
  "18,85 50,60",
  "82,85 50,60",
];
```

**Key difference:** Tablet connectors converge on `50,60` (vertically lower center) instead of the desktop's spread-out `45-65, 45-62` range. This accommodates the core avatar sitting at `top: 60%` in tablet mode.

Selection at render time (lines 1604–1605):
```js
const orbitPositionOrder = isTabletOverviewLayout ? TABLET_ORBIT_POSITIONS : ORBIT_POSITION_ORDER;
const orbitConnectorLines = isTabletOverviewLayout ? TABLET_ORBIT_CONNECTORS : ORBIT_CONNECTOR_LINES;
```

---

## 4. CSS Scaling — Overview Section

All tablet CSS lives in `main.css` within the `.main-overview-section.is-tablet-layout` selector tree (lines 14462–14828).

### 4.1 Root Container

```css
.main-overview-section.is-tablet-layout .main-cockpit-layout {
  display: flex;
  flex-direction: column;
  gap: clamp(.5rem, 2.5vw, .7rem);
  padding: 15px 12px clamp(80px, 12vh, 120px);
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
```

- **Gap** scales between 0.5rem–0.7rem via `2.5vw`
- **Bottom padding** scales between 80px–120px via `12vh` to keep content above the bottom navigation

### 4.2 Orbit Container

```css
.main-overview-section.is-tablet-layout .main-cockpit-orbit {
  --_orbit-slot-w: clamp(160px, 35%, 320px);
  --_orbit-slot-half: calc(var(--_orbit-slot-w) / 2);
  min-height: clamp(560px, 72vh, 720px);
}
```

Custom properties used by child selectors:
- `--_orbit-slot-w`: Each slot width, responsive to parent (35%) between 160–320px
- `--_orbit-slot-half`: Half-width for centering math

### 4.3 Core Account Avatar

```css
.main-overview-section.is-tablet-layout .main-account-core {
  left: 50%;
  top: 60%;
  width: clamp(160px, 18vw, 215px);
  height: clamp(160px, 18vw, 215px);
}
```

Avatar scales from 160px → 215px using `18vw`. Positioned at center-left, 60% from top.

### 4.4 Orbit Slot Positioning

Each slot is absolutely positioned within the orbit container:

```css
.main-orbit-slot.slot-top-center    { left: 50%;                                        top: 10%; }
.main-orbit-slot.slot-top-left      { left: max(var(--_orbit-slot-half), 18%);           top: 35%; }
.main-orbit-slot.slot-top-right     { left: min(calc(100% - var(--_orbit-slot-half)), 82%); top: 35%; }
.main-orbit-slot.slot-bottom-left   { left: max(var(--_orbit-slot-half), 18%);           top: 85%; }
.main-orbit-slot.slot-bottom-right  { left: min(calc(100% - var(--_orbit-slot-half)), 82%); top: 85%; }
```

Uses `max()/min()` CSS functions to prevent slots from overflowing edges — horizontal position is clamped between 18%–82%.

### 4.5 Slot Card Dimensions

```css
.main-overview-section.is-tablet-layout .main-cockpit-orbit .vf-cockpit-slot {
  width: min(300px, 100%);
  min-height: clamp(130px, 19vw, 225px);
  min-width: 140px;
}
```

Each slot card scales its height via `19vw` between 130px–225px.

---

## 5. Tablet Widget System

Tablet mode renders a widget stack below the orbit, replacing the desktop sidebar layout.

### 5.1 Widget Stack

```css
.main-overview-tablet-widget-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
```

### 5.2 Widget Card

```css
.main-overview-tablet-widget {
  border-radius: 18px;
  background: rgba(8, 10, 12, .62);
  backdrop-filter: blur(14.24px);
  -webkit-backdrop-filter: blur(14.24px);
  padding: 14px;
}
```

Glassmorphism with 14.24px blur, semi-transparent background.

### 5.3 Widget Body (Image Card)

```css
.main-overview-tablet-widget-body {
  min-height: 232px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, .12);
  background-size: cover;
  background-position: center;
  background-color: #030405;
  padding: 16px;
}
```

### 5.4 Metrics Grid

```css
.main-overview-tablet-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.main-overview-tablet-metric {
  min-height: 76px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, .14);
  background: rgba(0, 0, 0, .22);
  backdrop-filter: blur(14.24px);
  padding: 11px 12px;
}
```

4-column equal-width grid. Each metric cell has its own glassmorphism layer.

---

## 6. Tablet Actions System (FAB + Slide-Out Drawer)

### 6.1 Container (Fixed, Right-Edge)

```css
.main-overview-tablet-actions-shell {
  position: fixed;
  right: max(0px, env(safe-area-inset-right, 0px)) !important;
  top: 50%;
  transform: translateY(-50%);
  z-index: 220;
  pointer-events: none;
}
```

- Vertically centered on the right edge
- Uses `env(safe-area-inset-right)` for devices with rounded corners / notches

### 6.2 FAB Button

```css
.main-overview-tablet-actions-fab {
  width: 58px;
  height: 58px;
  border-radius: 999px;
  background: rgba(0, 0, 0, .35);
  backdrop-filter: blur(14.24px);
  animation: main-feed-tablet-fab-drift 7.2s ease-in-out infinite alternate;
}
```

The FAB has a subtle drift animation:
```css
@keyframes main-feed-tablet-fab-drift {
  0%   { transform: translate3d(0, 0, 0); }
  50%  { transform: translate3d(2px, -6px, 0); }
  100% { transform: translate3d(-2px, 5px, 0); }
}
```

When the drawer opens, the FAB collapses to zero width:
```css
.main-overview-tablet-actions-fab.is-hidden {
  width: 0; min-width: 0; max-width: 0;
  opacity: 0;
  transform: translateX(20px);
}
```

### 6.3 Actions Panel (Slide-Out)

```css
.main-overview-tablet-actions-panel {
  max-width: 0;
  opacity: 0;
  transform: translateX(16px);
  transition:
    max-width .32s cubic-bezier(.22, .61, .36, 1),
    opacity   .2s  ease,
    transform .32s cubic-bezier(.22, .61, .36, 1);
}

.main-overview-tablet-actions-panel.is-open {
  max-width: 160px;
  opacity: 1;
  transform: translateX(0);
  transition:
    max-width .36s cubic-bezier(.22, .61, .36, 1),
    opacity   .26s ease .06s,
    transform .36s cubic-bezier(.22, .61, .36, 1);
}
```

Opening is slightly slower than closing (360ms vs 320ms), with a 60ms staggered opacity delay on open.

### 6.4 Outside-Click Dismissal

```js
useEffect(() => {
  if (!tabletActionsOpen) return undefined;
  const handlePointerDown = (event) => {
    if (overviewTabletActionsRef?.current?.contains(event?.target)) return;
    setTabletActionsOpen(false);
  };
  window.addEventListener("pointerdown", handlePointerDown);
  return () => window.removeEventListener("pointerdown", handlePointerDown);
}, [tabletActionsOpen]);
```

Uses `pointerdown` (not `click`) to work with both touch and mouse input.

---

## 7. Detail Overlay Modal

When a user taps an orbit slot on tablet, a full-screen modal opens:

```css
.main-overview-tablet-detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 240;
  padding: 92px 20px 126px;
  background: rgba(0, 0, 0, .52);
}

.main-cockpit-detail.is-tablet-modal {
  width: min(720px, calc(100vw - 76px));
  max-width: calc(100vw - 76px);
  min-height: min(88vh, 940px);
  max-height: min(88vh, 940px);
  box-shadow: 0 22px 48px rgba(0, 0, 0, .36);
}
```

- Max content width: 720px (or viewport minus 76px on smaller tablets)
- Modal height: 88% of viewport, capped at 940px
- Top/bottom padding (92px/126px) accounts for top chrome and bottom navigation

---

## 8. MainShell Tablet Navigation (Quick Access)

### 8.1 Quick Access Pill

```css
.main-top-quick-access-tablet {
  --quick-access-expanded-width: min(28vw, 240px);
  width: 58px;                    /* collapsed */
  height: 44px;
  border-radius: 999px;
  background: rgba(0, 0, 0, .36);
  backdrop-filter: blur(11.08px);
  transform-origin: center right;
  transition: width .38s cubic-bezier(.22, .61, .36, 1), ...;
}

.main-top-quick-access-tablet.is-open {
  width: var(--quick-access-expanded-width);   /* expands to min(28vw, 240px) */
  max-width: var(--quick-access-expanded-width);
  background: rgba(0, 0, 0, .52);
  box-shadow: 0 10px 24px rgba(0, 0, 0, .32);
}
```

The pill expands from 58px to up to 240px (28vw on smaller tablets), anchored to the right via `transform-origin: center right`.

### 8.2 Quick Access Viewport (Horizontal Scroll)

```css
.main-top-quick-access-tablet-viewport {
  overflow-x: auto;
  overflow-y: hidden;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.main-top-quick-access-tablet-viewport::-webkit-scrollbar {
  display: none;
}
```

Chips inside the expanded pill scroll horizontally with snap points. Scrollbars are hidden across all browser engines.

---

## 9. Global Scaling Patterns

### CSS Custom Properties (main.css root)

```css
:root {
  --main-overview-detail-width: clamp(100px, 45vw, 620px);
  --section-padding: clamp(12px, 2vw, 22px);
  --card-min-width: clamp(280px, 30vw, 400px);
}
```

### clamp() Usage Summary

| Property | clamp() Value | Effect |
|----------|--------------|--------|
| Typography | `clamp(1.3rem, 2.1vw, 1.8rem)` | Font scales with viewport |
| Orbit height | `clamp(560px, 72vh, 720px)` | Fills viewport height |
| Slot height | `clamp(130px, 19vw, 225px)` | Cards scale with viewport width |
| Avatar size | `clamp(160px, 18vw, 215px)` | Core avatar scales proportionally |
| Container gap | `clamp(.5rem, 2.5vw, .7rem)` | Spacing scales gently |
| Bottom pad | `clamp(80px, 12vh, 120px)` | Reserves space for nav bar |

### Viewport Lock (Modal/Overlay Active)

```css
html.main-shell-viewport-lock,
body.main-shell-viewport-lock {
  width: 100vw;
  height: 100dvh;   /* dynamic viewport height, fallback 100vh */
}
```

Prevents background scroll when modals/overlays are active.

---

## 10. Responsive Breakpoint Map

| Breakpoint | Target | Usage |
|------------|--------|-------|
| `< 600px` | Phone | Not covered by tablet logic (different layout system) |
| `600px – 1023px` | Small tablets / iPad Mini / iPad portrait | Base tablet styles apply |
| `1024px – 1399px` + `pointer: coarse` | iPad Pro / large tablets | Additional styles at `@media (min-width: 1024px) and (max-width: 1399px) and (pointer: coarse)` |
| `≥ 1400px` | Desktop | Tablet flags are `false`, desktop layout renders |

---

## 11. Swipe Navigation

**File:** `src/main/utils/useSwipeNavigation.js`

A custom hook provides multi-input gesture handling for tablet section navigation:
- **Touch:** `onTouchStart` / `onTouchEnd` with directional threshold
- **Pointer:** `onPointerDown` / `onPointerUp` / `onPointerCancel` for unified input
- **Wheel:** Accumulation-based horizontal scroll detection
- **Drag prevention** built in

---

## 12. Architecture Diagram

```
window.matchMedia(TABLET_*_MEDIA_QUERY)
        │
        ▼
  ┌─────────────────────────────────────────────────┐
  │              React State Layer                   │
  │                                                  │
  │  isTabletOverviewLayout    isTabletChromeLayout  │
  │  tabletDetailOpen          quickAccessDropdownOpen│
  │  tabletActionsOpen                               │
  └──────────┬────────────────────────┬──────────────┘
             │                        │
             ▼                        ▼
  ┌──────────────────┐    ┌──────────────────────┐
  │  OverviewSection  │    │      MainShell       │
  │                   │    │                      │
  │  • Orbit layout   │    │  • Quick access pill │
  │  • Widget stack   │    │  • Nav chrome        │
  │  • FAB + drawer   │    │  • Viewport lock     │
  │  • Detail modal   │    │                      │
  └──────────┬────────┘    └──────────┬───────────┘
             │                        │
             ▼                        ▼
  ┌────────────────────────────────────────────────┐
  │                  CSS Layer (main.css)           │
  │                                                 │
  │  .is-tablet-layout  → orbit positions, clamp() │
  │  .is-open / .is-hidden → transitions/animations│
  │  clamp(MIN, vw/vh, MAX) → responsive scaling   │
  │  env(safe-area-inset-*) → notch/edge handling  │
  │  backdrop-filter: blur() → glassmorphism       │
  └─────────────────────────────────────────────────┘
```

**Two-phase architecture:**
1. **React phase:** Detects layout mode via media query, swaps JSX structure and orbit constants
2. **CSS phase:** Applies responsive scaling via `clamp()`, `min()/max()`, viewport units, and CSS custom properties — no JS-based resize listeners needed

---

## 13. File Reference

| File | Role | Key Lines |
|------|------|-----------|
| `src/main/sections/OverviewSection.jsx` | Tablet state, orbit constants, FAB/drawer/detail logic | 104–118, 1391–1393, 1492–1525, 1604–1605 |
| `src/main/MainShell.jsx` | Chrome tablet detection, quick-access state | 61, 197, 277–286, 882 |
| `src/main/main.css` | All tablet CSS: orbit, widgets, actions, quick-access, breakpoints | 12864–15040 |
| `src/main/utils/useSwipeNavigation.js` | Touch/pointer/wheel gesture handling | Full file |
