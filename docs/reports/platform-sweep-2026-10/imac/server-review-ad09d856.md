# Release 2.2.3 server delta review — ad09d856

**Verdict: CHANGES REQUIRED — PS-TEST-API-738, a scheduler-test completion race that fails exact-head CI.** The corrections for **PS-SEC-API-737, PS-FUNC-API-735 and PS-FUNC-API-736** pass independent regressions and remain accepted. The expanded **PS-SEC-API-071** reader audit and its additional corrections are also accepted within the scope below. Those product findings move to **fixed-unverified**, pending the granted release and live/phone evidence.

PLATFORM-SWEEP r3 / `imac-review-server`, execution `imac-mvz1r4o9-gwvjs`, input #1793 (`1a9d9399-5ab8-4603-92e5-c398a6faebb2`). Exact source fetched from origin: **ad09d85645d098d7c17944c81ba625fc9da0c48d**, `server/platform-sweep-22`. Reviewed **c7b10e88dfc615594275e44d7a9b71b4baeb92ce..ad09d85645d098d7c17944c81ba625fc9da0c48d** only, plus the requested sibling-audit cross-check. #1772, #1780 and #1791 accepted facets carry, including 734, the earlier pool correction and migrations 28/29. Start-of-turn check confirmed this exact delta had not already been reviewed. The five inherited untracked entries were preserved.

## Required correction: PS-TEST-API-738 (P2)

Exact-head CI **Backend Vitest (whole suite)**, run `41419503370`, job `125191381282`, fails `essentialScheduler.test.mjs:31:145`: **expected null to be truthy**. The run finishes with **272/273 files and 3949/3950 tests passing**. This is outside the coordinator's client-binding exceptions and blocks this source's review pass.

The changed test waits at line 28 only until `runs === 2`. Its synthetic job increments `runs` at line 20 **before** its asynchronous work finishes. The real scheduler then still has to await that work and persist the `succeeded` lease transition (`accountLifecycleScheduler.js:70–73`). The next test query can therefore observe the second claim but a null `last_succeeded_at`, exactly the CI failure. This is a test synchronization defect; no production scheduler failure is established.

An independent fixture executes the actual scheduler with a deferred synthetic job and mocked durable lease. It deterministically proves `runs === 2` while `last_succeeded_at` remains null; after the job resolves, the completion transition appears. Result: **1/1** (`scheduler-boundary.txt`, `scheduler-boundary-run.txt`). The CI failure itself uses disposable PostgreSQL.

**Required:** bound the wait on the durable completion predicate or an explicitly awaited success transition, not merely job start. Retain the two-run, minimum-backoff, cleared-failure, next-due, claim-exclusion and grants assertions. Keep cleanup after in-flight fixture work has settled. Publish a new source with the focused test and exact-head whole-suite CI green; do not skip the assertion, weaken the gate or rely on rerunning this race until it happens to pass. This is server-owned test work and needs no owner action. Carry all accepted product facets below.

## Accepted corrections

**737 / 071, ASVS 5.0.0 Level 2 authorization:** Overview board ownership now admits the board, not every saved post. `subaccountContentService.js:32` flattens previews with private board-position Symbols, calls `readPostItemsWithAuthority`, then restores board positions and strips the Symbols. At `verseService.js:17565`, the wrapper applies the canonical post reader and actual-owner projection before lifecycle, contact and account privacy. Post-row ownership determines which items reach `projectOwnPosts`; foreign items do not receive a manufactured owner identity. The viewer persona query includes `acc_settings` for its follow graph.

All four previous real-handler regressions pass: another author's held, Only-me, removed and blocked post is absent from the board owner's response. New independent cases prove private-author denial until mutual following, block denial after that grant, deleted-post omission while the saved association remains, four failed lookup boundaries, and forged item ownership. Duplicate own removed previews remain on both original boards with no Symbol exposed. No claim here concerns media-byte authorization.

**735, owner rule #286:** Overview's `verse.feed.recent` resolver receives the authenticated user ID from both callers, and its own posts use the same `projectOwnPosts` as the persona list. The `contentType=posts` branch and genuine own board previews do likewise. The three previous regressions now show the generic removal notice with no original caption, media array or `mediaUrl`. Permitted own holds remain intact. The owner-only 403 checks remain. Overview poll's existing efficiency/import contract passes 13/13.

**736, owner rule #286:** `recipePublicationRead.js` retains a quarantined row only after the moderation filter has returned the author's `under_review_notice` or `own_content` view. Removed/stripped content remains absent, including recipe metadata that could otherwise become prose. Independent shared-helper tests cover automated and human holds, other and anonymous viewers, a subsequent removal, and moderation lookup failure. Source inspection confirms Reader and Showcase work/list/saved paths retain their membership, Verse, visibility and lifecycle checks around this helper. This is shared-helper and call-site evidence, not a new full recipe handler or physical rendering certification.

## 071 sibling audit cross-check

The server's section 11.4 now identifies the newly found reader gaps instead of describing them as clean. I checked the route registrations, the listed data sources and all four `fetchFeedCandidates` call sites. No additional 071 defect was found in this scoped cross-check.

