# PLATFORM-SWEEP — iMac Phase 1 report

28 October 2026. Current task `imac-audit-continue`, execution
`imac-mvsqpuu2-uyj39`; input ios-audit #1056. **Progress report, not final findings.**
No product fixes, installs, uploads, production changes or owner acceptance.

## Latest continuation: UI Automation prerequisite

Fetched and verified report commit `5c51eb559247547c6df98b14211b9925c562cdde`;
the five inherited untracked entries remain intact. This continuation stopped
before fresh preservation or any Rora flow. The device was unlocked according
to CoreDevice, but Xcode's existing WDA test runner failed with **Timed out while
enabling automation mode**. A native read-only DVT screenshot confirms the
visible **Enter iPhone Passcode for “XCTest” — Enable UI Automation** prompt.
This is a new automation prerequisite, distinct from #1051's device lock.

Owner action: approve that prompt directly on the phone, leave Rora idle at Main
Feed, and send `imac-input`. No passcode belongs in a message. The batch directive
explicitly requires this stop. The rora-iphone skill also says: “If the phone is
locked or shows an OS passcode/trust prompt, stop and request that one owner
prerequisite.” Skill: `/Users/josh/.codex/skills/rora-iphone/SKILL.md`.

`check_go(ios-build)` permitted the existing WDA test-without-building attempt.
No Rora build/install occurred. WDA and both forwards were stopped, the local
device lock is free, and the temporary screenshot connection ended. No native
tap, text entry, social action, account or accessibility/network setting change
occurred. **Current account/drafts/failed/pending/build preservation is not
freshly verified**, and return to Feed is not claimed; prior #1056 evidence
below remains historical. Evidence: `evidence/flows/automation-blocker.json`
and `ui-automation-prompt.png` (no secret or entered passcode is visible).

Source-only preflight matched three Settings files to installed client ccee4b3f:
deletion opens a local confirmation dialog before its POST; changing a password
opens empty fields before submission. Logout calls logout immediately, and
enabling inactive 2FA sends a code immediately. On resume do not tap either of
those latter controls merely to seek another confirmation screen. Source:
`SettingsDangerZone.jsx:345,452`, `SettingsSessionSection.jsx:82,160,247`,
`SettingsPage.jsx:613`, all under `rora-frontend/src/main/settings/` (component
files under `components/`). No product behaviour is certified by this trace.

PS-1.13 remains **in_progress**, awaiting this owner action. PS-1.12/1.14 and all
four finding states carry unchanged. Ledger delta zero; no cleanup owed. The
remaining whole-flow, accessibility and CP checks have not run in this turn.

## Current outcome

The lock prerequisite in handoff #1051 is resolved by the owner. Fresh iPhone
preservation and installed web-asset identity were checked. Native security and
privacy-manifest review now includes the actual Debug app and a newly built
Release audit archive. Four open findings are recorded: **1 P0, 2 P1, 1 P2**.

| Finding | Proposed state | Evidence/result |
|---|---|---|
| PS-STORE-IOS-700, P1 | open, carried | iPad remains in both targets and the audit archive, contrary to iPhone-only scope. Phase 3 fix. |
| PS-PRIV-IOS-701, P1 | open, new | Direct-message content lacks its specific collected-data category in the built privacy manifests. |
| PS-SEC-IOS-702, P2 | open, new | Platform TLS trust with no first-party identity pinning; owner triage/acceptance decision, no demonstrated interception. |
| PS-STORE-IOS-703, P0 | open, new; R-016 remains open | Installed-app provider readiness: Google and Discord available, Apple unavailable. Owner selects compliant 4.8 path. |

PS-1.12, PS-1.13 and PS-1.14 remain **in_progress**. No issue is called fixed,
independently reviewed, or owner accepted. All older IDs beyond R-016 still need
final reconciliation; this checkpoint does not silently close them.

## Source and artifact identity

