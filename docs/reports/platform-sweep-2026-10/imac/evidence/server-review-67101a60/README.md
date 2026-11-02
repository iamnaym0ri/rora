# Reviewer evidence for server 67101a60

The verdict and limits are in `../../server-review-67101a60.md`. `inputs.json` pins the candidate and the four validated artifacts. `exact-head-ci.json` contains completed exact-SHA workflow/job reads; the CI excerpts contain only allowlisted result lines.

## Local proofs

The exact candidate was extracted with `git archive` into the private `.b6-builds/server-review-67101a60` snapshot (backend-logic, shared, workflows and the server release report/evidence only). No product checkout or tracked backend file was changed.

The adapter invokes fresh loopback-only embedded PostgreSQL **18.4**, replacing only the proof's `startDisposablePostgres` dependency. Exact SQL/function hashes are asserted in the candidate proofs. The local cached `pg` is 8.17.2; the Node binary is 22.23.3. Full candidate lockfile/Vitest and PostgreSQL 17 results come from exact-head CI, not this cache.

From the managed repository root, the actual invocation pattern was:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-67101a60/pgproof-local.mjs .b6-builds/server-review-67101a60/backend-logic roomOnlyMediaBinding
```

Repeat with `resourceDeletionCompletes` for the other exact proof. The final logs are `room-proof.txt` (10/10) and `resource-proof.txt` (9/9).

For the extra cases, create private sibling files in the snapshot's backend tests directory:

1. Copy `roomOnlyMediaBinding.pgproof.mjs` to `reviewerRoomOnly.pgproof.mjs`. Insert `reviewer-extension.txt` immediately before the last `} finally {` (the outer database cleanup). Change only the final `/10 cells passed` label and `receipt.passed !== 10` counter to 15.
2. Copy `resourceDeletionCompletes.pgproof.mjs` to `reviewerDeletionBoundary.pgproof.mjs`. Insert `reviewer-resource-extension.txt` at the same outer-cleanup position. Change the result label to 11 and add `if (receipt.passed !== 11) process.exitCode = 1`.
3. Invoke the same adapter with `reviewerRoomOnly` and `reviewerDeletionBoundary`.

The final logs, `independent-room-proof.txt` (15/15) and `independent-resource-proof.txt` (11/11), both exited zero. The room extension imports the candidate's actual API resolver and delegates its model reads to the disposable database. The resource extension checks captured AFTER-function MD5s and executes those bodies with source helpers and minimal supporting tables. Its tables are explicitly fixtures, not an assertion that the full production catalog was cloned.

Two harness corrections are preserved: `independent-room-proof-setup-failed.txt` records a reviewer INSERT using ON CONFLICT on a fixture without uniqueness; `independent-room-proof-counter-correction.txt` records 15 passing assertions with the original 10-cell result counter. The final extension uses INSERT WHERE NOT EXISTS and the correct count. No candidate SQL or assertion was weakened.

All data is synthetic. No production connection, credentials, external upload, phone action or build was used. The adapter stops and removes each temporary database in its finally block. Full captured server catalog evidence stays at its pinned source commit; no new production read was made.
