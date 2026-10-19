# MAIN-B5 bundled server review — changes required

Reviewed source: **`c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0`**, fetched from origin. Review covers the complete delta from the previously reviewed `bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16`, including publications `b4595f0a`, `795734ee`, `f9cbc636` and `c27eca4c`. Task `imac-review-server`, execution `imac-mvd6vsfb-h1jyp`, 2026-10-18 UTC.

**Verdict: changes-required.** The earlier atomic deduplication, decision-race, private-author and migration-lock findings are corrected. The packet/DM part of R4 is corrected, but public link resolution still bypasses that exclusion. Three additional child-safety issues are reproduced below. No implementation was changed in this review.

## Findings

### R4 follow-up — P1: public share resolution still exposes an excluded outreach draft

The packet endpoint and DM reconstruction now apply the outreach guard. However, [shareService.js:874](https://github.com/iamnaym0ri/rora/blob/c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0/backend-logic/shareArch/shareService.js#L874) still obtains a public Verse post through `accessiblePostReference`, which does not run that guard. It then builds the complete public payload. The new guarded fallback in `shareController.lockedLinkCard` only runs after resolution fails, so it cannot protect successful resolution.

**Isolated reproduction:** enable the real outreach guard for fixture Verse 303. `sharedVersePostAccess([3460], null)` correctly returns `unavailable/outreach_draft`. With exactly the same fixture rows, the real `resolveShare`, `GET /api/share/resolve/verse-post/3460`, and `GET /s/verse-post/3460?card=1` all succeed and expose `PUBLIC WORK`; both HTTP routes return 200. The service, public routers, read rule and guard are real; database tables and the unrelated containment service are isolated. [Fixture](share-link.append.mjs), [result](reproductions.txt).

**Required:** enforce outreach exclusion before building a successful anonymous share payload, including the failed-coordinate/operator-owner fallback. Cover both successful resolver paths and the generic fallback, through JSON and crawler routes. Keep the packet/DM fixes. This is a gap in the reviewed B5 share/link boundary; do not modify the Verse-lane guard itself.

### R6 — P1: removing an ordinary report can bypass child-safety preservation

[privilegeRouter.js:1895](https://github.com/iamnaym0ri/rora/blob/c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0/backend-logic/moderationArch/privilege/privilegeRouter.js#L1895) bases safety-operator admission and the preservation branch on the **selected report's** reason. At [line 1946](https://github.com/iamnaym0ri/rora/blob/c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0/backend-logic/moderationArch/privilege/privilegeRouter.js#L1946), only that boolean starts preservation. At line 1995, ordinary removal nevertheless resolves **all** reports for the subject, including CSAM reports.

**Isolated reproduction:** one post has open Spam and CSAM reports. Removing the Spam report as either mod or admin returns 200, removes the post and marks the CSAM report `resolved_action`, without opening a case or calling preservation. A third case starts with an already quarantined, `csam`-coded subject and an open child-safety case; admin removal through Spam still returns 200 without preservation. These use the real privilege router and removal path over the published isolated table fixture. [Fixture](child-safety.append.mjs), [result](reproductions.txt).

**Required:** make child-safety handling depend on authoritative subject state, its open reports and cases, before effects. Either route mixed-reason removal into the safety workflow or refuse it with an actionable response. Do not close the CSAM report through another reason before preservation succeeds. Include mixed reasons, existing restricted state/case and missing-preservation failures in regression tests, while retaining the report decision claim.

### R7 — P1: D6 reports preservation success after byte deletion has already been authorized

[D6 SQL:137](https://github.com/iamnaym0ri/rora/blob/c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0/backend-logic/scripts/sql/MAIN_B5_2026-10-18_child_safety_preservation.sql#L137) calls `touch_media_fence_v1` but ignores the returned fence state. It records the object and returns a preservation deadline even when the fence is already `removing` and the owned-media row has `deleted_at`. The new gate checks stop **future** removal claims, not a deletion already past its gate. [mediaInvalidation.js:42–54](https://github.com/iamnaym0ri/rora/blob/c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0/backend-logic/mediaArch/mediaInvalidation.js#L42) commits the removal RPC, then calls Storage without another preservation check.

**Disposable PostgreSQL reproduction:** an account-purge claim for a synthetic object's owner makes `begin_media_storage_removal_v1` return `removing`. Before the modeled Storage step, call the new preservation function for a CSAM report on that post. It succeeds with a one-year deadline; its snapshot explicitly contains `fence_state: removing` and non-null `deleted_at`. No Storage or real media was contacted. The SQL uses the published live fence/removal definitions and unmodified D6. [Additional proof](preservation-before.append.mjs), [result](pg-proofs.txt).

**Required:** treat an already removing/removed object as unavailable for guaranteed preservation, atomically under the shared fence, and fail closed before removal is presented as preserved; or provide an equally durable recovery protocol. Do not reset an in-flight fence and assume the already authorized network delete was cancelled. Preserve existing deletion authority and include both race orders plus rollback of a partial multi-object preservation. The current report must not claim that every successfully preserved original is protected for a year.

### R8 — P2: child-safety reports beyond the first 100 cannot be listed

[privilegeRouter.js:1547–1552](https://github.com/iamnaym0ri/rora/blob/c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0/backend-logic/moderationArch/privilege/privilegeRouter.js#L1547) always fetches the first 100 child-safety reports, excludes them all from the ordinary list, and returns no pinned rows when `offset > 0`. Neither the API nor `ChildSafetyReports` supplies a separate continuation.

**Isolated reproduction:** 101 open child-safety reports give `childSafetyCount: 101` but only 100 rows at offset 0; offset 100 returns no child-safety or ordinary rows. The filtered CSAM view has the same bound. [Fixture and result](child-safety.append.mjs).

**Required:** add bounded pagination/continuation for the separate child-safety queue and its portal control, preserving priority and exclusion from ordinary grouping. Test that every row remains reachable when the count exceeds one page.

## Earlier findings reconciled

| Finding at bf9bbc79 | Result at c27eca4c |
| --- | --- |
| R1, duplicate failure reports | **Fixed:** D3 partial unique index claims the account/operation at insertion; losing insert returns the winner. The concurrent controller regression and 5 disposable SQL checks pass. Automatic failure diagnostics remain strict and contain no member text/media. |
| R2, stale Remove overrides Keep | **Fixed for the reported race:** guarded `decideReports` claims before removal; a losing decision has no effect. Both race orders and failed-effect claim release pass. The existing audit path remains. This does not certify crash recovery between separate database calls. |
| R3, private author accepted without a seat | **Fixed:** the real access resolver retains the author privacy refusal before joinable classification. The real send-boundary regression returns 403 before message creation; eligible public sharing remains a passing control. |
| R4, excluded post packet | **Packet/DM fixed; public links incomplete:** known exclusion and coordinate-read failure with owner fallback pass for members/non-members. Public JSON/HTML reproduction above remains. |
| R5, incorrect migration-lock window | **Fixed:** D1 uses separate catalog and validation transactions. Disposable SQL proves enforcement after transaction 1 and an insert proceeding during transaction 2's validation lock. The release proposal says not to wrap the file in one transaction. |

## Other reviewed boundaries

- **Share membership and no-leak:** current member cards are reconstructed from authorized rows. Public-Verse members-only posts give join/preview identity without their content. Invite-only locks strip old snapshots and post/Verse coordinates. Held, contained, private-author and unavailable boundaries pass the scoped suites; R4 is the public-link exception above. Profile cards store references, re-read current visibility and withhold private banners. Profile recipient search reuses username matching and block/lifecycle exclusions; direct sending checks the recipient's messaging policy. Derived `*_post` saves now run post access checks.
- **C5-9.15/9.16:** HTML escaping, thumbnail selection, generic cards, canonical hosts, browser-copy URL and route contracts inspected. AASA places the `rora_web=1` exclusion before `/s/*`; app ID matches the iOS contribution. Assetlinks includes the installed Android signer. `git.deploymentEnabled:false` remains. Source/fixture verification does not establish deployed crawler behavior or live Universal Links; W1 and phone evidence remain required.
- **D2/C5-1.4:** operation identity includes the original body/params; keyed edits serialize with receipt insertion; profile creates use the existing receipt trigger; no keyed fallback to an unreceipted write. Replay and access-loss paths are tested. D2 SQL is limited to kinds, nullable columns, trigger and new service-role functions; existing table ACL/RLS stays. The published D2 proof's `db.query('SET ROLE ...')` uses a fresh connection per call, so that particular block does not independently prove a runtime-role mutation. Its privilege checks are valid; D5/D6 explicitly use persistent role-switched clients and do prove their runtime paths.
- **D4/C5-12:** identity-guarded Aesthetic-only update, idempotence and guarded rollback pass. Library placement is distinct from admission; Tech/Anime/Car move shelves without becoming public. New-user Aesthetic admission follows the actual public row. No production data was changed here.
- **D5/C5-14:** dormant function uses the lifecycle coordinate lock, refuses owner/banned/left identities, keeps persona data and removes the purge timer. Existing Leave behavior is intact. P2's optional bypass is passed only by reactivation and checks the caller's own dormant, unpurged persona; the existing restore function still rejects a banned membership. Published API and first-generation regressions plus 10 disposable SQL checks pass.
- **C5-6.7:** selected-CSAM flow does audit → case → preservation → removal, with claim release on failure. Root-only explicit reveal audits each byte request before serving and rechecks authority before response. Missing flag, lower tier, closed work and audit failure tests pass. D6 has RLS and no direct service-role/anon/authenticated table access; its limited status function is runtime-tested. Main owner views suppress restricted codes; no uploader notification was added to the removal path. R6–R8 are outstanding in this same feature. The server's declared Verse-native owner-code issue is outside this batch's Reports path and remains unresolved, not silently certified.
- **C5-11.6:** five staged files, slots 0–4, ordered fingerprints, stage authority, replay and 50,000,000-byte cap pass. D7 changes only 1–4 to 1–6 stages, accommodating five files plus the existing provider GIF; its 19-check native commit proof passes. The legacy multipart route remains unchanged; this review covers the B5 staged path. Worker code/config is unchanged. Five queued jobs do not change configured concurrency, but no five-file load/memory certification is claimed.
- **C5-2.2/C5-8.1/C5-15.8:** discover's ETag excludes trace ID; unchanged refresh tests return 304, and Predefined is accepted by the route. Title font uses one existing compiled-token helper for packets and membership payloads. Author markers remain tied to authoritative account/persona coordinates; profile comment visibility regression suite passes.

## Release proposal assessment

The source draft has a coherent staged order: portal **A1 committed into R before release**; D1–D3 and D5–D7 before B1; D4 with/after B1; W1 after B1; read-only deployment verification before final phone installation. The owner remains the production operator. D4/D5 approvals are recorded, and D6 stays separately identified as sensitive in the grant. Every one of the **15 SQL/verification hashes** printed in the proposal matches this source. [Audit](source-audit.json).

Rollback keeps widened schema and D6 evidence, returns API to Railway `19ff295a`, and uses the Vercel deployment recorded at preflight. D6's rollback refuses with evidence. First-generation dormant reactivation is unavailable under old R2, as implied by the draft's non-first-generation caveat; no phone rollback is proposed. The draft's “2.5 GiB headroom” wording should identify the worker budget reservation explicitly: B4's observed remaining margin is only **0.1–0.3 GiB** (`main-batch4/final-report.md:105`), already acknowledged as thin elsewhere in the draft. No config increase is authorized or needed merely to resolve that wording.

The proposal is **not ready for approval at this source** because R4/R6–R8 remain. Assembly must bind final R and its portal asset receipt, refresh changed SQL hashes, preserve legal activation=false and recheck live catalog/deployment drift. The portal has been reviewed as source; neither its new production bundle nor browser rendering was built/verified here. No live hosting/schema/deployment claim is made by this review.

## Independent verification

All test I/O was isolated. No production credentials or environment file was used; JavaScript fixtures used `SUPABASE_URL=http://127.0.0.1:9` and an inert fixture key.

| Evidence | Result |
| --- | --- |
| [B5 Vitest](vitest.txt) | 13 files / **103 passed** |
| [Adjacent changed-path Vitest](adjacent-tests.txt) | 9 files / **298 passed** (catalog, first generation, attachments, native reply and Profile/share boundaries) |
| [Node suites](node-tests.txt) | **79 passed** (media review, portal mount, chat limits, message safety) |
| [Additional HTTP/service reproductions](reproductions.txt) | **5 passed**, intentionally asserting the faulty behavior: public link exclusion, three mixed-report removal cases, pinned overflow |
| [Disposable SQL proofs](pg-proofs.txt) | **67 published checks passed** across D1–D7; **one additional bad-behavior reproduction passed** (D6 removal-first fence), 68 total |
| [Legal checker](legal.txt) | Only the four inherited readiness issues; no source-binding mismatch. Activation remains false. |
| [Release/source audit](source-audit.json) | 15 hashes match; deploy guard false; exact B5 baseline ancestry confirmed |

Local SQL used PostgreSQL **18.4 on macOS**, not the server's 17.6. The source proofs were run with only their disposable bootstrap replaced; the extra D6 case is retained separately. Published 17.6 evidence remains complementary. Every local cluster was stopped and removed. Test fixtures were removed from the source checkout afterwards. No new implementation tests or migrations were authored in backend territory.

Reproduce from the managed repository root with Node 22 and the exact source checkout containing its dependencies:

```sh
node docs/reports/main-batch5/ios/reviews/server-c27eca4c/run-reproductions.mjs /absolute/c27eca4c-checkout
node docs/reports/main-batch5/ios/reviews/server-c27eca4c/run-pg-proofs.mjs /absolute/c27eca4c-checkout
```

No app build, install, real social action, production read/write, deployment or shared daemon operation occurred. This review does not change `ios-complete` at `ec19d603`; later client/device checks remain separate.

VERSE-LANE FILES TOUCHED: none. Inspected the server's declared B5 dependency edits to `verseArch/shared/firstGenerationAdmission.js`, `legacyVerseCatalog.js`, `verseModel.js` and `verseService.js` without modifying them.

VERSE-LANE CONTACT: none. Only the validated B5 source was fetched and inspected; no Verse-lane branch, commit or worktree was used.

Next: server corrects R4/R6–R8 in one bundle, adds boundary regressions, refreshes the proposal and publishes a new exact server-source for re-review.
