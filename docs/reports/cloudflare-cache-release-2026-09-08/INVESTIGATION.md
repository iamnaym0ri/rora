# Cloudflare cache — the data-release problem

Investigation, 8 September 2026. Scope set by `docs/parking.md` §5:

> "Check bytes and derivatives as well as interface permissions: direct object URLs, old links,
> caches, previews, notifications, search results and queued work. Resolve incompatible access
> behavior rather than hiding it behind broad policy language."

and §9, which requires testing "audience changes and deletion across recommendations, AI sampling,
**caches** and queued derivatives."

This report answers two questions: what exactly is the cache data-release problem, and what is
required to resolve it.

---

## 1. The problem, stated precisely

**When Rora content is deleted or its audience is restricted, nothing tells the CDN.** The bytes
stay retrievable from Cloudflare's edge, and from visitors' browsers, after they have been removed
at the origin.

The three facts that combine into the problem:

1. Deletion **does** remove the origin bytes. `accountCleanupService.js` calls
   `supabaseAdmin.storage.from(bucket).remove([key])` for owned media (line 23) and for Resource
   Core objects (line 46) before SQL discards the pointers.
2. Public media is served with a **long, positive cache lifetime** — see §2.
3. **No code anywhere in Rora calls Cloudflare.** A search of `backend-logic/` and `shared/` for
   `cloudflare` / `purge` returns only database and Storage purges (`purge_user_mod_records`,
   `purgeThreadAttachments`, account lifecycle). The only Cloudflare artefacts in the repository
   are `infra/cloudflare/` (config, runbook, rollback snapshot) and `infra/tools/cf.py`. Both are
   operator tools. Neither is reachable from the running application.

So the delete path ends at the origin. The edge copy survives on its own timer, and the browser
copy survives beyond even that.

### Why a policy sentence cannot close this

§5 forbids resolving it with wording. It is also the case that the current retention language
cannot be made true by editing: a Privacy Policy that says deleted media is removed is inaccurate
while an edge copy is still being served, and the length of that inaccuracy is set by the cache
headers below, not by the deletion job.

---

## 2. How long the exposure lasts

From `backend-logic/mediaArch/mediaContract.js`:

| Class | `Cache-Control` | Edge exposure after origin delete | Browser exposure |
|---|---|---|---|
| Versioned (`?v=` present) | `public, max-age=31536000, immutable` | **up to 1 year** — `immutable` means the edge does not revalidate | **up to 1 year**, unreachable by any purge |
| Unversioned | `public, max-age=300, stale-while-revalidate=86400` | up to ~24 h of stale-serving while it revalidates | same window |
| Private | `private, no-store, max-age=0, must-revalidate` | none | none |

The versioned class is the serious one. `immutable` is a promise that the bytes at that URL will
never change — which is true for content that is replaced (a new key mints a new URL) but false
for content that is **deleted**. Deletion is exactly the case the policy does not model.

**Purge cannot reach a browser.** Cloudflare purge evicts edge copies only. For media already
delivered as `immutable, max-age=31536000`, there is no server-side action — not purge, not
deletion, not a new deploy — that removes it from a visitor's disk before the year is up. Any
resolution has to change the header, not just add invalidation.

Which media carries `?v=` is product state (`mediaProjection.js:250` preserves whatever the stored
URL had); the gateway comment records verse visuals as the deliberate users of it. I did not
enumerate the affected rows, so treat "principally verse visuals" as the code's claim rather than a
measured count.

---

## 3. What is live in production right now

| Fact | Verified how |
|---|---|
| Production runs `4fc7df4341654c78a2b336ce7a2770b28d92acd3` | `GET /health` → `deployedSha` |
| That revision serves public media **with** caching and **without** per-request authorization | `mediaRouter.js` at that commit calls `publicCacheControl(...)` and no authorizer |
| Zone cache rules from 1 Sept are **still applied** | `GET /rora/main/settings.jpg` → `cf-cache-status: DYNAMIC` (Rule 1 holding an extensioned private path out of cache) |
| A missing object is **not** negatively cached | `GET /media/v1/o/does-not-exist.jpg` → `404`, `cache-control: no-store`, `cf-cache-status: BYPASS` |
| API routes are not shared-cached | `GET /health` → `DYNAMIC` |

So the CDN configuration is healthy and doing what it was certified to do on 1 September. The
defect is not in the zone. **The defect is that deletion has no way to talk to it.**

---

## 4. Credential state, and a correction

Three credentials were tried during this investigation.

1. **The original `CLOUDFLARE_TOKEN`** was genuinely expired — a user-owned token issued as a
   two-day working credential for the 1 September certification pass:

   ```
   {"status":"expired","not_before":"2026-09-01T00:00:00Z","expires_on":"2026-09-02T23:59:59Z"}
   ```

