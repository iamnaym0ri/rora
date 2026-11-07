# Round 2.2.6 — reviewed server incorporation and call reads

This is **client-work**, not final client-source. The reviewed server correction is incorporated, unnecessary call polling is corrected, and local unit, lint, mobile build and APK assembly checks pass. The full visual execution gate and exact final hosted CI remain open. No phone access or install occurred.

Execution android-mw6g4b2n-io4ai / android-incorporate-server. Parent client 7cffda6c75c3792acab3eeb616260405a31e0e91 (#2150); fetched server b6efd66366ff46a530fce2b16cbb3d2073958bab (#2169), independently passed by iMac #2171. One clean merge, preserving owner UI base4f7304b8. The containing commit is the exact progress source. Backend, portal and shared files remain byte-identical to the reviewed server source. No migration was authored or applied by Android. iOS native2578550de remains an assembly input, not merged here.

## Changes and S10 conclusion

PS-FUNC-WEB-481, P2, proposed fixed-unverified. `MessagesSection.jsx` now clears its idle call selection when the route unmounts or the phone closes the conversation. The provider retains an admitted or in-flight session. `useCallController.js` replaces the idle 15-second interval with a serial 30-second read, cancels on retirement and pauses idle lookup while an admission/session has its own authority. Active sessions keep `/calls/state` polling. `useCallHistory.js` refreshes settled history every60 seconds per loaded page and active history every15 seconds per page; local call revisions and foreground return trigger immediate reads. Both readers abort hidden/retired requests, reject late responses and handle native activity even when document visibility remains visible. Incoming-ring polling and call authorization are unchanged.

The server's read-only S10 evidence records zero matching iPhone Feed requests at the API, and fast successful friends replies despite client timeouts. Earlier source tracing found no application request queue or a reproducible Feed/Forward gate deadlock; real callback timeout fixtures remain green. This turn confirms unnecessary polling and fixes it, but **does not establish that polling caused the historical iPhone timeout**, nor that an absent API log means a request never left the device. The owner's installed-release check remains necessary.

PS-FUNC-WEB-480 remains fixed-unverified; the reviewed server also incorporates PS-FUNC-API-115's typed400 mapping. Incoming calls/video, verseName, deletion visibility and legal r10 consumption from the preceding incorporation carry. No new client contract or binding change is needed: all357 bindings match and activationAllowed=false. The cumulative request records the resolved fold; no new contract-request is owed.

## Test corrections

PS-FUNC-WEB-482, P3, proposed fixed-unverified. The broad Node run exposed11 stale fixture/assertion failures in8 files. These were corrected against current source, without skipping or deleting assertions:

| File | Correction and retained boundary |
| --- | --- |
| composerBundleIsolation.contract.mjs | Recognize the guarded direct Open callback; retain authorized local preview and transport isolation checks. |
| commandRegistry.contract.mjs | Supply the server canCreateRooms capability to the owner fixture; ownership alone does not grant it. Member/undeclared governance negatives remain. |
| profilePostCounts.test.mjs | Inject the real postImageVerseId dependency into the extracted normalization callback; canonical count IDs remain asserted. |
| fullscreenBack.test.mjs | Inject the missing backWouldLeaveVerse dependency; fullscreen, modal and history priority assertions remain. |
| postImageGestures.test.mjs | Supply rendered image geometry for focal-point zoom; zoomed pans still cannot dismiss/advance. |
| c6MessagesPolish.test.mjs | Follow shared unread refresh,48px ChatJump and ImageViewer's ProtectedImage implementation; protected rendering is still required. |
| conversationReturn.test.mjs | Assert the current arrival-aware bottom-follow predicate rather than the retired newest-row shortcut. |
| sendCopies.test.mjs | Assert filtered messages feed the merged call timeline; raw send copies remain excluded. |

Nine visual specs also treated file URL pathname as a filesystem path, preventing Windows collection with C:/C:/ paths. They now use fileURLToPath; affected report-writing specs write to test-results instead of historical report directories. All3261 visual tests in190 files now collect. **They have not been executed as a full suite in this checkpoint.** The next turn must run the full authorized browser gate with fixture network isolation and preserve historical outputs, then resolve any failures before final client-source.

The admission browser fixture now includes the web Toaster, checks the owner's transient notice instead of the retired persistent banner, and clears only its isolated synthetic recovery journal before each scenario. The call fixture has a separate Vite dependency cache to avoid stale optimization hashes between local fixture configurations. No product toast behavior changed.

## Evidence

All evidence here is SOURCE/FIXTURE/LOCAL BUILD, not installed or live:

- Full307 tracked Node files:2766 tests,2762 pass,0 fail,4 pre-existing platform-specific skips. Eight new polling tests pass separately. Final changed-call/incorporation suite105/105 includes those8 and overlaps the full run; do not add105 to the total. Repaired fixture subset87/87. Exact7cff polling negative:6 expected failures and2 positive controls.
- Chromium:14 polling checks and24 admission checks, real MessagesSection/provider/history with mocked HTTP, SDK and clock. Zero page errors/external requests in the final receipts; no real capture/RTC. Test-harness setup failures (stale optimization cache, reused recovery state, repeated visibility-property installation) were corrected; no failed attempt is counted as a pass.
- Tracked JavaScript lint1918 files:0 errors,137 warnings. Final4-file delta lint:0 errors,1 existing exhaustive-deps warning. An initial `eslint .` also scanned ignored old .cache/output artifacts and failed; those are preserved, separately summarized, and absent from clean CI. No lint rule or workflow was changed.
- Guarded release-profile build:mobile passes Command Panel isolation17/17, operations18/18, freeze9813/9813, legal357 and private-plane bundle assertions. Existing font/chunk-size and child-process deprecation diagnostics remain recorded.
- Guarded Android copy, assembleDebug and testDebugUnitTest pass:298 tasks and8 JVM tests. APK SHA256 **8403e03e64d0c914676455f5b402957526eb984ed27cd47b7c09ab40de32e309**,25,117,029 bytes. All152 web files in the APK match dist-mobile byte-for-byte. Development signing; no install or store upload. This is not the release-signed Play AAB.

Receipts: `evidence/release226-candidate/verification.json`, polling/admission browser JSON, Node logs/file list, lint summaries, build-mobile.txt, cap-copy.txt and gradle.txt. Full visual collection is recorded separately from execution. Intermediate commit uses [skip ci]; no final hosted CI claim.

## Handoff and preservation

PS-3.11 and PS-3.25 remain in_progress. A01–A06 source work and earlier A03/A04 findings carry. Next: complete A07 full browser execution and any resulting fixes, then publish ONE combined client-source without [skip ci] after every required hosted job is green. No server-only CI exception applies to Android. No bug is deferred as accepted risk; testing work remains active.

MAIN UI TOUCHED: approved S10 call-read lifecycle/selection cleanup only; no visual, copy, layout or control change. SWEEP-SOCIAL delta0, no cleanup owed. Inherited24 dirty/untracked entries preserved. Protected media and uncertain iPhone post attempts remain untouched. No production action, environment change, user email, migration application or third-party program activation. PhotoDNA and automated NCMEC remain OFF; Cloudflare console fact and legal activation remain owner/release conditions. Skills: Playwright (C:/Users/Joshua/.codex/skills/playwright/SKILL.md), local fixture automation only. No subagents.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-candidate-progress.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-candidate/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
