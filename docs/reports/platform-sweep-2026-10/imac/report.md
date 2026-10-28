# PLATFORM-SWEEP — iMac Phase 1 checkpoint

28 October 2026. Task `imac-start`, execution `imac-mvspokid-4v8x6`.
**Incomplete: the iPhone is locked.** This is a source/artifact audit checkpoint,
not a final findings handoff, a full MASVS pass, or a phone preservation receipt.

## Scope and source identity

Created `ios/platform-sweep` from fetched `origin/ios/verse-b6-s2` at
`1023f9a1f3dbc62a0d32963a267a15183f731a7f`. The five pre-existing untracked entries
were preserved: `.b6-builds/`, `device-readiness-20261020.md` under the B5 iOS
reports, and the three B6 reconnect reports dated 21/22 October. No product
file changed. MAIN UI TOUCHED: none. No legal binding changed; activation remains
unauthorized. All three Vercel files retain `git.deploymentEnabled=false`.

The installed-build pin is client `ccee4b3f49c8df3767257d44e2a45bd81913d373`.
Its iOS native tree equals the sweep base (`3c19c1672ae73f92c270ef583e5d9100c39490c8`).
The shared-client trees differ. Future archive preparation must reconcile that
identity explicitly; building the sweep base alone would use older shared code.
Do not replace android's shared tree on this branch during this audit.

The existing local ordinary Debug artifact was rehashed:

- ZIP: `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
- Executable: `a06f76996191df6d3d065f9e4d390f66f3950673257b3655485fc660860b6216`.
- Bundle `com.rorasocial.app`, version 1.0.0, build 1, iOS 26.2 SDK.
- These match the prior installation receipt, but are **local artifact and
  historical receipt evidence**, not a fresh installed-device comparison.

Evidence: `evidence/start/source-and-artifact.json`.

## Findings and verification performed

Register: **0 P0, 1 P1, 0 P2, 0 P3**, interim only.

`PS-STORE-IOS-700` remains **open**: both app and notification-extension targets
have `TARGETED_DEVICE_FAMILY=1,2` in Debug and Release, and the local built app
has `UIDeviceFamily=[1,2]`. This conflicts with the owner's iPhone-only launch
scope; it does not imply Apple prohibits iPad support. Removal is a Phase 3
fix after the fix plan. No fix or verification claim is made.

PS-1.12, PS-1.13 and PS-1.14 are proposed **in_progress**, with the following
precise limits:

| Audit slice | Evidence obtained | Limit |
|---|---|---|
| Toolchain | Xcode 26.3 (17C529); installed iOS SDK 26.2 | No sweep archive built or validated |
| ATS | Source Info.plist and local built Info.plist have no NSAppTransportSecurity exception | Certificate/transport behaviour not dynamically tested |
| Notification credential storage | `RoraShared/RoraNotificationStore.swift` uses Security framework SecItem operations and shared keychain group; app/extension entitlements agree in source | Full storage audit, signed entitlement validation, backup and logs remain |
| WebView | `SceneDelegate.swift` uses the configured RoraWebViewHost, existing Capacitor bridge and B4/B5 outer-scroll hold; `capacitor.config.ts` keeps native cookie/HTTP patching disabled and cleartext false | Native bridge/deep-link boundary review and transitive Capacitor audit unfinished |
| Dependencies/privacy | SPM root names Capacitor 8.5.2, six Capacitor plugins; resolved pins include ion-ios-filesystem 1.1.4. App, Capacitor and Cordova privacy manifests exist in local app | Actual API use versus aggregated manifests and all transitive packages not yet reconciled; no privacy pass |
| Device family | Source settings and local artifact both include iPad | PS-STORE-IOS-700 open |
| Export declaration | Local built Info.plist says ITSAppUsesNonExemptEncryption=false | Owner confirmation and actual linked-code audit still required |

No IPA secret scan, new archive, Xcode validation or store upload was performed.
No full MASVS compliance claim follows from these preliminary source reads.

## Physical blocker and preservation

`check_go(ios-build)` returned go=true before starting the existing WDA runner
with `xcodebuild test-without-building`. This did not build or install Rora.
Xcode then reported **“Unlock iPhone to Continue”**, explicitly stating it could
not launch WebDriverAgentRunner because the device was locked.
Read-only `devicectl device info lockState` reported `passcodeRequired=true`,
`unlockedSinceBoot=true`. See `evidence/start/device-blocker.txt`.

The owned start process was interrupted and `iphone stop` stopped its runner
and port forwards. Final `iphone status`: no WDA, runner or forwards.
Final `iphone lock-status`: no holder. No shared daemon was restarted.

Account 28, session, drafts, failed actions, durable pending work and currently
installed assets were **not freshly readable**. The historical receipt's counts
must not be substituted for this missing boundary. No app input was sent, no
install occurred, and VoiceOver/text size/network/account settings were not
changed. See `social-ledger.md`: zero actions, zero cleanup obligations.

Owner action: unlock the iPhone locally, enable UI Automation locally if iOS
prompts, leave Rora idle at Main Feed, then run:

```sh
relay admin request PLATFORM-SWEEP 1 imac-input imac "iPhone unlocked, Rora idle at Main Feed; resume the fresh preservation read and Phase 1 audit."
```

No passcode should be supplied in a message. This owner prerequisite blocks
phone evidence; it does not establish a product defect or prevent later source
work. The task requires publishing blocked and stopping when the phone needs
an unlock.

## Remaining audit work

Resume with fresh preservation, installed assets and account 28. Complete
PS-1.12 (storage, ATS, schemes/links, WKWebView, transitive privacy manifests and
redacted binary secret scan). Then PS-1.14 (1.2/R-015, 4.8, deletion end to end
with the server's evidence, archive and validation without upload, export/age
rating/reviewer/screenshot drafts). Complete PS-1.13 flows, VoiceOver, largest
standard text, the CP per-setting table and CP09-IOS-SEARCH-FOCUS-01,
CP09-IOS-LIGHT-ACTION-01, CP10-IOS-READ-FAIL-01. Reconcile historical finding IDs
before the final findings publication. No older ID is closed by this checkpoint.

Console/provider facts remain UNKNOWN (owner supplies) when needed. No owner
acceptance, independent review, completed phone pass or installed fix is claimed.
Urgent pipeline-L1 / D2-L5 review awaits a validated server-source.

## Criteria and skill provenance

MASVS is pinned to v2.1.0 by the brief; the public [OWASP MASVS index](https://mas.owasp.org/MASVS/)
was consulted as a reference, not substituted for that pin. Apple review
criteria are pinned to 28 October 2026. Official [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
and [required-reason API documentation](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
were opened; the latter requires its Markdown/JavaScript view before detailed
category verification. No policy conclusion was inferred from its empty HTML.

Skill used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), with its
README read. The later batch SWEEP-SOCIAL authorization overrides the skill's
older no-social-actions wording, but no such actions occurred. The lock/passcode
stop is explicit in both the skill and the batch's current phone directive.

Fresh-session entry: `context.md` at the report commit.
