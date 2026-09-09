# Cloudflare Public Media CDN — Certification

Date: 2026-09-01
Executor: Claude Opus
Brief: `docs/parking.md` (Final Recursive Cloudflare Closure)

This report is the single authoritative state of the Cloudflare lane. It supersedes the three
earlier same-day runs, whose blocked/partial states are summarised as history in §16 rather than
left scattered through the text.

Managed Supabase remains production primary. No database cutover occurred. No paid Cloudflare
product was enabled. No application source was modified and no deployment was triggered.

---

## Executive Summary

**CLOUDFLARE_CDN_GREEN.**

The public delivery layer is configured, hardened, and certified against its own production
contract. Every criterion in the closure brief passes, and the one previously open item —
invalidation — closed better than expected.

| Setting | Final state |
|---|---|
| SSL/TLS mode | **Full (strict)** |
| Browser Cache TTL | **Respect Existing Headers** |
| Minimum TLS | **1.2** |
| Always Use HTTPS | **on** |
| Tiered Cache | **on** (Free, no paid add-on) |
| Cache rules | **2, correct order, live** |

Final focused regression: **25/25 pass**, including HTTP→HTTPS redirect with no loop, cold MISS →
warm HIT with byte-identical responses, HEAD, Range 206/416, conditional 304s, query-variant
isolation, and no shared cache HIT on any API or private route across three identity contexts.

**Invalidation is solved, and more precisely than the brief anticipated.** Exact-URL purge is
genuinely broken here — it returns `success: true` and evicts nothing, because public media
carries `Vary: Origin, Range`. A configuration-only repair is impossible on Free (`not entitled to
use the custom cache key override`). Rather than fall back to the hostname purge the brief was
prepared to accept, testing found that **purge by prefix works and is surgical**: using an
object's own path as the prefix evicted it at 4/4 colos while leaving a bystander object
untouched, and because it is a prefix it also covers every `?v=` and `?dl=1` variant in one call —
something exact-URL purge could not have done even if it worked.

**Certified invalidation primitive: purge by prefix on the object path.** No source change, no
deployment, and narrower than the accepted fallback.

---

## 1. Applied Configuration

| Item | Before | After | Verified |
|---|---|---|---|
| `ssl` | `full` | **`strict`** | health 200, no 525/526 |
| `browser_cache_ttl` | `14400` | **`0`** (respect origin) | origin `Cache-Control` now passes through byte-identical |
| `min_tls_version` | `1.0` | **`1.2`** | full suite re-run after change |
| `always_use_https` | `off` | **`on`** | `301` → `https://…`, follows to 200, no loop |
| `tiered_caching` | `off` | **`on`** | reads back `on`; Free plan |
| cache ruleset | none | **`2087d3c2ddd54493a76f5461f4c29ff7`** | rule effects measured, §3 |

Rollback state captured before any mutation: `infra/cloudflare/rollback-snapshot.json`.

## 2. Credential Model

| Property | Value |
|---|---|
| status | active |
| expires | 2026-09-02T23:59:59Z |
| zone scope | **`rorasocial.com` only** — the token sees exactly one zone |
| permissions exercised | Zone Read, DNS Read, Zone Settings Read+Edit, Cache Rules Read+Edit, Cache Purge |

Read in-process from `backend-logic/.env` by `infra/tools/cf.py`, which never returns, prints or
logs it and surfaces only Cloudflare's own `errors` text on failure — a raw error body is the
likeliest place for a credential to be echoed back. Not in Git, not in this report. No Global API
Key was created or used.

Argo Smart Routing was not readable with this token (`HTTP 401`), which is itself a useful
confirmation that no paid routing product is reachable, let alone enabled.

**No runtime purge token was created and no automatic purge hook was implemented** — both
explicitly out of scope.

## 3. Cache Rules

```
1. Rora API — Default Bypass                       enabled
   (http.host eq "api.rorasocial.com")
   -> {"cache": false}

2. Rora Public Media — CDN Cache                   enabled
   (http.host eq "api.rorasocial.com"
    and starts_with(http.request.uri.path, "/media/v1/o/")
    and (http.request.method eq "GET" or http.request.method eq "HEAD"))
   -> {"cache": true, "edge_ttl": respect_origin, "browser_ttl": respect_origin}
```

