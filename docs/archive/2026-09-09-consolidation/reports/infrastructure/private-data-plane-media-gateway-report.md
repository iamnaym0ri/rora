# Rora Private Data Plane — Media Gateway + Media Reference Boundary

**Date:** 2026-08-30
**Phase:** Private Data Plane, nuanced slice 1 of N
**Executor:** Claude Opus
**Status:** **GREEN — contract frozen**
**Production changes:** none. No Railway env, no frontend env, no DNS, no Tailscale, no credential rotation, no cutover.

---

## Executive Summary

Rora-owned media now reaches browsers through a Rora URL. The Storage origin, the
Supabase project identity, the bucket names, the private object keys and the
signed Storage URL have all left the browser contract.

Two shapes, deliberately different, because they answer different questions:

| | Public | Private |
|---|---|---|
| Route | `GET/HEAD /media/v1/o/<reference>` | `GET/HEAD <domain route>/content` |
| Question | *which object* | *may THIS viewer read THIS entity* |
| Identity | signed, stateless object reference | Verse + resource / message + attachment |
| Authority | none needed — the bytes are world-readable today | the existing domain authority, re-run per byte request |
| Mounted | before the session stack | inside the router that owns the authority |

The most consequential decision in this slice is what is **absent**. There is no
private media token. A signed Storage URL is a bearer credential that outlives
the check that produced it, and replacing it with a Rora-issued bearer URL would
have moved the leak rather than closed it. Instead the private byte routes live
inside Resource Core and Channel Hub, carry no capability, and re-run
`loadContext` + `canViewResource`, or chat authority + the moderation filter, on
**every single byte request**. A revoked membership, a moderation action or a
sign-out now takes effect immediately instead of after a 120-second TTL. This is
strictly narrower than what it replaces, and it is proven: §3.1 of the private
live proof replays an authorised viewer's own URL as an outsider and gets 404.

Measured over the live self-hosted database, the browser-facing media corpus is
**5,948 URL occurrences across 3,489 rows**: **548 Rora-owned Storage URLs**
(all projectable), **5,398 external-provider URLs** (deliberately untouched),
2 external links, and — the number this phase existed to find —
**0 unresolved Rora-owned URLs**. Every historical Rora Storage URL in the
database collapses to exactly one path shape, so no schema change was needed and
none was made.

Verification: **57/57** contract checks, **36/36** public live checks against
real self-hosted Storage, **23/23** private live checks against the real
database with the real routers, real `requireAuth`, real chat authority and real
moderation filter. Streaming was proven on a 40 MiB object: first byte at
105.8 ms of a 277.6 ms transfer, and eight concurrent reads grew RSS by 134 MiB
where buffering would have needed ~320 MiB. The temporary fixture was removed
and Storage is back to exactly 460 objects.

Three things only the live run could have found, all now fixed:

1. Self-hosted Storage answers **"no such object" with HTTP 400 and a JSON body
   naming the bucket and key**. Passed through, that would have mislabelled a
   missing object as a client error *and* disclosed the infrastructure the
   gateway exists to hide.
2. helmet's default `Cross-Origin-Resource-Policy: same-origin` **blocks every
   `<img>`** on `rorasocial.com` pointing at `api.rorasocial.com`. Without an
   explicit override the entire gateway would have been invisible in a browser
   while passing every server-side test.
3. **Every object in `channel-hub-attachments` reports
   `application/octet-stream`** — the S3 import lost the content types. The
   frontend preview path refuses any blob that is not `image/*`, so Channel Hub
   image previews are broken today. The gateway serves the row's `mime_type`
   instead, which fixes them.

---

## Program Context Consumed

- `docs/parking2.md` — this brief, in full.
- `docs/reports/infrastructure/private-data-plane-recon.md` — Codex's repository
  recon. Its strongest finding governed the scope: the frontend already performs
  **0** direct database reads, mutations, RPC calls, Supabase Auth calls, and
  Storage SDK operations, and all 21 upload flows already terminate at Rora
  backend multipart routes. Only Storage byte delivery and Supabase Realtime
  remain, and this slice addresses the first.
- `~/projects/rora-infra/migrations/storage/STORAGE-URL-FINALIZATION-REPORT.md`
  — the URL census that made the legacy resolver provable rather than
  speculative (§2, §4, §5, §7).
- `~/projects/rora-infra/migrations/storage/SELFHOST-STORAGE-URL-REWRITE.sql` —
  the shape guard whose refusal semantics this gateway's resolver mirrors.

The prior migration stages were treated as immutable. No restore was re-run, no
Storage import repeated, no `storage.objects` row rewritten.

---

## Private Data Plane Architecture

```text
                         PUBLIC INTERNET
                               │
        rorasocial.com ────────┤
                               │  HTTPS
                               ▼
                    api.rorasocial.com  (Rora backend)
                               │
                    ┌──────────┴──────────┐
                    │                     │
        /media/v1/o/<ref>        /verses/:id/.../content
        signed object ref        domain identity + session
        no session, no auth      full domain authority, per request
                    │                     │
                    └──────────┬──────────┘
                               │
                    streamStorageObject()      ← the ONE place Rora
                    GET/HEAD/Range/304/416       reaches Storage for a
                    stream, never buffer         browser
                               │
═══════════════════ PRIVATE TRUST BOUNDARY ═══════════════════
                               │
                     SUPABASE_URL  (today: self-hosted;
                               │    later: data.rorasocial.com over Tailscale)
                               ▼
                    /storage/v1/object/<bucket>/<key>
                    service-role authenticated
```

The upstream origin is a single environment value. Repointing it to
`data.rorasocial.com` changes no browser contract, no persisted row and no test.

**The transport is not the authorization layer.** `storageObjectStream.js`
receives a bucket and an object key that a caller has already decided this
request is entitled to. It contains no reference to a user, a Verse, a
membership, a session or moderation, and the contract test asserts that it never
will (§11.1).

---

## Coordination With Codex

`git status` and `git diff` were consulted before every edit. Codex's parallel
security-closure work — `.github/workflows/secret-scan.yml`,
`.secret-scanner-allowlist.json`, `backend-logic/_regression_tests.cjs`,
`backend-logic/_phase4_regression_tests.cjs` — was not touched, read for
context only. No unrelated worktree change was reverted, no file was
mass-formatted, no commit was rewritten. No collision occurred.

Nineteen tracked files were modified and four paths added; the complete list is
in **API Changes** below.

---

## Targeted Media Recon

Focused, media-only. The brief's questions, answered with evidence.

### Which backend code emits Rora-owned Storage URLs?

**Two producers, and nothing else.**

| Producer | Callers | Persists? |
|---|---|---|
| `shared/mediaUpload.js:23` `uploadToBucket()` → `getPublicUrl` | 15 runtime call sites | yes, at the caller |
| `shared/storageUrl.js:20` `resolvePublicStorageUrl()` string-builds `${SUPABASE_URL}/storage/v1/object/public/rora-media/<key>` | verse metadata registry, `mainController`, `verseService.toSeedAssetFeedItem`, `seedAssetPromotionService` | one caller persists |
| `shared/resourceStorage.js:146` `getPublicUrl` (public resources only) | `uploadResourceObject` | yes |
| `roraArch/services/messagingService.js:246` `getPublicUrl` (forward-clone) | message forwarding | yes |

