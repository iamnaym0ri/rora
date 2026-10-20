"""Offline exact-R preservation proof. --write also hashes private artifacts."""
import hashlib
import json
import sys
from pathlib import Path

root = Path.cwd()
folder = Path(__file__).resolve().parent
private = root / "output/main-b5-release-1805fe28"
release = "1805fe28588588fc8b744c73ba0c0ca0f8d701da"

def read(name):
    return json.loads((folder / name).read_text(encoding="utf-8-sig"))

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

names = ["before-build.json", "preinstall.json", "postinstall.json", "final.json"]
snapshots = [read(name) for name in names]
first = snapshots[0]
prior = json.loads((folder.parent / "round3-candidate-evidence/final.json").read_text())
assert first["rows"] == prior["rows"]
assert first["journalHash"] == prior["journalHash"]
for row in snapshots:
    assert row["accountIds"] == ["30"]
    assert row["rows"] == first["rows"]
    assert row["journalHash"] == first["journalHash"]
    assert sum(item["type"] == "draft" for item in row["rows"]) == 12
    assert not any(item["type"] == "action" for item in row["rows"])
    kept = lambda snap: {(c["host"], c["name"]): c["hash"] for c in snap["cookies"]
                         if c["name"] in ("connect.sid", "rora_push_install")}
    assert kept(row) == kept(first)
build = read("build-verify.json")
assert build["source"] == release
assert build["assetsEqualSynced"] == 160
assert build["distFilesEqual"] == 158
assert build["versionCode"] == "2"
assert build["signerSha256"] == "2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556"
assert any(s.endswith(build["entry"]) for s in snapshots[2]["scripts"])
assert any(s.endswith(build["entry"]) for s in snapshots[3]["scripts"])
status = read("final-status.json")
assert not status["lock"] and not status["forwards"] and not status["screen"]["keyboardShown"]
assert snapshots[-1]["route"] == "/main/verses"
receipt = {
    "kind": "combined-release-install", "source": release, "installCount": 1,
    "deployVerifiedMessage": 540, "standingAvailabilityMessage": 480,
    "apkSha256": build["apkSha256"], "signerSha256": build["signerSha256"],
    "packageName": build["packageName"], "versionCode": build["versionCode"],
    "versionName": build["versionName"], "assets": build["assetsEqualSynced"],
    "installedAtUtc": "2026-10-20T14:40:36Z",
    "deviceLocalLastUpdateTime": read("postinstall-status.json")["rora"]["lastUpdateTime"],
    "entry": build["entry"], "account": 30, "draftRows": 12, "actionRows": 0,
    "journalHash": first["journalHash"], "sessionAndPushHashesUnchanged": True,
    "snapshots": [{"file": name, "at": row["at"]} for name, row in zip(names, snapshots)],
    "finalRoute": snapshots[-1]["route"], "keyboardClosed": True,
    "diagnosticsReleased": True, "socialWrites": 0,
    "nativeLimits": [
        "Star toggle and Sent motion not exercised on the real account; fixture evidence carries.",
        "No exhaustive all-family/context or physical tablet coverage; scoped observations are in the report.",
        "Recordings are qualitative; no frame-time certification.",
        "No joins, request decisions, sends, reports or other social writes performed.",
        "iPhone release and owner acceptance are independently reported.",
    ],
}
if "--write" in sys.argv:
    assert sha(private / "installed-before.apk") == "66b1acc067afa13b537b56316136b8f5401bd23a4dc8c6d7d1d36aeca2b45954"
    assert sha(private / "app-debug.apk") == build["apkSha256"]
    assert sha(private / "installed-after.apk") == build["apkSha256"]
    receipt["installedApkExactMatch"] = True
    receipt["privateEvidence"] = [
        {"file": str(p.relative_to(root)), "sha256": sha(p), "bytes": p.stat().st_size}
        for p in sorted(private.iterdir()) if p.suffix in (".png", ".mp4", ".log")
    ]
    (folder / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
else:
    recorded = read("receipt.json")
    assert all(recorded[key] == value for key, value in receipt.items())
    assert recorded["installedApkExactMatch"]
print("PASS: exact R; four snapshots; all 12 drafts and session/push preserved; installed APK/entry; cleanup.")
