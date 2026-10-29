# R2 iPhone release — signed build checkpoint

Task `ios-release`, execution `imac-mvr2a5hh-n8xl3`, causation #1015 `0d727dfb-75d4-426d-b1c4-00fb5c168527`. Release source **f02d252d59dccdc2b92b4cc285495b340b8ee91f** on `server/verse-b6-s2-r`. Reports and context remain on `ios/verse-b6-s2`.

**Installation is blocked by the disconnected iPhone. No installation, native input, WDA start, or smoke observation occurred.** The signed ordinary R2 artifact is prepared for an in-place install after a fresh preservation check. This is not an `ios-installed` receipt or owner acceptance.

## Source and carried evidence

C: The start-of-turn context, pushed checkpoint408f830f, prior physical review and board1012–1015 were checked before build/device work. The R2 source was fetched from origin and checked out into a separate full worktree at `.b6-builds/release-f02d252d`. Its non-document diff from reviewed candidate **c0d3fcfe87218dab71cf06289ac8adc9772bcf5c** is empty. The exact proposal artifact SHA256 is **d49f30f8727c493d33302307892ab2162ef31f912b78129ae40f878c94d87129**.

| Tree | R2 and reviewed candidate |
|---|---|
| Frontend | `447840934228d160e0418928097ea390f44c2406` |
| iOS native | `3c19c1672ae73f92c270ef583e5d9100c39490c8` |
| Shared | `b3dabd6177d29a3a7d3754dbabb3b77f226f9108` |
| Backend | `71a528701efb1c96c8c55d4724a71739c4d76aeb` |

The following evidence carries unchanged; none was rerun as a new review:

- P2/I: #1010's corrected candidate physical statement, Studio/Reader Back, normal-range OS Resource and About checks, and earlier #950/#962/#996 phone evidence. [Physical review](client-review-c0d3fcfe-physical.md).
- C/I: #1008's source, thirteen focused checks, canonical statement projection, `verseNav` consumer trace and six-file Back equality; #1004 Resource/About source findings and corrections.
- C/D/I: #983 final server review and attributed disposable proofs. No production database access occurred in this turn.
- C: native completion #1001 and independent server review #1000 on95ae9d77. No native product change is required or made.
- O: owner release terms #771 and directive155 authorize the in-place install; server #1015 verifies the R2 deployment. This is authorization to install, not evidence that this phone is connected or presently idle.

## Build

The exact artifact hashes, signing, per-file app manifest, asset equality, build logs and local generated-path diff are in `release-f02d252d-evidence/`. The ordinary build uses the existing release-channel app identity `com.rorasocial.app`, existing development signing and normal Debug configuration, API `https://api.rorasocial.com`, site origin `https://rorasocial.com`, with bundled assets. No fixture build is used. `activationAllowed=false` remains.

`check_go("ios-build")` returned go=true. Build: `npm run build:mobile` → `npx cap sync ios` → `xcodebuild build`, in the full exact checkout. Its required isolation/operations/freeze checks are build guards, not repeated historical reviews. No release source file was edited. Capacitor's local dependency-cache path substitutions are recorded separately.

I: All build stages passed: isolation **17 files clean**, operations **18/18**, freeze **9813/9813**, Vite, private-data-plane assertion **67 text assets / 0 forbidden findings**, Capacitor sync and Xcode. Codesign deep/strict verification passed, existing team9W8CN9V8NR. All **152/152 asset hashes equal the reviewed ordinary candidate**, and fixture hooks/paths are absent. The six generated package paths resolve the same cached dependencies; no product change or signing change is committed.

| Artifact | SHA256 |
|---|---|
| Ordinary ZIP (9,814,268 bytes) | `f2cda97540b4f12f4067926459b62b858d7cb73f304c6fc9b074136b6da1242e` |
| App executable | `7b03279ab3fb2931d7424c8f20273d7bac69f6438661dace5baea3f0e213cb68` |
| Complete app file-hash manifest | `49db720ea21ca76d73416a8acbd93e05910c5923df335deef3e2098eec0af442` |

