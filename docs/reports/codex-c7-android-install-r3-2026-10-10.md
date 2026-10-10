# Android C7 revision3 installation and preflight

**PASS — pr-13 installed in place at 2026-10-10 20:02:55.123 UTC.** Installation, preflight and cleanup had completed before the coordinator's inbox-large-text repair injection. The actual installed source is the unchanged combined R3 below. No corrected successor was substituted.

## Exact identities

| Item | Value |
| --- | --- |
| Revision / build | 3 / pr-13 |
| Combined R | `1c07b7f12717f69f819e28ba425090dc850ded8e` |
| Accepted C | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| Combined frontend tree | `e4e12200ff5ff5e749cfc0c8106e9944877933b8` |
| Client frontend tree | `062c36c7120abf38165230e7d37dda5f8b33979a` |
| Root tree | `4b00bf0ef4ef032a66a74d42327afdd25c18cb46` |
| Matching iMac review | `ceddff3639150dfc564ed0670f3e33d3bbaada7d` — PASS |
| Candidate publication verified | `b20ed8e23143e324b07477f5d392404bf259756c` |
| APK SHA-256 | `b7a3fcc5ab51819fbb6544946412df1a80706fc4310649b8fd48b9eaf5d04839` |
| APK bytes | 25054906 |
| Existing debug signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Package / device | `com.rorasocial.app` / Samsung Galaxy A16 SM-A166U, Android16/API36 |
| Build worktree | `C:/rw/c7r3` — complete detached exact-R checkout |
| Artifact | `C:/rw/c7-artifacts/pr-13/app-debug.apk` |

## Source and build verification

Verified current/non-superseded revision3 receipt, full R/C/root/frontend identities, accepted client ancestry and retained backend corrections. Combined frontend differs from C only in the documented `savedSubmissionsLive.test.mjs` correction. Compared with installed R2, application runtime changes are exactly `useMessageScroll.js` and `nativeKeyboard.js`. Ten preserved component/native/backend trees were independently checked against Git objects; no unexplained runtime delta.

Server's published validation is PASS: 18 contracts, 29 browser cases, lint/syntax/build and legal checks. The server records byte equality with its tested preview outside documentation. Its private preview tree is not reachable in this checkout, so that preview comparison is attributed to the published server evidence; Android independently verified R versus accepted C, R versus R2 and the complete clean checkout. No unrelated baseline suite was repeated.

Used repaired `build.ps1` with explicit source root, full expected SHA, new `pr-13` tag and artifact root. Dependency manifests match R2; the existing node_modules junction and ignored Google configuration were reused with matching hash. A setup attempt to copy `local.properties` found none in the prior checkout; the established Android SDK environment supplies that setting. No runtime source change was necessary. Gradle completed successfully (287 tasks); mobile build, Capacitor sync, signature and packaged-web/synced-source checks passed. The worktree remains clean.

## Safe boundary and installation

Independent R2 accessibility work ended before replacement. Settings/temporary permissions were restored, original drafts retained, no editor or attachment active, and no temporary instrumentation or native collector remained. Camera/picker stayed queued so the subset did not delay R3. R2 results are published separately at `5d4f4f9a` in `android-independent-r2.json`.

Before installation, fresh account30/session and read-only journal checks found two original drafts and **zero actions**. Separate `install.ps1` verification pulled pr-12 and confirmed its APK hash and the same existing signer. The explicit installation used **`adb -s R5GL54K932P install -r`**. It then pulled the installed APK and verified byte-for-byte hash equality with the built artifact. No uninstall, data clearing or signer change occurred.

## Preflight and cleanup

- Main shell loads on native Android; `/me` returns HTTP200/account30.
- Session fingerprint and original first-install time are unchanged.
- Existing strict IndexedDB journal hydrates with the same two draft key/value hashes; zero action rows before and after.
- Draft-values SHA-256: `a31224c3d0f8e3ad72e46fce2b283019776fd3eba451f0ffaa8215f1a2d3e09a`.
- No pending action existed: pending-action migration is **not certified or manufactured**. Prior actual draft migration evidence remains historical R2 proof.
- New loaded entry `/assets/index-C_F7ViRW.js`, SHA-256 `2bd149e8dc478fb455dd82d922e5ac861dc5cd717a618483125ed7a736ca9899`, matches the packaged/synced exact-R asset.
- No observed or early recorded message send, operation request or runtime exception during preflight.
- No test traffic, account switch, upload or fixture mutation. Only normal startup/authenticated reads and lifecycle traffic.
- Final cleanup verifies original accessibility/font/network settings, original Photos/TalkBack permission states, zero actions, no instrumentation/editor/attachment and no ADB forward. Phone parked at Android Home; no collector active from this work.

## Open work and coordinator injection

**Installation/preflight PASS is not physical acceptance or beta readiness.** The physical scrolling/editor reruns in the current server receipt remain pending a coordinated cue. Photo312, video323 and unaffected recovery/cardinality/cancellation proofs remain closed without replay.

`ANDROID-INBOX-LARGE-TEXT` is a confirmed R2 defect inherited by this unchanged R3: actual fontScale1.5, 361px filter strip/446px content, Social off-screen, Mentions clipped, strip swipe leaves scrollLeft0. The owner relayed it, then instructed an isolated successor repair of accepted eeaf. Installation had already completed; that repair will be a new source identity and requires matching iMac review/combined candidate and a fresh installation receipt.

Actual TalkBack usability remains failed/unresolved (device versus app cause not established). Export destination/file opening is pending usable destination setup; camera/picker physical paths remain unrun. These are retained in the independent R2 report rather than relabelled as new-build passes.

No API, dispatcher, website or other deployment occurred. No affected acceptance or measured message window started.

## Published receipts and evidence

- `docs/mobile/product-readiness/c7-2026-10-08/android-install.json`
- `docs/mobile/product-readiness/c7-2026-10-08/android-independent-r2.json`
- `docs/reports/codex-c7-android-independent-r2-2026-10-10.md`
- `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r3/`

The prior R2 installation receipt is preserved byte-for-byte as `install-r3/prior-android-install-r2.json`; R1 evidence is untouched. `manifest.json` covers this installation's retained evidence files.
