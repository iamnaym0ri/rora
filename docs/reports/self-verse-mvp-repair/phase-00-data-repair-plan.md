# Phase 0 Data Repair Plan

Date/time: 2026-06-12T04:21:45.020Z probe time / 2026-06-11 21:21 PDT local time  
Executor: Codex 5.5 High  
Status: Proposed only. No writes executed.

## Reason

The read-only `scripts/audits/selfVerseIdentityInvariantProbe.mjs` probe found 3 active `verse_memberships` rows whose `subaccount_id` points to subaccount `192`, but subaccount `192` belongs to verse `137`. The affected memberships belong to verses `138`, `139`, and `140`.

## Exact Rows

| Mismatch | Membership id | Membership verse_id | Membership user_id | Role | Current subaccount_id | Current subaccount verse_id | Current subaccount user_id | Current state |
|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 303 | 138 | 28 | owner | 192 | 137 | 28 | active membership points to another verse's active subaccount |
| 2 | 318 | 139 | 28 | member | 192 | 137 | 28 | active membership points to another verse's active subaccount |
| 3 | 320 | 140 | 28 | owner | 192 | 137 | 28 | active membership points to another verse's active subaccount |

Current subaccount row:

```txt
verse_sub_accounts.id = 192
user_id = 28
verse_id = 137
versetype = aesthetic_club
active = true
deactivated_at = null
purged_at = null
```

## Desired State

Each active membership should point to an active subaccount for the same `(user_id, verse_id)`:

```txt
verse_memberships.subaccount_id IS NOT NULL
verse_sub_accounts.id = verse_memberships.subaccount_id
verse_sub_accounts.user_id = verse_memberships.user_id
verse_sub_accounts.verse_id = verse_memberships.verse_id
verse_sub_accounts active/deactivated state is active
```

## Recommended Repair

Option A is preferred if these memberships are legitimate:

1. For each membership row, create or restore the correct subaccount for `(user_id, verse_id)`.
2. Update the membership's `subaccount_id` to that corrected subaccount.
3. Re-run `npm --prefix backend-logic run audit:selfverse:identity`.

The safest implementation path is to use the existing identity service logic rather than manually changing `verse_sub_accounts.verse_id`:

```js
// Proposed only. Do not run without owner approval.
const targets = [
  { membershipId: 303, userId: 28, verseId: 138, role: "owner" },
  { membershipId: 318, userId: 28, verseId: 139, role: "member" },
  { membershipId: 320, userId: 28, verseId: 140, role: "owner" },
];

for (const target of targets) {
  const user = await loadUser(target.userId);
  const verse = await loadVerse(target.verseId);
  const subaccount = await createSelfVerseIdentity(user, verse, target.role);
  await supabase
    .from("verse_memberships")
    .update({ subaccount_id: subaccount.id })
    .eq("id", target.membershipId)
    .eq("user_id", target.userId)
    .eq("verse_id", target.verseId);
}
```

Manual SQL shape, if a higher-risk executor chooses direct SQL instead:

```sql
-- Preflight only.
select id, verse_id, user_id, role, subaccount_id, status
from verse_memberships
where id in (303, 318, 320);

select id, user_id, verse_id, versetype, deactivated_at, purged_at
from verse_sub_accounts
where id = 192
   or (user_id = 28 and verse_id in (138, 139, 140));

-- Mutation phase should be wrapped in a transaction by the executor.
-- Create/restore one correct subaccount per missing (user_id, verse_id),
-- then update only the matching membership id to that new/restored subaccount id.
```

Do not repair by overwriting `verse_sub_accounts.id = 192` to another `verse_id`; it is already a valid active subaccount for verse `137`.

## Alternate Options

Option B: If a row is confirmed as a dev/test artifact, mark the membership inactive or quarantine it only after owner approval.

Option C: If a target verse is confirmed as a fixture that will be archived, defer the row repair until the fixture decision, but keep the mismatch classified as blocked.

## Fixture Assessment

The probe flagged verses `138` and `140` as fixture candidates needing owner review because they are recipe-less base-template self-verses owned by user `28`, who owns 9 active self-verses. Verse `139` was not automatically flagged by the probe; its mismatch still needs owner review because the bad subaccount belongs to user `28` and points to verse `137`.

## Rollback Plan

Before repair, capture:

```sql
select id, verse_id, user_id, role, subaccount_id, status
from verse_memberships
where id in (303, 318, 320);

select id, user_id, verse_id, versetype, profiledata, acc_settings, deactivated_at, purged_at
from verse_sub_accounts
where user_id = 28 and verse_id in (137, 138, 139, 140);
```

If repair must be rolled back:

1. Restore the previous `verse_memberships.subaccount_id = 192` values for ids `303`, `318`, and `320`.
2. Deactivate any newly created subaccount rows only if they have no posts, messages, boards, comments, saves, or other live content.
3. Re-run the invariant probe and record the result.

## Risk Level

Risk level: Low-to-medium.

Why: the affected rows are only 3 active memberships, and all point to one reused subaccount. The mutation is still identity-affecting and must be handled by a higher-risk executor or explicit owner approval because it changes which identity a user has inside a Verse.

## Approval Requirement

Owner approval is required before any write. Phase 0 did not perform this repair.

