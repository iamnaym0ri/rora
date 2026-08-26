# Profile Connect button alignment

Date: 2026-08-26  
Status: implemented and verified

## Scope

Refined the Connect Discord button in the Rora Main profile Connections card. No connector behavior, navigation, OAuth, or backend contracts changed.

## Cause

The shared `.main-profile-activity-card span` rule applied block layout, a four-pixel top margin, muted color, and its own font sizing to the button label. That nested override displaced the label below the Discord icon even though the button container already used flex centering.

## Fixed

- Reset the Connect button label to an inline flex item with zero margin.
- Made the label inherit the button's typography while enforcing a white foreground.
- Set both the button and label to a unit line height so their visual center matches the icon center.
- Made the SVG a block-level flex item with explicit self-centering and a white foreground.
- Applied the correction to both Connect Discord render paths through their shared class.
- Follow-up sizing reduced the label from `.84rem`/600 to `.76rem`/500 and the Discord glyph from 18px to 15px, with a matching 6px gap. The icon and word now reduce as one visual unit rather than competing in scale.

## Verification

- Focused ESLint passed for `ConnectorActivityCard.jsx`.
- Vite production build passed.
- `git diff --check` passed for the stylesheet and this report.

No database or production-data changes were required.
