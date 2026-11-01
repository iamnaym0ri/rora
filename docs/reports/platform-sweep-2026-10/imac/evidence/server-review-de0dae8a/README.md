# de0dae8a review evidence

Source `de0dae8a0e5e246c455c953cc41ed3e87edc679c`; baseline f8835044/#1293.
Read ../../server-review-de0dae8a.md. verification.json records counts, limits
and SHA-256 values. Reviewer assertions describe defects; passing means the
problem reproduced.

Fetched origin/server/platform-sweep, then git archive into the managed
worktree's `.b6-builds/platform-sweep-review-de0dae8a/source/`. Cached backend
node_modules linked from `.b6-builds/release-9a2ca7cc/backend-logic/node_modules`.
3,896 tracked backend/shared/portal/frontend blobs unchanged. Only the two
reviewer tests were added to the snapshot; exact copies are saved here.

Node: `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.
Test-only environment for all commands: `NODE_ENV=test`,
`DOTENV_CONFIG_PATH=/nonexistent`, `SUPABASE_URL=http://127.0.0.1:9`,
`SUPABASE_SERVICE_ROLE_KEY=local-fixture`. Verifier material generated in memory
and never printed. No production credentials or services.

From extracted backend:

```text
NODE node_modules/vitest/vitest.mjs run tests/heldTextReconcile.test.mjs tests/heldTextIdentity.test.mjs tests/heldTextHold.test.mjs tests/heldTextRelease.test.mjs tests/heldTextPortal.test.mjs tests/heldTextRoutes.test.mjs tests/heldTextOperations.test.mjs tests/feedBatch2CommentRecovery.test.mjs tests/mainBatch4StagedLookIntoMessage.test.mjs tests/msgMediaSafetySend.test.mjs
# candidate-vitest.txt: 187/187

NODE node_modules/vitest/vitest.mjs run tests/reviewerHeldTerminal.test.mjs
# reviewer-terminal-final.txt: 2/2 defect assertions
```

reviewer-terminal.txt is the earlier 26-case run, which included the candidate's
24 cases plus the two new reviewer cases. The final saved file has only the
two reviewer cases and was rerun; do not count the earlier duplicates as
additional evidence.

From managed worktree, same test-only env, PROOF_RECEIPT set to the absolute
destination JSON in this evidence folder:

```text
NODE --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fc6c3cf7/pgproof-local.mjs .b6-builds/platform-sweep-review-de0dae8a/source/backend-logic heldTexts
# candidate-held-sql.txt/json: 17/17

NODE --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fc6c3cf7/pgproof-local.mjs .b6-builds/platform-sweep-review-de0dae8a/source/backend-logic reviewerHeldTerminal
# reviewer-sql.txt/json: 2/2 defect assertions
```

The reused adapter (SHA-256
`7a8aed30e9b48d0aed1dfc9acc38349b7ed9d9944b2692bcf9ec84491c9a8ec3`)
starts isolated local PostgreSQL18.4 on loopback and removes it in finally.
Real SQL via pgRestSubset, not PostgREST. The raw candidate JSON's postgres:17
image field is its requested Docker label; the log identifies the actual18.4
engine. Runtime connections SET ROLE service_role and America/Chicago.

Reviewer SQL uses the exact migrations10/11 and the real receipt trigger.
A separate fixture writer commits as admin. The held store/decision operates
through service_role. One injected dispatch returns the auth-denial code;
another hook inserts a commit after a runtime SELECT saw no receipt, before
the held decision resumes. Both leave a real message/receipt with a false
refusal. No HTTP, real-account or production occurrence is claimed.

input-artifacts.json verifies both supplied hashes. legal-binding-check.json
checks349 bindings against source plus the previously bound Android7edbe7bc.
Newer Android's pending three bindings are a separate candidate dependency.
activationAllowed=false and all three Vercel deploy guardsfalse. Logs have
trailing blank lines removed only. No build/install/phone/production action.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-de0dae8a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-de0dae8a/
