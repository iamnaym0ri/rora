# Full System Gap Check — 2026-03-18

## Part A: Connector and Gap Fixes

### Fix 1 — Bottom connector alignment (tablet tier)
**Applied.** `OverviewSection.jsx` lines 116-117: `TABLET_ORBIT_CONNECTORS` bottom-left and bottom-right start points changed from `y=80` to `y=85`, matching the `top: 85%` slot positions.
- `"18,80 50,60"` → `"18,85 50,60"`
- `"82,80 50,60"` → `"82,85 50,60"`

No other connector lines changed. No slot positions or sizes changed. Desktop tiers unchanged.

### Fix 2 — Layout gap clamp inversion (tablet tier)
**Applied.** `main.css` line 14470: `.main-overview-section.is-tablet-layout .main-cockpit-layout` gap corrected from `clamp(.7rem, 2.5vw, .5rem)` → `clamp(.5rem, 2.5vw, .7rem)`. Min/max order now correct.

---

## System 1: Moderation

### Write paths — 14/14 hooked (1 defect, 1 legacy gap)

| # | Path | Status | File | Notes |
|---|------|--------|------|-------|
| 1 | `mainContentService.createContent` | CONFIRMED | mainContentService.js:188 | Synchronous check, `.blocked` result used |
| 2 | `mainContentService.createInteraction` | CONFIRMED | mainContentService.js:443 | Fire-and-forget, `logger.error` catch |
| 3 | `messagingService.sendMessage` | CONFIRMED | messagingService.js:509 | Fire-and-forget, `logger.error` catch |
| 4 | `verseService.createAestheticPost` | CONFIRMED | verseService.js:7454 | Fire-and-forget, `logger.error` catch |
| 5 | `verseService.updateAestheticPost` | CONFIRMED | verseService.js:7509 | Fire-and-forget, `logger.error` catch |
| 6 | `verseService.createVersePostComment` | CONFIRMED | sharedModels.js:91-98 | Via `sharedModels.createInteraction`, `logger.error` catch |
| 7 | `verseService.sendDmMessage` | CONFIRMED | verseService.js:4745 | Fire-and-forget, `logger.error` catch |
| 8 | `verseService.sendChatMessage` | CONFIRMED | verseService.js:5634 | Fire-and-forget, `logger.error` catch |
| 9 | `lookIntoService.sendLookIntoMessage` | CONFIRMED | lookIntoService.js:526 | Fire-and-forget, `logger.error` catch |
| 10 | `verseBridgeService.replyToVerseDm` | CONFIRMED | verseBridgeService.js:126 | Fire-and-forget, `logger.error` catch |
| 11 | `sharedModels.createVersePost` | CONFIRMED | sharedModels.js:198-206 | `logger.error` catch |
| 12 | `sharedModels.updateVersePost` | **DEFECT** | sharedModels.js:234 | **Silent `.catch(() => {})` — must use `logger.error`** |
| 13 | `identityService` profile update | CONFIRMED | identityService.js:308-313 | `logger.error` catch |
| 14 | `verseModel` subaccount profile update | CONFIRMED | verseModel.js:450-457 | `logger.error` catch |

**Additional gap:** `sharedModels.upload()` (lines 5-41) has NO moderation hook. Inserts into `rora_posts` and returns immediately. Called from `shellModel.js:214`, `verseModel.js:357`, `feedModel.js:4`. Legacy content creation path with no moderation.

### Read paths — 13/14 filtered (1 missing)

