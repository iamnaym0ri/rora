# C7 replacement integration — 2026-10-09

**C7_RELEASE_CANDIDATE_READY — revision 2.** Exact combined source `1605270d40847ee95a9d9c869b7c0fa3496cd683` is ready for the coordinated device build/install/preflight handoff. Client `caf423b2f4fd4d6ab202467500c793b26f311a9c` and iMac final PASS `fa7ffa1ba6f0d05cfb294c2de3771b2703b07ca3` match; the owner explicitly relayed that PASS and instructed publication. `IOS-REVIEW-DELETE-CHECKPOINT` is closed for this source review. Physical proof remains pending.

The authoritative receipt is `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json` on `server/c7-main-media-closure`. Both phones now have matching installation/preflight receipts for **R `1605270d40847ee95a9d9c869b7c0fa3496cd683`**, with actual combined frontend tree `21f1ab9f43597c8418f3456e8425e307145f4cd1`, revision2. The documentation branch tip is later than tested R and is not the build pin. C's original frontend tree remains separately recorded; the only difference is the documented source-contract test.

The coordinator relayed both revision2 installation/preflight passes. Current receipts at Android `67569380f87623450e57d1c02f9084c91bf11df5` (pr-12) and iOS `7bf9f958c053a9bca18401a2f7cd8ec4787d443d` match exact R/C/combined frontend/revision. Server reconciliation verified source pins, installation/artifact/signing/data/preflight evidence and all 38 Android plus 22 iOS manifest entries; no mismatch or additional preparation checkpoint. These are installation/preflight passes, not affected physical acceptance. Main and production remain R1. API/dispatcher retain R1 and the worker retains its existing source. No deployment, collector, independent send or moderation action is authorized by this update. Automatic deployments remain disabled.

**Coordinator sequence:** both installations/preflight → affected physical checks against the compatible running backend → coordinator-selected website-only release outside device measurements → remaining Main/media closure. Matching installation reports are reconciled; the next cue is **START C7-A R2**, not another preparation approval. Recheck candidate currency, health and named accounts/threads at START, then arm one bounded read-only collector for agreed cases and publish SERVER_WATCH_READY with its UTC deadline. Stop on END, PAUSE, deadline or unreliable collection; no automatic restart or unannounced extension. Website release still requires final currency/runtime comparison and explicit coordinator authorization. Collectors start only for a named coordinated live window. `coordinator-device-handoff.json` records the accepted sequence.

## Source identities and preservation

| Identity | Full SHA/tree |
| --- | --- |
| Retained live production R1 | `b4642c052118e47f296f9373b494e0deb673d1ae` |
| Server parent, documentation only after R1 | `a518b75b29afeea7e2f56b373005fdd0dc20d0c6` |
| Replacement client C | `caf423b2f4fd4d6ab202467500c793b26f311a9c` |
| Client receipt documentation head | `5a9dc04bd54eb0c93da188fe1b0fdcfe5c8e0b8a` |
| Client frontend tree | `c43f4b6af183179ccd8f2703d412b3c85bf73e14` |
| Initial clean combined merge | `b582cb6bd2cd0919a4bc2736e5cd779cd8468440` |
| Tested combined source | `1605270d40847ee95a9d9c869b7c0fa3496cd683` |
| Actual combined root tree | `9ffe1d1ccd66526c63b7827655d21800b6e2e5c5` |
| Actual combined frontend tree | `21f1ab9f43597c8418f3456e8425e307145f4cd1` |

The worktree is `/home/iamnaym0ri/projects/rora-c7-r2`, on `server/c7-repair-r2-successor`. The previous preparation and failed-checkpoint evidence remain preserved in their original commits and `candidate-r2/`; historical comparison `8419ecc2be9cd72ad112a5598f36f5961ac88bd9` is not the next candidate. The original dirty worktree was not touched.

C's application runtime is exact in the combined source. Its full frontend initially merged exactly; the only subsequent frontend difference is **one source-contract test**, `src/main/contracts/savedSubmissionsLive.test.mjs`. The broader account suite found that its old regular expressions required unconditional confirmed cleanup and the former removal-state condition. The corrected assertions require confirmed cleanup to exclude a removal marker and require marker-or-state removal handling, while retaining the original live-journal ownership checks. No application runtime correction was needed during this integration. Actual combined frontend identity must be receipted as `21f1ab9f…`, separately from C's `c43f4b6a…`.

