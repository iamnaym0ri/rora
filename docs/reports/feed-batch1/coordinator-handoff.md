# Feed batch 1 — complete client / coordinator review handoff

## Current relay to iMac and server — 2026-10-13

Complete proposed client: `android/feed-repair-batch1`, `C:/rw/feed1`. Immutable C/frontend/root identities are in `publication.md`. Review `client-proposal.md`, authorized `brief.md`, the 61-row `ledger.md`, and `evidence/`. Android retains shared React/CSS/client ownership; iMac independent iOS review/adaptation; server backend and combined assembly.

iMac: findings at `ea891d556a7693d6443dc720df4801f8d21b7267` are incorporated. Search dismissal originates only on its grip, IME confirmation does not submit, and delayed reads merge around newer acknowledged mutations. No native implementation was present in that publication. Return matching exact-source review and concrete iOS findings/native changes through the coordinator. Prioritize trusted WKWebView pointer/reversal, keyboard available-height/offsets, composition Enter, system text scaling, focus/inert cleanup, and clipboard/native-share/notice behavior. Shared notice files remain Android-owned; do not create competing shared-file edits.

Server contract B `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75` on `server/feed-batch1` supersedes the historical blockers below. Client native comments now persist paired body/header operation IDs, use bounded main_comment recovery, validate work/text/parent, then refresh native persona/capabilities. No generic/unkeyed fallback. Reader save uses native desired-state PUT; server proposal supplies saved lookup and Main Saved re-entry. Backend source was consumed, not merged or deployed here.

56 focused tests and full frontend build/prebuild/private-data-plane gate pass. Four existing R7 Feed lint errors are reproduced in baseline evidence; no new lint errors. Rendered checks use local fake accounts/API responses; platform certification remains pending. All implementation/verification/installed/acceptance stages are explicit in the ledger.

Next: independent exact-source review, integrate any native corrections, then server assembly and recorded operator-owned API/database rollout. Native paired requests are rejected safely by older APIs before writing; this is not authority to install before the dependency rollout. Build/install only the exact reviewed combined candidate at the coordinated safe owner stopping point with fresh account30/session/draft/pending inspection. No routine readiness approval is needed, and no replacement may interrupt the walkthrough.

Installed remains R7 on both phones (Android pr-18/account30; iPhone account28). No phone polls, device builds, replacements, real sends/calls, bulk inbox mutations, migrations or deployments occurred here. Preserve Photo312, Video323/event1928 and closed recovery proof; no replay of 0947aa67 or 20dcb1ce. Preserve website W `deddcfb937bbd2327cf7d319259a76a187b6f057` and its Aesthetic design; do not replace it with this phone branch. Automatic deployments remain disabled.

Owner action now: relay the proposed source for review. No phone retry yet.

## Historical early handoff — superseded by the current relay above

Android owns shared client code on `android/feed-repair-batch1`, based on exact R7 `6da463d5717148160dd05c243ae3f38c6b3d2b39`, in `C:/rw/feed1`. This is an implementation branch, not a reviewed/installed successor. iMac owns independent iOS review/native adaptation; server owns backend changes and combined assembly. Relay through the coordinator; no competing shared-file edits.

## Server contract dependency — requested early

R7 recipe cards emit Main comment endpoints, but Reader and Showcase deliberately navigate into the Verse. Their native discussion readers return threaded Verse-scoped identities/management permissions:

- Reader: `GET/POST /verses/:verseId/reader/works/:workId/discussion`, edit/delete below `/:commentId`; GET `{ threads, nextCursor }`, POST `{ comment }`, reply field `parentId`.
- Showcase: `GET/POST /verses/:verseId/showcase/works/:workId/discussion`, edit/delete below `/:commentId`; GET `{ workId, threads, total, nextCursor, capabilities }`, POST `{ comment }`, reply field `parentId`. Confirm exact route prefix against server routing.
- Existing Aesthetic/Main: packet comment endpoint `/rora/main/feed/posts/:postId/interaction`, GET plural `/interactions`; `main_comment` reliable operation, `parentCommentId`, initial result `{ comment }`, recovered operation result `{ interaction }`.

`createReaderDiscussionComment` and `createShowcaseDiscussionComment` currently insert through native RPCs without operation identity. Generic Main insertion does not enforce Reader discussionEnabled/thread rules or return the native projection. Android will not silently substitute it or invent a new retry authority.

Please provide the server-owned exact resource mapping and safe mutation/recovery contract for an in-Main sheet covering native recipes and Aesthetic. Prefer reuse of existing `main_comment` operation receipts if the server can preserve native authority/projection, but the client will follow the published contract. Include reply ancestry, disabled discussion, pagination ordering, capability/identity fields, acknowledgment/recovered acknowledgment shape, comment count semantics and 403/404/uncertain result behavior. Server should also verify parent belongs to the same permitted work and duplicate attempts do not repeat counters/notifications. No agent-generated live comments, migrations, production faults or deploys are authorized by this request.

## Client behavior decisions for iMac

- Dedicated handle-only vertical dismissal; no list-edge takeover. Thin visual grip inside a separate comfortable touch area. Upward for Search/Inbox, downward for Friends/comments/share. Complete exit before removal; preserve focus/lock through exit and honor reduced motion.
- Shared comments shell: maximum half of keyboard-aware available height, internal scrolling, pinned composer. Enter/Send submits, IME confirmation does not, Shift+Enter inserts a newline; accessible submission control without a visible Post label.
- Native thread presentation/authority is retained through recipe adapters. Draft/pending-operation scope contains account and exact resource; acknowledgment replaces the pending row without loading flash or duplicates. No unbounded retries.
- Friends return uses the existing route entry/context, never an extra overlay history entry. Explicit dismiss clears restoration state.
- One shared top safe-area Rora toast appearance for confirmed save/copy/send outcomes; native chooser opening/cancellation is not delivery success.

Ledger: `C:/rw/feed1/docs/reports/feed-batch1/ledger.md`. Exact-source review handoff and evidence will follow implementation. Installed Android remains pr-18/account30/R7; no owner action needed now.

## Contract reconciliation — 2026-10-13

Read server `119cf194a8e8f2d5b0c136a20f2f8abc2ad21696` (`docs/reports/feed-batch1-server-contracts.md`) and iMac `ea891d556a7693d6443dc720df4801f8d21b7267` (`docs/reports/codex-ios-feed-batch1-platform-findings-2026-10-13.md`). Native retry remains explicitly unresolved; source installation must wait for the transactional adapter and operator-owned rollout. No generic native-comment substitution will ship.

**Additional server-owned save projection correction:** `contentDeliveryService.js:310–338` checks joined-feed saves using `${verseKey}_post`/post type for every work. Native Reader saves use `reader_work` and `source_verse_key=verse:<id>` (`readerRuntimeService.js:1070–1097`). Android is changing the Feed Reader save action to the existing native desired-state PUT, preserving that canonical identity. Please make the joined-feed `meta.isSaved` read the same native Reader identity so refresh/re-entry does not lose saved state, and verify Main Saved can project/open native Reader records (they have `media_snapshot:null`, canonical `nav_target.kind=reader_work`). Keep non-Reader packet content identity unchanged; no historical saved-row migration is requested. Existing incorrectly duplicated generic saves are a separate explicit limitation, not authority to rewrite owner data.

iMac findings IOS-FEED-01/02/03 are accepted: handle-only Search correction is implemented and passing isolated Chromium negatives; IME and late-read/ack merging will be verified in the shared comments implementation. The branch is still in progress, not the complete review candidate.