| # | Path | Status | File | Notes |
|---|------|--------|------|-------|
| 1 | `mainContentService.listContent` | CONFIRMED | mainContentService.js:258 | `filterPosts()` |
| 1b | `mainContentService.getContent` | CONFIRMED | mainContentService.js:291 | `filterSinglePost()` |
| 2 | `mainContentService.getInteractions` | CONFIRMED | mainContentService.js:375 | `filterComments()` |
| 3 | `contentDeliveryService.getJoinedVerseFeed` | CONFIRMED | contentDeliveryService.js:217 | `annotatePacketsForFeed()` |
| 4 | `messagingService.getThread` | CONFIRMED | messagingService.js:316 | `filterMainMessages()` |
| 5 | `messagingService.getThreads` | CONFIRMED | messagingService.js:278-286 | Preview filtered via `filterMainMessages()` |
| 6 | `lookIntoService.getLookIntoThread` | CONFIRMED | lookIntoService.js:397 | `filterVerseDmMessages()` |
| 7 | `verseBridgeService.getVerseThreadPreview` | CONFIRMED | verseBridgeService.js:234 | `filterVerseDmMessages()` |
| 8 | `verseService.getFeed` | CONFIRMED | verseService.js:5797-5806 | `getNonVisibleSubjectIds` exclusion |
| 9 | `verseService.getFeedItem` | CONFIRMED | verseService.js:6621 | `filterSinglePost()` |
| 10 | `verseService.getAestheticPost` | CONFIRMED | verseService.js:7553 | `filterSinglePost()` |
| 11 | `verseService.getVersePostComments` | CONFIRMED | verseService.js:7776 | `filterComments()` |
| 12 | `verseService.getDmMessages` | CONFIRMED | verseService.js:4642 | `filterVerseDmMessages()` |
| 13 | `verseService.getChatMessages` | CONFIRMED | verseService.js:5536 | `filterVerseChatMessages()` |
| 14 | `subaccountContentService.getSubaccountContent` | **MISSING** | subaccountContentService.js:37-124 | **No moderation filter. Posts returned raw.** |

### Catch block audit
- **1 silent catch:** `sharedModels.updateVersePost` line 234 — `.catch(() => {})` (should be `logger.error`)
- **9 `console.error` catches:** `moderationHooks.js` lines 39,56,73,90,107,124,142,163,187 — all use `console.error` instead of `logger.error`; file does not import logger
- **3 silent catches in reportingService.js** (lines 87,144,176) — `.catch(() => {})` on audit events
- **2 silent catches in appealService.js** (lines 187,294) — `.catch(() => {})` on audit events

### Summary: ~93% write coverage, ~93% read coverage. Two critical gaps remain.

---

## System 2: Privilege Portal

### Auth and session findings

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | Session middleware covers all routes | CONFIRMED | `privilegeRouter.js:124` — blanket `router.use()` |
| 2 | No routes bypass middleware | CONFIRMED | Only `/csrf` and `/auth/login` exempt (correct) |
| 3 | Step-up for starred actions | CONFIRMED (1 edge) | `create_policy_version` not in `STEP_UP_REQUIRED` set — step-up check is a no-op |
| 4 | 7 failure reasons logged | CONFIRMED | `privilegeAuthService.js:94-148` — all 7 logged to audit |

### Tier enforcement findings

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | `assertCan` before every action | CONFIRMED | All route handlers verified |
| 2 | No string-comparison tier checks | CONFIRMED | `isTierAtLeast` used only for read-only branching, not security gates |
| 3 | Restore scope check | **GAP** | Route-only check at `privilegeRouter.js:490-495`. `repository.updateSubjectState()` has no ownership scoping. `appealService.overturnAppeal` also calls it without ownership check (gated by Admin+ perm). |
| 4 | Root hard cap (max 3) | CONFIRMED | `privilegeManagementService.js:56-61` — enforced in `createAccount` |

### Audit completeness findings

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | All actions have audit trail | **GAP** | `POST /feedback/:feedbackId/assign` at line 1261 — no `auditService.recordAuditEvent()` call |
| 2 | Audit `.catch()` uses `logger.error` | CONFIRMED | All privilege-layer catches use `logger.error` |
| 3 | Silent catches in 3 services | **GAP** | 6 silent `.catch(() => {})` blocks: bugReportService (1), appealService (2), reportingService (3) |

