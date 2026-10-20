"""Offline candidate proof. Run from repo root; --write records the receipt."""
import hashlib
import json
import sys
from pathlib import Path

root = Path.cwd()
folder = Path(__file__).resolve().parent
private = root / "output/main-b5-r3-candidate"

def read(name):
    return json.loads((folder / name).read_text(encoding="utf-8-sig"))

def value(name):
    return read(name + ".json")["value"]

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

names = ["before.json", "preinstall.json", "postinstall.json",
         "preinstall-final.json", "postinstall-final.json", "final.json"]
snapshots = [read(name) for name in names]
first = snapshots[0]
for row in snapshots:
    assert row["accountIds"] == ["30"]
    assert row["rows"] == first["rows"]
    assert row["journalHash"] == first["journalHash"]
    assert sum(item["type"] == "draft" for item in row["rows"]) == 12
    assert not any(item["type"] == "action" for item in row["rows"])
    kept = lambda snap: {c["name"]: c["hash"] for c in snap["cookies"]
                         if c["name"] in ("connect.sid", "rora_push_install")}
    assert kept(row) == kept(first)
status = read("final-status.json")
assert not status["lock"] and not status["forwards"] and not status["screen"]["keyboardShown"]
assert snapshots[-1]["route"] == "/main/verses"

rest = value("support-final-rest")["card"]
keyboard = value("support-final-keyboard")["card"]
restored = value("support-final-restored")["card"]
for key in ("top", "height", "bottom"):
    assert abs(rest["rect"][key] - keyboard["rect"][key]) < 0.1
    assert abs(rest["rect"][key] - restored["rect"][key]) < 0.1
assert abs(keyboard["rect"]["bottom"] - 832) < 0.1
assert keyboard["field"]["background"] == "rgb(0, 0, 0)"
assert keyboard["field"]["toolbar"] == "true" and keyboard["field"]["empty"]
assert 465 < keyboard["field"]["rect"]["bottom"] < 467
assert "is-keyboard-anchored" not in restored["class"]

assert value("preview-gutter-result")["route"] == "/main/verses"
assert value("preview-short-result")["route"] == "/main/aesthetics/preview"
assert value("preview-short-result")["translate"] == ""
assert value("preview-fast-result")["route"] == "/main/verses"
assert value("settings-detail-before")["title"] == "Account"
assert value("settings-detail-result")["title"] == "Settings"
assert value("settings-root-result")["route"] == "/main/verses"
assert value("dm-before")["view"] == "thread"
assert value("dm-fast-result")["view"] == "list"
assert value("profile-settled-before")["route"].startswith("/profile/")
assert value("profile-settled-before")["external"]
assert value("profile-settled-result")["route"] == "/main/messages"
assert value("saved-reader-share")["parent"] and value("saved-reader-share")["child"]
assert int(value("saved-reader-share")["childZ"]) > int(value("saved-reader-share")["parentZ"])
assert value("saved-reader-child-back") == {"parent": True, "child": False}
assert not value("saved-outside-result")["parent"]
assert not value("feed-reader-closed")["parent"]
assert not value("feed-reader-closed")["child"]
assert value("owned-settled")["cards"] == 0
assert "don’t own any verses" in value("owned-settled")["owned"]
cards = value("final-card-geometry")["cards"]
assert len(cards) == 8
assert all(0 <= card["card"]["bottom"] - card["actions"]["bottom"] <= 1 for card in cards)

initial = read("initial-build-verify.json")
build = read("build-verify.json")
assert build["assetsEqualSynced"] == initial["assetsEqualSynced"] == 160
assert build["signerSha256"] == initial["signerSha256"]
assert value("final-card-geometry")["entry"] == build["entry"]
receipt = {
    "kind": "development-install", "source": build["source"],
    "serverSource": "703aa11895c888c48f3afc07916f732284d34a59",
    "iosSource": "795bfbe491c300006012f844e9c46a626e6db6ab",
    "installCount": 2,
    "installs": [
        {"source": initial["source"], "apkSha256": initial["apkSha256"], "installedAt": "2026-10-20T08:56:05Z"},
        {"source": build["source"], "apkSha256": build["apkSha256"], "installedAt": "2026-10-20T09:04:50Z"},
    ],
    "reasonForSecondInstall": "Physical generic keyboard check exposed translucent lifted field; three-line CSS fix, then recheck.",
    "apkSha256": build["apkSha256"], "signerSha256": build["signerSha256"],
    "assets": build["assetsEqualSynced"], "entry": build["entry"],
    "account": 30, "draftRows": 12, "actionRows": 0,
    "journalHash": first["journalHash"],
    "snapshots": [row["at"] for row in snapshots],
    "sessionAndPushHashesUnchanged": True,
    "finalRoute": snapshots[-1]["route"], "keyboardClosed": True,
    "diagnosticsReleased": True, "socialWrites": 0,
    "fixtureAssertionsCarried": 443,
    "nativeLimits": [
        "No native star toggle or Sent motion: installed account is live; no isolated mutation fixture is packaged.",
        "Reader Feed/Saved physically checked; all-family Feed/DM/Saved renderer coverage otherwise uses prior fixtures.",
        "Owned has zero verses; its card geometry is fixture-only.",
        "Settings Account is the representative subpage; every Settings subpage was not exercised.",
        "Catalog preview backend/migrations not deployed; no live request/accept/decline or Anime catalog result claimed.",
        "Recordings and screenshots are qualitative, not frame-time certification; iPhone candidate checks pending.",
    ],
}
if "--write" in sys.argv:
    assert sha(private / "installed-initial.apk") == initial["apkSha256"]
    assert sha(private / "installed-after.apk") == build["apkSha256"]
    assert sha(private / "installed-before.apk") == "66fa0892d53a53981f42e20e3eb6b903f5d4c4abfcad5098b384ec1bab83c329"
    receipt["installedApksExactMatch"] = True
    receipt["privateEvidence"] = [
        {"file": str(p.relative_to(root)), "sha256": sha(p), "bytes": p.stat().st_size}
        for p in sorted(private.iterdir()) if p.suffix in (".png", ".mp4", ".log")
    ]
    (folder / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
else:
    recorded = read("receipt.json")
    assert all(recorded[key] == data for key, data in receipt.items())
    assert recorded["installedApksExactMatch"]
print("PASS: six preservation snapshots; account30/all12 drafts/session/push; native keyboard/gesture/Reader checks; final artifact and cleanup.")
