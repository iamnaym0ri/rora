# Pre-Beta Hardening Report

## Part 1: PostId Consistency

### Recommendation card types audited

All recommendation cards in the Verses Hub come from `buildRecommendationSnapshot()` in `recommendationService.js`. The data flows through:

1. **Backend:** `GET /rora/main/verses/hub` → `verseHubService.getVerseHub()` → `buildRecommendationSnapshot(userId)`
2. **Frontend:** `VersesSection.jsx` → `loadHub()` → `recommendationEntries` (built from 4 buckets)

Four bucket types were audited:
- **likelyNext** — top-scored verse recommendations (slice of `recommendedVerses`)
- **friendRelevant** — verses where friends are active (filtered by `friendCount > 0`)
- **trending** — verses with high momentum (filtered by `breakdown.momentum >= 0.4`)
- **explore** — general recommendations (full `recommendedVerses` array)

### Which card types had postId available vs not

**All four bucket types contain verse-level recommendation objects.** The scored verse object (built at `recommendationService.js:493-536`) contains fields like `verseType`, `title`, `score`, `breakdown`, `tags`, `heroImageUrl`, etc. — but **no `postId`, `post_id`, `sourcePostId`, or `source_post_id` field**.

This is architecturally correct: the recommendation system recommends *verses* (sub-platforms), not individual posts. A verse recommendation has no single "source post."

The `verse_metadata` table (which feeds the recommendation candidates) also has no post-reference fields.

### Frontend postId resolution — already correctly wired

The frontend already has a postId resolution chain at `VersesSection.jsx:987-993`:
```javascript
const recommendationPostId = Number(
  verse?.postId ?? verse?.post_id ?? verse?.sourcePostId ?? verse?.source_post_id ?? 0
);
```

This always evaluates to `0` for the current data. The value is passed to `attachRecommendationNode()` (line 1011-1018) which stores it in `dataset.postId`. The IntersectionObserver reads it back (line 657) and passes it to `emitVerseDwell()` (line 691) with a guard: `Number.isFinite(postId) && postId > 0 ? postId : undefined`.

When `postId` is `undefined`, the dwell event still fires to verse hub analytics but the backend cross-write to `verse_feed_events` correctly skips (the `context.postId` condition in `verseEventService.recordEvent`).

### Card types with no postId (all of them)

| Bucket | Card Type | Has postId | Reason |
|--------|-----------|------------|--------|
| likelyNext | Verse recommendation | No | Recommends a verse, not a post |
| friendRelevant | Verse recommendation | No | Recommends a verse, not a post |
| trending | Verse recommendation | No | Recommends a verse, not a post |
| explore | Verse recommendation | No | Recommends a verse, not a post |

### No code changes needed

The frontend postId resolution is already correctly implemented. No normalization is needed because no postId exists to normalize. Dwell events on verse recommendation cards correctly skip the feed event cross-write.

### Future enhancement (if desired)

To make verse recommendation dwell events contribute to feed learning, a `representativePostId` could be added to the recommendation response — e.g., the most-liked recent post per verse from `verse_feed_post_features`. This would require a new query in `buildRecommendationSnapshot()` but is outside the scope of this pass.

---

## Part 2: Validation Breadth

### Schemas added per family

**Family 1 — Verse Interaction Endpoints (8 schemas)**

| Schema File | Route | Key Fields |
|---|---|---|
| `verseArch/schemas/toggleFollowSchema.js` | `POST /users/follow/toggle` | verseType, targetSubAccId |
| `verseArch/schemas/respondFollowRequestSchema.js` | `POST /users/follow/request/respond` | verseType, requesterSubAccId, decision (accept/deny) |
| `verseArch/schemas/createVerseCommentSchema.js` | `POST /posts/:postId/comments` | verseType, text (max 2000), parent_comment_id (opt) |
| `verseArch/schemas/createDmThreadSchema.js` | `POST /dm/thread` | verseType, participantSubAccIds (opt array), title (opt), isGroup (opt) |
| `verseArch/schemas/createBoardSchema.js` | `POST /boards` | verseType, name (max 100), description (opt, max 500), isPrivate (opt) |
| `verseArch/schemas/updateBoardSchema.js` | `PATCH /boards/:boardId` | verseType, name (opt), description (opt), isPrivate (opt), clearCoverImage (opt) |
| `verseArch/schemas/addPostToBoardSchema.js` | `POST /boards/:boardId/items` | verseType, postId |
| `verseArch/schemas/patchVerseSettingsSchema.js` | `PATCH /settings` | verseType, patch (record — service has own deep validation) |

**Family 2 — Main Interaction Endpoints (7 schemas)**

