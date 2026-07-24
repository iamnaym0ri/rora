# Variant Layer Phase 3 — Final Post-Deployment Confirmation

**doc_key:** `variant_layer_phase_03_final_post_deployment_confirmation`

**Confirmation date:** 2026-07-16 PDT / 2026-07-17 UTC
**Execution mode:** independent, adversarial, repository/deployment/production read-only
**Binding brief:** `docs/parking2.md`
**Local branch:** `main`
**Final source identity:** `ce2769993d0e894dc91c95d76ef01ddcb522e583`

Evidence labels: **REPO** (current source/Git), **HOSTED** (GitHub connector), **TEST**
(offline contract), **EPHEMERAL-PG** (disposable PostgreSQL), **LIVE** (public deployed
response), and **PROD-READ** (production PostgreSQL inside an explicit read-only transaction).

## 1. Executive verdict

**RECOMMENDED: GREEN.**

The correction source is published and deployed. Local `main`, hosted GitHub `main`, Railway,
and the Vercel deployment all resolve to source commit
`ce2769993d0e894dc91c95d76ef01ddcb522e583`; that commit contains all intended Phase 3
corrections, including `58f5614a`, `fcf78f89`, `752b29f0`, and `da24b58c`. No implementation
commit remains local-only, and Phase 4 can start from hosted `main` without losing Phase 3 work.

F-01 is source-correct, regression-proven, and present in the live Vercel bundle. F-02 is covered
through the real service, real PostgreSQL transition path, and the production model query contract.
The historical Express session cookie is conclusively inert from the 24-hour TTL plus 15-minute
expired-row pruning that existed both when it was committed and now. Production remains healthy:
16/16 canonical Verses are runtime-valid, revision/hash coherent, and current A=B=C; the protected
9+4 cohorts remain Config-Core-free; Verse 208 retains only the accepted archival evidence state;
the seven-wrapper security boundary is exact; the poller is current; and the first post-deployment
drift run scanned 16 with zero alerts. No P0 or P1 remains.

## 2. Scope and restrictions

- This was a narrow post-deployment confirmation. No source, production data, deployment, flag,
  Git history, application session, or existing Verse was changed.
- No POST/PATCH/PUT/DELETE endpoint was invoked. No credential, cookie, password, token, or session
  value was displayed, parsed, replayed, copied, or placed in this report.
- All production database evidence ran after `BEGIN; SET TRANSACTION READ ONLY` and ended with
  `ROLLBACK`. The transaction guard reported `transaction_read_only=on`.
- Database-backed regression suites used disposable local PostgreSQL only.
- The pre-existing `M docs/parking2.md` working-tree change was preserved. The only repository write
  made by this confirmation is this report.
- Phase 4 was not begun.

## 3. Context consumed

Read in full:

- `AGENTS.md`
- `docs/parking2.md`
- `docs/variant-layer-docs/variantContext.md`
- `docs/blueprint.md`
- `docs/variant-layer/DECISIONS.md` (D-001 through D-033)
- `docs/parking3.md`
- `docs/reports/self-verse-variant-layer/phase-03-recovery-finalization-closure-report.md`
- `docs/reports/self-verse-variant-layer/phase-03-independent-final-audit.md`
- `docs/reports/self-verse-variant-layer/phase-03-final-correction-release-report.md`
- `docs/reports/self-verse-variant-layer/phase-03-fix-analysis-report.md`

The correction commits and live implementation paths were then inspected directly. Earlier reports
were treated as time-stamped evidence, not as substitutes for current hosted/deployed truth.

## 4. Local, hosted, backend, and frontend identity matrix

