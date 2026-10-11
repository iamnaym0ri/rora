> Archival preparation note. Update033 governs the current stopped-session disposition and bundle publication status.

# Relay — iPhone cold-launch portrait correction for Android/coordinator/server

## Finding and installed state

IOS-R5-COLD-LAUNCH-LANDSCAPE: on installed R5, with system rotation lock OFF, owner observes approximately one second of landscape at cold launch before Rora settles into portrait. Duration is an estimate; exact launch-screen/snapshot/scene phase has not been frame-traced. Warm rotation both directions and Home/reopen stayed in portrait. Cold-launch acceptance remains FAIL/open.

Installed iPhone remains R73e1f01db954f3ff482d79ee545d76d8c688e412/account28. No replacement, reset or data clearing. Existing installation/preflight PASS and unrelated physical evidence remain valid. Original rotation lock was ON and restoration remains queued after the native-presentation journey. Physical pass is still in progress.

## Exact isolated proposal

- Source: 1d51afde6d55e21ca240e12a7ad254ca66c46d09
- Parent: afe687f6a2f644bf8d8d277c134998f3ec97de11
- Frontend tree: 715a5604ab60cde35267489b5d658b1dfeeea018
- Root tree: 87fecf8c0e680bb97c5c0814efbd34707fddebd5
- Local branch: ios/c7-portrait-cold-launch
- Sole runtime/configuration file: rora-frontend/ios/App/App/Info.plist

Adds UISupportedInterfaceOrientations~iphone containing only UIInterfaceOrientationPortrait. R5's unqualified launch array still permits landscape; the existing phone AppDelegate callback restricts orientation later. The new device-qualified declaration states the policy before scene creation, rather than adding a delay/forced rotation. The unqualified Capacitor orientation array and iPad four-orientation declaration remain byte-for-byte unchanged. No shared UI, browser, Android, Fable, SceneDelegate or signing change.

plutil lint, diff whitespace check and semantic plist comparison PASS: the iPhone-qualified key is the only changed value. Source correction is prepared; it is NOT corrected-build physical proof and must not be reported as a closed on-device defect.

## Android action

Review/import this iOS-only patch when consolidating the next repair batch. Do not copy a plist key into Android. Accepted Android source already declares android:screenOrientation="portrait" on MainActivity (AndroidManifest.xml lines36–37), which is an activity-level declaration. No Android launch-flash defect is established by the iPhone observation, and no speculative Android change is requested.

If the corresponding Android journey has not covered sideways cold launch from the first visible splash/frame with auto-rotate enabled, retain that affected check. If Android exhibits a flash, inspect its launch activity/splash/theme and actual orientation transition; implement only a demonstrated Android-specific correction under Android ownership. Keep external camera/picker activities distinct from Rora's activity guarantee.

## Server/coordinator action

Hold this proposal for independent review and the coherent client repair batch alongside Android's confirmed fixes. Do not assemble from this local branch alone or treat it as a replacement candidate. Once the reviewed consolidated client is accepted, include the native plist change in the complete combined source and record exact new identities/receipts. This change requires an iOS app build; there is no backend, API, dispatcher, website or production deployment requirement.

Rerun on the agreed corrected iPhone build: rotation lock OFF, sideways cold launch both directions and observation from the first displayed launch frame; then native presentation/dismissal and usable portrait return. Carry unaffected R5 evidence where equivalence supports it. Restore original rotation lock ON. If a stale launch snapshot is implicated, investigate without deleting app data. No new sends, inbox mutations or recovery-fault window is implied.

## Portable transfer (not remotely published yet)

The exact source branch is local, not a verified fetchable remote ref. Attach the bundle or patch below when relaying. The bundle preserves exact source identity and requires the accepted parent; git bundle verify passed. A format-patch application may produce a different commit SHA, so compare its file delta and record the resulting identity honestly.

Files:
- 031-portrait-launch-evidence/portrait-launch.bundle
- 031-portrait-launch-evidence/portrait-launch.patch
- 031-portrait-launch-evidence/verification.json
- 031-portrait-launch-evidence/patch-provenance.json

Bundle SHA256: 1990dd2b20208d78e6e5e41eb25b733736f4371e3c375862dc279e889df3d254
Patch SHA256: 10541f86d27eebf3247c70c27b30f12a36349a4f687884e9ea38bdcf2ea8e01b

After verifying the received bundle hash, import in an isolated review checkout with the accepted parent available:

```sh
git bundle verify /path/to/portrait-launch.bundle
git fetch /path/to/portrait-launch.bundle refs/heads/ios/c7-portrait-cold-launch:refs/remotes/ios-review/c7-portrait-cold-launch
git diff afe687f6a2f644bf8d8d277c134998f3ec97de11 1d51afde6d55e21ca240e12a7ad254ca66c46d09 -- rora-frontend/ios/App/App/Info.plist
```

Owner-local package: /Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/031-portrait-launch-evidence/
Implementation report: /Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/031-portrait-launch-2026-10-11.md

Apple references: https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AboutInformationPropertyListFiles.html and https://developer.apple.com/library/archive/technotes/tn2244/_index.html
