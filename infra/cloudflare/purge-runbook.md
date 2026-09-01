# Cloudflare purge runbook — rorasocial.com

**Certified invalidation primitive: purge by PREFIX, using the media object's own path.**

Cloudflare purge is **cache invalidation, not source-of-truth mutation**. A purge failure must
never block or roll back the database deletion or moderation transaction it follows.

All commands need a token with **Cache Purge** scoped to `rorasocial.com`. Never the Global API
Key. A runtime purge token has deliberately **not** been created yet — no automatic hook exists.

---

## The one thing to remember

**`"success": true` from the purge API does not mean anything was evicted.** Every purge method
below returns success. Only some of them actually clear the edge. Verify with `CF-Cache-Status`
and `Age`, never with the API response.

## Purge one media object (preferred, certified)

```
POST https://api.cloudflare.com/client/v4/zones/{zone_id}/purge_cache
{"prefixes": ["api.rorasocial.com/media/v1/o/<reference>.jpg"]}
```

No scheme — a prefix is `host/path`.

This is **surgical and complete**, which single-file purge is not:

- *surgical* — a bystander media object in the same bucket was left untouched while the target was
  evicted at every colo (measured below);
- *complete* — because it is a prefix, one call also evicts every query variant of that object
  (`?v=…`, `?dl=1`), which is exactly what removal needs. Exact-URL purge would have required one
  call per variant even if it worked.

## Purge a set

Multiple prefixes per call. Batch rather than looping.

## Purge all public media

```
{"prefixes": ["api.rorasocial.com/media/v1/o/"]}
```

Live-proven. Use when the affected set is unknown.

## Emergency: hostname

```
{"hosts": ["api.rorasocial.com"]}
```

Live-proven. Blast radius is public media only — the `Rora API — Default Bypass` rule makes
everything else on the hostname uncacheable, so there is nothing else in the edge cache to lose.

## Last resort: purge everything

```
{"purge_everything": true}
```

Never needed for a media-removal problem. Both narrower methods above are proven.

## What does NOT work: exact-URL purge

```
{"files": ["https://api.rorasocial.com/media/v1/o/<reference>.jpg"]}     <- returns success, evicts NOTHING
```

Measured 2026-09-01, twice, on two different objects, both `https://` and `http://` forms, with a
working control in the same run.

| Method | API response | Actually evicted? |
|---|---|---|
| `files` (exact URL) | `success: true` | **NO** |
| `files` with `{"url":…,"headers":{"Origin":…}}` | `success: true` | **NO** |
| **`prefixes` (object path)** | `success: true` | **YES — surgical** |
| `prefixes` (`/media/v1/o/`) | `success: true` | **YES** |
| `hosts` | `success: true` | **YES** |
| `purge_everything` | `success: true` | **YES** |

**Cause.** Public media responses carry `Vary: Origin, Range`. Cloudflare's single-file purge
cannot resolve which cached variant to evict when a response varies on anything beyond the
`Accept-Encoding` it handles internally. `Vary: Origin` is emitted for CORS correctness and was
deliberately **not** removed — that would be an application change requiring a deployment and a
full CORS/Range regression, to fix something prefix purge already solves better.

A configuration-only repair was attempted and is **not possible on this plan**: overriding the
cache key to exclude `Origin` returns `not entitled to use the custom cache key override` on Free.

### Proof method (reuse this — naive MISS/HIT sequencing lies)

A client's requests scatter across many Cloudflare colos, so "I saw a MISS" proves nothing on its
own — it may simply be a colo you had not warmed. What works:

1. Warm the object with ~10 requests.
2. Survey N requests, recording the **maximum `Age` per colo**.
3. Purge, wait 45–60 s for global propagation.
4. Survey again.
5. An entry that was *not* evicted reaches roughly `before_age + elapsed`. An evicted one comes
   back near zero.

Measured example — per-object prefix purge, 45 s elapsed:

```
target    ATL before= 50  expected~95 if untouched  actual=  6   PURGED
target    BOS before= 48  expected~93                actual=  6   PURGED
target    DFW before= 47  expected~92                actual=  3   PURGED
target    MIA before= 47  expected~92                actual=  5   PURGED
bystander ATL before= 27  expected~72                actual= 90   untouched  <- surgical
bystander MIA before= 26  expected~71                actual= 95   untouched
```

## Deletion semantics — what a purge can and cannot do

**Can:** evict Cloudflare's edge copies. Once the source object or its access is removed *and* a
prefix purge completes, a new network request cannot recover the deleted bytes from Cloudflare.

**Cannot:** revoke bytes already in a visitor's browser cache, already downloaded, or otherwise
copied. No CDN purge reaches those.

This matters most for **versioned `?v=` media**, which the gateway marks
`public, max-age=31536000, immutable` — a browser that already fetched it may hold it for a year.
That limitation is a property of the browser cache and exists regardless of which edge-purge
method is used. Unversioned media is bounded by the origin's own `max-age=300`, which now
survives end to end since Browser Cache TTL was set to *Respect Existing Headers*.

**Never claim a CDN purge erases client-side copies.** If bytes must be unrecoverable, the object
key itself has to change (which Rora already does on replacement) or access must be revoked at the
origin.

## Invalidation strategy

Rora mints public object keys as `<timestamp>-<uuid><ext>`, so **replacement** produces a new key
and a new URL — no purge needed; the old URL simply stops being referenced.

**Removal** (delete / moderation / owner takedown / visibility change) is the case that needs a
purge, because the old URL stays valid at the edge after the origin stops serving it:

| URL shape | `Cache-Control` | Edge exposure without purge |
|---|---|---|
| `?v=` present | `public, max-age=31536000, immutable` | one year — **purge required** |
| no `?v=` | `public, max-age=300, stale-while-revalidate=86400` | 5 min fresh, up to 24 h stale-while-revalidate |

## If an automatic hook is built later (not in scope now)

1. Fires **after** the DB transaction commits, never inside it.
2. Uses **`prefixes`** with the object path — not `files`, which silently does nothing.
3. Uses a dedicated runtime token: `Cache Purge` only, `rorasocial.com` only, Railway secret,
   never browser-visible, never the configuration token reused.
4. Logs the media reference, outcome and timestamp — **never the token**.
5. Retries safely; a purge failure is observable and never blocks the moderation action.