| Schema File | Route | Key Fields |
|---|---|---|
| `roraArch/schemas/createInteractionSchema.js` | `POST /content/:postId/interaction` | text (max 5000), parent_comment_id (opt) |
| `roraArch/schemas/createInteractionV2Schema.js` | `POST /feed/posts/:postId/interaction` | text (max 5000), parentCommentId (opt) |
| `roraArch/schemas/shareContentSchema.js` | `POST /feed/share` | friendId, contentId, contentType, contentPreview (opt), navTarget (opt) |
| `roraArch/schemas/createThreadSchema.js` | `POST /messages/thread` | kind (dm/group), title (opt), targetUserId (opt), participantUserIds (opt) |
| `roraArch/schemas/sendLookIntoMessageSchema.js` | `POST /messages/look-into/send` | verseKey, threadId, text (opt), replyToMessageId (opt), gif (opt obj) |
| `roraArch/schemas/replyVerseDmSchema.js` | `POST /messages/verse-reply` | verseKey, threadId, content (opt, max 5000), mediaUrl (opt), mediaType (opt) |
| `roraArch/schemas/joinVerseSchema.js` | `POST /verses/join` | verseType |

**Family 3 — Connector, Cockpit, and Presence Endpoints (9 schemas)**

| Schema File | Route | Key Fields |
|---|---|---|
| `roraArch/schemas/linkConnectorSchema.js` | `POST /connectors/link` | connectorType (enum), connectorKey, displayName (opt), metadata (opt) |
| `roraArch/schemas/unlinkConnectorSchema.js` | `POST /connectors/unlink` | connectorType (enum), connectorKey |
| `roraArch/schemas/cockpitDefaultSchema.js` | `POST /cockpit/default` | subaccountId |
| `roraArch/schemas/cockpitPinSchema.js` | `POST /cockpit/pin` | subaccountId |
| `roraArch/schemas/cockpitDeactivateSchema.js` | `POST /cockpit/deactivate` | subaccountId, duration (opt), reason (opt) |
| `roraArch/schemas/cockpitReactivateSchema.js` | `POST /cockpit/reactivate` | subaccountId |
| `roraArch/schemas/cockpitSlotsSchema.js` | `POST /cockpit/slots` | slotMap (array of {subaccountId, slot}, 1-20) |
| `roraArch/schemas/presenceStatusSchema.js` | `POST /presence/status` | status (enum: active/idle/inactive/dnd/offline), customStatus (opt) |
| `roraArch/schemas/presenceBatchSchema.js` | `POST /presence/batch` | userIds (array, max 100) |

**Family 4 — Call Endpoints (2 schemas)**

| Schema File | Routes | Key Fields |
|---|---|---|
| `roraArch/schemas/createCallSchema.js` | `POST /calls/create` | scope (main/verse), threadId (opt), verseKey (opt), mode (vc/stage) |
| `roraArch/schemas/callSessionSchema.js` | `POST /calls/join`, `/token`, `/end`, `/leave` | sessionId |

### Total validated endpoint count

| | Before | After |
|---|---|---|
| Schemas | 24 (14 original + 10 gap alignment) | **50** |
| Validated routes | ~24 | **~50** |

### Endpoints intentionally skipped

- `PATCH /aesthetic/chatrooms` — fully deprecated, returns 410 immediately without reading `req.body`
- `POST /calls/webhook` — external LiveKit webhook, payload format defined by provider
- `POST /presence/heartbeat` — no body fields, uses session user ID only
- `GET /cockpit` — read-only, no body

---

## Part 3: Console Logging Cleanup

### Files migrated

| # | File | Calls Replaced | Notes |
|---|------|---------------|-------|
| 1 | `verseService.js` | 47 | Logger already imported; all console calls replaced |
| 2 | `socialService.js` | 21 | Logger import added; 4 debug artifacts removed |
| 3 | `authOnboardingService.js` | 0 | Already fully migrated by gap alignment pass |
| 4 | `feedService.js` | 12 | Logger import added |
| 5 | `callService.js` | 10 | Logger import added; helper trace functions refactored |
| 6 | `messagingService.js` | 0 | Already fully migrated |
| 7 | `mainContentService.js` | 0 | Already fully migrated |
| 8 | `lookIntoService.js` | 0 | Already fully migrated |
| 9 | `identityService.js` | 5 | Logger already imported |
| 10 | `settingsService.js` | 5 | Logger import added |
| 11 | `feedInteractionService.js` | 4 | Logger already imported |
| 12 | `moderation/repository.js` | 3 | Logger already imported (added in Part 4) |
| 13 | `savedContentService.js` | 3 | Logger import added |
| 14 | `blockService.js` | 3 | Logger import added |
| 15 | `shared/audit.js` | 2 | Logger import added |
| 16 | `privilegeAuditService.js` | 2 | Logger import added |
| 17 | `privilegeSessionMiddleware.js` | 1 | Logger import added |
| 18 | `verseHubService.js` | 13 | Logger import added |
| 19 | `verseMetadataRegistry.js` | 2 | Logger import added |
| 20 | `waitlistRoute.js` | 1 | Logger import added |

### Totals

- **134 console calls replaced** across 20 files
- **~5 debug artifacts removed entirely** (no production value)
- **13 files received new logger import**
- **4 files were already fully migrated** (authOnboardingService, messagingService, mainContentService, lookIntoService)
- **0 remaining `console.log/warn/error` calls** in all targeted backend service and controller files

---

## Part 4: Restore Scope

### Current implementation before change