2. **A replacement** returned `1000: Invalid API Token` from `/user/tokens/verify`, and I reported
   it as not corresponding to any token. **That was my error.** `/user/tokens/verify` only accepts
   *user-owned* tokens; an **account-owned** token is rejected there with exactly that code even
   when it is perfectly valid. The verify endpoint is not a validity test for account-owned
   tokens — a real resource call is.

3. **The current token** (scoped to DNS and Zones) works. Tested against a resource endpoint
   rather than the verify endpoint:

   ```
   GET /zones?name=rorasocial.com -> 200  rorasocial.com  d1343ab529fc97ee0f1281eca178a637  Free  active
   ```

### What this token can and cannot reach

After two read permissions were added mid-investigation:

| Endpoint | Result | Permission |
|---|---|---|
| `/zones`, `/zones/{id}` | **yes** | Zone: Read |
| `/zones/{id}/dns_records` | **yes** | DNS: Read |
| `/zones/{id}/settings[/*]` | **yes** | Zone Settings: Read *(added)* |
| `/zones/{id}/rulesets*` | **no** — 403 `10000` | Cache Rules: Read *(still missing)* |

`/zones/{id}/pagerules` returns `1011: Page Rules endpoint does not exist` — this zone uses the
modern Rulesets API, so there is no legacy rule surface to inspect either.

The stored **text** of the two cache rules therefore remains unread. Their **effect** is verified
behaviourally in §3 (Rule 1 holds an extensioned private path at `DYNAMIC`, and a missing media
object is not negatively cached), so this is now a completeness gap rather than a blocking one.
Adding Zone → **Cache Rules → Read** would close it.

### Zone settings — verified, and they sharpen the finding

| Setting | Value | Why it matters here |
|---|---|---|
| `browser_cache_ttl` | **0** | Respect Existing Headers. The 1 September fix holds (modified `2026-09-01T19:33:24Z`) — **and it means the origin's `immutable, max-age=31536000` reaches browsers verbatim.** The one-year browser exposure in §2 is confirmed end to end, not inferred. |
| `always_online` | **off** | Correct. Always Online can serve an archived copy when the origin is down — with it on, deleted media could be served *after* the origin bytes were removed. This vector is closed. |
| `development_mode` | **off** | The cache is genuinely active; the problem is not masked by a bypass. |
| `cache_level` | **aggressive** | Caches by file extension. Rora media references end in `.jpg`/`.png`, which is exactly why the Rule 1 host bypass is load-bearing rather than belt-and-braces. |
| `sort_query_string_for_cache` | **off** | Every `?v=` and `?dl=1` variant is a **separate cache key** — a further reason exact-URL purge is inadequate and prefix purge is the right instrument. |
| `ssl` | **strict** | As certified. |
| `always_use_https` | **on** | As certified. |
| `min_tls_version` | **1.2** | As certified. |

Nothing in the zone is misconfigured. Every setting that could have *caused* a release problem is
already correct — which isolates the defect cleanly: it is the **absence of an invalidation call in
the application**, plus an `immutable` header that no invalidation could fix anyway.

### Verified from DNS (new, and it updates the 1 September record)

| Name | Type | Proxied | Target |
|---|---|---|---|
| `api.rorasocial.com` | CNAME | **PROXIED** | `necap9ra.up.railway.app` |
| `rorasocial.com` | A | dns-only | `216.198.79.1` |
| `www` / `join` / `landing` | CNAME | dns-only | Vercel |

`api` being proxied is the confirmation that **all media traffic transits Cloudflare's cache** —
this is the cache path, not an assumption. Two drifts from the 1 September record, incidental to
this task but worth noting: the Railway origin is now `necap9ra.up.railway.app` (was
`rora-production-94a0`), and an apex **MX now exists** (`smtp.google.com`) where the earlier survey
found none. There is still no apex SPF record — only `send.rorasocial.com` has one.

The token value was never printed, logged, or placed in a shell argument at any point;
`infra/tools/cf.py` reads it in-process by design.

## 5. The in-flight fix, and why it is not yet a resolution

The legal workstream is already changing this, in uncommitted working-tree edits. The approach is
**not** to invalidate the cache — it is to stop caching media at all:

```diff
+    const authorized = await authorizeOwnedMedia({ bucket: parsed.bucket, objectKey: parsed.objectKey });
+    if (!authorized) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
-      cacheControl: publicCacheControl({ versioned: Boolean(req.query?.v) }),
+      cacheControl: "private, no-store",
```

That is correct by construction and needs no Cloudflare token. It has three consequences that
should be decided deliberately rather than inherited.

**a. It disables the CDN for media entirely.** The 1 September certification measured a cold miss
at 632 ms against a warm edge hit at 49 ms on a 2.45 MiB object — a 12.9× difference. `no-store`
also removes *browser* caching, so a returning visitor re-downloads every image on every view.

