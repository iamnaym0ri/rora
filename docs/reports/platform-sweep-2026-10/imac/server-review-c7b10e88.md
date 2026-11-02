# Release 2.2.3 server delta review — c7b10e88

**Verdict: CHANGES REQUIRED.** The three paths in **PS-FUNC-API-734** are corrected on source and fixtures. Release 2.2.3 still requires the two coordinator-directed corrections below and a further **P1 privacy gap in Overview board previews** found during that audit.

PLATFORM-SWEEP r3 / `imac-review-server`, execution `imac-mvz08nk1-nprhk`, input #1786 (`4c8e2355-8736-4281-a8d3-faad86d8ea4d`). Exact source fetched from origin: **c7b10e88dfc615594275e44d7a9b71b4baeb92ce**, `server/platform-sweep-22`. Reviewed delta: **a0e2b791954248302678fa06d100cd6604259201..c7b10e88dfc615594275e44d7a9b71b4baeb92ce**, plus the expressly requested sibling audit. No new migration. #1772 acceptance carries for 732/070/069 and migrations 28/29; #1780 accepted persona-list, binding-fold and Post Focus facets carry.

## Required corrections before 2.2.3 assembly

### PS-SEC-API-737 — P1: Overview board previews bypass the reader rule (071 sibling)

`backend-logic/roraArch/services/subaccountContentService.js:101` calls `listProfileBoards` and places its preview items directly into the response at lines 109–123. The route at `roraArch/mainController.js:2671` adds only `requireAuth` before this handler. The endpoint verifies ownership of the requested **subaccount**, but posts saved to that subaccount's boards can belong to **other authors**. Owning a board does not authorize reading all of its saved content after a privacy, moderation or contact change.

Independent real-handler/model-query fixtures reproduce four forbidden responses from `GET /rora/main/overview/subaccount/:id/content?contentType=boards`:

- A's board 91 contains B's held post 8001: A receives its original caption and media references.
- B's board 92 contains A's Only-me post 5002: B receives the original content.
- The same board contains A's removed post 5004: B receives the original content.
- B is blocked from A, but A's public post 5001 remains saved to B's board: B still receives the original content.

All four responses are HTTP 200 and all four independent exclusion assertions fail. Fixtures model persistent saved associations; no real accounts or social actions were used. This establishes disclosure of text and media references, **not** a media-byte authorization bypass.

**Required:** apply the same post reader authority, lifecycle, contact and account-privacy boundaries as the corrected Verse board reads, then project only the actual viewer's own items. Do not call `projectOwnPosts` on an entire board preview list: those items can have other authors, and the helper supplies missing `user_id`. Include missing/deleted and failed-read negatives and preserve the subaccount ownership gate. Correct the audit's claim that this owner-only route cannot leak other authors' posts. Track closure against **PS-SEC-API-071** as well as this precise sibling ID; 071 is not complete across all audited readers.

### PS-FUNC-API-735 — P2: Main Overview still returns removed own content

These changes are **required by the coordinator's 08:40Z directive**, implementing owner rule #286; no further Main approval is needed.

- `overviewService.js:211`, `verse.feed.recent`: `listSubAccountPosts` is returned directly. The public `getPanelDataDirect` handler, with the correct authenticated owner and `aesthetics/feed` coordinates, returns removed post 5004's raw caption/media and no removal annotation.
- `subaccountContentService.js:88–96`, `contentType=posts`: `filterPosts` provides the removal notice and redacts the caption/media array, but leaves `mediaUrl=verse-posts/7/5004.png` intact.
- The same endpoint's `contentType=boards` branch also leaves the author's own removed preview raw. This is separate from the foreign-author disclosure above, although both require correcting that branch.

The three owner-projection regression assertions fail. A different account requesting these Overview subaccounts still receives 403: that gate passes and must remain.

**Required:** use the common owner moderation projection for genuine own posts, including every returned media alias and nested board item. Removed content becomes the generic removal notice; held own content remains normally renderable. Apply reader authorization first to mixed-author board items, as required by 737. Name these approved Main effects in the fix handoff.

### PS-FUNC-API-736 — P2: Reader/Showcase drops the author's human-held work

Also **required for 2.2.3 by the 08:40Z directive**. `verseArch/recipes/recipePublicationRead.js:9–12` applies the generic moderation filter, then unconditionally drops `quarantined` rows. The generic filter has retained the author's human-held row, but this second filter removes it.

