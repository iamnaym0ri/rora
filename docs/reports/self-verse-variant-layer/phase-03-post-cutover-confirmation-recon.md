# Variant Layer Phase 3 Post-Cutover Confirmation Recon

**doc_key:** `variant_layer_phase_03_post_cutover_confirmation_recon`

**Executor:** Codex

**Mode:** independent, repository-read-only and production-read-only recon

**Verification window:** 2026-07-14 16:29-17:10 PDT

**Binding captain status at entry:** Phase 3 YELLOW

**Repository write authorization:** this report only

Evidence labels used below:

- **REPO:** current repository source or git history.
- **DEPLOYED:** public deployed-backend response.
- **PROD-DB:** production PostgreSQL evidence gathered inside `BEGIN READ ONLY`.
- **TEST:** offline or disposable embedded-PostgreSQL proof.
- **REPORT:** a prior report claim that was not independently reproduced at the same level.
- **INFERENCE:** a conclusion compelled by combined evidence, but not directly exposed as one runtime datum.
- **UNPROVEN:** the authorized read-only boundary did not permit or expose the required proof.

## 1. Executive Summary

Phase 3 is not GREEN or YELLOW. It is currently **RED** because the live cutover wrote a malformed
compiled projection to every one of the 16 canonical Verses.

**PROD-DB:** all 16 canonical `verses.compiled_payload` values have top-level keys equivalent to the
compiler result wrapper (`valid`, `payload`, `warnings`) instead of the validated runtime payload. All
16 nested payloads are preview-shaped: none has the numeric Verse ID and all 16 have
`previewMode=true`. The Config Core projection stamps nevertheless say current for all 16. This is an
active-corruption condition, not a metadata-only discrepancy.

**REPO:** the cutover defect is deterministic:

1. `shadowParity.js::compile` returns the raw `compileVersePayload(...)` wrapper and forces
   `previewMode:true` while passing an opaque string as `verseId`.
2. The compiler accepts only a numeric Verse ID, so that call produces a slug-ID preview payload.
3. `canonicalizeVerse.js` persists `parity._canonicalProjection`, which is the wrapper.
4. Runtime readers expect the payload at the top level. The entry handler spreads
   `verseRow.compiled_payload` directly, the frontend expects `verse.manifest`, and backend recipe
   guards read `compiled_payload.manifest` directly. No production unwrap exists.

The current official shadow-parity command reports 16/16 PASS and `storedStale=false`, but that tool
compares the same malformed wrapper shape to itself. A separate read-only comparison using the actual
numeric Verse ID and the validated compiler payload found:

- current stored projection = fresh legacy projection: **0/16**;
- fresh legacy projection = fresh canonical projection: **16/16**;
- current stored projection = fresh canonical projection: **0/16**.

The cutover did achieve several real results: 16/16 currently eligible owned Self-Verses are canonical,
all nine originally PINNED_LEGACY rows remain outside Config Core, all four predefined rows remain
outside Config Core, hashes and genesis history are populated, the builder column freeze is active,
the production privilege boundary is intact, and the poller advanced its durable cursor through all 16
genesis events.

Those successes do not close the required Phase 3 contract. D-023, D-024, and D-025 are absent from
`DECISIONS.md`. D-023 is contradicted by a broad externally patchable `builderSurface`; D-024 is
contradicted by the installed rollback RPC's reuse of a historical effective hash and failure to stamp a
fresh projection; D-025 was not performed. The authority-aware provider is implemented but unused by
runtime consumers, W-2 is create-then-canonicalize and can return an eligible legacy Verse, W-3 is not
atomic with recipe-instance migration, client invalidation is absent, recurring drift cannot be proven,
and no executable authority-fallback procedure exists.

No repair, deployment, flag change, production mutation, decision change, or application edit was made
during this recon.

## 2. Recommended Current Phase 3 Verdict

**RED.** The live projection defect is P0. Multiple independent P1 requirements also block Phase 4:
D-023, D-024, D-025, real provider/reader cutover, writer completion and proof, client invalidation,
worker/fallback certification, and decision recording.

## 3. Context Consumed

The recon read and applied the current repository locations required by the brief:

- `AGENTS.md`; no more-specific nested `AGENTS.md` was found for the audited paths.
- `docs/variant-layer-docs/variantContext.md`.
- `docs/blueprint.md`.
- `docs/variant-layer/DECISIONS.md` through D-022.
- the sole report under `docs/reports/self-verse-resource-support/`.
- `phase-00-variant-layer-deep-system-recon.md`.
- the Phase 1 report and Phase 1 closure report.
- the Phase 2A Config Core report, Phase 2B production migration closure report, and Phase 2C
  helper-privilege closure report.
- `phase-03-resolver-legacy-cutover-invalidation-report.md`.
- root `parking3.md`, the original Phase 3 brief.
- `docs/parking3.md`, the later 1,320-line Phase 3 deployment/live-cutover closure brief.
- the corrected `docs/parking2.md`, which governs this recon.

`docs/parking3.md` still represents the final closure requirements: it explicitly requires D-023,
D-024, D-025, ID-first W-2, actual provider wiring, client refetch, two-run drift proof, fallback proof,
and a separate closure report. Its required
`phase-03-deployment-live-cutover-closure-report.md` does not exist. The Phase 3 implementation report
instead names root `parking3.md` and lists only D-001 through D-022. Both brief files remain available,
but they are not interchangeable.

## 4. Repository, Deployment, and Production Baselines

### Repository truth

| Item | Fresh result |
|---|---|
| Branch | `main` |
| HEAD | `3bcd7c997f63812334b45c882e0cfe6ad428cfe5` |
| Local tracking state | one commit ahead of local `origin/main` |
| Local `origin/main` | `07d2173cc3c25ffe8466231ba30b2a54e84ff6d5` |
| Pre-report dirty state | only `M docs/parking2.md`, the user's corrected brief |
| Relevant untracked files before report | none |
| Runtime lineage | `27867a9c` -> `c3c8e765` -> `07d2173c` is an ancestor of HEAD |
| `752ea565` | docs-only sibling of current HEAD, not an ancestor of HEAD |
| `3bcd7c99` | docs-only sibling/current follow-up on parent `07d2173c` |
| Remote refresh | `git ls-remote` could not authenticate with the configured SSH key; current remote HEAD is UNPROVEN |

The runtime code differences after `07d2173c` are documentation only. The current local source is
therefore suitable for behavior matching, but local tracking metadata is not proof of current hosted git
state.

### Deployed-backend truth

Public checks against `https://api.rorasocial.com` returned:

- `GET /`: HTTP 200, backend-running response.
- `GET /rora/main/csrf`: HTTP 200 with the expected token-shaped response; no token was retained.
- `GET /health`: HTTP 503 with Supabase healthy, Redis healthy, and session store unhealthy.
- `/health.variantLayer`: routes OFF, ID-first OFF, authority-aware writers ON, canonical-provider flag
  ON, realtime invalidation ON, event poller ON, and drift job ON.

The exact deployed SHA is not exposed. Railway CLI/authenticated metadata was not available. The health
shape and operational-hardening fields prove the deployed process contains the authority-aware and
`07d2173c`-equivalent worker code, but they do not prove an exact commit hash.

