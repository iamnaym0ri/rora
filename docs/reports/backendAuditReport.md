# Rora Backend Audit Report

**Date:** 2026-03-22
**Scope:** Complete backend codebase — database, API logic, scripts, security, scale
**Method:** Every source file read and analyzed across 5 domains

---

## Executive Summary

Rora's backend is a well-structured modular monolith built on Express 5 + Supabase with genuine engineering maturity in its newer components. The contract system is enforced (not just documentation), the moderation/privilege portal is exceptionally secure, and the newer services follow clean patterns (cursor pagination, fire-and-forget async, structured logging). However, the system carries critical technical debt from its legacy layer — most notably an **unpaginated main feed that loads all posts**, **no foreign key cascades** (user deletion orphans data in 15+ tables), **20+ missing database indexes** on high-traffic query patterns, and **~15 state-changing endpoints without rate limits**. The system is functional for a small beta cohort but will hit hard walls at ~1K concurrent users without targeted fixes.

---

## Domain 1 — Database

### Strengths

- **Well-designed verse subaccount pattern** — `verse_sub_accounts` with JSONB `profiledata` and `acc_settings` is flexible enough for any new verse type without schema changes
- **Counter columns on `rora_posts`** — `like_count`, `comment_count`, etc. avoid expensive COUNT aggregations. Updated via atomic RPC (`adjust_post_counter`)
- **Comprehensive RLS migration set** — 37 migrations covering 33+ tables with proper ownership policies
- **Correct Supabase client configuration** — `persistSession: false`, `autoRefreshToken: false` for server-side usage
- **Proper email verification** — codes stored as SHA-256 hashes with attempt limits and expiry
- **Good cursor pagination in newer models** — composite `created_at|id` cursors in `mainContentModel`, `contentDeliveryService`, `inboxModel`, `savedContentService`

### Issues Found

| # | Severity | Issue | Location |
|---|----------|-------|----------|
| D-1 | **CRITICAL** | No FK cascades on user deletion — deleting a user from `rora` orphans data in `friends`, `rora_posts`, `rora_comments`, `rora_post_likes`, `rora_post_shares`, `rora_post_views`, `inbox_events`, `notifications`, `verse_sub_accounts`, `main_message_participants`, `main_messages`, `saved_content`, `user_blocks`, `user_connectors`, `user_presence` (15+ tables). Only `user_profiles` and `oauth_identities` have ON DELETE CASCADE. | All model files; migrations 001-002 only |
| D-2 | **HIGH** | 20+ high-traffic query patterns lack indexes. Most critical: `inbox_events(user_id, status, created_at)`, `inbox_events(idempotency_key)`, `friends(user_id)`, `friend_activity_events(friend_user_id, created_at)`, `verse_feed_events(subaccount_id, verse_type)`, `rora_post_likes(post_id, user_id)`, `rora_comments(post_id, created_at)`, `dm_messages(thread_id, created_at)`, `verse_chat_messages(verse_type, channel_key, created_at)`, `main_messages(thread_id, created_at)`, `verse_activity_events(recipient_sub_acc_id, verse_type)`, `verse_user_verse_stats(user_id, verse_key)`, `verse_user_tag_weights(user_id, tag)` | Various model files |
| D-3 | **HIGH** | N+1 query in `updateTagWeights` — loops through each tag in a post's tag array, executing individual SELECT + UPDATE/INSERT per tag. A post with 10 tags fires 20-30 queries | `verseEventModel.js:125-168` |
| D-4 | **HIGH** | `messagingModel.listThreadsFromDb` loads ALL messages across ALL threads with `.limit(3000)` — no cursor pagination. Will degrade with active messaging users | `messagingModel.js:155-160` |
| D-5 | **MEDIUM** | N+1 in `upsertUserVerseStats` and `upsertGlobalStatsDaily` — read-then-write pattern (SELECT + UPDATE or INSERT) instead of a single UPSERT. 2-3 round trips per call | `verseEventModel.js:55-117, 171-213` |
| D-6 | **MEDIUM** | Read-modify-write race condition in `toggleLike` — SELECT to check existence, then DELETE or INSERT. Concurrent requests can create duplicate likes or counter drift | `mainContentModel.js:115-161` |
| D-7 | **MEDIUM** | `verse_sub_accounts.acc_settings` stores followers/following as JSON arrays inside JSONB. Will not scale — should be a junction table | `verseModel.js` (various) |
| D-8 | **MEDIUM** | `searchSubAccounts` queries filter on JSONB paths (`profiledata->>username.ilike`) without GIN indexes — full table scan | `verseModel.js:708-732` |
| D-9 | **MEDIUM** | No CHECK constraints on any enum columns — `post_type`, `visibility`, `event_type`, `status`, `decision_state` all enforced only in application code | All model files |
| D-10 | **LOW** | `rora_post_likes(post_id, user_id)` UNIQUE constraint required by toggleLike but no migration creates it | `mainContentModel.js:134-150` |
| D-11 | **LOW** | `authOnboardingModel.incrementAndGetVerification` uses read-then-write for counter increment instead of `UPDATE ... RETURNING` via RPC | `authOnboardingModel.js:134-155` |
| D-12 | **LOW** | Embedding/vector columns (`verse_aesthetics_seed.seed_emb`, `verse_feed_post_features.aesthetic_vec`) lack ANN indexes for KNN search at scale | `verseModel.js:1264-1293` |

