# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

Phase 1 evidence. Current task `imac-audit-continue`, execution
`imac-mvsqpuu2-uyj39`; input ios-audit #1056. **Blocked on the owner's on-device
UI Automation approval**. Device unlock remains resolved, but this is a separate
XCTest passcode prompt. No phone input or fresh preservation completed this turn.

Branch `ios/platform-sweep`, base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.
Last published handoff: ios-audit #1056, `5c51eb559247547c6df98b14211b9925c562cdde`.
This context update is part of the next **blocked** checkpoint; read its handoff
for the exact commit/sequence. No source finding advanced; not final ios-findings.

Read `report.md`, `security-audit.md`, `store-drafts.md`, `findings.json` before
continuing. Phase 1 still forbids product fixes. The current report replaces the
old locked-device status; initial blocker evidence is retained in evidence/start.

## 2. Next step

Owner: approve the visible “Enter iPhone Passcode for ‘XCTest’ — Enable UI
Automation” prompt directly on the iPhone, leave Rora idle at Main Feed, and send
`imac-input`. Never ask for a passcode in chat. Native read-only screenshot and
Xcode failure are in `evidence/flows/automation-blocker.json` and
`ui-automation-prompt.png`. WDA/forwards stopped; device lock free. Do not restart
automation before the owner input. Follow the batch's explicit passcode stop.

Continue PS-1.13 whole-phone flows under SWEEP-SOCIAL, VoiceOver and largest
standard text (restore), CP P-half/per-setting proof and CP09-IOS-SEARCH-FOCUS-01,
CP09-IOS-LIGHT-ACTION-01, CP10-IOS-READ-FAIL-01. A **new preservation read** is
required before flows/install; historical counts are not a future boundary.
Inspect action handlers before opening screens that might mutate or mark other
members' content read. Only 28 and 30 are social counterparties.
Source-only Settings preflight this turn: deletion/password controls open local
forms, but Logout submits immediately and enabling inactive 2FA immediately sends
a code. Do not tap those latter controls seeking a later confirmation. The three
preflight files match ccee4b3f; receipt in evidence/flows.

Finish remaining security/runtime/backup/log and privacy-label collection mapping;
finish 1.2, deletion, historical IDs and App Store Connect validation. Coordinate
server purge/filter evidence. Store worksheets exist; don't recreate them.
No new server-source is assigned by this turn; urgent pipeline-L1 / D2-L5 review
must wait for a validated review task. Fixes remain gated by fix-plan.

## 3. Open IDs and limits

PS-1.12, PS-1.13, PS-1.14 remain in_progress. Register has 4 open findings:

- PS-STORE-IOS-700 P1: iPad still targeted. Phase 3 removal.
- PS-PRIV-IOS-701 P1: messages collection category absent in actual manifests.
- PS-SEC-IOS-702 P2: platform TLS without identity pinning; owner triage required.
- PS-STORE-IOS-703 P0: Apple login unavailable, Google/Discord available; carries
  R-016 open. Owner chooses enable Apple or remove third-party logins on iOS.

No fix, independent review or owner acceptance claimed. No other old ID closed.
Full Phase 1 and findings cleanup/cross-check gates are still open.
App Store Connect app-record access for `com.rorasocial.app`: UNKNOWN (owner
supplies). Coordinator should ask this when scheduling validation; other audit
work can continue. An existing Xcode process/window was not modified.

## 4. Phone, artifact and preservation state

Current checkpoint: iPhone shows the OS XCTest UI Automation prompt. Zero taps
or text entered. Fresh account/drafts/pending/assets inspection did not run.
No install, accessibility setting change, network change or social action. No
new cleanup owed. A temporary userspace DVT screenshot connection ended; it did
not change network settings. WDA runner and forwards stopped, lock free.

**Historical #1056 preservation, not a new boundary:** iPhone on `/main/feed`,
focus BODY, no dialog/keyboard. Account28 current
session authenticated. **0 drafts, 3 failed recovery actions, 0 mutations**;
whole journal, every row, durable copy and push hashes unchanged before/after.
Journal SHA256 `2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8`.
Evidence/security/preservation-receipt.json is the exact receipt.
At #1056 WDA, runner and forwards stopped; device lock free. No phone setting, network,
account change, install or social action. No cleanup obligations in social-ledger.
Native taps only: menu → Settings → Support → back → Legal → back → Main/profile
→ Feed. No form was submitted; no input field edited.

Installed web assets: 152/152 match client
`ccee4b3f49c8df3767257d44e2a45bd81913d373`, ordinary ZIP
`527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
The native tree equals the branch base, but shared trees differ; preserve that
source distinction. Native install receipt is carried, not a newly extracted
installed executable.

Local audit archive exists at
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-audit/Rora-audit-ccee4b3f.xcarchive`.
Native source extracted from ccee4b3f, exact verified old bundle/config copied.
Release compile, Xcode local app/extension validation, codesign deep/strict pass.
Main SHA256 `4dc547540a7f64609ef3ed9680e7c83a1362148f869084d8ee4dc201dd7561e9`.
Archive manifest SHA256 `b014e16cb9b03fb2cb0f5ef35c097591ee08e6640bc9ad024782334c6e62b86e`.
Development-signed; **not distribution exported, not App Store Connect validated,
not uploaded, not installed, not combined R**. iPad still present. Don't use it
as a seal artifact. Existing local and archive secret-pattern scans found zero
matches; limits and full metadata are in the receipts.

## 5. What not to redo

35/35 boundary/link/protected-media fixture tests passed at ccee4b3f. 153 audited
snapshot files matched git source. Archive has three parsed privacy manifests;
seven direct native packages plus transitive ion-ios-filesystem inventoried.
Carry these proofs, checking only changed sources/artifacts. Xcode 26.3 (17C529),
iOS SDK26.2; toolchain already recorded. DispatchTime's required-reason coverage
is a documented open question, not a confirmed rejection finding.

All product/legal files unchanged; MAIN UI TOUCHED: none. Vercel guards false.
Five inherited untracked entries preserved (.b6-builds/, one B5 readiness report,
three B6 reconnect reports). New isolated build/private output stays within
.b6-builds; never commit raw device captures/storage. Two safe Support/Legal
native captures are already in the report evidence. Never reset/clean old files.

Skill: rora-iphone, README already read. The current SWEEP-SOCIAL grant supersedes
its older no-social wording. No subagents, no production changes, no parking
contents, no activationAllowed=true. check_go before any build/install; stop WDA
at each turn end. Fresh lock/passcode prompt requires owner input, not a passcode
in chat.
