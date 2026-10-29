"""Offline checks of the exact fetched server findings. No service connections."""
import collections
import hashlib
import json
import subprocess
from pathlib import Path

SOURCE = "939c6f37bb9becf993fd24c44153d551ec653ddb"
ROOT = "docs/reports/platform-sweep-2026-10/server/"
EXPECTED = {
    "findings.json": "3d180c23c2178f93a34df94a4cb748f491ba97073974957502afbb8acb8e6d10",
    "report.md": "b77d6f3e5e1249c062302506949710bd5b78c45ccfedab7a84ca044038a55682",
    "social-ledger.md": "52b42d7cb15d75184a31f28fbc62ec0ae12ffa641735189908a94366765fbe3b",
    "evidence/catalog/ledger-reversal-proof-results.json": "d26171f96f3a1d673a99d550d002878eb90e3754f49d594cf0824463d57af04d",
    "context.md": "729aa0b7bd4f50b8dc793049c6928a3dfc97b382333188de7acb643b0ea06d5f",
}

def blob(path):
    return subprocess.check_output(["git", "show", SOURCE + ":" + path])

def doc(path):
    return json.loads(blob(ROOT + path))

hashes = {p: hashlib.sha256(blob(ROOT + p)).hexdigest() for p in EXPECTED}
assert hashes == EXPECTED
findings = doc("findings.json")
required = set("id workstream surface title criterion severity evidence status supersedes proposed_fix owner_decision_needed".split())
assert len(findings) == len({x["id"] for x in findings}) == 59
assert all(required <= x.keys() for x in findings)
assert all(x["evidence"] and x["criterion"] and isinstance(x["owner_decision_needed"], bool) for x in findings)
severity = dict(collections.Counter(x["severity"] for x in findings))
status = dict(collections.Counter(x["status"] for x in findings))
assert severity == {"P0": 4, "P1": 15, "P2": 24, "P3": 16}
assert status == {"open": 48, "fixed-unverified": 8, "verified": 2, "deferred": 1}
assert sum(x["owner_decision_needed"] for x in findings) == 30
carried = sorted({old for x in findings for old in x["supersedes"]})
assert {"SR-PURGE-COPYREVIEW-01", "SR-MODHIST-GRANT-01", "W-6", "A07", "A08", "R-033", "R-035", "R-036"} <= set(carried)

paths = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", SOURCE, ROOT + "evidence/catalog"]).decode().splitlines()
receipts = []
query_errors = []
for path in paths:
    if path.endswith("-results.json"):
        record = json.loads(blob(path))
        assert record["readOnly"] == "on", path
        receipts.append(path.removeprefix(ROOT))
        query_errors.extend({"file": path.removeprefix(ROOT), "query": k, "code": v.get("code")} for k, v in record["result"].items() if isinstance(v, dict) and v.get("ok") is False)
    elif path.endswith(".mjs"):
        assert b"withReadOnly" in blob(path), path

ledger = doc("evidence/catalog/ledger-reversal-proof-results.json")["result"]
assert ledger["sessions"]["rows"] == [{"total": 2, "open_now": 0}]
assert {r["action_type"]: r["n"] for r in ledger["audit"]["rows"]} == {
    "content_restored": 2, "content_soft_hidden": 2, "login": 2, "logout": 2, "report_resolved": 2,
}
assert {r["subject_id"] for r in ledger["subjects"]["rows"]} == {"336", "337"}
assert all(r["visibility_state"] == "visible" and r["decision_state"] == "clean" for r in ledger["subjects"]["rows"])
assert len(ledger["reports"]["rows"]) == 2
assert all(r["status"] == "resolved_no_action" for r in ledger["reports"]["rows"])
assert ledger["heldBySweep"]["rows"] == [{"n": 0}]
assert ledger["openReports"]["rows"] == [{"n": 1}]

health = doc("evidence/health-2026-10-28T2326Z.json")
assert health["deployedSha"] == "76f721a63c5261de555501afd6469f12a494b2bb"
legal = json.loads(blob("shared/legal/release.json"))
assert legal["activationAllowed"] is False
assert len(legal["requirements"]) == 14
assert sum(v is False for v in legal["requirements"].values()) == 10
for path in ["rora-frontend/vercel.json", "rora-landing/vercel.json", "rora-waitlist/vercel.json"]:
    assert json.loads(blob(path))["git"]["deploymentEnabled"] is False

result = {
    "source": SOURCE, "proof": "offline git/JSON assertions; server live receipts reviewed, not re-executed",
    "artifactHashes": hashes, "recordCount": len(findings), "severity": severity, "status": status,
    "ownerDecisionCount": 30, "supersedes": carried, "readOnlyReceiptCount": len(receipts),
    "readOnlyReceipts": receipts, "recordedQueryErrors": query_errors,
    "serverLedgerReversal": "supported; message unsend is separately owned by each phone",
    "legalRequirementsFalse": 10, "legalRequirementsTotal": 14, "deploymentGuards": 3,
    "assertions": "pass", "limits": "Does not certify every product path, owner acceptance, phone cleanup, or current production state.",
}
Path(__file__).with_name("verification.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"assertions": "pass", "records": len(findings), "artifactHashes": len(hashes), "readOnlyReceipts": len(receipts), "queryErrors": query_errors}))
