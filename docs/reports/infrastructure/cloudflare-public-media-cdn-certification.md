# Cloudflare Public Media CDN — Certification Attempt

Date: 2026-09-01
Executor: Claude Opus
Brief: `docs/parking.md` (Public Media CDN + Cache Safety + Benchmark Certification)

Managed Supabase remains production primary. No cutover occurred. No Cloudflare configuration
was mutated. No paid Cloudflare product was enabled.

---

## Executive Summary

**Verdict: NOT GREEN — blocked at two gates, one of which the brief did not anticipate.**

The §0 wait gate **passes**: the Cloudflare zone is active, nameservers are Cloudflare, the
proxy contract is exactly as intended, and the real API works through Cloudflare with
`CF-Cache-Status: DYNAMIC` on every request. TLS is ready for Full (strict). All of that is
proven below.

What stops the phase is not Cloudflare:

**Gate 1 — the Media Gateway is not deployed.** `GET /media/v1/o/<valid signed reference>`
returns **404** in production. `backend-logic/mediaArch/` is **untracked in git**, and
`mountMediaGateway` appears **zero times** in the committed `server.js` that production is
running. The route these cache rules exist to serve does not exist. Applying them today would be
harmless and would cache nothing.

A consequence worth stating plainly: **public media is not served through Rora's origin at all
right now.** Production rows store direct Storage URLs and, with the projection undeployed, that
is what the API hands browsers — so browser/provider containment is **not** currently intact in
production, even though the frontend bundle is clean.

**Gate 2 — `CREDENTIAL_GATE`.** No Cloudflare API token exists in any checked location, so the
cache rules, SSL mode and Tiered Cache cannot be set and purge cannot be proven. Exact minimum
permissions are listed below.

Everything that could be done without mutating Cloudflare has been done, and the complete
configuration is committed as repository artifacts so that applying it is mechanical once both
gates clear.

**Also found, unrelated to Cloudflare but production-affecting:** `GET /health` returns **503**,
`{"status":"degraded","checks":{"sessionStore":"unhealthy"}}`. The session store is down because
Railway's `DATABASE_URL` password is stale — the same finding raised earlier in this program,
now confirmed as an active production degradation.

---

## 1. Activation / Nameserver Proof (§0)

| Check | Result |
|---|---|
| Authoritative NS via Cloudflare resolver | `hazel.ns.cloudflare.com`, `isaac.ns.cloudflare.com` |
| Authoritative NS via Google resolver | identical |
| Registrar propagation | **complete** |
| `api.rorasocial.com` proxied | **yes** — resolves to `104.21.60.116`, `172.67.196.34` (Cloudflare anycast) |
| Live responses carry Cloudflare | `server: cloudflare`, `cf-ray` present |

Zone status was corroborated by external resolution and by Cloudflare actually serving the
hostname. It could **not** be read from the Cloudflare API — that needs the token (Gate 2). The
brief asked for both; one half is unavailable and is recorded as such rather than asserted.

## 2. DNS / Proxy State (§6)

| Name | Target | Proxy | Matches intent |
|---|---|---|---|
| `rorasocial.com` | `216.198.79.1` (Vercel) | DNS-only | yes |
| `www.rorasocial.com` | `…vercel-dns-017.com` + Vercel A | DNS-only | yes |
| `api.rorasocial.com` | Cloudflare anycast → `necap9ra.up.railway.app` | **Proxied** | yes |
| `_dmarc.rorasocial.com` | `v=DMARC1; p=none;` | DNS-only | yes |
| `resend._domainkey…` | DKIM `p=MIGfMA0…` | DNS-only | yes |

**Discrepancy to report, per §6:** there are **no MX records and no apex TXT/SPF record**. Only
DMARC (`p=none`) and the Resend DKIM key exist. Nothing was altered — flagged because a domain
sending through Resend with no SPF and `p=none` is weaker than it looks, and because the brief
asked for mail records to be reported before mutation.

Railway reports the custom domain as `DNS_RECORD_STATUS_REQUIRES_UPDATE` with `current` empty.
That is expected and not a fault: Cloudflare's proxy hides the CNAME from Railway's verifier. The
origin is demonstrably correct because the API serves 200 through it.

## 3. Credential Model (§5) — CREDENTIAL_GATE

No Cloudflare credential found. Checked: `backend-logic/.env`, the process environment,
`~/.cloudflare`, `~/.cf`, `~/.env`.

**Configuration token** — short-lived, scoped to `rorasocial.com`:

