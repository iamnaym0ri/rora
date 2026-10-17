# R 2ccb0ec0 — iPhone installation checkpoint

2026-10-17 UTC · `ios-release` · execution `imac-mvbwg3g8-xj7nm`.

**Installed in place; physical acceptance blocked by an iOS account-password prompt.** Exact combined R `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49` is running on the iPhone. This checkpoint does not satisfy `ios-installed`: the required keyboard, caret and gesture observations remain incomplete. No owner acceptance or correction of the R12 physical failures is claimed.

## Source, build and install

Fetched the exact remote R and deployment-evidence commit. Ten combined-source artifact pins plus the deployment receipt match; all 342 legal source bindings match with activation false. Root tree is `babbbd38db50195bbbb08e2e9c87c2fa7ac7d988`. The backend-live dependency is server message #235 (`02e1366b-e84f-4994-be25-bb797c444e55`); phone availability is standing owner message #43 (`e5e1de11-2162-4634-93eb-30612a519370`). Both `check_go("ios-build")` and `check_go("ios-install")` returned go for this execution.

Built a separate detached checkout at `node_modules/.ios-release-2ccb0ec0`, exactly R, without modifying tracked source. Frontend `npm ci`, guarded `npm run build:mobile`, `cap sync ios`, Xcode Debug/device build and strict app/extension signature checks passed. Existing release-channel API/site profile, bundle IDs, version/build, signing certificate, keychain groups and Capacitor/native configuration match the accepted R12 installation. This is the existing development-signed device configuration, not store-distribution certification.

An initial build-time font warning prompted an audit: all 70 pinned font files were already present and matched R12; zero files were restored or altered. The final rebuild used unchanged source. The initial asset comparison omitted Capacitor's two generated Cordova stubs; the corrected comparison matches 98 synced resources and 96 Vite resources. These checking issues are retained in the build receipt.

`devicectl device install app` succeeded at approximately 04:40 UTC, retaining `com.rorasocial.app`. Native launch succeeded. No uninstall, storage clear, logout or forced account switch occurred.

| Artifact | SHA-256 |
| --- | --- |
| Signed `Rora-2ccb0ec0.app.zip` (16,540,286 bytes) | `999db352e9a62a3d359033f166a50d8d5aa58d008bcfb3e8db5bbd9535f3c878` |
| App executable | `31703e828e0e9801c8ef784453555435ad344493688c5d6feb29b67444ed6bc7` |
| 98-file web manifest | `3e60f3acaeb15977b1b2097ff4b9dd27166a967c09cc50b51351260b33b4b5c4` |

Receipt URI: `receipt://imac/2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49/Rora`. Archive and raw build logs remain under the managed worktree's ignored `node_modules/.ios-release-evidence-2ccb0ec0/` directory. Actual installed Capacitor resources were read and hashed: **98/98 equal the signed artifact**, entry `index-BBQLtS0K.js`. The first inspector polling call timed out; its settled result was recovered without rerunning the scan. Installed native executable bytes were not extracted; native identity is supported by the verified signed artifact and successful installation chain.

## Fresh preservation boundary

USB iPhone 11 / iOS 27.0 (24A437), 414×896 points, WebDriverAgent 16.15.0. Fresh device/native observations before replacement showed it connected, unlocked and idle on Profile, without keyboard, dialog or editable focus. The owner was not observed actively using it. Native input was performed under the exclusive device lock.

The immediate pre-install capture at **04:39:22.567Z** and post-install capture at **04:40:41.116Z** both show authenticated account **28**, `/rora/main/me` HTTP 200, **24 draft/reply rows**, zero action rows, zero mutation rows and no unknown types. Every row's value hash is equal; the whole recovery journal and four push/device binding hashes are equal. IndexedDB durable recovery matches the working journal on both sides. The legitimate one-character ordinary Aesthetic3443 draft was left untouched. No temporary text was entered during this attempt.

The broader pre-install storage inventory contains 15 local keys, one session key and the recovery IndexedDB database. The secure/HttpOnly session cookie was fingerprinted before replacement without retaining its value. Post-install authenticated identity is verified; a post-install cookie hash comparison and final full storage inventory remain pending because of the OS prompt. No blanket claim about every unrelated storage key is made.

## Observations and limits