### RLS Gaps

Tables with **no RLS policies at all** (13 tables):

| Table | Risk Level | Justification |
|-------|-----------|---------------|
| `notifications` (legacy) | **HIGH** — any client query reads all users' notifications | Should be locked or deprecated |
| `user_blocks` | **HIGH** — exposes who blocked whom | Needs owner-only RLS |
| `verse_chat_presence` | **MEDIUM** — leaks who is active in which chat channel | Needs member-only RLS |
| `verse_hub_events` | **MEDIUM** — leaks interaction data | Needs owner-only RLS |
| `verse_user_verse_stats` | **MEDIUM** — leaks per-user engagement metrics | Needs owner-only RLS |
| `verse_user_tag_weights` | **MEDIUM** — leaks taste preferences | Needs owner-only RLS |
| `verse_feed_post_features` | **LOW** — post aesthetic features are semi-public | Acceptable |
| `verse_aesthetics_seed` | **LOW** — admin-managed reference data | Acceptable |
| `verse_embedding_jobs` | **LOW** — internal pipeline data | Acceptable |
| `verse_global_stats_daily` | **LOW** — aggregate analytics | Acceptable |
| `verse_pair_stats_daily` | **LOW** — aggregate analytics | Acceptable |
| `moderation_subject_state`, `content_reports`, `moderation_policy_versions`, `privileged_accounts`, `platform_emergency_state` | **MEDIUM** — moderation/admin tables, but only accessed via service_role | Should still be locked for defense-in-depth |

### Unbounded Growth (12 tables with no TTL/archiving)

| Table | Growth Pattern | Risk |
|-------|---------------|------|
| `friend_activity_events` | N rows per friend per event (fan-out) | **HIGH** — write amplification |
| `verse_feed_events` | Every feed interaction creates a row | **HIGH** — highest volume table |
| `verse_hub_events` | Every verse hub interaction | **HIGH** |
| `user_verse_activity_events` | Dwell pings every few seconds | **MEDIUM** |
| `inbox_events` | Dismissed/archived events never deleted | **MEDIUM** |
| `notifications` (legacy) | Never cleaned up | **MEDIUM** |
| `verse_chat_messages` / `dm_messages` | Chat history grows indefinitely | **MEDIUM** |
| `email_verification_codes` | Consumed/expired codes never deleted | **LOW** |
| `pending_signups` | Expired signups never deleted | **LOW** |
| `verse_embedding_jobs` | Completed jobs never cleaned up | **LOW** |
| `verse_global_stats_daily` / `verse_pair_stats_daily` | Daily rows accumulate | **LOW** |

### Recommendations

1. **Add FK constraints with ON DELETE CASCADE** for `rora(id)` references across all 15+ tables — or create a `delete_user_cascade()` RPC that handles cleanup atomically
2. **Create composite indexes** for the top 13 missing index patterns (prioritize `inbox_events`, `friends`, `verse_feed_events`, `rora_post_likes`, `dm_messages`)
3. **Convert `updateTagWeights` to a batch RPC** — single SQL upsert statement instead of per-tag loop
4. **Add pagination to `listThreadsFromDb`** — replace the 3000-row limit with cursor-based pagination
5. **Move followers/following out of JSONB** into a `verse_follows` junction table
6. **Add RLS to `notifications`, `user_blocks`, `verse_chat_presence`** and moderation tables
7. **Add cleanup scripts** for `verse_feed_events`, `verse_hub_events`, and `inbox_events` (mirror `cleanupActivityRetention.js` pattern)

---

## Domain 2 — API & System Logic

### Strengths

