# MAIN-B5 unit 2 attempt 3 — XCTest authorization returns on start

Task `imac-continue-after-source`, execution `imac-mvd1mwzp-9gnfx`, attempt 3. Started from clean `ios/main-batch5` at `4652f712448b8c09a47365246257cce8b1d92d5a`. **Blocked before native input. No Rora build or install ran.**

The initial native DVT screenshot showed Rora's Joined Feed with **no OS prompt**. Starting the existing XCTest runner then brought back **“Enter iPhone Passcode for ‘XCTest’ — Enable UI Automation.”** Thus clearing the previous prompt did not establish authorization for the next runner. The reason authorization did not persist is not established; this report does not infer what the owner did.

![Prompt returned during XCTest startup](unit-2-attempt3/xctest-passcode-prompt.png)

## Owner prerequisite and a bounded retry

To avoid another retry that only recreates the prompt, complete authorization while the runner is active:

1. On the iPhone, enable UI Automation in Settings → Developer and complete any requested authorization **on the phone**. If that setting is already enabled, leave it unchanged.
2. On the iMac run `/Users/josh/.local/share/rora-ios-device/bin/iphone start`. Watch the iPhone during startup and complete the XCTest passcode prompt promptly, before XCTest times out (roughly one minute in this attempt). Do not send the passcode to an agent.
3. Once the command reports `ok: true`, run `/Users/josh/.local/share/rora-ios-device/bin/iphone screenshot /tmp/rora-native-ready.png`. A successful native screenshot confirms more than an unlocked device or a dismissed prompt. Leave the working runner running, return Rora to Feed, and leave the USB-connected phone idle.
4. Run `relay admin retry imac imac-mvd1mwzp-9gnfx`.

If the passcode cannot be entered or native screenshot authorization still fails, report that specific failure to the coordinator before another identical retry. No renewed installation grant is needed; owner availability #318 already authorizes the scoped in-place development install. This is an OS prerequisite, not a request for the owner to perform the product gesture tests, and does not consume `iphone-observation`.

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) explicitly says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” Device interaction stopped on recognizing the new prompt. It was not dismissed, bypassed or filled by the agent.

## Fresh state and preservation boundary

- Inspected the current board context and prior attempt receipts. Neither earlier attempt installed the prepared development artifact. Own remote tip still matched `4652f712`; Android remote was `dcb09d74`. The validated iOS `065b98d859cc4d00ec49813e21c0c140cc5fa028` and client `6476b5b47d927c084dde2575e436c81f7ec961cb` were fetched from origin again. No newer source was substituted.
- CoreDevice reported unlocked. Initial physical capture showed idle Joined Feed, with no composer or OS prompt. Under owner availability #318, this supported the scoped readiness check. Web Inspector separately showed `/main/feed`, visible, focus `BODY`, zero dialogs and 414 × 896 viewport at scale 1. This geometry is not physical pinch evidence.
- Installed Rora remains `com.rorasocial.app`, 1.0.0 (1), container `85A64914-E123-4587-9424-39031C99C923`, web entry `index-B6SM81l3.js`: the same R3 identity as archive `28445749…` and the earlier receipts. No unexpected installed build was seen.
- Fresh read at **2026-10-18 00:59:26.428Z** returned account **28**, HTTP 200. **32 drafts, three failed actions, zero mutations**. All 35 row records/hashes equal attempt 2 exactly. Working and durable journal SHA256 both remain `d250a52e8471df1edfd527a2d28e060f5af43f11a264545b8e1303578750215f`. No failed operation was retried or dismissed. Draft text and action payloads are absent from the evidence.
- The retained archive was rehashed: `13c2eb9ff16fcbab7847161a5db2a8f976b94a5a785a6859b9992a6048c37794`, unchanged. Its separate checkout remains clean; the [original build receipt](unit-2/build-receipt.json) still binds it to local development assembly `737d0c417a260efbe19804c1b09556cd0bd8d2eb`. **Prepared, not installed.** No build/install gate was called because neither action was attempted. Both gates and fresh retry `state_verified` remain required before installation.

[Fresh snapshot](unit-2-attempt3/before-automation.json) · [attempt receipt](unit-2-attempt3/receipt.json) · [read-only snapshot script](unit-2-retry/snapshot.js).

No app inspection was attempted after the new OS prompt appeared. Therefore there is **no same-attempt post-prompt journal or cookie comparison**, no gesture/keyboard observation and no claim that the phone was returned to Feed after the prompt. Account/session/draft preservation is freshly established up to the pre-automation check only. No app interaction, social mutation, uninstall, clearing, logout or account switch occurred.

## Native-control attempt and cleanup

At 00:59:45Z, one start of the existing device runner used `xcodebuild test-without-building`, under the exclusive `imac-managed` device lock. It did not build or install Rora. At 01:00:39Z, DVT capture under that still-held exclusive lock showed the new prompt. The runner failed with “Timed out while enabling automation mode”; Xcode reported 72.249 seconds elapsed. [Failure excerpt](unit-2-attempt3/automation-failure.txt).

After the runner had exited, only the remaining local `iphone start` readiness wait was terminated. Its hold released, and the two USB forwards created by this attempt (73755/73756) were stopped. The device lock is free. No shared agent daemon or other session was restarted. The OS prompt was left untouched. Xcode's local diagnostic bundle was not published.

## Requirement results

| IDs | Result |
| --- | --- |
| B5-04.1–04.4 | R3/viewport identity reconfirmed; image/video pinch, top-left anchoring and native-hold coexistence remain physically unverified. |
| B5-11.3, B5-13.1, B5-15.7 | Reorder, Create swipe-back and Profile keyboard placement still blocked before native input. |
| B5-17.1, B5-P.1 | No motion or performance pass claimed. |
| B5-R.4 | Reusable exact development artifact verified; no install. Final combined-R delivery remains separate. |
| B5-R.5 | All pre-automation draft/action rows preserved; no real actions or destructive operations. Post-prompt preservation not inspected. |
| B5-R.6 | iMac documentation only; no Verse-lane source used. |

Next agent attempt should first test the already-running native control service, avoiding an unnecessary restart. Recheck the installed app and all current data, capture the R3 physical baseline, then reuse the existing verified archive if its source/hash still match. Do not repeat any uncertain installation. B4's Main-scoped native outer-scroll hold is unchanged; its DOM-zoom feasibility remains a source inference until real input is available.

**VERSE-LANE FILES TOUCHED:** none. Only iMac reports/index changed.

**VERSE-LANE CONTACT:** none. No Verse-lane branch, worktree or commit used; installed R3 remains expected. Newer server contract #334 is context for later scheduled work, not an input to this pinned device artifact.
