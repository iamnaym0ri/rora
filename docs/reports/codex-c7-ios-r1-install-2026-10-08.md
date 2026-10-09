# iOS session update 003 — C7 revision1 installed and archived

Recorded 2026-10-09T00:35:29.205482+00:00 (local date 8 October). Batch `RORA-C7-20261008`.

**C7_IOS_INSTALLED.** Exact R built and installed over T2 with existing development signing and preserved data.
Matching Release archive succeeded. Authorized read-only preflight passed; no runtime blocker found.

## Candidate identity and source

- R: `b4642c052118e47f296f9373b494e0deb673d1ae`; revision1, current/non-superseded at arrival and again before install.
- C: `f489267a4a880f18618bd6e473f41e50339fa352`.
- Frontend tree: `14320df2d48c44f0146a0b50c8f455eda3e13c1e`, identical to the accepted exact-C review.
- Candidate receipt head: `64b98f8d1aaa9bc59257a5473eb38c6aae56f2b5`; built R, not this later docs commit.
- Isolated build worktree: `/Users/josh/Projects/rora-ios-c7-r1`, detached at R.
- Guarded iOS report branch head before receipt publication: `6ff3a74c1217a945960568fc4feef88331aaeabb`. Its source was not substituted for R;
  its existing history, reports and work were preserved. The subsequent publication receipt records the new docs head.

Verified whole frontend tree equality with C; backend/shared equality with prepared server
`cbac8e1b28b888930687a1b87c811b4bb328695f`; included client/server fix ancestry; all other non-doc roots equal the
production baseline; three Vercel deployment guards false. All306 legal bindings match, legal guard2/2 passes.
F-MW2 and exhausted-retry read-state correction are included in R but remain undeployed.

The accepted C review carries forward by exact frontend/native/dependency equality: 56 local checks including
all three Mac Swift suites, plus seven WebKit recovery/re-pick/cold-offline cases. No duplicate baseline run.

## Build and signing

The maintained `rora-build.sh` built Debug for the existing phone UDID and Release archive at an absolute path,
using Node22.23.3 and Xcode26.3(17C529). The helper completed native identity, entitlement, signature and bundle
checks. Vite mode native-trial uses the real API/site and app host, as intended.

Capacitor sync generated six SPM dependency path substitutions because node_modules is a local dependency-cache
symlink. Every old/new path resolves to the same locked package; no other Package.swift text differs. This build
path equivalence is recorded, not silently represented as source edits. R runtime source was not changed.
The isolated worktree retains that generated file and local dependency symlinks; they are not committed.

| Artifact | SHA-256 |
|---|---|
| Debug App executable | `a6252d46665d4a4b0c74c8144a268033dc5cde6f60baa99cbb415d305de66e85` |
| Debug NSE executable | `6780996d92566865a35c4fb41b27425527b1026bb7af0669711e8a338a2f9a10` |
| Debug whole-bundle manifest | `5a273f1ea208dcea9d4ebf23b7944da8c5b870a462283f38da8051bb4a5cb87b` |
| Release App executable | `24c387c1168679adbeb20038a94c4524efe3aaf73b736acfc0c38d9c52478ec1` |
| Release NSE executable | `d28593079e5465d042ef66bc976075704698f36ee7f9a7b2fa522f587c558f4f` |
| Release whole-bundle manifest | `e561795226363a745886777188e043b9db71f5ef80341c7a84677ae183d7f75d` |
| Shared web manifest, 159 files | `c3872537b10e231540c73718fea5433224b0b52710fa744528280ea46c69f4b3` |

Debug dylib hashes, certificate hashes and full entitlement summaries are in artifact JSONs and ios-install.json.
Both app and NSE signatures verify; certificate and entitlement sets match T2. Team9W8CN9V8NR, development APNs,
communication notifications, both associated domains and existing shared keychain group are preserved. No App Group
is required or added. Release contains no debug dylib. This is development-signed archive proof, not store distribution.

Archive: `/Users/josh/Projects/rora-ios-c7-r1/rora-frontend/ios/build/c7-r1-b4642c05-release.xcarchive`.
Installed artifact: `/Users/josh/Projects/rora-ios-c7-r1/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app`.

## In-place installation and preflight

Installed via devicectl at approximately00:29:44–00:30:04UTC, 9October. No uninstall, data reset or signer change.
Container changed from42E164D3-6104-4B61-A65E-A2D599956BFC to**D9F60C86-D4C0-48C8-8833-4224ACB222BC**.
Subsequent device app inventory agrees with the install result; bundle remains com.rorasocial.app1.0.0(1).

- Loaded entry **index-CoyukgIw.js**, origin **capacitor://app.rorasocial.com**.
- Read back and SHA-256-checked **all159 installed public files** through the local WebView: zero mismatches;
  installed web manifest equals Debug and Release. Native binary provenance uses the verified artifact, successful
  installation result and new container; native executable bytes were not downloaded from the phone.
- Account28 iamnaym0ri remains authenticated. Both empty drafts retained, no pending actions, empty tap journal.
  Full recovery-store, binding-record and tap-journal hashes are unchanged across install.
- Capability2 reports extension and credential storage; notification permission granted; binding tag prefix1fe7994b
  retained. Badge2 (messages0/inbox2), one existing delivered notification. No notification content was inspected.
- Default text size/Reduce Motion preserved. Current profile page is414×896, scroll width414; history index finite.
  This is current-view geometry, not full large-text/accessibility or keyboard acceptance.
- No retained hidden file inputs, input.click override, known diagnostic hooks or Web Inspector result keys.
  No watcher/collector remains. The mutating notificationBindingStatus diagnostic was not called.

Web Inspector temporarily did not respond during two read-only follow-up calls. After Rora was brought forward,
its completed159-file result was recovered rather than replayed. Final storage comparison succeeded and the
result entry was removed. Initial timeout records stay in the owner evidence; they are tooling availability,
not an app runtime failure. The temporary certificate-inspection helper initially used the optional codesign
argument incorrectly; it was corrected before successful signer verification, with no artifact change.

## Live gates and remaining work

Health at00:30:04UTC: status ok, deployedSha **ae7211531cbbd0205b60b13a9c6245eec07c8f5f**. No deployment was made.
No live sends, account changes, moderation tests, A1 replay, notification test or F-MW2 acceptance occurred.
Historical A1 and iPhone A7 passes stand; Android A7 remains inconclusive. U1 remains a physical cold-tap gap.

Server/coordinator can consume `docs/mobile/product-readiness/c7-2026-10-08/ios-install.json` on the guarded iOS
branch. Android install and backend deployment were not prerequisites for this install. Further live acceptance
requires C7_LIVE plus the named owner window and watcher-ready acknowledgment. Owner actions remain consolidated:
physical picker/camera/keyboard/VoiceOver/call observations, participant website MOV playback with restore,
and selected authorized A9 originals/fixtures/restoration and server-led session/reviewer actions.
No additional owner permission or hardware action is needed to publish this successful install receipt.

## Evidence

Owner report: `003-r1-install-2026-10-08.md`; owner evidence: `003-r1-install-evidence/`.
Sanitized repository evidence: `docs/reports/codex-c7-ios-r1-install-2026-10-08-evidence`. Full build logs and raw tool timeout records remain local;
log hashes are published. The installation's private raw devicectl output remains in the tooling cache.
Documentation/JSON checks and guarded fast-forward publication are verified separately; no production configuration,
migration, provider, credentials, main/server/Android branch or store action was changed by iOS.
