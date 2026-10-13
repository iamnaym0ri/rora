# Feed Batch 1 — server contract handoff

Current update: available Friends successor C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325` is pinned in the [integration inputs](feed-batch1-integration-preparation-2026-10-13.md); IR-FB1-04 is author-reported source-fixed, pending matching iMac review. Review `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` accepts scoped native-comment implementation at S `ad5159af8b7157ff8a38319a364ca6b833403191` (44 service/19 disposable SQL checks; prior14 Saved carry) and preceding C's IR-FB1-01/02/03. Existing RPC/API authority `aa51c95e08d0eb3082c2433fa096d15ddc6857fd` remains sufficient. No assembly or execution yet; historical pending states below are superseded.

Status: backend source and isolated proof ready; not deployed, independently approved, assembled or installed. Android's complete product specification is `android/feed-repair-batch1` at `f15aa009ca79e97e8ede5d769c2ad2fbdd78c744`, `docs/reports/feed-batch1/brief.md`. Save-projection dependency received at `2276c75e6b6348cef98c5b2b4f565e32e3d2cb3f`; iMac baseline findings read at `ea891d556a7693d6443dc720df4801f8d21b7267`. Complete client C `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b` now has changes requested by exact review `519836cc943964c0804a4860855202d79019fe12`; Android owns IR-FB1-01/02/03, awaiting corrected C and matching review. [Reconciliation](feed-batch1-dependency-reconciliation-2026-10-13.md) records the unchanged native recovery contract and final Reader-removal delta from consumed B to S. The requirement ledger remains Android's `docs/reports/feed-batch1/ledger.md`; do not create competing implementations or a second product ledger. Android owns shared client source, iMac independent review/iOS adaptation, server backend and combined assembly. Server dependencies and hidden checks are below. Early publication `119cf194a8e8f2d5b0c136a20f2f8abc2ad21696` is superseded by this complete backend proposal.

## Source and release boundaries

- Installed phones: R7 `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`, root `6635b2ac74d3d2a2d664ed89f81b622df2837cba`, frontend `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f`. Android pr-18/account30, iPhone account28; last receipts preserve three drafts each. These are historical receipts, not the next replacement-boundary inspection.
- Backend investigation source: R7 descendant `e75400257bbef824eb87435f6dbeea1df59d3696`; branch `server/feed-batch1`. API runtime remains separately recorded R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; source findings below do not prove a production rollout.
- Website: W `deddcfb937bbd2327cf7d319259a76a187b6f057`, `server/c7-website-r7-aesthetic`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`, deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t`. Preserve this separate tree and design. No website/service deployment or migration performed or authorized here. Automatic deployments remain disabled.

## F1 search and F2 friends

`GET /rora/main/users/search?q=&limit=` returns `{users}`. Query trims, removes a leading @, lowercases, permits username characters and at most 30 characters; invalid/empty yields an empty successful response. Default limit 12, max 20. SQL searches escaped substring and first takes up to `min(limit*4,80)` alphabetical candidates; service ranks exact, prefix, then substring/alphabetical. Visibility filtering can shorten this list. There is no cursor/hasMore API: “complete results” means the complete returned list, not all database matches. Bidirectional blocks and dormant accounts are withheld; a failed block lookup fails closed. User rows contain canonical `id`, `username`, `name`, `pfp`, `profileVisibility`, `isPrivate`, `isFriend`, `requestState`, `canOpenProfile`, `redacted`.

Search history is client-only: `rora.main.recent-searches.v1:<accountId|guest>`, stored `{query,mode}` (existing cap 20), display last three. Removal changes only that account's storage. Search cancellation/run IDs must also include account, mode and current query; a late response must not repopulate a dismissed/replaced sheet.

`GET /rora/main/friends` returns raw relationship rows: `friend_id` is the other account; row `id` is not a profile ID. `GET /rora/main/friends-corner` returns hydrated `{friends}` with `userId, username, displayName, profilePicture, presenceStatus, unseenCount, latestActivity, recentVerses, hasVersePosts`; order unseen count then username. Canonical username resolves through `/rora/main/profile/resolve/:username`; `/rora/main/profile/:userId` rechecks access. Dormant => 404, blocked/unavailable block authority => 403, private profiles may yield limited projections. Display name is never a route identifier. Friend-corner detail endpoints require the viewer's friendship. Do not perform a `/seen` mutation merely to prove navigation. Overlay restoration, five-row sizing, scroll and explicit-dismiss invalidation are client responsibilities.

Sources: `backend-logic/roraArch/{services/identityService.js,models/identityModel.js,services/friendsCornerService.js,mainController.js}` and frontend MainShell. The friend list itself is not permission enforcement; profile/resource reads remain authoritative.

## F3 inbox

Use the existing v2 API consistently: `GET /rora/main/inbox/v2` returns `{version:2,account,events,counts:{activity,messages,count},hasMore,nextCursor,snapshotToken}`. `filter`: all/unread/requests/content/mentions/social; optional `bucket`: all/requests/content/mentions/social; default limit 50, max 100. Event IDs are discriminated `event:<id>` and `dm:<threadId>` with itemKind event/conversation. Order is created_at descending at microsecond precision, then activity ID and stable ID. Signed cursors/snapshots are account/filter bound and expire after 15 minutes. Refresh is a new GET.

POST `/rora/main/inbox/v2/{ack,read,read-all,dismiss}` accepts `{snapshotToken,itemIds}`. Read-all applies the token's complete authorized observed snapshot, including unloaded items, not only the visible filter. Conversation watermarks never consume later arrivals. Other actions require IDs from that snapshot. Success is `{version:2,account,updated:true}`, not a count: refresh list/counts after confirmation. Dismiss hides inbox presentation, never deletes the conversation. Delete mode is local UI state. Never use legacy eventId/markedCount/dismissedCount fields with v2.

400 invalid request/token/item, 409 expired snapshot, 503 bounded/unavailable data, 500 temporary failure. Keep pending controls guarded; success checkmarks follow confirmed success only. On expiry refresh before a new intentional action. Reject stale results across account/filter/sheet changes. Sources: `services/inboxConversationService.js`, `models/inboxConversationModel.js`, `contracts/inboxV2.js`.

## F4/F6 work, counters, saves and shares

Feed content/work ID is canonical `rora_posts.id`. A self-Verse instance uses numeric `verse.verseId`; `verseKey`, template/recipe names and display title are not interchangeable with it. Templates such as aesthetic_club can be shared by multiple instances. Feed navigation includes `postId,verseId,slug,templateKey,recipeKey,subaccountId`; Reader and Showcase use the work query target, generic posts focusPostId. Do not derive instance identity from title or template.

`POST /rora/main/feed/posts/:postId/like` => `{liked,likeCount,subaccountId}` with resource read and participation checks. It is a toggle, not an idempotent desired-state action: prevent overlapping requests, roll back on definite failure, reconcile uncertain failure by reading current state rather than blindly retrying.

`POST /rora/main/saved/toggle` => `{saved}`; no saveCount acknowledgment. Reader's native `PUT /verses/:verseId/reader/works/:workId/save` body `{saved:boolean}` is explicit desired state and uses `content_type=reader_work,source_verse_key=verse:<id>`. Keep native save identity when adapting Reader; a generic contentType key can create a separate saved item. Proposed repair makes Feed's saved lookup use this exact account/work/Verse/type identity while leaving packet content identity unchanged. A failed lookup yields an error rather than falsely reporting Unsaved. Main Saved now re-resolves native Reader membership/recipe, exact work, archive/moderation/visibility and current title, and returns a safe instance slug URL with `?work=<id>` plus original `navTarget.kind=reader_work` and instance params. Null media is valid; the existing Saved client opens that projection correctly in an isolated test. Generic toggle rejects new `reader_work` creation with 409 `native_save_required`; use native desired-state PUT. Existing Main Saved controls may still remove an owned native bookmark; failed lookup/delete cannot return a false success. Existing duplicate generic bookmarks are not rewritten/deleted. Feed like/comment/view/share/save stats come from post counters. Native comment writes increment comment_count only for roots; native totals/previews may include replies. Do not substitute rendered root length for an authoritative counter.

`POST /rora/main/feed/share` accepts exactly friendId or threadId plus content identity. Server resolves canonical navigation/source, verifies destination and every recipient's source access, writes the actual message and signals the resolved recipients. Only the successful response proves a send. No operation-key replay contract exists here: prevent double-submit; a lost response is uncertain, not a safe automatic resend. External share counter tracking is not evidence of delivery. Native chooser open/cancel must never produce a Sent toast. Shared routes use work IDs for Reader/Showcase; never profile-Verse IDs as work IDs.

Sources: `contracts/joinedVerseFeed.js`, `services/feedInteractionService.js`, native Reader saved service. Source-scoped share authorization tests pass; no live message/notification was generated.

## F5 native and generic comment adapters

All adapters use canonical `rora_comments.post_id = rora_posts.id`. No Main-only store.

| Adapter | Read/create routes | Read and acknowledgment |
| --- | --- | --- |
| Reader | `/verses/:verseId/reader/works/:workId/discussion` | GET `{ok,threads,nextCursor}`; POST `{text,parentId?}` => 200 `{ok,comment}` |
| Showcase | `/verses/:verseId/showcase/works/:workId/discussion` | GET `{ok,workId,threads,total,nextCursor,capabilities}`; POST same body => 201 `{ok,comment}` |
| Aesthetic/ordinary feed | GET `/rora/main/feed/posts/:postId/interactions`; POST singular `/interaction` | GET `{interactions}`; POST `{text,parentCommentId?}` => 201 `{comment}` |

Reader/Showcase roots are newest `(created_at,id)` first, default 10/max 20; replies oldest `(created_at,id)` first with max 100 replies across a page. There is currently no reply continuation cursor: do not certify complete large-thread coverage. A filtered root page can be empty while nextCursor remains non-null; advance until exhausted. Generic reads are flat ascending created_at without cursor or stable tie-break, subject to the database response cap; do not invent pagination metadata.

Native comment shape: `{id:string,parentId:string|null,text,createdAt,editedAt,canManage,author:{subaccountId,displayName,avatar}|null}`; Showcase author also has `isOwner`. A root has `replies`. Author identity is the exact Verse persona, active member, unblocked/nonpurged; missing author is permitted, not a reason to substitute Main profile. Generic rows use `{id,postId,text,createdAt,editedAt,parentCommentId,userId,subaccountId,username,pfp}` (initial acknowledgment may omit editedAt).

Native reads/writes re-resolve active exact Verse membership and matching subaccount, recipe compatibility, visible nonarchived work and moderation. Reader additionally requires metadata.reader.discussionEnabled === true. Both native create RPCs enforce same-work parent, root-only reply target, 2,000-character text and root counter update in one transaction. Hidden/removed membership/work must not remain writable because the sheet was opened earlier. Edit/delete stays on native `/:commentId` and enforces creator ownership through the shared canonical mutation service. Public work visibility does not grant nonmembers discussion participation.

Generic text schema max 5,000. Main-native posts retain Main allowComments/replyPermission enforcement. Source repair now rejects disabled Verse comments and invalid/foreign/hidden parent references. New Reader/Showcase creates through generic Main return 409 `native_discussion_required`: use native routes, preserving their activation/archive/transaction authority. Existing generic receipts can still recover. Native GETs now issue `capabilities:{canComment,canReply}` (additive for Reader), respecting a work's `allowComments:false`; existing comments remain readable. This repair is not deployed yet.

### Reliable operation contract — proposed source ready; rollout required

Generic POST already accepts UUID `Idempotency-Key`; kind `main_comment`, keyed payload fingerprint, account-bound 30-day receipt, replay returns the original ID and skips repeat counter/notification. Recovery: `GET /rora/main/actions/main_comment/:operationId` => `{state:'committed',committed:true,operationId,result:{interaction}}`. Initial `{comment}` and recovered `{interaction}` are deliberately different wrappers. Same key/different payload => 409 idempotency_conflict. 410 committed unavailable/expired must never cause a new-ID resend. Only explicit 404 `operation_not_found` means no receipt; 503 is uncertain. Recovery rechecks resource/Verse access; inaccessible content is not permission to recreate. Cancellation is not supported for main_comment.

Installed API: existing Reader/Showcase POSTs ignore operation headers and call their native RPC directly. They are NOT safe to replay after a lost response. Do not substitute generic insertion or silently fall back to an unkeyed native request.

Proposed API, ready for Android implementation and iMac review:

```http
POST /verses/41/reader/works/100/discussion
Idempotency-Key: <operation UUID>
Content-Type: application/json

