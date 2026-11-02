# Release 2.2.3 client corrections — 2 November 2026

Task android-fix-release, execution android-mvyw2o5b-j1lmg. Input server #1766, efcba5a4-016c-4450-b53e-c85c5b82e3b8, release a69e98682a25c5ad6f5e21218ba994c8e9228e5b. Product delta from reviewed 65c5bb7a531aeea579dd32947528dc7ada789c1c; documentation parent eaa5665274fac246af9927edb3c608dddfe68f11. The exact four supplied input artifacts were fetched and hash-verified; receipts are in evidence/release223-client/inputs.json.

**Result: client implementation and fixtures complete; contract-request for the server-owned freeze/binding fold. Not a buildable client-source yet.** The last remote check still had server/platform-sweep-22 at 85990d77 and server/platform-sweep at 3223510a6. No 2.2.3 source or held-post read cross-check was available to incorporate. No production or device action occurred.

## Changes and proposed states

| Finding | Client change | Evidence and remaining proof |
|---|---|---|
| R222-A1/A2, #286, 065/066, PS-SAFE-API-912 | A successful Aesthetic phone Create receipt adds its exact post ID and local file bytes to an in-memory author cache. Feed and own profile merge this before ranked/profile reads catch up. Cache scope is account + Verse + persona; another profile cannot consume it. Composer and cache own different blob URLs, so composer unmount cannot revoke the displayed image. Server removal projection wins; confirmed deletion, session reset, bounded eviction and expiry revoke cached URLs. Profile images/videos use PostImage/PostVideo, including quiet author-held handling. Relative media uses the configured API base, eliminating the localhost fallback. | Source/fixture fixed-unverified. Actual composer → Feed → profile viewer with an empty mocked ranked feed passes. Another persona sees no cached private post. Server held-post reads, actual API byte authority and later live moderation remain server/phone proof; this does not claim audience authority from the cache. |
| PS-UX-IOS-733 | The native room detail uses the runtime's existing --mobile-visible-top and --mobile-keyboard-inset variables. It adds no keyboard listener or second inset system. | Source/browser fixture fixed-unverified. Closed, Android overlay and iOS panned geometry pass. Bottom-zero negative control is covered by the keyboard. Physical Android/iOS verification is pending the 2.2.3 install. |
| PS-FUNC-IOS-731 | POST_CREATED delete reads a direct /feed/item?postId route as well as saved focus state, prunes deleted previews and replaces only the matching focus route. | Runtime callback fixture fixed-unverified. Direct matching route closes, another direct focus stays, failed delete leaves state intact. The same regression test fails exactly once on 65c5bb7a. |
| R222-A3 | A confirmed Reader publication retires its Command Panel return origin before closing the editor and selecting the work. Cancel and ordinary Back still return through the existing panel flow. | Source/runtime fixtures fixed-unverified, including consumed-stage recovery and publication awaiting an attached file. No live Reader removal action; server 070 remains separate. |
| R222-A4 | Confirmed room deletion removes only that UUID's original retry seed under its current account/persona/target. Failed removal and account/conversation changes retain it. Empty-message retirement is opt-in for native composers and Look Into: only known empty fields qualify; text, reply, files, refusal and unknown recovery fields are retained. | Source/fixtures fixed-unverified. No phone storage was edited. The previous A16 retry seed and empty rows remain in the installed 2.2.2 journal until a future authorized flow exercises cleanup. |
| #1754 P3 recovery | Mount-time copy reflects the status read: published, stored, expired or unknown. A confirmed recovery clears only a matching saved draft snapshot; a changed draft or legacy record with no snapshot is kept. All four Verse post composers offer explicit “Use draft for a new post” confirmation. It warns that the earlier post may still appear, rechecks status, preserves the uncertain original in the durable journal and retires only its current fence. A subsequent explicit Publish allocates new stages; choosing the exit sends nothing. Check again remains available. | Source/fixtures fixed-unverified. Tests prove status-only recovery, no automatic Create/upload, different operation after the explicit exit, late publication, stale ID/account rejection and changed-draft preservation. The uncertain original is not claimed cancelled. |
| #1754 dead notice | VersePostNotice returns nothing unless the server projects removal. Its unused review branch and the obsolete composer review-step comment are removed. | Source; held posts remain normal author posts. |