- **Massive endpoint surface** — ~112 main endpoints, ~53 verse endpoints, ~40+ privilege endpoints, 4 moderation endpoints, 1 waitlist endpoint — all fully implemented (no stubs)
- **Contract system is genuinely enforced** — `mainContentContract`, `mainSettingsSchema`, `profilePrivacy`, `contentPacket`, `presenceContract`, `connectorContract`, `usernamePolicy` are all actively called by services (not just documentation)
- **Contract confidence checks** — `roraArch/contracts/__checks__.js` runs 23 pure-logic checks at module load time
- **Clean fire-and-forget pattern** — inbox events, moderation hooks, and friend activity fan-outs all use `.catch()` error logging to avoid blocking responses
- **Moderation pipeline** — write-time hooks (`moderateSharedContent`), read-time filters (`annotatePacketsForFeed`), full privilege portal with TOTP + step-up auth + audit trails
- **Zod validation** — 37 schemas in `roraArch/schemas/` + 17 in `verseArch/schemas/` covering all major write operations
- **Profile privacy system** — `buildAggregatedProfile()`, `getViewerRelation()`, `isFieldVisible()` actively gate data visibility
- **Verse system is DB-driven** — new verse types require only a database insert in `verse_metadata`, no code changes (though API routes still have some aesthetic-specific hardcoding)

### Issues Found

| # | Severity | Issue | Location |
|---|----------|-------|----------|
| A-1 | **CRITICAL** | Legacy feed (`feedService.fetchPosts`) calls `allPostsWithUsersAndLikes()` which loads the ENTIRE posts table with joins. No LIMIT, no pagination, no cursor. Will fail catastrophically at ~10K+ posts | `feedService.js:115` |
| A-2 | **MEDIUM** | 9+ write endpoints missing Zod validation: `POST /pullUser`, `POST /notifications`, `POST /updateTag`, `POST /remove`, `POST /friend-request/cancel`, `POST /inbox/read`, `POST /inbox/dismiss`, `POST /inbox/action`, `PATCH /settings` | `mainController.js` various |
| A-3 | **MEDIUM** | `err.message` leaked to clients in legacy services — database schema details and connection info could be exposed | `feedService.js:105,150`; `shellService.js:385,458,479` |
| A-4 | **MEDIUM** | Profile endpoint makes 10+ parallel DB queries and returns a massive aggregated object (user data, profile, friends, verses, content, presence, connectors, activity, saved content). Should be lazy-loaded | `mainController.js:821-1071` |
| A-5 | **MEDIUM** | Sequential file uploads in content creation — multiple files uploaded one-by-one instead of `Promise.all()` | `mainContentService.js:124-127`; `feedService.js:74-82` |
| A-6 | **MEDIUM** | Like toggle SELECT-then-INSERT/DELETE is not atomic — concurrent requests can create duplicate likes or drift counters | `feedInteractionService.js:90-132` |
| A-7 | **MEDIUM** | Inconsistent pagination — newer services use cursor-based, but `feedService` has none, `socialModel.myFriends()` hard-caps at 500 with no cursor, `getNotifications()` limits to 100 with no cursor | Various |
| A-8 | **LOW** | `deleteContentBatch` returns 404 if ANY ID was already deleted — overly strict for batch ops | `mainContentService.js:349` |
| A-9 | **LOW** | Dual inbox event emission on friend accept — if both `socialService.newFriend()` and `inboxService.handleInboxAction()` fire for the same accept, redundant events are emitted (dedupe key catches this at DB level) | `socialService.js:279-289`; `inboxService.js:529-593` |
| A-10 | **LOW** | In-memory caches (`_snapshotCache`, `_stepUpTokens`, `ipHits`) are per-process — will break with horizontal scaling | `recommendationService.js:32`; `privilegeRouter.js:185`; `waitlistRoute.js:20` |
| A-11 | **LOW** | Verse controller has aesthetic-specific hardcoded routes (`/aesthetic/chatrooms`, `/aesthetic/tracker`, `/aesthetic/discovery`) — adding a new verse type with similar features requires new route definitions | `verseController.js:56-72` |

### Completeness Map

| Domain | Endpoints | Status |
|--------|-----------|--------|
| Auth (login, register, OAuth, signup flow) | 15 | All fully implemented |
| Social (friends, notifications, inbox) | 16 | All fully implemented |
| Content (create, list, delete, like, interact) | 18 | All fully implemented |
| Feed (legacy + V2 joined-verse) | 6 | Implemented but legacy feed unbounded |
| Messaging (main + verse DM + look-into) | 10 | All fully implemented |
| Settings (main + verse root) | 6 | All fully implemented |
| Verses (hub, join, like, metadata, cockpit) | 20 | All fully implemented |
| Presence + Connectors | 7 | All fully implemented |
| Profile | 2 | Implemented (heavy payload) |
| Overview + Polling | 4 | All fully implemented |
| Calls (LiveKit) | 6 | All fully implemented |
| GIF proxy | 3 | All fully implemented |
| Blocks (user blocking) | 3 | All fully implemented |
| Moderation (report, bug, feedback, appeal) | 4 | All fully implemented |
| Privilege Portal | ~40+ | All fully implemented |
| Waitlist | 1 | Fully implemented |
| Shell (legacy) | 17 | Maintained for compat |

