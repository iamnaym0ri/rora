# MAIN-B4 — R3 iPhone delivery

**Installed source: R3 `410590b876cda4a004462c2a02d66b242d098b1c` (`server/main-batch4-r`). Built exactly, upgraded in place, web assets verified on the device, preservation intact. IOS-01 passes on R3, and so do the regressions, the MOV first frame, the DM placeholder and the exact 50 MB picker boundary.** Done in a direct iMac session under the owner's scoped grant of 2026-10-17, because the iMac relay turn budget is used up (blocker #34). No owner acceptance or batch completion is claimed.

Gates on the board: combined-source #308, owner Backend live #309, server deploy-verified #310 (all bound to `410590b8`).

## Build

- Clean detached worktree of R3 under `<clone>/node_modules/` (the same kind of path R2 was built at, which the bundle chunking depends on). `dirty=0` before and after the build.
- R2's recipe and recorded environment: dedicated Node v22.23.3, `npm ci`, `npm run build:mobile`, `cap sync ios`, `xcodebuild` Debug with the existing development signing. [Build receipt](release-410590b8/build-receipt.json).
- **Archive `Rora-410590b8.app.zip` SHA256 `284457496b67aece721c403a4f2d2fa0946a569a5c532a6e5b25684555390110`** (16,547,627 bytes; `ditto -c -k --keepParent`, as R2).
- R3's runtime delta from R2 is `rora-frontend/ios/App/App/SceneDelegate.swift` only, identical to the device-tested fix `1ba12d7d`. The web bundle confirms it: **98/98 files byte-equal to the signed R2 archive** and to the tested fix build, entry `index-B6SM81l3.js`. Info.plist, entitlements, Capacitor config and the signing certificate equal R2's. `App.debug.dylib` carries the 6 `holdMainScrollOrigin` symbols (R2: 0). [Artifact identity](release-410590b8/artifact.json).

## Device readiness and install

- iPhone 11 paired over USB and unlocked. At first Rora was in the background and WebDriverAgent answered "Not authorized for performing UI testing actions", so it could not tell what was in front. I stopped and asked the owner. They confirmed they were not using the phone and opened Rora; WebDriverAgent was then restarted, and Rora was in front on the Feed.
- Baseline before install (read-only): account 28, `/main/me` 200, 25 draft rows, 0 actions and 0 mutations, durable = working, session cookie present, no dialogs and no inspector leftovers. It was **byte-identical to the state the IOS-01 session left at 08:37Z** (whole journal, session and push hashes).
- **Installed in place at 18:18:22Z** (`devicectl device install app`, no uninstall or data clear), then relaunched. The bundle container changed from `AECE95E9…` (exact R2 rebuild) to `85A64914-E123-4587-9424-39031C99C923`.
- **Installed web assets:** all 98 packaged files fetched from `capacitor://app.rorasocial.com` hash equal to the R3 build, and the loaded entry is `index-B6SM81l3.js`. The first inspector call answered late; its queued result was read back and its slot deleted. [Result](release-410590b8/installed-web-readback-result.json).
- Preservation right after install was equal on every measure, including whole-journal bytes.

## Observations on R3

Real WebDriverAgent touch and the software keyboard; values from read-only Web Inspector inspection. [Measurements](release-410590b8/measurements.json), [129 action receipts](release-410590b8/actions.jsonl), [verification](release-410590b8/verification.json).

