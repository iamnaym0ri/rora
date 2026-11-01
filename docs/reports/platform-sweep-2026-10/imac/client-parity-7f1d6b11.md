# Client parity review — 7f1d6b11

**Verdict: changes-required / client-parity.** Exact client source
`7f1d6b11372b9754d3654a72270c2ae6a95df90b`, Android #1348, message
`6616d12a-da1b-4e2e-a34a-84cb93365c71`. PLATFORM-SWEEP revision 2,
task imac-parity-client, execution imac-mvvaym5u-vntv8.

The candidate cannot reach the required iPhone parity pass yet. Its ordinary
build independently fails on the six legal bindings already submitted by
Android. This is an agent-resolvable build prerequisite, not an owner-action
blocker. No installed or physical pass is granted. No new product defect or
register ID is invented for the known binding dependency.

## Exact boundary and preparation

The source was fetched from origin/android/platform-sweep. All four validated
artifacts match their supplied SHA-256. Review base is
`b5c927f4e56ee2451500688119f70fa7439c4abb`; its frontend tree is identical to
the installed ccee4b3f product. There is no prior PLATFORM-SWEEP client-parity
verdict to carry. The 244 changed frontend paths are recorded in
[client-delta.txt](evidence/client-parity-7f1d6b11/client-delta.txt).

The review snapshot is inside this managed worktree:
`.b6-builds/platform-sweep-client-parity-7f1d6b11/source`. It contains the exact
candidate source plus current native files from
`afd4c765e5e4ea109936c934cc2f89c31b5d0bfb`; the last native product change is
`6e4f6c5708ca08b6eea7a35ef070f8fe662fcaf2`. All 39 native files match that
source. Candidate iOS is unchanged from the client base. This composition is
a local review input, not a combined release commit or artifact.

Verified 5,547 candidate blobs and all 349 bound paths. Git archive's CRLF
conversion of gradlew.bat was restored to the exact blob before verification;
omitted bound embed-worker files were hydrated from the same commit. Eight
contract documents needed by focused tests were also hydrated from that exact
candidate. No newer server-work was incorporated. The accepted eeb15315
server review #1311 carries by identity, not as a client acceptance.

## Required correction before physical review

Existing IDs affected: PS-SAFE-API-011, PS-STORE-IOS-703,
PS-AGE-API-031/902, PS-AGE-LEGAL-901 and PS-GEO-API-905; the artifact failure
also prevents physical review of every other candidate facet. The scheduling
item PS-3.11 remains in_progress.

Expected: the ordinary source-integrity guard passes before bundling the
candidate for iPhone. Observed: Vite exits 1 with zero transformed modules and
exactly these `source_mismatch` paths:

| File under rora-frontend/src | Related source change |
| --- | --- |
| Auth.jsx | Native age-signal/auth recovery |
| pages/Login.jsx | Apple eligibility and sign-in state handling |
| main/utils/oauthErrorCopy.js | Auth refusal copy |
| blocks/features/settingsBlock.jsx | Verse settings review/recovery |
| verses/aestheticPhone/AestheticPhoneSettings.jsx | Phone settings review/recovery |
| verses/aestheticPhone/AestheticPhonePostFocus.jsx | Legacy comment review/recovery |

All six current hashes exactly match Android's cumulative
`legal-binding-request.json`. Server must apply that request once to its
consumable source, preserving other bindings, selected documents and
`activationAllowed=false`. Android then incorporates it and returns the
buildable exact candidate. This review does not ask Android or iMac to edit
the server-owned legal manifest or bypass the guard.

Evidence: [inputs.json](evidence/client-parity-7f1d6b11/inputs.json) and
[ordinary-build.txt](evidence/client-parity-7f1d6b11/ordinary-build.txt).
Phone/build/screen state: **no candidate installed; no candidate screen could
be observed**. The prior iPhone ccee4b3f receipt remains historical evidence.

## Verification performed

**C — build prerequisite.** check_go(ios-build) returned GO. The ordinary
frontend build ran in the isolated composition. Prebuild passed 17-file
isolation, 18/18 operations and 9,813/9,813 freeze checks. The integrity guard
then refused the six files above. No ordinary web artifact, mobile artifact,
native packaging, Xcode build, signing or installation followed. A second
mobile build of the same unchanged guard would not resolve the failure.

