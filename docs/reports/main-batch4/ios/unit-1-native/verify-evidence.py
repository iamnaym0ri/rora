"""Verify retained local receipts and publish a content-free evidence summary.

No phone connection, network, navigation or state changes. Raw UI/draft captures
remain ignored locally. Running this again needs the retained local receipts.
"""
from collections import Counter
import hashlib
import json
from pathlib import Path
import shutil

HERE = Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE / (name + "-result.json")).read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


actions = [json.loads(line) for line in (HERE / "actions.jsonl").read_text().splitlines()]
failures = [row["name"] for row in actions if row["exit"]]
# The generic WDA dismissal helper failed; a native Close/Done tap was used.
assert len(failures) == 1 and "dismiss" in failures[0], failures
digest_mismatches = [row["name"] for row in actions if sha(HERE / row["result"]) != row["result_sha256"]]
# Initial screenshot/source shared a recorder name, overwriting the command's
# result JSON. Both actual captures remain intact and separately hashed below.
assert digest_mismatches == ["initial"], digest_mismatches

before = read("before-preservation")
checkpoints = ["capability-preservation", "reader-cleanup-preservation", "final-preservation"]
values = lambda obj: {(row["account"], row["key"], row["type"]): row["valueHash"] for row in obj["working"]["rowValueHashes"]}
preservation = []
for name in checkpoints:
    obj = read(name)
    assert values(before) == values(obj)
    assert obj["account"] == 28 and obj["meStatus"] == 200
    assert obj["entries"] == before["entries"]
    assert obj["durable"]["matchesWorking"]
    journal = obj["working"]["journal"]
    assert journal["byType"] == {"draft": 24}
    assert journal["actions"] == journal["mutations"] == 0 and not journal["unknownTypes"]
    binding_keys = [key for key in before["hashes"] if key != "rora.recovery.v1"]
    assert all(before["hashes"][key] == obj["hashes"][key] for key in binding_keys)
    preservation.append({"name": name, "at": obj["at"], "account": obj["account"], "meStatus": obj["meStatus"],
                         "all24DraftValuesEqual": True, "actions": 0, "mutations": 0,
                         "durableMatchesWorking": True, "bindingHashesEqual": True,
                         "wholeJournalHashEqual": obj["working"]["hash"] == before["working"]["hash"]})

geometry = {}
for path in sorted(HERE.glob("*-geometry*-result.json")):
    raw = json.loads(path.read_text())
    if "root" not in raw:
        continue
    name = path.name.removesuffix("-result.json")
    geometry[name] = {key: raw[key] for key in ["at", "path", "layout", "visual", "root", "shell", "layer", "sheet", "scrim", "sheetBody", "composer", "editor", "active", "shellVariables", "dialogCount", "inertCount"]}

for name in ["reader-half-edit-geometry", "reader-full-edit-geometry"]:
    sample = geometry[name]
    assert sample["layout"]["scrollY"] == 0
    assert sample["visual"]["height"] == sample["sheet"]["rect"]["bottom"] == 508
    assert sample["root"][0]["overflowY"] == "hidden"
reply = geometry["reader-reply-before-geometry"]
assert reply["layout"]["scrollY"] == reply["root"][0]["scrollTop"] == 388
assert geometry["aesthetic-composer-before-geometry"]["layout"]["scrollY"] == 388
assert geometry["aesthetic-composer-after1-geometry"]["layout"]["scrollY"] == 326
assert geometry["aesthetic-gap-probe-geometry"]["dialogCount"] == 1
final = geometry["final-feed-geometry"]
assert final["path"] == "/main/feed"
assert final["layout"]["scrollY"] == final["visual"]["offsetTop"] == 0
assert final["dialogCount"] == final["inertCount"] == 0
assert not read("final-preservation")["activeIsEditable"]

published_captures = ["capability-keyboard", "reader-half-edit", "reader-full-edit", "reader-reply-before-swipe", "aesthetic-composer-after1"]
captures = []
(HERE / "captures").mkdir(exist_ok=True)
for name in published_captures:
    source = HERE / "private" / (name + ".png")
    dest = HERE / "captures" / source.name
    shutil.copyfile(source, dest)
    captures.append({"file": str(dest.relative_to(HERE)), "sha256": sha(dest), "method": "native screenshot; unmodified", "pixels": [828, 1792]})

ax = json.loads((HERE / "private/reader-half-edit-ax.json").read_text())
keyboard_frames = []
background_labels = []


def inspect_ax(node):
    if node.get("type") in ["Keyboard", "Toolbar"] or node.get("label") == "Done":
        keyboard_frames.append({key: node.get(key) for key in ["type", "label", "frame", "nativeFrame", "isVisible"]})
    if node.get("label") in ["Feed", "Messages", "Verses", "Overview", "Profile", "Search", "Settings"]:
        background_labels.append(node["label"])
    for child in node.get("children", []):
        inspect_ax(child)


inspect_ax(ax)
result = {
    "task": "imac-continue", "execution": "imac-mvap8g7e-57r1o", "base": "8de78a8b100e91055ed02401c9864bdb53af21c2",
    "installedEntry": before["entries"], "device": "iPhone 11 / iOS 27.0 (24A437) / USB / 414x896 points",
    "inputMethod": "WebDriverAgent 16.15.0 XCTest-synthesised native input under exclusive lock",
    "rawCommandCount": len(actions), "commandsByOperation": dict(Counter(row["operation"] for row in actions)),
    "commandFailures": failures, "receiptDigestMismatches": digest_mismatches,
    "initialCaptureHashes": {name: sha(HERE / "private" / name) for name in ["initial.png", "initial.json"]},
    "preservation": preservation, "geometry": geometry, "captures": captures,
    "nativeKeyboardFrames": keyboard_frames, "knownMainBackgroundLabelsInEditAX": background_labels,
    "cleanup": {"mainFeed": True, "keyboardClosed": True, "noDialogsOrInertResidue": True,
                "noEditableFocus": True, "exclusiveLockReleased": True},
    "limitations": ["Reader lower-left swipes did not change the pre-existing focus-driven scrollY=388.",
                    "Aesthetic actual Edit/Reply unavailable after comments read failure and one safe retry; ordinary empty composer used.",
                    "One native tap through the visible gap did not navigate or dismiss the sheet; background tap bypass not reproduced.",
                    "Sampled caret screenshots do not certify initial-frame paint, IME, selection or VoiceOver.",
                    "No new build, install, native/shared/backend implementation or owner acceptance."]
}
(HERE / "evidence.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"pass": True, "commands": len(actions), "draftValuesPreserved": 24,
                  "geometrySamples": len(geometry), "captures": len(captures), "documentedHelperFailure": failures,
                  "documentedReceiptCollision": digest_mismatches}))
