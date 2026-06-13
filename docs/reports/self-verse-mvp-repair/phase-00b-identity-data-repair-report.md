# Phase 0B — Identity Data Repair Closure Report

## Verdict

GREEN

## Executive Summary

Phase 0B closed the identity blocker left open by Phase 0. The read-only invariant
probe confirmed the exact 3-row mismatch class Phase 0 documented: active
`verse_memberships` rows `303`, `318`, and `320` (all user `28`) pointed at
subaccount `192`, which belongs to verse `137`. A read-only preflight confirmed
that no correct subaccount existed for user `28` in verses `138`, `139`, or `140`,
that subaccount `192` was still valid for verse `137`, and that there were no
duplicate active subaccounts or memberships for the target pairs. Option A repair
was then executed against production: for each affected membership a correct
self-verse subaccount was created for the exact `(user_id, verse_id)` via the
blessed `createSelfVerseIdentity` helper, and only that membership row (by id) was
re-pointed at the new subaccount. New subaccounts `227` (verse 138), `228`
(verse 139), and `229` (verse 140) were created. Subaccount `192` was never
mutated. The post-repair probe returned `identityInvariant.ok = true` with
`mismatch count = 0`, no duplicates, and no warnings. Phase 1 is GREEN-ready on
the identity axis.

## Scope

Phase 0B scope was the narrow identity mismatch closure only: repair the 3 active
membership/subaccount mismatches (ids `303`, `318`, `320`), verify the invariant is
clean, and write this report plus the README index row. Phase 1 was not started.
No identity runtime logic was refactored. `aesthetic_club` was not renamed or
reclassified. No fixtures were archived. No `rora_posts.verse_id` normalization,
Main feed, events, Look Into, analytics, recipe, or broad cleanup work was
performed.

## Executor

Claude Code / Claude Opus 4.8.

## Baseline Files Ingested

- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
- `docs/reports/self-verse-mvp-repair/phase-00-data-repair-plan.md`
- `docs/reports/self-verse-mvp-repair/README.md`
- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`

Inspected as needed:

- `backend-logic/verseArch/selfVerse/selfVerseIdentity.js`
- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/shared/db.js`

`backend-logic/verseArch/verseModel.js` was not required: identity creation is
handled by `createSelfVerseIdentity` (instance-native, keyed on
`(user_id, verse_id)`), which is the helper the Phase 0 plan recommended, so the
verse model was not on the repair path.

## Phase 0 Findings Summary

Phase 0 (Codex 5.5 High, verdict YELLOW) established the corrected layering and the
identity blocker:

- `aesthetic_club` is the single base self-verse template key, not a recipe, and
  must not be renamed or treated as a recipe.
- `chat_community.channel_hub` is the only structured recipe in the registry and in
  `verse_recipe_instances` (5 active instances).
- 18 total verses; 14 active self-verses, all `template_key = aesthetic_club`;
  9 recipe-less base-template self-verses; 5 active `channel_hub` recipe instances.
- The read-only invariant probe found `identityInvariant.ok = false` with 3
  mismatches, all of type `subaccount_points_to_other_verse`: memberships `303`
  (verse 138, owner), `318` (verse 139, member), and `320` (verse 140, owner), all
  user `28`, all pointing at subaccount `192`, which belongs to user `28` / verse
  `137`.
- Subaccount `192` is active and valid for verse `137` and must not be overwritten.
- No live data was mutated in Phase 0. The repair plan recommended Option A: create
  or restore the correct subaccount per `(user_id, verse_id)` and re-point only the
  affected membership, with owner approval and a higher-care executor.

## Preflight Checks Run

All preflight checks were run read-only against production before any mutation.

1. Invariant probe: `npm --prefix backend-logic run audit:selfverse:identity`.
2. Membership snapshot for ids `303`, `318`, `320`
   (`scripts/audits/phase0bIdentityPreflight.mjs`).
