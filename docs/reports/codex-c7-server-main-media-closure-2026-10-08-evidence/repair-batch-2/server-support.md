# C7 server reconciliation and next repair preparation

Incoming **photo312 is closed and carried forward**. R revision1 `b4642c052118e47f296f9373b494e0deb673d1ae` remains installed/live. Four fixes on proposed client `304b9d1422a7702080cb77315198cd1f681a56d1` are accepted for review and the next coherent batch; no new candidate, installation or deployment is authorized or assembled. Current Android evidence head: `3682e79aea832335e7915b05e526e90fc99258a0`. iOS proposal review has now arrived with IOS-REVIEW-EARLY-JUMP; final corrected-source review remains a gate.

## Photo312 acceptance

The existing server chain312 / operation7cd04a94 / inbox1917 / provider182 is now joined to Android's published native event match at04:24:55.233Z. The owner observed one notification and tapped once; the app routed to thread210 and decoded the736×736 photo at04:25:46.852Z, with tap proof completed04:25:53.746Z. Coordinator reconciliation accepts the incoming-photo case. **Do not repeat it.** Banner/sound/vibration were not separately certified. Native appearance/removal events are not two message deliveries.

The saved server watch independently shows unread0→1 after release, then0 at04:25:46.720201Z. Cross-clock sampling is not a calibrated native latency measurement. Window2 ended04:41:30.035Z after305 successful polls; process absent, zero database connections, no restart. `c7-a/window-2/watch-final-*` preserve its complete final evidence. The updated `photo-312-correlation.json` contains native closure, while `photo-312-pre-native-handoff.json` preserves the earlier limited handoff.

## Remaining Android sends: retained records only

One read-only repeatable-read database snapshot at **2026-10-09T17:11:11.350217+00:00** covered all published operation prefixes. No API mutation, replay send or new collector. The following messages are **30→54/thread210**, not incoming video54→30. All times are2026-10-09 UTC. Receipt creation records server acceptance metadata, not an independently measured HTTP acknowledgement or transaction-commit instant.

| Message | Operation prefix | Receipt UTC | Media release UTC | Message / receipt counts |
|---|---|---|---|---|
| 313 | `5af85c66` | 04:36:53.21872Z | — | 1 / 1 |
| 314 | `43d93161` | 04:37:20.088558Z | — | 1 / 1 |
| 315 | `7a348977` | 04:43:29.000825Z | 04:43:33.612605Z | 1 / 1 |
| 316 | `d01b9ddb` | 04:43:29.913908Z | — | 1 / 1 |
| 317 | `457914af` | 04:48:09.429753Z | 04:48:11.988743Z | 1 / 1 |
| 318 | `20dcb1ce` | 04:57:51.870282Z | 04:57:55.689449Z | 1 / 1 |

Every message's keyed request fingerprint matches its operation receipt. Each has one inbox event. Media315/317/318 has one released admission and completed release-outbox row with deliver/reopen_seats/signal_unread effects; no recorded outbox error. Text313/314/316 needs no media admission. Retained edit time for313 is05:06:45.351910Z, matching Android's functional edit evidence. No recipient54 provider row is present; these outgoing cases do not certify native delivery. This retained snapshot does not reconstruct every historical unread transition.

## Durability investigation: server findings for Android lead

**0947aa67:** zero retained messages, receipts and cancellation tombstones for account30. Android's saved row was `unknown`, attempts1 at04:50:08.893Z; force-stop04:50:09.116Z; the action was absent afterward while the draft caption/reminder survived. This is not a confirmed server acceptance or cancellation, nor proof that no request was attempted. Retained absence cannot explain why WebView storage lost the action or rule out a rejected/rolled-back request.

**20dcb1ce:** separate comparison, saved `unknown`/attempts1 at04:54:19.297Z, checked after an additional6 seconds, then force-stopped04:54:25.527Z. It survived; wrong-file refusal and picker reopening were separate behavior. The original-file restart workaround later accepted318 once under the same operation. This is not proof that an arbitrary six-second delay fixes durability. Original failure/comparison evidence paths, Git blobs and SHA-256 hashes are preserved in `android-reconciliation-input.json`, with content-free projections.

Useful server contracts for the Android-led repair:

- The authenticated user, operation kind and **full original UUID** are the idempotency identity. Eight-character prefixes are report labels. A new UUID can create another message even with identical text/file.
- `GET /rora/main/actions/main_message/<original UUID>` reads the committed result, cancellation or typed missing/unavailable outcome. It neither submits nor replays. A404 `operation_not_found` means no committed receipt visible at that read; a request already in flight can still commit. Preserve the original operation when checking/retrying uncertain outcomes.
- The live receipt primary key is `(user_id,kind,operation_id)`. Enabled BEFORE insert guard and AFTER receipt trigger serialize with cancellation through the same advisory lock. Duplicate receipt insertion rolls back the conflicting message insert; the application reads the existing result. There is no separate Main-message operation unique index in the observed catalog; do not claim one.
- Request fingerprints cover canonical body/params and original file metadata/bytes. Changed content under an accepted identity conflicts. Server-reencoded image bytes are not the original retry identity.318's fingerprint matches its receipt.
- A cancellation that wins prevents later insertion; cancellation after commit reports the committed result and does not recall it. No cancellation or privileged session action was performed here.
- The API receipt expiry/cleanup threshold is30days. Local recovery TTL7days and send retry limit1day/six attempts are separate bounds; none authorizes fresh-ID replay. Existing concurrency/contract proofs carry forward.

