# Refinement list 02, iMac part (inside Verses)

Branch `imac/refine`, from `origin/main` 1c6bdde4f (new list). Code 8daa4e2af; bindings 2f88fcd63; this report on top.
Measured in a browser harness at 390×844 (Playwright WebKit, Safari's engine; the two touch gestures in Playwright
Chromium with mobile touch emulation, because WebKit has no `Touch` constructor for in-page touches). The iPhone
was not used: it is on the owner's account, and this turn has no writes there.

Evidence: `/Users/josh/Projects/rora-refine-list02-evidence/harness/` (measurements.json sha256 3821e152…,
screenshots, harness source with a mocked API and a mocked realtime stream).

## I1. Live stats in every recipe: fixed (client; the event ships with the server's release)

- `main/lib/roraRealtimeAdapter.js`: `roraTopics.verseStats(id)` = `verse.stats:<id>`; `subscribeToVerseStats({ verseId,
  onChanged, onResync })` passes `verse.stats.changed` data for this Verse only.
- `verses/verseLiveStats.js` (pure, unit-tested) and `verses/useVerseLiveStats.js`: one subscription per open Verse,
  shared by every consumer.
  - With `counts`: applied in place, no read. Two writes: `postStatsLink` (Showcase and Reader work views, the
    Joined feed card and its open post) and the per-post count store (Aesthetic feed, post focus, profile, explore,
    block recipes). Counts accept `likeCount`/`starCount`/`stars{count}` (a star is the like), comment, share,
    save, view.
  - Without `counts`: one `GET /rora/main/content/counts?postIds=<id>` per post. A burst is coalesced (200 ms), and
    an event during a running read asks for exactly one more.
  - Own actions stay optimistic. An event for a post that a surface changed within 1.5 s waits until then; the
    store leaves fields owned by an in-flight write alone and re-applies once the write settles. The event's
    absolute values win after.
  - The stream's first resync only confirms the subscription. A later resync (a reconnect) or a return to the
    front re-reads what is shown, once per Verse per 5 s: the store's visible counts, plus Showcase's or Reader's
    quiet list read.
