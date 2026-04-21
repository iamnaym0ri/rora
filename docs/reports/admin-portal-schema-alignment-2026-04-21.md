# Admin Portal Schema Alignment — UUID Privileged IDs

## Summary

This pass resolved the Phase 0 blocker for the admin hardening wave. The live Supabase schema uses UUID primary keys for:

- `public.privileged_accounts.id`
- `public.privileged_sessions.id`

Migrations 056 and 057 incorrectly defined foreign-key columns pointing at those tables as `BIGINT`, which caused the live prerequisite migration to fail. I corrected the schema assumptions, patched UUID-sensitive code paths, applied the corrected migrations to the live database, and verified backend service-role read/write access.

The broader admin hardening wave can now resume from Phase 0 completion.

## What Was Wrong

The failed migration error was:

```text
foreign key constraint "user_case_notes_author_account_id_fkey" cannot be implemented
```

Root cause:

- `user_case_notes.author_account_id` was declared `BIGINT`
- `privileged_execution_intents.issued_by_account_id` was declared `BIGINT`
- `privileged_execution_intents.issued_by_session_id` was declared `BIGINT`
- `privileged_ops_runs.actor_account_id` was declared `BIGINT`
- `privileged_ops_runs.session_id` was declared `BIGINT`
- live parent columns are UUIDs

Internal table IDs were intentionally left numeric:

- `user_case_notes.id`
- `privileged_execution_intents.id`
- `privileged_execution_intents.consumed_by_run_id`
- `privileged_ops_runs.id`
- `privileged_ops_runs.intent_id`

## Changes Made

Backend and Supabase migration copies were corrected:

- `backend-logic/migrations/056_user_case_notes.sql`
- `backend-logic/migrations/057_privileged_execution_intents.sql`
- `supabase/migrations/20260420000056_user_case_notes.sql`
- `supabase/migrations/20260420000057_privileged_execution_intents.sql`

Code assumptions were corrected:

- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
  - replaced numeric equality checks for privileged account/session IDs with stable string comparison
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
  - changed self-suspend/self-revoke checks to string-safe comparison
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
  - removed `Number(...)` coercion for privileged account route params
  - kept account/session privileged IDs as UUID strings for lookup, intent scope, and invalidation
- `backend-logic/tests/privilegeContract.mjs`
  - updated safety-guard tests to prove UUID privileged account/session behavior

## Live DB Execution

I re-applied the corrected live prerequisite using the Supabase migration copies:

- `supabase/migrations/20260420000056_user_case_notes.sql`
- `supabase/migrations/20260420000057_privileged_execution_intents.sql`

Result:

```text
applied
```

Post-apply schema verification confirmed:

- `user_case_notes.author_account_id` is `uuid`
- `privileged_execution_intents.issued_by_account_id` is `uuid`
- `privileged_execution_intents.issued_by_session_id` is `uuid`
- `privileged_ops_runs.actor_account_id` is `uuid`
- `privileged_ops_runs.session_id` is `uuid`
- internal IDs remain `bigint`
- RLS is enabled on all three new tables

## Service-Role Verification

Using the backend Supabase client initialized with `keyType: "service_role"`, I verified:

- read from `privileged_accounts`
- read from `privileged_sessions`
- insert/read/delete on `user_case_notes`
- insert/read/update/delete on `privileged_execution_intents`
- insert/read/update/delete on `privileged_ops_runs`

The verification used an existing privileged account/session UUID and inserted temporary rows. Cleanup was verified afterward; the three new tables returned to zero rows.

## Commands Run

```bash
node -e "...apply corrected 056 + 057 migrations in one transaction..."
node -e "...inspect live column types, RLS state, and table counts..."
node --input-type=module -e "...service-role read/write verification..."
node tests/privilegeContract.mjs
node --check moderationArch/privilege/privilegeSafetyGuard.js
node --check moderationArch/privilege/privilegeManagementService.js
node --check moderationArch/privilege/privilegeRouter.js
node --check moderationArch/privilege/executionIntentService.js
node --check moderationArch/privilege/opsRunLedgerService.js
```

Results:

- live migration apply: passed
- schema verification: passed
- service-role read/write verification: passed
- cleanup verification: passed
- privilege contract tests: 25 passed, 0 failed
- syntax checks: passed

## Remaining Notes

This pass did not continue the broader route fan-out/admin hardening work. It only removed the schema blocker and aligned code assumptions with live UUID-backed privileged IDs.

Next agent can resume the broader admin hardening instructions now that migrations 056 and 057 are live and verified.
