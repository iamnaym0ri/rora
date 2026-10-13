# Feed batch 1 — early implementation and contract handoff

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
