# Feed Batch 1 — server contract handoff

Status: investigation and source repair; not deployed, reviewed, assembled or installed. Android's complete product specification is `android/feed-repair-batch1` at `f15aa009ca79e97e8ede5d769c2ad2fbdd78c744`, `docs/reports/feed-batch1/brief.md`. The requirement ledger remains that branch's `docs/reports/feed-batch1/ledger.md`; do not create competing implementations or a second product ledger. Android owns shared client source, iMac independent review/iOS adaptation, server backend and combined assembly. Server dependencies and hidden checks are below.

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

`POST /rora/main/saved/toggle` => `{saved}`; no saveCount acknowledgment. Reader's native `PUT /verses/:verseId/reader/works/:workId/save` body `{saved:boolean}` is explicit desired state and uses `content_type=reader_work,source_verse_key=verse:<id>`. Keep native save identity when adapting Reader; a generic contentType key can create a separate saved item. Feed like/comment/view/share/save stats come from post counters. Native comment writes increment comment_count only for roots; native totals/previews may include replies. Do not substitute rendered root length for an authoritative counter.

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

Generic text schema max 5,000. Main-native posts retain Main allowComments/replyPermission enforcement. Source repair now rejects disabled Verse comments, invalid/foreign/hidden parent references and native-work nesting/text bypasses before canonical insertion. This repair is not deployed yet.

### Reliable operation dependency — server-owned, unresolved for native writes

Generic POST already accepts UUID `Idempotency-Key`; kind `main_comment`, keyed payload fingerprint, account-bound 30-day receipt, replay returns the original ID and skips repeat counter/notification. Recovery: `GET /rora/main/actions/main_comment/:operationId` => `{state:'committed',committed:true,operationId,result:{interaction}}`. Initial `{comment}` and recovered `{interaction}` are deliberately different wrappers. Same key/different payload => 409 idempotency_conflict. 410 committed unavailable/expired must never cause a new-ID resend. Only explicit 404 `operation_not_found` means no receipt; 503 is uncertain. Recovery rechecks resource/Verse access; inaccessible content is not permission to recreate. Cancellation is not supported for main_comment.

Existing Reader/Showcase POSTs ignore operation headers and call their native RPC directly. They are NOT safe to replay after a lost response. Android must not ship native retry behavior against that runtime, nor substitute generic insertion to evade native authority. Server is preparing a small transactional adapter using the existing main_comment receipt table and the existing native RPCs. This needs an explicitly scoped database addition/API rollout before dependent installation; final exact contract and isolated proof will follow. No production mutation has occurred.

Client scope key must include authenticated account, canonical Verse instance, work, recipe and operation identity. Preserve the original operation body/parent across retries. Reconcile acknowledged ID into the pending row; append by server ID once only. A response for a previous account/work/page must not touch the current draft or list.

### Notification behavior

Generic Main comment emission targets the actual post author, canonical comment ID/post ID and optional parent focus; event gate applies block/preferences and dedupe key contains actor/post/comment. It does not independently notify the parent author. Native Reader/Showcase currently do not emit an explicit inbox event. Do not claim cross-surface notification parity from installation or from these source tests. The profile-Verse `emitVersePostCommented` API has a different resource model and must not be reused for native work comments. Main share recipient mapping is verified separately from external chooser success.

## Hidden checks and dependencies (not a duplicate product ledger)

| Finding / product dependency | Owner / platforms | State / evidence |
| --- | --- | --- |
| Disabled/foreign/hidden reply bypass through generic feed create; F5 | Server / API used by all clients | source-fixed, pending review/rollout; 12 isolated negative/replay tests |
| Native acknowledged/recovered create; F5.6–F5.9 | Server contract, Android implementation, iMac review / both phones | investigating; no safe native retry contract on installed API |
| Native active membership, work scope, root/reply transaction | Server / all clients | existing disposable Reader 15/15 and Showcase 18/18 pass; deployment not re-certified |
| Work visibility/private share/name-keyed recovery/inbox request availability | Server / API | focused service suite 72/72 pass; no synthetic/live fixtures |
| Reader discussion read projection | Server / API | 9/9 pass after correcting stale test mock (filterPosts); no production source change for mock repair |
| Search identity/privacy contract | Server / all clients | focused static contract pass; no full search census |
| Stale query/selection/navigation/session, draft/IME, presentation | Android shared client; iMac review / phones | awaiting exact implementation and review; source tracing alone is not proof |
| Inbox snapshot mutation/unread expiry | Server existing authority + Android response handling | source traced; targeted mutation test still pending; no live read/delete mutation |
| Generic pagination and native reply fanout | Server contract / all clients | explicit existing limitation; no fabricated completeness |
| Native comment notifications | Server / all clients | existing absence recorded; no real notifications sent; product parity unproven |
| Combined build + legal/native/dependency/deploy guards + both replacement receipts | Server assembly, Android/iMac artifacts / phones | waiting for complete C and matching exact-source review; installed R7 unchanged |

Focused evidence: `docs/reports/feed-batch1-server-evidence/focused-checks.json` and its logs. Closed Photo312/Video323-event1928 recovery proof remains intact; operations 0947aa67 and 20dcb1ce were not replayed. No phone polls, rebuilds, collectors, broad audits, migrations or deployments were run for preparation.
