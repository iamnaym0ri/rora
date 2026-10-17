"""Offline exact-publication review: immutable artifacts, scope and bindings."""
from pathlib import Path
import datetime
import hashlib
import json
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOURCE = "2fb0be782b152b83553d5304c053738dc10a3dad"
BASE = "8de78a8b100e91055ed02401c9864bdb53af21c2"
PRIOR = "b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9"
NODE = Path.home() / ".local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def show(path, ref=SOURCE):
    return git("show", f"{ref}:{path}")


expected = {
    "contracts.md": "1812f6d888d50b0e06badb213f3a7215ffe6c9967343515bcac0953749fc172c",
    "server/reader-fixes.md": "55a5096380a0a5fcba4e0c03d6e53613413c23858770497a30e8d2111823024b",
    "server/evidence/reader-avatar-media.json": "63a1b82d61a2ec6cbb72a1b0ceeed65ef3f92afb337070a92e21c77e99249de0",
    "server/evidence/reader-fixes-tests.txt": "deb7a3c64717757328fb33f3c679692cd4abe5acaab5a5d6d95ca853b5709f1e",
    "server/evidence/reader-participation-baseline.json": "5aaf49d47d5bc7a1f19e971477624f9c21ce9ba7a53455c2aca313b299fb8554",
}
for path, digest in expected.items():
    assert hashlib.sha256(show("docs/reports/main-batch4/" + path)).hexdigest() == digest
subprocess.run(["git", "merge-base", "--is-ancestor", BASE, SOURCE], cwd=ROOT, check=True)
subprocess.run(["git", "merge-base", "--is-ancestor", PRIOR, SOURCE], cwd=ROOT, check=True)
changed = git("diff", "--name-only", PRIOR, SOURCE).decode().splitlines()
runtime = [path for path in changed if path.startswith("backend-logic/") and not path.startswith("backend-logic/tests/")]
assert runtime == ["backend-logic/roraArch/contracts/versePostReadRule.js", "backend-logic/roraArch/services/contentDeliveryService.js", "backend-logic/verseArch/recipes/readerRuntimeService.js"]
assert not any("/sql/" in path or "migration" in path.lower() for path in changed)
trees = {}
for path in ["rora-frontend", "shared", "scripts"]:
    values = [git("rev-parse", f"{ref}:{path}").decode().strip() for ref in [BASE, SOURCE, "HEAD"]]
    assert len(set(values)) == 1
    trees[path] = values[0]
backend = git("rev-parse", f"{SOURCE}:backend-logic").decode().strip()
assert backend == "0a779b8bb03dfc9b6d9fa726d552367df30a3b3d"

receipt = json.loads(show("docs/reports/main-batch4/server/evidence/reader-fixes-legal.json"))
for row in receipt["runtimeFiles"]:
    assert hashlib.sha256(show(row["path"])).hexdigest() == row["sha256"]
legal_run = subprocess.run([str(NODE), "--input-type=module", "-e", """
import assert from 'node:assert/strict';
import {assertLegalArtifactIntegrity} from './shared/legal/releaseGuard.mjs';
const release=assertLegalArtifactIntegrity({verifySources:true});
assert.equal(release.activationAllowed,false);
assert.equal(Object.keys(release.sourceBindings).length,306);
process.stdout.write(JSON.stringify({bindings:Object.keys(release.sourceBindings),activationAllowed:false}));
"""], cwd=ROOT, capture_output=True, text=True, check=True)
legal = json.loads(legal_run.stdout)
assert not set(changed).intersection(legal["bindings"])
# Every binding reads identical bytes in HEAD and reviewed SOURCE; the changed
# backend paths are explicitly outside this manifest, not silently skipped.
head_delta = git("diff", "--name-only", "HEAD", SOURCE).decode().splitlines()
assert not set(head_delta).intersection(legal["bindings"])

media = json.loads(show("docs/reports/main-batch4/server/evidence/reader-avatar-media.json"))
a, b = media["avatars"]
assert [a["personaId"], b["personaId"]] == ["315", "392"]
assert [a["verseId"], b["verseId"]] == ["219", "303"]
assert a["objectKeyHash"] == b["objectKeyHash"]
assert a["projection"]["changed"] and not b["projection"]["changed"]
for avatar in [a, b]:
    assert avatar["projection"]["sameIdentity"] and avatar["projection"]["approvedOrigin"]
    assert avatar["owned"][0]["id"] == "0f525528-38e1-43f4-964e-196c8173af16"
    assert [p["viewerId"] for p in avatar["permissions"]] == [None, 28, 30]
    assert all(p["allowed"] for p in avatar["permissions"])
    byte_check = avatar["bytesCheck"]
    assert byte_check["status"] == 200 and byte_check["bytes"] == 60474
    assert byte_check["sha256"] == "4b2ee91073952b0b029893631e11117613b9b709c7adf924195540d09c6f1285"
    assert byte_check["decoded"] == {"width": 736, "height": 736, "channels": 3, "bytes": 736*736*3}
assert any(r["source_table"] == "verse_sub_accounts" and r["source_id"] == "315" and r["active"] for r in a["references"])
assert not any(r["source_table"] == "verse_sub_accounts" for r in b["references"])
assert media["sessionsReadOrCreated"] == media["socialWrites"] == 0

historical = json.loads(show("docs/reports/main-batch4/server/evidence/reader-participation-baseline.json"))
assert historical["baseline"] == historical["current"]
assert historical["current"]["exitCode"] == 1
assert len([row for row in historical["current"]["checks"] if row.startswith("✗")]) == 3
assert show(historical["test"]) == show(historical["test"], BASE)
for path in historical["sourceReadPaths"]:
    if path != "backend-logic/verseArch/recipes/readerRuntimeService.js":
        assert show(path) == show(path, BASE)
assert b"77 passed (77)" in show("docs/reports/main-batch4/server/evidence/reader-fixes-tests.txt")
run = json.loads((HERE / "runtime-checks.json").read_text())
assert run["reviewedCommit"] == SOURCE and run["checksPassed"] == 23 and run["paginationCases"] == 1536
result = {
    "recordedAtUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "reviewedCommit": SOURCE, "baseline": BASE, "priorReview": PRIOR,
    "artifactHashes": expected, "changedPaths": changed, "runtimeFiles": receipt["runtimeFiles"],
    "backendTree": backend, "unchangedTrees": trees,
    "legal": {"bindings": 306, "activationAllowed": False, "allReviewedBindingsEqualCheckedHEAD": True, "changedRuntimeBindings": []},
    "runtimeChecks": {"checks": 23, "paginationCases": 1536, "sha256": hashlib.sha256((HERE / "runtime-checks.json").read_bytes()).hexdigest()},
    "historicalParticipation": {"sameRecordedFailures": True, "unchangedTestAndFrontend": True, "rerun": False},
    "mediaEvidence": {"internallyConsistent": True, "liveFetchOrDecodeRepeated": False,
        "referenceLimit": "Persona315 has an active verse_sub_accounts reference; persona392 has only an active user_profiles reference in the supplied capture. Both stored persona descriptors resolve to the same permitted object."},
    "productionOrPhoneAccess": False, "dependencyInstall": False, "serverVitest77IndependentlyRerun": False,
}
(HERE / "verification.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"artifacts": "5/5 PASS", "scope": "3 runtime files", "legal": "306 PASS, inactive", "independentChecks": 23, "paginationCases": 1536}))
