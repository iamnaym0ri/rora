# Rora Account Delete Cascade Trigger

Date: 2026-04-09

## Scope

Implemented a live database migration so that directly deleting a row from `public.rora` now deletes that user’s main-account-owned data tree through a database trigger instead of relying on app-only cleanup paths.

The migration also rewires the existing `public.erase_user_cascade(bigint)` RPC to use the same trigger-backed deletion path, so direct SQL deletes and privileged erasures stay aligned.

## Live Database Work

Applied live to production using `backend-logic/.env` database credentials.

Installed:

- `public.rora_delete_user_dependents()`
- `trg_rora_delete_user_dependents` on `public.rora`
- updated `public.erase_user_cascade(bigint)`

## Fixed

### Direct `DELETE FROM public.rora`

Direct deletes from `public.rora` now remove:

- verse subaccounts
- posts, comments, likes, shares, views tied to the main account
- saved-content rows owned by the deleted account
- saved-content snapshots pointing at the deleted account’s subaccounts/posts
- boards and board items owned by deleted subaccounts
- DM/member/message rows tied to deleted subaccounts
- connector, presence, inbox, notification, and social graph rows tied to the deleted account
- call rows tied to the deleted account where the account is the creator or participant
- several bigint-keyed verse analytics/activity tables tied to the deleted account

### Existing RPC alignment

`public.erase_user_cascade(bigint)` now:

- counts posts/subaccounts/boards before deletion
- deletes the `rora` row
- relies on the same `BEFORE DELETE` trigger for all dependent cleanup

That keeps the privileged moderation erase path and direct DB deletes consistent.

## Partially Fixed

- Historical orphan cleanup was not performed automatically.

The live schema already contains legacy orphaned rows from before this migration:

- `verse_sub_accounts.user_id`: 4 orphan rows
- `call_participants.subaccount_id`: 3 orphan rows

This migration fixes future deletions but does not silently purge those pre-existing orphan rows.

## Deferred

- UUID-keyed legacy analytics/settings tables were intentionally left out of this cascade trigger.

These tables use a different identity domain than `public.rora.id`:

- `verse_settings`
- `verse_feed_impressions`
- `verse_feed_score_tripwire`
- `verse_explore_engagement_tripwire`
- `verse_taste_update_tripwire`
- `verse_tracker_tripwire`

Because `rora.id` is `integer`/`bigint` and those tables use `uuid`, forcing them into this trigger would have been unsafe without first tracing their actual identity mapping.

## Audit Mismatch

- The repo already had legacy orphan rows in live production before this migration.
- This migration does not add a new FK from `verse_sub_accounts.user_id` to `rora(id)` because those orphan rows would make that unsafe as an in-place live change.

## Verification

### Live install verification

Confirmed live presence of:

- trigger: `trg_rora_delete_user_dependents`
- functions: `rora_delete_user_dependents`, `erase_user_cascade`

### Direct delete smoke test

Ran a rollback-only live transaction that:

1. inserted a temporary `rora` row
2. inserted a temporary `verse_sub_accounts` row
3. inserted a temporary `connector_activity` row
4. inserted a temporary `saved_content` row
5. executed `DELETE FROM public.rora WHERE id = <temp-user-id>`
6. verified all four counts dropped to zero
7. rolled the transaction back

Observed post-delete counts inside the transaction:

- `rora_rows = 0`
- `sub_rows = 0`
- `connector_rows = 0`
- `saved_rows = 0`

### RPC smoke test

Ran a separate rollback-only live transaction that:

1. inserted a temporary `rora` row
2. inserted a temporary `verse_sub_accounts` row
3. called `select public.erase_user_cascade(<temp-user-id>)`
4. verified the `rora` row count dropped to zero
5. rolled the transaction back

Observed RPC result:

- `erased = true`
- `sub_accounts_erased = 1`
- `remaining = 0`

## Files Changed

- `backend-logic/migrations/049_rora_delete_cascade_trigger.sql`
- `supabase/migrations/20260409000053_rora_delete_cascade_trigger.sql`
