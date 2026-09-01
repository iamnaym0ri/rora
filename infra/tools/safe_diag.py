#!/usr/bin/env python3
"""Safe diagnostics for Railway and Tailscale.

This program has leaked and revoked the bridge auth key twice, both times the
same way: a diagnostic printed an API response body, and the body contained a
credential. Neither was a careless `echo $SECRET` — one was `railway add -v`
echoing its own input, the other was a 403 investigation that dumped a response
to find out why the call failed.

The lesson is that the dangerous act is *printing a response*, not *handling a
secret*. So this module makes the safe thing the easy thing:

    from safe_diag import railway, tailscale, redact

    variables("rora")            # -> names only, never values
    railway(query, vars)         # -> parsed JSON, and printing it is still your
                                 #    responsibility, so prefer the helpers
    print(redact(anything))      # -> credential-shaped text replaced in place

`redact` is the backstop. Anything printed by the hardening tooling goes through
it, so a value that reaches output despite the rules above is still not readable.

It is deliberately dependency-free and stdlib-only: a diagnostic helper that
needs installing is a diagnostic helper nobody uses under pressure.
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request

__all__ = ["redact", "railway", "tailscale", "variable_names", "env_secret"]

# ── Redaction ────────────────────────────────────────────────────────────────
# Ordered most-specific first. Each pattern keeps a short, non-reversible prefix
# so a human can still tell two different secrets apart in a log without being
# able to use either.

_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("tailscale-authkey", re.compile(r"tskey-[a-z]+-[A-Za-z0-9]+-[A-Za-z0-9]+")),
    ("tailscale-apikey",  re.compile(r"tskey-api-[A-Za-z0-9\-]+")),
    ("anthropic-key",     re.compile(r"sk-ant-[A-Za-z0-9_\-]{20,}")),
    ("openai-key",        re.compile(r"\bsk-[A-Za-z0-9]{32,}\b")),
    ("jwt",               re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}")),
    ("github-token",      re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}")),
    ("aws-key",           re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("slack-token",       re.compile(r"xox[abprs]-[A-Za-z0-9\-]{10,}")),
    # Credentials embedded in URLs — the shape that leaks DATABASE_URL.
    ("url-credential",    re.compile(r"(?P<scheme>[a-z][a-z0-9+.\-]*://)(?P<user>[^\s:/@]+):(?P<pw>[^\s@/]{4,})@")),
    ("railway-token",     re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b(?=.{0,40}(token|TOKEN))")),
]


def redact(value) -> str:
    """Replace every credential-shaped substring with a labelled placeholder.

    Accepts anything; dicts and lists are serialised first, because the usual
    accident is printing a parsed response rather than a raw one.
    """
    if not isinstance(value, str):
        try:
            value = json.dumps(value, default=str)
        except Exception:
            value = str(value)

    for label, pat in _PATTERNS:
        if label == "url-credential":
            value = pat.sub(lambda m: f"{m.group('scheme')}{m.group('user')}:<REDACTED:password>@", value)
        else:
            value = pat.sub(lambda m: f"<REDACTED:{label}:{m.group(0)[:8]}…>", value)

    # Anything still shaped like `SECRET=<long opaque run>` in KEY=VALUE output.
    value = re.sub(
        r"(?i)\b([A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)[A-Z0-9_]*)\s*[=:]\s*(\S{12,})",
        lambda m: f"{m.group(1)}=<REDACTED:{len(m.group(2))} chars>",
        value,
    )
    return value


# ── Credential loading ───────────────────────────────────────────────────────

def env_secret(name: str, env_path: str | None = None) -> str:
    """Read a secret from the backend .env without it passing through a shell.

    A value fetched this way never appears in `ps`, in shell history, or in a
    command line Railway records.
    """
    if os.environ.get(name):
        return os.environ[name].strip()
    env_path = env_path or os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        "backend-logic", ".env")
    with open(env_path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            if line.startswith(f"{name}="):
                return line.split("=", 1)[1].strip()
    raise KeyError(f"{name} not found (checked environment and {env_path})")


# ── API clients ──────────────────────────────────────────────────────────────

_RAILWAY = "https://backboard.railway.com/graphql/v2"
_TAILSCALE = "https://api.tailscale.com/api/v2/tailnet/-"


def _request(url: str, *, data: bytes | None, headers: dict, method: str = "GET",
             tries: int = 5, timeout: int = 120):
    last = None
    for i in range(tries):
        try:
            # An explicit User-Agent is not cosmetic: Railway's API answers
            # Python-urllib's default with 403 Forbidden while accepting the
            # identical request from curl. Chasing that 403 is what caused one of
            # the two credential leaks.
            req = urllib.request.Request(
                url, data=data, method=method,
                headers={"User-Agent": "rora-infra-diag/1.0", **headers})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                return resp.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (403, 429, 500, 502, 503):
                time.sleep(2 + 3 * i)
                continue
            # The error BODY is not surfaced. It is the most likely place for a
            # credential to appear in a failure path.
            raise RuntimeError(f"HTTP {e.code} from {url.split('?')[0]}") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
            time.sleep(2 + 3 * i)
    raise RuntimeError(f"gave up after {tries} attempts: {type(last).__name__}")


def railway(query: str, variables: dict | None = None, token: str | None = None):
    """Run a Railway GraphQL query. Returns parsed `data`; never prints."""
    token = token or env_secret("BUILD_RAILWAY_TOKEN")
    _, body = _request(
        _RAILWAY,
        data=json.dumps({"query": query, "variables": variables or {}}).encode(),
        headers={"Project-Access-Token": token, "Content-Type": "application/json"},
        method="POST")
    if body.get("errors"):
        # Error text only, never the response body.
        raise RuntimeError("railway: " + "; ".join(
            e.get("message", "?") for e in body["errors"])[:300])
    return body["data"]


def tailscale(path: str, method: str = "GET", payload: dict | None = None,
              token: str | None = None):
    """Call the Tailscale API. Returns parsed JSON; never prints."""
    token = token or env_secret("API_ACCESS_TOKEN_TAILSCALE")
    # Accept must be explicit: the ACL endpoint answers HuJSON by default, which
    # is valid for Tailscale and not parseable as JSON.
    status, body = _request(
        f"{_TAILSCALE}/{path.lstrip('/')}",
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"Authorization": f"Bearer {token}",
                 "Accept": "application/json",
                 "Content-Type": "application/json"},
        method=method)
    return status, body


def variable_names(service_id: str, project_id: str, environment_id: str,
                   token: str | None = None) -> list[str]:
    """Variable NAMES for a Railway service. There is no values variant here on
    purpose — `variables { ... }` returns a map of name to secret, and the safe
    default is that no helper in this repository can return it."""
    data = railway(
        "query($p:String!,$e:String!,$s:String!){ variables(projectId:$p,environmentId:$e,serviceId:$s) }",
        {"p": project_id, "e": environment_id, "s": service_id}, token=token)
    return sorted(data["variables"])


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == "selftest":
        # Every sample carries the word EXAMPLE so that the repository's own
        # secret scanner does not report its test data as a finding. A scanner
        # that cries wolf about its sibling tool gets muted, and then it is
        # useless on the day it matters.
        samples = [
            "TS_AUTHKEY=tskey-auth-kEXAMPLE111CNTRL-EXAMPLEabcdefghijklmnop",
            "postgresql://postgres.rora:EXAMPLEpassword1@rora-tail-pg.railway.internal:6543/postgres",
            'ANTHROPIC_API_KEY = "sk-ant-api03-EXAMPLEAAAAAAAAAAAAAAAAAAAAAA"',
            "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJFWEFNUExFIn0.EXAMPLEaaaaaaaaaaaaaaa",
            "SUPABASE_SERVICE_ROLE_KEY=EXAMPLEijklmnopqrstuvwxyz012345",
        ]
        bad = 0
        for s in samples:
            out = redact(s)
            leaked = out == s
            bad += leaked
            print(f"  {'LEAK' if leaked else 'ok  '}  {out[:96]}")
        print(f"  {len(samples) - bad}/{len(samples)} sample secrets redacted")
        sys.exit(1 if bad else 0)
    print(__doc__)
