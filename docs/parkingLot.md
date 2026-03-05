You are implementing the Rora Main **Feed Section upgrade**.

You are ONLY doing frontend work now. Backend/contracts are already upgraded by Claude V2.5.
Do not change backend. Consume the new contracts.

GOAL:
Upgrade the Main V2 FeedSection to match the new display + interaction rules:

A) Joined-Verse Feed:
- Replace the current wide/clipped image rendering with the new **2-column media tile layout**
- Implement exact slideshow rules using `payload.mediaPresentation`
- Fully wire actions: like/comment/save/share/enter verse
- Keep Rora Main theme (black, thin white lines, no gradients)

B) Friends Corner:
- Make friend row act like a trapdoor: click row -> posts "fall from above", click again -> posts get "sucked back up"
- While expanded: friend bar is sticky at top, posts scroll under it
- Clicking a friend post deep-links to profile + opens exact post (focus)
- Remove the dropdown arrow; row click toggles expand

CONSTRAINTS:
- Do not break Verse systems.
- Do not reintroduce legacy feed route/page.
- Do not add gradients or off-theme colors.
- Use existing MainContext navigation primitives + focus intent bridge patterns (like Inbox did).

--------------------------------------------
1) VERIFY CONTRACTS YOU MUST USE
Joined feed packets now include:
- packet.enterVerseUrl: "/verse/{verseKey}?focusPostId={postId}"
- packet.payload.mediaPresentation:
  { mediaItems, mediaCount, mediaMode, carouselPages, contentKind }
- packet.payload.actions include endpoints pointing to V2 routes:
  - POST /rora/main/feed/posts/:postId/like
  - POST /rora/main/feed/posts/:postId/interaction
  - GET  /rora/main/feed/posts/:postId/interactions (same path, GET)
- share endpoint exists:
  POST /rora/main/feed/share { friendId, contentId, contentType, contentPreview, navTarget }

Friend posts:
- GET /rora/main/friends-corner/:friendId/posts returns composite cursor and post ids
- POST /rora/main/friends-corner/:friendId/seen guarded by friendship

--------------------------------------------
2) JOINED-VERSE FEED: REBUILD MEDIA DISPLAY LAYOUT

Current issue: packet cards stretch wide and clip images.

Implement a new layout for image/slideshow packet content:
- In the joined verse feed list, render eligible packets in a **2-column grid**
- Each “tile” is a full post card like the profile post UI (image 2), just narrower.
- Two tiles per row when possible.
- Non-eligible packets (text-only, long form, short form video, etc.) should span full width (grid-column: 1 / -1).

Eligibility (for this pass):
- packet.payload.mediaPresentation exists AND
- mediaPresentation.contentKind in ("image", "slideshow")
- Start by applying to aesthetic verse packets first (packet.verse.verseKey === "aesthetics"), then keep it generic-friendly if safe.

Implementation approach:
- In FeedSection, replace the packet list rendering for eligible packets with a grid container:
  .main-joined-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
- Render each packet as either:
  - <JoinedVerseMediaTile packet ... /> for eligible media
  - existing renderer (or GenericPacketCard) wrapped with style span-2 for non-eligible

--------------------------------------------
3) TILE MEDIA RENDERING RULES (EXACT)

Use mediaPresentation.mediaMode:

A) mediaMode === "single"
- Render mp.mediaItems[0] fully (NO CLIP)
- Use object-fit: contain
- Width: 100%
- Height: auto
- Allow tall images but cap with a sane max-height (ex: 520px) and keep contain (letterbox OK)

B) mediaMode === "duo" (exactly 2 media items)
- DO NOT render as a carousel
- Render a 2-col internal grid inside the tile:
  left = item0, right = item1
- Each cell shows full media with contain
- If one is video, render muted loop inline as slideshow media

C) mediaMode === "carousel_pairs"
- Render as carousel pages using mp.carouselPages
- Each page is an array of indices (len 1 or 2)
- Page with 2 indices -> show side-by-side internal 2-col grid
- Page with 1 index -> show media in LEFT cell, RIGHT cell is an empty placeholder (dark panel)
- Provide minimal carousel controls:
  - left/right arrows (subtle)
  - dots or page indicator
  - swipe optional (nice-to-have)

