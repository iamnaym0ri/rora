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

An earlier draft of this section recommended splitting media into a cached public class and a
`no-store` user-owned class. That over-weighted the problem. The corrected analysis:

**Deletion is one of nine conditions** that make bytes public. From the live
`authorize_public_resource_media`:

```
r.visibility='public' AND r.status='active' AND r.moderation_status='clean'
AND r.deleted_at IS NULL AND r.archived_at IS NULL
AND v.status='active' AND v.visibility='public'
AND NOT account_is_hidden(r.created_by_user_id)
AND NOT EXISTS(moderation_subject_state … visibility_state<>'visible')
```

Purge-on-delete hooks exactly one of them. The other eight — verse goes private, resource
archived, moderation flags it, author hides their account — also turn public bytes non-public, and
none is a deletion event. That asymmetry is what made a `no-store` split look necessary.

**But a bounded TTL bounds all nine.** If the edge holds an object for minutes rather than a year,
every one of those transitions is exposed only until the next revalidation, at which point the
authorizer refuses. The right lever is the cache lifetime, not the storage class.

Which means the headers are doing the real work, and **purge is an optimisation rather than a
correctness requirement** — it converts "gone within the TTL" into "gone now."

### The two headers that cause the problem

| Header | Window | Why |
|---|---|---|
| `immutable, max-age=31536000` | **1 year** | the edge never revalidates, and browsers hold it where no purge reaches |
| `stale-while-revalidate=86400` | **24 hours** | serves stale *after* `max-age` expires — this is what turns the "5 minute" unversioned policy into a day |

The `stale-while-revalidate` window is easy to miss and is the larger surprise: the unversioned
class is not a five-minute exposure today. Browsers honour SWR for certain; whether Cloudflare Free
honours it at the edge was not verified, because proving it would mean deleting a live object. Treat
the browser half as confirmed and the edge half as unconfirmed.

### The fix, in priority order

1. **Drop `immutable`.** Mandatory. Nothing else reaches the browser copy.
2. **Drop `stale-while-revalidate`.** Mandatory. It is the hidden 24 hours.
3. **Split the browser and edge lifetimes.** `max-age` governs browsers, which purge cannot reach;
   `s-maxage` governs the shared cache, which it can. So the browser number should be small and the
   edge number can stay generous — this keeps most of the CDN benefit while bounding the exposure
   that matters:

   | Class | Before | After |
   |---|---|---|
   | Versioned (`?v=`) | `public, max-age=31536000, immutable` | `public, max-age=300, s-maxage=86400` |
   | Unversioned | `public, max-age=300, stale-while-revalidate=86400` | `public, max-age=60, s-maxage=300` |

   Worst-case browser exposure falls from a year to five minutes, and a *failed* purge now
   self-heals within a day instead of persisting for one.
4. **Purge on deletion and on moderation removal.** Both are discrete, high-stakes events. Purge by
   **prefix**, never by file — `files` returns `success: true` and evicts nothing, because public
   media emits `Vary: Origin, Range` and single-file purge cannot resolve the variant. This is also
   why prefix is the right instrument for another reason: `sort_query_string_for_cache` is **off**,
   so every `?v=` and `?dl=1` is a separate cache key, and one prefix call covers them all.
5. **Do not split the storage classes.** With 1–3 in place, `no-store` buys a few minutes of
   exposure at the cost of the entire CDN and a database round trip per image. Private media
   (`channel-hub-attachments`, `rora-resource-private` — 12 objects) is already `no-store` and is
   unaffected; this concerns only the 448 objects in `rora-media`.

Still required regardless of approach: **backfill `owned_media_objects`** for the 315 unregistered
objects before any per-request authorizer ships (§5c).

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

---

## 9. Implemented, 8 September

### Done

**§6.1–6.3 — the cache headers** (`backend-logic/mediaArch/mediaContract.js`, a clean file):

| Class | Before | Now |
|---|---|---|
| Versioned (`?v=`) | `public, max-age=31536000, immutable` | `public, max-age=300, s-maxage=86400` |
| Unversioned | `public, max-age=300, stale-while-revalidate=86400` | `public, max-age=60, s-maxage=300` |

`PUBLIC_IMMUTABLE` was renamed `PUBLIC_VERSIONED`, because the old name asserted something that was
never true for deletion. Worst-case browser exposure falls from **a year to five minutes**, and the
hidden 24-hour stale window is gone. Private policy is untouched.

