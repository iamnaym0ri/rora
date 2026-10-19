# Round-2 start, retry 2 — UI automation is not authorized

Execution `imac-mvfm5pew-sq53w.a2`, 2026-10-19. **Blocked before any product test, build or install.** The native correction and source findings at `7a0aea823b2a0447f88fef7c97b022664e0d9fc4` remain unchanged. This retry did not repeat the merge or compiler tests.

Fresh state inspection:

- Managed tree clean on `ios/main-batch5`, local and remote both `7a0aea823`. Remote combined branch remains `cee77187`; Android is `f3634248`, inspected as a remote reference only. Board #399–403 confirms this execution's previous blocked checkpoint and no new installation. No other branch or worktree used.
- CoreDevice at 19:09:39Z reports `passcodeRequired=true`, `unlockedSinceBoot=true`. Installed Rora remains 1.0.0 (1), container `C7F56E01-1C50-4464-9401-B92C60A880CA`, matching accepted R.
- WDA now reports ready, with its existing runner. However, its native screenshot fails with **`XCTDaemonErrorDomain Code=41: Not authorized for performing UI testing actions.`** Read-only app-state returns 2 (background). No runner was started or restarted in this attempt.
- Web Inspector returns **no Rora page**. Fresh account, session, journal and asset inspection is unavailable. Account 28, 32 drafts and three failed actions remain carried evidence, not fresh proof.
- Independent DVT physical screen capture succeeds but is entirely black; it does **not** show an XCTest/passcode prompt. No inference about which authorization step the owner performed is made.
- No touch, keyboard, app launch, clipboard, build, install, production or social mutation. No daemon stopped or restarted. Exclusive device lock released. No claim that Rora was returned to Feed.

[Machine-readable evidence](retry-2/readiness.json) · [native screen capture](retry-2/native-screen.png).

## Exact owner prerequisite

Unlock the connected iPhone. Complete **UI Automation/XCTest authorization on the phone** if prompted (Settings → Developer → UI Automation if needed). Do not send the passcode to an agent. Leave the existing runner running and Rora idle on Feed. Before retrying the task, verify on the iMac:

```sh
/Users/josh/.local/share/rora-ios-device/bin/iphone screenshot /tmp/rora-b5-r2-ready.png
```

Only after that command succeeds, run:

```sh
relay admin retry imac imac-mvfm5pew-sq53w
```

If screenshot authorization still returns Code 41, report that exact result to the coordinator before another identical retry. An unlocked phone or `status` reporting ready alone is insufficient. This prerequisite does not consume the one-time `iphone-observation` wake and is not a request for another install grant.

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) requires: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” The passcode-required state plus explicit XCTest denial prevent the mandated physical work. No attempt was made to bypass either.

## Carried work and next attempt

The [initial checkpoint report](report.md) still contains the native e42c4e4c correction, 37 policy checks/iOS typecheck, live crawler-UA finding, AASA comparisons and profile source findings. On iOS the copy-before-open step is in shared `performExternalShare` (`src/platform/sharePolicy.js`): await `copyLink`, paint the copy toast, then call native `openApp` for Instagram/TikTok/Discord. The native delta changes only absent/failed app fallback. No physical copy/chat-picker evidence was obtained in either attempt; X retains its direct composer behavior. Android copy-before-open is for Android's own implementation/evidence, not certified here.

Retry must inspect the actual state again, obtain fresh account/session/all35 recovery-row evidence, then run the bundled phone checks. B5-2.03.4, 04.1, 06.2, 12.1, 12.2, 12.4 and P.1 remain physically unverified. Native review, ios-complete and final combined-R release remain later steps. No owner acceptance claim.

VERSE-LANE FILES TOUCHED: none; iMac reports/index only.

VERSE-LANE CONTACT: none; expected accepted-B5 container remains installed.