**Signed URLs: 2 runtime sites, both minting on read, never persisted.**
`shared/resourceStorage.js:177` (`rora-resource-private`, 120 s, clamped
[30,600]) and `verseArch/channelHub/attachments/privateAttachmentStorage.js:85`
(`channel-hub-attachments`, 120 s, clamped [30,300]).

**Byte-streaming routes before this slice: 0.** The closest thing was
`verseResourceController.js:108`, a 302 redirect to a signed URL behind
`Cache-Control: private, no-store`.

### Which know bucket/key, and which only know a URL?

Nine write surfaces persist durable identity; fourteen persist a URL and nothing
else. The gold standard is `verse_resources` (bucket + key + access mode + mime
+ size + filename co-located) and `channel_hub_message_attachments` (bucket +
key, and **no URL at all**). The worst is
`roraArch/services/identityService.js:587,592,597`, where `uploadToBucket`
*returns* `objectKey` and the caller discards it — and that one URL is then
copied by value into `notifications.pfp`, `inbox_events.actor_pfp`,
`saved_content.author_pfp` and `friend_activity_events.payload`, none of which
keeps a key either.

That fan-out is why the projection for profile media was placed at
`resolveProfilePicture` rather than at fifteen call sites.

### Can historical URLs be safely mapped back to bucket/key?

**Yes, provably, for the entire corpus.** The self-hosted rewrite scanned every
`text`/`varchar`/`json`/`jsonb` column in `public` and found 567 occurrences /
140 distinct URLs collapsing to **exactly one shape**:
`<origin>/storage/v1/object/public/rora-media/<key>` — unsigned, public bucket,
0 percent-encoded keys, 0 query strings, and 140/140 keys matching a live
`storage.objects` row. Zero signed URLs, zero private-bucket URLs and zero
second hosts exist in the data.

Re-measured today with the classifier (`scripts/mediaProjectionCensus.mjs`):
**0 unresolved** across all 19 browser-facing columns.

### Which frontend consumers need what?

From the frontend survey: **252 `<img>`**, **34 `background-image`**, **37
`<video>`/`<audio>`** (25 of them `preload="metadata"`, which issues a Range
request on first paint), **20 `window.open`** sites, and 2 blob-mediated
downloads. There are **zero** hardcoded Storage hostnames in frontend source and
**zero** frontend CSP directives — every Storage URL enters the client purely as
API payload data. Twenty-six URL-helper copies exist, but every one of them
short-circuits on `^https?://`, so they are pass-throughs for exactly the URLs
that needed changing.

**That is the finding that shaped the strategy: the migration is a backend
payload change, not a renderer migration.**

Four frontend places are genuinely load-bearing and are named in the handoff:
the `preserveMediaMeta` round-trip, the two extension-sniffing video detectors,
`attachmentSave.js`'s cross-origin download, and the Channel Hub capability
transport's absolute-URL and `credentials: "omit"` assumptions.

---

## Current Public Media Flow

**Before**

```text
row / projection ──► absolute Storage URL ──► browser ──► Supabase Storage
```

**After**

```text
row / projection ──► projectMediaUrl() ──► https://api.rorasocial.com/media/v1/o/<ref>
                                                   │
                                          browser ─┘──► Rora backend ──► Storage
```

The database is unchanged. Projection is a presentation transform applied on the
way out; the persisted `http://localhost:8000/...` values remain
migration-state references exactly as §36 of the brief directs.

---

## Current Private Media Flow

**Before** — both families:

```text
browser ──► Rora access route ──► [authority] ──► signed Storage URL
                                                        │
                                              browser ──┘──► Storage
```

**After**:

```text
browser ──► Rora access route ──► [authority] ──► Rora byte-route URL
                                                        │
browser ──► Rora byte route ──► [THE SAME AUTHORITY, AGAIN] ──► stream
```

The receipt still exists and its envelope is byte-identical, because the browser
transport validates it field by field. What changed is that the URL it names is
no longer a credential.

---

## Architecture Decision

Four decisions, with the alternatives that were rejected.

**1. Public media is a signed, stateless object reference — not a media table.**
The brief says not to invent a universal media table unless the evidence
compels it, and the evidence refused to: 140/140 historical URLs resolve
deterministically. A stateless reference also means the gateway does no database
work at all on the hot path, which is why it can sit ahead of the session stack.

The signature is not confidentiality — a public object key is already visible in
today's URL. It is integrity: **the only object references the gateway will
serve are references Rora itself minted**, which is what stops `/media` from
becoming a "fetch bucket X key Y" instruction. Rejected: an unsigned
`/media/:bucket/:key`, which would have been a bucket-enumeration primitive
guarded only by an allowlist.

**2. Private media is a domain route with no token.** Rejected: a short-lived
Rora-signed grant. It would have been easier — it would have kept
`credentials: "omit"` working untouched — and it would have reproduced exactly
the property that makes a signed Storage URL a problem. §38 of the brief warns
against creating a bearer URL broader or longer-lived than the one it replaces;
the strongest available answer is to create none.

**3. The bucket alias, not the bucket name.** The browser sees `m`, never
`rora-media`. Renaming a bucket, or moving Storage, changes no browser contract.

**4. Projection has an inverse, and the inverse is wired in.** Four product
surfaces re-post the media array they were rendered with when they change a pin,
a cover or a visibility. Without `canonicalizeMediaUrl` the projection would
slowly rewrite the database into gateway URLs, and a later change to the
reference format would strand every row it had touched. The inverse is applied
at `verseService.buildMediaFromMetaAndFiles`, and the contract test proves the
round trip is exact (§6.4).

---

## Media Identity Model

```text
       durable identity (bucket + object key)     ← always preferred
                        │
                        │   …or, where none was ever persisted:
                        │
       trusted Storage URL ──► strict parser ──► bucket + object key
                        │
                        ▼
                mintObjectReference()
                        │
                        ▼
       /media/v1/o/<payload_b64url>.<tag_b64url>[.<ext>]
```

- `payload` = `1|<alias>|<objectKey>`, parsed by index so a key containing the
  separator cannot shift the fields.
- `tag` = first 16 bytes of `HMAC-SHA256(key, payload)`, base64url, compared with
  `timingSafeEqual` against every accepted key without short-circuiting.
- Signing key = `HMAC-SHA256(RORA_MEDIA_REFERENCE_SECRET ?? SESSION_SECRET,
  "rora.media.reference.v1")`. Deriving from `SESSION_SECRET` means the gateway
  works on every existing deployment with no new environment variable, and the
  derivation is one-way, so a media reference can never be replayed as a session
  value or vice versa. `RORA_MEDIA_REFERENCE_SECRET_PREVIOUS` accepts old keys
  for verification only, so a rotation does not blank in-flight pages.
- The `.ext` suffix is **cosmetic and never read back**. It exists because two
  live consumers decide "is this a video?" by pattern-matching the URL
  (`rora-admin-portal/src/screens/ContentDetailScreen.jsx:40` and
  `savedContentPresentation.js:103`), and an extensionless URL would silently
  reclassify every video as an image. It is derived from the *signed* key, so it
  is not attacker-controlled.