The 503 is deterministic in current source: `/health` is mounted before `app.use(session(...))`, so
`req.sessionStore` is absent at that route. Root and CSRF success show that this response is a false
health degradation rather than proof that the whole backend is unavailable.

### Production database truth

The final production inspection reported:

| Item | Result |
|---|---|
| Database / user | `postgres` / `postgres` |
| PostgreSQL | 17.6, aarch64 |
| Transaction | `transaction_read_only=on` |
| Final verification timestamp | `2026-07-15T00:09:53.368Z` |
| Total Verses | 29 |
| Owned Self-Verses | 21 |
| Eligible owned recipe-identified | 16 |
| PINNED_LEGACY | 9: five owned plus four owner-null nonpredefined |
| Predefined | 4 |
| New eligible Verse after original cutover | 0 |

### Report-only truth

The prior Phase 3 report claims exact deployment through `07d2173c`, live broadcast HTTP 202, one live
drift result of 16 clean/0 alerts, and a clean authority-fallback runbook. Exact hosted SHA, the old HTTP
202 observation, and a distinct historical drift run were not independently available in this recon.
They remain report claims. The production cursor independently confirms that the deployed poller did
successfully process the 16 genesis events at least once.

## 5. Claim-Versus-Truth Matrix

| Claim | Reported state | Independently verified state | Evidence | Confidence | Phase 3 impact |
|---|---|---|---|---|---|
| Authority-aware backend deployed | Deployed and active | Yes; exact SHA not exposed | DEPLOYED health shape and flags | High for code, medium for SHA | Core routing code is live |
| All eligible Verses canonical | 16/16 | 16/16 | PROD-DB authority/classification | High | PASS |
| Nine PINNED_LEGACY untouched | 9, zero config rows | 5 owned + 4 owner-null, zero config rows | PROD-DB protected isolation | High | PASS for Config Core isolation |
| Four predefined untouched | 4, zero config rows | Four, zero config rows | PROD-DB protected isolation | High | PASS for Config Core isolation |
| Canonical rows are `verified=true` | 16 | No persisted `verified` column exists; this may have been an in-driver readback boolean | PROD-DB information schema | High | Audit mismatch/ambiguous claim |
| Projection stamps prove coherent payloads | 16 stamped | Stamps are current, payload shape is invalid on 16/16 | PROD-DB shape and stamps | High | P0 |
| Shadow parity proves served neutrality | 16/16 | It proves fresh wrapper B=C, not A=B=C or valid runtime shape | REPO harness plus current comparison | High | D-025 fails |
| Stale pre-cutover payloads were catalog drift | All 16 stale because catalog evolved | Unsupported; harness wrapper/opaque-ID mismatch alone forces staleness | REPO harness | High | Historical impact unknown |
| W-1 is complete | Wired/deployed/active | Wired and reachable, pure/PG components pass; no live owner mutation; arbitrary keys accepted | REPO, TEST, PROD-DB rev1 only | High | P1 |
| W-2 creates eligible Verses canonically | Create-then-canonicalize | It can return 201 with an eligible legacy Verse after canonicalization failure | REPO create handler | High | P1, D-016 failure |
| W-2 is ID-first | ID-first deferred/OFF | Not ID-first; helper is unused | REPO, DEPLOYED flag OFF | High | P1 |
| W-3 is safe | Config Core migration/pinned rejection | Config commit precedes non-atomic archive/insert; no live proof | REPO, PROD-DB rev1 only | High | P1 |
| Provider is runtime authority path | Enabled/recompute-on-read | Provider has no non-test caller; flag controls no behavior | REPO usage search | High | P1 |
| Persisted projection is last-known-good | Yes | All 16 persisted projections are malformed wrappers | PROD-DB, REPO readers | High | P0 |
| D-023 behavior exists | `builderSurface` is one source | Broad mutable surface acts as compiler authority; external arbitrary keys persist | REPO | High | CONTRADICTED |
| Rollback restores effective state correctly | Reuses historical hash | Exactly reuses historical hash, does not resolve/compile/stamp | REPO, PROD-DB function definition, TEST | High | D-024 CONTRADICTED |
| D-025 was completed | Parity 16/16 | Required three-way pre-cutover comparison was not implemented | REPO/report/artifact search | High | D-025 CONTRADICTED |
| Invalidation is operational | Server emit/poller live | Server-only; no client subscription/refetch or token-delivery path | REPO frontend search | High | P1 |
| Poller is live | Cursor drained to 16 | Confirmed at least one full live drain | PROD-DB cursor | High | Partial operational proof |
| Drift worker is proven recurring | Enabled, live clean | Code/flag present and current baseline clean; two distinct production runs unavailable | DEPLOYED, PROD-DB, REPO | Medium | P1 closure gap |
| Fallback is proven | Flags plus documented procedure | Flag-off is not authority fallback; no executable procedure or test exists | REPO/report search | High | P1 |
| No P0/P1 remains | None | One P0 and multiple P1 issues remain | This recon | High | Prior GREEN invalid |
| 737 assertions prove Phase 3 complete | 737/737 | 737/737 pass, but they encode wrong rollback/wrapper behavior and omit required integrations | TEST | High | Tests do not override runtime truth |

## 6. Production Config Core Counts

### Current authority and integrity

| Metric | Count/result |
|---|---|
| `verse_configs` | 16 |
| canonical authority | 16 |
| valid 64-character `config_hash` | 16 |
| valid 64-character `effective_hash` | 16 |
| `compiled_config_revision = config_revision` | 16 |
| compiled payload version populated | 16 |
| maximum config revision | 1 for every canonical Verse |
| config revision greater than 1 | 0 |
| canonical eligible rows missing config | 0 |
| PINNED_LEGACY rows with config | 0 |
| predefined rows with config | 0 |

The config/cutover timestamps span `2026-07-14T01:33:38.509Z` through
`2026-07-14T01:35:02.850Z`.

### Per-recipe authority

| Recipe | Eligible | Canonical | Revision > 1 |
|---|---:|---:|---:|
| `channel_hub` | 5 | 5 | 0 |
| `open_hours` | 4 | 4 | 0 |
| `reader` | 3 | 3 | 0 |
| `hearth` | 1 | 1 | 0 |
| `showcase_wall` | 1 | 1 | 0 |
| `collection_atlas` | 1 | 1 | 0 |
| `discovery_loop` | 1 | 1 | 0 |

### History and events

| Store | Result |
|---|---|
| `verse_config_revisions` | 16 total; all revision 1, `migration`, actor `system` |
| later owner mutation | 0 |
| rollback revision | 0 |
| later recipe migration revision | 0 |
| `verse_events` | 16 total; all `config.initialized`, IDs 1 through 16 |
| event missing config revision | 0 |
| consumer cursor | `invalidation=16`, updated `2026-07-14T04:46:06.883Z` |

All 16 revision-1 provenance records exist. Their frozen legacy-source hashes still match current
`verses.builder_config`, proving the frozen values did not change after canonicalization. No revision or
event stores the pre-cutover compiled payload or its hash.

### Projection shape

