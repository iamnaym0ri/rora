"""Offline review of exact server publication; no DB, API or phone access."""
import contextlib
import datetime
import hashlib
import io
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOURCE = "b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9"
BASE = "8de78a8b100e91055ed02401c9864bdb53af21c2"
NODE = Path.home() / ".local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def show(path):
    return git("show", f"{SOURCE}:{path}")


def node(source, data=None):
    result = subprocess.run([str(NODE), "--input-type=module", "-e", source],
                            input=data, capture_output=True, cwd=ROOT, check=True)
    return json.loads(result.stdout)


expected = {
    "contracts.md": "624ef90137c7c55c739448b8e2561232ed978ebe98c42d2d3d74fb87f3c3cd0e",
    "server/reader-investigation.md": "0a911c9a633bae648b8ed37ddede64b2807bef516f94979d55d223cc2f5c4bbc",
    "server/baseline-reconciliation.md": "8f42746db72b0718fdf22ab5ca0d51beb1c2142dc3953a9f359a745500773732",
    "server/evidence/reader-inventory.json": "740180aa61318a8525a9b6b5f6b740e560d67b87ce053f2266c3c128d4d2c085",
}
for path, digest in expected.items():
    assert hashlib.sha256(show("docs/reports/main-batch4/" + path)).hexdigest() == digest

changed = git("diff", "--name-only", BASE, SOURCE).decode().splitlines()
assert len(changed) == 8 and all(path.startswith("docs/reports/main-batch4/") for path in changed)
trees = {}
for path in ["backend-logic", "rora-frontend", "shared", "scripts"]:
    values = [git("rev-parse", f"{ref}:{path}").decode().strip() for ref in [BASE, SOURCE, "HEAD"]]
    assert len(set(values)) == 1, path
    trees[path] = values[0]

# Execute the exact reviewed script with only its virtual __file__ relocated
# inside iMac-owned reports. Its unchanged parents[5] still resolves to ROOT.
# It only reads immutable Git evidence and writes its JSON alongside __file__.
script = show("docs/reports/main-batch4/server/evidence/reconcile-baseline.py")
virtual_file = HERE.parent / "server-b9921b88-reconcile-baseline.py"
temporary_output = virtual_file.with_name("baseline-verification.json")
assert not temporary_output.exists(), "Do not overwrite an existing review receipt"
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(script, str(virtual_file), "exec"), {"__file__": str(virtual_file), "__name__": "__main__"})
baseline = json.loads(temporary_output.read_text())
published = json.loads(show("docs/reports/main-batch4/server/evidence/baseline-verification.json"))
assert {k: v for k, v in baseline.items() if k != "atUtc"} == {k: v for k, v in published.items() if k != "atUtc"}
temporary_output.replace(HERE / "baseline-reconciliation.json")

inventory = show("docs/reports/main-batch4/server/evidence/reader-inventory.json")
policy = node("""
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {evaluateSelfVersePostVisibility} from './backend-logic/verseArch/shared/selfVerseVisibilityPolicy.js';
const data = JSON.parse(fs.readFileSync(0, 'utf8'));
assert.equal(data.verses.length, 5); assert.equal(data.works.length, 14);
assert.equal(data.memberships.length, 4); assert.equal(data.visibilityDecisions.length, 28);
for (const m of data.memberships) {
  assert.equal(String(m.user_id), String(m.persona_user_id));
  assert.equal(String(m.verse_id), String(m.persona_verse_id));
  assert.equal(m.deactivated_at, null); assert.equal(m.purged_at, null);
}
for (const observed of data.visibilityDecisions) {
  const work = data.works.find(w => String(w.id) === observed.workId);
  const verse = data.verses.find(v => String(v.verse_id) === String(work.verse_id));
  const membership = data.memberships.find(m => String(m.verse_id) === String(verse.verse_id)
    && Number(m.user_id) === observed.userId && m.status === 'active');
  assert.equal(observed.activeMembership, Boolean(membership));
  const decision = membership ? evaluateSelfVersePostVisibility({ ...work,
    metadata: {reader: {archivedAt: work.archived_at}} }, {userId: observed.userId,
    ownerUserId: verse.owner_user_id, isActiveMember: true}) : {canView:false,reason:'NO_ACTIVE_MEMBERSHIP'};
  assert.deepEqual(observed.nativeDiscussionBeforeModeration, decision);
}
for (const [id, expectedIds] of [[303,['3449','3450','3451','3452']], [228,['2932','2933','2934']],
  [219,['2919','2920','2921','2922']], [222,[]]]) {
  assert.deepEqual(data.works.filter(w=>Number(w.verse_id)===id).map(w=>String(w.id)).sort(),expectedIds);
}
assert.equal(data.verses.find(v=>v.verse_id===222).status,'discarded');
assert.equal(data.health.deployedSha,'79b56524cfd64e52d574a683a9f42fef4a7175e9');
process.stdout.write(JSON.stringify({pass:true,decisions:28,membershipPersonaPairs:4,
  exactFixtureGroups:4,liveDatabaseRead:false,authenticatedHTTP:false}));
""", inventory)

legal = node("""
import assert from 'node:assert/strict';
import {assertLegalArtifactIntegrity, assertLegalReleaseReady} from './shared/legal/releaseGuard.mjs';
const release=assertLegalArtifactIntegrity({verifySources:true});
assert.equal(release.activationAllowed,false);
assert.equal(Object.keys(release.sourceBindings).length,306);
let issues=[];
try { assertLegalReleaseReady({forCollection:false,verifySources:true}); }
catch(error) { assert.equal(error.code,'legal_release_not_ready'); issues=error.issues; }
assert.deepEqual([...issues].sort(),['release_prerequisites_unresolved','terms_selection_mismatch',
  'privacy_selection_mismatch','release_evidence_incomplete'].sort());
process.stdout.write(JSON.stringify({integrity:'PASS',bindings:306,activationAllowed:false,
  futureActivationReady:false,expectedReadinessIssues:issues}));
""")

checks = {}
for name, marker in [("reader-contract.txt", "16/16 passed"), ("feed-contract.txt", "20 assertions passed"),
                     ("client-contract.txt", "# pass 2")]:
    raw = (HERE / name).read_bytes()
    assert marker.encode() in raw
    if name == "client-contract.txt":
        assert b"# fail 0" in raw
    checks[name] = {"result": "PASS", "sha256": hashlib.sha256(raw).hexdigest()}

result = {"recorded_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
          "reviewed_commit": SOURCE, "base": BASE, "artifact_hashes": expected,
          "changed_files": changed, "unchanged_trees": trees,
          "exact_reconciliation_script_sha256": hashlib.sha256(script).hexdigest(),
          "baseline_receipt_recomputed_matches_except_timestamp": True,
          "inventory_policy_recomputation": policy, "legal": legal, "focused_checks": checks,
          "production_or_device_access": False, "runtime_code_changed": False}
(HERE / "verification.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"artifacts": "4/4 PASS", "trees": "PASS", "baseline": "PASS",
                  "policy": "28/28 PASS", "legal": "306/306 PASS", "tests": "16 + 20 + 2 PASS"}))