- Mounted in: the Verse shell (`Verse.jsx`, every recipe it renders), the Aesthetic phone shell, `ShowcaseHost`,
  `readerArchiveBlock`, `PostOpenView` (its post's Verse; a resync re-reads just that post), and an open discussion.
  The discussion refreshes quietly when its work's comment count changes (`NativeWorkDiscussion`).

| Acceptance | Measured |
|---|---|
| count in place within a frame | Showcase work view star 4→41: 5 ms from event to DOM. Aesthetic count 3→15: 1 ms. |
| list reloads | 0 (no runtime/works read after the events) |
| no `counts` | 3 events for one post → exactly 1 read; the view then shows 42 |
| reconnect | 1 quiet re-read: runtime + works + 1 visible-counts read; no loading state |

## I2. Showcase comments: fixed (Reader too: same discussion component)

- **Avatar, cause:** the image was dropped on the client. The row shown while a comment sends is built from its text
  alone (`useCommentController` `pendingRow` has no `author`), so `Author` drew the initial until the server's row
  replaced it.
  - Fix in `NativeWorkDiscussion`: the sending row, and any of the viewer's own rows whose author arrives without a
    picture, take the viewer's own author. That is their newest own comment here with a picture, else their Verse
    profile picture (https or same-origin only). `Author` also accepts a string avatar.
  - Server: the create response's `comment.author.avatar.src` is the same projection as the list's
    (`projectShowcaseComment` → `loadCommentAuthors`). The server should confirm it is present on POST
    `/verses/:id/showcase/works/:workId/discussion` 201.
  - Measured on a just-sent comment, in 3 cases (server author / ack with `author: null` / first own comment, from
    the profile picture): picture present while sending and after the server answered.
- **Edit save:** `quietEdits` closes the edit composer at Save. The comment shows the new text greyed
  (`is-saving`, rgba(233,240,250,.38)), then its normal colour once confirmed.
  - No spinner on the send button for an edit, and no "unconfirmed" banner while the save is in flight.
  - A refused native edit (a 4xx response other than 409) now ends as a definite failure: the old text and the
    5 s toast "Could not update this comment."
  - Before, it went to the held-edit status check and left the "unconfirmed" banner. A held edit answers 202, never
    4xx, so held-text recovery is unchanged. A network error or 5xx still takes the existing in-doubt path, with
    its banner.
  - Measured: 37 grey frames, normal colour at frame 41 (676 ms, mock save 600 ms). Layout shift 0 px (the row,
    its height, the next comment), 0 spinner frames, 0 banner frames. Failure: old text, toast, 0 px.
- **Options in an ellipsis:** `components/discussion/CommentGestureRow.jsx` wraps a comment in the DM `MessageRow`.
  - A per-comment vertical ellipsis (always visible, quiet) or a hold opens the threadActions menu.
    `ThreadMessageActions` gained `editLabel`/`reportLabel`/`triggerLabel`.
  - Own comment: Reply, Copy text, Edit comment, Delete comment. Others' comments: Reply, Copy text, Report comment.
  - Delete asks inside the menu ("Confirm delete" / "Cancel").
  - Reply stays visible on the comment. It keeps its place, hidden, while that comment is being edited.
- **Hold:** the menu opened at 443 ms (DM `LONG_PRESS_MS` 420). The DM press feedback was on (`data-hold="press"`,
  scale .97, brightness 1.15), selection was empty, and the touch contextmenu was prevented. `user-select: none`
  and no callout apply on touch pointers.
- **Swipe left:** the row followed the finger (−70 px) and released into "Replying to Other".
- Main's comment sheet (`MainCommentsSheet`) renders `ShowcaseDiscussionComment`/`ReaderDiscussionEntry` too. It
  keeps its current behaviour: the new behaviour is opt-in (`gestures`), set only inside Verses.

## I3. Verse content cache: fixed for the shell, Showcase, Reader and the Aesthetic feed

`verses/verseContentCache.js` keeps last reads in memory only, per account (session-boundary generation + account),
cleared on every boundary reset (logout, account switch, lost session). It is bounded (24 per kind), stores
JSON-shaped reads only, and holds image URLs, never image bytes.

- `verseNav.jsx`: a Verse entered before in this session opens on its cached `enter` payload and recipe state at the
  first frame. Resolve, enter and recipe-state run quietly over it. A 401/403/404 drops the copy and shows the entry
  error; a network failure keeps the copy. The copy is written only after this visit's own enter answered.
- `useShowcaseRuntime` (signed-in walls, no series filter), `useReaderRuntime` and the Aesthetic phone feed (plain
  view, with its tile ratios) seed their state from the cache. Their first read is quiet.
- Measured (Showcase runtime): first visit, first frame 0 works and loading. Re-entry, first frame 2 works and not
  loading, then 1 quiet read (runtime + works), with no loading state. After an account switch, the first frame is
  empty again.

## I4. Exiting a Verse: fixed

`verses/verseExitTransition.js`, called from the Verse shell (`Verse.jsx`) and the Aesthetic phone shell.

- As the shell unmounts, in a layout cleanup while its DOM is still attached, it leaves an inert copy of the Verse
  in a fixed layer. The copy keeps its scroll positions and canvases.
- Main mounts underneath in the same commit. The copy scales to 0.96 and fades (`cubic-bezier(.4,0,.2,1)`), and Main
  settles from 1.015.
- It plays for any route that leaves `/verse/` for a Main screen, so it covers the exit control and Back. In-Verse
  navigation, a sign-out and React's development re-mount play nothing.
- Reduced motion: fade only (`exitMs` → 160 ms), no scale.

| Exit | Duration | Blank frames | First / middle / last frame |
|---|---|---|---|
| exit control | 242 ms | 0 | opacity 1.00, scale 1.00 / .26, .971 / .00, .960; Main underneath from the first frame |
| Back | 247 ms | 0 | same curve |
| reduced motion | 161 ms | 0 | opacity only, transform none |

## Tests

- `node --test src/verses/verseLiveStats.test.mjs`: 7/7 pass (hub apply/read/coalesce/resync/resume, cache per
  account and reset, exit destination rule).
- Tests naming the changed files: 37 files, 476 tests, 455 pass, 21 fail. The same 21 fail on the base without these
  changes, so all are pre-existing:
  - `switchboardRuntimeIsolation` 1
  - `canonicalComposerIdentity` 1
  - `pexelsAsPosts228` 1
  - `postReviewResponse` 12
  - `sweep225AestheticNavigation` 5
  - `sweep226Incorporation` 1
- `npx vite build` (website): passes.
- Legal integrity: verseNav.jsx re-recorded (LF sha256 148aa407…), `assertLegalArtifactIntegrity({ verifySources:
  true })` PASS. The Command Panel freeze regenerated with line-number shifts only (0 body-hash changes).

## Unresolved

- The `verse.stats` event ships with the server's release; the client is measured against a mocked event.
- The avatar fallback from the Verse profile takes a URL picture only. A profile picture that is a stored resource
  descriptor (no URL) still shows the initial until the server's row arrives with its avatar.
- The cache seeds the Verse shell, Showcase, Reader and the Aesthetic feed. Channel Hub chat, the Aesthetic profile,
  boards and explore, and the block recipes' own lists open with the cached shell but still load their lists as
  before.
- An edit whose outcome is in doubt (network error or 5xx) keeps the existing "unconfirmed" banner (safety
  contract), now after the save rather than during it.
- Phone freeze: these are phone changes. `phone:freeze-check` is expected to fail until the release records the
  freeze.

---

# Correction (request #2474): commit 2dd806c22

Measured in Playwright WebKit at 390×844 (Safari's engine), with a mocked API.
Evidence: `/Users/josh/Projects/rora-refine-list02-evidence/harness/measurements-correction.json` (sha256 4e22e211…),
c1/c4 screenshots, and `source/measure2.mjs`.

## 1. In-doubt edits: grey, then what the server holds; no banner (fixed)

- `useCommentController` (`quietEdits`, used by Showcase and Reader): a native edit or delete in doubt (no response,
  or a 5xx) runs `settleQuietIntent` while the row stays grey.
  - It reads the held status: a held edit is accepted as held.
  - It then reads the discussion again (once more after 1.2 s if that read could not run).
  - The row shows what the server holds. If the new text is not there, the old text comes back with the 5 s toast
    "Could not update this comment." (a delete: "Could not delete this comment.").
  - The journal entry is always retired. Nothing is ever re-sent.
- A journalled in-doubt change found when the discussion opens is settled the same way, automatically, with its
  row grey meanwhile.
- `NativeWorkDiscussion` no longer renders the "still unconfirmed / Check previous changes" banner. Main's comment
  sheet keeps its own (unchanged).

| Case | Grey frames | Then | Banner frames | Row shift |
|---|---|---|---|---|
| 503, server committed | 43 | normal colour with the new text (709 ms from grey) | 0 | 0 px |
| 503, not committed | 43 | old text + toast "Could not update this comment." | 0 | 0 px |
| journal on open, committed | 5 | new text, normal colour | 0 | — |
| journal on open, lost | 5 | old text + toast | 0 | — |

In the journal cases the row's top moves while the discussion itself first lays out (the sheet opening, measured
from page load); the settle changes only the text and its colour.

## 2. Wider Verse content cache (fixed)

These now seed from `verseContentCache` at the first frame and read quietly over it (per account, in memory, reset
on the session boundary):

- Aesthetic profile: header, posts, boards and saved; key = account, persona, Verse and target.
- Aesthetic boards; key = the boards scope.
- Aesthetic explore: rails and recent searches.
- Channel Hub chat (`chatBlock`, rooms with a channel): the last-read 100 settled messages per channel. Rows still
  sending, failed or holding a local preview are never stored. The normal read and realtime then run.
- Block-recipe lists (`feedBlock`); key = every request parameter.

| Surface | First frame on re-entry | Reads on re-entry (one quiet pass) | Loading shown |
|---|---|---|---|
| Aesthetic profile | content | profile, posts, boards, saved (+ tracker tag) | no |
| Aesthetic boards | content | boards | no |
| Aesthetic explore | content | history, discovery, explore | no |
| Hub chat | content | chat messages (+ held-text status) | no |
| Block list | content | feed | no |

On a first visit, the first frame has no content in every case (as expected).

## 3. The exit copy loads nothing (fixed)

`copyOf` builds the copy in an inert document (`createHTMLDocument`: no browsing context, so nothing fetches),
strips everything that could fetch, and only then adopts it into the page:

- an `<iframe>`, `<object>` or `<embed>` becomes a blank box of its size;
- a `<video>` or `<audio>` keeps its poster only: no `src`, no `<source>`/`<track>`, `preload="none"`;
- an `<img>` keeps the source it already shows; one not loaded yet (lazy) gets no `src`;
- `<picture>` sources, `srcset`, scripts and links are dropped.

Resource Timing during an exit (Verse with an iframe, a video with a poster, a picture, a lazy image):

- exit control: 0 new requests (250 entries before and after);
- Back: 0 new requests.

## 4. Own picture as a resource descriptor (fixed)

`NativeWorkDiscussion` maps a descriptor `{ resourceId: <uuid>, renditionKey: "avatar.sq" }` to
`/verses/<verseId>/resources/<uuid>/renditions/avatar.sq`. That is the server's `resourceMediaAccessPath`, which the
list's `Author`/`ProtectedAvatar` already loads. Measured on a sending row: the picture is present with that `src`,
and it decoded.

## Tests (correction)

- Test files naming the changed files (12 files, 188 tests): 182 pass, 6 fail. All 6 fail identically on the base
  without these changes:
  - `canonicalComposerIdentity` 1;
  - `sweep225BoardCounts` 5 ("busyRef is not defined" in a save-summary source harness).
- `npx vite build`: passes. Legal integrity: PASS (no bound file changed this turn).

## Unresolved (correction)

- Main's comment sheet keeps its banner, as requested.
- The Hub chat cache covers rooms with a channel id; Verse DMs through `chatBlock` are not cached.
