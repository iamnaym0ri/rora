# PLATFORM-SWEEP r2 — server delta review, 65d3093d

**Verdict: changes-required / server-review** on exact source
`65d3093d641aa268ab91f2d24ea5395cd7b51c93` (#1201). Four review requests
remain in the new 031/903 implementation. The previous 011, 010 and 002
corrections pass their bounded source/fixture review. The pinned Play mapping
and wire fields are accepted, but the new persistence does not preserve the
protections or revocation correlation over repeated reports.

Task `imac-review-server`, execution `imac-mvtyx8bg-7oxba`; input message
`5eeb9d63-a39e-4a2d-b6a0-d16da7fdd79a`. Delta:
`bd51af75259bda440e1f469b8e3637b13f1587bf` (#1194) → `65d3093d`.
This includes server-work `24dd6cee` / `15057990` and report §10–§12.
Fetched from origin, then archived the exact source into the managed worktree.
All three supplied artifact hashes match. No checkout switch or product edit.

## 1. Review requests

These are corrections under existing canonical register IDs, not duplicate
iMac register entries. All four are proposed **P1, open**. Criterion pin:
owner-approved Part 4 §4, 29 Oct 2026 (16-1/2/3 and 16-8), with the batch's
MASVS v2.1.0 / ASVS 5.0.0 L2 security baseline. The provider mapping is pinned
to Play Age Signals 0.0.4; this review does not decide a changing state law.

### A. PS-AGE-API-031 — new reports can erase established protections

**C:** `backend-logic/roraArch/services/accountAgeSignalService.js:39` replaces
every field in the single `(user_id, platform)` row, then computes effective
age from only the replacement. There is no ordering check or separately
retained protective state. `mainController.js:1483` and the published contract
say a client report can only restrict, never lift a restriction.

**I:** `reviewerAgePersistence.test.mjs` reproduces five transitions through
the real service, with an in-memory database boundary and synthetic IDs:

- Adult declared birthday + shared 16–17 starts in minor mode. Each later
  `declined`, `unavailable`, or `error` report clears the bounds and answers
  `band=adult`, `minorMode=false`, `restricted=false`.
- A signal with revoked consent restricts the account. A subsequent ordinary
  minor signal omitting consent clears both `consentRevoked` and `restricted`.
- An older adult signal overwrites a newer minor signal and removes minor mode.

The new push dispatcher consumes this effective status, so this is already
an implementation consequence, not only an unfinished future consumer.

**Required:** retain established protective state when a refresh supplies no
age/consent evidence; keep revocation sticky until an authorized resolution;
handle stale and concurrent reports without weakening it. Define and test
the permitted transition to adulthood separately. Add sequence tests, not
only independent single-signal cases. Preserve the privacy purpose limits.

### B. PS-AGE-API-031 — latest-per-platform storage loses revocation lookup

**C:** `accountAgeSignalService.js:50` assigns
`provider_install_id = signal.installId ?? null`. Its lookup at line 64 can
only find the one current Android row. Migration 07 makes that limitation
durable with its account/platform primary key.

**I:** two service reproductions first establish successful correlation and
then demonstrate its loss:

- An ordinary Play error with no installId clears the known installation's
  correlation; a revocation lookup for it returns no account.
- Device B reports for the same account; a later revocation for still-active
  device A returns no account. No retirement or account deletion occurred.

Google describes the identifier as per user **and device**, permits it solely
for revocation, and may return the same identifier after reapproval.
[Official revocation documentation](https://developer.android.com/google/play/age-signals/revoked-app-approval),
read 29 Oct 2026, page updated 4 Sep 2026. The latest-only lifetime in the
candidate contract cannot meet that purpose for these sequences.

**Required:** preserve the necessary active installation/account associations
across transient reports and multiple devices, with explicit retirement,
revocation and deletion rules. Update migration 07, purge classification and
contract together as needed, and prove the amended schema on disposable
Postgres. Do not expose or repurpose the identifiers.

### C. PS-AGE-API-031 — sign-up loses a known minor signal on storage failure

**C:** `authOnboardingService.js:606` swallows `recordAgeSignal` failure;
password and social completion call it at lines 752 and 1249 after creating
the account. Both then return an authenticated success. A promised client
resend at some later launch is not a durable server restriction.

**I:** `reviewerSignupFailure.test.mjs` exercises both actual completion
handlers. An adult birthday and shared 16–17 signal, with signal storage
failing, produce HTTP 201 and a saved authenticated session. The account
retains the adult birthday; the protective signal was not stored. The age
reader's existing no-row fallback therefore has only the adult birthday.
All database, provider and account operations are fixtures.

**Required:** a known protective signal must be persisted, or the newly
created account/session must remain durably protected while recovery is
pending. Do not grant an unrestricted success solely because account creation
already happened. Preserve idempotent recovery and the existing account;
test both provider paths with a failed minor-signal write.

### D. PS-AGE-API-903 — a failed zone refresh leaves a stale zone trusted

**C:** `pushRegistrationService.js:914` says a failed zone write leaves the
zone unknown. In fact, line 920 catches the error and keeps registration
successful; `pushInstallationModel.js:659` leaves the previous value intact.
`pushSchemas.js:34` also drops malformed zone values to undefined, causing
the handler to skip the update instead of storing unknown. The dispatch
check at `pushDispatchService.js:228` has no freshness distinction.

**I:** `reviewerPushGaps.mjs` calls the real zone writer with a failing DB
boundary and the real dispatcher with an injected provider. The old zone is
Asia/Tokyo; the reported new zone is America/Los_Angeles. At the fixed test
instant, Los Angeles is 05:00 (quiet) and Tokyo 21:00 (allowed). The old value
survives and the provider mock receives the minor's push (`accepted`). No
notification is sent outside the fixture. The registration catch/skip is a
source trace; this is not a full HTTP registration test.

**Required:** make zone validity/freshness part of installation refresh so a
failed or malformed refresh cannot silently reuse the old zone as current.
Use a truthful retry/protected outcome and test registration-to-dispatch
failure recovery. Correct the unknown-zone claim in code and evidence.

## 2. Accepted corrections and carried limits

| ID | Accepted source/fixture subset | Proposed overall state |
|---|---|---|
| 011 / R-015 | Shared settings-path parsing, noncanonical-path refusal, username screening, and canonical Channel Hub profile text screening. Authority precedes screening; retained receipts still replay or mismatch at DB authority; failures refuse writes. | Open P0: already-declared term-list and held-text work remains. The #1194 bypass requests are addressed. |
| 010 | Blur and original responses recheck authority, current mode and object before response; admission revision is rechecked. Portal reveal scope is keyed to item/admission/revision and detail reload resets it. | Fixed-unverified for this implementation; no rendered portal or live claim. |
| 002 | Anti-join before bounded keyset selection; cursor progresses across failed subjects and wraps; rotating fallback; recreation failure no longer prevents existing-job dispatch. | Fixed-unverified; production application/runtime proof remains. |
| 031 | Play 0.0.4 mapping and strict wire fields, verification-required protection, provider-specific checks, lowest-band pure calculation, under-16 sign-up refusal. | Open P1: requests A–C and already-declared enforcement/revocation work. |
| 903 | Dispatch checks known 16–17/unknown status and local quiet policy; missing zone suppresses; age-read error retries. | Open P1: request D, client integration and coordinator school-window confirmation. |

The second reviewer push fixture confirms the **already disclosed** §11
restriction-enforcement gap: an under-16 effective status has
`restricted=true`, `minorMode=false`, and dispatch reaches the provider mock.
Carry this into part 2b's restriction enforcement; it is not a fifth new
request or a claim that the author had marked that work complete.

The previous 008/012 subsets and 05/06 migration proofs carry unchanged.
L1 pass #1181 on `656d99b1` and Release 1 proposal R`662e3cf2` are independent
of this Round 2 verdict. Nothing here approves a deploy, migration application,
store submission or legal activation.

## 3. Independent verification

| Evidence | Result |
|---|---|
| Candidate Vitest: ageSignalService, minorSignalsContracts, signupBirthday, textScreeningProfiles, publicationHoldRecovery, portalRevealScope | 70/70 |
| Candidate Node: subjectMediaReview, pushDispatch | 56/56 (24 media, 32 dispatch) |
| Candidate Channel Hub profile-save harness | 32/32 |
| Migration 07 exact proof via local disposable PostgreSQL 18.4 | 9/9, service_role BYPASSRLS, runtime read/write, grants, constraints, purge cascade and rollback refusal/empty rollback |
| Migration 08 exact proof via local disposable PostgreSQL 18.4 | 7/7, real recovery sweep over real function, runtime call, grants, bounded progression, read-only call and data-preserving rollback |
| Reviewer sequence/failure fixtures | 11/11 reproduce unsafe behavior: 7 age/correlation, 2 sign-up, 2 push. Passing these is evidence of defects, not a safety pass. |
| Legal and deployment checks | 8 changed bindings match exact source bytes; all other legal manifest fields unchanged; activationAllowed=false; 3 Vercel guards false in both reviewed source and own HEAD |

The server supplied PostgreSQL 17 evidence; the independent local proof used
18.4 with the same candidate SQL/tests, replacing only disposable server
startup. Both temporary clusters were stopped and removed. This is **D**
disposable evidence, not live D-066 verification. Migration 07 is sensitive
(age/consent and new table privileges); its rollback refuses nonempty signal
data and retains time_zone. Migration 08 changes a read-only function and
function EXECUTE grants, not existing table data/RLS/grants. Its rollback
drops only the function. Hashes and guard results are in source-integrity.json.
All production application, prerequisites and runtime verification remain in
the owner-granted release.

Minor report correction: §12.4 says 45 tests across its three age suites;
the actual counts are 12 + 22 + 15 = **49**, all passing. §12's corrected
migration/rollback hashes match independently; §10's old swapped values are
historical and superseded. Neither documentation mismatch adds a blocker.

No broad suite rerun; inherited seven failures are not reclassified. Portal
proof is source + helper + backend fixtures, not browser interaction.
No phone, production read/write, build, install, provider call or environment
change. No real accounts, minor accounts, sexual imagery or notification
sends. No secret values were used or emitted. Existing five untracked entries,
social ledger and own findings register remain unchanged.

## 4. Handoff and resume

Server: address A–D as one coherent correction, include sequence/failure
tests and any amended disposable migration proof, then publish exact source.
Carry accepted 011/010/002 subsets and unchanged prior passes. No new owner
action is needed to make these corrections. The remaining console, release,
window-confirmation and native integration work stays separately open.

Pinboard PS-3.01, PS-3.08, PS-3.13 and PS-3.14 remain in_progress. No item is
marked done or live verified. Skills used: none. MAIN UI TOUCHED: none.
Resume from context.md at this report's publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-65d3093d.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-65d3093d/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
