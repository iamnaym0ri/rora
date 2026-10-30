# Review evidence — 2c34e54a

Exact source 2c34e54a2c3511da4a0690ec5eaeb777b033e103, delta from
35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5 (#1258). Full verdict:
../../server-review-2c34e54a.md. C=source, I=fixture, D=disposable SQL.
No physical/production/owner-acceptance proof this turn.

Run from a git archive of the exact source's backend-logic, shared, embed-worker
and server report directory. Reuse cached dependencies; no package installation.
Node22.23.3, Vitest4.1.11. Set DOTENV_CONFIG_PATH=/nonexistent,
SUPABASE_URL=http://127.0.0.1:9 and SUPABASE_SERVICE_ROLE_KEY=local-fixture.
NODE_ENV=test; gate fixtures temporarily set local NODE_ENV=production with
synthetic request headers. No real env file or provider credential.
Copy reviewer fixtures into extracted backend tests/ (untracked additions only).

- Candidate Vitest: node node_modules/vitest/vitest.mjs run
  tests/{originLock,signupCountryGate,signupStateGate,appVersionGate,
  privilegedAuditRequired,sweepHardening,showcaseUploadStatus,childSafetyL1Stage}.test.mjs
  gives96/96. Expand the file list if the shell does not support brace expansion.
- Candidate Node: node --import <absolute test-keepalive.mjs> --test
  tests/{pushDispatch,pushRegistration,pushAccountBoundaries,pushNotificationsV2,
  pushCurrentEligibility}.test.mjs gives143/143. Keepalive only sustains the
  unref timeout in the unchanged registration test. candidate-push.txt contains
  TAP outcomes; routine fixture logger lines are omitted.
- node --test tests/reviewerPushRenewal.mjs:1/1 acceptance. This is the prior
  reproduction with assertions changed to require older write refusal and
  suppression under the newer zone. The interleaving is unchanged.
- Vitest tests/reviewerUploadStatus.test.mjs:2/2 acceptance. Prior reproduction
  assertions now require expired/pending and media.resourceId.
- Vitest tests/reviewerStateFallback.test.mjs:3/3 DEFECT assertions (real login
  and OAuth handlers, model doubles). Never a real minor.
- Vitest tests/reviewerAuditOutcomes.test.mjs:13/13 DEFECT assertions: all12
  real action services with failing model boundary, plus successful creation.
  Audit recorder returns persistence success. No live portal writes.
- node --experimental-test-module-mocks pgproof-local.mjs <candidate-backend>
  leastPrivilegeGrants:10/10. Exact candidate migration proof, replacing only
  Docker startup with a loopback disposable PostgreSQL18.4 cluster.
- Same command with reviewerPushSql:2/2, two service_role connections, real
  model plus pgRestSubset. This is NOT PostgREST. Both successful and omitted
  newer-zone writes fence the earlier renewal and its zone. PROOF_RECEIPT names
  a local JSON output. Clusters are removed in finally.
- python3 <server-evidence>/r2-hardening/embed_worker_auth_contract.py
  <candidate>/embed-worker/rora_embed_worker.py:8 auth cases,9 route checks.
  Extracted function and AST evidence, not running FastAPI evidence.

The grant receipt's image field is the candidate's requested Docker image;
grants.txt records the actual local PostgreSQL18.4 engine. No postgres17 or
local PostgREST claim. Parent report distinguishes author evidence.

snapshot-integrity.json verifies all2527 extracted tracked blobs unchanged.
legal-binding-check.json uses candidate server plus Android32f7c44b, all349
bindings matching. No legal activation, build/install, phone or social action.
