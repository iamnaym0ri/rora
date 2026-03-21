# Rora Hardening Phase 2 Report

**Date:** 2026-03-18
**Builds on:** `docs/audit-hardening-report-2026-03-18.md` (Phase 1)
**Brief:** `docs/parkingLot.md` (Phase 2 Implementation Brief)

---

## RLS Coverage

### Tables completed with new policies (8 tables, migrations 008–015)

| Migration | Table | Policies Added |
|-----------|-------|----------------|
| 008 | `verse_chat_messages` | SELECT via `verse_chat_memberships` + `verse_sub_accounts` join; INSERT/UPDATE/DELETE via `sender_subaccount_id` ownership |
| 009 | `rora_post_likes` | SELECT: any authenticated; INSERT/DELETE: `user_id = get_app_user_id()` |
| 010 | `rora_post_shares` | SELECT: any authenticated; INSERT/DELETE: `user_id = get_app_user_id()` |
| 011 | `rora_post_views` | SELECT: own views only; INSERT: `user_id = get_app_user_id()` |
| 012 | `friends` | SELECT: either party; INSERT/DELETE: `user_id = get_app_user_id()` |
| 013 | `verse_sub_accounts` | SELECT: any authenticated (social data); INSERT/UPDATE: `user_id = get_app_user_id()` |
| 014 | `verse_feed_events` | SELECT: own events via `subaccount_id` → `verse_sub_accounts` join; INSERT: same ownership check |
| 015 | `verse_feed_user_profiles` | SELECT: own profile via `subaccount_id` → `verse_sub_accounts` join; INSERT/UPDATE: same ownership check |

**Note:** `verse_feed_events` and `verse_feed_user_profiles` use `subaccount_id` (not `user_id`) — required EXISTS subquery through `verse_sub_accounts` to verify ownership.

### Total RLS coverage
- Phase 1: 4 tables (rora_posts, main_messages, dm_messages, rora_comments)
- Phase 2: 8 tables (above)
- **Total: 12 tables with RLS policies**
- All applied via Supabase MCP; local migration SQL files saved in `backend-logic/migrations/` and adopted into `supabase/migrations/`

### Verification
All migrations applied successfully. Backend uses `service_role` key which bypasses RLS — existing operations unaffected.

---

## Profile Moderation Hooks

### Functions added to `moderationArch/moderationHooks.js`
- `moderateUserProfile({ userId, textPayload, mediaPayload, metadataSnapshot })` — normalizes as `user_profile` subject, runs through `decisionService.moderateAtWriteTime()`
- `moderateVerseProfile({ userId, subaccountId, verseType, textPayload, mediaPayload, metadataSnapshot })` — normalizes as `verse_profile` subject, same decision flow

### Write paths hooked
| File | Function | Hook |
|------|----------|------|
| `roraArch/services/identityService.js` | Profile update handler | `moderateUserProfile()` — fires after bio/pfp/banner/background write |
| `verseArch/verseModel.js` | `updateProfileDataForSubAccId()` | `moderateVerseProfile()` — fires after subaccount profile data write |

Both use fire-and-forget pattern with `logger.error` catch (no longer silent).

---

## Zod Schema Coverage

### New schemas added (9)

| Schema | File | Validates |
|--------|------|-----------|
| `versePostCreateSchema` | `verseArch/schemas/versePostCreateSchema.js` | caption, tags, verseType, aestheticId, visibility |
| `verseDmSendSchema` | `verseArch/schemas/verseDmSendSchema.js` | verseType, threadId, content, mediaUrl, replyToMessageId |
| `verseChatSendSchema` | `verseArch/schemas/verseChatSendSchema.js` | verseType, channelKey, content, replyToId |
| `feedEventSchema` | `verseArch/schemas/feedEventSchema.js` | postId, eventType, verseType, dwellMs |
| `friendRequestSchema` | `roraArch/schemas/friendRequestSchema.js` | targetUserId |
| `bugReportSchema` | `roraArch/schemas/bugReportSchema.js` | title, description, category, steps_to_reproduce, affected_area |
| `feedbackSchema` | `roraArch/schemas/feedbackSchema.js` | category, subject, body, verse_type, origin_architecture |
| `appealSchema` | `roraArch/schemas/appealSchema.js` | subject_type (enum), subject_id, appellant_statement (min 20), subaccount_id |
| `waitlistSchema` | `roraArch/schemas/waitlistSchema.js` | email (email format), name, instagram_handle, reason |

### Endpoints now validated (14 total)

**Phase 1 (5):** register, login, content/create, messages/send, moderation/report
**Phase 2 (9):** aesthetic/posts/create, dm/message, chat/send, feed/event, friendsList, bug-report, feedback, appeal, waitlist