### Feed Algorithm Assessment

| Component | Sophistication | Scale Readiness |
|-----------|---------------|-----------------|
| **Main Feed V1** (legacy) | Basic — binary "friends first" vs chronological. No scoring, no engagement signals | **CRITICAL** — loads ALL posts, sorts in memory. Fails at ~10K posts |
| **Joined-Verse Feed V2** | Moderate — cursor pagination, privacy filtering, content packet construction, moderation annotation | **MEDIUM** — iterative fetch-filter loop (up to 5 iterations, 8-15 DB roundtrips per page). Privacy filter can cause latency spikes |
| **Recommendation Engine V1** | High — 5-factor scoring (taste, co-occurrence, social, momentum, explore), per-user snapshots, explainability | **GOOD** — 45s cache TTL, 500-user cap. Computational complexity is O(V*(T+K)) where V=verses, manageable until ~100 verses |

### Recommendations

1. **Replace `allPostsWithUsersAndLikes` with cursor-paginated query** — this is the single highest priority fix
2. **Add Zod schemas to the 9 unvalidated write endpoints**
3. **Stop leaking `err.message` to clients** in `feedService.js` and `shellService.js` — use generic messages
4. **Split profile endpoint** into lazy-loaded sections (base profile, content, activity, social)
5. **Parallelize file uploads** with `Promise.all()`
6. **Make like toggle atomic** via a single RPC that does the existence check + insert/delete + counter adjustment in one transaction

---

## Domain 3 — Active Scripts & Cron Jobs

### Operational Status

| Script | Purpose | Schedule | Health |
|--------|---------|----------|--------|
| `cleanupActivityRetention.js` | Deletes old rows from `friend_activity_events` (14d), `user_verse_activity_events` (14d), `connector_activity` (30d) | Daily 03:30 UTC | **Healthy** — batched (5000/iter), idempotent, per-table error handling |
| `cleanupAuthOnboarding.js` | Deletes expired `pending_signups` and stale `email_verification_codes` | Daily 03:40 UTC | **Healthy** — batched, idempotent |
| `purgeVerseSubaccounts.js` | Purges deactivated subaccounts past their purge date, scrubs profile data | Daily 03:00 UTC | **Mostly healthy** — capped at 200/run, idempotent. **Missing cleanup of 5+ dependent tables** (see S-3) |
| `computeDailyStats.js` | Aggregates `verse_hub_events` into daily stats tables | Daily | **Issues** — see S-1, S-2 |
| `pollSpotifyActivity.js` | Polls Spotify "now playing" for linked accounts, writes `connector_activity` | Every 60s | **Scalability concern** — processes all connectors serially (see S-4) |
| `backfillVerseVisuals.js` | Scans Supabase Storage for verse images, writes to `verse_metadata.assets` | Manual | **Healthy** — idempotent, per-verse error handling |
| `bumpVerseVisualCache.js` | Increments `cacheBuster` on `verse_metadata` | Manual | **Healthy** |
| `primeSeedEmb.js` | Seeds aesthetic embeddings from dataset images | Manual | **Healthy** — idempotent upsert, retry with backoff, concurrency-limited |
| `reque_embed_jobs.js` | Resets/creates embedding jobs for posts needing processing | Manual | **Issues** — see S-5 |
| `backfillModerationState.js` | Sets existing content to visible/clean in moderation state | One-time | **Healthy** — idempotent, batched |
| `seedRootAccount.js` | Creates first privileged root account | One-time | **Healthy** — one-time use |

**Aesthetic Tracker Engine** (`aestheticTrackerEngine.js`, 1112 lines) — NOT a standalone script or cron job. It is a pure computation library imported by `verseService.js` and called on-demand. Computes dual-layer identity model (Core + Lately layers). Stateless, deterministic, bounded by config limits (32 core timeline points, 18 lately). **Architecturally sound.**

### Issues Found