`projectMediaItem` understands the three shapes Rora persists — `storagePath`,
`storageBucket`/`storageObjectKey`, and a bare URL — and prefers the key every
time one exists. That matters beyond tidiness: the key route still works when
the stored URL names an origin this deployment no longer trusts.

---

## Public Media Contract — FROZEN

```
GET  /media/v1/o/<reference>[?v=<version>][&dl=1]
HEAD /media/v1/o/<reference>
```

| | |
|---|---|
| Reference | `<payload_b64url>.<tag_b64url>[.<ext>]`, one path segment, base64url only |
| Auth | none. The bytes are world-readable on the Storage origin today, and requiring a session would add no confidentiality while costing a session-store round trip per image |
| Mount | `server.js`, immediately after the observer router and **before** `cookieParser`/session/CSRF |
| `?v=` | opaque cache version. Present ⇒ immutable; absent ⇒ short TTL + revalidate |
| `?dl=1` | attachment disposition; the filename comes from the signed key, never the query |
| Other params | inert. Proven: `?url=…&bucket=…&host=…` changes nothing (live §6.9) |
| Redirects | never. The gateway streams; it does not hand the browser a Storage URL (live §6.10) |
| Statuses | 200, 206, 304, 404, 416, 502, 504, 503 |
| Always set | `Accept-Ranges: bytes`, `Cache-Control`, `Cross-Origin-Resource-Policy: cross-origin`, `X-Content-Type-Options: nosniff`, `Vary: Origin, Range` |

`mediaUrlForObject({ bucket, objectKey, query })` is the only supported way to
mint one.

---

## Private Resource Contract — FROZEN

```
GET  /verses/:id/resources/:resourceId/content[?dl=1]
HEAD /verses/:id/resources/:resourceId/content
```

Authority: `getResourceContentTarget()` — a thin re-run of `getResourceAccess`'s
checks in the same security-critical order: `loadContext` (cross-verse fence) →
`canViewResource` → storage-backed test → object coordinates. A viewer who may
not see the row gets `RESOURCE_NOT_FOUND`/404, identical to a resource that does
not exist (live §2.2 asserts the two responses are indistinguishable).

`GET /verses/:id/resources/:resourceId/access` keeps its envelope and now
returns:

- **public** → a Rora media URL (from bucket+key where present, else the
  projected stored URL);
- **private** → the `/content` route, with `expiresInSeconds` /`expiresAt`
  retained at the same 120 s bound. Those fields now mean *revalidate by then*,
  not *this grant dies then*.

Public resources are served through `/content` too. They do not need it — their
bytes are world-readable — but a resource later made private must not leave a
working public URL behind in a rendered page, and routing both modes through one
authority is what guarantees that.

**A leak was closed on the way.** `shapeResource` was disclosing
`storage.bucket` and `storage.objectKey` for **private** resources. Both are now
`null` for private rows, while the row itself keeps them because deletion and
cleanup need them (proven both ways in the strengthened contract).

---

## Channel Attachment Contract — FROZEN

```
GET  /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content[?dl=1]
HEAD /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content
```

Authority: `resolveAccessTarget()`, extracted from the previous `access()` with
its order unchanged — target lookup inside this verse → `resolveAuthority`
(read, `requireChannel: true`, exact room and channel) → moderation filter with
the same `full | full_audit | own_content` visibility set. `access()` now
delegates to it, so the receipt and the bytes cannot drift apart and cannot
grow separate ideas of who is allowed.

The receipt keeps `{ version: 1, access: { url, expiresAt, expiresInSeconds } }`
exactly, because `attachmentAccessTransport.js:39-51` validates it field by
field and rejects anything else as `receipt_invalid`.

**Content type comes from the row, not from Storage.** The S3 import rewrote
every object in this bucket as `application/octet-stream`; the live proof
records both values side by side. `attachmentModel.getAttachmentPresentation()`
reads `mime_type`, `display_name`, `media_class`, `size_bytes` from
`channel_hub_message_attachments` — a plain row read with no authority join of
its own, called **only after** the full chain has passed, because adding a
second authority join there would create a quieter place where "who may see
this" is decided.

Rate limit: the receipt route keeps its 60/min; the byte route gets 240/min,
because one open is one receipt but several byte requests once a client starts
ranging, and a receipt-tuned limit would throttle scrubbing rather than abuse.

---

## Legacy URL Resolver Rules

`resolveTrustedStorageUrl(value)` is a **parser**. The contract test asserts
`mediaReference.js` contains no `fetch(`, `http.get`, `https.get`, `axios(` or
`undici` (§3.9).

Accepts **only** when all hold:

1. parses as an absolute `http:`/`https:` URL;
2. no embedded credentials;
3. `url.origin` ∈ `{ SUPABASE_URL } ∪ RORA_TRUSTED_STORAGE_ORIGINS`;
4. path starts with `/storage/v1/object/public/` — and is **not**
   `/object/sign/`, `/object/authenticated/`, `/object/upload/` or
   `/render/`, each refused explicitly rather than by omission;
5. the bucket segment resolves to a registered **public-serving** bucket;
6. every remaining segment decodes exactly once, is non-empty, and yields no
   `/`, `\`, `.`, `..` or control character — malformed encoding is refused, not
   repaired;
7. the assembled key passes `isSafeObjectKey` (≤1024 bytes, no leading `/`, no
   `\`, no `//`, no `.`/`..` segment, no control characters).

Anything else returns `null`, and `null` always means *do not transform* —
never *try harder*.

`RORA_TRUSTED_STORAGE_ORIGINS` exists for the migration windows where two
origins are true at once (the managed origin historical rows still name, and the
self-hosted origin they were rewritten to), so the resolver does not go blind
the moment the backend is repointed.

**Unresolved Rora-owned URL cases: 0**, measured across all 19 browser-facing
columns. No schema-backed identity is required for the existing corpus.

---

## Provider Exception Policy

Three categories; only the first is ever transformed.

| Class | Live count (browser-facing) | Disposition |
|---|---:|---|
| `rora_storage` | 548 | projected |
| `external_provider` (Pexels, Giphy, pinimg, Unsplash) | 5,398 | **untouched** |
| `external_link` | 2 | **untouched** |
| `rora_backend_local` (`/uploads/…` on a Rora origin) | 0 in this env | recognised, **untouched** |

Pexels bytes are not mirrored, not stored, not proxied. The provider host list
is used for **classification and reporting only** — correctness does not depend
on it, because anything that fails to prove it is Rora Storage is left alone by
default. `projectMediaUrl` on a Pexels URL returns the identical string, query
string included (contract §4.3).

**One honest limitation.** `dm_messages.media_url` holds one URL on
`rora-production-94a0.up.railway.app/uploads/…` — the backend's own local-disk
fallback. It classifies as `external_link` here because the classifier only
recognises *this deployment's* configured origins. It is left untouched either
way, which is the correct outcome; but a production census will report it as a
link rather than as `rora_backend_local` unless that host is added to the
backend-origin list. It is Rora-owned, already on a Rora origin, and leaks
nothing.

