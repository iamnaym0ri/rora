# VERSE-B6S2 revision 2: server turn 10 (26 Oct 2026)

Task `server-continue-after-source` after server-source `ee289ddc` (#821). Turn 9 was the round-contract on android increment 1 (`round-contract-inc1-4c74528c.md`, changes-required). Coordinator scope for this turn:
1. CP04-AUTH-ANALYTICS-01, by the coordinator's decision;
2. the CP-09 write-proof inventory;
3. any iMac findings on `ee289ddc` that arrive by directive. **None arrived;** nothing to address.

Contracts: revision **S2-10**. Branch `server/verse-b6-s2`; commit: see the handoff.

## 1. CP04-AUTH-ANALYTICS-01: the analytics summaries are `verse.analytics.view`

**Decision** (coordinator, under O15: each Insights part is gated by its own permission). Gate the summaries on `verse.analytics.view`. If any built-in role gained or lost access, change nothing and ask the owner instead.

**Result: no built-in role changes, so the change is made.** `moderationRoutes.js`: `canViewAnalytics` (`can(actor, verse.analytics.view)`) gates `GET /verses/:id/analytics/summary` and `GET …/channels/:channelId/analytics`. A refusal is `403 {code:"ANALYTICS_VIEW_REQUIRED", reason:"not_authorized"}`. The report queue keeps the review gate.

| Who | before | after |
|---|---|---|
| owner | 200 | 200 |
| mod (built-in) | 200 | 200 |
| member (built-in) | 403 | 403 |
| not a member | 403 | 403 |
| custom role: review, no analytics | **200** | **403** |
| custom role: analytics, no review | **403** | **200** |

**The same in Reader, Channel Hub and Showcase:** the gate reads the actor, not the recipe.

**Proof (I).** Six tests in `verseB6S2Governance.test.mjs`:
- **Every role spelling × status:** for every built-in role spelling and alias (including withdrawn ones, an unknown and an empty one) in each status, and for the canonical owner, the old and new gates agree in every case.
- **Real routes:** both routes in three recipes.
- **Control:** the review-only role keeps the queue.
- **Fixture:** `analytics.refused.permission`.
- **Base `ee289ddc`:** fails the four route and fixture tests. There the review-only role reads analytics and the analytics-only role is refused; the built-in rows are identical.

**For android (client finding, CP04-AUTH-ANALYTICS-01 client half).**
- **The client gates still check review.** `channelHubCommands.js` (`stats:channel-activity`, `stats:verse-overview`: `isMod = can(actor, MODERATION_REVIEW)`) and `ChannelActivityPage.jsx` (`allowed = can(actor, MODERATION_REVIEW)`). Gate them on `VERSE_CAPABILITY.ANALYTICS_VIEW`.
- **Built-in tiers:** unchanged either way, so the freeze is unaffected (9603/9603 on `4c74528c`).
- **Custom roles:** with the client unchanged, a review-only role sees the stats rows and gets `403 ANALYTICS_VIEW_REQUIRED`, and an analytics-only role doesn't see them.
- **Shared authority file:** the `authority` note of `verse.analytics.view` ("canonical owner or active mod/moderator") is true for built-in roles. Change it with the next coordinated edit of both copies, together with the two labels from S2-9.

## 2. CP-09 write-proof inventory

Full table: `stage2/server/cp09-write-proof-inventory.md`. The register has **37 SOURCE-WORKS rows: 20 writes, 17 reads or navigation.**

**New write-then-fresh-read proofs (disposable Postgres).** Panel-writes **58/58** (+20) and resource integrity **53/53** (+6):

| Register ID | New proof |
|---|---|
| LG-ALL-members-06 | **M5–M7**: end a timeout, ban with an owner note, unban, each read back on the membership |
| LG-ALL-members-10 | **F1–F2**: a member reports a member through the route; the duplicate is one row |
| LG-C-recipe-01 | **C1–C7**: room create and rename; channel create, stamped owner-created; policy change; refusals by field and by role; channel archive; last-public-room refusal, then a real room archive |
| LG-ALL-SETUP-03 | **P1–P3**: an owner pin through the shared chat authority; moderator and empty-pin refusals; unpin |
| LG-ALL-SETUP-01 | **S1–S3**: a declared task completes; a repeat is one row; undeclared and member refused |
| LG-ALL-res-06 | **P8**: archive reads back and leaves the member's list |
| LG-ALL-res-09 | **P9**: a member reports a resource; report, snapshot action and duplicate read back |
| LG-C-mod-03 | **P10**: decide with `remove_target` (resource removed, gone from the list), then `restore_target` (`replayed` for the report, resource clean) |

**Already covered, rerun this turn:**
- Reader works 13/13; Showcase works 26/26;
- Hub profile 18/18; Design Studio 10/10 and 8/8;
- Config Core 134/134; service outlet 16/16;
- role identity 15/15; invite tokens 7/7; channel grants (node:test 1/1).

**Still not database-proven (named in the inventory):**
- LG-ALL-design-02: the search-image **upload** (storage plus admission);
- LG-ALL-design-05/06: the **route** that builds the Config Core mutation (its write is database-proven).

No proof exposed a product defect. The six first-run failures were my own proof code.

## 3. Tests

Full record: `stage2/evidence/s2-r2-turn10-tests.txt`.
- **Whole backend vitest: 2743/2749,** the same 6 inherited failures (+6 new).
- **Node contracts:** Phase 6 39/39, confirmation 31/31, authority 51/51, parity 7/7, matrix 6/6, operations 18/18.
- **Freeze** on android `4c74528c`: **9603/9603**.
- **Legal:** no bound file changed; 4 inherited issues; `activationAllowed=false`.

## 4. Proposed register states

| ID | From → proposed |
|---|---|
| CP04-AUTH-ANALYTICS-01 | reported → **source-fixed** (server); the client half → android |
| LG-ALL-members-06, -10; LG-C-recipe-01; LG-ALL-SETUP-01, -03; LG-ALL-res-06, -09; LG-C-mod-03 | SW → **server write proven (I-PG)**; phone reach, receipt and Back stay with android and the iMac |
| LG-ALL-design-02, -05, -06 | SW → server write **partly proven** (named gaps) |

## 5. Limits

- No production access; no deploy; migrations #1–#3 not applied.
- Table shapes for rooms, channels, pins and setup tasks come from the models' column lists, not the live catalog.
- The iMac's review of `ee289ddc` has not arrived.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions" › "Permission boundaries": prove both sides of a gate. Decision: an exhaustive old-versus-new gate equality over every role spelling and status before changing the gate, plus a negative control.
- *clarify* › "Errors and permissions": the refusal names the missing permission (`ANALYTICS_VIEW_REQUIRED`), not a role.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
