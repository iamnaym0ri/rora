"""Cloudflare API helper for the Rora zone.

Credential rules, enforced here rather than remembered:
  - the token is read in-process from backend-logic/.env and never returned,
    printed, logged, or placed in argv;
  - error bodies are surfaced as Cloudflare's own `errors` text only, because a
    raw body is the most likely place for a credential to be echoed back;
  - every call is scoped to the one zone this program owns.
"""
import json, sys, urllib.request, urllib.error
sys.path.insert(0, "infra/tools")
import safe_diag as sd

BASE = "https://api.cloudflare.com/client/v4"

def _token():
    for name in ("CLOUDFLARE_TOKEN", "CLOUDFLARE_API_TOKEN", "CF_API_TOKEN"):
        try:
            return sd.env_secret(name, env_path="backend-logic/.env")
        except KeyError:
            continue
    raise SystemExit("CREDENTIAL_GATE: no Cloudflare token found")

def call(path, method="GET", payload=None):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode() if payload is not None else None,
        method=method,
        headers={"Authorization": f"Bearer {_token()}",
                 "Content-Type": "application/json",
                 "User-Agent": "rora-infra-diag/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read() or "{}")
    except urllib.error.HTTPError as e:
        try:
            body = json.loads(e.read())
            msgs = "; ".join(f"{x.get('code')}:{x.get('message')}" for x in body.get("errors", []))
        except Exception:
            msgs = ""
        raise RuntimeError(f"HTTP {e.code} {path} -> {msgs[:300]}") from None

def zone_id(name="rorasocial.com"):
    d = call(f"/zones?name={name}")
    if not d.get("result"):
        raise SystemExit(f"zone {name} not visible to this token")
    return d["result"][0]["id"]
