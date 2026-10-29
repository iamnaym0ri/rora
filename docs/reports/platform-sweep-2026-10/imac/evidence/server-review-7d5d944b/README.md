# Independent review evidence — 7d5d944b

Reviewed source: `7d5d944b3b9b56ff5f13778de2a03ded25214138`.
Delta base: `65d3093d641aa268ab91f2d24ea5395cd7b51c93` (#1209).
See ../../server-review-7d5d944b.md for the verdict and scope.

- `verification-results.json`: candidate passes separated from defect reproductions.
- `source-integrity.json`: exact changed bindings, migration/rollback hashes,
  activation state and deployment guards.
- `07.json`, `09.json`, `sequences.json`: exact candidate proofs with independent
  environment annotation. Original proof labels say postgres:17; this local run
  used PostgreSQL18.4. It did not run Docker or connect to production.
- `reviewer-age-races.json`: two real-SQL defect reproductions.
- Logs are fixture-only; no real account, credentials or network provider.

`reviewerAgeRaces.pgproof.mjs` uses the candidate's exact setup/teardown and
real service through pgRestSubset, replacing its examples with two independent
interleavings. Both assertions reproduce defects. `reviewerPushRace.mjs` uses
the candidate's provider-recorder harness, real zone writer and dispatcher;
registration ordering is simulated at the model boundary. Its single passing
assertion reproduces a defect. `reviewerSignupRecovery.test.mjs` uses the
candidate's sign-up boundary fixtures, both real completion handlers, real
legal handler/status reader and real requireAuth. Its two passing assertions
reproduce loss of protection after legal recovery. A subsequent sign-in session
is supplied as a fixture, not claimed as a tested sign-in endpoint.

Reproduce in an isolated extraction of the exact candidate's backend-logic,
shared, rora-admin-portal and scripts trees. Reuse/install its test dependencies
under the applicable relay gate. Copy the three reviewer files into that
extraction's backend-logic/tests directory so their relative imports resolve.
The runtime sources must remain unchanged.

Commands used from backend-logic (Node22.23.3; loopback fixture Supabase URL,
non-secret dummy service key; no .env copied):

```sh
node node_modules/vitest/vitest.mjs run tests/ageSignalService.test.mjs tests/signupBirthday.test.mjs tests/legalAuthBoundary.test.mjs tests/minorSignalsContracts.test.mjs tests/storeRevocationsRoute.test.mjs tests/takedownRequests.test.mjs tests/reviewerSignupRecovery.test.mjs
node --test tests/pushDispatch.test.mjs tests/pushNotificationsV2.test.mjs tests/reviewerPushRace.mjs
```

The local startup adapter replaces only `startDisposablePostgres` using
Node's experimental module-mock hook. It creates a loopback-only temporary
cluster with the cached embedded-postgres18.4 binary, and always stops/removes
it in finally. The candidate proof creates the fixture accounts, roles and
schema and applies the exact SQL; there is no production catalog/application.
From repository root, with PROOF_RECEIPT set to the desired local JSON path:

```sh
node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-7d5d944b/pgproof-local.mjs .b6-builds/platform-sweep-review-7d5d944b/backend-logic ageSignalsTimeZone
node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-7d5d944b/pgproof-local.mjs .b6-builds/platform-sweep-review-7d5d944b/backend-logic storeAgeHoldReasons
node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-7d5d944b/pgproof-local.mjs .b6-builds/platform-sweep-review-7d5d944b/backend-logic ageSignalSequences
node --experimental-test-module-mocks docs/reports/platform-sweep-2026-10/imac/evidence/server-review-7d5d944b/pgproof-local.mjs .b6-builds/platform-sweep-review-7d5d944b/backend-logic reviewerAgeRaces
```

On this host use the pinned executable
`/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node`.
No live, phone, rendered portal, build, install or owner-acceptance proof.
