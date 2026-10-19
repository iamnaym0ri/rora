# MAIN-B5 server unit 6: the iMac's review of c27eca4c (#359), R4 follow-up, R6, R7, R8, D2 proof, worker budget

**Branch:** `server/main-batch5`, on top of `c27eca4c`. One code commit and one documentation commit; the exact IDs are in the board handoff.
**Status:** consumable **server-source**, addressing every finding of review #359 ([review](https://raw.githubusercontent.com/iamnaym0ri/rora/5ae80bc5b6c3234a7b23c830ec72770220185823/docs/reports/main-batch5/ios/reviews/server-c27eca4c/review.md)). Nothing is deployed, migrated or installed. This report claims no review or owner acceptance.

**Retry note:** the first attempt of this task stopped at a usage limit with the R4 and R6 changes uncommitted in the worktree. The retry inspected them, re-ran their suites (29/29), and continued from them. Nothing had been pushed or posted.

Every regression below fails on the published code and passes with the fix. For R7 that check ran against the published D6 SQL.

| Finding | Fix | Regression |
|---|---|---|
| **R4 follow-up, P1:** anonymous share resolution (JSON and crawler) built content for a post in an outreach-draft Verse | One shared rule, `outreachHiddenVerseIds` (`mainPostAccess.js`), now used by the packet, the DM cards **and** `resolveShare`. Two checks apply it: a Verse post's own row before its payload is built, and every share type's built payload (like containment). The refusal is the same 404 a missing item gets, so the crawler falls back to the generic card. When the draft set can't be read, the guard's operator-owner fallback applies too. | `mainBatch5ShareAccess.test.mjs` "R4 follow-up" (3): the excluded Verse and the failed-read fallback each give 404 from the JSON resolver and the human entry, and only the generic card for the crawler, with no title, text or Verse. The control shows the same post resolving when nothing hides it. |
| **R6, P1:** a Spam Remove could close a CSAM report without preservation, including on a restricted subject with an open case | Before any effect, the decide route reads the **subject's** reports, moderation state and open cases (a failed read refuses). Then: any open CSAM report, restricted code or open case makes it a child-safety removal; a mod gets 403; the preservation is anchored on the oldest open CSAM report; a restricted subject with no CSAM report gets `409 child_safety_workflow_required` before any claim; an ordinary removal never closes a CSAM report, even one filed mid-removal. | `mainBatch5ChildSafety.test.mjs` "R6" (5): mod refused; admin via Spam runs audit → case → preservation under the CSAM report before closing either; preservation failure leaves both open; restricted plus open case without a CSAM report gives 409 with nothing changed; a CSAM report filed during an ordinary removal stays open and pinned. |
| **R7, P1:** D6 recorded a preservation after deletion had been authorized | `preserve_child_safety_report_subject_v1` reads the fence state that `touch_media_fence_v1` returns, under that row lock, plus the current `deleted_at`. If removal has begun it raises `preservation_object_removal_started`. The single call rolls back every row it wrote, earlier objects included, and leaves the in-flight removal untouched. The API maps it to `409 child_safety_preservation_incomplete`: nothing removed, nothing claimed. | D6 proof, 3 new checks (13/13 total): removal first, with a 2-object partial rollback leaving zero rows and the fence still `removing`; removal first concurrently (preservation waits on the fence, then refuses); preservation first concurrently (the removal waits, then is refused by the hold, nothing deleted). `mainBatch5ChildSafety.test.mjs` "R7": 409, nothing removed. |
| **R8, P2:** CSAM rows capped at 100, and none shown past the first ordinary page | The CSAM section has its own `childSafetyOffset`/`childSafetyLimit` (≤100) and `childSafetyPage`, and is returned on every ordinary page. The portal gives it its own pager (25/50/100). | `mainBatch5ChildSafety.test.mjs` "R8": 101 CSAM reports, all reached through 40-row pages, always above the ordinary rows; the limit is capped at 100; the filtered view reaches row 101. |
| **D2 runtime-role proof** | The check now uses **one persistent client**: `SET ROLE service_role`, then both v2 functions mutate, then the new column is read, with `current_user` asserted before and after; anon and authenticated are refused on the same client. The fixture's `service_role` has BYPASSRLS, matching the live role (read-only check: `service_role` t, anon and authenticated f). | D2 proof 10/10 ([log](evidence/d2-comment-receipts-pgproof-unit6.txt)) |
| **Worker budget wording** | The proposal states B4's 2.5 GiB reservation for 2/2 slots and B4's observed **0.1–0.3 GiB** remaining margin. Five files don't consume it (one object per job, the slots cap concurrency), but the margin is still thin and a watch item. No five-file load test was run. | [release-steps-draft.md](release-steps-draft.md) |

