# Reader request and query ledger

Counts describe the current client runtime in `rora-frontend/src/blocks/features/reader/useReaderRuntime.js` and backend fan-out in `backend-logic/verseArch/recipes/readerRuntimeService.js`. They are bounds for layout variants: moving a surface must not duplicate its owner hook or turn a batch into per-slot requests.

| User/runtime event | Client calls | Backend/query behavior |
|---|---:|---|
| Initial Reader entry | 3 in parallel | `GET reader/runtime`, `GET reader/works?lifecycle=active&limit=24`, Resource Core list `limit=24`. |
| Initial owner entry | +1 after runtime authority resolves | Archived works list, `limit=24`. |
| Direct deep link to an unloaded work | +1 | Typed work item GET; denied/missing is one indistinguishable unavailable result. |
| Active works list | 1 per page | Server page min 6/max 48/default 24; featured phase then regular phase. Extras are one saved query, one presence query, one discussion-preview RPC, then two batched profile reads—not N+1. |
| Load more active/archived works | 1 | Client requests up to 48 for subsequent active pages; backend caps 48. |
| Saved destination | 1 on entry | Saved-work GET `limit=48`; inaccessible/archived items are omitted. |
| References destination | 0 after initial load | Uses the initial Resource Core page; Load more adds one cursor request. |
| Open already-loaded work | 0 immediate item GET | Uses normalized list projection; presence heartbeat posts immediately and discussion GET occurs only when enabled. |
| Work presence | 1 immediately, then every 25 seconds while open | POST rate limit is 6/minute; backend uses a work-scoped, TTL-driven `verse_chat_presence` key and omits current viewer. |
| Archive supplementary refresh | 1 every 30 seconds | Active works GET `limit=48`; batched saved/presence/discussion previews are refreshed with it. |
| Discussion | 1 initial GET; one POST per root/reply; one GET per cursor page | Roots default 10/max 20; replies max 100; create uses `create_reader_comment_v1`. Currently unreachable from real projection because of the documented flag defect. |
| Member profile dialog | 1 | Profile plus saved works are resolved together; saved list is bounded. |
| Save/unsave work | 1 PUT | Canonical `saved_content` coordinate; write rate 60/minute. |
| Share archive | 0 network calls | Web Share API or clipboard; URL excludes Reader work coordinate. |
| Share public work | 0 Reader transport calls | Emits the singular `SHARE_POST` intent; non-public work has no share action. |
| Open public link/text reference | 0 access calls | Links open safely; text uses local `ReaderDialog`. |
| Open file/image/PDF reference | 1 | Fresh Resource Core access grant; raw storage URL is never reconstructed by Reader. |
| Create text-only work | create + typed item GET | Generic post create followed by current typed work fetch. |
| Create work with file | Resource upload + create + typed item GET | Upload precedes work save; durable Resource id is attached; body/ref/file bounds still apply. |
| Edit/feature/archive/restore | 1 mutation | Typed RPC path with revision/CAS and idempotency coordinates; archive/restore are owner-only. |

Rate limits per 60 seconds: typed reads 120, save 60, presence 6, comments 20, profile/notes/favourites/curator writes 10, work edit 20, feature 30, archive/restore 12 (`readerRoutes.js:52-238`).
