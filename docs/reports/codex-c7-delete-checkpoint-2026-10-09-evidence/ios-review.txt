# iOS update 007 — final Android repair source review

**Disposition: BLOCKED — IOS-REVIEW-DELETE-CHECKPOINT.** The exact frontend passes all 36 supplied focused WebKit cases and 63 selected contracts, and fixes IOS-REVIEW-EARLY-JUMP locally. A failed deletion checkpoint can erase the operation from the working copy without deleting its durable copy; a second removal then returns none. This needs Android correction through the coordinator before candidate assembly. No shared source was rewritten and no phone activity occurred.

## Source and acquisition

- Exact reviewed source: `fbcc339470634ec16e63d8c65810fe6a70dbcc69`.
- Verified frontend Git tree: `0af69dc6af60398303c65d80261fd666a7bc848e`.
- Pinned documentation head: `b217a27f0d0c2f400be68d08c7680a3fc1808e07` on `android/c7-reconnect-fix`.
- Reviewed the pinned `android-repair-source.json`, durability report and sibling evidence, including final production-module crash receipts, native substrate comparison, verification hashes and preserved failed harness runs.
- Git SSH access was rejected for both existing iMac identities. Used the authorized GitHub connector to read the pinned commit patch and documentation. Applied the patch to isolated base304b9d14 at `/Users/josh/Projects/rora-ios-c7-final-review`. Its Git index produces the exact supplied frontend tree; all ten runtime SHA256 hashes in Android's verification receipt also match. This is an exact frontend reconstruction, not a claim that local HEAD has advanced to fbcc3394. Local HEAD stays304b9d14 and the index contains the fetched repair. Additional local test fixtures do not modify the runtime.
- No backend or iOS-native changes in this repair patch. All three deployment guards remain false. Source proposal304b9d14 is superseded for review; installed/live R `b4642c052118e47f296f9373b494e0deb673d1ae`, revision1 is not superseded by this source review.

## Concrete blocker: failed durable removal

**Affected source:** `rora-frontend/src/platform/reliableActions.js:32` (`removeSaved`), `:143` (`cancelOperation`), with the adapter's working-copy-before-commit behavior in `durableRecoveryStorage.js`. Main's caller `MessagesSection.jsx:3159` awaits removal without catching its new persistence rejection; the confirmation callback at4688 discards the promise.

Reproducer uses the exact storage/action modules in disposable WebKit, not a mocked replacement implementation:

1. Import a synthetic draft, prepare operation `synthetic-operation` with original caption/file descriptor, and await its strict checkpoint.
2. Clear and checkpoint the draft, matching the state after successful preparation. No HTTP send occurs.
3. Inject an abort into the next real IndexedDB readwrite transaction, then call `cancelOperation` on the unattempted operation.
4. Observe `operation_storage_unavailable`, but `actions.get` is now null and the working draft is empty. Calling cancellation again returns `{state: "none"}`.
5. Reopen the same browser-origin database: the original operation returns as `pending`, attempts0, with original caption/descriptor. The durable deletion never happened.

The observed error says “Your draft is kept” despite the empty draft. The first failure is not falsely acknowledged as success, but it destroys the live operation handle; the next call can report none while the durable operation still exists. A caller can drop its visible row after that none result, and the pending operation can reappear on later startup. The reproducer establishes the live/durable mismatch and repeated-removal result; it does not claim a production send or duplicate actually occurred.

Android's supplied failed-deletion contract mocks `store.remove` returning false. It does not cover the different failure boundary here: synchronous removal succeeds, then strict flush fails. The supplied positive acknowledged-deletion test remains valid.

**Required outcome for Android:** failed or uncertain removal must preserve an actionable same-ID/snapshot representation, avoid turning a failed checkpoint into a subsequent none/success path, and surface a truthful recoverable error at Main's removal UI. Preserve existing cancellation ordering, server tombstone/commit distinctions, and account-generation boundaries. Do not fix this by inventing a new ID, silently retrying a send, or reporting deletion before the checkpoint. Handle late completion without resurrecting or falsely discarding intent. Correction and source ownership remain Android's; no local shared-code patch was made.

## Update006 criteria review

| Criterion | Exact-source finding |
| --- | --- |
| Transaction acknowledgement | Strict readwrite option checked; revision waiters resolve only from transaction completion. No request-success or localStorage-readback acknowledgement. PASS in focused WebKit. |
| Startup hydration | Root gate wraps Router/Auth. Normal startup waits for hydration/import; false readiness releases the gate into an app whose persistence fails closed, avoiding an endless splash. Additional blocked/aborted startup fixtures keep typed text and show the unsaved-draft notice. |
| Legacy migration | First import commits the unchanged version1 journal before working-copy hydration. Committed `current` record, including null/empty tombstone, prevents stale legacy resurrection. Unknown future format is preserved/refused. PASS local cases. |
| Mutation serialization | Single-document revision/drain queue serializes strict checkpoints and coalesces same-turn writes without a timed wait. Overlapping draft/action cases preserve newer state. No multi-tab website claim. |
| Timeout/late completion | Bounded open/transaction waits fail closed; adapter remains failed in that document. Lost completion acknowledgement test sends nothing and restores the same committed ID after reopen. Error recovery requires considering a possibly committed operation, not issuing a replacement ID. |
| Cancellation/deletion | Success cases checkpoint deletion, abort pending dispatch and prevent late flight overwrite. **BLOCKED** on post-removal checkpoint failure described above. |
| Account generation | Guard checks after async persist prevent stale dispatch. Boundary reset serializes clearing and next-account draft; Auth waits for flush settlement before replacing the document. A failed disk cannot certify durable purge; no new auth authority is introduced. |
| Original operation/media identity | Snapshot hashing precedes prepare, original ID/state/attempt/descriptor survives migration and timeout; attached picker and wrong-file refusal retain identity. Both recovery ownership guards remain intact. |
| Storage failure intent/feedback | Abort/quota before dispatch preserves the draft and refuses POST; draft hook emits the existing unsaved notice. **Removal failure does not satisfy this requirement.** |

