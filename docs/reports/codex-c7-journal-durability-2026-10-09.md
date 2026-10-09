# C7 Android repair batch: journal durability and explicit jump

## Disposition and source

**Source repair ready for final iOS review; revised-device acceptance pending.** This batch extends accepted proposal `304b9d1422a7702080cb77315198cd1f681a56d1` on guarded `android/c7-reconnect-fix`. Exact final source and frontend tree are published in `docs/mobile/product-readiness/c7-2026-10-08/android-repair-source.json`; its later documentation head is not another runtime candidate.

Installed/live baseline remains R `b4642c052118e47f296f9373b494e0deb673d1ae`, C `f489267a4a880f18618bd6e473f41e50339fa352`, revision 1, Android **pr-10**. No APK build, installation, signing change, deployment, environment change, migration, account switch or production send occurred in this repair investigation. The local Vite output is a compile check, not an installation artifact. Existing worktrees and owner parking files were preserved.

Incoming photo **312 / operation7cd04a94 / event1917** remains PASS CLOSED. Do not repeat it. Banner, sound and vibration were not separately certified. Previous A1/iPhone A7 proofs remain closed.

## Findings and corrections

| Finding | Disposition | Verification |
| --- | --- | --- |
| Abrupt-stop journal loss, operation0947aa67 | Mechanism reproduced on unchanged A16; corrected in source; revised physical acceptance pending | Native controlled comparison; strict commit gating; failure and process-kill cases below |
| IOS-REVIEW-EARLY-JUMP | Corrected in source; physical rerun pending | Normal/reduced-motion early jumps PASS; media-height anchoring and wheel takeover PASS |
| C7-A-RECONNECT | Prior fix retained | Prior bounded authority-aware reconnect evidence carried forward |
| C7-A-REPICK | Prior fix retained | Same file, wrong file then correct file, online/offline cardinality PASS |
| C7-A-VERSE-ANCHOR | Prior fix retained with explicit-jump correction | Late media height + preserved position + real wheel takeover PASS |
| C7-A-EDIT-OVERLAP | Prior fix retained | Edit controls at reduced viewport PASS |

### Established persistence mechanism

The original journal used synchronous `localStorage.setItem` and same-process readback to acknowledge a submission before clearing the composer and dispatching. That establishes a readable working copy, not completion of a disk commit. Chromium's localStorage implementation schedules delayed commits; the inspected implementation has a five-second default commit delay. This is explanatory implementation evidence, **not a proposed wait**. [Chromium storage source](https://chromium.googlesource.com/chromium/src/+/73b4eac5cb57150a439f00bf3717cdadb52bada3/components/services/storage/dom_storage/local_storage_impl.cc).

Original retained failure: operation0947aa67 was visible in the journal at **04:50:08.893Z**, unknown/attempts1, followed by force-stop **04:50:09.116Z**. After restart, its action was absent; caption and attachment reminder survived in the older draft. The separate operation20dcb1ce survived an additional six-second wait and completed once as message318. The server's `c3afd465` support receipt confirms no retained acceptance/tombstone for0947aa67 and exactly one acceptance for20dcb1ce. Those correlations alone do not prove a storage cause. Neither operation was replayed or assigned a replacement identity in this investigation.

The controlled A16 comparison now reproduces the missing durability boundary:

- Current installed R1, WebView **153.0.8010.57**, own profile, no pending actions or native notifications before the probe.
- Used a separate synthetic localStorage key and IndexedDB database. Established the previous synthetic localStorage baseline independently in the native LevelDB WAL; raw private WAL bytes were inspected only in memory and were not exported.
- Wrote the new synthetic value with strict IndexedDB and awaited transaction completion, then wrote/read back localStorage.
- Acknowledgement **17:33:55.893Z**; force-stop **17:33:56.079Z**, **186 ms** later. On restart, localStorage recovered its **older** value; strict IndexedDB recovered its **new** value.
- The actual journal SHA256 remained `0ad28b2fb9d061124578b87ae3145e089523bfed1e247851dbf2826498a1abf4`, with two drafts and zero actions. Account30, session fingerprint, route and installed entry matched before/after. Synthetic key/database cleanup succeeded; phone returned Home, hidden, with no ADB forwards.
- Evidence: `native-storage-probe-r2.json`; original executable lives on the Android evidence branch at `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/c7-a-20261009-r2/native-storage-probe.mjs`. The unsuccessful first harness capture is retained as `native-storage-probe.json`.

This establishes the persistence gap in the same native storage substrate used by the failing path. It is not a replay or forensic disk trace of0947aa67, and does not certify the new application code on an installed revised candidate.

A separate isolated Chromium145 comparison reproduced loss in **3/3 localStorage** trials and preservation in **3/3 strict IndexedDB** controls after process-tree termination. No Rora endpoint was available to the fixture.

### Implementation

`durableRecoveryStorage.js` adds a native-only committed journal alongside the synchronous working copy. The website retains its existing storage implementation. Native startup hydrates before Auth, draft hooks or recovery readers mount, through `RecoveryStorageGate`.