### Emergency controls findings

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | Emergency middleware intercepts | CONFIRMED | `server.js:141` — mounted before routes. `WRITES_DISABLED` blocks POST/PUT/PATCH/DELETE. `FULL_LOCKDOWN` blocks everything. Privilege portal exempted. |
| 2 | Table checked on every write | CONFIRMED (caveat) | Uses 5-second in-memory cache TTL. Proactively invalidated on portal changes but only for the handling server instance. Multi-instance deployments have up to 5s delay. |

---

## System 3: Feed Algorithm

### Signal routing — Phase 4 fixes

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | `applyTasteSignalFromPostInteraction` writes to `verse_feed_events` | CONFIRMED | verseService.js:6496-6504 — called for like, comment, open, save |
| 2 | `verseEventService.recordEvent` cross-writes dwell | CONFIRMED | verseEventService.js:95-114 — when `context.postId` present |
| 3 | `feedBlock.jsx` IntersectionObserver view events | CONFIRMED | feedBlock.jsx:323-371 — threshold 0.5, 500ms timer, deduped |
| 4 | `emitVerseDwell` frontend callers pass postId | **MISSING** | verseEvents.js:168 — function exists and accepts `postId`, but **zero call sites in the entire frontend**. Dead code. Dwell signal never fires. |

### Feed scoring — Phase 4 fixes

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | Popularity formula weights | CONFIRMED | verseService.js:6037 — `(likeCount*1.0)+(commentCount*0.8)+(viewCount*0.1)` |
| 2 | socialBoost 0.08 | CONFIRMED | verseService.js:6065-6066 — in final scoring formula |
| 3 | `getFollowedSubaccountIds` parallel fetch | CONFIRMED | verseService.js:5783-5787 — `Promise.all()` with posts |

### Remaining gaps

| # | Check | Status | Notes |
|---|-------|--------|-------|
| 1 | `taste_vec` / `taste_emb` reconciled | **STILL DISCONNECTED** | Two independent representations — keyword-space sparse vs CLIP dense. Merged with hard-coded weight (0.78/0.86) at scoring time. No calibration or cross-check. |
| 2 | Taste decay mechanism | **MISSING** | No decay function anywhere. Old signal diluted only by normalization and new signal magnitude. |
| 3 | Rate limiting on feed events | CONFIRMED | verseController.js:105 — 120/60s |
| 4 | `submitSearch` writes to `verse_feed_events` | **MISSING** | verseService.js:7182-7364 — only inline `blendTaste`/`blendEmb`, invisible to the event log / "lately layer" |

---

## System 4: Aesthetic Clustering

### Phase 4 additions — confirmed or missing

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1 | `computeClusterSeedVec` populates `seed_vec` | CONFIRMED | discoverEmergentSeeds.js:489-519, called at line 759 |
| 2 | `reclassifyClusterPosts` called after promotion | CONFIRMED | discoverEmergentSeeds.js:534-554, called at line 904 |
| 3 | Pino structured logging | CONFIRMED | Lines 42-49 — pino with pino-pretty, used throughout |
| 4 | Run summary to `verse_aesthetic_builder_runs` | CONFIRMED | Lines 557-563 (SQL), executed at lines 926-935 |
| 5 | `deriveEmergentName` sets title | CONFIRMED | Lines 522-531, called at line 762 |

### Parameter values confirmed
- `MIN_CLUSTER_SIZE` = 20 (line 67)
- `PROMOTE_MIN_SIZE` = 30 (line 83)

### Railway CLI arg check
- Script correctly parses CLI args via `parseArgs(process.argv)` (lines 31-39), supporting `--key=value`
- All config reads from `args.X || process.env.X || default`
- **However:** `package.json` start script is just `"node discoverEmergentSeeds.js"` with no CLI args. Railway uses env vars only.

---

## System 5: RLS Coverage

### Table-by-table confirmation