Cached dependencies were reused for this prerequisite reproduction: Vite
6.4.3, esbuild 0.25.4, React 19.2.7 and Capacitor 8.5.2 match the lockfile.
Cached Axios 1.18.0/follow-redirects 1.16.0 are older than candidate
1.21.0/1.16.2. The guard stops before product modules; the tests mock transport.
This is explicitly **not** candidate dependency or final bundle certification.
The next artifact build must resolve the exact lockfile under its build gate.

**I — focused source/fixture checks.** 102 assertions/tests pass across nine
Node test files: age signal normalization/recovery and the actual adapter with
mock native responses; timezone and push reconciliation; update policy/Back;
Apple provider visibility; Showcase draft/upload recovery; signup gates.
The initial run had 56 passes and one module-load failure caused by this
reviewer's omitted age contract JSON. After hydrating the exact eight server
contract files, the affected file plus pushReconciler passed 46/46. Both logs
are retained; no product or test source was edited. Android's 1,003-test and
historical browser results remain author evidence, not an independent rerun.

**C — limited touched-source review.** Main settings moves scrolling to the
body and enlarges Back/lifecycle Close; Block/Restrict uses the existing sheet
with a body portal and scoped safe-area rules; shared-Verse entry records the
conversation return. Showcase keeps uncertain upload coordinates and requires
status reconciliation before explicit discard. The age adapter reports a
missing iOS bridge as unavailable; it does not invent an age. Push submits the
device timezone with bounded retry rather than calculating legal windows in
the client. These source observations are not a full 244-file approval and do
not establish touch, VoiceOver or native SDK behavior.

**P2 / D / O:** no new physical, disposable-database, live-production or owner
acceptance evidence. No phone access or fresh preservation claim. No social
action, mutation of a draft, or account operation.

## Physical follow-up retained by ID

| IDs | Exact touched state to check on the buildable candidate |
| --- | --- |
| 403, 704, overlapping 407 | Settings index swipe over rows; Back and lifecycle Close at largest standard text size; no destructive confirmation |
| 413 / 716 | Block/Restrict sheet from owner-account conversation: viewport anchoring, safe areas, VoiceOver order, dismissal and modal isolation |
| 412, 422 | Existing shared-Verse entry returns to the same DM; timestamp contrast and readable text |
| 717 | Preserved showcase:1:215:new draft: Check image, authoritative absent, explicit discard confirmation; all unrelated recovery entries unchanged |
| 011 | Main/Verse composer, profile and held-review states: keyboard dismissal, outer WebView origin, draft preservation, guidelines return, focus and labels; canary only under approved live conditions |
| 012, 030 | Anonymous public form and guidelines: keyboard, error focus, safe areas and return; benign fixture only |
| 031, 405, 901, 902, 903, 905 | Mock/sandbox age/state/country gates, locked-birthday support return and timezone reporting; no real minor or phone networking change |
| 703 | Apple capability plus shared entry: provider readiness and isolated end-to-end proof after O-15; deletion only through O-16 off the phones |
| 057 / 409 | Mock required-update state: modal isolation, keyboard/Back, accessible recheck and store-opening failure |

Native Declared Age Range implementation remains an existing iMac obligation;
this source still takes its documented unavailable fallback. Native quiet-hour
and provider/sandbox evidence remain open. The iOS 26.3/SDK 26.2 constraint and
release-age checklist carry. Parent tools 904/minor-mode settings 014 and the
server profile .7/share-CSP incorporation are explicitly later candidate work.
App Store validation waits for the owner's app record. No new owner step is
needed for the build correction requested here.

## Disposition and preservation

Implemented: author-reported client facets and previously reviewed native
metadata only. Independently reviewed here: exact inputs, build refusal and
the limited source/fixture boundaries above. Installed and observed: prior
release evidence only; current parity remains unverified. Owner accepted:
no claim. Findings.json statuses are unchanged; 704/717 remain open, and no
source-only check closes a physical finding.

All three Vercel deployment guards are false on both the candidate and iMac
branch. Legal activation remains false. Five inherited untracked entries are
preserved. No product files, other checkout, production service, environment,
store record or existing test data was changed. WDA was not started and no
device lock/forward was created. MAIN UI TOUCHED: none by this review;
the candidate's owner-approved Main changes are listed in its report.
Skills used: none applied; the iPhone skill/readme was read during preparation,
but no device workflow ran.

Next: Android incorporates server's exact binding refresh and returns a new
candidate; iMac then performs the guarded mobile/native build, fresh account28
preservation, in-place install and the physical delta pass. Server/source
checks and release1 receipts carry unchanged. No batch or seal completion.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at this
report's containing commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-7f1d6b11.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-7f1d6b11/