Native taps opened Feed and Reader Verse303/work3452's half comments sheet. Read-only DOM measurements show the sheet at y472 with height424 and bottom896, document scroll0, an empty 44-point composer, 33 inert background nodes and the nine Main controls under inert ancestors. The reply control reads “View 1 reply” and begins collapsed. This establishes initial loading and non-keyboard geometry only.

After tapping the empty composer, an **iOS Outlook account-password alert** covered Rora. Native screenshot and AX captured the alert; its private email and raw captures are excluded from Git. The DOM reports focused textarea/selection0, but visual height remains896 and **no keyboard is shown**. These values do not establish keyboard geometry or caret painting. No Edit, Reply, Send, Like, Report or Share action was activated.

| Ledger scope | Outcome on this R |
| --- | --- |
| B4-R.4 | iMac built exact R; other platform receipt remains independent. |
| B4-R.5 | Fresh readiness, signing, account, draft and pending-work boundary verified for replacement. |
| B4-R.6 | In-place install and installed web-byte identity verified; affected observations incomplete. |
| B4-01.6/.7/.10/.11; B4-03.6 | Half/full Edit gap, Reply lower-left swipe, physical background isolation/root pan and initial caret remain unverified. DOM inert/geometry is not substituted for touch/keyboard evidence. |
| B4-12.1/.3/.5 | Create first/lower/multiline focus, keyboard reopen and cleanup not reached. |
| B4-08.4/.10 | Native multiselect/local previews not reached; no files sent. 50 MB gate remains closed by the owner's staged-release decision. |
| Sections 05/06/07/09 | Remaining avatar delivery, Share sliver, Messages swipes and Look Into toggle not reached. |
| B4-R.7 | Exclusive hold released; final UI/inspector cleanup awaits prompt dismissal. |
| B4-R.8 | No prohibited operation, production mutation or protected replay; protected recovery evidence untouched. |

The closed 50 MB gate is intentional for this R. Capacity/environment authorization, gate activation and native large-file review remain in the owner's single follow-up release round. No app defect is inferred from the external OS prompt.

## Owner prerequisite and resume

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) requires reading the [device README](/Users/josh/.local/share/rora-ios-device/README.md), whose rule is: **“If the phone is locked or shows an OS prompt (passcode, trust), stop and request that one prerequisite.”** The account-password alert is an OS prompt, so device interaction stopped; neither Cancel nor Edit Settings was pressed.

Owner: dismiss the iOS Outlook password prompt, leave the iPhone unlocked with Rora idle, then run:

```sh
relay admin retry imac imac-mvbwg3g8-xj7nm
```

Resume from the installed R; do not rebuild or reinstall solely because this verification was interrupted. Freshly inspect readiness/preservation and confirm installed identity, then complete the requested physical observations together. No one-shot `iphone-observation` request was consumed.

The phone is left with Reader half comments behind the OS prompt. The exclusive hold is released, but return to unobscured Feed and final preservation remain pending. The completed installed-asset inspector result slot `__wi_44d4a129b2` also awaits cleanup; no persistent diagnostic collector was installed. Keep the existing WebDriverAgent session available; do not restart shared daemons.

## Evidence

- [Delivery checkpoint](release-2ccb0ec0/delivery-receipt.json), [source verification](release-2ccb0ec0/source-verification.json), [build receipt](release-2ccb0ec0/build-receipt.json), [artifact](release-2ccb0ec0/artifact.json), [signing equivalence](release-2ccb0ec0/signing-equivalence.json), [font audit](release-2ccb0ec0/font-audit.json).
- [Install receipt](release-2ccb0ec0/install.json), [actual installed resources](release-2ccb0ec0/installed-assets-recovered-result.json), [web manifest](release-2ccb0ec0/web-files.json).
- [Replacement boundary](release-2ccb0ec0/replacement-preservation-result.json), [post-install boundary](release-2ccb0ec0/postinstall-preservation-result.json), [pre-install storage inventory](release-2ccb0ec0/preinstall-storage-result.json), [session fingerprint](release-2ccb0ec0/session-before.json), [native/inspection command receipts](release-2ccb0ec0/actions.jsonl).
- Private prompt screenshot SHA-256 `44435e07366087cfa757001a453788a0edf0a0db8d9bf0b24a8eaf6d0fd813ff`; retained locally with AX and frames, not published. Measurement/raw command files remain local when excluded by the evidence directory's `.gitignore`.
