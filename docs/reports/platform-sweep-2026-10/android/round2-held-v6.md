# Round 2: held-text .6 terminal recovery and 904 contract request

Task `android-incorporate-server`, execution `android-mvv34aky-bznvb.a1`, causation #1309 / `0fef898e-5a35-4144-baa3-acaefa24f53d`. Android base `278693dcf4da1b18b9cc85977f4f69e335235ee0` (#1312); exact merged server `eeb1531515f5dc205f9dce9e617fa4d8968caf42`. The source commit is the containing merge commit, identified in the relay handoff and verification receipt. Start check confirmed the prior Reader chunk was complete and this source had not been incorporated.

## Result and boundaries

PS-SAFE-API-011 client recovery now consumes `held-text-2026-10-30.6`. This facet is implemented and fixture-verified; PS-3.04 remains **in_progress**. The iMac's server review-pass #1311 applies to exact eeb15315, not to this client delta. Server/source and local fixtures are not deployed behavior. Overall 011 needs the remaining clients, independent client reviews, ordinary build, phone and final release proofs.

The merge imports backend/admin/server records exactly as authored. No Android-authored migration, backend, admin, iOS or legal edit. Migration 11 remains the server's sensitive release prerequisite; importing its file is not applying it. Input artifact hashes and territory equality are checked in `evidence/round2-held-v6/verification.json`.

## Implementation

- `src/platform/heldText.js` preserves and validates tri-state `committed` metadata. Released items are sent for every reason, including `operation_committed`. Explicit final non-write states are unsent. Missing metadata, old superseded failure projections and unresolved outcomes remain conservative. Exact operation/context identity and cursor reads carry forward.
- `reliableActions.js` records a durable `operationDecided` flag when a status-first read establishes a final non-write. It survives restart and blocks another POST under that ID, even if a later status read is missing. A generic RMS11 route failure alone does not prove delivery or non-delivery: the next attempt reads status first. A released decision without a domain payload takes the existing committed-unavailable path and triggers a canonical read rather than inventing a message.
- Main messaging distinguishes committed, final unsent and unknown outcomes. A final unsent row keeps its text, with no same-ID retry restored after restart. The sender can compose a deliberate new message. Existing non-terminal recovery and matching-file reselection remain intact.
- Reader member-profile status recovery retires a final non-write operation only after a canonical read. Its current author draft stays editable; a deliberate Save uses a new ID. Unresolved/missing records keep recovery locked. Released superseded operations retain the existing protection against disposing of an avatar the original write may reference.
- Reader/Showcase discussion recovery retains refused edit text and records that the old ID cannot write. “Edit saved text” on the Main-facing discussion view, or the native editor, opens a deliberate new edit with a new operation ID. Status checks never resend. Unknown outcomes remain locked. A late prior decision is fenced by the exact operation ID, so it cannot overwrite or unlock a revised edit. Canonical content is reread after a release.

**MAIN UI TOUCHED:** Main DM terminal refusal/restart copy and no-retry state; Main-facing native discussion “Edit saved text” and final outcome handling. These are approved 011 changes. Native discussion status copy also distinguishes final refusal from uncertainty. No layout or CSS change.

## Verification

I (local fixtures): **73 Node tests pass, 0 fail**: held text versions .5/.6, identity/metadata, reliable send policy, retained sends, Reader profile helpers and recovery lifecycle/refusal boundaries. The four formerly red source-pattern tests are retired, not silently counted as passes:

| Retired source-pattern test | Reason |
| --- | --- |
| A stop reads the journal before releasing it | It required clearing on refusal, contrary to the retained-operation recovery policy. |
| A Not sent message is never posted by itself | Its source snapshot required clearing failed rows and prohibited the now-supported matching-file reselection. |
| A tap retries and forgets the kept copy | It required dropping the kept operation before retry, contrary to status-first recovery. |
| A submission being saved is this screen's own | Its retry snapshot required a fresh prepare; the two retained behavioral race tests cover ownership during initial prepare. |

The 17 remaining tests in `failedSendsPersist.test.mjs` pass. These include model tests; they are not passed off as physical or component proofs. The actual Main component fixture independently checks final refusal, retained draft, disabled retry after restart, committed recovery and exact operation lookup.

I (actual React components in isolated Chromium): **213 assertions pass**, all with **0 external and 0 real API requests**:

- 28 new .6 assertions: Main messaging plus both Main-facing and native Reader discussion presentations, terminal outcomes, restart and deliberately revised edit IDs.
- 120 Reader profile save/recovery assertions, including every final non-write state, unresolved state and a new ID on deliberate resubmission.
- 20 Reader authority, cursor, avatar and stale-response assertions; the superseded fixture now uses .6 `released/operation_committed`.
- 45 carried .5 native discussion/cursor/uncertainty assertions rerun on the merged client.

I negative control, exact Android base 278693dc: an ordinary failed write followed by `422 content_refused/committed:false`, restart, then a missing status record produced **2 POST attempts** and an unknown journal. The updated client produces **1 POST attempt**, retains a final non-write flag and the draft, and refuses replay. This models client recovery only; it does not claim the database accepted a duplicate.

C: 15-file lint, 0 errors/0 warnings; diff check; exact dispatched artifact hashes; backend/admin/shared/server equality to eeb15315; iOS unchanged; Vercel guards false and legal activation false. The same three legal binding mismatches are carried: `Auth.jsx`, `pages/Login.jsx`, `main/utils/oauthErrorCopy.js`. The cumulative binding request is unchanged and is submitted only with the client-source candidate.

Fixture harness issues corrected during verification: recovery-store entries use `value`, JSON snapshots use object fields, native presentation exposes DOM rather than the hook fixture model, and the old superseded terminal fixture needed the .6 released state. Final receipts reflect passing runs. No ordinary build, APK/AAB, installation, physical-device, production or owner-acceptance claim. The relay allowed the local Vite fixture server under `check_go(android-build)`; the owned browser/server are stopped before handoff.

## 904 request and next work

`parent-link-contract-request.json` records owner option A and requests the server-owned endpoints, state transitions, capabilities, adult/minor/state eligibility, mutual confirmation, termination/notifications, parental controls, time accounting, data rights, authority, idempotency/status recovery and mock cases. No endpoints or verification claims are invented. No 904 screen is implemented before that contract.

Scheduling conflict: the coordinator asked for both a structured `changes-required/contract-request` and `client-work`; the managed-session instruction and injection template require **exactly one post**. This task publishes one `client-work` with the request artifact and asks the coordinator to dispatch the server's 904 contract task explicitly. The artifact itself is not a scheduling event. No owner step is needed.

Remaining 011 clients: generic Verse profiles/settings and curator paths; ChannelHub composer/review; MainLookInto/VerseDM; legacy comments. Continue that chain, then 904 screens from the dispatched server contract. Candidate-only binding refresh and independent/physical proof remain. Source and fixture passes do not close live findings.

SWEEP-SOCIAL ledger delta: **none**. A16 untouched; historical preservation carries without a new preservation claim. The original 12 untracked entries remain. Skills used: **playwright** (CLI and isolated actual-component fixtures).

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-v6.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/parent-link-contract-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-v6/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
