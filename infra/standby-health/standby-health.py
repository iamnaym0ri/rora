#!/usr/bin/env python3
"""Rora private data plane — standby health.

One command that answers "is the warm standby actually standing by?", designed to
be run by a human after a reboot and by a scheduler in between.

    infra/standby-health/standby-health.py              # human-readable
    infra/standby-health/standby-health.py --json       # machine-readable
    infra/standby-health/standby-health.py --wait 300   # poll until READY
    infra/standby-health/standby-health.py --notify     # post a summary on failure

Exit codes:  0 READY   1 DEGRADED   2 DOWN

DESIGN NOTES

Every check states what it observed, not just pass/fail, because "gateway
unhealthy" and "gateway answered 500 in 4s" lead to different next actions.

Checks are grouped by *plane*, and a failure in one plane does not mask another:
the local data plane can be perfectly healthy while the Railway bridges are down,
and that distinction is the whole point of running this from the data host.

Nothing here writes. No row is created, no object uploaded, no configuration
changed. It is safe to run on a schedule against a production standby.

Secrets never reach the output — API responses go through safe_diag.redact and
credentials are read from .env rather than the command line.

FUTURE: the standby-sync phase adds replication lag, Storage freshness and schema
drift. `SECTIONS` is the extension point; add a group and it appears everywhere.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, "infra", "tools"))

try:
    from safe_diag import railway, tailscale, redact, env_secret  # noqa: E402
except Exception:  # the local plane must remain checkable without the helper
    railway = tailscale = env_secret = None
    def redact(x):  # type: ignore
        return str(x)

TAILNET_IP = "100.101.215.2"
PRIVATE_NAME = "data.rorasocial.com"
PROJECT_ID = "694d97d3-76cc-4fac-a1e0-1c376221b722"
ENV_ID = "85b92c97-449a-42ec-9919-0be2d81e43b8"
BRIDGES = {
    "rora-tail-gateway": "6d403f48-740f-43b0-a4ac-68fc5a8bde28",
    "rora-tail-pg": "6215a07a-009c-43d1-b433-46413f67cb18",
}

OK, WARN, FAIL = "OK", "WARN", "FAIL"
results: list[dict] = []


def record(group: str, name: str, state: str, detail: str = "") -> None:
    results.append({"group": group, "check": name, "state": state,
                    "detail": redact(detail)})


def sh(cmd: list[str], timeout: int = 20) -> tuple[int, str]:
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return p.returncode, (p.stdout + p.stderr).strip()
    except Exception as e:
        return 127, f"{type(e).__name__}: {e}"


def tcp(host: str, port: int, timeout: float = 4.0) -> tuple[bool, float]:
    t0 = time.time()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, (time.time() - t0) * 1000
    except Exception:
        return False, (time.time() - t0) * 1000


# ── Local plane ──────────────────────────────────────────────────────────────

def check_tailnet() -> None:
    rc, out = sh(["tailscale", "status", "--json"])
    if rc != 0:
        record("tailnet", "tailscaled", FAIL, "tailscale status failed")
        return
    try:
        st = json.loads(out)
    except Exception:
        record("tailnet", "tailscaled", FAIL, "unparseable status")
        return
    state = st.get("BackendState", "?")
    record("tailnet", "backend state", OK if state == "Running" else FAIL, state)

    ips = st.get("Self", {}).get("TailscaleIPs") or []
    record("tailnet", "address", OK if TAILNET_IP in ips else FAIL,
           ", ".join(ips) or "none")

    tags = st.get("Self", {}).get("Tags") or []
    record("tailnet", "tag", OK if "tag:rora-data-host" in tags else FAIL,
           ", ".join(tags) or "untagged")

    peers = st.get("Peer") or {}
    online = [p.get("HostName", "?") for p in peers.values() if p.get("Online")]
    bridges = [h for h in online if h.startswith("rora-rail-")]
    record("tailnet", "bridge peers online", OK if bridges else WARN,
           ", ".join(bridges) or "no bridge nodes online")


def check_dns() -> None:
    probe = os.path.join(REPO, "infra", "private-dns", "dnsprobe.py")
    if not os.path.exists(probe):
        record("dns", "resolver", WARN, "dnsprobe.py missing")
        return
    rc, out = sh([sys.executable, probe, TAILNET_IP, PRIVATE_NAME, "--type", "A"])
    ok = rc == 0 and TAILNET_IP in out
    record("dns", f"{PRIVATE_NAME} resolves", OK if ok else FAIL,
           out.splitlines()[-1] if out else "no answer")

    # The resolver must stay authoritative-only. An open resolver on a data host
    # is a different and much worse thing than a broken one.
    rc2, out2 = sh([sys.executable, probe, TAILNET_IP, "google.com", "--type", "A"])
    refused = "REFUSED" in out2
    record("dns", "refuses out-of-zone", OK if refused else FAIL,
           out2.splitlines()[-1] if out2 else "no answer")


def check_listeners() -> None:
    rc, out = sh(["ss", "-ltn"])
    if rc != 0:
        record("listeners", "ss", FAIL, "could not enumerate listeners")
        return
    lines = out.splitlines()

    def bound(addr: str, port: int) -> bool:
        return any(f"{addr}:{port}" in l for l in lines)

    for port in (8000, 6543):
        local, tail = bound("127.0.0.1", port), bound(TAILNET_IP, port)
        served = local or tail
        record("listeners", f":{port} published", OK if served else FAIL,
               f"loopback={'yes' if local else 'no'} tailnet={'yes' if tail else 'no'}")

    # :5432 must not be published anywhere on the host. This is an inverted
    # check: finding it is the failure.
    exposed5432 = any(":5432" in l for l in lines)
    record("listeners", ":5432 unpublished", FAIL if exposed5432 else OK,
           "a session-pool listener exists" if exposed5432 else "no host listener")

    # Nothing may be on a wildcard.
    wild = [l for l in lines
            if any(f"{w}:{p}" in l for w in ("0.0.0.0", "[::]") for p in (8000, 5432, 6543))]
    record("listeners", "no wildcard data binds", FAIL if wild else OK,
           f"{len(wild)} wildcard bind(s)" if wild else "none")


def check_data_services() -> None:
    for label, port in (("gateway :8000", 8000), ("supavisor :6543", 6543)):
        up, ms = tcp("127.0.0.1", port)
        record("data", label, OK if up else FAIL,
               f"{ms:.0f}ms" if up else "connection refused")

    # The gateway must answer HTTP, not merely accept TCP. 401 is the healthy
    # answer to an unauthenticated request and is a stronger signal than 200.
    try:
        req = urllib.request.Request("http://127.0.0.1:8000/", method="GET")
        code = urllib.request.urlopen(req, timeout=8).status
    except urllib.error.HTTPError as e:
        code = e.code
    except Exception as e:
        code = None
        record("data", "gateway speaks HTTP", FAIL, f"{type(e).__name__}")
    if code is not None:
        record("data", "gateway speaks HTTP", OK, f"HTTP {code} to an unauthenticated GET")


def check_serve() -> None:
    rc, out = sh(["tailscale", "serve", "status"])
    configured = rc == 0 and ":8000" in out and ":6543" in out
    if configured:
        record("publication", "tailscale serve", OK, "both ports served")
    else:
        # Not a failure: the compose override publishes on the Tailscale address
        # directly, which produces the same exposure. It IS a failure if neither
        # mechanism is present.
        rc2, ls = sh(["ss", "-ltn"])
        direct = f"{TAILNET_IP}:8000" in ls and f"{TAILNET_IP}:6543" in ls
        record("publication", "tailscale serve",
               WARN if direct else FAIL,
               "not configured; direct tailnet bind in use" if direct
               else "neither Serve nor a direct tailnet bind is publishing")

    rc3, fout = sh(["tailscale", "funnel", "status"])
    public = "https://" in fout.lower() and "funnel on" in fout.lower()
    record("publication", "funnel disabled", FAIL if public else OK,
           "PUBLIC FUNNEL ACTIVE" if public else "no public configuration")


def check_containers() -> None:
    docker = shutil.which("docker")
    if not docker:
        record("containers", "docker", FAIL, "docker not on PATH")
        return
    rc, out = sh(["docker", "ps", "--format", "{{.Names}}\t{{.Status}}"], timeout=30)
    if rc != 0:
        # The most common cause is group membership, not a dead daemon.
        rc, out = sh(["sg", "docker", "-c", "docker ps --format '{{.Names}}\t{{.Status}}'"], timeout=30)
    if rc != 0:
        record("containers", "docker", FAIL, "cannot query the daemon")
        return
    rows = [l.split("\t") for l in out.splitlines() if "\t" in l]
    unhealthy = [n for n, s in rows if "unhealthy" in s.lower() or "restarting" in s.lower()]
    expected = {"supabase-envoy", "supabase-pooler", "supabase-db",
                "supabase-storage", "supabase-rest", "rora-private-dns"}
    present = {n for n, _ in rows}
    missing = sorted(expected - present)
    record("containers", "core containers", FAIL if missing else OK,
           f"missing: {', '.join(missing)}" if missing else f"{len(rows)} running")
    record("containers", "none unhealthy", FAIL if unhealthy else OK,
           ", ".join(unhealthy) if unhealthy else "all healthy")


def check_host() -> None:
    try:
        du = shutil.disk_usage("/")
        free_pct = du.free / du.total * 100
        record("host", "disk free", OK if free_pct > 15 else
               (WARN if free_pct > 8 else FAIL),
               f"{du.free / 2**30:.1f} GiB free ({free_pct:.0f}%)")
    except Exception as e:
        record("host", "disk free", WARN, str(e))

    try:
        with open("/proc/meminfo") as fh:
            mem = {k.strip(): v for k, v in
                   (l.split(":", 1) for l in fh if ":" in l)}
        total = int(mem["MemTotal"].split()[0])
        avail = int(mem["MemAvailable"].split()[0])
        pct = avail / total * 100
        record("host", "memory available", OK if pct > 15 else WARN,
               f"{avail / 2**20:.1f} GiB of {total / 2**20:.1f} GiB ({pct:.0f}%)")
    except Exception as e:
        record("host", "memory available", WARN, str(e))

    try:
        with open("/proc/loadavg") as fh:
            load1 = float(fh.read().split()[0])
        cpus = os.cpu_count() or 1
        record("host", "load", OK if load1 < cpus * 2 else WARN,
               f"{load1:.2f} over {cpus} cpus")
    except Exception as e:
        record("host", "load", WARN, str(e))

    up, ms = tcp("1.1.1.1", 443, timeout=6)
    record("host", "internet reachable", OK if up else FAIL,
           f"{ms:.0f}ms to 1.1.1.1:443" if up else "unreachable")


# ── Railway plane ────────────────────────────────────────────────────────────

def check_bridges() -> None:
    if railway is None:
        record("bridges", "railway api", WARN, "safe_diag unavailable")
        return
    q = ("query($p:String!,$e:String!,$s:String!){ deployments(first:1, "
         "input:{projectId:$p,environmentId:$e,serviceId:$s}){ edges{ node{ status createdAt } } } }")
    for name, sid in BRIDGES.items():
        try:
            edges = railway(q, {"p": PROJECT_ID, "e": ENV_ID, "s": sid})["deployments"]["edges"]
            if not edges:
                record("bridges", name, FAIL, "no deployments")
                continue
            n = edges[0]["node"]
            record("bridges", name, OK if n["status"] == "SUCCESS" else FAIL,
                   f"{n['status']} since {n['createdAt'][:19]}")
        except Exception as e:
            record("bridges", name, WARN, f"{type(e).__name__}")


def check_bridge_credential() -> None:
    if tailscale is None:
        record("credential", "bridge auth key", WARN, "safe_diag unavailable")
        return
    try:
        _, keys = tailscale("keys")
        for k in keys.get("keys", []):
            _, d = tailscale(f"keys/{k['id']}")
            caps = d.get("capabilities", {}).get("devices", {}).get("create", {})
            if "tag:rora-backend-egress" not in (caps.get("tags") or []):
                continue
            exp = d.get("expires", "")
            if not exp:
                record("credential", "bridge auth key", FAIL,
                       f"{d['id']} never expires — a non-expiring key is not acceptable")
                return
            import datetime
            left = (datetime.datetime.fromisoformat(exp.replace("Z", "+00:00"))
                    - datetime.datetime.now(datetime.timezone.utc)).days
            state = OK if left > 21 else (WARN if left > 7 else FAIL)
            record("credential", "bridge auth key", state,
                   f"{d['id']} expires in {left} days ({exp[:10]})")
            return
        record("credential", "bridge auth key", FAIL, "no tagged enrolment key found")
    except Exception as e:
        record("credential", "bridge auth key", WARN, f"{type(e).__name__}")


SECTIONS = [
    ("tailnet", check_tailnet),
    ("dns", check_dns),
    ("listeners", check_listeners),
    ("data", check_data_services),
    ("publication", check_serve),
    ("containers", check_containers),
    ("host", check_host),
    ("bridges", check_bridges),
    ("credential", check_bridge_credential),
]


def run_once() -> tuple[str, int, int, int]:
    results.clear()
    for _name, fn in SECTIONS:
        try:
            fn()
        except Exception as e:
            record(_name, "check crashed", FAIL, f"{type(e).__name__}: {e}")
    fails = sum(1 for r in results if r["state"] == FAIL)
    warns = sum(1 for r in results if r["state"] == WARN)
    oks = sum(1 for r in results if r["state"] == OK)
    verdict = "READY" if fails == 0 and warns == 0 else ("DEGRADED" if fails == 0 else "DOWN")
    return verdict, oks, warns, fails


def notify(summary: str) -> None:
    """Post to the operator's existing ntfy topic. Opt-in, and the topic is
    configurable because the default one is public and unauthenticated."""
    topic = os.environ.get("RORA_NTFY_TOPIC", "rora-watchdog")
    try:
        req = urllib.request.Request(
            f"https://ntfy.sh/{topic}", data=summary.encode(), method="POST",
            headers={"Title": "Rora standby", "Priority": "high"})
        urllib.request.urlopen(req, timeout=10)
    except Exception:
        pass  # a health check must never fail because alerting failed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--wait", type=int, default=0,
                    help="poll until READY or this many seconds elapse")
    ap.add_argument("--notify", action="store_true",
                    help="post a summary to the operator's ntfy topic when not READY")
    args = ap.parse_args()

    started = time.time()
    while True:
        verdict, oks, warns, fails = run_once()
        elapsed = time.time() - started
        if verdict == "READY" or args.wait == 0 or elapsed >= args.wait:
            break
        time.sleep(5)

    if args.json:
        print(json.dumps({"verdict": verdict, "ok": oks, "warn": warns,
                          "fail": fails, "seconds": round(elapsed, 1),
                          "checks": results}, indent=2))
    else:
        group = None
        for r in results:
            if r["group"] != group:
                group = r["group"]
                print(f"\n  [{group}]")
            mark = {OK: "ok  ", WARN: "warn", FAIL: "FAIL"}[r["state"]]
            print(f"    {mark}  {r['check']:<28} {r['detail']}")
        print(f"\n  {verdict} — {oks} ok, {warns} warn, {fails} fail"
              + (f", ready after {elapsed:.0f}s" if args.wait else ""))

    if verdict != "READY" and args.notify:
        bad = [f"{r['group']}/{r['check']}: {r['detail']}"
               for r in results if r["state"] in (WARN, FAIL)]
        notify(f"{verdict} — {fails} fail, {warns} warn\n" + "\n".join(bad[:8]))

    return {"READY": 0, "DEGRADED": 1, "DOWN": 2}[verdict]


if __name__ == "__main__":
    sys.exit(main())
