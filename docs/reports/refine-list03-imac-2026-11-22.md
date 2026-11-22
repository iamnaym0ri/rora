# Refinement list 03, iMac part (22 Nov 2026)

Branch `imac/refine` (from origin/main `ba76f6a74`). Code commits: `18cf2142d` (I1), `6298a6c1d` (I2), `0f5a0f59a`
(I3, I4). iPhone 11: branch build `0f5a0f59a` (release profile 2.2.19 / 2219, app.rorasocial.com) installed in place,
entry `index-Cg80JxRe.js`. The iPhone is on the owner's account, so it was used read-only: navigation, opening posts and
playing a video, no writes. I1's writes were measured in the browser harness (Chromium, 390×844, touch, mocked API).

Evidence (local): `/Users/josh/Projects/rora-refine-list03-evidence/` (`iphone/`, `harness/`, `build/private/`).
The iPhone screenshots there show account content and stay local.

## I1. A double tap stars a Showcase work: fixed

- `blocks/features/showcase/ShowcaseWorkTap.jsx` (new): one work as a button. A double tap stars it with the golden
  burst; a single tap opens it once the 250 ms window has passed (`useDoubleTapAction`, `SHOWCASE_DOUBLE_TAP_MS = 250`);
  a keyboard press opens at once; a public wall has nobody to star with, so its taps open at once.
- `showcaseWorkStar.js` (new): `doubleTapStarAction` never un-stars. A starred or settling work only gets the burst, and
  a work whose star state is unknown is never sent: the like route toggles, so a blind send could take a star away.
  `patchWorkStar` writes a published star into a runtime work.
- Used on every work surface: the wall and reel plates (`ShowcaseWorkPlate`), the phone home's works
  (`ShowcasePhoneHome`, all three layouts), the featured hero, the Promenade panels, lead and big reel, and the Cabinet
  plate and lead. Text buttons ("Approach the work", "Open the record", the title link) are unchanged.
- Work view (`ShowcaseWorkView.jsx`): a double tap on the art stars it; a single tap opens Full after the window. Full's
  own double-tap zoom (`useShowcaseFullZoom`) is untouched. Hooks now all run before the early return.