### Wiring summary
- `verseController.js` — 4 schemas wired (versePostCreate, verseDmSend, verseChatSend, feedEvent). For multipart routes (dm/message, chat/send, posts/create), validate middleware placed after multer.
- `mainController.js` — 1 schema wired (friendRequest on `/friendsList`)
- `moderationController.js` — 3 schemas wired (bugReport, feedback, appeal)
- `waitlistRoute.js` — 1 schema wired (waitlist)

---

## Remaining Gap Fixes

### getThreads preview filter (Part 4) — Done (Phase 1)
`messagingService.getThreads` now extracts `lastMessage` objects from all threads, runs them through `filterMainMessages`, and nulls out any filtered previews before returning.

### Pagination privacy filter (Part 5) — Done (Phase 1)
`contentDeliveryService.getJoinedVerseFeed` uses iterative fetch-filter loop: `batchSize = limit * 2`, `maxIterations = 5`. Keeps fetching and filtering until `limit` visible items are collected or result set exhausted.

---

## Rate Limiting Additions

### Endpoints added in Phase 2

| Endpoint | Key | Window | Limit | Controller |
|----------|-----|--------|-------|------------|
| POST /moderation/bug-report | `bugrpt:${userId}` | 3600s | 5 | moderationController.js |
| POST /moderation/feedback | `feedback:${userId}` | 3600s | 10 | moderationController.js |
| POST /moderation/appeal | `appeal:${userId}` | 3600s | 3 | moderationController.js |
| POST /register | `register:${ip}` | 3600s | 5 | mainController.js |
| POST /verses/posts/:postId/comments | `comment:${userId}` | 60s | 20 | verseController.js |

### Previously rate-limited (Phase 1)
content/create, messages/send, friendsList, dm/message, chat/send, feed/event, aesthetic/posts/create, moderation/report

### Notes
- `POST /waitlist` already has its own in-memory IP rate limiter (3/hour) — no change needed
- `POST /verses/boards` save endpoint does not exist as a separate high-traffic route — board item operations go through `/boards/:boardId/items` which is low-volume

---

## Structured Logging

### Logger created
`backend-logic/shared/logger.js` — pino instance with:
- `LOG_LEVEL` env var support (default: `info`)
- `service: "rora-backend"` base field
- ISO timestamps
- pino-pretty transport in development, JSON in production

### pino-http middleware added
`server.js` — replaces manual `console.log("Incoming:", req.method, req.path)` with `pinoHttp({ logger })`. Automatically logs every request with method, path, status, response time, and request ID. Health check (`/`) excluded via `autoLogging.ignore`.

### High-value log locations replaced

| File | What changed |
|------|-------------|
| `server.js` | Startup, session store init, route attachment, unhandled rejection/exception, OAuth host check — all switched from `console.log`/`console.error` to `logger.info`/`logger.warn`/`logger.fatal`/`logger.error` |
| `shared/db.js` | Supabase client init, anon key warning — switched to `logger.info`/`logger.warn` |

### Moderation hook error logging fixed

**16 `.catch(() => {})` calls replaced** across these files:

| File | Catches fixed |
|------|--------------|
| `verseArch/verseService.js` | 4 (moderateVerseDm ×2, moderateVersePost ×2) |
| `verseArch/verseModel.js` | 1 (moderateVerseProfile) |
| `roraArch/services/lookIntoService.js` | 1 (moderateVerseDm) |
| `roraArch/services/verseBridgeService.js` | 1 (moderateVerseDm) |
| `roraArch/services/messagingService.js` | 1 (moderateMainDm) |
| `roraArch/services/identityService.js` | 1 (moderateUserProfile) |
| `roraArch/services/mainContentService.js` | 1 (moderateComment) |
| `roraArch/services/feedInteractionService.js` | 1 (moderateComment) |
| `shared/sharedModels.js` | 3 (moderateSharedContent ×3) |
| `moderationArch/moderation/decisionService.js` | 1 (recordSystemEvent) |
| `moderationArch/moderation/asyncMediaReview.js` | 1 (recordSystemEvent) |

All now log with `logger.error({ err, context: "moderationHook" }, "Moderation hook failed")` — preserving fire-and-forget behavior while making failures visible in structured logs.

### Dependencies added
- `pino` (runtime)
- `pino-http` (runtime)
- `pino-pretty` (dev)

---

## Migration Framework

### Setup completed
- `supabase init` — created `supabase/` directory with `config.toml`
- `supabase/migrations/` — all 15 migration files copied with timestamp-prefixed naming:
  ```
  20260316000001_account_creation_hardening.sql
  20260316000002_auth_providers_and_email_verification.sql
  ...
  20260316000015_verse_feed_user_profiles_rls.sql
  ```

