# Share System Board Deep-Link And Dead Share UI Cleanup — 2026-04-08

## Scope

Follow-up pass on the `parking3.md` share correction work.

This pass focused on:

- removing the old dead fake public profile share UI from `ShareLandingPage`
- removing the now-dead public board share preview path from `ShareLandingPage`
- making board shares follow the same auth-first deep-link behavior as content shares
- preserving the existing real-profile guest/share flow already implemented in the prior pass

---

## Fixed

### 1. The fake public profile share page was removed from the active share entry surface

Old state:

- `ShareLandingPage.jsx` still contained the old fake public profile components and related helper logic
- those components were bypassed, but the file still carried the dead implementation

New state:

- `ShareLandingPage.jsx` is now a resolver/redirect/error surface only
- the old fake public profile share rendering path is no longer present in the page file

Result:

- the share entry page no longer carries the imitation profile-page architecture
- the real `/profile/:username` route remains the only shared profile experience

### 2. Board shares now behave like content shares for external links

Old behavior:

- board shares were still rendering a public board preview landing page
- the landing logic also flattened the board destination instead of honoring the deeper board target the share backend already provided

New behavior:

- board shares are now auth-gated first, exactly like post and verse-post shares
- signed-out visitors are redirected into login with `next`
- signed-in visitors are deep-linked to the real board destination inside the verse experience

Implementation detail:

- `AUTH_GATED_SHARE_TYPES` now includes `board`
- board destination resolution now prefers the structured backend `destination.inAppPath`
- fallback board routing preserves the board id query instead of flattening to a generic board surface

Result:

- `/s/board/...` now acts like other content-share links instead of opening a separate public preview microsite

---

## Partially Fixed

### 1. Dead share-page CSS was not broadly pruned in this follow-up

What was fixed:

- the dead fake profile and board preview React code paths were removed from `ShareLandingPage.jsx`

What remains:

- some legacy share-page CSS selectors in `main.css` may now be unused

Reason:

- this follow-up targeted behavior and dead rendering logic first
- broad CSS pruning was avoided to keep the diff smaller and reduce accidental style regressions on reused share/auth classes

---

## Deferred

### 1. Share backend contracts were intentionally left unchanged

No share payload contract changes were made in this follow-up.

Reason:

- the backend already exposed the correct board destination path
- the issue was frontend share-entry behavior, not backend share architecture

---

## Files Changed

- `rora-frontend/src/pages/ShareLandingPage.jsx`

---

## Verification

Executed:

- `rg -n "PublicProfileShareView|PublicProfileAuthPrompt|PublicBoardShareView|buildTimelineGroups|BoardSharePreview|main-share-public-board" rora-frontend/src/pages/ShareLandingPage.jsx`
- `npm run build` in `rora-frontend`

Results:

- the dead fake profile/public board preview components are no longer present in `ShareLandingPage.jsx`
- frontend production build passed successfully
- the existing Vite chunk-size warning remains, but no new build errors were introduced

---

## Outcome Summary

### Fixed

- the dead fake public profile share page code was removed from the share entry page
- the dead public board preview entry path was removed from the share entry page
- board share links now follow the same auth-first deep-link flow as content share links
- board deep links now preserve the backend-provided board destination instead of flattening it

### Partially Fixed

- dead CSS cleanup was intentionally deferred in favor of behavior cleanup only

### Deferred

- no backend share contract changes were made because they were not needed for this correction
