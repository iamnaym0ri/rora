# Rora C7 — Android status for coordinator reconciliation

**Prepared:** 2026-10-10, approximately 06:00 UTC.

**Track:** Android device execution and shared-client repair integration.

**Scope of this update:** requested status report. Testing and development remain paused; coordinator availability has not restarted a window.

## 1. Decisions the coordinator needs first

1. **Keep Android pr-12 / combined R2 installed.** Its exact-source installation and data-preserving preflight passed. The fetched iPhone installation receipt matches the same R/C/revision/frontend. No baseline rebuild or repeat installation is needed merely to resume coordination.
2. **Review the new scrolling proposal:** `8d7dac39fa3d1f184936b67b1d6423c270127b42` on `android/c7-reconnect-fix`. It fixes a confirmed late-media/Jump failure on installed R2 and includes explicit automatic-latest-scroll coverage requested by the owner. It is published, locally verified, **not installed or deployed**, and has no matching published iMac review yet.
3. **Incoming video323 is closed from Android's side.** Combine the published native identity/display/tap/playback proof with server event1928. The server's current correlation still says native match pending because it predates that completed Android proof. Reconcile documentation; do not repeat the video.
4. **R-EDIT needs one clarified physical observation.** The owner saw hidden Save/Cancel after a helper additionally scrolled/refocused the field. The corrected normal-autofocus path produced visible bounds above the keyboard, but PAUSE arrived before owner confirmation. This is an unresolved observation, **not a confirmed additional runtime defect**. No keyboard code was changed.
5. **Resume remaining work by named scope.** The old server/native watchers have stopped. New measured sends require fresh owner-relayed server readiness; incoming notification cases also need Android readiness before a send cue. Camera, accessibility, counterpart calls, export and some recovery subcases remain explicit gaps.

**Android does not declare Main/media complete or beta ready.** The confirmed installed scrolling failure, pending review/revised physical acceptance, and remaining case coverage still matter. Valid independent passes should be carried forward within their measured scope.

## 2. Exact source, artifact and publication identities

| Item | Identity / status |
| --- | --- |
| Installed Android build | **pr-12**, Samsung Galaxy A16 SM-A166U, Android16/API36, package `com.rorasocial.app`, account30 |
| Installed combined R | `1605270d40847ee95a9d9c869b7c0fa3496cd683` |
| Installed client C | `caf423b2f4fd4d6ab202467500c793b26f311a9c` |
| Candidate revision | **2** |
| Installed combined frontend tree | `21f1ab9f43597c8418f3456e8425e307145f4cd1` |
| C frontend tree | `c43f4b6af183179ccd8f2703d412b3c85bf73e14` |
| Android APK SHA-256 | `2662c7b8ef3f7987fdd8ab810c8c43ec9ea2fe2005b1ec480d582800c4747173` |
| Existing debug signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| APK retained at | `C:/rw/c7-artifacts/pr-12/app-debug.apk` |
| Installed entry asset | `/assets/index-B8u4Z57v.js`; SHA-256 `ff3a2910dd2b10e5e0ed7115cd7a58fe8dd664feb3f139f75c8ddbda3ea9501a` |
| Installation/preflight publication | `67569380f87623450e57d1c02f9084c91bf11df5` on `android/phase8b-device-testing` |
| Published Android physical evidence/pause checkpoint | `9ac7016c17fb3f3c31a30b759b227b2e9ad1939c` on `android/phase8b-device-testing` |
| New proposed runtime source | **`8d7dac39fa3d1f184936b67b1d6423c270127b42`** |
| Proposed frontend tree | **`0189f23b7545fe5ba32315900edc5c7eac4e9595`** |
| Proposal documentation/evidence head | `979b99b16377640bb4a935dcef8480352f695415` on `android/c7-reconnect-fix` |

The proposal extends C for the next repair candidate. It does not silently replace accepted R2/C or certify a new installation. Its receipt's `installed: false` refers to the proposal; pr-12/R2 is installed.

R2's combined frontend differs from C only in the documented contract test `rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs`; application runtime is equivalent. **Use the actual combined frontend tree in installation receipts.** Do not build a later documentation tip or the Android reporting branch instead of the agreed combined R.

### Read-only receipt reconciliation performed for this report

Fetched the four relevant refs once and inspected the agreed receipts. As observed at **2026-10-10 05:59:03 UTC**:

