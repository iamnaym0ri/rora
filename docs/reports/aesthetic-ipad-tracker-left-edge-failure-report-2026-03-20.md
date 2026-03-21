# Aesthetic iPad Tracker / Left Edge Failure Report

## Purpose
This report is a handoff for external analysis. The recent local changes compile, but the runtime result is still wrong on the Aesthetic Verse iPad UI.

The outside reviewer should treat this as a failed implementation that needs diagnosis, not as a completed feature.

## User-Reported Failures
The user is still seeing all of the following on the local iPad-style Aesthetic Verse UI:

1. The mini tracker widget is still clipped and unreadable.
2. A blurry vertical artifact remains on the left side of the page when the tracker widget is active.
3. The background can still be interacted with while the tracker widget is active.
4. The left side of the page has lost padding compared to the right side.
5. The current fixes appear to compile but are not producing the intended runtime result.

## Expected Behavior
The intended behavior is:

1. Single click on the right-side tracker button opens a compact, readable, square mini widget.
2. Double click on the button or the open mini widget opens the full tracker overlay.
3. While the mini widget is open:
   - clicking outside it closes it
   - the background is not interactive
   - no stray blur, strip, rail, or hidden-drawer artifact appears anywhere on the page
4. The mini widget should be square, larger than before, and visually balanced rather than cramped.
5. The page should keep symmetric left/right edge spacing.
6. These changes are iPad/tablet-only and must not affect the laptop UI.

## Current Runtime Symptoms
Based on the latest user screenshots and feedback:

1. The left edge still shows a blurred/glowing vertical strip when the tracker widget is active.
2. The mini widget does not look like a clean square design; it still reads as cramped and visually broken.
3. The widget is not behaving as a true modal-like lightweight popout, because the background still accepts interaction.
4. The left page padding was removed in a way that made the feed alignment asymmetrical.
5. The screenshot still shows the left search/discovery trigger present, which suggests the "hide while widget open" logic is either not applying or is not solving the actual source of the blur artifact.

## Important Constraint
The user is specifically frustrated because the code changes are compiling but not solving the visible runtime problem. Any next pass should be driven by actual DOM/runtime inspection rather than more blind CSS edits.

## Broader Branch Context
This problem does not live in one isolated widget file. It sits inside a much larger Aesthetic iPad/tablet pass that touched multiple shared frontend files.

Current diff footprint for the broader pass:

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
- `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
- `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/assets/svg.jsx`

Current `git diff --stat` for those files:

- `8 files changed, 2011 insertions(+), 190 deletions(-)`

This matters because the tracker bug may be interacting with the broader tablet routing, body classes, drawer portal, dock styling, and tablet CSS scoping rather than only with the mini widget markup itself.

## Relevant Change Inventory
Below is the practical inventory of code changes that may be relevant to the current failure, even if they were not intended as tracker changes specifically.

### 1. `rora-frontend/src/verseNav.jsx`
Major tablet-specific logic was added here, including:

1. coarse tablet media-query activation for Aesthetic Verse
2. body class toggling for:
   - `is-aesthetic-tablet-ui`
   - later `is-aesthetic-tablet-tracker-widget-open`
3. bottom dock rendering
4. tracker rail rendering
5. tracker mini-widget open/close state
6. double-click logic for the full tracker overlay
7. injected tracker mini-widget backdrop button
8. tracker accent theme state sourced from cached tracker data

This file is one of the highest-risk sources for the current bug because it owns:

1. whether the widget is considered open
2. whether the active-widget body class is applied
3. whether the closing backdrop exists at all
4. the rail/wrapper DOM structure

### 2. `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx`
This file now contains a dedicated `tabletMini` tracker variant.

Relevant changes:

1. added `onThemeChange`
2. mini variant stopped reusing the full tracker card and now has its own custom JSX block
3. mini variant now renders:
   - top row
   - current vibe block
   - compact chips
   - compact stat cards
   - sparkline + legend

This file is the highest-risk source for the current clipping/readability failure because the current square widget content density may simply still be too high.

### 3. `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
This file owns the left-side feed discovery portal for tablet mode.

Relevant changes:

1. tablet discovery backdrop
2. left-side floating discovery trigger shell
3. left drawer markup
4. long-press hide menu
5. tablet feed-specific portal rendering into `document.body`

This file is likely relevant to the left blur artifact because the left floating trigger remains mounted here and uses blurred/floating styles.

