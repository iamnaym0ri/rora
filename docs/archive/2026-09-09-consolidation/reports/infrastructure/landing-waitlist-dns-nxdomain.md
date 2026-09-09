# `landing` and `waitlist` Are Unreachable — Missing DNS Records

**Date:** 2026-09-04
**Reported symptom:** `landing.rorasocial.com` and `waitlist.rorasocial.com` do not load, "even though Vercel says they work just fine."
**Scope:** DNS reachability only. No change was made — the fix is operator-held (§5).

**Verdict:** `CONFIRMED` · both hostnames return **NXDOMAIN**. The records were never created in the Cloudflare zone. This is not propagation, not a resolver fault, and **not Cloudflare interference**.

---

## 1. Measurement

Captured `2026-09-04T00:42:14Z`, against two independent public resolvers:

| Hostname | Cloudflare `1.1.1.1` | Google `8.8.8.8` | Answer |
|---|---|---|---|
| `landing.rorasocial.com` | **NXDOMAIN** | **NXDOMAIN** | — |
| `waitlist.rorasocial.com` | **NXDOMAIN** | **NXDOMAIN** | — |
| `rorasocial.com` | NOERROR | NOERROR | `216.198.79.1` (Vercel) |
| `www.rorasocial.com` | NOERROR | NOERROR | `6d0df3247e854f9a.vercel-dns-017.com` |

Both failing names return only an SOA in the authority section:

```
hazel.ns.cloudflare.com. dns.cloudflare.com. 2413857618 10000 2400 604800 1800
```

That SOA comes from the zone's own authoritative nameservers
(`hazel`/`isaac.ns.cloudflare.com`), so this is the authoritative answer, not a
cache artifact. Queried for both `A` and `CNAME`; NXDOMAIN for each.

There is also **no wildcard** — `*.rorasocial.com` is NXDOMAIN — so nothing
catches the two names by fallback.

The working comparison matters: apex serves **200 OK** and `www` serves a
**307 → apex**, both from Vercel, over the same zone and the same nameservers.
DNS for this domain is healthy. Two names are simply absent from it.

---

## 2. Corroboration from the repo

`infra/cloudflare/rollback-snapshot.json` (captured `2026-09-01T19:33:03Z`,
zone `d1343ab529fc97ee0f1281eca178a637`) enumerates the **complete** record set:

| # | Name | Type | Proxied |
|---|---|---|---|
| 1 | `rorasocial.com` | A → `216.198.79.1` | no |
| 2 | `www.rorasocial.com` | CNAME → `…vercel-dns-017.com` | no |
| 3 | `api.rorasocial.com` | CNAME → `necap9ra.up.railway.app` | **yes** |
| 4 | `send.rorasocial.com` | MX | no |
| 5 | `send.rorasocial.com` | TXT (SPF) | no |
| 6 | `_dmarc.rorasocial.com` | TXT | no |
| 7 | `resend._domainkey.rorasocial.com` | TXT | no |

Seven records. Neither subdomain appears. The snapshot is three days old and
predates the report, which rules out recent deletion — **the records have never
existed** for at least the life of that snapshot.

---

## 3. Root cause

Both apps exist and are real deliverables — `rora-landing/` and `rora-waitlist/`
are standalone Vite apps, and `rora-landing/README.md` names
`https://landing.rorasocial.com` as its intended origin. The build side is not
the problem.

The domains were attached in **Vercel**, but the corresponding records were never
added in **Cloudflare**.

This is a structural trap rather than an oversight. Vercel can auto-configure DNS
**only when it controls the nameservers**. This zone is authoritative on
Cloudflare, so Vercel has no write path into it: it can *display* the required
CNAME, but it cannot create it. The domain therefore sits in Vercel looking
attached while the zone stays untouched, and nothing reconciles the two.

### Why Vercel reports healthy

