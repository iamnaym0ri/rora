# C7 repair integration — 2026-10-09

**BLOCKED for candidate publication: IOS-REVIEW-DELETE-CHECKPOINT.** The coordinator relayed iMac review `fa1f9e0565640b711dda1ddeac8d63794415ce7b`, which blocks exact Android source `fbcc339470634ec16e63d8c65810fe6a70dbcc69`. Integration comparison source **8419ecc2be9cd72ad112a5598f36f5961ac88bd9** and its evidence are preserved, not frozen as a release candidate. No ready revision-2 candidate or installation cue has been published. Current installed/live revision 1 and its candidate/live receipts remain unchanged.

Android owns the correction to failed durable removal and Main's missing error feedback. Completion requires the corrected client source/tree/receipt plus iMac's matching final PASS relayed through the owner. Carry forward this comparison, test-only corrections and unaffected results; verify the corrected source's actual runtime diff and rerun affected removal/feedback cases. Once those inputs are satisfied, finish and publish the next ready candidate on `server/c7-main-media-closure` directly, without another preparation-only checkpoint or waiting for phone installation. Deployment still requires fresh matching device receipts, affected physical reruns and a coordinator-approved release window. The R1 release approval does not authorize replacement code.

The concrete blocker is after working-copy removal but before its strict checkpoint completes: aborting that transaction loses the live operation handle while the original pending durable operation survives; a second remove can return `none`, and reopening restores the pending operation. Main's async remove rejection lacks visible error feedback. iMac reproduced this with zero message sends, including the actual Main handler. Its 36 supplied WebKit cases and 63 selected contracts pass; those passes do not override this additional failure. `IOS-REVIEW-EARLY-JUMP` is closed locally for C2, with physical reruns pending.

Server cancellation distinctions remain unchanged: a confirmed cancellation/tombstone prevents future acceptance of that original operation; an already committed result is not recalled; missing/uncertain local persistence does not authorize a new operation ID or an independent send. The existing receipt/tombstone/idempotency evidence remains valid. No new database reads, sessions, replay sends or collectors were needed for this finding. Android corrects the shared runtime; this integration work does not create a competing implementation.

## Exact integration and preservation

| Identity | Full SHA/tree |
| --- | --- |
| Production/installed R1 | `b4642c052118e47f296f9373b494e0deb673d1ae` |
| Server documentation parent | `c3afd46576d9328c80721b7fe32091d66faf1eee` |
| Accepted client C1 / merge base | `f489267a4a880f18618bd6e473f41e50339fa352` |
| Final Android client C2 | `fbcc339470634ec16e63d8c65810fe6a70dbcc69` |
| Android receipt documentation head | `b217a27f0d0c2f400be68d08c7680a3fc1808e07` |
| C2 frontend tree | `0af69dc6af60398303c65d80261fd666a7bc848e` |
| Initial clean combined merge | `3e0d087bc4017c31cd645f9d801f65af5dec97a0` |
| Blocked integration comparison source | `8419ecc2be9cd72ad112a5598f36f5961ac88bd9` |
| Prepared combined root tree | `31cfa68eda7175580b447430a708dd7e357cc1e0` |
| Prepared combined frontend tree | `888b371d552dd08a32bcb7e0ef94b8750ffe4a79` |

The isolated worktree is `/home/iamnaym0ri/projects/rora-c7-r2`, branch `server/c7-repair-r2`. The original dirty worktree was not reset, stashed or edited. The integration merges exact C2 into the existing R1 server lineage; it does not substitute the older client branch's backend tree. Android's docs tip is not application source.

Every frontend file equals C2 except two test files: `src/main/contracts/c6MessagesPolish.test.mjs` and `tests/visual/messages-profile-return-history.spec.ts`. All application runtime, build inputs, dependencies and native project files remain exact C2. The distinct candidate frontend tree is deliberate and must be receipted accurately; do not label it as C2's original full tree. The test-only patch is in `candidate-r2/client-test-only-corrections.patch` (zero-context format; review and apply with `git apply --unidiff-zero` only when the successor tests still need it).