| Ref | Fetched publication |
| --- | --- |
| `origin/android/phase8b-device-testing` | `9ac7016c17fb3f3c31a30b759b227b2e9ad1939c` |
| `origin/android/c7-reconnect-fix` | `979b99b16377640bb4a935dcef8480352f695415` |
| `origin/ios/phase-8b-device-testing` | `7bf9f958c053a9bca18401a2f7cd8ec4787d443d` |
| `origin/server/c7-main-media-closure` | `33298018eb4bd6694fc2eaca8cb58c59a083124d` |

The current server candidate is revision2, non-superseded, with the R/C/frontend above. Both installation receipts match. The published iMac review passes **caf423b2**, not **8d7dac39**. All **55 files** in the retained R2 window evidence manifest passed hash verification. The receipt hashes and checks are recorded in [receipt-check.json](codex-c7-android-coordinator-status-2026-10-10-evidence/receipt-check.json).

This was repository/receipt inspection only. No phone interaction, fresh production health check, test suite, build, installation or deployment was performed for this status request. Physical device state below is last verified at the pause cleanup, not newly measured today.

## 3. Completed integration and repair history to retain

### Original C7 shared integration and build tooling — completed

- **F-MW1:** submission preparation ownership prevents recovery from introducing a second optimistic row before queue ownership is established.
- **Back hardening:** finite router index handling, retaining the existing fallback.
- **F-I1:** attachment re-pick input stays attached through change/cancel, then cleans up.
- **F-I2:** recovery re-reads the live journal and checks current state/attempts before adoption. This protection and F-MW1's preparation ownership were both preserved in the overlapping effect.
- Scoped cold-offline startup/reconnect correction was integrated and verified.
- Build helper repaired: explicit checkout/source root, expected full SHA verification, and separate build/install steps. No automatic installation from building. Exact R2 was built in an isolated worktree and installed with the existing signer via in-place replacement; installed APK bytes and all159 web assets matched.

These are completed foundations. The historical initial `android-client-ready.json` describes C1 `f489267a…`; it is not the current installed R2 or new repair proposal. Use the installation and repair receipts named here for current decisions.

### R2 repair batch — installed and partly physically certified

R2 includes reconnect, original-file retry, reading-anchor restoration, edit-mode Jump exclusion, the earlier explicit-Jump cancellation fix, strict IndexedDB journal persistence, and the deletion-checkpoint correction. iMac's source review of C passed at `fa7ffa1b`; both phones then installed matching R2.

The journal repair preserves operation identity, snapshot, attempts and recovery ownership. It waits for strict transaction completion before relevant continuation rather than treating localStorage set/readback as durability. The deletion correction retains actionable intent on failed/uncertain removal and distinguishes server cancellation/acceptance from unresolved send state. The exercised Android R2 cases below provide physical support, with their instrumentation and coverage limits retained.

The earlier source proposal `fbcc3394` had the iMac deletion finding and was superseded by `caf423b2`. Do not reintroduce it, the blocked combined source, or earlier incomplete removal logic. Preserve F-MW2 and exhausted-retry admission-state correction `cbac8e1b` on the server's integration track.

## 4. Android R2 case results

`PASS` applies only to the described subcase. A partial row does not certify its remaining components.

