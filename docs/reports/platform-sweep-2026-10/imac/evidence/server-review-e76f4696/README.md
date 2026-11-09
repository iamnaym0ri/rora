# Reproduction and evidence

Exact source `e76f4696a30adc56173ca382cba89ae12d34dee7`, direct child of
`7aff4fd2d266b57e9ccf953d9ac18d20fe514174`. Corrective review for 778 and 779 only.

1. Export `backend-logic`, `shared`, `infra/release`, `.github/workflows`, and
   `docs/reports/platform-sweep-2026-10/server/contracts` from the exact source
   into a scratch tree. Supply backend dependencies without changing lockfiles.
2. Copy source `tests/pexelsAsPosts228.test.mjs` to
   `tests/reviewerPexels228.test.mjs`, append `reviewer-extra.test.inc`, and run
   `vitest run tests/reviewerPexels228.test.mjs`. All 28 pass: 24 supplied cases
   and four reviewer cases. The contract fixture is read, not regenerated.
3. The first three reviewer assertions are unchanged from the previous review.
   Private/contact denials now pass. The old separate-carry injection is no
   longer reached (`carryCalls=0`); it proves that obsolete failure path is gone,
   not that the replacement RPC handles an internal failure. The fourth case
   specifically fails the replacement RPC and checks 503/no post/no link/no
   likes, then successful retry, historical carry, and preservation of a later
   unlike. Handler RPCs use memory doubles; the SQL proof below establishes
   actual transaction behavior.
4. Hosted Security Node Suites on the exact source runs
   `tests/pexelsAsPosts.pgproof.mjs` against Docker `postgres:17`: 11/11.
   The local `pgproof-local.mjs` adapter replaces only disposable database
   startup with a private loopback PostgreSQL 18.4 cluster, using Node module
   mocking. The exact source SQL/assertions remain unchanged: 11/11.
   Command: `node --experimental-test-module-mocks pgproof-local.mjs
   <export>/backend-logic pexelsAsPosts`. The local binary is at
   `<export>/pg-native/bin`. Local PG18.4 is supplemental, not local PG17 proof.
   The adapter closes clients and stops its disposable cluster in finally.

The supplied SQL proof uses catalog-pinned bodies for promotion, toggle_like and
account_is_hidden. create_verse_post is a narrow insertion double, not a complete
production schema. service_role calls prove execution under the runtime role;
application, failure injection, concurrency, verify, rollback and reapply are
all exercised in disposable databases only.

`reviewer-tests.log` and `pgproof.log` contain local results. `hosted-ci.json`
and `ci-gate.json` record GitHub reads and the exact source evaluateCi result.
`hosted-proof-excerpts.txt` records PG17 and whole-backend summaries.
`bindings.json` compares bound source Git blobs without reading excluded parking
files. `verification-summary.json` records the disposition and proof limits.
No product source changed. No build, installation, phone or production action.
