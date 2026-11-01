# Server client-contract review: android 9259f5cc (release 2.2 client-source), delta from cfb9e32d

- Task: `server-review-client`, exec `server-mvxbxevl-y8do9`, PLATFORM-SWEEP r3, 1 Nov 2026.
- Input: android client-source #1664, `9259f5cca7720edd81dc495c197dbd99b9c95121`. It is cumulative from `cfb9e32d` (my client-contract PASS, #1576 review) and includes checkpoint `391f0d4f`. It incorporates server `4f170af9` (verified ancestor).
- The four artifact hashes in the input were verified at that commit.
- Criteria (pinned 28 Oct 2026):
  - OWASP ASVS 5.0.0 L2 (V8 authorization, V15.4 safe concurrency, V14 data protection);
  - the published server contracts `cs6-presend-2026-11-01.2`, `cs6-room-retry-2026-11-01.4` and `cs6-hub-receipt-2026-11-01.3`;
  - the CS-6 item 2 send rules (`cs6-send-2026-10-31.3`).
- Evidence: `evidence/r22-client-9259f5cc/` (probe scripts and `probe-results.txt`). The labels are I (isolated fixture and mock) and C (source). There is no physical or live evidence; nothing was installed or deployed.

## Verdict: CHANGES-REQUIRED (client-contract), one finding: PS-FUNC-WEB-064 (P1)

Every other facet passes and carries.

## What was reviewed

Android's own delta is exactly the 40 `rora-frontend` files that differ from server `4f170af9`. Outside `rora-frontend` and `docs`, android's tree equals the server source, and `rora-frontend/ios` equals it too. The iOS and shared changes in `cfb9e32d..9259f5cc` came in through the reviewed R2 and R2.1 merges.

## PS-FUNC-WEB-064 (P1, B, web/android/ios shared client): an unresolved Hub send locks its composer for good

- **Contract.** Contract `.3` (`cs6-hub-receipt-2026-11-01.3`, server `4f170af9`) never authorizes a same-key replay: absence answers `unknown`. That is correct, and the client implements it. The contract also says, for `unknown`:
  - "Never resend automatically; keep the record. **The user may choose to send the text again as a NEW message (a new actionKey).**"
  - and "A user-confirmed resend is a NEW message with a new actionKey."
- **The client gives the user no way out.** When a dispatched Hub send's request never reached the server (a lost connection, a timeout before arrival), the lookup answers `unknown` forever, and three surfaces stay locked:
  1. **Native Hub composer** (`reliableSendController.js`). The record stays `failed_retryable`. That phase is in `ACTIVE_PHASES`, so `send()` returns null for every new message in that channel. `abandon()` refuses a dispatched ambiguous record (line 973), and `retry()` on a dispatched record only checks (line 933). The record is persisted as an `action` row with no TTL, so it survives reloads.
     - **Reproduced (I, mocks):** `hub-composer-unknown.probe.mjs`. One lost send, then checks now and two days later, then `abandon`, then a new draft: one send total, the receipt read 4 times, the phase stays `failed_retryable`, and the new message is refused.
     - **Regression proof:** `hub-recover-base-vs-candidate.probe.mjs`, with the network failing once and then working.
       - Base `cfb9e32d`: 2 sends, 1 delivered. The retry resent the same key under `.2`. Its "refused" is the transient RECONCILING phase until the message is observed.
       - Candidate: 1 send, 0 delivered, `failed_retryable` for good.
  2. **Look Into Hub media composer** (`composingHubAttachments.js`).
     - Once `row.action` exists, a new media message in the same thread throws "Delivery is not confirmed. Your saved message is kept."
     - `select()` returns early, so new picks are never staged, and `consumed()` refuses without a receipt or hold.
     - Text-only replies are unaffected.
     - **Reproduced (I):** `lookinto-hub-media-unknown.probe.mjs`: the new message is refused, consumed is refused, 1 send, 1 stage.
  3. **Look Into failed-original replacement** (`channelAdmissionRetry.js`, `useChannelFailureRecovery.jsx:63-78`). Once the replacement's action exists and is `unknown`, the only control is Check delivery. Remove is offered only when there is no row, and the release 2 Remove fallback was removed in this delta. The failed copy can be neither replaced nor removed. (C, source)