| # | Severity | Issue | Location |
|---|----------|-------|----------|
| S-1 | **MEDIUM** | `computeDailyStats` silently drops events beyond 50K — `.limit(50000)` cap produces incomplete stats with no warning | `computeDailyStats.js:34-40, 96-102` |
| S-2 | **MEDIUM** | `computeDailyStats` delete+insert is not wrapped in a transaction. If script crashes between delete and insert, that day's stats are lost until next run | `computeDailyStats.js:73-87` |
| S-3 | **MEDIUM** | `purgeVerseSubaccounts` misses 5+ dependent tables: `verse_feed_events`, `verse_feed_user_profiles`, `verse_activity_events`, `verse_board_items`, `verse_chat_messages`. These orphaned rows persist indefinitely | `purgeVerseSubaccounts.js` |
| S-4 | **MEDIUM** | `pollSpotifyActivity` processes all connectors serially. At 200 linked accounts, generates 400-600 Supabase queries per minute. Won't fit in 60-second cron window at scale | `pollSpotifyActivity.js` |
| S-5 | **LOW** | `reque_embed_jobs` has no default LIMIT — fetches all qualifying posts into memory. Also has a stray `1` on line 309 | `reque_embed_jobs.js:14, 309` |
| S-6 | **LOW** | `pollSpotifyActivity` duplicates encryption helpers from main codebase (lines 33-64). Format changes in main code would silently break token decryption | `pollSpotifyActivity.js:33-64` |
| S-7 | **LOW** | No cron schedule configuration is version-controlled — all schedules exist only in Railway dashboard UI | Project-wide |

### Missing Scripts

| Missing Job | Why It's Needed | Priority |
|-------------|-----------------|----------|
| Stale embedding job reaper | `verse_embedding_jobs` stuck in `locked` state after worker crash have no recovery mechanism | **HIGH** |
| Inbox event retention cleanup | `inbox_events` accumulates indefinitely. Should mirror `cleanupActivityRetention.js` | **MEDIUM** |
| Orphaned storage object cleanup | Deleted posts leave media files in Supabase Storage forever | **MEDIUM** |
| Verse feed event retention | `verse_feed_events` is the highest-volume table with no cleanup | **MEDIUM** |
| User presence staleness reaper | `user_presence` rows for users who went offline without clean disconnect persist | **LOW** |
| Legacy notification cleanup | `notifications` table has no retention policy | **LOW** |
| Saved content orphan cleanup | Deleted posts leave `saved_content` rows pointing at nothing | **LOW** |

### Test Coverage (`confidence.mjs`)

The test file runs 7 confidence checks — all are **source code string scanning** (reads files as text and checks for substrings). No actual code is imported or executed.

**What's tested:** RLS migration inventory, critical RLS policy SQL patterns, LiveKit webhook ordering, embed worker content, console.log cleanup, main content delete flow wiring.

**What's NOT tested:** No script testing, no aesthetic tracker engine tests (1112 lines of pure computation with zero test coverage), no contract shape validation, no service-layer tests.

### Startup Behavior

On boot (`server.js`): Express app setup, Pino logging, Helmet headers, CORS, session store (with `pruneSessionInterval: 60*15`), Passport, CSRF, emergency middleware, routes. **No scripts or workers are launched at boot.** Two benign `setInterval` housekeeping tasks run: rate limit memory cleanup (2 min, `.unref()`) and waitlist rate limit cleanup (10 min, `.unref()`).

### Recommendations

1. **Add transaction wrapping** to `computeDailyStats` delete+insert operations
2. **Add missing table cleanup** to `purgeVerseSubaccounts` (verse_feed_events, verse_feed_user_profiles, verse_activity_events, verse_board_items, verse_chat_messages)
3. **Create `reapStaleEmbedJobs.js`** script to reset locked jobs older than N minutes
4. **Create `cleanupInboxRetention.js`** mirroring the activity retention pattern
5. **Add structured logging (Pino)** to all scripts — currently use `console.log`/`console.error`
6. **Version-control cron schedules** via `railway.toml` or equivalent

---

## Domain 4 — Attack Vectors

### Vulnerabilities Found

