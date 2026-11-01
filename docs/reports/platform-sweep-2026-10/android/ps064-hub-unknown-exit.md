# PS-FUNC-WEB-064: explicit exit from an unconfirmed Hub send

Task android-address-contract, execution android-mvxccbdd-jsla2, PLATFORM-SWEEP revision 3. Narrow delta from reviewed client 9259f5cca7720edd81dc495c197dbd99b9c95121. Review #1667 (6608d4f8-810f-4ed4-af8f-8e910ff92a16), report source 349d21aa86928f1cb3d0ba77881d80d388a20fcb. All four input artifact SHA-256 values verified; see evidence/ps064/input-hashes.json. Reviewed server 4f170af99548da92c9e8dbce3335fca5f9ac0375 remains incorporated unchanged. No parity finding on this exact source was supplied.

## Implemented

The permitted **Discard to draft** alternative is provided on all three affected surfaces. Check delivery remains available until the user chooses. The shared explanation states: delivery was not confirmed; the earlier message may still appear; discarding returns the text to the draft; attachments must be picked again before sending as a new message. Discard is local and never claims to cancel server delivery.

- Native Hub: the controller, session, hook and composer expose the choice for dispatched ambiguous failures. An explicit click reads the original receipt once more. A late committed receipt enters normal reconciliation without another send; committed-unavailable remains terminal. For unknown, the saved text/reply is persisted before the action and old stage identities are durably retired. Newer draft text is protected. New Send uses the ordinary composer and a fresh actionKey; selected attachments are staged under that new key.
- Look Into Hub media: a recovery section in the conversation scroll area exposes Check delivery and Discard to draft, including after reload. It restores through the existing durable draft adapter and releases the saved Hub media action only after that draft is saved. Send/check/discard are mutually exclusive. The recovery section is scoped to the current visible thread/account. A late receipt is shown as delivered, refreshes the thread, and keeps the current draft; no duplicate send occurs.
- Failed-original replacement in both Hub and Look Into: an explicit discard restores the text through the owning composer's durable adapter, then removes only the local replacement record. The failed original is left intact. Its existing Remove control is then available and uses a fresh owned-message read and the existing delete route. A fresh replacement or normal composer Send gets a fresh actionKey and fresh stages. A late committed replacement uses the existing receipt-flush-before-original-delete path.

There is deliberately no one-click retransmission shortcut. The chosen alternative is Discard to draft, followed by reselecting files and pressing the normal Send control. No retry, timer, mount, receipt read, discard or reconnection sends a new message automatically.

MAIN UI TOUCHED: approved Look Into Hub media recovery section, draft restoration and failed-replacement recovery. Native Hub composer/replacement controls also change. Existing Main layout/style outside those recovery controls is unchanged. New discard and check buttons have a minimum 48px height/width.

## Verification

PASS on the exact LF product snapshot with Node 22.23.4 and unchanged dependency locks:

- 278/278 focused tests, including 22 new unknown-exit tests.
- pipelineReconstructionPhase4 63/63; cp05-recovery 23/23; Phase 6 39/39.
- Frontend lint: 0 errors, 114 carried warnings.
- Ordinary prebuild/build/postbuild: PASS under check_go(android-build). Prebuild: 17-file isolation, operations 18/18, freeze 9813/9813. Vite and private-plane bundle assertion passed (0 forbidden findings).
- 349/349 bindings match; all 17 cumulative binding-request entries current=required=source. All three Vercel deploy guards remain false. Both lockfiles unchanged.
- Exact-head GitHub CI is captured after push in the handoff. No claim of a combined-release backend/security CI run: that remains an assembly gate.

The first isolated build stopped because a filename filter excluded the required parking-repairs.spec.ts test fixture. That tracked file was restored from HEAD and the ordinary build passed. No source binding or build guard was changed. The protected docs/parking files were never opened.

The new executable tests use the real three controllers with mocked transports and benign generated file bytes. They prove a lost send stays saved without a choice; explicit discard does not send; the next deliberate send uses exactly one fresh action and re-stages under that key; reload preserves the behavior; late committed results never trigger a duplicate; failed storage, changed scope/account, terminal evidence, newer drafts and an in-flight send fail safely. Replacement cleanup is separately exercised both after discard and with a late verified receipt.

Criteria: OWASP ASVS 5.0.0 L2 (pinned 28 Oct 2026); cs6-hub-receipt-2026-11-01.3; cs6-presend-2026-11-01.2; CS-6 sender behavior cs6-send-2026-10-31.3. No contract changes, dependency changes or legal-bound file edits. No iOS/backend/admin/shared-legal edits. activationAllowed remains false. Cumulative legal-binding-request.json stays satisfied and unchanged; BOUND FILES FINAL: yes.

## States and limits

PS-FUNC-WEB-064 proposed fixed-unverified (source + fixtures), awaiting server delta review and iMac parity. It remains in the server's finding register; no duplicate Android finding is created. PS-3.26 and PS-3.11 remain in_progress. All accepted facets of #1667 carry. The two P3 observations outside this verdict are left unchanged.

Implemented, independently reviewed, installed/observed and owner accepted remain separate: this delta is implemented and tested locally; its independent review and physical proof are pending; neither phone has this delta; no owner acceptance is claimed. No device access, install, production read/write/deploy, environment change, migration application, email or social action occurred. SWEEP-SOCIAL ledger delta is zero. Twelve inherited untracked entries are preserved. Skills used: none. Evidence codes: I fixtures, C source/tests/build/CI; P2/D/O none new.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/ps064-hub-unknown-exit.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/ps064/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
