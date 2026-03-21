# Final Security Hardening Report

## Part 1: RLS Coverage
### Tables completed (list each with migration number)
- `016_rora_rls.sql` -> `rora`
- `017_user_profiles_rls.sql` -> `user_profiles`
- `018_oauth_identities_rls.sql` -> `oauth_identities`
- `019_pending_signups_rls.sql` -> `pending_signups`
- `020_email_verification_codes_rls.sql` -> `email_verification_codes`
- `021_dm_threads_rls.sql` -> `dm_threads`
- `022_dm_members_rls.sql` -> `dm_members`
- `023_main_message_threads_rls.sql` -> `main_message_threads`
- `024_main_message_participants_rls.sql` -> `main_message_participants`
- `025_verse_search_history_rls.sql` -> `verse_search_history`
- `026_rora_main_settings_rls.sql` -> `rora_main_settings`
- `027_user_connectors_rls.sql` -> `user_connectors`
- `028_inbox_events_rls.sql` -> `inbox_events`
- `029_verse_activity_events_rls.sql` -> `verse_activity_events`
- `030_user_presence_rls.sql` -> `user_presence`
- `031_verse_user_settings_rls.sql` -> `verse_user_settings`
- `032_verse_boards_rls.sql` -> `verse_boards`
- `033_verse_board_items_rls.sql` -> `verse_board_items`
- `034_saved_content_rls.sql` -> `saved_content`
- `035_call_sessions_rls.sql` -> `call_sessions`
- `036_call_participants_rls.sql` -> `call_participants`
- `037_verse_chat_memberships_rls.sql` -> `verse_chat_memberships`

### Policies added per table
- `rora`: `self_select`, `self_update`
- `user_profiles`: `authenticated_select`, `owner_update`
- `oauth_identities`: `owner_select`, `owner_delete`
- `pending_signups`: no authenticated policies by design; RLS enabled
- `email_verification_codes`: no authenticated policies by design; RLS enabled
- `dm_threads`: `dm_threads_select_member`
- `dm_members`: replaced own-row read with `dm_members_select_thread_member`
- `main_message_threads`: `main_threads_select_participant`
- `main_message_participants`: replaced own-row read with `main_participants_select_thread_member`
- `verse_search_history`: `owner_select`, `owner_insert`, `owner_delete`
- `rora_main_settings`: `owner_select`, `owner_insert`, `owner_update`
- `user_connectors`: `uc_owner_select`, `uc_owner_delete`
- `inbox_events`: `owner_select`, `owner_update`, `owner_delete`
- `verse_activity_events`: `recipient_select`, `actor_insert`
- `user_presence`: `authenticated_select`, `owner_insert`, `owner_update`
- `verse_user_settings`: dropped legacy `allow_all_*` public policies; added `owner_select`, `owner_insert`, `owner_update`
- `verse_boards`: `public_or_owner_select`, `owner_insert`, `owner_update`, `owner_delete`
- `verse_board_items`: `board_visible_select`, `board_owner_insert`, `board_owner_delete`
- `saved_content`: `owner_select`, `owner_insert`, `owner_delete`
- `call_sessions`: `participant_select`
- `call_participants`: `own_select`
- `verse_chat_memberships`: `member_select`

### Any tables skipped and why
- None. All 22 target tables were migrated and verified live.

### Verification results
Preflight baseline before applying the new migrations:
- `rora`, `user_profiles`, `oauth_identities`, `pending_signups`, `email_verification_codes`, `verse_search_history`, `rora_main_settings`, `inbox_events`, `verse_activity_events`, `user_presence`, `verse_boards`, `verse_board_items`, `saved_content`, `call_sessions`, `call_participants`, and `verse_chat_memberships` all had `rowsecurity=false` and no policies.
- `dm_threads` already had `dm_threads_select_member`.
- `dm_members` already had `dm_members_select_own`.
- `main_message_threads` already had `main_threads_select_participant`.
- `main_message_participants` already had `main_participants_select_own`.
- `user_connectors` already had `uc_owner_select`.
- `verse_user_settings` still had the unsafe public `allow_all_select`, `allow_all_insert`, `allow_all_update`, and `allow_all_delete` policies.