| # | Severity | Vulnerability | Location | Recommended Fix |
|---|----------|--------------|----------|-----------------|
| V-1 | **CRITICAL** | Live production secrets in `.env` — DB password, Supabase service-role key (bypasses all RLS), session secret, full Postgres connection string all in plaintext on disk. If ever committed to git history, all must be rotated | `.env:4,7,15,17` | Verify git history is clean (`git log --all --diff-filter=A -- .env`). Rotate if ever committed. Use a secrets manager for production |
| V-2 | **HIGH** | Session fixation in legacy register endpoint — `req.session.user` set without `session.regenerate()`. Endpoint returns 410 in production (mitigated) but exploitable in dev/staging | `identityService.js:99-100` | Add `req.session.regenerate()` before setting user |
| V-3 | **MEDIUM** | Weak password policy — 8 character minimum, no complexity requirements. Below NIST 800-63B recommendations | `usernamePolicy.js:140-154` | Add minimum 10 chars or complexity rules |
| V-4 | **MEDIUM** | Unsanitized user input in Supabase `.or()` filter strings — PostgREST filter syntax characters (commas, periods, parentheses) in user input can alter query semantics. Not classic SQL injection but can change filter logic | `identityModel.js:103-109`; `verseModel.js:724`; `mainContentModel.js:71,77`; `contentDeliveryService.js:71-72` | Escape PostgREST special chars in user values before interpolation |
| V-5 | **MEDIUM** | ~15 state-changing endpoints lack rate limits: all `/inbox/*` actions, `/saved/toggle`, `/friends-corner/seen`, `/verses/join`, `/verses/like`, `/presence/heartbeat`, `/presence/status`, `/connectors/link`, `/settings`, all `/cockpit/*` operations, all profile GETs | `mainController.js` various | Add rate limits, prioritize profile aggregation and verse join |
| V-6 | **MEDIUM** | Rate limiter fails open when Redis is unavailable — if an attacker causes Redis connection failure, all rate limits are bypassed | `rateLimit.js:107-121` | Consider fail-closed with a short grace period, or log critical alerts |
| V-7 | **MEDIUM** | RLS disabled project-wide with service-role key — all DB security relies on Express middleware. Any middleware/service bug that allows access to wrong user's data has no DB-level safety net | Project-wide | Enable RLS as defense-in-depth; keep service-role for admin operations only |
| V-8 | **MEDIUM** | Subaccount cross-user access not always verified at model layer — some verse endpoints accept `subAccId` from URL params without downstream ownership verification (e.g., `GET /users/subacc/:subAccId/posts`) | `verseController.js:100,204` | Add ownership check or use `fetchSubAccountUser` consistently |
| V-9 | **MEDIUM** | Profile aggregation endpoint is expensive (8+ parallel DB queries) with no rate limit — can be used for DoS | `mainController.js:821-1071` | Add rate limit of 10/min per user |
| V-10 | **LOW** | Unauthenticated verse resolution endpoint — `GET /verses/resolve/:verseName` has no `requireAuth`, allows verse enumeration | `verseController.js:53` | Add `requireAuth` unless intentionally public |
| V-11 | **LOW** | Null origin requests allowed through CORS — `Origin: null` (iframes, data: URIs) passes the origin check | `server.js:69` | Deny null origins explicitly |
| V-12 | **LOW** | MIME type validation relies on client-declared Content-Type header — malicious files can be uploaded with spoofed MIME type | `multer.js:60` | Add magic-byte validation (file-type library) |
| V-13 | **LOW** | CSRF cookie `sameSite: "none"` — required for cross-origin SPA but weaker than `strict` | `csrfDoubleSubmit.js:14` | Acceptable trade-off given the architecture |
| V-14 | **LOW** | `realtimeTokenService.js:63` returns `"SUPABASE_JWT_SECRET is not set"` which reveals configuration details | `realtimeTokenService.js:63` | Return generic error message |
| V-15 | **LOW** | Verse event ingestion (`POST /verses/event`) has no rate limit — could be flooded to bias recommendation algorithm | `mainController.js:532` | Add rate limit (already has 120/min for verse feed events, apply similarly) |

### Strongest Security Aspects

1. **Privilege portal** — TOTP + password + IP allowlist, step-up authentication, SHA-256 session token hashing, 48-byte random tokens, tier-based RBAC, full audit logging. Exceptionally well-designed
2. **CSRF implementation** — proper double-submit cookie with `crypto.timingSafeEqual` comparison, 32-byte random tokens
3. **Global error handler** — no stack traces exposed, sanitized error messages, catches `unhandledRejection` and `uncaughtException`
4. **Upload security** — UUID-based filenames (no path traversal), memory storage (files never touch disk), type allowlist, size limits (8MB/12MB)
5. **OAuth flow** — prevents pre-registration attack (no auto-link by email match), session regeneration on callback, intent validation
6. **Zod validation coverage** — 54 schemas across controllers
7. **Email verification** — SHA-256 hashed codes, 10-minute expiry, max 5 attempts, rate-limited
8. **Internal API key** — timing-safe comparison via `checkHeaders.js`

### Dependency Assessment

All dependencies are current versions with no known critical CVEs. Express 5 is relatively new — monitor for edge-case bugs. Zod v4 is very new (2025) — monitor for validation edge cases.

