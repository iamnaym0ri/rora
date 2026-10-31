# Evidence — server cdfc2419

Exact source `cdfc2419ab393505a918ea17f179452c9b986179`; prior review
`fc6c3cf7f582ce4fadb6e910a8735023c25b7e8e`. See ../../server-review-cdfc2419.md.
`verification.json` records counts, limits and SHA-256 values. The reviewer test
contains **defect assertions**: passing means the problem reproduced.

Source fetched from origin and extracted with `git archive` to
`.b6-builds/platform-sweep-review-cdfc2419/source/`. No source checkout was
replaced. Cached dependencies were linked from the existing release-9a2ca7cc
backend. `snapshot-integrity.json` compares all 2,469 tracked backend/shared/portal
blobs with Git after testing. The only added test in that snapshot is the exact
copy of `reviewerHeldRelease.test.mjs` saved here.

With cwd at the extracted backend, Node is
`/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.
Commands used a test-only environment: `DOTENV_CONFIG_PATH=/nonexistent`,
`SUPABASE_URL=http://127.0.0.1:9`, `SUPABASE_SERVICE_ROLE_KEY=local-fixture`,
`NODE_ENV=test`. No production credentials. The verifier key is generated in
memory and never printed. Only nonsense canary text and synthetic fixture users.

```text
NODE node_modules/vitest/vitest.mjs run tests/heldTextIdentity.test.mjs tests/heldTextHold.test.mjs tests/heldTextRelease.test.mjs tests/heldTextPortal.test.mjs tests/heldTextRoutes.test.mjs tests/takedownRequests.test.mjs tests/mainBatch4StagedLookIntoMessage.test.mjs
# candidate-vitest.txt: 110/110

# Copy reviewerHeldRelease.test.mjs into extracted backend-logic/tests first.
NODE node_modules/vitest/vitest.mjs run tests/reviewerHeldRelease.test.mjs
# reviewer-held-release.txt: 5/5 observed-defect assertions
```

For SQL, from the managed worktree root, the same Node/test-only env plus
`PROOF_RECEIPT=<absolute evidence folder>/candidate-held-sql.json`:

```text
NODE --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fc6c3cf7/pgproof-local.mjs .b6-builds/platform-sweep-review-cdfc2419/source/backend-logic heldTexts
```

The adapter is committed at `e5a5b03bcc29a61c22adcadeefc74b6feccd254a`, SHA-256
`7a8aed30e9b48d0aed1dfc9acc38349b7ed9d9944b2692bcf9ec84491c9a8ec3`.
It substitutes cached embedded **PostgreSQL 18.4** on loopback for the candidate's
requested Docker postgres:17; starts an isolated temporary database and stops
and removes it in finally. The unchanged candidate proof executes with real SQL
through `pgRestSubset`, **not PostgREST**. 13/13 pass, including service_role reads
and writes (D-066), ACL/RLS denial, all timestamp combinations, calendar-relative
expiry, maintenance, cascade and data-preserving rollback. The raw JSON `image`
field remains the candidate's requested label, not the local engine identity.

Legal binding comparison uses the exact server source and exact Android
`7edbe7bcce84e043a271e4f525ebfa3245a69f1a` for client-bound files. All 349 match;
activation remains false. Three Vercel guards remain false on both source and
own branch. No live, phone, build, install, store or provider evidence is claimed.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-cdfc2419.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-cdfc2419/