| Projection check | Count |
|---|---:|
| canonical payload present | 16 |
| top-level runtime payload shape | 0 |
| compiler wrapper shape | 16 |
| top-level numeric ID matching Verse | 0 |
| nested numeric ID matching Verse | 0 |
| nested `previewMode=true` | 16 |

## 7. Flag and Deployment Matrix

Every repository default is OFF. Values below are booleans only.

| Flag | Reported prod | Verified prod | Actual control | Observation model | Result |
|---|---:|---:|---|---|---|
| `VARIANT_CONFIG_CORE_ROUTES_ENABLED` | OFF | OFF | module-start mounting of generic mutation/rollback routes | restart/redeploy required | Routes unavailable |
| `VARIANT_ID_FIRST_ENABLED` | OFF | OFF | module-load constant in unused `verseIdentityAllocation.js` helper | restart/redeploy required; no live caller | No W-2 effect |
| `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED` | ON | ON | W-1/W-2/W-3 authority routing | read per request; platform env changes normally redeploy | Active |
| `VARIANT_CANONICAL_PROVIDER_ENABLED` | ON | ON | health snapshot only; no runtime consumer checks it | dynamically read, behaviorally inert | Misleading/no-op |
| `VARIANT_REALTIME_INVALIDATION_ENABLED` | ON | ON | best-effort W-1/W-3 broadcast; poller supplies event backup | read per mutation | Server emit active |
| `VARIANT_EVENT_POLLER_ENABLED` | ON | ON | each 30-second poller tick | dynamic per tick | At least one live drain proven |
| `VARIANT_DRIFT_JOB_ENABLED` | ON | ON | each 15-minute drift tick | dynamic per tick | Scheduling code active; recurring runs unproven |

The deployed health contract can only establish code equivalence, not exact git SHA. `07d2173c` is the
minimum matching runtime commit because the response exposes the operational-hardening fields. The
`752ea565` and `3bcd7c99` changes are documentation-only siblings and do not alter runtime behavior.

## 8. W-1, W-2, and W-3 Path Audit

### W-1: `updateVerseAdminConfig`

Real path:

`actionSheetBlock.jsx` or `verseNav.jsx` -> `PATCH /verses/:id/admin/config` ->
`verseController.js` -> `verseService.js::updateVerseAdminConfig` -> ownership check ->
`readVerseAuthorityState` -> `canonicalToCompilerInput(current config)` -> shallow merge ->
compile/validate -> `buildCanonicalAdminMutation` -> `configCoreService.applyMutation` ->
`configCoreModel.rpcApplyMutation` -> `apply_verse_config_mutation` -> private core -> optional
broadcast.

Evidence levels:

| Level | State |
|---|---|
| statically wired | PASS |
| frontend reaches route | PASS for design apply/reset |
| pure helper | 7/7 PASS, including second-edit preservation |
| Config Core primitive on ephemeral PG | PASS |
| deployed route/code | PASS by deployed flag/code equivalence |
| production live owner mutation | UNPROVEN; all rows remain revision 1 |

Correct properties: authentication and ownership are checked; a canonical edit starts from current
canonical surface, not frozen `builder_config`; compile uses numeric Verse ID; Config Core commits config,
hash, projection, revision, and event atomically; raw canonical `builder_config` writes are DB-rejected.

Incorrect/incomplete properties:

- `req.body.builder_config` is shallow-merged wholesale. `mutationSafety.js` classifies only registered
  controls but does not reject unregistered keys; ignored keys still enter `mergedConfig`, canonical
  `builderSurface`, and the compiler.
- W-1 directly reconstructs the full surface through the legacy translator rather than accepting
  approved structured canonical-domain commands.
- Generic Config Core routes, if enabled, accept a client-supplied full `afterConfig`; their owner-only
  check does not enforce D-023 domains.
- The generic mutation controller does not derive or pass `compiledPayload`/`payloadVersion`. Enabling
  that route would allow a canonical revision to advance while leaving the stored projection at the
  prior revision. Its current OFF state prevents this dormant incoherence path from being reachable.
- Old clients may omit a client-generated idempotency UUID. The fallback uses request `traceId`, so a
  transport retry with a new trace creates a second revision, contrary to D-011.
- The canonical branch does not update relational `verses.slug` or `verses.visibility`, although the
  legacy branch does. A canonical slug/privacy patch can therefore diverge compiled/config state from
  relational routing/access columns.
- Governance is written after the Config Core commit and errors are swallowed, so the response can
  succeed after a partial requested update.

### W-2: `createVerseInstance`

Actual order:

1. compile preview-shaped legacy payload;
2. create an active, complete legacy Verse plus recipe instance and seeds through RPC or sequential
   fallback;
3. recompile/restamp with numeric Verse ID;
4. create owner subaccount and recipe-specific live seeds;
5. when authority-aware writers are ON, call `canonicalizeVerse` best-effort;
6. return HTTP 201 regardless of canonicalization failure.

This is **create-then-canonicalize**, not ID-first. `VARIANT_ID_FIRST_ENABLED` is OFF and the only ID-first
helper has no caller in the create path. A canonicalization failure is logged and returns an eligible
legacy Verse. On success today, canonicalization stores the malformed wrapper. With no recipe identity,
the Verse intentionally remains legacy.

No eligible Verse has been created since the original 16-row cutover, so no deployed W-2 success or
failure is observable. W-2 does not satisfy D-016 or the final Phase 3 closure brief.

### W-3: `migrateVerseRecipeHandler`

The ON-flag canonical lane compiles the target, translates with a synthetic target recipe instance, and
commits a Config Core `migration` revision/event/projection. Pinned legacy returns 409. Owned predefined
rows are structurally unlikely and the ownership check isolates normal predefined rows, although the
router call omits an explicit `isPredefined` argument.

The critical defect is transaction ordering: Config Core commits first; the old recipe instance is then
archived best-effort; the new recipe instance is inserted afterward. Archive failure is swallowed and
insert failure returns 500 without compensating the already-committed canonical identity/projection.
This can leave canonical config and active recipe-instance truth inconsistent. It is not an atomic recipe
migration.

When the authority flag is OFF, W-3 attempts the legacy raw `builder_config` path; the DB freeze prevents
a successful bypass for a canonical Verse by raising VL018. That is a safety net, not a functional
fallback. No production W-3 revision exists.

## 9. Provider, Compiler, and Reader Audit

### P0 projection root cause

The relevant source contract is unambiguous:

- `templateCompiler/compiler.cjs:52-75` returns `{valid,payload,warnings}` and treats a nonnumeric ID as
  absent.
- `compiler.cjs:1106-1126` defines the runtime payload with top-level numeric `id`, `previewMode=false`,
  `routes`, `chatRooms`, and `manifest` for a persisted Verse.
- `verseService.js:257-273` is the normal safe compiler wrapper: it validates and returns only
  `validated.payload`.
- `configCore/shadowParity.js:77-81` instead returns the raw compiler wrapper, forces preview, and is
  called with `opaqueId` at lines 148-149.
