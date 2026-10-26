# Exact-source server review evidence

Reviewed server e0854ff535a69717833ab50153142b5e11b187fe against 000327ca7723fc848729078531b5e8db14fc0867. Client source for freeze/Phase 6: 6992502cb33135aa6688c98e70d382483ca026fe. C/I only; no phone or production action.

- `input-hashes.json`, `kit-verification.json`, `boundary-checks.json`: exact inputs, 123-file kit verification, source/freeze/legal comparison. One documented CRLF archive conversion; no unexplained source mismatch.
- `run-review.py`: explicit dummy environment; tests against `.b6-builds/server review e0854ff5`, dependencies linked from the existing release snapshot.
- `contracts-runs.json` and named text outputs: exact published focused tests.
- `pg-runs.json`, `resources-pg.txt`: original 65/65, launcher-only substitution to local Postgres 18.4.
- `independent-pg.mjs`, `pg-independent-runs.json`, `independent-pg.txt`: 70/70, original assertions plus five migration/race/rollback probes. Storage/admission doubles; two actual SQL connections for the added image race.
- `independent-http.test.mjs`, `http-runs.json`, `independent-http.txt`: authoritative final HTTP probes, one guard test passed and three expected-safety assertions failed. These are product findings, not PASS. `independent-http-initial.txt` retains the earlier run before adding the revoked-access case.
- `phase6-negative.mjs`, `phase6-negatives.json`: exact predicate accepts the real owner page and rejects three real mutations. Published second negative is actually another missing-gate mutation, noted as CP05-PHASE6-02.
- `cleanup.json`: owned review database processes exited. No device claim is refreshed.

To reproduce: archive the specified client rora-frontend and server backend-logic/shared into an isolated tree; link existing compatible dependencies (never copy a production .env). Copy the two `imac-*.mjs` launcher files into tests/helpers, `independent-http.test.mjs` to tests/imacResourceReplay.test.mjs and `independent-pg.mjs` to tests/imacResourceOperationPgProof.mjs. The runner records the exact Node arguments. Use `contracts`, `pg`, `http` or `pg-independent` as its argument. `http` must exit 1 on this reviewed source. No generation or refresh of committed fixtures is enabled.

All fixture text, identities and endpoints are synthetic. The request-verifier material in test source is a deterministic test constant, not a production secret. No real account or media data is included.
