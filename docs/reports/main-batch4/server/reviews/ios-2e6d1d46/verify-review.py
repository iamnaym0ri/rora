"""Offline independent review of exact published iOS evidence; no device IO."""
from pathlib import Path
from datetime import datetime, timezone
import ast
import hashlib
import json
import struct
import subprocess

SOURCE = "2e6d1d4646036e1a7e240c33176f8623a385a93c"
BASE = "8de78a8b100e91055ed02401c9864bdb53af21c2"
SERVER = "2fb0be782b152b83553d5304c053738dc10a3dad"
PREFIX = "docs/reports/main-batch4/ios/"
HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / ".git").exists())


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def blob(path):
    return git("show", SOURCE + ":" + path)


def load(path):
    return json.loads(blob(path))


def sha(value):
    return hashlib.sha256(value).hexdigest()


out = {"atUtc": datetime.now(timezone.utc).isoformat(), "reviewedSource": SOURCE,
       "acceptedBaseline": BASE, "serverRuntimePreservedFrom": SERVER, "deviceActions": 0,
       "method": "git object checks, published-evidence arithmetic/chronology, syntax parsing; no private raw receipts or device re-execution"}
expected = {
    PREFIX + "unit-2-create.md": "f9280f69454fabf9040fcdca7a641756edd52aaa4f3419f09025ceaab98e1dd7",
    PREFIX + "unit-2-create/evidence.json": "eb7c385cf0904b7a98ef091e00cb3afa02d31b2fa6cd2f865d5faa3cc2d511c3",
    "docs/reports/main-batch4/index.md": "8bc108f304955f267fab7e14256216fc26f6f7647a63a4540dd3a58647b11ba6",
}
out["artifacts"] = [{"path": p, "sha256": sha(blob(p)), "matches": sha(blob(p)) == digest} for p, digest in expected.items()]
assert all(row["matches"] for row in out["artifacts"])
assert subprocess.run(["git", "merge-base", "--is-ancestor", BASE, SOURCE], cwd=ROOT).returncode == 0
changed = git("diff", "--name-only", BASE, SOURCE).decode().splitlines()
assert all(p.startswith(PREFIX) or p == "docs/reports/main-batch4/index.md" for p in changed)
out["changedPaths"] = changed
out["trees"] = {}
for path in ["rora-frontend", "rora-frontend/ios", "backend-logic", "shared", "infra"]:
    before = git("rev-parse", BASE + ":" + path).decode().strip()
    after = git("rev-parse", SOURCE + ":" + path).decode().strip()
    assert before == after
    out["trees"][path] = after

units = {}
for unit, expected_count in [("unit-1-native", 92), ("unit-2-create", 57)]:
    data = load(PREFIX + unit + "/evidence.json")
    actions = [json.loads(row) for row in blob(PREFIX + unit + "/actions.jsonl").decode().splitlines()]
    assert len(actions) == expected_count
    failures = [r["name"] for r in actions if r["exit"] != 0]
    assert failures == (["capability-dismiss"] if unit == "unit-1-native" else [])
    geometry = data.get("snapshots", data.get("geometry"))
    assert len(geometry) == 16
    matches = []
    for name, sample in geometry.items():
        action = next(a for a in actions if a["name"] == name)
        assert action["operation"] == "inspect"
        if "raw_sha256" in sample:
            assert action["result_sha256"] == sample["raw_sha256"]
            matches.append(name)
    captures = []
    for image in data["captures"]:
        path = PREFIX + unit + "/" + image["file"]
        raw = blob(path)
        assert sha(raw) == image["sha256"]
        assert raw[:8] == b"\x89PNG\r\n\x1a\n"
        dims = list(struct.unpack(">II", raw[16:24]))
        assert dims == image["pixels"] == [828, 1792]
        captures.append({"path": path, "sha256": sha(raw), "pixels": dims})
    units[unit] = {"commands": len(actions), "documentedCommandFailures": failures,
                   "geometrySamplesWithNamedInspection": len(geometry), "publishedGeometryDigestLinks": len(matches), "captures": captures,
                   "preservationAssertions": data["preservation"], "cleanupAssertions": data["cleanup"]}
out["units"] = units

create = load(PREFIX + "unit-2-create/evidence.json")
s = create["snapshots"]
first, address, lower = (s[k] for k in ["create-first-focus-geometry", "create-address-geometry", "create-description-focused-geometry"])
assert [v["layout"]["scrollY"] for v in [first, address, lower]] == [61, 214, 284]
assert lower["layout"]["innerHeight"] - lower["visual"]["height"] == 105
assert lower["keyboardAttribute"] is False and lower["visual"]["scale"] == 1
assert lower["createBody"]["clientHeight"] == 362
assert lower["create"]["rect"]["bottom"] - lower["createBody"]["rect"]["bottom"] == 34
assert s["create-lower-before-geometry"]["createBody"]["scrollTop"] == s["create-description-before-geometry"]["createBody"]["scrollTop"] == 733
assert s["create-description-visible-geometry"]["createBody"]["scrollTop"] == 1348
assert s["create-user-scroll-geometry"]["createBody"]["scrollTop"] == s["create-user-scroll-settled-geometry"]["createBody"]["scrollTop"] == 1471
lengths = [s[k]["fields"][-1]["valueLength"] for k in ["create-description-focused-geometry", "create-description-typed-geometry", "create-description-multiline-geometry", "create-description-cleared-geometry"]]
assert lengths == [0, 5, 14, 0]
assert all(f["valueLength"] == 0 for f in s["create-description-cleared-geometry"]["fields"])
for name in ["after-create-close-geometry", "final-feed-geometry"]:
    v = s[name]
    assert v["layout"]["scrollY"] == v["visual"]["offsetTop"] == v["dialogs"] == v["inertCount"] == 0
    assert v["create"] is None
