# 2.2.17 — post interactions lane (items 3, 4, 8, 10, 20)

Branch `laptop/2217-interactions`, worktree `C:\rw\c2217a`, based on `aa7e91aa`. Client only. Not pushed.

## Status per item

| Item | Status | Summary |
|---|---|---|
| 3 — instant like / comment / save, double tap, animation (Aesthetic + Main) | **Fixed** (Aesthetic). **Partly fixed** (Main: like and save instant; comment count still moves on server confirmation) | One shared, race-safe engagement state per post. Reopening a post can no longer show "liked but 0". |
| 10 — editing a comment creates a second comment | **Fixed** | Editing happens in the composer under "Editing your comment" + Cancel; sending while editing PATCHes only. |
| 8 — like/comment/save inside someone's Aesthetic profile | **Fixed** | Real buttons, double-tap like, comment icon opens the half overlay, "View comments" keeps the dropdown, save sheet with inline "Create a board". Share overlay inspected (one fix). |
| 4 — share row TikTok / X irregular | **Fixed** (share row only) | Inline SVG marks in the same 26px box. Comment avatar part is the server's. |
| 20 — joined-verse feed client parts | **Fixed** (a, b). Server error noted. | No tap line on pictures; full viewer hides < > on touch and swipes both ways. |

## Root causes

