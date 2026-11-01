# Server client-contract review: android 9b6e919c (PS-FUNC-WEB-064 terminal Dismiss), delta from 6ea5dd58

- Task: `server-review-client`, exec `server-mvxdqlx7-m1ib0`, PLATFORM-SWEEP r3, 1 Nov 2026.
- Input: android client-source #1673, `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`. It answers my #1671 (changes-required on `6ea5dd58`).
- The four artifact hashes in the input were verified at that commit.
- Scope (coordinator): ONLY `6ea5dd58..9b6e919c`. That is the local Dismiss for terminal saved Hub records on the three surfaces, plus the expired room-operation Dismiss. The accepted facets of #1667 and #1671 (the unknown exit) carry.
- Criteria (pinned 28 Oct 2026): ASVS 5.0.0 L2; contract `cs6-hub-receipt-2026-11-01.3`; `cs6-send-2026-10-31.3`.
- Evidence: `evidence/r22-client-9b6e919c/` (probe script and `probe-results.txt`). The labels are I (mock fixtures) and C (source).

## Verdict: REVIEW-PASS (client-contract). PS-FUNC-WEB-064 is fixed-unverified (source and fixtures); no open defect

| Requirement (#1671 and the coordinator note) | Result | Basis |
|---|---|---|
| Native Hub `committed_unavailable` has an exit | PASS | `canDismiss` covers `FAILED_TERMINAL`, non-ambiguous, with a terminal category (`hubTerminalRecovery.isHubTerminalState`). `dismissTerminal` retires the stage and action rows with a flush, bumps the generation and abandons the attachment set. It sends nothing. The saved text is not shown for `committed_unavailable`, and the notice is "This message is no longer available.". Probe: zero sends on Dismiss, then the new message is accepted under a NEW key |
| Text back to the draft only where the message was never written | PASS | Native: restored for every terminal category except `committed_unavailable`, with a newer draft protected. Look Into: `dismissTerminal` restores `row.action.body` except for `committed_unavailable`. Replacement: restores except for `committed_unavailable`. Probe: `content_refused` restored on native and Look Into; `committed_unavailable` not restored |
| Look Into stopped rows: never "Delivery is not confirmed" for a new message | PASS | `send()` checks `hubTerminalState(row)` first and answers with `hubTerminalMessage` (accurate). Terminal results from a send or a check are stored as `stopped`. `select()` doesn't stage into a terminal row. `HubComposerRecovery` shows the terminal copy, the guidelines link for refused and content_refused, and Dismiss (48 px). Probe: before Dismiss, accurate terminal copy; after Dismiss, the new media message is accepted under a new key with re-staged files |
| Replacement stopped or refusal rows: failed original removable | PASS | `recoverFailedChannel` mode `dismiss` (local only; text restored where never written) removes the replacement row. `controls()` then renders Remove, because no row exists. The notice says "Saved message dismissed. The failed original can be removed separately." (C, plus android's parametrized replacement tests) |
| Dismiss sends nothing and claims nothing | PASS | No transport call in any dismiss path (probe: zero sends). The copy makes no server claim |
| Unknown, held, in-flight and receipt states keep their paths | PASS | `canDismiss` needs non-ambiguous `FAILED_TERMINAL`. `hubTerminalState` needs no receipt and a terminal `stopped` or refusal. Android's negative controls: held and in-flight can't be terminal-dismissed; storage guards preserve the record |
| P3: expired room operation Dismiss | DONE | `roomOperations.clear()` now accepts `operation_expired` and refuses while that operation is in flight. The UI shows Dismiss, not Cancel, for expired rows. `roomOperations.test` 28/28 includes "expired room operation has a local Dismiss without retry or cancellation" |
| Reload | PASS | A saved non-ambiguous `FAILED_TERMINAL` record now restores as terminal ahead of a stale hold, so the Dismiss survives a reload |

### Checks

- On `git archive 9b6e919c` (the combined tree):
  - `checkLegalRelease` shows only the 4 inherited issues;
  - `assertLegalArtifactIntegrity` PASS;
  - 349 bindings; `activationAllowed=false`;
  - Phase 6 39/39.
- No change outside `rora-frontend/src` and `docs`. No new XSS sink, redirect, token handling, storage API or console logging.
- Android's tests re-run here: `hubUnknownExit` 51/51 (29 new: each terminal state on all three surfaces, replacement Remove unlock, negative controls), `composingHubAttachments` 8/8, `hubReceiptAttachments` 6/6, `channelAdmissionRetry` 40/40, `roomOperations` 28/28, `composingAttachments` 7/7, controller contract 23/23.
- CI on the exact head: UNKNOWN from rora-Server (no token).

## Observation (P3, not blocking): a refused pick now blocks the Look Into Hub media composer until Dismiss

`select()` now sets `row.refusal` when a pick is refused (for example `file_too_large_to_check`). That makes the composing row terminal. Previously only the refused file was dropped, and other files could still be staged.

Now:
- picking and sending a DIFFERENT file fails with the refused file's copy ("This file is too large to check.");
- this lasts until the user taps the Dismiss shown in the recovery section;
- after Dismiss, the send works (probe `lookInto_refused_pick`).

This is recoverable and truthful about the saved state, but confusing. Suggested polish (android, any later client delta): keep pick-time refusals slot-local, as before. Alternatively, make the send copy say "An earlier attachment couldn't be used. Dismiss it to continue."

## Limits

- I and C only. No phone, install, build or production access.
- MAIN UI TOUCHED (android): the Hub and Look Into recovery controls. These are within decided scope.