{"text":"Comment text","parentId":null,"operationId":"<same operation UUID>"}
```

Use the same paired body/header for Showcase. `parentId` may be omitted; keep the exact original body on retry (omission versus null is fingerprinted). **Both operationId body field and matching header are mandatory for native reliable create.** Legacy unkeyed native clients remain supported. Older API versions reject the new unknown body field before writing, so a mixed deployment cannot silently insert an untracked comment. New API with missing database adapter returns 503 `comment_operation_unavailable` without an unkeyed fallback.

Acknowledgments keep the existing native `{ok,comment}` shape and status (Reader 200, Showcase 201). Recover through the existing `/rora/main/actions/main_comment/:operationId`; its `result.interaction` is the generic canonical row projection. Reconcile `id`, `postId`, `parentCommentId`, text and timestamp against the exact local operation, then refresh the typed discussion for native persona/canManage. Do not substitute the recovery projection's Main username/avatar for native Verse identity. The same original POST may also be retried within the existing bounded main_comment policy: it returns the same native ID/projection, with no second insert, counter or moderation hook. No new operation-cancellation support is introduced.

Native preflight resolves current resource authority even for replay. A removed membership/work can yield native 404; standard recovery can yield 403 operation_target_unavailable, 410 committed unavailable or 503 uncertain status depending on the failed authority. None authorizes a new-ID resend. Known invalid reply/SQL validation => 400/404, unknown database/write-response failure remains uncertain. Same key with changed account/resource/recipe/body cannot recover another operation. Existing HMAC key-rotation and receipt retention behavior is preserved.

The proposed `create_recipe_comment_reliable_v1` calls the existing native RPC and inserts the existing main_comment receipt in **one transaction**. It shares the canonical operation advisory lock/tombstone check; receipt failure rolls back comment and root counter. It creates no table, performs no historical row rewrite, and changes no existing table ACL/RLS. Exactly one new service_role-only function and an API-only rollout are required. Proposal SQL and rollback: `docs/reports/feed-batch1-proposal/`; 19 disposable PostgreSQL checks pass, including concurrent same-key creates and receipt failure. No shared/production database was changed.

Client scope key must include authenticated account, canonical Verse instance, work, recipe and operation identity. Preserve the original operation body/parent across retries. Reconcile acknowledged ID into the pending row; append by server ID once only. A response for a previous account/work/page must not touch the current draft or list.

### Notification behavior

Generic Main comment emission targets the actual post author, canonical comment ID/post ID and optional parent focus; event gate applies block/preferences and dedupe key contains actor/post/comment. It does not independently notify the parent author. Native Reader/Showcase currently do not emit an explicit inbox event. Do not claim cross-surface notification parity from installation or from these source tests. The profile-Verse `emitVersePostCommented` API has a different resource model and must not be reused for native work comments. Main share recipient mapping is verified separately from external chooser success.

## Hidden checks and dependencies (not a duplicate product ledger)

| Finding / product dependency | Owner / platforms | State / evidence |
| --- | --- | --- |
| Disabled/foreign/hidden reply and native authority bypass through generic feed create; F5 | Server / API used by all clients | reported → investigating → source-fixed → reviewed at195c68f; 14 independently rerun negative/replay checks; runtime rollout pending |
| Native acknowledged/recovered create; F5.6–F5.9 | Server contract, Android implementation, iMac review / both phones | source-fixed → reviewed at195c68f; 30 service +19 atomic SQL checks independently pass; live catalog/runtime/PostgREST verification and rollout pending |
| Reader save identity, refresh and Main Saved re-entry; F4/F6 | Server projection, Android native save action / both phones and API consumers | source-fixed → reviewed at272164, carried by195c68f; 14 isolated checks independently pass; no historical data rewrite; rollout pending |
| Native active membership, work scope, root/reply transaction | Server / all clients | existing disposable Reader 15/15 and Showcase 18/18 pass; deployment not re-certified |
| Work visibility/private share/name-keyed recovery/inbox request availability | Server / API | focused service suite 72/72 pass; no synthetic/live fixtures |
| Reader discussion read projection | Server / API | 10/10 pass including disabled write capabilities; stale filterPosts mock repaired |
| Search identity/privacy contract | Server / all clients | focused static contract pass; no full search census |
| Stale query/selection/navigation/session, draft/IME, presentation | Android shared client; iMac review / phones | IR-FB1-01/02/03 reviewed/pass on C6f92 at195c68f; installed/owner acceptance pending; desktop evidence is not phone certification |
| Friends profile Back scroll restoration; F2 / IR-FB1-04 | Android implementation, iMac review / both phones | reported → investigating → source-fixed in C3e4fb601; committed portal host/live measurable list restoration; matching iMac review pending; not installed/accepted |
| Inbox snapshot mutation/unread expiry | Server existing authority + Android response handling | 8 focused injected-service checks pass for scope/watermark forwarding/expiry/count/error/cursor; existing database RPC unchanged and not re-audited; no live mutation |
| Generic pagination and native reply fanout | Server contract / all clients | explicit existing limitation; no fabricated completeness |
| Native comment notifications | Server / all clients | existing absence recorded; no real notifications sent; product parity unproven |
| Combined build + legal/native/dependency/deploy guards + both replacement receipts | Server assembly, Android/iMac artifacts / phones | C3e4fb601 root/frontend/legal inputs verified; scoped-S review accepted; matching client PASS pending; then direct authorized assembly/rollout/handoff, live receipt before installation; installed R7 unchanged |

Focused evidence: `docs/reports/feed-batch1-server-evidence/`, plus independent review195c68f. Proposal SQL was applied/rolled back only in disposable databases; shared production remains unapplied pending client clearance and live prerequisites under already-granted authority. Isolated PostgreSQL18.4/minimal fixtures are not a Supabase17.6 production certificate. Closed Photo312/Video323-event1928 recovery proof remains intact; operations 0947aa67 and 20dcb1ce were not replayed. No repeated tests, phone polls, builds, collectors, broad audits, shared SQL or deployments occurred for this reconciliation.
