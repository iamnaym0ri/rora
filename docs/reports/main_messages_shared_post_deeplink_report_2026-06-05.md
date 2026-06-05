# Main Messages Shared Post Deep-Link Report - 2026-06-05

## Fixed

- Replaced the old local shared-post expanded overlay path in Main DMs with real deep-link routing.
- Main-native shared posts now resolve the post owner from DM metadata, with a fallback fetch to `/rora/main/content/:postId` for older shares, then push the existing profile focus intent and open the author's profile focused-post feed.
- Verse-origin shared posts now open a device-wide dark confirmation overlay instead of trying to interact in the DM overlay.
- If the viewer is already a member of the post's verse, the prompt confirms navigation and routes to `/verse/:verse/feed?focusPostId=:postId`, which is the existing device-wide verse post-focus deep-link contract.
- If the viewer is not a member, the prompt joins the verse through `/rora/main/verses/join`, refreshes the joined-verse priority context when available, then deep-links to the post.
- Carousel shared posts still swipe inside DMs; the deep-link flow only starts on a tap/click that was not a carousel swipe.
- New share embeds now include post source, author user id, verse id, and verse subaccount id when available so future DM clicks do not depend only on loose `navTarget` data.
- Updated the verse deep-link prompt styling to use a pure black device-wide overlay, the Rora accent color for the primary action, and a circular accent-styled close button.
- Main-native post deep links now auto-scroll the profile page to the focused-post feed after posts mode is activated, including `/profile/:username?post=:postId` links.
- Profile deep-link scroll retries now prefer the inline focused-post shell/post on phone and tablet so the old grid card cannot satisfy the scroll attempt before the full interaction view renders.

## Partially Fixed

- Older Main-native shared posts without any owner/user id can now be recovered through the Main content endpoint if the viewer is allowed to read that post.
- Older verse shared posts still need either `verseType`/`verseKey`, a typed content type such as `aesthetics_post`, or a usable `navTarget` to route correctly. If an old row was stored as a plain `post` with no verse/source metadata, the frontend cannot infer the correct verse without an additional backend resolver.
- `node --check` cannot directly parse `ProfileSection.jsx` under the current Node ESM settings because `.jsx` is an unknown extension; the Vite build was used as the JSX syntax verification path instead.

## Deferred

- Board deep-link joining still uses the existing board-specific modal and route path.
- The unused legacy `SharedPostOverlay.jsx` component remains on disk but is no longer used by `MessagesSection`; removing it can be a separate cleanup if no other callers appear.
- No database migration was needed.

## Verification

- `node --check backend-logic/roraArch/services/feedInteractionService.js`
  - Passed.
- `git diff --check -- rora-frontend/src/main/messages/MessagesSection.jsx rora-frontend/src/main/messages/components/SharedPostCard.jsx rora-frontend/src/main/messages/components/SharedPostDeepLinkPrompt.jsx rora-frontend/src/main/main.css backend-logic/roraArch/services/feedInteractionService.js`
  - Passed.
- `npm --prefix rora-frontend run build`
  - Passed. Vite emitted the existing chunk-size warning only.
- `git diff --check -- rora-frontend/src/main/main.css`
  - Passed after the prompt styling follow-up.
- `npm --prefix rora-frontend run build`
  - Passed after the prompt styling follow-up. Vite emitted the existing chunk-size warning only.
- `git diff --check -- rora-frontend/src/main/sections/ProfileSection.jsx`
  - Passed after the main-post auto-scroll follow-up.
- `npm --prefix rora-frontend run build`
  - Passed after the main-post auto-scroll follow-up. Vite emitted the existing chunk-size warning only.
- `npm --prefix rora-frontend run test:visual -- mobile-messages-phase3.spec.ts`
  - Passed: 7/7 tests.
- `npm --prefix rora-frontend run test:visual -- mobile-profile-phase5.spec.ts`
  - Partial verification: 9/10 passed. The `edit profile sheet opens and closes` case timed out waiting for the existing `Close profile editor` button; this path is outside the shared-post/profile deep-link scroll change.