| Surface | Independently observed identity | Result |
|---|---|---|
| Local `main` HEAD | `ce2769993d0e894dc91c95d76ef01ddcb522e583` | PASS |
| Cached `origin/main` | `ce2769993d0e894dc91c95d76ef01ddcb522e583`; divergence `0/0` | corroborating only |
| Hosted GitHub default branch `main` | `ce2769993d0e894dc91c95d76ef01ddcb522e583` via the connected GitHub repository/default-branch read | PASS |
| Railway `rora` deployment | GitHub status `success` on `ce276999`; live `/health.deployedSha` equals full `ce276999...` | PASS |
| Vercel `rora` deployment | deployment `CLPC3T26C16L6qUZLr4D2ivJs7pa`, status `success` attached to `ce276999` | PASS |
| Live frontend asset | `assets/index-mYnpKzzN.js` | PASS |

Direct SSH `git ls-remote` remained unavailable because no SSH key was loaded, so it was not used as
evidence. Hosted truth was instead obtained from the authenticated GitHub connector: repository
default branch `main`, latest default-branch commit `ce276999`, and commit-bound Railway/Vercel
statuses. This is independent of the cached local tracking ref.

All required correction commits are ancestors of the final source:

- F-01 `58f5614a` — yes;
- F-02 `fcf78f89` — yes;
- F-03 `752b29f0` — yes;
- documentation correction `da24b58c` — yes;
- earlier Gate L fixes `715d2956` and `e673f87d` — yes.

**Alignment conclusion:** no Phase 3 implementation is local-only; hosted `main` is a safe Phase 4
base. The documentation-only working-tree difference does not affect implementation alignment.

## 5. F-01 deployed-source assessment

**REPO/LIVE: PASS.**

- `verseNav.jsx` returns the authoritative `refetchVerse()` result instead of discarding it.
- `makeConfigReloadRefetch()` returns `{ok:false}` for absent, `null`, `undefined`, `false`, or
  thrown reloads. The `reload_not_applied` failure marker is explicit.
- Capability revision is read only after a truthy authoritative reload result. Failed reloads do
  not accept the newer capability revision.
- The controller advances its retained revision only for `{ok:true}` and therefore leaves N intact
  after failure. A repeated N+1 signal remains higher than N and retries.
- First `SUBSCRIBED` performs `initial_subscribe` reconciliation; later `SUBSCRIBED` performs
  reconnect reconciliation.
- Broadcast payload content is never passed to the reload adapter or applied as configuration.
- The live bundle contains `reload_not_applied` exactly once, proving the corrected adapter is in
  the deployed frontend artifact.

## 6. F-01 adversarial regression result

**TEST: PASS — 9/9 focused integration assertions.** The real reload adapter was wired to the real
controller and re-ran the independent audit's false-success sequence:

| Required behavior | Result |
|---|---|
| Rendered revision remains N after a falsy reload | PASS |
| Retained revision remains N | PASS |
| Capability already reporting N+1 is not accepted as convergence | PASS |
| Duplicate N+1 after recovery causes another reload | PASS |
| Successful retry applies state and advances retained revision to N+1 | PASS |
| Thrown reload also leaves retained revision unchanged | PASS |
| Equal/lower signals are ignored only after genuine convergence | PASS |
| Concurrent signals remain coalesced | PASS |
| Verse switch/unmount unsubscribes and ignores later signals | PASS |

The existing controller contract also passed 12/12 and owner mutation passed 9/9. Focused ESLint on
all four changed frontend files produced 0 errors; the two warnings are pre-existing hook-dependency
warnings in unrelated regions of `verseNav.jsx`.

## 7. Subscription warm-up and reconnect result

**TEST: PASS.** A mutation from N to N+1 injected before the first `SUBSCRIBED`, with no broadcast
delivery assumed, was reconciled by `initial_subscribe`. A later repeat `SUBSCRIBED` reconciled a new
server revision independently of a broadcast. Both cases converged rendered and retained state without
a manual reload. Broadcast payloads remained content-free stale signals throughout.

## 8. F-02 service/model regression result

**TEST/EPHEMERAL-PG: PASS.**

- Gate L offline service contract: 27/27.
- Gate L raw PostgreSQL wrapper proof: 13/13.
- Gate L real service/model PostgreSQL regression: 10/10.
- Production-model query contract: 6/6.
- Canonical provider contract: 29/29.
- Backend syntax check: PASS.

