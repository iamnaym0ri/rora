# Rora Variant Layer — Phase 3 Final Correction, Release Reconciliation and Closure

## 0. Assignment

You are Claude Code / Opus, the Phase 3 correction executor.

The initial Phase 3 closure recommended GREEN. An independent Codex audit returned YELLOW with one reproduced client correctness defect, one missing Gate L integration regression, one historical session-cookie issue, repository/deployment divergence and several documentation/state mismatches.

Your task is to resolve every blocking audit finding in one controlled execution, publish the complete Phase 3 source/evidence, deploy the corrected frontend/backend, verify production remains healthy and produce the final correction report.

Do not begin Phase 4.

## 1. Binding sources

Read, in this order:

1. `docs/variant-layer-docs/variantContext.md`
2. `docs/blueprint.md`
3. `docs/variant-layer/DECISIONS.md`
4. `docs/parking3.md`
5. `docs/reports/self-verse-variant-layer/phase-03-post-cutover-confirmation-recon.md`
6. `docs/reports/self-verse-variant-layer/phase-03-checkpointB-PROGRESS.md`
7. `docs/reports/self-verse-variant-layer/phase-03-recovery-finalization-closure-report.md`
8. `docs/reports/self-verse-variant-layer/phase-03-independent-final-audit.md`
9. All Phase 1, Phase 2 and relevant Phase 3 reports referenced by those files.

If a path differs, locate it with `rg --files` and record the actual path.

The independent audit is binding for the list of findings to close. The blueprint and D-001…D-033 remain binding architecture.

## 2. Captain decisions

These decisions are already made:

- Phase 3 remains YELLOW until independent re-certification.
- Phase 4 is blocked.
- Production is currently safe; maintenance may remain OFF.
- Do not repeat W-1/W-2/W-3 live certification.
- Do not mutate the original 16 canonical, nine PINNED_LEGACY or four predefined Verses.
- Do not mutate test Verse 208 merely for cleanup.
- Verse 208’s preserved legacy Config Core row/history is accepted.
- For this phase, Verse 208 being archived/non-enterable but retaining one active recipe instance and owner-list visibility is accepted P2 archival semantics. Record it as a later archive-lifecycle/UX follow-up; do not redesign archive behavior here.
- Historical pre-cutover A is unrecoverable. D-027 compensation remains the closure basis. Never describe current A=B=C as recovered historical neutrality.
- Do not rewrite Git history solely for a revoked/expired historical session cookie. First prove the session unusable and record the disposition.
- No database schema migration is expected or authorized.
- Deployments and the narrowly scoped revocation of the historically leaked session are authorized.
- Global session-secret rotation is NOT authorized without returning to the owner. Prefer exact session invalidation.

## 3. Working-tree safety

Before editing:

- Inspect `git status --short`.
- Inspect local HEAD, cached remote, deployed SHA and commit range.
- Classify every dirty/untracked file as:
  - pre-existing user work;
  - Phase 3 work;
  - audit output;
  - unexpected.
- Preserve:
  - `docs/parking2.md`
  - `docs/parking3.md`
  - root `parking3.md`
  - `docs/parkingLot.md`
  - unrelated untracked files
  unless this brief explicitly authorizes a file.

Do not use:

- `git reset --hard`
- broad `git restore`
- `git checkout .`
- `git clean`
- `git add -A`
- destructive history rewriting.

Stage only explicitly intended files.

## 4. Close F-01 — invalidation false-success defect

### 4.1 Required behavior

D-030 requires:

- broadcast payloads remain stale signals only;
- authoritative configuration always comes from a Verse reload;
- retained revision advances only after a successful authoritative reload;
- failed reload leaves retained revision unchanged;
- a repeated notification for the same higher revision retries;
- subscription warm-up reconciles after the first `SUBSCRIBED`;
- reconnect reconciles again;
- no manual reload is required.

### 4.2 Current defect

