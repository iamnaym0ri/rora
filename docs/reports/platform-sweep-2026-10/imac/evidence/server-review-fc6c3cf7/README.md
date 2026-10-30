# Evidence — exact server-source fc6c3cf7

Verdict: ../../server-review-fc6c3cf7.md. Review delta 2c34e54a →
fc6c3cf7f582ce4fadb6e910a8735023c25b7e8e. C=source, I=fixture,
D=disposable PostgreSQL. No physical, production or owner-acceptance evidence.

Use a git archive of the exact source's backend-logic, shared and server report
paths, inside the managed worktree. Reuse the cached dependencies; no install.
Copy only reviewer*.mjs into the extracted backend tests directory; do not edit
tracked candidate files. Set DOTENV_CONFIG_PATH=/nonexistent,
SUPABASE_URL=http://127.0.0.1:9, SUPABASE_SERVICE_ROLE_KEY=local-fixture,
NODE_ENV=test. Fixture gates temporarily use production mode with synthetic
headers. No provider credential or production environment file is needed.

Node22.23.3; Vitest4.1.11:

- Candidate: node node_modules/vitest/vitest.mjs run
  tests/privilegedAuditRequired.test.mjs tests/signupStateGate.test.mjs
  tests/heldTextHold.test.mjs tests/textScreeningGate.test.mjs
  tests/textScreeningTermLists.test.mjs tests/minorSignalsContracts.test.mjs
  →164/164 (candidate-vitest.txt).
- Prior independent reproductions with assertions updated to ACCEPT the fixes:
  reviewerStateFallback.test.mjs→3/3; reviewerAuditOutcomes.test.mjs→13/13.
  reviewer-vitest.txt includes these16 plus the first6 held defect checks.
- reviewerHeldBoundaries.test.mjs→7/7 DEFECT assertions in its final run,
  reviewer-held-boundaries.txt. Six original checks plus the new query-context
  check; do not double-count repeat runs. Real gate/store with memory adapter
  and real request schemas; synthetic downstream writer. Passing means the
  documented flaw is present, not that the feature passes review.
- node --experimental-test-module-mocks pgproof-local.mjs
  <absolute extracted backend> heldTexts → exact candidate migration proof,
  7/8. The only failure is the compound runtime test's final exact-duration
  assertion, after its store write/read succeed. The cluster uses
  America/Chicago and crosses DST; defaults call clock_timestamp separately.
- Same wrapper with reviewerHeldSql → two H4 defect assertions and a separate
  real-store read/write through service_role. Calendar-relative expiry passes.
  Set PROOF_RECEIPT to a local JSON path to save each receipt.

The adapter replaces only startDisposablePostgres, using cached embedded
PostgreSQL18.4 on loopback. The candidate JSON's requested image postgres:17 is
not the actual local engine; logs and reviewer JSON give18.4. pgRestSubset is
not PostgREST. All clusters are stopped and removed in finally.

snapshot-integrity.json verifies2500 extracted tracked blobs against git's
blob hashes (SHA1 of blob header plus bytes). A slower per-file git subprocess
check was stopped and replaced by this completed in-process comparison.
legal-binding-check.json independently compares349 SHA256 bindings against the
server commit plus exact Android ec57baee858e54716a8f3036e63999edaaa4d91d.
All match; activationAllowed=false. Migration/rollback SHA256 and evidence
hashes are recorded in verification.json. Three Vercel deployment guards false.
No complete-suite rerun; accepted historical evidence carries from #1270.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-fc6c3cf7.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-fc6c3cf7/
