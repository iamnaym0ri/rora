# Play listing assets, release 2.2.19z (android, 24 Nov 2026; request #2733)

## Index

| File | Size | What it shows |
|---|---|---|
| `play-icon-512.png` | 512×512, 32-bit PNG (RGBA, fully opaque), 9,605 B, sha256 `a19502f9…43060a` | The app icon: Rora's star (the start screen's vector, the Verse Hub orientation) centred on #000 at 48.7% of the square, the launcher's own proportion. Full square; Play applies its own corner mask. |
| `play-feature-1024x500.png` | 1024×500, 24-bit PNG (RGB, no alpha), 13,513 B, sha256 `040db421…f343b7` | The feature graphic: pure #000, the same star (168 px, centred), and "Create a world for your world!" in white Sora 500, 42 px (the app's UI face, OFL). Group box-centred (120.8 px above and below); the slogan spans 620 px (60%). No device frame, no claims. |
| `make-play-assets.mjs` | script | Makes both PNGs, deterministic (two runs gave identical bytes). |
| `play-shot.mjs` | script | The capture for the phone screenshots (below). |
| Phone screenshots | **not made** | Waiting: account 30 is not signed in on the A16 (below). |

## Sources
- The icon is drawn by the same code as `rora-frontend/scripts/mobile/brandAssets.mjs` (`vectorStar`, `starSide`, `iconOnField`, `ICON_STAR_SHARE` 0.487) from `scripts/mobile/startScreen.mjs` `STAR`, at 512 px, flattened on #000. The proof that it's the same pipeline: the same function reproduces, byte for byte, the committed `android/.../mipmap-xxxhdpi/ic_launcher.png` (192 px) and iOS `AppIcon-512@2x.png` (1024 px). Both are printed as `launcherMatch: true`. These source files are identical on `release/2.2.19z` and `origin/main`.
- To remake them, run `node docs/store/play-assets-2219z/make-play-assets.mjs --repo <checkout of main> --sharp <backend-logic/node_modules/sharp> --out <dir>`. It needs the checkout's `rora-frontend/node_modules` (Playwright Chromium).

## Phone screenshots: waiting for account 30
- **The check was read-only (24 Nov, 03:18Z):** the app's `GET /rora/main/auth/accounts` on the A16, as the app makes it.
  - The device holds 2 accounts: 28 (active) and one other.
  - The other is **not** 30. Its display name is not "Alex", and it has 66 unread notifications, where 30 has 0 after the server's #2731 cleanup.
  - So: no switch, no sign-in, no screenshots.
- **When 30 is on the A16:**
  - Run `node play-shot.mjs begin`. The display becomes 1080×2155.
  - Navigate as 30, view only: the Joined feed, Alex's profile, an Aesthetic post open, a Verse, Messages (the group list), and Settings or Create Verse (no Assemble).
  - Run `node play-shot.mjs shot <name>.png` for each shot. It crops off the status bar (100 px) and the navigation bar (135 px): 1080×1920, RGB, no alpha.
  - Run `node play-shot.mjs end` to reset the display size.
- **Demo mode doesn't work on the A16.** Samsung One UI ignores AOSP demo mode. In a dry run (with `sysui_demo_allowed=1` and `sysui_tuner_demo_on=1`), the broadcasts returned `result=0`, but the clock stayed real and the notification icons stayed. So the shots show the app alone, with no status bar.
  - The dry run (as 28, local, deleted, never committed) gave a clean 1080×1920 RGB frame.
  - Both settings and the display size were reset afterwards.