| # | Table | Migration File | RLS Enabled | Policies |
|---|-------|---------------|-------------|----------|
| 1 | `rora_posts` | 004_rora_posts_rls_policies.sql | YES | 4 (select, insert, update, delete) |
| 2 | `main_messages` | 003 + 005_main_messages_write_rls.sql | YES | 4 (select in 003, insert/update/delete in 005) |
| 3 | `dm_messages` | 003 + 006_dm_messages_write_rls.sql | YES | 4 (select in 003, insert/update/delete in 006) |
| 4 | `rora_comments` | 007_rora_comments_rls_policies.sql | YES | 4 (select, insert, update, delete) |
| 5 | `verse_chat_messages` | 008_verse_chat_messages_rls.sql | YES | 4 (member select, owner insert/update/delete) |
| 6 | `rora_post_likes` | 009_rora_post_likes_rls.sql | YES | 3 (select, insert, delete) |
| 7 | `rora_post_shares` | 010_rora_post_shares_rls.sql | YES | 3 (select, insert, delete) |
| 8 | `rora_post_views` | 011_rora_post_views_rls.sql | YES | 2 (own select, owner insert) |
| 9 | `friends` | 012_friends_rls.sql | YES | 3 (party select, owner insert/delete) |
| 10 | `verse_sub_accounts` | 013_verse_sub_accounts_rls.sql | YES | 3 (public select, owner insert/update) |
| 11 | `verse_feed_events` | 014_verse_feed_events_rls.sql | YES | 2 (own select, owner insert) |
| 12 | `verse_feed_user_profiles` | 015_verse_feed_user_profiles_rls.sql | YES | 3 (own select, owner insert/update) |

**All 12 target tables: CONFIRMED.**

### Tables with user data and no RLS

High-sensitivity tables without RLS defense-in-depth:

| Table | Data Type | Risk |
|-------|-----------|------|
| `rora` | Credentials (username, email, password_hash) | HIGH |
| `user_profiles` | PII (photos, bios, privacy settings) | HIGH |
| `oauth_identities` | OAuth provider linkage | HIGH |
| `user_connectors` | External account tokens (Spotify, etc.) | HIGH |
| `dm_threads` / `dm_members` | DM thread metadata + membership | HIGH |
| `main_message_threads` / `main_message_participants` | Message thread metadata | HIGH |
| `verse_search_history` | Behavioral PII (search queries) | HIGH |
| `pending_signups` / `email_verification_codes` | Auth flow temp data | HIGH |
| `inbox_events` | Notification data | MEDIUM |
| `rora_main_settings` | User settings JSONB | MEDIUM |
| `user_presence` | Online status | MEDIUM |
| `verse_user_settings` | Per-verse settings | MEDIUM |
| `verse_activity_events` | Activity tracking | MEDIUM |
| `verse_chat_memberships` | Chat channel membership | MEDIUM |
| `saved_content` | Bookmarks | LOW |
| `verse_boards` / `verse_board_items` | User-created boards | MEDIUM |
| `call_sessions` / `call_participants` | Voice call data | MEDIUM |

Note: Architecture uses `service_role` key which bypasses RLS. These policies serve as defense-in-depth against anon key exposure or Realtime subscription abuse.

---

## System 6: Input Validation

### Schema-by-schema confirmation

