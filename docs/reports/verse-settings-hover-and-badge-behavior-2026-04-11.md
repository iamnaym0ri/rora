# Verse Settings Hover And Badge Behavior Report

Date: 2026-04-11

## Scope
- Add hover/focus indicators to the verse settings popup controls shown in the supplied screenshot.
- Audit the joined-verse backer badge visibility controls.
- Audit the behavior when joined verses exceed available overview slots.

## Fixed
- Added hover, active, and focus-visible feedback to the verse settings popup controls in [`rora-frontend/src/main/main.css`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css).
- Covered the popup close button, per-verse action buttons, footer CTA buttons, inline buttons, and the default-verse select.
- Added danger-state hover/focus styling so destructive actions still read as destructive while matching the rest of the popup UX.

## Confirmed
- Users can turn the backer badge off per joined verse subaccount from verse settings.
- The badge manager is implemented in [`rora-frontend/src/main/verseSettings/components/VerseJoinedManager.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/verseSettings/components/VerseJoinedManager.jsx).
- The verse selector for badge visibility includes both visible and overflow subaccounts through `normalizeBackerBadgeRows()` in [`rora-frontend/src/main/verseSettings/VerseSettingsPage.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/verseSettings/VerseSettingsPage.jsx).
- The backend persists the choice on `verse_sub_accounts.show_backer_badge` via `setBackerBadgeVisibility()` in [`backend-logic/roraArch/contracts/subaccountCockpit.js`](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/contracts/subaccountCockpit.js).
- New verses default to showing the badge unless explicitly turned off, because badge visibility resolves as visible unless `show_backer_badge === false`.
- Main Rora keeps the badge permanently. The per-verse toggle applies to subaccounts only.

## Behavior Audit
- Overview currently supports 5 visible active slots through `COCKPIT_CONFIG.MAX_VISIBLE_SLOTS = 5` in [`backend-logic/roraArch/contracts/subaccountCockpit.js`](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/contracts/subaccountCockpit.js).
- Additional active joined verses are not dropped. They are placed into `overflow`.
- The frontend overview renders overflow in the right-side overflow panel and exposes a `+N` overflow control in [`rora-frontend/src/main/sections/OverviewSection.jsx`](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/OverviewSection.jsx).

## Deferred
- No overflow behavior changes were made.
- No badge visibility logic changes were needed for this request.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
