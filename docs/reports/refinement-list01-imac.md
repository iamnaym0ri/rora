# REFINEMENT list 01, iMac part: join overlay, post viewers, holds (21 Nov 2026)

Branch `imac/refine`, from origin/main `acb447eca`. Built and installed on the iPhone 11: `e084af51d` (this report is
the only later commit). Evidence: `/Users/josh/Projects/rora-refine-list01-evidence/` (build receipts, harness
measurements and screenshots, iPhone frames). No user ids, usernames or emails here.

## Items

| # | Status | Evidence |
|---|---|---|
| 1 Join overlay (`access: 'joinable'`) | Fixed | `SharedVersePostDialog.jsx:147` join, `:195` card; `sharedVersePostDialog.css` |
| 2 One join toast | Fixed | `utils/verseJoinedText.js`, `verseJoinedToast.js`; `VersePreviewPage.jsx:382,418,426`; `InviteAcceptPage.jsx:112`; `verseNav.jsx:2354`; `SharedVersePostDialog.jsx:157` |
| 3 PostOpenView swipe-down + tap-out | Fixed | `feed/usePostSwipeDown.js:7,13`; `PostOpenView.jsx:81,90,115`; `feedBatch.css` (`is-seamless`) |
| 4 No OS selection/loupe/callout on a hold | Fixed | `threadActions.css:328`; `MessageRow.jsx:183` (touch contextmenu refused) |
| 5 Hold feedback 0.97 + brighten | Fixed | `useMessageGestures.js:35,56`; inline on the row (`MessageRow.jsx`), since Rora's phone DM rows set the row's transition at (0,5,0) in main.css |
| 6 Swipe-reply from a shared-post card | Fixed | `useMessageGestures.js:42` (`rowGestureOrigin`), `MessageRow.jsx:175`; `data-row-gesture="card"` in `SharedFeedPost.jsx:79`, `SharedPostCard.jsx:39,42,194` |

Details:
1. Centred card `min(84vw, 340px)` wide, `aspect-ratio 17/23`; `verse.heroImageUrl` (cover, via ProtectedImage) under a
   dark gradient, pure black without one (or when the server refuses the picture). Three lines, the name in
   `NativeVerseTitle` + `verseDisplayPacket(result.verse)`. Join (subtle green), Preview (clear, 14 px blur, 1 px
   `rgba(255,255,255,.1)`), Cancel (subtle red); no Join when `canSelfJoin` is false. Join never navigates: when the
   joinable answer carried the packet it is shown at once as the member view (no entry fade, `is-seamless`) and the
   member read follows; without a packet the card stays up until the read lands. Locked unchanged.
2. `You have joined the {name} Verse` (`confirmRora(..., { celebrate: true })`); a name ending in "Verse" is not doubled.
   Already joined: `Already joined` (verseNav, preview), never the joined toast. The invite accept answers an existing
   member like a new one, so the client treats a membership older than 10 min as existing (`inviteJoinWasNew`).
3. Follows the finger; closes past 90 px or a flick >= 0.5 px/ms (and >= 16 px), else springs back; starts only where
   the post's own scroll is at top; sideways, upward and two-finger drags are left alone. Tap-out uses pointer events
   (a tap that starts and ends on the backdrop); the backdrop stays through the exit, so the tap's click lands on it.
4. `user-select: none` + `-webkit-touch-callout: none` on every `.rora-msg-swipe` for `(pointer: coarse)`, and on any
   row being held elsewhere; inputs/textareas/contenteditable inside rows stay `text`.
5. 120 ms after the press the row eases to `scale(.97)` + `brightness(1.15)` (0.3 s), settles back (0.2 s) as the menu
   opens; raised above its neighbours meanwhile. Reduced motion: brighten only.
6. A touch starting on a marked card starts the row's swipe and hold; its carousel and inner buttons keep theirs. A tap
   stays the card's (opens the post, no row selection); the card's click is swallowed after a swipe or hold.

## Measurements

