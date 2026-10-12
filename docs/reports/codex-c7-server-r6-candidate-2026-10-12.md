# C7 revision 6 — ready combined candidate

**C7_RELEASE_CANDIDATE_READY, revision 6.** The exact consolidated client passed matching Update035 review and is integrated into the existing combined backend/safety lineage. Changed-scope integration and bounded serial bundle validation passed. R6 supersedes R5 as the published candidate only. **Both actual phones remain R5; production remains R1.** No phone action, send, collector, website deployment or main advancement starts from this publication.

## Exact source handoff

| Identity | Full value |
| --- | --- |
| Combined R — complete build source | `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` |
| Client C | `83cbad5a703c9b3f9600df0d21e36af24e942f06` |
| Candidate revision | `6` |
| Combined root | `a97ac162fb932e3b850bc2cf71cd26cfadcd4589` |
| Combined frontend | `98fae4b653b36f9c7a0b3886e22a026306d190ba` |
| Client root | `e298bf1ecb4de54dd9ed45fe23c3425c47192d55` |
| Client frontend | `fe5bcab129f3caa32db150e827924ae405bc930f` |
| Matching final iMac review | `467d26e690a02f9f0de75a17d6afdc10ba056133` |
| Accepted earlier scoped review | `9533b653cc833037cf6eceaf15a34d2f1bd4d315` |
| Android source documentation | `2a2fe0f8046d6a454d2f80432eb5616cb197ed3f` |
| First combined parent | `4215bdb9f4a94e4ee16e813c6749576f7ddaf5e7` |
| Second parent | exact C `83cbad5a703c9b3f9600df0d21e36af24e942f06` |
| Superseded candidate R5 | `73e1f01db954f3ff482d79ee545d76d8c688e412` |

Current receipt: `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json`. Current control: `server-candidate-control.json`. Device handoff: `coordinator-device-handoff.json` in that same directory. R is the source commit, followed by a separate documentation publication. **Build complete exact R, never C, the documentation tip, or iMac's incomplete review checkout.** Historical receipts inside source R do not override the current published control.

The worktree `/home/iamnaym0ri/projects/rora-c7-r6` was created from the complete server tree. All 12,916 indexed files/symlinks, totaling 585,799,152 bytes, were materialized and hash-verified. No tracked file was omitted. The repository's CRLF checkout rule for `android/gradlew.bat` was normalized through Git's clean/EOL handling; no source change was needed. The iMac review's omitted historical ZIP and partial checkout were not used as a build base. Both combined and accepted-client ancestry are retained in R.

## Runtime and tree comparison

R's application frontend is exactly C. Its sole additional frontend difference is the retained `src/main/contracts/savedSubmissionsLive.test.mjs` server correction, blob `f146897039067e6922b3f70bd3dd3a6c90968a70`. Independently reconstructing the client frontend by reverting only that test in an isolated index produced exact `fe5bcab129f3caa32db150e827924ae405bc930f`.

Nine frontend paths differ from the server parent: seven runtime/native paths and two tests. They are the reviewed `MessagesSection.jsx`, `NativePlatformBridge.jsx`, `fullscreenBack.js`, `Info.plist`, `useMessageScroll.js`, `videoFullscreen.js`, `LookIntoNativeConversation.jsx`, `fullscreenBack.test.mjs` and the existing shared-post test's canonical-route synchronization correction. No integration-only runtime repair was added. No intermediate ae96171b candidate was assembled.

