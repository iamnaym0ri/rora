# MAIN-B5 server delta review — changes required

Reviewed source: **`f7b06040e4f37bc83d2a23020fb04110c694c9ff`**, fetched from origin. Scope is only `c27eca4c..f7b06040` (`e87b446b` code, `f7b06040` documentation), against review #359. Task `imac-review-server`, execution `imac-mve345q9-q6bkw`, 2026-10-18 UTC. Unchanged evidence carries forward from the [c27eca4c review](../server-c27eca4c/review.md).

**Verdict: changes-required.** R4f, R7, R8, the D2 runtime-role proof and worker-budget wording are corrected. R6 works for the original small fixtures but still permits removal without preservation when relevant reports or cases lie beyond its read limits. The release draft also needs to reflect the coordinator's current D6 approval status.

## Findings still open

### R6 follow-up — P1: limited history reads can miss an open child-safety report or case

The new [readChildSafetyWorkflow, privilegeRouter.js:1888–1897](https://github.com/iamnaym0ri/rora/blob/f7b06040e4f37bc83d2a23020fb04110c694c9ff/backend-logic/moderationArch/privilege/privilegeRouter.js#L1888) calls `listReportsForSubject(..., { limit: 500 })` and **then** filters for undecided child-safety reports. [repository.js:694–704](https://github.com/iamnaym0ri/rora/blob/f7b06040e4f37bc83d2a23020fb04110c694c9ff/backend-logic/moderationArch/moderation/repository.js#L694) orders all reasons and statuses newest first, without filtering before the limit. A long resolved-report history can therefore conceal an open CSAM report from the removal decision.

The new workflow also relies on the existing [readOpenChildSafetyCases, moderationDecisionGuard.js:71–84](https://github.com/iamnaym0ri/rora/blob/f7b06040e4f37bc83d2a23020fb04110c694c9ff/backend-logic/moderationArch/privilege/moderationDecisionGuard.js#L71). That helper similarly limits to 20 cases before filtering closed ones. This is not a review of unrelated case behavior: it is a second incomplete input to the new R6 subject-level removal check. The schema allows multiple closed cases plus one open case; its unique index covers only open cases (`MEDIA_SAFETY_2026-10-06_13_child_safety.sql:96`).

**Three isolated reproductions against the real router/repository:**

- Starting from the published Spam + open-CSAM fixture, add 500 newer **resolved ordinary reports**. Removing Spam as **mod** returns 200, removes the subject and makes no preservation call.
- The same fixture as **admin** also removes without preservation. The new exclusion correctly leaves the CSAM report open, but that does not preserve the original before removal.
- With only the Spam report, visible subject state, 20 closed cases followed by one open `assessing` case, **mod** removal also returns 200 without preservation. The open case is still present afterwards.

These are fixture rows only, using the source's in-memory PostgREST implementation with real `.limit()` behavior. No real report, content or media was created. [Fixtures](child-safety.append.mjs), [results](reproductions.txt).

**Required:** filter relevant reason codes and undecided statuses in the database before limiting the preservation anchor query; likewise filter closed case states before limiting the open-case query, or use an authoritative existence query. A bounded result is appropriate after the eligibility predicate. Do not solve this by increasing the arbitrary history caps. Keep fail-closed read errors, the decision claim, and the exclusion that prevents ordinary removal from closing a later CSAM report. Add regressions for both history boundaries.

### Release-document mismatch — P2: D6 is not labeled owner-approved

The current task explicitly requires D4, D5 and D6 to remain listed as **owner-approved sensitive steps**. [release-steps-draft.md:3–12](https://github.com/iamnaym0ri/rora/blob/f7b06040e4f37bc83d2a23020fb04110c694c9ff/docs/reports/main-batch5/server/release-steps-draft.md#L3) explicitly labels only D4 and D5 approved. D6 is labeled sensitive, says the owner chose option A, and places applying it in the grant; it does not carry the requested approval status. The detailed D6 row and execution step also omit that label.

**Required:** reconcile the draft with the coordinator's current approval guidance, including the opening decision summary and D6 row. Keep actual production execution with the owner/direct-session release grant. No renewed owner question is needed in this review, and no approval to execute through the relay is implied. This is a reporting correction, separate from the R6 implementation blocker.

## Disposition of each requested item

| Item from #359 | Result at f7b06040 |
| --- | --- |
| **R4f — public outreach exclusion** | **Closed.** Public resolution now invokes the shared `outreachHiddenVerseIds` both before building a Verse-post payload and on the built result. Original fixture now rejects anonymous JSON with 404 and gives the crawler a generic card without post text. Published tests cover failed draft-coordinate reads with operator-owner fallback, human entry, and readable controls. Packet/DM behavior remains covered by the same affected suite. |
| **R6 — mixed-report preservation** | **Partially fixed, still open.** The original mod/admin/restricted-state fixtures now enforce the safety workflow, preservation anchors on the CSAM report, failure restores the claim, and ordinary removal excludes CSAM reports from closure. The history-cap bypasses above still violate the subject-level rule. |
| **R7 — deletion-first fence** | **Closed for the reported race.** D6 reads the fence state under the shared row lock, then checks current `deleted_at`. Non-live/deleted objects raise `preservation_object_removal_started`, rolling back partial preservation. Original reproduction now refuses with zero snapshot rows. Published concurrent proofs pass for removal-first and preservation-first, plus two-object rollback. The route returns 409 with the report claim restored and no removal on this failure. |
| **R8 — queue beyond 100** | **Closed.** Independent bounded `childSafetyOffset`/`childSafetyLimit` and `childSafetyPage` keep all 101 fixture reports reachable, including when the ordinary page is beyond zero. Portal state, request parameters, filter reset and its separate `Paginator` are connected. This is source/fixture verification; no new portal build or browser rendering is claimed. |
| **D2 runtime-role proof** | **Closed.** One persistent client executes `SET ROLE service_role`, asserts `current_user`, mutates through both v2 functions, reads the new column, and checks the role again. Anon/authenticated are refused. Independently passed on local PostgreSQL; the source fixture now uses BYPASSRLS consistent with the server's supplied read-only role evidence. No live role check was repeated here. |
| **Worker budget** | **Closed as documentation.** The draft distinguishes the approximately 2.5 GiB reservation from B4's remaining 0.1–0.3 GiB margin, preserves 2/2 slots and 50,000,000 bytes per file, and labels the result arithmetic rather than a five-file load measurement. No worker configuration change is proposed or tested. |
| **Release approval/rollback** | **Partial.** D4/D5 approval labels and API rollback to Railway `19ff295a-51cc-42d3-bd3e-dcb0db29c360` are retained. D6 approval wording needs the correction above. All 15 SQL/verification hashes match, including revised D6 `b014c411b36ee55a2d80c70a1cd3e1f3504dff3101b1ebd355092a2993849738`. |

## Independent verification and limits

The [5ae80bc5 review harness](../server-c27eca4c/run-reproductions.mjs) was retained as the starting point, pinned to the new exact source, and updated to assert the corrected original behavior. Only affected fixtures were rerun:

| Evidence | Result |
| --- | --- |
| [Affected source Vitest suites](affected-tests.txt) | **4 files / 62 passed**: `mainBatch5ChildSafety`, `mainBatch5ShareAccess`, `mainBatch5Reports`, `recipePublicationShare`. |
| [Independent HTTP/service fixtures](reproductions.txt) | **8 passed**: five original-boundary closure checks and three tests intentionally asserting the remaining R6 bypasses. Other generated-suite tests were skipped by the `REVIEW` filter. |
| [Disposable PostgreSQL](pg-proofs.txt) | **D2 10/10**, **D6 13/13 published checks**, plus the original R7 fixture now expecting refusal (**24 total**). |
| [Source/release audit](source-audit.json) | 15 hashes match, D4/D5 labels present, D6 label absent, rollback target retained, native tree unchanged. |
| [Legal checker](legal.txt) | Four inherited readiness issues only; no source-binding mismatch. Activation remains false. |

JavaScript used isolated fixture database adapters and loopback-only placeholder configuration. SQL used **PostgreSQL 18.4 on macOS** with only the published disposable bootstrap replaced; the server's supplied 17.6 results remain separate evidence. The two clusters were stopped and removed. No existing migration was applied to production; no new migration or product implementation was authored.

Reproduce from this managed repository using Node 22 and the exact source checkout with its dependencies:

```sh
node docs/reports/main-batch5/ios/reviews/server-f7b06040/run-reproductions.mjs /absolute/f7b06040-checkout
node docs/reports/main-batch5/ios/reviews/server-f7b06040/run-pg-proofs.mjs /absolute/f7b06040-checkout
```

No phone work, build, install, production read/write, real social action or shared-daemon operation occurred. Unchanged areas were not re-reviewed. Native completion/review remains bound to `ec19d603`; client candidate `b6cead55` is a separate review task. Portal A1, the owner's release grant, deployed verification and final device evidence remain later gates.

VERSE-LANE FILES TOUCHED: none. The reviewed delta changes no Verse-lane file; the outreach guard itself is unchanged.

VERSE-LANE CONTACT: none. Only the validated B5 source and this agent's isolated review checkout were used.

Next: server corrects R6's report/case eligibility queries and D6 approval wording, adds the three history-boundary regressions, and publishes one exact source for a bounded re-review.