One initial artifact assertion failed because it expected the native host in `capacitor.config.json`. Both current and reviewed builds correctly keep `localhost` in that common config; `SceneDelegate.instanceDescriptor` uses `Info.plist` **RoraWebViewHost=app.rorasocial.com**. The check was corrected to verify both values, then passed. The original failure is retained in `harness-failure.json`; no rebuild or product correction was needed.

## Fresh device boundary

I: USB Inspector failed with **NoDeviceConnectedError** before it could read the current account, journal, drafts or pending work. CoreDevice still knows the paired iPhone11/iOS27, but reports **tunnelState=unavailable**, **ddiServicesAvailable=false**, last connection **2026-10-27T19:02:00Z**. `device-unavailable.json` records this check. A second connection check after the build at19:16:50Z still reports unavailable with the same last-connection timestamp. WDA and both forwards were already off, and the device holder was null.

The last completed installed receipt is the ordinary candidate ZIP **85f027bc614177c97ebb390ae59adea768a6733cf2e22869f5ca85395f2c989f**, account28, zero drafts, three failed actions, zero mutations, journal **2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8**. This is **historical evidence only**. Fresh preservation could not be established; no current account or storage state is inferred from it. No expired draft is restored or journal rewritten.

No install gate was requested because the fresh preservation prerequisite could not be met. No uninstall, data clearing, logout, account switch, network change or real-account write occurred. No XCTest prompt appeared because WDA was not started; directive155's post-install automation retry procedure remains for the actual install turn.

## Proposal §8 smoke disposition

All ten items remain **pending installation and physical observation**, not passes:

| Item | Read-only observation still required |
|---|---|
| 1 | Main opens; unchanged signed-in account; Feed and Verses load |
| 2 | Reader, Showcase and Hub open; Back/Exit returns to Main origin |
| 3 | Each lit Command Panel; Overview/Insights with recipe-applicable cards |
| 4 | Health monitoring state, including whether it actually reads current |
| 5 | Resource list and owner's own-upload state |
| 6 | Owner Members, Roles and Reports load |
| 7 | Hub Content and identity opens without keyboard |
| 8 | Showcase Wall identity / Works, series and featured; statement current; Save disabled; close without saving |
| 9 | Setup count truthful, or absent when server supplies none |
| 10 | Exit Verse last and returns correctly |

Any failing item becomes a release finding for its implementation owner. Never repair it by saving or acting on the real account.

## Required owner step and resume

**Owner: connect the iPhone to Mortons-iMac by USB, unlock it and leave Rora idle at a safe stopping point, then run:**

`relay admin retry imac imac-mvr2a5hh-n8xl3`

The task and owner terms require fresh account/session/draft/failed-action/pending-journal preservation before every install. This connection prerequisite prevents that check; no additional product approval is needed. On retry, read this checkpoint first, verify and reuse the ready exact R2 artifact, take fresh preservation under `imac-managed`, call the required gates with reconciled state, and install once in place. Then start WDA immediately and perform only §8. If automation needs authorization, follow directive155's bounded starts; never ask for or enter a passcode. If installation succeeds but automation remains unavailable, publish the installed receipt with smoke marked pending, as directed.

## States, limits and skills

B6-2.13 / CP-10: build prepared; install pending owner device reconnection. B6-2.04/CP-09 prior reviews carry; no new setting or register row moves to installed. M01–M40 are unchanged. All eighteen P-half rows and the release proposal's named deferrals remain exactly as recorded. This turn adds no product finding, no batch closure and no owner acceptance.

MAIN UI TOUCHED: **none**. VERSE DIRECTION: **none this turn**; earlier D-check evidence carries by exact source equality.

Skills-used: **rora-iphone** exclusive holder and native-input/Inspector distinction; unavailable device prevents a fabricated preservation claim. **Impeccable08d5b470**, verified123-file kit evidence carried, read as text only: `operate`, `adapt.native`/`ios`, `layout`, `typeset`, `harden`, `audit.native`. Decision: preserve the accepted composition and separate artifact/source verification from physical behaviour. Artifact: source identity, build receipt and the ten pending smoke rows. No launcher, hook, dependency or native UI edit.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the documentation commit in the handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/release-f02d252d.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/release-f02d252d-evidence/
