# Backend Packaging Repair and Design Studio Binding Operator Report

Date: 2026-08-01  
Execution key: `rora_backend_packaging_repair_design_studio_binding_operator`  
Implementation verdict: **GREEN — source and disposable-environment certification complete**  
Release state: **inactive — no deployment, migration application, or real Verse mutation occurred**

## 1. Executive verdict

Both scoped problems are fixed in repository source:

1. The backend now has an explicit repository-root Docker build boundary. Its runtime topology is `/app/backend-logic` plus the narrowly selected production `shared/designStudio` graph under `/app/shared/designStudio`. A Node.js 22 fresh-artifact proof installs production dependencies, resolves the complete backend graph, imports both Design Studio authorities through normal startup, reaches the existing `npm start` listener, and deliberately fails when the formerly missing shared module is removed.
2. Design Studio instance bindings now have one canonical operator-only lifecycle authority. A thin CLI validates through `PRODUCTION_SHAPE_CONTRACT_REGISTRY`; one service-role-only SQL function locks the exact active recipe instance, preserves sibling flags, enforces the closed state machine, updates the binding, and inserts the existing owner audit event atomically. Testing bindings can unbind; sealed and suspended bindings cannot. Suspension preserves the binding and seal lineage, while rotation is the explicit successor path.

The implementation is GREEN rather than deployed. The new lifecycle function and the previously authored profile function both remain unapplied, as required. Railway service settings, migrations, deployment, and live canary work are documented handoff steps only.

## 2. Baseline and worktree ownership

- Branch: `main`
- Baseline HEAD: `2c0303304e87b5cd2a484d2039630c4d90813571`
- Baseline subject: `design studio complete plus channel hub polish v1`
- `origin/main` matched the same commit at recon time.
- Pre-existing worktree change: `docs/parking3.md` was modified before implementation and is owner-authored task material. It was read through EOF and left untouched.
- No other pre-existing modified or untracked file was found.
- The failed revision does contain `shared/designStudio/logic/presentationOverridesSchema.mjs`; `git ls-tree` proves it is tracked at the baseline HEAD.
- No Dockerfile, Railway config-as-code file, Nixpacks file, Procfile, `.dockerignore`, or `.railwayignore` existed at baseline. Neither `.gitignore` excluded `shared/**`.

## 3. Checkpoint A findings

### 3.1 Exact crash chain

The production module-link chain was:

```text
/app/server.js
  -> /app/routes.js
  -> /app/verseArch/verseController.js
  -> /app/verseArch/verseService.js
  -> /app/verseArch/designStudio/designStudioService.js
  -> ../../../shared/designStudio/logic/presentationOverridesSchema.mjs
  -> /shared/designStudio/logic/presentationOverridesSchema.mjs  (missing)
```

`verseController.js` also imports the Design Studio route/controller chain, which reaches the same service. The failure occurs during ESM linking, before `app.listen` and before a database request.

### 3.2 Deployment cause

The crash pathname proves the deployed application root was the contents of `backend-logic`, mounted as `/app`:

```text
old source root       backend-logic/
old runtime workdir   /app
backend entrypoint    /app/server.js
shared import result  /shared/designStudio/...       outside /app
```

The required source file existed in Git, and no repository ignore rule removed it. The omission therefore occurred at the service build-context boundary, not at commit or Node resolution ownership.

No repository descriptor recorded whether the old image was owned by a Railway Root Directory, Railpack detection, or another dashboard setting. Railway CLI credentials/configuration were not installed or available, and the brief prohibited deployment access. The exact external dashboard value is therefore not inspectable repository truth. The observed filesystem is conclusive; the most likely mechanism is a backend service Root Directory of `/backend-logic`.

