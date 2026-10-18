# MAIN-B5 media and section progress

Task `android-continue`, execution `android-mvd2nhi1-ojag5`. Parent publication `dcb09d743b17ddaf3c0dde6d061ebedf98fba819`. Shared client only; share/server integration remains deferred by coordinator.

## Implementation

- B5-04: Main's JoinedPostChrome attaches a two-finger media gesture. The initial midpoint remains under both fingers as scale and midpoint move; scale is bounded 1–5. The original media enters the browser top layer, preserving its DOM parent, playback and every scroll ancestor. A placeholder keeps the slot, a black backdrop dims the feed, and release returns in 240 ms (immediate with reduced motion). Captured end/click events prevent tap-through. Older WebKit uses a same-node fallback, never a second video decoder. Native page zoom configuration is unchanged. Reader text-only posts have no media to pinch; all rendered Main media families use this wrapper.
- B5-11.1–11.3/11.5: 104px square, cover-fit image/video previews without visible filenames; subtle red X at bottom right. Hold for 240ms and drag to reorder, with normal scrolling before activation and Alt+arrow access. IDs, File objects, blob URLs and draft descriptors preserve the chosen order.
- B5-11.4 partial: existing Main message path already inserts the optimistic row before durable preparation and upload (`MessagesSection.sendMainMessage`); its ordered attachments now form a compact grid, still grey pending, red on failure, with the common plain-word Retry / Report bug UI. No transport/recovery semantics changed. Report bug remains an unwired truthful adapter pending C5; staged native Look Into optimistic grouping and server confirmation of ordered group persistence/recovery remain open. The server must guarantee a stable group/submission ID, each attachment's order/slot, and the same ordered projection on commit, status and subsequent reads. Existing Main multipart array order and staged attachment slots are retained, not replaced with invented IDs.
- B5-12.1/12.4: remove Refresh Library; silent 30s visible polling, coalesced focus/resume, complete-page replacement only after success. No clearing existing rows/spinner during background refresh. Shelves are exclusive Predefined → Public → Invite-only → First generation, A–Z. Predefined requires an authoritative catalog field; no client name-based reclassification or Aesthetic admission change.
- B5-13: both actual VerseGenerateFlow and legacy VerseCreatorFlow use a modal-local swipe-back hook invoking the host close callback, preserving the prior hub view. Inputs, horizontal controls and buttons keep their gestures. Generation in progress disables the gesture. Assemble uses deep maroon (#5c1822), white text.
- B5-16: fixed frosted articles within deck padding; only Connections/Friends content scrolls. Verse timeline and last seen fit without a nested scrollbar. Titles are Verse Activity, an accessible connections icon and Friends Activity; active dots lime with no count. Removed redundant headings, count summaries and Refresh controls. Existing realtime reads are coalesced, with 30s polling / 5min live-transport fallback, visibility/focus/native resume. Connector reads keep content during background updates and discard owner changes.
- B5-17/P: caught and removed an inherited 96px timeline scroll cap; kept one-row labels at 360/390/430px. Gesture frames use DOM transforms and requestAnimationFrame; no React render per move.

## Verification so far

8 Node tests pass (pinch geometry, exact file identity/order, catalog classification/admission/cursors). 35 isolated Chromium checks pass, including actual Assemble flow swipe-back, paused/playing video zoom, no scroll jump/tap-through, touch-drag order and three widths. `media-sections-evidence/browser-proof.json` and screenshots contain fixture-only media. Browser touch injection is not physical iPhone evidence. Older WebKit fallback and device coverage remain pending.

Fresh Android before-build inspection: account 30, 15 drafts, zero durable actions; Feed idle and BODY focus. Pulled APK SHA256 f73bda837b86864bab74016656e4059c4bd6f3d7276dea2cf5fff08d022ab486 matches R3 exactly; signer 2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556. No Verse-lane build found. Build/install receipt will be appended after verification.

Two affected existing legal bindings updated (VersesSection, VerseGenerateFlow); activation remains false. Legal check has only four inherited readiness issues, no source mismatches.

## Received peer evidence

#326 (`bdd24c2f-8d49-46ca-8b5e-15bb8105c1d7`), iMac report commit `65a5649d9cf51ac577c6272cf61ffe56c5d09d05`: UI automation Code41 blocked, no iPhone install/touch proof. Account28 journal has 32 drafts +3 failed share actions; iMac preserved all35. #322 RoraShare integration waits for the share unit and C5 contracts. No independent client review or owner acceptance claimed.

## Behaviour reference

The [2016 Instagram announcement coverage](https://www.iphoneincanada.ca/2016/08/31/instagram-ios-zoom/) describes image/video pinch and return on release. This is historical reference, not a current Instagram device observation. The owner's brief supplies the dimming, midpoint-following and no-tap-through acceptance criteria.

VERSE-LANE FILES TOUCHED: rora-frontend/src/main/sections/VersesSection.jsx (B5-12.1, refresh only); rora-frontend/src/main/utils/verseCatalog.js (B5-12.4, shelves only); rora-frontend/src/main/messages/MessagesSection.jsx and components/AttachmentPicker.jsx, MessageComposer.jsx, MessageView.jsx, LookIntoNativeConversation.jsx, useAttachmentDrag.js, lib/reorderAttachments.js (B5-11, previews/order/grid only); rora-frontend/src/pages/VerseCreatorFlow.jsx (B5-13, close gesture/button only); rora-frontend/src/pages/VerseGenerateFlow.jsx (B5-13, actual Main creator gesture/button only). No blocks/features, commands, designStudio, verseArch or iOS edits.
VERSE-LANE CONTACT: none. Expected R3 installed APK verified afresh; no Verse-lane branches/worktrees used.

## Android-driven correction

Development source 091c4e8566c2df7cff68b662a697a3cca4c61878 installed in place at 00:40Z (APK 9725890bae6dbee84a45877c16c6b74d4ac93101f1982d0c9c67f8a2db040cba). Native UIAutomator with its supported simple output runner injected a real two-finger pinch. It exposed a feed scroll jump of exactly 505.6px (the image height): reading a live computed style after inserting the placeholder forced an intermediate double-height layout and browser scroll anchoring moved the feed. The correction snapshots style values before DOM writes and holds only the existing Main scroll container's anchor/position through the lift and return. It does not touch WKWebView's outer scroll view. The fixture now starts at nonzero scroll: 38 browser assertions pass. Corrected APK revalidation follows.

R3 runtime Firebase resources were restored into a missing gitignored local build input, using Google's documented resource mapping. All seven compiled values match the pulled R3 APK by hash. No production setting, project or package identity changed. Build and capture scripts disclose this restoration; no config values are published.

The first install preserved account30 and the complete journal (15/15 rows, zero actions). Aggregate cookie values changed on normal startup; XSRF-TOKEN's creation timestamp is the new launch and connect.sid's creation predates it. Signed-in account30 remained available without login. Do not claim all cookie bytes identical.
