# Reproduction

Source: `73bce26d5e376b37fd4cc7bfb8260de890df593e`; review base
`a69e98682a25c5ad6f5e21218ba994c8e9228e5b`. Four validated hashes are in
`artifacts.txt`; exact-head CI summaries and selected test lines are committed.

Extract the candidate's backend, portal, shared, workflow and relevant contract
paths with `git archive` into an isolated directory. The local run used
`.b6-builds/server-review-73bce26d/source`. No environment files were copied.
The backend node_modules symlink points at the existing local dependency cache;
no install or build was performed. Exact-lock results are the independent CI
receipts, not a claim about the local cache.

Run the candidate proofs through the committed adapter:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-73bce26d/pgproof-local.mjs .b6-builds/server-review-73bce26d/source/backend-logic roomMediaSeatBinding
```

Repeat with `resourceDeletionCompletes` and `cs6OwnerHeldMedia`. The adapter
replaces only `startDisposablePostgres`: fresh local PG18.4 cluster, loopback
only, no Unix socket, no credential file, automatic stop and removal. CI uses
the original Docker PG17 launcher. All fixtures are synthetic.

Independent extensions: copy `roomMediaSeatBinding.pgproof.mjs` to
`reviewerRoomBoundary.pgproof.mjs`, inserting `room-extension.txt` immediately
before the S9 check. Copy `resourceDeletionCompletes.pgproof.mjs` to
`reviewerDeletionBoundary.pgproof.mjs`, inserting `deletion-extension.txt` before
C8. Run those names through the same adapter. They add 3 and 2 groups to the
originals; the output denominators are inherited (13/10 and 11/9).
`reviewerDeletionBoundary-harness-error.txt` records the initial isolated
CREATE OR REPLACE parameter-name mismatch, corrected in the final extension;
it is not a candidate failure. Product SQL remains byte-identical to the input.

From the candidate backend directory, with synthetic localhost Supabase config
and DOTENV_CONFIG_PATH=/nonexistent/review.env:

```sh
node node_modules/vitest/vitest.mjs run tests/resourceDeletionCompletes.test.mjs tests/cs6SendContract.test.mjs tests/readerWorkFileParentRead.test.mjs
node tests/modMediaSafetyPublicationGate.contract.mjs
node --test tests/privPortalMount.test.mjs
```

Use the absolute Node path above on this host. The initial Vitest invocation
also named privPortalMount, which is a node:test suite and was correctly excluded;
it was then run under node:test separately (10/10). No double counting.
Logs are normalized only for ANSI escapes and trailing whitespace.

`legal.json` compares all bound hashes directly with exact Git blobs, and checks
that only mediaInvalidation.js / verseResourceService.js bindings changed.
No production reads, builds, phone actions, user emails or social writes occurred.
