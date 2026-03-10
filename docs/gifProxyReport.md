# GIPHY Backend Proxy + Cache + Privacy Pass — Deliverable Report

## 1) Endpoints Added

### A) Search
```
GET /rora/main/gifs/search?q=cat&limit=24&pos=0&rating=pg&lang=en&media=gif&provider=giphy
```
Response:
```json
{
  "provider": "giphy",
  "query": { "q": "cat", "limit": 24, "pos": "0", "rating": "pg", "lang": "en", "media": "gif" },
  "nextPos": "24",
  "results": [
    {
      "id": "abc123",
      "url": "https://media.giphy.com/media/abc123/giphy.gif",
      "previewUrl": "https://media.giphy.com/media/abc123/200w_d.gif",
      "mp4Url": "https://media.giphy.com/media/abc123/giphy.mp4",
      "width": 480,
      "height": 360,
      "aspect": 1.333,
      "title": "Funny Cat",
      "pageUrl": "https://giphy.com/gifs/funny-cat-abc123"
    }
  ],
  "cached": false,
  "ttlSeconds": 300
}
```

### B) Trending
```
GET /rora/main/gifs/trending?limit=24&pos=0&rating=pg&media=gif
```
Same response shape as search; `query.q` is `null`.

### C) Get by ID
```
GET /rora/main/gifs/abc123?provider=giphy
```
Response:
```json
{
  "provider": "giphy",
  "item": { "id": "abc123", "url": "...", "previewUrl": "...", ... },
  "cached": false
}
```

All endpoints require cookie-session auth (`requireAuth` middleware).

## 2) Cache Strategy

- **Type:** In-memory `Map` with insertion-order eviction
- **Key:** Normalized request signature (`provider + endpoint + sorted params`)
- **TTL:** Default 300s (env `GIPHY_CACHE_TTL_S`), max cap 600s (10 min)
- **Max entries:** Default 2000 (env `GIPHY_CACHE_MAX_ENTRIES`)
- **Eviction:** When size exceeds max, oldest entry (first inserted) is evicted
- **Cache rules:**
  - Only successful responses are cached
  - `cached: true/false` boolean included in every response
  - `ttlSeconds` included for frontend awareness

## 3) Privacy Guarantees

What is **NOT** forwarded to GIPHY:
- User IP address (no `X-Forwarded-For`)
- User-Agent header (server uses fixed `RoraBackend/1.0`)
- Referer header
- Any user identifiers
- Session/cookie data

What is **NOT** logged:
- Search query text (only endpoint name, limit, rating, cached status, timing, and error category are logged)
- GIPHY API key (never logged)

## 4) Rate Limit Approach

- **Type:** Per-session in-memory rate limiter
- **Limit:** 30 requests per 60-second sliding window per session
- **Response:** HTTP 429 `{ message: "Rate limit exceeded", code: "rate_limited" }`
- **Cleanup:** Stale entries evicted every 5 minutes via `setInterval(...).unref()`
- **Scope:** All `/gifs/*` endpoints share the same limiter

## 5) Message Send Changes

### Main DM (`messagingService.sendMessage`)
- **New field:** `req.body.gif` (JSON string or object)
- Parsed and validated via shared `parseAndValidateGif()`
- Appended to `attachments` array in message `meta`
- Max 1 GIF per message (validation rejects invalid payloads before insert)

### Look Into (`lookIntoService.sendLookIntoMessage`)
- **Existing field:** `req.body.gif` (already accepted)
- **Hardened:** Now uses shared `parseAndValidateGif()` with strict validation:
  - `provider` must be `"giphy"` or `"tenor"`
  - `url` required
  - `providerId` required
- Previous loose parsing replaced with validated schema

### GIF Attachment Schema (both paths):
```json
{
  "type": "gif",
  "url": "https://media.giphy.com/media/abc123/giphy.gif",
  "provider": "giphy",
  "providerId": "abc123",
  "width": 480,
  "height": 360,
  "previewUrl": "https://media.giphy.com/media/abc123/200w_d.gif"
}
```

## 6) Error Codes

| HTTP | Code | Meaning | Frontend Action |
|------|------|---------|----------------|
| 400 | `missing_query` | Search `q` param missing | Show validation hint |
| 400 | `invalid_rating` | Rating not in allowed set | Use default rating |
| 400 | `invalid_gif` | GIF metadata parse/validation failed | Show error toast |
| 400 | `missing_id` | GIF ID param missing | Fix request |
| 404 | `not_found` | GIF ID not found at GIPHY | Show "GIF unavailable" |
| 429 | `rate_limited` | Per-session rate limit exceeded | Back off, show cooldown |
| 502 | `provider_unavailable` | GIPHY timeout or error | Show "GIFs temporarily unavailable" |
| 502 | `provider_rate_limited` | GIPHY upstream rate limit | Same as above |
| 503 | `provider_not_configured` | `GIPHY_API_KEY` not set | Hide GIF picker |
| 503 | `provider_disabled` | `GIPHY_PROXY_ENABLED=0` | Hide GIF picker |

## 7) Files Changed

| File | Change |
|------|--------|
| `roraArch/services/gifProxyService.js` | **NEW** — GIPHY proxy, cache, rate limiter, GIF validation |
| `roraArch/mainController.js` | Added import + 3 route mounts (`/gifs/search`, `/gifs/trending`, `/gifs/:id`) |
| `roraArch/services/messagingService.js` | Added `gif` field support in `sendMessage`, import of `parseAndValidateGif` |
| `roraArch/services/lookIntoService.js` | Hardened GIF parsing to use shared `parseAndValidateGif`, import added |

## 8) Env Vars

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `GIPHY_API_KEY` | **Yes** | _(none)_ | GIPHY API key (server-only, never logged) |
| `GIPHY_DEFAULT_RATING` | No | `"pg"` | Default content rating |
| `GIPHY_DEFAULT_LANG` | No | `"en"` | Default search language |
| `GIPHY_HTTP_TIMEOUT_MS` | No | `5000` | GIPHY request timeout in ms |
| `GIPHY_CACHE_TTL_S` | No | `300` | Cache TTL in seconds (max 600) |
| `GIPHY_CACHE_MAX_ENTRIES` | No | `2000` | Max cache entries before eviction |
| `GIPHY_PROXY_ENABLED` | No | `"1"` | Set to `"0"` to disable proxy (emergency kill switch) |