assert s["final-feed-geometry"]["path"] == "/main/feed"
assert not any(f["focused"] for f in s["final-feed-geometry"]["fields"])
out["createGeometryChecks"] = {"passed": True, "documentOffsets": [61, 214, 284], "incorrectKeyboardDifference": 105,
                                "retainedBottomInset": 34, "descriptionLengths": lengths,
                                "centerScroll": [733, 733], "marginScroll": [733, 1348], "laterUserScroll": [1348, 1471, 1471]}

actions = [json.loads(row) for row in blob(PREFIX + "unit-2-create/actions.jsonl").decode().splitlines()]
by_name = {a["name"]: a for a in actions}
typed = by_name["extend-description-probe"]
settled = by_name["create-description-multiline-settled"]
elapsed = (datetime.fromisoformat(settled["at"]) - datetime.fromisoformat(typed["at"])).total_seconds()
between = actions[actions.index(typed) + 1:actions.index(settled)]
assert all(a["operation"] in ["screenshot", "inspect"] for a in between)
assert elapsed > 46
out["headerFindingChronology"] = {
    "lastNativeTyping": typed["at"], "settledCapture": settled["at"], "elapsedSeconds": elapsed,
    "interveningInputs": 0, "laterNativeAx": by_name["create-description-multiline-ax"]["at"],
    "laterUserSwipe": by_name["description-user-scroll"]["at"], "headerVisibleCapture": by_name["create-user-scroll"]["at"],
    "visualAssessment": "Manual inspection: header absent in the hash-verified settled multiline PNG; present in later user-scroll PNG. Layout/AX bounds do not prove raster visibility.",
}

flow = blob("rora-frontend/src/pages/VerseGenerateFlow.jsx").decode()
css = blob("rora-frontend/src/verse-generate.css").decode()
assert 'window.innerHeight - viewport.height > 120' in flow
assert 'root.toggleAttribute("data-keyboard-open"' in flow
assert 'document.querySelector(".main-shell-root") || document.body' in flow
assert 'onPointerDown={visual ?' in flow and 'onPointerMove={visual ?' in flow
assert '.vg-root[data-keyboard-open] .vg-panel' in css
assert 'height: var(--vg-visible-height, 100dvh)' in css
for selector in ['.vg-visual-preview {', '.vg-visual-preview-hero {']:
    assert any('touch-action: none' in part.split('}', 1)[0] for part in css.split(selector)[1:])
out["sourceFindingsMatch"] = True

py_paths = [PREFIX + p for p in ["unit-1-native/drive.py", "unit-1-native/verify-evidence.py", "unit-2-create/verify-evidence.py"]]
for p in py_paths:
    ast.parse(blob(p).decode(), filename=p)
js_paths = [PREFIX + p for p in ["unit-1/viewport-snapshot.js", "unit-1-native/ui-snapshot.js", "unit-1-native/preservation.js", "unit-2-create/create-snapshot.js"]]
parse_js = "const fs=require('node:fs');const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;new AsyncFunction(fs.readFileSync(0,'utf8'));"
for p in js_paths:
    subprocess.run(["node", "-e", parse_js], cwd=ROOT, input=blob(p), check=True)
out["syntaxOnly"] = {"python": py_paths, "javascript": js_paths, "passed": True}
out["limits"] = [
    "Private raw command/storage receipts stay on the iMac. Public raw_sha256 links match the ledger, but raw values and lock release cannot be independently replayed from this checkout.",
    "Preservation booleans and local verifier logic reviewed; no claim of independently re-hashing all 24 stored values.",
    "This review neither rehashes installed app bytes nor reproduces device input. No fix/install/owner acceptance certified.",
]
out["mechanicalChecksPassed"] = True
out["reviewDisposition"] = "changes-required: B4-IOS-R1 correct settled header visibility claims; other reproduced findings supported"
(HERE / "verification.json").write_text(json.dumps(out, indent=2) + "\n")
print(json.dumps({"source": SOURCE, "artifacts": len(expected), "captures": sum(len(u['captures']) for u in units.values()),
                  "geometryDigestLinks": sum(u['publishedGeometryDigestLinks'] for u in units.values()),
                  "mechanicalChecksPassed": True, "headerCaptureDelaySeconds": elapsed, "reviewDisposition": out['reviewDisposition']}))
