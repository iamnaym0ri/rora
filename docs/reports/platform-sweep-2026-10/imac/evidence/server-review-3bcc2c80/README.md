# Independent review evidence

Source: `3bcc2c8017e6338ce4e90bdb91bbbb353e511a06`, base
`78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`. No product edits.

- `source-checks.json`: Git-object hashes, 349 bindings, migrations and guards.
- `ci.json`: final exact-head GitHub check results; required jobs all successful.
- `dependency-environment.json`: cached versions and lock mismatch. Local
  Vitest 4.1.11 / zod 4.3.6 differ from candidate 4.1.12 / 4.6.7. Supabase JS
  2.91.1 and pg 8.17.2 match. No dependency installation occurred.
- `focused-vitest.txt`: seven candidate suites, 64 passing assertions.
- `fence-reproducer.mjs` / `.json`: real Supabase JS with mocked HTTP only.
  Valid default import control; clipped 206 list, malformed list and missing
  RPC after a known withhold each allow the target incorrectly.
- `blur-fence.test.mjs` / `.txt`: reviewer reproduction using the candidate's
  small review fixtures and real handler; one benign withheld object still
  reaches the renderer and HTTP 200. No imagery was used.
- `room-authority.test.mjs`, `hub-replay.test.mjs`, `reviewer-vitest.txt`:
  reviewer additions on candidate fixture scaffolding; two reproduced defects.
  These files retain the explicit snapshot paths used for this run. They are
  review evidence, never production tests or a product fix.
- `pgproof-local.mjs`: startup-only adaptation of the already-reviewed iMac
  helper; exact candidate proof/SQL runs on loopback PostgreSQL 18.4 instead
  of Docker PostgreSQL 17. Four `*-pg18.txt` logs total 80 passing checks.
- `worker.txt`: exact candidate `run_worker_proofs.py --ci`, six files pass.
- `recovery.txt`: setup-only environment failure (requires Linux root/unshare);
  none of its 17 assertions reached product behavior. No local pass claimed.

Reproduction commands use Node at
`/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.
Candidate snapshot is under the managed tree at `.b6-builds/review-3bcc2c80`.
The fixture suites use mocked DB/HTTP, synthetic IDs and harmless text only.
No provider, production, phone, user email or social mutation is involved.

Run the standalone fence proof with the snapshot's `backend-logic` as argv[2].
Run blur via `node --experimental-test-module-mocks --test blur-fence.test.mjs`.
The two Vitest reproductions use this directory as root and `vitest.config.mjs`.
For another checkout, replace the explicit snapshot prefix in those three
fixture files with the corresponding exact-commit snapshot path and make
dependencies resolvable. The temporary dependency symlink was removed after
verification; no node_modules is part of the evidence commit.

For each of `verseChatOperations`, `mediaPrescreen`, `mediaRecheck`,
`rollbackLockFirst`, run:

```text
node --experimental-test-module-mocks pgproof-local.mjs <snapshot>/backend-logic <proof>
```

The adapter needs the existing embedded PostgreSQL binary package; it binds
loopback on a free port, uses a disposable data directory, then stops/removes
it in finally. These are local synthetic proofs, not live D-066 receipts.

The initial import-path suspicion was withdrawn after configuring the fixture:
the module path is valid. `fence-reproducer.json` contains the corrected proof.