| # | Schema | Endpoint | Status | Location |
|---|--------|----------|--------|----------|
| 1 | `registerSchema` | POST /register | CONFIRMED | mainController.js:218 |
| 2 | `loginSchema` | POST /login | CONFIRMED | mainController.js:219 |
| 3 | `createContentSchema` | POST /content/create | CONFIRMED | mainController.js:350 |
| 4 | `sendMessageSchema` | POST /messages/send | CONFIRMED | mainController.js:383 |
| 5 | `reportSchema` | POST /moderation/report | CONFIRMED | moderationController.js:43 |
| 6 | `versePostCreateSchema` | POST /verses/aesthetic/posts/create | CONFIRMED | verseController.js:117 |
| 7 | `verseDmSendSchema` | POST /verses/dm/message | CONFIRMED | verseController.js:70 |
| 8 | `verseChatSendSchema` | POST /verses/chat/send | CONFIRMED | verseController.js:90 |
| 9 | `feedEventSchema` | POST /verses/feed/event | CONFIRMED | verseController.js:105 |
| 10 | `friendRequestSchema` | POST /friendsList | CONFIRMED | mainController.js:334 |
| 11 | `bugReportSchema` | POST /moderation/bug-report | CONFIRMED | moderationController.js:87 |
| 12 | `feedbackSchema` | POST /moderation/feedback | CONFIRMED | moderationController.js:129 |
| 13 | `appealSchema` | POST /moderation/appeal | CONFIRMED | moderationController.js:163 |
| 14 | `waitlistSchema` | POST /waitlist | CONFIRMED | waitlistRoute.js:94 |

**All 14 schemas: CONFIRMED.**

### Unvalidated write endpoints list

**HIGH risk (public-facing or accept rich user input):**
- `POST /createSubaccount` — mainController.js:220
- `POST /updateProfile` — mainController.js:222-226
- `POST /auth/signup/start` — mainController.js:254
- `POST /auth/signup/verify-email` — mainController.js:255
- `POST /auth/signup/complete-profile` — mainController.js:256
- `POST /auth/oauth/complete-profile` — mainController.js:259
- `POST /upload` (legacy) — mainController.js:363
- `POST /verses/aesthetic/posts/update` — verseController.js:120
- `POST /calls/*` (6 endpoints) — mainController.js:1108-1114

**MEDIUM risk (authenticated, accept body):**
- `POST /content/:postId/interaction` — mainController.js:355
- `POST /feed/posts/:postId/interaction` — mainController.js:374
- `POST /feed/share` — mainController.js:375
- `POST /messages/thread` — mainController.js:382
- `POST /messages/look-into/send` — mainController.js:515
- `POST /messages/verse-reply` — mainController.js:1103
- `POST /verses/join` — mainController.js:406
- `POST /connectors/link` — mainController.js:723
- `POST /connectors/unlink` — mainController.js:732
- `POST /cockpit/*` (6 endpoints) — mainController.js:610-656
- `POST /users/follow/toggle` — verseController.js:83
- `POST /search/submit` — verseController.js:111
- `POST /verses/posts/:postId/comments` — verseController.js:129
- `POST /dm/thread` — verseController.js:64
- `POST /boards` / `PATCH /boards/:boardId` — verseController.js:189-190
- `PATCH /settings` — verseController.js:162
- `PATCH /aesthetic/chatrooms` — verseController.js:43

Approximately **50 write endpoints** have no Zod validation middleware.

---

## System 7: Rate Limiting

### Endpoint-by-endpoint confirmation

| # | Endpoint | Key Pattern | Limit | Status |
|---|----------|-------------|-------|--------|
| 1 | POST /content/create | `create:${userId}` | 10/60s | CONFIRMED — mainController.js:350 |
| 2 | POST /messages/send | `msg:${userId}` | 30/60s | CONFIRMED — mainController.js:383 |
| 3 | POST /friendsList | `friend:${userId}` | 20/300s | CONFIRMED — mainController.js:334 |
| 4 | POST /moderation/report | `report:${userId}` | 10/300s | CONFIRMED — moderationController.js:43 |
| 5 | POST /verses/dm/message | `vdm:${userId}` | 30/60s | CONFIRMED — verseController.js:70 |
| 6 | POST /verses/chat/send | `vchat:${userId}` | 60/60s | CONFIRMED — verseController.js:90 |
| 7 | POST /verses/aesthetic/posts/create | `vpost:${userId}` | 5/60s | CONFIRMED — verseController.js:117 |
| 8 | POST /verses/feed/event | `vevt:${userId}` | 120/60s | CONFIRMED — verseController.js:105 |
| 9 | POST /moderation/bug-report | `bugrpt:${userId}` | 5/3600s | CONFIRMED — moderationController.js:87 |
| 10 | POST /moderation/feedback | `feedback:${userId}` | 10/3600s | CONFIRMED — moderationController.js:129 |
| 11 | POST /moderation/appeal | `appeal:${userId}` | 3/3600s | CONFIRMED — moderationController.js:163 |
| 12 | POST /register | `register:${ip}` | 5/3600s | CONFIRMED — mainController.js:213-218 |
| 13 | POST /verses/posts/:postId/comments | `comment:${userId}` | 20/60s | CONFIRMED — verseController.js:129 |

