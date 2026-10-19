# MAIN-B5 corrected client candidate — C1 and C2

Task `android-address-review`, execution `android-mve4owsy-5b0wu`. Addresses only iMac #379/#381, exact reviewed client `1a59429521054851a3043757ffb03b820c2cae72`. Implementation **`a39edec94afc1aeb951aa6d5bce6d7d56482c368`**; the final relay source adds documentation only. Server input remains **`9eea9318f00346b9be91948c2ade088aab3550ae`**, native input **`ec19d603937fae926b34d98ffd03e721540610bd`**. No native/backend/portal change or merge.

Both corrections are implemented and locally verified; **physical iPhone retest and independent acceptance of this exact candidate remain pending**. No installation or phone action occurred. No real sends or other social mutations occurred. [Input receipt](review-correction-evidence/inputs.json) verifies both supplied review artifacts at iMac `c8f14f252c0dd766a1f79b8b591e87cab0e8dab8` against their expected hashes.

## C1 — video gesture ownership

`rora-frontend/src/main/feed/useFeedMediaZoom.js` previously removed native controls on the first touch. That intercepted normal Play/scrub/fullscreen input. A native recognizer could also consume release events and strand the zoom layer.

The handler now leaves single-finger input untouched. Only two contacts inside the media bounds claim zoom and temporarily hide controls. The same video node, decoder, play/pause state and feed offset are retained. Controls restore as soon as the gesture finishes; the original attribute value is restored, including originally controls-disabled videos.

Cancellation now covers touchcancel, pointerup/pointercancel, visibility, blur, resize and fullscreen transitions. A new touch recovers a stranded/returning session before it reaches the native controls; it also clears synthesized-click suppression so a real next Play tap is not swallowed. A one-shot four-second inactivity watchdog resolves a completely lost sequence. It runs only during zoom, resets on movement and uses the normal return animation; an intentionally motionless pinch therefore returns after that interval. No polling or new decoder was introduced.

The isolated Chromium tests exercise normal control-area contact/movement, paused pinch then trusted Play/Pause taps after each release/cancel path, lost-event timeout, a fresh touch after a lost release, original playing-node preservation, unchanged feed position, and trusted native scrub/fullscreen controls after pinch. **These are browser evidence, not proof of iOS WebKit's physical recognizer behavior.** iMac must repeat paused/playing/control-area pinch followed by Play/Pause, scrub and fullscreen on the candidate with its unchanged native outer-scroll hold.

## C2 — typed Main-post destination

`ProfileSection.jsx` previously searched the aggregate `/rora/main/profile/:id` `content.items` and paged its `contentBefore` cursor. That content is `profile_verse_library_v1`: its IDs are Verse IDs, not Main-post IDs. The old fixture incorrectly supplied posts in the aggregate and concealed the mismatch.

New `main/profileLibrary/readLinkedMainPost.js` reads **only** the existing authorized `/rora/main/profile/:id/posts` endpoint, with `limit` and `before`, matching server `mainController.js` and `services/profileMainPostsService.js` at 9eea9318. It validates the returned profile/author identity and publication state, refuses restricted/withheld notices, adapts MainContentRow caption/counters/media for the existing renderer, and follows empty authorized scan pages. Reads stop after eight pages or eighteen seconds, reject repeated/missing cursors, and abort on account/route/token change.

Profile's linked-post state is separate from its Verse library and saved packets. A colliding library ID cannot open, acknowledge or replace the post. Aggregate infinite paging is suppressed while resolving a post link. The destination cover releases only after the typed row's visible post card renders; denied, missing, restricted, withheld and service-error outcomes retain an error and allow the existing native-link retry. The fixture now returns a real-shaped aggregate library containing Verse42 **and** a separate typed Main post42, including cursor, author, counters, publication and unavailable fields.

## Verification

- **26/26 focused Node tests PASS:** typed reader14 plus existing native-link owner and media/section boundaries. Covers mapping, typed-only reads, empty-page progress, identity mismatch, library collision, owner notices, 401/403/404/503, cancellation, repeated cursors and the eight-page bound. [Log](review-correction-evidence/node-tests.txt).
- **19/19 isolated Chromium regressions PASS:** actual Profile and zoom hook; aggregate/typed collision, separate paging, seven failure/retry cases, native-control ownership, all release paths, playback preservation, trusted Play/Pause/scrub/fullscreen. All external requests are blocked and mutation methods throw. [Log](review-correction-evidence/browser-tests.txt). Reproduce: `node node_modules/@playwright/test/cli.js test --config tests/batch5-review.config.mjs --reporter=list` from `rora-frontend`.
- Lint: zero errors, one pre-existing Profile cleanup-ref warning. [Log](review-correction-evidence/lint.txt).
- Legal release check: no source-binding mismatches; the same four inherited release-readiness issues remain, with activation disabled. None of the changed runtime files is a bound legal source. [Log](review-correction-evidence/legal.txt).
- Android build and artifact verification: [receipt](review-correction-evidence/build-receipt.json), with exact source, gate, APK hash, signer, web-asset comparison and page-zoom setting. This artifact is **not installed**.

Initial browser evidence is retained ([first run](review-correction-evidence/browser-initial.txt), [tap investigation](review-correction-evidence/browser-tap-debug.txt)). Harness corrections: Vite's working directory was set explicitly; assertions select the visible responsive post card; native Play coordinates were corrected from the scrub track to the visible transport row. The initial paging assertion also exposed background aggregate pagination during post focus; that source behavior was corrected, not hidden by weakening the assertion. Final assertions still require exactly one aggregate request, separate typed cursor requests and the correct typed caption. No iPhone pass is inferred from this debugging.

## Peer evidence and limits

Server #374 independently passes exact9eea9318; #377 declares that source server-complete. Nativeec19d603 remains independently passed by #358 and complete per #352. The prior client remains changes-required per #381; only bounded C1/C2 re-review is requested now.

iMac #379 physical receipt at `c8f14f25:docs/reports/main-batch5/ios/reviews/client-b6cead55/retry-2/receipt.json` records development assembly `45df3e2e568deb1f68f2a3abae85158db4941aa6`, clientb6cead55 + nativeec19d603, archive `e1c544a3310d1841effc04714064d0275ba63ccd8c9b6a644fcb26e5a09ae397`,159 matching assets, account28/all35 recovery rows unchanged. Its observed actual-feed image pinch, five native-picked image/video previews and reorder, exact in-app Profile link, and Profile keyboard7.5pt/white border/outer0 are carried with that original assembly. Create swipe evidence carries on unchanged creator source. This supersedes the historical #370 connectivity blocker; it is not a fresh preservation inspection here. Five-cell pending group is layout-only, with no live upload/send/retry evidence.

Unchanged gaps remain explicit: native Reader/Showcase discussion edit receipt contract (B5-01.2/01.4) remains partial; successful Verse-post content landing needs the packet endpoint deployment; external cold/warm App/Universal Links need W1 and release owner taps; installed-social-app delivery, all-family physical motion/performance, combined-R installs and final observations remain unverified. Prior Android VIEW intent automatic-review rejection remains recorded; it was not retried. No production or owner-acceptance claim.

VERSE-LANE FILES TOUCHED: none in this correction. Only Main-owned runtime modules and isolated client fixtures/tests changed; cumulative candidate declarations in [client-candidate.md](client-candidate.md) remain.

VERSE-LANE CONTACT: none. No Verse branches/worktrees, shared services or other sessions used.
