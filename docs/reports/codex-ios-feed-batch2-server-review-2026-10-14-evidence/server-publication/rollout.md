# Feed Batch 2 — prepared API-only operator proposal

**Not authorized or executed.** The old grant `aa51c95e08d0eb3082c2433fa096d15ddc6857fd` covered S and its additive RPC only. This complete proposal is for coordinator/operator disposition after exact source review; no readiness-only approval is requested.

## Exact source and scope

- Proposed source `802668777139f01d7ff459203352587c58a93d35`, root `2ef1c9f3b75880e5b9782e9f044c688ff64581f1`, backend `326959d9a5332708882c7911f99c32c0c2baed4c`, branch `server/feed-batch2`. Deploy immutable source, not its later documentation tip.
- Only Railway API `rora`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`, using its existing API/backend build configuration.
- Six runtime files: `roraArch/services/verseCommentProjection.js` (new), `feedInteractionService.js`, `mainContentService.js`, `roraArch/reliability/operationService.js`, `verseArch/recipes/readerRuntimeService.js`, `showcaseRuntimeService.js`. Changed behavior is persona projection, authorized avatar resolution and recovery resource identity only.
- One existing legal source binding updated, activation still false. No legal content or release activation.
- **No migration/RPC/catalog change, new endpoint, dependency/lock change, environment edit, worker/dispatcher/job release, website release or data rewrite.** Keep the already deployed additive native-comment wrapper and all data intact; do not rerun its SQL.

## Compatibility and deployment order

1. Obtain matching focused backend review of this exact implementation and an explicit new API-only production grant. Android/iMac may continue independent client work meanwhile. Confirm accepted client/source dependencies before dependent installation.
2. At the authorized boundary, read API service/deployment identity and health. Expected prior source is S `ad5159af8b7157ff8a38319a364ca6b833403191`, backend `c465ff15d117db7ffdea2b479044f6c2019c3a27`, deployment `fe533e38-79d6-45c8-8d87-c2d6662582e5`. Verify that exact successful deployment is available as rollback. If it differs, reconcile the specific difference before mutation; do not infer it from this historical record.
3. Verify proposed checkout/source/backend and legal binding integrity; existing service root/build settings, dependency manifests and automatic-deployment guards must remain unchanged. No provider diagnosis or schema sweep is required for this API-only change.
4. Deploy only the API from exact proposed source. Observe a bounded deployment completion check and `/health` source/deployedSha/health evidence. Record exact actual deployment ID and source; missing runtime/source evidence is a limitation, not a pass.
5. Perform bounded authorized existing reads: Reader discussion avatar shape (and PATCH/create shape carried by isolated tests), Showcase discussion URLs, generic Verse persona response with no Main fallback, and existing `recipeState.presentation` where the client uses it. Media checks must use an authorized viewer/session and exact known avatar gate; service-role source reads cannot prove viewer access. Use an existing permitted operation receipt only if safely available and not one of the protected closed operations. Otherwise explicitly retain the live recovered-acknowledgment limitation; do not create comments, notifications, recovery traffic or fixtures to manufacture coverage.
6. Publish rollout receipt with authority/review, verified prior deployment, exact new deployment/source/backend, bounded reads, limits and rollback disposition. Then publish the accepted combined R/C/root/frontend and safe platform handoff. Both platforms build the same combined source; no replacement during an active walkthrough, and fresh data/signing/session boundaries are required independently.

Response compatibility is additive or corrective: native envelopes/statuses, canonical IDs/parents/timestamps and create payloads stay unchanged; Reader adds resolved avatar `src`; Showcase preserves valid relative media; generic Verse `username/pfp` remain but now come only from the native persona, with additive `author/canManage`; recovery retains nested `user` and adds canonical `postId`/safe persona fields. Main-native behavior remains except additive recovered `postId` and explicit handling of identity-query errors. Existing R9/web clients can ignore additive fields. Native operation RPC/receipt fingerprints, validation, retention, replay locks, counters and notification routing are unchanged.

## Rollback scope requested with the grant

If source/health or affected authorized reads regress, restore the boundary-verified prior API deployment only (expected `fe533e38-79d6-45c8-8d87-c2d6662582e5` at S). Retain the existing additive RPC, all comments, drafts, receipts, memberships and other data. No database rollback, clearing journals, fallback creates or automatic client replacement is proposed.

R9 is compatible with S, its current baseline. A newer client that relies on corrected `postId`/persona projection must remain on hold or retain a fail-closed pending state after rollback; it must not fabricate a resource match, substitute Main identity or resend under a new key. Coordinate any phone rollback separately at a safe stopping point. Record the actual rollback source/health result and open limitations. Website/Aesthetic and unrelated services remain unchanged throughout.