1. One IndexedDB record stores the existing version1 journal, including an explicit empty/tombstone record. On first use, legacy IDs, snapshots, attempts and states are imported unchanged in a strict transaction. Only successful transaction completion permits hydration/import acknowledgement. Subsequent launches prefer the committed record over stale localStorage, including after deletion/account reset.
2. Working-copy mutations are serialized into strict transactions. Same-turn changes coalesce in a microtask; there is no timer-based persistence workaround. Revision-specific flush waiters resolve only after `transaction.oncomplete`. Concurrent draft/action updates cannot let an older whole-document snapshot overwrite a newer checkpoint within the one native document.
3. `submissionHandle.prepare` finishes file hashing and snapshot preparation, stages the original operation, and awaits its checkpoint before the caller clears the composer. `run` separately checkpoints the attempt before POST. Receipt reconciliation, unknown/failed/confirmed states and acknowledged cancellation/removal are checkpointed too.
4. Unsupported strict durability, abort, quota error, blocked open or bounded timeout fail closed for sends. There is no relaxed/localStorage fallback labelled durable. A timeout does not prove that the transaction never committed: the same operation remains the recovery identity on reopening.
5. The existing live-journal re-read and preparation/queue ownership protections in the overlapping Main recovery effect remain intact. File reselection retains its original descriptor and operation ID. No automatic network retry was added.
6. Cancellation aborts a flight even while its initial checkpoint is pending. Late failure handling re-reads the live row and cannot recreate a removed operation or overwrite a confirmed/removal-pending state. Failed local deletion is not acknowledged as a successful cancellation.
7. Existing account generation checks remain after async checkpoints. Native document transitions wait for the existing boundary's clearing checkpoint before navigation; no auth authority or server contract was changed. If storage itself fails, sends remain unavailable; this is not a promise that a broken disk can persist a clear.
8. Draft flush failure uses the existing unsaved-draft notice. The journal stores metadata, not media bytes or credentials.

