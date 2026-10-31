"""Delta-only offline receipt checks; never executes saved production scripts."""
import collections
import hashlib
import json
import subprocess
from pathlib import Path

SOURCE = "144e9fe3e376e7a6164297aee0cd55a27b37173a"
PRIOR = "939c6f37bb9becf993fd24c44153d551ec653ddb"
ROOT = "docs/reports/platform-sweep-2026-10/server/"
EXPECTED = {
    "findings.json": "e557159b0c02fb858168c7d628c8fee1561ca81a4b490e42ae031601b66c969f",
    "report.md": "562a39f5bc7a9c2b5fb50df95c0cbaf2480787c341eb8f9deb606dccc11788ea",
    "social-ledger.md": "52b42d7cb15d75184a31f28fbc62ec0ae12ffa641735189908a94366765fbe3b",
    "context.md": "3924a89ae1c9749fc2f16c36f57620d820e18017e6103d40b0f34ab5a148e596",
}
def git(*args):
    return subprocess.check_output(["git", *args])
def blob(path, source=SOURCE):
    return git("show", source + ":" + path)
def record(path):
    return json.loads(blob(ROOT + path))

hashes = {p: hashlib.sha256(blob(ROOT + p)).hexdigest() for p in EXPECTED}
assert hashes == EXPECTED
changed_paths = git("diff", "--name-only", PRIOR, SOURCE).decode().splitlines()
assert len(changed_paths) == 12
assert all(p.startswith(ROOT) for p in changed_paths)
old = {f["id"]: f for f in json.loads(blob(ROOT + "findings.json", PRIOR))}
findings = record("findings.json")
required = set("id workstream surface title criterion severity evidence status supersedes proposed_fix owner_decision_needed".split())
assert len(findings) == len({f["id"] for f in findings}) == 60
assert all(required <= f.keys() and f["evidence"] for f in findings)
changed = [f["id"] for f in findings if old.get(f["id"]) != f]
assert {i[-3:] for i in changed} == {"002", "010", "011", "015", "024", "027", "060"}
assert all(f["supersedes"] == old[f["id"]]["supersedes"] for f in findings if f["id"] in old)
assert all(any(pin in f["criterion"] for pin in ["28 Oct 2026", "5.0.0"]) for f in findings if f["id"] in changed)
severity = dict(collections.Counter(f["severity"] for f in findings))
status = dict(collections.Counter(f["status"] for f in findings))
assert severity == {"P0": 5, "P1": 13, "P2": 26, "P3": 16}
assert status == {"open": 48, "fixed-unverified": 8, "verified": 2, "deferred": 1, "accepted-risk": 1}
assert sum(f["owner_decision_needed"] for f in findings) == 30
assert blob(ROOT + "social-ledger.md") == blob(ROOT + "social-ledger.md", PRIOR)
ledger = "evidence/catalog/ledger-reversal-proof-results.json"
assert blob(ROOT + ledger) == blob(ROOT + ledger, PRIOR)
assert hashlib.sha256(blob(ROOT + ledger)).hexdigest() == "d26171f96f3a1d673a99d550d002878eb90e3754f49d594cf0824463d57af04d"
assert blob(ROOT + "evidence/catalog/ro-client.mjs") == blob(ROOT + "evidence/catalog/ro-client.mjs", PRIOR)
receipts = {}
for name in ["d2-media-gates", "d2-text-policy"]:
    r = record("evidence/catalog/" + name + "-results.json")
    assert r["readOnly"] == "on"
    assert all(v["ok"] for v in r["result"].values())
    script = blob(ROOT + "evidence/catalog/" + name + ".mjs").decode()
    assert 'await withReadOnly(' in script
    receipts[name] = r["result"]
media = receipts["d2-media-gates"]
jobs = collections.Counter()
for row in media["jobsByStatus"]["rows"]:
    jobs[row["status"]] += row["n"]
assert dict(jobs) == {"done": 49, "skipped": 36}
assert media["failedJobs"]["rows"] == [{"n": 0}]
assert not media["strandedHolds"]["rows"]
assert media["stateGateBlocks"]["rows"] == [{"subject_type": "post", "mode": "enforce", "held": True, "n": 9}]
assert receipts["d2-text-policy"]["shape"]["rows"] == [{"version": "1.1.0", "string_entries": 15, "object_entries": 0, "quarantine_score": "0.9", "flag_score": "0.6"}]
assert record("evidence/npm-audit-root.json")["metadata"]["vulnerabilities"]["total"] == 0
assert record("evidence/npm-audit-aestheticBuilder.json")["metadata"]["vulnerabilities"]["moderate"] == 1
for path in ["rora-frontend/vercel.json", "rora-landing/vercel.json", "rora-waitlist/vercel.json"]:
    assert json.loads(blob(path))["git"]["deploymentEnabled"] is False
    assert json.loads(Path(path).read_text())["git"]["deploymentEnabled"] is False
assert json.loads(blob("shared/legal/release.json"))["activationAllowed"] is False
result = {
    "source": SOURCE, "prior": PRIOR,
    "proof": "offline git/JSON; server saved live receipts inspected, not re-executed",
    "artifactHashes": hashes, "changedPaths": changed_paths, "changedFindings": changed,
    "recordCount": 60, "severity": severity, "status": status, "ownerDecisionCount": 30,
    "supersedes": "unchanged", "serverLedger": "unchanged; prior acceptance carries",
    "newReadOnlyReceipts": 2, "newQueryErrors": 0, "mediaJobCounts": dict(jobs),
    "mediaJobFailed": 0, "strandedHolds": 0, "recordedGateBlocksEnforce": 9,
    "gateModeLiveValue": "UNKNOWN (owner supplies); counts are not an environment inspection",
    "guards": 3, "activationAllowed": False, "assertions": "pass",
    "limits": "Does not certify all paths, current production, phone cleanup, policy activation or owner acceptance.",
}
Path(__file__).with_name("verification.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"assertions": "pass", "records": 60, "hashes": 4, "changedFindings": changed, "newReadOnlyReceipts": 2}))
