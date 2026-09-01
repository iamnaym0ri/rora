# Cloudflare purge runbook — rorasocial.com

Cloudflare purge is **cache invalidation, not source-of-truth mutation**. A purge failure must
never block or roll back the database deletion/moderation transaction it follows.

All commands need a runtime token with **Cache Purge** only, scoped to `rorasocial.com`, stored
as a Railway server-side secret. Never the Global API Key, never the configuration token, never
anything the browser can see.

## Purge one public media URL (preferred, always)

```
POST https://api.cloudflare.com/client/v4/zones/{zone_id}/purge_cache
{"files": ["https://api.rorasocial.com/media/v1/o/<reference>.jpg"]}
```

The URL must match **exactly**, including query string — the cache key includes it. An object
reachable at both `/media/v1/o/<ref>.jpg` and `/media/v1/o/<ref>.jpg?v=3` is **two** entries and
needs both listed.

## Purge a set

Same endpoint, up to 30 URLs per call on Free. Batch rather than looping one at a time.

## Emergency: prefix

Purge by prefix is **not available on Free** (Enterprise only). On Free the equivalent is to
enumerate the known public URLs for the affected objects and purge them as files. If the set is
unknown, fall back to hostname purge below.

## Emergency: hostname

```
{"hosts": ["api.rorasocial.com"]}
```

Drops every cached entry for the API hostname. Since only `/media/v1/o/*` is cacheable, blast
radius is public media only. Acceptable in an incident.

## Last resort: purge everything

```
{"purge_everything": true}
```

Do not use routinely. It is never required for a media-removal problem.

## Invalidation strategy, and why the TTLs are safe

Rora's public object keys are minted `<timestamp>-<uuid><ext>`, so **replacing** media produces a
new key, a new reference, and therefore a new URL. Replacement needs no purge at all — the old
URL simply stops being referenced.

**Removal** (delete / moderation / owner takedown / visibility change) is the case that needs
purge, because the old URL stays valid at the edge after the origin stops serving it. Two
regimes, decided by the gateway's own headers:

| URL shape | Cache-Control | Max stale window without purge |
|---|---|---|
| `?v=` present | `public, max-age=31536000, immutable` | **one year — purge is mandatory** |
| no `?v=` | `public, max-age=300, stale-while-revalidate=86400` | 5 min fresh, up to 24 h stale-while-revalidate |

So: for versioned URLs, purge-by-URL is **required** on removal, not optional. For unversioned
URLs the exposure is bounded and short even if a purge is missed.

## Automatic purge hook — requirements when it is built

1. Fires **after** the DB transaction commits, never inside it.
2. Computes every public Media Gateway URL for the object (both bare and `?v=` forms if both
   have been served).
3. Failure is logged and observable, and retried; it does not restore content at origin and does
   not fail the moderation action.
4. Logs the media reference/id, outcome and timestamp — **never the token**.
