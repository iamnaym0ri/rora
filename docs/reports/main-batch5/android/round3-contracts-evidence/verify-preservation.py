"""Offline preservation checks. Run from repository root; --write makes the receipt."""
import hashlib
import json
import sys
from pathlib import Path

root = Path.cwd()
evidence = root / "docs/reports/main-batch5/android/round3-contracts-evidence"
private = root / "output/main-b5-r3-contracts"

def read(name):
    return json.loads((evidence / name).read_text(encoding="utf-8-sig"))

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

snapshots = [read(name) for name in ["before.json", "preinstall.json", "postinstall.json", "final.json"]]
baseline = snapshots[0]
for snap in snapshots:
    assert snap["accountIds"] == ["30"]
    assert len([row for row in snap["rows"] if row["type"] == "draft"]) == 12
    assert not [row for row in snap["rows"] if row["type"] == "action"]
    assert snap["rows"] == baseline["rows"]
    assert snap["journalHash"] == baseline["journalHash"]
    assert {c["name"]: c["hash"] for c in snap["cookies"] if c["name"] in ["connect.sid", "rora_push_install"]} == {
        c["name"]: c["hash"] for c in baseline["cookies"] if c["name"] in ["connect.sid", "rora_push_install"]
    }
assert snapshots[-1]["route"] == "/main/verses"
status = read("final-status.json")
assert not status["lock"] and not status["forwards"]
assert not status["screen"]["keyboardShown"]
assert status["rora"]["foreground"]
build = read("build-verify.json")
assert read("browser-results.json")["passed"] == 112
assert read("overlay-results.json")["passed"] == 11
assert read("preview-edge-result.json")["value"]["route"] == "/main/verses"
failure = read("preview-live-failure.json")["value"]
assert failure["route"] == "/main/anime/preview"
assert any(row["status"] == 404 for row in failure["previewReads"])

receipt = {
    "source": build["source"],
    "serverSource": "e29dfcce233c89ed31181e0d9df4b41f62de1e0b",
    "kind": "development-install",
    "installCount": 1,
    "installedAt": "2026-10-20T07:59:53Z",
    "apkSha256": build["apkSha256"],
    "signerSha256": build["signerSha256"],
    "assets": build["assetsEqualSynced"],
    "entry": build["entry"],
    "account": 30,
    "draftRows": 12,
    "actionRows": 0,
    "journalHash": baseline["journalHash"],
    "snapshots": [row["at"] for row in snapshots],
    "sessionAndPushHashesUnchanged": True,
    "finalRoute": snapshots[-1]["route"],
    "keyboardClosed": True,
    "diagnosticsReleased": True,
    "socialWrites": 0,
    "browserAssertions": 123,
    "nativeLimits": [
        "Anime preview GET returns 404; no development CTA observation claimed",
        "CSS x4.3 gutter swipe does not start; x12.8 inside-page swipe returns",
        "Recording covers failure journey, not motion certification",
        "Library final screenshot captured loading, not used for card proof",
    ],
}
if "--write" in sys.argv:
    assert sha(private / "installed-after.apk") == build["apkSha256"]
    assert sha(private / "installed-before.apk") == "062138000fde7db8ba26e99835f31afd76e5dd0aeb66ce4aff3e89bcb0a9892d"
    receipt["installedApkExactMatch"] = True
    receipt["privateEvidence"] = [
        {"file": str(path.relative_to(root)), "sha256": sha(path), "bytes": path.stat().st_size}
        for path in sorted(private.iterdir())
        if path.suffix in [".png", ".mp4", ".log"]
    ]
    (evidence / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
else:
    recorded = read("receipt.json")
    assert all(recorded[key] == value for key, value in receipt.items())
    assert recorded["installedApkExactMatch"]
print("PASS: four snapshots, account 30, 12 identical drafts, no actions, session/push preserved, cleanup; 123 browser assertions")
