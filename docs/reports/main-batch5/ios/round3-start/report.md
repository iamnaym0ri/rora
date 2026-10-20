# MAIN-B5 round 3 — iPhone baseline and early client findings

Task `imac-start`, execution `imac-mvgaypzc-pwcvf`, manifest revision 3. This is a findings source for Android and server review, not an implementation-complete or release receipt.

## Accepted source and installed baseline

Merged exact `353dd5bf82e13503482544d51290a98671d7a1ac` into the existing `ios/main-batch5` branch, producing and pushing `b8e9d6c122aa79e27612413f7d6c521750be698b`. The merge had no conflicts. All five requested code trees equal accepted R3 `c61133d3176fd063ba97c455ebded0f5de874ad4`: frontend source, both native projects, the entire backend (including its docs), and admin portal. No new implementation or Verse-lane commit was consumed.

Fresh CoreDevice inspection identifies the same installed executable bundle `7FD5D1E7-DD47-4732-AB58-3BE4D27BABCB`. Web Inspector hashes match **160/160** R3 assets. The retained ZIP hashes to `5c43c0c2664959268b986a6385a2e95505ba6c5da6c7c815bac77ae206e0946f`; its original certificate hashes to `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`. Certificate continuity is inferred from that unchanged installed bundle and matching assets, bound to the prior installation receipt; no new on-device certificate extraction is claimed. See `evidence/baseline.json`, `installed-app.json`, and `installed-assets.json`.

**Preservation mismatch predates this turn's input.** First read at `2026-10-20T06:31:06.277Z`, before taps, shows authenticated account 28, **29 drafts + 3 failed actions = 32 rows**, zero mutations; durable storage matches the working journal. The prior receipt had 31 + 3. Missing are two empty records for `/rora/main/feed/posts/3440/interaction` and its reply, both timestamped `1791868416668`. Their seventh day expired between the prior receipt and this turn; `recoveryStore.js:4,27` implements seven-day draft expiry. This supports expiry as the explanation, but no deletion event was traced. Two existing `214:showcase_wall:2898` records also changed before this turn: the draft timestamp and the reply value/timestamp. These are recorded without attributing them to the owner. `draft-drift.json` and both preservation snapshots retain hashes, not draft bodies. No record was restored, removed, or retried.

No build/install/deploy was performed, so no build/install gate was needed. All device interactions used the existing WDA runner under the exclusive `imac-managed` lock. No daemons were restarted.

## B5-3.01, .02, .03 and .04 — cards

Native taps and screenshots cover **Joined, Library, and Owned** (`cards-*.png/json`). Native vertical scrolling reveals Aesthetic's Library card with its image visibly extending below the black row (`library-aesthetic-gap.png`).

The geometry confirms the cause:

| Surface | Row bottom to card bottom | Explanation |
|---|---:|---|
| Joined Aesthetic | 1px border | Vertical list sizes each card independently |
| Library Aesthetic | 21.14px | Shelf stretches cards to the tallest sibling; this description is one line shorter |
| Library two-line sibling | 1px border | Its copy consumes the shelf's full height |
| Owned first card | 1px border | Independent vertical card |

`main.css:29439–29470` makes shelf lists horizontal flex rows, with normal stretch alignment. Cards are column flex containers, but `.main-verses-mobile-card-body` does not grow and the action row has no bottom anchor. Descriptions still allow two lines (`29399`, `29477`), creating a 20.14px height difference. Round 2 placed the hero on the whole card and the black background only on the action row (`37681–37686`), exposing the unused bottom area. The required correction belongs in shared CSS: reserve a constant one-line description height and make the bottom row occupy the card's bottom regardless of shelf stretch. Do not merely hide the image gap for Aesthetic.

Other visible baseline deltas for Android: the ellipsis remains; Enter is narrower than Preview; controls have excess bottom versus top padding; Aesthetic includes sparkles outside its preview; the liked heart is pink; Library prepends recipe/identifier and a dash to fallback descriptions. Joined uses `PLACEHOLDER_VERSE_DESCRIPTIONS[key]` before `row.description` (`VersesSection.jsx:2234`); Library builds `catalogIdentityLabel(row) — …` (`2354`). Own descriptions must win, with built-in descriptions only as fallback for Rora's own verses. Cards with absent descriptions must keep the same height. No favourite, like, Enter/Join, or request action was performed. Star animation/toasts are **not** physically verified by this baseline.

