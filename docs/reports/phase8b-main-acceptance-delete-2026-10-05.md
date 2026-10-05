# Main deletion acceptance proof — 2026-10-05

Status: the existing single and batch Main deletion implementation passed the delegated current-schema verification. This commit adds proof and evidence only. No production source change, migration, production mutation, deployment, or claim of phone acceptance is included.

## Exact existing response contract

- `DELETE /rora/main/content/:postId`: HTTP 200, `{ "deleted": true, "postId": 123 }` for one owned Main post.
- `POST /rora/main/content/delete-batch`, body `{ "postIds": [123, 124] }`: HTTP 200, `{ "deleted": true, "postIds": [123, 124], "count": 2 }` after deleting the exact requested owned Main set.
- Missing, another author's, Verse-origin, or already-deleted targets: HTTP 404, `{ "error": "Content not found" }`. Repeated calls are effect-idempotent: the response is 404 and no further dependent rows or invalidation state change.
- Mixed-ownership or partially missing batches return 404 before any saved-item, like, comment, post, or cleanup mutation. Duplicate ids are rejected by the existing real Zod route validation with HTTP 400. Unauthenticated calls return 401 at the fixture auth boundary.

`deleteOwnedMainContent` first resolves the exact set owned by the session user with `verse_type IS NULL`. Only after all requested ids match does it remove dependencies and posts. The production route validation rejects duplicate batch ids before this model is called. This proof found no source defect in the requested cases.

## Verification

`mainContentDelete.pgproof.mjs` mounts the actual Main Express router, including route ordering, Zod validation, rate limits, handlers, model, shared Supabase client, media dispatcher, and current database triggers. It uses a new `msg_main_delete_acceptance` clone from the coordinator's current template, with no additional or historical migrations. PostgreSQL and PostgREST run inside the isolated proof environment. Six synthetic post fixtures include requested single/batch targets, an unrelated owned post, another author's post, and an owned Verse post; each has comments, likes and a saved item. Five include synthetic owned-media records and reference pointers.

Only signed-in account eligibility is doubled with synthetic cookie sessions, and the external Cloudflare fetch is forced to return HTTP 503. The real purge implementation handles that provider failure and the real SQL persists `last_error_code='purge_failed'`. No provider requests leave the proof environment. This does not claim an installed-client session test.

Command (from backend-logic):

```sh
RORA_PROOF_STATE=/absolute/private/proof-state.json \
RORA_PROOF_EVIDENCE=/absolute/main-delete-pgproof.json \
sg docker -c 'node --experimental-test-module-mocks --test tests/mainContentDelete.pgproof.mjs'
```

Final result: **6/6 tests passed**.

1. Unauthenticated and other-author requests leave the entire fixture snapshot unchanged, including dependent rows and media queues.
2. Mixed ownership, missing id, owned Verse target, and duplicate batch ids are rejected without side effects.
3. Single author deletion returns the exact 200 contract, removes post/comments/likes/saves, advances the durable invalidation generation, records the failed CDN attempt, and retains an incomplete `media_object_cleanup` task carrying the old object reference.
4. The deleted post returns 404 to both authors' detail reads, disappears from Main list, and repeated deletion returns 404 without further database or CDN work.
5. Batch deletion returns count 2 for exactly those two posts, queues both media objects despite the failed purge, and repeated batch deletion has no further effects.
6. All three unrelated fixtures preserve their posts, comments, likes, saved entries, and media authority; their objects are not queued for cleanup.

## Media completion boundary

Post deletion does not claim synchronous physical erasure. Anonymous and other-user byte authority is denied immediately after the final post reference disappears. The uploader's existing ownership fallback still permits their own object while physical cleanup is queued. This was measured and is stated explicitly rather than asserting the object was erased. The invalidation generation remains ahead of the processed generation and the object cleanup tasks remain incomplete after the forced provider failure, making the remaining work durable and retryable. Worker completion and CDN removal remain separate from this deletion response.

Evidence: `phase8b-main-acceptance-content-2026-10-05-evidence/main-delete-pgproof.json`. The dedicated app and PostgREST are removed; the coordinator owns final cleanup of the shared proof environment and retained clone. Live disposable fixture checks, operator request correlation, and device acceptance remain with the coordinator.
