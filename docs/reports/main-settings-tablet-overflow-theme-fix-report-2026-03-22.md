# Main Settings Tablet Overflow And Theme Fix

Date: 2026-03-22

## Scope

Updated the Rora Main settings page layout and styling in `rora-frontend/src/main/main.css`.

## Fixed

- Removed page-level x-axis overflow from the main settings shell by constraining the settings root, body, cards, rows, and control containers to `width: 100%`, `max-width: 100%`, and `min-width: 0` where needed.
- Kept x-axis scrolling ownership on the section rail at tablet widths by collapsing the desktop rail into a horizontal sticky bar under `1280px`.
- Preserved the smaller mobile behavior under `980px` while making the tablet layout match the intended “top rail only” horizontal scrolling pattern.
- Rethemed the main settings page away from the blue-tinted surfaces and accents toward the darker Rora palette:
  - neutral black surfaces
  - white/gray borders and text accents
  - neutral active rail state
  - neutral toggle-on state
  - neutral primary footer action styling
  - grayscale badge styling

## Implementation Notes

- The desktop three-column settings layout now collapses to a single-column flow at `max-width: 1280px`.
- The settings rail becomes the only intentional horizontal scroller at that breakpoint:
  - `display: flex`
  - `overflow-x: auto`
  - `flex-wrap: nowrap`
  - sticky below the settings header
- Status sidebar remains hidden at tablet widths.
- Control rows and connected-account controls were also given stronger `min-width: 0` and wrapping rules so they do not reintroduce x overflow.

## Partially Fixed

- Visual confirmation on a live iPad session was not run in this pass. This was verified by code inspection and build verification only.

## Deferred

- No changes were made to Verse Settings. This pass only targeted the main settings page.
- No changes were made to support modal accent colors outside the visible main settings shell.

## Verification

Ran:

- `npm run build` in `rora-frontend`
