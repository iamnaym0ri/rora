# Track A — A4R Part 0: reproduction and plan

**Brief:** `TRACK-A/A4R` · **Branch:** `track-a/a4r-deletion-and-health` from `main` at `405e5778`
**Date:** 2026-09-23 · **Status:** Part 0 only. No product file has been changed.
**Evidence:** `/home/iamnaym0ri/projects/docs/reports/track-a-a4r-evidence-2026-09-23/part-0/`

---

## 1. The proof environment

Every deletion finding below was reproduced against a **disposable PostgreSQL 17.6** (the data
plane's own image, `tests/helpers/disposablePostgres.mjs`), on an internal network, destroyed at the
end. It holds the **current production schema**: the 2026-09-10 recovery point, plus the eleven
`protectedDataMigrations` files, `2026-09-20_platform_growth_activity`, and all six `TRACK_A_`
migrations that are applied in production. Synthetic rows only; the whole run is one transaction and
is rolled back.

`accountDeletionManifest.pgproof.mjs` reports **6/6** against it — the same score A2c reports against
production — so the manifest the purge walks matches this schema.

Two fixtures were needed to get there, both disclosed in `part-0/grants-fixture.sql`:

1. **The recovery point carries no ACLs.** Every pre-existing table and function restored with
   owner-only privileges, so `service_role` had nothing. The grant and `REVOKE`/`ENABLE ROW LEVEL
   SECURITY` statements were copied verbatim out of the migrations that own them.
2. **`privacy_choices` and `learning_cleanup_state` post-date the recovery point.** Both are
   `CASCADE` in the manifest, so the purge never names them; they are created here with the
   `ON DELETE CASCADE` reference the manifest describes, so the cascade is genuinely exercised.

---

## 2. Reproduction

### 2.1 The purge cannot complete — and the brief's account of *where* is wrong

`part-0/repro-deletion.mjs`, output in `part-0/repro-deletion.json`.

A synthetic account with rows in five manifest tables asked for deletion through
`request_account_deletion_v2`. The hold is issued (`720` hours) and `account_is_hidden` is true.
The request was then made due.

**`claim_account_purge_v2` succeeded.** It claimed the request, set `status='purging'` and issued a
claim token. It has no copy-review check — the brief attributes one to it. The refusal comes later,
from two places that share one condition:

- `accountCleanupService.runCleanupPrerequisites` (JS), which records
  `retained_copies → copy_review_required` and throws, and
- `purge_account_database_v2` (SQL), which raises `copy_review_required`.

The practical difference matters. A real deletion does not sit quietly at the sweep: **every sweep
burns a claim**, increments `attempts`, and writes a failed `retained_copies` step. Reproduced:

```
claim_account_purge_v2 on a due request  → claimed: true, status: purging, token issued
purge_account_database_v2                 → ERROR copy_review_required
account rows remaining: 1 · account_copy_reviews rows: 0
```

### 2.2 Nothing can write the row

- Every database function whose body mentions `account_copy_reviews` is a **reader**:
  `assert_admin_erasure_ready_v1` and `purge_account_database_v2`. There is no writer.
- Repository-wide, the only writers are **five test files** — `accountLifecycleWorker.pgproof.mjs`,
  `adminRecordsPgProof.mjs`, `legalCompletionPgProof.mjs`, `legalFullSchemaPgProof.mjs` and the
  archived baseline copy. No route, no controller, no script, no privilege surface.
- With that fixture row inserted by hand, the same purge **ran to completion**: the account row is
  gone and the manifest tables are cleared.

So the gate is satisfiable today only by a raw service-role table write that exists nowhere outside
the test suite.

### 2.3 The purge discards its own evidence

The successful run returned a report of **96 entries**, three of them non-zero:

```
verse_member_first_join.user_id  1      notifications.user_id  1      rora_main_settings.user_id  1
```

`purgeUserData` passes that value back as `steps`; `purgeAccount` destructures nothing from it and
logs nothing. Reproduced by capturing the value the function returns and reading the code that drops it.

**An honest limit of the fix:** the report covers only the manifest loop. The hand-written
detachment and deletes that run before it — `verse_search_history`, `verse_resources`, the DM and
comment detachments — are not in it. The fixture's `verse_search_history` row was deleted by that
earlier SQL and therefore reports `0` in the manifest entry. The log line will say what it covers.

### 2.4 One failing Verse costs the whole page

`part-0/repro-health.test.mjs`, output in `part-0/repro-health.txt`. Three granted Verses, the
middle one throwing:

```
STATUS 500 BODY {"ok":false,"code":"health_unavailable","error":"Unavailable."}
```

Verses 101 and 103 were read successfully and thrown away with it. A3a's client sees `server_error`
— *the API is unreachable* — for what is really one unreadable Verse, and the whole cohort goes dark.

**The throw is reachable from data, not only from a stub.** With an unparseable `first_joined_at`,
`sevenDayReturn` builds `new Date(NaN).toISOString()`:

```
REACHABLE THROW: RangeError: Invalid time value
```

---

## 3. What the copy review turns out to be

From `docs/reports/legal-completion-2026-09-06/release-plan.md` and its
`copy-review-template.csv`, both written when the gate was built:

> For each deletion, record completed actions and narrowly justified exceptions with
> store/reference, purpose/legal basis, restriction, expiry/review date and proof. **Only then** mark
> `account_copy_reviews.inventory_complete` and `copy_actions_complete`; retain the restricted
> evidence reference and a future review date. **Do not populate these booleans mechanically to
> unblock the scheduler.**

The template's columns are `request_id, store, object_or_record_reference, ownership_basis, audience,
derivative_or_copy_of, action, action_verified_at, exception_legal_basis, expiry_or_review_at,
backup_restore_control, evidence_reference, reviewer`.

So the per-object work was always meant to live in an access-restricted operational store, and
`account_copy_reviews` was always meant to be the **attestation** a named person signs against it:
a pointer to the evidence, plus a date it must be looked at again. The design named a `reviewer`;
the table never got one. Nothing was missing from the *intent* — what is missing is any supported,
authorised, refusable way to record the attestation.

---

## 4. Plan

### R1 — a supported way to record the review

**One additive migration, written and not applied**
(`backend-logic/scripts/sql/TRACK_A_2026-09-23_account_copy_review_record.sql`):

- Four **nullable** columns on `account_copy_reviews`, the decision fields the template already
  names: `reviewed_by_account_id` (→ `privileged_accounts`), `review_task_id` (→
  `legal_admin_tasks`), `outcome`, `reason`. `reviewed_at` already records *when*.
- `record_account_copy_review_v1(p_task uuid, p_actor uuid, p_request_id bigint, p_decision jsonb)`,
  `SECURITY DEFINER`, revoked from `PUBLIC`/`anon`/`authenticated`, execute granted to
  `service_role`. It:
  - calls the **existing** `assert_legal_admin_task_v1(task, actor, subject, 'privacy_request')`, so
    the actor must be an active **root** `privileged_accounts` row holding an open, unexpired task
    for *this* subject;
  - refuses unless the request exists and is `pending` or `purging`;
  - refuses unless `evidence_reference`, `reason` and `outcome` are all present, and
    `next_review_at` is in the future;
  - accepts `outcome` of `copies_cleared` **or** `copies_outstanding`. Only the first sets the two
    booleans true; the second records that someone looked and it is *not* done, and the purge stays
    blocked. There is no default and no argument that can be omitted into an approval;
  - writes a `privilege_audit_log` row, exactly as `apply_admin_record_review_v1` does.

**An operator-run script, not an HTTP endpoint**
(`backend-logic/scripts/recordAccountCopyReview.mjs`), modelled on `legalAdminRecords.mjs`:
explicit `--target=production|rehearsal`, absolute `--env-file`, absolute `--input` that must be
mode `0600`, one transaction, no personal data in argv or stdout. `runCopyReviewOperation(db, spec)`
is exported so it is testable against a `pg.Client`.

*Why a script.* The brief prefers the existing privilege system over a new principal, and a script
over an endpoint if the privilege model cannot name the actor cleanly. It can name the actor
cleanly — `legal_admin_tasks` + root `privileged_accounts` is exactly the right principal — but the
privilege portal has no legal-case surface, and the neighbouring review that the *same purge*
depends on (`apply_admin_record_review_v1`) is already operator-script-only and explicitly "never
PII arguments or stdout". A second restricted legal review belongs in the same place as the first.

**Not touched:** `claim_account_purge_v2`, `purge_account_database_v2`,
`runCleanupPrerequisites`. The gate stays exactly as strong as it is.

### R2 — prove the path

`backend-logic/tests/accountCopyReview.pgproof.mjs`, against the isolated database above:
request → review recorded through the new function → claim → purge → **every manifest table cleared
for that user**; no review → the sweep refuses; `copies_outstanding` → still refused; an
unauthorised actor (wrong account, non-root tier, expired task, wrong subject) → refused; a missing
reason, outcome or evidence reference → refused. Plus a **runtime-identity** read and execute under
`SET ROLE service_role`, per rule 5 / D-066.

### R3 — the purge keeps its evidence

`purgeAccount` logs the per-table report at `info`: table, column, rows and the user id, counts and
names only, with the covered scope stated. Tested in vitest with a multi-table report.
`accountDeletionService.js` is **legally bound**, so `shared/legal/release.json` is re-recorded as
the final commit (rule 7).

### R4 — per-Verse isolation

Each Verse gets its own `try` in `audienceRoutes.js`. A failure yields a complete entry carrying all
five metrics as `unavailable` with a reason — so A3a's `validateVerseMetrics` still passes and no
metric renders as zero — and the page adds `unreadableVerses: [{verseId, reason}]` so the response
says which failed. A page-level failure (`fetchVerses`, auth, operator ids) keeps the existing 500
and `health_unavailable`, preserving A3a's distinction between *this Verse* and *the API*.

**Small addition, disclosed:** a granted verse id that `fetchVerses` returns no row for is silently
omitted today. R4 says never omitted, so it becomes an `unavailable` entry too.

### R5 — `AGENTS.md`

The environment-variable and deploy rule, committed in this branch. **D-066 is not on `main`** — it
lives on the unmerged `track-a/a3b-agents-rule`. "Alongside" is honoured by position: the new rule
goes where D-066 sits on that branch, and the two will need a one-line merge.

### R6 — proposal only

The manifest-ordering rule is reported as a proposal with the risk stated. No existence check, no
guard, no manifest change.

---

## 5. Disclosed before any code changes

1. **`claim_account_purge_v2` does not refuse.** §2.1. The gate is in the prerequisites and the
   database purge. Each sweep burns a claim and records a failed step.
2. **`legal_admin_tasks.purpose` has no account-deletion value**, and its `CHECK` is a constraint on
   an existing table, which rule 4 forbids changing. The review is recorded under a
   `privacy_request` task for the same subject — the same task the staff-record half of the same
   purge already uses (`accountLifecycleWorker.pgproof.mjs:136`).
3. **Nullable columns carry foreign keys** to `privileged_accounts` and `legal_admin_tasks`. Neither
   references `public.rora`, so the manifest and the purge's refusal set are untouched.
4. **The per-table report does not cover the hand-written detachment SQL.** §2.3.
5. **One granted-but-missing Verse row** becomes an `unavailable` entry. §R4.

## 6. Awaiting confirmation

Nothing in the Rora worktree has been written. `git status` matches its baseline
(`rora-baseline-status.txt`, `rora-baseline-hashes.txt`) apart from this plan's own commit.
