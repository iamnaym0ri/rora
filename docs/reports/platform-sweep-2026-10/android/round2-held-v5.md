# Held-text .5 incorporation and native discussion recovery

Task: `android-incorporate-server`, execution `android-mvue75kf-haw5r`, causation #1297 / `6c71a754-69e4-4de3-b1ef-95bfce23da8b`.

Start check: #1304 already handed off client `e1a114d9bac77bbc926010eb903ede6406a18533`. The twelve untracked entries were preserved. Read the context/directives and grouped board messages through #1305; no earlier audit or Release 1 proof repeated. Fetched and merged exact server `de0dae8a0e5e246c455c953cc41ed3e87edc679c` (held-text contract .5). Both validated input hashes match. The server/backend/admin/shared trees equal that source; no Android edits to those territories and no migration authored or applied.

## Implemented in this checkpoint

PS-SAFE-API-011 remains **open P0** globally. Its client contract .5 foundation and native Reader/Showcase discussion recovery are implemented and verified on local fixtures. PS-3.04 stays in_progress. This is client-work, not an independently reviewed candidate, installed artifact, live proof or owner acceptance.

- The shared held-text reader sends the current parent context on every page and follows `nextCursor` atomically. It supports ties larger than the requested page size. Duplicate IDs, malformed/looping cursors, interrupted sessions and incomplete chains preserve the previous view rather than implying a decision. A chain beyond 100 pages fails visibly and retains old data. In-memory acknowledgements no longer truncate to 50.
- ACKs and reads preserve `operation.scope`, operation ID, `heldFields`, `notApplied`, parent context and `deliveryUnconfirmed`. The Main DM reader can now locate an unloaded held edit from its kept thread ID; older records still require a loaded canonical message. Foreign thread/Verse/context remains excluded.
- An unconfirmed release says delivery is unconfirmed, without claiming the existing content is unchanged. `409 held_text_outcome_unknown` persists the original journal and disables resend. Read-only checks remain available. Comment and DM presentation does not describe that response as a refusal. Main message rows omit the retry invitation where retry is disabled.
- Cancellation accepts only an explicit `200 cancelled` or `200 committed`, with any returned operation ID matching the original. A committed response stays committed; malformed, missing, unknown or in-progress responses retain the no-send journal. An arbitrary 404 is not proof of cancellation. Existing committed-result validation remains.
- Main profile metadata covers every unkept sent field: image URLs including unchanged empty clears, plus the legacy account-details envelope. Missing metadata retains the draft. An unresolved profile status is not reported as saved or refused; it prompts inspection of the profile.
- Native Reader/Showcase discussion edits persist a route namespace and UUID before their single PATCH and send it as `Idempotency-Key`. Lost/malformed acknowledgements use exact `GET /held-text/operation?scope=&operationId=`. A normal edit without a held record has no durable receipt, so the saved intent is retained, equal later text cannot settle it, and checks never replay the edit. A later edit is not overwritten. The native work-discussion component now renders its own held review panel, and its previous-change control performs these reads. The Main entry into these native discussions labels this action **Check status**.

## Evidence and limits

**I / Node:** 62 focused tests pass: .5 metadata, exact namespace/owner context, all status shapes, context/cursor completeness, duplicate/loop/retired reads, unloaded Main edits, no-resend unknown outcomes, truthful cancellation, existing recovery/account boundaries and send policies. The message-persistence suite has 17 passes and **4 inherited source-text assertion failures**. The same four assertions reproduce against exact base e1a114d9 (3 passes/4 failures in its source-wiring subset); they are not reported as green. Two old cancellation test responses were corrected to include their actual HTTP 200 status. Behavior assertions then pass unchanged.

**I / Chromium actual-component fixtures:** 297 assertions pass: comments 131, Main DMs 67, Main profile 54 and new .5/native discussion checks 45. Every run records zero external and zero real API requests. Lost acknowledgements, one-PATCH recovery, unresolved/missing outcomes across reload, newer-edit preservation, 61 records across pages, failed cursor-chain preservation, actual NativeWorkDiscussion held rendering, URL clears, profile terminal status, session retirement and existing normal delivery are covered. Synthetic account 999 and canary text only. Run with playwright-cli and the checked-in fixture scripts; the three carried browser drivers were copied to output with only their local origin changed to port 4234. The screenshot is a partially styled fixture, not a full-shell visual or phone verdict.

The profile browser check first exposed that the actual save sends `user` as well as image fields. The client parser and independent wire fixture now account for that field, and the final suite passes. The wider persistence run initially exposed two old fixture responses omitting HTTP status; final wire fixtures carry 200, while the four baseline source-pattern failures remain documented.

**C / source:** 30-file ESLint: zero errors/warnings. `git diff --check` passes. `evidence/round2-held-v5/verify.mjs --staged` pins source/test hashes, both input artifacts, imported-territory equality, all three deployment guards, original untracked entries and the unchanged findings/social ledger. The known three legal mismatches remain Auth.jsx, Login.jsx and oauthErrorCopy.js. The cumulative request is byte-unchanged; no intermediate refresh requested. `activationAllowed=false`.

**P2 / physical:** none this turn. The A16 was untouched; its Release 1 preservation receipt carries, with no new claim. **D / disposable DB:** none, server territory. **O / deployment or owner acceptance:** none.

check_go(android-build) allowed local fixture serving only. First bind attempt found port 4228 occupied; no existing process was stopped. The owned port 4234 Vite and sweep-v5 browser were closed after checks. Initial navigation to the local app root timed out; subsequent fixture runs were isolated and request-fenced. No ordinary build, APK/AAB, install, social action, production write/config/deploy, store action or external account interaction occurred.

## Remaining work

1. iMac #1301 still rejects server R2 first-release/final-refusal/expiry reconciliation and inconsistent `operation_committed` projection. Accepted R1/R3/R4 facets carry as source acceptance only. These client changes cannot repair server terminal truthfulness. Native terminal reads remain conservative: reread canonical content, never replay or infer a refused write from an uncertain result. A later corrected server source must be incorporated and reviewed.
2. Continue the 011 chain: Reader/Verse profile saves, Channel Hub reliable composer/review, Main Look Into/Verse DM and legacy comments. ChatBlock/Aesthetic unkeyed send/edit ambiguity and Main profile unkeyed lost-ACK recovery remain open; no equal-text correlation or blind replay was added there.
3. Native discussion old unkeyed saved intents retain their prior compatibility behavior; the new exact namespace belongs only to new keyed edits. A missing/unresolved result keeps the original change and can prevent another edit of that row until reconciled. No withdrawal UI was introduced.
4. 904 screens await the server mutual-consent contract. O-15 remains the provider prerequisite for live Apple/revocation proof. Candidate-only cumulative binding refresh, ordinary guarded build, server contract review, iPhone parity, A16 physical verification and final release/store proof remain.

MAIN UI TOUCHED: owner-approved 011 comment review/status and Check status wording for native work entries, Main DM context/uncertainty/retry handling, Main profile held-field/uncertain-status presentation. No unrelated Main redesign.

Skills used: playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`). SWEEP-SOCIAL ledger delta: zero. No subagents.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-v5.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-v5/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
