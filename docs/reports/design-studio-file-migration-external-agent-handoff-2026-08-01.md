# Design Studio File Migration and Live-Error Handoff

Date: 2026-08-01  
Audience: external debugging/release agent  
Repository: `/home/iamnaym0ri/projects/rora`  
Current branch: `main`  
Current local and pushed commit: `bbdd16c707e351ce79c870db97f2100b19045759` (`file migration`)  
Worktree state before this handoff document: clean

## 1. Read this first

The proposed diagnosis quoted by the owner contains one plausible hypothesis but prescribes the **superseded deployment architecture**.

A frontend/backend version mismatch is still possible and must be checked against the deployed SHA. However, the backend should **not** be redeployed from the root Dockerfile/config set described in that response. Those files were the failed intermediate packaging strategy and were deliberately removed by commit `bbdd16c7` after Design Studio was migrated into the backend and frontend service roots.

The current intended Railway state is:

```text
Railway service root:  /backend-logic       (unchanged)
Builder:               Railpack Node auto-detection
Node:                  22.x from package.json
Start:                 node server.js from package.json
Dockerfile:            absent
.dockerignore:         absent
railway.json:           absent
Procfile:               absent
```

Do not recreate the root Dockerfile, do not restore `backend-logic/railway.json`, and do not change the Railway root to `/` merely to make the old shared directory reachable. That would undo the architectural repair.

Also do not bind, rebind, unbind, seal, suspend, resume, or rotate the reported Verse while diagnosing this UI failure. A valid TESTING binding can remain in place.

## 2. What happened, in order

### Stage A — DS-R5 lived in a repository-root shared tree

At commit `2c0303304e87b5cd2a484d2039630c4d90813571` (`design studio complete plus channel hub polish v1`), Design Studio had been implemented with production-neutral modules under:

```text
shared/designStudio/**
```

Backend production code imported those modules using repository-relative paths. One representative chain was:

```text
backend-logic/server.js
  -> backend-logic/routes.js
  -> backend-logic/verseArch/verseController.js
  -> backend-logic/verseArch/verseService.js
  -> backend-logic/verseArch/designStudio/designStudioService.js
  -> shared/designStudio/logic/presentationOverridesSchema.mjs
```

The frontend also imported the same root tree. Source registration alone did not activate Design Studio; a recipe instance still needed an exact binding.

This layout worked in the repository checkout but violated the backend service boundary. Railway was configured with `/backend-logic` as the service root, so only that directory was present in the backend build/deploy context. A backend import that climbed out to `../shared` therefore referred to files Railway had never included.

### Stage B — the first packaging repair added Docker and the binding operator

Commit `56750edca2872b0494dbd71b7316f819e0c90fdc` (`path resolved`) introduced two distinct bodies of work:

1. A root-context Docker packaging proposal:
   - root `Dockerfile`;
   - root `.dockerignore`;
   - `backend-logic/railway.json` selecting the Docker builder;
   - a production-layout verifier that assembled `/app/backend-logic` plus `/app/shared/designStudio`.
2. The operator-only Design Studio binding lifecycle:
   - `backend-logic/scripts/ops/designStudioBinding.mjs`;
   - `backend-logic/scripts/sql/2026-08-01_design_studio_binding_lifecycle_authority.sql`;
   - lifecycle parser, model, service, errors, tests, and production-registry integration.

The binding lifecycle work remains valid. The Docker packaging half did not.

### Stage C — why the Docker build failed

The Dockerfile assumed its build context was the repository root and issued `COPY` operations for:

```text
backend-logic/package.json
backend-logic/package-lock.json
backend-logic/**
shared/designStudio/**
```

Railway still supplied the already-scoped `/backend-logic` service context. BuildKit could load the referenced Dockerfile, but none of its repository-root-relative `COPY` sources existed inside that context. The supplied build log showed failures for all of these inputs, including:

```text
/backend-logic
/backend-logic/package-lock.json
/shared/designStudio/logic
/shared/designStudio/recipes/channelHub
/shared/designStudio/registryCatalog.mjs
/shared/designStudio/registryDiagnostics.mjs
```

The final message happened to name `registryDiagnostics.mjs`, but that was only one parallel checksum vertex. The actual cause was a complete build-context/topology mismatch. The process never reached Node module linking, `app.listen`, or a database query in that deployment attempt.

### Stage D — the owner rejected the root-shared architecture

