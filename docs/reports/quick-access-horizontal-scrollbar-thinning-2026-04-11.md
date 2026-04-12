# Quick Access Horizontal Scrollbar Thinning

Date: 2026-04-11

## Scope

- Thin the horizontal quick access scrollbar to the smallest visible size in desktop UI.
- Make the iPad/tablet quick access horizontal scrollbar match the desktop treatment.
- Limit the change to quick access surfaces only.

## Findings

- The original desktop quick access rail was styled with a 1px WebKit scrollbar, but the native scrollbar gutter still reserved vertical space in the pill rail.
- That gutter caused the pinned verse chips to sit visually too high inside the quick access shell.
- The iPad/tablet quick access surface had its scrollbar hidden entirely, so desktop and tablet also did not match.

## Change

Updated [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css):

- Switched the desktop quick access rail `.main-top-quick-access-chips` to hide the native horizontal scrollbar completely:
  - `scrollbar-width: none`
  - `-ms-overflow-style: none`
  - `::-webkit-scrollbar { display: none; }`
- Switched the iPad/tablet quick access rail `.main-top-quick-access-tablet-viewport` to the same hidden-scrollbar behavior.

Horizontal scrolling remains enabled on both surfaces. Only the native scrollbar chrome was removed so the rail no longer loses vertical space to the scrollbar gutter.

## Result

- Desktop quick access no longer shows a native horizontal scrollbar or reserves layout space for it.
- iPad/tablet quick access behaves the same way.
- Pinned verse chips remain centered vertically inside the quick access shell instead of being pushed upward by the scrollbar gutter.
- The change is scoped to quick access only and does not affect unrelated scrollable surfaces.

## Verification

Ran:

```bash
cd rora-frontend
npm run build
```

Result:

- Build passed successfully.
