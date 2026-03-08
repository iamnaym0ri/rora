# Main Composer Beta-Ready Backend/DB Pass — Report
Date: 2026-03-08

---

## 1) DB Shape Verification

| Column | Table | Status | Notes |
|--------|-------|--------|-------|
| `metadata` | rora_posts | **PASS** | JSONB column, used for blocks + contentPolicy |
| `visibility` | rora_posts | **PASS** | String column, persisted on create |
| `hashtags` | rora_posts | **PASS** | Array/JSONB, parsed from space-separated string |
| `media` | rora_posts | **PASS** | JSONB, stores `{ visualMedia, caption }` |
| `post_type` | rora_posts | **PASS** | String: "post" or "tweet" |
| `text_content` | rora_posts | **PASS** | Text column |
| `mentions` | rora_posts | **PASS** | Array column already exists (was `[]`, now populated) |

**Mentions storage decision:** OPTION B — `rora_posts.mentions` column (already exists, model was already writing `mentions: []`). Resolved mentions stored as `[{ userId, username }]` array.

**No migrations required.** All columns exist.

---

## 2) Media Policy Rules + Errors

Enforced in `POST /rora/main/content/create` before any uploads begin.

| Rule | Limit | Error Message |
|------|-------|---------------|
| Max file count | 10 | `Media policy: too many files (max 10)` |
| Max image size | 10 MB | `Media policy: file "<name>" exceeds 10MB limit` |
| Max video size | 75 MB | `Media policy: file "<name>" exceeds 75MB limit` |
| Max total size | 100 MB | `Media policy: total upload size exceeds 100MB limit` |
| Allowed image MIME | image/jpeg, image/png, image/webp | `Media policy: unsupported file type "<mime>". Allowed: ...` |
| Allowed video MIME | video/mp4, video/webm, video/quicktime | Same as above |

All errors return HTTP 400 with `{ error: "Media policy: <reason>" }`.

Policy constants defined in `mainContentContract.js` as `MEDIA_POLICY` for reuse.

---

## 3) ContentPolicy Persistence + Defaults

### Storage
Persisted in `rora_posts.metadata.contentPolicy`:
```json
{
  "allowLikes": true,
  "allowComments": true,
  "replyPermission": "everyone"
}
```

### Defaults (when missing)
- `allowLikes: true`
- `allowComments: true`
- `replyPermission: "everyone"`

Resolved via `resolveContentPolicy(metadata)` in the contract — always returns a complete object with defaults applied.

### Accepted in create request body
| Field | Type | Values |
|-------|------|--------|
| `allowLikes` | boolean/string | `true`/`"true"` or `false`/`"false"` |
| `allowComments` | boolean/string | Same |
| `replyPermission` | string | `"everyone"`, `"friends"`, `"mentioned_only"`, `"nobody"` |

### Returned in responses
`contentPolicy` field included in:
- `POST /content/create` response (MainContentRow)
- `GET /content/:id` response (MainContentRow)
- `GET /content/list` response (each item in items array)

---

## 4) Enforcement Matrix

| Endpoint | Route | Enforcement | Error |
|----------|-------|-------------|-------|
| Like toggle | `POST /content/:id/like` | `allowLikes=false` → 403 | `"Likes disabled"` |
| Like toggle | `POST /posts/:id/like` | Same handler (`mainContent.toggleLike`) | Same |
| Comment/reply | `POST /content/:id/interaction` | `allowComments=false` → 403 | `"Comments disabled"` |
| Comment/reply | `POST /posts/:id/interaction` | Same handler (`mainContent.createInteraction`) | Same |
| Tweet reply | `POST /content/:id/interaction` | `replyPermission=nobody` → 403 | `"Replies disabled for this tweet"` |
| Tweet reply | Same | `replyPermission=friends` + not friends → 403 | `"Only friends can reply to this tweet"` |
| Tweet reply | Same | `replyPermission=mentioned_only` + not mentioned → 403 | `"Only mentioned users can reply to this tweet"` |
| Tweet reply | Same | Author always allowed (bypass) | — |
| Get interactions | `GET /content/:id/interactions` | No enforcement (read-only) | — |
| Get likes | `GET /content/:id/likes` | No enforcement (read-only) | — |

### Legacy delegation confirmation
All four legacy `/posts/*` interaction routes delegate to `mainContentService`:
- `/posts/:postId/interactions` → `mainContent.getInteractions`
- `/posts/:postId/likes` → `mainContent.getLikeActors`
- `/posts/:postId/interaction` → `mainContent.createInteraction`
- `/posts/:postId/like` → `mainContent.toggleLike`