Order is the design — Cloudflare stacks cache rules and the last match wins for a conflicting
setting, so rule 2 must follow rule 1.

**Rule 1 measurably changed behaviour.** Before it, an extension-shaped private path
(`/rora/main/settings.jpg`) returned `BYPASS`: Cloudflare had judged it cacheable by extension and
declined only because the origin happened to set a cookie. Safety rested on a cookie being
present. After the rule it returns `DYNAMIC` — not cacheable at all. A future private route
returning 200 with a file extension and no cookie is now covered.

## 4. Origin Cache Headers

`browser_cache_ttl` was `14400`, overriding the origin. It is now `0`, and the origin owns the
contract end to end. Measured at the true origin (`rora-production-94a0.up.railway.app`, bypassing
Cloudflare) and at the edge, same object, same moment:

| Request | Origin | Edge | |
|---|---|---|---|
| bare | `public, max-age=300, stale-while-revalidate=86400` | identical | **MATCH** |
| `?v=3` | `public, max-age=31536000, immutable` | identical | **MATCH** |

This mattered beyond tidiness: the previous 4-hour value applied to every visitor's **browser**
cache, which no purge can reach.

## 5. Invalidation — certified

**Certified primitive: `{"prefixes": ["api.rorasocial.com/media/v1/o/<reference>.ext"]}`**

Full runbook: `infra/cloudflare/purge-runbook.md`.

### What works and what does not

| Method | API response | Actually evicted? |
|---|---|---|
| `files` (exact URL) | `success: true` | **NO** |
| `files` with `{"url":…,"headers":{"Origin":…}}` | `success: true` | **NO** |
| **`prefixes` (object path)** | `success: true` | **YES — surgical** |
| `prefixes` (`/media/v1/o/`) | `success: true` | **YES** |
| `hosts` | `success: true` | **YES** |
| `purge_everything` | `success: true` | **YES** |

**`success: true` is not evidence.** Every method above returns it. This is the most transferable
finding in this pass, and it is why every claim here rests on `Age` rather than on the API
response.

### Surgical proof

Two objects warmed; only object A's path purged as a prefix; 45 s elapsed. An entry that was not
evicted reaches roughly `before + elapsed`:

```
target    ATL before= 50  expected~95  actual=  6   PURGED
target    BOS before= 48  expected~93  actual=  6   PURGED
target    DFW before= 47  expected~92  actual=  3   PURGED
target    MIA before= 47  expected~92  actual=  5   PURGED
bystander ATL before= 27  expected~72  actual= 90   untouched
bystander MIA before= 26  expected~71  actual= 95   untouched
```

Target evicted at 4/4 colos; bystander untouched at 2/2. **Surgical.**

### Certified lifecycle

```
warm HIT (age=50, ATL)  ->  prefix purge  ->  MISS (MIA)  ->  HIT (ATL)
bytes identical throughout: sha 5f5e4cc5a66a0a8c
```

### Why exact-URL purge fails, and why it was not "fixed"

Public media carries `Vary: Origin, Range`. Cloudflare's single-file purge cannot resolve which
cached variant to evict when a response varies beyond the `Accept-Encoding` it handles internally.

A configuration-only repair was attempted first, as the brief directed, and is **not available on
this plan**: excluding `Origin` from the cache key returns `not entitled to use the custom cache
key override`, and naming the header explicitly returns `forbidden header`. The committed rules
were restored unchanged.

Removing `Vary: Origin` from application source would fix single-file purge, but it is a CORS
correctness header, the change would require a deployment plus a full CORS/Range regression, and
prefix purge already solves the problem **better** — one call per object covers every query
variant, where exact-URL purge would need one call each. It was deliberately left in place.

### Deletion semantics — stated precisely

**A purge can** evict Cloudflare's edge copies. Once the source object or its access is removed
and a prefix purge completes, a new network request cannot recover the deleted bytes from
Cloudflare.

**A purge cannot** revoke bytes already in a visitor's browser cache, already downloaded, or
otherwise copied. This is most pronounced for versioned `?v=` media, which the gateway marks
`immutable, max-age=31536000` — a browser that already fetched it may hold it for a year. That is
a property of the browser cache and is unaffected by which edge-purge method is used.

