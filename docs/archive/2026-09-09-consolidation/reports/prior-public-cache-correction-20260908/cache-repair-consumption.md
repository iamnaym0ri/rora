# Integrated media/cache disposition — September 8

Claude's pinned report is `claude-media-handoff-source.md`, from original checkout HEAD `de7cf71fb50dc9351d369a43a282b3df2981a909`. Its section 8 was read-only; section 10 subsequently implemented source changes and applied the inventory SQL. The previous investigation-only assessment is preserved in `prior-media-integration-20260908/`. The integrated source lives in this release checkout; no whole commit was cherry-picked and no application deployment occurred.

The inventory SQL is preserved byte-for-byte (SHA `b6b083b6a01c1bb689821624d149dc212f7a30150f20cfdae8bddb1d67980839`); it has no legal migration-ledger entry. Production now has 441 registrations, not 133. Exact bucket/key reconciliation is in `production-media-baseline.json`; current RPC outcomes are in `production-media-after.json`. Three separately reviewed compatible amendments are applied, without changing the original six migration identities. The durable invalidation transition remains pending the coordinated application cutover.

## One cache policy

| Route / audience | Origin response | Revocation rule |
|---|---|---|
| Viewer-specific owned/legacy delivery, user profile/post/board/DM media, public user-owned media and Resource Core public fallback | `private, no-store` | Current owner, audience, Verse, membership and moderation authorization; recheck before a Storage response or validating 304. A query version does not make user content stable. |
| Independent, nonpersonal stable asset with unexpired documented rights and explicit shared-cache review | Versioned: browser at most 300s, edge at most 3600s; unversioned: browser at most 60s, edge at most 300s. TTL also capped by review expiry. | Rights/public-delivery review required; no current production asset has one. Durable namespace invalidation on authority changes; controlled shared streaming duration and second purge handle in-flight refill. |
| Unreviewed independent asset or denied current audience | No bytes; private/no-store error | Existing public storage is not a permission grant. Invalid or absent review never defaults to public eligibility. |

The separate authenticated Resource/ChannelHub routes retain their own membership checks and private delivery. Desired configuration in `infra/cloudflare/cache-rules.json` respects the origin's audience policy; it is not evidence that effective production rules do so.

## Completion and retry behavior

`mediaInvalidation.js` uses a PostgreSQL generation/lease outbox plus removal steps for accounts, closed Main threads and resources. Authority-changing statements enqueue invalidation, including audience/private changes, membership/blocks, deactivation, moderation, review expiry updates and deletion. The namespace obligation is captured while references still exist. Main-thread/resource pointers remain until durable cleanup succeeds; the existing account task remains incomplete on Storage or purge failure.

Failed, timed-out or unconfigured purges remain actionable retries. Moderation's initial dispatch can fail without rolling back the restriction; the scheduler retries without another moderation event. The first accepted namespace purge begins a drain interval of at least 60 seconds. Shared streams are bounded to 30 seconds; a second accepted purge then clears possible refill. Lease/generation checks reject stale completion and changes during processing. Completed removal steps expire after 30 days; pending work is not erased by that clock. These local controls do not replace observing actual edge behavior.

Unit/HTTP tests cover GET, HEAD, Range, conditional requests, query/version/download variants, reauthorization before a possible 304, failure completion and retry. PostgreSQL proofs cover current private/public authorities. Four separate Node processes prove durable retry across restart with mocked provider transport and an explicitly accelerated synthetic drain clock. The actual edge refill race and real application-action matrix remain pending.

## Current permissions and the exact remaining live check

`combined-media-runtime-access.json` observes the main Railway backend's purge credential, correct zone and origin configuration. A single request with that actual credential against an empty, unique synthetic prefix succeeded (HTTP 200): `combined-media-purge-permission.json`. It touched no real object and changed no Cloudflare configuration. This proves that tested purge permission, not actual byte denial or the token's complete grant set. Inspection is separate: zone GET succeeds, cache rules/transform/Worker-route reads return 403. Other observed runtimes lack a purge token; they must receive separately scoped credentials before they execute removal work. The lifecycle scheduler remains disabled.

Claude retains Cloudflare configuration work. Obtain the effective rule/Worker/transform export and purge scope; confirm all canonical and transformed media hosts/paths, including any reviewed extra prefixes. At the owner-controlled matching-code cutover, warm harmless public fixtures and known-identical copies through each serving path. Revoke them through the real profile/post/resource/moderation/member/deactivation/closure actions. Test the exact warmed URLs and query/transform variants using GET, supported HEAD/Range and conditional requests; a denied object must not return old bytes or a validating 304. Exercise provider failure, process restart, the in-flight refill window and the second purge. Record actual POP/edge scope, timestamps and results. A reconstructed historical signed URL is not an exact replay when its original signature is missing.

With replacement authorized legacy and DM reads confirmed, close both the live raw-public Storage bypass and the retired managed Supabase public origin. Keep affected traffic controlled until original/copy denial is verified. The current `rora-media` bucket remains public; previously observed retired-origin HEAD 200 remains unresolved. No claim of full containment, erased copies or live end-to-end purge is made from the preparation here.

## Correct cache interpretation

A fresh cache hit may reuse an earlier origin authorization without running it again. A bounded TTL limits freshness, not proof of prompt revocation. A MISS or accepted purge request alone does not prove old bytes inaccessible. [Cloudflare cache responses](https://developers.cloudflare.com/cache/concepts/cache-responses/).

`immutable` concerns browser reuse; a long freshness lifetime explains prolonged edge reuse. Arbitrary `Vary: Origin, Range` does not establish a custom Cloudflare cache key; inspect actual rules before diagnosing its cause. Response changes do not recall received browser copies. [Origin Cache Control](https://developers.cloudflare.com/cache/concepts/cache-control/).

Single-file purge is supported with cache-key/request-property restrictions. Prefix purge currently permits 100 prefixes per request; this helper's batch of 30 is conservative. Prefixes omit query strings; transformed paths require explicit coverage. [Single-file purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/), [prefix purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge_by_prefix/).