| Permission | Needed for |
|---|---|
| Zone → Zone → **Read** | read zone id and status |
| Zone → DNS → **Read** | verify the proxy contract (Write deliberately **not** requested) |
| Zone → Cache Rules → **Edit** | create the two cache rules |
| Zone → Zone Settings → **Edit** | set Full (strict); enable Tiered Cache |
| Zone → Cache Purge → **Purge** | prove invalidation in the MISS→HIT→purge→MISS cycle |

**Runtime purge token** — separate, Railway server-side secret only:

| Permission | Scope |
|---|---|
| Zone → Cache Purge → **Purge** | `rorasocial.com` only |

Never the Global API Key. The configuration token must not be reused at runtime. Neither belongs
in Git, Vercel, the frontend, the VPS, or logs.

## 4. SSL/TLS (§8)

Origin verified directly, which is the check that decides whether Full (strict) is safe:

```
necap9ra.up.railway.app
  authorized : true
  subject CN : *.up.railway.app
  SANs       : DNS:*.up.railway.app, DNS:up.railway.app
  issuer     : Let's Encrypt
  valid      : 2026-07-29 -> 2026-10-27
```

Publicly trusted, unexpired, matches the hostname Cloudflare connects to. **Full (strict) is
safe and is the target.** No Cloudflare Origin CA certificate is needed on Railway. Flexible must
never be used.

The zone's *current* mode is unknown — reading it needs the token. Setting it is a Gate-2 action.

## 5. Pre-Rule API Baseline (§7)

| Request | Status | TTFB | `CF-Cache-Status` |
|---|---|---|---|
| `GET /` | **200** | 961 ms (cold), later ~300 ms | DYNAMIC |
| `GET /health` | **503** (app-level, see §14) | 1630 ms | DYNAMIC |
| `GET /healthz`, `/api/health`, `/rora/realtime` | 404 | — | DYNAMIC |
| `GET https://rorasocial.com/` (Vercel, DNS-only) | 200 | 339 ms | n/a — `server: Vercel`, no `cf-ray` |

No redirect loop. No Cloudflare 52x. Proxying did not break the API. The apex correctly does
**not** traverse Cloudflare.

## 6. Media Gateway Recon (§9)

Read from the implementation, not assumed:

```
GET  /media/v1/o/<opaque-reference>[?v=<version>][&dl=1]
HEAD /media/v1/o/<opaque-reference>
```

`MEDIA_PUBLIC_OBJECT_PATH = "/media/v1/o"`. References are opaque, signed for integrity (not
confidentiality), and carry a real file extension. Streaming, Range, HEAD, `If-None-Match`,
`If-Modified-Since` → 304, and strict Storage URL parsing are all implemented.

The gateway is mounted **before** the cookie/session/CSRF stack, deliberately, so a public image
never costs a session-store round trip — which is also why public media responses carry no
`Set-Cookie`.

## 7. Public vs Private Route Classification (§9)

| Class | Route | Cacheable |
|---|---|---|
| Public media | `GET|HEAD /media/v1/o/*` | **yes — the only exception** |
| Private/authenticated media | separate routes | no |
| Channel Hub attachments | private bucket routes | no |
| Resource Core private | private bucket routes | no |
| Everything else on the hostname | API/JSON/session/SSE/admin | no |

## 8. Cache Rules / Ordering (§10, §11, §34)

Committed at `infra/cloudflare/cache-rules.json`, not applied.

```
1. "Rora API — Default Bypass"
   (http.host eq "api.rorasocial.com")
   -> set_cache_settings { cache: false }

2. "Rora Public Media — CDN Cache"
   (http.host eq "api.rorasocial.com"
    and starts_with(http.request.uri.path, "/media/v1/o/")
    and (http.request.method eq "GET" or http.request.method eq "HEAD"))
   -> set_cache_settings { cache: true,
                           edge_ttl: respect_origin,
                           browser_ttl: respect_origin }
```

Order is the design: Cloudflare stacks cache rules and the last match wins for a conflicting
setting, so rule 2 must follow rule 1.

**Rule 1 is not redundant with Cloudflare's defaults, and this is the sharpest reason for it.**
The default heuristic keys off the URL's file extension — and Rora media references **end in a
real extension** (`.jpg`, `.png`), because `mediaReference.js` appends one. Any private or
authenticated route that ever grows an extension would become cache-eligible by default. The
explicit hostname bypass removes that entire class of accident and covers routes not yet written.

## 9. Cache Key (§12)

Cloudflare default, unchanged. It already includes the query string, which is exactly what keeps
`?v=` variants and `?dl=1` (a different `Content-Disposition`) from colliding, and keeps
purge-by-URL semantics obvious. No Ignore Query String, no cookie/header/device key.

## 10. Origin Cache Headers (§13)

The origin already owns the contract, which is why both TTLs are `respect_origin` rather than
numbers invented here:

| Case | `Cache-Control` |
|---|---|
| public, `?v=` present | `public, max-age=31536000, immutable` |
| public, no `?v=` | `public, max-age=300, stale-while-revalidate=86400` |
| private | `private, no-store, max-age=0, must-revalidate` + `Vary: Cookie` |

The gateway's own comment explains the split: public object keys are minted
`<timestamp>-<uuid><ext>`, so replacing an image yields a new key and a new URL — but a few
contracts reuse a stable key and bump `?v=`, so **versioning, not the bucket, decides the
policy**. That reasoning is sound and no change is proposed.

## 11. Cacheability Guards (§14) — by construction, not yet by measurement

| Guard | Status |
|---|---|
| no `Set-Cookie` on public media | satisfied by design — mounted before the cookie stack |
| does not vary by user identity | satisfied by design — no auth on the public route |
| same URL → same bytes while valid | satisfied by design — signed reference names the object |
| private responses stay `no-store` + `Vary: Cookie` | present in the contract |

**Not measured**, because the route 404s in production (Gate 1). These are read from the
implementation and must be re-proven against live responses once deployed.

## 12. Invalidation / Purge Strategy (§15, §16)

Runbook at `infra/cloudflare/purge-runbook.md`.

Rora is close to the brief's **preferred case**: new bytes produce a new key and therefore a new
URL, so replacement needs no purge. Removal is the case that needs it:

| URL shape | Max stale window without purge |
|---|---|
| `?v=` present (`immutable, max-age=1y`) | **one year — purge is mandatory on removal** |
| no `?v=` | 5 min fresh, up to 24 h `stale-while-revalidate` |

Purge-by-prefix is Enterprise-only; on Free the fallbacks are file list (≤30 URLs/call) then
hostname purge. Purge-everything is not needed for a media-removal problem.

An automatic hook is specified in the runbook but **not implemented** — it would be premature
before the gateway ships. Requirements recorded: fire after commit, never inside the transaction;
compute every public URL form; log reference/outcome/timestamp but never the token; failure is
observable and retried and never blocks the moderation action.

## 13. Tiered Cache (§17)

Not evaluated. It is explicitly gated on basic MISS/HIT correctness being GREEN first, which
Gate 1 prevents. Available on Free; no paid add-on. **Cache Reserve was not enabled**, as
instructed.

## 14. API Bypass Proof (§18) and Private Cache Safety (§28)

Repeated identical requests to `/health` across three attempts:

```
attempt 1  HTTP 503  cf-cache-status=DYNAMIC  age=-
attempt 2  HTTP 503  cf-cache-status=DYNAMIC  age=-
attempt 3  HTTP 503  cf-cache-status=DYNAMIC  age=-
```

Every API path probed (`/`, `/health`, `/healthz`, `/api/health`, `/rora/realtime`,
`/media/v1/o/…`) returned `DYNAMIC` or `BYPASS`. **No shared HIT was observed on any route.**

This is the pre-rule baseline. Full private-vs-authenticated cache-safety testing — same route
unauthenticated, authenticated, and from a second cookie context — requires the rules to be live
and the gateway deployed, and is deferred to the post-gate pass.

**The 503 is Rora's own health endpoint, not Cloudflare:**

```json
{"status":"degraded",
 "checks":{"supabase":"healthy","sessionStore":"unhealthy","redis":"healthy"},
 "deployedSha":"87aaf188eaa48bfa8f18e886a0f554dba5de7ad8"}
```

`sessionStore: unhealthy` is the downstream effect of the stale Railway `DATABASE_URL` identified
earlier in this program. Supabase and Redis are healthy. This predates Cloudflare and is
unaffected by it, but it is an active production degradation and should not stay open.

## 15. MISS / HIT Benchmark (§20, §21, §29) — NOT RUN

Blocked by Gate 1. A signed public reference was minted with production's own secret and origin
and requested through Cloudflare:

```
GET /media/v1/o/MXxtfHNoZWxsL3Bvc3RzLzY3LzE3ODY5ODIwMTMzMDMt….jpg
  -> HTTP 404, 275 B, text/html, cf-cache-status=BYPASS, Set-Cookie PRESENT
```

The `Set-Cookie` is the tell: the request fell through to the general Express stack rather than
being handled by the media router, which is mounted ahead of the cookie middleware. Confirmed at
the source:

```
backend-logic/mediaArch/                  -> untracked (?? in git status)
mountMediaGateway in committed server.js  -> 0 occurrences
production deployedSha                    -> 87aaf188…
```

No temporary public fixtures were created. Doing so would have meant writing objects into the
**production** managed bucket to benchmark a route that cannot serve them.

§22 query variants, §23 HEAD, §24 Range/206, §25 conditional requests and §26 error caching are
all blocked for the same reason, and are specified in the artifacts so the post-gate pass is
mechanical.

