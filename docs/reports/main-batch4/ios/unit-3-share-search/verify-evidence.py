"""Verify and package local native evidence; never connect to the phone.

Use the existing rora-ios-tooling Python (Pillow). --published verifies the
committed receipts, capture bytes and pixel seam without ignored raw receipts.
"""
from pathlib import Path
import hashlib
import json
import shutil
import sys
from PIL import Image

HERE = Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE / (name + "-result.json")).read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def seam():
    initial = Image.open(HERE / "captures/share-open-native.png").convert("RGB")
    settled = Image.open(HERE / "captures/share-edge-settled-native.png").convert("RGB")
    immediate = Image.open(HERE / "captures/share-edge-midscroll-native.png").convert("RGB")
    assert initial.size == settled.size == immediate.size == (828, 1792)
    rows = []
    for y in range(268, 275):
        deltas = [max(abs(a - b) for a, b in zip(initial.getpixel((x, y)), settled.getpixel((x, y)))) for x in range(60, 768)]
        rows.append({"pixelY": y, "changedPixels": sum(d > 0 for d in deltas), "maxChannelDelta": max(deltas)})
    assert [r["pixelY"] for r in rows if r["changedPixels"]] == [271]
    assert rows[3]["changedPixels"] == 708 and rows[3]["maxChannelDelta"] == 172
    assert all(immediate.getpixel((x, 271)) == settled.getpixel((x, 271)) for x in range(60, 768))
    return {"xRangeInclusive": [60, 767], "rows": rows, "immediateAndSettledSeamEqual": True,
            "method": "Read-only pixel comparison of unmodified native PNGs; no crop or image edit"}


actions = [json.loads(line) for line in (HERE / "actions.jsonl").read_text().splitlines()]
timeouts = ["feed-share-coordinates", "share-open", "search-open"]
assert len({row["name"] for row in actions}) == len(actions)
assert [row["name"] for row in actions if row["exit"]] == timeouts
assert all(row["exit"] == 4 and row["method"] == "JavaScript inspection only" for row in actions if row["exit"])

if "--published" in sys.argv:
    evidence = json.loads((HERE / "evidence.json").read_text())
    assert evidence["commandCount"] == len(actions)
    for capture in evidence["captures"]:
        assert sha(HERE / capture["file"]) == capture["sha256"]
    assert evidence["seamPixels"] == seam()
    print(json.dumps({"pass": True, "mode": "published capture/receipt verification", "commands": len(actions), "captures": len(evidence["captures"])}))
    sys.exit(0)

assert all(sha(HERE / row["result"]) == row["result_sha256"] for row in actions)
before, after = read("before-preservation"), read("final-preservation")
assert before["account"] == after["account"] == 28
assert before["meStatus"] == after["meStatus"] == 200
assert before["working"]["rowValueHashes"] == after["working"]["rowValueHashes"]
assert before["hashes"] == after["hashes"] and before["entries"] == after["entries"]
for obj in [before, after]:
    journal = obj["working"]["journal"]
    assert journal["byType"] == {"draft": 24}
    assert journal["actions"] == journal["mutations"] == 0 and not journal["unknownTypes"]
    assert obj["durable"]["matchesWorking"]

names = ["before-surface", "feed-share-retry", "share-settled", "share-scrolled", "share-friends", "share-avatar-geometry", "share-edge-midscroll", "search-settled", "search-revealed", "search-hidden", "final-surface"]
snapshots = {}
for name in names:
    d = read(name)
    snapshots[name] = {k: d[k] for k in ["at", "path", "layout", "visual", "root", "share", "recent", "history", "dialogCount", "inertCount"]}
    snapshots[name]["fields"] = [{k: field[k] for k in ["rect", "valueLength", "focused"]} for field in d["fields"]]
    snapshots[name]["raw_sha256"] = sha(HERE / (name + "-result.json"))
    assert d["history"] == read("before-surface")["history"]
    assert all(field["valueLength"] == 0 for field in d["fields"])

