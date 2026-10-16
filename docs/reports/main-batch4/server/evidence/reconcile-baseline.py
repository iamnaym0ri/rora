"""Read immutable Git receipts and verify the Batch 4 baseline; no device access."""
import datetime
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[5]
OUT = Path(__file__).with_name("baseline-verification.json")
R = "8de78a8b100e91055ed02401c9864bdb53af21c2"
C = "5d8e78da4ccc2918678b1d188a42be6913d9bd04"
S = "79b56524cfd64e52d574a683a9f42fef4a7175e9"
IOS = "3a1c2cb63d762d88995cc9d4ba77c04924836853"
ANDROID = "69b976adf2b606b79376ca0a9f12d830b65f8ff0"
CONTROL = "a85ec0effb3f2ff05771f36682f68afce669bc63"
PREFIX = "docs/reports/codex-ios-feed-batch3-r12-install-2026-10-14-evidence/"
hashes = {}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def read(commit, path):
    data = git("show", f"{commit}:{path}")
    hashes[f"{commit}:{path}"] = hashlib.sha256(data).hexdigest()
    return json.loads(data)


def ios(name):
    return read(IOS, PREFIX + name + ".json")


receipt = ios("delivery-receipt")
source = ios("exact-source")
installation = ios("installation")
assert receipt["R"] == source["R"] == installation["R"] == R
assert receipt["C"] == installation["C"] == C and receipt["S"] == S
assert installation["inPlace"] and not installation["uninstallOrStorageClear"]
trees = {"root": git("rev-parse", R + "^{tree}").decode().strip()}
for label, path in [("frontend", "rora-frontend"), ("backend", "backend-logic"), ("shared", "shared")]:
    trees[label] = git("rev-parse", f"{R}:{path}").decode().strip()
for label, tree in trees.items():
    assert source[label] == receipt[label] == tree
for ancestor in [C, S]:
    subprocess.run(["git", "merge-base", "--is-ancestor", ancestor, R], cwd=ROOT, check=True)
assert trees["frontend"] == git("rev-parse", f"{C}:rora-frontend").decode().strip()
assert trees["backend"] == git("rev-parse", f"{S}:backend-logic").decode().strip()

boundary, first, final = [ios(n) for n in ["boundary-preflight", "first-launch-preflight", "final-preflight"]]
before, after = [ios(n) for n in ["before-install-persisted", "before-first-launch-persisted"]]
assert all(snapshot["hashes"] == boundary["hashes"] for snapshot in [before, after, first, final])
assert before["rows"] == after["rows"] and len(before["rows"]) == 19
for snapshot in [boundary, first, final]:
    assert snapshot["account"] == 28 and snapshot["meStatus"] == 200
    assert snapshot["durable"]["matchesWorking"]
    assert snapshot["working"]["journal"]["rows"] == boundary["working"]["journal"]["rows"]
    for store in ["working", "durable"]:
        assert snapshot[store]["journal"]["actions"] == snapshot[store]["journal"]["mutations"] == 0
        assert not snapshot[store]["journal"]["unknownTypes"]
for snapshot in [before, after]:
    assert snapshot["pendingActions"] == snapshot["pendingMutations"] == 0
    assert not snapshot["unknownTypes"] and snapshot["durableSerializedRecordContainsExactWorkingJournal"]
stable = lambda rows: [{k: v for k, v in row.items() if k != "expires"} for row in rows]
assert stable(ios("session-before")["session"]) == stable(ios("session-after")["session"])
assert all(ios("signing-equivalence")["checks"].values())
web = ios("installed-web")
assert web["R"] == R and web["allExact"] and web["filesChecked"] == len(ios("web-files")) == 159
assert receipt["debugExecutableSha256"] == ios("debug-artifact")["app"]["binarySha256"]
assert receipt["debugZipSha256"] == ios("debug-package")["sha256"]
app = ios("device-app-identity")
assert app["after"]["url"] == installation["installResult"]["installedApplications"][0]["installationURL"]
assert all(app["before"][key] == app["after"][key] for key in ["bundleIdentifier", "bundleVersion", "version"])
pre = ios("preinstall-api")
assert pre["pass"] and pre["journalUnchanged"] and pre["account"] == 28
assert len(pre["comments"]) == 3 and not pre["missingRecipes"]
assert all(row["status"] == 200 for row in pre["reads"])
assert pre["recipients"]["noDuplicateIds"]
assert len(pre["media"]) == 2 and all(row["status"] == 200 and row["decoded"] for row in pre["media"])
assert final["path"] == "/main/feed" and not final["visibleDialogs"] and not final["activeIsEditable"]
cleanup = ios("cleanup")
assert all(cleanup[key] for key in ["privateCopiesRemoved", "temporaryScreenshotRemoved", "inspectorSessionsClosed"])
android = read(CONTROL, "docs/reports/feed-batch3-release-evidence/android-r12-receipt.json")
original_android = read(ANDROID, "docs/reports/feed-batch3/r12-android-install/delivery-receipt.json")
assert original_android == android
assert all(android[key] == receipt[key] for key in ["R", "C", "S"])
assert all(android[key] == "PASS" for key in ["installation", "preflight", "preservation"])
controls = {}
for name in ["server-candidate-control", "server-candidate", "coordinator-device-handoff"]:
    value = read(CONTROL, f"docs/mobile/product-readiness/c7-2026-10-08/{name}.json")
    assert value["R"] == R and value["C"] == C and value["candidate_revision"] == 12
    controls[name] = value["status"]
assert receipt["ownerAcceptance"] == "PENDING"
result = {
    "atUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "pass": True, "readOnlyEvidenceReconciliation": True,
    "R": R, "C": C, "S": S, "trees": trees,
    "iosReceiptCommit": IOS, "androidReceiptCommit": ANDROID,
    "ios": {"installation": "PASS", "preflight": "PASS", "account": 28,
            "preservedDraftReplyRows": 19, "pendingActions": 0, "pendingMutations": 0,
            "installedWebFilesVerified": 159, "artifactSha256": receipt["debugZipSha256"],
            "freshBoundaryAt": boundary["at"], "finalBoundaryAt": final["at"]},
    "bothReceiptsBindToSameR": True,
    "historicalControls": controls,
    "reconciledState": "R12_ANDROID_AND_IOS_INSTALLED_PREFLIGHT_PASS_WITH_LIMITS",
    "ownerAcceptance": "PENDING", "limits": receipt["limits"],
    "receiptFileSha256": hashes,
}
OUT.write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps({"pass": True, "R": R, "iosPreservedRows": 19, "installedWebFiles": 159,
                  "bothReceiptsBindToSameR": True, "ownerAcceptance": "PENDING"}))
