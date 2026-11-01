# Server client-contract review: android 6ea5dd58 (PS-FUNC-WEB-064 fix), delta from 9259f5cc

- Task: `server-review-client`, exec `server-mvxd1de3-6xgxf`, PLATFORM-SWEEP r3, 1 Nov 2026.
- Input: android client-source #1669, `6ea5dd583ebabb511844596b97e3afc6d2c2ad83`. This is a narrow delta from `9259f5cc`, which received my #1667 changes-required (PS-FUNC-WEB-064).
- The four artifact hashes in the input were verified at that commit.
- Scope (coordinator): ONLY `9259f5cc..6ea5dd58`. That is PS-FUNC-WEB-064 on its three surfaces, plus my P3 note about Dismiss for an expired room operation. The #1667 passes carry.
- Criteria (pinned 28 Oct 2026): ASVS 5.0.0 L2; contract `cs6-hub-receipt-2026-11-01.3`; `cs6-send-2026-10-31.3`.
- Evidence: `evidence/r22-client-6ea5dd58/` (probe scripts and `probe-results.txt`). The labels are I (mock fixtures) and C (source).

## Verdict: CHANGES-REQUIRED (client-contract), PS-FUNC-WEB-064 stays open, narrowed to its terminal members

The `unknown` exit is correct on all three surfaces and is accepted. The same defect class, a saved Hub record with no user exit that locks the composer, remains for terminal outcomes on the same three surfaces. The coordinator asked that the composer be usable after the user's choice and that the replacement flow can remove the failed original. Neither holds for these states.

### Accepted: the `unknown` exit (carry)

- **Native Hub** (`reliableSendController.js` `discardUnknown`): offered only for dispatched ambiguous records with no receipt and no hold. On the user's click it reads the receipt once more:
  - a late `committed` goes to normal reconciliation (no send);
  - `committed_unavailable` stays terminal;
  - only `unknown` discards.
- **Native Hub discard steps:**
  1. a newer draft is protected;
  2. the text and reply are saved to the draft before the action is retired;
  3. the stage and action rows are removed with a flush;
  4. the generation is bumped, so a late response is ignored;
  5. the attachment set is abandoned.
- **Native Hub result:** the next Send takes a fresh actionKey. Probe: discard, the draft restored, a new send accepted, 2 sends total and no automatic one.
- **Look Into Hub media** (`composingHubAttachments.discardUnknown` and `HubComposerRecovery.jsx`):
  - single flight; a final `unknown` is required;
  - the draft is persisted through the owning draft adapter before the row is removed;
  - zero sends on discard;
  - the next media send uses a NEW key with re-staged files. Probe: keys differ; stages 2.
- **Look Into replacement** (`channelAdmissionRetry.js`, discard mode): after a final `unknown`, the text is restored through the composer adapter, only the local replacement row is removed, and the failed original is left intact. Its existing Remove then appears.
- **Copy and controls:**
  - the copy is truthful: "Delivery was not confirmed. The earlier message may still appear. Discarding returns the text to your draft; pick attachments again before sending as a new message.";
  - Check delivery stays until the user chooses;
  - Send, Check and Discard are mutually exclusive;
  - targets are at least 48 px.

### Remaining (PS-FUNC-WEB-064, terminal members): no exit after a terminal outcome

1. **Native Hub, `committed_unavailable`.** A saved send learns from the receipt that it was committed and then deleted. It becomes `FAILED_TERMINAL`, which is still in `ACTIVE_PHASES`, so `send()` returns null for every new message in that channel.
   - `canDiscardUnknown` requires `ambiguous`; `canRevise` excludes `committed_unavailable`; `abandon()` would allow it but has no control.
   - **Reproduced (I):** `terminal-states.probe.mjs` `native_committed_unavailable`: `failed_terminal`, no discard, no revise, the new send refused.
2. **Look Into Hub media, a `stopped` row** (`committed_unavailable` from a send 410 or a check; `cancelled` or `refused` from a check):
   - `HubComposerRecovery` renders nothing for `stopped`, and `discardUnknown` returns false.
   - `send()` checks "body differs" before it looks at `stopped`. A NEW media message therefore fails with "Delivery is not confirmed. Your saved message is kept.", which is untrue: the old outcome is proven.
   - `consumed()` refuses.
   - **Reproduced (I):** `lookInto_committed_unavailable`.
3. **Look Into replacement, a `stopped` or `refusal` row** (`committed_unavailable`, `cancelled`, `refused`, `content_refused`, or an unusable-file refusal at re-stage) (C):
   - `recoverFailedChannel` returns false for `row.refusal || row.stopped`;
   - the recovery row offers no Dismiss;
   - the failed original's Remove renders only when no row exists (`useChannelFailureRecovery.jsx:63-64`);
   - so the failed copy can be neither replaced nor removed. The refusal case is reachable by re-picking a file the scan list refuses.
- **Required, android, narrow:** a local Dismiss for terminal saved Hub records on all three surfaces.
  - Dismiss sends nothing and makes no server claim. It retires the record and its stage identities.
  - It returns the text to the draft where the outcome was "never written" (cancelled, refused, content_refused, refusal).
  - For `committed_unavailable` it keeps "This message is no longer available." and dismisses.
  - Afterwards the composer accepts a new message under a NEW key, and in the replacement flow the failed original's Remove becomes available.
  - In `composingHubAttachments.send`, a terminal row from an earlier message must never make a new message fail with "Delivery is not confirmed".
- **Tests:** each terminal state, then Dismiss, then zero sends, then a new message accepted with a new key; the failed original removable afterwards; each with a negative control.
- **Optional:** fold my P3 (an expired room operation has no Dismiss) into the same pattern. The coordinator listed it; it is not blocking.

### Checks

- On `git archive 6ea5dd58` (the combined tree):
  - `checkLegalRelease` shows only the 4 inherited issues;
  - `assertLegalArtifactIntegrity` PASS;
  - 349 bindings; `activationAllowed=false`;
  - Phase 6 39/39.
- No change outside `rora-frontend/src` and `docs`. No new XSS sink, redirect, token handling, storage API or console logging in the delta.
- Android's tests re-run here: `hubUnknownExit` 22/22, `composingHubAttachments` 8/8, `hubReceiptAttachments` 6/6, `channelAdmissionRetry` 40/40, `roomOperations` 27/27, controller contract 23/23. None covers a terminal state followed by a new message, which is why these members passed.
- CI on the exact head: UNKNOWN from rora-Server (no token). Android cites Baseline Checks 41274879118 and Secret Scan 41274879127 as success.

## Limits

- I and C only. No phone, install, build or production access.
- The probe's native `refused` case is not counted: the mock omits the held-text review item that real refusals arrive with (that path leads to Edit).
- MAIN UI TOUCHED (android): the Look Into Hub recovery section and the native Hub and replacement controls. All are within decided scope.
