# Feed Batch 3 — reviewed combined R12, awaiting production authorization

**HOLD: no Batch 3 installation yet.** Complete client/backend/SQL reviews pass and combined source integrity passes. The new SQL/API production grant and successful dependency receipt are still required. Both phones remain R11; production API remains S3. This supersedes earlier waiting-for-client/review statuses, not the deployment gate.

| Identity | Exact source |
| --- | --- |
| Combined R / revision | `8de78a8b100e91055ed02401c9864bdb53af21c2` / 12 |
| Complete C | `5d8e78da4ccc2918678b1d188a42be6913d9bd04` |
| Client publication | `106ee3eaf9c76431dc1c4465f943757751ffda08` |
| Root | `617da20b62e52fe179324703d13dc4a852dd1aad` |
| Frontend | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` |
| Backend | `42a5b36b0708e8428afd36fa468943a7db7401fe` |
| API source S | `79b56524cfd64e52d574a683a9f42fef4a7175e9` |
| Shared | `7e3ea32d9faaa120085a27c25d8c028efedbff0e` |
| Legal manifest blob | `4ee4794e795d1e3faf2fd4c29d11a68191247590` |
| Client review | `874a4f6ad24ebd4ed8c87194de2582aa7b65ac19` |
| Backend/SQL review | `eff70e901a3863460812113879075031f71336cd` |

Publication branch: `server/feed-batch3`. The actual merge preserves current server parent `6cf64d66ff7a945f02c99a13367f34a7d6db6a00` and exact complete C as parents. The final C root was independently reconstructed before assembly; older rejected/prepared roots were not reused. All five legal contributions are merged by path and all 306 bindings verify; activation remains false. Backend is exactly reviewed S, not C's older S3. Native/signing/dependency/deployment guards, unrelated settings and separate admin/website trees remain intact. [Assembly evidence](feed-batch3-release-evidence/assembly.json) records the checks. Unaffected runtime suites were carried, not repeated.

## One production authorization remains

The fully prepared [exact rollout proposal](feed-batch3-server/rollout.md) applies only SQL SHA-256 `164798eb6e3978567b017dcccf2d92f2e3c5162433e9a7bd85360d229fbff1c0` from S above, then Railway API `rora` from that same S. Service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`; environment `85b92c97-449a-42ec-9919-0be2d81e43b8`. No table/data rewrite, existing RPC replacement, environment, website, admin or unrelated deployment.

Fresh [read-only prerequisite evidence](feed-batch3-release-evidence/prerequisite-read.json) confirms the prior API deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4`, source S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, remains active/healthy and available for rollback; automatic API triggers are zero. Execution must verify actual database/catalog/runtime grants, protected trigger/settings integrity, new RPC through the API identity, exact deployed API source and bounded authorized affected reads. A failing API rollout restores that verified prior deployment while retaining additive functions/trigger and all data. A failing SQL transaction aborts before dependent API deployment.

The existing earlier source-specific grants do not cover this S or new SQL. Review explicitly supplies no production permission. One owner authorization for the concrete proposal is required; no further routine installation/readiness approval is needed afterward.

## Direct platform continuation after dependency receipt

Server will publish the successful dependency receipt and make this handoff operative. Android/iMac then build the same immutable R above, arrange fresh safe pauses without interrupting owner use, inspect all account/session/signing/draft/pending records including `mutation`, and install in place. Preserve every legitimate record; historical counts are not replacement-boundary evidence. Verify installed bytes, native connectivity and brief affected Search/comments/edit/reply/avatar/Share behavior; use isolated cases for failures/access loss and mutation retries. No live social test submissions, logout, storage clear or account switching. Publish independent receipts and cleanup; server reconciles both before claiming delivery.

Requirement states remain implementation/review PASS with installed observation and owner acceptance pending, except initial caret which remains unverified rather than source-fixed. Current-viewer production avatar rendering and eligible live share destinations still need bounded observation. Both original avatar assets exist and signed-gateway bytes decoded; anonymous owned-route 403 is not the same authorized rendering path. Loaded-reply pagination, best-effort post-commit hooks and Verse notification/Overview limitations carry. Preserve website/Aesthetic, automatic-deployment guards, Photo312/event1917, Video323/event1928 and closed recovery proof; never replay 0947aa67 or 20dcb1ce.

No owner retry yet. Both phones remain R11, and Batch 3 delivery is not complete.