Strict durability requests flushing before the complete acknowledgement; it is still a platform durability hint and not a hardware/power-loss guarantee. [Chrome durability explanation](https://developer.chrome.com/blog/indexeddb-durability-mode-now-defaults-to-relaxed), [IndexedDB specification](https://www.w3.org/TR/IndexedDB/#durability-hint).

The iMac's update006, published at `2a5bd02e` on `ios/phase-8b-device-testing`, supports this approach: desktop WebKit strict-complete/process-kill/reopen **3/3**, and request-success-then-abort **3/3**. This is owner-relayed review evidence, not an Android-run WebKit result or physical iOS certification. No native interface is currently necessary. Final iOS review must inspect this implementation and then validate its actual app origin on the agreed revised candidate.

### Explicit Jump to latest

`jumpToBottom` releases the restoration anchor, settle hold, held distance and pending older-page restoration **before** selecting normal or reduced motion. Initial conversation opening re-establishes its normal bottom settle window after the internal jump. Late-media anchoring and pointer/touch/wheel/key takeover retain their previous behavior.

The local pre-fix reduced-motion case reproduced a **7620 px** pullback. The local normal-motion pre-fix run failed earlier at navigation readiness and is not counted as defect reproduction; the iMac's normal-motion negative comparison remains the corresponding evidence. Both corrected cases pass locally, along with late-media anchoring/wheel takeover and edit layout.

## Focused verification

Evidence directory: `docs/reports/codex-c7-journal-durability-2026-10-09-evidence/`.

| Check | Result | Evidence |
| --- | --- | --- |
| Recovery, admission client, native boundaries, failed-send persistence, message reconciliation | **63/63 PASS**, including checkpoint cancellation and failed deletion | `recovery-final-r3.log` |
| Strict journal browser behavior | **12/12 storage cases PASS**; native root gate **1/1 PASS** | `storage-browser-final.log`, `gate-final.log` |
| Late media anchoring, both early jumps, edit layout, four reselection/cardinality cases | **8/8 PASS** | first eight cases in `browser-final-r2.log` |
| Isolated production-module crash cases | **12/12 PASS** before final cancellation hardening; **4/4 final-source PASS**, one of each mode | `actual-journal-final.json`, `actual-journal-final-smoke.json` |
| Actual A16 storage substrate comparison | localStorage update lost; strict checkpoint survived; real data unchanged | `native-storage-probe-r2.json` |
| Isolated Chromium storage comparison | 3/3 loss, 3/3 strict survival | `crash-storage-comparison-r2.json` |
| Changed runtime files ESLint | PASS | `eslint-final.log` |
| Bundled frontend compile, with legal integrity gate | PASS; existing chunk-size warning | `build-final.log` |
| Legal bindings | 306 matched; only Auth/main bindings refreshed after exact-parent comparison | `legal-bindings.json`, `verification.json` |

The crash modes are: kill after preparation acknowledgement before dispatch; offline attempt and restart; server-committed/lost response then receipt resolution without a second POST; acknowledged cancellation/deletion followed by restart. They use the real storage/action modules, a disposable profile and localhost-only synthetic receipts. Every resumed operation keeps its ID and file descriptor. Final lost-response case had one POST before restart, one total POST and one accepted copy. No production sender was involved.

Browser cases include stale legacy import, complete-vs-readback gating, abort, quota, missing acknowledgement/late committed identity, blocked/silent open, unsupported strict durability, future format, account reset during pending checkpoint, deletion tombstone, serialized writes and root hydration ordering. Quota/open failures are injected browser faults, not claims of physical disk exhaustion or a real blocked upgrade on a phone.

### Preserved unsuccessful harness runs

- First desktop probe hit a Windows profile-file lock while reading DevToolsActivePort. The harness now reads the spawned browser's stderr endpoint; incomplete JSON retained.
- Initial lost-response fixture severed the socket before headers, prompting Chromium transport retransmission: two POSTs but one accepted copy. The corrected fixture sends headers/partial body before cutting the response; `actual-journal-lost-reply-r2.json` passes3/3. This initial result is not counted as application duplication.
- `browser-final.log` was interrupted after Vite tried to watch a locked live Chromium profile inside the source tree. Future probe profiles now use a task-specific OS temporary directory. Only the owned failing test process tree was stopped; prior profiles/worktrees were preserved.
- The gate fixture initially imported raw optimized CommonJS ReactDOM as a named export (`createRoot is not a function`). The fixture now uses the actual default export and checks page errors. The successful gate check proves children do not mount before releasing the migration-complete acknowledgement. The two unsuccessful gate logs remain alongside it.
- The first compile targeted a directory beneath an existing `.codex` file and failed `ENOTDIR`; output was redirected to a new task-specific temporary directory. No existing file was replaced or removed.

## Exact affected reruns on the agreed revised candidate

These require fresh installation receipts for the new source; R1 evidence does not certify the repair. Do not silently install during C7-A.

1. **Native startup/migration on Android and iOS app origins:** existing drafts and operation descriptors survive upgrade; hydrate before recovery; reopen after an acknowledged empty journal does not resurrect stale legacy data. Retain signing/container/account data. Exercise available storage and bounded-unavailable handling.
2. **Preparation and attempt checkpoints:** agreed fresh synthetic/harmless submission, terminate immediately after acknowledged preparation and at dispatch/unknown boundaries, reopen, recover exact operation/caption/file reminder, original-file retry, wrong-file refusal then correct reselection, exactly one accepted copy. No arbitrary durability wait. Do not replay0947aa67 or20dcb1ce.
3. **Lost response and deletion:** server-accepted/lost response reconciles by the same operation without another accepted copy; remove before dispatch/while checkpoint is pending produces no later dispatch/resurrection; acknowledged deletion survives restart.
4. **Main send ownership:** one real Send click online/offline; text alongside pending media; refresh/recovery has one row per operation and no lost composer. Preserve both recovery protections.
5. **Cold offline startup/reconnect:** transient reachability after Android online, bounded retries, no logout; native hydration/splash transitions correctly into the existing unavailable screen. Account-switch/reset timing is reserved for the coordinator's C7-S scope.
6. **Back/Verse return:** preserve loaded count, anchor ID/offset during late-media layout; immediate Jump to latest in normal and reduced motion stays at bottom; touch/wheel/key takeover remains effective; older-page landing cannot override explicit jump. Both platforms.
7. **Edit/down button:** real keyboard, Save/Cancel unobstructed and normal down-button behavior returns after edit.

Incoming photo312 remains carried forward. Incoming video, genuine camera/permission/process-death return, TalkBack, actual exported-file existence/opening and coordinated call remain separate uncompleted physical cases. Outgoing315 playback and chooser opening do not substitute for those cases. A4/A8/A9, fresh human moderation and exact-session changes stay server-led in C7-S.

## Scope and remaining dependencies

- The new adapter assumes the established single bundled native document. This is not a multi-tab website journal redesign. Website abrupt-process durability is not certified by this native-only change.
- Main reliable submission preparation/dispatch/removal awaits the checkpoint. Channel Hub shares the backing recovery store, but its separate synchronous controller has not been converted or certified for abrupt-stop durability in this Main-scoped batch. Its existing contract test passed; broad Verse durability remains explicit later scope.
- Strict persistence does not grant storage-eviction immunity or survive intentional clearing/uninstall. Physical performance, actual iOS custom-scheme persistence and revised-build force-stop recovery remain unverified.
- Server preparation `c3afd465` and iOS feasibility/review heads were inspected at the handoff boundary. Server candidate/live receipts still name R1, current and non-superseded. No revised R has been assembled by this track.
- Final iOS source review and coordinator/server candidate assembly are the next release dependencies. All existing backend fixes and deployment guards must be retained; server decides release scope from actual runtime-tree changes.
- For the continuing C7-A incoming-video case, owner reports both phones and unsent website fixture available. A fresh server watcher-ready relay is still required before Android starts its bounded watcher and gives the send cue. No collector is active and no video send was requested. The old photo watch is stopped.

Main/media and beta readiness remain **false**. Source correction, review, installation and physical acceptance are separate recorded states.
