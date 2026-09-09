# Rora Private Data Plane Security Closure Preparation

**Date:** 2026-08-30
**Phase:** Repository security closure preparation
**Verdict:** **GREEN**

## Executive Summary

Repository-side exposure of the managed Supabase PostgreSQL credential is closed at the current worktree HEAD. The two tracked legacy regression scripts no longer contain a database URL, username, password, managed host, or fallback credential. They now require an explicit `DATABASE_URL`, exit with status 2 when it is missing or invalid, and preserve their previous PostgreSQL SSL/client behavior when configured.

A dependency-free tracked-source scanner and a separate GitHub Actions workflow now guard pull requests and pushes. Findings contain only file, line, rule identifier, and an explicit redaction notice. Tests prove detection of a representative fake database credential and a generated fake Supabase service-role JWT, prove that the values do not reach scanner output, and prove that a rule-specific local suppression works.

No managed password was rotated. No production, database, Storage, media, Realtime, Tailscale, DNS, Railway, migration-data, or self-hosted service state was changed. The credential remains valid by instruction until the coordinated cutover/security stage.

Status distinctions:

- **Fixed:** both tracked regression-script copies were removed; mandatory environment configuration, error redaction, repository scanning, and CI enforcement were added.
- **Partially fixed:** HEAD is clean, but the old value remains in one Git commit and the live managed password remains valid.
- **Deferred:** live password rotation, any history rewrite, production secret updates, and destructive disposition of the ignored local backup.
- **Audit mismatch:** the original repository state treated a live managed credential as a developer-script literal even though neither script was part of runtime or an npm command.

## Recon Baseline

The controlling recon report established that the normal browser has no direct database, RPC, Supabase Auth, Storage upload, or Storage mutation path. This task did not revisit those results. It addressed the specific repository credential finding from `docs/reports/infrastructure/private-data-plane-recon.md`.

Before remediation:

| Finding | Baseline result | Classification |
|---|---:|---|
| Tracked files containing the exact known managed DB credential | 2 | Developer scripts |
| Tracked files containing the corresponding managed DB host | 2 | Same developer scripts |
| Target scripts imported by application runtime | 0 | Not runtime |
| Target scripts referenced by tracked npm scripts | 0 | Not npm-operated |
| Historical commits reviewed for these paths | 1 | Git history |
| Historical commits containing an embedded database password in either path | 1 | Historical exposure |

The two affected paths were:

- `backend-logic/_regression_tests.cjs`
- `backend-logic/_phase4_regression_tests.cjs`

Credential values were not reproduced in this report or in verification output.

## Known Credential Exposure

Both regression scripts previously constructed `pg.Client` with the same inline managed PostgreSQL connection string. That string included a plaintext database password and named the managed Supabase pooler. The scripts perform real SQL when deliberately run, including mutations and cleanup in the phase-4 script, so silently choosing a replacement database would have been unsafe.

The exposure characteristics are:

| Property | Result |
|---|---|
| Git tracked | Yes |
| Plaintext in source before this change | Yes |
| Runtime imported | No evidence found |
| npm-script entrypoint | No evidence found |
| Still present in current worktree source | No |
| Still present in Git history | Yes |
| Managed password still valid | Intentionally unchanged |

The live credential must be treated as exposed even though the scripts were developer-only. Removing it from HEAD limits future propagation but cannot invalidate copies already cloned, cached, logged by external systems, or retained in repository history.

## Runtime/Script Classification

| Surface | Classification | Change in this phase |
|---|---|---|
| Rora backend application runtime | **LIVE RUNTIME** | None |
| Embed/aesthetic workers and scheduled tools | **LIVE/OPERATIONAL WORKER** | None |
| `_regression_tests.cjs` | **DEVELOPER SCRIPT** | Inline credential replaced with required env config |
| `_phase4_regression_tests.cjs` | **DEVELOPER SCRIPT** | Inline credential replaced with required env config |
| SQL restore and Storage migration artifacts | **MIGRATION ARTIFACT** | Not modified |
| `docs/parking.md` credential-shape examples | **FAKE DOCUMENTATION VALUE** | Exact fingerprint allowlist only |
| Prior recon and migration reports | **HISTORICAL DOCUMENT** | Not sanitized or rewritten |
| Ignored backend environment backup | **LOCAL SECRET FILE** | Not read, deleted, or modified |

This work does not change application request/response contracts, backend service signatures, database queries, or regression semantics after connection establishment.

## Code Remediation

Both scripts now import `createRegressionDatabaseConfig` and `redactRegressionDatabaseError` from `backend-logic/scripts/security/regressionDatabaseConfig.cjs`.