**Kept and still passing:** the packet and DM R4 fix, R1, R2 (the R2 claim-release test now injects a missing-subject failure, because a child-safety subject is refused before any claim), R3 and R5.

## Verification

- **B5 Vitest set:** 43 files, **927 tests pass** ([log](evidence/vitest-unit6.txt)).
  - Two existing tests were adjusted for the intended changes: the `recipePublicationShare` mock gained the new export, and the R2 test's failure injection changed as noted above.
- **`node:test`:** media review 15, portal mount 10, report escalation 2, report race 1 ([log](evidence/node-test-unit6.txt)).
- **Disposable PostgreSQL 17.6:** D6 **13/13** ([log](evidence/d6-child-safety-preservation-pgproof-unit6.txt)), D2 **10/10**. D5 and D7 SQL are unchanged.
- **Portal:** `ChildSafetyReports.jsx` and `ReportsScreen.jsx` compile (esbuild JSX). They go live only with A1.
- **Legal:** `privilegeRouter.js` and `repository.js` bindings refreshed; only the 4 inherited issues remain; `activationAllowed=false`.
- **SQL hashes:** D6 is now `b014c411b36ee55a2d80c70a1cd3e1f3504dff3101b1ebd355092a2993849738`. Every other SQL and verify-script hash is unchanged. The proposal is refreshed.

No production write; the only live read was the role flags, in a READ ONLY transaction.

## Open

- **iMac re-review** of this source.
- **Then** server-complete and assembly: A1 portal build, combined R and the final proposal.
- **Still unresolved and outside the Reports path:** the Verse-native owner hold-reason view in `verseArch/shared/verseMediaAdmission.js`.

## Addendum: the iMac's delta review of f7b06040 (#367)

| Finding | Fix | Regression (each fails on f7b06040) |
|---|---|---|
| **R6 follow-up, P1:** the subject-level check read the newest 500 reports and the first 20 cases, then filtered, so history could hide an open CSAM report or an open case | `repository.listUndecidedReportsForSubject` filters undecided status and CSAM reason codes in the query, then orders oldest first and limits to 1 (the anchor and proof of existence). `readOpenChildSafetyCases` excludes closed states in the query before its limit of 20. No cap was raised. Fail-closed reads, the decision claim and the exclusion that keeps ordinary removals from closing CSAM reports all stay. | `mainBatch5ChildSafety.test.mjs` "R6 follow-up: history boundaries" (3): an older open CSAM report under 500 newer resolved reports, for mod (403) and admin (preserved under it first); 20 closed cases then one assessing case (mod 403, admin 409 to the case). |
| **Release document, P2:** D6 wasn't labelled owner-approved | D6 is labelled **owner-approved sensitive** (CSAM option A, 2026-10-18) in the opening summary, the decision table, its migration row and its execution step. It is applied only under the owner's production grant, with rollback to Railway `19ff295a`, like D4 and D5. | [release-steps-draft.md](release-steps-draft.md) |

**Test changes:** two existing guard suites' hand-written query mocks gained `.not()` (`modMediaSafetyDecisionGuard`, `modMediaSafetyHeldMedia`); their assertions are unchanged.

**Evidence:**
- Affected suites: 20 files, **339 tests pass** ([log](evidence/vitest-unit7.txt)).
- Media review (node:test): 15/15 ([log](evidence/node-test-unit7.txt)).
- Legal: two bindings refreshed; only the 4 inherited issues remain.
- No SQL changed, so the proposal hashes are unchanged (D6 is still `b014c411…`).