- `canonicalizeVerse.js:94-97` persists that raw parity projection.
- `verseService.js:7278-7295` spreads the stored value directly into the entry response.
- `verseNav.jsx:656-665` looks for a top-level manifest.
- `shared/verseRuntimeContext.js:165-190` reads a top-level stored manifest.

There is no unwrap or runtime recomputation that rescues the malformed stored values.

### Provider truth

`configProvider.js` contains a sound pure lane decision: canonical-only, translated legacy, pinned
legacy, or predefined. Its DB-backed `makeConfigProvider(...).getVerseConfigView` has no caller outside
tests and its own module. `canonicalProviderEnabled` is read only by the health snapshot. Consequently,
the report's “recompute-on-read via the provider” and “one logical runtime path” claims are false.

### Reader classification

| Reader/class | Current classification | Evidence/impact |
|---|---|---|
| Config provider pure lane tests | canonical-provider implemented, not migrated | no production caller |
| W-1/W-3 canonical mutation input | direct canonical-config adapter | one source, but bypasses provider and mutates broad surface |
| Verse entry/navigation/recipe guards | compiled-projection consumers | correct design only if stored payload shape is valid; currently broken |
| `controlOverviewService` | unauthorized remaining legacy reader | reads `verse.builder_config`; endpoint has no canonical overlay |
| Verse preview/search/discovery in `verseModel` and preview helpers | temporary/unauthorized mixed readers | compiled fields fall back to frozen builder fields |
| `contentDeliveryService` display fallback | unauthorized remaining legacy fallback for canonical rows | reads `builder_config.name` after compiled name |
| recipe-instance identity helpers | deliberate fallback in principle | recipe instance/manifest wins, but direct frozen builder fallback remains reachable |
| Creator preview | legitimate pre-publish builder input | not a canonical stored-Verse read |
| predefined | separate legacy/predefined path | correctly outside Config Core |
| PINNED_LEGACY | deliberate legacy compatibility | correctly remains on old column |

Thirty-eight backend runtime files and five frontend source files still reference the literal
`builder_config`. Not every reference is wrong, but provider integration required by the final closure
brief did not happen. Several discovery/preview paths combine compiled projection fallback with frozen
builder values, so canonical Verses can still be represented using the legacy column.

## 10. D-023 Determination

Concrete answers:

1. **Is `builderSurface` a verbatim copy?** Yes. Translation JSON-normalizes and copies the full legacy
   `builder_config` at `legacyTranslator.js:185-192`.
2. **Is it stored in canonical config?** Yes, under `config.builderSurface` for all 16 rows.
3. **Can owner/public mutation patch it?** Yes. W-1 accepts arbitrary top-level
   `req.body.builder_config` keys and rebuilds `builderSurface`; generic owner Config Core routes can
   accept a whole `afterConfig` if enabled.
4. **Does W-1 reconstruct or mutate it directly?** Yes. It recovers the current surface, shallow-merges
   the external patch, and retranslates the entire object.
5. **Which representation derives from which?** Structured identity/mode/design/override views are
   derived from the surface by `translateLegacyToCanonical`; the compiler input starts from the surface.
6. **What wins on disagreement?** Translation rejects recipe-instance versus surface identity conflicts,
   but `canonicalToCompilerInput` starts with `builderSurface` and only backfills missing structured
   identity/mode. A populated surface value therefore wins over a disagreeing structured value.
7. **Is there one adapter?** One main adapter exists, but its direction makes the compatibility surface
   authoritative.
8. **Can multiple paths diverge?** Yes: W-1 broad patches, generic Config Core whole-document mutation,
   W-3 surface translation, relational slug/privacy columns, and frozen direct readers can diverge.
9. **Do L0/L1 restrict surface contents?** Only generic size/depth/key/integer/NUL bounds apply. There is
   no D-023 allowlist or domain restriction for `builderSurface`.
10. **Is retirement enforceable?** A future-phase narrative exists, but no schema, ownership map,
    adapter contract, test, or enforcement retires individual surface fields.

Current W-1 data flow is:

`owner builder_config patch` -> `shallow merge into current builderSurface` ->
`translateLegacyToCanonical` -> `structured views derived from merged surface` -> `L0/L1` ->
`canonicalToCompilerInput starts from builderSurface` -> compiler -> persisted projection.

Authority today resides in the canonical document at the row level, but within that document the broad
`builderSurface` is the de facto compiler/runtime configuration authority. The structured fields are
mostly derived views, not the controlling source.

**D-023: CONTRADICTED.**

## 11. D-024 Determination

Current rollback path:

`POST /:id/config-core/rollbacks` -> `configCoreController.rollback` ->
`configCoreService.applyRollback` -> `configCoreModel.rpcApplyRollback` ->
`apply_verse_config_rollback` -> `variant_config_apply_core`.

The route is currently OFF. The service verifies owner, target/revision shape, rate limits, and builds an
idempotency fingerprint using placeholders such as `rollback:<target>`. It does not load the target
config, run the resolver, or compile.

The installed production SQL function was read directly. It:

- selects the historical revision;
- sets `v_eff := v_target.after_effective_hash`;
- calls the private core with historical `after_config`, historical `after_config_hash`, and historical
  effective hash;
- supplies `NULL` compiled payload and payload version.

Therefore rollback does not run current L0/L1 rules in Node, does not calculate a fresh effective hash,
does not compile a current projection, and does not update `compiled_config_revision`. It can commit an
old config/effective hash while leaving the previous revision's projection served. The controller also
does not emit invalidation.

Positive properties remain: target ownership is verse-scoped in SQL, CAS is enforced, the new revision
is monotonic, `rollback_of` is stored, append-only history remains, and idempotent replay is supported.

The Phase 3 ephemeral-PG test explicitly asserts the incorrect behavior:
`rollback restores config + target effective_hash`. A changed-current-rules scenario was not implemented
as a test. The installed function makes the result conclusive without a production mutation: any current
resolver change is ignored because no resolver or compiled projection parameter exists in this path.

**D-024: CONTRADICTED.**

## 12. D-025 Determination

### What the old harness compared

The harness compiled:

- B: current compiler called with legacy `builder_config`, forced preview, opaque string ID, returning
  the full result wrapper;
- C: the same call using `canonicalToCompilerInput(translate(...))`;
- A: the stored runtime payload compared informationally against wrapper C.

It gated only B versus C. It did not classify A versus B/C, did not return stored-difference paths, and
explicitly treated a stored difference as cutover refresh rather than a stop condition. All 16 reported
`storedStale=true` before cutover. The wrapper/ID shape bug alone is sufficient to produce that result;
the report's attribution to catalog evolution is unsupported. Additional real historical differences
may also have existed and are now unknowable from current rows.

Canonicalization overwrote A with malformed C. The report retained only counts/booleans and did not
retain A, an A hash, or semantic paths. Production revision/event metadata has no stored projection,
projection hash, or `before_config`; all 16 genesis revisions have `before_config=NULL`.

No pre-cutover payload artifact, repo manifest, generated comparison file, readable snapshot, or log was
found. Existing backup/PITR availability was not exposed through authorized tooling. Recovering exact A
requires a read-only extraction from a database backup or PITR point before
`2026-07-14T01:33:38.509Z`. No restore or clone was initiated.

### Current coherence, not historical neutrality