## B5-3.06.1 — keyboard

Profile → Share → native tap into the initially empty username field reproduces the owner's issue on iPhone. No text was entered. `profile-share-before.png`, `profile-keyboard.png`, DOM measurements, and native frames show:

- WebView remains 414×896; visual viewport becomes 508 high; outer `scrollY=0`, scale 1.
- The overlay itself shrinks **896→508**, with computed bottom **0→388**.
- The sheet's close/header moves up about **110px** (close button y175→65).
- The underlying profile is visible below the sheet and through the keyboard accessory area.

The profile-specific cause is explicit in `ShareSheetModal.jsx:396–437`: its layout effect sets the overlay's top/height and the card's max-height to the visual viewport, then scrolls its body. **The generic post share also reproduces the shrink** after native focus on Search friends (`post-share-keyboard.png/json`): overlay height 508, bottom 388, outer scroll zero. `feedBatch.css:232–235` applies `--mobile-visible-height` to every share overlay in Main and Verse Runtime. Correcting the profile effect alone will therefore leave the general defect. These were round 2's keyboard rules but conflict with round 3 F1. Keep the sheet/background anchored to the full screen; raise only the focused search/composer and Send island above the keyboard, retaining the three-row recipient list and its internal scroll. Preserve the B4 native outer-origin hold; it is working here.

Inventory for the shared correction/review: `ShareSheetModal` profile versus post/Verse/forward variants; `MainCommentsSheet` through `MobileSheet` and `CommentsComposer`; profile Verse comments and other `MobileSheet` consumers with a field; composer/edit/report dialogs must retain their own draft and destructive-dismissal protections. Profile and post-share paths are physically reproduced here; that is not a blanket certification of every input overlay.

## B5-3.08.1 and P.1 — left-edge swipe in WKWebView

In the existing Rora DM, real native swipes at x8/y480:

- 50px slow drag: page follows to x48, then settles to x0; the conversation remains open.
- 292px drag: page follows to the right and settles offscreen (x470 including shadow), then the conversation list replaces it.

`swipe-short.json` and `swipe-long.json` record passive touch events and DOM geometry alongside native frame captures. Outer scroll remains zero. These establish feasibility and qualitative motion on the real iPhone, not an FPS certification or evidence for every required page.

`swipeGestures.js:289–306` currently accepts non-edge starts too. `fromEdge` changes only the ignore selector; it is not a required start condition. Android should gate this handler to the left edge on full pages, preserve horizontal content/field exclusion and modal blocking, and keep distance/velocity completion plus short-release return. Test DM first, then external profile, settings/subpages, preview/info. Half overlays and tab gestures must not enter this handler.

No Rora or checked Capacitor iOS source enables `allowsBackForwardNavigationGestures` or installs a competing interactive-pop recognizer. Apple's documented default for [WKWebView history gestures](https://developer.apple.com/documentation/webkit/wkwebview/allowsbackforwardnavigationgestures) is false. The app can keep its shared gesture as the single owner; no native enablement is indicated. `SceneDelegate.swift:68–110` holds only the outer scroll origin and should remain unchanged. Actual baseline touch proves this hold does not prevent the DOM slide.

## B5-3.07 and .08.2 — Works and centre views

**Same Showcase post, different open renderers.** Existing post 2898 is already available in the joined feed and the existing Rora DM. Native taps open both:

- Feed: `.main-feed-post-overlay-backdrop`, with the media, title/statement and Enter Verse. No extra round X. Native outside tap closes it.
- Chat: `.main-shared-verse-dialog`, a black 382×471 box with a round Close post X, wrapping another feed card with its own actions. Outside tap at x5/y460 does **not** close it.

See `feed-work-opened.png/json`, `chat-work-center.png/json`, and `chat-outside.json`. Feed scrolling to the known packet was DOM setup; opening and outside taps were real native input. One unrelated connection-timeout service dialog appeared during the first Feed attempt; it was dismissed with Close, without retrying any write or simulating an outage. The subsequent native open succeeded.