The real fallback service completed `plan → apply(confirm) → verify(legacy) →
returnToCanonical(confirm) → verify(canonical)`. The proof used real PostgreSQL revision counts,
audit-event reads, stored projections, wrapper transitions, builder freeze lift/re-arm, and history
preservation. It demonstrated exactly one writable lane at every step.

`readLatestVerseEvent()` selects `occurred_at`, orders by event `id` descending, and limits to one.
The production-model contract explicitly rejects `created_at`; reverting the query would fail that
contract, while the PostgreSQL-backed path is column-sensitive because `created_at` does not exist.
`makeConfigCoreModel(client = supabase)` retains the prior 16 named model exports and the default
service-role-bound `configCoreModel`; provider and Gate L regressions confirm default behavior.

The earlier fixes remain surgical: `715d2956` replaces an integer-only projection hash comparison
with the float-tolerant semantic diff, and `e673f87d` changes only the audit timestamp column from
`created_at` to `occurred_at`. No unrelated runtime behavior was introduced.

## 9. Historical session disposition

**PASS — conclusively inert without handling the cookie value.**

- Category: historical Express session cookie.
- Added by commit `8d75d5e6` on 2026-03-23; removed by `f72c5768` on 2026-03-26.
- It is absent from current HEAD and working material.
- Historical source at `8d75d5e6` already configured the session cookie `maxAge` as 24 hours and
  `connect-pg-simple` expired-session pruning every 15 minutes. Current source retains both settings.
- Therefore the owning session expired around 2026-03-24 and its database row was eligible for
  automatic pruning within 15 minutes. More than 100 days later, the signed cookie cannot identify a
  live server-side session and is inert; exact SID extraction or replay would add no evidence.
- Sessions affected now: 0 live. Exact revocation is moot.
- The correction record states global `SESSION_SECRET` rotation was not performed because it was
  unnecessary and unauthorized; this read-only confirmation performed no rotation.
- The no-history-rewrite disposition is recorded in the correction report: retain as revoked/expired
  historical evidence, with any future rewrite remaining an owner policy decision.

## 10. Secret-guard result

**PASS.** `checkCookieSessionEvidence.mjs --self-test` proved value-shaped cookie/session/JWT/bearer
detection while ignoring category-name prose. The final evidence scan examined 18 files and found zero
credential values; it reports only path/category, never values.

No prohibited repository password file, cookie jar, or login helper exists (`rora_pw.txt`,
`rora_cookies.txt`, and `scratchpad/rora_login.sh` are absent). Filename review found only legitimate
documentation, middleware/contracts, a UI password component, the evidence guard, and a recipe asset.

## 11. Backend health and flag matrix

**LIVE: PASS.** Final snapshot after the first post-deployment drift tick:

| Check | Observed |
|---|---|
| `/health.status` | `ok` |
| Exact deployed SHA | `ce2769993d0e894dc91c95d76ef01ddcb522e583` |
| Supabase / session store / Redis | healthy / healthy / healthy |
| Maintenance | OFF |
| Config Core routes | ON |
| ID-first | ON |
| Authority-aware writers | ON |
| Canonical provider | ON |
| Realtime invalidation | ON |
| Event poller | ON |
| Drift job | ON |
| Canonical builder freeze | ON |
| Legacy runtime lane | ON |
| Poller | `ok`, 31/31 successful, halted=false, processed=0 |
| Drift | `ok`, 1/1 successful, scanned=16, alerts=0, halted=false |

The health document exposes only status, dependency health, deployment version, booleans, aggregate
worker counts, and timestamps. It contains no user/Verse identifiers, channel capability, content,
secret, token, cookie, or private configuration.

## 12. Frontend bundle proof

**LIVE/HOSTED: PASS.** Vercel deployment `CLPC3T26C16L6qUZLr4D2ivJs7pa` is a successful status on
source commit `ce276999`. `https://rorasocial.com/` serves `assets/index-mYnpKzzN.js`.