Browser harness (mocked API, 390x844, Chromium mobile + WebKit; `harness/measurements.json`, `flick-in-page.json`):
- Card 327.6 x 443.2 px (84vw at 390). Screenshots: `harness/join-card-webkit.png`, `join-card-chromium.png`,
  `-hero-none.png` (black), `-invite-only.png` (no Join). Name family resolves to the Verse's (`Playwrite IS`, …); the
  harness page loads no web fonts, so the shot shows the serif fallback.
- After Join (packet carried): tap -> post 5 frames (Chromium) / 15 frames (WebKit), blank frames 0, "Opening post…"
  frames 0; without a packet 13 frames, blank 0. Toast: `You have joined the Night Owls Verse`.
- Swipe-down: 100 px slow closes, 89 px and 60 px slow spring back, 40 px at 0.80 px/ms closes, 40 px at 0.45 springs
  back, 14 px flick no, sideways 120 px no, pinch no. Tap outside: closed 1, clicks underneath 0; tap inside: 0.
- Card: swipe from the card moved the row to -69 px and replied once, post opened 0; a tap opened it once, no reply.

iPhone 11 (native WDA input; state read by Web Inspector JS):
- Hold on a DM text message 1.5 s: 300 ms scale 0.972 / brightness 1.13; Rora's menu opened at 433 ms with the row
  at 0.972 and settling; selection empty at 700 ms and 1500 ms, `user-select: none`, callout `none`, 0 contextmenu
  events; frames show only Rora's menu (`iphone/hold-frames/`).
- Swipe left from the shared-post card: row to -77.8 px, reply bar opened, card click 0; cancelled (nothing sent).
  A tap on the card opened the post (PostOpenView).
- DM post: 60 px slow drag sprang back; 130 px slow closed; 52 px in 60 ms closed; one tap outside closed, the card
  underneath got 0 clicks.
- Joined feed: Reader post (PostOpenView) one tap outside closed, 0 clicks reached the feed; 130 px swipe closed.
  Picture posts open the shared picture viewer (below): one tap above the picture closed it, 0 clicks.
- Left on the Joined feed, at the top, nothing open.

## Tests and build
- `node --test src/main/refineList01Imac.test.mjs` 9/9; with the 17 covering files: 229 tests, 227 pass, 2 fail,
  both failing identically on origin/main's files (`pexelsAsPosts228` "canEngage is not defined",
  `verseEntryPresentation.seams` "pendingPostEntryFor is not defined").
- `npm run build:mobile` (release profile 2.2.19/2219, app.rorasocial.com): PASS, entry `index-C8ozLspm.js`,
  private-data-plane assertion clean. cap sync PASS; xcodebuild Debug PASS; codesign deep/strict, plist,
  entitlements, privacy manifest verified (`build/private/signed-build-e084af51.json`).
- In-place install (devicectl, one attempt): entry `index-CGJF9jDQ.js` -> `index-C8ozLspm.js`, 5/5 installed assets
  match; journal, durable copy, push keys, localStorage, IndexedDB, Verse drafts, cookies identical before/after.

## Changed outside the listed files (needed by the build gates)
- `backend-logic/tests/commandPanelFreeze/frozen/*`: regenerated; only SUBSCRIBE_VERSE's bodyHash changed (plus
  verseNav line numbers). The build's freeze gate failed without it.
- `shared/legal/release.json`: verseNav.jsx source binding re-recorded (LF SHA-256), as 2.2.19n did for MainShell.jsx.
  No legal behaviour changed; `assertLegalArtifactIntegrity({ verifySources: true })` passes.

## Unresolved / for the coordinator
- The join card was not exercised on the iPhone (Join is a write; no joinable DM post on account 28). Harness only.
- `POST /verses/join/:token` has no "already a member" flag; the client reads `alreadyMember` if the server adds it.
- Joined-feed picture posts use PostImageGallery/useShowcaseFullZoom (not in my files). They already close on a
  swipe down and a tap outside; measured clean on the iPhone, left unchanged.
- `shared/legal/release.json` is a one-line change; a server change to another bound file this list touches the same
  file (different line).
- After the checks the DM composer had written one empty draft row (no text, reply or files) for the conversation used
  (reply started and cancelled); two pre-existing unknown-outcome DM send rows are kept, timestamps refreshed by the
  app when the conversation opened. Not changed by this work.
- The A16 entry cannot be compared: different branch.
