#!/usr/bin/env python3
"""Read-only Batch 4 baseline audit. No app launch, storage reads, or install."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[5]
OUT = Path(__file__).resolve().parent
R = "8de78a8b100e91055ed02401c9864bdb53af21c2"
RECEIPT = "3a1c2cb63d762d88995cc9d4ba77c04924836853"
CONTROL = "a85ec0effb3f2ff05771f36682f68afce669bc63"
CONTEXT = Path.home() / "rora-relay-b4-context"
CONTEXT_PIN = "3ec3a784751ceb72739cfed574edf12a6d53dfbd"
DEVICE = "2DC98319-C439-5E32-8993-AB992FE43FB9"


def git(*args, root=ROOT):
    return subprocess.check_output(["git", "-C", str(root), *args])


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    expected = {
        "root": "617da20b62e52fe179324703d13dc4a852dd1aad",
        "frontend": "21ff1fa264ff690d8ca5dbef0718e01e0a9a778f",
        "backend": "42a5b36b0708e8428afd36fa468943a7db7401fe",
    }
    actual = {key: git("rev-parse", R + suffix).decode().strip() for key, suffix in [
        ("root", "^{tree}"), ("frontend", ":rora-frontend"), ("backend", ":backend-logic")
    ]}
    assert actual == expected
    git("merge-base", "--is-ancestor", "5d8e78da4ccc2918678b1d188a42be6913d9bd04", R)
    history = json.loads(git("show", RECEIPT + ":docs/reports/codex-ios-feed-batch3-r12-install-2026-10-14-evidence/device-app-identity.json"))
    with tempfile.TemporaryDirectory(prefix="b4-registration-") as temporary:
        target = Path(temporary) / "registration.json"
        subprocess.run([
            "xcrun", "devicectl", "device", "info", "apps", "--device", DEVICE,
            "--bundle-id", "com.rorasocial.app", "--json-output", str(target),
        ], check=True, stdout=subprocess.DEVNULL)
        apps = json.loads(target.read_text())["result"]["apps"]
    assert len(apps) == 1
    registration_matches = apps[0] == history["after"]
    assert registration_matches
    context_files = ["docs/INJECTION-TEMPLATE.md", "docs/batch4/baseline.md", "docs/batch4/workflow.md", "docs/batch4/ledger.md"]
    context = {}
    for name in context_files:
        pinned = git("show", CONTEXT_PIN + ":" + name, root=CONTEXT)
        current = (CONTEXT / name).read_bytes()
        assert pinned == current, name
        context[name] = {"sha256": sha(pinned), "working_copy_matches_pin": True}
    controls = {}
    for name in ["server-candidate.json", "server-candidate-control.json", "coordinator-device-handoff.json"]:
        raw = git("show", CONTROL + ":docs/mobile/product-readiness/c7-2026-10-08/" + name)
        data = json.loads(raw)
        assert data["R"] == R
        controls[name] = {"sha256": sha(raw), "revision": data["candidate_revision"], "status": data["status"]}
    tooling = Path.home() / ".cache/rora-ios-tooling"
    probe = (OUT / "viewport-snapshot.js").read_text()
    observed = subprocess.run([
        str(tooling / "venv/bin/python"), str(tooling / "wi.py"), probe,
    ], capture_output=True, text=True, timeout=20,
        env={**os.environ, "WI_TOTAL": "12", "WI_WAIT": "5"})
    try:
        inspector = json.loads(observed.stdout)
    except ValueError:
        inspector = {"error": "Inspector output was not JSON; no result accepted"}
    record = {
        "recorded_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "R": R, "receipt_commit": RECEIPT, "control_commit": CONTROL,
        "trees": actual, "client_is_ancestor": True,
        "device": {"model": "iPhone 11 (iPhone12,1)", "os": "27.0 (24A437)", "connection": "USB; connected and paired at initial inspection"},
        "registration": apps[0], "registration_matches_r12_receipt": registration_matches,
        "installed_byte_rehash": False,
        "installation_identity_basis": "Fresh registration equality plus prior signed artifact/install/159-file installed-byte receipt; registration alone is not a fresh binary hash",
        "context_requested": CONTEXT_PIN,
        "context_checkout": git("rev-parse", "HEAD", root=CONTEXT).decode().strip(),
        "context_files": context, "controls": controls,
        "inspector_exit": observed.returncode, "inspector": inspector,
        "device_actions": ["list device/details/USB transport", "read filtered app registration", "attempt read-only Web Inspector snapshot"],
        "app_launched_or_navigated": False, "build_install_or_deploy": False,
        "account_session_drafts_or_pending_work_read": False,
        "physical_reproduction": "unverified",
    }
    (OUT / "baseline-audit.json").write_text(json.dumps(record, indent=2) + "\n")
    print(json.dumps({"trees": "PASS", "registration": "PASS", "context_files": "PASS", "inspector_exit": observed.returncode, "physical_reproduction": "unverified"}))


if __name__ == "__main__":
    main()
