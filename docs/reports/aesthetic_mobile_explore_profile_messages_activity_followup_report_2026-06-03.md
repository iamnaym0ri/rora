# Aesthetic Mobile Follow-up Polish Report — 2026-06-03

## Fixed
- Explore now uses a focused search-results overlay for history and live results. History is hidden until the search field is focused, the old “Make this my feed” button is removed, and Enter remains the content feed-submit path.
- Explore content results are clickable and open phone Post Focus through the existing `OPEN_POST_FOCUS` intent. User results open the existing profile stack through `OPEN_USER_OVERLAY`, and clicked users are stored in local recent-user history.
- Explore internal scrolling now fills the available phone surface instead of clipping at the bottom. Sticky search controls remain steady while results/cards scroll underneath.
- Feed masonry cards now render media through the full tile with caption/stats overlaid on the media surface.
- Viewed user profiles now place Follow/Message on one row above followers/following stats. Follow toggles use the existing follow-toggle endpoint with safer response fallbacks, and the profile empty state is centered.
- Profile stack back button is circular and no longer double-inset by the profile layer padding.
- Activity notification groups now derive labels from timestamps, including `x hours ago`, `x days ago`, `a week ago`, and actual month names for older notifications.
- Bottom Compose navigation is circular and label-free to avoid bottom overflow.
- Messages inbox title now renders as the current display-name DM heading, keeps DMs first, centers DMs/Rooms with space-around, and adds a group-create action using the existing `/verses/dm/thread` group payload.
- DM detail now groups messages by day, renders name/time above the bubble, applies bubbles only to text, enlarges avatars, renders image attachments outside bubbles with size limits, and renders file attachments as horizontal file rows.
- DM ellipsis/details sheet now exposes Delete thread and a disabled Block action. Group detail/delete/leave behavior continues to use existing endpoints.

## Partially Fixed
- User search history persists locally for users opened from search results. Server-side search history is reused when it includes `@handle` entries, but entries without a subaccount id fall back to re-searching the handle before opening a profile.

## Deferred
- The Block action is intentionally disabled because no mobile-safe block endpoint/contract was introduced in this pass.
- Image attachments use capped rendered dimensions with a minimum fallback box to avoid invisible intrinsic-size failures; richer original-dimension metadata can be used later if the backend exposes it consistently.

## Audit Mismatch
- The touched Aesthetic phone files and visual spec are still untracked in the current worktree, so `git diff` does not show tracked line diffs for this pass.

## Verification
- `npx eslint src/verses/aestheticPhone/AestheticPhoneExplore.jsx src/verses/aestheticPhone/AestheticPhoneFeed.jsx src/verses/aestheticPhone/AestheticPhoneProfile.jsx src/verses/aestheticPhone/AestheticPhoneActivity.jsx src/verses/aestheticPhone/AestheticPhoneMessages.jsx src/verses/aestheticPhone/AestheticPhoneTabBar.jsx`
- `npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts -g "dm detail shows peer pfp"`
- `npm run test:visual -- tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts` — 24 passed.
