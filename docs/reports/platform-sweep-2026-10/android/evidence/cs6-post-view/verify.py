"""Provenance, source ownership, bindings and fixture receipt for this chunk."""
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = "2e0c31c97be3176fdf5bea517100448266bab97e"
SERVER = "211f625cf82ed388067048712da408b7095310f4"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def digest(data):
    return hashlib.sha256(data).hexdigest()


inputs = {
    "docs/reports/platform-sweep-2026-10/server/phase3-round3.md": "03a251e43b14d8af53a99421340005ca24cff2bbcec173afd0fedc9c48856178",
    "docs/reports/platform-sweep-2026-10/server/contracts/report-reasons-contract.json": "4d0a9840b6455c10c03578d24807d453498d72c4e4d853d74506ff3b5b811059",
    "docs/reports/platform-sweep-2026-10/server/context.md": "8a54c56e6e9fea3786056fb627948dad04ae33aabe4d8a3ae311c5919e37c052",
    "backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json": "9f6599a67c90242f1dcd3be04c6b738ea0e303e38c52a114215c6dd3d65fa14a",
    "backend-logic/verseArch/services/verseChildSafetyReport.js": "20882f80186037953b01838f2b11aa699453ac5d10acf124ef69ab8b0741e7a2",
}
for path, expected in inputs.items():
    assert digest(git("show", f"{SERVER}:{path}")) == expected, path
subprocess.run(["git", "merge-base", "--is-ancestor", SERVER, BASE], cwd=ROOT, check=True)
assert not git("diff", SERVER, "--", "backend-logic", "shared/legal", "embed-worker", "rora-admin-portal")
fixture = "rora-frontend/tests/fixtures/platform-sweep-cs6-send-contract.json"
assert digest((ROOT / fixture).read_bytes()) == "f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c"
release = json.loads((ROOT / "shared/legal/release.json").read_text(encoding="utf-8"))
mismatches = {p: digest((ROOT / p).read_bytes()) for p, h in release["sourceBindings"].items() if digest((ROOT / p).read_bytes()) != h}
assert list(mismatches) == ["rora-frontend/src/main/sections/FeedSection.jsx"]
assert release["activationAllowed"] is False
request = json.loads((ROOT / "docs/reports/platform-sweep-2026-10/android/legal-binding-request.json").read_text(encoding="utf-8"))
assert request["boundFilesFinal"] is False and len(request["files"]) == 14
for p, entry in request["files"].items():
    assert entry["required"] == digest((ROOT / p).read_bytes())
guards = {name: json.loads((ROOT / name / "vercel.json").read_text(encoding="utf-8"))["git"]["deploymentEnabled"] for name in ["rora-frontend", "rora-landing", "rora-waitlist"]}
assert all(v is False for v in guards.values())
browser = json.loads((HERE / "browser.json").read_text(encoding="utf-8"))
assert browser["checks"] == 232 and not browser["pageExceptions"] and not browser["externalRequests"] and not browser["realApiRequests"]
authored = [
    "src/components/media/ProtectedImage.jsx", "src/main/contracts/postAdmission.js", "src/main/contracts/postAdmission.test.mjs",
    "src/main/feed/PostMedia.jsx", "src/main/feed/JoinedFeedPost.jsx", "src/main/feed/JoinedVerseMediaTile.jsx", "src/main/feed/PostOpenView.jsx",
    "src/main/components/renderers/RecipePacketCards.jsx", "src/main/components/renderers/RendererFamilies.jsx",
    "src/main/profileLibrary/ProfileVerseLibrary.jsx", "src/main/profileLibrary/SavedContentFocusOverlay.jsx",
    "tests/fixtures/platform-sweep-cs6-post-view.jsx", "tests/fixtures/platform-sweep-cs6-post-view.html", "tests/fixtures/platform-sweep-cs6-post-view.browser.mjs",
]
assert all("rora-frontend/" + p not in release["sourceBindings"] for p in authored)
result = {
    "base": BASE, "serverSource": SERVER, "alreadyIncorporatedIn": "c19d078c462fabb1e2c106dc06b3e31dd24bb0fd",
    "inputs": inputs, "serverPathsEqualSource": True, "repeatMerge": False,
    "contract": {"version": "cs6-send-2026-10-31.3", "sha256": digest((ROOT / fixture).read_bytes())},
    "browser": {"assertions": 232, "widths": [412, 1280], "pageExceptions": 0, "externalRequests": 0, "realApiRequests": 0},
    "negativeControl": "New ProtectedImage status test against BASE actual component: 11 pass / 1 expected fail (known native denial masked as loading).",
    "node": {"tests": 42, "pass": 42, "fail": 0, "files": ["src/main/contracts/postAdmission.test.mjs", "src/main/contracts/editOutcome.test.mjs", "src/platform/protectedMedia.test.mjs"]},
    "lint": {"files": 13, "errors": 0, "warnings": 1, "inheritedWarning": "PostOpenView named postOpenState export; reproduced by linting exact BASE body."},
    "screenshotsInspected": ["cs6-post-view-removed-412.png", "cs6-post-view-image-1280.png"],
    "legalBindings": {"matching": 348, "total": 349, "pending": mismatches, "cumulativeRequestFiles": 14, "newBoundFileEdits": 0, "boundFilesFinal": False},
    "activationAllowed": False, "deployGuards": guards,
    "ordinaryBuild": "Deferred per coordinator: remaining consumers, then FINAL binding request, then server fold and guarded ordinary build. Previous ordinary prebuild9813/9813 carries; no bypass/artifact.",
    "frontendLockSha256": digest((ROOT / "rora-frontend/package-lock.json").read_bytes()),
    "backendLockSha256": digest((ROOT / "backend-logic/package-lock.json").read_bytes()),
    "sourceHashes": {"rora-frontend/" + p: digest((ROOT / "rora-frontend" / p).read_bytes()) for p in authored},
    "evidenceHashes": {p.name: digest(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != "verification.json"},
    "phoneActions": 0, "socialLedgerDelta": 0, "migrationApplications": 0,
    "mainUiTouched": "CS6 post media, safe removals, L2 guidelines and current-packet refresh in Main feed/renderers/Saved/open views; removed-view 48px Close.",
    "cleanup": "Playwright sweeppostview closed; owned foreground Vite47469 stopped; no4242listener;12 inherited untracked entries preserved.",
    "unresolved": ["Native Verse post focus/list consumers", "Look Into/Verse/Hub terminal failed recovery", "FINAL binding request, fold, ordinary build, combined review and physical parity, release"],
}
assert result["frontendLockSha256"] == "2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e"
assert result["backendLockSha256"] == "c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5"
(HERE / "verification.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
print(json.dumps({"inputsVerified": len(inputs), "bindingMismatches": len(mismatches), "browserAssertions": browser["checks"]}))
