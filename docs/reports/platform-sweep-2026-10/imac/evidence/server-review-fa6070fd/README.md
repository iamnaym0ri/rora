# Review evidence for fa6070fd

These are review observations against existing canonical IDs, not new duplicate
register findings. See `../../server-review-fa6070fd.md` for the verdict.

- `input-verification.json`: exact fetched source and supplied artifact hashes.
- `verification-results.json`: test counts, setup corrections and proof limits.
- `focused-tests.log`: candidate fixtures, 106/106.
- `deletion-postgres18.log`, `takedown-postgres18.log`: exact candidate scripts,
  independently run on disposable PostgreSQL18.4, 11/11 and7/7.
- `pgproof-local.mjs`: replaces only the candidate Docker startup helper with
  an isolated loopback database, stopped and removed on completion.
- `legal-bindings.json`: all11 changed hashes checked against their exact blobs.
- `migration-and-scope-check.json`: migration/rollback hashes and product delta.
- `review-observations.json`: canonical IDs and required/additional observations.
- `text-forward-replay.test.mjs`, `text-staged-bypass.test.mjs`: independent
  additions to the candidate's existing mock harnesses. Four passing assertions
  reproduce defects. They are not product acceptance tests.
- `reviewer-reproductions.log`: all four reproductions run successfully.

The tests resolve the exact extracted candidate at
`.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic`, relative to the
repository root, with its local `node_modules`. No production credentials or
environment files belong in that snapshot. It must also contain the candidate's
`shared`, `rora-admin-portal` and server report files for imported fixture paths.
No product source is changed by the reviewer tests.

Reproduction from the repository root (use the locally available Node22 binary):

```sh
SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=fixture-only node .b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/node_modules/vitest/vitest.mjs run --config docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fa6070fd/review.vitest.config.mjs --reporter=verbose
node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fa6070fd/pgproof-local.mjs .b6-builds/platform-sweep-review-fa6070fd/source/backend-logic accountDeletionReview
node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fa6070fd/pgproof-local.mjs .b6-builds/platform-sweep-review-fa6070fd/source/backend-logic takedownRequests
```

The PostgreSQL adapter is macOS x64 specific because it reuses the already
installed embedded PostgreSQL binary. Other hosts can run the candidate's
unmodified Docker proofs instead. No image content or external service is used.