The API/backend, dispatcher, media worker, native Android/iOS projects, admin, landing and waitlist trees equal R1. F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, and preserved evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3` are ancestors of the prepared source. F-MW2 is deployed and server-smoke-tested. The C7 physical acceptance ledger remains case-specific.

All 306 legal bindings match the integrated files. Only the Auth and main-entry source fingerprints differ from R1; backend bindings and all other legal metadata remain intact. Policy activation remains false. Only `shared/legal/release.json` differs within `shared`, for those frontend source fingerprints. All three Vercel Git-deployment guards remain false; 12 Railway services have zero deployment triggers.

## Verification and resolved test defects

Evidence is under `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/candidate-r2/`. See `validation.json` for final results and command provenance.

- Mobile contracts: 205 pass, 3 Mac/Swift checks skipped on Linux. Final iMac review supplies the platform verification; the Linux skip is not a pass.
- Account contracts: initial 273/274; corrected full suite 274/274.
- Legal guard: 2/2. Legal fingerprints: 306/306. Affected ESLint and JS/MJS syntax pass.
- Full affected Chromium selection: initial 35/36; final corrected normal/reduced-motion Jump cases pass 6/6 (three per mode). All other affected cases, including 13 storage/root-gate cases, passed in the first selection.
- Actual production journal modules: four isolated Chromium process-termination cases pass. Preparation, attempted send and lost reply retain the original operation/descriptor and result in one synthetic acceptance; committed cancellation leaves no action or send. Termination occurred 15–28 ms after the acknowledged checkpoint. These are localhost synthetic tests, not physical-device acceptance or a power-loss/eviction guarantee. They test acknowledged cancellation; iMac's subsequently supplied abort-after-removal case is a separate, blocking failure.
- Production web compile, 18 command-panel checks, 9,526 freeze checks and the private-data-plane bundle check pass (69 text assets, zero forbidden findings). The existing large-chunk advisory remains. Build was run on initial combined merge 3e0d087b; all later source changes are the two tests and cannot change bundled runtime. Build artifacts are local verification, not deployed/native artifact receipts.

Three observed test defects were repaired without changing application code:

1. The old account source assertion required `awayFromBottom ?`, while the accepted edit fix intentionally uses `awayFromBottom && !editingMessageId`. The assertion now requires the edit exclusion while retaining the positioning contract. The affected browser edit case passes.
2. Default `expect.poll` backoff exhausted its two-second budget after its last actual observation at about 1.10 seconds, before the existing 1.5-second smooth-scroll completion fallback. The trace ended at 164 px while approaching the bottom. The test retains the two-second acceptance bound and two-pixel threshold, with polling intervals capped at 200 ms. The post-settle assertion is unchanged.
3. A repeated test issued Back from the transient `?focusPostId=1380` route while it was still resolving to `/verse/aesthetics/feed/item?postId=1380`; it failed before the thread/jump precondition. The fixture now waits for that canonical URL and visible Close post before Back. It still clicks Jump immediately after the thread returns; no arbitrary delay was added to the tested restoration window. This does not certify Back issued during incomplete post-route resolution.

Both failure traces, the initial logs and structured timing/navigation evidence are retained. A negative control using only the prior304b9d14 scroll hook with the corrected test still fails at7,600px (limit2px); the prepared hook was restored afterward. No failed run is relabeled as passing. The corrected repetitions are not a substitute for the final WebKit review or affected physical reruns.

## Confirmed release scope and rollback

For the preserved C2 integration, production change scope is **Vercel's main rora website only**, plus new Android/iOS builds. Reconfirm against the corrected client before candidate publication. Do not redeploy unchanged services for matching SHA labels. Fresh read-only Railway/API checks and Vercel deployment/asset reads match R1. An initial Vercel read returned 403; the installed CLI's normal authenticated read succeeded, and a subsequent fresh API read verified the existing deployment. No production credential, configuration, migration or APNs environment was changed.

| Target retained | Actual deployed source | Deployment |
| --- | --- | --- |
| API | `b4642c052118e47f296f9373b494e0deb673d1ae` | `68126557-d466-4e12-8f82-690704dead69` |
| Push dispatcher | `b4642c052118e47f296f9373b494e0deb673d1ae` | `4298cb76-8597-4866-b04a-c53ff9ffded6` |
| Media worker | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` |
| Current website / next website rollback | `b4642c052118e47f296f9373b494e0deb673d1ae` | `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6` |

Backend/dispatcher/worker runtime subtree hashes match the integrated source. Website production and rollback assets remain `/assets/index-CmlulDSJ.js`, SHA256 `91b383dcdd750f85f53c9b236859befdf9b9913b4e532272c380ebf3a5a21aa4`, on both primary hostnames. All 12 Railway deployment pointers and Vercel main/landing/waitlist pointers remain unchanged. Worker remains sleeping.

For a failed authorized website rollout, restore the existing R1 website deployment/aliases. Keep API/dispatcher, worker, admission protection and all existing migrations intact. Phone rollback is separate: preserve journal/account data and coordinate reconciliation; do not uninstall/clear data or assume the older R1 app reads the new IndexedDB journal. Source parity does not require website, APK and iOS artifact hashes to be equal.

## Carried evidence and outstanding work

Photo312 / operation7cd04a94 / event1917 is closed: matching native notification, one owner-visible notification, one tap, correct thread210 and decoded photo. Do not repeat it. Banner/sound/vibration were not separately certified. Prior A1/iPhone A7 correlations, isolated A4 results and R1 release/media-smoke proofs carry forward. Remaining operation313–318/idempotency and failed0947aa67 versus successful20dcb1ce evidence remains in `repair-batch-2/server-support.md`; no messages were replayed or new server operation/session reads needed.

The Android durability mechanism is evidenced and the initial repair supersedes the earlier unknown-mechanism wording, but failed deletion checkpoint handling is still blocked. Physical acceptance of revised app-origin persistence remains pending, including startup/import/hydration and account boundaries, immediate-stop preparation/attempt, original-ID/file reselection, lost-response reconciliation, cancellation/removal, pending-media ownership, cold reconnect, Back/late layout/early Jump under both motion settings and edit/keyboard behavior. R1 installation receipts do not certify this code. Channel Hub's separate synchronous dispatch path was not converted or certified.

Incoming video54→30 remains NOT RUN; outgoing315 is a different case. A9 still requires selected identities, originals and authority; fixture preparation alone does not complete it. Human moderation/reviewer and session actions remain owner-controlled. Camera/permissions, TalkBack, actual export and coordinated call cases remain explicit. No collector or test window was started. Report only through the owner/coordinator.