Live apply and immediate verification were run sequentially against `DATABASE_URL`, one file at a time, in this exact order:
- `016_rora_rls.sql`: `rora` -> `rowsecurity=true`, policies `self_select,self_update`
- `017_user_profiles_rls.sql`: `user_profiles` -> `rowsecurity=true`, policies `authenticated_select,owner_update`
- `018_oauth_identities_rls.sql`: `oauth_identities` -> `rowsecurity=true`, policies `owner_delete,owner_select`
- `019_pending_signups_rls.sql`: `pending_signups` -> `rowsecurity=true`, policies `<none>`
- `020_email_verification_codes_rls.sql`: `email_verification_codes` -> `rowsecurity=true`, policies `<none>`
- `021_dm_threads_rls.sql`: `dm_threads` -> `rowsecurity=true`, policies `dm_threads_select_member`
- `022_dm_members_rls.sql`: `dm_members` -> `rowsecurity=true`, policies `dm_members_select_thread_member`
- `023_main_message_threads_rls.sql`: `main_message_threads` -> `rowsecurity=true`, policies `main_threads_select_participant`
- `024_main_message_participants_rls.sql`: `main_message_participants` -> `rowsecurity=true`, policies `main_participants_select_thread_member`
- `025_verse_search_history_rls.sql`: `verse_search_history` -> `rowsecurity=true`, policies `owner_delete,owner_insert,owner_select`
- `026_rora_main_settings_rls.sql`: `rora_main_settings` -> `rowsecurity=true`, policies `owner_insert,owner_select,owner_update`
- `027_user_connectors_rls.sql`: `user_connectors` -> `rowsecurity=true`, policies `uc_owner_delete,uc_owner_select`
- `028_inbox_events_rls.sql`: `inbox_events` -> `rowsecurity=true`, policies `owner_delete,owner_select,owner_update`
- `029_verse_activity_events_rls.sql`: `verse_activity_events` -> `rowsecurity=true`, policies `actor_insert,recipient_select`
- `030_user_presence_rls.sql`: `user_presence` -> `rowsecurity=true`, policies `authenticated_select,owner_insert,owner_update`
- `031_verse_user_settings_rls.sql`: `verse_user_settings` -> `rowsecurity=true`, policies `owner_insert,owner_select,owner_update`
- `032_verse_boards_rls.sql`: `verse_boards` -> `rowsecurity=true`, policies `owner_delete,owner_insert,owner_update,public_or_owner_select`
- `033_verse_board_items_rls.sql`: `verse_board_items` -> `rowsecurity=true`, policies `board_owner_delete,board_owner_insert,board_visible_select`
- `034_saved_content_rls.sql`: `saved_content` -> `rowsecurity=true`, policies `owner_delete,owner_insert,owner_select`
- `035_call_sessions_rls.sql`: `call_sessions` -> `rowsecurity=true`, policies `participant_select`
- `036_call_participants_rls.sql`: `call_participants` -> `rowsecurity=true`, policies `own_select`
- `037_verse_chat_memberships_rls.sql`: `verse_chat_memberships` -> `rowsecurity=true`, policies `member_select`

The verification query after each file was:

```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE tablename = '[table_name]';

SELECT policyname, cmd, roles
FROM pg_policies
WHERE tablename = '[table_name]';
```

Each step matched the expected policy set from the migration file, and no rollback/stop condition was triggered.

### Total RLS coverage across entire platform (X of Y tables)
- `39 of 73` public base tables now have `rowsecurity=true` in the live database after this pass.

## Part 2: Cloud Vision Integration
### API key environment variable confirmed
- Code now reads `GOOGLE_VISION_API_KEY` at worker startup and logs a warning when it is missing.
- Local repo state did not prove the Railway embed-worker env is populated. `embed-worker/.env` is absent locally, and the current shell environment reported `GOOGLE_VISION_API_KEY=false`.
- Result: code path is implemented; production env presence must still be confirmed in Railway outside this workspace.

### check_image_safety and evaluate_safety functions added
- Added `LIKELIHOOD_SCORE`
- Added `check_image_safety(image_url, api_key)`
- Added `evaluate_safety(annotation)`
- Preserved lazy import behavior via `_lazy_requests()`
- Added `extract_candidate_image_urls(media)` so the worker scans the same image candidates it already considers for CLIP

### Integration point in job processing confirmed
- SafeSearch now runs after media normalization / image URL extraction and before CLIP processing in `process_queue()`
- Text-only posts skip scanning because the guard is `if GOOGLE_VISION_API_KEY and image_urls:`
- The strongest action is aggregated across all candidate images for the job: `remove > review > pass`

### Fail-open behavior confirmed
- Vision API call failures return `{}` from `check_image_safety()`
- Empty annotations increment `safety_errors` and continue normal processing
- There is no crash path tied to Vision API failure

### Batch summary counters added
- `safety_scanned`
- `safety_removed`
- `safety_flagged`
- `safety_errors`

### Verification results
- `python -m py_compile embed-worker/rora_embed_worker.py` passed
- `backend-logic/tests/confidence.mjs` asserts the worker contains:
  - env read and startup warning
  - helper functions
  - pre-CLIP integration point
  - `moderation_subject_state` upsert SQL
  - removal note update SQL
  - batch summary counters
- The `remove` path now:
  - looks up `user_id` and `verse_subaccount_id` from `rora_posts`
  - upserts `moderation_subject_state`
  - marks the embedding job `done` with a removal note
  - skips CLIP / feature upsert
- The `review` path now:
  - upserts `quarantined` / `pending_review`
  - keeps the existing embedding flow intact

### Any issues encountered
- Runtime positive-path validation against Google Vision was not possible from local repo state because no local embed-worker env file or shell key was present.

## Part 3: LiveKit Webhook Verification
### Current implementation found (describe what existed)
- A webhook handler already existed in `callService.handleWebhook`
- Signature verification logic already used `WebhookReceiver`, but raw-body handling and final guardrail hardening were the remaining concerns from the brief

