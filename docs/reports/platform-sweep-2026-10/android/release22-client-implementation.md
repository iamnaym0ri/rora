# Release 2.2 client implementation and integration checkpoint

Task `android-incorporate-server`, execution `android-mvx8s8ip-r3n2w`, input #1638 (`3bab45fc-a4d0-44a4-9003-af15b9a73dc7`). Source is this report's containing commit on `android/platform-sweep`. Cumulative client review base: `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab`; carried checkpoint: `391f0d4f`; starting documentation head: `36549a7aeb04d79419364f943ed212485709ffa1`.

Latest correction: `release22-terminal-integration.md` incorporates server9c0e35bd and the ROOM .3 / HUB .2 contracts. The evidence below describes the earlier #1645 checkpoint; the later report governs the current terminal behavior and remaining same-three-binding gate.

## Outcome

The requested shared-client work is implemented and passes the focused suites. This is a **client-work checkpoint**, not the requested green client-source: the guarded ordinary build stops on exactly three changed frontend legal bindings, which the server owns. `legal-binding-request.json` is final and cumulative. It requests those three hashes only; its other fourteen entries carry unchanged satisfied hashes. **BOUND FILES FINAL: yes.** No build guard was bypassed and no candidate or whole-item verification is claimed.

The exact remote server source `3bcc2c8017e6338ce4e90bdb91bbbb353e511a06` was fetched and merged once. Backend, admin, iOS and `shared/legal` contents equal that source; Android authored only shared-client source/tests and Android reports. Migrations 21–24 and earlier records are imported server work, not Android-authored migrations or a schema application. Their release/application requirements remain with the server and owner grant.

## Implemented source behavior

### CS6-PRESEND-1 .2 / PS-SAFE-API-912

- Main DM and Look Into native DM allocate and durably flush the operation at the first attachment, then stage each selected file through its published route. Text, reply and display order stay editable until Send. Send freezes them with the existing stage references under the same operation.
- Each distinct selected attachment occupies an immutable slot. Removing omits its reference; reordering changes reference order; replacement uses a fresh slot. Exhaustion or an explicit expired stage rolls the composing set to a new operation. Duplicate equal files use separate slots. Bare 404, missing durability and an account/scope change do not authorize an upload.
- Stage status is read before upload, including after a lost acknowledgement/reload. The client waits for upload bookkeeping, never an L1/L2 status or completion marker. Typed CS-1 refusal removes only the rejected selection and retains the text/draft; no automatic resend.
- Look Into Channel Hub stages on pick using the existing Hub contract. Its frozen payload includes exact source identities: an old receipt cannot clear a newly edited composer. An uncertain send reads the canonical receipt before considering the exact same action, and only explicit `not_received` permits that replay.
- The native Hub composer now saves attachment identities and receipts durably. Reopening can reuse a verified, unexpired stage without the local file; unknown stages require exact-byte reselection. Source, account and target remain bound. Stage and send persistence failures stop dispatch.
- CS-6 item 2's existing invisible sender projection is preserved. No new checking/review/scanner labels. Native rooms and posts remain upload-at-Send, as explicitly specified by the presend contract; Showcase keeps its existing pre-Work route. No cross-surface stage API was invented.

### CS6-ROOM-RETRY .2 / PS-SAFE-API-912

Both native room consumers (`chatBlock` and `AestheticPhoneMessages`) use the new durable operation engine. The exact fields and file SHA-256 descriptors are flushed before the first keyed multipart send. A lost acknowledgement keeps the operation; Check uses the status route; only the typed `operation_not_found` permits the identical request/key. Held, refused, expired, unavailable, cancelled, bare 404 and network errors never authorize a new send. Cancellation that loses to commit recovers the receipt; it never claims to undo a commit.

Failed original media has Retry when its original source descriptors are available. The replacement refers to the original UUID, requires exact-byte reselection, and cannot delete the failed original before the canonical replacement receipt is validated and flushed. A failed DELETE keeps the receipt for cleanup without another send. Saved pending sends have Check, bounded Retry, Cancel and terminal Dismiss controls. The existing 48px control styles remain. Legacy failed messages for which no byte identity was saved retain Remove only; guessing their bytes would violate the contract. Original descriptor archives are bounded draft records, not permanent pending operations.

### CS6-HUB-RELEASE-RECEIPT .1 / PS-SAFE-API-912

Added the read-only canonical Hub receipt lookup with contract/version/action/destination checks. A held replacement which later releases saves and flushes that receipt before removing its failed original. The old release-2 fallback no longer interprets a boolean `committed` as sufficient or creates another replacement. Refused/cancelled/unavailable/unknown outcomes preserve the recovery record. `not_received` is usable only without a prior known hold or commit. No receipt lookup mutates a composer or sends a message.

### PS-FUNC-IOS-722

Multipart requests now have an upload-progress inactivity deadline (120 seconds, extended only by increasing bytes) and a 900-second absolute bound. Normal non-upload request limits remain unchanged. The deadline respects upstream cancellation, preserves progress callbacks and cleans up timers/listeners. Durable action wrappers no longer abort file uploads at their earlier 30-second outer bound. No transport retry was introduced: existing action/status recovery decides any exact replay. This is a source/fixture correction; the mobile multipart flow has not been physically retested in this task.

