# MAIN-B5 §14: what Deactivate does today (C5-14.1) and the proposal for dormant subaccounts (C5-14.2, sensitive)

Investigated 2026-10-18 by the server agent, read-only. The live database was read in READ ONLY transactions; nothing was changed.

**Update (server unit 5):** the owner approved P1–P4 on 2026-10-18 (~01:15Z), with P3 = no duration. It is implemented as contract **C5-14.2**, with migration **D5**: written, proven 10/10 on disposable PostgreSQL, not applied. See [unit-5 report](unit-5-dormant-csam-attachments.md). The proposal text below is kept as the record of what was approved.

## What Deactivate does today (B5-14.1)

**The path:** Overview → persona menu → **Deactivate** opens a prompt with a duration (default "7 days") and a reason. It sends `POST /rora/main/cockpit/deactivate { subaccountId, duration, reason }` (`rora-frontend/src/main/sections/OverviewSection.jsx:2854`) to `roraArch/mainController.js` (`/cockpit/deactivate`), which calls `cockpit.deactivateSubaccount` (`roraArch/contracts/subaccountCockpit.js:679`).

What happens depends on the persona:

| Persona | What actually happens | Evidence |
|---|---|---|
| **Self-Verse persona** (`verse_id` set, Verse not predefined) | Calls `deactivate_self_verse_identity_v1`, which is **the leave function**. It sets `deactivated_at`, sets **`purge_after = now + 30 days`**, stores `leave_reason` and sets the membership to `inactive`. It also clears default/pin and stores `acc_settings.deactivation { reason, duration }`. | Live `pg_get_functiondef(deactivate_self_verse_identity_v1)`; `subaccountCockpit.js:707–730`; `mainBatch5Deactivate.test.mjs` |
| **Predefined persona** (Aesthetic, Tech, Anime, Car) | Sets `deactivated_at` only, with no purge timer, and clears default/pin. | `subaccountCockpit.js:733–745`; test |
| **A Verse the user owns** | Refused in code (`VERSE_OWNER_CANNOT_LEAVE`), **but the route answered `500 "Failed to deactivate subaccount"`**. | `subaccountCockpit.js:714–718`, the old route catch |
| **Someone else's or a missing persona** | The update matched nothing and the route **answered `{ success: true }`**. | `subaccountCockpit.js` (`existing` null) |

**Does it work as intended?** No, in four ways:
1. **It's a leave, not a dormancy.** A deactivated self-Verse persona carries a 30-day purge timer. `scripts/purgeVerseSubaccounts.js` (run manually; there is no scheduler) scrubs every persona whose timer has passed: `profiledata` and `acc_settings` are emptied and `purged_at` set. That can't be undone.
2. **The duration does nothing.** "7 days" is only recorded. Nothing reactivates the persona when it ends.
3. **Reactivation is blocked for the first-generation Verses.** `/cockpit/reactivate` calls `assertFirstGenerationSelfJoin`. A deactivated persona no longer counts as existing access (`hasExistingFirstGenerationAccess` requires `deactivated_at IS NULL`), so restoring a Tech, Anime or Car persona answers `403 VERSE_INVITE_ONLY`. Aesthetic was blocked the same way until B5-12.2: it becomes reactivatable once its row is public (C5-12).
4. **Refusals weren't truthful:** the owner refusal was a 500, and a foreign persona returned success. **Fixed in this unit (C5-14.3)** below.

**"No longer appears in the Verse":** this does hold.
- For self-Verses, the membership becomes `inactive`. The read rule's seat (`viewerSeatPersona`), participation and comment author projection then treat the persona as a non-member (comments show "Former member").
- Predefined personas with `deactivated_at` are excluded from every seat read (`deactivated_at IS NULL` filters in `mainPostAccess` and `contentDeliveryService`).

**Live data** (2026-10-18, counts only):

| Measure | Count |
|---|---|
| Personas | 135 |
| Currently deactivated, not purged | 2: one `aesthetics` and one `anime`. Both have purge timers already past and neither has the cockpit marker, so they came from the leave flow, not the Overview. |
| Purged | 0 |
| Owned seats | 76 |
| Owners whose active membership has `role: "owner"` | 76 of 76 |

## Implemented now: C5-14.3, the server side

| Case | Response |
|---|---|
| An owned Verse | `POST /rora/main/cockpit/deactivate` answers **`403 { code: "verse_owner_cannot_deactivate" }`** and changes nothing |
| A persona that isn't the caller's, or is missing | **`404 { code: "subaccount_not_found" }`** |
| Other failures | Still `500` |

The client hides the option where the cockpit row has `role: "owner"` (android, B5-14.3). Evidence: `tests/mainBatch5Deactivate.test.mjs`, 4 tests.

## Proposal: dormant, reversible subaccounts (B5-14.2, SENSITIVE, not implemented or applied)

**Intent:** Deactivate makes the user's own Verse persona **dormant**. It no longer appears in that Verse until the user reactivates it. It is reversible, never offered for Verses the user owns, and the server enforces that.

**Proposed changes, for the owner to approve as one decision:**

| # | Change | Where | Risk |
|---|---|---|---|
| P1 | Deactivate stops using the leave function for self-Verse personas. A new function, `set_self_verse_identity_dormant_v1(p_user_id, p_verse_id, p_reason)`, does the same as `deactivate_self_verse_identity_v1` (advisory lock, membership `inactive`, `deactivated_at`) but sets **no** `purge_after`, and records `acc_settings.deactivation.mode = 'dormant'`. **Leave keeps its 30-day purge.** | A new migration, plus `subaccountCockpit.deactivateSubaccount` | Persona lifecycle (AGENTS.md sensitive). A new function; no change to existing rows, RLS or grants. |
| P2 | Reactivate restores a **dormant** persona of a first-generation Verse. `hasExistingFirstGenerationAccess` would also accept the caller's own dormant, unpurged persona; today restoring a Tech, Anime or Car persona is impossible. | `verseArch/shared/firstGenerationAdmission.js` (Verse-lane, minimal; would be declared) | It widens an admission guard to exactly one case: the user's own persona that they made dormant. |
| P3 | Deactivate stops asking for a duration: dormant until the user reactivates. The alternative (auto-reactivation after the duration) needs a scheduled job, and none exists for personas today. | Client (android); the server keeps accepting and ignoring `duration` | UX change; an owner choice |
| P4 | The two existing deactivated personas with overdue purge timers are left alone. They came from the leave flow, which B5 doesn't change, and the purge script has not run. | — | None |

**Verification for P1–P2 (if approved):**
- disposable-Postgres proof of the dormant function: no purge timer, membership inactive, reactivation through `ensure_self_verse_identity_v1`;
- the purge script ignores dormant personas because they have no `purge_after`;
- route tests: deactivate, then reactivate, for self-Verse and predefined personas.

**Rollback:** redeploy the previous backend. The new function can stay; dormant personas would then be reactivatable through the existing path for non-first-generation Verses.

**Owner decision (2026-10-18):** P1–P4 approved, P3 = no duration. Implemented in unit 5 (C5-14.2, D5).
