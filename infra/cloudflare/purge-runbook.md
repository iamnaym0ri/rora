# Media purge and verification

This is the September 8 integrated procedure. Historical measurements remain in `docs/reports/legal-release-execution-2026-09-07/claude-media-handoff-source.md`; they do not establish today's effective rules.

The origin authorizer runs on an origin request. A fresh Cloudflare cache hit can reuse an earlier response without invoking it. Only explicitly reviewed, nonpersonal independent assets use shared caching. User content, resources and viewer-dependent delivery use `private, no-store`. Caps stay at browser 300 / edge 3,600 seconds for versioned reviewed assets, and browser 60 / edge 300 seconds otherwise. Review expiry can shorten them. There is no automatic TTL increase after deletion hooks are installed.

The main backend and every separately deployed removal executor need their own configured `CLOUDFLARE_PURGE_TOKEN` and `CLOUDFLARE_ZONE_ID=d1343ab529fc97ee0f1281eca178a637`. Keep the inspection credential separate. The main service's actual purge permission was tested on an empty synthetic prefix; that is not a byte-denial proof. Do not log tokens, media references, object keys or provider error bodies.

The durable database outbox records a namespace obligation in the transaction changing authority. It covers privacy changes, moderation, account closure/deactivation, membership, room/channel restrictions and source deletion. Namespace purging covers old signing keys, cosmetic suffixes and query variants even after a source pointer disappears. Review effective transforms/aliases and supply additional affected prefixes with `RORA_MEDIA_PURGE_EXTRA_PREFIXES`; do not guess them. Keep old direct Storage origins in the separate cutover closure inventory.

The worker claims a generation with a lease, requests a prefix purge, waits at least 60 seconds and requests a second purge. Shared origin streams are limited to 30 seconds, so a late fill from the first request is covered by the second pass. Failed, timed-out and unconfigured requests remain pending across process restarts. The API result is named `accepted`; durable processing is not an assertion that a live byte-denial test passed. Removal handlers retain their source pointers/checkpoints until required work succeeds.

Cloudflare documents up to 100 prefixes per request; the helper's batches of 30 are conservative. Prefix values contain host/path without scheme, query or fragment. Account for the post-transform path. Single-file purging is also supported; earlier observed failures do not prove it universally fails or that arbitrary `Vary: Origin, Range` automatically creates custom cache keys. See [prefix purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge_by_prefix/), [single-file purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/), and [origin cache control](https://developers.cloudflare.com/cache/concepts/cache-control/).

During the owner-controlled cutover:

1. Inspect effective cache rules, Workers, transforms and aliases. Confirm `private/no-store` and failures cannot be overridden with forced caching; preserve the reviewed public class. Deploy the matching code and outbox transition while affected traffic is held.
2. Purge the old media namespaces/actual transformed prefixes and verify old responses cannot survive with their previous long TTLs. Never infer this from new headers alone.
3. Warm permitted fixtures and identical copies. Record the actual issued URLs privately, their body digests, version/download/query-order variants and observed edge locations. Exercise the real post/privacy/moderation, resource, thread and account actions with synthetic users.
4. Test GET, supported HEAD/Range, If-None-Match and If-Modified-Since for those exact URLs after each action. A denial must not validate an old body with 304. Verify authorized DM recipients and members still receive their permitted bytes. A MISS, purge receipt or no longer visible post is insufficient.
5. Test a purge failure, restart and retry; record the initial and second-pass results. Verify the actual executors are running and alert on pending/error state.
6. Only with legitimate legacy/private delivery working, close both current raw public Storage and the retired managed Supabase route. Verify original and known-identical copies. Historical signed URLs that were not retained cannot be represented as exact replay tests.

A browser or recipient may already possess a copy. Changing headers or purging Cloudflare cannot recall it. Separate that limit from Rora-controlled delivery and physical backup/copy disposition. Keep affected traffic held if the actual byte-denial or origin-closure checks fail.
