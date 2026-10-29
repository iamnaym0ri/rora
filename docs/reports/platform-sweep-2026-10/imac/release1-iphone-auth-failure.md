# Release 1 iPhone retry — Shield authentication failure

**Blocked: the one benign upload did not publish. No ios-installed receipt is claimed.**
Rora returned HTTP 400, while the known-content health record reports a Shield
`http_401` error. The fail-closed path stopped the image. Owner/provider
configuration must be checked before a new authorized upload.

Task `ios-release`, execution `imac-mvu1jig4-hdels`, attempt 2, PLATFORM-SWEEP
revision 2. Release **662e3cf2f48468b657189c424bf9c95a12ab5f41**, release-source
#1188 and deploy-verified #1226. Phone terms #1145. Previous blocked handoff
#1229 at docs commit 584d4efb was confirmed on the board before work resumed.

## Source and installed build

C/source: fetched exact R from origin/server/platform-sweep-r again. The full
frontend tree is `d41216028d5c9331694ea911e73a62e1c191ccd7`, identical to
ca86a9e1 and installed-source ccee4b3f. Native source identity and the three
input artifact hash checks carry from evidence/release1/source-identity.json.
Round 2 native changes on ios/platform-sweep are not in this release.

I/installed inspection: CoreDevice reports com.rorasocial.app 1.0.0(1).
All 152 installed local web assets match the ordinary ccee4b3f manifest.
The carried ordinary ZIP was freshly rehashed:
`527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
No build, install, fixture build, store action or signing change occurred.
Existing WDA was started using test-without-building, not a Rora build.
The previous XCTest prerequisite was cleared. An attempted read-only DVT
capture could not reach Tunneld; no daemon was started. WDA capture succeeded.

## One upload, exact observed outcome

P2/native: entered the already-joined predefined Aesthetic Verse, opened its
new empty composer and typed `[sweep-test] iPhone Release 1 benign upload 20261029`.
Set this new post's visibility to **Only me**. No Main post or other person's
content was created or changed.

I/setup: generated a deterministic 128×128 PNG with two flat blue/yellow colour
fields (403 bytes; fixture.json contains SHA256). Placed it through the existing
NativeFileInput session boundary and normal change handler using Inspector.
This is file setup, **not native photo-picker proof**. No mock response, endpoint
replacement or fixture app was used; upload used the ordinary installed client.

P2/native: tapped **Post once**. The attempt marker was written before the tap;
no Retry control or second submit was used. The attached passive network observer
persisted no headers, request bodies or unrelated response contents.

| UTC, 29 Oct 2026 | Observation |
|---|---|
| 21:29:21.898 | L /health: deployedSha R, knownContent holding/not_checked, scans 0, both hold counters 0, evidence store unchecked. |
| 21:29:23.595 | P2/I one POST /verses/aesthetic/posts/create from account 28. |
| 21:29:24.820 | I response HTTP 400, ok=false. Only response keys ok,error; no post ID or upload ID. |
| 21:29:25.144 | P2/I app shows “The upload could not be completed right now. Please retry.” Draft remains; no success UI. |
| 21:29:40.151 | L /health: deployedSha R, state ready, evidenceStore ready, scans 1, successRate 0, matcher_error holds 1, not_ready holds 0, lastSuccessAt null; lastErrorAt 21:29:24.771Z, lastErrorReason http_401. |

`ready` here means configuration/bucket readiness; it does not establish a
successful scan. Required success and zero-hold criteria fail. No identifier was
returned, so none is invented. Server correlation uses account 28, the endpoint,
these timestamps and the fixture digest. This is an actual benign-input
configuration failure, not a deliberate block-path test. Match handling remains
mock-only evidence.

## Cleanup and preservation

P2/native: closed the failed composer and confirmed **Discard** for this exact
new test draft only. At 21:30:22.707Z the Aesthetic draft was absent. Never retried,
erased or republished the older Showcase 717 draft.

I/live app GET at 21:30:52.350Z: own Aesthetic persona 1 posts endpoint returned
200, 33 posts, zero matches for the exact test caption; the rendered profile
also contained no matching text. No published post was available to delete.
No DELETE request was sent. C/source at R: knownContent/admissionStage.js drops
bytes and throws on a matcher error before normal staging; createAestheticPost
calls media admission before the post insert and maps the error to 400.
The health “hold” is a counter, not proof of a durable uploaded object. No
production database/storage query was performed by iMac; server correlation can
independently confirm no residue. A local Discard is not described as undoing a
server commit.

I/preservation before and after: account 28, exact five recovery rows, journal
hash, durable journal, push-state hashes, entry script and counts all equal:
**2 drafts, 3 existing failed actions, 0 pending mutations**. Working and durable
hash: `a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`.
Original drafts, including Showcase 717, are intact. No logout, account switch,
network/settings change or replay of old failed actions.

P2/native: returned to /main/feed, BODY focus, 0 dialogs. Owned WDA and both USB
forwards stopped; runner null and lock free. Native receipt records 12 fresh
screen/localization checks and 12 taps, one typing action and keyboard dismissal.
Raw phone captures remain private under .b6-builds; public evidence carries hashes.

## Required action and states

Owner: verify Arachnid **API** credential validity and account access. Correct
`ARACHNID_SHIELD_USERNAME` and `ARACHNID_SHIELD_PASSWORD` if needed through an
owner-granted operator session; any reload uses the guarded SHA method and a
server verification receipt. Never dashboard Deploy. No secret value belongs
in a message. After correction and verification, authorize one new benign check
and run `admin retry imac imac-mvu1jig4-hdels`.

The exact credential/configuration cause is **UNKNOWN (owner supplies)**; HTTP
401 alone does not identify which value or provider condition is wrong. Agent
source fixes, if investigation finds one, belong to server. No production
variable, deployment or backend code was changed here.

PS-3.11, PS-3.12 and PS-U.04 stay **in_progress**. Canonical 013 and the Round 1
closure are blocked on this live check. Own 709–714 remain fixed-unverified;
source reviews and deployment evidence carry. No new register ID and no owner
acceptance, successful upload or completed release claim. Round 2 reviews and
native implementation are separate; do not reopen their confirmed work.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) and its
device README. SWEEP-SOCIAL's explicit owner permission governs this upload and
cleanup. MAIN UI TOUCHED: none. No product edit. Three Vercel guards stay false;
activationAllowed=false. Five inherited untracked entries were preserved.

Verification: verify-offline.py passes recorded evidence consistency, exact
preservation, asset equality, one upload/no resend and automation cleanup.
Python AST/JSON parsing and git diff --check pass; three deploy guards and
activationAllowed=false verified. These checks do not change the failed live verdict.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at this report's
publication commit. Full evidence: evidence/release1-retry/verification.json,
network.jsonl, health-before.json, health-after.json, preservation snapshots and
native-input-receipt.json.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release1-iphone-auth-failure.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release1-retry/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
