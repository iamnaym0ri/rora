# MAIN-B5 unit 2 retry — visible XCTest passcode prerequisite

Task `imac-continue-after-source`, execution `imac-mvd1mwzp-9gnfx`, **attempt 2**. The retry started from clean iOS documentation tip `b793748ddc7016c729099ef921284a5f13b99ce4`. Native input remains blocked; **no Rora build or installation ran in this attempt**.

The fresh native screenshot establishes the exact missing step: **“Enter iPhone Passcode for ‘XCTest’ — Enable UI Automation.”** This is an OS authorization prompt, even though CoreDevice reports the phone unlocked. No passcode was entered, requested as text, captured, or bypassed. No gesture or keyboard result is claimed.

![Native screenshot of the XCTest authorization prompt](unit-2-retry/xctest-passcode-prompt.png)

## Owner action

On the iPhone, complete the displayed **XCTest / Enable UI Automation** passcode prompt. Enter the passcode only on the phone. Return to Rora's Main Feed, leave the phone USB-connected and idle, then run:

```sh
relay admin retry imac imac-mvd1mwzp-9gnfx
```

If the prompt is no longer displayed, enable UI Automation in Settings → Developer and complete its on-device authorization. This is the ordinary blocked-task retry; it does not consume `iphone-observation`. Installation authorization already exists under owner availability #318; no renewed install grant is requested.

The exact local [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) requires: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” Device interaction stopped when the screenshot revealed the prompt. The prompt was left untouched rather than dismissing it or navigating away. Only this attempt's local USB forwards were stopped afterwards.

## State checked before side effects

- Read this execution's #325/#326 board history, owner availability #318 and the current dispatch. Attempt 1 explicitly recorded **no install**. No later install receipt exists for this execution.
- Remote iOS tip equals `b793748d`; remote Android tip is `dcb09d74`. The coordinator still pins the development artifact to **iOS `065b98d859cc4d00ec49813e21c0c140cc5fa028` + client `6476b5b47d927c084dde2575e436c81f7ec961cb`**. Both exact commits were fetched again; no newer client was substituted.
- CoreDevice: paired device connected, `passcodeRequired=false`, `unlockedSinceBoot=true`. The exclusive device lock was free before the attempt. Rora was visible on `/main/feed`, focus `BODY`, no dialog, viewport 414 × 896 and scale 1. These are readiness/DOM observations, not physical zoom proof. Standing availability, idle Feed state and no active composer supported starting the scoped inspection.
- Installed `com.rorasocial.app` remains version 1.0.0 (1), container `85A64914-E123-4587-9424-39031C99C923`, entry `index-B6SM81l3.js`, matching the R3 receipt/archive `28445749…`. No unexpected Verse-lane build was seen.
- At **2026-10-18 00:46:41Z**, `/rora/main/me` returned 200 for **account 28**. Fresh journal: **32 draft rows, three failed action rows, zero mutation rows**. Every row's value and row hash was captured without draft text or action payloads. Working journal SHA256 `d250a52e8471df1edfd527a2d28e060f5af43f11a264545b8e1303578750215f` equals attempt 1's final journal exactly. The IndexedDB durable copy equals the working copy. No failed action was retried or dismissed.

[Fresh snapshot](unit-2-retry/before-automation.json), [read-only snapshot script](unit-2-retry/snapshot.js), [retry receipt](unit-2-retry/retry-receipt.json).

## Prepared artifact remains reusable

The separate development checkout `.b5-builds/dev-065b-6476` remains clean at local assembly `737d0c417a260efbe19804c1b09556cd0bd8d2eb`. Native tree `edda38988c72d2f13016679cb6906e85fce4cec3` and frontend source tree `695ee69b23a2ff4663c435a2ddc30dd227e3351c` still match the recorded inputs.

The retained archive's freshly calculated SHA256 is unchanged:

`13c2eb9ff16fcbab7847161a5db2a8f976b94a5a785a6859b9992a6048c37794`

It remains a prepared development artifact, **not installed** and not the combined release R. The [original build receipt](unit-2/build-receipt.json) remains its signing/build evidence. This retry did not rebuild, re-sign, extract for installation, or install it. No build/install `check_go` was needed because neither action was attempted. The next actual build/install must still call its gate, supplying fresh `state_verified` evidence on retry.

## Bounded native-control attempt and newly available evidence

At 00:46:48Z, started the existing device-only WebDriverAgent runner using **`xcodebuild test-without-building`**, plus its two local USB forwards, under `iphone hold --owner imac-managed`. No application was built or installed by this command. The runner entered its test process, then failed after approximately 66 seconds:

> Timed out while enabling automation mode.

The wrapper's remaining readiness wait was terminated after the runner had conclusively failed; it was not allowed to start another runner. [Failure excerpt](unit-2-retry/automation-failure.txt).

Because WDA could not take a screenshot, the already available `pymobiledevice3 developer dvt screenshot` captured the physical screen under the same exclusive-access discipline. Its USB/userspace tunnel succeeded. This is **native screen capture**, not a DOM screenshot, and it revealed the OS prompt above. Screenshot SHA256: `f365279f11e1019aac6961a0b16e9c97294b62f147aff5479872b01295a767fb`.

No further device interaction was attempted after recognizing the passcode prompt. The failed runner had exited; the two forwards created by this attempt were stopped, and the device lock was released. No Codex/relay daemon or app-server was restarted. Xcode generated its normal local result bundle; system diagnostics were not uploaded or committed.

**Preservation limit:** the fresh pre-automation snapshot matches all previous journal bytes. A post-prompt app snapshot and cookie comparison were deliberately not attempted. Therefore this report does not claim same-attempt before/after equality or a return to Feed after the prompt appeared. No test navigation, input, social mutation, draft clearing, installation, logout or account switch occurred. The owner must finish the OS prompt before app verification resumes.

## Requirement status and continuation

| IDs | Result of attempt 2 |
| --- | --- |
| B5-04.1–04.4 | R3 identity and initial viewport scale confirmed read-only. Physical image/video pinch, top-left anchor behavior and DOM/native coexistence remain unverified. |
| B5-11.3 / B5-13.1 / B5-15.7 | Drag reorder, Create swipe-back and physical Profile keyboard placement remain unverified; OS authorization blocked input before any test. |
| B5-17.1 / B5-P.1 | No motion/performance pass claimed. |
| B5-R.4 | Current R3 and exact prepared dev artifact reverified. No development install; final combined-R delivery remains separate. |
| B5-R.5 | No real actions or destructive device operations. Fresh before-state retained; no post-prompt equality claim. |
| B5-R.6 | Only iMac reports authored; exact B5 input commits used. |

After owner retry, inspect the actual installed app and all current data again. Confirm native capture/input is authorized, record the physical R3 baseline, then call `check_go("ios-install")` with the verified current state before upgrading in place. Reuse the existing archive only if its hash/source checks still match; do not repeat any installation whose outcome is uncertain. Batch the keyboard/gesture observations, preserve every current draft and pending operation, and finish on Feed.

**VERSE-LANE FILES TOUCHED:** none. No source or recipe edits in this attempt. The existing dev artifact still contains only client #323's previously declared minimal entry-point changes.

**VERSE-LANE CONTACT:** none. No Verse-lane worktree, branch or commit used; installed R3 still matches the expected receipt.
