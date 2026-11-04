# Release2.2.5 W22 post and chat image viewers

PLATFORM-SWEEP r3 / android-fix-continue / android-mw1osgz9-ldsh8. Base `69e83457108f94343098dfa28845efbe0cc2a297` (#1958 delivered), source is containing commit. Latest server fixture `f834e60ff9686ba7cafd2e47c236b38155425d4b` (#1956) fetched: walkthrough-2026-11-04.15 only changes calls versus .14, reserved for W18 last. W22 unchanged.10 supplied input hashes verified. Inbox read once through1959. No merge.

## Implemented

Aesthetic phone and tablet post viewers retain their mixed-media carousel, video controls, selected index and arrow/dot navigation. The overlays are native modal dialogs with a dark inert background,100vw images at natural aspect centred in the viewport,48px Close/arrow/dot targets and enlarged-text layout. Right swipe exits an unzoomed image; left swipe advances where another item exists. Existing pinch/double-tap zoom and bounded pan are reused; zoomed pan and multi-pointer gestures never dismiss or advance. Videos retain their prior rendering and controls. The shared hook's optional next callback leaves single-image viewers unchanged.

Save operates on the selected canonical image URL and current Verse policy. Unknown Verse IDs fail closed. Restricted copy, current-policy recheck, one flight, lifetime/account fencing and provider-GIF exclusion reuse the prior shared action. Closing while a policy read is pending never exports. Native transfer first closes the top-layer dialog and unmounts the modal owner. This handoff does not certify actual OS export or video playback.

Native/legacy chatBlock image anchors now mount ChatImageAttachment and the shared in-app viewer; files keep their existing handler. Display/save retain the existing authorized URL without hostname rewrites. Row/URL/Verse identity, account epoch and unmount prevent retained stale viewers; existing removed/failed branches unmount the component and preserve the send/retry flow. No draft or attachment staging code changed.

PS-UX-WEB-441: the tablet carousel's keyboard focus could not open its image viewer with Enter/Space. The actual base reproduces Enter doing nothing. The carousel now has an explicit focus/activation target (also for one image); close restores that target. Pointer/double-tap handlers and video controls remain. Proposed fixed-unverified.

## Evidence

I/C:66/66 focused Node tests, including9 executable gesture cases. Exact-base9:1 fails (optional left advance),8 positive controls pass. Actual exact-base phone/tablet components have0 modal dialogs and0 Save actions, while their video-control branches render; current both pass. Baseline CSS remains current, so no baseline geometry claim. Exact-base tablet Enter does not open; current opens.

I/C:25 Chromium scenarios with actual phone/tablet PostFocus and mounted ChatImageAttachment, plus3 focus/isolation/return checks and the keyboard comparison. Mocked HTTP and exporter;0 page errors/external requests/live writes.100vw/natural aspect/viewport centre, normal and360px enlarged text/reduced motion,48px controls, mixed media/canonical Save, restriction/race/late close, account/Verse/URL/unmount, right exit and left advance pass. Synthetic pointer events and DOM keyboard checks do not certify physical gestures. ChatBlock parent-route integration is source inspection only. No real send, report, download or video file used; benign shapes only.

During development, duplicate inert ownership left phone content inert after close; close/reopen caught it and one owner now manages it. Screenshot review caught off-centre media, inherited active-dot styling and enlarged button padding; corrected before final assertions/screenshots. These were development regressions, not invented baseline findings.

I:lint0 errors,1 exact inherited warning in grunge/postFocusBlock (toggleLike dependency),0 new warnings. Staged diffcheck clean. Guarded ordinary build:CP isolation17/17,operations18/18,freeze9812/9813; only the same2 GET inventory additions requested in content-policy-freeze-request.json. No guard bypass; final Legal/Vite not reached and no artifact.349/357 legal hashes independently exact, same8 cumulative mismatches; AestheticPhonePostFocus is this turn's only changed bound file. Cumulative request current,BOUND FILES FINAL:no,activationAllowed=false. Lockfile, deployment guards and count/GIF gates unchanged.

## Remaining and preservation

PS438 remains open/partial. NEXT final W22 Main Feed/Profile and remaining legacy non-tablet consumers, then W24 share,W25/26/27,C733,R222-A4,unmounted interactions; reviewed server incorporation, exact freeze/final bindings, ordinary build and client-source. W18 calls last. Independent review, phone parity, OS Save, full signed-in app and owner acceptance remain unverified.

MAIN UI TOUCHED:none; changes are Verse post/chat viewers and an optional shared image gesture callback. SWEEP-SOCIAL ledger delta:0. No phone, install, merge, production, deploy, environment or user email.16pre-existing untracked paths preserved. Own sweep225-post-images browser/Vite5221 closed before handoff. Skills-used: Playwright CLI for isolated browser verification.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-post-images.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-post-images/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