- **"Liked but 0" (item 3).** `PostCountsStore.subscribe` published only the first baseline it ever saw (`rows.get(id)?.[field] == null`). On reopen, the feed's stale count was seeded first, and the fresh `/verses/feed/item` count arrived as a prop change that the store ignored. `VersePostCount` renders `total ?? value`, so the stale store total won over the fresh prop, while the heart came from the fresh `likedByMe`. The like's optimistic `+1` never showed either: `begin()` did not apply its delta (likes passed delta 0).
- **Second comment on edit (item 10).** Edit opened a small inline field while the bottom composer kept focus (it auto-focuses on open), so typed text went into the composer and was sent with `send()` as a new comment. The PATCH path was correct.
- **Blue line (item 20a).** `.main-media-tile-media` is a focusable `role=button`, and the click (and the viewer's return focus) focuses it. Its focus ring drew above and below a full-width picture whose sides are clipped.

## What changed

### Shared state (`src/verses/postCountsStore.js`, `usePostEngagement.js`, `versePostCountClient.js`)
- Every value carries a **stamp**: the serial of the request that produced it, taken when the request *started*. A newer stamp replaces an older one. A read that started before a write settled can never undo it. Props (stamp 0) only fill empty fields and are dropped when no surface shows the post. Stamped values persist for the session (bounded to 400 idle rows), so feed, Post Focus and profile all show the same state.
- **Optimistic layer.** Pending count deltas show at once and simply disappear on failure (the rollback). The like is a server toggle, so taps only move a *desired* state: one request is in flight at a time, and another is sent only if the server's answer differs from what the person wants by then (at most 3 rounds). Counts reads skip fields an optimistic write owns. A `liked` placeholder that is wrong corrects itself against the toggle endpoint.
- Legacy callers (`withVersePostCounts`, `VersePostCount`, the desktop/tablet blocks) keep their API and contracts. `finish()` keeps the old semantics (a held comment adds nothing; an unavailable total never becomes a zero).
- `LikeBurst` (shared heart burst): 420ms, transform/opacity, hidden with reduced motion. The like-button pop is 300ms.

### Aesthetic Post Focus (`AestheticPhonePostFocus.jsx`) — legally bound, see below
- Like, comment count, save count and filled bookmark all come from the shared state. The fresh `/verses/feed/item` read is observed with its stamp. `GET /verses/boards/my-saves` (an existing read) fills the bookmark.
- Double tap on the hero media likes (never unlikes) with the burst; a single tap opens the viewer (about 280ms later). A like failure retracts and shows `failRora`.
- **Comments sheet.** A sent comment shows at once, dimmed with "Sending…", and the count moves with it. On success it is replaced in the same render by the server's row. On failure the row goes, the text returns to the composer and the error shows in place above it. **Edit happens in the composer** (item 10), the edited row shows dimmed with "Saving…", and the edited text is patched in locally on success. The avatar falls back to the black default (`normalizeAvatarSource`) instead of a letter.
- **Save sheet.** Toggles are instant and roll back on failure with the error shown in place. Several boards can be toggled at once. "Create a board" is inline: name plus an optional private lock, using the same `POST /verses/boards` FormData as You → Boards. The post is saved into the new board. Success uses `confirmRora`.
- Sheets register `useDismissLayer`, so Android Back closes the top sheet first.
- The sheets stay **in this bound file**, as named component exports reused by the profile. I deliberately did not move them to a new file: the comments sheet carries the held-comment review notice (`HeldComments`), and moving it out would quietly shrink what the binding covers.
- The immersive viewer gets swipe-right-to-previous (item 20b parity).

### Aesthetic feed (`AestheticPhoneFeed.jsx`)
- List reads are observed into the shared state with their stamp, so the feed and Post Focus share one state.
- A double tap on a card likes it with the burst. A single tap opens the post after 240ms (the double-tap window). Hide mode is unchanged and immediate.

### Aesthetic profile (`AestheticPhoneProfile.jsx`) — post-viewer region only
- `ProfilePostArticle`, extracted from the viewer's map, holds like (with pop), comment (opens `CommentsSheet`), save (opens `SaveSheet` with create-board) and share. A double tap on the carousel likes, with the burst. "View comments" keeps its inline dropdown and is refreshed after commenting in the overlay.
- The profile list carries no liked/saved state for the viewer. Each card reads it **once, when it first comes on screen** (IntersectionObserver), from existing endpoints: `/verses/feed/item?relatedLimit=1` and `/verses/boards/my-saves`.
- Share overlay inspection: it portals to the runtime root at z-index 3200 above the viewer, registers Back, and is not inerted by the viewer's hold. One visible defect: the card's title fell back to **the sharer's** display name (`verseNav` builds it from `subAccnt`). Fixed from the profile side by passing `title` (profile owner · verse). `verseNav.jsx` was not touched.
- Outside the post-card region, only the import lines at the top and that one `title` line in `shareProfilePost` changed (plus its deps). Watch for an import-block merge with the other helper.

### Main (`FeedSection.jsx` — legally bound; `JoinedVerseMediaTile.jsx`; `main.css`)
- Save on joined-verse posts changes at once and returns to the last confirmed state on a refusal, or on an unknown outcome (with `saveUncertain`, as the like does).
- A double tap on an already-liked picture still shows the heart (never unlikes). The heart no longer dims while its request runs (the flight guard still ignores extra taps). The burst is shortened from 580ms to 440ms.
- Item 20a: `-webkit-tap-highlight-color: transparent`; no outline on pointer focus. On `(hover: none), (pointer: coarse)` devices there is no ring at all. A keyboard ring stays on fine-pointer devices.
- The Main comment **count** still moves on confirmation (`useCommentController`, shared with readers and the reliable-delivery design). The pending comment row already shows at once there. I left that controller alone on purpose.

### Full image viewer (`PostImageGallery.jsx`, `PostViewerImage.jsx`, `useShowcaseFullZoom.js`, `image-viewer.css`) — item 20b
- On touch devices `.rora-post-gallery-nav` is hidden. Swipe left goes to the next picture, swipe right to the previous one; on the first picture, swipe right still closes. The new picture slides in from its side (220ms; none with reduced motion). `useShowcaseFullZoom` takes an optional `onPrev`; existing callers are unaffected.

### Share row (`ExternalShareRow.jsx`, `main.css` share rule) — item 4
- TikTok (a 1200px raster with its mark off-centre in a black square) and X (a text glyph) are now inline SVG marks: TikTok uses its two-tone offset, X is white. Both sit in the same 26px `.main-share-external-glyph` box as Instagram and Discord. The unused `tiktok.png` is removed.

## Commits (oldest first)
- `233409ed5` feat(2.2.17 item 3): one shared, race-safe like/comment/save state per post
- `1b6dbe137` fix(2.2.17 item 20): full image viewer swipes both ways; no < > on phones
- `fbf409310` fix(2.2.17 items 3, 10): instant like/comment/save in Aesthetic Post Focus and feed; edits never create a comment
- `261b93cbb` fix(2.2.17 item 8): like, comment and save work on posts inside someone's Aesthetic profile
- `00a8d74f2` fix(2.2.17 items 3, 20): Main joined-verse tiles: instant save, double-tap heart, no tap line on pictures
- `e8fc6d352` fix(2.2.17 item 4): TikTok and X share buttons align with the others

## Legally bound files (keys of `sourceBindings`) — need re-recording
| File | New sha256 at `e8fc6d352` |
|---|---|
| `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx` | `1d57986078c5fb2f2cbc7f47587452e8223c1ec9a5084bcc1cab950e113b345e` |
| `rora-frontend/src/main/sections/FeedSection.jsx` | `f5cfa7fc10d8b0bb0bfbd6d8461fc61acf9168d1fd9f192c275b09bfaac22e4b` |

**Pre-existing:** the base `aa7e91aa` already fails the gate on `rora-frontend/src/verseNav.jsx` (changed by the item 9 commit without re-recording). Its current hash is `dd7fbe90536a46877b92280cfe2003a59f630035db61597a96caae37ad7c028e`. I did not touch `verseNav.jsx` or `release.json`.

No other changed file is bound. New files: `usePostEngagement.js`, `components/engagement/LikeBurst.jsx` + `likeBurst.css`, `aestheticPhone/aestheticEngagement.css`, `platform/postCountsStore.test.mjs`.

## Verification
- `npx eslint` on every changed JS/JSX/MJS file: **0 errors, 0 warnings**.
- `npm run test:mobile`: **651 tests, 647 pass, 0 fail, 4 skipped**. That includes the new `src/platform/postCountsStore.test.mjs` (14 tests) and an item 10 test in `legacyVerseComments.test.mjs`. They cover:
  - a fresh read replacing the feed baseline on reopen
  - a stale read losing to a newer value
  - comment delta and rollback, and a held comment adding nothing
  - like optimistic, confirm and retract
  - rapid taps serialized
  - double tap on a liked post sending nothing
  - a wrong placeholder self-correcting
  - a counts read not overwriting in-flight writes
  - an older mutation answer not replacing a newer one
  - sending while editing being an edit, never a create
- `npm run build`: **stops at the legal gate** (`source_mismatch` on the two files above plus the pre-existing `verseNav.jsx`). Expected until the bindings are re-recorded.
- `npx vite build --mode legal-preview` (skips only the gate, into the scratchpad, not `dist`): **built in 33s**, so all the code compiles.
- No device available. All behaviour on the phone is untested by me.

## For the server
1. `GET /verses/users/subacc/:subAccId/posts` returns no `liked_by_me` / `saved_by_me` for the viewer. The profile viewer therefore reads `/verses/feed/item?relatedLimit=1` and `/verses/boards/my-saves` once per card as it comes on screen. Adding those two flags (same projection as `/verses/feed/item`) would remove both reads.
2. Item 4, comment avatars: the Aesthetic comments sheet now shows the black default avatar when a comment row has no `user.pfp`/`profile_picture`, so missing pictures in the payload stay visible as the default.
3. `POST /verses/posts/:id/comments` returns `comment` without the author profile. The client fills the viewer's own name and picture until the list re-read. Including `user` would make the immediate row exact.
4. Item 20, "You can no longer send to this discussion, your text is kept" when commenting from the joined-verse feed: this comes from the comment controller's delivery path / server answer. No client change.
5. Optional: the like endpoint is a toggle. A "set liked = true/false" form would let the client drop its reconcile round. Not required.

## What to try on the phone (coordinator)
Aesthetic Verse:
1. **Feed:** double-tap a card. A red heart bursts and the post does not open. Single tap opens. In the open post, the heart is filled and the count is +1.
2. **Post Focus:** tap the heart. It fills with a pop and the count changes at once. Tap again and it reverts at once. Close and reopen the post several times: the state and count always agree. In airplane mode, tap the heart: it fills, then retracts, and the island says "Couldn't update the like."
3. Double-tap the big image: burst plus like. If already liked, burst only. A single tap opens the viewer.
4. **Comments:** send one. It appears at once, dimmed with "Sending…", then turns normal, and the count is +1 immediately. In airplane mode, send: the row disappears, the text returns to the composer, and a red error shows above it.
5. **Item 10:** tap Edit on your comment. The composer shows the text under "Editing your comment" with Cancel. Change it and send: the same comment updates with "(edited)" and no second comment appears. Cancel returns to a normal composer.
6. **Save:** tap the bookmark, then a board. The star fills at once, the island says "Saved to …", and the post's bookmark turns filled gold. Unsave is instant. Tap "Create a board", name it and Create: it appears saved. In airplane mode a toggle reverts with an error in the sheet.
7. With any sheet open, Android Back closes only the sheet.
8. On a multi-image post, open the viewer and swipe left/right between images. Swipe right on the first image closes it.

Someone's Aesthetic profile → tap one of their posts:
9. Like, comment and save are buttons. The heart reflects your existing like after a moment. Double-tapping the picture likes it with the burst. The comment icon opens the half overlay; "View comments" still opens the inline dropdown. Save opens the board sheet with "Create a board". Share opens the overlay and the card names the profile owner, not you.

Rora Main joined-verse feed:
10. Tap a two-image Aesthetic post's picture, close the viewer, and tap again: no blue line at the top or bottom. In the full viewer: no < > buttons, swipe both ways, the counter updates.
11. Save: the bookmark changes at once (and returns if it fails). Double-tap an already-liked picture: heart burst only.
12. Share overlay: TikTok and X are the same size and centred like Copy, Share to, Instagram and Discord.
13. With "Remove animations" on: no bursts, pops or slides, and the state still changes at once.
