# PLATFORM-SWEEP r2 — server delta review, 7d5d944b

**Verdict: changes-required / server-review** on exact source
`7d5d944b3b9b56ff5f13778de2a03ded25214138` (#1217). Three corrections remain:
concurrent Play revocation loss, sign-up recovery without durable age protection,
and a stale time-zone write winning after a newer registration. The prior
per-installation correlation request B is addressed. Other accepted subsets carry.

Task `imac-review-server`, execution `imac-mvu0qp83-euk47`; input message
`ffaccd9f-9fb2-4806-9454-3b039c620ade`. Delta from
`65d3093d641aa268ab91f2d24ea5395cd7b51c93` / review #1209, including previously
unreviewed `d188eea6`, `b2ef22de`, `0b43d911` (server report §13–§16).
Fetched the exact source from origin and extracted a review snapshot under the
managed worktree. No branch switch or product edit.

## 1. Corrections required

All three are **P1, open**, under existing canonical server register IDs;
no duplicate iMac finding. Criterion: owner-approved Part 4 §4 (16-1/2/3,
16-8), 29 Oct 2026; MASVS v2.1.0 and ASVS 5.0.0 L2. This review checks code
against that pinned requirement, not the changing legal state list.

### A. PS-AGE-API-031 — the importer bypasses the retained record's revision

**C:** `backend-logic/roraArch/services/accountAgeSignalService.js:181` changes
`consent_status` to `revoked` without changing `revision`. A routine report
that already read the old record can still pass the revision predicate at
line 72 and replace the revocation with its earlier consent value. The reset
function correctly advances the revision; the importer must participate too.

**D:** `reviewerAgeRaces.pgproof.mjs`, two reproductions against the real
service and SQL through `pgRestSubset`, two connections, disposable PostgreSQL
18.4, `service_role`:

1. Establish an Android installation association. Pause an ordinary report
   after its read. Apply the Play revocation successfully. Resume the report:
   the stored `revoked` becomes NULL. The independent account hold remains
   protective in this success case, but the claimed sticky record is false.
2. Repeat with the import's hold RPC returning a synthetic failure. The importer
   correctly returns `revocation_hold_incomplete`; the concurrent ordinary report
   then erases the durable revocation, and returns `restricted=false`,
   `consentRevoked=false`. The account has no hold. A future operator retry is
   now the only remaining recovery; the stored restriction has been lost.

Both checks assert the defect and pass. Only the second hold RPC failure is
injected; record reads, merges, revision predicates and revocation updates run
against real SQL. No provider or real account is involved.

**Required:** make every protective-state writer, including the revocation
importer, participate in the same atomic merge/revision discipline. Preserve
revocation across these interleavings, including a failed hold and subsequent
recovery. Add this importer-versus-report sequence to the disposable proof.
This is the remaining part of #1209 A, exposed by the newly reviewed importer.

### C. PS-AGE-API-031 — ordinary legal recovery removes the double-failure gate

**C:** `authOnboardingService.js:619` retries signal storage and then tries a
hold. If both fail, lines 642–649 remove the session and leave legal acceptance
unrecorded. Neither durable age protection nor a pending age-recovery marker
is attached to the account. `requireAuth.js:80` allows legal acceptance;
`legalConsentService.js:166` records it without resolving that lost signal.
After acceptance, the adult declared birthday permits ordinary requests.

**I:** `reviewerSignupRecovery.test.mjs`, both real completion handlers:
adult birthday + known 16–17 store signal; three failed signal writes + failed
hold → 503, account retained, no session, no legal acceptance. A later signed-in
session is supplied as a fixture. The real `requireAuth` initially returns
`legal_acceptance_required`; it permits the real `acceptLegalDocuments`
handler, which records acceptance through the fixture DB boundary. A subsequent
ordinary request passes `requireAuth` without any new signal or hold.
The sign-in itself and account/DB boundaries are fixtures, not a full HTTP or
production proof. The legal handler, subsequent authorization and both sign-up
completion handlers are real candidate code.

This agrees with the author's disclosed §16.8 limit. Disclosure is accurate,
but this does not finish #1209 C: a legal gate is not durable age protection.
No owner accepted this failure mode.

**Required:** establish durable pending protection atomically with account
creation, or otherwise retain it through every recovery path until the known
protective signal is recorded. Preserve the account and idempotent recovery.
Legal acceptance, sign-in and launch retries must not independently remove
that protection. Cover both password and social completion through recovery.

### D. PS-AGE-API-903 — completion time is not registration identity

**C:** `pushRegistrationService.js:925` writes the zone separately after the
registration. `pushInstallationModel.js:661` stamps the time that zone write
runs and filters only by installation/account. It does not bind the zone to
the registration that supplied it. `currentInstallationTimeZone` (line 675)
therefore treats a delayed older write as current whenever its completion
stamp is later than the newer registration's `last_seen_at`.

**I:** `reviewerPushRace.mjs` drives that interleaving at the model boundary:
registration A supplies Tokyo; newer B refreshes the installation and supplies
Los Angeles, but its zone write fails; A's delayed write then completes. The
real zone writer stores Tokyo with a stamp later than B's refresh, and the
real dispatcher accepts a minor's push at the fixed instant when Los Angeles
is 05:00 and Tokyo is 21:00. The provider is a recorder; no notification leaves
the fixture. Registration ordering is simulated at the model boundary, not
claimed as a full concurrent HTTP registration proof.

**Required:** bind zone validity to the exact registration generation, or
write it atomically with that registration. A delayed old write must not
validate or overwrite the newer registration's zone. Keep unknown/stale
suppression and `timeZoneRecorded` truthful. Add registration-to-dispatch
interleaving coverage alongside the existing sequential failure proof.

## 2. Accepted work and carried states

| Subset | Source / fixture / disposable result | Overall register state |
|---|---|---|
| 031 A, sequential reports | No-evidence reports retain known age; ordinary later reports retain revoked consent; stale adult reports cannot weaken known minor status; report-versus-report revision races pass. | Open P1 for correction A and remaining 031 work. |
| 031 B | Separate installation associations survive transient reports and another device. Shared-installation correlation, bounded retirement, cascade/purge classification and service-role-only access pass. | #1209 B addressed; 031 overall open. |
| 031 C, successful fallback | Failed signal storage followed by a successful hold stays protected; exact recovery route; no-evidence refresh retains hold; only the specific unrecorded reason can release. | Partial; correction C remains. |
| 031 §13/§14 | Root-only Play importer, step-up, exact execution-intent digest, required audit-before-change, no IDs in returned/audited payloads, malformed-body refusal and retry counts pass. Restriction holds and push suppression pass. | Partial; importer race A and Apple integration remain. No rendered portal proof. |
| 903 sequential refresh | Missing/malformed zones become unknown. A failed later refresh invalidates an earlier recorded zone. Restricted/held accounts receive no push. | Partial; correction D and client/policy integration remain. |
| 012 §15 | Failed TAKE IT DOWN alerts are retried through the essential scheduler; fixed deadline/reference only; accepted deliveries marked; no public worker counts. | Open P0: copy removal by hash and release proof remain. |
| 011 / R-015, 010, 002 | Accepted #1209 subsets unchanged; carry without historical reruns. | 011 open P0 (lists/hold decision); 010/002 fixed-unverified for their implementation. |

The two Command Panel freeze helper declarations match the documented Android
402 integration request. No shared client or combined freeze/parity pass is
claimed here. Prior 008/012 and unchanged 05/06/08 migration proofs carry.
L1 pass #1181 on `656d99b1` and Release 1 proposal R`662e3cf2` remain separate.
This verdict neither authorizes nor claims release, deployment, acceptance,
legal activation or store readiness.

## 3. Verification and limits

| Independent check | Result |
|---|---|
| Candidate Vitest: ageSignalService, signupBirthday, legalAuthBoundary, minorSignalsContracts, storeRevocationsRoute, takedownRequests | 115/115 |
| Candidate Node: pushDispatch, pushNotificationsV2 | 72/72 |
| Exact candidate migration 07 proof | 11/11 on disposable PostgreSQL 18.4 |
| Exact candidate migration 09 proof | 10/10 on disposable PostgreSQL 18.4 |
| Exact candidate ageSignalSequences proof | 9/9, real service via SQL adapter, two connections |
| Independent reviewer reproductions | 5/5 reproduce defects: 2 disposable revocation races, 2 sign-up recovery fixtures, 1 push race fixture |
| Integrity | 6 changed legal bindings match exact source bytes; other manifest fields unchanged; activationAllowed=false; all 3 Vercel guards remain false in candidate and own HEAD |

The server supplied PostgreSQL 17 receipts and a real PostgREST push proof.
The independent local run used 18.4 with an adapter replacing disposable-server
startup only. `pgRestSubset` is explicitly not PostgREST. Migration grants,
RLS, constraints, runtime-role reads/writes, reset/release authority, cascade,
idempotence/drift guards and refusing/data-preserving rollbacks pass the
candidate proofs. Migrations 07/09 remain sensitive and unapplied in production;
the owner-granted release must do prerequisite reads, catalog checks and live
D-066 reads. All four local clusters were stopped and removed.

No broad suite rerun; the seven inherited Vitest failures remain carried.
Cached local test dependencies were reused; no package install or build.
An initial Node run lacked `shared/auth` in the extracted snapshot and stopped
at import. The complete exact shared tree was then extracted; the final focused
runs above passed. This was a review-harness setup issue, not a candidate defect.

No P2 physical proof this turn, no phone access, production read/write, external
provider action, environment change, build, install or social action. No real
minor account, sexual imagery or actual notification. No secret values used
or emitted. Own findings register and social ledger unchanged; five inherited
untracked entries preserved. Skills used: none. **MAIN UI TOUCHED: none.**

## 4. Next handoff

Server: correct A/C/D together, with the sequence/failure proofs above and any
amended migration proof, then publish one exact server-source. Carry B and all
accepted subsets. No new owner action is needed for these corrections.
Separately open: Apple provider/revocation facts (O-15), native/client integration,
minor-mode consumers, school-window confirmation, 011 list/hold decision, 012
copy removal, and owner-granted releases. Those remain disclosed work, not new
review requests. PS-3.01, PS-3.08, PS-3.13 and PS-3.14 stay in_progress.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the
commit publishing this report. Evidence README contains reproduction commands.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-7d5d944b.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-7d5d944b/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
