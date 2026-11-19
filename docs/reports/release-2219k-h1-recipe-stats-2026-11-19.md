# Release 2.2.19k, laptop helper h1: recipe stats, golden star, Showcase/Reader work views

Branch `laptop/2219k-h1` (worktree `C:\rw\2219k-h1`), base `98b0ee7e6`. Source of truth: `rora-coordinator\sweep\owner-message-2026-11-19.md` (paragraphs 2 and 3), task list `2219k-task-list.md` v2. Client only: nothing under `backend-logic/`, `shared/legal/release.json`, `android/` or `ios/` changed, and `ProfileSection.jsx`, `FeedSection.jsx` and `joinedVerseBundles.js` were left alone.

## Status per task

| ID | Status | What changed |
|---|---|---|
| B0 | Fixed (client) | A feed card shows only what its recipe and work offer: Showcase star/comment/share, Reader view/comment (only while the discussion is on)/share/save, others heart/comment/share. Share follows the Verse (see E15). `RecipePacketCards.jsx`, `recipeStats.js`. |
| B1 (UI) | Fixed (UI); data partly waiting | The Showcase star is the like (same counter, same endpoint `payload.actions[like]`), gold when on, in the feed, the opened post's DM card, Saved, the share preview and the Showcase work view. |
| B2 | Fixed | `components/engagement/StarBurst.jsx` + `starBurst.css`: a golden star burst built like `LikeBurst` (transform/opacity, 520 ms, a short turn and a gold glow) over the work's picture, and a star pop on the button. Hidden with reduced motion. |
| B3 | Fixed | Joined-feed Showcase row: star (n) · comment (n) · share (n, public Verses only) · Enter. |
| B4 | Partially fixed: waiting for the server's colour field | The card shell takes the Verse's colour and a light/dark ink (`verseColour()`; CSS in `main/feed/recipeStats.css`). No colour is sent today, so cards keep their current shell until the server adds the field. |
| B5 | Fixed on phones | Showcase work view: the title sits above the work, centred (`ShowcaseWorkView.jsx`, `verse-showcase-phone.css`). Wide layouts keep the title in the side column. |
| B6 | Fixed on phones | Under the work, on the left: Star (n) · Comment (n) · Share (n, public only), with Full view at the far end. Wide layouts get the star (with its count) in the work bar. |
| B7 | Fixed | Numbers sit on their icon's line box (`line-height: 1`, flex centring, tabular figures). Phone work-view icons go from 16 to 21 px, and the gaps from 8 to 22 px. |
| B8 | Fixed | The views overlay the work's bottom right in white (icon + compact count). They are gone from the metadata line. |
| B9 | Fixed | `main/utils/compactCount.js`: 999, then 1k, 1.2k, 10.2k, 103k, 1M, 1.2M, then B and T. It truncates (1,999 shows 1.9k, never 2k). Unit tests included. |
| B11 | Fixed | The 48 px black band is gone; the picture runs to the top edge. The ⋯ stays in place over the picture, with a transparent background and Rora's glass, `blur(var(--main-profile-glass-blur, 5px)) saturate(120%)` (the profile glass). The multi-picture count moved to the left corner. |
| B12 | Fixed | The opened Showcase post's X loses its dark fill: transparent, with the same glass. |
| C1 (UI) | Fixed | No like or star on Reader anywhere in the client (feed, opened post, DMs, Saved, share preview). |
| C3 | Fixed in the feed and on the phone work view | view (n) · comment (n, only while the discussion is on) · share (n, public only) · save (n). Save left the Reader ⋯; the ⋯ keeps it only on Saved's display-only copy, where the row can't be pressed. |
| C4 | Fixed on phones | Ink/Paper is the first row of the work's ⋯ options, and now every reader sees it (the ⋯ shows for everyone while a work is open). |
| C5 | Fixed on phones | Focus sits in the Verse header, beside the ⋯. Leaving Focus returns focus to that button. |
| C6 | Fixed on phones | The work's stats row: view (n) first, then comment/share/save, all with numbers. With numbers they no longer fit beside the title, so they sit on a line under it. |
| C8 | Partially fixed: waiting for the colour field | Same mechanism as B4, for the Reader card. On a light Reader card the ⋯ takes a dark ink. |
| D1 | Fixed | DM shared posts render the real feed card (`SharedFeedPost`), so they get the new rows. The older fallback card (`SharedPostCard` `PostCardContent`) shows a star for Showcase and views for Reader instead of a heart. |
| D2 | Fixed where found | Saved list and opened post (shared renderers), share-sheet preview (`SharePacketPreview` static row; the generic "likes" footer no longer shows for Verse posts). See "Not changed" for the rest. |
| E15 (client) | Fixed where the client knows the Verse | No share button on an invite-only Verse's posts: Joined feed in every recipe (Showcase/Reader cards, Aesthetic tile, generic cards), the opened post, and the Aesthetic phone Verse's post focus (button and actions-sheet Share). Inside Reader/Showcase the server's `canShare` capability already did this. |

