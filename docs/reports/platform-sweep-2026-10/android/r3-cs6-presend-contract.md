# CS-6 pre-send scan inventory and contract request

Task `android-fix-continue`, execution `android-mvvvqm87-ohvdr`, input #1477 / `9c273090-4f14-4072-a24a-30c993edc3b6`. Client base `304c88cced96229a79e5fdf99519d6cb99c6fd91`. Server source inspected, without incorporation: `5f24dfaeec7ddb6671b3d4ecddfcd0388dceb412` (#1475). The containing commit supplies the new report, fixture and request.

**Result:** Main DM optimistic sending already works in the isolated actual-component proof. Scan-on-attach needs a published server contract: existing staging responses certify storage, while the L2 review job is tied to submitted content. Starting an existing stage earlier would start L1, but would not start both checks as CS-6 requires. Product code is unchanged. Request `cs6-presend-contract-request.json` asks the server to specify and implement the missing boundary before client changes.

PS-SAFE-API-912 remains **open/in progress**, with an additional source inventory and fixture proof. PS-3.26 remains `in_progress`; no new canonical finding or duplicate Android row. Pinned criterion: owner's Part 5 CS-6 decision, 30 October 2026. This is neither independent review nor installed/live verification, and does not certify recipient visibility or scanner performance.

## Source inventory

All anchors and complete-file SHA-256 hashes are in `evidence/cs6-observation/source-map.json`. Client anchors below use the exact base; backend anchors use exact 5f24dfae. Existing proofs carry rather than being re-reviewed.

| Surface or technique | Current evidence | Missing work / disposition |
| --- | --- | --- |
| Main DM attachment selection | `MessagesSection.jsx:2729` validates and previews locally. Browser proof observes zero stage requests and zero send journal entries after selection. | Start the approved pre-send scan when selected, after the server contract exists. |
| Main DM reliable staging | `mainAttachmentActions.js:80` onward reads each stage, uploads if absent/reserved, validates source/slot/expiry, then sends with one operation. `prepareAttachments` binds the complete immutable text/reply/file snapshot. | A composing attachment must survive text edits, removal/reorder and eventual immutable submission without weakening exact-payload retry. Do not run a message submission at selection time. |
| Native DM staging | `nativeAttachmentActions.js` also binds upload stages to a reliable submission and resolves delivery through that operation. | Same pre-send scan/ownership/recovery contract needed; no new wire shape assumed. Earlier native CS-1 refusal proofs carry. |
| Channel Hub selection | `runtime/send/reliableSendController.js:718,773` already dispatches attachment staging from selection, before Send. Prior CS-1 actual-component tests exercise this path. | Preserve early staging. A `verified` attachment receipt does not certify L2 completion; server needs a pre-content review trigger/read contract. No redundant selection uploader added. |
| Main post composer | `useContentCreate.js:16,39` creates multipart content on Submit. | Pre-content attachment scanning and later binding to the post need a server contract. |
| Phone Aesthetic post | `AestheticPhoneComposer.jsx:413` handles local selection; `:606` creates multipart content during Submit. Existing upload progress and review acknowledgement remain. | Do not create an unpublished dummy post merely to trigger scans. Scope this into the same server preflight design. |
| Optimistic Main DM | `MessagesSection.jsx:3263` inserts a local pending row before `:3285` durable preparation; delivery then stages and sends. `:3103` handles an in-place terminal failure. | Already present; newly proved with delayed upload/commit responses and definite refusal. No rewrite needed. |
| Sender admission projection | `admissionState.js` plus `MessagesSection.jsx:5009` interpret server checking/review/refused states and suppress media-opening controls. | Preserve. Storage success alone never becomes a scanner-clear label. |
| Verdict cache and forwarding | Server #1457 and #1469 reports: verdict cache and Main image-forward reuse are server-side; existing client forwards source IDs. Server §10 records image-only/window/ownership limits and unchanged Look Into/Verse paths. | No new client field to send. Do not advertise same-object or all-type reuse beyond those published limits. |
| Rolling re-scan | Server implementation/operation responsibility. | First full pass remains owner-granted. No scanner started here. |

### Why the existing stage response is insufficient

1. `roraArch/services/mainMessageAttachments.js:108,117` invokes `stageMessageAttachmentUpload`; `:129` reads its status. These routes stage bytes and inspect the stage; they do not create a moderation subject or L2 job.
2. `shared/stagedMediaUpload.js:56,89` inspects and admits bytes through the known-content stage. At `:167`, CS-1 parts are stored for later review. Storing extracted parts is not an L2 verdict. The known-content admission stage explicitly precedes asynchronous L2.
3. Channel Hub `attachments/attachmentService.js:104,155,245` similarly admits bytes, stores them and marks the attachment stage verified. Its receipt has no combined scan-complete state.
4. `moderationHooks.js:48,55` runs write-time moderation on a persisted subject and queues `queueForMediaReview(subject)`. `asyncMediaReview.js:36,59,60,79` uses subject type/id and upserts subject/media jobs. This is the missing pre-content trigger. Existing publication holds and job recovery remain server responsibilities; this report makes no new claim of fail-open recipient delivery based on stale comments in that file.