### Remaining setup (requires user action)
The following steps require Supabase authentication:

```bash
# 1. Login to Supabase CLI
npx supabase login

# 2. Link to project
npx supabase link --project-ref tsghhaohnxlbdsrawsbc

# 3. Mark all existing migrations as applied (they were already run via MCP)
for ts in 20260316000001 20260316000002 20260316000003 20260316000004 20260316000005 20260316000006 20260316000007 20260316000008 20260316000009 20260316000010 20260316000011 20260316000012 20260316000013 20260316000014 20260316000015; do
  npx supabase migration repair --status applied $ts
done
```

### Migration workflow going forward
```bash
# Create new migration
npx supabase migration new descriptive_name

# Apply migrations
npx supabase db push

# Check status
npx supabase migration list
```

Original migration files remain in `backend-logic/migrations/` for reference.

---

## Files Modified

### New files
| File | Purpose |
|------|---------|
| `shared/logger.js` | pino logger singleton |
| `verseArch/schemas/versePostCreateSchema.js` | Zod schema |
| `verseArch/schemas/verseDmSendSchema.js` | Zod schema |
| `verseArch/schemas/verseChatSendSchema.js` | Zod schema |
| `verseArch/schemas/feedEventSchema.js` | Zod schema |
| `roraArch/schemas/friendRequestSchema.js` | Zod schema |
| `roraArch/schemas/bugReportSchema.js` | Zod schema |
| `roraArch/schemas/feedbackSchema.js` | Zod schema |
| `roraArch/schemas/appealSchema.js` | Zod schema |
| `roraArch/schemas/waitlistSchema.js` | Zod schema |
| `migrations/008–015_*.sql` | 8 RLS migration files |
| `supabase/migrations/20260316*.sql` | 15 adopted migration files |
| `supabase/config.toml` | Supabase CLI config |

### Modified files
| File | Changes |
|------|---------|
| `server.js` | pino-http middleware, logger imports, console→logger replacements |
| `shared/db.js` | logger import, console→logger replacements |
| `shared/sharedModels.js` | logger import, 3 catch blocks fixed |
| `roraArch/mainController.js` | friendRequestSchema import + wiring |
| `verseArch/verseController.js` | validate + 4 schema imports, wired to routes |
| `moderationArch/moderationController.js` | 3 schema imports, wired to bug-report/feedback/appeal |
| `waitlistRoute.js` | validate + waitlistSchema import, wired to route |
| `verseArch/verseService.js` | logger import, 4 catch blocks fixed |
| `verseArch/verseModel.js` | logger import, 1 catch block fixed |
| `roraArch/services/lookIntoService.js` | logger import, 1 catch block fixed |
| `roraArch/services/verseBridgeService.js` | logger import, 1 catch block fixed |
| `roraArch/services/messagingService.js` | logger import, 1 catch block fixed |
| `roraArch/services/identityService.js` | logger import, 1 catch block fixed |
| `roraArch/services/mainContentService.js` | logger import, 1 catch block fixed |
| `roraArch/services/feedInteractionService.js` | logger import, 1 catch block fixed |
| `moderationArch/moderation/decisionService.js` | logger import, 1 catch block fixed |
| `moderationArch/moderation/asyncMediaReview.js` | logger import, 1 catch block fixed |
| `package.json` | Added pino, pino-http, pino-pretty (dev) |

---

## Still Remaining

1. **Supabase CLI linking** — requires `supabase login` + `supabase link` (interactive auth). Structure is in place; user needs to run 3 commands documented above.

2. **Audit logging catch blocks** — `privilegeRouter.js` (~35 `.catch(() => {})`), `privilegeManagementService.js` (6), `privilegeAuthService.js` (7), `emergencyService.js` (5), `privilegePolicyGate.js` (1) still swallow audit event errors silently. These are audit logging calls (not moderation hooks) and were not in scope for this phase but should be addressed in a future pass.

3. **Inbox event catch blocks** — `mainContentService.js`, `feedInteractionService.js` have inbox emission `.catch(() => {})` calls (emitPostLiked, emitCommentCreated, emitMentioned, etc.) that still swallow errors. Lower priority than moderation hooks but should eventually log.

4. **Python embedding worker** — `rora_embed_worker.py` still uses plain `print()` for logging. The brief mentioned adding JSON logging via Python's `logging` module — deferred as it's a separate runtime.

5. **Deferred items (unchanged):**
   - verseService.js splitting
   - Automated test suite
   - pgvector ANN indexing
   - Feed diversity mechanism
   - Taste vector decay
   - Redis deployment