Also fixed: the mis-encoded "Â·" separator in the opened Showcase post's plaque and in the DM fallback card. They now show "·".

## The one adapter: `rora-frontend/src/main/feed/recipeStats.js`

Every stat row reads through it, so the server contract maps in one place. These field names are assumed (they're also documented at the top of the file):

- **Packet counts:** `payload.stats.likeCount | commentCount | shareCount | saveCount | viewCount`, snake_case accepted. The feed sends all five today. For Showcase, a server `starCount` is read first if it is ever sent.
- **Star = like:** `payload.actions[key=like].active` / `.endpoint` (sent today).
- **Saved:** `meta.isSaved` (sent today). The save count follows the viewer's own save after the count was read (`acknowledgedCount`).
- **Reader discussion:** `payload.stats.discussionEnabled` if the server adds it, else `payload.extra.recipeContent.discussionEnabled` (sent today).
- **Verse visibility (NOT sent on packets today):**
  - `payload.capabilities.canShare` wins;
  - else `verse.visibility` / `verse.privacy` (`public | unlisted | invite_only | private`), or `verse.joinMode` / `join_mode`, or `verse.inviteOnly`.
  - Unknown means today's button stays (the server refuses invite-only shares, E15).
  - Showcase/Reader share only public Verses; other recipes lose share only when the Verse is invite-only.
- **Verse colour (NOT sent today):** `verse.colour` or `verse.color`, as `'#rrggbb'` / `'#rgb'` or `{ background, ink }`. Tone is light above relative luminance 0.179; ink defaults to #000 or #fff.
- **Showcase runtime work:** `viewCount` (sent today); `stats.{starCount|likeCount, commentCount, shareCount}` and `starredByMe|likedByMe` are read from `work.raw` (the entry, now kept by `normalizeRuntimeWork`) once the server sends them.
- **Reader runtime work:** `saved` and `discussion.{enabled,total}` (sent today); `rawPost.stats.{viewCount, shareCount, saveCount}` (not sent today).

**Inside a Verse today:** `main/feed/useWorkStats.js` reads the opened work's packet once (`GET /rora/main/feed/posts/:id/packet`, the read the share sheet and DM dialog already use). That gives real star state and counts now.
- The star posts the same like endpoint as the feed and settles on the server's answer.
- It waits for that read before it can be pressed, so it can't remove a star it doesn't know about.
- It is off on public (signed-out) walls.
- When the server puts counts and the viewer's star on the runtime projections, this read can be dropped (map them in `workRecipeStats`).

**Wired to real data now:**
- Feed stars, comments, shares, Reader views and saves (packet stats).
- The Reader discussion flag.
- Verse work-view stars, comments, shares and views (packet read).
- Reader comment totals (native discussion).

**Waiting:** Verse colour (B4/C8), packet-level visibility (E15 client, beyond the in-Verse capabilities), and the server's linking of native discussion counts with feed counts (B10/C7).

## Bound files changed

- `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx`: display only (Share hidden when the Verse is invite-only; no wording changed).
  - The build's legal guard fails with `source_mismatch` until the server re-records its `sourceBindings` hash (see the completion message for the hash at the commit).
  - If the coordinator prefers not to re-record, drop that file's hunks; everything else is independent of them.

## Verification

- **New unit tests:**
  - `node --test src/main/utils/compactCount.test.mjs`: 6/6 pass.
  - `node --test src/main/feed/recipeStats.test.mjs`: 10/10 pass.
- **Every unit test that references a changed file** (26 files, listed in the session): pass/fail counts identical to the clean baseline taken before any change.
  - Pre-existing failures, unchanged: `pexelsAsPosts228` (1), `postReviewResponse` (12), `sweep225BoardCounts` (5).
  - `sweep226Incorporation` S10 fails identically with `CP_TEST_SOURCE_REF=HEAD`.
- **Broader run** (`src/main/feed`, `src/main/contracts`, `src/main/profileLibrary`, `src/main/utils`): 588/589 pass. The one failure, `savedPostEnter` "strip's Enter", checks `ProfileVerseLibrary.jsx` / `ProfileSection.jsx`, neither touched; it is pre-existing.
- **`npx eslint` on all changed JS/JSX:** 0 errors. One existing warning in `PostOpenView.jsx:19` (react-refresh), unchanged.
- **`npx vite build`:** exit 0 with the bound file at its HEAD content; my version was restored afterwards. With my version, the legal guard stops the build as expected. That file also passes an esbuild JSX transform check.
- **Not run (per instructions):** Playwright. These specs use selectors this work changed and may need updates:
  - `tests/visual/reader-closeout.spec.ts`
  - `reader-work-header.spec.ts`
  - `reader-deep-recon.spec.ts`
  - `reader-deep-recon-b.spec.ts`
  - `reader-layout-design-studio.spec.ts`
  - `reader-responsive-a11y.spec.ts`
  - `tests/imac-2218/profile-2218.spec.ts`
  - `tests/imac-2219/saved-2219.spec.ts`

## Not changed / deferred

- **Wide layouts (tablet/desktop):** B5/B6 keep the side-column title, and C3–C6 Reader numbers and the Focus/Ink placement stay as they were. They have a different composition; the owner described the phone.
- **Inside Collection Atlas / Discovery Loop and the tablet/desktop Aesthetic blocks:** share buttons are not gated by visibility. The client doesn't know the Verse visibility there, and `verseNav.jsx` (the SHARE_POST handler) is bound and outside this scope. The server refusal covers them.
- **Copy link** in the Aesthetic post's actions sheet is kept: it is not a share and only opens for members.
- **Linking (B10/C7):**
  - A star given in a Verse uses the same like row, but a Joined feed already in memory updates its numbers on the 30 s count poll, and its starred flag only after a reload.
  - Comment counts across feed and native discussion depend on the server.
- **`FeedSection.jsx` (not edited):** its like toasts say "like" for a Showcase star. Optional one-liner for the coordinator, in `togglePacketLike`: use "star" when `packetRecipe(packet) === 'showcase'` (from `recipeStats.js`).
- **`SavedContentFocusOverlay.jsx`:** still has a heart for any recipe, but it only opens for saved items without a Verse key, which a Reader or Showcase work never is.

## For the owner's eye (on the phones)

- The gold: `#f5c518`, deepened to `#b98a00` on light Verses.
- The glass: the profile's 5 px blur, chosen over the X's previous 12 px.
- The Reader stats now sit under the work's title.
- Full view sits at the far right of the Showcase stats row.
- The views overlay also shows at 0.
- Exact optical centring of numbers on icons needs a device look (no Playwright or phone in this run).