The request deliberately specifies requirements rather than inventing an endpoint or interpreting `stored`/`verified` as clearance. Preserve L1-before-L2, existing publication authority and the generic user-facing failure boundary. The client-computed file digest remains a retry identity check, never trusted scanner authority.

## Concrete verification

- **87 browser assertions**, Chromium at 1280 and 412 CSS pixels, actual `MessagesSection`, composer, reliable actions/store, refusal handling and sender admission renderer. Only HTTP and the call SDK are doubled. Generated 8x8 blue PNG, synthetic accounts 999/998, local tagged text. No account 28/30, real upload, call, media capture or phone action.
- Selection causes no upload or durable send operation. Send shows one pending row while the stage response is deliberately withheld. One status read precedes upload; both use the journal's operation ID. No commit occurs before the stage response.
- A stored receipt retains the pending row until the content response. It does not itself create a submitted row. The commit uses the original ID/text, even after the composer contains newer text.
- A typed 400 refusal replaces that same local row, displays the prescribed copy, provides no Retry, keeps the original operation and text, and causes no content submission or automatic upload replay.
- A confirmed checking response replaces the pending copy without duplication. Checking, awaiting-review and refused projections have no media-opening control; reload does not resubmit them. Newer composer text survives all these responses and reloads.
- Final run: **zero runtime errors, zero external requests, zero real API requests**. Fixture construction initially exposed an unmocked local CSRF fetch, blocked by the browser guard; adding the existing fixture-only CSRF meta convention removed it. A picker/selector harness issue was also corrected. No production request occurred in any run.
- **37/37 Node tests:** `mainAttachmentActions.test.mjs`, `attachmentTypes.test.mjs`, `cs1ReliableRefusal.test.mjs`. Covers original-ID recovery, exact files, cancellation, ambiguous outcomes, account fencing, strict refusal and unchanged type bounds.
- Three-file focused ESLint passes. Final diff check and boundary receipt are in `verification.json`. Fixture is localhost/DEV guarded and its Vite configuration refuses builds; it has no application import. No ordinary build was run while the cumulative bindings await the final CS source.
- Screenshots `checking.png` and `refused.png` inspected. Owned browser `sweepcs6` and Vite port 4256 stopped.

`browser.json` includes send-to-observed-pending measurements from this local controlled test. They include automation and are **not** pick-to-recipient timing, scanner latency, a benchmark, or an A16 measurement. The physical baseline remains `r3-media-baseline.md`: sender-only DM image/video/post, DM PDF unavailable, recipient account 28 not observed. No new recipient timing is invented.

## Requested contract and next step

Server should publish a versioned contract plus examples for staging and querying both scans before content exists, and binding those stages into the existing final submission. Define authority/destination binding, immutable exact-byte identity, combined readiness, typed refusals versus uncertainty, cache validity, expiry, cancellation, and retry/restart behavior. Cover Main DM, native DM, Channel Hub and post consumers using existing routes where feasible. In particular, permit ordinary text edits and attachment removal/reorder while composing without changing a previously submitted operation's payload. Do not widen the accepted type lists silently.

After that published contract, Android implements only the missing selection-time clients against hash-verified fixtures. Existing optimistic behavior and reliable recovery remain. Then incorporate final CS server-source once, run the guarded ordinary build on the exact lockfile, and publish one combined R3C + CS + 719 client-source for server review and iPhone parity. This request is an agent-resolvable dependency, not an owner blocker.

## Boundaries and handoff

MAIN UI TOUCHED: **none**; fixture/report/request changes only. SWEEP-SOCIAL ledger delta: **0**. Skills used: Playwright. No install, build, deployment, environment change, production write, migration or peer-territory edit. The 12 inherited untracked entries are preserved.

Thirteen cumulative binding hashes are unchanged; 342/349 match, with the same seven known mismatches. `BOUND FILES FINAL: no` for remaining CS-6 work. No intermediate refresh: server folds the latest cumulative request at final CS server-source under directive243. The isolated interim renderer `c37dee83c176ed08e030405e1a8b5117cf67bf8a` remains the separate owner-directed web assembly exception; this report does not claim it deployed.

Backend/shared/admin stay at incorporated `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`; frontend lock unchanged; all three Vercel guards false; legal activation false. CS-1/2/5 and 719 prior source/fixture outcomes carry, with independent review and physical/live proof pending. CS-3 #1475 adds no client wire requirement. No full CS-6, launch, or owner-acceptance claim.

CONTEXT FILE: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-presend-contract.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/cs6-presend-contract-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-observation/