| Ledger | R3 result |
| --- | --- |
| **B4-R-IOS-01 / B4-01.10/.11** | **PASS.** Reader 303/work 3452 empty composer, native tap 145,837. **Half: document 0**, visual offset 0, header y 0, sheet 48–508, caret in the field (selection 0,0). **Full: the same.** R2 was 388. [half](release-410590b8/captures/reader-half-focus-screen.png), [full](release-410590b8/captures/reader-full-focus-screen.png) |
| **B4-12.1/.3/.5** | **PASS.** Create Verse address tap from keyboard closed: **document 0** (R2 214), header 48–112, field 444–493 above the keyboard at 508. Multiline description: **document 0** (R2 ~285); the form's own scroll reveals it (1346→1509), field bottom 500.27. Back leaves no dialog or inert node. [address](release-410590b8/captures/create-address-screen.png), [multiline](release-410590b8/captures/create-multiline-screen.png) |
| **B4-01.6** | **PASS.** Edit in full and half mode: document 0, sheet bottom 508 meets the keyboard (no gap), "Hello" with the caret at its end (5,5). Cancel edit; nothing submitted. [full](release-410590b8/captures/reader-full-edit-screen.png), [half](release-410590b8/captures/reader-half-edit-screen.png) |
| **B4-01.7** | **PASS.** Reply lower-left swipe 35,477→35,555: document 0, sheet 48–508, focus kept. Sheet list with the keyboard open scrolls 0→123→0, document 0. [capture](release-410590b8/captures/reader-reply-screen.png) |
| **B4-03.6** | **PASS sampled:** the caret is in the field on every focus above. |
| Isolation and close | **PASS.** 33 inert background nodes while open; a scrim tap at the Search button's position closes the sheet without opening Search. Close by button and by scrim: no sheet, 0 inert nodes, 0 dialogs, document 0. [after scrim](release-410590b8/captures/reader-after-scrim-screen.png) |
| **IOS-02** | **PASS.** Photo Library pick of `IMG_5541.mov` (1,218,747 bytes): the opening frame is painted before Play; readyState 4, 1440×1920, currentTime 0.001, paused, no error. It was not played, and was removed with its ✕. The capture is kept private (it shows the owner's own video). |
| **IOS-03** | **PASS.** The Main Group composer shows **start yapping**. I chose this empty group because opening it posts no read receipt; R2's check used a thread with messages. [capture](release-410590b8/captures/dm-placeholder-screen.png) |
| **B4-08.5-iOS / B4-08.10** | **PASS.** A synthetic **50,000,000-byte** JPEG chosen through the native Files picker is accepted: 720×720 preview, draft size 50000000. [capture](release-410590b8/captures/accepted-50000000-screen.png). **50,000,001 bytes is refused** with "That file is over the 50 MB (50,000,000 bytes) limit.", no preview, and Send disabled. [capture](release-410590b8/captures/refused-50000001-screen.png). Nothing was sent. |

Both fixtures were placed in the Tailscale app's Files folder over USB and deleted afterwards; pulling either one now fails with "not found". The photo picker showed iOS's in-picker "Private Access to Photos" notice. It is information, not a permission prompt, and was left untouched. No iOS system prompt appeared.

## Cleanup and preservation

The phone is back on the Main Feed: no sheet, keyboard, dialog or inert node, document 0, and no inspector leftovers. [Final capture](release-410590b8/captures/final-feed-screen.png). The device lock is free and the relay runner was idle throughout. [Comparison](release-410590b8/preservation-comparison.json):

- account 28, `/main/me` 200;
- **25/25 draft rows equal** in key, order and value hash;
- session-cookie hash and the 4 push-binding hashes equal;
- 0 actions, 0 mutations, durable = working, no unknown row types.

The whole-journal bytes differ only in the `at` timestamps of two rows the UI touched, both still empty: the Reader 303/3452 reply draft (Reply opened and cancelled) and `draft:message:main:66` (attachments added and removed). That empty Main Group row dates from the IOS-01 session and is part of this baseline.

## Limits

- The installed native executable cannot be read back from the phone. Native identity rests on the signed in-place install of this exact `App.app`, plus the container change.
- Off-Main restoration of the scroll clamp is source-verified only (as in #304). VoiceOver, external keyboard, landscape and pinch zoom on Main were not tested. No temporary text was typed this time.
- Android is a separate track (#312: blocked on a disconnected device).

**Not performed:** send, post, like, report, share, save, delete, Play, uninstall, data clear, logout or account switch, backend or production change, deploy, or any build other than R3.
