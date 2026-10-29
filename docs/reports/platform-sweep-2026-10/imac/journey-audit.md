# iPhone core-flow continuation — owner prerequisite

PLATFORM-SWEEP r1, Phase1; execution `imac-mvsvinp9-rbenw`, task
`imac-audit-continue`. Input ios-audit#1093 at
`e0e0fc47f18579757a72ff34a499e7cacd3639ec`, fetched from origin; all seven
validated artifact hashes match. Start HEAD
`df2f0ac0a443c44c56d07567ae8049e53e14fe91` preserves intervening L1 review#1097.
Sweep base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.

## Result and evidence

**Blocked on the iPhone's XCTest UI Automation authorization prompt.** No
core-flow pass or fresh preservation read completed. No new product finding.
The existing 16 register entries keep their states; PS-1.13 remains in_progress.
This checkpoint is not ios-findings or a review verdict.

check_go(ios-build) allowed starting the existing WebDriverAgent runner using
`xcodebuild test-without-building`. No Rora build, install or signing change.
The runner reported “Timed out while enabling automation mode”. A read-only
native screenshot at2026-10-29T02:04:11Z showed “Enter iPhone Passcode for
‘XCTest’ — Enable UI Automation”. No native taps or typing occurred.
The screenshot is private; its SHA256 is in
[evidence/journeys/automation-prerequisite.json](evidence/journeys/automation-prerequisite.json).

`devicectl device info lockState` reported passcodeRequired=false and
unlockedSinceBoot=true. That device-lock result does **not** establish UI
Automation authorization; the visible prompt controls the stop. No passcode
value was requested, read or entered. WDA and the owned USB forwards are stopped
before handoff. The phone could not be returned to Feed through automation.

Owner action: complete the XCTest **Enable UI Automation** prompt on the iPhone
itself, leave Rora idle at Main Feed, then run
`admin retry imac imac-mvsvinp9-rbenw`.
This is explicitly required by the standing phone directive and the
[rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md):
“If the phone is locked or shows an OS passcode/trust prompt, stop and request
that one owner prerequisite.” No passcode should be sent in text.

## Carried state and next work

Prior preservation is historical only: account28, clientccee4b3f / ZIP527312c1,
152/152 web assets,3 existing failed rows,0 pending mutations, one empty thread2
draft after337. No new account/build/journal claim is made from this attempt.
No social action, setting change, network change, account change or app
storage operation occurred. No temporary text was entered.

Combined inbox#1095–1098 confirms both test reports still await portal closure:
7b819c68-2ede-4e19-b566-132a852236f9 targets30/336;
6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73 targets28/337.
Own337 remains for the server portal pass. Do not report336 or send337 again;
unsend own337 only after closure evidence. No new ledger obligation.

Android#1095 at77b3c221 reports F-WA7b shared-Verse Back failure (PS412) and a
below-viewport Block/Restrict sheet (PS413). These remain attributed Android
observations, not iPhone findings or authorization to touch other thread content.
The next iPhone turn still needs fresh preservation and the remaining broad
flows; no per-setting Command Panel or P-half expansion. VoiceOver is
owner-deferred. The existing Xcode715 app-record discovery issue and L1 review714
remain unchanged; neither was retried in this audit turn.

Skills used: rora-iphone and its README. MAIN UI TOUCHED:none. Product source,
legal release and three Vercel guards unchanged; five inherited untracked
entries preserved. No test rerun was warranted for a documentation-only stop.
Input hash/JSON and staged-diff checks recorded before publication.