The helper:

1. reads only `DATABASE_URL`;
2. trims surrounding whitespace;
3. rejects missing configuration;
4. rejects malformed URLs and non-PostgreSQL schemes;
5. returns the same `ssl: { rejectUnauthorized: false }` setting used previously; and
6. redacts the complete URL, username, password, hostname, and host/port from reported database errors.

Missing or invalid configuration exits before `pg.Client` is constructed or any SQL runs. The message explicitly says that the regression script did not run, so this state cannot be mistaken for a passing test.

The test SQL, assertions, cleanup behavior, compiler checks, and pass/fail exit behavior were otherwise preserved. The existing scripts continue to use their pre-existing console output for test assertions; no new `console.log` or `console.error` calls were added.

## Environment Contract

The sole connection contract is:

| Variable | Required | Default/fallback | Validation | Logging behavior |
|---|---|---|---|---|
| `DATABASE_URL` | Yes | None | Valid PostgreSQL URL scheme | Value and connection identity are redacted |

Operational consequences:

- An absent or blank value exits 2 before connecting.
- An invalid URL or wrong scheme exits 2 before connecting.
- An explicitly supplied PostgreSQL URL is passed to `pg.Client`.
- Nothing implicitly selects the restored self-hosted database.
- Nothing implicitly selects managed Supabase.
- The caller remains responsible for selecting the intended database and authorization scope.

The scripts remain intentionally dangerous integration/regression utilities when pointed at a real database. Environment-driven configuration prevents accidental credential publication; it does not make their SQL read-only.

## Git History Assessment

Safe history inspection found one commit affecting the target paths and confirmed embedded database-password material in that commit. The old value was not printed during inspection.

**History rewrite classification: RECOMMENDED.** This classification assumes the repository is access-controlled but may have multiple existing clones, CI caches, or collaborators. It escalates to **REQUIRED** if the repository or any credential-bearing commit was ever public, mirrored to an untrusted system, or shared with a party that should not retain database access.

A rewrite is not sufficient on its own. Every clone and mirror must be coordinated, old refs and caches may persist, and the managed database password must be rotated regardless. Rewriting now, while the password intentionally remains active for production cutover, would create operational disruption without invalidating the credential.

No history rewrite, force push, branch deletion, reflog cleanup, or remote mutation was performed.

## Local Ignored Secret Files

The local file `backend-logic/.env.bak-1788037261` is present, ignored by Git, and not tracked. Its content was not opened or printed in this phase.

Risk:

- it may retain a usable copy of the managed database credential or other production secrets;
- ignored status prevents ordinary commits but does not protect local backups, endpoint compromise, broad archive tools, or accidental manual sharing; and
- it may become stale and misleading after rotation.

Recommended later disposition:

1. confirm whether it is still operationally needed without displaying values;
2. transfer any required configuration to the approved secret manager;
3. securely remove the backup only with explicit destructive-action authorization; and
4. verify no sibling backups, workstation archives, or CI artifacts retain the retired credential.

The file was not deleted because the brief explicitly prohibited destructive cleanup in this phase.

## Secret Scanner

`scripts/security/scan-secrets.mjs` scans the current contents of files returned by `git ls-files`. It has no third-party runtime dependency and does not need live secrets.

Rules currently cover:

- PostgreSQL URLs with embedded username/password authority;
- modern Supabase secret-key format;
- JWTs whose decoded payload role is `service_role`;
- reliable OpenAI, Anthropic, GitHub, Google API, and Stripe secret-key shapes.

