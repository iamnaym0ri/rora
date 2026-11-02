# Reproduction and provenance

Candidate e9bbc8a4b23324b2e99797e73ae0e9a48dee99f0, delta from79172fd4.
Source files came from git archive after fetching origin/server/platform-sweep-22.
No .env, production connection, provider call or phone use. Logs have ANSI and
trailing whitespace removed only. Fixtures contain synthetic credentials only.

`fixtures.txt`: from the candidate backend directory, with local cached dependencies:

```sh
DOTENV_CONFIG_PATH=/nonexistent/review.env SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-not-real /Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node node_modules/vitest/vitest.mjs run tests/readerWorkFileStage.test.mjs tests/publicationGateEdits.test.mjs tests/readerWorkFileParentRead.test.mjs
```

`pgproof.txt`: exact candidate test, only disposable-Postgres launcher adapted to
local PostgreSQL18.4. Adapter starts its own loopback database, no socket, and
stops/removes it in finally. Server's independent proof used DockerPG17.

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-e9bbc8a4/pgproof-local.mjs .b6-builds/review-e9bbc8a4/backend-logic readerWorkFileStages
```

`reviewer-publication.txt`: copy the candidate's server evidence file
`docs/reports/platform-sweep-2026-10/server/evidence/r22-reader-stage-729-730/reviewerReaderPublication.adapted.test.mjs`
to candidate backend `tests/reviewerReaderPublication.test.mjs`; run Vitest with
`-t REVIEWER`. This is exactly our preceding reviewer test with one repository
mock adapted to materialize the actual hold trigger's state.
`reviewer-publication-adaptation.patch` shows that one change.
The same test against79172fd4 gives `reviewer-publication-old-negative.txt`:
pending-parent assertion fails, clean control passes. All other cases skipped.

`reviewer-sql.txt`: copy candidate `tests/readerWorkFileStages.pgproof.mjs` to
`tests/reviewerReaderRollback.pgproof.mjs`, then apply `reviewer-review-clear.patch`
to that copy. Run the same adapter command with final argument
`reviewerReaderRollback`. This adds the real source-defined reviewed-post RPC
and review-version function over narrow fixture tables. Benign child-safety
subject checks are false doubles; moderator/session rows are synthetic.
The actual RPC, publication trigger and release guard run as sourced.
Expected-behavior assertion: Clear must leave parent held while file is checking.
Observed: parent visible, admission checking, audited. All-clear control passes.
All28 candidate steps, including rollback no-erasure/reapply, still pass.
Total29pass/1fail. This is a reproducible defect, not a test-infrastructure failure.

`artifacts.txt`: seven validated SHA256s; `bindings.txt`:351 source hashes in the
virtual candidate+android57bb2008 tree. Only two backend binding hashes changed.
`ci.json` and `ci-selected-lines.txt`: read-only GitHub connector evidence for the
exact head. Public-schema jobs are skipped, not passes. No guard weakened.

Skills: none. MAIN UI TOUCHED: none.
