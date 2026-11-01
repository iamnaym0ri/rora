# PLATFORM-SWEEP r2 — server delta review, 2c34e54a

**Verdict: changes-required / server-review** on exact server-source
`2c34e54a2c3511da4a0690ec5eaeb777b033e103` (#1263). The two outstanding
corrections from #1258 are accepted on source: **903 D** registration ordering
and **717 U** upload cleanup/recovery. Two corrections are needed in the newly
included work: **PS-AGE-LEGAL-901** sign-in fallback (P1) and
**PS-ADMIN-API-054** audit outcomes (existing P2, owner-decided fix).
No new duplicate register IDs or severity changes.

Task `imac-review-server`, execution `imac-mvu94wxt-w65z6`; causation
`4784475e-f5d9-4e70-9b7e-478627bfa88c`. Delta from exact
`35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5` / #1258, including unreviewed
server-work §19–§23 (`c68a7c29` through `3c49ebf5`) and release-1 receipt
`d87aef96`. The candidate was fetched from origin and extracted under the
managed worktree; all **2,527 extracted tracked files remain byte-identical**.
No backend, shared-client or native product edit.

Criteria: owner-approved Part 4, pinned **29 October 2026**, especially
16-11 and the decided 054 fix; ASVS **5.0.0 L2 V16.3/V16.4** for audit integrity;
MASVS **v2.1.0** for the installed-client integration. This checks the decided
behavior, not a new legal determination about which states belong on the list.

## 1. Corrections required in the added work

### S. PS-AGE-LEGAL-901 — no state header bypasses the sign-in gate

**C/source:** `backend-logic/roraArch/services/regionGateService.js:33–40`
returns before reading age when `cf-region-code` is absent. It never examines
the sign-in request's self-declared state. Password login calls it at
`identityService.js:350`; OAuth and the second-factor completion use the same
helper. The new signup-gates contract explicitly describes this omission.
An honest description does not satisfy the owner's 16-11 fallback requirement.

**I/fixture:** `evidence/server-review-2c34e54a/reviewerStateFallback.test.mjs`
uses the real password and OAuth handlers, with synthetic existing account 321,
mock age band 16–17 and a trusted `CF-IPCountry: US`, but no state header.
Three defect assertions pass:

- Password login establishes `session.user` with no declared state.
- Password login also establishes it when `body.region` is `TN`.
- Existing-account OAuth does the same with the declared `TN` fallback.

None of these paths even reads the supplied age-status fixture. The tests do
not forge production headers or use a real minor. The second-factor path shares
the helper; its behavior was source-traced, not independently exercised here.

**Expected:** a US sign-in with an unresolved state must determine whether the
account needs the state gate; for a known 16–17 account, obtain the documented
self-declared fallback before establishing an unrestricted session. A declared
gated state must refuse/restrict, an unresolved state must remain pending, and
adults must retain the intended behavior. Cover password, OAuth and second-factor
completion, including the fallback challenge's authority and recovery. Coordinate
the corrected contract with Android. A provider transform being configured at
release is necessary but does not implement fallback for a missing signal.

### A. PS-ADMIN-API-054 — required audit writes currently claim completion early

**C/source:** `privilegeManagementService.js:91` writes `ACCOUNT_CREATED` before
creation and sets `targetId:null`. At line 135 it writes `ACCOUNT_SUSPENDED`
before the model update. `emergencyService.js:59` similarly records
`PLATFORM_KILL_SWITCH_ACTIVATED`, including `newState`, before updating the
emergency state. The other changed actions use the same pattern. There is no
intent/outcome marker, operation correlation or completion/failure follow-up.
`privilegeAuditService.js` persists those fields as supplied; ordinary audit
views expose action and target metadata, so a prose claim that this is intent
cannot distinguish the records.

**I/fixture:** `reviewerAuditOutcomes.test.mjs` drives all 12 real service actions
with an audit recorder and a failing first mutation. Every operation throws,
but its single recorded event still uses the completed-action name, with no
outcome or operation ID. A thirteenth check proves that successful creation
has only the pre-create event with null target ID; no event links the returned
new account ID. These are model-boundary fixtures, not live portal mutations.

**Expected:** retain the new fail-closed audit prerequisite while recording
truthful outcomes. Use an explicitly distinguishable durable attempt with a
correlated result/reconciliation, or an atomic state-change/audit operation.
A failed or partially completed mutation must not appear completed. Successful
creation must remain findable by the created account's ID. Test mutation failure
after the audit succeeds, partial credential/session operations, and failure of
the result-recording path. Do not restore best-effort auditing.

This remains the existing P2 owner-decided fix. It is a correction to this
implementation, not a newly escalated P1 or a separate owner decision.

## 2. Accepted corrections and additions

### D. PS-AGE-API-903 — registration ordering is corrected on source

`pushInstallationModel.js` now advances the generation above the value read and
puts `last_seen_at < generation` in the database update for renewals, token
replacement and attach/transfer. An older write cannot restore its generation.
The service treats a superseded same-account/revision/session renewal as 200
without a generation, so that request cannot write a zone. Account, session,
revision and disabled-state protections remain.

The prior independent renewal fixture now passes as an **acceptance** test:
older renewal returns null, the newer Los Angeles zone remains, and the real
dispatcher suppresses the synthetic minor's push during its quiet hours.
An additional independent disposable-PostgreSQL proof exercises the real model
with **two service_role connections**, both with the newer zone recorded and
with its recording omitted to model a failure. Both reject the older update
and old zone; the generation remains current. Candidate push suites pass
**143/143**, including the added ordering cases and real service behavior.

This closes D on source. It does not close the unverified school-hour policy,
native integration, other minor-mode consumers, or live 903 behavior.

### U. PS-FUNC-IOS-717 — cleanup/recovery states are corrected on source

`verseResourceService.js:1395` now reserves `absent` for no Resource and no stage.
Expired/cleanup stages report `expired/pending`, cleaned stages report
`expired/complete`, and unknown states fail 503. A discarded Resource includes
`media.resourceId`, allowing the owner to retry removal after losing the upload
receipt. The actual upload maps an expired key to 410. Ownership checks carry.

Both prior independent upload fixtures now pass as **acceptance** checks.
Candidate tests additionally cover eventual cleanup, purge, unknown states,
lost-receipt DELETE retry and another account's refusal. The server half of U
is accepted. The old `ca58256e` server absence remains established by the prior
server read-only receipt; the iPhone local draft still needs Android's authorized
discard/recovery flow. **717 stays open** until the client and physical outcome
are proved.

Non-blocking documentation detail: the discarded-state contract example includes
`media.renditionKey`, while the corrected service returns only `media.resourceId`
for that state. Consumers need only the latter for DELETE; align the example.

### Remaining added scope

| IDs / addition | Review result and practical limit |
|---|---|
| L1 Shield credential padding | Source and mock test accepted; trimmed credentials remain backend-only, whitespace-only configuration stays disabled. No matcher/provider call made here. Release-1 evidence carries separately. |
| 047 G-0 origin lock | Middleware ordering, constant-time check, header removal and exact health/internal exemptions accepted with fixture proof. Inert without the owner-set secret. Release still requires the Cloudflare rule, variable, protected media origin and direct-origin refusal proof. No live closure. |
| 905 country gate | Central signup checks, 12-country data, no-state persistence and existing-account distinction accepted. Approved/disallowed/missing headers and real handler fixtures pass. Trusted Cloudflare country headers and G-0 are deployment prerequisites. |
| 901 implemented subset | Signup's lower-age rule/fallback and sign-in with a present gated-state header accepted. Missing-header sign-in remains S above. Coordinator owns sourced state-list updates. |
| PS-COMPAT-API-057 / Android409 | Version gate and cache-aware probe accepted with real Express/header-parser fixtures. Policy currently has null floors and URLs; final release must pin both platforms and store destinations. Version remains compatibility information, never authority. Some author prose calls 057 OPS; canonical register ID is COMPAT. |
| 015 / 022 / 023 / 032 | Conditional dev origins, test-code file removal by name, legacy-session reads default off and upload limiter order accepted. Existing environment opt-ins and release behavior remain operator/live verification items. Test-code contents were not opened. |
| 045 embed worker | Fail-closed missing-token behavior, constant-time comparison and guarded diagnostics accepted. Eight auth cases pass; source AST checks all nine routes, with only health public. This is extracted-function/source proof, not a running FastAPI deployment. Worker must ship separately in the release proposal. |
| 054 accepted subset | All 12 actions now refuse mutation when required audit persistence fails; weak-password validation still precedes reset work. Outcome integrity requires A above. |
| Prior 031 A/C/B and 902 | Accepted evidence from prior verdicts carries; no unchanged historical suites rerun. No global age/sign-in closure inferred. |

## 3. Migration 10 and release evidence

The full delta includes **new migration 10**, although the final D/U correction
itself changes no migration. It revokes 852 direct table privileges across 84
tables and anon EXECUTE on five membership helpers, preserving policy-backed
writes and the backend runtime role. The sensitivity, explicit revoke list,
data-preserving rollback, catalog prerequisite and live verification steps are
documented in server `phase3-round2.md` §22.

The exact candidate proof passes **10/10** independently on disposable
**PostgreSQL 18.4**: reconstructed plan counts; revoked and retained ACLs;
anonymous denial; runtime-role read/write; idempotence; exact rollback; policy
and missing-table drift refusal. Policy predicates are fixture false values;
the guard examines their role/command/permissive metadata. This is not a proof
of all live RLS expressions or inherited grants. The release requires the
documented fresh exact-plan comparison and live catalog/runtime receipt.

- Migration SHA-256: `a267c25dbcc5670b6948d2a11192c9a3bd563e70a6ffcf9acb23561c13af6286`.
- Rollback SHA-256: `3f0c812c9ade531597c0d92b3e659ebc46be30ebdc6198eb6409c6c97cc2ad68`.
- No new table in migration 10; D-066 new-table requirement does not apply.
  Runtime access was still exercised. Prior migrations 07/08/09 and their
  owner-granted release-order requirements carry.
- No migration written or applied to production by this reviewer. The source
  migration remains explicitly pending the owner-granted release, as Part 4
  requires; it is not represented as live schema.

Release-1 receipt `d87aef96` consistently binds reconciliation to R662e3cf2,
both phone receipts #1243/#1247, removed test objects and no evidence-store case.
Server verdict #1254 is carried as release evidence; the successful upload and
cleanup must not be repeated. It does not certify a live match/block path.

All **349 legal source bindings** match the exact combined basis of this server
and Android `32f7c44b64dbbe3ae4a74b53d8b2b559ac2ed604`.
`activationAllowed=false`. This is a binding comparison, not a combined build.

## 4. Verification, boundaries and next step

Evidence: `evidence/server-review-2c34e54a/verification.json` and README.

| Evidence class | Result |
|---|---|
| I, candidate fixtures | 96/96 Vitest across eight changed/touched suites; 143/143 Node push checks |
| I, independent correction acceptance | Prior renewal 1/1; prior upload recovery 2/2 |
| D, independent SQL ordering | 2/2; real model, two service_role connections and SQL subset adapter |
| D, candidate grant proof independently run | 10/10; exact migration and rollback on PostgreSQL 18.4 |
| I, independent defect assertions | 901: 3/3; 054: 13/13. Passing defect assertions mean the bug was reproduced. |
| C/I, worker | Eight extracted auth cases; nine routes source-checked |
| C, integrity | 2,527 extracted tracked files unchanged; 349 bindings match; all three local Vercel guards false |

Cached dependencies were reused: Node 22.23.3, Vitest 4.1.11. The local
PostgreSQL adapter replaces only startup and uses loopback; the separate push
proof uses pgRestSubset, **not PostgREST**. Author PostgreSQL17/PostgREST results
are supporting author evidence, not claimed as local runs. Disposable clusters
were stopped and removed. No production environment file was loaded. Fixture
logger output uses synthetic inputs; routine lines are omitted from the saved
push TAP summary. No new secret-bearing logging path was found in this delta.

P2/physical: none this turn. O/owner acceptance: none. No phone, social action,
build, install, archive, store, production connection, deploy or environment
change. Ledger unchanged; five inherited untracked entries preserved. MAIN UI
TOUCHED: none. Skills used: none (source, fixture and disposable review).

**Next:** server corrects S/901 and A/054 together, retains accepted D/U and
prior subsets, and publishes one exact server-source. Android consumes the
corrected sign-in fallback contract when ready; upload-status v2 and
superseded-registration semantics can proceed from the accepted subsets.
No owner action is needed for these two corrections. A whole-source pass,
production verification and final-release/native parity remain outstanding.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-2c34e54a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-2c34e54a/