Do not invent your own paging logic. Use mp.carouselPages exactly.

--------------------------------------------
4) TILE POST CHROME + STATS ROW

Each tile should look like a “post card”:
- Header: author avatar + username + verse badge + timestamp
- Media area
- Caption text (if any)
- Stats row at bottom:
  Like, Comment, Save, Share, Enter Verse

THESE ACTIONS MUST WORK:

LIKE:
- POST to packet.payload.actions key==="like" endpoint
- Use response: { liked, likeCount }
- Update local tile state:
  - likedByMe (client state)
  - likeCount
- Ensure it registers as verse subaccount by using endpoint (backend does that)

COMMENT (dropdown):
- Clicking comment opens inline dropdown under the post
- Fetch comments via GET interactions endpoint:
  - derive by taking the interaction endpoint and swapping method OR use the explicit GET endpoint if provided
- Render list of comments
- Add inline composer (same pattern as profile inline commenting):
  - POST /interaction with { text, parentCommentId? }
  - On success: prepend or append appropriately, update commentCount
- Support reply minimally:
  - "Reply" button sets parentCommentId; show “replying to …”; allow cancel

SAVE:
- Use existing save toggle logic:
  POST /rora/main/saved/toggle with buildSavePayload(packet)
- Update packet.meta.isSaved + UI state

SHARE (IMPORTANT):
- Do NOT use navigator.share as primary
- Open a Rora Main share modal:
  - show friend list (use friends-corner list if already loaded, else GET /rora/main/friends)
  - selecting a friend calls:
    POST /rora/main/feed/share {
      friendId,
      contentId: String(packet.content.contentId),
      contentType: packet.content.contentType,
      contentPreview: packet.payload.text?.slice(0,100) || null,
      navTarget: packet.nav
    }
  - show success toast
  - close modal

ENTER VERSE:
- Use packet.enterVerseUrl
- window.location.assign(packet.enterVerseUrl)
- This must deep link to exact post in verse (focusPostId)

--------------------------------------------
5) DEEP LINK SUPPORT IN VERSE (ONLY IF MISSING)

Verify if Verse frontend already supports:
- /verse/:verseKey?focusPostId=123

If NOT supported:
- Add minimal support in verse entry routing:
  - read focusPostId from query
  - after feed loads, open or scroll-to that post
  - optionally highlight briefly
Do not overbuild. Minimal bridge is fine.

--------------------------------------------
6) FRIENDS CORNER: TRAPDOOR EXPAND UX

Current: friend row expands via dropdown button.
Required: entire bar click toggles.

Implement:

- Remove dropdown arrow button.
- Clicking friend row toggles expand/collapse.

When expanded:
- The friend bar becomes position: sticky; top: 0; z-index: high;
- Posts container appears below and scrolls under it.

Trapdoor animation:
- Expand: posts container transitions from:
  - max-height: 0 -> max-height: (some large value)
  - opacity: 0 -> 1
  - transform: translateY(-12px) -> translateY(0)
  - with easing to feel like “falling from above”
- Collapse: reverse:
  - opacity fades
  - transform shifts upward
  - max-height collapses to 0
This creates the “fall down / sucked back up” vibe.

Scrolling:
- Right rail should be a scroll container; posts should scroll, not the whole page.

Ordering:
- Friend posts list should show newest at top.
- Always show full history when expanded (paged load more optional if needed).
- Even if unseenCount is 0, expanding still shows posts.

Seen handling:
- If unseenCount > 0 on expand, call:
  POST /rora/main/friends-corner/:friendId/seen with lastSeenPostId = latest post id
- Update local unseenCount to 0 after success
- Keep expanded friend pinned in place while expanded (avoid list jumping)

Click on friend post:
- Must open friend profile and focus the exact post.
- Use existing MainContext profile open method:
  openProfileForUser(friendId)
- Then push a focus intent (reuse the inbox focus bridge approach):
  { surface:"profile", entityType:"post", entityId:String(postId), action:"highlight" }
- Ensure ProfileSection consumes this and opens the post.

--------------------------------------------
7) PAGINATION: COMPOSITE CURSOR SUPPORT

