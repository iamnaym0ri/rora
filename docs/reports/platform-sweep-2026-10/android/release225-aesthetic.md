# Release 2.2.5 Aesthetic navigation and refresh checkpoint

Execution android-mw1rnail-rrkhw, PLATFORM-SWEEP r3 / android-fix-continue. Base fa7226224afa79bfcc6d51c3f66894523f210c11 (#1974); source is the containing commit, named exactly in the relay handoff. This coherent chunk covers W25 and W27. W26 rooms/tracker is next.

Implemented on source: Aesthetic keeps browser Back within its exact Verse route boundary while allowing internal post/profile history and the existing explicit topbar Exit. The boundary listener is installed before BrowserRouter; an early implementation failed a real-browser ordering test and was corrected. The phone root absorbs hardware Back through the existing dismissal stack, while an unregistered visible modal still gets Escape first. Keyboard, page layers and explicit Exit retain their existing owners. Other Verse families and Main chrome are unchanged.

Post Focus now uses the shared edge-swipe handler and the existing CLOSE_POST_FOCUS return destination. The removed pointer handler forced Explore and ignored the saved return target; retaining it beside touch handling would have created conflicting closes. Combined pointer/touch fixtures prove one close. Gallery swipes, open sheets and immersive media keep their gesture ownership. Existing image gesture and deletion recovery tests pass.

Feed and profile reuse useProfilePullRefresh on their existing surfaces. A pull refreshes the existing GETs, retains drafts and loaded content on transient failure, displays errors in place and coalesces repeated pulls while busy. Horizontal, canceled and short pulls do not fetch. No new endpoint or scroll owner was added. Account/persona identity now participates in request ownership; an obsolete feed response cannot update a newly rendered scope. Confirmed refusal handling bug: 401/403/404 clears old rows/profile payload, whereas transient failures retain them. Server authorization remains authoritative.

More like this spans the phone viewport, retaining Aesthetic's existing palette, controls and two-column layout. The first width correction exposed content-box padding overflow; border-box fixes it. Final 360px enlarged text, 768px and 1440px geometry is exact. Screenshot related-phone.png shows the actual component with benign generated shapes; the fixture path and draft field are test chrome.

Verification (I/C, source/fixture only):

- 38/38 focused Node tests: new boundary/request tests plus existing native dismissal/history, image gestures and Aesthetic post deletion tests. Eight executable feed cases against exact base: four fail and four positive controls before; all eight pass now. Three new boundary cases are not claimed as baseline tests.
- 33 core Chromium checks plus 14 extra checks. Actual Feed, Profile, Post Focus and Shell components, plus the real history boundary installed with BrowserRouter. Exact-base component comparisons reproduce absent pull refresh/root Back handling, missing touch handler/full-width layout and the pointer handler's forced Explore destination. Mock HTTP and fixture intent callbacks; no production writes. Core: zero page errors/external requests. Extra: zero page errors.
- Current controls cover repeated/internal Back, explicit Exit, a modal over the root, sheet/carousel ownership, combined pointer/touch, reduced motion, failed/denied refresh, single flight, unmount, draft preservation and widths. No full signed-in VerseNav runtime, physical touch/IME/hardware Back, OS behavior or owner acceptance claim.
- Lint: zero errors, exactly three inherited verseNav warnings, compared by rule/message against the base. Staged whitespace check passes. Lockfile and three deploy guards unchanged; activationAllowed=false.
- check_go allowed the dev fixture server and final ordinary build. Build passes 17 isolation checks, then stops at the same W24 server-owned command-supply assertion (canShare missing). Freeze/legal/Vite not reached; no artifact or bypass. The existing share-capability-contract-request.json remains the exact follow-up; do not weaken the client gate or test matrix.

Findings: PS-UX-WEB-445 (Aesthetic boundary), 446 (swipe return), 447 (missing pull refresh), 448 (related width), PS-PRIV-WEB-449 (stale refresh authority/scope), all proposed fixed-unverified. PS-3.11 remains in_progress. No independent review or installation this turn.

Inputs: 10/10 exact fetched base artifacts verified. Server docs checkpoint5956e874 fetched; its walkthrough.17 contract is byte-identical to product1411632. #1973 diagnoses hosted jobs with no recorded steps; cause UNKNOWN, owner annotations/rerun input needed. Source facets carry; no server merge or CI workaround here. W26 consumes the existing contract next.

Bindings: same eight cumulative mismatches, 349/357 exact. This chunk changes bound verseNav.jsx and AestheticPhonePostFocus.jsx; all current required/unbound hashes are in legal-binding-request.json. BOUND FILES FINAL: no. No intermediate fold. Both W22 GET corrections exist upstream but final reviewed incorporation is pending.

Remaining: W26, C733, R222-A4 and unmounted interactions; reviewed server incorporation, W24 fixture correction, final binding fold and ordinary build, ONE client-source and final physical parity. W18 last. Main/phone/store/legal/release limits carried in context.md.

MAIN UI TOUCHED: none; the approved W25 Aesthetic-to-Main exit boundary is the only Main integration seam. SWEEP-SOCIAL ledger delta: zero actions and reversals. No phone, install, production, deploy, environment, user email, call or account action.

Skills used: Playwright CLI, C:/Users/Joshua/.codex/skills/playwright/SKILL.md. Device skill not needed. Own fixture browser/server closed at handoff; prior16 untracked paths preserved.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-aesthetic.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-aesthetic/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