**No claim is made that CDN purge erases client-side copies.** If bytes must become
unrecoverable, the object key must change (Rora already does this on replacement) or access must
be revoked at the origin.

## 6. Zone Hardening

| Finding | Action | Verification |
|---|---|---|
| `min_tls_version = 1.0` | raised to **1.2** | full 25/25 suite re-run after the change; API and media healthy |
| `always_use_https = off` | enabled | `http://…/health` → **301** → `https://…`, follows to **200**, no loop |

Both are safe here: every Rora client is a modern browser or a Node runtime, all of which
negotiate TLS 1.2+. Always Use HTTPS can only affect **proxied** hosts, and `api.rorasocial.com`
is the only proxied record — the apex and `www` are DNS-only to Vercel and never traverse
Cloudflare, so they are structurally unaffected. No DNS or mail record was modified.

## 7. Final Regression — 25/25

| Group | Result |
|---|---|
| HTTP → HTTPS redirect, no loop | PASS (301 → 200) |
| `/health` 200, all checks healthy | PASS (`supabase`, `sessionStore`, `redis`) |
| no 525/526 | PASS |
| cold MISS → warm HIT, bytes identical | PASS (278 ms → 57 ms) |
| `Cache-Control` matches origin (both policies) | PASS |
| `?v=` isolated cache key | PASS |
| HEAD: no body, correct length | PASS |
| Range 206 first/middle/final, byte-exact | PASS |
| out-of-range → 416 | PASS |
| `If-None-Match` / `If-Modified-Since` → 304 | PASS |
| `?dl=1` attachment disposition, same bytes | PASS |
| never shared HIT: API root, health, private (unauth/cookie/bearer), ext-shaped private, internal | PASS — all `DYNAMIC` |

## 8. Private Cache Safety

Every API and private route returned `DYNAMIC` on three consecutive identical requests, under
unauthenticated, forged-cookie and forged-bearer contexts. **No private, authenticated or
user-specific response has ever produced a shared cache HIT** in any run of this program.

Authenticated session lifecycle through Cloudflare — CSRF, login, session read/touch,
authenticated requests, logout, fresh login — was proven separately by Codex and is not duplicated
here.

## 9. Observability

Rule-driven state now exists and is observable in Cloudflare's Free Cache Analytics: HIT ratio and
MISS rate on `/media/v1/o/*`, origin offload, and unexpected `BYPASS`/`DYNAMIC`.

The one question analytics cannot answer directly is the one that matters most — **private-route
HIT count must be zero**. It is asserted here by direct measurement (§8) and should be re-asserted
by the same probe whenever cache rules change. Purge success must be verified by `Age`, never by
the API response.

## 10. Rollback

| Failure | Action |
|---|---|
| Cache-rule defect | Disable/remove rule 2, keep rule 1, prefix-purge `/media/v1/o/` |
| Broader proxy defect | Set `api.rorasocial.com` to DNS-only — emergency only |
| Setting regression | Values restored from `infra/cloudflare/rollback-snapshot.json` |

Nameservers stay at Cloudflare in every case; moving them back is never the right response to a
cache-rule mistake.

## 11. DNS / Proxy Contract (unchanged, re-confirmed)

| Name | Target | Proxy |
|---|---|---|
| `rorasocial.com` | Vercel `216.198.79.1` | DNS-only |
| `www.rorasocial.com` | `…vercel-dns-017.com` | DNS-only |
| `api.rorasocial.com` | `necap9ra.up.railway.app` | **Proxied** |
| `send.rorasocial.com` | MX `feedback-smtp.us-east-1.amazonses.com`, SPF | DNS-only |
| `_dmarc`, `resend._domainkey` | TXT | DNS-only |

No DNS or mail record was modified in any pass.

## 12. Browser Containment — Cloudflare scope only

The deployed frontend bundle is clean: no managed Supabase origin, no anon JWT, no VPS IP or name,
no Tailnet suffix, no `data.rorasocial.com`, no `railway.internal`, no bridge names. Media URLs
are opaque `https://api.rorasocial.com/media/v1/o/…` references and Cloudflare adds only its own
`CF-Ray`.

