# Phase Account Live Delete

Date: 2026-04-10

## Scope

User requested deletion of dead test accounts whose usernames start with `phase`.

Strict match used:

- `lower(username) like 'phase%'`

No non-`phase%` accounts were targeted.

## Pre-delete findings

Live production query found:

- `118` rows in `public.rora` with usernames beginning with `phase`

This included the `phase85_*` usernames shown in the screenshot, plus older `phase8_*` test accounts.

## Action taken

Ran a direct live SQL delete against the production database:

```sql
delete from public.rora
where lower(username) like 'phase%'
returning id, username;
```

This uses the existing `public.rora` delete cascade path already installed on the database, so linked user data is removed through the same delete flow.

## Result

- deleted rows from `public.rora`: `118`

Representative returned usernames from the delete:

- `phase85_membera_1775439027151`
- `phase85_racea_1775439027151`
- `phase85_outsider_1775439027151`
- `phase85_singleb_1775439027151`
- `phase85_raceb_1775439227017`
- `phase8_memberc_1775433585061`
- `phase8_owner_1775433585061`
- `phase8_ratelimit_1775433585061`

## Verification

### Main accounts

Post-delete query result:

- remaining `public.rora` usernames matching `phase%`: `0`

### Verse subaccount usernames

Post-delete probe result:

- remaining `verse_sub_accounts.profiledata.username` values matching `phase%`: `0`

### Orphan check

There are still `4` orphan rows in `verse_sub_accounts`, but they are unrelated legacy rows and not part of the deleted `phase%` set.

Observed orphan usernames:

- `lucia`
- `test`
- `codexva1772942521598`
- `settings_tester_301454`

So there is no evidence that the `phase%` deletion left behind phase-prefixed subaccount rows.

## Status

Fixed:

- all live `phase%` main accounts were deleted
- `phase%` subaccount usernames are no longer present

Deferred:

- unrelated pre-existing orphan subaccount cleanup was not touched

