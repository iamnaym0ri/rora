# Audit Hardening Implementation Report

**Date:** 2026-03-18
**Scope:** Fix Now items + Build Foundations from `docs/platform-audit-2026-03-16.md`

---

## Phase 1: Row-Level Security (RLS)

### What Was Implemented

Four Supabase migrations applied via MCP, adding defense-in-depth RLS policies:

| Table | Migration | Policies Added | Notes |
|-------|-----------|----------------|-------|
| `rora_posts` | 004 | SELECT (auth), INSERT/UPDATE/DELETE (owner) | RLS newly enabled |
| `main_messages` | 005 | INSERT (sender + participant), UPDATE/DELETE (sender) | Extended existing SELECT from 003 |
| `dm_messages` | 006 | INSERT (subaccount owner + thread member), UPDATE/DELETE (subaccount owner) | Extended existing SELECT from 003 |
| `rora_comments` | 007 | SELECT (auth), INSERT/UPDATE/DELETE (owner) | RLS newly enabled |

All policies target the `authenticated` role. Backend service_role key bypasses RLS — these protect against direct client access, Realtime subscriptions, and anon-key usage.

**Verification:** All 4 tables confirmed `rowsecurity=true` with correct policy names via `pg_policies` queries.

**Local files:** `backend-logic/migrations/004-007_*.sql`

---

## Phase 2: Read-Time Moderation Filters

### What Was Implemented

Wired 9 dead-code filter functions from `moderationHooks.js` into their intended call sites:

| File | Function | Filter Added |
|------|----------|-------------|
| `feedInteractionService.js` | `getInteractionsV2` | `filterComments(interactions, userId)` |
| `messagingService.js` | `getThread` | `filterMainMessages(messages, userId)` |
| `lookIntoService.js` | `getLookIntoThread` | `filterVerseDmMessages(normalized, userId)` |
| `verseBridgeService.js` | `getVerseThreadPreview` | `filterVerseDmMessages(messages, userId)` |
| `verseService.js` | `getDmMessages` | `filterVerseDmMessages(messages, userId)` |
| `verseService.js` | `getChatMessages` | `filterVerseChatMessages(messages, userId)` |
| `verseService.js` | `getVersePostComments` | `filterComments(comments, userId)` |
| `verseService.js` | `getAestheticPost` | `filterSinglePost(post, userId)` |
| `verseService.js` | `getFeedItem` | `filterSinglePost(post, userId)` |

All filters are applied before the response is sent. Moderated content (removed/quarantined/soft_hidden) is now stripped from all read paths.

---

## Phase 3: Write-Time Moderation Hooks

### What Was Implemented

| File | Function | Hook Added |
|------|----------|-----------|
| `lookIntoService.js` | `sendLookIntoMessage` | `moderateVerseDm(message, verseKey).catch(() => {})` |
| `verseBridgeService.js` | `replyToVerseDm` | `moderateVerseDm(message, verseKey).catch(() => {})` |
| `verseService.js` | `updateAestheticPost` | `moderateVersePost(post).catch(() => {})` |
| `sharedModels.js` | `updateVersePost` | `moderateSharedContent("verse_post", data).catch(() => {})` |

All hooks are fire-and-forget (`.catch(() => {})`) — moderation runs asynchronously and does not block the response.

---

## Phase 4: Specific Fixes

### 4a. Privacy Bypass in contentDeliveryService.js

**Problem:** `getJoinedVerseFeed` served posts from private accounts the viewer doesn't follow.

**Fix:** Added `filterPrivateAccountPosts()` helper that:
- Fetches author subaccount `acc_settings` and `verse_user_settings` in batch
- Checks `privacy.accountPrivate` flag per author per verse
- For private accounts, requires mutual following (same logic as `verseService.buildPrivateAccessState`)
- Also fetches viewer's `acc_settings` (following lists) in the initial subaccount query

### 4b. emitModerationNotice

