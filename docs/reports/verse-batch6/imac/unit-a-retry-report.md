# B6 Unit A retry — preservation verified; UI Automation still blocked

20 October 2026 Central / 21 October UTC. `imac-start`, execution `imac-mvhcm0lp-d9e47`, attempt a2. Moves B6-1.02 and B6-1.24. Carries the import and Reader direction from `8fe881ad504f0adf9a221eb324db3111d3c0641f` without repeating them. MAIN UI TOUCHED: none.

## Result

**The installed web assets and preserved state now have fresh evidence. Native touch automation remains unavailable.** The phone was paired, wired and unlocked; XCTest then failed with **“Timed out while enabling automation mode.”** This narrows the prerequisite: another unlock-only retry is insufficient. UI Automation must be enabled/authorized on the phone. No native input was sent, no Rora build/install occurred, and no phone behavior is certified.

The existing WDA runner exited after the failure. `iphone stop` stopped both USB forwards; status confirms no runner or forwards. No shared daemon was touched. Rora remained on the owner's profile, the same safe surface returned by the first read. It was not navigated back to Feed because native input was unavailable.

## Retry state inspection (C; physical-device read-only inspection, not P2)

Before starting the existing WDA runner, inspected:

- Local and remote `ios/verse-b6`: both `8fe881ad504f0adf9a221eb324db3111d3c0641f`. Only the unrelated B5 readiness note was untracked; it remains untouched/uncommitted.
- Board #565 standing phone availability, #570 prior blocked receipt, Android #569 and retry notice #571, server #572 and continuation notice #573. No previous Rora installation needed repeating.
- CoreDevice: paired/wired/connected iPhone 11, iOS 27.0 (24A437), `passcodeRequired=false`, `unlockedSinceBoot=true`. Developer mode was enabled. These facts do not establish XCTest automation authorization.
- Initial Web Inspector: visible `/profile/iamnaym0ri`, entry `index-CoUpniGg.js`, recovery rows owned by account 28 with 30 drafts and three failed actions. Read-only inspection only; no DOM control activation.

`check_go(ios-build)` returned go=true with the above `state_verified` details. It preceded only `iphone start`, which runs the already-built WDA with `xcodebuild test-without-building`. No Rora app build or installation was attempted. [Automation error and cleanup](evidence/unit-a-retry/automation-failure.txt).

Fresh preservation completed at **2026-10-21 00:23:01.876Z**, after WDA initialization failed. The file is named `before.json` because the capture was prepared before any proposed journey; no journey occurred. [Snapshot](evidence/unit-a-retry/before.json), [comparison](evidence/unit-a-retry/preservation-comparison.json):

| Check | Result |
|---|---|
| Active account read `/rora/main/me` | 28, HTTP 200 |
| Recovery records | 30 drafts, 3 actions, all three failed; 0 mutation rows |
| Journal, every row, durable journal, push hashes | All exactly equal to the prior Pass 2 final receipt at 2026-10-20 20:59:12.330Z |
| Working/durable journal | Match; SHA-256 `f65667464a0f03c3712abd86d0a59a95c3ae26abcc017e58aa73f28bd040c437` |
| Installed local web assets | **152/152 SHA-256 values match** the prior `dec33f21` installation manifest; no mismatch |
| Visible app entry | `capacitor://app.rorasocial.com/assets/index-CoUpniGg.js` |
| Native app identity | `com.rorasocial.app` 1.0.0 (1); native executable hash/signature not freshly read |

[Asset result](evidence/unit-a-retry/installed-assets.json), [three-file detailed readback](evidence/unit-a-retry/installed-three-assets.json), [device summary](evidence/unit-a-retry/device-state.json). The manifest was read from prior receipt commit `5580cc29d5c5073c6e3b68884c0b8f16c89c4e1f`, `docs/reports/main-batch5/ios/owner-fixes-2026-10-20/pass-2/evidence/assets.js`. Its checks use only bundled local asset reads. The source receipt identifies ZIP `d9b568b7392846110806912e87d7d53f8b2ce434506afeaa8f6d2c86dcdf5f85`; that ZIP/native binary was not reinstalled or rehashed on the device in this retry.

## Current contracts and quality direction (C)

Fetched exact server source `6837a695be874524d345d96aeac3835deb352760` and Android source `eca963376f0b6a15eb88651bd3a8e56c0e3c9a6e`. Consumed their source/contract maps for this task; **this is not a server-review verdict**.

- Server C6-REG confirms nine layouts, three per recipe; Reader remains creation-time locked, with unbound/V1/V2 appearance preserved. The prior Reader direction remains compatible.
- C6-ID/C6-OP confirms identity separation and existing operation limits. A Reader work-create lost-response retry is not safe to blindly replay. No native comment edit receipt parity with Main is assumed. The design's truthful partial/held/recovered outcomes remain required.
- Android #569 was blocked by absent ADB device; #571 reports a retry started, not a physical pass. Therefore no current Android observation can yet be reconciled into P2. No board polling was used to manufacture a completion gate.
- **Owner V15 now governs slice/client review:** every Verse surface must match or exceed Main's craft and interaction quality now. A clipped, cramped, jumping, flashing, webpage-like screen, desktop form, engineering copy or visibly lower-quality transition is `changes-required`, even when its basic operation works. Stage 2 is not a deferral for these failures. This applies to home, work, discussion, Command Panel, creator, sheets and errors while preserving V13's distinct identities and V14's frozen Main UI.

The existing [Reader boards](boards/reader-direction.html) are still I/C direction only. No new visual O acceptance is claimed. The Broadsheet compact-title recommendation is carried. Existing 35/35 layout proof and 138/138 import hashes are unchanged; no need to rerun them for this documentation retry.

## Exact remaining prerequisite

Owner: **enable UI Automation in the iPhone's Developer settings and complete its passcode/authorization prompt**, then leave Rora on Main Feed at a safe stopping point. If authorization is prompted only while WDA starts, start the existing helper on the iMac with `~/.local/share/rora-ios-device/bin/iphone start`, approve the on-phone prompt promptly, then stop it with `~/.local/share/rora-ios-device/bin/iphone stop`. Do not change networking or account/data settings.

Then run:

```sh
relay admin request VERSE-B6 1 iphone-observation imac "UI Automation enabled and its authorization completed; iPhone on Rora Feed; resume Unit A phone capture"
```

This is an external device prerequisite, not a request to grant routine task permission. The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) says “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” No successful screenshot of a prompt was obtained; the explicit XCTest automation-mode failure is the evidence for stopping rather than substituting JavaScript clicks. Relay `check_go` allowed the attempt; there was no automatic approval rejection.

All required current iPhone observations remain pending: arrival, root exit, deep Back, collection return, command navigation, editor/discussion focus, outer-WebView pan, keyboard dismissal, modal isolation, safe areas and large text. Native capture must precede any new native fix. P2 remains open, I is carried, C is strengthened, D does not apply, O is pending.

No product bug fixed, no installation, no independent source-review pass, no owner acceptance claimed. Next session starts at the [iMac index](../index.md#imac), resumes fresh device readiness and the already-prepared capture sequence, then publishes `ios-source` when the evidence is solid.