Vercel's deployment status reflects the build and the `*.vercel.app` origin — it
is independent of custom-domain DNS. A green deployment says nothing about
whether the custom hostname resolves. The unmet requirement surfaces only under
each project's **Settings → Domains**, which should be flagging the missing
record.

### What was ruled out

- **Cloudflare interference — no.** A Cloudflare-side fault presents as a record
  that *resolves* and then misbehaves: proxy IPs (`104.x` / `172.67.x`) returning
  5xx, an SSL handshake failure, or a redirect loop. NXDOMAIN is the absence of a
  record, which is Cloudflare answering correctly.
- **Propagation — no.** Zone SOA TTL is 1800s and the snapshot is 3 days old.
- **Local/WSL resolver — no.** Reproduced identically on `1.1.1.1` and `8.8.8.8`.
- **Vercel domain verification — not the blocker.** No `_vercel` TXT exists, but
  that gate only applies once a record is present (§5, note 3).

---

## 4. Impact

Both public marketing origins have been dark for at least three days, and
silently: no error page, no 5xx, no alert — the hostnames simply do not exist.
Any inbound link, campaign, or QR code pointing at either has been failing at DNS
resolution, before reaching Vercel. Waitlist signups routed through
`waitlist.rorasocial.com` could not have been captured.

`backend-logic/waitlistRoute.js` is unaffected — the backend route is reachable
via `api.rorasocial.com`; only the public front door is missing.

---

## 5. Fix — operator action

Add two records in Cloudflare DNS for `rorasocial.com`:

```
CNAME   landing    <target from that project's Vercel Domains tab>    DNS only
CNAME   waitlist   <target from that project's Vercel Domains tab>    DNS only
```

Three things to get right:

1. **DNS-only (grey cloud), not proxied.** Apex and `www` are both DNS-only;
   `api` is the sole proxied record. `infra/cloudflare/README.md` §"DNS / proxy
   contract" documents Vercel hostnames as DNS-only. Proxying a Vercel origin
   risks cert and redirect faults — and the zone runs SSL mode `full`, **not**
   `full (strict)`, which makes that path less forgiving.
2. **Use each project's own CNAME target.** Vercel issues per-project targets
   (the main site's is `6d0df3247e854f9a.vercel-dns-017.com`); landing and
   waitlist will each have a different one. Do not copy `www`'s target.
3. **Watch for a verification TXT.** The zone has no `_vercel` TXT. If either
   domain is already claimed by another Vercel account or project, Vercel will
   require that record alongside the CNAME.

Propagation should be quick — the zone's negative-cache TTL is 1800s, so allow up
to ~30 minutes for the NXDOMAIN to clear from resolvers that already cached it.

**Not performed here.** No Cloudflare token is present in this environment, and
per `infra/cloudflare/README.md` the token used on 2026-09-01 was short-lived and
scoped to zone **DNS Read — explicitly not Write**. This is a dashboard change.

---

## 6. Verification after the change

```bash
for n in landing.rorasocial.com waitlist.rorasocial.com; do
  curl -sS -H 'accept: application/dns-json' \
    "https://dns.google/resolve?name=$n&type=A" | python3 -m json.tool | head -5
  curl -sS -o /dev/null -w "$n -> %{http_code} (%{remote_ip})\n" "https://$n"
done
```

Expect `"Status": 0` and a `200`. Anything still returning `Status: 3` means the
record did not save; a `200` from a `104.x`/`172.67.x` address means the record
was created **proxied** and should be switched to DNS-only per §5 note 1.

---

## 7. Follow-up worth considering

The zone has no reconciliation between what Vercel believes is attached and what
Cloudflare actually serves. This finding was only caught because the outage was
noticed by hand. `rollback-snapshot.json` already captures the zone's true record
set — a periodic check that every Vercel-attached hostname resolves would have
caught this in minutes rather than days.

Two adjacent items observed while reading the zone snapshot, neither related to
this outage and neither investigated: `min_tls_version` is **1.0**, and SSL mode
is **`full`** rather than `full (strict)`.