### Recommendations

1. **Verify `.env` was never committed** — if it was, rotate all credentials immediately
2. **Add `session.regenerate()` to legacy register** (or remove the endpoint entirely since it returns 410)
3. **Add rate limits to the ~15 missing endpoints** — prioritize profile aggregation and verse join
4. **Sanitize PostgREST special characters** before interpolating into `.or()` filter strings
5. **Consider enabling RLS** as defense-in-depth (at least for high-sensitivity tables like `user_blocks`, `notifications`, moderation tables)
6. **Add magic-byte validation** for file uploads alongside MIME type checking

---

## Domain 5 — Scale & Architecture

### Architecture Overview

**Type:** Modular monolith — single Express 5 process on port 5000. Domain boundaries exist as directory conventions (`roraArch/`, `verseArch/`, `moderationArch/`, `roraShell/`, `shared/`) but are not enforced at runtime. Cross-domain imports are common. A crash in any service brings down the entire platform.

**Deployment:** Single process, no clustering, no PM2, no load balancing configured. Railway hosting with separate cron services for background jobs.

**Data layer:** All queries go through Supabase JS client (HTTP/REST to PostgREST). No traditional connection pool — each query is an HTTP roundtrip. Session store uses `connect-pg-simple` with a real Postgres connection via `pg` module.

### Current Bottlenecks

| Bottleneck | Breaking Point | Impact |
|------------|---------------|--------|
| **Unpaginated main feed** (`feedService.js:115`) | ~10K posts | Memory exhaustion, request timeouts |
| **Overview poll query explosion** — computes badges for every active subaccount, 2+ DB queries each, per poll cycle | ~1K users polling | 8+ DB queries per user per poll × every 10 seconds = massive DB load |
| **Content delivery privacy filter** — iterative fetch-filter loop with 2 additional DB queries per iteration | ~5K private account posts in feed | Latency spikes, up to 15 DB roundtrips per feed page |
| **Friend activity fan-out** — synchronous N-row insert per friend | Users with 200+ friends | 200+ DB inserts per event, inline in request handler |
| **Recommendation snapshot** — 4 parallel DB queries + iterate all verses + O(V*T) computation | ~100 verses, 500+ concurrent users | Cache thrashing beyond 500-user cap |
| **Social model `.limit(500)`** — hard cap on friend list | Users with 500+ friends | Data loss, no pagination |
| **Dynamic `import()` in hot paths** — `verseEventService.js:100`, `inboxService.js:14` | Every feed interaction | Module resolution overhead per call (cached after first load but still breaks tracing) |

### Scale Ceiling Estimate

| User Count | Status | Key Concern |
|-----------|--------|-------------|
| **100 users** | Works fine | No issues at this scale |
| **1K users** | Friction starts | Feed loads 10K+ posts per request, overview polling generates thousands of DB queries/minute |
| **10K users** | Critical failures | Feed unusable, recommendation cache thrashing, friend activity fan-out creates write amplification |
| **100K users** | Architectural limits | Need connection pooling, queue-based fan-out, feed indexing, horizontal scaling (all in-memory state is per-process) |

### Caching Assessment

| What | Cached? | TTL | Notes |
|------|---------|-----|-------|
| Recommendation snapshots | Yes (in-memory Map) | 45s, 500-user cap | Only application-level cache in entire backend |
| User settings | **No** | — | Read on every presence check, inbox emit, recommendation build. 3-4 reads per feed interaction |
| User profiles | **No** | — | Queried repeatedly across content delivery, friends corner, friend activity, inbox |
| Verse metadata | **No** | — | Called on every feed request, recommendation build, event recording. Changes rarely |
| Post metadata | **No** | — | `loadPostMeta()` queries DB for every like/comment interaction |
| Session store | Postgres-backed | 24h, pruned every 15m | Functional |

### Observability Assessment

| Capability | Status |
|-----------|--------|
| Structured logging (Pino) | **Good** — JSON in production, pretty in dev |
| Request tracing / correlation IDs | **Missing** — fire-and-forget operations are impossible to trace |
| Metrics (Prometheus/StatsD) | **Missing** — response times, error rates, DB latency all invisible |
| Health check endpoint | **Missing** — `GET /` returns static string, no DB/Redis connectivity check |
| Alerting | **Missing** — `logger.fatal()` goes to stdout only |
| Slow query detection | **Missing** — Supabase JS client has no query timing hooks |
| Rate limit metrics | **Missing** — no visibility into how often limits are hit |

### Single Points of Failure