**All 13 rate-limited endpoints: CONFIRMED.**

### Unprotected write endpoints list

**HIGH risk (brute-force / abuse targets):**
- `POST /login` — no rate limit, brute-force target
- `POST /auth/signup/start` — no rate limit, triggers email verification sends
- `POST /auth/signup/verify-email` — no rate limit, verification code guessing

**MEDIUM risk:**
- `POST /updateProfile` — profile media upload spam
- `POST /upload` (legacy) — duplicate of /content/create but unprotected
- `POST /feed/share` — share creation spam
- `POST /messages/thread` — thread creation spam
- `POST /presence/heartbeat` — high-frequency by design but no guard
- `POST /calls/create` — resource-intensive call creation
- `POST /users/follow/toggle` — follow/unfollow spam
- `POST /aesthetic/posts/update` — post update with media upload
- `POST /search/submit` — search with embedding compute
- `POST /boards` — board creation spam

---

## System 8: Logging

### Coverage confirmed

| # | Target | Status | Notes |
|---|--------|--------|-------|
| 1 | `server.js` | CONFIRMED | Zero console usage. pino throughout. |
| 2 | `shared/db.js` | CONFIRMED | Zero console usage. logger imported and used. |
| 3 | moderationHooks.js `.catch()` blocks | **GAP** | All 9 catches use `console.error`. File does not import logger. |
| 4 | `privilegeAuthService.js` | CONFIRMED | All catches use `logger.error`. |
| 5 | `rora_embed_worker.py` | CONFIRMED | Custom JSON formatter, zero bare print(). |
| 6 | `discoverEmergentSeeds.js` | CONFIRMED | Own pino instance, zero console usage. |

### Remaining console.log usage

**Significant files still using console.log/console.error:**

| File | Count | Priority |
|------|-------|----------|
| `moderationHooks.js` | 9 | HIGH — moderation hot path |
| `moderationController.js` | 4 | HIGH |
| `verseService.js` | ~50+ | HIGH — largest single-file gap |
| `socialService.js` | 21 | MEDIUM |
| `authOnboardingService.js` | 14 | MEDIUM |
| `feedService.js` | 12 | MEDIUM |
| `callService.js` | 10 | MEDIUM |
| `messagingService.js` | 9 | MEDIUM |
| `mainContentService.js` | 8 | MEDIUM |
| `lookIntoService.js` | 7 | MEDIUM |
| `identityService.js` | 5 | MEDIUM |
| `settingsService.js` | 5 | LOW |
| `feedInteractionService.js` | 4 | MEDIUM |
| `moderation/repository.js` | 3 | MEDIUM |
| `savedContentService.js` | 3 | LOW |
| `blockService.js` | 3 | LOW |
| `shared/audit.js` | 2 | MEDIUM |
| `privilege/privilegeAuditService.js` | 2 | MEDIUM |
| `privilege/privilegeSessionMiddleware.js` | 1 | MEDIUM |

**Total: ~150+ console.log/error occurrences** across backend services and controllers.

---

## System 9: Session and Auth

### Each check result