Both earlier server test corrections are already in C and match the historical server blobs exactly: `c6MessagesPolish.test.mjs` and `messages-profile-return-history.spec.ts`. They were reconciled, not reapplied or duplicated. The one additional zero-context test patch is in `candidate-r2-successor/additional-test-only-correction.patch`; use `git apply --unidiff-zero` only after reviewing its applicability.

The merged API/backend, dispatcher, worker, Android/iOS native projects, admin, landing and waitlist trees equal R1. The accepted F-MW2 implementation `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, exhausted-retry admission correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, and preserved evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3` remain ancestors. F-MW2 is deployed and smoke-tested; physical acceptance remains case-specific.

All 306 legal source bindings match the combined source. Relative to R1, only the Auth and main-entry frontend fingerprints differ; backend bindings and all other legal metadata remain intact, with activation false. All three Vercel Git-deployment guards are false. The full changed-path list and exact root/subtree comparisons are recorded in `source-comparison.json` and `full-diff-name-status.txt`.

## Removal and feedback verification

Replacement runtime changes from blocked fbcc are confined to `recoveryStore.js`, `reliableActions.js` and `MessagesSection.jsx`. The store retains the original row in its public view until deletion acknowledgement; retained rows are not merged into unrelated writes. Actions persist a no-send removal intent before cancellation, keep cancelled/committed/unknown results distinct, serialize removal ownership and guard late/account-stale results. Main catches failures, keeps truthful removable state with Send disabled, and resumes cleanup by the original identity.

The backend cancellation interface is unchanged: a tombstone prevents future acceptance of that original operation; an already committed result is not recalled; unavailable status does not permit a new identity. Existing backend receipt/idempotency proofs carry forward. No live account, session, operation or message query was needed to validate this replacement.

| Independent combined-source check | Result |
| --- | --- |
| Real removal/feedback Chromium cases | 15/15 pass |
| Native storage, migration and root-gate Chromium cases | 13/13 pass |
| Original-file reselection and cardinality Chromium cases | 4/4 pass |
| Actual production journal modules, process kill/reopen | 4/4 pass |
| Mobile contracts | 205 pass, 3 Mac/Swift checks skipped on Linux |
| Full account contracts | 274/274 after the test-only correction; original 273/274 failure retained |
| Legal guard and bindings | 2/2 tests; 306/306 fingerprints |
| Changed runtime lint and affected JS/MJS syntax | pass |
| Web build and bundle guard | pass; 69 text assets, zero forbidden findings |
| Command-panel / freeze build checks | 18/18 and 9,526/9,526 |
| Production, automatic-deploy guards and rollback readback | pass; R1 unchanged |

The 15 removal tests cover real delete abort after working-copy removal, failure before cancellation, failure after known server outcome, repeated removal, unresolved cancellation, late acknowledgement, concurrent newer drafts, account reset, cancellation during an attempt checkpoint, late cancelled status, and the actual Main confirmation/error path. No message dispatch occurs in cancellation-only cases. The four isolated process-kill cases preserve operation/descriptor and exactly-once synthetic acceptance; acknowledged cancellation has zero sends and no recovered action. Actual acknowledgement-to-termination intervals were 21–31 ms. These are local synthetic browser/module checks, not physical-device, power-loss or storage-eviction certification.

Build/browser/module verification ran against clean combined merge b582cb6b. Its runtime/build inputs are byte-identical to final1605270d, whose only additional change is the source-contract test; the corrected account suite then passed on final1605270d. The existing large-chunk build advisory remains. Three Swift checks require macOS; unchanged native projects retain prior valid Swift evidence, and iMac's published replacement-source PASS is verified and relayed by the owner.

Carry unaffected history/edit/reconnect proofs, the corrected six-run early-Jump result and its regression negative control from the preserved preparation. Do not use those passes to replace removal-specific review. Backend admission tests (113 pass), A1/iPhone A7 correlations, isolated A4 and completed R1 smoke remain valid under exact backend-tree parity.

## Release scope and rollback