`recoveryStore.put` currently returns after synchronous localStorage setItem plus a key/account readback. `reliableActions.prepare/save` rely on that synchronous result before composer clearing and POST. That readback is not a native durable-write acknowledgement. If the Android-led correction changes persistence to asynchronous native acknowledgement, all dependent save/dispatch/clear paths and account-generation guards must honor the completion boundary. The smallest correction and actual loss mechanism remain Android's investigation; iOS reviews its corresponding path. This server evidence alone does not distinguish storage flush loss, overwrite/reset or recovery filtering. No shared/native rewrite was made here.

## iOS proposal review received at handoff

Published iOS head `bde7137716032b1a723e02e9289eeebbed8f80f3` reviewed exact304b9d14/frontend18912a89 and preserved installed R1. Existing focused WebKit cases21/21 and recovery contract checks56/56 pass. An additional corrected **IOS-REVIEW-EARLY-JUMP** case fails: clicking Jump to latest immediately after Back to a restored older position leaves7,515px from bottom. Normal motion0/1; reduced-motion repetitions1/2. The identical normal-motion fixture on accepted C passed2/2. The first NaN harness assertion is retained separately and is not product evidence. All traffic was mocked; no physical reproduction or iOS source repair.

The report attributes the interaction to restored-anchor settling competing with `jumpToBottom`: takeover listeners are on the scroller, but the jump dock is outside it and jump does not release the hold. **Owner relay to Android:** include explicit early-jump precedence, normal/reduced-motion regression and physical affected rerun in the same batch as durability. Preserve late-media anchoring and initial bottom settling. No server-side shared-code repair was made; Android owns the correction.

The iOS persistence review corroborates shared localStorage without native journal commit acknowledgement, and asks the Android lead to distinguish lost persistence from later replacement/clear, serializing draft/action writes and guarding account-generation changes if an asynchronous native boundary is introduced. No actual iOS abrupt-stop failure is claimed. Receipt/hash provenance is preserved in `ios-repair-review-input.json` and `ios-input-provenance.json`. **Two client blockers remain; no candidate assembly yet.**

## Source and release preparation

The proposed branch starts from accepted C, not current combined R. Its scoped diff contains exactly three frontend runtime files: `MessagesSection.jsx` (attachment-retry flag and edit jump-control visibility), `useMessageScroll.js` (bounded restored-anchor settling) and `protect.jsx` (bounded reconnect retries), plus three focused browser-test files and documentation. No native, backend, worker, admin, landing, waitlist or legal changes exist relative to C. Android's published negative/final checks are carried; iMac owns the requested independent WebKit review.

The whole branch differs substantially from R's newer backend/safety tree. A future combined candidate must start from R and integrate the final approved client/native delta, preserving F-MW2 and the exhausted-retry admission-state correction. `proposed-client-source-review.json` records the complete R→proposal difference, C→proposal difference, runtime/native tree hashes and disabled Git deployment guards. This is an inventory, not candidate assembly. Current server backend tree still matches R.

For the proposal as it stands, the production runtime change is the **main website frontend**, accompanied by revised phone builds. API, dispatcher, worker, landing and waitlist are unchanged and require no release. Recalculate against the final source: if backend trees remain equal, their actual deployed SHA may stay R while the new combined candidate has a later source SHA. Publish actual service SHA plus verified runtime-tree parity; do not falsely report that an unchanged service was redeployed at the new full SHA. Recheck source bindings and guards during final assembly.

Assembly waits for Android's final durability and early-jump corrections/source/evidence, then iOS review of that final source. Then publish a new combined candidate with full SHAs, obtain new device installation/preflight and affected-case receipts, and return the exact changed-target release through the coordinator. R1 receipts certify R1 only. Affected reruns include reconnect authority/retry bounds, original-file identity/retry, abrupt-stop recovery at the actual persistence boundary, saved reading position/user takeover, edit controls with keyboard, and relevant platform integration. Photo312 and other unaffected valid passes carry forward; no historical send replay.

## Remaining cases and limits

Incoming video54→30 is NOT RUN; outgoing315 does not close it. Android's checking-label refresh for315 and legacy278 Awaiting-review display are carried with their original limits; a fresh human-held admission/reviewer action remains C7-S. Grouped physical camera/permission, TalkBack, actual file export and coordinated call actions remain with the owner; loading-inbox was not separately run. A9 remains preparation-only with original identity/authority/restoration inputs. No automatic deployment, collector restart, migration, configuration change or uncoordinated test traffic occurred. Main/media and beta readiness remain unclaimed.

Verification for this support: all bounded metadata queries completed without truncation; expected message/receipt counts and fingerprints match; current operation index/trigger/lock catalog was read; source/native/guard hashes compared; photo native-event/tap projections checked against exact R; JSON and diff checks passed. Existing tests and release proofs were carried without replaying live cases.