| # | Check | Status | Location |
|---|-------|--------|----------|
| 1a | Session regen — direct login | CONFIRMED | identityService.js:168 |
| 1b | Session regen — signup completion | CONFIRMED | authOnboardingService.js:212-217 (shared helper) |
| 1c | Session regen — OAuth callback | CONFIRMED | authOnboardingService.js:557-562 |
| 1d | Session regen — legacy register | GAP (dev-only) | identityService.js:99 — no `regenerate()`, but returns 410 in production |
| 1e | Session regen — legacy shell | GAP (dev-only) | shellService.js:35,71 — `/shell` not mounted in production |
| 2 | CSRF double-submit active | CONFIRMED | server.js:131-138, applied globally before routes |
| 3 | CSRF exemption exact prefix | CONFIRMED | csrfDoubleSubmit.js:43 — uses `===` and `startsWith()`, not `includes()` |
| 4 | requireAuth on all protected routes | CONFIRMED | All POST/PUT/PATCH/DELETE have appropriate guards |
| 5 | `GET /verses/resolve/:verseName` public | CONFIRMED INTENTIONAL | Read-only lookup, no sensitive data |

Exempt CSRF paths (all correct): `/calls/webhook`, `/auth/google/callback`, `/auth/discord/callback`, `/rora/main/csrf`, `/p/`, `/waitlist`.

---

## System 10: Cross-System Seams

| # | Seam | Moderation | Privacy | Status |
|---|------|------------|---------|--------|
| 1 | `contentDeliveryService.getJoinedVerseFeed` | CONFIRMED — `annotatePacketsForFeed()` at line 217 | CONFIRMED — `filterPrivateAccountPosts()` at line 83 | OK |
| 2 | `feedInteractionService` write | CONFIRMED — `moderateComment()` at line 243 | N/A | OK |
| 2b | `feedInteractionService` read | CONFIRMED — `filterComments()` at line 356 | N/A | OK |
| 3 | `verseBridgeService.replyToVerseDm` | CONFIRMED — `moderateVerseDm()` at line 126 | N/A | OK |
| 3b | `verseBridgeService.getVerseThreadPreview` | CONFIRMED — `filterVerseDmMessages()` at line 234 | N/A | OK |
| 4 | `lookIntoService.sendLookIntoMessage` | CONFIRMED — `moderateVerseDm()` at line 526 | N/A | OK |
| 4b | `lookIntoService.getLookIntoThread` | CONFIRMED — `filterVerseDmMessages()` at line 397 | N/A | OK |
| 5 | `subaccountContentService.getSubaccountContent` | **MISSING** — no moderation filter | N/A (own content) | **GAP** |

---

## Overall Platform Gap Summary

### Critical

1. **[System 1] `subaccountContentService.getSubaccountContent` — no moderation read filter.** Posts returned raw without filtering removed/quarantined content. File: `subaccountContentService.js:37-124`. Severity: **CRITICAL**. Fix: Add `filterPosts()` call before returning content.

2. **[System 1] `sharedModels.upload()` — no moderation write hook.** Legacy content creation path with no moderation. Called from 3 files. File: `sharedModels.js:5-41`. Severity: **CRITICAL**. Fix: Add `moderateMainPost()` or `moderateSharedContent()` hook.

3. **[System 7] `POST /login` — no rate limit.** Brute-force target. File: `mainController.js:219`. Severity: **CRITICAL**. Fix: Add `rateLimit("login", 300, 10)` or similar.

4. **[System 7] `POST /auth/signup/start` — no rate limit.** Triggers email sends, abuse vector. File: `mainController.js:254`. Severity: **CRITICAL**. Fix: Add IP-based rate limit.

5. **[System 7] `POST /auth/signup/verify-email` — no rate limit.** Verification code guessing. File: `mainController.js:255`. Severity: **CRITICAL**. Fix: Add IP-based rate limit.

### Medium

