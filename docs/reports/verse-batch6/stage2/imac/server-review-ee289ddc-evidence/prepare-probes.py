"""Create review-only tests in an isolated backend extraction; never product files."""
from pathlib import Path
import subprocess
import sys

evidence = Path(__file__).resolve().parent
repo = evidence.parents[5]
backend = Path(sys.argv[1]).resolve()
if ".b6-builds" not in backend.parts or backend.name != "backend-logic":
    raise SystemExit("Use an isolated .b6-builds/.../backend-logic extraction")
harness = subprocess.check_output([
    "git", "-C", str(repo), "show",
    "ee289ddcd7b880909931f262bf6bf01fd7dfef6e:backend-logic/tests/verseB6S2Governance.test.mjs",
], text=True)
for suffix, addition in [
    ("governance-boundaries", "governance-boundaries-addition.mjs"),
    ("resolve-only", "resolve-only-addition.mjs"),
    ("grant-recovery", "grant-recovery-addition.mjs"),
]:
    (backend / "tests" / f"imac-{suffix}.test.mjs").write_text(
        harness + "\n" + (evidence / addition).read_text())
logging_harness = harness.replace(
    "return { memory: null, failures: {} };",
    "return { memory: null, failures: {}, logs: [] };")
assert "failures: {}, logs: []" in logging_harness
original = evidence.parent / "server-review-ce9961cd-evidence/invite-logging-real-route-addition.mjs"
(backend / "tests/imac-original-invite-negative.test.mjs").write_text(
    logging_harness + "\n" + original.read_text())
