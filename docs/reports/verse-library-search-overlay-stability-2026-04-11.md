# Verse Library Search Overlay Stability Report

Date: 2026-04-11

## Scope

This report covers only the verse library search behavior in the iPad browse-library header flow. It does not cover general verse hub search behavior outside library mode, desktop search styling outside the shared top chrome, or any changes to the underlying verse search API contract.

The goal of this pass was narrow:

1. keep the verse library header visually stable,
2. keep search results as an overlay,
3. prevent the browse-library page content from re-laying itself while the user types.

## Problem

The iPad verse library search bar needed three specific behaviors:

1. The search icon should sit on the left side of the pill.
2. The placeholder text should stay visually centered.
3. Typing into the search should not change the surrounding library layout.

The reported failure mode was that once search began, the experience no longer matched the stable header layout. It looked like the search state was pushing or reflowing the page instead of acting like a simple overlay.

## User-Visible Symptoms

Before the fix, the interaction could present as all of the following:

- the search icon and placeholder alignment felt inconsistent between idle and active states,
- typing into the field appeared to pull the input behavior back toward a generic left-starting search style,
- the library body could appear to shift or repopulate once the user typed,
- the result dropdown looked like it was participating in the page layout instead of floating over it.

This is important context because the UI suggested a pure styling bug, while the actual behavior came from a combination of styling and state/data flow.

## Affected Surface Area

The relevant implementation was split across three places:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/main.css`

At a high level:

- `MainShell.jsx` owns the top chrome search field and the dropdown rendering.
- `VersesSection.jsx` owns browse-library data loading and shelf construction.
- `main.css` owns the browse-library search bar layout and dropdown overlay behavior.

## Discovery

This turned out to be two separate issues that looked like one problem:

1. Visual alignment issue in the top chrome search field.
2. Search-state coupling inside the verse library content itself.

### Visual issue

The verse library search field needed browse-specific styling, but the search input was still sharing the general top chrome search structure. That meant the icon placement and text alignment needed an explicit library-specific modifier so the icon could be pinned left while the input text remained centered.

### Logic issue

The bigger cause was in the verse library section logic:

- `verseBrowseSearch` was still being passed into the browse-library shelf builder.
- The library fetch path was also still sending the typed search query to `/verses/discover`.
- The shelf builder could switch the library into a `Search results` shelf mode while typing.

That meant the page content itself was being rebuilt in response to the header search text. So even though the dropdown was supposed to be an overlay, the underlying library was also changing under it, which made the whole layout feel unstable.

## Technical Context

### Relevant state and rendering flow

The verse library header uses `verseBrowseSearch` as the top chrome search value when browse mode is active. That state flows through `MainShell.jsx` for the input itself and the verse search dropdown.

At the same time, the browse-library body in `VersesSection.jsx` was also depending on that same `verseBrowseSearch` value to:

- refetch discover content,
- rebuild browse shelves,
- switch shelf presentation to a synthetic `Search results` mode.

That is the key architectural detail behind the bug. The same state variable was being used for two different responsibilities:

1. transient overlay search UI,
2. structural browse-page content generation.

### Why the symptom looked worse on the page than in the input alone

When the input moved from idle to typed state, two things were happening together:

- the search field was changing visual presentation,
- the underlying library content was being regenerated from the typed string.

Because those happened concurrently, the whole header-and-library region could feel like it was “reflowing,” even though the dropdown itself was already positioned absolutely.

## Before / After Behavior Model

### Before

- User enters browse-library mode.
- Header search field displays library placeholder.
- User types.
- `verseBrowseSearch` updates.
- The top chrome dropdown starts rendering verse matches.
- The browse-library fetch path also receives `q`.
- The shelf builder also receives the same query and may convert the page into `Search results`.
- Result: the overlay opens, but the page underneath also changes shape/content.

### After

- User enters browse-library mode.
- Header search field displays library placeholder.
- User types.
- `verseBrowseSearch` updates.
- The top chrome dropdown renders verse matches only.
- The browse-library fetch path does not use that typed query.
- The browse shelf builder does not derive shelves from the typed query.
- Result: the library page remains stable while only the overlay updates.

## Fixed

### 1. Search input layout

Updated the verse library search styling so that:

- the search icon is positioned on the left side of the pill,
- the input uses centered text alignment,
- the placeholder remains centered,
- the search field keeps a stable full-width layout instead of resizing around content.

Files:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`

Implementation note:

- `TopChromeSearch` now receives a browse-library-specific class modifier when the placeholder is `Search the library`.
- CSS for that modifier positions the icon absolutely on the left while leaving the input itself full-width and centered.
- The input keeps `width: 100%` and `max-width: none` in browse-library mode so content width does not determine field layout.

### 2. Search no longer mutates the library shelves

Removed the browse-page dependency on `verseBrowseSearch` so the library body no longer reconfigures itself when the user types in the header search.