---

## Shared Projection Architecture

`backend-logic/mediaArch/mediaProjection.js`:

| Export | Use |
|---|---|
| `classifyMediaValue(v)` | pure classification; the census tool's engine |
| `projectMediaUrl(v, {query})` | one URL string |
| `projectStorageObject({bucket, objectKey, query})` | from durable identity — always preferred |
| `projectMediaItem(item, {urlKey, query})` | one media object in any of Rora's three persisted shapes |
| `projectMediaDeep(value)` | whole nested payloads (activity, snapshots, message meta) |
| `canonicalizeMediaUrl(v)` / `canonicalizeMediaDeep(v)` | the inverse, at write boundaries |

Properties that matter:

- **Fails soft.** With no configured origin or no signing material, every
  projection is the identity function and media renders exactly as it does
  today. A missing environment variable must never be able to blank every image
  in the product; the boot log says so once, loudly (contract §5.7).
- **Idempotent.** An already-projected URL classifies as
  `rora_media_reference` and is not projected twice (§4.4).
- **Never mutates.** Returns the input by identity when nothing changed, so rows
  shared with other callers are safe.
- **Bounded.** Depth 12, 20,000 nodes, cycle-safe — a pathological payload costs
  a fixed amount of work (§5.6).

---

## Streaming Architecture

One function, `streamStorageObject()`, is the only place in Rora that reaches
Storage for a browser.

```js
fetch(upstreamUrl, { method, headers, redirect: "error", signal })
  → map status
  → copy an ALLOWLIST of headers
  → pipelineAsync(Readable.fromWeb(upstream.body), res)
```

- The **authenticated** object endpoint is used for every bucket, public ones
  included, so the gateway's behaviour does not depend on a bucket's public
  flag. Making `rora-media` private later — which is where the private data
  plane is heading — changes nothing here.
- Forwarded upstream: `range`, `if-range`, `if-none-match`,
  `if-modified-since`. An allowlist, so the caller's `Authorization`, `Cookie`
  and `Origin` never reach the Storage plane.
- Returned to the browser: `content-type`, `content-length`, `content-range`,
  `accept-ranges`, `etag`, `last-modified`. Also an allowlist — Storage's server
  banner, upstream timing and its own `cache-control: no-cache` are all dropped.
- `redirect: "error"`. An upstream response is never allowed to choose where
  this backend sends an authenticated request.
- `pipeline` propagates backpressure and destroys both ends on failure, which is
  what actually releases the upstream socket when a browser walks away. Two
  independent aborts are wired before the request is issued (`req` `aborted` and
  `res` `close`), so a client that disconnects during connect is still honoured.
- The upstream deadline is a **headers** deadline (default 10 s, env-bounded
  [1 s, 60 s]), cleared once headers arrive. A whole-response timeout would
  truncate a legitimately large object. The contract test asserts no timer is
  armed around the body (§10.2).

**Proof, not assertion.** Structural: the contract test forbids `arrayBuffer()`,
`.blob()`, `Buffer.concat` and `upstream.text()` in the streamer (§10.1).
Behavioural: on a 40 MiB object, first byte at **105.8 ms** of a **277.6 ms**
transfer — a buffering handler must finish the upstream read before writing
anything, so first-byte and last-byte would coincide. Empirical: eight
concurrent 40 MiB reads grew peak RSS by **134.0 MiB**, where eight buffered
bodies alone would need ~320 MiB.

---

## GET / HEAD / Range Semantics

Storage is a capable origin and most of this is faithful pass-through — but
**three behaviours had to be implemented in the gateway**, because self-hosted
Storage 1.60.4 does not provide them and passing its answers through would have
been a regression:

| Behaviour | Storage 1.60.4 | Gateway |
|---|---|---|
| Ranged **HEAD** | `200` + **full** length | parses the range against the real size, answers `206` + `Content-Range` + adjusted length, no body — otherwise GET and HEAD disagree about the same request |
| **416** | `416` with **no** `Content-Range` | recovers the size with one HEAD on the error path only, and emits `bytes */<size>` so the client learns what range was valid |
| **If-Modified-Since** | ignored (`200`) | compared against upstream `Last-Modified` after headers arrive; body cancelled, `304` returned. Only when the caller did **not** also send `If-None-Match` — if it did, Storage had the stronger validator and answered deliberately |

Verified live: 200, 206 (bounded / open-ended / suffix), 416 with
`Content-Range`, 304 on both validators, `If-Range` + Range → 206, HEAD parity,
and ranged bytes byte-identical to the same slice taken from Storage.

Multipart ranges are not synthesised; a multi-range request falls through to
ordinary behaviour rather than being answered wrongly. No live consumer uses
them.

---

## Caching

| Case | Policy | Why |
|---|---|---|
| Public, `?v=` present | `public, max-age=31536000, immutable` | the caller has asserted this exact URL identifies exact bytes; verse visuals reuse a stable key and bump `v` |
| Public, no `?v=` | `public, max-age=300, stale-while-revalidate=86400` | the key may be a stable alias. Bounded staleness with cheap ETag revalidation — still vastly better than the origin's `no-cache` |
| Private | `private, no-store, max-age=0, must-revalidate` + `Vary: Cookie, Origin, Range` | no shared cache may serve one viewer's bytes to another |

Public responses carry `Vary: Origin, Range`. `ETag` and `Last-Modified` come
from Storage, so revalidation is real rather than decorative.

**CDN readiness.** The public route is a pure function of the reference plus
`v`/`dl`, anonymous, `GET`/`HEAD`-only, correctly `Vary`-ed and never
redirecting. It can sit behind a CDN on `api.rorasocial.com` without exposing
Storage. Private responses are `no-store` and must be excluded. No CDN was
configured.

---

## Content-Disposition

Renderable media gets **no** `Content-Disposition`, which preserves today's
inline behaviour. `?dl=1` opts into `attachment`.

The filename is built by `contentDispositionHeader()`:

- basename only — a caller may hand over a whole object key, and the directory
  part is infrastructure detail with no business in a header;
- control characters (CR/LF included), quotes and backslashes stripped, never
  escaped-and-kept;
- capped at 200 characters, with `download` as the fallback for empty, `.` or
  `..`;
- both forms emitted: a quoted ASCII fallback and RFC 5987 `filename*=UTF-8''`,
  so a Unicode name survives without a non-ASCII byte in the plain parameter.

Tested with `a"\r\nSet-Cookie: session=stolen\r\n\r\n<script>.jpg`: no CR or LF
survives, exactly one quoted parameter, no backslash escape (contract §7.1).
Live, the private routes are asserted never to put an object key in the header
(§2.7).

---

## Failure Semantics

| Condition | Answer |
|---|---|
| Malformed / unsigned / tampered / wrong-version reference | 404 |
| Unknown bucket alias | 404 |
| Correctly signed reference naming a **private** bucket | 404 |
| Object metadata exists, bytes missing (Storage 400/404) | 404 |
| Private authorization failure | the domain's own 404, identical to "not found" |
| Invalid Range | 416 + `Content-Range: bytes */<size>` |
| Upstream 401/403 (a Rora-side credential problem) | 502 — never a 401/403 to the browser, which would read as "you are not allowed" |
| Upstream 5xx / connection reset | 502 |
| Upstream header timeout | 504 |
| No `SUPABASE_URL` or no service key | 503 |
| Client abort mid-stream | upstream aborted, socket released, no response |