The owner clarified the intended ownership boundary:

- Design Studio backend authority belongs under `backend-logic`.
- Design Studio browser code belongs under `rora-frontend`.
- Design Studio is not large or independent enough to justify a repository-root runtime package.
- Railway should continue using the backend service root that worked before; the repository should not force a root Docker build merely to collect one feature's files.

That instruction superseded the Docker topology proposed in commit `56750edc`.

### Stage E — service-local migration in `bbdd16c7`

Commit `bbdd16c707e351ce79c870db97f2100b19045759` completed the migration and was pushed to `origin/main`.

Backend production authority now lives at:

```text
backend-logic/verseArch/designStudio/core/**
```

It contains 22 production-reachable modules:

- neutral Shape Contract and presentation logic;
- Channel Hub contract, preset catalog, and token projection;
- registry catalog and diagnostics.

The complete browser core now lives at:

```text
rora-frontend/src/designStudio/core/**
```

It contains 35 modules: the same 22 neutral/production modules plus browser/test-facing operations, fixture, preview, and Switchboard proof modules that the backend does not need.

All backend production imports were rewritten to the backend-local core. All frontend imports were rewritten to the frontend-local core. The root `shared/designStudio` tree no longer exists.

Because Railway builds the frontend and backend as isolated services, neither service may import source from the other service root. The 22 neutral files therefore exist in both service-local trees. This is controlled duplication, not two independent authorities: `backend-logic/scripts/verifyDesignStudioServiceBoundaries.mjs` byte-compares every backend core module to its frontend counterpart and fails on absence or drift.

The migration commit removed:

```text
Dockerfile
.dockerignore
backend-logic/railway.json
shared/designStudio/**
```

No Procfile was retained. `backend-logic/package.json` now supplies:

```json
{
  "engines": { "node": "22.x" },
  "scripts": { "start": "node server.js" }
}
```

This restores an isolated `/backend-logic` Railway service and avoids a root build-context requirement.

## 3. Binding lifecycle versus file migration

Do not conflate these two changes.

The lifecycle implementation was added in `56750edc`; the file migration in `bbdd16c7` kept it and updated its Design Studio imports. The current persisted binding descriptor is private recipe-instance state under:

```text
verse_recipe_instances.runtime_flags.designStudio
```

Its structure is:

```text
schemaVersion
shapeContractBinding        exact six coordinates
bindingLifecycle            TESTING / SEALED / SUSPENDED metadata
```

The approved Channel Hub coordinates are:

```text
archetypeKey: chat_community
recipeKey: channel_hub
recipeVersion: 1 in storage, normalized to "1" in contract-facing responses
contractSchemaVersion: 1.3.0
presentationCapabilityVersion: 1.1.0
contractHash: sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c
```

The production registry accepts exact TESTING and SEALED descriptors. SUSPENDED and malformed descriptors fail closed. Therefore a correctly stored TESTING binding is sufficient for the owner command and Bootstrap; sealing is not required to make the Studio launch.

This migration execution itself did not apply production SQL or bind a real Verse. The owner/external workflow may have done so later. The current production binding state—including the claim about Verse 151—must be treated as external state and verified, not inferred from Git history.

If the binding CLI genuinely completed against production, do not repeat it. Diagnose reads and deployed code first.

## 4. Correction to the quoted external response

### What remains plausible

A Vercel/Railway version mismatch can explain an unavailable Studio and should be checked. Railway may have retained an older healthy deployment after the `56750edc` Docker build failed.

### What is now incorrect

The latest backend should **not** contain or use:

- the root Dockerfile;
- `.dockerignore`;
- `backend-logic/railway.json`;
- `/app/backend-logic` plus `/app/shared/designStudio` packaging;
- a log line asserting that a detected Dockerfile was used.

Those describe the failed intermediate approach. The desired deployed commit is `bbdd16c7` or a descendant, built by Railpack from `/backend-logic`. Expected evidence is a successful Node/Railpack build, `Server listening`, and `/health` reporting the deployed SHA. Seeing `Using detected Dockerfile` for `bbdd16c7` would be suspicious because no Dockerfile exists in that commit.

The earlier report at `docs/reports/self-verse-variant-layer/design-studio/backend-packaging-design-studio-binding-operator-report.md` remains authoritative for the binding lifecycle design and SQL safety, but its Docker packaging and release instructions are superseded by:

```text
docs/reports/backend-design-studio-service-migration-deployment-sweep-2026-08-01.md
```