Sweep branch `ios/platform-sweep` began at fetched
`1023f9a1f3dbc62a0d32963a267a15183f731a7f`. Previous report commit:
`3c0e5eabbaa477e6ff84cd5ca65241183f37d9c7` (#1051).
Installed-client pin: `ccee4b3f49c8df3767257d44e2a45bd81913d373`, confirmed on the
fetched remote android branch ancestry. Its iOS native tree equals the iMac base
(`3c19c1672ae73f92c270ef583e5d9100c39490c8`); its shared-client tree is newer.

The installed web bundle matched all **152/152 assets** from ordinary ZIP
`527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
Native installed identity still relies on the prior install receipt; the local
artifact's main executable SHA256 is
`a06f76996191df6d3d065f9e4d390f66f3950673257b3655485fc660860b6216`.

A separate audit archive used ccee4b3f's extracted native tree and those exact
verified web/config resources. Xcode 26.3 / iOS26.2 **Release archive succeeded**;
local app validation, embedded-extension validation and strict/deep codesign
verification passed. All 152 web assets are unchanged. Main executable SHA256:
`4dc547540a7f64609ef3ed9680e7c83a1362148f869084d8ee4dc201dd7561e9`.
Full archive manifest SHA256:
`b014e16cb9b03fb2cb0f5ef35c097591ee08e6640bc9ad024782334c6e62b86e`.

This is an **Apple Development-signed audit archive**, not a distribution IPA.
No debug/preview dylibs are present, but development signing still permits
debugging. It is not a combined release R and must not be installed or submitted
as a seal artifact. App Store Connect validation has **not** been performed.
Local Xcode validation is explicitly separate from that requirement.

## Verification and installed observations

- **C/source + local artifacts:** Keychain groups/attributes, ATS, URL schemes,
  associated domains, OAuth/link guards, WKWebView configuration, SDK graph,
  privacy manifests, binary selectors/imports and signing reviewed. Detailed
  outcomes/limits: `security-audit.md`.
- **Local fixture:** 35/35 native boundary/link/protected-media tests passed.
  These are not live phone/server behaviour certificates.
- **Local artifact scan:** seven secret-pattern families; zero matches across
  186 Debug files and 182 Release files. No matched values printed. This limited
  scan cannot establish universal absence of secrets.
- **I/installed iPhone:** authenticated account28; zero drafts, three failed
  recovery actions, zero mutation rows; working/durable journal agree. Native
  taps reached Settings, Support and Legal and returned through Back. No form
  submitted, no field edited, no social/account/settings mutation initiated.
- Native screenshots `support-native.png` and `legal-native.png` are safe to
  publish. Other captures/raw UI inventories stay private under `.b6-builds/`.
  Published Inspector records are sanitised. No P2/both-phone proof is claimed.

Before WDA startup and before the archive build, `check_go(ios-build)` returned
true. No install gate was needed because nothing was installed. WDA is stopped
at turn end; final state/preservation is in `evidence/security/preservation-receipt.json`
and `device-stop.json`. The phone is returned to Feed before the handoff.

## Scope, ledger and preservation

MAIN UI TOUCHED: **none**. All committed files are reports/evidence under this
role's sweep directory. iOS native, shared client, backend and legal bindings
are unchanged; no binding refresh is needed. `activationAllowed` remains false.
All three Vercel guards remain false. The five inherited untracked entries are
preserved; no reset/clean/stash was used. No protected historical content was
changed, and no credentials/parking file was opened.

SWEEP-SOCIAL ledger delta: **zero**. No test content was created and there is
nothing to reverse. Routine app activation/navigation can run its normal
lifecycle activity; no social action or production database write was initiated
by the audit. No phone network, accessibility or account setting was changed.
See `social-ledger.md` and final preservation receipt.

## Remaining work and next input

1. Complete the whole iPhone flow pass, VoiceOver and largest standard text
   (restore settings); CP P-half/per-setting inventory and CP09-IOS-SEARCH-FOCUS-01,
   CP09-IOS-LIGHT-ACTION-01, CP10-IOS-READ-FAIL-01. Begin each flow/install with
   a fresh preservation boundary; do not reuse this turn's counts as a future boundary.
2. Complete security/runtime/backup/log limits and App Privacy collection mapping.
   The DispatchTime/required-reason question is explicitly unverified, not an
   invented rejection. See `security-audit.md`.
3. Complete App Store Connect validation, account deletion/1.2 proofs and the
   older finding-ID reconcile; use server evidence for purge/filtering authority.
   `store-drafts.md` contains export, age rating, reviewer-account and screenshot
   worksheets, with unknown facts left unknown.
4. Coordinator console fact needed for validation: can the Mac signing account
   access the App Store Connect record for `com.rorasocial.app`? **UNKNOWN
   (owner supplies)**. No existing Xcode window/session was changed. Other audit
   work can proceed; this is not a request to stop the batch.
5. Urgent pipeline-L1 / D2-L5 review awaits an exact server-source. Peer context
   did not authorize a review or deployment. Phase 3 fixes await fix-plan.

## Skill and source references

Skill used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md); its README
was read in the prior turn. Later SWEEP-SOCIAL authorization takes precedence
over its older social restriction. No social action was used this turn.
Official policy references are adjacent to the claims in `security-audit.md`
and `store-drafts.md`. Pinned criteria are in every finding.

Fresh-session entry: `context.md` at this report commit. Initial lock evidence
and toolchain/base receipt remain in `evidence/start/`; do not treat that earlier
blocked checkpoint as the current phone state.