No retries, no hanging responses, no fallback URL fetch anywhere. **Upstream
error bodies are cancelled, never forwarded and never logged** — they name the
bucket and the key. Every refusal body is `{ ok: false, error: <code> }` with
`Cache-Control: no-store`, so the gateway is not an existence oracle.

---

## Security Threat Model

| Threat | Mitigation | Where proven |
|---|---|---|
| **SSRF** | the route accepts a reference, never a URL/host/bucket/path. The resolver never fetches. `redirect: "error"` | contract §3.9, §11.2; live §6 |
| **Arbitrary bucket access** | signed payload + public-serving allowlist; a correctly signed private-alias reference is still refused | contract §1.7; live §6 |
| **Private bucket downgrade** | `mintObjectReference` refuses private buckets; `parseObjectReference` refuses them again | contract §1.3, §11.3 |
| **Path traversal / encoded traversal** | the key never passes through URL path parsing; the resolver refuses rather than normalises | contract §2.1, §3.6; live §6 |
| **Malformed encoding** | single decode, refuse on anything unexpected | contract §3.7 |
| **Signed-URL laundering** | `/object/sign/`, `/object/authenticated/`, `/object/upload/`, `/render/` refused explicitly | contract §3.4 |
| **Host confusion** | exact `url.origin` match against a declared set; `storage.example.invalid.evil.com` and `evil.com/storage.example.invalid` both refused | contract §3.3 |
| **Redirect abuse** | `redirect: "error"` upstream; the gateway itself never redirects | contract §3.9; live §6.10 |
| **Open proxy** | no input names anything fetchable; extra query params are inert | live §6.9 |
| **Header injection** | filename sanitised to a safe basename, CR/LF/quote/backslash removed | contract §7.1–7.3; live §1.9, §2.7 |
| **Cache poisoning** | the gateway emits its own `Cache-Control`; upstream's is dropped; `Vary` set explicitly | contract §8; live §1.5 |
| **Cross-user private cache reuse** | `private, no-store` + `Vary: Cookie` + CORP `same-site` | live §1.5, §2.4 |
| **Service-role / signed-URL leakage** | header and body allowlists; every live check asserts the credential prefix, the Storage host, the bucket names and `storage/v1` are absent | live §1.3, §1.6, §2 throughout |
| **Capability replay** | there is no capability. An authorised viewer's own URL, replayed by an outsider, returns 404 | live private §3.1 |
| **Reference forgery** | HMAC-SHA256/128, `timingSafeEqual`, no short-circuit across accepted keys | contract §1.5–1.7 |

`helmet`'s `Cross-Origin-Resource-Policy: same-origin` default is overridden
per-response — `cross-origin` for public bytes (matching what Storage does
today), `same-site` for private ones, configurable via
`RORA_MEDIA_PRIVATE_CORP`. Verified against the real middleware stack, and again
against the real booted server.

---

## Resource Core Integration

`verseResourceService.getResourceAccess` — unchanged authority, unchanged order,
new answer. `getResourceContentTarget` added as a deliberate re-run of the same
checks. `shapeResource` now projects `storage.publicUrl` and withholds
`bucket`/`objectKey` on private rows.

`resolveDelegatedImageAccess` (the Showcase adapter that treats the Work row,
not the Resource row, as authority) is **untouched** and still mints a signed
URL. It is a distinct authority model and migrating it is a separate decision,
listed for Codex.

Frontend impact: **none required**. `resourceOpenTarget`
(`api/channelResourceShelf.js:160`) routes public files by `storage.publicUrl`
presence and private files by `isPrivate`; both still hold, and all nine
consumers keep working unchanged.

---

## Channel Hub Integration

Authority extracted, not rewritten. Staging, verification, one-activation
semantics, cleanup and the abandoned-stage worker are untouched.

One frontend change was required and made:
`useAttachmentAccess.js` fetched the capability with `credentials: "omit"`,
which was correct for a self-authenticating signed URL and is wrong for a
session-authorised route. It is now `credentials: "include"`. Everything else
about that file is unchanged — the capability still lives only as an argument to
the immediate fetch, and observable state still receives a blob URL and nothing
else.

The `image/*` blob assertion at `useAttachmentAccess.js:36-38` now **passes**,
because the gateway serves the row's `mime_type` rather than Storage's
`application/octet-stream`.

---

## Admin Integration

Projection is applied at the **route**, not in the subject normalizer:
`privilegeRouter.js` `GET /queue/item/:subjectType/:subjectId` and
`GET /appeals/:appealId`.

That placement is the whole point. `fetchAndNormalize` also feeds the moderation
decision engine and the Vision worker, which fetch media by URL **server-side**
and must keep seeing the real Storage URL. The browser boundary is the route, so
the substitution happens there — Admin gains the gateway without gaining any
authority it did not have, and the analysis path does not change at all.

`ContentDetailScreen.jsx:40` sniffs video from the URL extension; the reference's
`.ext` suffix keeps that working. Admin's `resolveMediaUrl` is a pure
field-picker with no base-prefixing, which is why references are minted
absolute.

---

## Representative Frontend Integration

| Media class | Status | Seam |
|---|---|---|
| Profile picture | **done** | `resolveProfilePicture` — 15+ browser-facing callers |
| Profile banner / background | **done** | `resolveProfileVisual` in `profilePrivacy` |
| Post author avatar | **done** | `mainContentService.buildAuthorInfo` |
| Main post/feed media | **done** | `toMainContentRow` — list, single and feed |
| Verse hero / background / searchGif / carousel | **done** | `resolveVerseVisuals` |
| Aesthetic-seed feed items | **done** | same seam via `toSeedAssetFeedItem` |
| Public Resource Core files | **done** | `shapeResource` + `getResourceAccess` |
| Private Resource Core files | **done** | `/content` |
| Channel Hub attachments | **done** | `/content` + receipt |
| Admin moderation + appeal media | **done** | route-level projection |
| Verse post media (read) | **Codex** | write-side inverse already wired |
| Board covers | **Codex** | |
| Main / DM / Verse chat media | **Codex** | |
| Activity / inbox / notification / saved-content snapshots | **Codex** | |

Five of the eight browser semantic classes are done end to end, including the
two highest-fanout ones. `resolvePublicStorageUrl` was deliberately **not**
projected: its other caller, `seedAssetPromotionService`, *persists* what it
returns, and a projected URL must never be written to a row.

---

## API Changes

**Added**