6. **[System 1] `sharedModels.updateVersePost` — silent moderation catch.** `.catch(() => {})` swallows errors. File: `sharedModels.js:234`. Severity: **MEDIUM**. Fix: Replace with `.catch((err) => logger.error({ err }, "..."))`.

7. **[System 2] Restore scope check — route-only enforcement.** Mod-can-only-restore-own-decisions check is at route layer only; repository has no ownership scoping. File: `privilegeRouter.js:490-495`. Severity: **MEDIUM**. Fix: Move ownership check into repository or service layer.

8. **[System 2] `POST /feedback/:feedbackId/assign` — no audit trail.** Only route handler without audit logging. File: `privilegeRouter.js:1261`. Severity: **MEDIUM**. Fix: Add `auditService.recordAuditEvent()`.

9. **[System 2] 6 silent catches in bug/appeal/reporting services.** Silent `.catch(() => {})` on audit event writes. Files: `bugReportService.js:351`, `appealService.js:187,294`, `reportingService.js:87,144,176`. Severity: **MEDIUM**. Fix: Replace with `logger.error`.

10. **[System 3] `emitVerseDwell` — dead code, zero frontend callers.** Dwell signal path exists but nothing invokes it. File: `verseEvents.js:168`. Severity: **MEDIUM**. Fix: Wire dwell emission in verse post expanded view or remove dead code.

11. **[System 3] `submitSearch` — no write to `verse_feed_events`.** Search signals invisible to event-based feed scoring. File: `verseService.js:7182-7364`. Severity: **MEDIUM**. Fix: Add `insertFeedEvent` call with `eventType: "search"`.

12. **[System 8] `moderationHooks.js` — 9 catch blocks use `console.error`.** Moderation hot path bypasses structured logging. File: `moderationHooks.js:39-187`. Severity: **MEDIUM**. Fix: Import logger, replace all `console.error` calls.

13. **[System 8] ~150+ `console.log/error` across backend.** Major services (verseService ~50+, socialService 21, authOnboardingService 14) not migrated to pino. Severity: **MEDIUM**. Fix: Incremental migration, prioritize error paths.

### Low

14. **[System 2] `create_policy_version` step-up check is a no-op.** Not in `STEP_UP_REQUIRED` set, so `requiresStepUp()` returns false. File: `privilegePolicyGate.js:113-122`. Severity: **LOW**. Fix: Add to set or remove the check.

15. **[System 3] `taste_vec` and `taste_emb` still disconnected.** Two independent taste representations with no calibration. Severity: **LOW** (functional but suboptimal). Fix: Future work — cross-calibration or unified representation.

16. **[System 3] No taste decay mechanism.** Old taste signals never fade. Severity: **LOW** (functional). Fix: Future work — time-weighted decay.

17. **[System 4] Railway start command passes no CLI args.** Only env vars work in deployment. Script parses CLI args correctly but they're unused. Severity: **LOW** (informational).

18. **[System 5] 28+ tables with user data have no RLS.** Defense-in-depth gap. High-sensitivity tables (`rora`, `user_profiles`, `oauth_identities`, thread metadata) exposed if anon key leaks. Severity: **LOW** in current architecture (service_role bypasses RLS), but upgrade to **MEDIUM** if Realtime or client-side Supabase is used.

19. **[System 6] ~50 write endpoints with no Zod validation.** Including profile updates, signup flow, verse post updates, call management. Severity: **LOW-MEDIUM** individually, cumulative risk is medium.

20. **[System 9] Legacy register/shell login — no session regeneration.** Both disabled in production. Severity: **LOW** (dev-only).

---

## Confirmed Complete Systems

The following systems have **no gaps found** in their intended scope:

- **System 4: Aesthetic Clustering** — All Phase 4 additions confirmed present and functional. Parameters correct.
- **System 9: Session and Auth Security** — All production login paths regenerate sessions. CSRF correct. Auth coverage complete. (Two dev-only gaps noted but mitigated.)