Railway documents that a configured Root Directory makes build and deploy commands operate inside that directory, while config-file location is separate. It also documents that Docker deployments default to Dockerfile `CMD`/`ENTRYPOINT`. These are the external assumptions used in the handoff, not claims that the dashboard was changed during this execution. See [Railway build configuration](https://docs.railway.com/builds/build-configuration), [config-as-code reference](https://docs.railway.com/config-as-code/reference), and [build/start commands](https://docs.railway.com/builds/build-and-start-commands).

### 3.3 Runtime-flag writer inventory

| Path | Existing authority | Concurrency/transaction truth | Classification |
|---|---|---|---|
| New Verse recipe-instance creation | `recipeInstanceService.insertRecipeInstance` | Inserts a new whole row; initial `runtime_flags` is server supplied and normally `{}` | Existing creation writer; unchanged |
| Atomic recipe migration | `apply_verse_config_recipe_migration` via Config Core | Archives/inserts recipe instances in the Config Core transaction; new instance payload includes initial flags | Existing migration writer; unchanged |
| Atomic Verse creation RPC | `create_verse_with_recipe_instance` | Inserts the initial row with server-derived identity | Existing creation writer; unchanged |
| Drift/status maintenance | `patchRecipeInstanceDriftState`, `archiveRecipeInstance` | Updates only `drift_state` or `status` | Not a `runtime_flags` writer |
| Binding lifecycle | New `apply_design_studio_binding_lifecycle` | Row lock, exact active-instance check, closed transition, sibling-preserving JSONB update, audit insert in one transaction | New narrow binding-only mutation authority |

There was no existing runtime-flags update/CAS owner that could atomically enforce a sealed lifecycle and owner audit. Using a normal Supabase update followed by the existing fail-soft audit service would permit partial success. That is why the narrow SQL function is necessary.

### 3.4 Existing binding and audit truth

- The previous reader accepted an exact outer `{schemaVersion, shapeContractBinding}` descriptor and an exact six-string binding object.
- Lifecycle metadata can be an additive sibling without weakening the exact six-coordinate object.
- The owner audit sink is the existing `verse_owner_audit_events` table.
- The existing application audit helper is intentionally fail-soft and could not serve as the transaction boundary.
- Config Core remains the sole presentation/history writer. The lifecycle authority never writes `verse_configs`, presentation overrides, profile state, Resources, or public recipe projections.

## 4. Corrected build and runtime topology

```text
repository build context /
├── Dockerfile
├── backend-logic/
│   ├── package.json + package-lock.json
│   ├── server.js
│   └── production backend graph
└── shared/designStudio/
    ├── logic/**
    ├── recipes/channelHub/**
    ├── registryCatalog.mjs
    └── registryDiagnostics.mjs

container /app
├── backend-logic/                 WORKDIR
│   ├── node_modules/              npm ci --omit=dev
│   └── server.js                  npm start -> node server.js
└── shared/designStudio/           same relative topology as source
```

The runtime image deliberately does not copy:

- `shared/designStudio/fixtures/**`;
- `shared/designStudio/recipes/switchboard/**`;
- frontend Design Studio registries, harnesses, or React modules;
- backend tests, SQL migrations, local `.env` files, coverage, logs, or uploaded files.

The Railway config lives at `backend-logic/railway.json`, not repository root. The backend service must select it explicitly as `/backend-logic/railway.json`. This prevents another service in the monorepo from unintentionally inheriting the backend Docker builder. Railway documents custom absolute config-file paths for this case in [Using Config as Code](https://docs.railway.com/config-as-code).

The config selects the Dockerfile builder, watches backend and production shared inputs, uses `/health`, and leaves start ownership to `CMD ["npm", "start"]`.

## 5. Files changed

### Packaging and deployment

- `.dockerignore` — excludes secrets, development artifacts, synthetic Design Studio inputs, frontend, tests, and SQL from the backend image context.
- `Dockerfile` — Node 22 production image with root-context topology and existing `npm start` entrypoint.
- `backend-logic/railway.json` — backend-scoped Docker, watch, health, and restart configuration.
- `backend-logic/package.json` — adds production-layout and binding certification scripts.
- `backend-logic/scripts/verifyBackendProductionLayout.mjs` — fresh artifact assembler, recursive local-import verifier, forbidden-module check, deliberate missing-shared negative control, production dependency install, and listener proof.

### Binding authority

- `backend-logic/verseArch/designStudio/designStudioBindingLifecycle.js` — exact persisted binding/lifecycle parser and TESTING descriptor constructor.
- `backend-logic/verseArch/designStudio/designStudioBindingErrors.js` — bounded public-safe typed operator errors.
- `backend-logic/verseArch/designStudio/designStudioBindingModel.js` — injected reads plus the one lifecycle RPC call.
- `backend-logic/verseArch/designStudio/designStudioBindingService.js` — all eligibility, registry, transition, durable-override, dry-run, and post-write resolver semantics.
- `backend-logic/verseArch/designStudio/productionContractRegistry.js` — lifecycle-aware reader; TESTING/SEALED resolve and SUSPENDED fails closed.
- `backend-logic/scripts/ops/designStudioBinding.mjs` — thin operator CLI; no raw JSONB mutation and no secret arguments.
- `backend-logic/scripts/sql/2026-08-01_design_studio_binding_lifecycle_authority.sql` — idempotent service-role-only transactional function.

### Tests and fixture-contract updates

- `backend-logic/tests/designStudioBindingLifecycle.mjs`
- `backend-logic/tests/designStudioBindingLifecyclePgProof.mjs`
- `backend-logic/tests/designStudioR4AuthorityApply.mjs`
- `backend-logic/tests/designStudioR5ChannelHubContract.mjs`
- `backend-logic/tests/designStudioR5Ingestion.mjs`

This report is the only documentation file added. The pre-existing `docs/parking3.md` modification remains outside implementation ownership.

## 6. Binding authority and persisted shape

The exact production binding remains under:

```text
verse_recipe_instances.runtime_flags.designStudio.shapeContractBinding
```

The persisted descriptor is strict and versioned:

```json
{
  "schemaVersion": 1,
  "shapeContractBinding": {
    "archetypeKey": "chat_community",
    "recipeKey": "channel_hub",
    "recipeVersion": 1,
    "contractSchemaVersion": "1.3.0",
    "presentationCapabilityVersion": "1.1.0",
    "contractHash": "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c"
  },
  "bindingLifecycle": {
    "schemaVersion": 1,
    "state": "testing",
    "sealedAt": null,
    "sealedBy": null,
    "certificationRef": null,
    "releaseRef": null,
    "suspendedAt": null,
    "suspendedBy": null,
    "suspensionReasonCategory": null
  }
}
```

The storage coordinate uses numeric `recipeVersion: 1`, as owner-authorized. The existing contract/request binding returned by Design Studio remains string `"1"`; the production reader normalizes storage to that established contract without changing public request/response contracts. Legacy descriptors without `bindingLifecycle`, string-valued persisted recipe versions, extra keys, invalid metadata, or suspended lifecycle state fail closed.

For SEALED, the database supplies the timestamp and copies the server-configured operator identity into the private descriptor. For SUSPENDED, the exact binding and seal fields remain; database-owned suspension time/operator plus the typed `operator_emergency` category are added. Full emergency/unbind/rotation reasons exist only in bounded internal audit metadata.

## 7. Lifecycle and forbidden transitions

| Current state | Command | Result | Ordinary runtime/Command |
|---|---|---|---|
| UNBOUND | `bind` | TESTING | Live only when all owner/registry/config gates pass |
| TESTING | `unbind` | UNBOUND | Absent / `null` |
| TESTING | `seal` | SEALED | Remains live |
| SEALED | `suspend` | SUSPENDED | Absent / `null` |
| SEALED | `rotate` | successor TESTING | Live under exact successor |
| SUSPENDED | `resume` | identical SEALED | Live again |
| SUSPENDED | `rotate` | successor TESTING | Live under exact successor |

Forbidden normal transitions include:

- SEALED or SUSPENDED to UNBOUND;
- UNBOUND directly to SEALED/SUSPENDED;
- TESTING to SUSPENDED/rotate;
- resume of anything except SUSPENDED;
- rotation to the same hash, unknown hash, non-frozen/test/draft/deprecated contract, foreign recipe/version, or incompatible successor;
- any transition against predefined, inactive, pinned-legacy, missing, ambiguous, foreign, or stale active-instance state.

There is no unseal command.

## 8. CLI command reference

Help:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs --help
```

Safe inspection:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id <id>

node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id <id> \
  --json
```

Bind current Channel Hub canary:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs bind \
  --verse-id <id> \
  --expected-contract-hash sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c \
  --confirm
```

If inspect reports compatible dormant values that will reactivate, add the explicit safe acknowledgement:

```bash
  --acknowledge-dormant-overrides
```

Testing rollback:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs unbind \
  --verse-id <id> \
  --expected-contract-hash sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c \
  --reason "<bounded reason>" \
  --confirm
```

Seal after certification:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs seal \
  --verse-id <id> \
  --expected-contract-hash sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c \
  --certification-ref "<bounded certification reference>" \
  --release-ref "<commit or release reference>" \
  --confirm
```

Emergency suspension and resume:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs suspend \
  --verse-id <id> \
  --reason "<emergency reason>" \
  --confirm

node backend-logic/scripts/ops/designStudioBinding.mjs resume \
  --verse-id <id> \
  --confirm
```

Reviewed successor rotation:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs rotate \
  --verse-id <id> \
  --expected-contract-hash <old-full-hash> \
  --next-contract-hash <new-full-hash> \
  --reason "<architecture change>" \
  --confirm-architecture-change
```

Every mutation accepts `--dry-run`. Dry-run is also the default whenever the required confirmation is absent. Dry-run performs all reads/registry/transition/presentation checks and zero writes.

Confirmed mutation credentials come from the established backend environment. `DESIGN_STUDIO_OPERATOR_ID` is required there for a real write. Secrets and operator identity are not accepted as CLI arguments or printed.

## 9. Inspect safety

Inspect returns only:

- safe Verse ID/slug;
- recipe-instance ID and recipe coordinates/status;
- bound/unbound and lifecycle state;
- exact binding coordinates/hash;
- registry recognition and owner-Command eligibility booleans;
- presence/compatibility of durable presentation state;
- seal time, certification/release references, and typed suspension category.

It does not return raw `runtime_flags`, actor/operator identities, ownership or membership rows, Config Core documents, profile content, Resources, URLs, tokens, or connection data.

## 10. Concurrency, replay, audit, and break-glass boundary

The SQL function:

1. verifies active non-predefined Verse and canonical Config Core authority;
2. locks the exact requested active recipe-instance row with `FOR UPDATE`;
3. verifies exactly one active instance and strict current descriptor structure;
4. enforces action, state, expected hash, bounded references/reason, and instance coordinates;
5. constructs server-owned timestamps and lifecycle metadata;
6. replaces/removes only the `designStudio` root key, preserving every sibling flag;
7. inserts a bounded `verse_owner_audit_events` row in the same transaction;
8. returns only safe state/hash/replay data.

Identical bind, seal, and already-suspended calls replay without a duplicate mutation or audit. Changed seal contenders serialize: one wins and the other receives a typed refusal. Destructive/replacement actions use expected hashes. No generic idempotency key is invented because the established operator command contract has none; states where an earlier payload cannot be proven after completion refuse instead of guessing.

The migration revokes function execution from PUBLIC, `anon`, and `authenticated`, and grants only `service_role`. Disposable PostgreSQL also enabled Supabase-shaped table grants plus RLS and proved an authenticated role could neither invoke the function nor directly update a row.

Ordinary sealed unbind is prevented at both semantic service and locked SQL transition boundaries. A privileged service-role/root direct table update remains break glass outside the supported operator contract; this report does not present it as a workflow. Existing whole-row creation/migration authorities can create a successor instance as part of their own reviewed architecture, but no existing ordinary backend path updates this binding key.

## 11. Durable presentation behavior

- Bind never deletes or rewrites Config Core history.
- A non-empty compatible dormant override document requires `--acknowledge-dormant-overrides` before it can reactivate.
- Unbind removes runtime eligibility only. The durable region and append-only history remain untouched and can become dormant.
- Seal/suspend/resume change lifecycle metadata only.
- Rotation decodes the durable region against the registered successor before mutation. Incompatible data blocks with zero binding/audit mutation; owner values are never rewritten or discarded.
- Profile mutation/data and Resource descriptors are outside the model and SQL function entirely.

The current production registry has only the approved Channel Hub hash. Therefore a real `rotate` correctly refuses until a separately reviewed frozen successor is source-registered. The successor path was certified with an injected production-shaped registry and disposable SQL binding; no fake successor entered production source.

## 12. Migration verdict

Verdict: **NARROW_NEW_MIGRATION_REQUIRED, AUTHORED AND DISPOSABLE-PG-PROVEN, NOT APPLIED**.

Why it is required:

- the prior application audit owner is fail-soft;
- Supabase `.update()` plus a separate audit insert cannot guarantee rollback;
- there was no exact CAS/row-lock owner for a mutable subregion of `runtime_flags`;
- sealed enforcement and one-winner concurrency require one database transaction.

The migration is additive and idempotent. It adds one SECURITY DEFINER function with fixed `search_path` and exact grants. It does not add a table, public API, generic feature-flag system, client role, or broad grant. Registry eligibility remains application semantic authority; the database independently enforces structure, coordinates, lifecycle transitions, locking, hash guards, and atomic audit.

This migration is intentionally separate from the existing unapplied profile mutation migration.

## 13. Verification ledger

### Packaging/startup

| Command/proof | Result |
|---|---|
| `npx --yes node@22 --version` | Node `v22.23.2` |
| `npx --yes node@22 scripts/verifyBackendProductionLayout.mjs` from `backend-logic` | PASS; 433 local modules inside fresh artifact |
| Fresh artifact `npm ci --omit=dev` | PASS |
| Existing `npm start` in production mode/dummy offline environment | PASS; listener reached and process remained alive through linking/initialization |
| Remove `shared/designStudio/logic/compatibility.mjs` in a disposable negative-control artifact | PASS; verifier fails before startup |
| Forbidden fixture/switchboard/frontend/React graph scan | PASS; none production-reachable |
| `backend-logic/railway.json` JSON parse | PASS |
| `npm run check:syntax` from `backend-logic` | PASS |

The offline listener proof deliberately does not request `/health`: its Supabase URL is an unreachable loopback dummy, so a database-aware health request should be degraded. In the real environment Railway must prove `/health` after credentials/services are present.

### New lifecycle authority

| Suite | Result |
|---|---|
| `node tests/designStudioBindingLifecycle.mjs` | 13/13 PASS |
| `node tests/designStudioBindingLifecyclePgProof.mjs` | 10/10 PASS against disposable PostgreSQL |
| Migration repeat application | PASS |
| Service-role-only grants/fixed search path | PASS |
| Supabase-like authenticated spoof plus RLS | PASS |
| Concurrent changed seal contenders | PASS; one winner |
| Injected audit failure | PASS; binding update rolled back |

### Design Studio regression floor

All 20 selected logical/registry/isolation/authority/runtime suites passed, including:

- DS foundation/shape/presentation/paint/named-preset/display-order floors;
- logical and production isolation;
- DS-R3 snapshots;
- DS-R4 authority, HTTP contract, and PostgreSQL proof (8/8 PG);
- DS-R5 real contract (38/38), ingestion (23/23), runtime projection (28/28), and closure (26/26);
- registry authority/isolation and Switchboard synthetic preset isolation.

### Recipe, Config Core, and Channel Hub regression floor

- Recipe-instance helpers: 35/35 PASS.
- Public presentation selection: 8/8 PASS; `runtime_flags` remains absent.
- Config Core model query: 6/6 PASS.
- Config Core offline: 104/104 PASS.
- Config Core PostgreSQL: 134/134 PASS.
- Canonical provider: 29/29 PASS.
- Runtime projection boundary: 12/12 PASS.
- Gate H recipe migration offline: 16/16 PASS.
- Gate H recipe migration PostgreSQL: 12/12 PASS.
- Channel Hub profile parity: 20/20 PASS.
- Channel Hub profile projection: 52/52 PASS.
- Channel Hub profile save: 26/26 PASS.
- Channel Hub profile PostgreSQL: 16/16 PASS.
- Channel Hub security authority: 14/14 PASS.
- Channel Hub adapter schemas: 14/14 PASS.
- Selected runtime/context/adversarial/wall-summary suites: PASS.

### Frontend

`npm run build` from `rora-frontend` transformed 2,305 modules and completed successfully. Vite retained the repository's existing large-chunk advisory; it is not introduced by this backend change.

### Audit mismatch

`npm test` in `backend-logic` ran the repository confidence script. It reported 7/9 checks passing and two failures because the script expects a nonexistent `backend-logic/migrations` directory and files such as `016_rora_rls.sql`. The script nevertheless exited status 0. The missing paths predate this work and are unrelated to packaging/binding. They were not weakened, hidden, or “fixed” outside scope.

An initial `npm run check:syntax` from repository root reported that the root package has no such script; rerunning from its actual owner, `backend-logic`, passed. This is a command-location mismatch, not a code failure.

## 14. Security/adversarial matrix

| Threat | Result |
|---|---|
| Bind provisional or unknown hash | Refused |
| Bind draft/deprecated/test-only/wrong-schema contract | Refused |
| Supply arbitrary contract JSON/import/executable data | CLI exposes no such option; service derives all coordinates |
| Predefined/pinned/inactive/foreign/missing/ambiguous target | Refused before write |
| Stale destructive/replacement hash | Refused |
| Unbind SEALED/SUSPENDED | Refused in service and SQL |
| Suspend deletes binding/history | Refuted; binding/seal/history preserved |
| Resume removed/unregistered/incompatible contract | Refused |
| Rotate without strong CLI confirmation | Dry-run only |
| Rotate to same/unregistered/incompatible successor | Refused |
| Incompatible durable override on rotate | Refused; zero mutation |
| Concurrent changed contenders | One database winner |
| Audit insert failure | Full transaction rollback |
| Overwrite sibling runtime flags | Refuted across all transition tests |
| Browser/authenticated role invokes writer | No route; no function grant; RLS spoof proof passes |
| Public recipe state leaks lifecycle/raw flags | Refuted by projection and source-contract tests |
| CLI logs secrets/raw JSONB | No secret arguments, raw writer, or raw dump path |
| Synthetic fixture/frontend harness enters backend artifact | Refuted by fresh-artifact graph scan |

## 15. Fixed, partial, deferred, and audit-mismatch items

### Fixed

- Repository-level shared Design Studio modules can no longer be silently omitted by the backend source artifact.
- The existing backend start script links and listens in a fresh Node 22 production-only artifact.
- One strict lifecycle descriptor and one semantic binding authority exist.
- Testing unbind, seal, suspend, resume, and successor rotation semantics are enforced and tested.
- Sibling flags, Config Core history, presentation data, profile data, and public projection boundaries are preserved.

### Partially fixed / externally verifiable

- Repository source now defines the corrected build. The failed Railway deployment's exact dashboard Root Directory/config-path value was not available locally. Release must explicitly set and verify it before redeploying.
- No Docker daemon was installed locally. The closest production-equivalent proof assembled the exact filesystem, performed a fresh production install, and ran Node 22 `npm start`; Railway/Docker still must build the Dockerfile in release.

### Deferred by explicit stop boundary

- Apply the existing Channel Hub profile mutation migration.
- Apply the new binding lifecycle function migration.
- Change Railway service configuration and deploy.
- Run live `/health` and authenticated canary certification.
- Bind or seal any real Verse.

### Audit mismatch

- The general confidence script's two missing legacy migration-inventory paths remain pre-existing and out of scope.
- The superseded provisional digest appears only in historical docs/tests as refusal evidence; it is not registered or accepted.

## 16. Residual risks

1. Railway dashboard configuration is release-owned external state. A backend Root Directory of `/backend-logic` would recreate the old omission even with these files; it must be `/`, with Config File `/backend-logic/railway.json`.
2. The binding CLI cannot mutate until the new SQL function is applied. This is an intentional fail-closed release dependency.
3. `/health` was not expected to pass with dummy unreachable Supabase. Real dependency health remains a post-deploy gate.
4. Production rotation cannot succeed until a reviewed frozen compatible successor exists in the production registry. Current refusal is correct.
5. Privileged direct service-role/root SQL can bypass the supported lifecycle, as it can bypass other application authorities. Credential control and database audit remain operational controls.
6. The Dockerfile build itself awaits Railway/a Docker-capable release environment, though its install/start contents were reproduced in the Node 22 artifact proof.

## 17. Exact release and canary handoff — document only

Do not run these steps without the normal release approval and a deliberately selected canary.

### 17.1 Review, commit, and push

```bash
git status --short
git diff --check
git diff -- backend-logic shared Dockerfile .dockerignore docs/reports

# After reviewed staging through the normal workflow:
git commit -m "repair backend packaging and add design studio binding operator"
git push origin <reviewed-branch>
```

### 17.2 Railway backend service settings

Set and verify in the backend service only:

```text
Root Directory: /
Config File:    /backend-logic/railway.json
Builder:        Dockerfile (from config)
Dockerfile:     Dockerfile
Start override: unset, so Docker CMD runs npm start
Health path:    /health
```

Review the deployment detail's config-source indicators before release. Railway states config-as-code overrides dashboard values for that deployment but does not mutate dashboard settings; verify both effective values and their source.

### 17.3 Review and apply the two separate migrations

From `backend-logic`, with the approved production operator environment loaded and without printing `DATABASE_URL`:

```bash
set -a
. ./.env
set +a

psql "${DATABASE_URL:?DATABASE_URL is required}" \
  -v ON_ERROR_STOP=1 \
  -f scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql

psql "${DATABASE_URL:?DATABASE_URL is required}" \
  -v ON_ERROR_STOP=1 \
  -f scripts/sql/2026-08-01_design_studio_binding_lifecycle_authority.sql
```

These remain separate reviews/applications. Then verify definitions and grants:

```bash
psql "${DATABASE_URL:?DATABASE_URL is required}" -v ON_ERROR_STOP=1 <<'SQL'
SELECT p.proname,
       p.prosecdef AS security_definer,
       p.proconfig,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute
  FROM pg_proc p
 WHERE p.proname IN (
   'mutate_channel_hub_profile_v1',
   'apply_design_studio_binding_lifecycle'
 )
 ORDER BY p.proname;
SQL
```

Expected for the binding function: SECURITY DEFINER true, fixed `search_path=pg_catalog, public`, service role true, anon/authenticated false.

### 17.4 Deploy and health

1. Deploy the corrected backend from the reviewed commit.
2. Confirm logs show the repository-root Docker build and `/app/backend-logic` workdir.
3. Confirm the process reaches `Server listening` with no `/shared/...` resolution.
4. Request `/health`; require HTTP 200, expected deployed SHA, healthy Supabase/session store, and reviewed rollout flags.
5. Deploy the reviewed frontend.

### 17.5 Inspect and bind one intentional canary

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs inspect \
  --verse-id <canary-id> \
  --json

node backend-logic/scripts/ops/designStudioBinding.mjs bind \
  --verse-id <canary-id> \
  --expected-contract-hash sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c
```

The first bind invocation above is intentionally dry-run. Review it. If compatible dormant values exist, add `--acknowledge-dormant-overrides` only after reviewing that consequence. Then repeat with `--confirm`.

### 17.6 Live authenticated certification

Require all of the following before sealing:

- owner sees the Studio command; non-owner does not;
- Bootstrap returns the exact final binding;
- Design Studio dry-run writes nothing;
- Apply persists one reversible change and refresh resolves through the real Channel Hub renderer;
- reset returns the frozen contract base;
- preset selection, desktop, tablet, phone, profile, Resource, conflict, and replay paths pass;
- a deliberately unbound comparison Verse remains unchanged.

If certification fails while TESTING:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs unbind \
  --verse-id <canary-id> \
  --expected-contract-hash sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c \
  --reason "live certification failed: <bounded summary>" \
  --confirm
```

If all certification passes:

```bash
node backend-logic/scripts/ops/designStudioBinding.mjs seal \
  --verse-id <canary-id> \
  --expected-contract-hash sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c \
  --certification-ref "<approved certification record>" \
  --release-ref "<deployed commit/release>" \
  --confirm
```

After sealing, use `suspend` for an emergency and `rotate` for a future reviewed successor. Do not use direct JSONB edits or ordinary unbind.

## 18. No-deploy/no-mutation attestation

During this execution:

- no backend or frontend was deployed;
- no commit, push, tag, or release was created;
- no shared/production database was queried or mutated;
- neither the existing profile migration nor the new lifecycle migration was applied outside disposable PostgreSQL;
- no real Verse was inspected, bound, unbound, sealed, suspended, resumed, or rotated;
- no credentials or secret values were printed.

The backend now packages the single repository-level Design Studio authority correctly and passes a Node 22 production-layout startup gate. One canonical, operator-only binding lifecycle can inspect, bind, test-unbind, seal, suspend, resume, and rotate exact registered Shape Contract bindings without exposing authority, overwriting sibling flags, deleting durable presentation history, or touching a real Verse during implementation.