Specifically:

- the browse discover fetch no longer sends `q` from the library search field,
- the browse shelf builder no longer switches to a `Search results` shelf when typing,
- the browse shelves memo no longer depends on `verseBrowseSearch`.

File:

- `rora-frontend/src/main/sections/VersesSection.jsx`

Implementation note:

- `buildDiscoverShelves()` now builds shelves from the browse rows only, not from the search string.
- `loadBrowse()` no longer sends `q` for browse-library content loading.
- `browseLibraryShelves` no longer re-memos against `verseBrowseSearch`.

This changed the browse page from “search-sensitive page content” to “stable page plus overlay search.”

### 3. Dropdown overlay behavior

Kept the search results panel as a true overlay beneath the search bar and tightened its overflow behavior so excess results scroll inside the overlay instead of reading like page movement.

Added:

- max-height constrained dropdown scrolling,
- contained vertical scroll behavior,
- thin scrollbar styling,
- hidden horizontal overflow.

File:

- `rora-frontend/src/main/main.css`

Implementation note:

- the dropdown already used absolute positioning,
- this pass reinforced it by constraining the panel to its own scroll container,
- added `overflow-x: hidden`,
- added contained scroll behavior,
- added thin scrollbar styling so the overlay reads as a compact transient surface.

## Cause Analysis

### Most likely direct cause

The search header and the browse-library body were both reacting to the same `verseBrowseSearch` state. The header dropdown was correct in concept, but the library body was also treating that same state as content-filter input. That dual use made the search feel like it was displacing the layout.

### Why it was easy to misread

From the UI, it looked like the dropdown or search bar alignment was the entire issue. In practice, there was a hidden state-management coupling:

- one part of the app wanted `verseBrowseSearch` to drive a transient overlay,
- another part of the app was using it to rebuild the page content.

So the visible symptom looked like CSS drift, but part of the real problem was data flow.

### Secondary contributing factor

The browse-library field is not an isolated component; it is a specialized state of a shared top chrome search control. Because of that, generic top-search styles can leak into the verse-library experience unless the browse mode gets explicit styling treatment.

That is why the issue had both:

- a layout/alignment layer,
- a state-coupling/content-refresh layer.

Both had to be addressed to make the interaction feel truly stable.

## Why This Was Plausible To Miss

This kind of issue is easy to miss during implementation because each individual piece can look valid in isolation:

- absolute-positioned dropdown: valid,
- top search input reused across sections: valid,
- browse library reusing discover endpoint: valid,
- query-driven filtering for shelves: valid in another design.

The bug only appears when those decisions are combined in a mode where the search is meant to behave as a non-displacing overlay.

In other words, the regression was created less by a single obviously incorrect line and more by an overlap of responsibilities that became visible only in browse-library mode.

## Outside-Analysis Context

For future debugging, this is the important framing:

- If a search box is intended to behave like a command palette or overlay search, the typed value should not also drive the structural page dataset unless that is intentionally designed.
- Overlay search and structural filtering can coexist, but they should use different state or different fetch paths.
- When one search state is shared across both overlay UI and page-level content loading, layout regressions can look like rendering or CSS bugs even when the root problem is state coupling.

Additional context for outside review:

- This was not a backend search failure.
- This was not primarily a dropdown positioning bug.
- This was not caused by the search results themselves being too tall.
- The main hidden issue was that the overlay search state had authority over both transient UI and persistent page content.

If a future reviewer sees similar behavior elsewhere in the app, the first question should be:

“Is this search state only driving the overlay, or is it also driving the page beneath it?”

## Risk Assessment

Low risk for contract stability:

- no backend request/response contract was changed,
- no public API shape was changed,
- no verse metadata schema was changed.

Primary functional risk to watch:

- if another part of the browse-library experience was intentionally relying on query-driven shelf rebuilding, that behavior is now intentionally removed in favor of a stable overlay model.

Based on the current UX requirement, that is the correct tradeoff.

## Deferred / Not Changed

The following were intentionally left alone in this pass:

- general desktop/global search behavior outside verse library browse mode,
- verse API result ranking logic,
- library card rendering rules,
- dropdown result card design beyond containment and stability,
- non-library verse search flows.

## Verification

Ran:

```bash
npm run build
```

Result:

- Build completed successfully in `rora-frontend`.
- Vite produced a normal large-chunk warning, but there were no build failures related to these changes.

## Status

Fixed:

- Left-aligned library search icon
- Centered placeholder and typed search text behavior
- Stable library layout while searching
- Scroll-contained dropdown overlay behavior

Partially fixed / requires visual confirmation:

- exact optical centering of placeholder and typed text on live iPad Safari/WebKit, since browser text rendering can differ slightly from desktop responsive emulation

Pending manual confirmation:

- Final visual confirmation on the live iPad viewport/device to make sure the centered text reads exactly as intended in Safari/WebKit rendering.