The current read-only comparison used the real numeric Verse ID and the validated `.payload` from both
fresh compiler lanes.

| Recipe | Rows | Stored = fresh legacy | Fresh legacy = fresh canonical | Stored = fresh canonical | Stored wrapper |
|---|---:|---:|---:|---:|---:|
| `channel_hub` | 5 | 0 | 5 | 0 | 5 |
| `open_hours` | 4 | 0 | 4 | 0 | 4 |
| `reader` | 3 | 0 | 3 | 0 | 3 |
| `hearth` | 1 | 0 | 1 | 0 | 1 |
| `showcase_wall` | 1 | 0 | 1 | 0 | 1 |
| `collection_atlas` | 1 | 0 | 1 | 0 | 1 |
| `discovery_loop` | 1 | 0 | 1 | 0 | 1 |
| **Total** | **16** | **0** | **16** | **0** | **16** |

At the top level, stored values differ at runtime fields including `/id`, `/name`, `/routes`,
`/chatRooms`, `/manifest`, and `/previewMode`, while adding `/valid`, `/payload`, and `/warnings`.
Comparing the nested stored payload to a correct current payload leaves `/id` and `/previewMode`
different on every row. Current frozen legacy-source hashes still match all 16 baselines.

This proves current B=C translation coherence, not pre-cutover A=B=C. It also proves current stored
serving incoherence.

Best compensating evidence if historical A cannot be extracted is a bounded seven-recipe regression:
repair the current projections, validate top-level schema and numeric identity, exercise authenticated
entry/navigation/backend recipe guards, capture recipe-level screenshots/runtime contracts, and obtain
owner verification. That can establish safe current behavior but cannot retroactively prove the original
served-state neutrality. Captain approval would be required to accept that historical evidence gap.

**D-025: CONTRADICTED.**

## 13. Invalidation and Client Status

Server invalidation code is present in the deployed code shape. W-1 and W-3 call the REST broadcast
best-effort after Config Core commit; the durable poller rebroadcasts events. The payload is bounded to
version, event type, subject type, config revision, and a short freshness token. Forbidden private
fields are not accepted. Channel names are HMAC-derived from Verse ID plus server secret.

The frontend has no matching Variant Layer subscription, no retained config revision for this protocol,
no higher-revision comparison, no reconnect refetch, and no unsubscribe-on-Verse-change implementation.
No authenticated endpoint was found that supplies an owner the HMAC channel token described by the
backend comments. Existing frontend subscriptions are for messages/profile activity and do not use the
Variant Layer channel/event.

Status: **server-only, not end-to-end**. The report itself acknowledges no client listener, while its
exit ledger incorrectly defers a binding final-closure requirement to Phase 8/9.

## 14. Poller and Drift Status

### Poller

- Server startup calls `startVariantLayerWorkers()` after listen.
- The poller checks its flag every 30 seconds.
- Events are ordered by ID and the cursor advances only after handler success.
- CAS and monotonicity are enforced by the cursor RPC.
- A poison event is retried and then halts without advancing.
- Restart/replay and separate logical consumers pass disposable-PG tests.
- Production `invalidation=16` equals the production event maximum 16.

The cursor proves at least one deployed full drain and successful broadcast handler execution. It does
not prove ongoing 30-second ticks after the tail became empty. Multiple process instances have no lease
or singleton ownership; CAS protects cursor order but two workers may broadcast the same event before
one loses cursor CAS.

### Drift

- Server startup schedules a tick every 15 minutes and the deployed flag is ON.
- The job correctly compares current frozen `builder_config` hash to revision-1 provenance, not to later
  canonical revisions.
- Current independent read-only comparison is clean: 16 baseline matches, zero mismatches.
- Normal canonical config mutations do not change the frozen legacy baseline and therefore should not
  create drift alerts.

There is no durable last-run/next-run record, no distributed singleton, and no accessible production log
evidence of two distinct scheduled runs. The prior report claims one clean 16/0 run; this recon provides
one current independent baseline comparison. That is not two independently proven production scheduler
runs.

## 15. Fallback Status

Current mechanisms:

| Mechanism | Actual result |
|---|---|
| persisted projection fallback | intended last-known-good, but currently malformed on all 16 |
| authority-aware writers OFF | W-1/W-3 revert to raw builder writes and hit VL018 on canonical rows; W-2 can create legacy rows |
| canonical-provider flag OFF | no effect because the flag/provider have no runtime caller |
| realtime OFF | stops synchronous broadcasts; committed config remains |
| poller OFF | stops durable rebroadcast ticks |
| drift OFF | stops audit ticks |
| Config Core routes OFF | routes are unmounted; current production state |
| ID-first OFF | no effect on current W-2 because its helper is unused |

No code, script, SQL function, test, or step-by-step operator document implements the required emergency
canonical-to-legacy transition. The report's fallback section refers to another report section that in
turn calls it a future operator procedure. It does not pause mutations, check revision 1, verify baseline
equality, audit transition, preserve/reconcile later canonical changes, or prove return to canonical.

Last-known-good runtime serving and authority fallback are distinct. Neither is currently proven: the
stored projection is not good, and authority transition tooling does not exist. A flag flip alone is not
a safe rollback and would not repair current reads.

## 16. Security Status

Production read-only privilege inspection found:

- `verse_configs`, `verse_config_revisions`, `verse_events`, and `event_consumer_cursors` all have RLS.
- anon/authenticated have no SELECT on those tables.
- service role has SELECT only and no direct INSERT/UPDATE/DELETE.
- config mutation, rollback, init, and cursor-advance wrappers are executable by service role and not by
  anon/authenticated.
- private apply core, canonical JSON, escaping, hashing, rate backstop, append-only trigger function,
  and builder freeze trigger function are not executable by service role/anon/authenticated.
- append-only revision/event triggers and canonical builder freeze trigger are enabled.
- generic Config Core routes are registered owner-only and are currently unmounted.
- W-1/W-3 enforce authenticated ownership directly.
- health contains booleans only; invalidation payloads contain no config/content/identity.

No privilege exposure or secret leak was found. Phase 2 isolation remains effective.

One governance mismatch remains: D-022 says only three wrappers may be executable by service role, while
Phase 3 added the fourth cursor wrapper. The cursor wrapper is narrowly privileged and required by the
poller, so this is not a security breach, but the binding decision was not superseded/amended.

The HMAC code has a public fallback salt if `SESSION_SECRET` is absent. Production channel
non-enumerability therefore depends on the deployed secret being configured; this recon did not expose
or inspect its value.

## 17. Exact Tests and Results

All requested existing repository tests passed after distinguishing one initial sandbox socket failure
from implementation behavior.

