# Reproduction and evidence

Exact source 7aff4fd2d266b57e9ccf953d9ac18d20fe514174; base R1813399e.
All new reviewer assertions use synthetic data and memory-table RPC doubles.

1. Export `backend-logic`, `shared`, and the server `contracts` directory from
   the exact source into an isolated scratch tree; provide backend dependencies.
2. Run `vitest run tests/pexelsAsPosts228.test.mjs` from the backend: 17 pass.
3. Copy that source test to `tests/reviewerPexels228.test.mjs`, append
   `reviewer-extra.test.inc`, and run it. Expected on this source: 17 pass, three
   fail. `REVIEW` lines give the observed outcomes. The original contract fixture
   is read, not regenerated. No product file is changed by these probes.
4. `pexelsAsPosts.pgproof.mjs` is the original eight-step SQL proof. Hosted
   Security Node Suites runs it on Docker postgres:17. The local `pgproof-local.mjs`
   adapter uses Node's module mocking to replace only disposable database startup
   with a private loopback cluster, leaving proof SQL and assertions unchanged.
   Its binary is `../pg-native/bin` relative to the exported backend. Local
   binary version was 18.4; do not label this local result PG17.

`hosted-ci.json` contains exact-head GitHub run/job reads; `ci-gate.json` is
the source's own `evaluateCi` result. `hosted-proof-excerpts.txt` holds the relevant
PG17 and full-Vitest logs. `bindings.json` verifies the legal hashes against
immutable Git blobs. `focused-tests.log`, `reviewer-tests.log` and `pgproof.log`
contain local results. The source's own tests include service/RPC doubles;
neither those nor this review claim installed/live behavior.