### Upcoming policy; carried R3C-4 / Fast Refresh

The owner-granted `UpcomingPolicy.jsx` file SHA-256 `711c38a091abff89be1f88ff69b8475ad04175318ba94c980189ba92f6d70ad0` came from the server source. The renderer now includes matching catalog `interimNotices` immediately after Overview. Sections enter the normal contents/anchor rendering. Kind and document IDs must match; it does not change the underlying catalog, legal acceptance or effective date. Tests render the real component in memory and check the applicable backup correction and exclusions.

The five frontend files from `391f0d4f` are carried byte-for-byte: the R3C-4 Verse one-to-one Settings copy, the extracted `useVerseLeave` hook and its two consumers, and the cp05 executable recovery test. The server's Phase 6 path correction is incorporated and passes all 39 assertions.

## Verification

Evidence is in `evidence/release22-client/`; commands and results are retained. Test dependencies were reused only after exact lockfile equality, in an ignored Git-blob snapshot inside this worktree. No dependency update or install occurred. Node 22 matches CI. The snapshot excludes inherited output/fixtures and uses LF Git bytes, avoiding Windows CRLF-only legal hash mismatches. An initial incomplete snapshot omitted bound historical reports; it was corrected and the final ordinary attempt has **no missing-source finding**, only the three requested mismatches.

| Check | Result |
| --- | --- |
| Focused recovery, stage, room, Hub, timeout, sender projection and legal tests | 236/236 Node tests; contained Hub executable contract suites also pass |
| pipelineReconstructionPhase4 | 63/63 |
| cp05 recovery | 23/23 |
| Command Panel Phase 6 (server-owned correction) | 39/39 |
| Frontend lint, tracked source snapshot | 0 errors, 114 warnings |
| Ordinary prebuild | 17 isolation files clean; 18/18 operations; 9813/9813 freeze checks |
| Guarded ordinary frontend build | STOPPED at legal integrity: exactly axios.jsx, UpcomingPolicy.jsx, nativeAttachmentActions.js |
| Legal integrity | 346/349 match; activationAllowed=false; server manifest unchanged |
| Other writers' product trees | equal incoming server source |
| Authored source whitespace check | clean; imported historical report whitespace is carried unchanged |
| Exact-head GitHub CI | Not asserted green; receipt after push is named in the handoff. Frontend build cannot be green before the binding fold. |

The focused tests use the published hash-pinned ROOM and HUB examples, including wrong identities, expiry, read loss, cancellation races, receipt flush failure and cleanup loss. PRESEND uses its unchanged stage source/receipt contract with generated benign files. Contract file hashes are in `source-integrity.json`. None of these fixtures is treated as a deployment or physical observation.

Two inherited source-pattern assertions were updated, not removed: the legacy room endpoint assertion now follows the real durable operation engine; the direct Hub send census now matches the exact `/messages/send` endpoint instead of mistaking the new read-only `/messages/send-receipts` prefix for a write. Their remaining isolation/authority assertions are unchanged and pass.

## Required next action and limits

Server: apply the three `required` Git-blob hashes in the cumulative binding request, preserving activationAllowed=false; publish the narrow source. Android then consumes only that fold, runs the ordinary build and exact-head CI, and publishes the one cumulative client-source. This is an agent dependency, not an owner action. It blocks candidate readiness, build, independent client review completion and release. No request to bypass the guard.

Independent server contract/security and iMac parity reviews of this new client delta are pending. A16/iPhone keyboard, lifecycle, sender display, native retry and multipart timing remain unverified for these bytes. Legacy room messages without saved descriptors keep Remove only. Existing contracts deliberately defer room/post pre-staging. The unchanged server source still has its independent review/release obligations. No production readiness, install, owner acceptance or seal claim.

## Preservation, scope and reporting

P2: none this turn. I: source implementation and hash-pinned fixtures above. C: local verification above. D: no new distribution/install/deploy. O: coordinator task authorization only; no owner acceptance claimed.

MAIN UI TOUCHED: approved Main DM and Look Into attachment timing/recovery, multipart timeout behavior including the post upload path, and `/legal/upcoming` interim-notice rendering. Cumulative checkpoint also carries the approved R3C-4 Settings copy and unchanged-behavior Fast Refresh hook extraction. Verse room/Hub recovery controls are scoped to their original authority.

Skills used: none this turn. No design skill informed these contract/recovery changes. No device, social action, API call to production, user email, environment change, deployment, migration application, store build or upload. The 12 inherited untracked entries were preserved. All three Vercel deployment guards remain false. Branch remains android/platform-sweep; never main or prod-pin.

PS-3.26 and PS-3.11 remain in_progress at the whole-item level. Source work is implemented; independent review, installed observation and owner acceptance remain separate. PS-FUNC-IOS-722 is fixed-unverified on source, not closed as a phone finding. Read `context.md` for the sole resume point; earlier release receipts and social cleanup must not be repeated.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release22-client-implementation.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release22-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