| Command, run from `backend-logic` unless shown | Result |
|---|---:|
| `node tests/variantLayerResolverTranslatorContract.mjs` | 30 passed, 0 failed |
| `node tests/variantLayerShadowParityContract.mjs` | 14 passed, 0 failed |
| `node tests/variantLayerPhase3PgProof.mjs` | 18 passed, 0 failed |
| `node tests/variantLayerCanonicalizeVerseContract.mjs` | 6 passed, 0 failed |
| `node tests/variantLayerPhase3OperationsContract.mjs` | 16 passed, 0 failed |
| `node tests/variantLayerWriterCutoverContract.mjs` | 14 passed, 0 failed |
| `node tests/variantLayerAdminPatchCanonicalContract.mjs` | 7 passed, 0 failed |
| `node tests/variantLayerOperationalHardeningContract.mjs` | 5 passed, 0 failed |
| `node tests/variantLayerConfigCoreOfflineContract.mjs` | 94 passed, 0 failed |
| `node tests/variantLayerConfigCorePgProof.mjs` | 134 passed, 0 failed |
| `node tests/builderCatalogCompilerConsistency.mjs` | 99 passed, 0 failed |
| `node tests/builderCompilePreviewContract.mjs` | 56 passed, 0 failed |
| `node tests/builderSoftPresenceContract.mjs` | 209 passed, 0 failed |
| `node tests/recipeInstanceHelpers.mjs` | 35 passed, 0 failed |
| `npm run check:syntax` | PASS |
| **Total assertions** | **737 passed, 0 failed** |

The first sandboxed run of `variantLayerPhase3OperationsContract.mjs` reached its embedded-PG section
and failed because PostgreSQL could not create a loopback TCP socket (`Operation not permitted`). The
same command was rerun outside that socket restriction and passed 16/16. The two other embedded-PG
proofs also passed outside the socket restriction. No production write was performed.

Read-only live commands:

- `node --env-file=backend-logic/.env backend-logic/scripts/applyVariantLayerPhase3.mjs shadow-parity`
  returned 16/16 PASS, while reproducing the harness's self-consistent wrong wrapper comparison.
- `node --env-file=backend-logic/.env backend-logic/scripts/applyVariantLayerPhase3Cutover.mjs plan`
  returned 16 eligible, 16 canonical, nothing to canonicalize.
- the temporary aggregate-safe recon probe ran in `BEGIN READ ONLY` and produced the counts,
  privileges, installed-function definition checks, and correct current three-lane comparison in this
  report.

No D-023-, D-024-, or D-025-specific tests exist. Existing tests instead approve broad `builderSurface`,
historical-hash rollback, and wrapper-shaped shadow parity. No actual handler integration test executes
W-1/W-2/W-3 end-to-end, no client invalidation test exists, and no fallback test exists.

## 18. Deviations, Contradictions, and Unproven Claims

### Captain's twelve concerns

| Concern | Determination | Evidence |
|---|---|---|
| D-023/D-024/D-025 absent | CONFIRMED | `DECISIONS.md` ends at D-022 |
| rollback reuses historical hash | CONFIRMED | installed SQL and test assertion |
| broad mutable `builderSurface` | CONFIRMED | W-1 merge/translator/compiler direction |
| three-way parity may not have run | CONFIRMED: it did not | harness implements B/C gate only |
| all 16 old payloads marked stale/refreshed | CONFIRMED, explanation REFUTED | stale was at least wrapper/opaque-ID artifact; A overwritten |
| owner Command Panel mutation not exercised | CONFIRMED | all configs remain revision 1 |
| W-2/W-3 not safely live-proven | CONFIRMED | no post-cutover eligible create or migration revision |
| ID-first/routes remained OFF | CONFIRMED | deployed health |
| server invalidation but no client | CONFIRMED | frontend search |
| authority fallback documented but unexercised | STRONGER: no executable runbook found | report has circular narrative only |
| claims rely on unit/ephemeral tests | CONFIRMED | writer and rollback claims exceed evidence |
| old narrative and closure addendum conflict | CONFIRMED | sections 34/37 remain deferred/all-OFF while addendum says final; banner attempts supersession |

### Additional contradictions

- The final closure brief in `docs/parking3.md` was present in commit `27867a9c`, yet the report cites root
  `parking3.md` and omits its D-023/D-024/D-025 and final-gate requirements.
- The report calls `verified=true` on 16 rows; production has no `verified` column.
- It calls the provider enabled and primary; no production caller exists.
- It calls the projection last-known-good; all 16 are malformed.
- It calls W-3 safe; the config and recipe-instance writes are not atomic.
- It calls fallback proven; no implementation/runbook/test was found.
- It calls the process healthy; the current public health endpoint deterministically returns 503.
- D-022 says only three service-role wrappers; production deliberately has four after cursor addition.

### Unproven rather than failed

- exact hosted git SHA and whether later docs commits are present remotely;
- exact Railway service/environment/instance count and start command;
- a deployed successful owner W-1 mutation;
- deployed W-2 canonical creation;
- deployed W-3 safe success/rejection behavior;
- two distinct scheduled drift runs;
- historical pre-cutover A payloads or hashes;
- production `SESSION_SECRET` presence without revealing it;
- full behavioral state of predefined/PINNED_LEGACY Verses beyond Config Core isolation.

## 19. P0, P1, and P2 Issue Classification

| Issue | Priority | Exact cause | Required correction | Production mutation needed? | Can defer? | Why |
|---|---|---|---|---|---|---|
| All 16 canonical projections are compiler wrappers with preview payloads | P0 | shadow parity returns raw wrapper with opaque preview ID; canonicalizer persists it | fix compiler boundary, validate payload shape/ID, then audited restamp of all 16 | Yes | No | active served/runtime corruption |
| D-023 contradicted | P1 | external broad surface patching; surface wins compiler input; weak validation | record D-023; expose structured allowlisted mutations; one deterministic projection adapter; reject unknown/direct surface patches | Likely config revisions/backfill | No | canonical authority contract is wrong |
| D-024 contradicted | P1 | rollback RPC reuses target effective hash and omits projection | current-rule validate/resolve/compile in service; atomic fresh hash/projection and audit metadata via evolved RPC | DDL migration; test data only until used | No | rollback can create incoherent state |
| D-025 absent and historical A not retained | P1 | two-way wrapper parity treated stored difference as refresh permission | implement real A/B/C tool and classification; obtain backup A or captain-approved bounded compensation | Backup read only; repaired projections separately mutate | No for GREEN | migration neutrality was never proven |
| Provider/reader cutover not real | P1 | provider and flag have no runtime caller; direct frozen legacy readers remain | wire canonical provider/derived projection into required readers and prohibit canonical fallthrough | No, except any projection repair | No | one-source architecture is not active |
| W-1/owner mutation surfaces incomplete and unproven | P1 | arbitrary keys, trace-based retry key, relational slug/privacy divergence, generic route omits projection, no live mutation | structured mutation contract, server-derived projection, idempotency UUID, atomic related fields, integration plus bounded owner smoke/rollback | Yes for smoke | No | current owner path is a Phase 3 gate |
| W-2 violates ID-first/D-016 | P1 | active legacy creation precedes best-effort canonicalization; ID helper unused | allocate stable ID first and atomically initialize eligible canonical authority before 201; cleanup/fail closed | Yes for controlled proof | No | can create new split-authority rows |
| W-3 is non-atomic and unproven | P1 | Config Core commit precedes archive/new-instance operations | one transaction or compensating fail-safe across config and recipe instance; integration and safe live proof | Yes for controlled/rejection proof | No | identity sources can diverge |
| Client invalidation missing | P1 | no token delivery, subscription, revision compare, or refetch | owner-scoped subscription contract and client refetch/reconnect behavior | One owner smoke | No | final closure requires end-to-end stale handling |
| Poller/drift/fallback/deploy certification incomplete | P1 | no singleton/lease, no durable drift run state/two-run proof, no fallback implementation, exact SHA absent | operational ownership, run observability, fallback tool/runbook/tests, version exposure/metadata | Possibly DDL plus safe proofs | No | safe operation and reversal are unproven |
| Binding decisions incomplete | P1 | D-023/024/025 absent; D-022 not reconciled with cursor wrapper | add approved decisions without rewriting D-001..D-022; add a successor exception for cursor wrapper if captain approves | No | No | implementation deviates from binding governance |
| `/health` always sees no session store | P2 | health route runs before session middleware | check configured store directly or mount session-aware check after middleware; add health contract test | No | Yes after P0 containment, before next deploy gate | false 503 weakens deployment operations |
| Prior report contains stale/incorrect final claims | P2 | closure addendum layered over contradictory body and missing schema/runtime validation | superseding closure report with exact evidence and deployed SHA | No | No for GREEN documentation | current audit record is misleading |

