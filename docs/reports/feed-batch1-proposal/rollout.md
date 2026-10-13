# Feed Batch 1 — proposed API/database rollout

State: source and isolated proof prepared, pending independent review and explicit operator authorization. This document is a proposal, not a production receipt. The owner explicitly excluded migrations/deployments from the phone batch; AGENTS.md also states: “Environment variables and deploys belong to the operator.” Installation authority does not override that boundary.

## Concrete dependency and scope

Native reliable comment creation needs one additive function: `create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)` from the adjacent proposal SQL. It wraps existing Reader/Showcase create RPCs plus the existing `main_comment` receipt in one transaction. No new tables, table-grant/RLS changes, row rewrites, backfill or data deletion. Existing function definitions are not replaced. Only this new function is executable by service_role; client roles have no direct access. The rollback drops only this new function and retains all comments/receipts.

API scope: the reviewed server/feed-batch1 source's comment routes/services, shared native operation adapter, generic comment boundary, Reader saved projection, Feed saved lookup and generic Reader-save rejection. Backend runtime at preparation base `e75400257bbef824eb87435f6dbeea1df59d3696` is byte-identical to recorded API R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; the proposed API delta is therefore precisely these batch changes. No package/lockfile, environment, signing, native setting, legal activation or deployment guard change is required. All 306 legal bindings pass unchanged; activationAllowed remains false.

Deploy only Railway API `rora`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`. Recorded current deployment/rollback: `68126557-d466-4e12-8f82-690704dead69`, R1 above. Verify that remains the active rollback target at the authorized boundary before changing anything. Do not deploy dispatcher, media worker, database service, website, recommendation/growth jobs or other services. Automatic deployments stay disabled. W `deddcfb937bbd2327cf7d319259a76a187b6f057` and deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` remain intact.

## Compatibility and ordering

1. Receive independent review of this server proposal and exact combined client source. Record the immutable deployment SHA, backend tree and SQL hashes; operator approval must name this concrete scope.
2. At the approved rollout boundary, verify existing native RPC signatures, receipt/tombstone tables and runtime access against the current catalog. If these differ from the isolated fixture contract, stop and reconcile the specific difference; do not broaden into a schema migration.
3. Apply only the adjacent proposal SQL (5-second lock timeout, 60-second statement timeout). Record the function definition digest, security-definer/search_path, and role EXECUTE privileges; verify catalog/receipt SELECT through the API's runtime identity. No synthetic comment is needed in a real account.
4. Deploy only the API from the reviewed immutable source. Confirm its health/version/source. New clients use paired operationId/header; old API rejects that payload before writing, and a new API missing the wrapper fails 503 before any unkeyed fallback. Existing website/R7 native unkeyed POSTs and generic non-native operations keep their contracts.
5. Only after the dependency is recorded as deployed, coordinate one exact combined-source Android/iPhone installation at a safe owner stopping point. Preserve signing, sessions and freshly inspected legitimate drafts/data. Obtain independent platform artifacts/preflight and brief affected-journey evidence. Installation success alone does not prove comment/notification/gesture correctness.

## Rollback

If the API health or changed read journeys regress, restore the recorded previous API deployment only. Leave the additive function and every receipt/comment intact initially. New paired-key clients will receive the older API's validation rejection instead of writing an untracked comment; do not auto-fallback or regenerate operation IDs. Preserve pending operations/drafts and coordinate any client rollback without replacing an app during the owner's walkthrough.

If database rollback is also required after dependent submissions are stopped, apply only the adjacent `.rollback.sql`, then verify the wrapper is absent and both original native RPCs remain. Never delete receipts, undo legitimate owner comments, restore an old database snapshot or rewrite saved rows to roll back this change. Both forward and rollback scripts were exercised in a disposable database.

## Evidence and unresolved delivery

`feedBatch1NativeOperations.pgproof.mjs`: 19 checks, including service-role execution/read, client-role denial, unchanged existing table ACL/RLS, one receipt/comment/counter under concurrency, cross-account keys, replies, removed membership/persona, private/disabled works, atomic receipt failure and rollback retention.

Focused service tests cover operation fingerprint conflicts and rotation, expiry/deleted recovery, native/generic boundaries, inbox snapshot scope/count semantics and Reader save identity/resource re-entry. These are isolated fixtures, not production behavior claims. Native notification parity and large-thread reply completeness remain recorded limitations in the contract. Actual iPhone/Android IME, keyboard, gesture and pending-operation acceptance awaits reviewed client artifacts.

No production rollout/migration, client assembly or installation has occurred for this proposal.
