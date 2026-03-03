# Overview Renderer: Clicked-Post Rendering Report

## Document Purpose
This report defines how a post **must render** after a user clicks a post tile inside the **Overview** renderer (right-hand detail panel).  
It is written as a handoff reference for external engineers/agents who need full context on expected behavior, data flow, and implementation constraints.

## Scope
This report covers:
- The clicked-post experience in `Rora.Overview` renderer.
- The Aesthetic-verse native focused-post flow (Instagram-like one-column progression).
- Data normalization and media rendering behavior.
- View-only constraints, comments behavior, and fallback states.

This report does not cover:
- Write interactions (like/comment/create post) because Overview is view-only.
- Other verses' native post renderers (currently under development).

## Product Intent (What UX We Are Targeting)
When the user clicks a post in the Overview renderer:
- The renderer should transition into a **single-column focused feed**.
- It should start at the clicked post, then continue to subsequent posts.
- Each post should show media and metadata in a vertically stacked pattern:
  - Header (author + timestamp)
  - Media block
  - Caption/copy
  - Stats row (likes/comments/views/saves)
  - Comments toggle + expandable comments section
- Scrolling should feel continuous and deterministic, similar in structure to Instagram's "post stream", but using Rora styling and components.

## Functional Sequence
## 1) Entry Preconditions
- A subaccount is selected in Overview.
- Active panel is `Profile`.
- For Aesthetic verse, native profile surface is active.

## 2) User Action
- User clicks a post card in the native Aesthetic profile feed.

## 3) State Transition
- `selectedPost` is set.
- `aestheticFocusPostId` is set to the clicked post id.
- Focus mode is enabled when:
  - `showAestheticNativeProfile === true`
  - `focusedAestheticPosts.length > 0`

## 4) Focused Feed Composition
- `focusedAestheticPosts` is computed from the clicked index onward:
  - `aestheticPosts.slice(focusedAestheticIndex)`
- Result: one-column feed ordered exactly as fetched, beginning at selected post.

## 5) Exit Path
- User clicks `Back to profile`.
- Focus state clears (`setAestheticFocusPostId(null)`), returning to profile feed grid/list.

## Rendering Contract (Focused Post Card)
Each focused post card must render this anatomy:

1. Post container  
- Class: `main-aesthetic-focus-post`  
- Bordered card, full width of focus column.

2. Post header  
- Class: `main-aesthetic-focus-post-head`  
- Author avatar, display name, username, formatted timestamp.

3. Media section  
- Class: `main-aesthetic-focus-media`  
- Each media entry wrapped in `main-aesthetic-focus-media-frame`.
- Media frame has guaranteed responsive height:
  - `height: clamp(260px, 44vh, 520px)`
  - `min-height: 220px`
- Media element fills frame:
  - `position: absolute`
  - `inset: 0`
  - `width: 100%`
  - `height: 100%`
  - `object-fit: cover`

4. Caption/copy  
- Class: `main-aesthetic-focus-copy`  
- Uses post text content or fallback copy.

5. Stats row  
- Class: `main-aesthetic-focus-stats`  
- Must include likes/comments/views/saves.

6. Comments toggle  
- Class: `main-aesthetic-focus-comment-toggle`  
- `View comments` / `Hide comments`.

7. Expandable comments section  
- Class: `main-aesthetic-focus-comments`  
- Lazy loads comments per post id on first expansion.
- Supports loading/empty/error states.

## Data Pipeline and Normalization
## Post Fetching
- Source endpoint: `/rora/main/overview/subaccount/{id}/content?contentType=posts`
- Aesthetic posts are fetched in paged batches and aggregated up to a cap for focus browsing.

## Media Normalization
Post media can arrive in mixed shapes; the renderer normalizes by:
- Accepting array entries as string URLs or object records.
- Checking keys: `url`, `src`, `href`, `fileUrl`, `mediaUrl`, `media_url`, `publicUrl`, `path`.
- Resolving relative URLs via `resolveAssetUrl(...)` using API base when needed.
- Deriving media type (`image` vs `video`) via explicit type or URL extension.

## Why Thin-Line Collapse Happened and Fix Applied
Observed failure:
- Focus list showed many thin horizontal lines despite media URLs existing.

Root cause category:
- Media containers could collapse visually when image sizing was not guaranteed in layout flow.

Applied fix:
- Introduced fixed responsive media frame (`main-aesthetic-focus-media-frame`) for each media entry.
- Forced media to fill frame (`position:absolute`, full inset, full width/height).
- Result: each post occupies visible card area and cannot collapse into line-height strips.

## View-Only Rules
Overview focused post view is strictly read-only:
- Allowed:
  - Scroll posts
  - View caption
  - View stats
  - Expand/collapse comments
- Not allowed:
  - Like post
  - Comment on post
  - Any mutation action

## Non-Aesthetic Verse Behavior
- Non-Aesthetic verses currently use default renderer behavior and are not expected to mimic full Aesthetic native post flow.
- Followers/following display in slot widgets is restricted to Aesthetic widget only at this stage.

## Error and Fallback States
The focused renderer must handle:
- Missing media: card still renders text/stats/comments controls.
- Comment load failure: user sees friendly error text.
- Empty comments: explicit "No comments yet."
- URL normalization fallback: relative media paths resolved before render.

## Performance Notes
- Focused feed uses pre-fetched list segment from clicked index onward.
- Comments are lazy-fetched per post only when expanded.
- Image elements in focus list use `loading="lazy"` where applicable.

## Validation Checklist (Pre-Push)
1. Click any Aesthetic post in Overview profile surface.
2. Confirm transition into one-column focus feed.
3. Confirm first rendered item is the clicked post.
4. Scroll down and verify subsequent posts render as full cards (not thin lines).
5. Confirm stats row appears under each post.
6. Toggle comments and verify loading + resolved comments.
7. Click `Back to profile` and verify clean return.
8. Confirm non-Aesthetic slot widgets do not show followers/following.
9. Confirm Aesthetic slot widget still shows followers/following.

## Implementation Pointers
Primary files:
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/main/components/renderers/RendererFamilies.jsx`

Primary symbols/classes:
- `AestheticPostFocusSurface`
- `normalizePostMedia`
- `resolveAssetUrl`
- `main-aesthetic-focus-media`
- `main-aesthetic-focus-media-frame`
- `main-aesthetic-focus-post`

## Current Status
As of this report:
- Focused post feed architecture and one-column flow are implemented.
- Media-frame anti-collapse fix is implemented.
- Non-Aesthetic slot follow/following display has been removed.
- Aesthetic slot follow/following display remains active.
