"""Offline verification; run from the repository root. No network or device writes."""
import hashlib
import json
import subprocess
from pathlib import Path

folder = Path(__file__).resolve().parent
receipt = json.loads((folder / "verification.json").read_text())
before = json.loads((folder / "before.json").read_text())
after = json.loads((folder / "final.json").read_text())
assert before["accountIds"] == after["accountIds"] == ["30"]
for key in ("rows", "journalHash", "cookieValuesHash"):
    assert before[key] == after[key], key
assert sum(row["type"] == "draft" for row in before["rows"]) == 12
assert sum(row["type"] == "action" for row in before["rows"]) == 0
status = json.loads((folder / "device-final-status.json").read_text(encoding="utf-8-sig"))
assert not status["forwards"] and not status["lock"]
assert not status["screen"]["keyboardShown"]
assert sum(receipt["browserAssertions"].values()) == receipt["browserTotal"] == 443
for name, count in receipt["browserAssertions"].items():
    result = json.loads((folder / (name + "-results.json")).read_text())
    assert result.get("passed", len(result["results"])) == count
server = receipt["serverSource"]
path = receipt["bindingMismatch"]["path"]
blob = subprocess.check_output(["git", "show", server + ":" + path])
release = json.loads(subprocess.check_output(["git", "show", server + ":shared/legal/release.json"]))
actual = hashlib.sha256(blob).hexdigest()
assert actual == receipt["bindingMismatch"]["actualCanonicalSource"]
assert release["sourceBindings"][path] == receipt["bindingMismatch"]["recorded"] != actual
assert not receipt["build"]["completed"] and not receipt["build"]["installed"]
assert not receipt["build"]["syncRan"] and not receipt["build"]["gradleRan"]
assert "source_mismatch:" + path in (folder / "build-failure.txt").read_text()
print("PASS: 443 browser assertions; unchanged account/12 drafts/session; cleanup; exact server binding failure; no install.")
