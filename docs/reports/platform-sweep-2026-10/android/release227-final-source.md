# Round 2.2.7 final shared-client source

Task `android-incorporate-server`, execution `android-mw7p565n-0ygoi`, causation `c64dd2dc-d50d-459a-b622-4da0ca3446a0` (#2257). The merge candidate c90577fe0bd47ede4c75a3dfc5d01c1cffe78b15 incorporated server `4204a891255fbe369eaf43c52a6c46fc210389a1` once over Android `65ac79cd2fbc7b4ae96d4a0f2797438ec6f1362f`. The corrected four-binding fold is the only incoming executable/configuration change; the other three files are server evidence/context. Both supplied artifact hashes match. All four incoming files remain byte-identical to that server source.

All 357 legal source bindings match; `activationAllowed=false`. The incorporation changed no frontend/native bytes. Its hosted canary build then found 496; this final candidate adds the one-line frontend lookup correction below. Android, iOS, workflows, guards, dependencies, APIs, migrations and bound frontend files remain unchanged. BOUND FILES FINAL: yes. The earlier Command Panel freeze correction remains intact and now passes the ordinary build. No further binding request is open.

## Hosted failure corrected: PS-SEC-WEB-496

Candidate `c90577fe0bd47ede4c75a3dfc5d01c1cffe78b15` passed nine required hosted jobs but failed Frontend Lint And Build at the private-data bundle guard ([run 42472777769](https://github.com/iamnaym0ri/rora/actions/runs/42472777769)). It was never handed off as client-source. The failed receipt is `final-ci-c905-red.json`.

The new `versePostingJobs.js` diagnostic used `import.meta.env?.VITE_BUILD_SHA`. With that key absent, Vite retained the entire environment object. The unchanged CI canaries exposed the provider hostname, URL and public-key fixture in the generated bundle. This was reproduced locally before editing: three forbidden findings. No real secret or deployed leak is claimed.

The sole product correction uses `import.meta.env.VITE_BUILD_SHA`, allowing static replacement; the existing `unknown` fallback and diagnostic payload remain. The same ordinary web build with the same four CI fixture variables now passes: 96 text assets, zero forbidden findings. The guard and workflow remain untouched. Seven focused posting/diagnostic Node cases pass and the changed file has zero lint errors/warnings. The full mobile and Android builds were regenerated after this correction; prior native JVM results are up-to-date in Gradle. The 357 bindings still match and require no new fold. This actual before/after production-bundle check is the regression proof, not a source-pattern assertion.

Evidence: `final-ci-web-red.txt`, `final-ci-web-green.txt`, `final-496-node.txt`, `final-496-mobile-build.txt`, `final-496-android-build.txt`, `final-496-apk-verification.json`, `final-496-preview-preservation.json`. Earlier final build receipts remain historical proof of c90577fe, superseded by these corrected artifacts.

## Cumulative review scope

The cumulative round 2.2.7 client delta follows installed release `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`, with client starting checkpoint `57a2d0fceeb30beaff9011613ef6f876e0921ff5`. Prior report checkpoints provide exact-diff evidence; reviewers should carry accepted passes and inspect the changed surfaces.

- **485:** ordinary Android cold launch resolves to Main Feed; recovered historical tap intents cannot automatically navigate a fresh document.
- **118, 486, 764/765:** preserve video intent, request the OS capture permissions and real SDK camera/microphone path, keep unity input on the raw track, resume any requested input processor before replacement, and preserve an owned bounded permission prompt. True background, departure and account changes still cancel; late capture is released. Historical causes and physical results remain unverified.
- **488:** default remote output is unity; Android hardware volume keys use the communication stream while the call owns it, restoring the prior stream afterward. Existing headset/Bluetooth authority remains. No forced system volume.
- **489:** incoming-call wording and animated dots fit without a static ellipsis; a long name may shorten.
- **490:** explicit in-app Answer opens the full call UI over the original route, resolves canonical authorized call state/video, and joins only on consent. No DM hop. Hang-up restores the origin; the server keeps the history/end card. Push/lock-screen Answer is excluded as PS-FEAT-CALL-PUSH.
- **491:** Android records prior OS capture requests, silently grants trusted WebView resources only when OS permission is held, and directs denied/revoked access to existing Settings guidance. No Rora permission pre-prompt.
- **117, 119/492, 120/493:** actual staged Aesthetic payload/create proof; navigation-safe Aesthetic/Showcase posting island; real upload progress, Posted on acknowledgement, generic dismissable failure and retained draft, exact-key/status-first recovery and canonical .3 consumer receipts, reload/refusal editing, metadata-only diagnostics, and guards against temporary post IDs reaching API actions.
- **487/494:** owner-only Verse Logs Post problems consumes the .3 cursor contract and generic outcomes, with pagination, unavailable/denied states and departure guards; its approved helper is now in the frozen baseline.

The coordinator's **492 scope cap** is preserved: the island ends at acknowledged Posted or error. Later removal/deletion uses existing post surfaces; author-cache expiry retains prior behavior. No post-acknowledgement reconciliation, backup retention or Restore control was reintroduced. **495** records that deferred scope and is not a blocker under the coordinator's decision.

The iMac's reviewed native 766 source `ba8ca5cab5db41c1da5a667a869930090ed8da57` remains a separate assembly input. No iOS source was edited or implicitly certified by the Android build.

## Verification and provenance

Evidence is source, isolated browser fixture or local build; none is a physical/live/owner-accepted result.

| Check | Result and provenance |
| --- | --- |
| All 261 tracked frontend Node test files | 2,799 pass, four existing platform skips, zero failures; carried from 65ac79cd for unchanged paths; the sole 496 environment lookup delta additionally passes seven focused cases and actual bundle regression (`scope-cap-node.json`) |
| Full frontend ESLint | 1,961 files, zero errors, 137 inherited warnings; unchanged-path carry (`scope-cap-lint.json`), plus changed lookup file zero errors/warnings |
| Aesthetic/Showcase consumer, posting, refusal and reload browser coverage | 27/27 scenarios pass at unchanged 65ac79cd bytes; zero external requests/page errors |
| Actual call controller/device/hook browser fixtures | 30/30 checks pass on the combined tree; mocked native permissions/provider/HTTP, real capture and RTC prohibited |
| Actual owner Verse Logs browser fixture | 5/5 scenarios pass on the combined tree; zero external requests/page errors |
| Incoming island geometry | 12/12 checks at unchanged source; widths 280–1280 and root font sizes 16/32; not physical accessibility evidence |
| Actual Aesthetic composer FormData → real stage/create | Prior 1/1 proof carries unchanged payload/handlers; generated color image, in-memory tables, mocked providers |
| Real stage/status/create117 and published consumer fixtures | Prior 15/15 carry unchanged handlers/contract |
| Release CI evaluator tests | 11/11 pass; missing/skipped/wrong-head/newer-red checks remain failures |
| Ordinary `npm run build:mobile` | Pass; isolation, 18/18 operations, 9,813/9,813 freeze, legal integrity and private-data bundle guard all pass; 69 text assets, zero forbidden findings |
| Android `assembleDebug testDebugUnitTest` | Pass; 298 tasks, nine JVM tests with zero failures/errors |
| APK inspection | All 154 embedded web assets match fresh dist-mobile; no missing/changed/forbidden assets or inspection issues; 16KB alignment checks pass |

Development APK: `rora-frontend/android/app/build/outputs/apk/debug/app-debug.apk`, 25,116,760 bytes, SHA-256 **749d3362244472fed0f6b2ebaa0f43d09a7779922721d1486e1e62b708d89af8**. It uses the existing approved profile (`com.rorasocial.app`, version 1.0.0/build2, Android site `https://app.rorasocial.com`, approved API/link origins). It was **not installed** and is not an owner-granted combined release artifact or Play AAB.

Four pre-existing ignored call-preview asset files were temporarily moved within the verified workspace for the debug build, then restored byte-for-byte in a finally block. They are absent from the APK. The receipt records every hash. No legitimate draft, device state or inherited untracked file was changed. The owned fixture Vite process PID29748 was stopped.

The previous full Chromium sweep is **not all green**. Its accepted reconciliation from round 2.2.6 carries only for unchanged surfaces: 3,261 records, 3,245 attempted, 2,348 passed, 592 failed, 305 timed out and 16 serial skips. The 897 red cases were reconciled as seven load recoveries, two paired fixture repairs, 275 individually reproduced baseline failures and 613 classified through failing baseline spec representatives. The last group is sampled-spec inference, not individual proof. No historical full sweep was restarted for a four-hash-only incorporation. PS-FUNC-WEB-482 (fixture/assertion debt) and PS-UX-WEB-483 (Main light contrast) remain explicitly open; no new owner acceptance is claimed. See `release226-final-verification.md` and `release226-final-incorporation.md` for that disposition and evidence.

## Exact-head hosted gate and release limits

This candidate is pushed **without `[skip ci]`**, on `android/platform-sweep-226` and the existing `android/platform-sweep-226-r` CI ref so the unchanged heavy-suite branch trigger runs. Publication as client-source is conditional on `infra/release/ciGate.mjs` returning `ok=true` for this exact commit: all ten required jobs in Rora Baseline Checks, Secret Scan and Rora Backend Suites. The server-only CI disposition does not apply. No workflow or guard was changed.

The read-only reader `evidence/release227-client/final-ci-reader.mjs` saves the post-push result as `final-ci-exact-head.json`. That local receipt is generated after this commit and is not claimed as a blob in the tested commit. The handoff records the exact verdict and hosted run URLs; any unfinished/red job prevents client-source. Do not infer a green verdict from this pre-push report alone.

492 remains fixed-unverified for the capped behavior; 494 has source/build verification and awaits the exact-head hosted verdict in the handoff. Other implemented round 2.2.7 findings retain source/fixture status until independent review and owner observations. PS-3.11/25/26 remain in progress, and PS-4.03 is unchanged. Server migrations46/47, production runtime receipts, installation and owner acceptance belong to the owner-granted release chain. S10's historical iPhone timeout cause remains UNKNOWN. PhotoDNA and NCMEC remain OFF; no activation prerequisite is changed.

MAIN UI TOUCHED: none in this incorporation and build-only lookup correction. Cumulative approved 2.2.7 surfaces are call media/audio/permissions, incoming call wording and direct Answer, and the posting island/local-post identity integrations listed above. No unrelated Main design change. SWEEP-SOCIAL ledger delta: zero. Skills used: Playwright for isolated browser validation; gh-fix-ci for hosted failure diagnosis and the already-authorized correction (GitHub plugin logs; gh unavailable). No phone access, install/test, real call/capture, social action, production write, deployment, production environment change, migration apply or user email.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-final-source.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/final-verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/final-ci-exact-head.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
