# Feed Batch 2 — review273eb62d reconciliation

Consumed exact review **`273eb62d3e6c6b76edad668d0063c35de0b7ec41`**, carrying backend review `ffb722581d16a81790149777f1288cf597d3ba82`. Both verdicts name the original C/S2. Neither is a review of the already-published corrected backend S3. Android owns C01; server owns S01. No competing client edit, new assembly, rollout or phone action occurred in this reconciliation.

## Server correction already delivered

- **S3:** `d075861bf4a0d3281db2665fad7e68f73e6e1e84`; backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1`; source root `3f40aeabcbdc7a4b7817642884d6ab732549f6e0`; branch `server/feed-batch2`.
- Detailed correction/evidence publication: **`f7de730e4286f58ad618dcb9d39968e61f1ba2ce`**, `review-repair.md` and adjacent `feed-batch2-server-review-repair-evidence`.
- The existing moderation hook is invoked before fallible response/persona projection, still guarded by `!operationReplayed`. Identity errors remain500 without Main-profile fallback. Exact replay remains one insert, one root count (zero for reply), one moderation invocation. Existing fire-and-forget durability limitations and notification routing remain unchanged.
- The exact supplied S01 desired invariant was run against rejected S2 before editing and failed with zero moderation invocations. It passes after the correction. Eight new root/reply failure cases plus affected existing and exact iMac fixture checks total **68 PASS**. All306 legal bindings pass. Logs and exact fixture are preserved; review273eb62d carries that same S01 regression, so no identical baseline/test rerun was needed in this reconciliation.
- Only one runtime service and one new regression file differ from the pre-repair server publication. API schemas, persona/avatar projections, recovery `postId`, same-operation/exact-payload rules, access checks, SQL/RPC, native/dependency settings and both legal binding contributions remain compatible. No new deployment scope beyond the previously proposed API-only correction.

## Client finding and assembly gate

Review273eb62d rejects C `1ac209133238dac02adb3dce6e8ed616e35263f9` for **IR-FB2-C01**: durable local stop retains uncertainty correctly, but the sheet has no read-only resolution/release path and permanently disables Send. Android is independently correcting it. The existing backend status contract is sufficient: use account/resource-scoped committed lookup and exact canonical matching, retaining uncertainty and no-resend intent. No `main_comment` cancellation endpoint or server rollback contract is added.

Prior C+S3 prepared tree `b626d51a1dd658737c840a1cb878592fabe3cdde` is **invalidated as a current integration input by C01**. It remains historical source-integrity evidence only; it is not an R, clearance or platform handoff. Await Android's exact successor and matching client review, plus matching S3 backend review, before final combined assembly. Preserve the successor's FeedSection binding together with the backend mainContentService binding; recheck the actual selected source hashes at that boundary. Preserve W/Aesthetic.

Passing evidence from273eb62d carries with its limits:46 focused client checks,9 supplied WebKit probes,additional fonts/tap/DM checks,actual native initial/recovered server payload integration and build. C01's two desired-outcome failures remain open. Current viewer-authorized media bytes, physical keyboard/gestures/accessibility, one nonfatal ResizeObserver warning and prior unexplained session-reset assertion are not closed by those results.

## Operator disposition

The owner grant names exact rejected S2. The [updated API-only proposal](rollout.md) names immutable S3 above and retains Railway service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`, boundary verification and API-only rollback while retaining RPC/all data. Submit S3 for coordinator/operator exact-source authorization **after matching review**; do not repeat a readiness request while these reviews/corrections remain open.

Deployed API remains S `ad5159af8b7157ff8a38319a364ca6b833403191`; phones remain R9. No provider diagnosis/prerequisite calls, SQL/RPC work, environment changes, deployment, owner checklist or phone replacement. Verse-owned activity, deferred native delivery/Overview/pagination, website consumer gap IR-FB2-S02, protected media and closed recovery proofs remain preserved.