1. **Supabase** — every data operation, session store, media uploads. Zero offline capability or graceful degradation
2. **Single Express process** — no clustering, no restart-on-crash. `uncaughtException` handler logs but does not restart
3. **In-memory recommendation cache** — lost on restart, all 500 cached snapshots must be rebuilt
4. **In-memory rate limiter** — lost on restart, per-process only. Multiple instances = each has its own state (bypass via instance rotation)

### Recommendations

**Must fix before beta:**

1. **Paginate the main feed** — replace `allPostsWithUsersAndLikes()` with cursor-paginated query. This is the #1 priority across the entire audit
2. **Add health check endpoint** — `/health` that checks Supabase, Redis, and session store connectivity
3. **Add request ID propagation** — `X-Request-ID` header for tracing fire-and-forget operations
4. **Configure session store pool size** — `connect-pg-simple` is using defaults

**Should fix before scale (1K-10K users):**

5. **Add user profile and settings caching** — short-TTL (30-60s) with invalidation on write
6. **Reduce overview poll query explosion** — compute badges lazily or push-based via WebSocket
7. **Pre-compute/cache private account status** for content delivery privacy filter
8. **Move friend activity fan-out to a queue** — current inline fan-out writes N rows per friend
9. **Replace dynamic `import()` with static imports** in `verseEventService.js` and `inboxService.js`
10. **Cache verse metadata** — module-level cache with 5-minute TTL

**Can wait until post-beta:**

11. **Renderer registry** — currently linear scan (~9 entries). Switch to Map-based lookup if verse count exceeds 50
12. **Deprecate legacy notification system** — dual-write with inbox_events is temporary
13. **Migrate `runtimeStore.js`** from filesystem JSON to Redis/DB — not compatible with containers
14. **Rate limiter memory store** — ensure `REDIS_URL` is always set in production

---

## Overall Backend Health Score

### 6.5 / 10

**Justification:** The backend demonstrates strong engineering maturity in its newer components — the contract system, moderation pipeline, privilege portal, auth onboarding flow, and inbox system are all well-designed and properly enforced. However, the legacy feed endpoint is a ticking time bomb that will fail under any real load, the database lacks fundamental integrity constraints (no FK cascades, 20+ missing indexes), and there are meaningful security gaps (rate limiting coverage, PostgREST filter injection surface, RLS gaps on sensitive tables). The observability layer is minimal — a production incident would be very difficult to debug. The codebase is in a "works great for the developer, not yet ready for users" state.

**What lifts the score:** Enforced contracts, excellent privilege portal security, comprehensive Zod validation, clean fire-and-forget patterns, working cursor pagination in newer services, well-structured aesthetic tracker engine, proper OAuth flows.

**What lowers the score:** Unpaginated legacy feed (the single biggest risk), no FK cascades, 20+ missing indexes, no caching layer, no request tracing, no health checks, rate limiting gaps, in-memory state that breaks with scaling.

---

## Beta Readiness Assessment

### Must Fix Before Outside Beta

| Priority | Item | Effort |
|----------|------|--------|
| **P0** | Paginate main feed — replace `allPostsWithUsersAndLikes()` | Medium |
| **P0** | Add health check endpoint (`/health`) | Small |
| **P0** | Create top 5 composite indexes (inbox_events, friends, verse_feed_events, rora_post_likes, dm_messages) | Small |
| **P0** | Verify `.env` was never committed to git history; rotate if so | Small |
| **P1** | Add Zod schemas to the 9 unvalidated write endpoints | Small |
| **P1** | Stop leaking `err.message` to clients in legacy services | Small |
| **P1** | Add rate limits to profile aggregation and verse join endpoints | Small |
| **P1** | Add request ID propagation (`X-Request-ID`) | Small |
| **P1** | Add `purgeVerseSubaccounts` missing table cleanup | Small |
| **P1** | Fix `computeDailyStats` transaction safety | Small |

### Can Wait Until Post-Beta Scale

| Item | Why It Can Wait |
|------|-----------------|
| FK cascade constraints | Application-level cleanup works at small scale; no user deletion flow exists yet |
| User profile/settings caching | DB load is manageable under ~1K users |
| Overview poll optimization | Polling frequency can be reduced as interim measure |
| Friend activity fan-out queue | Fire-and-forget pattern works at small scale |
| RLS enablement | Service-role key is secure as long as middleware is correct |
| Dynamic import replacement | Cached after first load, only cold-start overhead |
| Verse metadata caching | Small verse count means fast queries |
| Full test suite | Confidence checks cover critical paths; expand post-beta |
| Legacy notification deprecation | Dual-write is wasteful but functional |
| Renderer registry optimization | ~9 entries, linear scan is negligible |