| Case | Result | Completed evidence / remaining limit |
| --- | --- | --- |
| R-MIG startup and actual draft migration | **PASS** | Account/session retained; original two drafts migrated and hydrated intact. |
| Pending-action migration | **NOT_RUN** | No actual pending action existed before upgrade. None was manufactured. |
| R-PREP strict preparation, abrupt stop, original-file recovery | **PASS, instrumented** | Original operation534e3158/snapshot recovered; wrong photo rejected; original photo accepted once as319. |
| R-ATTEMPT strict sending checkpoint | **PASS, instrumented boundary** | Operation2698d2b2 persisted with attempt1; same identity/snapshot recovered as unknown. Stop was before message POST, not after dispatch. |
| R-REPLY accepted message/lost response | **PASS, instrumented** | Dropped only message320's successful client response; one POST, same-operation receipt lookup, one accepted copy and one UI row. |
| R-REMOVE cancellation, failed/repeated local removal | **PASS for exercised path** | One server cancellation, zero acceptance; real deletion transaction aborted; truthful actionable feedback through repeated confirmation, no retry-send and no unhandled rejection. Restart completed cancelled cleanup without replay. |
| Remaining R-REMOVE variants | **NOT_RUN physically** | Exact deletion-complete/kill timing, timeout/late completion and other outcome/checkpoint variants remain isolated-source coverage. Account boundaries remain C7-S. |
| R-OWN text alongside pending video | **PASS** | Video321/text322 each one row and accepted copy. Text became visible while video was checking. |
| Checking/review labels | **PASS with limit** | Checking media after conversation refresh; existing message278 showed Awaiting review. Fresh privileged moderation/human-hold transitions remain C7-S. |
| R-COLD offline startup/reconnect | **PASS** | Cold offline state recovered automatically about10.9s after reconnect; no Retry tap, sign-out or foreground workaround; session preserved. |
| R-BACK canonical Verse return | **PASS for measured anchor** |196 rows, anchor22 offset−275 and scrollTop3509 restored with delta0. Dedicated late-media physical timing matrix remains partial; source tests cover controlled late growth/user takeover. |
| R-JUMP, normal motion | **PASS for measured R2 sample** | Immediate Jump reached bottom within the acceptance bound and stayed there in that capture. |
| R-JUMP, reduced-motion path | **FAIL on installed R2** | Reproduced twice: reached bottom, then settled337.6px above it after late layout. WebView media-query override used; Android OS preference behavior not certified. |
| Automatic latest scrolling | **PASS in proposed-source tests; revised phone check pending** | Opening at latest, incoming arrival/late dimensions, and preserving an older reader covered in both motion modes. |
| R-EDIT keyboard controls | **PARTIAL / unresolved observation** | Floating Jump exclusion and unchanged Cancel path pass. Corrected normal-autofocus geometry passes, but owner confirmation remains outstanding; see section6. |
| Incoming video323 | **PASS / closed from Android side** | Accepted identity, one native notification key, owner display, one tap, thread210, decoded playback/seek/HTTP206. |
| Incoming photo312 | **PASS carried / closed** | Original operation7cd04a94/event1917 proof retained; not repeated. |
| Inbox swipe / Back closes overlay | **PASS carried from R1; no fresh R2 rerun** | Real native swipe from empty All to Unread and hardware Back passed with zero inbox POSTs. Loading-state behavior was not separately exercised. No inbox runtime change is part of the new scrolling proposal. |
| Camera; accessibility sizing/TalkBack; counterpart calls; destination export | **NOT_RUN in this R2 window** | Retain as queued physical work. Calls/iPhone actions require owner-relayed counterpart coordination. |
| A4/A8/A9, privileged moderation, exact-session/account changes | **NOT_RUN by Android in C7-A R2** | Reserved for server-led C7-S; historical passes remain scoped to their original evidence. |

Historical A1/iPhone A7 correlations remain closed. No need to repeat their fixtures or completed baseline suites to resume.

File re-pick is covered by R-PREP, but camera capture/return and the picker permission deny/allow/cancel matrix remain separate gaps. R1's export panel-to-Android-share-chooser handoff passed; actually saving, locating and opening the exported file remains unverified. No fresh accessibility-size or TalkBack acceptance is claimed.

## 5. Exact message/operation correlation and timing

All event times in this section are **2026-10-09 UTC**. Accounts30↔54, thread210.

| Case | Operation | Message / event | Retained server result |
| --- | --- | --- | --- |
| R-PREP,30→54 | `534e3158-9da1-4f95-897e-438b301e9901` |319 /1924 | Created21:42:41.366; receipt21:42:41.392521; released21:42:45.930897. One accepted message and matching receipt. |
| R-ATTEMPT/R-REMOVE | `2698d2b2-cc89-4caa-b4f0-aeb9390d6f09` | No message | Cancellation21:45:10.436486; one tombstone, zero accepted messages/receipts. |
| R-REPLY,30→54 | `73c885e3-c54b-4ef3-bc7b-3ad283ffe362` |320 /1925 | Created21:46:49.927; receipt21:46:49.953721. One accepted message and matching receipt. Android dropped the response at host21:46:51.615. |
| R-OWN video,30→54 | `58ba8c2f…` |321 /1927 | Created21:47:30.321; released21:47:32.876911. One accepted message/receipt. |
| R-OWN text,30→54 | `db37a665…` |322 /1926 | Created/visible21:47:31.380. One accepted message/receipt; independently observed while video321 was still checking. |
| Incoming video,54→30 | `ef83ce92…` |323 /1928 | Created21:58:58.199; receipt21:58:58.225567; released21:59:13.625176; FCM accepted21:59:20.973193. One message/receipt/provider delivery and one provider attempt. |

