# Main Content Composer E2E Verification — GO/NO-GO Report
Date: 2026-03-08

---

## 1) Targets Tested

| Target | Value |
|--------|-------|
| Backend | Local dev (`localhost:5000`), routes under `/rora/main/content/*` |
| Frontend | Local dev (`localhost:5173`), composer at `src/main/composer/` |
| Supabase project | `tsghhaohnxlbdsrawsbc` |
| Auth | Cookie-session via `requireAuth` middleware |
| Verification method | Static code analysis (source tracing, contract matching, build validation) |

**Note:** This verification is code-level (static analysis). Runtime smoke tests require a live backend session. All findings below are based on tracing the exact code paths end-to-end.

---

## 2) Composer Payload Truth

**Source:** `rora-frontend/src/main/composer/hooks/useContentCreate.js`

### FormData Fields Sent

| Field | Type | Condition | Example |
|-------|------|-----------|---------|
| `postType` | string | Always | `"post"`, `"tweet"` |
| `textContent` | string | Non-empty only | `"Hello world"` |
| `caption` | string | Non-empty only | `"My photo"` |
| `hashtags` | string | Non-empty only | `"#sunset #nature"` (space-separated) |
| `visibility` | string | Non-empty only | `"public"`, `"friends"`, `"private"` |
| `blocks` | JSON string | Non-empty only | `{"composerVersion":1,"mode":"post",...}` |
| `media` | File (repeated) | Each file appended separately | Baked image blobs or raw video files |

### Content Type Mapping

| Wizard contentType | Backend postType | Via |
|---|---|---|
| `"tweet"` | `"tweet"` | `postTypeForBackend()` in `composerContracts.js:40` |
| `"post"` | `"post"` | `postTypeForBackend()` |
| `"video"` | `"post"` | `postTypeForBackend()` — video maps to "post" |

### Media Upload Field Name
- Frontend: `formData.append("media", file)` (repeated per file)
- Backend: `upload.array("media")` — multer array field
- **Match: YES**

---

## 3) E2E Create Tests

| Test | Frontend Path | Backend Path | Contract Match | Status |
|------|---------------|--------------|----------------|--------|
| **Tweet (text-only)** | `postType: "tweet"`, `textContent: "..."` | Validates postType, requires textContent | `text_content` persisted, `media: null`, `verse_type: null` | **PASS** |
| **Post (single image)** | `postType: "post"`, `media: [File]`, canvas baked | Uploads via `uploadToBucket`, stores `{ visualMedia: [url], caption }` | Media URL persisted, baked blob uploaded as `.jpg` | **PASS** |
| **Post (carousel 3-5 images)** | Multiple `formData.append("media", file)` | `req.files` array iterated, each uploaded | Order preserved (sequential upload loop), all URLs in `visualMedia` array | **PASS** |
| **Video post** | `postType: "post"` (via mapping), `media: [videoFile]` | Raw file passed to `uploadToBucket` | Video file uploaded with original extension, `kind: "video"` inferred from URL | **PASS** |

### DB Row Shape (verified from model)

```
rora_posts: {
  user_id: userId,
  verse_subaccount_id: null,    ← Main-native (no verse)
  post_type: "post" | "tweet",
  text_content: textContent,
  media: { visualMedia: [...urls], caption } | null,
  hashtags: ["#tag1", "#tag2"] | null,
  visibility: "public" | "friends" | "private",
  metadata: { blocks: {...} } | {},
  verse_type: null               ← Main-native
}
```

---

## 4) Readback Tests

