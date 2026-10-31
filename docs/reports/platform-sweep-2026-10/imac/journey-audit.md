# iPhone core-flow continuation — retry audit

PLATFORM-SWEEP r1, Phase1; execution `imac-mvsvinp9-rbenw`, task
`imac-audit-continue`. Input ios-audit#1093 at
`e0e0fc47f18579757a72ff34a499e7cacd3639ec`, fetched from origin; all seven
validated artifact hashes match. Start HEAD
`df2f0ac0a443c44c56d07567ae8049e53e14fe91` preserves intervening L1 review#1097.
Sweep base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.

## Current retry result (a2)

Owner retry cleared the XCTest prerequisite. Start HEAD and remote were both
`f63ed7b391ef97da4efe4b0629227e2cd67fddb3`; the prior attempt#1101 had no
uncertain Rora mutation to replay. Input e0e0fc47 remains fetched and prior
review#1103 is preserved. check_go(ios-build) allowed the existing WDA runner
with state_verified; no Rora build or install occurred.

**Progress, not final ios-findings.** Profile edit/cancel, owner-account search,
Block entry, owned215 preview/member entry, Command Panel composer entry, iOS
media menu cancellation and Back/exit were exercised. **PS-UX-IOS-716 P1 is a
duplicate of canonical shared-client PS-UX-ANDROID-413:** the Block/Restrict
confirmation is inaccessible on iPhone too. No product fix or final block was
submitted. PS-1.13 remains in_progress.

| Proof | Result and limit |
|---|---|
| I: fresh preservation | Account28, installed152/152 web assets equalccee4b3f / ZIP527312c1. Three failed rows and one pre-existing empty thread2 draft;0 mutations. |
| I + C: own profile editor | Native Edit profile opens a full-height414×896 dialog; Save disabled,0 selected files. Native Cancel returns to profile. No profile persistence claim. |
| I + C: discovery | Native query and result open owner30; search200 observed, result key mobile-user-30. No other profile selected. Temporary query removed afterwards. |
| I + C: Block entry | Native More profile actions → Block. Dialog top924.09375 exceeds896 viewport; position static; final Block at1578.484375, Cancel at1626.140625. Background inert; no submit. |
| C: broken-overlay cleanup | Inspector-dispatched Escape invokes the existing close handler; dialogs0/inert0. Subsequent native navigation succeeds. This is explicit cleanup, **not a native cancellation pass**. |
| I: hub read boundary | A visible “Can’t reach Rora” timeout appeared on joined hub. One explicit Try again closed the modal; inline Retry remained. No HTTP/root-cause inference. Owned search and preview then loaded. |
| I + observed app requests: owned215 | Native Preview → Enter reached /verse/anshow/feed; two normal member-entry POST200 plus runtime/works GET200 observed. No membership/join action or existing-work interaction. |
| I + C: composer/media | Content and identity → Add a new work opened blank fields; Publish disabled. Native image entry showed iOS Photo Library / Take Photo / Choose File menu; dismissed outside without choosing. File count0, title0. Back returned to CP content section, then Exit Verse returned Main. **Upload, publish, edit and delete remain unverified.** |
| I + C: restoration | Only new mr.jj search removed with native row swipe/Delete; other8 history entries exact by hash. Final Feed/BODY/0 dialogs, all7 preservation fields exact, durable hash matches. WDA/owned forwards stopped. |

12 inspected source files match exactccee4b3f blobs. Source trace: global
UserModerationProvider renders its modal after children (main.jsx:83 and
main/moderation/UserModerationProvider.jsx:79); MobileOverlayPrimitives.jsx:17
looks for a phone shell through anchor ancestry, falling back inline outside it;
main.css:1529 positions sheets only below .main-shell-root.is-phone. This explains
the observed static/offscreen sheet. Shared-client fixes belong to Android and
await the owner's triage; no Main UI or product source changed here.

The29 recorded native taps each have a fresh screenshot and target check. The
single cleanup swipe also uses a fresh row geometry read. Helpers which found a
missing/hidden target stopped without guessing coordinates; those failures are
not product findings. Inspector network attachment is bounded to each helper;
its successful joined-list read does not identify the request behind the later
timeout. This is a core-flow sample, not a full user-journey or accessibility pass.

Evidence: [evidence/journeys-retry/](evidence/journeys-retry/), especially
verification.json, block-walk.json, block-cleanup.json, profile-editor.json,
composer-open.json, media-menu-cancel.json and search-cleanup.json. Raw phone
screens remain private with SHA256 receipts. Local offline checks pass:
source hashes12/12, assets152/152, preservation equality, cleanup/geometry,
JSON parse and Python AST. No product test rerun warranted.

Combined board#1104/#1105: server assembling reviewed656d99b1; Android's audit
sourcea22043d57c2c2cc6d3d81ca7487b275f05c7116a is independent-assessment complete
but still awaits report cleanup. Neither update supplies portal closure. Keep
own337 and both report receipts; no repeat report/send. Xcode715 remains open;
no unchanged validation retry. VoiceOver remains owner-deferred, no OS setting
change. L1 review pass and ordinary fix-plan gates carry unchanged.

Skills used: rora-iphone and its README. MAIN UI TOUCHED:none. This retry moves
PS-1.13 evidence only; PS716 duplicate evidence is available for Android's413.
No native/shared/backend edit, deploy, environment change, new social content,
phone network/account action or preserved-record mutation.

## Prior a1 result (historical; automation stop resolved by a2)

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