The server resolved full operation identities privately before counting. Prefixes above are not used to infer uniqueness without that correlation. Server cardinality does not prove HTTP request count or native presentation; Android records those separately.

### Incoming video323 closure evidence to reconcile at server

- Native watcher ready21:55:04.840, initial notification count0; app at Home/background and recipient conversation closed. The owner initially confused outgoing video321 with the attached incoming fixture, explicitly confirmed they had **not** pressed Send, then sent once after the clarified cue while both watchers were ready.
- Android first observed a notification21:59:23.519 and an update21:59:26.496 under the **same key**, not two accepted sends. Key: `0|com.rorasocial.app|2|d5d1c5dd4bc28f7181c6bc08074fa8f7|10315`; channel `rora_notifications`; native payload **event1928**, `n=1`, `quiet=false`.
- Owner saw one generic “Rora sent you one new notification.” One owner tap opened thread210 and message323; owner confirmed the correct video. Observer recorded foreground22:07:53.821, selected thread210 at22:07:58.702 and video readyState3 at22:08:02.780.
- Playback after a real tap advanced0→2.422s, decoded720×1560, duration6.481733s, no media error. Seeking to60% completed at3.889039s. HTTP206 carried `video/mp4`, bytes32768–346788/346789. Player was paused afterward.
- **Banner, sound and vibration were not separately certified.** Provider acceptance alone is not substituted for the observed native display/tap proof.

Use `video-notification-identity.json`, `video-owner-observations.json`, `video-tap.json` and `video-playback.json` in the published R2 window evidence. The server's `message323-correlation.json` can now be reconciled against those files without another send.

### Strict journal measurement limits

Both phone stop cases observed actual **strict transaction complete**, then held the application callback before continuation. Same operation and snapshot recovered. The preparation stop request/return was **21:41:12.249–21:41:12.462**; sending checkpoint stop was **21:43:48.843–21:43:48.975**. Package PID was absent afterward.

Five clock samples per case were retained. Best browser/host offsets were−1277.5ms ±1.5ms and−1274ms ±1ms; adjusted emit→controller delays approximately5.4ms and1ms. Controller→stop request was0ms at recorded resolution; stop-command durations212.781ms and131.959ms. These are **instrumented commit-boundary/process-stop measurements**, not natural ungated continuation, hardware power-loss or storage-eviction guarantees. No arbitrary persistence delay or localStorage readback was used as durability proof.

The cancelled operation's cleanup ran automatically on reopen before a new observer attached. Durable absence/no replay are supported; an exact final-delete completion→kill measurement is not. A harness field named `working` read the legacy mirror, not the action module's working representation; its null value was a harness interpretation issue, not proof that the old deletion defect returned.

## 6. Open findings and proposed correction

### Confirmed: C7-R2-LATEST-LATE-LAYOUT / reduced-motion Jump

**Installed status:** FAIL. **Source status:** corrected and locally verified in8d7dac39. **iMac review / replacement installation / revised physical acceptance:** pending.

The earlier explicit Jump fix successfully cancels the old reading anchor. The remaining problem is later row growth: media `load` may precede React's final dimensions. After the anchor is cancelled, the prior ResizeObserver no longer holds the latest destination, and reduced motion has only made a one-time bottom assignment. Normal motion's completion snap covered the measured phone timing but did not protect all delayed-layout orderings.

Only `rora-frontend/src/main/messages/hooks/useMessageScroll.js` changes runtime. The correction retains the latest destination through observed row growth until user takeover, clears it for an older reading restore, and preserves the bounded older-anchor restoration and existing smooth-scroll handling. It also prevents layout-induced scroll events from falsely classifying the latest reader as reading older messages. No backend, journal, native interface, auth or request/response contract changed.

Focused source verification:

- Old runtime: the new delayed-row-growth reproducer fails in **both motion modes**; logs/traces preserved.
- Corrected runtime: **14** affected Chromium history/Back/early-Jump/late-media/user-takeover/edit/older-paging cases pass.
- **2 additional** owner-requested automatic-latest-scroll cases pass, normal/reduced motion, including preserving an older reader when another message arrives. Final unique browser coverage is **16**, not14 plus an additional complete rerun of16.
- **13 contracts**, changed-hook ESLint and runtime diff check pass. No full baseline rerun or new APK.

