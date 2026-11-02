#!/usr/bin/env python3
# PLATFORM-SWEEP release 2.2.3 deploy verification (server-verify-deploy exec server-mvzhspx0-mbyeh), read-only.
# Passive HTTP GETs only: through Cloudflare, and direct to the Railway edge for G-0 (curl --resolve). No cookie, no
# session, no write. Prints status codes, codes, booleans, ids and hashes only. Unauthenticated refusals use only the
# receipt's smoke ids (posts 3503/3504/3505, persona 378, Verse 293), which the smoke has since deleted.
import json, subprocess, sys, hashlib, re, socket
API = "https://api.rorasocial.com"
UA = "Mozilla/5.0 rora-release-2-2-3-verify"
TAG = "[sweep-test]"
def curl(url, resolve=None, follow=False):
    cmd = ["curl", "-sS", "-m", "40", "-A", UA, "-H", "accept: application/json", "-H", "origin: https://rorasocial.com", "-o", "-", "-w", "\n%{http_code} %{url_effective}"]
    if resolve: cmd += ["--resolve", resolve]
    if follow: cmd += ["-L"]
    out = subprocess.run(cmd + [url], capture_output=True, text=True).stdout
    body, _, tail = out.rpartition("\n")
    code, _, eff = tail.partition(" ")
    return int(code or 0), body, eff
def j(body):
    try: return json.loads(body)
    except Exception: return None
p = lambda *a: print(*a, flush=True)
edge = sorted({ai[4][0] for ai in socket.getaddrinfo("necap9ra.up.railway.app", 443, socket.AF_INET)})
p("railway edge (getaddrinfo necap9ra.up.railway.app):", edge)
for path in ["/health", "/rora/main/legal/catalog", "/rora/main/app/version-policy?platform=ios", "/rora/main/auth/signup/mode", "/rora/main/auth/providers"]:
    dc, db, _ = curl(API + path, resolve=f"api.rorasocial.com:443:{edge[0]}")
    cc, cb, _ = curl(API + path)
    dj = j(db) or {}
    p(f"G-0 {path} direct={dc} code={dj.get('code') if path!='/health' else dj.get('deployedSha')} cloudflare={cc}")
for plat in ["ios", "android"]:
    c, b, _ = curl(f"{API}/rora/main/app/version-policy?platform={plat}"); x = j(b) or {}
    p(f"version-policy {plat}: http={c}", {k: x.get(k) for k in ("minimumVersion", "updateRequired", "storeUrl")})
c, b, _ = curl(API + "/rora/main/auth/signup/mode"); x = j(b) or {}; p("signup/mode:", c, {k: x.get(k) for k in ("mode", "available")})
c, b, _ = curl(API + "/rora/main/auth/providers"); x = j(b) or {}; pv = x.get("providers") or {}; p("auth/providers:", c, {k: pv.get(k) for k in ("google", "discord", "apple")})
c, b, _ = curl(API + "/rora/main/legal/catalog"); cat = j(b) or {}
p("legal catalog http", c, "current", cat.get("current"))
up = cat.get("upcoming") or {}
p("legal catalog upcoming", {k: up.get(k) for k in ("terms", "privacy", "path", "noticeIntervalDays", "publishedAt", "notifiedAt", "effectiveDate")})
json.dump(cat, open("legal-catalog.json", "w"), indent=1)
inn = cat.get("interimNotices") or {}
p("interim notices", list(inn) if isinstance(inn, dict) else [n.get("id") if isinstance(n, dict) else n for n in inn])
# Unauthenticated refusals, the receipt's smoke ids only
V, VT, PERSONA = 293, "aesthetic_club", 378
qs = f"verseType={VT}&verseId={V}"
for pid in (3503, 3504, 3505):
    routes = {"focus": f"/verses/feed/item?postId={pid}&{qs}", "profileList": f"/verses/users/subacc/{PERSONA}/posts?{qs}", "watch": f"/verses/posts/{pid}/watch?{qs}",
              "comments": f"/verses/posts/{pid}/comments?{qs}", "overview": f"/rora/main/overview/subaccount/{PERSONA}/content?contentType=posts", "pool": f"/verses/posts?{qs}",
              "aestheticGet": f"/verses/aesthetic/posts/get?postId={pid}&{qs}", "shareResolver": f"/api/share/resolve/verse-post/{pid}"}
    res = {}
    for name, path in routes.items():
        c, b, _ = curl(API + path); x = j(b) or {}
        res[name] = {"http": c, "code": x.get("code"), "leaks": TAG in b or bool(re.search(r'"%d"|:%d[,}]' % (pid, pid), b))}
    p(f"unauthenticated post {pid}:", json.dumps(res))
