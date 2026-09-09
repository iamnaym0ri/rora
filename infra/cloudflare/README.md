> September 8 integration: the current audience policy and execution procedure are in [purge-runbook.md](purge-runbook.md). The desired rule JSON now respects that policy. Historical measurements below are retained as observations, not current targets or evidence of effective configuration. Cache/transform/Worker inspection still needs access.

# Cloudflare CDN for Rora public media

**Status: APPLIED and CERTIFIED 2026-09-01 — CLOUDFLARE_CDN_GREEN.** SSL/TLS Full (strict),
Browser Cache TTL respects origin, both cache rules live, Tiered Cache on, minimum TLS 1.2,
Always Use HTTPS on. Final regression 25/25.

Invalidation: **purge by PREFIX on the object path** is the certified primitive — surgical and
live-proven. Exact-URL (`files`) purge returns `success: true` and evicts nothing; see
`purge-runbook.md` for the measurement and the reason.

## DNS / proxy contract (measured 2026-09-01, correct as-is)

| Name | Target | Proxy |
|---|---|---|
| `rorasocial.com` | Vercel (`216.198.79.1`) | **DNS-only** |
| `www.rorasocial.com` | Vercel (`…vercel-dns-017.com`) | **DNS-only** |
| `api.rorasocial.com` | Railway (`necap9ra.up.railway.app`) | **Proxied** |
| `_dmarc`, `resend._domainkey` | TXT | DNS-only |

Authoritative NS: `hazel.ns.cloudflare.com`, `isaac.ns.cloudflare.com` — confirmed from two
independent public resolvers. There are no MX or apex TXT/SPF records; only DMARC and the Resend
DKIM key exist.

Cloudflare's origin is `https://api.rorasocial.com` only. It never learns the OVH VPS, Tailscale,
PostgreSQL, Supavisor, the Storage origin, Railway-private bridge names, or private DNS.

## SSL/TLS

Target **Full (strict)**. Verified safe: the Railway origin `necap9ra.up.railway.app` presents a
publicly trusted Let's Encrypt certificate for `*.up.railway.app`, `authorized: true`, valid to
2026-10-27. No Cloudflare Origin CA certificate is needed. Never use Flexible.

The zone's current mode could not be read — that needs the API token (gate 2).

## Cache rules

See `cache-rules.json`. Two rules, and **the order is the design**:

1. `Rora API — Default Bypass` — everything on the API hostname is uncacheable.
2. `Rora Public Media — CDN Cache` — the single narrow exception, `GET|HEAD /media/v1/o/*`.

Cloudflare stacks cache rules and the last match wins for a conflicting setting, so rule 2 must
be ordered after rule 1 or the bypass would erase it.

Rule 1 is not redundant with Cloudflare's defaults. The default caching heuristic keys off the
URL's file extension, and Rora media references **end in a real extension** (`.jpg`, `.png` —
appended by `mediaReference.js`). Any private or authenticated route that ever grows an
extension would become eligible by default. The explicit bypass removes that class of accident
and covers routes nobody has written yet.

## Cache key

Cloudflare default, unchanged. It already includes the query string, which is what keeps `?v=`
variants and `?dl=1` (different `Content-Disposition`) from sharing an entry, and keeps
purge-by-URL semantics obvious. No Ignore Query String, no cookie/header/device key.

## Origin-owned cache headers

The gateway already owns this (`backend-logic/mediaArch/mediaContract.js`), which is why both
TTLs are `respect_origin` rather than fixed numbers:

| Case | `Cache-Control` |
|---|---|
| reviewed independent, `?v=` present | `public, max-age=300, s-maxage=3600` |
| reviewed independent, no `?v=` | `public, max-age=60, s-maxage=300` |
| user/resource/viewer-dependent content | `private, no-store, max-age=0, must-revalidate` |
| private | `private, no-store, max-age=0, must-revalidate` + `Vary: Cookie` |

The gateway is mounted **before** the cookie/session/CSRF stack, so public media responses carry
no `Set-Cookie` and do not vary by viewer — the §14 cacheability guards are satisfied by
construction rather than by stripping headers.

