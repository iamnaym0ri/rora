# Feed Batch 3 — server share implementation handoff

State: source-fixed, ready for parent publication and independent review. The exact executable SHA comes from the complete server publication. Production remains S3; both installed R11 clients are unchanged. No production SQL, deployments, messages, shares, comments or account mutations were performed.

## Delivered source

- `roraArch/services/feedShareRecipientsService.js` and the authenticated route in `roraArch/mainController.js`: bounded whole-eligible-set username search with account/query-bound continuation, deterministic confirmed direct-share ranking and truthful dependency errors.
- `roraArch/services/feedInteractionService.js`: existing `main_message` operation receipt/recovery, canonical native targets, current friend/block/recipient access checks, reference-only new Verse messages, replay-suppressed side effects and phase-aware failure handling. Lookup failures cannot masquerade as content absence. Old unkeyed clients remain accepted; new clients must retain the same operation ID and exact payload across uncertainty.
- `roraArch/contracts/sharedPostTarget.js`: authoritative Reader/Showcase work and other native post destinations; missing compiled routes fail closed.
- `roraArch/services/mainPostAccess.js` and `roraArch/services/messagingService.js`: current resource authorization for message history, previews, forwarding and committed recovery. Historical copied private previews are discarded. Only existing forwarding attribution fields survive projection. Client metadata cannot mint the server-only friend guard marker, and forwarding does not copy it.

Paths above are relative to `backend-logic`. Shared React/CSS, legal bindings, deployment settings and unrelated consumers were not edited. Parent owns the messaging-service legal-binding update and combined publication.

The complete Android endpoint/body/error/recovery contract is [share-contract.md](share-contract.md). No parallel share/message store was added. Joined Verse shares reject a group `threadId`; other Main/group/invite/forward contracts remain. Verse activity is not routed into a generic Main inbox event. Native Verse/Overview notification work remains separately tracked.

## Required but unapplied dependency

[proposed-share-contract.sql](proposed-share-contract.sql) adds a service-role-only `SECURITY INVOKER` recipient read RPC and a narrow `SECURITY DEFINER` BEFORE INSERT friend guard for server-minted Feed share markers. It changes no tables, rows, existing RPC definitions, ACL/RLS policies, environment or persistent configuration. The friend guard locks both mutual edges, serializing with the existing transactional friend removal. Existing block, operation/tombstone, media and notification guards remain installed.

SQL SHA-256: `164798eb6e3978567b017dcccf2d92f2e3c5162433e9a7bd85360d229fbff1c0`.

Explicit rollback proposal SHA-256: `33305b4f024661bca80a84d84007890eb06ef896ceafd25f97494f030bc2e35c`.

Both scripts use transaction-local 5-second lock and 30-second statement timeouts. The runtime read inherits the cataloged authenticator 8-second statement/lock budgets; no function-local timeout enforcement is claimed. Catalog evidence confirms PostgreSQL 17.6 and runtime SELECT permissions on all nine queried tables. Exact new-function runtime behavior remains unverified until separately authorized application. Apply the reviewed SQL dependency before the reviewed API, then verify grants, catalog and affected authorized reads. On failure restore the verified prior API, retaining additive objects and all data. Removing the guard/functions is a separate explicit rollback after the dependent API is reverted. New SQL/API authorization is required; nothing here is deployed.

## Focused evidence

- Initial desired-invariant service tests: 16 failed / 3 passed against the prior implementation. The source-fixed service suite now passes 34/34, including lost insert acknowledgment, replay, read failures before and after commitment, canonical recipes, reference-only persistence and access loss.
- The final projection/Main-audience delta passes 21/21, including forwarding attribution retained while private copied body/media are removed in both accessible and inaccessible states.
- The prior combined focused run passed 118/118 across share service, picker, projections, media-send consumers, comment recovery and recipe publication. Later changes were covered by the service/projection reruns above; unaffected evidence carries.
- Comment projection/moderation consumers passed 28/28. Existing message internal-sharing contract passed 19/19 assertions. Syntax and `git diff --check` pass.
- Disposable PostgreSQL proof passed 13/13: exact SQL and rollback, grants, search beyond 500 friends, literal wildcard characters, ranking, held DB-default admissions without JSON metadata, account/block/preference isolation, both friend-removal ordering cases, operation receipt/tombstone behavior and preserved unmarked/group/forward behavior. Engine was 18.4 on localhost, distinct from production 17.6. Test clients and engine are stopped; its scratch directories are removed.

Logs, exact tested-byte hashes and catalog evidence are linked through [evidence/share-verification.json](evidence/share-verification.json). Source tests and disposable SQL proof are not independent review or production runtime proof.

## Remaining limits and owners

- Parent/server: independent review, exact complete-source publication, legal binding, operator authorization and dependency receipt.
- Android/iMac: picker and same-operation client integration, native destination rendering, installed observations and missing eligible live fixtures. The existing card supports canonical reference fallback; raw references lack counters until the normal authorized refresh.
- Frequency counts surviving committed eligible direct shares, not an immutable lifetime total. Cursor anchors are not multi-request database snapshots; client deduplication, query/session reset and reading continuity remain required.
- Moderation/counter/signal invocations are replay-suppressed, but existing best-effort post-commit side effects are not made crash-atomic by this repair. The existing durable message notification authority remains in place.
- No live user-facing delivery was exercised and no platform installation is claimed by this server handoff.