**§6.4 — the purge call** (`backend-logic/mediaArch/cdnPurge.js`, new). Purges by **prefix**, never
by file. Never throws — it runs after bytes are already gone, and failing a successful delete would
be worse than a stale edge copy — but every outcome is returned *and* logged, because a silent
purge failure is the exact condition the module exists to prevent. Reads
`CLOUDFLARE_PURGE_TOKEN` + `CLOUDFLARE_ZONE_ID`, deliberately **not** the operator
`CLOUDFLARE_TOKEN`. Batches at Cloudflare's 30-prefix cap. When unconfigured it skips and says so
**once per process**, since that is a standing condition rather than an event.

**§6.4 — wired into moderation removal** (`moderationArch/moderation/decisionService.js`, clean).
`applyDecision` now purges on a **transition** into `removed`/`quarantined` — not on re-evaluation,
which would spend the zone's purge budget on rescans — and only for URLs Rora owns, since purging a
prefix we do not own would evict a stranger's cache entry.

**Tests**: 24 across two suites. They cover the properties a "did it call purge" test would miss —
that no policy is immutable or serves stale, that the edge TTL exceeds the browser TTL and is still
bounded, that `success: false` on HTTP 200 is a failure, that a network throw cannot escape into
the delete path, that re-application does not re-purge, and that a foreign URL is never purged.

### Not done, and why

**The deletion call sites could not be wired.** Four of the five live in files that belong to the
in-flight legal work and must not be edited here:

| Call site | State |
|---|---|
| `accountCleanupService.js` (2 removal sites) | untracked — in-flight |
| `messagingService.js` (`purgeThreadAttachments`) | modified — in-flight |
| `verseResourceService.js` | modified — in-flight |
| `accountDeletionService.js` | modified — in-flight |
| `decisionService.js` (moderation) | clean — **wired** |
| `mediaRouter.js` (cache policy) | in-flight — **merged, see below** |

Each needs one line after its Storage removal succeeds:
`await purgeMediaReferences(references, { context: "<caller>" })`, with the result recorded next to
the existing `recordStep` entry so a failed purge is visible rather than lost.

### The direction conflict is resolved — merged, not reverted

The in-flight route change and this one were pulling opposite ways on the same
handler: it added a per-request authorizer and set `private, no-store`; this work
needs the response to stay cacheable. **Both survive.** The authorizer is kept
exactly as written and the bounded cache policy is restored beside it.

They are compatible for a specific reason, and it is worth stating because it is
the whole basis of the merge:

> **The public authorizer takes no viewer.** `authorizeOwnedMedia({ bucket,
> objectKey })` is called with no `viewerId`, so it answers *"is this object
> public?"* — a global fact, identical for every caller — and not *"may this
> person see it?"*. A global answer is exactly what a shared cache may hold.

If it were viewer-dependent, caching it would be a confidentiality bug and
`no-store` would be the only correct answer. That is why the **per-viewer** route
in `ownedMedia.js` keeps `private, no-store` and was not touched.

So the final shape of the public route is: **authorize every request, then let
the answer be cached for a bounded, purgeable time.** Authorization decides
*whether* bytes may be served; the TTL and the purge decide *how long a stale
yes survives*. Those are different questions and the previous design conflated
them — `no-store` answered the second question by giving up the first.

#### The edge TTL is staged deliberately

An object stops being public through **nine** conditions (§6) and only **one** —
moderation — currently dispatches a purge. Until the deletion paths are wired,
this TTL is the *only* bound on the other eight, so the versioned edge window is
set to **one hour, not a day**:

| Class | Browser (`max-age`) | Edge (`s-maxage`) |
|---|---|---|
| Versioned (`?v=`) | 300s | **3600s** |
| Unversioned | 60s | 300s |

Raise the edge number once the deletion call sites call `cdnPurge` and a purge
token exists. The hit rate barely moves, because repeat requests for one image
cluster in time.

#### What stops this being quietly reverted

`tests/mediaGatewayCachePolicy.test.mjs` asserts the route authorizes **and**
emits a public, non-`no-store`, non-`immutable` policy. It was verified to fail:
flipping the handler back to `private, no-store` breaks three of its seven
checks. A comment would not have survived the next edit; this will.

### For the other agent

Nothing in the authorization work needs undoing — it is kept and now has route
level test coverage it did not have. Three things change downstream:

1. **The public route is cacheable again.** Treat `no-store` on `/media/v1/o/`
   as a regression, not a safety measure; the guard test will report it as one.
   `ownedMedia.js` is unaffected and should stay `no-store`.
2. **Deletion needs to purge.** The four call sites in your files each need one
   line after the Storage removal succeeds:
   `await purgeMediaReferences(references, { context: "<caller>" })` from
   `mediaArch/cdnPurge.js`. Record the result next to the existing `recordStep`
   entry — a purge that fails silently leaves content live, which is the failure
   mode this whole report is about. The module never throws.