`SharedVersePostDialog.jsx:164` reuses `JoinedFeedPost`, but sets only `expanded=true` on opening. That reuses the collapsed card's renderer, **not** the open renderer in `FeedSection.jsx:1830–1950`. This explains the mismatch; extract/reuse the feed's full open-view path and maintain the authoritative shared-post read/permission boundary. Do not substitute Main post/native-work/Verse IDs or widen access while consolidating the presentation.

**Reader Works Share appears inert because the child is painted underneath.** Native tap opens Reader work 3452 ("References"), then its footer Share button. `reader-feed-share.png` still shows the Reader preview alone. DOM inspection establishes that the share sheet exists and owns focus, with the parent inert, but:

| Layer | Computed z-index |
|---|---:|
| Feed preview backdrop | `2147483001` |
| Share child | `3200` |

Source: `main.css:1080` uses `calc(var(--mobile-overlay-z) + 1)` for the Feed overlay, while share uses `3200`. `reader-feed-share-layers.json` binds that measurement to the native tap and screenshot. The parent still paints above the child even though hit testing/focus has moved behind it. This is a **visual stacking failure**, not a missing click callback. Fix the layer relationship across the Feed open view and reused Saved/chat view; preserve child-first Back/dismissal and restore parent interactivity.

By contrast, the Showcase chat centre's Share opens a visibly topmost child sheet; closing that child preserves the parent. `chat-share.png/json` records this path. No recipient was selected and nothing was sent.

**Saved:** the loaded Saved list has Reader and Aesthetic items, but no Showcase item. No item was saved to manufacture a test. Native opening of the existing Reader "Drafts" tile produces the same black wrapper and round X (`saved-reader-center.png/json`), rather than the Feed Reader reading view with its bottom controls. Its native Share tap opens a visible child sheet, and native close buttons dismiss child then parent (`saved-reader-share.png/json`). This proves Saved's shared-host path and its nested Share, while the exact Showcase-2898 Saved path remains unexercised. It should be covered with an isolated Saved fixture in the client correction.

## Verification and cleanup

`python3 docs/reports/main-batch5/ios/round3-start/evidence/verify-evidence.py` passes the captured baseline, asset hashes, three-tab geometry, both keyboard cases, short/long native swipe traces, Reader stacking, chat outside-tap, Saved centre/share, and preservation assertions. `git diff --check` passes. No unchanged historical application suite was rerun for a report-only source.

The evidence records **122 native frames** (47 keyboard, 37 short swipe, 38 long swipe); 15 representative original frames are committed, with SHA256 for all frames in `native-frames.json`. Full captures remain in `.b5-builds/round3-observe/`. Screen captures and WDA action records are physical evidence; Web Inspector probes are explicitly labelled as inspection/measurement, and DOM scrolling is setup only.

Final snapshot: account 28 remains authenticated, **29 drafts + 3 failed actions**, all full-row hashes, journal, durable journal and push hashes equal the first snapshot. Final path `/main/feed`, keyboard hidden, empty temporary search fields, no probe globals, no open sheet. The exclusive device lock is released. There were no social writes, selections, sends, joins, favourites, reports, account switches, installs or production changes.

An unrelated untracked `docs/reports/main-batch5/ios/device-readiness-20261020.md` appeared during this turn. It was left untouched and excluded from this publication.

## Scope and follow-up

All changes authored this turn are iMac reports/evidence and the iMac index section. Shared corrections belong to Android. No native patch is indicated by the reproduced baseline failures. The next candidate review must exercise the corrected cards, anchored sheet background, edge-only swipe, and the exact Joined-feed open renderer across Feed/Saved/chat. Star/Sent transitions require isolated writes or fixtures, never live toggles/sends.

Implemented: baseline merge and evidence probes only. Independently reviewed: not a new client/server candidate review. Installed and observed: the accepted R3 app only. Owner acceptance: none claimed for round 3. Seven owned round-3 pinboard rows were updated to in-progress. B5-3.08.2 belongs only to Android in the board, so its outside-tap finding is handed off without changing that row.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. Read-only inspection was of B5 baseline entry points and recipe contracts, not independent Verse-lane work. No Verse branch/worktree/session used, no unexpected phone build, no code adapted from that lane.
