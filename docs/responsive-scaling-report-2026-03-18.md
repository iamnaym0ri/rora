# Responsive Scaling Report — 2026-03-18

## Tablet reference width: ~1024px (iPad Pro 11" / iPad Air landscape)
## Desktop reference width: ~1440px (standard laptop)

---

## Section 1: Overview (Pentagram/Slot Layout) — FIXED

### Current scaling state: Existed but broken (4-tier discrete system)

### Root cause: Pattern D — Individual slot repositioning
The local code used 4 discrete tier configs (compact/medium/wideSafe/wide) that each provided different CSS variables AND different slot positions. This created:
- Discrete jumps between tier boundaries (e.g., 839px → 840px caused a full layout reconfigure)
- Individual slot repositioning across tiers where small errors compounded across 5 elements
- Zero continuous scaling within each tier — sizes were fixed until the next breakpoint

### What was changed

**OverviewSection.jsx:**
- Removed `TABLET_COMPACT_OVERVIEW_MEDIA_QUERY`, `TABLET_MEDIUM_OVERVIEW_MEDIA_QUERY`, `TABLET_WIDE_SAFE_OVERVIEW_MEDIA_QUERY` constants
- Removed the entire `TABLET_OVERVIEW_SCALE_CONFIG` object (130+ lines of 4-tier configs)
- Removed `tabletOverviewScale` state and 4-media-query-listener effect
- Replaced with simple `TABLET_ORBIT_POSITIONS` (className-only, no inline position styles) and `TABLET_ORBIT_CONNECTORS`
- Simplified tablet detection effect to a single `matchMedia` listener (no resize handler needed)
- Removed `data-tablet-overview-scale` attribute and inline `style={tabletOverviewScaleStyle}` from the section element

**main.css (tablet block):**
- Replaced old CSS var declarations (`--main-overview-core-size`, `--main-overview-orbit-min-height`, etc.) with continuous `clamp()` values
- Orbit min-height: `clamp(492px, 72vh, 700px)` — continuous across all tablet sizes
- Core avatar: `clamp(148px, 16vw, 168px)` — grows smoothly with viewport
- Slot card min-height: `clamp(152px, 15.5vw, 168px)` — smooth interpolation
- Slot label font: `clamp(.62rem, .7vw, .68rem)` — continuous
- Layout gap: `clamp(1.65rem, 2.5vw, 2.2rem)` — continuous
- **Self-adjusting slot positions** using CSS `max()`/`min()`:
  - Left slots: `left: max(var(--_orbit-slot-half), 14.5%)` — ensures slot never extends past orbit left edge
  - Right slots: `left: min(calc(100% - var(--_orbit-slot-half)), 85.5%)` — ensures slot never extends past orbit right edge
  - Slot width: `min(268px, 47%)` — proportional on small orbits, capped on large ones

**main.css (desktop block, new):**
- Added `@media (min-width: 1367px)` block for upward desktop scaling
- Core avatar: `clamp(176px, 11vw, 240px)` — grows on larger monitors
- Orbit slots: `min(clamp(340px, 22vw, 480px), 58%)` — wider on larger screens
- Slot cards: `clamp(320px, 20vw, 460px)` — scales up

### Files modified
- `rora-frontend/src/main/sections/OverviewSection.jsx` (JSX and constants)
- `rora-frontend/src/main/main.css` (tablet overview block + new desktop block)

---

## Section 2: Feed — ADJUSTED

### Current scaling state: Existed, minor adjustment needed

### What was found
- Desktop: 2-column grid (`minmax(0, 1.95fr) minmax(330px, 1fr)`) — scales naturally via fr units
- Tablet: 1-column grid with feed stream capped at `min(100%, 49.4rem)` = ~790px
- At 1024px+ tablets, the 790px cap left excessive side margins (~200px+ unused space)
- Card grid: 2-column on desktop, single column on tablets (correct)
- No overflow issues at any tested viewport

### What was changed
- Increased tablet feed stream max-width from `49.4rem` to `58rem` (~928px)
- This fills more space on larger tablets while maintaining readable column width
- At 744px: stream fills 100% of available space (unchanged)
- At 1024px: stream fills ~928px of ~993px section (93% vs previous 80%)
- At 1366px: stream fills ~928px of ~1321px section (70% — comfortable reading width)