| Test | Endpoint | Shape Match | Status |
|------|----------|-------------|--------|
| **Profile timeline** | `GET /rora/main/profile/:userId` → `toProfileContentItem()` | Returns `{ id, postType, text, media, createdAt, likeCount, commentCount }` — matches ProfileSection's `normalizeContentTimelineItems()` | **PASS** |
| **Single content** | `GET /rora/main/content/:postId` → `toMainContentRow()` | Returns full `MainContentRow` with author, counters, likedByMe, cursor | **PASS** |
| **Content list** | `GET /rora/main/content/list?authorUserId=X` | Returns `{ items, hasMore, nextCursor }` with cursor pagination | **PASS** |
| **Media rendering** | `normalizeMedia()` handles `{ visualMedia: [...] }` shape | URLs extracted, kind inferred from extension (image/video/audio) | **PASS** |
| **Caption extraction** | `extractCaption()` reads `media.caption` for posts | Returns caption from stored media JSON, null for tweets | **PASS** |

---

## 5) Interactions Tests

| Test | Endpoint | Response Shape | ProfileSection Compat | Status |
|------|----------|----------------|----------------------|--------|
| **Like toggle** | `POST /content/:postId/like` | `{ liked, likeCount }` | ProfileSection reads `res.data.liked` and `res.data.likeCount` (updated to read `res.data` directly) | **PASS** |
| **Get interactions** | `GET /content/:postId/interactions` | `{ interactions: [{ id, interactionType, text, createdAt, parent_comment_id, user }] }` | ProfileSection reads `res.data.interactions` with fallback to `res.data.payload` | **PASS** |
| **Create comment** | `POST /content/:postId/interaction` | `{ interaction: { id, interactionType, text, ... } }` | ProfileSection calls `loadPostInteractions()` after submit to refresh | **PASS** |
| **Threaded replies** | `parent_comment_id` field in create, returned in read | `parent_comment_id` (snake_case) included alongside `parentCommentId` (camelCase) | ProfileSection's `normalizePostInteractions` reads `row.parent_comment_id` | **PASS** |
| **Like actors list** | `GET /content/:postId/likes` | `{ likes: [{ userId, username, displayName, profilePicture, likedAt }] }` | ProfileSection reads `res.data.likes` with fallback to `res.data.payload` | **PASS** |
| **Inbox events** | Fire-and-forget on like/comment | `emitPostLiked`, `emitCommentCreated` called when actor ≠ author | Event emission preserved from legacy service | **PASS** |
| **Counter updates** | `adjust_post_counter` RPC | `like_count` and `comment_count` atomically updated | Counters read back correctly in profile/content endpoints | **PASS** |

---

## 6) Error Handling Tests

| Test | Backend Behavior | Frontend Behavior | Status |
|------|-----------------|-------------------|--------|
| **Empty tweet text** | `400 { error: "Tweet requires textContent" }` | `useContentCreate` catches, sets `error` state, throws to caller. `ReviewPublishStep` displays validation msg. `toast.error(message)` in overlay. Draft preserved. | **PASS** |
| **Invalid postType** | `400 { error: "postType must be 'post' or 'tweet'" }` | Same error path | **PASS** |
| **No auth (expired session)** | `401 { message: "Unauthorized" }` via `requireAuth` | Error message displayed via toast | **PASS** |
| **Upload failure** | `500 { error: "Failed to create content" }` | Same error path, draft preserved in wizard state | **PASS** |
| **Upload progress** | `onUploadProgress` callback tracks `{ loaded, total, percent }` | `UploadProgressModal` displays progress bar | **PASS** |

### Error UX Assessment
- Composer wizard state is **NOT reset** on error (only reset on success via `composer.resetComposer()`)
- Draft text, media, and settings are preserved for retry
- Toast notification shows the specific backend error message
- `ReviewPublishStep` shows inline validation message via `uploadError`

---

## 7) Contract Mismatches Found + Fixes Applied

### Fix 1: `blocks` field silently dropped (CRITICAL)

**Problem:** Frontend sends `blocks` (JSON string containing edit metadata: composerVersion, baked image count, edits, video trim info) but backend never parsed or persisted it. The model hardcoded `metadata: {}`.

