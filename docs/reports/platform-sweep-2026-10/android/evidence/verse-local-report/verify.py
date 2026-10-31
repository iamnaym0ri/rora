"""Reproduce this checkpoint's provenance and binding checks (no network/writes to product)."""
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = "55e6369c930114b6f16b3121adaecbed38d6ab2b"
SERVER = "211f625cf82ed388067048712da408b7095310f4"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def digest(data):
    return hashlib.sha256(data).hexdigest()


inputs = {
    "docs/reports/platform-sweep-2026-10/android/r3-cs6-post-cp.md": "4a47441c6b2447778309dc73b7807c6ec071345968481924ada83cdcdd075543",
    "docs/reports/platform-sweep-2026-10/android/evidence/cs6-post-cp/verification.json": "632c57e34107dd7547bcecfc0678dfca673980df0dac2d78bf91fef45ad80239",
    "docs/reports/platform-sweep-2026-10/android/legal-binding-request.json": "29fb13ae437e12113994ee8548506191867f2170b63082afab00641636143720",
}
for path, expected in inputs.items():
    assert digest(git("show", f"{BASE}:{path}")) == expected, path
contract_path = "docs/reports/platform-sweep-2026-10/server/contracts/report-reasons-contract.json"
contract_hash = digest((ROOT / contract_path).read_bytes())
assert contract_hash == "4d0a9840b6455c10c03578d24807d453498d72c4e4d853d74506ff3b5b811059"
assert (ROOT / contract_path).read_bytes().replace(b"\r\n", b"\n") == git("show", f"{SERVER}:{contract_path}").replace(b"\r\n", b"\n")
assert not git("diff", SERVER, "--", "backend-logic", "shared/legal", "embed-worker", "rora-admin-portal")
release = json.loads((ROOT / "shared/legal/release.json").read_text(encoding="utf-8"))
mismatches = {p: digest((ROOT / p).read_bytes()) for p, h in release["sourceBindings"].items() if digest((ROOT / p).read_bytes()) != h}
assert list(mismatches) == ["rora-frontend/src/main/sections/FeedSection.jsx"]
assert release["activationAllowed"] is False
guards = {name: json.loads((ROOT / name / "vercel.json").read_text(encoding="utf-8"))["git"]["deploymentEnabled"] for name in ["rora-frontend", "rora-landing", "rora-waitlist"]}
assert all(v is False for v in guards.values())
browser = json.loads((HERE / "browser.json").read_text(encoding="utf-8"))
assert browser["assertions"] == 517 and not browser["errors"] and not browser["external"] and not browser["realApi"]
authored = [
    "rora-frontend/src/blocks/features/actionSheetBlock.jsx",
    "rora-frontend/src/main/moderation/reportSubmission.test.mjs",
    "rora-frontend/tests/fixtures/platform-sweep-verse-report.jsx",
    "rora-frontend/tests/fixtures/platform-sweep-verse-report.html",
    "rora-frontend/tests/fixtures/platform-sweep-verse-report.browser.mjs",
]
result = {
    "base": BASE, "serverSource": SERVER, "merge": "c19d078c462fabb1e2c106dc06b3e31dd24bb0fd",
    "inputs": inputs, "contractSha256": contract_hash, "serverPathsEqualSource": True,
    "browser": {"assertions": 517, "widths": [412, 1280], "pageExceptions": 0, "externalRequests": 0, "realApiRequests": 0},
    "negativeControl": "Pre-edit production sheet failed: 412/message: exact added order",
    "node": {"tests": 16, "pass": 16, "fail": 0},
    "prebuild": {"isolationFiles": 17, "operationsPass": 18, "freezePass": 9813, "freezeTotal": 9813},
    "lint": {"files": 4, "errors": 0, "warnings": 1, "warningInheritedAtBase": True},
    "screenshotsInspected": ["verse-report-412.png", "verse-report-1280.png"],
    "legalBindings": {"matching": 348, "total": 349, "pending": mismatches, "cumulativeRequestFiles": 14, "newBoundFileEdits": 0},
    "activationAllowed": False, "deployGuards": guards,
    "ordinaryBuild": "Not repeated: known pending FeedSection binding; ordinary prebuild proven green; no guard bypass or artifact.",
    "frontendLockSha256": digest((ROOT / "rora-frontend/package-lock.json").read_bytes()),
    "backendLockSha256": digest((ROOT / "backend-logic/package-lock.json").read_bytes()),
    "sourceHashes": {p: digest((ROOT / p).read_bytes()) for p in authored},
    "evidenceHashes": {p.name: digest(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != "verification.json"},
    "phoneActions": 0, "socialLedgerDelta": 0, "mainUiTouched": "none", "migrationApplications": 0,
    "cleanup": "Playwright sweepversereport closed; owned foreground Vite session31304 stopped; no listener4242.",
    "unresolved": ["Post-author media loading/removal consumers", "Look Into/Verse/Hub terminal failed recovery", "Final binding fold, ordinary build, independent and physical reviews, release"],
}
(HERE / "verification.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
print(json.dumps({"inputsVerified": len(inputs), "contract": contract_hash, "bindingMismatches": len(mismatches), "browserAssertions": browser["assertions"]}))