| Path | Purpose |
|---|---|
| `backend-logic/mediaArch/mediaContract.js` | frozen constants, bucket aliases, key/filename safety, cache + CORP policy, failure vocabulary, classification |
| `backend-logic/mediaArch/mediaReference.js` | mint / parse / verify; trusted-URL resolver; origins; `roraApiUrl` |
| `backend-logic/mediaArch/storageObjectStream.js` | the shared byte streamer |
| `backend-logic/mediaArch/mediaProjection.js` | classify / project / canonicalize |
| `backend-logic/mediaArch/mediaRouter.js` | `GET/HEAD /media/v1/o/:reference` |
| `backend-logic/scripts/mediaProjectionCensus.mjs` | read-only census tool |
| `backend-logic/tests/mediaGateway.contract.mjs` | 57 checks |
| `backend-logic/tests/mediaGateway.liveproof.mjs` | 36 checks |
| `backend-logic/tests/mediaGatewayPrivate.liveproof.mjs` | 23 checks |

**Modified (19 tracked files)**

`server.js` (mount) · `package.json` (2 scripts) ·
`shared/storageUrl.js` (project `resolveVerseVisuals` only) ·
`roraArch/contracts/profileDefaults.js` · `roraArch/contracts/profilePrivacy.js` ·
`roraArch/contracts/mainContentContract.js` · `roraArch/services/mainContentService.js` ·
`moderationArch/privilege/privilegeRouter.js` ·
`verseArch/resources/verseResourceService.js` / `…Controller.js` / `…Routes.js` ·
`verseArch/channelHub/attachments/attachmentService.js` / `…Model.js` / `…Handler.js` / `…Routes.js` ·
`verseArch/verseService.js` (write-side inverse) ·
`rora-frontend/src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js` ·
plus three strengthened test files.

**New environment (all optional)**

| Variable | Default | Effect |
|---|---|---|
| `RORA_PUBLIC_MEDIA_ORIGIN` | `PUBLIC_API_URL` → `BASE_URL` | the origin media URLs are minted against. **Unset ⇒ projection disabled, media renders as today** |
| `RORA_MEDIA_REFERENCE_SECRET` | derived from `SESSION_SECRET` | signing material |
| `RORA_MEDIA_REFERENCE_SECRET_PREVIOUS` | — | comma-separated, verify-only, for rotation |
| `RORA_TRUSTED_STORAGE_ORIGINS` | — | extra origins the resolver trusts during a repoint |
| `RORA_MEDIA_UPSTREAM_TIMEOUT_MS` | 10000 | header deadline, bounded [1000, 60000] |
| `RORA_MEDIA_PRIVATE_CORP` | `same-site` | private CORP override |

**Deployment note:** `RORA_PUBLIC_MEDIA_ORIGIN` (or `BASE_URL`) must be set to
the public API origin before the projection does anything. This is deliberate:
the gateway is inert until it is configured, so a deploy cannot half-enable it.

---

## Schema Changes

**None.** No migration artifact, no new table, no new column, no RPC modified.
`storage.objects.version` and `storage.objects.updated_at` were not touched;
`storage.objects` is back to exactly **460** rows and `storage.buckets` to 3.

Two places where a schema change looked plausible and was avoided:

- **Legacy URL identity.** The census proves 0 unresolved cases, so a media
  reference table would have been unjustified weight.
- **Attachment presentation metadata.** The obvious move was to extend
  `get_channel_hub_attachment_access_target` — but a `RETURNS TABLE` change
  requires DROP + CREATE, and `channel_hub_message_attachments` already carries
  `mime_type`, `display_name`, `media_class` and `size_bytes`. A plain
  post-authority row read got the same result with zero migration.

Two live constraints found and worked with rather than around: `rora-media`
enforces a **50 MiB** `file_size_limit` and an `{image/*, video/mp4,
video/webm}` MIME allowlist. The streaming fixture was sized and typed to be a
legal upload.

---

## Tests

| Suite | Checks | Command |
|---|---:|---|
| `mediaGateway.contract.mjs` | **57 / 57** | `npm run test:media` |
| `mediaGateway.liveproof.mjs` | **36 / 36** | `npm run test:media:live` |
| `mediaGatewayPrivate.liveproof.mjs` | **23 / 23** | (same) |
| **Total** | **116 / 116** | |

By the brief's categories:

| Category | Checks |
|---|---:|
| GET semantics + byte fidelity | 12 |
| HEAD | 4 |
| Range / 206 / 416 | 8 |
| Conditional (`If-None-Match`, `If-Modified-Since`, `If-Range`) | 4 |
| Content-Disposition | 4 (+3 pure) |
| Security refusals | 24 |
| Private authorization | 9 |
| Streaming / abort / cleanup | 6 (+3 structural) |
| Reference format + resolver + projection | 40 (pure) |

The live proofs discover their fixtures from live data rather than pinning ids,
and both **refuse to run against a `*.supabase.co` host**.

---

## Performance / Streaming Verification

Measured on the real gateway against real self-hosted Storage:

| Measurement | Result |
|---|---|
| 40 MiB object, time to first byte | **105.8 ms** of a **277.6 ms** total |
| 8 concurrent 40 MiB reads, peak RSS growth | **134.0 MiB** (buffering ≈ 320 MiB for the bodies alone) |
| Ranged read of the 40 MiB object | `206`, exact `Content-Range`, 256 bytes |
| Abort mid-stream | upstream aborted; the next request served normally with identical SHA256 |
| Temporary fixture cleanup | asserted removed; `storage.objects` back to 460 |

Concurrency and backpressure come from `pipeline`. Bounded upstream timeout is a
header deadline only. Cache headers are emitted deliberately. The public route
is CDN-ready as described above; no CDN was implemented.

---

## Prior Regression

| Suite | Before | After |
|---|---|---|
| `verseResourcesContract` | 129/130 | **131/131** |
| `verseResourcePrivateStorageContract` | 23 pass / 4 fail | **29/29** |
| `channelHubPrivateAttachmentLifecycle` | 11 pass / 1 fail | **13/13** |
| `resourcePackFileBackedContract` | 30/32 | **30/32** (identical pre-existing failures) |
| `showcaseCanonicalRuntimeContract` | 36/36 | **36/36** |
| `commandPanelFreeze` | 9526/9526 | **9526/9526** |
| `commandPanelPhase6` / `verseAuthorityContract` / `verseAuthorityParity` | pass | **pass** |
| `commandPanelPhase4` / `inboxEventVocabulary` / `privilegeContract` | pass | **pass** |
| `settingsContract` | 73/75 | **73/75** (pre-existing) |
| `confidence` | 7/9 | **7/9** (pre-existing) |

Five assertions were **strengthened**, per §51, because the browser URL host
intentionally changed:

1. *"shaped resource exposes storage.publicUrl"* → now asserts a Rora media URL
   naming no bucket and no Storage path, **and** that the row is unchanged.
2. *"member … gets a signed url (helper called once)"* → now asserts a Rora byte
   route and that **nothing is signed at all** — a capability that is never
   created cannot be leaked, forwarded, or outlive the membership that justified
   it.
3. *"owner CAN access an owner_only private file (signed url minted)"* → same.
4. *"public file access returns the public url WITHOUT signing"* → now asserts a
   Rora media URL and that the Storage URL host is absent.
5. *"private imported file opens through getResourceAccess signed URL"* → now
   asserts the byte route.

Three assertions were **added**: a private access URL discloses no bucket, key or
Storage host; a private resource shape withholds bucket and objectKey while the
row keeps both; and the byte route re-runs authority rather than trusting the
receipt.