The scanner deliberately does not flag every reference to `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, or an external-provider variable name. Variable names are contracts, not secrets. Broad variable-name blocking would make CI noisy and encourage unsafe global suppression.

Finding output contains:

- normalized repository path;
- line number;
- rule identifier; and
- the phrase `value redacted`.

It never emits the matched value or a source snippet. Binary files are skipped. During a dirty local run it also skips tracked paths already deleted in the worktree; a committed CI checkout contains only the resulting tracked tree.

The scanner accepts repeatable `--path` arguments for isolated tests and `--no-allowlist` for verifying raw detection behavior.

## CI Guardrail

`.github/workflows/secret-scan.yml` is a standalone workflow. A new file was used because `.github/workflows/rora-baseline.yml` already had unrelated concurrent changes.

The workflow runs on:

- every pull request;
- pushes to `main`; and
- pushes to `master`.

It grants only `contents: read`, installs no repository dependencies, and executes:

1. the regression database configuration unit test;
2. scanner detection/redaction/suppression tests; and
3. the tracked repository scan.

A future committed matching credential therefore produces a redacted GitHub annotation and a nonzero job result. CI requires no production secret.

## False Positive Policy

Suppressions are local and rule-specific.

Two mechanisms exist:

1. an inline marker naming the exact rule on the same line; and
2. `.secret-scanner-allowlist.json`, which requires exact repository path, rule identifier, and SHA-256 fingerprint of the matched value plus a reason.

The repository allowlist contains exactly two entries for the obvious fake PostgreSQL syntax examples in `docs/parking.md`. Because the match fingerprint is exact, replacing either placeholder with different credential-like material causes the scan to fail. No directory, extension, documentation tree, provider category, or historical-report category is globally disabled.

New suppressions should be reviewed as security changes. A value should be made obviously fake first; suppression should be used only when the example's credential shape is materially useful.

## Tracked Repository Census

The post-remediation census used both exact comparison against the historical value and pattern scanning without printing match contents.

| Census item | Before | After | Classification |
|---|---:|---:|---|
| Files with exact known managed DB credential | 2 | 0 | Fixed |
| Files with known managed DB host | 2 | 0 | Fixed |
| Target scripts with inline connection URLs | 2 | 0 | Fixed |
| High-risk scanner findings after local suppression | Not guarded | 0 | Fixed/guarded |
| Exact local documentation suppressions | 0 | 2 | Fake documentation values |
| Tracked files containing PostgreSQL scheme text | 4 baseline paths | 2 current paths | Fake/docs/non-password examples |
| Current PostgreSQL scheme-text occurrences | Not used as baseline gate | 5 | Non-secret syntax/reference census |
| Tracked files containing `DATABASE_URL` text | Not used as secret gate | 80 | Runtime/script/docs/config references |
| `DATABASE_URL` text occurrences | Not used as secret gate | 225 | Variable references, not embedded values |
| Current exact service-role JWT findings | Not guarded | 0 | Clean |
| Current provider-key findings | Not guarded | 0 | Clean |
| Ignored backend environment backup | Present | Present | Deferred local risk |

The 80 `DATABASE_URL` reference files include runtime environment reads, operational scripts, SQL comments/functions, tests, CI configuration, and documentation. They do not represent 80 credentials. The scanner differentiates embedded credential material from safe variable-name use.

No migration artifact named in the brief was modified or sanitized.

## Rotation Plan (Not Executed)

The managed password remains valid because managed Supabase still participates in the migration/cutover program. Rotation must be coordinated with the final managed dump and application cutover.

Configuration surfaces to inventory and update at rotation time:

- Railway/production backend `DATABASE_URL` configuration;
- direct-PostgreSQL worker and scheduled-builder environments;
- embed-worker and aesthetic-builder deployment environments where applicable;
- GitHub Actions `secrets.DATABASE_URL` used by database-backed gates;
- developer/operator secret-manager entries and local `.env` files;
- these two legacy regression scripts' caller environments;
- migration, dump, synchronization, and cutover tooling; and
- any retained break-glass or managed-database diagnostic configuration.

Preferred coordinated sequence:

1. Assign an owner and maintenance window; enumerate active consumers from deployment configuration rather than repository names alone.
2. Prepare replacement secret-manager entries and deployment changes without committing a value.
3. Freeze managed writes for the final cutover window.
4. Take and verify the final managed dump/synchronization using the still-valid credential.
5. Switch the already-tested production environment to the private data plane and verify application/worker health.
6. Rotate the old managed Supabase database password immediately after no production workload needs it.
7. Update or retire any deliberately retained managed-database tooling, then prove the old password no longer authenticates without logging either value.
8. Review CI, Railway, worker, developer, and backup surfaces for stale copies.
9. Coordinate any history rewrite and clone/cache cleanup after rotation so it cannot be confused with credential invalidation.

If rotation must occur before cutover, treat it as a production maintenance change: update the provider credential and every active consumer atomically, restart affected services, and perform backend/worker smoke tests. That alternative was not attempted here.

## Tests

All tests used fake or absent connection configuration. No test connected to production, managed Supabase, or the restored self-hosted database.

| Verification | Result |
|---|---|
| Regression config helper: missing, invalid, configured, SSL, redaction | PASS |
| `_regression_tests.cjs` absent `DATABASE_URL` | PASS: exit 2, explicit did-not-run message |
| `_phase4_regression_tests.cjs` absent `DATABASE_URL` | PASS: exit 2, explicit did-not-run message |
| Both scripts with an unreachable fake explicit URL | PASS: config accepted, connection failure exit 1 |
| Both fake connection failure outputs | PASS: URL/user/password/host absent |
| Representative fake embedded DB credential detection | PASS |
| Representative generated fake service-role JWT detection | PASS |
| Scanner finding redaction | PASS |
| Inline rule-specific fake-value suppression | PASS |
| Full tracked-worktree scan | PASS: 2 exact documentation suppressions |
| Explicit scan of all newly added security files | PASS: 0 findings |
| Node syntax checks for six changed/added JavaScript files | PASS |
| Exact known credential in current tracked worktree | PASS: 0 files |
| Known managed host in current tracked worktree | PASS: 0 files |

The full local scan checked 2,808 text files. Three pre-existing tracked worktree deletions were skipped; none is part of this security slice. Temporary scanner fixtures were created under a unique OS temporary directory with fake values and removed in a `finally` block.

## Coordination With Opus

Opus owns the Media Gateway architecture and implementation. This security slice did not edit media helpers, Storage routes, public/private byte delivery, media response projections, frontend/Admin renderers, upload handling, or the pending media contract report.

The shared worktree was dirty before this task. Both target regression scripts were unchanged at baseline, so they were safe to edit. The existing baseline GitHub Actions workflow had unrelated concurrent changes, so it was not modified; the secret guardrail is isolated in a new workflow.

At completion, `docs/reports/infrastructure/private-data-plane-media-gateway-report.md` was not present. No media migration was inferred or started.

## Known Remaining Security Work

Required later:

- rotate the exposed managed database password at the coordinated cutover/security stage;
- update every active deployment, worker, CI, operator, and migration surface that still needs managed DB access;
- verify the retired password no longer authenticates; and
- reassess local backups and external caches.

Recommended later:

- coordinate a Git history rewrite under the trust assumptions described above;
- audit repository hosting, forks, mirrors, CI artifacts, chat/ticket attachments, and developer clones for the retired value; and
- expand scanner rules only for additional high-confidence Rora provider formats, with tests and narrow suppressions.

Deferred pending explicit authorization:

- deletion of the ignored backend environment backup;
- remote history rewriting/force pushing; and
- any production or provider credential mutation.

## Verdict

**GREEN — repository security closure preparation is complete.**

Both tracked regression files are free of the known live credential and managed host. No replacement credential is hardcoded. Their explicit configuration path remains usable, missing configuration cannot be mistaken for PASS, failures redact connection identity, repository scanning is tested, and CI will reject representative future leaks with redacted output.

This verdict does not mean the credential is fully remediated globally. History exposure and the still-valid managed password remain deliberately open until the coordinated cutover/security stage.

Stop condition reached. Media migration, credential rotation, history rewriting, Tailscale, production, database, Storage, and Realtime work do not follow in this phase.

## Evidence Index

| Topic | Evidence |
|---|---|
| Mandatory script configuration | `backend-logic/_regression_tests.cjs:3-16`; `backend-logic/_phase4_regression_tests.cjs:4-17` |
| Redacted script failures | `_regression_tests.cjs:115-118`; `_phase4_regression_tests.cjs:283-286` |
| Environment validation and preserved SSL | `backend-logic/scripts/security/regressionDatabaseConfig.cjs:3-38` |
| Connection error redaction | `backend-logic/scripts/security/regressionDatabaseConfig.cjs:40-71` |
| Environment/redaction unit test | `backend-logic/scripts/security/testRegressionDatabaseConfig.cjs:1-54` |
| Scanner rule set | `scripts/security/scan-secrets.mjs:12-44` |
| Tracked-file discovery and exact allowlist | `scripts/security/scan-secrets.mjs:86-124` |
| Service-role JWT classification | `scripts/security/scan-secrets.mjs:126-149` |
| Redacted finding output | `scripts/security/scan-secrets.mjs:162-239` |
| Scanner behavioral test and fixture cleanup | `scripts/security/test-secret-scanner.mjs:1-65` |
| Exact fake-example allowances | `.secret-scanner-allowlist.json:1-17` |
| CI enforcement | `.github/workflows/secret-scan.yml:1-33` |
| Ignored backup status | `backend-logic/.env.bak-1788037261` existence/check-ignore/tracking checks; content not read |
| History exposure | safe `git rev-list`/`git show` structural scan: 1 reviewed commit, 1 exposed commit; value not output |
| Before/after census | safe exact-value/host structural comparison and redacted scanner runs described in Tests |
| Controlling architecture recon | `docs/reports/infrastructure/private-data-plane-recon.md` |
| Assignment and stop condition | `docs/parking.md` |