The author cache contains at most eight receipts and expires entries after ten minutes when read. It is document-local, never serialized to storage or navigation state, and purged on session reset. This is temporary display continuity for an accepted Create, not offline publication or a replacement for server reads. All network request/response contracts remain unchanged.

MAIN UI TOUCHED: approved Look Into empty-draft cleanup only; no Main layout or copy change. The remaining changes are the approved Verse fixes. No iOS native, backend, contract, migration or legal binding file was edited.

## Verification

- 133/133 focused Node tests: staged uploads/recovery, Reader file publication, post deletion, room operations/removal, durable storage and the new client cases. Tests execute actual callbacks and real journal/staging modules with synthetic accounts/files.
- Browser fixture: 14/14 checks, zero external requests, zero runtime errors. A generated two-colour shape is visible in the actual author Feed/profile; other persona negative control passes. Room geometry at 390 × 844: composer bottom 844 with keyboard closed, 514 for Android inset 330, 558 for iOS top 44/inset 286. These are browser geometry proofs, not physical WebView certification.
- Regression suites: pipelineReconstructionPhase4 63/63; CP05 recovery 23/23; Command Panel Phase 6 39/39.
- Baseline negative control: 65c5bb7a passes six deletion cases and fails the new direct-route case as expected. Browser bottom-zero control reproduces keyboard coverage.
- ESLint over all src and the new JSX fixture: 1,432 files, zero errors, 86 existing warnings. A broad npm lint traversed inherited generated Android/output artifacts and reported errors there; the source-only result is recorded separately, with no ignore/config changes committed.
- check_go(android-build) returned GO. Node 22.23.4/npm 10.9.9 exact-lock npm ci installed 287 packages; both lockfiles unchanged. Ordinary npm run build passed isolation and operations 18/18, then stopped at freeze 9812/9813. The only mismatch is approved POST_CREATED bodyHash db683bd781e7c9ad → 14969fcfa376221a. No guard was bypassed; Vite/release bundling was not completed.
- Legal binding comparison against Git blobs identifies exactly four changed existing bindings. A raw working-tree check also sees three inherited CRLF differences in axios.jsx, UpcomingPolicy.jsx and nativeAttachmentActions.js; their Git blobs match the existing bindings and must not be rebound to checkout bytes. The cumulative request uses staged Git bytes, not working-tree line endings.

No exact-head green CI or independent review is claimed. Those gates follow the server fold and ordinary build. Installed a69e9868 and its APK receipt remain unchanged.

## One cumulative server request

BOUND FILES FINAL: yes. Apply legal-binding-request.json once to the 2.2.3 server source:

1. Refresh the four changed existing hashes: verseNav.jsx, AestheticPhonePostFocus.jsx, composerStages.js, useComposerStages.js. The cumulative request also carries unchanged earlier hashes; do not replace them with raw CRLF bytes.
2. Bind the four new client modules listed under newFiles as appropriate to the existing legal inventory: ComposerRecoveryExit.jsx, emptyMessageDraft.js, authoredPosts.js, useAuthoredPosts.js. Keep activationAllowed=false.
3. Correct exactly the approved POST_CREATED bodyHash in the server-owned frozen baseline. No other baseline change is requested.
4. Include the planned R222-A1 author-held read cross-check with the 2.2.3 source: own private/held post readable on author detail/profile/feed, its owner media readable, nonauthor excluded. The browser proof mocks this boundary and does not substitute for that server test.

Android then incorporates that source once, checks exact source bindings, performs the ordinary guarded build and exact-head CI, and publishes ONE cumulative client-source from 65c5bb7a. Server contract review and iMac parity then assess that source; physical 733/room-image/post proof occurs only at the granted combined release install. Server-owned 732, 070 and 069 are not fixed or verified by this client work.

## Preservation and controls

No phone lock, install, social action, production read/write, user email, deployment, environment change or store action. Account30 and installed R2.2.2 untouched. Existing twelve untracked entries preserved. Only the task-owned local Vite server and Playwright r223 browser were started and closed. All three Vercel deployment guards remain false. No main/prod-pin push. No new social ledger entries.

Skill used: [Playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md) for the isolated browser proof. No subagents.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release223-client.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release223-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
