# Aesthetic Mobile Profile Nav Recovery And Icon Alignment Report - 2026-06-04

## Scope

Investigated Aesthetic mobile navigation disappearing around profile surfaces, especially other-subaccount profile stacks, and corrected bottom tabbar icon vertical alignment with emphasis on the center post/compose action.

## Findings

- Other-user profile stacks intentionally hide/cover the bottom tabbar, but the stack's `Profile` back bar lived inside the scrollable profile body. After scrolling a long profile, the back control could scroll away, leaving no visible escape affordance.
- Closing a profile stack cleared React route state but did not replace the current browser `location.state`, even though opening the stack persists `phoneProfileStack` there. That could resurrect hidden/full-route state later.
- The tabbar keyboard-hide mirror only listened to `visualViewport.resize`; mobile browsers can clear keyboard state through viewport scroll, window resize, focus changes, orientation change, or visibility changes.
- The tabbar icon row used bottom alignment plus vertical transforms. That made the center post/compose action visually off-axis compared with the other icons.

## Fixed

- Updated `rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx`.
- Added route-layer cleanup for normal tab switches so stale full-screen route keys do not ride along when moving between Feed, Explore, Messages, and You.
- Persisted profile-stack close back into the current history entry with `navigate(..., { replace: true, state })`, removing stale `phoneProfileStack`.
- Expanded keyboard/tabbar sync listeners to `visualViewport.resize`, `visualViewport.scroll`, `window.resize`, `orientationchange`, `focusin`, `focusout`, and `visibilitychange`.
- Updated `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`.
- Made the profile-stack top bar sticky, so the `Profile` back control stays reachable after scrolling a long profile.
- Made the profile `Posts / Boards / Saved` segmented nav sticky.
- Recentered bottom tabbar icon geometry using stretch-aligned tabbar rows, full-height buttons, fixed icon boxes, block-level SVGs, and no vertical translate on active/elevated icons.
- Added/updated Playwright coverage for profile-stack close persistence, keyboard recovery, and center icon alignment.

## Partially Fixed

None.

## Deferred

None for this issue. The broader Aesthetic mobile source tree remains untracked in the working tree, but this report covers only the nav recovery and icon alignment changes.

## Audit Mismatch Items

- The disappearing navigation was not a missing tabbar render. In the profile-stack case, the bottom tabbar is intentionally hidden/covered while the stack owns the viewport; the missing escape came from the profile-stack back bar scrolling away and stale `location.state` risk.
- The center icon issue was not a lucide asset problem. It was layout geometry: wrapper alignment and transforms made the icon read off-center.

## Verification

- `npm run test:visual -- aesthetic-phone-phase7-route-backstack.spec.ts --grep "profile stack close clears persisted state and restores tabbar"` passed.
- `npm run test:visual -- aesthetic-phone-phase7-keyboard-overflow.spec.ts --grep "keyboard inset clear restores the tabbar without a viewport resize"` passed.
- `npm run test:visual -- aesthetic-phone-phase8a-visual-polish.spec.ts --grep "center compose nav is circular and label-free"` passed.
- `npm run test:visual -- aesthetic-phone-phase7-blueprint-parity.spec.ts --grep "Tabbar hides when Post Focus, Composer, Messages detail, or Phase 6 full-routes mount"` passed.
- `npm run build` passed. Vite emitted the existing large chunk warning only.