The live 2,351,509-byte bundle contains:

- `config-core/mutations`;
- `config-core/invalidation-capability`;
- `config.invalidated`;
- `reload_not_applied`;
- `initial_subscribe`.

Both Variant Layer Vite gates are baked ON: the mutation adapter and invalidation host each compile
their gate as `"1".trim() === "1"`. No authenticated mutation was performed.

## 13. Production invariant matrix

**PROD-READ: PASS.** The aggregate audit reported `transaction_read_only=on` and rolled back.

| Invariant | Observed |
|---|---:|
| Total / active / archived Verses | 30 / 29 / 1 |
| Total Config Core rows | 17 |
| Active canonical rows | 16 |
| Accepted legacy Config Core rows | 1 (Verse 208) |
| Canonical runtime-valid / wrappers | 16 / 0 |
| Numeric ID + non-preview + manifest/routes validation | 16/16 through persisted-payload classifier |
| Compiled revision matches config revision | 16/16 |
| Config hash matches recomputation | 16/16 |
| Effective hash matches recomputation | 16/16 |
| Current A=B / A=C / B=C | 16/16 / 16/16 / 16/16 |
| Frozen legacy baseline matches | 16/16 |
| Original canonical revision/event rows | 32 / 32, unchanged since Gate P |
| All canonical config/recipe-instance updates since Gate P | 0 / 0 |
| Total revision rows / events | 41 / 46 |
| Event maximum / poller cursor | 46 / 46 |
| Current canonical drift | 16 scanned / 0 alerts |

Recipe coverage remains 5 Channel Hub, 4 Open Hours, 3 Reader, and one each Hearth, Showcase Wall,
Collection Atlas, and Discovery Loop.

Current A=B=C is strictly present-state coherence. The original pre-cutover A remains unrecoverable;
D-027 compensation, not recovered historical neutrality, is the accepted closure basis.

## 14. Protected-lane isolation

**PROD-READ: PASS.** The nine original PINNED_LEGACY Verses have 0 config rows, 0 revisions, and 0
events. The four predefined Verses likewise have 0/0/0 and remain outside Config Core.

Verse 208 is exactly the accepted exception: archived, legacy authority, non-enterable, not discovery
eligible, and outside canonical drift. Its single legacy Config Core row, 9 revisions, 14 events, one
active plus one archived recipe instance, and owner-list visibility remain preserved as accepted P2
archival semantics. It was not mutated.

No dual-writable Verse exists. Production carries the enabled VL018 canonical builder freeze, and both
Gate L PostgreSQL proofs show the freeze lifts only after canonical→legacy and re-arms on return.

## 15. SQL security matrix

**PROD-READ/EPHEMERAL-PG: PASS.** Production has exactly one of each approved service-role wrapper:

1. `apply_verse_config_mutation` — 20 arguments;
2. `apply_verse_config_rollback` — 15;
3. `apply_verse_config_init` — 13;
4. `apply_verse_config_recipe_migration` — 17;
5. `advance_event_consumer_cursor` — 3;
6. `apply_verse_authority_fallback` — 8;
7. `apply_verse_return_to_canonical` — 7.

All seven are SECURITY DEFINER, search-path pinned, executable by `service_role`, and not executable by
PUBLIC/anon/authenticated. Obsolete overloads are absent. The 18-argument private core plus all hash,
canonicalization, escaping, rate, append-only, and builder-freeze helpers are sealed from every API
role. RLS is enabled on all four Config Core tables; `service_role` has no direct INSERT/UPDATE/DELETE.

Production triggers are enabled: `verse_config_revisions_append_only`, `verse_events_append_only`, and
`verses_builder_config_freeze`. The disposable Gate M matrix passed 19/19, including actual rejection
of private-helper calls, direct DML, revision/event UPDATE/DELETE, and canonical builder writes.

## 16. Documentation assessment