- `useShowcaseRuntime.js`: a star published anywhere (the wall's double tap, the work view, the Joined feed, live stats)
  is written into the runtime's works, so a work opened later shows it. Before, a work view mounted after a star
  started from the stale runtime copy.
- `main/feed/useWorkStats.js`: returns `enabled` (signed in, a real work id).

Measured (harness, `harness/i1-double-tap.json`):

| Check | Result |
|---|---|
| Wall double tap | 1 star request; count 4 → 5 in the DOM 6.4 ms after the second touchend (same task, before the next frame); nothing opened |
| Second double tap on a starred work | 0 requests; still 5, still starred |
| Single tap | opens 259 ms after touchend (250 ms window) |
| Work opened after the wall star | shows 5, starred |
| Work view double tap (after un-starring with the button) | 1 request; 4 → 5 in 5.6 ms; Full not opened |
| Single tap on the work view art | Full opens 296 ms after touchend |
| Double tap inside Full | zooms (`matrix(2.5…)`), 0 star requests |

## I2. Verse exit animation missing: fixed

**Cause:** the exit ran but was barely seen. Exit cleared the route state in its own urgent render, closing the
Command Panel about 3 frames (57 ms) before the route changed, so the copy was of a page the person was no longer
looking at. Its 240 ms fade also started in the same commit as Main's mount, and that mount held the main thread: the
first drawn frame was already 0.93 opacity, and the next, 50 ms later, was 0.47.

Not the cause: `leavesForMain` matched every exit tried; Reduce Motion is off on the iPhone (`matchMedia` false, no
Verse setting); the copy was made and not removed early (MutationObserver: added at the commit, removed after the
animation); the copy's parent persists.

- `verseNav.jsx` `EXIT_VERSE`: `setRouteState({})` and the navigation run in one `startTransition`, so the Verse
  leaves in one commit, panel included. Legal and freeze gates redone: `commandPanelFreeze/regenerate.mjs` (diff:
  line numbers plus the `EXIT_VERSE` bodyHash only), the `verseNav.jsx` LF sha256 re-recorded in
  `shared/legal/release.json`, and `assertLegalArtifactIntegrity({ verifySources: true })` passes.
- `platform/motionPreference.js`: `afterSteadyFrame(start)` starts on the first frame that follows its previous one
  within 24 ms (220 ms at most).
- `verses/verseExitTransition.js`: the copy covers as it is (`data-verse-exit="hold"`) until the frames are steady, then
  the 240 ms fade and scale run together with Main's settle.
- **Shared with DM message entry?** Probably, if android's entry animation starts in the same commit as the thread's
  mount. `afterSteadyFrame` is exported from `motionPreference.js` for it. I did not open android's files.

Measured on the iPhone, new build (`iphone/x*.json`; frames sampled by requestAnimationFrame through Web Inspector):

| Path | To | Hold | Fade frames / ms | First fade opacity | Max frame gap | Blank frames | Panel in copy |
|---|---|---|---|---|---|---|---|
| Showcase wall → panel → Exit Verse | hub | 52 ms | 14 / 213 | 0.98 | 17 ms | 0 | yes |
| Showcase inside a work → Exit Verse | hub | 26 ms | 14 / 217 | 0.99 | 18 ms | 0 | yes |
| Aesthetic feed → X | hub | 54 ms | 14 / 201 | 0.97 | 19 ms | 0 | n/a |
| Reader, inside a post (from Messages) → Exit Verse | Messages | 28 ms | 14 / 217 | 0.99 | 28 ms | 0 | yes |
| Cabinet Showcase, inside a post (from Messages) → Exit Verse | Messages | 34 ms | 14 / 216 | 0.99 | 26 ms | 0 | yes |
| Aesthetic, entered at a post from the Joined feed → X | Joined feed | 59 ms | 14 / 206 | 0.98 | 22 ms | 0 | n/a |

Baseline on 2.2.19t (same sampler): the panel had already closed when the copy was made; the first drawn frame was at
0.93 opacity, then 0.47 after a 50 ms stall. On every path above, Back inside a Verse stays in it (no exit layer):
Back from an Aesthetic post returned to its feed. Total exit time is 297–363 ms from the URL change.

## I3. Joined feed pictures "unavailable": fixed (robustness); not reproduced live

**Cause:** a failed protected load stayed failed for as long as its tile was mounted (`useProtectedMedia` set `error`
and nothing retried it). One network hiccup, a 401 from a session refresh, or a busy 5xx showed the "unavailable"
picture until the tile scrolled away and back, which matches "they came back later". Failures are not cached
elsewhere (the shared loader drops them), so a remount always recovered. Two smaller defects were found in the loader:

- `installNativeImageRouting` (`maxHeld = 400`) released the oldest hold without looking. That revokes an object URL
  that an `<img>` still shows (it breaks on the next decode) or that is still loading (the `<img>` waiting on it gets a
  dead URL).
- The wrong-kind memo remembered any mismatched type, including a generic `application/octet-stream` or an error
  page. When marked immutable, that made a picture refuse itself with no request for up to 7 days.

Fixes:

- `platform/nativeMedia.js`:
  - `isTransientMediaFailure`: network, 401, 408, 425, 429 and 5xx are transient. 403, 404, 410 and the wrong kind are
    refusals, marked `definitive`.
  - The wrong-kind memo is kept only when the answer is another media kind (image, video or audio).
  - The routing never releases a hold whose URL a page `<img>` shows, or one still loading. Over the bound, the oldest
    of the others go.
  - The routing tries a failed load once more after 600 ms before falling back to the original URL.
- `platform/useProtectedMedia.js`:
  - A transient failure is tried once more after 600 ms, quietly: the tile stays loading.
  - A transient failure still shown is tried again on `online` and when the app returns to the foreground.
  - Refusals stay unavailable, as before.
- Aborts on unmount were checked and are fine: a consumer's abort only drops its own hold; the shared fetch is aborted
  only 60 s after its last holder leaves.
- 30 s shared stream limit: no such limit is in the client. If it exists, it is server-side (the server is checking
  its logs).

Measured on the iPhone (Joined feed, scripted read-only scroll, 700 px every 450 ms; `iphone/s600-*.json`):

| Build | Pictures | Unavailable ever | Unavailable at the end | "Media unavailable" tiles |
|---|---|---|---|---|
| 2.2.19t (baseline) | 608 | 0 | 0 | 0 |
| `0f5a0f59a` | 608 | 0 | 0 | 0 |

The failure did not happen on today's network on either build, so the live run shows no regression rather than the
fix itself. The retry, transient classification, routing-hold and memo rules are covered by unit tests
(`src/platform/mediaRefine03.test.mjs`).

## I4. Videos in the store: fixed

- `platform/nativeMedia.js`:
  - `readStoredVideo`: a kept video, as an object URL.
  - `storeVideoAfterFullLoad`: after a video has loaded in full, one credentialed GET keeps it. Only when the answer is
    `video/*`, immutable with a max-age (the store's existing rule) and no more than 20 MB
    (`STORED_VIDEO_MAX_BYTES`). Once per URL per document. Larger or `no-store` videos keep streaming.
  - `mediaFullyLoaded`: buffered end to end, or ended.
- `components/media/ProtectedVideo.jsx`:
  - In the app, it reads the store first and attaches nothing until then, so no Range request starts for a kept video.
  - A kept video plays from its blob URL. Otherwise it streams as before, and once fully loaded it is kept.
  - Kept bytes that fail to play fall back to the stream.
  - The store keeps its 150 MB least-recently-used bound and per-account scope.
- The DM video component (android's) needed no change: every DM video already renders through `ProtectedVideo`
  (`MessagesSection`, `MessageMediaSwap`, `LookIntoNativeConversation`, `SharedPostCard`).

Measured on the iPhone:

- The DM thread's 9.1 s video was kept on the thread's first open after install: `video/quicktime`, 0.98 MB, 24 h
  private lifetime. Store total: 60 entries, 18.2 MB.
- Reopening the chat under the Web Inspector Network watcher (`iphone/net-dm-reopen.json`, 25 s):
  - 18 requests, all JSON API calls (threads, settings, calls, subscriptions, shared-post);
  - 0 requests for the video (no Range, no 206, no `/media/`);
  - the element plays from the store (`data-media-stored="true"`, blob URL, readyState 4).
- Before (coordinator, 2.2.19t): 16 × 206 on every open.
- Cost: the first full load makes one extra full GET (the stream's Range requests and then the whole file once).

## Tests

- New: `src/blocks/features/showcase/showcaseWorkStar.test.mjs` (3), `src/platform/steadyFrame.test.mjs` (3),
  `src/platform/mediaRefine03.test.mjs` (5). All pass.
- Existing, covering the changed files, all pass: verseLiveStats 7, protectedMedia 11, persistentMediaCache 8,
  motionPreference 3, deviceIntegration 10, profileBackgroundLoader 2, postAdmission 12, nativeAttachmentActions 17,
  c6MessagesPolish 7, mainImageViewers 10, recipeStats 16, editOutcome 12, doubleTapLikeLayer2219n 2,
  doubleTapDblclick2219n 4. Command panel freeze contract 1.
- `npx vite build` passes. ESLint on the changed files: 0 errors.

## Phone

- Installed in place with preservation snapshots: journal, durable copy, push keys, IndexedDB, cookies and Verse drafts
  are identical. The only localStorage change is the app's own joined-list resource-cache entry, revalidated at
  launch (as in 2.2.19t).
- Entry before `index-DyLTr8ST.js`, after `index-Cg80JxRe.js` (branch build, not a release).
- Left on the Joined feed, scrolled to the top, nothing open (0 dialogs); WDA stopped, device lock free.

## Unresolved / for the coordinator

- The iPhone now runs this branch build (`index-Cg80JxRe.js`), not 2.2.19t. The next release install replaces it.
- I1 was not exercised on the iPhone (owner's account: a double tap would star). It was exercised in the harness.
- I3: the live failure was not reproduced on either build. The server's logs (and any 30 s stream limit) are the
  server's half.
- I2 and android's DM entry: see the shared-cause note above.

## Part 2 (#2546): the counts poll is a fallback under live stats: fixed

Before, each count consumer (`VersePostCount`, `usePostEngagement`) read `GET /rora/main/content/counts` every 30 s, even
while the open Verse's `verse.stats:<verseId>` subscription delivered the same counts as events.

- `verses/verseStatsCoverage.js` (new): one registry. `verseStatsCovering()` says whether live stats cover what is
  shown. `COVERED_COUNTS_POLL_MS = 120 000`.
- `verses/verseLiveStats.js` (hub): a Verse is covered while its subscription is confirmed and standing:
  - confirmed by its first resync, or SUBSCRIBED;
  - no longer covered after CHANNEL_ERROR, CLOSED or a subscription that did not open, or when the stream is not
    connected (`connected()`).
  
  `covering(verseId?)` reports it. On the first resync it now calls `onConfirm` (one counts read on subscribe). A
  reconnect resync and resume still re-read what is shown, as before.
- `verses/useVerseLiveStats.js`: `onConfirm` and `refreshAll` read the count store with a reason. `connected` is
  `realtimeStatus().status === 'open'`. It registers the hub's coverage.
- `verses/postCountsStore.js`: `read(now, { reason })`. The timer (`interval`) is skipped while covered unless 120 s
  have passed since the last read. Subscribe, resync, resume, focus and visibility reads go through, still at most one
  per 5 s. Where nothing covers the posts shown (no subscription, refused, offline), the 30 s poll stays.
- Callers: `VersePostCount.jsx` and `usePostEngagement.js` pass the refresh reason.
- Why store-level coverage is enough: the store's posts are only shown inside an open Verse (Aesthetic, the block
  recipes), and that Verse's shell (`Verse.jsx`, `AestheticPhoneShell`) holds its subscription. The Joined feed's own
  count read (`main/feed/postCounts.js`) is not this store and keeps 30 s: it shows many Verses and no single
  subscription covers it.
- Showcase work images (`.../works/:id/image?v=<coverResourceId>`): `workImageSrc` keeps the query, and
  `useProtectedMedia` resolves it to a full URL that keeps `?v=`. The media store keys by that URL, so a new cover is
  a new key: a miss, fetched and shown, with a new `src` because the hook's source changed. The old cover's entry ages
  out (1 day private). Covered by `countsFallback.test.mjs`.

Measured (browser harness, Chromium, 390×844, fake clock over 10 minutes, a Verse open showing 6 posts' counts and one
engaged post, mocked stream; `harness/counts-before.json` and `harness/counts-after.json`):

| `content/counts` reads | Before | After |
|---|---|---|
| Verse open, live stats confirmed | 20 in 10 min (every 30 s) | 1 on subscribe + 4 in 10 min (every 120 s) |
| Verse open, no subscription | 20 | 20 (unchanged) |

Live stats are still correct (after):
- an event with counts (post 903: likes 77, comments 9) is shown at once, with 0 reads;
- an event without counts reads that one post once;
- a reconnect resync re-reads once.

Tests: `node --test src/verses/countsFallback.test.mjs` 4/4, `src/verses/verseLiveStats.test.mjs` 7/7,
`src/platform/postCountsStore.test.mjs` 14/14, `tests/versePostCounts.test.mjs` 33/33. `npx vite build` passes;
ESLint on the changed files is clean. Nothing was installed on the iPhone for part 2 (read-only; measured in the
harness).

## Part 3 (#2561): Verse held-text polls become the held.text doorbell: fixed

How android's helpers came in: **merged**, not cherry-picked. `9dc17aec0` merges `android/refine` at `7d0a3ad29`
(4f8e9f83f, f743c778d and 7d0a3ad29, with their android list-03 ancestors). There were no conflicts; the one shared
file, `shared/legal/release.json`, auto-merged (different lines), and `assertLegalArtifactIntegrity({ verifySources:
true })` passes on the merged tree. Merging keeps the commit identities, so the release merge sees the same commits
rather than duplicate patches. android's helpers are used as they are (`main/lib/doorbellPoll.js`,
`main/lib/heldTextDoorbell.js`, `subscribeToHeldText`, the `interval` option of `platform/useHeldText.js`); none was
edited.

- `components/discussion/heldTextReadOptions.js` (new, pure):
  - `heldTextReadOptions(doorbell, { liveMs, pollMs })` returns `{ interval }`: `liveMs` while `doorbell.live()`,
    `pollMs` otherwise (also when the doorbell throws or is missing);
  - `listenHeldText(doorbell, ref)` makes every ring and resync call `ref.current.refresh()`.
- `components/discussion/useHeldTextDoorbell.js` (new): listens to `heldTextDoorbell` only while the held list is open,
  re-renders when the doorbell turns live or not (`useSyncExternalStore` on `subscribeLive`), and returns
  `{ ref, read }`. `read` uses `HELD_TEXT_FALLBACK_MS` (60 s) and `HELD_TEXT_POLL_MS` (30 s).
- Wired: `const heldDoorbell = useHeldTextDoorbell(enabled)`, `useHeldText(..., heldDoorbell.read)`,
  `heldDoorbell.ref.current = list`, in:
  - `blocks/features/chatBlock.jsx` (Verse rooms and DMs);
  - `components/discussion/useCommentController.js` (discussions);
  - `verses/aestheticPhone/AestheticPhoneMessages.jsx`;
  - `blocks/features/reader/useReaderProfileReview.js`;
  - `verses/useVerseSettingsReview.js`. This is a fifth held-text poll in my lane, the same 30 s `useHeldText`, so it
    got the same pattern.
- A held list reads:
  - on start (useHeldText's first read);
  - on a ring and on every resync (the doorbell);
  - on foreground (useBackgroundRefresh: focus, visibility, resume);
  - then every 60 s while the doorbell is live (topic confirmed, not refused, stream open);
  - and every 30 s, as before, while there is no stream or the API refuses the topic.

Tests:
- `node --test src/components/discussion/heldTextDoorbell03.test.mjs`: 7/7.
  - One test per surface, five in all. Each checks the wiring, then drives android's `createSharedDoorbell` over a
    simulated 10 minutes.
  - No stream: 1 + 20 reads (30 s gaps).
  - Live: 1 + resync read + 9 (60 s gaps).
  - A ring reads at once.
  - A refusal (CHANNEL_ERROR) at 300 s goes back to 30 s gaps.
  - Plus android's constants (60 s / 30 s) and the stream-down case.
- android's `src/main/contracts/refineList03AndroidPart2.test.mjs`: 5/5 on the merged tree.
- Tests touching the edited files:
  - composerBundleIsolation 1/1, reliableSendIsolation 1/1, aestheticProfile2217 22/22, aestheticRooms 3/3,
    accessibility 12/12, postCounts 23/23, sweep225RoomComposer 33/33;
  - canonicalComposerIdentity 15/16: the known pre-existing failure;
  - aestheticLane2218 17/18: pre-existing; it checks `main/messages/components/SharedFeedPost.jsx`, which is identical
    at origin/main `ba76f6a74` and fails there too.
- `npx vite build` passes; ESLint on the changed files is clean.
