# iOS security and built privacy evidence — Phase 1

Audit pin: MASVS v2.1.0; Apple privacy requirements as of 28 October 2026.
Source `1023f9a1f3dbc62a0d32963a267a15183f731a7f` has the same iOS tree as
installed client `ccee4b3f49c8df3767257d44e2a45bd81913d373`. Shared-client references
below are to ccee4b3f, not the older shared tree on the iMac branch.
This is a white-box audit, not independent certification or an interception test.

## Proof labels and device boundary

**C** means source review; **I** means installed iPhone evidence. Local fixture
and build results are separately named. No P2/both-phone claim is made.

Owner input #1052 resolved #1051's lock prerequisite. Fresh read confirmed account
28 and HTTP 200 from `/rora/main/me`. Working and durable recovery journals match:
zero drafts, three failed actions, zero mutation rows. All three row hashes and
the journal were retained. The app was on its own profile after foregrounding;
this differs from the owner's stated Feed arrival and is recorded, not hidden.
All **152/152 installed web assets** match ZIP `527312c1…` / client ccee4b3f.
The native installation identity is carried from the earlier receipt; no new
installed-executable extraction was performed. The local artifact executable
was rehashed in the previous checkpoint.

Evidence: `evidence/security/before-preservation.json`, `installed-assets.json`,
`installed-storage-provider-metadata.json`, final preservation receipt.
Read-only Inspector results are not native gesture proof.

## Native security inventory

| Control | Evidence and outcome | Practical limit |
|---|---|---|
| Credential storage | C: `RoraShared/RoraNotificationStore.swift:335,378` uses `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`; scoped shared keychain group; account-bound state/generation. Archive imports SecItemAdd/CopyMatching/Update/Delete in app and extension; signed groups agree. | After-first-unlock is intentional for locked-device notifications. No keychain values extracted; device backup/extraction not tested. |
| Web session | C: WebKit cookie session; OAuth verifier/state stay in memory, not localStorage. Push display credential goes straight to native storage (`pushReconciler.js:127`); cached push binding contains installation ID/tag. I: `/me` authenticated; 18 localStorage keys, zero names matching token/secret/password; one sessionStorage key; no JS-visible cookies. | Key-name heuristic alone cannot prove no secret under an arbitrary key. HttpOnly flag/runtime cookie persistence require separate evidence; no cookie values read or printed. |
| ATS / TLS | Built app and source have no ATS exceptions; HTTPS API and site origins. Native extension/binding sessions are ephemeral, disable cookies/cache, bound requests. | No invalid-certificate or MITM probe on production or phone. System trust is used. Identity pinning absent: PS-SEC-IOS-702 P2. |
| OAuth | C: `SceneDelegate.swift:223` uses ASWebAuthenticationSession, HTTPS, three fixed start paths, no URL user/password, ephemeral session, fixed callback scheme/host/path. `mobileOAuth.js:49,66` checks API origin, pending attempt/state/verifier, expiry and session version. | Native wrapper itself does not independently pin the start hostname; current caller enforces it. No live sign-in/out/account change; do not label source review as a completed auth flow. |
| Deep links | C: associated domains for `app.rorasocial.com` and `rorasocial.com`; custom scheme `roratrial`. `urlPolicy.js` uses exact HTTPS origins, permitted routes/query projection, rejects traversal, credentials and fragments. OAuth callback parameters validated separately. | Live OS association fetch/launch and cross-app interception not exercised this turn. Custom-scheme security relies on the handoff's verifier/state; do not remove it. |
| WKWebView | C: bundled origin `capacitor://app.rorasocial.com`; no remote server URL or allowNavigation expansion; Capacitor HTTP/cookie automatic patches disabled. Fixed RoraDevice methods check bundled origin. Existing B4/B5 outer-scroll hold unchanged. | Core Capacitor still contains native plugin APIs; disabled automatic HTTP patch is not removal of every native API. No local-resource/remote-frame exploit attempted. |
| Logging/debug | C: notification Logger emits outcome labels, no credential/URL/event payload. Release archive has empty CAPACITOR_DEBUG, no debug/preview dylibs. Capacitor defaults gate logging/inspectability on debug configuration. | Audit archive uses Apple Development signing/get-task-allow; distribution export remains mandatory at seal. No runtime device-log sweep collected. |
| Build secrets | Local Debug app: 186 files, 19,222,621 bytes. Release app: 182 files, 17,231,585 bytes. Seven named patterns, zero matches. | Exact patterns/limits in `artifact-audit.py`; not entropy analysis or proof of universal absence. No exported distribution IPA exists yet. |

Local fixture validation at ccee4b3f: **35/35** tests passed for native boundaries,
link ownership, content links and protected media. Those tests cover hostile URL
shapes, session invalidation and projection boundaries; they do not certify
real device gestures or server authority. See `boundary-tests.tap`.

## Actual native package graph and manifests

