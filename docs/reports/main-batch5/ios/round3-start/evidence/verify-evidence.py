"""Verify captured observations, not hypothetical implementation behavior."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parent


def read(name):
    return json.loads((root / name).read_text())


baseline = read("baseline.json")
assert baseline["allTreesEqual"]
assert baseline["sameExecutableBundleAsRelease"]
assert baseline["archiveSha256"] == "5c43c0c2664959268b986a6385a2e95505ba6c5da6c7c815bac77ae206e0946f"
assert baseline["archivedCertificateSha256"] == "f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4"
assert read("installed-assets.json") == {"count": 160, "matching": 160, "mismatches": []}

before, after = read("before-preservation.json"), read("final-preservation.json")
assert before["account"] == after["account"] == 28
assert before["meStatus"] == after["meStatus"] == 200
assert before["counts"] == after["counts"] == {"drafts": 29, "actions": 3, "mutations": 0}
for key in ("rows", "journalHash", "durable", "push"):
    assert before[key] == after[key], key
assert all(row["state"] == "failed" for row in after["rows"] if row["type"] == "action")
assert after["durable"]["matchesWorking"]
assert after["path"] == "/main/feed"
assert after["viewport"]["vvHeight"] == 896
assert read("cleanup.json")["diagnostics"] == []

cards = {tab: read(f"cards-{tab}.json")["cards"] for tab in ("joined", "library", "owned")}
assert all(cards.values())
ae = lambda rows: next(row for row in rows if "Aesthetics" in row["title"])
gap = lambda row: row["card"]["bottom"] - row["row"]["bottom"]
assert gap(ae(cards["joined"])) == 1
assert 21 < gap(ae(cards["library"])) < 22
assert gap(cards["owned"][0]) == 1

for name in ("profile-keyboard.json", "post-share-keyboard.json"):
    data = read(name)
    overlay = next(s for s in data["sheets"] if s["class"] == "main-share-sheet-overlay")
    assert overlay["rect"]["height"] == data["viewport"]["vv"] == 508
    assert data["viewport"]["height"] == 896
    assert data["viewport"]["scrollY"] == 0
    assert overlay["style"]["bottom"] == "388px"

for name, expected in (("swipe-short.json", "thread"), ("swipe-long.json", "list")):
    data = read(name)
    assert data["complete"]
    assert data["events"][0]["type"] == "touchstart"
    assert data["events"][0]["x"] <= 10
    assert max(frame.get("x") or 0 for frame in data["frames"]) > 40
    assert data["frames"][-1]["view"] == expected
    assert all(frame["y"] == 0 for frame in data["frames"])

layers = read("reader-feed-share-layers.json")["layers"]
parent, child = layers
assert int(parent["z"]) > int(child["z"])
assert parent["inert"] and not child["inert"]
assert ".main-feed-post-overlay" in parent["s"]
assert any(s["class"] == "main-shared-verse-dialog" for s in read("chat-outside.json")["sheets"])
assert any(s["class"] == "main-shared-verse-dialog" for s in read("saved-reader-center.json")["sheets"])
assert any(s["class"] == "main-share-sheet-overlay" for s in read("saved-reader-share.json")["sheets"])

frames = read("native-frames.json")["frames"]
assert len(frames) == 122
for frame in frames:
    if frame["published"]:
        assert hashlib.sha256((root / frame["published"]).read_bytes()).hexdigest() == frame["sha256"]

result = {
    "passed": True,
    "source": baseline["R3"],
    "account": 28,
    "preserved": "29 drafts + 3 failed actions; all rows/durable/push hashes equal this turn",
    "historicalDraftCountMismatch": "31 -> 29 before first input; documented separately",
    "installedAssets": "160/160",
    "libraryAestheticGap": gap(ae(cards["library"])),
    "nativeFrames": len(frames),
    "motionEvidence": "qualitative, not FPS benchmark",
    "implementedFixes": 0,
    "ownerAcceptanceClaimed": False,
}
(root / "verification.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2))
