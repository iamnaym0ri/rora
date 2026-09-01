#!/usr/bin/env python3
"""Secret scanner for commit-eligible material.

Reports PATHS and CLASSES. It never prints a matched value, not even truncated,
because the point of running it is usually that something is about to be shared.

    python3 infra/tools/secret_scan.py               # commit-eligible surface
    python3 infra/tools/secret_scan.py --all         # include ignored/untracked
    python3 infra/tools/secret_scan.py --json        # machine-readable

Exit codes:
    0  nothing found in commit-eligible files
    1  findings in commit-eligible files
    2  scan could not run

WHAT "COMMIT-ELIGIBLE" MEANS

Files git would include if someone staged everything: tracked files plus
untracked files that are not ignored. A secret in `backend-logic/.env` is
expected and is *not* a finding, because `.gitignore` keeps it out of history —
the scanner reports those separately as `ignored` so the distinction stays
visible rather than being silently dropped.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Each rule is (class, pattern, description). Patterns match the SHAPE of a
# credential; the value is never emitted.
RULES: list[tuple[str, re.Pattern[str], str]] = [
    ("tailscale-authkey", re.compile(rb"tskey-auth-[A-Za-z0-9]+-[A-Za-z0-9]{10,}"),
     "Tailscale node enrolment key"),
    ("tailscale-apikey", re.compile(rb"tskey-api-[A-Za-z0-9\-]{10,}"),
     "Tailscale API access token"),
    ("anthropic-key", re.compile(rb"sk-ant-[A-Za-z0-9_\-]{30,}"),
     "Anthropic API key"),
    ("openai-key", re.compile(rb"\bsk-[A-Za-z0-9]{40,}\b"), "OpenAI-style API key"),
    ("github-token", re.compile(rb"gh[pousr]_[A-Za-z0-9]{30,}"), "GitHub token"),
    ("aws-access-key", re.compile(rb"\bAKIA[0-9A-Z]{16}\b"), "AWS access key id"),
    ("slack-token", re.compile(rb"xox[abprs]-[A-Za-z0-9\-]{20,}"), "Slack token"),
    ("private-key-block", re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----"),
     "private key block"),
    ("jwt", re.compile(rb"\beyJ[A-Za-z0-9_\-]{15,}\.[A-Za-z0-9_\-]{15,}\.[A-Za-z0-9_\-]{15,}"),
     "JWT — Supabase anon/service-role keys take this shape"),
    ("url-credential",
     re.compile(rb"(?:postgres(?:ql)?|redis|rediss|amqp|mongodb(?:\+srv)?|https?)://[^\s:/@\"']+:[^\s@/\"']{3,}@"),
     "credential embedded in a connection URL"),
]

# Documentation legitimately contains the SHAPE of a secret while teaching people
# to avoid it, and source legitimately contains the shape of a connection URL
# built from variables. Neither is a finding.
#
# Two separate ideas here, and conflating them is how a scanner starts lying:
#
#   PLACEHOLDER  the LINE says "this is not real" — redacted, example, fake.
#   INTERPOLATED the MATCH itself contains a substitution or an obviously inert
#                literal, so there is no secret in the file even though the
#                surrounding line looks like a connection string.
#
# These two heuristics are necessary but NOT sufficient, and relying on them
# alone is what made this scanner disagree with the parallel lane's. A heuristic
# silently drops a match; nobody can tell afterwards whether it was considered
# and judged inert, or simply never noticed. So heuristics now only SOFTEN a
# finding — every one of them still has to be named in the allowance file below,
# with a fingerprint. See ALLOWANCES.
PLACEHOLDER = re.compile(
    rb"(?i)<redacted|redacted>|<pw>|<password>|example|xxxx+|placeholder|"
    rb"your[-_]?(key|token|secret)|\.\.\.|\xe2\x80\xa6|\bfake\b|\bdummy\b|\bsample\b")

INTERPOLATED = re.compile(
    rb"(?i)\$\{|\$[A-Z_]{3,}|%\(|%s|\{\{|<[a-z_ ]{3,}>|"      # substitution syntax
    rb"\b(invalid|changeme|notreal|localhost|user:pass)\b")       # inert literals

# Fingerprint-scoped allowances. Each entry names one exact matched string in one
# exact file, keyed by sha256 of the match. Change the file, change the value, or
# move it, and the allowance stops applying and the finding comes back.
#
# This is deliberately NOT a pattern suppression. Suppressing a credential class
# is how a scanner is talked into silence; allowing one known-inert byte sequence
# is a decision that can be reviewed and that expires by itself when the bytes
# change.
ALLOWANCE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                              "secret-scan-allowances.json")


def load_allowances() -> dict:
    try:
        with open(ALLOWANCE_FILE, encoding="utf-8") as fh:
            raw = json.load(fh)
    except (OSError, ValueError):
        return {}
    out = {}
    for a in raw.get("allowances", []):
        out[(a["path"], a["class"], a["fingerprint"])] = a.get("reason", "")
    return out


def fingerprint(match: bytes) -> str:
    import hashlib
    return hashlib.sha256(match).hexdigest()[:16]


SKIP_DIRS = {".git", "node_modules", "dist", "build", ".next", "__pycache__",
             ".venv", "venv", "test-results", "playwright-report", ".cache"}
SKIP_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".zip",
            ".gz", ".tar", ".woff", ".woff2", ".ttf", ".mp4", ".mp3", ".bin",
            ".lock", ".sum"}
MAX_BYTES = 4 * 1024 * 1024


def git(*args: str) -> list[str]:
    out = subprocess.run(["git", "-C", REPO, *args], capture_output=True, text=True)
    if out.returncode != 0:
        return []
    return [l for l in out.stdout.splitlines() if l.strip()]


def commit_eligible() -> tuple[set[str], set[str]]:
    """Return (eligible, ignored). Eligible = tracked + untracked-not-ignored."""
    tracked = set(git("ls-files"))
    untracked = set(git("ls-files", "--others", "--exclude-standard"))
    ignored = set(git("ls-files", "--others", "--ignored", "--exclude-standard"))
    return tracked | untracked, ignored


def scan_file(path: str, rel: str, allowances: dict, strict: bool = False):
    """Return (findings, allowed) for one file. Values are never returned —
    only classes, counts and non-reversible fingerprints."""
    try:
        if os.path.getsize(path) > MAX_BYTES:
            return [], []
        with open(path, "rb") as fh:
            blob = fh.read()
    except OSError:
        return [], []

    found: list[tuple[str, int]] = []
    allowed: list[tuple[str, str, str]] = []
    for cls, pat, _desc in RULES:
        real = 0
        for m in pat.finditer(blob):
            fp = fingerprint(m.group(0))
            key = (rel, cls, fp)
            if not strict and key in allowances:
                allowed.append((cls, fp, allowances[key]))
                continue
            line_start = blob.rfind(b"\n", 0, m.start()) + 1
            line_end = blob.find(b"\n", m.end())
            line = blob[line_start:line_end if line_end != -1 else len(blob)]
            inert = PLACEHOLDER.search(line) or INTERPOLATED.search(m.group(0))
            if inert and not strict:
                # Looks inert, but is NOT in the allowance file. Report it as a
                # finding so it gets an explicit decision rather than silence.
                found.append((cls + " (unallowed-inert)", 1))
                continue
            real += 1
        if real:
            found.append((cls, real))
    return found, allowed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true",
                    help="also scan git-ignored files (reported separately)")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--strict", action="store_true",
                    help="ignore every allowance; report the raw candidate set")
    ap.add_argument("--print-fingerprints", action="store_true",
                    help="emit path/class/fingerprint rows for writing allowances")
    args = ap.parse_args()
    allowances = {} if args.strict else load_allowances()

    eligible, ignored = commit_eligible()
    if not eligible:
        print("secret_scan: not a git repository, or git unavailable", file=sys.stderr)
        return 2

    targets = [(p, "commit-eligible") for p in sorted(eligible)]
    if args.all:
        targets += [(p, "ignored") for p in sorted(ignored)]

    findings: list[dict] = []
    allowed_rows: list[dict] = []
    scanned = 0
    for rel, bucket in targets:
        if any(part in SKIP_DIRS for part in rel.split("/")):
            continue
        if os.path.splitext(rel)[1].lower() in SKIP_EXT:
            continue
        full = os.path.join(REPO, rel)
        if not os.path.isfile(full):
            continue
        scanned += 1
        hits, allow = scan_file(full, rel, allowances, args.strict)
        for cls, count in hits:
            findings.append({"path": rel, "class": cls, "count": count, "bucket": bucket})
        for cls, fp, reason in allow:
            allowed_rows.append({"path": rel, "class": cls, "fingerprint": fp,
                                 "reason": reason, "bucket": bucket})

    blocking = [f for f in findings if f["bucket"] == "commit-eligible"]

    if args.print_fingerprints:
        for f in findings:
            print(f"{f['path']}\t{f['class']}\t{f['count']}")
        return 0

    if args.json:
        print(json.dumps({"scanned": scanned, "findings": findings,
                          "allowed": allowed_rows, "blocking": len(blocking)}, indent=2))
        return 1 if blocking else 0

    print(f"secret scan — {scanned} files, {len(findings)} finding(s), "
          f"{len(blocking)} in commit-eligible files, "
          f"{len(allowed_rows)} fingerprint-scoped allowance(s) applied")
    print("  (paths and classes only; no value is ever printed)\n")
    if not findings:
        print("  clean")
    for bucket in ("commit-eligible", "ignored"):
        rows = [f for f in findings if f["bucket"] == bucket]
        if not rows:
            continue
        print(f"  [{bucket}]")
        for f in rows:
            print(f"    {f['class']:20s} x{f['count']:<4d} {f['path']}")
        print()
    if allowed_rows:
        print("  [allowed — known-inert, fingerprint-scoped]")
        for a in allowed_rows:
            print(f"    {a['class']:20s} {a['fingerprint']}  {a['path']}")
        print()
    return 1 if blocking else 0


if __name__ == "__main__":
    sys.exit(main())
