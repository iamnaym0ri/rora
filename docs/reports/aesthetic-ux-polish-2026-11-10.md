# Aesthetic desktop UX polish — 10 Nov 2026

## Scope and method

The owner requested a browser crawl and UX polish while retaining the existing design and leaving all phone UI/UX frozen. This pass covers the Aesthetic Verse page and its search, Explore, profile, post viewer, room, Messages, Settings, composer, tracker and activity surfaces.

Applied the installed [design-taste-frontend skill](/home/iamnaym0ri/.claude/skills/synced/44080974-f865-4448-911e-f439778feb64_9bbae3c7-c13a-4a8e-97c7-40501ba66abf/design-taste-frontend/SKILL.md) and [redesign-existing-projects skill](/home/iamnaym0ri/.claude/skills/synced/44080974-f865-4448-911e-f439778feb64_9bbae3c7-c13a-4a8e-97c7-40501ba66abf/redesign-existing-projects/SKILL.md) for their audit, alignment, scrolling and interaction checks. The owner's instruction to preserve the design overrides their optional aesthetic changes.

Inspected live DOM geometry, wheel scrolling, screenshots, keyboard interactions and an axe WCAG A/AA scan in Chromium. Test traffic uses local fixtures and blocks external requests; it does not write to hosted accounts. This proves presentation and interaction mechanics, not every live account/data condition or physical device/browser combination.

## Fixed

| Issue | Evidence and correction |
| --- | --- |
| Right panel did not scroll | At 1280×720 its region was 614px tall, while the inner lobby contained 1,285px of content. A flex-shrunk block with `overflow: hidden` clipped the tracker. The lobby now keeps its natural height and its right region owns scrolling. Wheel scrolling reaches all tracker actions without moving the feed or document. |
| Tracker header clipped its description | A fixed 12% flex basis cut off the subtitle on shorter windows. The desktop header now sizes to its content; the tracker body remains independently scrollable. |
| Post viewer close icon sat in the corner of its button | Centered the existing icon within its unchanged control. |
| Empty/error feed content was left-aligned inside a centered state panel | Centered the message and retry action, keeping the existing panel styling. |
| Messages placeholder was at the top of its pane | It now centers within the available conversation pane; the thread list can scroll independently. |
| Messages feed shortcut rendered an empty button | The layout asks for `Home`, which the shared SVG export does not provide. The desktop navbar resolves it to the already-installed Lucide Home icon. Navigation intent is unchanged. |
| Profile avatar was absent from the Tab sequence | Replaced its non-focusable clickable wrapper with a labeled native button, preserving the avatar and its styling. |
| Search results lacked keyboard movement and dismissal from a result | Added Arrow Up/Down navigation, Escape returning to the search field, dismissal when focus leaves the search area, and an explicit input label/result relationship. |
| Closing the tracker could lose keyboard focus | A desktop-only helper remembers the trigger and restores focus after the retained exit animation if the shared shell leaves focus on `body`. It tolerates replacement of a trigger during data refresh, respects route changes and other focused controls, and disconnects its short-lived observer when the overlay closes or the component unmounts. It does not alter the shared focus trap. |
| Minor labels | Kept the Aesthetic eyebrow on one line and labeled the clear-explored-feed button. |

## Implementation boundaries

Product changes in this pass are restricted to:

- `rora-frontend/src/desktop/aesthetic/aesthetic-desktop.css`
- `rora-frontend/src/desktop/aesthetic/AestheticNavbar.jsx`
- `rora-frontend/src/desktop/aesthetic/AestheticFeed.jsx`
- `rora-frontend/src/desktop/aesthetic/AestheticBlock.jsx`
- `rora-frontend/src/desktop/aesthetic/useOverlayReturnFocus.js` (new)

All presentation rules retain the existing desktop and Aesthetic root gates. The one messaging height override supersedes an inline fixed height from the shared component without editing that component. No palette, font, card design, masonry algorithm, column limit or page structure was replaced. The previous desktop/tablet masonry repair remains intact.

No shared phone component, tablet component, native shell, backend, dependency, freeze reference, production environment, branch or deployment was changed in this pass. Existing workspace edits were preserved. No commit or push was made.

## Remaining audit finding

The axe feed scan reports the existing `nested-interactive` issue on 24 fixture cards: the shared `FeedCard` has `role="button"` and contains an author button. It remains unchanged in `src/blocks/features/feedBlock.jsx`, which is also used by the frozen phone implementation. Its existing target checks prevent nested keyboard/click activation from opening the post accidentally; desktop post keyboard activation was verified. Correcting the semantics would require a separately scoped desktop card renderer. This report does not claim a clean accessibility audit.

## Verification

- UX suite: **11 passed** (`ux-final.log`). Includes the full crawl, independent right-rail scrolling at 1280×720, 1440×600 and 1920×1080, tracker header/body reachability, return focus, search/profile/post keyboard controls, centered empty/error states, and Messages navigation.
- The final crawl opened all 11 recorded interaction surfaces and captured **zero page JavaScript errors** (`final/crawl.json`).
- Targeted ESLint: **zero errors**, five existing dependency-array warnings in the copied navbar. Running lint against the saved pre-change navbar confirms the same five warnings (`lint-before.log`).
- Local Vite preview on port 5173 responds **HTTP 200**.
- Existing desktop/tablet/phone suite: **18 passed** (`browser-regression.log`). Includes the viewport width/column matrix, desktop-to-phone resizing, a phone requesting a wide desktop site, tablet module isolation, and CSS masonry pagination/post opening on desktop and iPad portrait/landscape.
- All four phone PNG comparisons matched the existing references **exactly**: iPhone 390×844 and 844×390, Android 412×915 and 915×412. No desktop/tablet/large-screen presentation module was requested by these phone pages.
- `phone:freeze-check`: **PASS**. App: 152 byte-identical files (`cacdad7a943aa6d5`); web-phone reference: 192 byte-identical files (`ee650808577419f7`). Native shells and locked dependencies remain unchanged. The legal-document build emitted its documented transient Vite restart warnings; the command exited successfully.
- `phone:freeze-gate`: **PASS**. Five desktop build files were requested on desktop; none were requested at the checked phone or tablet sizes.
- `git diff --check`: **PASS**.

## Evidence

[/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-ux-polish](/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-ux-polish)

- `before/`: original desktop CSS/navbar, screenshots, geometry, crawl and accessibility findings.
- `final/`: settled screenshots, geometry and final crawl/accessibility results.
- `ux-final.log`: UX crawl and targeted regression checks.
- `browser-regression.log`: existing desktop layout, masonry pagination, tablet isolation and phone screenshot checks.
- Existing phone `*-before.png` references were copied from the earlier port evidence; they were not re-recorded.
- `lint.log`: targeted lint results. Five existing dependency-array warnings in the copied navbar remain; no lint errors.
- `freeze-check.log`, `freeze-gate.log`: successful final freeze checks.
- Intermediate `after/`, `diagnostic/`, `focus-check/` and logs document the initial pass and focus-restoration investigation; `final/` and final logs are authoritative.
