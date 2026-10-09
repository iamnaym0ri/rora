# iOS update 005 — proposed C7 repair review and journal findings

Status: **REVIEW_BLOCKER_REQUIRES_ANDROID_TRIAGE**. The four scoped repairs pass their 21 focused WebKit cases, but an additional early-jump interaction fails. Abrupt-stop persistence remains separately unresolved.

## Scope and identities

Reviewed exact Android proposed source `304b9d1422a7702080cb77315198cd1f681a56d1`, frontend tree `18912a892af9fc0433164c8a7371fbb54f845fdd`, in isolated detached worktree `/Users/josh/Projects/rora-ios-c7-repair-review`. Its base is accepted C `f489267a4a880f18618bd6e473f41e50339fa352`. The installed/live R remains `b4642c052118e47f296f9373b494e0deb673d1ae`, revision1. This review does not designate a new C or R and does not certify a new installation. The proposal is a client branch, not a substitute for server integration preserving the backend repairs.

Only three runtime files changed from C: Protect, MessagesSection and useMessageScroll. All three automatic Vercel deployment guards remain false. Journal implementation and the entire iOS source directory are identical to installed R. No app launch, phone inspection, send, thread read, account switch, installation, signing change or deployment was performed. Existing worktrees and reports remain intact. The isolated review uses the existing locked frontend dependencies via a local ignored symlink.

## Four scoped repairs reviewed

1. Reconnect: the existing coalesced account probe gets a bounded tail of retries after an online event, at 2/5/10-second intervals. It never infers account authorization. Offline/disposal cancels pending timers; active/restricted/anonymous authority remains with the existing session path.
2. Attachment retry: only `attachment_reselect` restores the failed job's `needsFiles` flag. The next Retry opens the attached picker again rather than resending rejected bytes. Operation identity, saved snapshot and byte-descriptor validation remain in place. The attached-input lifetime, live-journal re-read and preparation/queue ownership protections remain intact.
3. Reading position: the existing two-second settling period holds the restored row through late size changes using a temporary row ResizeObserver. Touch/pointer/wheel/scroll keys relinquish the hold. Listener/observer cleanup is present. Route history and loaded conversation retention are unchanged.
4. Edit layout: the jump-to-latest control is suppressed during inline editing and returns after editing ends. The editing API and message text contract are unchanged.

## iOS persistence findings for the Android-led investigation

The current implementation has an observable write-success boundary, but no explicit durable-commit acknowledgement from native storage. This is a source finding, not a new physical iPhone failure or a proved diagnosis of Android's lost operation.

- `src/platform/browserRecovery.js` supplies `globalThis.localStorage` to `createRecoveryStore` on iOS as well as Android. It has no native-platform storage selection.
- `src/platform/recoveryStore.js` writes a complete `{v:1,rows}` document under `rora.recovery.v1` using `setItem`. `put` then re-reads and checks account/key presence. That proves visibility through the same storage interface; it neither waits for a native commit nor compares the full stored operation payload. Quota/unavailable storage returns false. The store preserves unresolved actions while evicting drafts to honor its limits.
- `src/platform/useReliableAction.js` awaits file hashing before calling synchronous `actions.prepare`. Its async wrapper does not add a durable storage acknowledgement. `reliableActions.js` then treats `store.put` as successful preparation, and also uses it for the attempts/sending transition immediately before HTTP POST.
- `MessagesSection.jsx` awaits preparation before clearing the composer and enqueueing; its preparation ownership guard remains correct. The optimistic row is shown before that await, so seeing a pending row alone is not save completion evidence.
- `src/platform/useDurableDraft.js` also uses this same store synchronously, with drafts and actions sharing one document. A restored caption/file reminder with a missing action can be consistent with an older persisted document, but also requires checking all writes/removals and account-boundary handling. It does not by itself identify the failure mechanism.
- iOS `SceneDelegate.swift` creates the Capacitor bridge, adjusts the app hostname/text size and registers TrialAuth/RoraDevice. It does not select a separate journal store. The installed Capacitor `CAPBridgeViewController.swift` constructs the ordinary WKWebViewConfiguration without a custom journal commit path. RoraDevice's registered methods have no journal read/write/flush API. AppDelegate lifecycle methods do not flush the journal. Notification keychain/store work is separate from submission recovery and is not an available journal durability acknowledgement.
- Recovery tests use an in-memory Map storage adapter, and browser recovery fixtures seed/reload browser storage. Those prove state-machine and duplicate-prevention behavior, not abrupt OS process-stop durability. Do not relabel these passing tests as that proof.

Android evidence reviewed without replay: `repick-second.json` records operation `0947aa67` as unknown/attempt1 at 2026-10-09T04:50:08.893Z and force-stop at 04:50:09.116Z. The retained longer-wait comparison `repick-persistence-6s.json` preserved operation `20dcb1ce` after six additional seconds. Both observations remain valid; neither an arbitrary wait nor localStorage readback establishes a reliable durability contract.