**Problem:** Privilege router dynamically imports `emitModerationNotice` from `inboxService.js` but it didn't exist.

**Fix:** Added `emitModerationNotice({ userId, subjectType, subjectId, notificationType, customMessage })` export to `inboxService.js`. Creates an inbox event with `eventType: "moderation_notice"`, actor "Rora Moderation", and `status: "unread"`.

### 4c. Root Hard Cap

**Problem:** No limit on root privilege account creation.

**Fix:** Added `countActiveByTier(tier)` to `privilegeAccountModel.js` and a check in `createAccount()` — if tier is ROOT and active root count >= 3, throws 400 "Maximum number of root accounts reached (3)".

### 4d. Failed Login Audit Logging

**Problem:** 7 failure paths in `privilegeAuthService.authenticate()` had no audit trail.

**Fix:** Added `logLoginFailed(reason, accountId)` helper inside `authenticate()` that calls `auditService.recordAuditEvent()` with `actionType: LOGIN_FAILED` before each throw. Reasons logged: `rate_limit_ip`, `rate_limit_username`, `account_not_found`, `account_inactive`, `bad_password`, `bad_totp`, `ip_not_allowed`. Also added `LOGIN_FAILED` to `PRIV_AUDIT_ACTIONS` in `contracts.js`.

### 4e. CSRF Exemption Fix

**Problem:** `req.path.includes(p)` could match unintended paths (e.g., `/p/` matching any path containing that substring).

**Fix:** Changed to `req.path === p || req.path.startsWith(p)` for exact-match or prefix-match semantics.

---

## Phase 5: Rate Limiting

### What Was Implemented

Used existing `rateLimitKeyed` from `shared/rateLimit.js` via inline middleware:

| Endpoint | Controller | Key | Window | Limit |
|----------|-----------|-----|--------|-------|
| `POST /content/create` | mainController | `create:${userId}` | 60s | 10 |
| `POST /messages/send` | mainController | `msg:${userId}` | 60s | 30 |
| `POST /friendsList` | mainController | `friend:${userId}` | 300s | 20 |
| `POST /moderation/report` | moderationController | `report:${userId}` | 300s | 10 |
| `POST /verses/dm/message` | verseController | `vdm:${userId}` | 60s | 30 |
| `POST /verses/chat/send` | verseController | `vchat:${userId}` | 60s | 60 |
| `POST /verses/aesthetic/posts/create` | verseController | `vpost:${userId}` | 60s | 5 |
| `POST /verses/feed/event` | verseController | `vevt:${userId}` | 60s | 120 |

All return `429 { error: "Too many requests" }` when exceeded.

---

## Phase 6: Build Foundations

### 6a. Zod Validation

- **Installed:** `zod` added to `backend-logic/package.json`
- **Middleware:** `backend-logic/middlewares/validate.js` — generic `validate(schema)` Express middleware that returns `400 { code: "validation_error", message, details }` on failure and strips unknown fields via `.safeParse()`

### 6b. Schemas (5 most sensitive endpoints)

| Schema | File | Wired To |
|--------|------|----------|
| `registerSchema` | `roraArch/schemas/registerSchema.js` | `POST /register` |
| `loginSchema` | `roraArch/schemas/loginSchema.js` | `POST /login` |
| `createContentSchema` | `roraArch/schemas/createContentSchema.js` | `POST /content/create` |
| `sendMessageSchema` | `roraArch/schemas/sendMessageSchema.js` | `POST /messages/send` |
| `reportSchema` | `roraArch/schemas/reportSchema.js` | `POST /moderation/report` |

### 6c. Session Rotation

Added `req.session.regenerate()` before setting session user in:
- `identityService.js` → `login()` (direct login)
- `authOnboardingService.js` → `completeSignup()` (signup completion)
- `authOnboardingService.js` → OAuth callback (existing identity login)

### 6d. Standardized Error Response

- **Created:** `shared/apiError.js` with `class ApiError extends Error` — `{ code, message, details? }` shape
- **Global handler:** Updated `server.js` error handler to catch `ApiError` instances and return `err.toJSON()`

