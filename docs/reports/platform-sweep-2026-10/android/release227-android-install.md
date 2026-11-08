# Release 2.2.7 Android install receipt

PLATFORM-SWEEP revision 4; `android-release`, execution `android-mw8ecl1b-53ro1`. Exact installed source **1813399ec330a78223034c69073ac228effcea32** (release-source #2291, deploy-verified #2294). Owner phone terms #2122 and this turn's coordinator instruction authorize an in-place development-signed upgrade and a launch check only. Installed on 8 November 2026 UTC.

## Outcome

**Installed and launch observed:** one successful `adb install -r`. The APK pulled from the phone after installation matches the built APK byte for byte. Android's package-update restart opened Main Feed automatically; the explicit launcher intent also remained at `/main/feed`, signed in as account 30 (`mr.jj`). No navigation taps were needed. PID3016 stayed stable during the bounded observation, and its crash-buffer read contained zero entries. No crash was observed.

**Preserved:** nine drafts, two saved actions, zero mutations. The entire durable journal, local working journal, and every row's key/value hashes match before and after installation. This fresh baseline supersedes the older seven-draft/one-action receipt; no existing work was opened, replayed, discarded or edited.

**Not tested:** calls, video, audio output, ringing/vibration, permission dialogs, posts, uploads, messaging, or other feature flows. The owner tests both phones this round. This receipt does not claim owner acceptance, repeated cold-start verification, or a Play upload-key build.

## Artifact and exact-source build

- APK: `C:/rw/main-b4/output/release227-install/rora-1813399e-debug.apk`, 25,116,760 bytes.
- Built and installed SHA256: `1845100857795cbe7418a9a4b29a22f0e516d3a3630468d404255856d03b249c`.
- Package `com.rorasocial.app`; approved native identity `1.0.0`, versionCode `2`. The batch release label is 2.2.7.
- Development certificate SHA256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`. Old installed, built, and new installed certificates match; APK v2 signing verified.
- Previous installed APK: `7f8a198e3f3fcf7a96f052b5ac4c832e88c2a9b030f300b6327e3083ca0709da`, matching the release 2.2.6 receipt.
- A16 `SM-A166U`, serial `R5GL54K932P`, observed Android17. Package update time: `2026-11-08 16:33:14` device local.

Fetched the supplied remote and fast-forwarded the managed Android branch from client `5a0615840fdc2e9ce0605ba97aa50f62b9d56173` to exact R. The approved one-line call-island change `4e4d2c90` is included. Frontend tree: `3ad2defc676c8a2d249bf7fb38db8326271f4831`. No product edits were authored. The build ran before this documentation commit, with HEAD exactly R and no tracked product differences.

`check_go(android-build)` returned go. Both dependency installs used their exact committed lockfiles; both hashes remained unchanged. The existing release profile was set only in the local child process: approved package, API `https://api.rorasocial.com`, site `https://app.rorasocial.com`, link host `rorasocial.com`, configured release channel. No persisted or production environment change.

Ordinary guarded `build:mobile`, `cap copy android`, and `assembleDebug` passed. Command Panel isolation17, operations18/18, freeze9813/9813; legal source bindings357/357 with `activationAllowed=false`; private-data scan69 text assets, zero findings. Gradle277 tasks:180 executed,97 up to date. The artifact verifier matched all154 packaged web assets against fresh `dist-mobile`, verified four aligned native libraries, and returned no issues. Additional archive inspection found no fixture, preview or source-map paths. Four pre-existing ignored call-preview files were temporarily excluded from packaging and restored with identical hashes. Build warnings are retained in logs; no dependency or guard was changed. Existing source/fixture/hosted checks carry without rerunning historical suites.

`build-result.json` records the earlier build stage (`installed:false`); `install-receipt.json` and `install.txt` are the later authoritative install result. Documentation commits are separate from the installed source R.

## Preservation, launch and cleanup

Initially the A16 was unlocked and idle at Android Home, with no Rora process. Held the exclusive device lock under `android PLATFORM-SWEEP android-mw8ecl1b-53ro1`. Launched the old installed app only to read preservation; it restored the owner's Profile screen. The fresh preinstall screen had no lock, permission prompt, call screen or keyboard. The owner-visible display name is hack3r; authenticated username is `mr.jj`, ID30.

Read-only preservation at22:24:21Z and immediately before installation at22:32:53Z matched. The postinstall read at22:33:48Z retained the same nine drafts/two actions/zero mutations. Durable and working journal SHA256: `e74114a1b84b825b7275eef60c25531299e49c71700b81b41f0e1da2ce586ac2`. Evidence contains hashes/counts, not saved payloads or credentials. `check_go(android-install)` returned go after fresh preservation. Exactly one in-place install succeeded.

Main Feed was visually inspected after the package update and the explicit launcher intent. Account and route are also corroborated by read-only React context inspection. Screenshot hashes are in the receipt; images and APKs remain outside Git under `output/release227-install`. This proves only the bounded launch and preservation, not functional correctness of displayed content or touch interactions. No content/control taps or feature tests were performed. No lock, permission or call screen appeared.

At22:34:25Z the phone was back at its initial Android Home, with the lock released and no adb forward. No phone setting, network, account or diagnostic setting was changed. No social action, call, upload, post, send, production write, deploy, migration, user email or subagent was used.

## Register and handoff

PS-FUNC-ANDROID-485 gains a successful installed upgrade/launch observation. It remains `fixed-unverified` for broader owner cold-open/link testing; the historical cause is not retrospectively inferred. Other 2.2.7 fixes retain their source/fixture verdicts and are now included in this installed artifact, without phone feature-pass claims. PS-3.11 remains `in_progress`, with the Android install receipt available for server reconciliation. PS-4.03 is unchanged: this is the explicitly authorized development-signed upgrade.

Carried limits: owner phone testing; server reconciliation of both receipts; historical482 fixture debt/483 contrast; coordinator-deferred495 later-post/cache reconciliation and PS-FEAT-CALL-PUSH; provider/store/legal-activation prerequisites. None blocked this authorized install. No new product defect was found during this launch-only check.

MAIN UI TOUCHED: none authored; approved released one-line call island included. BOUND FILES FINAL: yes; no binding edit. SWEEP-SOCIAL ledger delta0, no reversal owed. Skill used: `rora-android-phone` for lock, preservation, launcher and screenshots. All three Vercel deployment guards remain false; all40 inherited untracked status rows are preserved.

Next: server reconciles the exact-R Android and iOS receipts. Owner performs the phone tests. Do not repeat this completed install or start agent feature testing. CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing documentation commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-android-install.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-install/install-receipt.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-install/