**Enforcement applies identically to both `/content/*` and `/posts/*` paths.**

---

## 5) Mentions

### Parsing
- Regex: `/@([a-zA-Z0-9_]{1,30})\b/g`
- Applied to:
  - Tweet `textContent` (on post create)
  - Post `caption` (on post create)
  - Comment `text` (on comment create)
- Deduplication: case-insensitive, unique usernames only

### Resolution
- `model.resolveUsernames(usernames)` queries `rora` table with case-insensitive username match
- Returns `[{ userId, username }]`
- Stored in `rora_posts.mentions` column (for post/tweet mentions)
- Comment mentions are resolved but not persisted to DB (inbox events only)

### Inbox Emission
- `emitMentioned()` added to `inboxService.js`
- Event type: `"mention"` (mapped to bucket `"mentions"` in inboxModel)
- Gated by `notifications.mentions` user setting (same toggle as likes/comments)
- Block-checked: suppressed if mentioner is blocked by mentioned user
- Self-mentions skipped (mentioner === mentionedUser)

### Returned in responses
`mentions` field included in MainContentRow as `[{ userId, username }]`.

---

## 6) Video Trim/Cover Metadata

### Storage
Persisted in `rora_posts.metadata.blocks.video` (written by composer's `blocks` field):
```json
{
  "blocks": {
    "video": {
      "trim": { "start": "00:05", "end": "01:30" },
      "coverTime": 15.5,
      "coverStored": false
    }
  }
}
```

### Normalization
`resolveVideoMeta(metadata)` extracts and normalizes:
```json
{
  "trimStartMs": null,
  "trimEndMs": null,
  "coverTimeMs": 15.5
}
```
Handles both `trimStartMs`/`trimEndMs` (future canonical) and `trim.start`/`trim.end` (current composer format).

### Returned in responses
`videoMeta` field included in MainContentRow:
- `null` for non-video content
- `{ trimStartMs, trimEndMs, coverTimeMs }` for video content

No server-side transcoding. Frontend is responsible for applying trim/cover on playback.

---

## 7) Files Changed

| File | Changes |
|------|---------|
| `roraArch/contracts/mainContentContract.js` | Added MEDIA_POLICY constants, CONTENT_POLICY_DEFAULTS, `resolveContentPolicy()`, `extractMentionUsernames()`, `resolveVideoMeta()`. Updated `toMainContentRow()` to include `contentPolicy`, `mentions`, `videoMeta`. |
| `roraArch/models/mainContentModel.js` | Added `metadata` + `mentions` to select queries. Added `resolveUsernames()`, `areFriends()`, `getContentWithMeta()`. Updated `createContent()` to accept `mentions`. |
| `roraArch/services/mainContentService.js` | Added media policy validation (`validateMediaPolicy()`). Added content policy parsing + persistence. Added mention extraction/resolution + inbox emission. Added enforcement in `toggleLike()` (allowLikes) and `createInteraction()` (allowComments + replyPermission). |
| `roraArch/services/inboxService.js` | Added `emitMentioned()` function. Added `mention` to EVENT_TO_SETTING map. |

**No migrations required.** All DB columns already existed.

---

## 8) Ready for Codex — What Frontend Can Now Enable

| Feature | composerContracts Flag | Backend Status | Frontend Action |
|---------|----------------------|----------------|-----------------|
| **Visibility** | `BACKEND_FEATURE_SUPPORT.visibility = true` | Persisted + enforced | Already enabled |
| **Reply permissions** | `replyPermissions: false` | **Now enforced** | Set to `true`, wire `replyPermission` to create request |
| **Allow likes/comments** | `allowLikesComments: false` | **Now enforced** | Set to `true`, wire `allowLikes` + `allowComments` to create request |
| **Mentions** | N/A | **Now parsed + resolved + inbox events** | Show mention chips in composer, display `mentions` in post detail |
| **Video trim metadata** | `trimSupport: false` | **Now persisted + returned** | Set to `true`, apply trim hints on playback |
| **Video cover metadata** | `coverMetadata: false` | **Now persisted + returned** | Set to `true`, use `videoMeta.coverTimeMs` for poster frame |
| **Media policy errors** | N/A | **Now enforced** | Display 400 errors from media policy in upload UI |

### New create request fields Codex should send
```
allowLikes: boolean (default true)
allowComments: boolean (default true)
replyPermission: "everyone" | "friends" | "mentioned_only" | "nobody"
```

These are optional — if omitted, defaults apply (all enabled, everyone can reply).

---

End of report.
