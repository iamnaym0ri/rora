"""Offline delta assertions. Never executes saved production scripts."""
import collections
import hashlib
import json
import subprocess
from pathlib import Path

SOURCE = "240c52d2cf85d59462956ccfa03bd1d5293dc70a"
PRIOR = "144e9fe3e376e7a6164297aee0cd55a27b37173a"
ROOT = "docs/reports/platform-sweep-2026-10/server/"
EXPECTED = {
    "findings.json": "66e8fb36a8afea85e18b3c123e87a0dab8c20770df1b113428773408269ca179",
    "report.md": "2ff33d49ba8b0966d506fec2b2d5f0696dbc0f1485db95e5d4315893953d16b1",
    "evidence/d2/d2-fixtures.tap": "b6e333b290f71c47aad95c0b325f805649e380d22f4e541d8dea311594c77bb1",
    "social-ledger.md": "52b42d7cb15d75184a31f28fbc62ec0ae12ffa641735189908a94366765fbe3b",
    "context.md": "1038b6f9f0e406c3136d17136bd62eabc2e206429d80a579ad663f1034292200",
}
def git(*args):
    return subprocess.check_output(["git", *args])
def blob(path, source=SOURCE):
    return git("show", source + ":" + path)

hashes = {p: hashlib.sha256(blob(ROOT + p)).hexdigest() for p in EXPECTED}
assert hashes == EXPECTED
changed_paths = git("diff", "--name-only", PRIOR, SOURCE).decode().splitlines()
assert set(changed_paths) == {ROOT + p for p in (
    "context.md", "report.md", "findings.json", "evidence/d2/d2-fixtures.tap",
    "evidence/d2/identity-hook-boundary.test.mjs")}
old = {f["id"]: f for f in json.loads(blob(ROOT + "findings.json", PRIOR))}
findings = json.loads(blob(ROOT + "findings.json"))
changed = [f["id"] for f in findings if old.get(f["id"]) != f]
assert changed == ["PS-SAFE-API-011"]
assert len(findings) == len({f["id"] for f in findings}) == 60
assert all(f["supersedes"] == old[f["id"]]["supersedes"] for f in findings)
finding = next(f for f in findings if f["id"] == changed[0])
assert finding["supersedes"] == ["R-015"]
assert finding["severity"] == "P0" and finding["status"] == "open"
assert "28 Oct 2026" in finding["criterion"] and "D2-L2" in finding["criterion"]
assert "REFUSED before persistence" in " ".join(finding["evidence"])
severity = dict(collections.Counter(f["severity"] for f in findings))
status = dict(collections.Counter(f["status"] for f in findings))
assert severity == {"P0": 5, "P1": 13, "P2": 26, "P3": 16}
assert status == {"open": 48, "fixed-unverified": 8, "verified": 2, "deferred": 1, "accepted-risk": 1}
assert sum(f["owner_decision_needed"] for f in findings) == 30
for path in ("social-ledger.md", "evidence/catalog/ledger-reversal-proof-results.json"):
    assert blob(ROOT + path) == blob(ROOT + path, PRIOR)
assert not git("diff", "--name-only", PRIOR, SOURCE, "--", ROOT + "evidence/catalog").strip()
assert not git("diff", "--name-only", PRIOR, SOURCE, "--", "backend-logic", "rora-admin-portal", "rora-frontend", "shared").strip()
tap = blob(ROOT + "evidence/d2/d2-fixtures.tap").decode()
assert "# pass 6" in tap and "# fail 0" in tap
for path in ("rora-frontend/vercel.json", "rora-landing/vercel.json", "rora-waitlist/vercel.json"):
    assert json.loads(blob(path))["git"]["deploymentEnabled"] is False
    assert json.loads(Path(path).read_text())["git"]["deploymentEnabled"] is False
assert json.loads(blob("shared/legal/release.json"))["activationAllowed"] is False
git("diff", "--check", PRIOR, SOURCE)
result = {
    "source": SOURCE, "prior": PRIOR, "proof": "C: offline git/JSON delta assertions",
    "artifactHashes": hashes, "changedPaths": changed_paths, "changedFindings": changed,
    "recordCount": 60, "severity": severity, "status": status, "ownerDecisionCount": 30,
    "supersedes": "unchanged; R-015 retained by 011", "productTrees": "unchanged",
    "serverLedgerAndReversalReceipt": "byte-identical; prior acceptance carries",
    "catalogEvidence": "unchanged; no new production read or replay",
    "serverFixtureReceipt": "6/6 attributed; independent focused checks in boundaries.tap",
    "guards": 3, "activationAllowed": False, "assertions": "pass",
    "limits": "Review acceptance is not a product fix, live proof, phone cleanup or owner acceptance.",
}
Path(__file__).with_name("verification.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"assertions": "pass", "hashes": 5, "records": 60, "changedFindings": changed}))
