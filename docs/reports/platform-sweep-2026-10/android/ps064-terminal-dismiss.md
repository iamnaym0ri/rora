# PS-FUNC-WEB-064: terminal saved Hub records

Task android-address-contract, execution android-mvxd86tx-q53u1; PLATFORM-SWEEP r3, 1 Nov 2026. Input server review #1671 (59057cbe-30fc-4c34-ae27-5e08db157175). Source is this containing commit, one delta from 6ea5dd583ebabb511844596b97e3afc6d2c2ad83. Server 4f170af9 remains incorporated unchanged. All four input artifact hashes at 26b30102 were verified (evidence/ps064-terminal/input-hashes.json).

## Result and scope

PS-FUNC-WEB-064 is proposed fixed-unverified on source and fixtures. The server's accepted unknown-delivery exit carries forward. This delta adds local Dismiss to terminal saved records on native Hub, Look Into Hub media and failed-original replacement (shared native/Look Into hook). It also includes the coordinator-authorized P3 Dismiss for an expired room operation. No contract or backend change.

Dismiss performs no transport request, send, stage, cancellation or server deletion. It retires the local action and stage identities durably. A subsequent ordinary Send has a new action key and re-stages its files. The failed original remains until the user separately chooses Remove, which retains its current owned-message check.

- `committed_unavailable`: show "This message is no longer available."; hide the unavailable saved content; do not restore it to a draft. A newer draft stays intact.
- `cancelled`, `refused`, `content_refused` and typed file refusals: restore unsent text and reply to the owning draft before deleting the record. A conflicting newer draft or failed draft persistence prevents dismissal. File selection must happen again. A stage-only refusal leaves the current unsent draft alone.
- Unknown, held, readable committed, in-flight, wrong-account, wrong-scope and failed-storage cases cannot use terminal Dismiss. Unknown keeps the previously reviewed explicit Discard to draft path and its last status read.
- Native terminal held-text decisions survive reload as terminal, instead of reverting to a waiting state solely because their old held metadata remains.
- Look Into checks a known terminal state before comparing a new draft with the frozen old payload. It no longer falsely describes that terminal result as unconfirmed delivery.
- An expired room operation can be dismissed locally. Unknown room operations retain their existing status-first recovery; expiry does not authorize an automatic resend.

## Implementation evidence (C)

- `rora-frontend/src/blocks/features/channel-hub/runtime/send/hubTerminalRecovery.js`: finite terminal predicate and safe copy.
- `.../send/reliableSendController.js`: canDismiss, durable dismissTerminal, reload classification; session/hook/frame expose the action with a 48px button.
- `rora-frontend/src/main/messages/lib/composingHubAttachments.js`: serialized terminal dismissal, terminal-before-payload check and file refusal preservation. `HubComposerRecovery.jsx` renders the terminal row and Dismiss in place.
- `.../send/channelAdmissionRetry.js`: local dismissal before any recovery transport; `useChannelFailureRecovery.jsx` offers it on the failed row and saved replacement, then exposes the separate original Remove.
- `rora-frontend/src/platform/roomOperations.js` and `useRoomFailureRemoval.jsx`: expired-row local clear and Dismiss; in-flight clear refused.

## Verification (I / C)

The focused tests run the real controller/services with mocked transport and generated benign files. There are 30 added tests: each Hub terminal class, fresh action/stage identity afterwards, reload, zero transport calls during Dismiss, original removal only after a separate choice, actual held and in-flight negative controls, scope/account/draft/storage failures, stage-only refusal, and expired-room local dismissal. Existing unknown and late-commit tests remain unchanged.

Verification receipt: `evidence/ps064-terminal/verification.json`. Node 22.23.4; ordinary build in the existing isolated snapshot with the exact frontend and backend locks. 4,014 tracked frontend/shared/backend-test/script files matched the working tree before verification; changed/new product hashes are recorded. No fixture installation.

Final local checks passed (see receipt): focused 308/308; pipelineReconstructionPhase4 63/63; cp05-recovery 23/23; Phase 6 39/39; lint zero errors (114 inherited warnings); ordinary guarded build and postbuild private-data-plane assertion. The first lint pass caught one missing cause on a rethrown error; it was fixed without relaxing the lint rule. Exact-head CI is recorded in the handoff after push; this pre-push document does not claim its outcome.

## Boundaries and remaining work

Independent server delta review, iPhone parity and release verification remain pending. No phone access, install, production read/write, deploy, environment change, email or social action occurred. No source/fixture result is an installed/live claim. PS-3.26 and PS-3.11 remain in_progress. Server owns finding 064; no duplicate Android finding was created.

MAIN UI TOUCHED: approved Look Into Hub terminal recovery and expired native-room recovery now expose Dismiss in place. Native Hub uses the same decided recovery behavior. No unrelated Main changes.

BOUND FILES FINAL: yes. 349 bindings match; the existing 17-entry cumulative legal-binding request remains current. No bound file changed; activationAllowed=false. Backend, admin, iOS native, shared legal and lockfiles unchanged. All three Vercel deployment guards remain disabled. Twelve inherited untracked entries preserved. Skills used: none.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/ps064-terminal-dismiss.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/ps064-terminal/