The four pre-existing failures were confirmed pre-existing by re-running with
the projection disabled; all four are network-dependent (`example.invalid` DNS)
and unrelated.

The real server was booted with the self-hosted Storage and verified end to end:
`[media] gateway configuration … enabled: true`, `GET /media/v1/o/<ref>` →
`200`, `image/jpeg`, `500257` bytes, `Accept-Ranges: bytes`, ETag,
`Cache-Control: public, max-age=300, stale-while-revalidate=86400`,
`Cross-Origin-Resource-Policy: cross-origin`, **no `Set-Cookie`** (confirming the
route bypasses the session stack), `Range` → `206`/100 bytes, garbage reference
→ `404`.

---

## Known Limitations

1. **Four browser media classes remain unprojected** — Verse post media (read),
   board covers, Main/DM/Verse chat media, and activity/inbox/notification/
   saved-content snapshots. Mechanical; see the handoff.
2. **`resolveDelegatedImageAccess` still mints signed URLs.** A distinct
   authority model (the Work row, not the Resource row); migrating it is a
   separate decision.
3. **`attachmentSave.js` still uses `credentials: "omit"`.** Correct for public
   media, which stays anonymous. Its `window.open` fallback would be better as
   `?dl=1`, and cross-origin `<a download>` still requires the blob dance.
4. **`preserveMediaMeta` round-trips are defended only at
   `buildMediaFromMetaAndFiles`.** Other write paths that accept client-supplied
   media need `canonicalizeMediaDeep` before they can be safely projected.
5. **No rate limit on the public media route.** Deliberate — a limit tuned for
   API calls would throttle a page with fifty images. Bandwidth control belongs
   at the CDN/edge.
6. **CORS on the public route follows the backend's origin allowlist**, whereas
   Storage sends `*`. `<img>`/`<video>` are unaffected (no-cors); a `fetch`
   -to-blob from a non-allowlisted origin would now fail and fall back to
   opening a tab.
7. **`storageUrl.js` hardcodes `rora-media`** in `resolvePublicStorageUrl` and
   ignores `SUPABASE_MEDIA_BUCKET`. Pre-existing; the projection seam reads the
   env, so the two could diverge if that variable is ever set.
8. **`rora_backend_local` classification is deployment-relative.** See the
   provider policy section.
9. **Multipart ranges are not synthesised.** No live consumer uses them.
10. **The `?v=` immutability contract is a promise the caller makes.** A stable
    key replaced without bumping `v` would be served stale for 300 s.

---

## Mechanical Migration Handoff To Codex

### Frozen endpoint contract

```
GET  /media/v1/o/<reference>[?v=<version>][&dl=1]      public,  no session
HEAD /media/v1/o/<reference>
GET  /verses/:id/resources/:resourceId/content[?dl=1]  private, session
HEAD /verses/:id/resources/:resourceId/content
GET  /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content[?dl=1]
HEAD /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content
```

**Do not add routes to `mediaArch/`.** Private media belongs in the domain that
owns its authority.

### Frozen media-reference format

`<payload_b64url>.<tag_b64url>[.<ext>]` where
`payload = "1|<bucketAlias>|<objectKey>"` and `tag` is the first 16 bytes of
`HMAC-SHA256(derivedKey, payload)`. **Never construct one by hand** — always
`mediaUrlForObject()` / `projectStorageObject()`.

### Shared helpers to use

```js
import {
  projectMediaUrl,      // one URL string
  projectStorageObject, // from bucket + key — ALWAYS preferred
  projectMediaItem,     // one media object with any of Rora's three shapes
  projectMediaDeep,     // whole nested payloads
  canonicalizeMediaUrl, // the inverse, at write boundaries
  canonicalizeMediaDeep,
  classifyMediaValue,   // measurement only
} from "../mediaArch/mediaProjection.js";
```

Rules: prefer the key over the URL whenever a key exists; project on the way
**out** only; canonicalize on the way **in** wherever a client can post media
back; never project anything that will be persisted.

### Payloads that still need projection

| Payload | Where | Notes |
|---|---|---|
| Verse post media (read) | `verseService.js` post/feed shaping | `media[].url` + `storagePath` — use `projectMediaItem` |
| Board covers | `verseService.js` ~15688–15763 read paths, `verse_boards.cover_image_url` | `cover_image_object_key` exists — prefer it |
| Main message attachments | `messagingService.js` read/shape | `meta.attachments[]` carry `storageBucket`/`storageObjectKey` |
| DM media | `verseService.js` DM shaping, `lookIntoService.js` | `media_storage_*` populated on the Verse DM path only |
| Verse chat media | `verseService.js` room-message shaping | `media_storage_*` present |
| Inbox / notifications / saved content | `inboxService.js`, `socialService.js`, `savedContentService.js` read paths | URL-only snapshots — `projectMediaUrl` |
| Activity payloads | `friendActivityService.js`, verse activity reads | nested — `projectMediaDeep` |
| Verse subaccount profile media | `verseService.js:7086-7125` `extractMediaValue` | many historical shapes; project the extracted value |
| Share previews | `shareArch/shareService.js` | check OG-tag consumers before projecting |

### Frontend substitutions needed

| Site | Change |
|---|---|
| `discoveryLoopBlock.jsx:646`, `collectionAtlasBlock.jsx:394`, `AtlasComposer.jsx:148`, `DiscoveryLoopComposer.jsx:162` | `preserveMediaMeta` reposts server URLs. Either send ids instead of URLs, or ensure the receiving backend path canonicalizes — check each before projecting that payload |
| `components/threadActions/attachmentSave.js:63` | make the `window.open` fallback use `?dl=1` for Rora media |
| `main/utils/safeNavigation.js:39-43` | if an `allowedOrigins` list is ever introduced, it **must** include the media origin, or every chat attachment silently renders with no `src` |
| `main/profileLibrary/savedContentPresentation.js:103` | extension sniffing — works with the `.ext` suffix; confirm |
| 26 duplicate `resolveMediaUrl`/`safeUrl` helpers | optional consolidation. **Trap:** `aestheticPhoneUtils.js:14` is `safeUrl(value, baseUrl)` while six other copies are `safeUrl(apiBase, url)` — a naive unification silently swaps the arguments at 66 call sites |

### Admin screens

`ContentDetailScreen.jsx` and `AppealDetailScreen.jsx` need **no change** — the
route-level projection covers them, and `resolveMediaKind`'s extension sniffing
works with the `.ext` suffix. Any *new* privileged payload carrying media should
be wrapped in `projectMediaDeep` **at the route**, never in the normalizer.

### Private access helpers

Both already migrated. `useAttachmentAccess.js` now uses
`credentials: "include"` — do not revert it. `attachmentAccessTransport.js` and
`attachmentAccessController.js` need no change.

### Tests to extend

- `tests/mediaGateway.contract.mjs` — add cases for each newly projected payload
  shape.
- `tests/mediaGateway.liveproof.mjs` / `mediaGatewayPrivate.liveproof.mjs` — add
  a class as it is migrated.