For the owner to relay to Android: trace the exact old/new journal documents, operation/state/attempt, account generation, every removal and native storage acknowledgement around the stop. Distinguish a lost persisted write from a later replacement/clear. Server correlation should continue using the existing operation and retained receipt records, without replay sends. If a native interface is required, agree it through the owner before either platform changes it. It must preserve operation identity and snapshot, order preparation/attempt persistence before composer clearing or dispatch, propagate commit failure, and serialize subsequent draft/action writes so a stale write cannot erase an operation. Startup restoration must finish before recovery makes dispatch decisions; an account reset must not allow a late write to revive another account's data. Existing reset semantics are constraints, not authorization to redesign auth.

A reliable correction needs controlled abrupt-stop/relaunch evidence around preparation and pre/post-dispatch boundaries, including same-ID resolution after an accepted response is lost, original-file reselection, and no duplicate accepted message. No iOS native change was made independently. Android retains lead ownership; the actual Android failure mechanism remains unresolved here.

## Affected verification and reruns

Local fixtures use the exact proposed source through `playwright.c7.config.ts`, isolated port4187, no reused server, WebKit, one worker and mocked APIs. Recovery contract checks cover preparation/live-journal/failed-send/cardinality/settlement behavior. Full baseline suites are not repeated. Native Swift code is unchanged and the prior exact-C Swift evidence carries forward; this is not a new physical acceptance claim.

After final Android repair and coordinator integration, verify the new source identities and rerun affected local tests on any changed code. On the revised installed build, the affected physical list is:

- Cold offline launch followed by reconnect, including initial reachability failure; account preserved, recovery bounded, restrictions not bypassed.
- Saved attachment recovery: wrong file refused, Retry reopens picker, original file resumes the same operation, one accepted copy and journal cleanup.
- Abrupt-stop journal recovery at the agreed storage/dispatch boundaries; retained draft, original operation identity and duplicate prevention. Exact native cases depend on the final repair mechanism.
- Back from shared Verse/profile to an older reading position while media regains height; reader touch takeover and older-history behavior.
- Inline edit with keyboard open: Save/Cancel unobscured, Cancel usable, jump control returns afterward.

Existing installation receipts certify only R1. No interim proposal installation is authorized or needed. Live F-MW2 labels, cold-tap U1 and remaining physical Main/media checks stay on the coordinated C7-I checklist; U1 remains a test gap. Incoming video and other unrun cases remain explicit.

## Evidence carried forward and coordination

Per coordinator reconciliation, Android incoming photo312 / operation7cd04a94 / event1917 is closed: matched native notification identity, owner observation, one tap, thread210 and decoded photo. Banner, sound and vibration were not separately certified. No replay is needed. Historical A1 cancellation and iPhone A7 messages307/308 remain closed. Do not recreate A1.

The next combined candidate remains gated on final Android repair source plus iOS review and coordinator agreement. Keep backend fixes and all deployment guards. The owner routes any native-interface decision or genuine blocker; no independent shared-code rewrite or live test window starts from this report.

Evidence directory: `/Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/005-repair-review-evidence/`.

## Focused test results and new blocker route

The 21 existing focused WebKit cases passed (10 history/edit, 4 recovery/re-pick, 7 reconnect), as did all 56 selected recovery contract checks. The first extra early-jump harness had a NaN assertion because its helper did not expose scroller dimensions; that harness error is retained separately and is not a product failure. The corrected harness reads the DOM dimensions directly.

**New local finding: early Jump to latest after Back can be pulled back to the restored anchor.** On exact proposed source, a real Playwright click on the jump button immediately after returning from shared Verse left the viewport 7,515px from the bottom after 2.6 seconds. The existing tests waited past the settling interval before assessing most navigation actions; this extra case exercises explicit user intent during that interval. Full trace and fixture are retained. This is mocked WebKit evidence, not a new live phone observation.

Source explanation: the new scroll handler reapplies `holdAnchorRef` during the settle interval. Its takeover listeners are attached to the scroller, whereas `.main-chat-jump-dock` is outside that scroller. `jumpToBottom` does not explicitly release the restored anchor. Thus the button's scroll and the restoration hold can compete. Android owns the correction; request explicit user jump precedence while retaining late-media anchoring and initial bottom settling. No runtime source was changed for this investigation. Add early jump during restore, including reduced motion, to affected regression/physical checks.

### Completed comparison and disposition

- Corrected normal-motion early-jump fixture: proposal **FAIL**, remaining distance 7,515px.
- Same proposed runtime, reduced motion, two repetitions: **one PASS, one FAIL** (7,515px). Preserve the timing-dependent outcome rather than claiming every tap fails.
- Identical normal-motion fixture on accepted C `f489267a4a880f18618bd6e473f41e50339fa352`: **2/2 PASS**, distance0. This supports regression triage against the changed anchoring behavior; it is not an exhaustive timing study.
- The original NaN assertion is solely a harness error. No other failures were suppressed or recast as passes.

**Owner action:** relay IOS-REVIEW-EARLY-JUMP to Android alongside the separate durability investigation before freezing final repair source. Include explicit early-jump precedence and its regression in the coherent batch. iOS will review the final changed source; do not use this proposal review or old installation receipt as certification for a revised candidate. Existing R1 stays installed/live; no independent runtime correction, native-interface change, deployment or live test was performed.

Full fixture source, commands, corrected logs, original harness-error log and both failed traces are in the owner evidence directory. Published repository evidence contains the small text/JSON results and fixture; traces remain at the absolute owner path above. All test servers exited. No new device collectors/watchers were started.