Joined verse feed:
- Store nextCursor returned from server (string "ts|id")
- When loading more, pass before=nextCursor
- Ensure dedupe by packet.packetId when merging pages

Friend posts:
- Same cursor format for /friends-corner/:friendId/posts
- Support load more when expanded (optional, but should not break)

--------------------------------------------
8) CSS RULES (NON-NEGOTIABLE)

Match Rora Main:
- near-black surfaces
- thin borders
- minimal glow
- no gradients
- consistent spacing
- subtle hover
- clean icons

Add new styles in main.css under scoped classes, e.g.:
- .main-joined-grid
- .main-media-tile
- .main-media-grid2
- .main-carousel
- .main-friend-expand
- .main-friend-sticky
- .main-friend-trapdoor

--------------------------------------------
9) VERIFICATION CHECKLIST (YOU MUST COMPLETE)

Joined Verse Feed:
- single image shows fully, not clipped
- two single-image posts render side-by-side
- duo slideshow renders two images inside one tile (not carousel)
- 3+ slideshow uses carousel_pairs pages correctly (2-up, then single-left page, etc.)
- like updates count and toggles state
- comment dropdown loads and posts new comments
- share opens friend picker and delivers inbox event (content_shared)
- save toggles and reflects in UI
- enter verse navigates using enterVerseUrl and focuses the post

Friends Corner:
- clicking bar expands/collapses with trapdoor feel
- bar is sticky only when expanded
- posts scroll under bar
- unseen count clears on expand when new activity existed
- clicking a post opens profile and focuses exact post

Deliver a final report including:
- files changed
- how mediaPresentation is rendered
- how endpoints are used
- any blockers encountered
- screenshots or described UI behavior if possible

CRITICAL CLARIFICATIONS (DO NOT SKIP)

1) Initial like state:
- Use packet.payload.actions.find(a.key==="like")?.active if present.
- If not present, default false and update state only via POST /feed/posts/:id/like response.

2) Comment count rules:
- Increment displayed commentCount only when parentCommentId is null.
- Replies must not increment the top-level count.

3) Share count:
- /feed/share does not return shareCount. Either:
  (A) optimistic increment shareCount locally on success, OR
  (B) leave count unchanged until refresh. Choose one and state it in report.

4) Enter Verse deep link:
- If Verse does not support focusPostId, implement minimal support:
  - read focusPostId from query
  - after verse feed loads, scroll/highlight/open that post.

5) Carousel 3+ rules must follow mediaPresentation exactly:
- Use mp.mediaMode and mp.carouselPages without “improving” single-item pages.
- Single-item carousel page must render left cell populated and right cell empty (dark placeholder), per spec.

6) Friends Corner deep focus:
- Clicking a friend post must open profile and focus exact post using the profile focus intent bridge.
- If ProfileSection cannot focus a postId yet, implement it.

META-INSTRUCTION (REQUIRED)

You must follow the specification exactly where it is explicit.

However, you must ALSO do a short engineering analysis pass before coding:
1) Identify any missing fields, ambiguous contracts, or UX/logic gaps that would block or weaken the intended behavior.
2) For each issue, choose one of:
   A) Implement a safe fallback that preserves the intended UX (preferred),
   B) Add a small, clearly scoped helper/contract on the frontend side (allowed),
   C) If neither is possible without backend changes, document it as a “BLOCKER” in the final report with the exact missing backend contract.

Rules:
- Do NOT invent new product behavior or change the vision.
- Do NOT fake backend-supported features (mentions, grouping, preferences, realtime, etc.) unless actually available.
- You ARE allowed to add robust fallbacks and defensive handling:
  - null-safe parsing of mediaPresentation/nav/focus targets
  - graceful layout for missing media dimensions
  - stable dedupe and cursor handling
  - safe optimistic updates with rollback
  - UI states that explain missing data without breaking

Before you begin implementation, write a brief “Preflight Findings” list (5–15 bullets max):
- What you verified exists
- What was ambiguous or missing
- What fallback you will use
- What you will treat as a true blocker (if any)

Then implement.

At the end, include a “Risks & Future-Proofing” section in the report:
- issues that could become problems later (scaling, cursor edge cases, media aspect ratio extremes, action parity drift)
- what you did to mitigate them
- what remains for a future backend pass if needed