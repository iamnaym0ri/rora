# Exact-source review evidence

Source: `37f15ac04699ea33df04853db99265b97496b17b`, base liveR85b10e22.
The snapshot is under `.b6-builds/platform-sweep-review-37f15ac0/source/`.
No production credentials or connections. Backend dependencies reuse the prior
exact-lock review cache; lock bytes match. No build/install.

- `source-checks.json`: scope, hashes, unchanged trees,349 bindings.
- `fixtures.txt`:13 selected candidate tests pass;10 unrelated tests not selected.
- `worker.txt`:24 candidate tests pass using real worker functions with mocked I/O.
- `reviewer-worker-failures.py` / `.txt`:5 additional failure cases.
- `pgproof-local.mjs` / `migration21.txt`: exact candidate9-step proof; only the
  disposable cluster startup is replaced with local PostgreSQL18.4, as Docker is
  unavailable. This is not a PostgreSQL17 or production claim.
- `reviewer-rollback-race.mjs` / `rollback-race.txt`: exact one-query rollback
  loses a concurrently committed synthetic value; lock-before-guard control
  refuses and retains it. Both disposable clusters stopped/removed.
- `ci.json`: exact-head green push workflows from the GitHub connector. Empty
  results from its PR-only workflow wrapper were not treated as CI evidence.

From the repository root, with the prepared snapshot:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node \
  --experimental-test-module-mocks \
  docs/reports/platform-sweep-2026-10/imac/evidence/server-review-37f15ac0/pgproof-local.mjs \
  .b6-builds/platform-sweep-review-37f15ac0/source/backend-logic migration21OauthIdentities
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node \
  docs/reports/platform-sweep-2026-10/imac/evidence/server-review-37f15ac0/reviewer-rollback-race.mjs \
  .b6-builds/platform-sweep-review-37f15ac0/source/backend-logic
python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-37f15ac0/reviewer-worker-failures.py \
  .b6-builds/platform-sweep-review-37f15ac0/source/embed-worker
```

Candidate Node command (in snapshot/backend-logic):
`node node_modules/vitest/vitest.mjs run tests/childSafetyCs1PartsStore.test.mjs tests/knownContentHealthReadiness.test.mjs --testNamePattern='release 2.1 F2|storeScanParts:|PS-MON-API-062'`.
Candidate worker command (in snapshot/embed-worker):
`python3 proofs/scan_parts_contract.py`.
