# Profile holds from the legacy-picture bug: released (#2697, owner-approved 23 Nov)

The owner: "Have the server release holds." Scope: only `moderation_subject_state` rows for `user_profile:*` that the
#2684/#2690 bug made, meaning `auto_quarantined` on `screening_unavailable` from the legacy-host profile-picture path.
Holds with any other cause, and anything a person decided, are out of scope.

**Outcome:**
- Listed: **1**. It matches the bug exactly.
- Released: **1** (account 28's profile). Left: **0**.
- Written with it: one `cleared` moderation event and one `content_cleared` audit entry.
- Account 28 is again eligible for DM inbox events in both directions.
- Production change: migration 69, applied 23 Nov 21:50:07Z.

## 1. The list (counts and causes only)

Read-only on the data VPS:

| `user_profile` rows not visible | Count |
|---|---|
| quarantined / pending_review, `["screening_unavailable"]` | **1** (account 28, test) |
| any other state or cause | 0 |

**Every part of the bug's signature holds for that one row:**
- The state is quarantined / pending_review, with reason codes exactly `["screening_unavailable"]`.
- `actioned_by` and `assigned_to` are empty: no person decided it or claimed it.
- There is no media admission marker, and no open admission.
- Its only moderation event is `auto_quarantined` by `system`, with `["screening_unavailable"]`, at 22 Nov
  21:14:56.610416Z. That is the same instant the row was last written.
- The job that wrote it is job 574: `done`, legacy result `manual` / `["screening_unavailable"]`, for a URL on the
  legacy storage host (`*.supabase.co`), finished at that same instant.
- No child-safety case is open on it.
- Other accounts: **0**. In all time there is 1 `auto_quarantined` event on any `user_profile`.

**Not in scope, left untouched:** `verse_profile` holds with `["screening_unavailable"]`: 5.
- 3 belong to test accounts (28 and 30). They show the same legacy-host job pattern, because Verse profiles copy the
  main profile's pictures.
- 1 belongs to a real account, from 23 Nov. Its job URL is the internal media gateway, not the legacy host, so the
  cause is different.
- 1 has no media job.

The coordinator decides whether these 5 get a request.

## 2. The release, and why it is a migration

**The path the portal uses for this hold:** the queue's **Clear** (`POST /actions/clear`). For a non-post subject with
no admission marker it runs `applyGuardedContentDecision`, which makes three writes:
- the row becomes `visible` / `clean`, with `metadata.humanClearedAt`;
- `recordPrivilegedEvent` adds a `cleared` row to `moderation_events`;
- `recordDecisionAudit` adds a `content_cleared` row to `privilege_audit_log`, with
  `{subjectType, previousState, newState, reasonCodes, note}`.

That route needs a privileged portal session. Running the same service functions in the API container is a production
write, and check_go refused it (`production-moderation-hold-release`: not covered). The request's fallback applied: a
reviewed migration that writes the same rows, under the standing `production-migration` approval (check_go: **go**).

**Migration 69** (`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-23_69_release_legacy_profile_holds.sql`, sha256
`41694e233cdc696a…`):
- It runs in one transaction, under an advisory lock.
- It releases a row **only** when every part of §1's signature holds. Any other row it leaves and counts with the
  reason.
- It makes the same three writes as the portal's Clear. The actor is the **system** (`actor_type 'system'`,
  `actor_kind 'system'`; the live actor-shape CHECK admits it), because no privileged session acted. The note carries
  the owner's approval.
- It is idempotent: a released row is visible, so a second run finds nothing.

| Step | When (UTC) | Result |
|---|---|---|
| Proof on disposable PG17, with the live schema of the 6 tables (`tests/migration69ProfileHoldRelease.pgproof.mjs`) | 21:4xZ | **6/6** |
| Rehearsal on production, one transaction, rolled back | 21:50:00.061Z → 21:50:01.589Z | released 1, left 0; afterwards still quarantined, 0 audit rows |
| Apply | 21:50:07.024Z → 21:50:08.136Z | `released 1`, COMMIT |

The proof covers these cases:
- the bug's exact hold is released;
- five near-misses are left, each with its reason: a person acted, another cause, not the legacy host, an open
  child-safety case, the latest event by a person;
- an already-visible profile is untouched;
- the exact event and audit rows;
- a second run writes nothing;
- the verify script runs read-only.

## 3. The audit entries (live)

- **`moderation_events`:** 1 row, `cleared`, actor `system`. `previous_state` = `{visibility: quarantined, decision:
  pending_review, note}`; `new_state` = `{visibility: visible, decision: clean, note}`. Written at 21:50:07.958Z.
- **`privilege_audit_log`:** 1 row, `actor_kind system`, `content_cleared`, target `content` `user_profile:28`,
  `operation_id platform-sweep-migration-69`. It has the portal's payload shape, and the `assign_audit_retention`
  trigger ran as on any insert.
- **The note, in both places:** "System error: profile check unavailable (legacy picture path); released with the
  owner's approval, 23 Nov".
- Account 28's event history now reads `auto_quarantined` (system, 22 Nov), then `cleared` (system, 23 Nov).

## 4. Verification

- **Live catalog after apply** (the verify script, read-only):
  - `user_profile` rows not visible: **0**;
  - released rows: 1, which is visible / clean with `humanClearedAt`;
  - audit entries: 1; events: 1.
  - `reason_codes` stays `["screening_unavailable"]` as history. The portal's Clear doesn't rewrite codes either.
- **28's push eligibility, as a read-only dry run of `pushArch/pushEligibility.js` `accountEligible(28)`:**
  - not under eligibility review;
  - valid age (encrypted birthday, adult band);
  - no pending deletion;
  - latest `user_profile` state `visible`.
  - So the two denials recorded in #2684 no longer apply: "from 28" `actor_unavailable` and "to 28"
    `account_restricted`. The DM emission check now admits 28 on both sides; the other gates (blocks, mutes, the
    recipient's push switch) are unchanged.
- **No real DM** to or from 28 has been sent since the release (0 messages, 0 `direct_message_received` events since
  21:50:07Z). The first one will show the inbox event.

## 5. Can it happen again before the 2.2.19z hook fix is live?

Yes, for any account whose live pictures are still on the legacy host. Then **any** profile save, even a bio change,
re-runs the old hook and re-quarantines the profile.

| Accounts with live legacy-host pictures | Count | Risk before the deploy |
|---|---|---|
| Test 28 (banner + background still legacy) | 1 | **High if 28's profile is edited.** The profile picture is new, but the banner and background are legacy, so any save of 28's profile re-holds it. **No agent should edit 28's profile until 2.2.19z is live** |
| Test 30 (picture + banner legacy) | 1 | The same. It is also the store demo account, so no agent touches it anyway |
| Real accounts | 4 | **Low:** none of them saved a profile in the last 30 days (0 profile media jobs). If one does, the release is the same migration: re-running it releases any new hold with the exact signature and nothing else |

## Files

- `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-23_69_release_legacy_profile_holds.sql` (applied),
  `.verify.sql` (sha256 `190877d3c91f21e6…`).
- `backend-logic/tests/migration69ProfileHoldRelease.pgproof.mjs` and
  `backend-logic/tests/fixtures/migration69Schema.sql` (the live schema of the 6 tables, without FKs, triggers or
  policies).