Every non-frontend top-level tree equals the existing combined parent. Compared with C, the full root additionally retains combined `backend-logic`, `embed-worker`, `rora-admin-portal`, `shared` and server `docs` trees. This deliberately preserves F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, its evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`, exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, legal/safety lineage and deployment guards. The older client root was not substituted. Fable remains excluded.

The only native change from R5 is the exact reviewed `Info.plist` addition `UISupportedInterfaceOrientations~iphone=[UIInterfaceOrientationPortrait]`, blob `9d0dc0168ffa76771a7661f6a6dddd9dcdd579e1`. Parsed comparison confirms every prior plist value, including generic/iPad orientation arrays, is preserved. All other native files, identifiers, signing/entitlements, APNs environment, origins, Android portrait and R5 iPhone AppDelegate settings remain unchanged. The three repository Vercel Git-deployment guards remain disabled. Provider guard readbacks carry their earlier verified timestamps; no repeated provider diagnosis or settings change occurred.

## Executed validation and carried review

| Verification on the exact combined tree | Result |
| --- | --- |
| Materialized full checkout, nine blob identities, complete root/frontend comparison | PASS; no omitted files, sole frontend test-only difference |
| Affected integration contracts | 10/10 PASS: savedSubmissionsLive 3 and C6 messages 7 |
| Legal artifact integrity | 306 bindings match; activationAllowed=false; no policy selection or activation change |
| Website Vite build | PASS, 13.964s |
| Website private-data bundle guard | 69 text assets, 7,759,956 bytes, zero forbidden findings |
| Bundled mobile Vite build | PASS, 13.190s |
| Stock mobile start-screen and private-data bundle guard | PASS; 67 text assets, 7,808,429 bytes, zero forbidden findings |
| Viewport/output checks |Scalable website retained; fixed-scale/viewport-fit transform only in bundled mobile; 170 web files and 157 mobile files manifested |
| Exact Update035 evidence |Nine selected report/receipt/result files verified against published manifest |

Builds ran serially with two CPUs, 3072 MB Node heap and 420s per-build ceilings after one adequate host assessment. Only allowlisted public build settings were loaded; no private env files/credentials. No native binary/APK/archive was built. Server bundle hashes are validation artifacts, not future platform installation hashes. Existing large-chunk build warnings remain nonfatal. The source commit was created from the exact tested root; documentation publication does not alter runtime trees.

Android authored focused regressions and Update034's independent review carry within their demonstrated scope, without counting as new server execution. Update035 independently verifies 7 WebKit boundary groups, interrupted Jump, native-channel renderer model, actual desktop DOM fullscreen, 6 affected app cases, 2 Look Into return integrations and observer lifecycle. It also reproduces the pre-entry displacement limitation. No duplicate browser baseline suite was run here. Unchanged command-panel/backend prebuild evidence carries from the same runtime trees; direct Vite, stock start-screen and bundle guards were executed.

iMac independently reviewed Android's observer/hook/anchors and their interactions. Its original plist correction is authored work; final iMac plist checks establish incorporation/equivalence. Android's independent plist review is retained separately. Native work-discussion was not independently rendered; native-channel is a controlled model. Legacy return uses mocked app navigation, not a real native-video legacy phone journey. Desktop WebKit/emulated motion is not iOS27 or OS-motion certification.

Evidence directory: `docs/reports/codex-c7-server-r6-candidate-2026-10-12-evidence/`. `source-comparison.json`, `validation.json`, `execution.json`, manifests and build/test logs preserve execution and source pins. Included verification scripts record the pre-publication indexed-source workflow; source comparisons use the recorded parent/tree pins, not a later documentation HEAD.

## Physical limits and open findings

The initial Android DOM probe displaced the page before the fullscreen entry event established ownership and failed. Later positive probes synchronize entry before displacement. Update035 independently reproduced 1770px pre-entry displacement on the exact client. **This remains a known model boundary, not a hidden PASS and not proof of actual iOS27 event ordering.**

Actual iPhone message309/account28/thread2 fullscreen-position retention, initiating event sequence, awkward rotation/resizing and transition smoothness remain physically open. Corrected sideways cold-launch first-frame appearance also remains open. Source review and build success do not certify these behaviors. If the corrected journey still moves, retain bounded event/geometry evidence and repair that demonstrated sequence through the coordinator.

The central ledger records the four integrated source repairs as final-review/integration PASS with corrected-device acceptance pending. The account30/Verse1 identity ambiguity remains closed; differing `name` versus `displayName/username` precedence remains a separate UX finding. No identity/backend mutation or wrong-thread correction was introduced. Historical Android 14 PASS / 2 FAIL / 6 NOT_RUN and scoped iPhone R5 observations remain tied to R5 and their original limits.

## Exact-R device handoff and supersession

R6 supersedes candidate R5; the old candidate receipt/control/preparation/handoff are archived byte-for-byte. Android remains pr-15/R5/account30 with three drafts. iPhone remains R5/account28 with two drafts. Their installation receipts and histories are unchanged. Old receipts do not certify R6, and neither platform's completion can stand for the other.

After the coordinator cues replacement, each device lead must use the full R checkout and independently verify HEAD/root/frontend, its own artifact/package/installed assets and actual loaded entry. Fresh reliable account/durable-action/draft/instrumentation checks are needed before replacement; an old, failed or suspended inspection is not fresh zero-pending proof. Install in place with existing signer, session and all drafts preserved; no uninstall or data clearing. Retain platform-specific native-byte and development/distribution-signing limits. Fresh installation/preflight receipts remain required before short corrected-journey retries.

The intended short retries cover Android fullscreen Back/rapid Back and Look Into return, iPhone actual cold launch and message309 fullscreen/rotate/close, plus affected late layout/Jump/takeover and available renderer-specific anchors. Real arrivals, sends, calls, Edit Save, recovery faults and live inbox/shared-fixture mutations require separate coordination. No phone action is cued here. Scripted owner testing remains stopped; the subsequent broader method is natural Main, Verses and Command Panel walkthroughs, with technical checks handled by agents.

## Release scope and rollback

Future production scope is **main website only**, alongside new phone builds. Website alignment is a separate explicit coordinated release; phone builds do not align the website. API, dispatcher, worker, landing, waitlist, admin and unrelated services require no deployment for matching labels.

| Existing deployment retained | Commit / deployment |
| --- | --- |
| API | R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; `68126557-d466-4e12-8f82-690704dead69` |
| Push dispatcher | R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; `4298cb76-8597-4866-b04a-c53ff9ffded6` |
| Media worker | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`; `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` |
| Main website / rollback | R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6` |

Backend runtime tree remains `36f6708168a0db4d30efe244b509b4270cf6865b`; worker remains `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770`. Actual provider readbacks/rollback verification are carried from prior records, not claimed fresh. A later authorized website rollback restores the retained R1 alias target while preserving admission protections and existing migrations. No speculative deployments or native rollback are cued; retain both actual R5 platform artifacts and preservation evidence.

Main/production remain held and automatic deployment configuration stays disabled. No migration, credential/configuration/APNs change, collector, test send, live mutation or replay occurred. Preserve Photo312/event1917, Video323/event1928 and all closed correlations; never replay 0947aa67 or 20dcb1ce. Missing fixtures, broader accessibility and assigned account/session/moderation/A4/A8/A9 obligations remain explicit within their existing scope.