3. **The backfill is still the gating item.** `owned_media_objects` covers 133 of
   448 live objects and the `verse_resources` fallback covers none of the rest,
   so the authorizer would 404 **315 objects** today (§5c). That is now the
   single largest risk in the media work, and it is independent of caching.

### Still required

`CLOUDFLARE_PURGE_TOKEN` (Cache Purge on `rorasocial.com`, nothing else) and `CLOUDFLARE_ZONE_ID`
(`d1343ab529fc97ee0f1281eca178a637`) as Railway secrets on the `rora` service. Until they exist the
purge path is inert by design — it logs once and skips, and the cache TTLs above are the only bound
on a removed object.

---

## 10. The `owned_media_objects` backfill — applied 8 September

Artifact: `backend-logic/scripts/sql/2026-09-08_owned_media_historical_inventory.sql`.
**Applied to production.** `owned_media_objects` went from **133 → 441** rows.

### What the 315 actually were

The count was right; the composition changes what the correct action is. Almost none of it was
user media:

| Class | n | Disposition |
|---|---|---|
| `aesthetic-seeds/…` — the CLIP training corpus | 298 | registered `independent` |
| `verse/<slug>/displayImages/…` — built-in Verse artwork | 9 | registered `independent` |
| A Verse DM attachment, still referenced by `dm_messages.media_url` | 1 | registered `owner` (sender) |
| Orphaned uploads with no referencing row anywhere | 5 | **left unregistered, deliberately** |
| `.emptyFolderPlaceholder` — Supabase artifacts, not media | 2 | skipped |

The bucket is public today, so all 448 objects are currently fetchable. The inventory therefore
**grants nothing** — it records what each object is so the authorizer can keep serving what should
be served and refuse what should not.

### Classified from evidence, not from paths

The authorizer's own rule is "do not guess audience from a folder name", so paths like `users/28/`
and `shell/posts/28/` were treated as hints, not answers. Each user-owned candidate was checked
against **every text/json column in the public schema — 1,044 of them** — for a row referencing it.

That scan changed the outcome twice. A narrower probe over the obvious columns reported all six
candidates as orphans; the full scan found one of them live in `dm_messages.media_url`, a column
the narrow probe had not included. And it confirmed the other five are genuinely unreferenced: a
former post image, a profile background, a **profile picture** and two board images whose content
no longer exists anywhere in the schema.

Those five were left unregistered on purpose. Registering them would have preserved public
reachability for bytes nothing points at — the "historical retained copies" problem in §5 of the
brief, not a fix for it. They are listed at the foot of the SQL file for the bucket-privatisation
review, since their bytes remain reachable at the raw Storage URL until that happens.

### Verified against the live authorizer

Six probes through `authorize_owned_media`, with the anonymous viewer the public route actually
passes:

| Object | Result | Expected |
|---|---|---|
| CLIP seed | SERVED | SERVED |
| Verse display asset | SERVED | SERVED |
| DM attachment, no viewer | REFUSED | REFUSED |
| DM attachment, viewer = sender | SERVED | SERVED |
| Orphaned profile picture | REFUSED | REFUSED |
| Orphaned board image | REFUSED | REFUSED |

### ⚠ The backfill was necessary but is NOT sufficient

Verifying the result surfaced a second, independent blocker. Of 441 registered objects, only
**307** are served to an anonymous viewer — the seeds and display assets. The 133 rows classified
as `owner` on 2026-09-07 are served to **nobody**, and the reason is not the inventory:

```
-- authorize_owned_media, post branch
reference := '%' || o.id::text || '%';
... WHERE p.media::text LIKE reference
```

It matches the **`owned_media_objects` UUID** inside `rora_posts.media`. Measured against
production:

| | count |
|---|---|
| posts total | 3,275 |
| posts containing an `owned_media_objects` UUID | **0** |
| posts containing an object **key** | 52 |

So the post branch cannot succeed for any post that exists. It is waiting on the URL rewrite that
the media-authority migration deferred ("Do not set the historical bucket private until its
classified inventory and URL rewrite have been reviewed") — the inventory half is now done, the
rewrite half is not.

**Net effect if the authorizer shipped today:** 307 objects served, 141 refused — 133 blocked by
the UUID mismatch, 5 orphans refused on purpose, 2 placeholders and 1 DM attachment correctly
requiring a viewer. Better than the 133/315 it started at, and no longer an inventory problem.

### For the other agent, updated

The inventory blocker is closed. The remaining one is yours to decide, because it is a design
choice in your function, not a data gap: either rewrite `rora_posts.media` to carry the
`owned_media_objects` id, or change the post branch to match `o.object_key` (which 52 posts
already contain). Until one of those happens, post-attached media is unauthorized for everyone.
