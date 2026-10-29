# PLATFORM-SWEEP Phase 3, Round 2: server fix report

Owner triage decisions of 29 Oct (batch brief Part 4) govern this report. Its sections grow one per fix set. Proof labels are kept distinct: **source**, **fixture** (in-memory double, the real code), **disposable-DB** (a throwaway `postgres:17` running the live function text), **live** (read-only production reads) and **installed**. Nothing here is live until the release that carries it.

## Round 1 (context)

The reviewed L1 source `656d99b1b9b923d75588c5225a64440763dd5fe0` (iMac review-pass #1103) is republished unchanged as `server-source` for release 1. No new commit, no change. Round 2 work sits on later commits of `server/platform-sweep` and is not part of release 1.

## 1. PS-DEL-API-008: the root-only deletion review (P0; supersedes SR-PURGE-COPYREVIEW-01, R-003)

**State: fixed-unverified (source + fixture + disposable-DB).** Requests 3 and 4 complete through this flow at the release, under the owner's grant. The O-16 end-to-end run follows the final release. PS-DEL-API-009 (`/health` flapping) resolves with it.

### 1.1 What was wrong (carried from Phase 1, re-read 29 Oct)

Read-only, counts only (`evidence/catalog/d1-review-defs.mjs`, `d1-review-controls.mjs`, `d1-review-cost.mjs`, with their results):

- 2 open requests, both `purging` and due, stopping at `copy_review_required` on every claim. There are 0 copy reviews and 0 open legal tasks.
- A purge passes three reviews, and all three were reachable only from rora-Server CLIs holding the database owner's credentials:
  - the root `privacy_request` task. `create_legal_admin_task_v1` has no `service_role` EXECUTE (live: `svc=false`);
  - the staff-record review (`apply_admin_record_review_v1`);
  - the copy-review attestation (`record_account_copy_review_v1`).
- Each erasure has to review 365 audience-day aggregates (the whole `platform_audience_daily` table is a candidate set) plus any notes or audit rows naming the person. The live audit log has 276 rows and there are 0 staff notes. One candidate scan takes 70 ms (measured for a non-existent subject id, so no person's rows were read).
- Enabled retention rules (configuration, not personal data): `security_accountability` 30/14 days and `rights_compliance` 90/30. The other three purposes are disabled. 1 active root account.

### 1.2 What was built

| Part | File | What it does |
|---|---|---|
| Migration 05 | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.sql` | Adds 3 functions. `service_role` gets EXECUTE; PUBLIC, `anon` and `authenticated` are revoked. |
| | `open_account_deletion_review_v1(actor, request)` | Opens (or reuses, while more than 1 hour is left) a 72-hour `privacy_request` task. It requires an **active root** account and an **open** request; the subject is read **from the request**. The identity reference states only `requested_from` and `forced`. Audited with string values only. |
| | `account_deletion_review_status_v1(task, actor, request, email)` | Task-bound and read-only. Gives a per-candidate verdict in the gate's own terms (`cleared`, `exception`, `review_required`, `erasure_or_hold_required`). Its loop is `assert_admin_erasure_ready_v1`'s loop line for line. It also reports copy-review currency, the legacy-media count (the claim listing's predicate) and `ready`. |
| | `apply_account_deletion_reviews_v1(task, actor, request, email, reviews)` | 1–100 decisions in one transaction. Accepts only `remove` and `retain`. Each decision goes through the **existing** `apply_admin_record_review_v1`, so task authority, hash compare-and-set and request membership are re-checked there. |
| Rollback | `…05_account_deletion_review.rollback.sql` | Drops only the 3 functions. Recorded tasks, controls and reviews stay (they are the legal record). |
| Service | `backend-logic/moderationArch/privilege/accountDeletionReviewService.js` | List, open, read, apply and attest. It opens the sealed address the way the cleanup worker does, passes it for matching only and never returns it. It drops staff `ip_address` and `session_id` from audit rows on the screen. Decisions go out in batches of 50 (the API client has a 10 s request timeout; a 50-record batch takes about 3.5 s). Controls follow the rules (below). The attestation reuses the CLI's `composeReason` and `verifiedRetentionDays`. |
| Standing policy | `backend-logic/roraArch/contracts/accountCopyReviewPolicy.v1.json` | What the root signs on every deletion. It is hashed as exact bytes (`eda5d186…54b8`), and every unverified fact says **UNVERIFIED** (backups: PS-OPS-INFRA-036; processors: O-6, O-11). |
| Inventory | `roraArch/services/accountCopyInventoryService.js` | Takes a precomputed legacy-media count outside a claim. Anything that isn't a non-negative integer stays `unknown`. Unchanged inside a claim. |
| Routes | `privilegeRouter.js` | `GET /deletion-requests`; `POST|GET /deletion-requests/:id/review`; `POST /deletion-requests/:id/records`; `POST /deletion-requests/:id/copy-review`. |
| Capability | `privilegePolicyGate.js`, `privilegeSafetyGuard.js`, `privPortalRouteAllowlist.js` | `review_account_deletion` is root-only, needs step-up and an execution intent, and is on the portal allowlist (the 4 shapes only). |
| Portal | `rora-admin-portal/src/screens/DeletionRequestsScreen.jsx`, `src/lib/deletionReview.js`, `App.jsx`, `portal/destinations.js` | The "Deletion requests" screen (People workspace, root only). |

**Control rules for a decision.**
- A record whose existing review is still current keeps its purpose and dates: a deletion review never shortens or extends a retention decision already made.
- Otherwise:
  - the purpose follows the kind (note → `safety_case`, audit → `security_accountability`, audience → `product_measurement`);
  - the dates follow that purpose's enabled rule, or 30 days without one;
  - audience days never expire before the snapshot itself would (day + 366 days).
- `retain_cleared` adds `erasure_cleared` with a task-scoped reference.
- Redaction, correction and holds are not offered here. They stay with `scripts/legalAdminRecords.mjs`.

**Step-up binding.** Every mutation consumes a fresh action-bound intent, and its scope binds exactly what the reviewer saw:
- `{requestId, step:'open'}`;
- `{requestId, taskId, step:'records', reviewsSha256}`, a sha256 over sorted `kind\tkey\thash\tdecision` lines. The portal builds the same text; parity is tested;
- `{requestId, taskId, step:'copy_review', outcome, nextReviewAt, reasonSha256}`.

The actor always comes from the session. A body `actor` is ignored (tested).

**The attestation's honesty rules.**
- An outcome is required.
- `copies_outstanding` needs the reviewer's own reason.
- The standing reason is used only when the automated inventory is **clean**. Otherwise the reviewer writes their own.
- There is no verified backup window, so the reviewer must name a next review date: more than 1 hour and at most 400 days ahead.
- The evidence reference is `portal:account-deletion-review:<id>:copy-inventory-v1:<sha256 of the inventory found>`.
- Reasons must name stores, actions and references, never the person; the screen says so. The database cannot enforce it.

**Unchanged:**
- `claim_account_purge_v2`, `assert_admin_erasure_ready_v1`, `purge_account_database_v2` and `record_account_copy_review_v1`;
- the L1 legal hold (`account_child_safety_hold_v1`), `runCleanupPrerequisites` and the existing `/users/:id/erase`.

Nothing weakens a gate. The purge still runs from the scheduler, or from Erase on the account page once the review says `ready`.

### 1.3 Proof

| Label | Command | Result |
|---|---|---|
| disposable-DB | `node tests/accountDeletionReview.pgproof.mjs` (docker `postgres:17`; live text from `tests/fixtures/accountDeletionReviewLive-2026-10-29.sql`, generated from the read-only capture by `evidence/catalog/d1-review-fixture.py`) | **11/11** (`evidence/d1/account-deletion-review-pgproof.json`) |
| fixture | `npx vitest run tests/accountDeletionReview.test.mjs` (the real router via supertest) | **15/15** |
| regression | the 8 suites that touch the changed privilege modules (6 vitest files, 102 tests; 2 `node:test` files, 9/9) | all pass |
| legal | `node scripts/checkLegalRelease.mjs` | Only the 4 inherited issues remain, after refreshing the 2 bindings changed (`privilegePolicyGate.js`, `privilegeRouter.js`). `activationAllowed=false`. |

**The disposable-DB checks run as the API role (`SET ROLE service_role`):**
- **Negative control (the defect):** without 05, `service_role` cannot open a `privacy_request` task (`permission denied`).
- **Open:** refused for an admin, a suspended root, a missing request, a cancelled request and a request with no subject. The task is bound to the request's subject, lasts 72 hours and is reused on repeat. Its audit row targets the platform with string values only.
- **Status:** refused for another root, for another request's subject and for an expired task.
- **Agreement with the gate itself:** a `review_required` start, everything cleared, a later edit to a note (stale hash), a lapsed review date, and a retained-without-clearance case. Status `ready` and the gate's pass or raise agree on all 5 (`admin_records_review_required` and `admin_records_erasure_or_hold_required` are told apart). An audience day kept as an exception passes only when the copy review lists it.
- **Apply:** refused for 0 or 101 decisions, for `redact`, `hold`, `correct` and empty actions, for a missing control, for another person's note, for a stale hash and for another root's task.
- **Whole chain:** remove the note; clear the audit row and the audience days; the staff gate passes; record `copies_cleared`; status `ready`; the gate passes. The flow's own audit rows did **not** become candidates.
- **Grants:** `anon` and `authenticated` cannot execute any of the 3 functions; `service_role` can. The rollback file drops exactly the 3 functions.

No new table, so the D-066 table read does not apply. The runtime identity's EXECUTE is proved above, and is checked again live at the release.

### 1.4 Release-proposal entry: migration 05

| Item | Value |
|---|---|
| File | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.sql`, sha256 `1bb4d4bbf8dc0f0a3f75cd212aae35da179de13503ecaf1e74beb9713bad593f` |
| Rollback | `…05_account_deletion_review.rollback.sql`, sha256 `eebf436822741082019fc5de6ff0099235a104c65e1f03e2e7f44df7bb3304b1`. Data-preserving: it drops only the 3 functions. |
| Sensitivity | **SENSITIVE** (pre-approved, A3). It lets the API role open a root `privacy_request` task, which only the database owner could do before. It is bounded to open deletion requests' own subjects and to active root accounts. No row is rewritten; no table, constraint, RLS or existing grant changes. |
| Prerequisite reads (read-only) | The 3 names are absent (the 29 Oct capture lists none of them). Re-check `pg_proc` at the grant. `assert_admin_erasure_ready_v1`'s live text equals the fixture's (compare `pg_get_functiondef` with `tests/fixtures/accountDeletionReviewLive-2026-10-29.sql`). If it changed, re-run the proof first. |
| Order | Independent of 01–04. Apply with the release that ships the service and the portal dist. |
| Runtime verification | As `service_role`: `has_function_privilege` is true for all 3, and false for `anon` and `authenticated`. Then the owner, in the portal: Deletion requests → open review on request 3 → the status loads. The read is the backend identity's. |
| Backup | Not destructive. No backup needed for the migration itself. Erasing records through the flow is the owner's per-record decision. |
| Portal dist | `priv-portal-dist` must be rebuilt from this source for the screen to exist (assembly, `check_go admin-portal-build`). |

### 1.5 How requests 3 and 4 complete at the release (the owner, as root, in the portal)

1. Open **Deletion requests**, choose request 3, then **Open review** (step-up).
2. Read each pending note or audit record and choose **Erase** or **Keep, cleared for this erasure**. Tick the audience-day line. **Record decisions** (step-up). Repeat until 0 are pending: a decision can surface new candidates only if the person's handle is a substring of the review's own vocabulary (see limits).
3. **Sign copy review**: choose the outcome, give a reason (own words if the inventory isn't clean) and a next review date (step-up).
4. When the screen says **Ready**, run **Erase** on the account page right away, or let the scheduler claim it. Repeat for request 4.

### 1.6 Limits (do not block the source)

- **Hashes move.** A clearance is bound to the record's hash. An audience day recomputed, or an audit row edited, between the review and the purge makes the gate refuse (`admin_records_review_required`). Run Erase right after the review says `ready`.
- **Substring matching.** Inherited, unchanged. The candidate list matches a handle of 3 or more characters as a substring of every audit payload. A short handle can pull in unrelated audit rows, and, if it is a substring of the review vocabulary (`retain`, `audit`, `kind`, `action`, `assessment`), each round's audit rows become new candidates and the review never converges. The status shows it. The fix would change `admin_privacy_candidates_internal_v1` (the live candidate list), so it is not done here and would be an owner decision if it happens.
- **The review writes 1 audit row per decision.** That is about 365 per erasure, through the existing writer.
- **The standing policy states UNVERIFIED facts** (backup retention and the restore control, PS-OPS-INFRA-036; processor retention, O-6 and O-11). Signing `copies_cleared` over them is the owner's attestation.
- **The portal screen is source and parse-checked only.** It is not built or rendered here (the build is the assembly's), and there is no browser proof yet.
- **Apple revocation** (`revokeAppleForCleanup`) runs during the purge for an account with an Apple token. Requests 3 and 4 predate Sign in with Apple. 703 covers it.