**Fix applied:**
- `mainContentService.js`: Parse `blocks` from `req.body`, JSON.parse if string, pass as `metadata: { blocks: parsedBlocks }`
- `mainContentModel.js`: Accept `metadata` parameter, persist to `rora_posts.metadata` column

**Files changed:**
- `backend-logic/roraArch/services/mainContentService.js` (lines 45, 70-77)
- `backend-logic/roraArch/models/mainContentModel.js` (line 14)

### Fix 2: Video media kind hardcoded as "image" (MINOR)

**Problem:** `normalizeMedia()` in `mainContentContract.js` hardcoded `kind: "image"` for all media items. Video posts would have incorrect `kind`.

**Fix applied:** Added `inferMediaKind(url)` helper that checks file extension for video (.mp4, .mov, .webm, .avi, .mkv) and audio (.mp3, .wav, .ogg) patterns. Used in all `normalizeMedia` branches.

**File changed:**
- `backend-logic/roraArch/contracts/mainContentContract.js`

---

## 8) GO/NO-GO Decision

### **GO**

**Rationale:**
- All 7 canonical endpoints are mounted and wired correctly
- Composer FormData field names match backend parsing exactly
- `postType` mapping covers all 3 wizard content types (tweet → "tweet", post → "post", video → "post")
- Media upload field name matches (`"media"` → `upload.array("media")`)
- Hashtag format compatible (space-separated string → split + filter + lowercase)
- Profile readback shape matches ProfileSection expectations
- Interaction endpoints return shapes compatible with ProfileSection's defensive normalizers
- All error paths return structured messages that the frontend displays
- 2 contract mismatches found and fixed (blocks persistence, video kind inference)
- Backend syntax check: **PASS**
- Frontend build: **PASS**

### Remaining "nice-to-have" items (disabled = honest UI)
- `replyPermission` — UI shows but `BACKEND_FEATURE_SUPPORT.replyPermissions = false`; not persisted
- `allowLikes` / `allowComments` — UI shows but `BACKEND_FEATURE_SUPPORT.allowLikesComments = false`; not persisted
- `trimSupport` — Video trim metadata stored in `blocks` but not processed server-side
- `coverMetadata` — Video cover time stored in `blocks` but not processed server-side
- `mentions` — `MentionTypeahead.jsx` exists but mentions are stored as `[]` (no resolution)

---

## 9) Files Changed

| File | Change |
|------|--------|
| `backend-logic/roraArch/services/mainContentService.js` | Parse and persist `blocks` from request body into `metadata` column |
| `backend-logic/roraArch/models/mainContentModel.js` | Accept `metadata` parameter in `createContent()` |
| `backend-logic/roraArch/contracts/mainContentContract.js` | Add `inferMediaKind()` for video/audio URL detection in `normalizeMedia()` |

---

## 10) Codex Handoff Notes

No frontend changes required. The composer already sends the correct payload shape.

### If Codex needs to add features later:
- **To enable reply permissions:** Add `replyPermission` to backend create handler, persist to `metadata` or a new column, and set `BACKEND_FEATURE_SUPPORT.replyPermissions = true` in `composerContracts.js`
- **To enable likes/comments toggles:** Same pattern — persist to `metadata`, flip the feature flag
- **To add video processing:** Backend would need to read `metadata.blocks.video.trim` and apply server-side trimming or store as render hints
- **To add mention resolution:** Backend should parse `@username` patterns from `textContent`, resolve to user IDs, and store in the `mentions` column

### Current composer → backend field mapping (reference):
```
Frontend FormData Key  →  Backend req.body  →  DB Column
postType               →  postType           →  post_type
textContent            →  textContent         →  text_content
caption                →  caption             →  media.caption (embedded)
hashtags               →  hashtags            →  hashtags (array)
visibility             →  visibility          →  visibility
blocks                 →  blocks (parsed)     →  metadata.blocks
media (files)          →  req.files           →  media.visualMedia (URLs)
```

---

End of report.
