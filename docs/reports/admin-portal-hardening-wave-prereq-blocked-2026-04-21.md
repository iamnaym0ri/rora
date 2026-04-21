# Admin Portal Hardening Wave — Prerequisite Blocked

## Bigger-picture alignment

The ongoing admin portal work is extending the established privileged control-plane architecture: action-bound execution intents, a durable ops run ledger, centralized privileged mutation safety checks, centralized privileged-session invalidation, and explicit readiness/protection-truth reporting.

Claude's prior foundation pass added the initial execution-intent model, ops run ledger service, privileged safety guard, representative route wiring, readiness rollup, and contract-style tests. This pass was intended to apply the live schema prerequisites first, then fan that pattern out to remaining high-blast routes and deepen verification.

## Live DB prerequisite execution

Blocked.

I located and inspected the required migration files:

- `backend-logic/migrations/056_user_case_notes.sql`
- `backend-logic/migrations/057_privileged_execution_intents.sql`
- `supabase/migrations/20260420000056_user_case_notes.sql`
- `supabase/migrations/20260420000057_privileged_execution_intents.sql`

The Supabase copies include deny-all RLS setup, so those were the correct live-database candidates.

I attempted to apply migrations 056 and 057 to the live Supabase database through the backend `.env` `DATABASE_URL` using a single transaction. PostgreSQL rejected the first migration with:

```text
foreign key constraint "user_case_notes_author_account_id_fkey" cannot be implemented
```

The transaction was rolled back. No prerequisite tables from migrations 056 or 057 were created.

Follow-up live schema inspection showed the mismatch:

- `public.privileged_accounts.id` is `uuid`
- `public.privileged_sessions.id` is `uuid`
- migration 056 defines `user_case_notes.author_account_id BIGINT REFERENCES public.privileged_accounts(id)`
- migration 057 defines `issued_by_account_id`, `issued_by_session_id`, `actor_account_id`, and related foreign-key columns as `BIGINT`

Because UUID primary keys cannot be referenced by BIGINT foreign-key columns, the live prerequisite cannot be applied as written.

## Catch-up summary

Only the prerequisite scope was completed before stopping, per `docs/instructions.md`.

Read:

- `docs/instructions.md`
- `AGENTS.md`
- migration 055, 056, and 057 backend copies
- migration 055, 056, and 057 Supabase copies

Repo drift observed:

- The working tree already contains broad uncommitted admin portal/backend changes from prior agents.
- The live database schema differs from the new migration assumptions for privileged account and session IDs.

## Implementation summary

No implementation changes were made. The instructions explicitly required stopping immediately if the live schema prerequisite failed.

Deferred:

- verification-depth tests
- route fan-out to `requireExecutionIntentOrStepUp`
- invalidation fan-out through `invalidatePrivilegedSessionsFor`
- strong-approval tightening
- readiness/protection-truth depth
- portal UI verification

## Files changed

Reports:

- `docs/reports/admin-portal-hardening-wave-prereq-blocked-2026-04-21.md`

No backend, frontend, migration, or test implementation files were changed in this blocked pass.

## Route and flow coverage

No privileged routes, invalidation flows, or UI screens were touched. Work stopped before implementation because the live schema prerequisite failed.

## Test and verification results

Commands/actions performed:

- inspected migration files 056 and 057
- attempted live migration application in one database transaction
- verified the failed transaction rolled back by inspecting relation presence
- inspected live key column types for `privileged_accounts`, `privileged_sessions`, and the intended new tables

Result:

- migration application failed
- no partial schema application remained
- implementation phases were not run

## UI/CSS conformity audit

No portal UI or CSS was changed.

## Risks / remaining gaps

The blocking issue is a migration/schema contract mismatch. The prerequisite migrations need to be corrected for the live UUID-based privileged tables before this hardening wave can proceed.

Likely required follow-up:

- change privileged-account/session foreign-key columns in migrations 056 and 057 from `BIGINT` to `UUID`
- inspect the code introduced by the foundation pass for any numeric assumptions around privileged account IDs, session IDs, execution intent IDs, and run IDs
- re-apply corrected SQL to the live Supabase database
- verify service-role reads/writes against `user_case_notes`, `privileged_execution_intents`, and `privileged_ops_runs`

## Honest limits

This pass did not prove route-level intent consumption, ledger lifecycle behavior, invalidation centralization, approval tightening, readiness behavior, or portal build health. Those phases remain blocked until migrations 056 and 057 can be applied cleanly to the live Supabase schema.