### Files modified
- `rora-frontend/src/main/main.css` (tablet feed-stream width in pointer:coarse block)

---

## Section 3: Messages / DMs — CORRECT, minor enhancement

### Current scaling state: Existed and correct

### What was found
- Desktop: Nested grid layout (outer: messaging-core + look-into; inner: thread-list + chat-panel)
- Tablet: Custom rail layout with expandable thread sidebar using `clamp(82px, 10%, 106px)` collapsed / `clamp(272px, 35%, 360px)` expanded
- All clamp-based values provide continuous scaling within tablet tier ✓
- Rail expand/collapse transitions work across all tested sizes ✓
- No overflow issues at any viewport ✓
- At 1180px breakpoint, messaging-core collapses to single column (correct)

### What was changed
- Added `gap: clamp(14px, 1.5vw, 24px)` for desktop tier to give more breathing room on large screens
- No structural changes needed — the existing clamp-based rail system is well-designed

### Files modified
- `rora-frontend/src/main/main.css` (desktop `@media (min-width: 1367px)` block)

---

## Section 4: Settings / Controls — CORRECT, minor enhancement

### Current scaling state: Existed and correct

### What was found
- Default: 3-column grid (nav rail + content + status sidebar)
- At ≤1280px: 2-column (nav rail + content, status hidden)
- At ≤980px: 1-column (nav becomes horizontal scrolling rail)
- These breakpoints fall within the tablet/desktop tier boundaries:
  - 744–980px tablet: 1-column with horizontal rail ✓
  - 980–1280px tablet: 2-column ✓
  - 1280–1366px tablet: 3-column ✓ (though rare at this size)
  - 1367px+ desktop: 3-column ✓
- No overflow issues at any viewport
- Page title already uses `clamp(1.45rem, 2vw, 1.9rem)` ✓

### What was changed
- Added desktop padding: `clamp(22px, 4vw, 80px)` horizontal (wider margins on large displays)
- Added desktop body gap: `clamp(14px, 1.5vw, 24px)` (more spacious grid)
- No structural changes needed

### Files modified
- `rora-frontend/src/main/main.css` (desktop `@media (min-width: 1367px)` block)

---

## Section 5: Profile — CORRECT, minor enhancement

### Current scaling state: Existed and correct

### What was found
- Desktop: 2-column grid (`minmax(0,1.85fr) minmax(320px,1fr)`) with content panel + friends panel
- At ≤1180px: collapses to 1-column grid
- Tablet ≥1024px: 1-column, friends panel hidden (moved to drawer overlay)
- Content panel: `width: 96%; height: 92%` — responsive within its grid cell
- Profile header: flex layout with `gap: 20px`, naturally responsive
- Tablet has dedicated FAB, friends drawer, actions panel — all well-implemented
- No overflow issues at any viewport

### What was changed
- Desktop content panel expanded: `width: 98%; height: 96%` (fills more space on large screens)
- Desktop grid gap: `clamp(14px, 1.5vw, 28px)` (scales with viewport)
- No structural changes needed

### Files modified
- `rora-frontend/src/main/main.css` (desktop `@media (min-width: 1367px)` block)

---

## Overall

### Shared CSS variable architecture
- Added `--section-padding` and `--card-min-width` to `:root` as global scaling foundations
- Added `@media (min-width: 1367px)` desktop tier block with viewport-relative sizing for overview components, profile, settings, and messages

### Identified reference widths
- **Tablet reference:** ~1024px (iPad Pro 11" landscape)
- **Desktop reference:** ~1440px (standard laptop)

### Sections already correct (no structural changes needed)
- **Messages** — clamp-based rail system scales continuously ✓
- **Settings** — breakpoints at 1280px/980px provide clean tier transitions ✓
- **Profile** — responsive grid + tablet drawer system works well ✓

### Edge cases found
- At exactly 600px (bottom of tablet range), the overview pentagram positions self-adjust inward via CSS `max()` to keep slots within the orbit bounds. The left slots move from 14.5% to ~24% as needed.
- Feed stream on very large tablets (1366px) uses 70% of available width — intentional to maintain readable column width for post content.

### What could not be fixed
- None — all five sections now scale continuously within their respective tiers.