---

## Deferred Items (Not Touched)

Per user instructions, the following were explicitly deferred:
- `verseService.js` splitting (9,500+ lines)
- Automated test suite
- pgvector indexing optimization
- Feed diversity algorithm improvements
- Structured logging migration

---

## Remaining Gaps

1. **RLS on remaining tables:** Only 4 tables received new policies. `verse_chat_messages`, `verse_feed_events`, `rora_post_likes`, `rora_post_shares`, `rora_post_views`, `friends`, and others remain without write RLS.

2. **Rate limiting coverage:** Bug-report, feedback, and appeal endpoints have no rate limiting yet (only `/report` was wired). Comment creation endpoints also lack limits.

3. **Zod coverage:** Only 5 schemas created. High-traffic endpoints like verse DM send, chat send, and feed events still accept unvalidated payloads.

4. **Redis requirement:** Rate limiting falls back to in-memory in non-production. Production without Redis denies all rate-limited requests. Redis deployment is required before production launch.

5. **Content delivery pagination:** The privacy filter runs after pagination slicing, which means the returned page may have fewer items than `limit` after private posts are removed. A follow-up should paginate-then-filter iteratively.

6. **Read filter on getThreads:** `messagingService.getThreads` (thread list) doesn't filter message previews — only `getThread` (single thread messages) is filtered.

7. **Session rotation edge case:** If `req.session.regenerate()` fails (e.g., store error), the login throws 500 instead of proceeding unsafely. This is the correct fail-closed behavior but should be monitored.

---

## Files Modified

### New Files
- `backend-logic/migrations/004_rora_posts_rls_policies.sql`
- `backend-logic/migrations/005_main_messages_write_rls.sql`
- `backend-logic/migrations/006_dm_messages_write_rls.sql`
- `backend-logic/migrations/007_rora_comments_rls_policies.sql`
- `backend-logic/middlewares/validate.js`
- `backend-logic/roraArch/schemas/registerSchema.js`
- `backend-logic/roraArch/schemas/loginSchema.js`
- `backend-logic/roraArch/schemas/createContentSchema.js`
- `backend-logic/roraArch/schemas/sendMessageSchema.js`
- `backend-logic/roraArch/schemas/reportSchema.js`
- `backend-logic/shared/apiError.js`

### Modified Files
- `backend-logic/roraArch/services/feedInteractionService.js` — read filter
- `backend-logic/roraArch/services/messagingService.js` — read filter
- `backend-logic/roraArch/services/lookIntoService.js` — read filter + write hook
- `backend-logic/roraArch/services/verseBridgeService.js` — read filter + write hook
- `backend-logic/roraArch/services/contentDeliveryService.js` — privacy filter
- `backend-logic/roraArch/services/inboxService.js` — emitModerationNotice
- `backend-logic/roraArch/services/identityService.js` — session rotation
- `backend-logic/roraArch/services/authOnboardingService.js` — session rotation
- `backend-logic/roraArch/mainController.js` — rate limiting + Zod validation
- `backend-logic/verseArch/verseService.js` — read filters + write hook
- `backend-logic/verseArch/verseController.js` — rate limiting
- `backend-logic/moderationArch/moderationController.js` — rate limiting + Zod validation
- `backend-logic/moderationArch/shared/contracts.js` — LOGIN_FAILED audit action
- `backend-logic/moderationArch/privilege/privilegeManagementService.js` — root hard cap
- `backend-logic/moderationArch/privilege/privilegeAuthService.js` — failed login audit
- `backend-logic/moderationArch/privilege/privilegeAccountModel.js` — countActiveByTier
- `backend-logic/shared/sharedModels.js` — write hook
- `backend-logic/middlewares/csrfDoubleSubmit.js` — exemption fix
- `backend-logic/server.js` — ApiError handler
- `backend-logic/package.json` — zod dependency