share = snapshots["share-avatar-geometry"]["share"]
assert share["friendCount"] == 5 and share["recipientList"]["clientHeight"] == 305
assert share["recipientList"]["scrollHeight"] == 383
assert [r["userId"] for r in share["images"]] == [30, 72, 74, 54, 31]
assert all(r["descriptor"] is None and r["image"] is None and r["fallback"] for r in share["images"])
assert all(r["fallbackNode"]["rect"]["width"] == r["fallbackNode"]["rect"]["height"] == 42 and r["fallbackNode"]["borderRadius"] == "14px" for r in share["images"])
assert [snapshots[n]["share"]["card"]["scrollTop"] for n in ["share-settled", "share-scrolled", "share-friends", "share-edge-midscroll"]] == [0, 716, 902, 431]
projection = read("recipient-projection-read")
assert projection["status"] == 200 and projection["count"] == 5 and not projection["hasMore"]
assert all(r["profilePictureIsNull"] for r in projection["friends"])

revealed = snapshots["search-revealed"]["recent"][0]
button, icon = revealed["remove"]["rect"], revealed["icon"]["rect"]
assert (button["width"], button["height"]) == (76, 40)
assert button["x"] + button["width"] / 2 == icon["x"] + icon["width"] / 2 == 355
assert button["y"] + button["height"] / 2 == icon["y"] + icon["height"] / 2 == 237
assert revealed["ariaHidden"] is None
assert snapshots["search-hidden"]["recent"][0]["ariaHidden"] == "true"
final = snapshots["final-surface"]
assert final["layout"]["scrollY"] == final["visual"]["offsetTop"] == final["dialogCount"] == final["inertCount"] == 0
assert final["visual"]["height"] == 896 and final["share"]["card"] is None
assert after["path"] == "/main/feed" and not after["activeIsEditable"]

captures = []
(HERE / "captures").mkdir(exist_ok=True)
for name in ["share-open-native", "share-edge-midscroll-native", "share-edge-settled-native", "share-friends-native", "search-revealed-native"]:
    source = HERE / "private" / (name + ".png")
    dest = HERE / "captures" / source.name
    shutil.copyfile(source, dest)
    captures.append({"file": str(dest.relative_to(HERE)), "sha256": sha(dest), "method": "native screenshot, unmodified", "pixels": [828, 1792]})

evidence = {
    "task": "imac-continue-after-source", "execution": "imac-mvaqfrpa-icceh",
    "inputCommit": "2e6d1d4646036e1a7e240c33176f8623a385a93c", "installedR": "8de78a8b100e91055ed02401c9864bdb53af21c2",
    "installedEntry": after["entries"], "device": "iPhone11 / iOS27.0(24A437) / USB / 414x896 points",
    "inputMethod": "WebDriverAgent16.15.0 XCTest-synthesised input; exclusive iphone hold",
    "inspectionMethod": "Read-only Web Inspector geometry, API GET and hashed preservation metadata",
    "commandCount": len(actions), "rawReceiptHashesMatch": True, "inspectionTimeouts": timeouts,
    "preservation": {"before": before["at"], "after": after["at"], "account": 28, "meStatus": 200,
                     "all24DraftValuesEqual": True, "wholeJournalHashEqual": True, "allBindingHashesEqual": True,
                     "durableMatchesWorking": True, "actions": 0, "mutations": 0,
                     "searchHistoryCount": 4, "searchHistoryHashEqual": True, "textTyped": False},
    "snapshots": snapshots, "recipientRead": projection, "captures": captures, "seamPixels": seam(),
    "cleanup": {"mainFeed": True, "keyboardClosed": True, "noDialogsOrInertResidue": True, "noEditableFocus": True,
                "exclusiveLockReleased": True, "lockStatusObserved": {"ok": True, "holder": None}},
    "limitations": ["No candidate fix, build, install, independent source clearance or owner acceptance.",
                    "Null profile projection prevents actual friend-avatar decode evidence. Stored descriptors and denied fixtures remain server/client work.",
                    "Share edge failure reproduced at one scale/orientation; transitions, other counts and Android still need candidate checks.",
                    "Search remove was revealed/hidden only; no deletion or history replay performed.",
                    "Three inspector reads timed out; bounded repeat reads succeeded. No failure inferred from those timeouts."]
}
(HERE / "evidence.json").write_text(json.dumps(evidence, indent=2) + "\n")
print(json.dumps({"pass": True, "receipts": len(actions), "samples": len(snapshots), "preservedDrafts": 24, "historyPreserved": 4, "captures": len(captures), "inspectionTimeouts": len(timeouts)}))
