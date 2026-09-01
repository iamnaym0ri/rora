# Cloudflare CDN for Rora public media

**Status: designed and ready, NOT APPLIED.** Two gates block application — see below.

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
| public, `?v=` present | `public, max-age=31536000, immutable` |
| public, no `?v=` | `public, max-age=300, stale-while-revalidate=86400` |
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

## GATE 1 — the Media Gateway is not deployed

`/media/v1/o/*` returns **404** in production, from the generic Express handler.

```
backend-logic/mediaArch/        -> untracked (?? in git status)
mountMediaGateway in committed server.js -> 0 occurrences
production deployedSha          -> 87aaf188…  (contains neither)
```

So the route these cache rules exist to serve **does not exist in production**, and applying them
today would cache nothing.

It also means public media is not currently served through Rora's origin at all. Production rows
store direct Storage URLs and, with the projection undeployed, that is what the API returns:

```
rora_posts.media.visualMedia[0]
  = https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/...
```

Applying cache rules is safe but pointless until the gateway ships. Ship it first.

## GATE 2 — no Cloudflare API token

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