The final compared runtime delta requires **Vercel's main website plus new Android/iOS builds**. No API, dispatcher, worker, landing, waitlist, admin or other service release is needed. Do not redeploy unchanged services to make their SHA labels match R.

| Retained target | Actual deployed source | Deployment ID |
| --- | --- | --- |
| API | `b4642c052118e47f296f9373b494e0deb673d1ae` | `68126557-d466-4e12-8f82-690704dead69` |
| Push dispatcher | `b4642c052118e47f296f9373b494e0deb673d1ae` | `4298cb76-8597-4866-b04a-c53ff9ffded6` |
| Media worker | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` |
| Current website / next website rollback | `b4642c052118e47f296f9373b494e0deb673d1ae` | `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6` |

Fresh read-only production inspection at 2026-10-09T19:45:36Z and the associated Vercel read verify unchanged deployment pointers, healthy API source R1, 12 services with zero Railway triggers, and the same R1 website entry/hash on both hostnames: `/assets/index-CmlulDSJ.js`, SHA256 `91b383dcdd750f85f53c9b236859befdf9b9913b4e532272c380ebf3a5a21aa4`. Worker remains sleeping. No production variables, migrations, APNs environment or credentials changed.

For a failed authorized website release, restore the existing R1 website deployment/aliases, retaining all backend admission protection and migrations. Phone rollback is separate: preserve account/journal data; do not uninstall/clear storage or assume R1 reads the new IndexedDB journal. Source/tree equality and platform-specific artifact hashes are separate facts. Both current installation receipts name the actual combined R/tree/revision and separately verified platform build/artifact/signing identities. Android installed APK bytes were pulled and matched; iOS installed web files were checked, while native correspondence is evidenced by signed artifact/install inventory rather than extracted phone native bytes.

Candidate publication is not release authority. Both matching new install/preflight receipts, no active test window, final production-currency checks and explicit coordinator release/window authorization are required before deployment/main advancement. Affected physical checks precede the website release, under named coordinated windows against the compatible running backend.

## Carried acceptance and exact next handoff

Photo312 / operation7cd04a94 / event1917 remains closed: matched native identity, owner observation, one tap, correct thread210 and decoded photo. Do not repeat it. Banner/sound/vibration were not separately certified. Failed0947aa67 and successful20dcb1ce remain historical evidence without replay.

Incoming video54→30, camera/permissions, TalkBack, actual export, coordinated calls and other unrun cases remain explicit. A9 fixture preparation does not complete its cases; selected identities/originals and reviewer/session authority remain owner inputs. No watcher or live test window starts from this preparation or candidate publication.

iMac published exact-source PASS at `fa7ffa1ba6f0d05cfb294c2de3771b2703b07ca3`: 15 supplied WebKit deletion cases, the original Main reproducer, adapted original module reproducer and 75 contracts pass; both local findings are closed and blockers are empty. Its source/tree and all seven recorded source hashes match this integration. Physical acceptance remains pending. Snapshots are retained in the successor evidence folder. The owner relay is received and the ready revision-2 candidate receipt is published directly with this handoff. `server-live.json` intentionally remains R1 while both phones now have matching R2 installation/preflight receipts. Existing API/dispatcher/worker runtime equivalence carries forward; no R2 backend deployment is needed. Next is the Android-led named physical window, followed by a separate coordinator-selected website release after affected acceptance. Physical acceptance remains pending. The pending JSON files under `candidate-r2-successor/` are explicitly marked historical and point to the ready receipt.

## Owner-relayed installation reconciliation

`candidate-r2-successor/install-receipt-reconciliation.json` records the exact device publications, receipt/evidence hashes, 87 verification checks and installation limitations. Android account30 and iPhone account28 retained their sessions and two existing drafts each; no active operation existed, so pending-operation migration and abrupt-stop durability are still unrun. Published preflights report no active live collector/window and no unexpected recovery sends within their bounded observations. Source equality does not require matching platform asset hashes. Candidate and live receipts remain unchanged historical handoff/release records.

No production query, collector, send, account action, moderation or fault injection was performed for this reconciliation. The existing website rollback and correlation tools remain retained. Fable desktop/tablet Aesthetic Verse is separate and has not entered this candidate. At START, keep production source/configuration fixed and correlate only fresh operation identities; Photo312 and historical operations remain carried without replay.
