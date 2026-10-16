# U14 — comment completeness boundaries, persona labels and ordering foundation

Implementation [b3501020b6f25d71b371ea015bb54c8ed859d14b](https://github.com/iamnaym0ri/rora/commit/b3501020b6f25d71b371ea015bb54c8ed859d14b); branch `android/main-batch4`. Task `android-continue`, execution `android-mvbm3ccj-6y57i`, 2026-10-16 session. This is client progress, not a complete candidate, independent review or phone delivery.

## Input and result

Fetched exact #186 / `b1475e99-2e97-4e3b-b07a-af9c56d99ac7`, `b7cd0fd8246401d806f4a699abc598e0cd27aa2e`. All three supplied artifact hashes match; [verification receipt](unit-14-verification.json) records them. Latest consumed backend remains #178 `0e53515e`; iOS remains `d98701fe`. No backend source was merged or edited. Server10/11/13/15 work was left to its owner.

Fixed the U12 Look Into persona-label defect. Improved truthful comment-count and create-response handling with existing contracts. Prepared the client comparator for section10, without activating page-local sorting. B4-03.3 and14.5 remain partial because their missing server capabilities cannot be supplied by a client change.

## Shared changes

- `LookIntoRail.jsx` now uses active persona/reply-target state only when the selected thread belongs to that exact instance group. Unrelated rows use their own parties and preview. Dropdown selection/Everyone accessibility state follows the same scope. Names, avatars and destination IDs are not remapped by display name.
- Unknown reply counts are qualified while the disclosure is closed, with an accessible description in `ReplyGroup`. Existing Profile/Overview count controls also disclose that only replies in the view are counted. Native scoped continuation and collapsed defaults remain intact. Generic Main now exposes its unknown completeness; the limit notice precedes the comments. An empty capped/unknown read says “No comments available in this view.” It does not claim the resource has no comments.
- Profile's three-row measurement includes the visible count note. Inline/full views still share one controller. Create confirmation now requires HTTP201, a positive safe canonical comment ID, the active Main account, the exact Verse, text and parent. Invalid results remain unknown in the durable journal, with duplicate submission disabled. Matching text in a later GET is still insufficient to resolve a lost create. The successful HTTP201 response is an acknowledgment, **not** a durable server operation receipt.
- `verseCollectionOrder.js` is an inactive client view-model helper. Joined prioritizes default, then favourites, then names; Owned ignores default priority. Dated favourites sort earliest first; tied and legacy-undated favourites use case-insensitive locale collation and exact identity. Dated favourites precede undated ones to preserve transitivity. Exact identity deduplication prevents a default/favourite row appearing twice; pins have no priority. Sorting requires explicit `complete:true`. There are no runtime consumers until the server full-collection contract is integrated; the final field mapping and legacy timestamp policy must agree with that publication. Filters, selections and existing page order are untouched in this unit.

## Contract limits and required follow-up

Read-only trace confirms the existing constraints:

| Surface | Current contract | Remaining work |
|---|---|---|
| Profile publications | `profileVerseLibraryService.js:listComments`: ascending creation/ID, 160 rows before orphan filtering, only `comments` in response | Authorized pagination and per-parent completeness/continuation. Fewer than 160 projected rows do not prove completion. |
| Profile create | `createComment`: insert/hydrate then201 `comment`; no keyed operation/status lookup; a failure can follow insertion | Canonical idempotency and recovery bound to account, Verse, parent, exact body and result. Preserve older unreceipted journals when adopting it. |
| Generic Main | Registered `feedInteractionService.js:getInteractionsV2`: one database read, visibility projection, only `interactions`; no explicit page/total/completeness | Server must establish full-read semantics or add safe continuation. This unit does not assert an unverified infrastructure row cap or invent cursor parameters. |
| Native Reader/Showcase | Consumed C-3.2 root/reply cursors | Existing implementation retained and rechecked; deployment and physical observations still pending. |

These are precise remaining dependencies for03.3/14.5, not reasons to replay requests or broaden resource authority. Section10/11 contract adoption, server13/15 closure, native/Hub50MB and release receipts, independent review and installed observations remain open. No phone, production, native or backend action was taken.

## Verification and evidence

- **35 focused Node tests pass**, covering comparator order/transitivity/locale/dedup/partial-collection rejection plus comment identity, delivery, native continuation and existing affected contracts. **11 runtime JS/JSX files lint with zero new findings**; the single Profile cleanup-ref warning is reproduced from the exact input. All 307 legal bindings verify; activation remains false. No bound legal source changed.
- Chromium CLI reproduced all 36 fixture groups showing persona10 with their own discussion text after selection. The corrected eight-case list journey passes in Chromium and [desktop WebKit](unit-14-lists-final.webkit.json), including per-group identity, tab positions, remount/insertion, removed anchor, session reset and desktop layout. [Observation record](unit-14-baseline-observation.json) distinguishes the captured CLI result from persisted WebKit evidence. No cross-target send is claimed.
- Profile inline/full and recovery journeys pass in [Chromium](unit-14-final.chromium.json) and [desktop WebKit](unit-14-first.webkit.json): three-row internal scroll, one-row fit, canonical PATCH, IME, ordinary drafts, focus/scroll return, late confirmation across remount, lost-create preservation and no fake receipt/replay. Measured three-row budgets are 360px and357px; one row 92px and91px.
- Final [Chromium](unit-14-boundaries-final.chromium.json) and [WebKit](unit-14-boundaries-final.webkit.json) boundary evidence covers four malformed create responses (wrong status/actor/ID/Verse), visible unknown count before expansion, generic Main limits and empty-view wording. The same receipts recheck native reply continuation on Reader and Showcase, in sheets and standalone views: empty pages, starved roots, canonical merge and safe read retry.
- Existing fixture preparation/runners were reused. The Profile fixture now emits the endpoint's actual 201 success status and supports the malformed responses. Its Vite configuration disables all proxies. Browser traffic uses synthetic data and isolated adapters; no real comments, messages, notifications or reports were created. No new verifier/harness was added.

Historical runner path error is retained in `unit-14-lists.webkit.json` (one excess `../`, no application execution); the corrected path passed. Earlier passing boundary output is retained in `unit-14-final.webkit.json`; the final boundary receipt adds the empty-read assertion. Only owned CLI/Vite processes and two owned CLI diagnostic files were closed/removed. No phone or unrelated session was touched. Protected events and prohibited operation IDs were not accessed or replayed.

Physical keyboard/caret/isolation, Android performance, independent source review and owner acceptance are unchanged and unverified. Browser evidence does not close them. Next: consume the server's full-collection and remaining contracts, finish their client integration and publish one complete candidate without waiting for physical iPhone proof.