## 16. Real API Regression (§27) — partial

Reachability, status codes and Cloudflare headers verified for public paths. Authenticated flows,
session lifecycle and SSE were **not** exercised: the session store is currently unhealthy, so a
session-dependent regression suite would be testing a known-broken subsystem and could not
distinguish a Cloudflare fault from the existing one. Deferred until the session store is
repaired.

## 17. Browser Containment (§19) — a real finding

The deployed frontend bundle is clean: no VPS IP, no `rora-data-vps`, no `tail3e8e6b.ts.net`, no
`data.rorasocial.com`, no `railway.internal`, no Tailnet address.

But containment at **runtime** is not intact, because the projection is not deployed. Production
rows carry raw Storage URLs and the API returns them unprojected:

```
rora_posts.media.visualMedia[0]
  = https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/…
```

So browsers fetch public media **directly from the managed Supabase Storage origin today**. The
Media Gateway was built to end exactly this, and shipping it is what closes both this finding and
Gate 1.

The unused `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` build constants are still present in the
bundle. Reported, not acted on — the brief says not to let that block CDN work, and it was not
delegated to this session.

## 18. Observability (§31)

Not configured — there is nothing to observe until media flows through the gateway. Once live,
the questions to answer are: HIT ratio on `/media/v1/o/*`, origin offload, unexpected
BYPASS/DYNAMIC, purge success rate, and — the one that matters most — whether any private route
ever records a HIT. Cloudflare Free Cache Analytics covers the first four.

## 19. Rollback (§32)

Documented in `infra/cloudflare/README.md`. Nothing to roll back yet: no Cloudflare state was
mutated in this pass.

| Failure | Action |
|---|---|
| Cache-rule defect | Disable/remove rule 2, keep rule 1, purge affected URLs or hostname |
| Broader proxy defect | Set `api.rorasocial.com` to DNS-only — emergency only |

Nameservers stay at Cloudflare in both cases.

## 20. Repository Authority (§33)

| Artifact | Path |
|---|---|
| Rule definitions, expressions, order, rationale | `infra/cloudflare/cache-rules.json` |
| DNS/proxy contract, SSL mode, cache key, TTLs, gates, rollback | `infra/cloudflare/README.md` |
| Purge runbook and invalidation strategy | `infra/cloudflare/purge-runbook.md` |

No Cloudflare secret is in Git. No Cloudflare secret exists yet at all.

## 21. Remaining Pre-Cutover Items

1. **Ship the Media Gateway** — commit `backend-logic/mediaArch/` and the `server.js` mount, and
   set `RORA_PUBLIC_MEDIA_ORIGIN` explicitly on the `rora` service (it currently resolves via
   `BASE_URL`, which happens to be correct but is incidental). This closes Gate 1 and the
   containment finding together.
2. **Create the two Cloudflare tokens** with the permissions in §3.
3. **Repair the production session store** — rotate `DATABASE_URL` on `rora`,
   `adorable-analysis` and `builder`. `/health` is 503 today.
4. Remove `VITE_SUPABASE_*` from the Vercel build.
5. Add SPF, and consider moving DMARC beyond `p=none`.
6. Operator Tailnet SSH proof, then close public `:22` on the VPS.
7. Delete the candidate Railway services when the data-plane program closes.

## 22. Verdict

**NOT GREEN. Stopped at `CREDENTIAL_GATE`, and behind it a prior blocker the brief did not
anticipate: the Media Gateway is not deployed.**

Nothing about Cloudflare is wrong. The zone is active, the proxy contract is exactly as designed,
TLS is ready for Full (strict), the API is unaffected by proxying, and no route is being cached
that should not be. The CDN cannot be certified because the thing it is meant to accelerate does
not yet exist in production.

The correct order is: ship the Media Gateway → set `RORA_PUBLIC_MEDIA_ORIGIN` → issue the two
tokens → apply the committed rules → run the MISS/HIT/purge, HEAD, Range, query-variant, error
and cache-safety suites. Steps four and five are mechanical from the artifacts in
`infra/cloudflare/`.

No production cutover occurred. Managed Supabase remains primary.

## 23. Evidence Index

| Artifact | Path |
|---|---|
| Cloudflare configuration | `infra/cloudflare/` (README, cache-rules.json, purge-runbook.md) |
| Media Gateway contract | `backend-logic/mediaArch/mediaContract.js`, `mediaRouter.js`, `mediaReference.js` |
| Prior data-plane certification | `docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md` |

The production media-reference secret was read into memory to mint a test reference, written only
to a `0600` scratch file outside the repository, never printed, and shredded at the end of the
pass.