- **Why P1:** a common mobile failure (the connection drops during Send) permanently disables posting to that Channel Hub channel, or sending media into that Look Into thread, on that device. That is core messaging. It is not a privacy or authority defect: the client never claims delivery and never resends.
- **Required (android), never automatic:**
  - For an `unknown` dispatched Hub action on all three surfaces, give the user an explicit choice. Either "Send as a new message", or "Discard the saved message", which returns its text to the draft (attachments are picked again).
  - The copy must say plainly that delivery was not confirmed and that the earlier message may still appear.
  - The resend uses a **NEW actionKey**, never the old one. The attachments are re-staged under the new action, because Hub stages are bound to their actionKey.
  - Until the user chooses, the saved record and Check delivery stay as built.
  - After the choice, the composer accepts new messages in that scope.
  - For the replacement flow, the choice must also allow removing the failed original.
- **Tests to add:**
  - a lost request, then the user's choice, then exactly one new action with a new key and no automatic send;
  - a late `committed` for the old key shown truthfully, with no duplicate claim;
  - the composer usable after Discard;
  - each with a negative control.
- **Server alternative (coordinator's choice; not required for this fix and not built):** a Hub action cancel. This would be a tombstone under migration 25's per-action lock that refuses any later arrival of that action. It would turn `unknown` into a provable `cancelled`, like room operations' cancel, and remove the duplicate risk. It is a new contract and migration, so it should not go into 2.2 unless the coordinator asks for it.

## Passing facets (carry)

| Check | Result | Basis |
|---|---|---|
| Never an automatic resend on unknown | PASS | **Hub:** `readReceipt` accepts only contract `.3` with `exactReplayAllowed === false`, rejects `not_received`, and `unknown` throws "not confirmed"; the old `retryMissing` same-key dispatch is removed. **Look Into:** a saved action only reads the receipt. **Room:** see below. **Main DM / Look Into reliable actions:** status-first, unchanged |
| Room same-key retry only where the room contract proves absence | PASS | `roomOperations.js` re-sends the SAME `Idempotency-Key` only after `404 operation_not_found` (a bare 404, timeout or network error is unknown), within 24 h and 6 attempts. Server facts: room receipts have no FK to the message (migration 22), so a deleted message keeps its receipt (410); receipts live 30 days; a duplicate insert of the operation aborts on the pkey and replays |
| A user-confirmed resend is a NEW actionKey | NOT PROVIDED | PS-FUNC-WEB-064 |
| No content invented on a 410 | PASS | `roomRecoveryText` returns '' for `operation_committed_unavailable`, `removed_notice` and `stripped`; the UI says "This message is no longer available."; a terminal row stays across reloads and never permits a replay; Hub `committed_unavailable` maps to "This message is no longer available." with no Check or Revise |
| Store before send | PASS | Room: the row is saved and flushed before the first POST and before each attempt. Hub: `persistAction` plus `actionStore.flush()` before `transport.send`. Look Into: `row.action` is saved before `send`. Composing slots are saved before each stage |
| Receipt flushed before deleting an original | PASS | `finishRoomReplacement`: receipt identity checks, then `store.flush()`, then DELETE. `recoverFailedChannel`: `store.flush()` before `deleteFailedChannel`. A failed flush keeps the original |
| The timeout never causes a blind resend (722) | PASS | `multipartDeadline.js` (axios FormData interceptor): 120 s inactivity, 900 s absolute; it only aborts and never retries. Callers keep their operation and read status. The reliable-action attempt timer is raised to 900 s for file snapshots |
| CS-6 item 2 invisible-send rules | PASS | No scan, check or verdict state in any new UI string (searched the delta). `snapshot()` waits only for upload bookkeeping, not the prescreen. Refusals use the existing unusable-file copy |
| Presend `.2` | PASS | The operation id is allocated at the first attachment and each pick is staged into its own immutable slot. Each slot's status is read first: a bare 404 or timeout is unknown, and only `absent`/`reserved` upload. `reserved` is the server's unconfirmed-bytes state, where a same-key upload verifies the bytes and never overwrites. Exhaustion or 24 h rolls over to a new operation. `media_upload_expired` rolls once. The operation id becomes the reliable action id, and the composing row is removed after `prepare` |
| Data stored on the device | PASS | Room originals (text plus file name, type, size and SHA-256), composing slots and Hub stage receipts are app-origin recovery-store rows, account-bound under the session boundary. `draft` rows have a 7-day TTL and LRU eviction (50 rows, 768 KB). Unresolved `action` rows persist by design, and PS-FUNC-WEB-064 adds their user exit. No token, credential or secret; no new storage API |
| XSS, redirects, CSP, session | PASS | No `dangerouslySetInnerHTML`, `innerHTML`, `location` writes, `eval`, token handling or console logging added. `/legal/upcoming` interim notices render catalog paragraphs as text nodes, filtered by kind and `appliesTo`, from the bound `shared/legal/catalog.json` |
| R3C-4 copy | PASS | "Verse one-to-one direct messages check this setting on every send" matches the server (Verse 1:1 DMs re-check per send; Main checks at thread creation) |
| Fast Refresh (`useVerseLeave.js`) | PASS | Same POST, confirmation and canonical-owner exclusion; Phase 6 **39/39** on the candidate tree |
| Legal | PASS | On `git archive 9259f5cc` (the combined tree): `checkLegalRelease` shows only the 4 inherited issues; `assertLegalArtifactIntegrity` PASS; 349 bindings; `activationAllowed=false` |
| Android's focused tests, re-run here | PASS | `roomOperations` 27/27, `multipartDeadline` 2/2, `composingAttachments` 7/7, `composingHubAttachments` 8/8, `hubReceiptAttachments` 6/6, `UpcomingPolicy` 2/2, `channelAdmissionRetry` 40/40, `reliableSendController.contract` 23/23. None of them tests composer usability after `unknown`, which is why PS-FUNC-WEB-064 passed |
| CI on the exact head | UNKNOWN from rora-Server | There is no GitHub token here. Android cites Baseline Checks run 41273002561 as success. Heavy jobs (vitest, security, legal) run only on the combined `*-r` at assembly |

## Observations (P3, no change required for this verdict)

- **Main DM `consumed` after `prepare`.** If removing the composing row fails after `prepare`, the next pick reuses that operation id. The server then answers the second message with a definite `idempotency_conflict` and writes no second message. This is a visible failure, not a duplicate.
- **Room `operation_expired`.** A row can reach this state only after 30 days. Such a row has no Dismiss control, because `clear()` and the Dismiss button cover committed, cancelled, refused and committed-unavailable. Consider adding expired when the PS-FUNC-WEB-064 exit is built.
- **Multipart timeout.** The FormData interceptor raises every multipart request's timeout to 900 s (the deadline then governs). This is intended for 722 and causes no retry.

## Limits

- I and C evidence only.
- No physical, phone or live proof; no install, build, deploy or production read.
- The probes use mocked transports and benign fixture text.
- No CI read (no token).
- MAIN UI TOUCHED (android's statement, reviewed): the Look Into Hub recovery, Main DM and Look Into attachment timing and recovery, multipart deadlines, upcoming interim notices and the R3C-4 Settings copy. All of these are decided items. The PS-FUNC-WEB-064 fix touches the Look Into recovery and the Hub composer controls, which are in the same decided scope (CS-6 item 2, 2.2 recovery).
