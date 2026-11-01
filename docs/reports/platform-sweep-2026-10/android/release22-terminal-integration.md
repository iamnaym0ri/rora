# Release 2.2 corrected-contract integration

Task `android-incorporate-server`, execution `android-mvxa0v4p-k1il6`, input #1648 (`51c5b366-a02c-4925-83fb-bbe2ffbe2408`). Previous client `969d72ad5b5fbd602c188599a13fcbc2f35125f1`; exact incoming server `9c0e35bd546119a7121a71c249f406db1f63ac47`. Cumulative client review base remains `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab`, with the five frontend files from `391f0d4f` retained exactly. Source is this document's containing commit on `android/platform-sweep`.

## Result and remaining gate

The corrected server source is incorporated once, without conflicts. The client now consumes ROOM-RETRY `.3` and HUB-RECEIPT `.2`; PRESEND `.2` is unchanged. All three contracts are checked against the exact server Git blobs. Their hashes, exact lockfiles, preserved source trees and verification results are in `evidence/release22-terminal/verification.json`.

This checkpoint publishes **changes-required / contract-request**, as instructed by the coordinator. The ordinary build still stops only on the same three frontend legal bindings published in #1645. Incoming #1648 refreshed its three server bindings but reports the older 15-entry Android request. The current request has 17 entries: fourteen satisfied and three requiring the server fold. No new bound file changed in this turn. **BOUND FILES FINAL: yes.** Android did not edit the legal manifest or bypass its check; `activationAllowed=false`.

The server must apply only the required hashes for `axios.jsx`, `UpcomingPolicy.jsx` and `nativeAttachmentActions.js` in `legal-binding-request.json`, then publish the narrow source. Android will incorporate that correction, finish the ordinary build and exact-head CI, and publish the one cumulative client-source. This is an agent dependency, with no owner action needed.

## Implemented delta

- **Room status / PS-SEC-API-725 client integration:** the exact `.3` `410 operation_committed_unavailable` response is accepted only with `committed=true` and the saved operation ID. Its minimal body has no message content or receipt. The client durably keeps the terminal outcome, displays “This message is no longer available,” and never resends or issues cancellation after it, including on reload or after a later absent status. A wrong/missing operation ID or unknown authority remains unknown and permits no write. The normal saved draft has an explicit local Dismiss; an unavailable replacement keeps its original and recovery record, with no retry or cleanup action because it has no canonical replacement receipt. The ordinary receipt-before-delete path is unchanged.
- **Hub status / PS-FUNC-API-726 client integration:** the transport accepts `.2` and its `committed_unavailable / message_deleted` response. `410 CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE` is a definite terminal outcome. The native composer checks the canonical receipt before recovery; unknown status, an unreadable tombstone table or a future contract version cannot permit a resend. The terminal view says the message is unavailable rather than “not sent.” Retry and revise stay disabled across reloads. Look Into composing attachments and failed-message replacements retain the same terminal evidence. No invented receipt, replacement message or original deletion follows a terminal outcome.
- **Carried unchanged:** Main/Look Into/Hub staging on selection, immutable slots and exact-source recovery; native room keyed send/status/cancel/replacement; the 722 progress-aware multipart timeout; upcoming interim notices; R3C-4 Settings copy and Fast Refresh extraction. Read `release22-client-implementation.md` for that cumulative implementation.

The server's R1/R2/R5 fixes and migrations are imported unchanged. Android neither authored nor applied a migration and does not issue an independent backend verdict. Backend, admin, iOS and legal trees equal the incoming source. Other writers retain their verification and release responsibilities.

## Verification

Node 22 and the unchanged exact-lock dependencies were reused in the existing ignored LF Git-blob snapshot. No dependency install or update occurred.

| Check | Evidence |
| --- | --- |
| Focused client suites | 244/244 initial full run, then final room/Hub subset 58/58 including one additional terminal replacement case; 245 distinct cases covered |
| Recovery boundaries | lost ACK, minimal terminal response, wrong/missing identity, lost durability, reload, deleted Hub message, unknown version/tombstone failure, no second write and no original deletion |
| pipelineReconstructionPhase4 | 63/63 |
| cp05 recovery | 23/23 |
| Server-owned Command Panel Phase 6 | 39/39 |
| Tracked frontend lint | 0 errors, 114 inherited warnings; final changed files 0 errors, 0 warnings |
| Guarded ordinary build | `check_go(android-build)` GO; prebuild 17 isolation files, 18 operations and 9813 freeze assertions pass; legal check stops at exactly the three requested bindings |
| Legal source verification | 346/349; all required hashes unchanged from #1645; activation false |
| Preservation | all three Vercel guards false; peer product trees equal incoming source; five carried checkpoint files exact; 12 inherited untracked entries preserved |

The final small UI control changes were linted after the full lint run; their engines were covered by the final 58 tests. The build cannot validate bundling until the binding fold and must be rerun then. One local lint invocation used a duplicated path, failed to locate ESLint, and was corrected; the final changed-file invocation passes. No failed check is presented as passing. Exact-head GitHub status is read after push and reported in the handoff; all-green is not claimed while this build gate is unresolved.

## Status, scope and limits

PS-SAFE-API-912 and client integration of 725/726 are implemented on source and fixtures, **fixed-unverified for release**. PS-3.26 and PS-3.11 remain in_progress. This does not close the server's 725/726 findings or claim an independent client review. 722 remains fixed-unverified on source; physical multipart behavior has not been rechecked. No release 2.2 client is installed. Owner acceptance is not claimed.

An unavailable replacement cannot provide the canonical receipt needed for original cleanup: the client retains the record and original instead of guessing. Legacy room messages without saved byte identities continue to offer Remove only. Native room/post presend remains outside the published contract. All device, independent review, deployment, store and seal obligations carry.

P2: no phone observations. I: source and hash-pinned fixture tests. C: checks above. D: no distribution, installation or deployment. O: task authorization only, no acceptance.

MAIN UI TOUCHED: approved Look Into Hub terminal recovery wording/handling; native Verse room and Hub recovery also changed. The cumulative approved Main changes remain those documented at #1645. No unrelated Main layout, controls or appearance changed. Skills used: none. SWEEP-SOCIAL ledger delta: none. No phone access, production write, environment change, social action, user email or store action.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release22-terminal-integration.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release22-terminal/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