That migration report was written before the final commit/push. Its “not committed/pushed” sentence describes the state at report time; Git now shows `bbdd16c7` on both local `main` and `origin/main`. It still does not prove Railway deployed that SHA.

## 5. Important clue in the exact UI message

In the current `bbdd16c7` frontend, the exact message:

```text
The server did not authorize this Design Studio session.
```

is assigned by `rora-frontend/src/designStudio/runtime/DesignStudioRuntime.jsx` when its **local descriptor preflight** fails. In that branch the component returns before calling Bootstrap.

The descriptor must satisfy all of these client-side conditions:

```text
descriptor.status === "available"
descriptor.owner === "design_studio"
descriptor.intent.type === "OPEN_DESIGN_STUDIO"
descriptor.intent.verseId equals the verseId prop
descriptor.binding exists
descriptor.binding.contractHash is a string
```

This makes “the deployed backend rejected Bootstrap” an incomplete diagnosis based on that phrase alone. On the current frontend, the strongest immediate discriminator is whether a Bootstrap request was emitted at all.

The descriptor is produced by the authenticated recipe-state response, converted into the runtime command, checked again by `verseNav.jsx`, passed through the `designStudioRuntime` overlay, and compared again inside `DesignStudioRuntime.jsx`:

```text
GET /verses/:id/recipeState
  -> recipeState.design_studio
  -> runtimeCommands.js
  -> OPEN_DESIGN_STUDIO
  -> verseNav.jsx overlayOverride.props.descriptor
  -> Verse.jsx supplies verseId={payload.id}
  -> DesignStudioRuntime exactDescriptor(descriptor, verseId)
```

A mismatch between `descriptor.intent.verseId` and the overlay's `verseId`/`payload.id`, a stale/malformed descriptor, or stale frontend state can produce the exact visible message without any Bootstrap request. That plumbing should be inspected before concluding that authenticated Bootstrap was rejected.

If the frontend currently deployed is older than `bbdd16c7`, verify that build's source semantics rather than assuming this exact branch behavior.

## 6. Correct live-debug sequence

### Step 1 — establish deployed versions

Confirm the Vercel frontend commit and the Railway backend deployed SHA independently.

For Railway, `/health` exposes `deployedSha`. The target after this migration is `bbdd16c7` or a reviewed descendant. Do not use a successful deployment of `2c030330` or failed `56750edc` as proof that the migration backend is live.

Do not infer backend version from the existence of the frontend command or overlay.

### Step 2 — inspect the recipe-state descriptor

As the authenticated Verse owner, inspect the sanitized JSON body from:

```text
GET /verses/151/recipeState
```

Do not share cookies, authorization headers, tokens, connection strings, or credentials. The relevant field is only:

```text
design_studio.status
design_studio.owner
design_studio.intent.type
design_studio.intent.verseId
design_studio.binding.contractHash
```

For an eligible exact binding it should be an `available` descriptor owned by `design_studio`, with intent `OPEN_DESIGN_STUDIO`, Verse ID 151, and the approved final contract hash.

If `design_studio` is `null`, the backend either cannot resolve the exact lifecycle descriptor/contract or the requester is not being recognized as the active owner. The backend deliberately catches command-descriptor resolution errors in recipe state and emits `null`, so Railway logs around `recipeState.designStudio` also matter.

### Step 3 — determine whether Bootstrap was sent

Clear DevTools Network, launch Design Studio once, and look for:

```text
GET /verses/151/design-studio/bootstrap
```

If no request exists and the exact authorization sentence appears, debug the frontend descriptor/Verse-ID handoff described in section 5.

If the request exists, capture only:

- request path;
- HTTP status;
- JSON response body;
- deployed frontend SHA;
- deployed backend SHA.

Do not capture or transmit headers or credentials.

### Step 4 — interpret an actual Bootstrap response

The current backend mounts these authenticated routes:

```text
GET  /verses/:id/design-studio/bootstrap
GET  /verses/:id/design-studio/targets
POST /verses/:id/design-studio/dry-run
POST /verses/:id/design-studio/apply
```

Interpret status and body together:

- `404` with no Design Studio JSON route shape can mean an old backend or unmounted route.
- `404` with `{code: "not_found"}` means the current route ran but the Verse lookup failed.
- `401` means the backend did not accept the authenticated session.
- `403` with `{code: "forbidden"}` means the active-owner authority check failed.
- `409` with `{code: "design_studio_unavailable"}` means the exact active recipe instance, lifecycle descriptor, frozen registry contract, or compatible canonical config did not resolve.
- `409` with `stale_binding` or `stale_revision` applies to later dry-run/Apply work, not normally the initial Bootstrap.
- `429` means the keyed Design Studio limit rejected the request.
- `503` with `dependency_unavailable` means an existing authority/dependency could not be reached.
- `500` with `internal_error` requires correlation with sanitized Railway logs.

### Step 5 — inspect binding state without mutating it

Only if production access is authorized, use the operator's `inspect` path or an equivalent read-only query. Do not run `bind --confirm` again merely because the UI failed.

Confirm:

- the active recipe instance is `active`;
- identity is exactly `chat_community/channel_hub/1`;
- `runtime_flags.designStudio` parses as the exact lifecycle descriptor;
- lifecycle is TESTING or SEALED, not SUSPENDED;
- contract hash is the final `sha256:5c820...55c0c` digest;
- the Verse canonical Config Core identity/versions are compatible;
- the requester is the active owner member.

### Step 6 — refresh only after code and descriptor truth are known

After confirming the correct backend deployment and recipe-state descriptor, hard-refresh or sign out/in to discard stale frontend/session state. Refreshing is not a substitute for checking the failed branch/request.

## 7. Legacy Customize Design remains separate

The old `design:customize` command and `OPEN_DESIGN_CUSTOMIZE_SHEET` still exist for Channel Hub. This was already recorded as an integration gap and was not caused by the file migration.

It does not explain the Design Studio descriptor/Bootstrap failure. It should be closed separately so an eligible Design Studio binding suppresses the legacy Channel Hub design command and makes Design Studio the sole design authority. Do not use the legacy overlay as a workaround while diagnosing the new Studio.

## 8. Crash-safety sweep included with the migration

The migration commit also fixed deployment assumptions that could hide or repeat failures:

- missing `SESSION_SECRET` now exits instead of accepting the literal string `"undefined"`;
- route-attachment failure is rethrown before listen;
- uncaught exceptions and unhandled rejections exit 1 through bounded shutdown;
- `SIGTERM`/`SIGINT` close the HTTP server cleanly;
- Supabase and Redis health checks are time-bounded;
- Redis is actually probed instead of being reported healthy from configuration alone;
- production without a PostgreSQL session store reports unhealthy;
- settings/messaging filesystem fallback is development-only;
- Node is pinned to 22.x.

These changes do not alter the Design Studio HTTP request/response contract.

## 9. Verification completed before `bbdd16c7`

The final migrated tree passed:

- Node 22 production-layout proof: 433 backend-local modules resolved;
- deliberate missing-core-module negative control;
- direct Node listener/startup proof;
- missing-secret, degraded-health, clean SIGTERM, uncaught-exception, and unhandled-rejection probes;
- Design Studio service-boundary and 22-file browser/backend parity gate;
- backend syntax checks;
- all 22 backend `designStudio*.mjs` suites: 378 assertions, including both disposable PostgreSQL proofs;
- Channel Hub profile contract parity: 20 assertions;
- all six frontend Design Studio contract files: 90 assertions;
- Vite production build: 2,305 modules transformed.

The repository-wide confidence script still has two pre-existing audit-inventory failures because it references migration directories absent even at the starting commit. That mismatch is unrelated to the Design Studio build, route, binding, or runtime error and was not weakened.

## 10. Current known versus unknown state

### Known from Git

- `main` and `origin/main` currently point to `bbdd16c7`.
- The service-local file migration is committed and pushed.
- No root Dockerfile, Railway config file, Procfile, or root Design Studio runtime package remains.
- The binding lifecycle source, CLI, SQL, and tests remain present.
- TESTING bindings are intentionally runtime-eligible; SUSPENDED bindings are not.

### Not proven by Git

- Whether Railway successfully deployed `bbdd16c7`.
- Whether Vercel is serving `bbdd16c7` or another frontend commit.
- Whether the production lifecycle SQL function is installed now.
- Whether Verse 151 currently has a TESTING binding.
- Whether the active session is recognized as the owner.
- Whether the visible failure occurred before Bootstrap or from a different deployed frontend build.

The external agent should resolve those unknowns with read-only deployment, network, recipe-state, and binding inspection before proposing any mutation or architecture rollback.
