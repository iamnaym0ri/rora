# Verse Library Desktop Chrome And Preview Polish

Date: 2026-04-11

## Request

Adjust the desktop Verse Library and desktop preview experience so that:

- the library search bar is wider
- the browse exit button reads more explicitly
- the preview back control reads `Exit Preview` with the back icon
- the preview showcase cards are slightly taller
- none of these changes leak into the iPad UI

## Fixed

### 1. Desktop-only chrome detection added in `MainShell`

The top chrome now derives a desktop-only layout state from:

- `MAIN_TABLET_MEDIA_QUERY` for tablet/iPad-like detection
- a `min-width: 1181px` media query for wide desktop sizing

Desktop browse styling and desktop preview chrome now only activate when the shell is:

- wide enough for desktop treatment
- not matched as tablet/iPad-like

This prevents the new copy and layout from leaking into iPad.

File:

- `rora-frontend/src/main/MainShell.jsx`

### 2. Desktop Verse Library exit button label expanded

The Verse Library browse exit button now shows a fuller desktop label instead of the short `Exit` text.

File:

- `rora-frontend/src/main/MainShell.jsx`

### 3. Desktop preview route now uses a labeled exit control

On desktop preview routes, the old circle-only back button was replaced with a labeled pill-style control reading `Exit Preview` alongside the back icon. Tablet/iPad keeps the compact control unchanged.

File:

- `rora-frontend/src/main/MainShell.jsx`

### 4. Desktop Verse Library search bar width increased

The desktop browse chrome received a wider middle track and a larger max width for the centered search control. This was scoped through the desktop-only verse browse class so iPad and tablet sizing stays unchanged.

File:

- `rora-frontend/src/main/main.css`

### 5. Desktop preview showcase cards made slightly taller

The preview showcase grid height for non-tablet preview pages was increased modestly so both the hero card and the right detail card gain more vertical room without pushing into the lower navigation region.

File:

- `rora-frontend/src/main/main.css`

## Partially Fixed

None.

## Deferred

None.

## Audit Mismatch

None. The implementation was intentionally constrained to desktop-only behavior and did not modify the iPad-specific browse/preview rules.

## Verification

Frontend production build completed successfully:

```bash
cd /home/iamnaym0ri/projects/rora/rora-frontend
npm run build
```

Result:

- Build passed
- Existing large chunk warnings remain pre-existing bundle warnings and were not introduced by this change