Required affected physical reruns on an agreed revised candidate: open at latest through delayed media; incoming message while at latest versus older reading; Back/profile/Verse anchor with late media and finger takeover; immediate Jump in both motion modes with the existing **2-second / 2-pixel** bound plus later stability; older pagination and edit-mode Jump exclusion. Preserve other valid R2 results within their scope.

### Unresolved: R-EDIT visibility observation

Owner reported both Save/Cancel hidden until a swipe. The initial helper had explicitly scrolled/refocused the textarea **after** entering edit; its old checks only certified focus, Jump exclusion and horizontal bounds. An initial PASS label in `edit-layout.json` is therefore insufficient for whole-form visibility.

The corrected path lets the real editor autofocus without that extra scroll. `edit-actual-focus-verified.json` records native keyboard cover358px in an832px viewport: keyboard starts474; chat body ends404.29; both buttons occupy328.48–356.83. Those bounds are visible, but the owner did not confirm the corrected screen before PAUSE. No keyboard source fix was implemented. Resume with one normal-path observation and preserve the distinction between a setup artifact and an app defect. If a genuine runtime failure remains, investigate before expanding the repair candidate.

## 7. Safe pause state and operational constraints

Last physical cleanup completed **2026-10-09 22:18:39.098 UTC**:

- Test edit cancelled without saving; media paused; app backgrounded at Android Home.
- Account30's session fingerprint unchanged. Both original draft key/value hashes identical in legacy and durable stores; **zero pending actions**. No storage clearing, uninstall or account switch.
- Temporary observers absent; Fetch interception and WebView motion override removed; no CDP forward. No held callback released and no send during cleanup.
- Wi-Fi/data restored1/1. Animator preference returned to original absence, rather than storing the literal string `null`.
- Native capture ended22:00:04.473; tap observer ended22:08:04.065. Server collector ended at its deadline22:06:14.469;352 polls, process absent per published server closure. No automatic restart.

No development/testing resumed after PAUSE. Today's work is report preparation and read-only receipt inspection. Prior async questions are suspended; a late reply should not silently resume a case. **Never replay0947aa67 or20dcb1ce; do not repeat photo312 or video323.**

## 8. Production, server and iMac coordination

According to the fetched server receipts, API, dispatcher and main website remain on R1 **b4642c052118e47f296f9373b494e0deb673d1ae**. R2's backend runtime is identical and compatible; no API/dispatcher deployment is required for the client repair. The worker retains its unchanged source. This is the server's recorded state, not a fresh production probe by Android today.

Both fetched device installation receipts match R2. iPhone account28 remains a separately coordinated counterpart; Android has not performed or claimed its physical acceptance. The published iMac source review is for **caf423b2**, and its new report should establish whether it has reviewed **8d7dac39** since that publication.

Coordinator actions needed:

| Owner | Next decision / action |
| --- | --- |
| Coordinator | Reconcile all three fresh reports; explicitly resume only the intended scope. Preserve installed R2 while reviewing the proposal. |
| iMac through owner | Review exact8d7dac39 source/tree and focused WebKit latest/Back/late-media/user-takeover behavior. Retain installed app/data. Do not duplicate shared-code edits. |
| Server through owner | Reconcile Android's completed video323 native proof; retain all existing backend protections. Assemble the next combined candidate only after final client source/review agreement. Publish exact new R/C/revision/frontend if a replacement is accepted. |
| Android after resume | Resolve normal-path R-EDIT observation; complete independent camera/accessibility/export checks and explicitly coordinated calls; run affected replacement scrolling checks after an authorized exact-R in-place installation. |
| Coordinator/server | Assess actual runtime differences for release scope. Existing evidence supports client/main-website change only; unchanged API/dispatcher/worker should not be redeployed without a real runtime/configuration difference. Website release remains separately authorized and outside device measurements. |

Automatic deployment guards remain part of the preserved branch contract. Fable remains excluded. Privileged moderation and exact-session/account scenarios remain C7-S. Any replacement install must use the agreed combined R, existing signer and preserved data; a documentation tip or old install receipt must not certify changed runtime. Do not assume an older app can safely read the strict IndexedDB journal during rollback.

