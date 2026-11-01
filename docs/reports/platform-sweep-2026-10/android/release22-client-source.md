# Release 2.2 cumulative client source

Task android-incorporate-server, execution android-mvxbfgoo-6oe88; input #1657 / 80fb2442-48b6-4c88-8a99-3902eb7fe141. Source is this report's containing commit on android/platform-sweep. Review the cumulative client delta from cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab, including checkpoint 391f0d4f. The immediately preceding client is a9f0430167c925f5281dff0b3f86a16d86afc026 (#1651).

## Outcome and source identity

The cumulative client passes the ordinary guarded build, the focused tests, and lint. The three legal binding mismatches are closed by the server's exact fold. The source is eligible for client-source once all applicable push CI jobs pass on its exact head; the handoff supplies those immutable run URLs and conclusions. Independent contract/security review, iPhone parity and subsequent authorized device verification remain separate gates.

Fetched and incorporated server 4f170af99548da92c9e8dbce3335fca5f9ac0375 once, a clean delta from the already incorporated 9c0e35bd. All five supplied artifact hashes were verified, including server context at d83e5e096f3c9e681f6354b1e035dd57010915ee. Backend, admin portal, iOS and shared/legal product trees equal the incoming source. Imported migrations are server-authored release records; Android neither authored nor applied a migration.

All 349 legal source bindings match the indexed Git bytes. All 17 entries of legal-binding-request.json now have current=required=source. No bound file changed in this turn. BOUND FILES FINAL: yes. activationAllowed remains false. Both lockfiles are unchanged. All five frontend files from 391f0d4f, including R3C-4 and the Fast Refresh correction, are byte-identical.

## Contract changes in this turn

ROOM-RETRY .4: status and send receipts retain the server's actual message projection and its moderation metadata. The recovery display uses that projection, never the original saved text when content has been removed or stripped. A minimal 410 committed-unavailable result remains durable terminal evidence without a fabricated readable receipt or permission to resend, cancel or delete an original. Eight projection tests cover send/status for removed_notice, stripped, under_review_notice and normal owner content. Additional tests cover empty projection and terminal recovery text. The existing replacement receipt flush-before-delete boundary remains intact.

HUB-RECEIPT .3: an absent receipt/tombstone is unknown, including for a message deleted before tombstones were deployed. Lookup never authorizes same-key replay. The transport requires exactReplayAllowed=false and rejects the reserved not_received state. Native Hub, Look Into Hub and failed-message replacement recovery preserve their exact saved actions and never resend on unknown. A failed original is retained until a valid canonical replacement receipt is saved and flushed. The native recovery button says Check delivery after dispatch; the replacement recovery does not offer Retry after its action has been frozen. Before-send staging recovery retains its existing exact-byte rules. Known terminal deletion remains terminal across reloads.

The older same-key resend test expectations were replaced with no-resend assertions because contract .3 explicitly removes that authority. No checks were silently retired. The detailed expectation changes and pinned fixture hashes are in evidence/release22-candidate/contract-adaptation.json. All test inputs are benign generated data or mocked responses; no live requests or social actions occurred.

## Cumulative implementation carried

The earlier implementation and terminal-integration reports retain the detailed source trace. This report overrides their older Hub not_received/replay descriptions and their legal-gate stop:

- CS6-PRESEND-1 .2: allocate/save the operation at first attachment, stage each pick on Main DM, Look Into and native Hub, freeze text/reply and ordered stage references at Send, retain exact-source recovery and account/target ownership. No scanner progress state is shown. Native room/post prestaging is outside the published .2 contract.
- Native room keyed sends, status, cancellation, replacement and durable receipt-before-original-delete handling; legacy failures without saved byte identities remain Remove only.
- Hub release receipts resolve held replacements without duplicate sends or speculative cleanup.
- PS-FUNC-IOS-722: multipart progress resets a 120-second inactivity deadline, within a 900-second absolute bound; status-first recovery remains responsible for any permitted retry. No blind transport retry.
- /legal/upcoming carries the owner-granted711c38a0 file plus matching interim notices after Overview, with contents/anchors and applicability filtering. R3C-4 and Fast Refresh fixes carry unchanged.

## Verification

All local checks use Node22 and an LF Git-blob snapshot within this managed worktree, with dependencies from the exact unchanged locks. check_go(android-build) returned GO for this execution before the ordinary build. No guard was disabled.

| Check | Result |
| --- | --- |
| Focused recovery, stage, room, Hub, timeout, sender projection and legal tests | 256/256; embedded executable contract checks also pass |
| pipelineReconstructionPhase4 | 63/63 |
| cp05 recovery | 23/23 |
| Command Panel Phase 6, server-owned corrected path | 39/39 |
| Frontend lint | 0 errors,114 warnings |
| Ordinary prebuild | 17 isolation files clean;18/18 operations;9813/9813 freeze |
| Ordinary Vite build and postbuild | pass;94 text assets,9450369 bytes;0 forbidden bundle findings |
| Legal source integrity | 349/349; activationAllowed=false |
| Lockfiles, other writers' product trees,391f0d4f checkpoint | unchanged as recorded in source-integrity.json |
| Exact-head CI | Handoff records all applicable push jobs after push; not inferred from an earlier commit |

The imported server test has one inherited trailing blank line. Android-authored source has no whitespace error. Vite retains its existing large-chunk and mixed dynamic/static import warnings. Those warnings and the 114 lint warnings do not claim a clean-warning baseline.

The public-schema-exposure CI job is intentionally skipped on role-branch pushes; this task does not read production. Full backend/security/disposable-database release suites run on the combined server *-r branch under the existing workflow policy. Their final combined-tree gate belongs to release assembly and is not replaced by this client candidate.

## States and limits

PS-SAFE-API-912 client work is implemented and fixture-verified; whole item PS-3.26 remains in_progress pending independent review, device proof and server rolling-rescan owner gates. PS-FUNC-IOS-722 remains fixed-unverified as a physical finding. PS-3.11 remains in_progress. Android does not close server725/726 on client evidence. No owner acceptance or production readiness is claimed.

An unresolved dispatched Hub action stays saved for Check delivery; this contract does not permit automatic same-key replay or silent conversion into a new action. A new-key manual-send workflow is not introduced here. Room/post prestaging and missing legacy source descriptors retain the stated limits. Neither phone has this 2.2 candidate installed.

MAIN UI TOUCHED: approved Look Into Hub recovery now preserves unknown sends without replay. Cumulative changes also include approved Main DM/Look Into attachment timing and recovery, multipart upload deadlines, upcoming interim notices and R3C-4 Settings copy. Native room recovery preserves moderation projections; native Hub recovery says Check delivery. No unrelated UI change.

P2: no physical observation. I: source and pinned fixtures. C: checks above. D: no install/deploy/distribution. O: task authorization only. SWEEP-SOCIAL ledger delta:0; no phone access, user email, production write/read, environment change, migration application or store action. All 12 inherited untracked entries remain. All three Vercel deployment guards remain false. Skills used:none; no design skill applied.

Next: server reviews the cumulative client contract/security delta; iMac reviews parity, carrying accepted facets. Coordinator schedules the remaining authorized physical proof and assembly only after review. Read context.md first in a fresh session; do not repeat old device cleanup or the binding request.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release22-client-source.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release22-candidate/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
