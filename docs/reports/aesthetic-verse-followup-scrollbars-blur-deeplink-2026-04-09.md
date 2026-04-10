# Aesthetic Verse Follow-up: Scrollbars, Preview Blur, and Friends Corner Deep-Link

Date: 2026-04-09

## Scope
- Aesthetic Verse scrollbar cleanup
- Aesthetic expanded-profile post-pane sizing correction
- Aesthetic feed carousel-count overlay removal
- Aesthetic share modal close affordance polish
- Verse Library preview stats-card blur restoration
- Friends Corner profile deep-link repair for media posts

## Fixed

### 1. Aesthetic Verse scrollbars were still inconsistent
The earlier global thin-scrollbar pass did not fully win because several Verse surfaces still had their own explicit scrollbar rules or were not covered by the broader selectors.

Updated in:
- `rora-frontend/src/verse.css`

What changed:
- Reduced explicit `10px` WebKit scrollbars to `4px` on:
  - `.pc-body`
  - `.pc-thumbs`
- Added thin-scrollbar coverage for the remaining Aesthetic Verse scroll hosts:
  - `.af-explore`
  - `.af-carousel`
  - `.v-chat-list`
  - `.v-chat-files`
  - `.v-chat-groupModalList`
  - `.v-lobby-list`
  - `.v-dmThreads-list`
  - `.v-postComments-list`
  - `.v-postSaves-list`
  - `.v-postFocus-saveList`
  - `.v-postFocus-commentsSheetBody`
  - `.activity-list`
  - existing `.aprofX2*` and `.atrkOverlay*` coverage remains in place

Result:
- Discovery, chat/lobby, post-focus, profile-expand, tracker, and related Aesthetic scrollers now share the same thin-scrollbar treatment.

### 2. Expanded profile post pane left dead space under the post
The previous fix that protected media from shrinking during comment expansion had been applied too broadly on desktop. That caused the post viewer to stop filling the available pane height even when comments were closed.

Updated in:
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`
- `rora-frontend/src/verse.css`

What changed:
- Added `is-comments-open` to the expanded post pane when comments are open.
- Moved the fixed-height desktop media sizing rules so they only apply in that `is-comments-open` state.
- Restored the default full-height fill behavior when comments are closed.

Result:
- Closed posts should fill the pane normally again.
- When comments are opened, the media frame keeps its height and the right scroll host handles overflow instead of vertically compressing the image.

### 3. Carousel item-count metadata was still showing on aesthetic feed tiles
The `3 items` / `4 items` overlay badge was still rendered directly in the feed-tile overlay.

Updated in:
- `rora-frontend/src/blocks/features/feedBlock.jsx`

What changed:
- Removed the feed-card overlay badge that displayed carousel item counts.

Result:
- Carousel tiles no longer show that metadata pill on the Aesthetic feed masonry tiles.

### 4. Aesthetic share modal close icon
The share sheet already used Lucide’s `X`, but I tightened the rendering so the close affordance is clearer and consistent.

Updated in:
- `rora-frontend/src/main/components/ShareSheetModal.jsx`

What changed:
- Increased the Lucide `X` size slightly and made the stroke weight more explicit.

Result:
- The close icon should read more clearly in the Aesthetic share flow.

### 5. Friends Corner media-post deep-link now drives the existing profile `?post=` flow
The old flow pushed an inbox focus intent and navigated to the profile, but it did not also activate the profile page’s existing focused-post URL path. In practice that meant navigation happened, but the media post did not open.

Updated in:
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/sections/FeedSection.jsx`

What changed:
- Extended `openProfileForUser` to accept an optional query string.
- When a Friends Corner row resolves to a media post, the profile navigation now includes `?post=<id>`.
- Tweet rows keep the existing profile navigation path without the focused-post query so tweet handling remains scroll/highlight based.

Result:
- Media-post clicks from Friends Corner now navigate to the profile using the same opening path the profile page already supports for focused posts.

### 6. Verse Library preview stats panel blur
The preview stats card already had blur declarations, but the user still saw no visible blur. To make the blur paint more reliably, I reinforced the preview card as its own isolated blur surface.

Updated in:
- `rora-frontend/src/main/main.css`

What changed:
- Added `position: relative`, `isolation: isolate`, and `overflow: hidden` to `.main-myverses-showcaseInfoCard.is-preview-page`
- Added a `::before` layer that inherits the card background and applies the same backdrop blur token behind the card content

Result:
- The preview stats/details card now has a more reliable blur-painting path without changing its layout contract.

## Partially Fixed / Needs Visual Confirmation

### Preview stats-card blur
The CSS path is now stronger than before, but this one should still be visually checked in-browser because the original problem was not a missing declaration; it was that the browser was not visibly painting the blur even though the declaration existed.

Recommended spot-check:
- Open the Verse Library preview page
- Inspect the right stats/details card
- Confirm its background now blurs the preview backdrop similarly to the other blurred preview surfaces

## Deferred
- None in this pass

## Audit Notes
- The Aesthetic share modal already imported and used Lucide’s `X`; the follow-up change made that icon more explicit/visible rather than introducing a brand-new close icon system.

## Verification
- Ran `npm run build` in `rora-frontend`
- Build passed successfully
- Existing Vite chunk-size warning remains unchanged and was not introduced by this pass