3. Affected subaccount snapshot for `user_id = 28` and `verse_id IN (137,138,139,140)`.
4. Existing-correct-subaccount check for `(28,138)`, `(28,139)`, `(28,140)`.
5. Duplicate active subaccount check for user `28` / verses `138,139,140`.
6. Duplicate active membership check for user `28` / verses `138,139,140`.
7. Subaccount `192` verification (`user_id = 28`, `verse_id = 137`, active).

The repair script (`scripts/audits/phase0bIdentityRepair.mjs`) re-ran an equivalent
validation set in its default DRY-RUN mode and again inside `--apply` immediately
before mutating, aborting if any expectation failed.

## Preflight Findings

Preflight matched the Phase 0 report exactly. No escalation condition was triggered.

- Invariant probe: `ok = false`, `checkedActiveMemberships = 40`,
  `mismatchCount = 3`, `mismatchCounts = {"subaccount_points_to_other_verse":3}`,
  environment `production`.
- Mismatch rows: `303` (verse 138, user 28, owner, subaccount_id 192 → verse 137);
  `318` (verse 139, user 28, member, subaccount_id 192 → verse 137); `320`
  (verse 140, user 28, owner, subaccount_id 192 → verse 137).
- Affected subaccount snapshot: only subaccount `192` (user 28 / verse 137) existed;
  no subaccount existed for user `28` in verses `138`, `139`, or `140`.
- Existing-correct-subaccount check: `verse 138 anyRow=false`, `verse 139
  anyRow=false`, `verse 140 anyRow=false`. The repair was therefore a clean
  **create** (no deactivated rows to restore).
- Duplicate active subaccount counts: `{}` (none).
- Duplicate active membership counts: `{"28:138":1,"28:139":1,"28:140":1}` (exactly
  one active membership per pair).
- Subaccount `192`: `user_id = 28`, `verse_id = 137`, active. `sub192Ok = true`.

## Rows Targeted

| Membership id | verse_id | user_id | Role | Needed subaccount for |
|---:|---:|---:|---|---|
| 303 | 138 | 28 | owner | user 28 / verse 138 |
| 318 | 139 | 28 | member | user 28 / verse 139 |
| 320 | 140 | 28 | owner | user 28 / verse 140 |

## Rows Mutated

Memberships re-pointed (subaccount_id only; role/status/verse/user unchanged):

| Membership id | subaccount_id before | subaccount_id after |
|---:|---:|---:|
| 303 | 192 | 227 |
| 318 | 192 | 228 |
| 320 | 192 | 229 |

Subaccounts created:

| New subaccount id | user_id | verse_id | versetype | active |
|---:|---:|---:|---|---|
| 227 | 28 | 138 | aesthetic_club | true |
| 228 | 28 | 139 | aesthetic_club | true |
| 229 | 28 | 140 | aesthetic_club | true |

No other rows were inserted, updated, deleted, or archived.

## Mutation Method

Option A, executed by `scripts/audits/phase0bIdentityRepair.mjs --apply` against
production. For each target, in order:

1. Loaded user `28` (`findUserById`, table `rora`) and the verse row
   (`verse_id`, `template_key`, `is_predefined`); refused if predefined.
2. Created the correct subaccount for the exact `(user_id, verse_id)` via
   `createSelfVerseIdentity(user, { verse_id, template_key }, role)`. This helper
   inserts a `verse_sub_accounts` row keyed on `(user_id, verse_id)` (restoring a
   deactivated row if one existed — none did here) and upserts the membership keyed
   on `(verse_id, user_id)`.
3. Authoritatively and surgically re-pointed **only** the target membership by id:
   `update verse_sub_accounts ... where id = <membershipId> and user_id = <userId>
   and verse_id = <verseId>` setting `subaccount_id` to the new subaccount. The
   `user_id` + `verse_id` guards ensure a mis-typed id cannot escape the intended
   row.

Roles passed to the helper matched the existing membership roles (owner/member/
owner), so no role changed. Direct SQL was not used; all writes went through the
Supabase service-role client (`backend-logic/shared/db.js`), as raw `query()` is
disabled in this codebase.

## Before Snapshot

Memberships:

```json
[
  { "id": 303, "verse_id": 138, "user_id": 28, "role": "owner",  "subaccount_id": 192, "status": "active" },
  { "id": 318, "verse_id": 139, "user_id": 28, "role": "member", "subaccount_id": 192, "status": "active" },
  { "id": 320, "verse_id": 140, "user_id": 28, "role": "owner",  "subaccount_id": 192, "status": "active" }
]
```

Subaccounts (user 28 / verses 137-140):

```json
[
  { "id": 192, "user_id": 28, "verse_id": 137, "versetype": "aesthetic_club", "deactivated_at": null, "purged_at": null }
]
```

## After Snapshot

Memberships:

```json
[
  { "id": 303, "verse_id": 138, "user_id": 28, "role": "owner",  "subaccount_id": 227, "status": "active" },
  { "id": 318, "verse_id": 139, "user_id": 28, "role": "member", "subaccount_id": 228, "status": "active" },
  { "id": 320, "verse_id": 140, "user_id": 28, "role": "owner",  "subaccount_id": 229, "status": "active" }
]
```

Subaccounts (user 28 / verses 137-140):

```json
[
  { "id": 192, "user_id": 28, "verse_id": 137, "versetype": "aesthetic_club", "deactivated_at": null, "purged_at": null },
  { "id": 227, "user_id": 28, "verse_id": 138, "versetype": "aesthetic_club", "deactivated_at": null, "purged_at": null },
  { "id": 228, "user_id": 28, "verse_id": 139, "versetype": "aesthetic_club", "deactivated_at": null, "purged_at": null },
  { "id": 229, "user_id": 28, "verse_id": 140, "versetype": "aesthetic_club", "deactivated_at": null, "purged_at": null }
]
```

## Rollback Plan

Written before mutation (and preserved here):

1. Re-point the 3 memberships back to subaccount `192`:
   `update verse_memberships set subaccount_id = 192 where id in (303, 318, 320)`.
2. Deactivate the newly created subaccounts `227`, `228`, `229` **only** after
   proving each has no dependent live content (posts, messages, boards, comments,
   saves, memberships, or other rows). Set `deactivated_at = now()` (and
   `purge_after`/`leave_reason` per the deactivation convention). Do not hard-delete
   unless dependent rows are proven absent and deletion is proven safe.
3. Re-run `npm --prefix backend-logic run audit:selfverse:identity` and record the
   result.

The before-snapshot above (subaccount_id `192` for all three memberships) is the
exact pre-mutation state to restore. Subaccount `192` was never touched, so rollback
does not need to reconstruct it.

## Rollback Performed

Not applicable because the repair succeeded and the post-repair invariant is clean
(`ok = true`, mismatch count `0`). No rollback was needed or performed.

## Post-Repair Probe Result

`npm --prefix backend-logic run audit:selfverse:identity` at
`2026-06-12T04:55:54.341Z`, environment `production`:

```txt
Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}

Self-verse subaccount versetype:
  activeRows=12
  versetypeCounts={"aesthetic_club":12}
```

No warnings were emitted. Active self-verse subaccount rows rose from 9 to 12,
accounting for exactly the 3 newly created subaccounts.

## Identity Invariant Result

```json
{
  "ok": true,
  "checkedActiveMemberships": 40,
  "mismatches": [],
  "mismatchCounts": {}
}
```

`identityInvariant.ok = true`, mismatch count `0`. Success criteria met.

## Subaccount 192 Verification

Confirmed unchanged. Post-repair: `id = 192`, `user_id = 28`, `verse_id = 137`,
`versetype = aesthetic_club`, `deactivated_at = null`, `purged_at = null`, active.
The repair script's own post-mutation check reported
`Subaccount 192 unchanged (user 28 / verse 137 / active): true`. It was read but
never written.

## Remaining Mismatches

None. `mismatchCount = 0`, `mismatchCounts = {}`. No mismatch was deferred or
blocked.

## Duplicate Active Subaccount Check

