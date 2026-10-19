# MAIN-B5 server delta re-review — pass

Reviewed source: **`9eea9318f00346b9be91948c2ade088aab3550ae`**, fetched from origin. Scope is **`f7b06040..9eea9318`** (`003b6c20` code, `9eea9318` documentation), solely the remaining R6 history-boundary finding and D6 approval wording from [review #367](../server-f7b06040/review.md). Task `imac-review-server`, execution `imac-mve3i288-a0up3`, 2026-10-18 UTC.

**Verdict: review-pass on exact 9eea9318.** Both remaining findings are closed. No new issue was found in this bounded delta. Closed findings and unchanged evidence from the previous reviews are carried forward, not re-reviewed or rerun.

## R6 history boundaries — closed

[repository.js:692–705](https://github.com/iamnaym0ri/rora/blob/9eea9318f00346b9be91948c2ade088aab3550ae/backend-logic/moderationArch/moderation/repository.js#L692) adds `listUndecidedReportsForSubject`. Subject, undecided-status and supplied child-safety reason-code predicates now apply in the database before ordering and limiting. The new workflow requests only the oldest qualifying report as its preservation anchor, with ID as the deterministic ordering tie-breaker. The unrelated generic report-history query is unchanged.

[moderationDecisionGuard.js:71–86](https://github.com/iamnaym0ri/rora/blob/9eea9318f00346b9be91948c2ade088aab3550ae/backend-logic/moderationArch/privilege/moderationDecisionGuard.js#L71) excludes resolved and closed-no-escalation cases in the database before its existing limit. Its defensive result filter and fail-closed read error remain. [privilegeRouter.js:1888](https://github.com/iamnaym0ri/rora/blob/9eea9318f00346b9be91948c2ade088aab3550ae/backend-logic/moderationArch/privilege/privilegeRouter.js#L1888) consumes those filtered reads; no arbitrary history cap was increased. The decision claim, preservation-before-removal path and exclusion of CSAM reports from ordinary closure are unchanged.

The **same three fixture histories** from the previous iMac reproduction were rerun with safe-outcome assertions:

| Original bypass | Observed at 9eea9318 |
| --- | --- |
| Mod removes Spam while an older open CSAM report sits behind 500 newer resolved reports | **403 child_safety_restricted**; both reports remain open, subject stays visible, no audit/case/preservation/removal effect. |
| Admin removes through Spam with that same history | **200 through the safety workflow**; required audit, case creation and preservation under the older CSAM report occur in that order. At successful completion both reports are closed and the subject is removed; the existing preliminary report claim is retained. |
| Twenty closed cases precede one assessing case | **Mod 403**; admin control **409 child_safety_workflow_required**; report stays open, subject stays visible, no effect. |

These use the real router/repository over the isolated PostgREST fixture, including actual filter/order/limit behavior. [Fixture](history-boundaries.append.mjs), [runner](run-reproductions.mjs), [results](reproductions.txt). No real reports or media were involved.

## D6 approval wording — closed

The release draft now explicitly marks **D4, D5 and D6 as owner-approved sensitive steps**. D6 is consistent in the opening summary, decision table, detailed migration row and execution step. It retains owner/direct-session production execution only, never relay deployment, and API rollback to **Railway `19ff295a-51cc-42d3-bd3e-dcb0db29c360`**. This records the coordinator's existing approval guidance; this review grants no new production authority.

All **15 proposal SQL/verification hashes match**. The entire SQL tree is byte-identical to f7b06040, including D6 `b014c411b36ee55a2d80c70a1cd3e1f3504dff3101b1ebd355092a2993849738`. Previous SQL proofs therefore carry forward; no SQL proof was rerun. [Source/release audit](source-audit.json).

## Verification and boundaries

- **Three original history-boundary reproductions pass**; the generated suite's other tests were skipped by the `REVIEW` filter.
- **53/53 affected tests pass** across `mainBatch5ChildSafety`, `modMediaSafetyDecisionGuard` and `modMediaSafetyHeldMedia`. This includes the server's new regressions and the guards consuming the changed open-case query. [Log](affected-tests.txt).
- [Legal checker](legal.txt): only the four inherited readiness issues, no source-binding mismatch; activation remains false.
- Two-commit delta confirmed; SQL, native iOS and Verse-lane trees unchanged. Temporary generated fixture and dependency link removed; source checkout left clean.

This closes the remaining server review blockers from #359/#367. Earlier R1/R2/R3/R5 and packet/DM R4 closure comes from the [c27eca4c review](../server-c27eca4c/review.md); public-link R4f, R7, R8, D2 runtime proof and worker-budget closure comes from the [f7b06040 review](../server-f7b06040/review.md). Their stated limits remain in force.

No product source was authored, no app was built or installed, and no phone, production, real-social-action or shared-daemon operation occurred. This is an independent **server source pass**, not deployment verification, owner acceptance or a client/device pass. The client review remains separately blocked on USB availability. A1 portal assembly, final R/release proposal, owner production steps, deployment verification and both final installs remain later gates. The previously declared Verse-native owner hold-reason follow-up remains outside the Reports scope.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. Only the validated B5 source and this agent's isolated review checkout were used.

Next: server may declare `server-complete` bound to **9eea9318**, preserving the remaining client and release gates.