## 20. Minimal Final Phase 3 Closure Workload

“Minimal” means one bounded Phase 3 closure, not a one-file patch. The following is the smallest scope
that addresses every active P0/P1 without beginning Phase 4:

1. **Immediate containment and P0 repair.** Pause W-1/W-2/W-3/create operations for affected flows;
   correct shadow compilation to return a validated top-level runtime payload using the real numeric ID;
   add schema/identity assertions; perform an idempotent, audited Config Core restamp of all 16 canonical
   projections; verify authenticated entry and backend manifest guards for all seven recipes. A plain
   authority-writer flag flip is not containment and does not repair reads.
2. **Record binding decisions.** Add D-023, D-024, D-025 exactly as approved by the captain. Reconcile
   D-022 with the cursor wrapper through a successor decision, not by silently editing history.
3. **Implement D-023.** Replace raw builder-surface patching with supported structured mutation domains;
   make compatibility projection one-way from structured state; reject unknown/direct surface paths;
   synchronize or prohibit relational slug/privacy mutations; keep the old column frozen.
4. **Implement D-024.** Load historical configured intent in the service, validate/resolve/compile under
   current rules, calculate a fresh effective hash, commit config/hash/projection/new revision atomically,
   retain the historical hash in impact metadata, emit invalidation after commit, and test changed rules.
5. **Close D-025.** Implement true A/B/C comparison using validated runtime payloads and real IDs. Obtain
   pre-cutover A from an already-available backup/PITR export if possible. If impossible, execute the
   captain-approved compensating seven-recipe runtime/visual/owner proof and record the permanent gap.
6. **Complete writer cutover.** W-1 integration and owner smoke/rollback; true ID-first fail-closed W-2;
   atomic W-3 with failure preservation; client-generated idempotency; no eligible legacy 201 response.
7. **Wire provider/readers.** Put provider decisions in the actual compiler/read/preview/overview paths;
   classify every remaining legacy read as pinned, predefined, provenance-only, or remove it; prove no
   canonical fallthrough/merge.
8. **Complete invalidation.** Deliver an authorized owner channel capability without secret exposure;
   subscribe, track revision, refetch on higher revision/reconnect, ignore stale duplicates, and clean up
   subscriptions.
9. **Certify operations/fallback.** Add safe singleton/lease behavior where needed, durable drift
   last-success/next-run evidence, prove two runs, implement/test revision-1 baseline-checked authority
   fallback, and repair health/version observability.
10. **Test, deploy, and certify once.** Add the missing D-023/D-024/D-025 and real writer/reader/client/
    fallback integrations; rerun all 737 existing assertions plus relevant frontend/regression/browser
    coverage; deploy an exact recorded SHA with flags staged; perform bounded live proofs and produce the
    missing Phase 3 deployment/live-cutover closure report.

## 21. Recommended Execution Order

1. Establish maintenance containment for owner config/create/migration flows.
2. Patch and exhaustively test the compiler/parity/canonicalizer payload boundary.
3. Deploy the payload fix and audit-restamp the 16 canonical rows; verify seven-recipe runtime health.
4. Acquire pre-cutover A from backup/PITR or obtain the captain's explicit compensating-proof decision.
5. Record D-023/D-024/D-025 and the cursor-wrapper successor decision.
6. Implement D-023 and D-024 with their high-impact SQL delta and tests.
7. Implement true ID-first W-2 and atomic W-3; close W-1 structured-domain/idempotency issues.
8. Integrate provider/readers and end-to-end client invalidation.
9. Implement operational ownership, durable drift evidence, fallback, health, and deployed version proof.
10. Run full clean-install/upgrade/integration/regression/browser suites.
11. Deploy an exact SHA with flags staged, run bounded W-1/W-2/W-3 and two-run operations proofs, then
    write the required closure report. Do not begin Phase 4 in this execution.

## 22. Phase 4 Dependency Assessment and Required Answers

Phase 4A/4B are blocked. They would build recipe contracts on top of malformed runtime projections, a
mutable compatibility surface, a rollback primitive that violates current-rule resolution, and readers
that do not use the claimed provider.

Answers to all 28 required questions:

1. **Is the deployed backend definitely running authority-aware code?** Yes. The public health shape and
   ON authority flag prove it; exact deployed SHA remains unproven.
2. **Are all currently eligible Self-Verses canonical?** Yes, 16/16.
3. **Are the nine originally PINNED_LEGACY Verses isolated?** Yes from Config Core: nine total and zero
   canonical rows. Full behavioral nonchange was not exhaustively exercised.
4. **Are predefined Verses behaviorally untouched?** They remain outside Config Core, four with zero
   canonical rows. Broader end-to-end behavior was not mutated or exhaustively retested live.
5. **Is W-1 genuinely active through the deployed path?** It is statically deployed and the flag is ON,
   so a request routes there; no successful live canonical owner mutation proves it end-to-end.
6. **Is W-2 ID-first?** No. It is create-then-canonicalize.
7. **Can W-2 return an eligible legacy Verse?** Yes, on any canonicalization non-success/throw.
8. **Can W-3 bypass Config Core?** A successful raw canonical builder write is blocked by routing plus
   VL018, but W-3 is still non-atomic and unsafe; flag-off attempts fail rather than safely fall back.
9. **Are Config Core owner routes enabled and used?** No. They are OFF/unmounted and no frontend uses
   them.
10. **Is `builderSurface` one compatibility envelope or independent mutable authority?** It is an
    independently mutable de facto compiler authority inside the canonical document.
11. **Does rollback calculate a fresh current-rules effective hash?** No.
12. **Was three-way pre-cutover served-state parity performed?** No.
13. **Can pre-cutover stored payloads be recovered?** Not from current DB, repo, revisions, events, or
    retained artifacts. A pre-cutover backup/PITR export may recover them; access is required.
14. **Did canonicalization potentially refresh user-visible state?** Yes. It certainly overwrote all 16
    payloads; historical semantic impact is unknown, and the replacement is currently malformed.