## Invalidation

See `purge-runbook.md`. Short version: replacement mints a new key and needs no purge; removal of
a `?v=` URL **requires** purge-by-URL because that URL is `immutable, max-age=1y`.

## Rollback

| Failure | Action |
|---|---|
| Cache-rule defect | Disable/remove rule 2, keep rule 1, purge affected URLs or the hostname |
| Broader Cloudflare proxy defect | Set `api.rorasocial.com` to **DNS-only** — emergency only |

Do **not** move nameservers back to Namecheap to undo a cache-rule mistake. Cloudflare can stay
authoritative for DNS while `api` is DNS-only.

Capture before mutating: DNS record state, existing rulesets, SSL/TLS mode, cache settings.

---

## GATE 1 — CLOSED 2026-09-01

The Media Gateway is deployed (`deployedSha 134814d5`) and serving real public media: 200,
correct type/length, ETag, `accept-ranges: bytes`, `CORP: cross-origin`, and **no `Set-Cookie`**.
Runtime projection is confirmed against a real production row — raw
`*.supabase.co/storage/v1/object/...` URLs are no longer browser-facing.

## REQUIRED ZONE SETTING — Browser Cache TTL

Measured 2026-09-01, same object, same moment:

| | `Cache-Control` |
|---|---|
| true origin (`rora-production-94a0.up.railway.app`) | `public, max-age=300, stale-while-revalidate=86400` |
| Cloudflare edge | `public, max-age=14400, stale-while-revalidate=86400` |

`14400` is in no Rora source file. It is the zone's **Browser Cache TTL** (4 h, the Free-plan
default when not *Respect Existing Headers*), overriding a shorter origin `max-age` while leaving
`immutable` untouched.

That converts a deliberately short **browser** TTL into a four-hour one, and a browser cache
cannot be purged — so a removal would stay visible to an already-visiting user for up to four
hours instead of five minutes. **Set Browser Cache TTL to *Respect Existing Headers*.** A Cache
Rule cannot substitute for this: the zone setting also applies to responses the rules do not match.

## WHY RULE 1 IS LOAD-BEARING (measured, not theoretical)

Cloudflare's default extension heuristic is already caching `/media/v1/o/*` with no rules applied.
Probing private paths that carry an extension:

```
/rora/main/settings          401/DYNAMIC     (no extension)
/rora/main/settings.jpg      404/BYPASS
/rora/main/posts/1.png       404/BYPASS
/health.css                  404/BYPASS
```

`BYPASS`, not `DYNAMIC` — Cloudflare considered them cacheable by extension and then declined only
because the origin attaches a `Set-Cookie`. Today's safety rests on a cookie being present. A
future private route returning 200 with a file extension and no cookie would be cacheable by
default. Rule 1 removes that dependency.

## GATE 2 — CLOSED 2026-09-01

A scoped, short-lived token (zone `rorasocial.com` only) was supplied and used. Applied:
`ssl=strict`, `browser_cache_ttl=0` (Respect Existing Headers), the two cache rules, and Tiered
Cache. Rollback state captured in `rollback-snapshot.json`.

### Original permission request, kept for reference

No Cloudflare credential exists in any checked location.

**Configuration token** (short-lived, scoped to `rorasocial.com`):

| Permission | Why |
|---|---|
| Zone → Zone → Read | read zone status/id |
| Zone → DNS → Read | verify the proxy contract (**not** Write) |
| Zone → Cache Rules → Edit | create the two rules |
| Zone → Zone Settings → Edit | set Full (strict), Tiered Cache |
| Zone → Cache Purge → Purge | prove invalidation |

**Runtime purge token** (separate, Railway secret only):

| Permission | Scope |
|---|---|
| Zone → Cache Purge → Purge | `rorasocial.com` only |

Never the Global API Key. The configuration token must not be reused at runtime, and neither
belongs in Git, Vercel, the frontend, the VPS, or logs.