No duplicates. Pre-repair counts for user 28 / verses 138,139,140 were `{}`.
Post-repair counts are `{"28:138":1,"28:139":1,"28:140":1}` — exactly one active
subaccount per pair. The full-table probe reported no
`duplicate_active_subaccounts_for_user_verse` mismatch.

## Duplicate Active Membership Check

No duplicates. Counts for user 28 / verses 138,139,140 are
`{"28:138":1,"28:139":1,"28:140":1}` both before and after. The full-table probe
reported no `duplicate_active_memberships_for_user_verse` mismatch.

## Fixture/Test Verse Notes

Phase 0 flagged verses `137`, `138`, and `140` as `needs_owner_review` fixture
candidates (recipe-less base-template self-verses owned by user `28`, who owns many
self-verses) and verses `11`–`14` as `archive_candidate`. Phase 0B did not archive,
delete, or flag any fixture; fixture resolution remains an owner decision and is out
of scope. The identity repair was performed regardless because the mismatch had to
be cleared for Phase 1, and the repaired memberships/subaccounts now satisfy the
invariant whether or not these verses are later archived.

## Files Changed

- `scripts/audits/phase0bIdentityPreflight.mjs` (added — read-only preflight/snapshot)
- `scripts/audits/phase0bIdentityRepair.mjs` (added — Option A repair, dry-run by default)
- `docs/reports/self-verse-mvp-repair/phase-00b-identity-data-repair-report.md` (added — this report)
- `docs/reports/self-verse-mvp-repair/README.md` (updated — Phase 0B index row)

Live database rows mutated (not files): memberships `303`, `318`, `320`
(`subaccount_id` only); subaccounts `227`, `228`, `229` created.

## Commands Run

```txt
npm --prefix backend-logic run audit:selfverse:identity        # preflight probe
node --check scripts/audits/phase0bIdentityPreflight.mjs
node scripts/audits/phase0bIdentityPreflight.mjs               # read-only preflight + before snapshot
node --check scripts/audits/phase0bIdentityRepair.mjs
node scripts/audits/phase0bIdentityRepair.mjs                  # dry run (no writes)
node scripts/audits/phase0bIdentityRepair.mjs --apply          # Option A live repair
npm --prefix backend-logic run audit:selfverse:identity        # post-repair probe
node scripts/audits/phase0bIdentityPreflight.mjs               # post-repair verification snapshot
```

## Risks Remaining

- Verses `137`, `138`, `140` (and `11`–`14`) remain unresolved fixture candidates
  awaiting owner review; identity is clean for them but their keep/archive status is
  undecided.
- The new subaccounts `227`/`228`/`229` carry default profiledata derived from user
  `28`'s `rora` row; if a different display identity is desired for those verses, an
  owner edit is needed (cosmetic, not an invariant concern).
- Stale `aesthetic_club`-as-recipe wording persists in some baseline/strategy docs
  outside the repair folder (called out in Phase 0); not touched here.
- The `verses` table does not expose `created_at` to the probe, limiting created-at
  fixture-cluster detection (carried over from Phase 0; unrelated to identity).

## Blocked Items

None for Phase 0B. The identity blocker is cleared. Fixture archival remains blocked
on owner review but is out of this phase's scope.

## Phase 1 Readiness

GREEN. The identity invariant is clean (`ok = true`, mismatch count `0`), every
active membership resolves to an active same-`(user_id, verse_id)` subaccount,
subaccount `192` remains valid for verse `137`, and no duplicates were introduced.
Phase 1 may rely on membership/subaccount joins as canonical truth.

## Recommended Next Action

Review and accept this Phase 0B report, then begin Phase 1, treating the
identity invariant as clean; handle the unresolved fixture candidates (`11`–`14`,
`137`, `138`, `140`) as a separate owner-reviewed cleanup, not as a Phase 1
blocker.

## Appendix A — Raw Preflight Output

Invariant probe (preflight), `2026-06-12T04:52:44.173Z`, environment `production`:

```txt
Identity invariant:
  ok=false
  checkedActiveMemberships=40
  mismatchCount=3
  mismatchCounts={"subaccount_points_to_other_verse":3}
```

Mismatch detail:

```txt
membership#303 verse=138 user=28 role=owner  sub_id=192 -> subaccount#192(user=28,verse=137,active=true)
membership#318 verse=139 user=28 role=member sub_id=192 -> subaccount#192(user=28,verse=137,active=true)
membership#320 verse=140 user=28 role=owner  sub_id=192 -> subaccount#192(user=28,verse=137,active=true)
```

Read-only preflight snapshot (`scripts/audits/phase0bIdentityPreflight.mjs`),
`2026-06-12T04:53:54.686Z`:

```txt
1. Membership snapshot (303, 318, 320):
   membership#303 verse=138 user=28 role=owner subaccount_id=192 status=active
   membership#318 verse=139 user=28 role=member subaccount_id=192 status=active
   membership#320 verse=140 user=28 role=owner subaccount_id=192 status=active

2. Affected subaccount snapshot (user 28 / verses 137-140):
   subaccount#192 user=28 verse=137 versetype=aesthetic_club active=true deactivated_at=null purged_at=null

3. Existing correct subaccounts for (28, 138/139/140):
   verse 138: anyRow=false rows=[]
   verse 139: anyRow=false rows=[]
   verse 140: anyRow=false rows=[]

4. Duplicate active subaccount counts (user 28, verses 138/139/140):
   {}

5. Duplicate active membership counts (user 28, verses 138/139/140):
   {"28:138":1,"28:139":1,"28:140":1}

6. Subaccount 192 verification:
   {"id":192,"user_id":28,"verse_id":137,"versetype":"aesthetic_club","deactivated_at":null,"purged_at":null}
   sub192Ok (user 28 / verse 137 / active) = true
```

Post-repair verification snapshot, `2026-06-12T04:56:14.227Z`:

```txt
1. Membership snapshot (303, 318, 320):
   membership#303 verse=138 user=28 role=owner subaccount_id=227 status=active
   membership#318 verse=139 user=28 role=member subaccount_id=228 status=active
   membership#320 verse=140 user=28 role=owner subaccount_id=229 status=active

2. Affected subaccount snapshot (user 28 / verses 137-140):
   subaccount#192 user=28 verse=137 versetype=aesthetic_club active=true
   subaccount#227 user=28 verse=138 versetype=aesthetic_club active=true
   subaccount#228 user=28 verse=139 versetype=aesthetic_club active=true
   subaccount#229 user=28 verse=140 versetype=aesthetic_club active=true

4. Duplicate active subaccount counts: {"28:138":1,"28:139":1,"28:140":1}
5. Duplicate active membership counts: {"28:138":1,"28:139":1,"28:140":1}
6. Subaccount 192 verification: sub192Ok = true
```

## Appendix B — Raw Post-Repair Probe JSON

`identityInvariant` block from the post-repair probe
(`2026-06-12T04:55:54.341Z`, environment `production`):

```json
{
  "ok": true,
  "checkedActiveMemberships": 40,
  "mismatches": [],
  "mismatchCounts": {}
}
```

Repair script `--apply` result block (`2026-06-12T04:55:38.673Z`):

```json
[
  { "membershipId": 303, "userId": 28, "verseId": 138, "role": "owner",  "newSubaccountId": 227,
    "membershipAfter": { "id": 303, "verse_id": 138, "user_id": 28, "role": "owner",  "subaccount_id": 227, "status": "active" } },
  { "membershipId": 318, "userId": 28, "verseId": 139, "role": "member", "newSubaccountId": 228,
    "membershipAfter": { "id": 318, "verse_id": 139, "user_id": 28, "role": "member", "subaccount_id": 228, "status": "active" } },
  { "membershipId": 320, "userId": 28, "verseId": 140, "role": "owner",  "newSubaccountId": 229,
    "membershipAfter": { "id": 320, "verse_id": 140, "user_id": 28, "role": "owner",  "subaccount_id": 229, "status": "active" } }
]
```

Self-verse subaccount key check (post-repair): `activeRows = 12`,
`versetypeCounts = {"aesthetic_club":12}`, no duplicate mismatch types present.