The website retains the old storage implementation. The async reliable-action API remains compatible with the Main comment callers in FeedSection and SavedContentFocusOverlay: both already await submit and catch errors before clearing text. These source checks do not certify every comment/Verse physical flow. Synchronous `clear`/`discard` retain their signatures and must not be interpreted as durable deletion acknowledgements. Channel Hub keeps its synchronous dispatch controller and store calls; its existing contract passes, but this repair does not make its dispatch await a strict checkpoint. **Broader Verse/Channel Hub durability and website durability remain explicit later acceptance items.**

## Verification and evidence boundaries

- **63/63 Node contracts PASS:** recovery, media admission client, native boundaries, failed-send persistence and reconciliation.
- **36/36 supplied WebKit cases PASS:** 12 history/edit cases including both early-jump motion modes, 4 reselection/cardinality cases, 13 storage/root-gate cases, and 7 reconnect cases.
- **Additional blocked-open and aborted-migration gate/draft-feedback cases: 2/2 PASS.** The initial harness reset the synthetic account after the hook captured its generation, causing the hook correctly to reject a stale mutation. Corrected the fixture ordering; no application code changed. Retained that initial log separately.
- **Additional deletion checkpoint case: FAIL**, reproduced twice while running the additional suite. Zero sends; original operation restores after reopening. Retained failing trace and executable fixture.
- Supplied early-jump repair releases anchor/settle/older-page ownership before both motion paths; initial open restores its bottom-settle interval afterward. **IOS-REVIEW-EARLY-JUMP is closed for this exact source's desktop review**, with physical rerun pending. Late media anchoring and real wheel takeover pass.

Tests use isolated localhost Vite ports4187 and4188, server reuse disabled, WebKit with mocked APIs or blank module fixtures. No installed iPhone test, real account switch, message, recipient-thread read, native collector, install, archive or deployment occurred. iOS-native source is unchanged, so prior Swift evidence is carried forward rather than repeated. Desktop IndexedDB tests do not certify actual iOS custom-origin force-stop durability, physical keyboard layout or touch behavior.

Android's native substrate comparison and production-module crash receipts are carried as Android evidence, not iOS-run proof. Physical revised-build tests still require the coordinator's candidate/install stage and named window. Existing installation/live receipts certify only R1.

## Owner handoff and remaining reruns

Relay **IOS-REVIEW-DELETE-CHECKPOINT** to Android before freezing final repair source. Continue independent preparation without replacing R1. After a correction, review the actual new source and rerun failed-removal, repeated-removal, timeout/late-completion, cancellation-in-flight and account-boundary cases plus the affected Main feedback path; carry unchanged valid passes forward with verified source equivalence.

The revised physical list remains: native hydration/migration; immediate-stop prepare/attempt recovery; original-file reselection and same-ID receipt reconciliation; cancellation/removal including checkpoint failure; one Main send row and text alongside pending media; cold offline reconnect; Back/late-media/explicit Jump in both motion modes; edit controls with a real keyboard. Physical app-origin iOS storage proof is pending. Website/Channel Hub broader durability, incoming video and other unrun Main/media/Verse cases remain uncertified.

Photo312 / operation7cd04a94 / event1917 stays closed per coordinator, without separately certifying banner/sound/vibration. Carry historical A1 and iPhone A7 forward; no replay. Cold-tap U1 remains a physical test gap. This BLOCKED receipt does not authorize a build, installation, replacement candidate or live test window.

Owner evidence: `/Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/007-final-review-evidence/`.

## Main UI fault-path confirmation

A second fixture drives the real Main failed-message removal handler with the native adapter enabled in a mocked browser session. After a mocked successful server cancellation, the deletion's real IndexedDB transaction is aborted. Observed: working journal `{v:1,rows:[]}`, zero message sends, an unhandled rejection saying the submission cannot be saved, and **no visible storage/removal failure feedback**. This independently confirms the missing rejection handling at the Main callsite, in addition to the unattempted-operation module reproducer.

The fixture forces only adapter selection in the served module to avoid native plugin calls; it does not patch persistence or removal logic. Its initial attempt could not pointer-click the action summary because another row element intercepted the click; the corrected fixture invokes that summary's DOM click, then uses the actual menu and confirmation handlers. This is handler/feedback evidence, not physical pointer/layout certification. The initial pointer log is retained as a harness limitation, not a new candidate blocker.

Publication uses the connected GitHub API because local SSH access is unavailable. Only documentation/receipt/evidence paths on the guarded iOS branch are published; source, installed app and local review reconstruction are preserved.