**Scope note, stated deliberately:** Codex found legacy application response families still
emitting raw managed-Storage URLs. Those are application projection defects, already fixed in
pending local commits, and are **not** Cloudflare configuration defects — Cloudflare GREEN does
not depend on them. **Overall Rora browser containment is therefore not yet GREEN** and should not
be claimed as such until those fixes are pushed and re-verified.

## 13. Boundaries Respected

Not done, by instruction: no Codex commits pushed; `RORA_REALTIME_ENABLED` untouched;
`RORA_PUBLIC_MEDIA_ORIGIN` unchanged; Discovery ranking untouched; no Railway DB endpoint changed;
no OVH production authority touched; no paid Cloudflare product created; no permanent runtime
purge token; no automatic purge hook; no unrelated application source modified.

`purge_everything` was used **twice, as a diagnostic**, to establish that the purge mechanism and
token worked at all before concluding that file purge specifically did not. Blast radius was
public media only, since nothing else on the zone is cacheable.

## 14. Remaining Items — outside the Cloudflare lane

1. **Codex's pending application fixes** (legacy raw-Storage URL projections) — operator will
   push; overall containment re-verification follows.
2. **`RORA_PUBLIC_MEDIA_ORIGIN` is unset** — the projection works only because `BASE_URL` equals
   `https://api.rorasocial.com`. Deliberately not changed here; worth setting explicitly so a
   future `BASE_URL` change cannot silently un-project every image.
3. **The configuration token expires 2026-09-02.** Nothing depends on it at runtime.
4. 5 MiB / 40 MiB edge benchmarks absent — production public media tops out at 2.45 MiB.
5. Carried from earlier phases: operator Tailnet SSH proof then close VPS `:22`; delete the
   candidate Railway services.

## 15. Verdict

**CLOUDFLARE_CDN_GREEN**

| Criterion | State |
|---|---|
| Full (strict) | **GREEN** |
| Browser TTL respects origin | **GREEN** |
| API-wide bypass | **GREEN** |
| public-media cache rule | **GREEN** |
| Tiered Cache | **GREEN** |
| MISS/HIT | **GREEN** |
| HEAD / Range / conditional / query semantics | **GREEN** |
| private shared-cache safety | **GREEN** |
| a reliable invalidation primitive is certified | **GREEN** — prefix purge, surgical, live-proven |
| report/runbook internally consistent | **GREEN** |
| safe zone hardening resolved or justified | **GREEN** — TLS 1.2, Always Use HTTPS |
| no paid feature enabled | **GREEN** |
| no DB cutover | **GREEN** |

The public delivery layer is ready. Stopping before the managed-Supabase → OVH cutover.

## 16. History (for context; not current state)

Three earlier runs the same day, superseded by this one:

1. **Blocked at two gates** — the Media Gateway was untracked and undeployed, so `/media/v1/o/`
   returned 404 and public media was still served directly from managed Supabase Storage; and no
   Cloudflare token existed.
2. **Gate 1 closed** by the operator's deployment. Cloudflare was found to be caching public media
   already via its default extension heuristic, which allowed the lifecycle, HEAD, Range,
   conditional and query-variant suites to run before any rule existed. Found that Cloudflare was
   rewriting the origin's `max-age=300` to `14400`.
3. **Token-gated closure** — settings and rules applied; exact-URL purge found to return
   `success: true` while evicting nothing.

Every figure in §1–§15 above is from the current configuration. Historical values appear only in
the before/after columns and are labelled as such.

## 17. Evidence Index

| Artifact | Path |
|---|---|
| Rule definitions, expressions, order, rationale | `infra/cloudflare/cache-rules.json` |
| DNS/proxy contract, SSL, cache key, TTLs, rollback | `infra/cloudflare/README.md` |
| Purge runbook, certified primitive, proof method | `infra/cloudflare/purge-runbook.md` |
| Pre-mutation rollback state | `infra/cloudflare/rollback-snapshot.json` |
| Cloudflare API helper (credential-safe) | `infra/tools/cf.py` |
| Media Gateway contract | `backend-logic/mediaArch/` |
| Private data-plane certification | `docs/reports/infrastructure/vps-direct-tailnet-bind-certification.md` |