**b. It adds a database round trip per image.** Every media request now runs a lookup against
`owned_media_objects` and, on a miss, an `authorize_public_resource_media` RPC — on a path that was
deliberately mounted before the session stack to avoid exactly this kind of per-image cost.

**c. It would 404 most existing media.** The database half is already applied in production —
`owned_media_objects`, `authorize_owned_media` and `authorize_public_resource_media` all exist
live. But the authority table does not cover the corpus:

| | count |
|---|---|
| `storage.objects` in `rora-media` | **448** |
| registered in `owned_media_objects` | **133** |
| authorized by the `verse_resources` fallback | **0** |
| **would return 404 under the new route** | **315** (70%) |

The fallback authorizes only public, active, unmoderated `verse_resources` in active public
verses; it resolves none of the unregistered objects, which are post media, avatars and
attachments. `ownedMedia.js` states the intent plainly — *"Unclassified historical objects stay
inaccessible."* Deploying as written would take roughly seven out of ten live images off the site.

---

## 6. What resolving this requires

### Required regardless of approach

1. **Backfill `owned_media_objects` for the 315 unregistered objects**, or accept that they become
   unreachable. This is a prerequisite for the in-flight route, not an optimisation.
2. **Stop emitting `immutable, max-age=31536000` on anything a user can delete.** No invalidation
   mechanism reaches a browser copy. While that header is in use, "we deleted it" cannot be said
   accurately about the versioned class for up to a year.

### If the CDN is kept (Option A — invalidate on delete)

3. **A new Cloudflare API token.** Scope for a runtime purge credential: **Zone → Cache Purge**,
   restricted to `rorasocial.com` (zone `d1343ab529fc97ee0f1281eca178a637`), stored as a Railway
   secret on the `rora` service. If zone configuration is also to be changed, that is a *separate*
   token with Zone:Read, DNS:Read, Cache Rules:Edit, Zone Settings:Edit — do not merge the two.
4. **Purge by prefix, never by file.** Certified on 1 September and unchanged:

   ```
   {"prefixes": ["api.rorasocial.com/media/v1/o/<ref>.jpg"]}   surgical, works, covers ?v= and ?dl=1
   {"files":    ["https://api.rorasocial.com/media/v1/o/..."]} returns success:true, evicts nothing
   ```

   `files` fails silently because public media emits `Vary: Origin, Range` and single-file purge
   cannot resolve the variant. **The API response is not evidence** — verify with `Age` per colo.
5. **Wire a purge to every point where media stops being reachable**: account cleanup (both removal
   sites), Resource Core deletion, `purgeThreadAttachments`, post/content deletion, moderation
   removal, and **audience change** (public → restricted, which today changes no bytes anywhere).
6. **Make it durable.** A fire-and-forget purge that fails leaves content live with no record. This
   needs an outbox row with retry and a visible failure state, on the same footing as the existing
   `recordStep` deletion ledger — otherwise "deleted" is again a claim rather than a fact.

### If the CDN is dropped for media (Option B — the in-flight approach)

3. No token needed. Accept (a) and (b) in §5, and complete the backfill in §6.1 before deploying.

### What I would recommend

A split rather than a single answer: serve genuinely public, non-deletable content through the
cache with a **short** TTL and no `immutable`, and serve everything user-owned and deletable as
`no-store` behind the authorizer. That keeps the edge benefit where it is free of consequence and
makes deletion truthful where it matters. It still needs the token, because a short TTL is a
smaller exposure window, not a closed one.

---

## 7. What I need from you

1. **Zone → Cache Rules → Read** on the current token, to read the two cache rules' stored text.
   Optional now — their effect is verified behaviourally and every zone setting checked out — so
   this closes a completeness gap, not a blocker.
2. **A Cache Purge permission**, only if Option A is chosen. It should be a **separate,
   purge-only** token stored as a Railway secret, not added to the inspection token — a runtime
   credential that can only purge is the one that belongs in the application.
3. **A decision between Option A and Option B**, or approval of the split in §6. This is a product
   trade-off (image performance against deletion correctness), not a technical unknown.
4. Whether the **315-object backfill** should be built here or belongs to the legal workstream that
   introduced `owned_media_objects`.

## 8. Evidence boundary

**Verified in production:** the deployed revision, the live edge response headers, the DNS records
and proxy status, the applied database authority objects, and every count in §5c.

**Verified by source reading only:** the cache-policy table in §2 and the call sites in §6.5.

**Not verified:** the stored definitions of the two cache rules — the token lacks Cache Rules:
Read. Their effect is confirmed from response behaviour instead. All other zone settings were read
directly from the configuration API.

No production data was modified, no zone setting was changed, and no purge was issued. Every
Cloudflare call made in this investigation was a GET.