15. **Is current stored/canonical/legacy compilation coherent?** No. Fresh legacy equals fresh canonical
    16/16, but stored equals neither 0/16.
16. **Does Command Panel have a live-proven canonical edit path?** No. Frontend wiring exists, but no
    production mutation occurred.
17. **Does Creator have a live-proven canonical creation path?** No. No eligible post-cutover creation
    exists, and code is not ID-first/fail-closed.
18. **Is recipe migration live-proven?** No.
19. **Is invalidation end-to-end including client refetch?** No, server-only.
20. **Are poller and drift workers genuinely running?** Poller ran at least once. Worker startup and ON
    flags are deployed. Recurring drift execution is not independently proven.
21. **Can two distinct production drift runs be proven?** No.
22. **Is authority fallback executable and tested?** No.
23. **Are D-023/D-024/D-025 in `DECISIONS.md`?** No.
24. **Are D-023/D-024/D-025 implemented?** No: D-023 and D-024 are contradicted; D-025 was not
    implemented/executed.
25. **Is any P0 issue present?** Yes, malformed active projections on all 16 canonical Verses.
26. **Which P1 issues block Phase 4?** D-023, D-024, D-025, provider/reader cutover, W-1 completion/proof,
    ID-first W-2, atomic W-3, client invalidation, worker/two-run drift proof, authority fallback,
    decision recording, and exact deployment certification.
27. **What is the smallest closure capable of GREEN?** The single ten-work-package closure in section
    20, beginning with projection containment/repair and ending with exact-SHA live certification.
28. **Can Phase 4A/4B safely begin before it?** No.

## 23. Exact Files a Final Closure Would Likely Modify

The closure executor must re-verify scope before editing. The likely minimum file set is:

| Area | Likely files | Purpose |
|---|---|---|
| decisions/report | `docs/variant-layer/DECISIONS.md`; new required Phase 3 closure report | D-023/024/025, cursor successor, final evidence |
| payload/parity | `configCore/shadowParity.js`, `canonicalizeVerse.js`, `legacyTranslator.js`, Phase 3 drivers | validated payload, real ID, A/B/C classification, safe repair |
| canonical domains | `configCore/configCoreSchema.js`, `adminPatchCanonical.js`, `writerCutover.js`; `controlPlane/mutationSafety.js` | D-023 allowlists and structured mutations |
| provider/readers | `configCore/configProvider.js`, `verseService.js`, `controlOverviewService.js`, `verseModel.js`, `contentDeliveryService.js`, recipe identity/runtime-context readers | actual one-source runtime integration |
| rollback | `configCore/configCoreService.js`, `configCoreModel.js`, `configCoreController.js`, `configCoreRoutes.js`; new critical Phase 3 closure SQL migration | current-rule rollback and atomic projection stamp |
| W-2/W-3 | `verseService.js`, `verseModel.js`, `configCore/verseIdentityAllocation.js`; likely create/migration RPC SQL | ID-first create and atomic recipe migration |
| invalidation | `verseEventInvalidation.js`, `invalidationBroadcast.js`, an owner-scoped backend response/route, `rora-frontend/src/verseNav.jsx`, and a focused frontend realtime adapter/hook | capability delivery and client refetch |
| operations/fallback | `backgroundWorkers.js`, `verseEventPoller.js`, `configDriftJob.js`, `server.js`, rollout/fallback tooling; possibly a durable run-state migration | singleton/run evidence, fallback, health/version |
| tests | existing Variant Layer tests plus new D-023/D-024/D-025, W-1/W-2/W-3 integration, provider reader, client invalidation, worker lifecycle, and fallback tests | required closure proof |
| production tool | a new idempotent, aggregate-safe projection repair/certification script | audited 16-row repair and verification |

Repository paths above are relative to `backend-logic/verseArch/` where not otherwise prefixed. Because
D-024 and likely W-2/W-3 require high-impact transaction-function changes, a durable migration file is
appropriate under the repository rules.

## 24. Final Exit-Gate Ledger

| Exit gate | Status | Evidence/reason |
|---|---|---|
| production Config Core schema present | PASS | PROD-DB functions/tables/triggers |
| resolver deterministic and hashes populated | PASS | TEST plus 16 production hashes |
| D-023/D-024/D-025 recorded | FAIL | decisions end at D-022 |
| D-023 implemented | FAIL | broad mutable surface |
| D-024 implemented | FAIL | historical hash reuse/no projection |
| D-025 implemented and passed | FAIL | no historical three-way gate |
| exact deployed version confirmed | UNPROVEN | code equivalent to 07d only |
| all eligible canonical | PASS | 16/16 |
| PINNED_LEGACY isolated | PASS | 9 total, zero configs |
| predefined isolated | PASS | 4 total, zero configs |
| revision/event genesis coherent | PASS | 16 revisions and 16 events |
| stored projections valid/coherent | FAIL/P0 | wrappers on 16/16 |
| canonical builder column frozen | PASS | trigger/provenance baseline |
| W-1 integrated and live-proven | PARTIAL | wired/tests, no live mutation; D-023/idempotency/relational gaps |
| W-2 ID-first/fail-closed and live-proven | FAIL | create-then-best-effort; no live proof |
| W-3 atomic and live-proven | FAIL | non-atomic; no live proof |
| provider in real runtime readers | FAIL | no caller outside tests |
| no canonical/legacy reader merge/fallthrough | FAIL | preview/discovery/control fallbacks remain |
| Command Panel canonical control works live | UNPROVEN | no revision > 1 |
| Creator canonical path works live | UNPROVEN/FAIL | no new eligible row; design violates D-016 |
| realtime client refetch | FAIL | no client subscriber |
| poller cursor/replay safety | PARTIAL | tests plus one production drain; no singleton |
| drift scheduled and proven twice | PARTIAL/FAIL | code/flag/current clean; two runs unavailable |
| runtime fallback valid | FAIL | malformed persisted projections |
| authority fallback executable/tested | FAIL | no implementation/runbook/test |
| Phase 2 security intact | PASS | production grants/RLS/triggers |
| all existing tests pass | PASS | 737/737, but material missing coverage |
| public deployment health green | FAIL/P2 | deterministic 503 session-store check |
| no unresolved P0/P1 | FAIL | section 19 |
| Phase 4 has no Phase 3 repair dependency | FAIL | Phase 4 blocked |

## 25. Exact Report Path and Executor Verdict

This report is the sole authorized repository write:

`docs/reports/self-verse-variant-layer/phase-03-post-cutover-confirmation-recon.md`

PHASE 3 CONFIRMATION RECON — RECOMMENDED RED

- **Production should remain in its current state:** No. A maintenance containment and audited projection
  correction should be treated as urgent.
- **Emergency rollback:** Emergency correction is required, but a blind flag flip or authority flipback
  is not safe and will not repair reads. Repair/restamp the valid current canonical projections first;
  use authority rollback only after the missing revision-1 baseline-checked procedure is implemented.
- **Phase 4:** Blocked.
- **Exact bounded final Phase 3 workload:** the ten work packages in section 20, in section 21 order,
  with no Phase 4 work and no unrelated refactor.
