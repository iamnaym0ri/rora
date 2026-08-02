# Backend Design Studio Service Migration and Deployment Sweep

Date: 2026-08-01  
Repository: `/home/iamnaym0ri/projects/rora`  
Branch: `main`  
Starting HEAD: `56750edca2872b0494dbd71b7316f819e0c90fdc`  
Production mutation status: not deployed; no production database or Railway service was changed

## Executive status

The backend deployment path is fixed and the relevant local release gates are green.

The Railway backend service can retain its existing root directory of `/backend-logic`. The backend is once again an isolated service: every production-reachable backend module lives below `backend-logic`, so a repository-root Docker build context is no longer required. Railway-specific config, the root Dockerfile, the Docker ignore file, and a Procfile are all absent. Railpack can detect `backend-logic/package.json`, install from its lockfile, select Node 22 from `engines.node`, and use the existing `node server.js` start script.

This work has not been committed, pushed, or deployed. The report is a code and local-verification certification, not a claim about external Railway state.

## Root cause reconstructed from the supplied build log

Status: **fixed**

The failed build was not a backend application crash and did not reach a database query. BuildKit failed while calculating Docker `COPY` inputs.

The committed root Dockerfile expected a repository-root context and named these inputs:

- `backend-logic/package.json`
- `backend-logic/package-lock.json`
- `backend-logic/**`
- `shared/designStudio/**`

The Railway service supplied the already-scoped backend directory as its build context. The log therefore reported all of the following as absent from that context:

- `/backend-logic`
- `/backend-logic/package-lock.json`
- `/shared/designStudio/logic`
- `/shared/designStudio/recipes/channelHub`
- `/shared/designStudio/registryCatalog.mjs`
- `/shared/designStudio/registryDiagnostics.mjs`

The first surfaced checksum error happened to name `registryDiagnostics.mjs`, but the parallel BuildKit vertices prove the complete context mismatch. Adding another Docker `COPY`, moving the Dockerfile, or changing the Railway root would only preserve the architectural cause: backend production code importing outside its service root.

The application-side chain that originally forced root packaging was:

`server.js` → `routes.js` → Verse controller/service → `designStudioService.js` → repository-root `shared/designStudio/**`

## Design Studio migration

Status: **fixed**

### Backend ownership

Twenty-two production-authoritative, browser-safe Design Studio modules now live at:

`backend-logic/verseArch/designStudio/core/**`

This set contains the production logic graph, Channel Hub contract/preset/token recipe modules, registry catalog, and registry diagnostics. All backend production imports were rewritten to this backend-local authority.

### Frontend ownership

The complete 35-module browser core now lives at:

`rora-frontend/src/designStudio/core/**`

Frontend source and frontend-oriented tests import only this frontend-local tree. Browser-only fixture, preview, view-model, and Switchboard proof modules remain outside the backend artifact.

### Why there are matching browser modules

The frontend and backend deploy as isolated Railway services. A browser build rooted at `rora-frontend` cannot safely import source from `backend-logic`, just as the backend could not safely import the old repository-root directory. The production-neutral subset is therefore present in both service-local trees, with the backend treated as the authority and an executable parity gate byte-comparing all 22 backend modules to their frontend counterparts.

The parity gate fails if a matching module is absent or if the copies drift.

### Removed root dependency

The repository-root `shared/designStudio` tree is gone. A service-boundary verifier scans executable local import specifiers and proves:

- the backend production graph does not escape `backend-logic`;
- the frontend production graph does not escape `rora-frontend`;
- no executable source retains `shared/designStudio` imports;
- no symlink is used to hide a cross-service dependency;
- the backend and browser authority subset is byte-identical.

## Railway and build configuration

Status: **fixed**

Removed:

- root `Dockerfile`;
- root `.dockerignore`;
- `backend-logic/railway.json`;
- temporary `backend-logic/Procfile` (not retained).

Retained/strengthened in `backend-logic/package.json`:

- `scripts.start = "node server.js"`;
- `engines.node = "22.x"`;
- the package lock records the same Node engine constraint.

No new Railway config file is required. This matches Railpack's Node detection contract: the package `start` script supplies the start command and `engines.node` supplies the runtime version. The current Node 22 pin preserves the same major used by the removed Dockerfile instead of relying on a platform default.

External operator note: keep the existing Railway root directory `/backend-logic`. No root-directory change is required. If a manually configured `RAILWAY_DOCKERFILE_PATH`, custom Docker builder, or custom start-command override exists outside the repository, it should not point at the deleted Dockerfile; the local repository cannot inspect that external state.

## Crash and false-health sweep

### Fixed findings

1. **Missing session secret could be accepted as the literal string `"undefined"`.**

   `String(process.env.SESSION_SECRET).trim()` converted an absent value to a truthy string. Startup now normalizes `process.env.SESSION_SECRET || ""` and exits non-zero when it is absent.