### 4. `rora-frontend/src/verse.css`
This file contains most of the tablet styling and is the likeliest single place where the visible artifact is being created or failed to be suppressed.

Relevant categories of changes:

1. tablet layout-grid override
2. tablet discovery drawer styles
3. tablet floating discovery trigger styles
4. tablet bottom dock styles
5. tablet tracker rail styles
6. tracker backdrop styles
7. active-widget body-class-based suppression of left-side trigger UI
8. square mini-widget layout rules
9. later emergency fix removing left padding from the grid

This file likely contains both:

1. the failed attempt to solve the blur artifact
2. the regression that removed left-side page padding

### 5. `rora-frontend/src/blocks/features/navBarBlock.jsx`
This file is not the direct tracker bug source, but it was heavily changed for the tablet navbar and unified search.

Why it still matters:

1. it contributes to the broader tablet runtime mode
2. it may affect top-level layout width and spacing perception in screenshots
3. it is part of the same large pass and therefore part of the branch context an outside reviewer should know about

### 6. `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
This file was modified to support the drawer-specific discovery header/filter presentation.

Why it may matter:

1. it changed how discovery content is rendered in the left drawer
2. it is part of the same left-side tablet system where the blur artifact appears

### 7. `rora-frontend/src/Verse.jsx`
This file adds a root class hook for tablet mode.

Why it matters:

1. if root/body class wiring is wrong, tablet-only selectors may not apply as expected
2. this affects whether the intended tracker/drawer scoping CSS is even active

### 8. `rora-frontend/src/assets/svg.jsx`
This file was adjusted for icon sizing/reuse in the tablet dock.

This is lower-risk for the current bug, but it is still part of the broader pass context.

## Chronological Attempt History
This section captures the sequence of changes that led to the current broken state.

### Phase 1. Tablet infrastructure pass
The branch first introduced the Aesthetic iPad/tablet UI system:

1. tablet route handling in `verseNav.jsx`
2. tablet bottom dock
3. tablet left discovery trigger/drawer
4. tablet right tracker rail
5. tablet profile/board/viewer section state
6. tablet-only CSS block in `verse.css`

This created the foundation for the later tracker bug.

### Phase 2. Laptop regression and re-scoping
The tablet pass initially bled into laptop UI.

Fixes attempted:

1. reintroduced stricter tablet activation logic
2. added body/root class scoping for tablet-only selectors
3. tried to restore desktop/laptop Aesthetic discovery and rails

This is relevant because the branch already has a history of tablet selectors affecting the wrong runtime surface.

### Phase 3. Discovery drawer refinement
The left drawer was then restyled multiple times:

1. laptop-style filter cards cloned into the drawer
2. drawer header/title/post-button layout repeatedly adjusted
3. spacing/gaps tuned
4. feed bottom spacing and dock width adjusted

This matters because the left-edge system has already had repeated CSS churn.

### Phase 4. Tracker mini-widget redesign attempt
The mini tracker originally reused the full tracker card with sections hidden via CSS.

Fixes attempted:

1. tinted tracker trigger based on tracker accent
2. added backdrop for the mini-widget state
3. added `Esc` close
4. created dedicated `tabletMini` JSX variant
5. resized widget into square proportions
6. simplified copy from long explanatory text to shorter labels

This is the main failing area today.

### Phase 5. Blur-artifact suppression attempt
Once the user reported the left blur while the widget was open, the following were attempted:

1. hide the left floating discovery trigger while the widget is open via body class
2. reduce/remove backdrop blur on the tracker-specific backdrop
3. hide closed drawers with `visibility` and `pointer-events`
4. remove page left padding as an emergency attempt to kill the left visual artifact

Outcome:

1. blur artifact still present
2. left page spacing now asymmetrical
3. user still reports background interaction leaking through

This is the most important failed sequence for outside analysis.

## Code Map

### 1. Tracker Rail Entry Point
The tracker rail is implemented in:

- `rora-frontend/src/verseNav.jsx`

Key anchors:

- `function AestheticTabletTrackerRail(...)` at line `114`
- body class toggle for active widget:
  - line `170`: `document.body.classList.toggle("is-aesthetic-tablet-tracker-widget-open", activeClass);`
  - line `171`: cleanup removing that class
- tracker widget backdrop:
  - line `218`: `className="aest-tablet-backdrop aest-tablet-tracker-backdrop is-visible"`
- mini widget mount:
  - line `258`: `.aest-tablet-tracker-rail__widget`

Current intent of this code:

1. Single click toggles local `widgetOpen`.
2. Double click opens the full tracker overlay.
3. A backdrop button is inserted when `widgetOpen` is true.
4. A body class is added while the widget is open to hide the left-side discovery trigger.

### 2. Mini Tracker Card
The mini widget content is currently implemented as a custom `tabletMini` variant inside:

- `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx`

Key anchor:

- around line `513`: `if (variant === "tabletMini") { ... }`

This mini variant currently renders:

1. top row with "Lately Pulse" and a status pill
2. "Current vibe" title block
3. metadata chips
4. three stat cards
5. sparkline + legend

This is already a dedicated mini variant, not the old hidden/full-card reuse anymore.

### 3. Discovery Left Trigger / Drawer Portal
The left-side discovery trigger and drawer are mounted from:

- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`

Key anchors:

- line `168`: discovery backdrop
  - `className={\`aest-tablet-backdrop ${discoveryOpen ? "is-visible" : ""}\`}`
- line `172`: left trigger shell
  - `className={\`aest-tablet-feed-fab-shell${discoveryOpen ? " is-hidden" : ""}\`}`
- line `184`: left drawer
  - `className={\`aest-tablet-drawer-left ${discoveryOpen ? "is-open" : ""}\`}`

Important detail:

These elements are still rendered in the DOM whenever tablet feed mode is active. They are class-toggled, not conditionally unmounted.

That matters because the reported blur artifact is on the left edge and the left trigger button uses blur/backdrop styling.

### 4. Tablet CSS
Tablet-specific Aesthetic CSS is in:

- `rora-frontend/src/verse.css`

Relevant anchors:

- line `11351`: tablet `.layout-grid` override
- line `11693`: `.aest-tablet-tracker-backdrop`
- line `11700`: `body.is-aesthetic-tablet-tracker-widget-open .aest-tablet-feed-fab-shell`
- line `11706`: `body.is-aesthetic-tablet-tracker-widget-open .aest-tablet-feed-fab`
- line `11711`: tracker rail base
- line `11764`: `.aest-tablet-tracker-rail__widget`
- line `11771` onward: `.aest-tablet-tracker-card.atrk-card.variant-tabletMini`

The most important current CSS decisions:

1. Tablet layout grid currently forces:
   - single-column layout
   - `padding-left: 0 !important`
   - `padding-bottom: 0 !important`
2. Tracker widget backdrop tries to disable blur:
   - `background: rgba(5, 6, 10, .28);`
   - `backdrop-filter: none;`
3. While widget is open, the left discovery trigger is supposed to be hidden through the body class.
4. The mini widget is sized as a square through fixed `width`, `height`, and `aspect-ratio`.

## What Was Attempted
The local branch already attempted all of the following:

1. Added a dedicated tracker mini-card variant instead of reusing the full tracker card.
2. Added a body class while the mini widget is open:
   - `is-aesthetic-tablet-tracker-widget-open`
3. Added a tracker-specific backdrop intended to close the widget when clicking outside it.
4. Tried to hide the left discovery trigger while the widget is open.
5. Resized the widget into a square and increased its size.
6. Reduced or removed blur from the tracker-specific backdrop.
7. Hid closed drawers through `visibility` / `pointer-events`.

Build result:

- `npm run build` passes repeatedly in `rora-frontend`

But the runtime behavior is still wrong.

## Likely Root Causes

### A. Left Blur Artifact Is Probably Not Solved at the Source
The left blur appears specifically when the tracker widget is active.

The most likely suspects are:

1. The discovery portal remains mounted from `aestheticFeedBlock.jsx`, including:
   - `.aest-tablet-backdrop`
   - `.aest-tablet-feed-fab-shell`
   - `.aest-tablet-feed-fab`
2. The left trigger button itself uses `backdrop-filter` blur and drift animation.
3. The code only tries to visually hide that trigger while the widget is open, rather than removing the source element from the active composition.

Why this matters:

If the source of the left blur is the left trigger shell or another always-mounted element in that portal, opacity/pointer-events may not be enough. A fixed blurred element can still produce visible artifacts depending on stacking context and browser behavior.

### B. The Background Lock Is Probably Failing at the Event Layer
The current mini-widget backdrop is inserted from `verseNav.jsx` and closes on `onMouseDown`.

Potential problem:

1. `onMouseDown` may not be sufficient for touch/iPad-style interaction.
2. The backdrop may visually exist but not reliably intercept the user's real interaction path.
3. Another fixed layer may still sit above it in places, or the backdrop may not be covering/owning the page interaction in the way the full overlay system does.

Why this matters:

The user explicitly reports that the background is still interactive. That means the current backdrop strategy is not functionally working, regardless of build success.

### C. The Square Widget Still Has Too Much Information Density
Even though the mini widget is now a dedicated variant, it is still trying to fit:

1. header
2. status pill(s)
3. vibe title
4. chips
5. three stat cards
6. sparkline
7. legend

inside a square popout.

This is likely still too much for the space. The widget needs either:

1. a bigger square with a radically simplified information hierarchy, or
2. a true square-specific layout with fewer content blocks, larger type, and less nested chrome

The user’s latest screenshot suggests the mini widget is still visually cramped and poorly readable.

### D. Left Padding Was Removed by a Broad Layout Fix
Current tablet layout includes a forced left padding removal in the main layout grid. That likely caused the left/right imbalance the user is now calling out.

This was a bad trade:

The earlier attempt tried to kill the left blur by changing the page padding instead of isolating the actual blur source.

That should be reverted or redesigned more precisely.

## Why the Current Fixes May Look Like They "Did Nothing"
This is likely a combination of:

1. The wrong element being targeted.
2. CSS attempting to hide symptoms rather than removing the actual source artifact.
3. A touch-event / overlay interception gap.
4. A widget layout that is technically square but still not visually viable.

So the code did change, but the visible runtime outcome still fails the user’s actual acceptance criteria.

## Recommended External Analysis Path
The outside reviewer should inspect the live local DOM/runtime with the widget open and verify the following directly:

### 1. Check the active-widget body class
Confirm whether the body actually has:

- `is-aesthetic-tablet-tracker-widget-open`

while the mini widget is open.

If the class is missing, the open-state CSS is never applying.

### 2. Inspect the left-edge artifact directly
With the widget open, inspect the left side of the screen and identify which DOM node is producing the blur strip.

Prime suspects:

1. `.aest-tablet-feed-fab-shell`
2. `.aest-tablet-feed-fab`
3. the discovery portal backdrop
4. the closed drawer itself
5. another fixed layer in the verse surface

The reviewer should temporarily toggle these elements `display: none` one by one in devtools until the artifact disappears.

### 3. Verify backdrop hit-testing
With the widget open, inspect:

- `.aest-tablet-backdrop.aest-tablet-tracker-backdrop.is-visible`

Questions to answer:

1. Does it cover the full viewport?
2. What is its computed `z-index`?
3. Does it actually receive pointer/touch events?
4. Is scrolling/tapping still reaching feed cards underneath?
5. Would `onPointerDown` / `onClick` / explicit scroll-lock work better than `onMouseDown` alone?

### 4. Isolate widget clipping from widget content density
Temporarily replace the mini tracker body with a plain square test block in devtools.

If the plain square looks fine:

- the problem is the content layout

If the plain square still clips:

- the problem is container sizing / placement / transform / overflow

### 5. Reassess mini-widget information architecture
The outside reviewer should decide whether the square widget should only show:

1. current vibe
2. confidence
3. direction
4. a small pulse strip

and move everything else to the full overlay.

That would be a much cleaner square popout than the current mini-card.

### 6. Restore symmetric page padding
The outside reviewer should restore left/right symmetry in the tablet feed layout and fix the blur source directly rather than via page padding.

## Specific Questions for Outside Intelligence
Please answer these concretely:

1. What exact DOM element is causing the left blurry vertical artifact when the tracker widget is active?
2. Why is the active mini-widget backdrop not fully blocking interaction with the background?
3. Is the current mini-widget container itself clipping, or is the content simply too dense for the current square size?
4. What is the cleanest square mini-widget layout for this tracker data on iPad?
5. Should the left discovery trigger be unmounted entirely while the widget is open instead of just class-hidden?
6. What is the minimal change that restores symmetric left/right page spacing without bringing back the left-edge artifact?

## Files the Reviewer Should Read First

1. `rora-frontend/src/verseNav.jsx`
2. `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx`
3. `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
4. `rora-frontend/src/verse.css`

## Final Assessment
This is not a syntax/build failure. It is a runtime composition failure:

1. layer/portal behavior is not matching expectations
2. the mini widget layout is not acceptable
3. background dismissal is not functioning correctly
4. the wrong layout-level compromise removed left padding instead of fixing the actual artifact source

The next pass should be driven by runtime inspection and a simpler square-widget design, not by more blind CSS resizing.