`restoreContentWithScope()` was a route-layer helper in `privilegeRouter.js` (line 214). It checked `prev.actioned_by === actor.id` to determine own vs other's decision, then called `assertCan(actor, "restore_content_own")` or `assertCan(actor, "restore_content_any")` accordingly. The underlying `repository.updateSubjectState()` was a generic updater with no actor awareness.

`appealService.overturnAppeal()` also performed restores by calling `repository.updateSubjectState()` directly, bypassing the scope check entirely.

### New repository function signature

```javascript
export async function restoreSubject(subjectType, subjectId, actorContext)
// actorContext: { actorAccountId: string, actorTier: 'mod'|'admin'|'root' }
// Returns: { prev, updated, restoredOwnDecision }
```

### Ownership logic implemented

The repository function enforces:
- **Root:** Can restore any decision — no ownership check
- **Admin:** Can restore Mod or system decisions. Cannot restore decisions made by other Admins or Root. Uses `lookupAccountTier()` to query the `privileged_accounts` table.
- **Mod:** Can only restore their own decisions (`actioned_by === actorAccountId`)

A private `lookupAccountTier()` helper queries the `privileged_accounts` table by ID and returns the tier. Returns `null` for system actions or unknown accounts (treated as restorable by Admin).

### Files changed

- `backend-logic/moderationArch/moderation/repository.js` — added `restoreSubject()` and `lookupAccountTier()`
- `backend-logic/moderationArch/privilege/privilegeRouter.js` — `restoreContentWithScope()` now delegates to `repository.restoreSubject()`, calling only `assertCan(actor, "restore_content_own")` as a base permission check
- `backend-logic/moderationArch/appeals/appealService.js` — `overturnAppeal()` now uses `repository.restoreSubject()` instead of raw `updateSubjectState()`
- `backend-logic/tests/confidence.mjs` — added structural check verifying repository-level enforcement

### Verification results

Confidence tests: **19 passed, 0 failed**. Syntax checks clean on all modified files.

---

## Part 5: Redis Verification

### REDIS_URL env var format

- The module checks `process.env.REDIS_URL` at startup (line 19) and on each rate limit request (line 90)
- Uses `ioredis` client (line 32) with `new Redis(process.env.REDIS_URL, ...)`
- The code does NOT reference `REDIS_PUBLIC_URL` — only `REDIS_URL`
- For internal Railway Redis, the expected format is `redis://default:password@redis.railway.internal:6379` (private network, no egress)

### Fail-open behavior confirmed

Three fail-open paths:
1. **Redis init failure** (line 48-51): catches error, logs, sets `redisReady = false`, returns `null` → falls back to in-memory
2. **Redis command failure** (line 106-113): catches error, logs, returns `{ allowed: true }` — request proceeds
3. **Redis not ready** (line 116-121): logs error, returns `{ allowed: true }` — request proceeds

### Startup log messages

| Condition | Log Level | Message |
|-----------|-----------|---------|
| No REDIS_URL set | `logger.warn` | `"REDIS_URL not set — rate limiting using in-memory store..."` |
| Redis connected | `logger.info` | `"Rate limiting using Redis store"` |
| Redis init failed | `logger.error` | `"Redis init failed — falling back to in-memory store"` |
| Redis connection error | `logger.error` | `"Redis connection error"` |

### Connection behavior

- **Lazy connection:** Redis is only initialized on first rate limit request (line 94), not at module load
- **Connection config:** `maxRetriesPerRequest: 2`, `connectTimeout: 3000`, `lazyConnect: true`
- **Reconnection:** ioredis emits `"ready"` on reconnect (line 46), setting `redisReady = true`

### Redis volume persistence

Cannot verify from application code — this is a Railway infrastructure config. The code has no persistence-related logic; it treats Redis as an ephemeral cache. Rate limit counters naturally expire via `EXPIRE` commands. Even if Redis restarts and loses data, rate limits gracefully reset (slightly more permissive briefly, then correct).

### Concerns

- **No concerns found.** The implementation is solid: fail-open, structured logging, lazy connection, in-memory fallback.
- **Minor note:** The in-memory fallback (used when Redis is unavailable) does not work across multiple server instances. In a multi-instance deployment without Redis, each instance tracks its own counters independently. This is documented in the startup warning.

---

## Overall

### Total endpoints now validated
- **50 write endpoints** have Zod schema validation (up from 24)
- 4 endpoints intentionally skipped (deprecated, webhook, no-body, read-only)

### Remaining console calls
- **0 remaining** in all targeted backend service, controller, and infrastructure files
- 134 console calls replaced across 20 files

### New issues discovered during this pass

1. **All verse recommendation cards lack postId** — This is architecturally correct (they recommend verses, not posts) but means dwell events on recommendation cards never reach `verse_feed_events`. A future enhancement could add a `representativePostId` per verse.

2. **`PATCH /aesthetic/chatrooms` is fully deprecated** — returns 410 without reading the body. Should be removed entirely in a future cleanup.

3. **`POST /calls/webhook`** accepts external LiveKit payloads without Zod validation. This is intentional (provider-defined format) but the handler should validate the webhook signature before processing. Signature verification exists in the handler but is worth monitoring.