- The closure report is non-empty and preserves the incident/correction history.
- It correctly records 17 Config Core rows: 16 canonical plus Verse 208's accepted legacy row.
- It records Verse 208's preserved history, one active/one archived recipe instance, owner-list
  visibility, and accepted P2 archival semantics.
- It describes current A=B=C as present coherence, historical A as unrecoverable, and D-027 as the
  compensation basis. No report claims recovered historical neutrality after the correction banner.
- F-01 and F-02 discoveries, corrections, and new regressions are recorded.
- The older closure/correction reports accurately preserve their pre-push observation: `1812c82a`,
  local-only corrections, and a YELLOW release gate. Those identity statements are now temporally
  stale, not implementation defects. This post-deployment report is the final reconciliation and
  records the current hosted/Railway/Vercel identities at `ce276999`.
- The sole pre-existing working-tree difference is the user's documentation edit to
  `docs/parking2.md`; it was preserved.

## 17. Exact tests and counts

| Command/suite | Result |
|---|---:|
| Frontend invalidation controller | 12 passed |
| F-01 real reload-adapter integration | 9 passed |
| Owner mutation controller | 9 passed |
| Focused frontend ESLint (4 files) | 0 errors, 2 pre-existing warnings |
| Gate L offline fallback service | 27 passed |
| Config Core model query contract | 6 passed |
| Canonical provider | 29 passed |
| Gate L raw PostgreSQL wrapper proof | 13 passed |
| Gate L real service/model PostgreSQL proof | 10 passed |
| Gate M security matrix PostgreSQL proof | 19 passed |
| Phase 3 operations contract | 16 passed |
| Worker/health contract | 8 passed |
| Backend `npm run check:syntax` | PASS |
| Cookie/session guard self-test + 18-file scan | PASS / CLEAN |

Focused assertion total: **158 passed, 0 failed** (30 frontend + 128 backend). The first attempts to
start embedded PostgreSQL and let the guard spawn Git were denied by the sandbox; both exact commands
were rerun with the required permission and passed. These were environment denials, not test failures.
No required test was skipped. A local frontend build was intentionally not run because it would write
generated artifacts during a report-only confirmation; the actual deployed bundle was inspected
directly instead.

## 18. P0/P1/P2 ledger

- **P0:** none.
- **P1:** none. F-01 fixed/tested/deployed; F-02 service/model gap closed; F-03 expired/pruned and
  guard-clean; F-07 hosted/deployment reconciliation closed.
- **P2 fixed:** zero-byte closure evidence, 17-row truth, Verse 208 wording, and D-025/D-027 wording.
- **P2 accepted/deferred:** Verse 208 archive-lifecycle/owner-list semantics; historical pre-cutover A
  evidence loss under D-027; future Git-history rewrite policy for the inert cookie.
- **Audit mismatch resolved here:** earlier release reports are time-stamped pre-push records and do
  not contain `ce276999`; this report is the authorized final post-deployment identity record.

## 19. Phase 4 dependency assessment

**PASS.** Hosted `main` contains every Phase 3 implementation and evidence commit. Railway and Vercel
run that corrected source. F-01/F-02/F-03/F-07 are closed, production invariants are healthy, and no
P0/P1 remains. Phase 4 can safely be briefed from authoritative remote `main` without repairing or
reconstructing Phase 3. This report does not begin Phase 4; the binding gate remains captain-owned.

## 20. Recommended verdict

**GREEN.** Every condition in `docs/parking2.md` for a GREEN recommendation is supported by fresh
repository, hosted, deployed, test, and read-only production evidence. The remaining P2 items are
explicitly accepted historical/archival follow-ups and do not represent an active authority,
security, production, or correctness failure.

## 21. Exact report path

`docs/reports/self-verse-variant-layer/phase-03-final-post-deployment-confirmation.md`

---

**PHASE 3 FINAL POST-DEPLOYMENT CONFIRMATION — RECOMMENDED: GREEN**