The independent fixture supplies own automated-held post 5003 and human-held/quarantined post 5005 to the real shared helper. It returns `[5003]`; the required author result is `[5003,5005]`. Negative controls pass: another viewer receives neither held row; removed row 5004 is not returned as raw content to either viewer.

Source call sites include Reader archive/list/read paths (`readerRuntimeService.js:364,608,1125,1332,1404`), Reader create-replay/saved projection, and Showcase wall/list/detail/replay paths (`showcaseRuntimeService.js:631,720,787,1392`). The proof executes their shared publication helper; it is not a full recipe handler or physical rendering test.

**Required:** retain the authenticated author's permitted held/quarantined work and render it as posted, while preserving membership, visibility, lifecycle and existing safety restrictions. Other viewers must receive nothing until clearance. Add recipe fixtures for automated and human holds, strangers/non-authors, removed content and failed moderation reads. Keep genuinely removed content redacted or absent rather than exposing recipe metadata as prose. No hold may be weakened to make this pass.

## Accepted delta facets

**734, proposed fixed-unverified:** `projectOwnPosts` at `verseService.js:17506` now supplies one owner projection to the persona list, board previews, board detail and saved lists. Removed captions/media are redacted with `removed_notice`, including `mediaUrl=null`; held content remains intact. The original #1780 three independent regressions now pass. Additional independent cases confirm duplicate post occurrences stay assigned to the correct boards with no private Symbol field leaking, human-held board content remains author-only, and item-supplied ownership cannot confer author access.

**071 pool correction:** `getVersePosts` and the aesthetic tracker's pool call now use `readablePostItemsForViewer` before lifecycle/contact/privacy. The source fixtures drive the pool on predefined/custom Verses for both author and other viewers. Independent tests add blocked-author, anonymous, post-lookup-error and moderation-lookup-error boundaries. The tracker call-site is verified in source; its complete handler was not executed. This acceptance does not close the remaining Overview sibling 737.

**Bindings and contract:** only the `verseService.js` binding changes in this delta, to `081dd53f3bebd874ad21cbd203e2f0819866243d4114f412ea72fc01351be6cd`. All non-binding release fields are unchanged, `activationAllowed=false`. All 356 bindings match the specified server/client composition, substituting only the eight already-reviewed Android blobs from `588531a3`; no client byte is copied to the server tree. Contract `cs6-send-2026-11-02.8` and its fixture match the reviewed response shapes. Five supplied artifact hashes are exact.

## Verification and limits

| Independent evidence | Result |
|---|---|
| Focused source Vitest: heldPostReads, publicationGateEdits, cs6SendContract, profileMainPostsReviewStage | **108/108**, four files |
| Source heldPostReads plus reviewer extension | **32 pass, 8 fail / 40**: 3 Overview owner projections (735), 1 recipe author hold (736), 4 Overview foreign-post disclosures (737) |
| Exact-head CI whole backend | **272 files, 3929/3929**, success |
| Exact-head CI across both server refs | **13 successful jobs, 3 failed jobs, 2 configured public-schema skips** |
| Binding check | **356/356** in specified composition; one changed server binding only |

CI is not all green on the server-only head. Both Frontend Lint And Build jobs fail only at the already-reviewed `POST_CREATED` body hash; Legal Artifact Integrity reports exactly the four changed and four missing Android files. Backend, security/disposable-Postgres, worker, portal, protected-data, syntax and both secret scans pass. This matches the scoped split-source CI note; the assembled release still requires every job green. No guard was weakened. Details are in `ci.json`.

The local tests use the exact extracted source and cached dependencies, with the source harness's in-memory DB/RPC/identity doubles and fixture configuration. They are **source/fixture** evidence, not live or disposable-DB evidence. The initial added pool negative omitted numeric Verse scope and exercised the existing empty response; its setup was corrected to Verse 1 before the final run. The initial output is retained, and the corrected test passes. Earlier migration proofs carry; no new migration justified rerunning them here.

No product edit, build, dependency update, install, phone action, production read/write, environment change, deploy or user email. Five inherited untracked entries are preserved. Skills used: none; GitHub connector used read-only for CI. **MAIN UI TOUCHED: none authored**; required Main corrections are already authorized by the coordinator.

Server next: fix 735/736/737 together, update the sibling audit and affected bindings/fixtures, then publish one delta source. Carry the accepted facets above. Separate client phone parity remains pending device automation; the owner has offered to enter the code on the phone when prompted, which is not evidence that the automation prerequisite has completed. This server review did not attempt it.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-c7b10e88.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-c7b10e88/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