| Reader family | Review evidence and limit |
|---|---|
| Ranked feed and Post Focus | Candidate rows now pass `readPostItemsForViewer` before lifecycle/contact/privacy. Real-handler tests retain readable public/member posts and deny other-member owner-only/archived posts; non-member, blocked and lookup-error negatives pass. Existing author-held fallback carries. |
| Related strip, trending, emergent candidates | All candidate consumers apply the reader rule. Emergent candidates also gain the lifecycle/contact/privacy pass. Independent handler runs exercise related and Explore with candidates present, adequate synthetic trending supply, and blocked authors. Feature/provider supply is mocked; no ranking-quality or live SQL claim. |
| Post Focus board matches | Reader rule runs before returning matches. Independent self-Verse owner-only target answers 404 to an ordinary member. |
| Aesthetic post by ID | Canonical reader check precedes the existing moderation and age filter. Source fixtures prove predefined Only-me/followers/held denial and allowed author/public controls. |
| Watch page | New reader and age checks deny held, removed and Only-me reads. Allowed reads still fail due to the separately disclosed **072** bug; the test's “not 404” assertion does not prove functional success. |
| Legacy Main `/rora/main/posts` | Verse rows now pass `visiblePostReferences` before ranking/moderation. Four real-handler tests prove wiring, ordering and failure handling with the authority itself mocked. Its underlying Main-side Verse authority is inspected and unchanged. |
| Overview boards/posts/panel | Real handler and model queries exercised as above; the board-list panel returns board metadata, not saved post bodies. |
| Persona list/count, native boards/saved, pool/tracker | Accepted #1780/#1791 facets carry. The prior independent tests run unchanged against this source and pass. Tracker remains call-site evidence. |
| Reader/Showcase and Look Into targets | Inspected Reader `fetchReaderWorkRow`, Showcase `fetchWorkRow`, list/saved call sites and discussion work delegation: Verse/visibility authority still precedes or surrounds publication projection. 736 shared-helper correction accepted. |
| Main content, profile, joined feed, packet/shared-post and saved | Spot-checked `mainContentService`, `profileMainPostsService`, `contentDeliveryService` and `savedContentService`: existing audience/read filters or `visiblePostReferences`/`sharedVersePostAccess` remain. Main profile posts use the Main-content model and explicit owner/viewer projection. |
| Main profile activity | Route retains block/profile/field gates and passes the viewer to Verse/friend activity services; post references use existing read authority. No new full activity-handler execution. |
| Discovery/seed/activity/search routes described as non-post readers | Source inventory distinguishes curated seed assets, taste data, people, Verses and own notifications from raw post-body readers. IDs/counts observations remain separately recorded by the server. |

## Verification

- **C, source/fixture:** focused Vitest **51/51**, four files: `heldPostReads`, `legacyMainFeedVerseAuthority`, `recipePublicationRead`, `cs6SendContract`.
- **C, source/fixture:** Overview poll efficiency contract **13/13**.
- **C, source/fixture:** exact-source held-post harness plus the prior reviewer extension unchanged: **57/57**; with 15 new independent cases: **72/72**. All eight #1791 failures now pass.
- **C:** all five supplied artifact SHA-256 values match; fixture `heldPostReads-2026-11-02.json` remains unchanged. Contract is `cs6-send-2026-11-02.9`; Android keeps its `f3a1ada4` fixture pin.
- **C:** all **356** legal bindings match the server source composed with the eight already-reviewed Android blobs at `f147a603`. Only `verseService.js` changes binding in this delta, to `3687522881a91948830665836f3d796d3e870fedf69078fe1a923dee6e5572c2`. All other release fields are unchanged; `activationAllowed=false`.
- **D, carried/CI:** no new migration or schema change. Prior independent migration evidence carries. Exact-head CI disposable-Postgres/security job passes. The changed scheduler test in the separate whole-suite job fails as described in 738; the server's local 3950/3950 result does not establish a green exact-head CI result.

CI final status is recorded in `evidence/server-review-ad09d856/ci.json`: **12 successful jobs, 4 failed jobs, 2 configured public-schema skips** across both server refs. Three failures are the known eight Android binding entries and the two `POST_CREATED` body-hash folds, matching the coordinator's split-source note. The fourth is **738** and is not excepted. No guard is weakened. The combined assembly must pass every job before release.

Local runs used an extracted snapshot inside the managed worktree, cached dependencies, `.invalid` fixture configuration and the source harness's in-memory database/RPC doubles. No dependency install or product build occurred. The first added Explore case failed because the reviewer harness did not model its trending-supply query (`verse_feed_events.gte`); an explicit synthetic supply stub fixed that setup, leaving the tested authority real. Initial and final results are retained. No real account, external social operation or production query was used.

## Open items and delivery boundary

**PS-FUNC-API-072** remains a coordinator decision outside this delta: allowed watch-page reads raise a ReferenceError because they call helpers local to another handler. This pass does not mark the watch flow functional or accept that product risk. The server's comments-by-ID and IDs/counts observations remain separately tracked, not adjudicated by this delta review. PS-SEC-API-067 carries.

Live closure of 071/737/735/736 and earlier 732/070/069 remains release-gated. Per the 08:44Z directive, #1788 source/fixture client parity is accepted for assembly; **do not retry its physical part now**. 733 keyboard and 731 direct-focus checks belong to the 2.2.3 `ios-release` after deployment, using one install of combined R. The older prepared client-only ZIP is not that release artifact.

No iOS/shared-client/backend product edits, migration, build, install, phone action, production access, environment change, deploy, user email or owner-acceptance claim. **Skills used: none**; GitHub connector used read-only for CI. **MAIN UI TOUCHED: none authored.** Reviewed approved server effects include Overview removal notices and exclusion of unreadable foreign previews, plus the legacy Main feed's exclusion of unauthorized Verse posts under the standing P1 authorization.

Next: server corrects **738** and publishes one new delta with exact-head CI evidence. Android's product integration can carry; no response/fixture change is requested. Coordinator resolves 072 separately. Assembly waits for the correction and review pass. Preserve accepted facets rather than re-reviewing them.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-ad09d856.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-ad09d856/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
