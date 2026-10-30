# f8835044 review evidence

Exact source `f8835044db98f8925e3aa102fede24ea601a6e4e`, baseline
`cdfc2419ab393505a918ea17f179452c9b986179`, review #1289. Read
../../server-review-f8835044.md. verification.json records results and hashes.
The five reviewer assertions describe reproduced defects, not acceptance.

Fetched origin/server/platform-sweep, extracted with git archive into the
managed worktree's `.b6-builds/platform-sweep-review-f8835044/source/`.
No existing checkout changed. Cached backend node_modules linked from
`.b6-builds/release-9a2ca7cc/backend-logic/node_modules`. The tracked product,
test and contract blobs are unchanged; 3,895 verified. Only the reviewer test
was added to that snapshot, copied from this evidence folder.

Node used: `/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.
All tests used `NODE_ENV=test`, `DOTENV_CONFIG_PATH=/nonexistent`,
`SUPABASE_URL=http://127.0.0.1:9`, `SUPABASE_SERVICE_ROLE_KEY=local-fixture`.
No production credentials. Verifier material generated in memory, never printed.

From the extracted backend:

```text
NODE node_modules/vitest/vitest.mjs run tests/heldTextOperations.test.mjs tests/heldTextIdentity.test.mjs tests/heldTextHold.test.mjs tests/heldTextRelease.test.mjs tests/feedBatch2CommentRecovery.test.mjs tests/reviewerHeldOperations.test.mjs
```

focused-vitest.txt: 67 candidate tests and five reviewer defect assertions pass;
comment suite fails import because frontend was omitted. comment-recovery-vitest.txt
records a second missing dependency after extracting only commentModel.js.
After extracting exact source rora-frontend/src and package.json, the standalone
same comment suite passes 9/9 (comment-recovery-final.txt). Total 76 candidate
tests and five defect assertions. No source modifications to make tests pass.

From the managed worktree, the same test-only env plus absolute PROOF_RECEIPT
pointing to candidate-held-sql.json:

```text
NODE --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fc6c3cf7/pgproof-local.mjs .b6-builds/platform-sweep-review-f8835044/source/backend-logic heldTexts
```

Exact candidate proof: 14/14. Prior adapter SHA-256
`7a8aed30e9b48d0aed1dfc9acc38349b7ed9d9944b2692bcf9ec84491c9a8ec3`
substitutes cached local PostgreSQL 18.4 on loopback for Docker postgres:17,
creates an isolated database and cleans it up in finally. Real SQL through
pgRestSubset, not PostgREST. Candidate JSON's image label is the requested
Docker version, not the engine actually used here. RLS/ACL and runtime-role
store/read/decision/withdrawal checked; neither live schema nor live runtime
permissions claimed.

carried-findings-identity.json proves unchanged classifier, portal and
decision/release/notice/maintenance code. Earlier R1/R2/R4 fixture results carry.
legal-binding-check.json checks 349 bindings against this source plus exact
Android 7edbe7bc for frontend bindings. All three Vercel deploy guards false;
activationAllowed=false. No build, install, production, phone or social action.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-f8835044.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-f8835044/
