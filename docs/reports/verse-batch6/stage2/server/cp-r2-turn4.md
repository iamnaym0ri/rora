# VERSE-B6S2 revision 2: server turn 4 (26 Oct 2026)

Task `server-continue-after-source` after server-source `c00ed655` (#788). Coordinator scope, in order:
1. the iMac's findings on `d55c902b`, SR-D55-01..04 (directive #119; `imac/server-review-d55c902b.md` on `ios/verse-b6-s2` `79fe3a89`);
2. CP-09 server proofs: disposable-database write → fresh-read proofs for the server-side SOURCE-WORKS rows.

Branch `server/verse-b6-s2`; commit: see the handoff. The iMac re-reviews only the SR-D55 delta.

## 1. SR-D55: the iMac's findings

| Finding | What was wrong | Fix | Proof |
|---|---|---|---|
| **SR-D55-01** P1 | A role removal cleared holders from metadata read **before** the governance save, so a timeout written meanwhile was erased | **Migration #2** `B6S2_2026-10-26_verse_custom_role_identity.sql`: `apply_verse_custom_roles_v1` does the checks, the role save and the holder clears in **one transaction**. It locks holder rows, then the Verse. The clear deletes only the `custom_role` key from rows still carrying the removed id (`metadata - 'custom_role' \|\| {custom_role_previous, role_changed_by, role_changed_at}`). The assignment RPC (`mutate_self_verse_membership_v1`) gains `FOR SHARE` on its Verse read and refuses (RL001) a write that changes `custom_role` to an id the Verse doesn't define. **API fallback** (the API deployed before the migration): each holder is cleared from its current row, only if it still carries the id (`not_holder` otherwise); an unacknowledged write counts as `uncleared` (`partially_applied`) | I-PG 15/15: R4 a timeout committed while the removal waits is kept; R5 an assignment of the removed id during the removal is refused once it commits; R6 a holder reassigned meanwhile keeps the new role. I: fallback cases |
| **SR-D55-02** P1 | The holder read was unpaged, so PostgREST's 1,000-row cap could hide a holder; a held role could then be removed, or its id reused, with 200 | The database function counts inside the transaction (no cap). The fallback reads every holder page by page in id order (`listCustomRoleHolderRows`; it refuses past 100,000 rows rather than answer short). **Also fixed:** `GET /roles` `holderCount` had the same unpaged read and now uses the complete one | I-PG R3: 1,001 holders still counted and cleared. I: fallback with the only holder at row 1,002 → `ROLE_IN_USE`, then `ROLE_ID_HAS_HOLDERS` on reuse; GET count 1,002 + 1 (base fails all three) |
| **SR-D55-03** P2 | `activity.kind` hung only on a four-action list: an actorless entry, and `resource.resource_created`, read as `authored` | `system` whenever the actor is absent, and for `resource.resource_created` with or without an actor (brief CP-06 puts it in the technical view) | I (base fails) |
| **SR-D55-04** P2 | Kicking a departed member didn't give the promised `member_not_active`; several refusals had no `reason` | Kick (and mute) of a non-active member → `400 {reason:"member_not_active"}`. **Every** refusal on the moderate route carries a `reason` (C6-S2-GOV-ASSIGN lists them). RL001 → `409 {reason:"role_removed"}` | I + fixture `members.refused.not-active` (base fails) |

Contracts: C6-S2-GOV-ROLES (how it's enforced), C6-S2-GOV-ASSIGN (the reason list, `role_removed`), C6-S2-GOV-RANK, C6-S2-ACT; revision **S2-5**. Migration ledger: `migrations-stage2.md` #2 / #2r, with owner-run checks.

**Migration #2 is written and proven, NOT applied** (release only, under the owner's grant). It patches an authorization function, so it is **named separately for the owner's decision**. It does no backfill and no row rewrite at apply time. The API works in either deploy order: the fallback above keeps the same answers. *(Corrected in turn 7, iMac #805: that fallback wasn't atomic. Without #2 the API now refuses holder-clearing removals before any write, and the release order is #2 before the API; see `cp-r2-turn7.md`.)*

## 2. CP-09: disposable-database proofs

**New:** `tests/verseB6S2CommandPanelWritesPgProof.mjs`, 22/22. It runs the real route handlers against a disposable Postgres. The shared service-role client's `from`/`rpc` point at `pgRestSubset`, so every model runs its own query; only auth and rate-limit middleware are skipped. The database functions are the repository's live ones. Each write is followed by a fresh read.

| Row | Checks | Result |
|---|---|---|
| **LG-ALL-AUD-04** Leave (S10) | L1–L7 | The owner is refused with no write. A member leaves: membership `inactive`; persona dormant with `purge_after` = left + **exactly 30 days**, and the answer's `canRejoinBefore` is that stored value. Profile and settings are kept. A second Leave is refused with no write. The purge script's selection skips the persona on day 29 and takes it on day 31. Rejoining through the live `ensure_self_verse_identity_v1` returns **the same persona**, timer cleared |
| **LG-ALL-LIFE-01** Archive / restore (S23) | A1–A9 | A moderator is refused with no write. The owner archives: one column changes, everything else reads back identical, and one audit row is written. Enter afterwards is refused for the owner **and** a member with no write. The owner's archived list has it; a member's is empty. Restore → active, and the slug resolves again. A repeated restore is idempotent (`200 changed:false`, no write) |
| **LG-ALL-members-03/05** Roles PUT (DB function path) | R1–R6 | Unconfirmed removal → `409 ROLE_IN_USE`, nothing written. Confirmed removal → 200 `completed`, governance read back with other keys kept; the holder stays an active member, its `custom_role` cleared in place and the owner-only note kept. One audit row. `GET /roles` reads it back |

**Fact corrected (S23):** enter after archive answers **`400 "Invalid verse name"`**, not 404. The slug lookup excludes archived Verses, so the handler stops before its own 404 check (`cp-facts-code.md` S23 updated). Both mean "can't enter"; the client should word it as "This Verse is archived", not as a bad name.

**Existing disposable proofs, first run in Stage 2:**
- the add-on outlet (`serviceBindingOutletPgProof`, **LG-ALL-SVC-01**) 16/16;
- analytics coordinates 21/21; content events 15/15; moderation plane 15/15;
- the live leave/restore functions 10/10;
- the comments setting's table (**LG-ALL-HOME-03**) 6/6;
- channel grants 9/9;
- invite tokens (**LG-ALL-members-11**, **LG-C-recipe-04**) 7/7;
- W-2 25/25 and the resource integrity proof 44/44 (re-run; that proof uses the extended `pgRestSubset`).

The embedded-postgres proofs needed a library soname shim, which is proof-environment only. The two invite-link proofs that target the LIVE database were **not** run (forbidden).

**Helper change** (proof code only): `tests/helpers/pgRestSubset.mjs` gained `not.in`, a JSON-path `not.is.null`, `range`, a many-to-one embed through the single-column foreign key, and PostgREST's rpc shapes (JSON for `jsonb` arguments; a scalar or one composite is the value, a set an array).

## 3. Tests and baseline

Full record: `stage2/evidence/s2-r2-turn4-tests.txt`.
- **Governance:** 60/60. The same file on base `c00ed655` passes 50/60, and the 10 failing cases are exactly the new SR-D55 cases.
- **Role identity pgproof:** 15/15. **Panel writes pgproof:** 22/22.
- **Whole backend vitest:** **2665/2671**, the identical 6 inherited failures (2655/2661 last turn; +10 new tests).
- **Node contracts** identical to base:
  - Phase 6 39/39, authority 51/51, parity 7/7, matrix 6/6, operations 18/18, lifecycle authority 34/34;
  - the three inherited failures are the same lines on both: Phase 4's obsolete assertion, lifecycle read paths 13/14, the self-Verse identity regex.
- **Freeze** (android `01b9bddb` with this backend): **9603/9603**.
- **Legal:** re-bound `verseModel.js` and `verseService.js`; 4 inherited issues; `activationAllowed=false`.

## 4. For android (client)

1. **[SR-D55-04]** Word moderation refusals from `reason` (C6-S2-GOV-ASSIGN). On `409 role_removed`, reload roles and say "That role was just removed".
2. **[SR-D55-03]** Activity lists `activity.kind === "authored"` only; `system` entries go to the technical view.
3. **[S23]** After a confirmed archive, leave the Verse (O6). If enter answers 400 for an archived Verse, show the archived message, never "Invalid verse name".
4. **[S10]** The Leave copy ("kept for 30 days; rejoin within 30 days to get it back") is true in code and proven on a database. `canRejoinBefore` is the exact date.

## 5. Proposed register states

| ID | From → proposed |
|---|---|
| SR-D55-01, -02, -03, -04 | open → **source-fixed** (iMac re-review of this delta) |
| LG-ALL-members-03, -05 (roles save, delete a role) | SOURCE-WORKS → **WORKS on the server** (I-PG, route level); client styling stays (A) |
| LG-ALL-members-04 (id edit) | PARTIAL → server half **source-fixed** (atomic removal + reuse refusal); id lock is the client's |
| LG-ALL-AUD-04 Leave (members) | SOURCE-WORKS → **WORKS on the server** (I-PG, route level); mods' reach is the client's (A) |
| LG-ALL-LIFE-01 Archive | server path **proven** (I-PG, route level); the panel's PARTIAL stays (A, O6) |
| LG-ALL-SVC-01 add-ons | server outlet **proven** (I-PG 16/16, service level); phone reach is the client's |
| LG-ALL-HOME-03 comments, LG-ALL-members-11 / LG-C-recipe-04 invites | table / token behaviour **proven** (I-PG, database level); route level not run (§6) |
| LG-ALL-members-06 member actions | source-fixed (I, turn 2); timeouts through the live RPC on a database (role pgproof R4, R7); route level not run |

## 6. Limits

- Migration #2 (like #1) is **not applied**; it goes into the release proposal as an owner decision.
- **Route level not run:**
  - the comments toggle: its handler goes through Main's card loader (blocks, profile visibility, `or()` seat filters), outside the subset;
  - invites mint and revoke: contact guard and invite authority;
  - member actions on a database;
  - resource *create* on a database (edit, delete and the refusals are proven).
  Each has database-level or I evidence as listed.
- **Not exercised in the panel-writes proof:**
  - Leave's recommendation event and the archive notice to members: both are swallowed by design, and the answers are unaffected;
  - Leave's settings cleanup: no settings row was seeded.
- **Live facts stay for the owner's O16 direct session:**
  - S3 `writer_id`;
  - the W-1 admission state;
  - S9 (`verse_engagement_settings` live);
  - the purge cron's existence on Railway (S10's live half).
- Custom roles in resource packs: not reached this turn (named limit, unchanged).
- No production access; no deploy.

**Skills used** (Impeccable `08d5b470`, local kit, text only):
- *harden* › "Edge Cases & Boundary Conditions" › "Concurrent operations: … Handle race conditions". Decision: the removal and its holders are one transaction, proven with two real connections (R4–R6). A clear the database didn't acknowledge is reported as `uncleared`, never assumed.
- *clarify* › "Errors and permissions": an actionable error answers what failed, why, and how to recover, and doesn't put internal codes first. Decision: every refusal carries a `reason` the client words. `role_removed` says what happened (the role was just removed) and what to do (reload and choose again).

Validated by the governance test (base fails the new cases) and both pgproofs.
