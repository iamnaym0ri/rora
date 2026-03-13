# iPad/Tablet Layout Pass V1

Date: 2026-03-13

## Scope

This pass implemented tablet-only layout behavior for:

- Feed
- Messages
- Verses
- Overview
- Profile

Desktop/laptop baseline was preserved. No visual restyling was introduced.

## Selector / Component Base

Analysis source:

- `docs/ipad-tablet-layout-analysis.md`

Shared shell:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/main.css`

Section components:

- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`

Key shared selectors used in this pass:

- `.main-top-chrome`
- `.main-top-left`
- `.main-top-right`
- `.main-bottom-dock`
- `.main-feed-grid`
- `.main-friends-corner`
- `.main-messages-layout`
- `.main-messaging-core`
- `.main-verse-hub-grid`
- `.main-cockpit-layout`
- `.main-profile-grid`

## Structural Changes Introduced

### Shared shell

- Promoted `composerOpen` and `verseSettingsOpen` into `MainContext` so tablet feed overlay controls can trigger the existing shell actions without duplicating behavior.
- Added `data-section` to `.main-top-chrome` so feed-only tablet relocation can be isolated without affecting other sections.
- Added tablet-only layout media queries targeting tablet interaction characteristics instead of broad laptop widths.

### Feed

New tablet-only structural elements:

- `.main-feed-tablet-fab-shell`
- `.main-feed-tablet-fab`
- `.main-friends-corner.is-tablet-open`
- `.main-friends-corner-tablet-head`
- `.main-friends-corner-tablet-actions`
- `.main-friends-corner-tablet-close`

Behavioral mapping to the blueprint:

- Top chrome on tablet becomes one continuous joined bar.
- Feed top chrome on tablet shows:
  - section title
  - search
  - inbox
  - quick access on the far right
- Feed `Create`, `Verse settings`, and `Main settings` move out of the feed top chrome on tablet.
- A floating left-side tablet feed button now opens Friends Corner.
- Friends Corner becomes a fixed left overlay on tablet instead of a permanent right column.
- The overlay contains:
  - Friends Corner title/copy
  - Create button
  - Verse settings button
  - Main settings button
  - middle-right close button
- Bottom dock remains fixed/overlaid.
- Feed content remains the primary scroll surface and retains the existing two-column packet layout on tablet.

### Messages declutter

- Restored a side-by-side rail/chat composition inside `.main-messaging-core` for tablet instead of letting the `1180px` collapse stack everything vertically.
- Reworked `.main-messages-side-panel` into a two-column metadata grid with the inspector heading spanning full width.
- Allowed chat header VC controls to wrap cleanly instead of colliding.

### Verses declutter

- Tablet portrait now uses a cleaner single-column `.main-verse-hub-grid`.
- Larger tablets restore a balanced two-column hero/recommendation composition.
- Recommendation padding and hero height were adjusted structurally so the hero no longer feels crushed under tablet top chrome.

### Overview declutter

- Kept orbit + detail as the core concept, but gave `.main-cockpit-layout` more vertical spacing on tablet.
- Re-centered `.main-account-core`.
- Repositioned `.main-orbit-slot` coordinates inward so orbit cards do not collide with the center orb as aggressively on tablet.

### Profile declutter

- Tablet portrait uses a controlled single-column `.main-profile-grid` with a bounded FL/friends panel instead of an oversized uncontrolled block.
- Larger tablets restore a two-column profile composition.
- `.main-profile-count-row` now stays readable on tablet with two columns instead of collapsing to a single vertical stack.
- `.main-profile-activity-row` now wraps into readable half-width cards on tablet.
- Neutralized collapsed friends-panel styling on tablet so a previously collapsed FL panel does not render as a broken narrow strip.

## Styling Guardrail Confirmation

This pass did not change existing visual style values for the established UI surfaces:

- no color changes
- no gradient changes
- no blur/backdrop-filter changes to existing components
- no opacity/transparency edits to existing components
- no border-color restyling
- no shadow/glow restyling

All changes were limited to:

- layout structure
- width/height behavior
- padding/gap distribution
- grid/flex composition
- fixed/absolute positioning
- overflow/scroll behavior
- tablet-only visibility/placement rules

New tablet-only overlay controls borrow the existing shell glass values rather than introducing a new visual direction.

## Verification

Analysis report created:

- `docs/ipad-tablet-layout-analysis.md`

Build:

- `npm run build` passed

Desktop visual regression coverage:

- `npm run test:visual` passed with existing desktop suite intact

New tablet Playwright coverage added:

- `rora-frontend/tests/visual/tablet-layout.spec.ts`

New tablet snapshot set created:

- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-feed-820x1180-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-feed-1024x768-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-messages-820x1180-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-messages-1024x768-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-verses-820x1180-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-verses-1024x768-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-overview-820x1180-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-overview-1024x768-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-profile-820x1180-win32.png`
- `rora-frontend/tests/visual/tablet-layout.spec.ts-snapshots/tablet-profile-1024x768-win32.png`

## Limitations

- The feed blueprint was explicit, so feed is the most exact tablet mapping in this pass.
- Messages, Verses, Overview, and Profile were handled as declutter/recomposition passes, not full bespoke tablet redesigns.
- A future dedicated blueprint per section would still help refine:
  - exact orbit spacing for Overview
  - exact FL panel behavior for Profile
  - exact rail/meta balance for Messages
  - exact portrait/landscape recommendation composition for Verses
- Phone/mobile remains out of scope beyond avoiding obvious overflow conflicts.

