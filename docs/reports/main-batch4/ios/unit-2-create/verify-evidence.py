"""Package local Create evidence without connecting to or modifying the phone."""
from pathlib import Path
from datetime import datetime
import hashlib
import json
import shutil

HERE = Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE / (name + "-result.json")).read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


actions = [json.loads(line) for line in (HERE / "actions.jsonl").read_text().splitlines()]
assert all(row["exit"] == 0 for row in actions)
assert len({row["name"] for row in actions}) == len(actions)
assert all(sha(HERE / row["result"]) == row["result_sha256"] for row in actions)
before, after = read("before-preservation"), read("final-preservation")
values = lambda obj: {(row["account"], row["key"], row["type"]): row["valueHash"] for row in obj["working"]["rowValueHashes"]}
assert before["account"] == after["account"] == 28
assert before["meStatus"] == after["meStatus"] == 200
assert values(before) == values(after)
assert before["hashes"] == after["hashes"]
assert before["entries"] == after["entries"]
for obj in [before, after]:
    journal = obj["working"]["journal"]
    assert journal["byType"] == {"draft": 24}
    assert journal["actions"] == journal["mutations"] == 0 and not journal["unknownTypes"]
    assert obj["durable"]["matchesWorking"]

snapshots = {}
for path in sorted(HERE.glob("*-geometry-result.json")):
    d = json.loads(path.read_text())
    name = path.name.removesuffix("-result.json")
    snapshot = {key: d[key] for key in ["at", "path", "layout", "visual", "root", "shell", "create", "createHeader", "createBody", "createPanel", "createVariables", "keyboardAttribute", "textStyles", "dialogs", "inertCount"] if key in d}
    snapshot["raw_sha256"] = sha(path)
    snapshot["fields"] = [{key: field[key] for key in ["tag", "type", "rect", "scrollTop", "valueLength", "selectionStart", "selectionEnd", "focused", "fontSize"]} for field in d["fields"] if field["type"] != "file"]
    snapshots[name] = snapshot

first = snapshots["create-first-focus-geometry"]
address = snapshots["create-address-geometry"]
lower = snapshots["create-description-focused-geometry"]
assert first["layout"]["scrollY"] == 61
assert address["layout"]["scrollY"] == 214
assert lower["layout"]["scrollY"] == 284
assert lower["visual"]["height"] == 508 and lower["keyboardAttribute"] is False
assert lower["createBody"]["clientHeight"] == 362
assert snapshots["create-description-typed-geometry"]["fields"][-1]["valueLength"] == 5
assert snapshots["create-description-multiline-geometry"]["fields"][-1]["valueLength"] == 14
assert all(field["valueLength"] == 0 for field in snapshots["create-description-cleared-geometry"]["fields"])
assert snapshots["create-description-reopened-geometry"]["createBody"]["scrollTop"] == 1348
assert snapshots["create-user-scroll-geometry"]["createBody"]["scrollTop"] == 1471
assert snapshots["create-user-scroll-settled-geometry"]["createBody"]["scrollTop"] == 1471
for name in ["after-create-close-geometry", "final-feed-geometry"]:
    d = snapshots[name]
    assert d["layout"]["scrollY"] == d["visual"]["offsetTop"] == 0
    assert d["create"] is None and d["dialogs"] == d["inertCount"] == 0
assert after["path"] == "/main/feed" and not after["activeIsEditable"]

captures = []
captions = {
    "create-first-focus": "First focus: title and Back painted; accessory-region background gap visible.",
    "create-description-typed": "Two-line description: caret painted, Create title and Back absent.",
    "create-description-multiline-settled": "Delayed five-line capture: caret painted, Create title and Back absent despite compensating DOM/AX bounds. Historical filename retained.",
    "create-user-scroll": "Title and Back painted after text clearing, keyboard close/reopen and user swipe; not a no-input repaint of the multiline state.",
}
(HERE / "captures").mkdir(exist_ok=True)
for name in ["create-first-focus", "create-description-typed", "create-description-multiline-settled", "create-user-scroll"]:
    source = HERE / "private" / (name + ".png")
    dest = HERE / "captures" / source.name
    if dest.exists():
        assert dest.read_bytes() == source.read_bytes(), "Keep the original published capture"
    else:
        shutil.copyfile(source, dest)
    captures.append({"file": str(dest.relative_to(HERE)), "sha256": sha(dest), "method": "native screenshot, unmodified", "pixels": [828, 1792], "caption": captions[name]})

ax = json.loads((HERE / "private/create-description-multiline-ax.json").read_text())
native_elements = []


