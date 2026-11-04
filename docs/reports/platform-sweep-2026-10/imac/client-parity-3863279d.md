# R2.2.5 iPhone parity — automation prerequisite

PLATFORM-SWEEP r3 / imac-parity-client / imac-mw1wlvmq-afgf3 attempt 1.
Client source: `3863279de129cc8d2064596fd94fad43c4373f7f` (Android #1996).
Native source: `d2c298e715dafa0a30bcee6260f50e8eefd36601` (iOS #1869).
Documentation base: `82d3d471529545d3509173804fe55806246104f0`.

## Outcome

**BLOCKED on the owner phone prerequisite. No client-parity verdict.** One start
of the existing WebDriverAgent runner failed. Xcode reported:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

The automation service did not become available. No screen, foreground app,
visible prompt, account 28, drafts, pending actions or installed asset identity
could be freshly verified. A lock or passcode prompt was not observed and is not
assumed. The task requires fresh preservation before build/install and a stop
at an uncleared prompt. That prerequisite cannot be satisfied in this state.

No Rora build, install, app activation, tap, flow test or social action was
attempted. `check_go` was not called because no Rora build/install was reached.
Starting the prebuilt automation runner used `xcodebuild test-without-building`;
it was not a Rora build. Automation cleanup is recorded in readiness.json.
The diagnostic bundle created by Xcode remains private and is not published.

Owner action: unlock the iPhone, check Settings → Developer → Enable UI
Automation, handle any device prompt, open Rora at Main Feed, and keep it awake.
Then admin retry imac `imac-mw1wlvmq-afgf3`. Do not send a passcode in a message.
On retry, first inspect the actual state and board delivery. No build or install
from this attempt needs repeating because neither was attempted.

## Completed source preflight (C)

Fetched the exact client source from origin/android/platform-sweep and verified
all 13 supplied artifact hashes. Its backend-logic, shared, rora-admin-portal and
embed-worker trees are identical to reviewed server 8044e7af. Our #1995 final
server hash pass is delivered and carries; no repeat binding fold is needed.

The native source already contains NSPhotoLibraryAddUsageDescription:
“Save a photo only when you choose to export it.” No native correction is needed
for that prerequisite. This confirms source configuration only; no Save/OS
permission behavior was exercised. The native tree remains
258a28115a53d5d4943b8b97312be97325cf438f.

The cumulative delta from the last installed/parity client d90d4f01 inventories
266 source/test paths. The source/fixture behavior review remains incomplete;
this inventory and artifact check are not a behavioral pass. Android's reported
37 activation/201 package tests and all-green hosted CI are supplied evidence,
not independent executions in this attempt.

Evidence: `evidence/client-parity-3863279d/input-hashes.json`,
`source-preflight.json` and `readiness.json`.

## Pending single parity

After the owner prerequisite, review the delta, then perform the one guarded
ordinary composition build and one in-place install with fresh preservation.
Use client 3863279d plus native d2c298e7. Production remains R2.2.4 per the
coordinator; 2.2.5-dependent features must degrade gracefully. No production
change is authorized by this task.

All requested physical checks remain unverified: W-02 half-sheet keyboard
position, W-11 GIF search, W-20 jump/own-send scrolling, W-21 grey-to-normal send
with no scanning UI, W-22 viewer/Save, W-23 Showcase Full, W-25/W-27 Aesthetic
edge Back, W-12 plain Back, W-08 island, W-09 badges, W-06 cold/warm bare/app
links, and C-731 cold direct-link deletion close. Include touched-screen safe
areas, VoiceOver labels and text size. www awaits hosting. Use generated test
images and reverse authorized test content. Later W18 call UI stays separate.

No finding was added: this is an unavailable physical verification prerequisite,
not evidence of a product defect. PS-3.11 remains in_progress; no source or live
finding is closed. Historical R2.2.4 preservation/cleanup evidence carries only
as history. No current account/data identity claim is made.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0; no cleanup owed.
Skills used: rora-iphone, /Users/josh/.codex/skills/rora-iphone/SKILL.md and its
README. Its native-input versus DOM-inspection distinction is preserved; no
touch or DOM flow proof was obtained. No build/install, production, environment,
SQL, deploy, email or store action. Five inherited untracked paths preserved.
