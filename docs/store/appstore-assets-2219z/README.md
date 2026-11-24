# App Store assets from 2.2.19z (iMac, #2734): index

**Status, 24 Nov 2026: the screenshots WAIT for a sign-in to account 30.** The rest is prepared.

The iMac has no session or password for 30. Neither the server nor any safe existing method can give the Simulator
one without touching auth, so nothing was improvised. `sudo` on this iMac asks for a password, so the agent can't
read a root-only file either. One of the two steps under "What the owner does" unblocks the run.

The App Store text check is in [`forms-check-2219z.md`](forms-check-2219z.md) (same folder): exact corrections to
`store-forms-2219y.md`. The forms themselves are not edited.

## Screenshots

| File | Size | Shows |
|---|---|---|
| (none yet) | 1320 × 2868, PNG, no alpha | waits for 30's sign-in (see below) |

Planned, 3 to 6 shots of the demo account's own content. Account 30 only, view-only:
1. **Joined feed**, framed on 30's own posts ("Evening hills.", "Warm circles on a cool blue."). No other member's
   photo in the frame.
2. **Alex's profile.**
3. **An Aesthetic post open** (one of 30's own).
4. **A Verse** (Aesthetic, 30's joined Verse).
5. **Messages**: the group list. Never the 28–30 DM.
6. **Settings** or **Create Verse**: the description form only, never Assemble.

No writes: no star, send, follow, post or settings change. After the shots: sign out on the Simulator, so no session
for 30 stays there.

## Prepared

- **Simulator build** of the store commit's phone bundle: the iPhone 17 Pro Max Simulator (6.9-inch, iOS 26.3,
  `35BEFB74-…`), 2.2.19 (2219), `com.rorasocial.app`, iPhone only (`UIDeviceFamily` [1]).
  - Built from main `e4008d609` = `release/2.2.19z` (`9fb0619a4`) + freeze record + receipt. The two differ only in
    `phone-freeze.json` and the release report.
  - Entry `index-DhS6XUMK.js` + `index-CVrraYcG.css`. All 153 web files are byte-identical to the 2.2.19z build
    installed on the iPhone 11.
  - Installed on a Simulator that had no Rora before. Left on **Log in**, signed out.
- **Status bar:** `simctl status_bar override` set to 9:41, Wi-Fi 3 bars, cellular 4 bars, battery 100 % and not
  charging ("charged" shows a bolt), no carrier name. The capture tool re-applies it before every shot.
- **Tools** (iMac, `~/Projects/rora-2219z-store-assets/tools/`):
  - `simwi.py`: JavaScript in Rora's WebView through the **Simulator's** Web Inspector socket. It never touches a USB
    device. Verified read-only: `/login`, entry `index-DhS6XUMK.js`.
  - `sim-signin.py FILE`: signs 30 in on the Simulator from a credential file. The file must be a regular file, owned by
    `josh`, mode 0600. Its contents are never printed, logged or put on a command line.
  - `shoot.sh NAME`: a 1320 × 2868 PNG. It removes the alpha channel, which App Store Connect refuses; the raw
    Simulator capture has one.
  - WebDriverAgent can't be built for the Simulator on this Xcode (`lib_TestingInterop.dylib` missing from the
    Simulator platform). Navigation therefore runs through the Web Inspector (in-page clicks), with no native taps.

## What the owner does (one of the two)

- **A. Credential file (the agent signs in):**
  `mkdir -p ~/.config/rora-demo && chmod 700 ~/.config/rora-demo`, then write `~/.config/rora-demo/account30` with
  `umask 077`: line 1 = 30's email or username, line 2 = the password. Then ask the coordinator to re-send. The agent
  deletes the file after signing out, unless told to keep it.
- **B. By hand (no file):** in the Simulator window on the iMac, sign 30 in on Rora's Log in screen, then ask the
  coordinator to re-send. The agent takes the shots and signs out.

Sources: `rora-frontend/ios/App/App/Info.plist` and `PrivacyInfo.xcprivacy` at `e4008d609`. Build log and evidence:
`~/Projects/rora-2219z-store-assets/build/` on the iMac.