### Problems identified (A/B/C/D/E from the checklist)
- `A`: raw body needed to be guaranteed at the route level instead of relying on JSON parser workarounds
- `C`: removed the unused `LIVEKIT_WEBHOOK_SECRET` gate so verification is always tied to the SDK path that matters
- `E`: explicit missing-`Authorization` rejection is now enforced
- `D`: local repo state could not confirm the required `LIVEKIT_*` env vars are present in production
- No remaining bypass path was found that could reach `processWebhookEvent` after the final change set

### Fixes applied
- In `server.js`, mounted `express.raw({ type: "application/json", limit: "2mb" })` on `/rora/main/calls/webhook` before the global JSON parser
- Removed the old JSON verify-hook workaround from the request parsing path
- In `callService.handleWebhook`:
  - stopped gating on `LIVEKIT_WEBHOOK_SECRET`
  - require `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`
  - read the raw body from the `Buffer` produced by `express.raw`
  - require the `Authorization` header
  - use `WebhookReceiver.receive(rawBody, authHeader)` as the only verification gate
  - log verification failures with `logger.warn`
  - return `401` on missing or invalid signatures

### Raw body parsing confirmed
- Structural verification passed in `backend-logic/tests/confidence.mjs`
- `server.js` now mounts the webhook raw parser before `express.json()`

### Rejection behavior confirmed (401 on bad/missing signature)
- Structurally confirmed in the handler implementation:
  - missing `Authorization` returns `401`
  - invalid signature path returns `401`
  - verified events alone reach `processWebhookEvent`
- Runtime negative smoke tests could not be executed locally because the current backend `.env` did not expose LiveKit credentials; the handler would return `503` in this local state before signature checks

### LIVEKIT env vars confirmed present in Railway
- Not confirmed from Railway. Only local repo state was verifiable here.
- Local repo state at verification time:
  - `LIVEKIT_API_KEY=false`
  - `LIVEKIT_API_SECRET=false`
  - `LIVEKIT_URL=false`
- Production presence must be confirmed directly in Railway.

### Any issues that could not be resolved
- Positive-path signed webhook validation and external env confirmation remain blocked on out-of-band Railway access.

## Part 4: Console Logging Cleanup
### Full search results - files found with remaining console calls
The final remaining production-path files before this pass were:
- `backend-logic/roraArch/services/inboxService.js` -> `16`
- `backend-logic/roraArch/services/recommendationService.js` -> `2`
- `backend-logic/roraArch/models/verseHubModel.js` -> `7`
- `backend-logic/roraArch/models/verseEventModel.js` -> `7`
- `backend-logic/roraShell/shellService.js` -> `9`

### Files migrated (list each with call count replaced)
- `backend-logic/roraArch/services/inboxService.js` -> replaced `16`
- `backend-logic/roraArch/services/recommendationService.js` -> replaced `2`
- `backend-logic/roraArch/models/verseHubModel.js` -> replaced `7`
- `backend-logic/roraArch/models/verseEventModel.js` -> replaced `7`
- `backend-logic/roraShell/shellService.js` -> replaced `9`

### Files confirmed already clean from previous passes
- The final `rg` sweep confirmed the remaining service/controller/model backlog from earlier passes had already been migrated before this report was written.

### Final verification - zero console calls remaining
- Final command result with approved exclusions:

```text
rg -n "console\.(log|warn|error)" backend-logic \
  -g "!backend-logic/tests/**" \
  -g "!backend-logic/**/scripts/**" \
  -g "!backend-logic/priv-portal-dist/**" \
  -g "!backend-logic/roraArch/contracts/__checks__.js"
```

- Result: `NO_HITS`

### Any exceptions (test files, CLI scripts)
- `backend-logic/tests/**`
- `backend-logic/**/scripts/**`
- `backend-logic/priv-portal-dist/**`
- `backend-logic/roraArch/contracts/__checks__.js`

## Platform Security Summary
This pass closed the highest-risk remaining backend gaps from the brief:
- the live production database now has RLS on the remaining 22 high-sensitivity tables covered here
- `verse_user_settings` is no longer effectively public
- the embed worker now has a SafeSearch moderation gate before CLIP with fail-open behavior and moderation-state writes
- the LiveKit webhook path now depends on route-level raw-body parsing and verified signatures only
- backend production-path `console.*` usage is reduced to the explicitly allowed exclusions

What is now fully covered in this pass:
- sequential live RLS application with per-table verification
- worker-side image safety enforcement plumbing
- webhook signature enforcement plumbing
- backend logger cleanup inside the allowed sweep scope

What still remains open:
- external confirmation of Railway env presence for `GOOGLE_VISION_API_KEY` and `LIVEKIT_*`
- a real signed LiveKit positive-path smoke test in an environment with valid credentials
- the deferred architectural items from the brief only: PhotoDNA integration, large `verseService` decomposition, broader automated test coverage, ANN indexing, feed diversity work, taste-vector architecture work, and broader cache / migration-framework redesign
