# Release 2.2.5 W22 Main and legacy image viewers

PLATFORM-SWEEP r3 / android-fix-continue / android-mw1pgsk0-b641a, retry a2. Base `0bdad3c48746430ac9831d3b43605012b47fc335` (#1962). Source is containing commit. Retry verified exact local/HTTPS remote base and board with no preceding handoff from this execution; recovered attempt1 changes without resetting them. Eleven supplied input hashes verified. Latest server `1411632c32059fc8865cc54895d19303249fed7a` (#1964) fetched as fixture, walkthrough-2026-11-04.17; W22 unchanged. No server merge.

## Implemented

The remaining W22 image consumers use a shared protected, full-viewport gallery: Main Joined Feed tiles, post preview, saved-content focus, Profile at all breakpoints, expanded recipe cards, generic packet media and legacy non-tablet posts. Full-screen images are 100vw at their natural aspect and centred. The background is inert; Close, previous and next targets are at least48px. Existing zoom/pinch/pan and right-swipe exit are reused; left swipe advances mixed media. Video controls remain available and never expose the image Save action. Existing parent carousel selection, discussion/editor state, double-tap Like and draft state are preserved.

Save uses the selected original URL, current server-projected Verse identity and existing policy reader/exporter. Main placement does not change Verse ownership. Missing or malformed Verse identity fails closed, while positively identified ordinary Main posts retain their permitted behavior. Policy is rechecked on Save; closing or retiring the account while a read is pending cannot export. Native export closes the modal before the OS handoff. Existing protected media and invisible admission behavior remain; no authorization, route or upload change.

PS-FUNC-WEB-442: Profile's old viewer fell back to the first unrelated post if its selected key disappeared, and did not bind its selection to profile/account or a removal. It now requires the exact selected post and current profile/account, and declines unavailable content. Exact-base executable callbacks reproduce the failure.

PS-UX-WEB-443: a preview mounted before the Main shell could initially portal to body, then move into the shell on a presentation rerender while its focus owner still held that root inert. The exact-base actual PostOpenView fixture reproduces this. PostOpenView and the related SavedContentFocusOverlay now retain their initial portal host for their lifetime. Parent and nested image close/focus checks pass.

A screenshot found a development-only gallery counter/Save overlap at360px with32px root text. The counter now sits at top-left, clear of Save and Close; before/after geometry is recorded. This was introduced during this chunk and is not a baseline finding.

## Coverage and evidence

I/C:52/52 focused Node tests:10 new image identity/Profile tests plus33 policy and9 gesture cases. Of the new tests,7 execute exact-base Profile callbacks:5fail/2positive before, allpass now. Three helper tests exercise new code only. Actual baseline browser cases cover Feed, preview, saved, legacy and Profile: no modal image gallery or image Save in all5, plus the preview inert reproduction. Baseline browser uses current CSS, so no baseline geometry claim.

I/C:35 actual-consumer Chromium scenarios (33core+2expanded/generic renderer cases), plus3 final enlarged-text geometry checks and1 development negative control. Mocked HTTP and exporter, benign SVG shapes, synthetic fixture IDs only. Zero page errors, external requests or live writes. Modal geometry,48px Close, selected-image Save, mixed-media controls, right exit/left advance, double-tap Like, native Back-stack callback, policy restriction/race, pending-close fencing, account/post/Verse/removal/unmount retirement, focus/drafts,360/768/1440 widths and reduced motion pass. Synthetic pointer/DOM keyboard events and Back-stack callbacks do not certify real touch or hardware Back. Real video playback, actual OS Save, full signed-in parent routes and assistive technology remain unverified.

Source inventory: FeedSection/JoinedFeedPost and ProfileVerseLibrary preserve their content-opening paths and delegate images through the adapted tile/preview/saved viewers. Prior W22 shared chat, Aesthetic phone/tablet, Showcase/Hub and resource changes carry. OverviewSection's old MediaCarousel exists only under the uncalled _renderCockpitSurface helper; it was not changed. Identity avatars/heroes and composer previews are outside post-image replacement. PS438 is proposed fixed-unverified for source coverage, with independent/physical verification still open.

I:focused lint0errors/3exact inherited warnings,0new warnings. Staged diffcheck clean. Final ordinary build was allowed by check_go with retry state_verified: CP isolation17/17 and operations18/18pass, freeze9812/9813. The only difference remains the same2GET inventory additions. Server1411632 already includes their narrow correction; reviewed final incorporation remains. No guard bypass, final Legal/Vite not reached, no artifact. Independent binding audit349/357exact, same8cumulative mismatches; no bound bytes changed this turn. Cumulative unbound hashes updated. BOUND FILES FINAL:no; activationAllowed=false. Lockfile,3Vercel deployment guards and count/GIF release gates remain unchanged.

## Remaining and preservation

Next W24 sharing capability, W25/26/27 Aesthetic, C733, R222-A4 and unmounted interactions; then reviewed server incorporation, final bindings/build and ONE client-source. W18 call UI LAST. No independent review, phone installation or owner acceptance claimed.

Retry phone observation only: A16 on Samsung launcher, Rora1.0.0/code2,lastUpdate2026-11-02 19:17:45. Read-only durable journal eval timed out while Rora was backgrounded; current account/draft/action counts UNKNOWN. No launch/tap/flow/install or app-data mutation; final status still launcher with no forwarding or lock. Prior installed R2.2.4 receipt carries, not a new installed proof. No uncertain device mutation repeated.

MAIN UI TOUCHED: approved W22 Feed/Profile/post/saved image viewing and Save controls; confirmed Profile selection and preview portal fixes. No other Main redesign. SWEEP-SOCIAL ledger delta:0, no reversal owed. No merge, production, deploy, environment change or user email.16pre-existing untracked paths preserved. Task-owned browser and Vite5222 closed; shared services untouched. Skills-used: Playwright CLI; rora-android-phone for read-only retry preservation observations.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-main-images.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-main-images/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
