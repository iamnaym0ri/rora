# Live probe receipts (redacted)

All probes ran from the WSL workstation between 2026-09-11T00:45Z and 06:20Z against production. Verse slugs, post ids and the exact media references are withheld (kept in `private/`, git-ignored). No content was created; the only state changes were session rows for the established E2E account (user 28), which were logged out at the end of each run.

## Public entry points

| Target | Result |
|---|---|
| `GET https://api.rorasocial.com/health` | 200, `status:ok`, supabase/sessionStore/redis healthy, `deployedSha 9bf90273…`; helmet CSP, HSTS preload, CORP same-origin, `x-frame-options SAMEORIGIN`, `referrer-policy no-referrer`; `server: cloudflare` |
| `GET https://api.rorasocial.com/` | 200 "Backend is running clean"; sets `XSRF-TOKEN` (Secure, SameSite=None, not HttpOnly by design); `x-rora-service-state: available` |
| `GET https://rorasocial.com/` | 200 Vercel, `strict-transport-security max-age=63072000` |
| `landing.` / `join.rorasocial.com` | 200 Vercel |
| `/.well-known/apple-app-site-association`, `/manifest.webmanifest`, `/sw.js`, `/robots.txt` on rorasocial.com | all 200 **text/html** (SPA fallback) → none exist |
| `GET /rora/realtime/v1/health` (anon) | 401 |
| `GET /rora/main/csrf` (anon) | 200 token |
| `GET /verses/resolve/does-not-exist` | 404 |
| Worker `/health` | 200 `{ok, worker_id, has_db:true, model_loaded:false}` |
| Worker `/debug/imports`, `/debug/sys` | 200 **unauthenticated** (module versions, cwd, file list, sys.path) |
| Worker `POST /embed/text` no header / bad bearer | 401 / 403 |
| Data host public IPv4 ports 22, 80, 443, 53, 5432, 6543, 8000 | all closed/filtered |
| `https://rora-production-94a0.up.railway.app/health` (direct origin, bypasses Cloudflare) | 200 |

## Authenticated authorization probes (established E2E account, non-member of two invite-only Verses)

Receipt: `session-probe.json`.

| Probe | Result |
|---|---|
| anon `/rora/main/me`, `/settings`, `/verses/mine`, `POST /moderation/report` | 401 |
| `POST /rora/main/login` | 200, no 2FA on this account |
| `/rora/main/legal/consent-status` | acceptedAll=true, evidence `presented_document_event` |
| `/rora/realtime/v1/health` (session) | 200 **enabled:true**, protocolVersion 1, counters connectionsOpened 63 / subscriptionsGranted 130 |
| `POST /rora/realtime/v1/subscriptions` with unknown connection | 409 `unknown_connection` |
| `GET /verses/resolve/<invite-only slug>` | 200 `{verseId}` (id only) |
| `GET /verses/feed?verseId=…` as non-member | 404 "No subaccount found for verseType" |
| `GET /verses/:id/showcase/runtime` / `reader/works` | 404 SHOWCASE_NOT_FOUND / READER_NOT_FOUND |
| `GET /verses/:id/resources` as non-member | 200, 122-byte body (empty list) |
| `GET /verses/:id/invites` as non-owner | 403 |
| `GET /verses/:id/admin/overview`, `PATCH /verses/:id/admin/config` (dryRun) as non-owner | 403 NOT_VERSE_OWNER |
| `GET /verses/:id/moderation/reports` as non-member | 403 "Not a member of this verse" |
| `GET /rora/main/account/sessions` | 200, **66 sessions** listed for the E2E account |
| `POST /rora/main/logout` → `/me` | 200 → 401 |

## Anonymous Verse preview (the confirmed exposure)

`GET https://api.rorasocial.com/verses/preview/<slug of an active invite_only self-Verse>` (no cookies) → **200, 13,698 bytes**. Payload keys: `verse{verse_id,slug,name,template_key,visibility,status,is_predefined}`, `showcase{title,tagline,description,heroImageUrl,backgroundImageUrl,…,stats}`, `author{userId,username,displayName,avatarUrl,description}`, `stats`, `product`, `viewer`, `lifecycle`. Cause: `verseArch/verseService.js:17592` tests `visibility === "private"`; live values are `public|unlisted|invite_only` (43 active invite-only Verses).

## Public media delivery (public post media resolved via `/api/share/resolve/post/:id`)

| Check | Result |
|---|---|
| HEAD #1 / #2 | 200 `image/jpeg`, `cache-control: public, max-age=0, s-maxage=300, must-revalidate`, `cross-origin-resource-policy: cross-origin`, `x-content-type-options: nosniff`, `vary: Origin, Range`, `cf-cache-status: MISS` → **HIT** |
| `Range: 0-99` | 206, 100 bytes |
| `?v=1` | 200, `s-maxage=3600`, MISS (separate cache key) |
| `?dl=1` | 200, `content-disposition: attachment; filename="<original>.jpg"` |
| `If-None-Match` | 304 |
| MAC-tampered reference / payload-tampered reference | **404 / 404** |
| Reference without extension suffix | 200 (suffix is cosmetic) |
| Direct Railway origin, same path | 200 with the same headers (Cloudflare bypassable) |
| `/media/owned/<random uuid>` | 404 |
| `/uploads/main-messages/x.png` | 404 |
| Share API payloads | media URLs only under `api.rorasocial.com/media/v1/o/`; no `*.supabase.co` / `storage/v1` strings |

## Browser-observed defect (authenticated, phone profile)

On `/main/overview` the page requests `https://api.rorasocial.com/assets/{tech,car,anime2,grunge2}-<hash>.gif` (bundled Vite assets addressed at the API origin). The API answers with helmet's default `Cross-Origin-Resource-Policy: same-origin`, so Chromium blocks them (`net::ERR_BLOCKED_BY_RESPONSE.NotSameOrigin` ×4). Feed, Verses hub and Profile load media with `cross-origin` CORP from `/media/v1/o/` and are not affected.
