# iPhone release 2.2.9: blocked before build

**Retry 2 update:** the device is unlocked, but XCTest requires its separate
on-device passcode confirmation for **Enable UI Automation**. A native read-only
screenshot confirms the prompt. No input, Rora build or install occurred.
Complete that prompt on the phone, leave Rora idle at Main Feed, then run
`relay admin retry imac imac-mw8y0mb7-audi2`. Do not send the passcode in chat.

Remote refs and this execution’s board messages were checked before retry; #2340
records zero builds/installs and the source workspace still has no build/install
artifact. Installed metadata remains com.rorasocial.app 1.0.0(1), development
built; its asset identity and account journal could not be freshly read. Starting
the existing WDA runner failed with “Timed out while enabling automation mode.”
The native screenshot was obtained through a temporary read-only DVT userspace
tunnel. WDA/USB forwards are stopped. No UI Automation toggle or prompt tap was
attempted after the prompt was observed. The owner-only prerequisite prevents
the required preservation checks, so both build/install allowances remain unused.

Evidence: `evidence/release229-4b679c6d/retry2-blocked-receipt.json`. Raw screenshot
is private under `.b6-builds/platform-sweep-release229-4b679c6d/private/retry2/`.

## Attempt 1 history (superseded lock-screen reason)

The iPhone is locked. **No Rora build or install was attempted.** Account 28,
its journal and the current foreground screen could not be freshly inspected.
The authorized launch and Aesthetic-feed checks remain unperformed.

PLATFORM-SWEEP r4, task `ios-release`, execution `imac-mw8y0mb7-audi2`,
causation `2bbd995c-24be-4f73-847a-dcb3bda5af19`. Exact release
`4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`, `server/platform-sweep-229-r`.
Inputs: release #2334, owner backend-live #2335, deploy-verified #2337 and
standing phones-available #2122. The coordinator permits one guarded ordinary
build/install, launch at Main Feed and Aesthetic feed loading only. The owner
tests social actions and the report sheet.

Source preparation completed (C): fetched the remote; exact R has only five
server documentation paths over reviewed `bd44b3e7` (#2332). R's frontend tree
`dcfc48bc2b689d986f40aa7154277842472622e8` equals android `2537407b`; native tree
`73143ac596a1883073987b950e98b67c2a9cd398` equals `ba8ca5ca`. This is new install
work; the prior direct 497 artifact is historical and is not this release.

Device prerequisite evidence (I/device state, no app-behavior proof): starting
the existing prebuilt WebDriverAgent runner produced Xcode
`com.apple.dt.deviceprep Code=-3`, **"Unlock iPhone to Continue"**, at
2026-11-09T07:33:21Z. Xcode explicitly states it cannot launch the runner because
the phone is locked. A read-only `devicectl device info lockState` reports
`passcodeRequired=true`, `unlockedSinceBoot=true`.

Stopped the task's waiting starter, WDA runner and both USB forwarding processes;
the final automation status has no runner or forwards. No UI Automation toggle
was attempted because the device is locked. No tap, app activation, prompt,
permission, Apple ID or consent interaction occurred. No source export, dependency
install, Rora build or install was attempted; build/install guards are not yet
called. The fresh preservation prerequisite must pass before either action.

The previous account-28 journal baseline (direct 497 #2301: 13 drafts and five
actions) is retained as history only. It is **not a fresh preservation read**.
No data clearing, logout, account switch, network/settings change or social
action occurred. No live deployment, variable, migration or user email action.
PS-3.11 remains in_progress; no product finding or owner acceptance is claimed.
Five inherited untracked paths remain preserved. MAIN UI TOUCHED: none.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Its explicit rule is: "If the phone is locked or shows an OS passcode/trust
prompt, stop and request that one owner prerequisite." This matches the
coordinator's lock-screen stop condition; there is no new approval requirement.

Owner action: unlock the iPhone, leave Rora idle at Main Feed and available,
then run `relay admin retry imac imac-mw8y0mb7-audi2`. Never send the passcode
in chat. On retry, re-read the screen, account and all saved/pending work,
then use `check_go` with the freshly verified state before the one build and
one install. Stop again if the screen shows a prompt, call or another app.

Report: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/ios-release-4b679c6d.md
Evidence: /Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release229-4b679c6d/blocked-receipt.json