2. **Route attachment failure was logged and swallowed.**

   A failure in `attachRoutes(app)` could previously leave a listener serving an incomplete application. The catch block now logs at fatal level and rethrows before the listener is created.

3. **Unhandled promise rejections did not stop a corrupted process.**

   `unhandledRejection` only logged before. Unhandled rejections and uncaught exceptions now initiate bounded shutdown and exit with code 1.

4. **Termination had no owned graceful-shutdown path.**

   The HTTP server handle is retained. `SIGTERM` and `SIGINT` stop accepting traffic, wait for the server to close, and exit cleanly, with a ten-second forced-shutdown ceiling.

5. **Redis health was an assumed truth.**

   When `REDIS_URL` existed, `/health` returned `redis: healthy` without contacting Redis. It now calls the existing rate-limit health authority and reports readiness honestly.

6. **Dependency probes could hang health indefinitely.**

   Supabase and Redis health probes now have bounded timeouts. The existing PostgreSQL session-store probe remains bounded.

7. **A production service without `DATABASE_URL` could describe its in-memory session store as healthy.**

   Development still supports the default memory store. Production without a configured PostgreSQL session store now reports `sessionStore: unhealthy` and `/health` returns 503.

8. **Settings and messaging could fall back to ephemeral filesystem persistence in production.**

   The `.runtime` file fallback is now available only outside production and only when explicitly enabled. `NODE_ENV` comparison is normalized for case and surrounding whitespace, so values such as `Production` cannot bypass the production guard.

9. **Removing Docker could silently change the Node runtime.**

   Node is pinned to `22.x`, matching the deleted Docker image, and the production-layout proof was run with Node 22.

### Fixed audit mismatches

Two Design Studio isolation suites still searched for old `shared/designStudio` specifiers and treated the relocated frontend core as generic Studio UI. Their assertions now enforce the same isolation properties against `designStudio/core`. No runtime behavior or request/response contract was changed.

### Deferred audit mismatch

Status: **deferred; unrelated and non-regression**

`npm test` runs `tests/confidence.mjs`. Seven checks pass and two checks fail because the test expects `backend-logic/migrations` and `supabase/migrations`, including numbered RLS files 016–037. Neither directory exists in the current worktree or at starting HEAD, and this task did not modify that test.

This is a stale security-audit inventory, not evidence of a module-link, build, startup, health, or Design Studio failure. It was not made to pass by skipping assertions or manufacturing security migrations. It should be reconciled in a separately verified security/RLS task.

## Verification evidence

### Deployment and process gates

- `npx --yes node@22 scripts/verifyBackendProductionLayout.mjs`
  - PASS: 433 production-local modules resolve inside the backend artifact;
  - PASS: deleting one backend core module fails deterministically;
  - PASS: direct Node startup reaches the listener;
  - PASS: missing Supabase/session dependencies produce honest HTTP 503 health;
  - PASS: `SIGTERM` exits 0;
  - PASS: missing `SESSION_SECRET` exits non-zero;
  - PASS: uncaught exception exits 1;
  - PASS: unhandled rejection exits 1.
- `npm run verify:design-studio-boundaries`
  - PASS: zero-config Railpack package descriptors;
  - PASS: 22 backend core files match browser counterparts;
  - PASS: backend and frontend production imports stay inside their service roots.
- `npm run check:syntax`
  - PASS.
- `git diff --check`
  - PASS.

### Design Studio and frontend gates

- All 22 `backend-logic/tests/designStudio*.mjs` files passed: 378 assertions, including both disposable PostgreSQL suites.
- `backend-logic/tests/channelHubProfileContractParity.mjs` passed: 20 assertions.
- All six frontend `src/designStudio/__tests__/*.contract.mjs` files passed: 90 assertions.
- `rora-frontend: npm run build` passed: 2,305 modules transformed and production assets emitted.
- The binding lifecycle package gate passed against a disposable PostgreSQL 18 cluster; no shared or production database was contacted.

### Repository-wide confidence command

- `npm test`: 7 passed, 2 failed.
- Both failures are the pre-existing missing RLS migration inventory described under **Deferred audit mismatch**.

## Redeploy verdict

Status: **clear for backend code redeploy, subject to normal commit/push and external-setting sanity**

The failure mode in the supplied log is eliminated rather than repackaged. With Railway still rooted at `/backend-logic`, the service contains its complete production graph and Railpack has everything it needs in that directory. The relevant module graph, Node 22 startup, fatal paths, health behavior, Design Studio contracts, binding authority, disposable-database proofs, and frontend build all pass.

Before triggering Railway, commit and push the reviewed local diff. No real binding, SQL migration, production database operation, or deployment was performed during this work.