- **Add a bundle/network assertion** (does not exist yet): no built frontend
  bundle and no captured browser payload may contain a Storage hostname,
  `/storage/v1`, `/rest/v1`, or the anon key.
- `scripts/mediaProjectionCensus.mjs` — run before and after; the
  `rora_storage` column should move toward `rora_media_reference` and
  `UNRESOLVED` must stay 0.

### Files Codex should NOT redesign

`backend-logic/mediaArch/*` (all five) · the three media test files ·
`verseResourceService.getResourceAccess` / `getResourceContentTarget` ·
`attachmentService.resolveAccessTarget` ·
`storageObjectStream.js` — **especially** its header allowlists, the ranged-HEAD
and 416 synthesis, and the If-Modified-Since branch, each of which exists
because live Storage behaves differently from the spec ·
`shared/storageUrl.js:resolvePublicStorageUrl` — must stay unprojected because
`seedAssetPromotionService` persists its output.

---

## Realtime Handoff

Nothing in this design constrains the Realtime Gateway, and two pieces are
directly reusable.

- **The origin seam.** `mediaPublicOrigin()` / `roraApiUrl()` already give
  browser-facing absolute Rora URLs from one environment value. A realtime
  endpoint on `api.rorasocial.com` slots in beside them.
- **The trust split.** Public/anonymous surfaces mount before the session stack;
  authority-bearing surfaces live in the domain that owns them. Realtime is the
  second kind: topic authorization belongs with the domain that owns the topic,
  not in a transport layer.

Two facts worth carrying:

1. **CORP and SameSite are decided per response.** A WebSocket is not subject to
   CORP, but its handshake **is** subject to cookie policy. The session cookie is
   `SameSite=none; Secure` in production and `lax` locally, and
   `rorasocial.com` → `api.rorasocial.com` is same-site, so a cookie-authorised
   handshake works in both.
2. **A media reference is not an identity.** If a realtime payload ever carries
   media, it should carry a projected URL produced by the same seam — not a
   bucket, a key, or a signed URL.

Recon's realtime topology (9 subscription call sites, 10 semantic flows, 8
`postgres_changes` sites, 1 broadcast receive, 0 sends, 0 Presence channels) is
unchanged by this slice.

---

## Verdict

**GREEN.** Against the brief's GREEN criteria:

| Criterion | Result |
|---|---|
| A stable Rora-owned media contract exists | ✅ frozen and versioned |
| Public Storage bytes delivered through Rora | ✅ 36/36 live |
| Private Resource Core bytes through Rora, authority unchanged | ✅ 23/23 live, authority strengthened |
| Channel Hub private bytes through Rora, authority unchanged | ✅ same |
| GET/HEAD/Range semantics work | ✅ including three behaviours Storage lacks |
| Large media streamed, not buffered | ✅ 40 MiB, TTFB 105.8/277.6 ms, RSS 134 MiB across 8 |
| Browser-facing references need no Storage hostname | ✅ asserted in headers, bodies and payloads |
| Provider URLs not misclassified | ✅ 5,398 untouched, byte for byte |
| No generic arbitrary-URL proxy | ✅ no input names anything fetchable |
| SSRF / path / bucket / private-route protections tested | ✅ 24 refusal checks |
| Representative frontend and Admin integrations work | ✅ 5 of 8 classes, both Admin screens |
| Existing authority regressions green | ✅ baselines restored, 5 assertions strengthened |
| Remaining work mechanical enough for Codex | ✅ enumerated above |
| No production / Tailscale / cutover changes | ✅ none |

### Required quantitative results

| Metric | Result |
|---|---:|
| Public route(s) added | 1 (GET + HEAD) |
| Private byte route(s) added | 2 (GET + HEAD each) |
| Representative media classes migrated | 5 of 8 browser classes, plus Admin |
| Rora-owned URL shapes resolved | 1 shape, **548** browser-facing occurrences |
| Legacy **unresolved** Rora-owned URL cases | **0** |
| Provider URL cases deliberately untouched | **5,398** browser-facing occurrences |
| Browser-facing rows carrying URLs | 3,489 across 19 columns |
| GET checks | 12 |
| HEAD checks | 4 |
| Range checks | 8 |
| Conditional checks | 4 |
| Security refusal checks | 24 |
| Private authorization checks | 9 |
| Streaming / abort checks | 6 live + 3 structural |
| Total checks | **116 / 116** |
| Storage host occurrences in projected browser payloads | **0** (asserted in headers, bodies and both live suites) |
| Schema objects added | **0** |
| `storage.objects` rows after the run | **460** (unchanged) |
| Signed Storage URLs reaching a browser | **0** |

**Stop condition reached.** The media contract is frozen. No broad renderer
migration was started, no Tailscale configured, no production changed, and no
Realtime implementation begun.

---

## Evidence Index

| Topic | Evidence |
|---|---|
| Brief | `docs/parking2.md` |
| Repository recon | `docs/reports/infrastructure/private-data-plane-recon.md` |
| Historical URL census (140/140, one shape) | `~/projects/rora-infra/migrations/storage/STORAGE-URL-FINALIZATION-REPORT.md` §1, §2, §4, §5, §7 |
| Rewrite artifact + shape guard | `~/projects/rora-infra/migrations/storage/SELFHOST-STORAGE-URL-REWRITE.sql` |
| Frozen contract | `backend-logic/mediaArch/mediaContract.js` |
| Reference format + resolver | `backend-logic/mediaArch/mediaReference.js` |
| Byte streamer | `backend-logic/mediaArch/storageObjectStream.js` |
| Projection seam | `backend-logic/mediaArch/mediaProjection.js` |
| Public route | `backend-logic/mediaArch/mediaRouter.js`; mounted `backend-logic/server.js` |
| Resource authority | `verseArch/resources/verseResourceService.js` `getResourceAccess`, `getResourceContentTarget` |
| Attachment authority | `verseArch/channelHub/attachments/attachmentService.js` `resolveAccessTarget` |
| Attachment presentation read | `verseArch/channelHub/attachments/attachmentModel.js` `getAttachmentPresentation` |
| Admin projection | `moderationArch/privilege/privilegeRouter.js` queue-item + appeal routes |
| Profile projection | `roraArch/contracts/profileDefaults.js`, `profilePrivacy.js` |
| Main content projection | `roraArch/contracts/mainContentContract.js`, `services/mainContentService.js` |
| Verse visual projection | `shared/storageUrl.js` `resolveVerseVisuals` |
| Write-side inverse | `verseArch/verseService.js` `buildMediaFromMetaAndFiles` |
| Frontend private fetch | `rora-frontend/src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js` |
| Contract proof | `backend-logic/tests/mediaGateway.contract.mjs` — 57/57 |
| Public live proof | `backend-logic/tests/mediaGateway.liveproof.mjs` — 36/36 |
| Private live proof | `backend-logic/tests/mediaGatewayPrivate.liveproof.mjs` — 23/23 |
| Census tool | `backend-logic/scripts/mediaProjectionCensus.mjs` |
| Bucket limits found live | `rora-media`: 50 MiB, `{image/*, video/mp4, video/webm}` |
| Storage untouched | `storage.objects` = 460, `storage.buckets` = 3, after the run |