Current integration can do:

1. `refetchVerse()` catches entry-fetch failure and returns `null`.
2. The invalidation caller discards that result.
3. The hook reads capability revision N+1 and reports success.
4. The controller advances retained revision to N+1.
5. Rendered Verse remains at N.
6. Duplicate N+1 is ignored.

### 4.3 Correction

Implement the smallest clean correction.

Preferred contract:

- The Verse reload adapter must return an explicit success result only when the authoritative entry request succeeded and the returned Verse data was accepted/applied.
- A `null`, `undefined`, false result or caught entry failure must be reported to the invalidation controller as `{ok:false}` or must reject.
- The hook must not fetch/accept the new capability revision as successful when the reload failed.
- The controller must keep retained revision N after failure.
- A repeated N+1 signal must retry.
- Preserve coalescing, cleanup, reconnect and content-free broadcast behavior.
- Do not apply broadcast payloads as configuration.
- Do not weaken owner-only capability authorization.
- Do not alter Config Core backend mutation semantics.

Factor the reload adapter into a testable unit if necessary, but avoid unnecessary component reconstruction.

### 4.4 Required tests

Add a focused integration contract covering the real adapter/hook semantics:

A. Failed reload:

- rendered and retained revision start at N;
- capability can already report N+1;
- authoritative Verse reload returns `null` or fails;
- retained revision remains N;
- rendered state remains N;
- same N+1 notification arrives again after recovery;
- reload retries;
- only successful application advances retained revision to N+1.

B. Thrown reload error:

- no retained-revision advance;
- later same-revision retry succeeds.

C. Subscription warm-up:

- capability initially reports N;
- mutation conceptually advances to N+1 before first `SUBSCRIBED`;
- no broadcast delivery is assumed;
- first `SUBSCRIBED` reconciliation reloads authoritative state;
- retained/rendered state converges to N+1.

D. Reconnect:

- reconnect reconciliation works independently of a new broadcast.

E. Existing guarantees:

- equal/lower revisions ignored only after genuine successful convergence;
- broadcasts never apply config directly;
- concurrent signals remain coalesced;
- unmount/Verse switch unsubscribes.

Demonstrate the independent audit’s failure scenario before the correction or preserve its equivalent as a regression fixture. Commit only the passing final test.

## 5. Close F-02 — Gate L real service verification regression

### 5.1 Required coverage

The current PG proof tests SQL wrappers directly but does not exercise:

- `makeConfigAuthorityFallbackService()`;
- the real `verify()` path;
- the production-model `readLatestVerseEvent()` query.

Add a repeatable database-backed regression covering:

1. service `plan`;
2. service `apply({confirm:true})`;
3. service `verify(expectedAuthority='legacy')`;
4. service `returnToCanonical({confirm:true})`;
5. service `verify(expectedAuthority='canonical')`;
6. real revision-history count;
7. real latest audit-event read;
8. valid stored projection after each transition;
9. one writable lane at every point;
10. history preservation.

The regression must fail if the model requests `created_at` instead of `occurred_at`.

If the production Supabase model cannot directly target embedded PostgreSQL:

- use a PostgreSQL-backed model adapter for the full service path;
- and add a precise production-model query-contract test proving that `readLatestVerseEvent()` selects/orders by `occurred_at`;
- preserve current public exports and behavior.

Do not claim the escaped path covered unless both service behavior and production-model query construction are tested.

Verify local fixes:

- `715d2956` — float-tolerant semantic comparison;
- `e673f87d` — `occurred_at` event query.

Confirm neither introduces unrelated runtime changes.

## 6. Resolve F-03 — historical committed session cookie

Do not print, copy into reports or expose the historical cookie.

Perform a content-safe investigation:

1. Identify the exact historical commit and affected cookie category.
2. Determine the server-side session identifier without displaying it.
3. Check whether the corresponding session still exists or is already expired/revoked.
4. If it exists, revoke only that exact session.
5. Verify that it is unusable/absent afterward without replaying the cookie against the application.
6. Record:
   - session category;
   - historical commit;
   - expired/revoked status;
   - time of confirmation;
   - number of sessions affected;
   - no secret value.

If exact revocation is impossible and global `SESSION_SECRET` rotation is the only reliable action, STOP and request owner authorization. Do not rotate globally autonomously.

Once the specific session is proven unusable:

- do not rewrite Git history in this pass;
- record that the credential is revoked historical evidence;
- add or extend a repository guard that detects cookie/session credential patterns such as `connect.sid`, `set-cookie`, session tokens and JWTs in current staged evidence;
- ensure the guard reports paths/categories, never values.

## 7. Correct repository and evidence hygiene

### 7.1 Closure report

The working-tree copy of:

`docs/reports/self-verse-variant-layer/phase-03-recovery-finalization-closure-report.md`

is reportedly zero bytes while the committed blob contains the report.

Verify provenance, then restore/replace it with a corrected, non-empty final Phase 3 closure record.

Correct at minimum:

- Config Core rows at exit = 17:
  - 16 canonical;
  - one legacy row belonging to archived Verse 208.
- Do not claim non-canonical Config Core rows = 0.
- Verse 208:
  - archived;
  - non-enterable;
  - legacy authority;
  - preserved Config Core history/current legacy row;
  - one active and one archived recipe instance;
  - may remain visible in the owner list;
  - accepted P2 archival semantics for this phase.
- D-025 wording:
  - current A=B=C proves present coherence;
  - historical pre-cutover A remains unrecoverable;
  - D-027 is the accepted compensation.
- Client invalidation:
  - record the independent P1 discovery;
  - record its correction and regression evidence;
  - replace the earlier unconditional GREEN claim.
- Gate L:
  - record the escaped model-query bug;
  - record the new real service/model regression.
- Historical session:
  - record revocation/expiry disposition without the value.
- Repository and deployment:
  - replace old SHA/commit statements with final truth.
- Final verdict must remain “recommended GREEN pending independent re-certification,” not binding GREEN.

Preserve the original incident history rather than rewriting it as if the audit findings never occurred.

### 7.2 Other documentation

- Commit the independent audit report if it is currently uncommitted.
- Do not overwrite the user’s parking files.
- Confirm `docs/parkingLot.md` currently contains no credential material without printing it.
- Record truncated/dirty parking briefs as pre-existing documentation debt unless required by the correction.
- Ensure no temporary password, cookie jar or login helper is inside the repository.

## 8. Repository and release reconciliation

After code/tests/documentation are complete:

1. Run the required test matrix.
2. Inspect the final diff.
3. Stage only authorized Phase 3 files.
4. Commit intentionally with clear Phase 3 correction messages.
5. Push `main` using the established authenticated workflow.
6. Confirm the actual hosted remote SHA.
7. Allow Railway to deploy the new backend SHA.
8. Allow Vercel to deploy the corrected frontend.
9. Verify exact backend and frontend deployment identities.
10. Do not assume cached `origin/main` is hosted truth.

A push to `main` and resulting Railway/Vercel deployments are authorized.

Maintenance may remain OFF unless:

- deployment health fails;
- canonical projections become invalid;
- a writer/security invariant fails;
- an unexpected production mutation appears.

On such a failure, stop and recommend containment. Do not silently continue.

## 9. Required tests before deployment

Run at minimum:

Backend:

- `variantLayerGateLAuthorityFallbackContract.mjs`
- new Gate L service/model PostgreSQL regression
- `variantLayerGateLAuthorityFallbackPgProof.mjs`
- `variantLayerCanonicalProviderContract.mjs`
- `variantLayerWorkerHealthContract.mjs`
- `variantLayerGateMSecurityMatrixPgProof.mjs`
- `variantLayerPhase3OperationsContract.mjs`
- `npm run check:syntax`
- new cookie/session evidence guard