Native Main journal results do not certify website persistence, Channel Hub's synchronous dispatch path or broader Verse durability. Those scope limits were also explicit in the iMac review. They require their own acceptance decisions; this Android packet should not be used as whole-product durability proof.

## 9. Receipt chronology and documentation mismatches

These are reconciliation items, not new runtime failures:

1. `server-candidate.json` correctly pins current R2, but retains publication-time “pending installation” fields. Newer Android/iOS install receipts and `coordinator-device-handoff.json` confirm both installations. Do not rebuild because of those historical pending fields.
2. `server-live.json` intentionally describes the R1 production release and historical R1 phone parity. It does not override today's R2 installation receipts or imply that backend R2 deployment is missing.
3. Server video323 correlation still says native proof pending; the later Android checkpoint supplies that proof. Close by matching retained evidence, not replay.
4. Server's open Jump finding predates the published8d7dac39 correction. Keep physical acceptance open while updating the source status to proposal awaiting review.
5. Historical `android-client-ready.json` is C1; use `android-install.json` for installed R2 and `android-repair-source.json` for the new proposal. Source receipt `installed:false` is about the proposal.
6. Older evidence directory `c7-a-20261009-r2` contains **R1** captures despite its name. Actual R2 device cases are in **`r2-window-1`**. Preserve failed harness runs; do not treat every `INCOMPLETE_OR_FAIL` file as an app defect, or every narrow helper PASS as complete physical acceptance.

## 10. Evidence and workspace map

### Coordinator's main reading list

| Document | Purpose |
| --- | --- |
| This report | Current Android reconciliation summary and required next actions |
| [R2 physical-window report](codex-c7-android-r2-window-2026-10-09.md) | Full case ledger, clocks, message identities, failure/harness limits and cleanup |
| [Scrolling repair report](codex-c7-latest-scroll-2026-10-09.md) | Exact source proposal, mechanism, focused verification and affected reruns |
| [R2 installation report](codex-c7-android-r2-installation-2026-10-09.md) | Exact-R build/install/signer/assets and real migration/preflight |
| [Measurement guide](codex-c7-android-r2-measurement-2026-10-09.md) | Strict-completion/callback/controller/kill boundaries and prepared case methods |
| [Pause handoff](codex-c7-android-pause-handoff-2026-10-09.md) | Safely parked state and resume constraints |
| [Current window receipt](../mobile/product-readiness/c7-2026-10-08/android-c7-a.json) | Machine-readable paused case status |
| [Repair source receipt](../mobile/product-readiness/c7-2026-10-08/android-repair-source.json) | Proposed source/tree/review state |
| [Ten-case ledger](../mobile/product-readiness/c7-2026-10-08/android-repair-rerun-plan.json) | Completed subcases and remaining coverage |

Physical evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r2-window-1/`. Source evidence: sibling `r2-latest-scroll/`. Key files include `checkpoint-timing-analysis.json`, `preparation-reselection.json`, `attempt-run.json`, `removal-resume.json`, `lost-response.json`, `media-text.json`, `offline-startup-verified.json`, `jump-reduced-trace.json`, `edit-actual-focus-verified.json`, the video files listed above, `pause-cleanup.json` and `manifest.json`.

| Workspace | Role |
| --- | --- |
| `C:/Users/Joshua/projects/rora-android-testing` | Guarded `android/phase8b-device-testing`; reports, device evidence, receipts and this status report. Not a substitute source for an exact-R build. |
| `C:/rw/c7reconnect` | Guarded `android/c7-reconnect-fix`; clean published repair source/evidence at979b99b1. |
| `C:/rw/c7r2` | Isolated exact installed-R2 source worktree; preserve. |
| `C:/Users/Joshua/Downloads/roraDev/2026-10-08-codex-c7-android/r2-window-1-paused` | Existing owner packet with paused reports/receipts/evidence. |

All existing worktrees and owner edits were preserved. Unrelated local changes remain in `.claude/settings.json`, `docs/parking.md`, `docs/parking2.md`, `docs/parking3.md`, plus the untracked `docs/reports/phase8b-round3-status-and-gap-review-2026-10-04.md`; they are not Android repair changes and were not included in its publication.

**Resume summary:** retain pr-12/R2; reconcile and carry forward successful recovery/video evidence; resolve the edit observation; review8d7dac39; agree any replacement candidate before installation; use fresh readiness for any new measured traffic. No automatic resume or beta-ready claim is made by this report.
