# Independent native-comment implementation review — final B ad5159af

**Scoped source disposition: no blocking defect found in the proposed native-comment API/RPC implementation inspected here.** This review is separate from client contract compatibility. It supports assembly of the reviewed sources and preparation of the concrete operator rollout; it is neither production rollout approval nor a full backend audit.

Exact server: `ad5159af8b7157ff8a38319a364ca6b833403191`; backend tree `c465ff15d117db7ffdea2b479044f6c2019c3a27`. The complete exported backend source was already verified in the preceding server reconciliation; this run additionally retrieves and verifies the exact forward SQL, rollback SQL and rollout proposal.

## Implementation inspected

- Reader and Showcase route wiring retains authentication/rate limiting and acknowledgment status/shape. Each accepts `operationId` alongside text/parent and passes the same request into `nativeDiscussionOperation`. The installed R7 route allowlists omit `operationId`, so an old API rejects the new payload before reaching a write. Native callers continue to support legacy requests with neither key field.
- `discussionOperation.js` requires paired matching body/header UUIDs. The existing keyed fingerprint binds account, kind, recipe, numeric Verse/work route identity and original body, including omitted versus null parent. Receipt lookup verifies fingerprint/rotation and expiry. The adapter checks replay account/work and comment visibility, and never substitutes an unkeyed write when reliable storage is unavailable.
- Reader/Showcase runtime services resolve their exact current authority/work before entering the adapter, validate bounded text/parent and project the native persona afterward. Replays skip duplicate moderation invocation. New writes reject disabled comments and foreign, nested, blocked or hidden reply targets. The changed generic Feed path refuses new native Reader/Showcase creates while preserving recovery of existing generic receipts.
- The SQL wrapper uses the existing account/kind/operation advisory-lock identity and tombstone rule. It calls the existing native create RPC, then writes the existing canonical receipt in the same transaction. Receipt failure therefore rolls back the comment and root counter. A concurrent committed operation raises 23505, which the API reconciles through the fingerprint-checked receipt; it cannot insert a second native comment.
- The new function fixes `search_path` to `pg_catalog, public`, fully qualifies its persistent relations/native functions and exposes EXECUTE only to `service_role`. The SQL creates no table and changes no existing table ACL/RLS. The rollback removes only the new wrapper; committed comments/receipts and existing native functions survive.
- Existing standard recovery rechecks account/resource authority and returns the canonical interaction wrapper. The client validates exact work/text/parent and then loads the typed native projection. Recovery, native submission and current native read authority are distinct paths; a compatible contract alone was not treated as proof of their implementation.

## Independent execution and authorship

The server authored these tests; iMac inspected and independently executed them against exact final B, without editing backend runtime or SQL:

- **30/30** `feedBatch1NativeOperations.test.mjs`: pairing, legacy routing, lost acknowledgment, fingerprint conflicts/rotation, account isolation, concurrent winner reconciliation, expired/deleted/held/wrong-work recovery, reply authority, disabled work and SQL error mapping/no fallback.
- **14/14** `feedBatch1CommentBoundary.test.mjs`: related generic/native create boundary and replay behavior. These service tests use mocked data/authority dependencies and block all real fetch/TCP calls.
- **19/19** `feedBatch1NativeOperations.pgproof.mjs`: independently applies the exact proposed SQL and rollback on disposable **PostgreSQL 18.4**, using actual repository native RPC/receipt-trigger definitions and a minimal fixture schema. Covers both recipes, concurrent same-key operations, account isolation, exact persona, root/reply counts, disabled/removed/private resource failures, receipt-failure rollback, tombstones, runtime-role SELECT/execute, client-role denial, unchanged existing table ACL/RLS and rollback retention. The process listens only on loopback; the test-process guard restricts connections to the disposable port range. The engine shut down afterward.

SQL blob identities: forward `9fc3526cb132ae856e6f2d35a5164192222d5eee`; rollback `40486afba71acf08db63b25ae897200fc3c3b08c`. Logs are `native-api-tests.txt` and `native-rpc-proof.txt`. Node 22.23.3 / Vitest 4.1.11 use existing dependencies; no dependency was changed. This is independent execution of author tests plus source review, not a claim that iMac authored those implementation tests.

## Rollout assumptions and exact remaining gaps

Production rollout still requires the owner's explicit authorization. The proposal's historical deployment/rollback target must be checked by the operator at that boundary; it was not freshly queried here. The runtime database's existing native RPCs, receipt trigger/tables and service identity must match the reviewed assumptions. The disposable proof uses PostgreSQL 18.4 and a minimal fixture, not the recorded Supabase PostgreSQL 17.6 production catalog.

Before dependent phone installation, the operator receipt must bind the immutable API/backend source and SQL digest, verify the live function definition/security/search_path and role privileges, prove catalog/receipt access through the actual API runtime identity, and confirm API health/source after the authorized deployment. `SET ROLE service_role` in the disposable proof is not that live-runtime receipt. PostgREST schema reload/visibility and a deployed HTTP-to-database path are not independently certified by these isolated tests.

Ordering remains function first, then exact API, then combined phone installation. New API without the wrapper fails closed; old API rejects the paired-body payload. Roll back API first if needed, retaining the function and all receipts/comments; removing the wrapper requires dependent submissions to stop. No pending draft or operation ID should be discarded or replaced to work around an unavailable contract.

The prior 14/14 Saved reconciliation at this same B carries forward. Notification parity, large-thread reply continuation and generic pagination limitations remain explicitly recorded; this scoped review does not certify them or unrelated backend paths. No production query, environment change, deployment, shared migration, live comment or notification was performed.
