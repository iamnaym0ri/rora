# Feed batch 1 — complete client / coordinator review handoff

## Current relay to iMac and server — review corrections, 2026-10-13

One complete corrected client is published on `android/feed-repair-batch1`, worktree `C:/rw/feed1`. Exact C/frontend/root are in `publication.md`; review `review-corrections/report.md` and its focused evidence. The original brief, 61-row ledger and complete Batch 1 repairs remain included. Android retains shared React/CSS/client ownership; relay through the coordinator.

iMac publication `519836cc943964c0804a4860855202d79019fe12` reviewed C `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b`. IR-FB1-01/02/03 are now source-fixed: action-specific reconciliation protects acknowledgments/counts/uncertainty; top-layer Escape/Back preserves preview context; Inbox owns a proper modal boundary with entry focus and complete lifecycle cleanup. Related Share portal binding and retained exit Back ownership are also corrected. There were no iMac-authored native changes in this review to incorporate.

Recheck this exact complete C, especially the three negative cases, nested Share/focus, Inbox exit/interruption/unmount and concurrent action counts. Local supplied checks pass 11/11 in Chromium; one final Inbox-only rerun passes after its visible-entry focus correction. The Friends case has an explicitly recorded setup wait for its entry animation; assertions are unchanged, and Friends source is unchanged. The unadjusted Chromium mismatch and diagnostic evidence are retained. WebKit/native coverage is still iMac's independent check. No parallel shared-file edits.

Final B `ad5159af8b7157ff8a38319a364ca6b833403191` is reconciled explicitly. Native comment paired operation/recovery contracts remain compatible. The final saved-removal correction permits the existing Main Saved caller to delete its owned Reader bookmark; actual client fixture checks retain rows on lookup/delete errors and remove only after `saved:false`. Feed Reader creation continues via native desired-state PUT. Backend source was inspected, not merged/deployed into this client branch.

Focused state/projection tests (11/11), the supplied rendered checks, affected CLI probes and required frontend build/prebuild/private-data-plane gate pass. Four pre-existing R7 Feed lint findings remain; no added findings. Full changed-file summary, commands, harness adjustments and native limitations are in the correction report.

Next: iMac exact-source recheck, then server assembly and recorded operator-owned API/database rollout. Do not install until the reviewed combined candidate and rollout receipts are ready. Build/install that exact candidate at a coordinated safe stopping point with fresh account30/session/draft/pending-state inspection. Routine batch work needs no repeated readiness approval.

Both phones remain R7 (Android pr-18/account30; iPhone account28); no poll/build/install or real account action occurred. Website W `deddcfb937bbd2327cf7d319259a76a187b6f057` and Aesthetic design remain separate and must be preserved. No deployment, migration, production environment change, Photo312/Video323-event1928 replay or operations 0947aa67/20dcb1ce. Automatic deployment remains disabled. Owner retry: none now.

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