The archive has three privacy manifests: app root, Capacitor.framework and
Cordova.framework. Both framework manifests declare no collection, no required
API categories, no tracking. The app declares FileTimestamp/C617.1 and nine
collection categories. This is a parsed aggregate, not an Xcode Organizer
privacy report.

| Component | Version / pin | Packaging |
|---|---|---|
| Capacitor / Cordova | capacitor-swift-pm 8.5.2, revision `0b6882e9a3288342aacf36348e5a94e4f1dd7b13` | Binary XCFrameworks |
| Capacitor App | 8.1.1 | SPM source |
| Browser | 8.0.4 | SPM source |
| Camera | 8.0.2 | SPM source |
| Filesystem | 8.1.3 | SPM source |
| Push Notifications | 8.1.2 | SPM source; APNs, no native Firebase SDK in this graph |
| Share | 8.0.2 | SPM source |
| ion-ios-filesystem | 1.1.4, revision `56bd6f9e77cb4f2269c03f2d92a9fe58fe168a1c` | Transitive SPM source, no further dependencies in its Package.swift |

App production Swift scan covers 12 files; six plugin source trees 19 files;
transitive filesystem 7 files. Test directories are excluded. File timestamps
are used by `IONFILEItemAttributeModel` and Filesystem conversion, consistent
with the declared category. No UserDefaults, activeInputModes or disk-capacity
match appeared in these source scopes or the checked archive selector inventory.
This is bounded evidence, not proof about all Apple framework internals.

`SceneDelegate.swift:283,291` and `RoraNetworkPath.swift` use DispatchTime for local
deadlines. The Release binary imports DispatchTime.now/uptimeNanoseconds; the
root manifest's old comment that no boot-time-related APIs are used needs
reconciliation. Apple's listed required APIs are systemUptime/mach_absolute_time;
neither appears as a direct import. Do **not** turn the DispatchTime inference
into a confirmed missing-reason/rejection finding without distribution validation
or a precise supported API rule. [Apple DispatchTime documentation](https://developer.apple.com/documentation/dispatch/dispatchtime)
explains the Mach-backed clock; [required-reason API categories](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacyaccessedapitypes/nsprivacyaccessedapitype)
are the policy source.

Confirmed collection mismatch: **PS-PRIV-IOS-701 P1**. Direct messages have a
specific `NSPrivacyCollectedDataTypeEmailsOrTextMessages` category, absent from
all three manifests; the root comment currently groups messages with generic
content. The product sends and reads persistent direct-message content.
[Apple's collection categories](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacycollecteddatatypes/nsprivacycollecteddatatype)
define the messages category. The follow-up in [privacy-storage-audit.md](privacy-storage-audit.md) adds
Contacts, CustomerSupport and OtherDiagnosticData to this same open finding.
Search/provider retention and actual console answers still require reconciliation.

Tracking=false is consistent with the inspected native SDK graph; it is not a
claim that server/provider processing has all been audited. No native SDK graph
change was made. Arachnid/PhotoDNA/Vision processing is server work and must be
reflected in final forms only as actually deployed.

## Archive and remaining verification

`evidence/security/archive-receipt.json` binds a successful Xcode 26.3/iOS26.2
Release archive to ccee4b3f's native tree and the previously built, freshly
verified web assets. The native tree was extracted into a separate directory;
web/config resources were copied byte-for-byte from ZIP 527312c1. No shared
client was edited or rebuilt. Both source and artifact provenance are explicit.

Local Xcode app/embedded-extension validation and deep/strict codesign check
passed. Archive main executable SHA256:
`4dc547540a7f64609ef3ed9680e7c83a1362148f869084d8ee4dc201dd7561e9`.
Archive manifest SHA256:
`b014e16cb9b03fb2cb0f5ef35c097591ee08e6640bc9ad024782334c6e62b86e`.

**App Store Connect validation is not complete.** Do not equate archive success
or codesign checks with Organizer validation. Xcode was already running on the
host; no existing Xcode window/session was modified. A read-only System Events
availability query did not return and was terminated; no UI action was sent.
The owner subsequently confirmed the App Store Connect app record and matching
Xcode team. The newer validation attempt in privacy-storage-audit.md stopped at
CLI option validation (exit70: validation method requires destination upload).
No upload retry occurred. Organizer validation is still outstanding.
No distribution export, upload or install occurred. iPad is still included
(PS-STORE-IOS-700); removal is Phase 3, per the overriding addendum.

Before PS-1.12/1.14 closure: finish remaining runtime/local boundary checks,
remaining provider/console privacy mapping and Xcode distribution validation; carry exact
unchanged evidence forward. Whole-flow, VoiceOver, largest standard text and CP
proof remain under PS-1.13. No audit item is marked fixed or owner-accepted here.

Current source/storage follow-up: [privacy-storage-audit.md](privacy-storage-audit.md),
23 source hashes/17 snapshot matches, 10/10 local recovery fixtures; no new
phone pass, backup extraction or production reads. PS-1.12 remains in_progress.