Frontend:

- `configInvalidation.contract.mjs`
- `ownerConfigMutation.contract.mjs`
- new real invalidation integration/adapter regression
- focused ESLint on every changed frontend file
- production frontend build

Also rerun any suite directly affected by refactoring.

No skipped required test may be hidden.

## 10. Post-deployment verification

Use read-only production checks.

Verify:

### Backend

- `/health.status=ok`;
- exact new deployed SHA;
- session store healthy;
- maintenance OFF;
- routes ON;
- ID-first ON;
- writers ON;
- provider ON;
- realtime invalidation ON;
- poller ON;
- drift ON;
- canonical DB freeze ON;
- workers healthy;
- no secret/identifier leak.

### Frontend

- exact new Vercel deployment;
- corrected invalidation implementation present;
- Vite flags still ON;
- bundle still includes:
  - `config-core/mutations`;
  - `config-core/invalidation-capability`;
  - `config.invalidated`.

### Production database

Inside a read-only transaction verify:

- 16 active canonical Verses;
- all 16 runtime-valid;
- wrapper count 0;
- all 16 revision-matched;
- original canonical revisions/events unchanged since the prior audit;
- nine PINNED_LEGACY still Config-Core-free;
- four predefined still Config-Core-free;
- exactly one accepted legacy Config Core row for Verse 208;
- Verse 208 remains archived and non-enterable;
- seven wrapper signatures/grants remain exact;
- private functions remain sealed;
- no dual-writable Verse;
- poller cursor healthy;
- current canonical drift result clean.

Do not repeat production mutations or browser write tests.

## 11. Stop conditions

Stop and report rather than improvising if:

- the invalidation correction requires a new architecture;
- database migration appears necessary;
- exact session revocation cannot be performed and global rotation is required;
- protected Verse state differs from the audit baseline;
- deployment changes Config Core data;
- Git reconciliation would overwrite unrelated user work;
- hosted remote history diverges unexpectedly;
- any P0/P1 beyond the known findings appears.

## 12. Required report

Write:

`docs/reports/self-verse-variant-layer/phase-03-final-correction-release-report.md`

Use:

`doc_key: variant_layer_phase_03_final_correction_release_report`

Required sections:

1. Executive recommendation.
2. Context consumed.
3. Starting Git/deploy/production state.
4. Files changed.
5. F-01 root cause.
6. F-01 correction.
7. F-01 regression matrix.
8. Warm-up/reconnect proof.
9. F-02 Gate L regression implementation.
10. Gate L real service/model proof.
11. Verification of commits `715d2956` and `e673f87d`.
12. Historical session-cookie disposition.
13. Secret guard.
14. Corrected closure-report reconciliation.
15. Verse 208 accepted final semantics.
16. D-025/D-027 wording.
17. Exact commits created.
18. Hosted remote reconciliation.
19. Backend deployment SHA.
20. Frontend deployment identity.
21. Post-deployment health/flag matrix.
22. Production invariant matrix.
23. Exact tests and counts.
24. Failed/skipped tests.
25. Deviations.
26. P0/P1/P2 ledger.
27. Remaining work.
28. Phase 4 dependency assessment.
29. Recommended verdict.
30. Exact report path.

Recommended verdict may be GREEN only if:

- F-01 is fixed and deployed;
- failed reload cannot advance retained revision;
- warm-up reconciliation is tested;
- Gate L service/model regression passes;
- leaked historical session is proven unusable;
- source is published;
- frontend/backend deployment identities are verified;
- closure documentation is corrected;
- production invariants remain intact;
- no P0/P1 remains.

End with:

`PHASE 3 FINAL CORRECTION AND RELEASE — RECOMMENDED: GREEN / YELLOW / RED`

Do not begin Phase 4. Return the report to the captain for independent re-certification.