def walk(node):
    if node.get("label") in ["Create your new verse", "Back"] or node.get("type") == "Keyboard":
        native_elements.append({key: node.get(key) for key in ["type", "label", "frame", "isVisible"]})
    for child in node.get("children", []):
        walk(child)


walk(ax)
by_name = {row["name"]: row for row in actions}
date = lambda name: datetime.fromisoformat(by_name[name]["at"])
typing_to_capture = (date("create-description-multiline-settled") - date("extend-description-probe")).total_seconds()
assert typing_to_capture == 46.482732
start = actions.index(by_name["extend-description-probe"])
end = actions.index(by_name["create-description-multiline-settled"])
assert [row["operation"] for row in actions[start + 1:end]] == ["screenshot", "inspect"]
header_paint_review = {
    "finding": "B4-IOS-R1",
    "reviewCommit": "a2ee86a498e3c7b47bbf8854397dcb4a28626d37",
    "method": "Manual reinspection of the four original published PNGs; no new device observation or automatic header detector.",
    "lastMultilineTypingReceipt": by_name["extend-description-probe"]["at"],
    "delayedCaptureReceipt": by_name["create-description-multiline-settled"]["at"],
    "receiptIntervalSeconds": typing_to_capture,
    "interveningOperations": [row["name"] for row in actions[start + 1:end]],
    "axReceipt": by_name["create-description-multiline-ax"]["at"],
    "laterVisibleCaptureReceipt": by_name["create-user-scroll"]["at"],
    "interveningInputBeforeLaterVisibleCapture": [row["name"] for row in actions[end + 1:actions.index(by_name["create-user-scroll"])] if row["operation"] in ["tap", "type", "swipe"]],
    "axInterpretation": "settledNativeHeaderAndKeyboard is the historical AX field name. Its frames/isVisible values and compensating DOM bounds do not prove painted title/Back visibility.",
    "outcome": "Title/Back absent in delayed multiline PNG; present on first focus and later after further input. Header painting is inconsistent across sampled states; cause and corrected candidate painting remain open.",
    "timingLimit": "Receipt times are not compositor times; the interval was not continuously recorded. No claim of continuous absence for the entire interval or spontaneous recovery without input.",
}
result = {
    "task": "imac-continue-after-source", "execution": "imac-mvapx9dw-4v4c8",
    "inputCommit": "315e8c8f64e66c78535bf6b3c80bd3cc8eb502ad", "installedR": "8de78a8b100e91055ed02401c9864bdb53af21c2",
    "installedEntry": after["entries"], "device": "iPhone11 / iOS27.0(24A437) / USB / 414x896 points",
    "inputMethod": "WebDriverAgent16.15.0 XCTest-synthesised input; exclusive iphone hold",
    "inspectionMethod": "Read-only Web Inspector geometry and hashed recovery metadata",
    "commandCount": len(actions), "receiptHashesMatch": True,
    "recorderInterruption": "Duplicate screenshot/inspect name create-first-focus rejected before inspection; no capture overwritten. Driver exited and lock released; reacquired with unique name. Not an app failure.",
    "preservation": {"before": before["at"], "after": after["at"], "account": 28, "meStatus": 200,
                     "all24DraftValuesEqual": True, "wholeJournalHashEqual": True, "allBindingHashesEqual": True,
                     "durableMatchesWorking": True, "actions": 0, "mutations": 0,
                     "createFormValueLengths": [0, 0, 0], "temporaryDescriptionLengths": [0, 5, 14, 0]},
    "snapshots": snapshots, "captures": captures, "settledNativeHeaderAndKeyboard": native_elements,
    "headerPaintReview": header_paint_review,
    "cleanup": {"mainFeed": True, "keyboardClosed": True, "noDialogsOrInertResidue": True, "noEditableFocus": True, "exclusiveLockReleased": True},
    "limitations": ["DOM/AX header bounds compensate, but Create title and Back are absent in the delayed multiline capture, 46.482732 seconds after typing. Later visible header follows further input. Painted visibility is not established by AX isVisible; cause and candidate header painting remain open.",
                    "Sampled multiline caret remains visible and inner form scrolls while typing. No invisible-caret or complete reveal guarantee established.",
                    "Empty preview center swallowed bounded swipes; margin swipes scroll. Selected-image repositioning was not exercised.",
                    "No runtime fix, install, candidate clearance or owner acceptance."]
}
(HERE / "evidence.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"pass": True, "receipts": len(actions), "samples": len(snapshots), "preservedDraftValues": 24, "publishedCaptures": len(captures)}))
