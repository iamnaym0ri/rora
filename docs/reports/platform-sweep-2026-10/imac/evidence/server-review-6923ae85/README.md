# Reproduction and evidence

Source `6923ae857630da4f0073e7715f15b0be84d41b07`, delta from `3a0ffaad`.
Only backend, contract, legal-manifest and workflow paths were extracted with
`git archive` into `.b6-builds/review-6923ae85`; no environment file was read.
The dependency cache is the same local cache used by the preceding review.

Exact candidate SQL proof:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-6923ae85/pgproof-local.mjs .b6-builds/review-6923ae85/backend-logic readerWorkFileStages
```

`pgproof-local.mjs` changes only the disposable-Postgres launcher: PostgreSQL
18.4 on loopback, no socket, new data directory, automatic stop/removal. No
credential file, production connection or provider call. `pgproof.txt`: 32/32.

For the independent reviewer extension, copy candidate
`tests/readerWorkFileStages.pgproof.mjs` to `tests/reviewerReaderRollback.pgproof.mjs`
and apply `reviewer-rpc.patch` to the copy. Run the same adapter with final
argument `reviewerReaderRollback`. This adds the original Clear regression,
actual Restore/Overturn with pending/clean controls, an ordinary-post real-RPC
control and a mixed-file case. `reviewer-rpc.txt`: 36/36. Valid synthetic
moderator/session data, runtime `service_role`, actual source RPC definitions.

Negative control: in the disposable source copy only, replace the two migration
27 SQL files with their `git show 3a0ffaad:<path>` bytes and run that same extended
proof. `reviewer-rpc-old-negative.txt`: 27 pass / 9 fail, including the original
visible-parent/checking-file/audit-written failure. The ordinary-post control
passes. Restore the candidate SQL in `finally`; both SHA256s were rechecked.
The prior-source failures include expected catalog and guard-retention checks,
not nine independent product defects. No tracked product file was modified.

Focused unit fixtures (from the candidate backend directory):

```sh
DOTENV_CONFIG_PATH=/nonexistent/review.env SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-not-real /Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node node_modules/vitest/vitest.mjs run tests/readerWorkFileStage.test.mjs
```

`fixtures.txt`: 26/26. Local cached Vitest 4.1.11; no package install or build.
Logs have ANSI codes and trailing whitespace removed only. Test credentials
are synthetic. `artifacts.txt` contains the six validated source hashes;
`diff-stat.txt` records the complete scoped diff. `ci.json` and
`ci-selected-lines.txt` are exact-head GitHub read-only receipts.

No phone, live-production, install or owner-acceptance claim. Skills: none.
