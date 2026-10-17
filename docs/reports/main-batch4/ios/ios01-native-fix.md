# MAIN-B4 — B4-R-IOS-01 native fix, device-tested

**Fix commit `1ba12d7d9e8d95ecc0b39f514f198db64f017f37` on `ios/main-batch4` (native iOS file only). Tested on the iPhone as R2 `4bc50183` plus this change only: the Reader and Create focus pans are gone, the regressions pass, and the phone is back on the official R2 build with its data preserved.** Done in the iMac setup session under the owner's scoped grant of 2026-10-17 (native fix, Xcode build, in-place install for testing). Nothing was published on the relay; the owner's retry of `imac-mvc3jwcc-jm8bb` publishes this commit.

## The change

`TrialBridgeViewController` (`rora-frontend/ios/App/App/SceneDelegate.swift`) already disables the outer WKWebView scroll view on `/main/*`. On R2 a real tap into a Main field still moved the page: WebKit's keyboard/focus handling added the keyboard as a bottom inset and then panned that disabled scroll view to reveal the field (#285: `contentOffset` 0→388, `adjustedContentInset.bottom` 388).

While Main is shown, the controller now observes the outer scroll view's `contentOffset` and puts any programmatic move back to its rest origin synchronously, in the same run-loop turn, before it is drawn. On Main that view has exactly one valid position: Main owns its DOM scrollports and the user cannot scroll the outer view. Leaving Main releases the observation; the existing restoration of `isScrollEnabled` is unchanged. Focus, caret, selection, IME, inner scroll views, delegates and the keyboard inset are not touched. There is no JavaScript loop and no scroll reset in the page.

**Why not detach WebKit's keyboard notifications** (the Ionic/Capacitor-plugin approach the grant suggested as an example): on iOS the shared client reads the keyboard from `visualViewport` (`useKeyboardInset.js`: layout height 896 minus visual height 508), and that 508 exists only because of WebKit's keyboard inset. Without WebKit's handling the page would see no keyboard and the composer would sit behind it. Making that work needs either a native resize of the web view (compresses the screen, which `nativeKeyboard.js` records as ruled out by the owner in 8B) or a shared-client change. So the fix keeps the inset (the keyboard stays visible to the page) and removes only the scroll-into-view pan. The tap path now ends in the same state R2's Edit path already reached (document 0, sheet bottom at the keyboard).

## Build and install boundary

- Separate clone `~/Projects/rora-ios01-fix`. The fix was committed on `ios/main-batch4` and cherry-picked onto a clean detached `4bc50183`; the test tree differed from R2 in that one file.
- R2's exact recipe and environment, recovered from the R2 build command: dedicated Node v22.23.3, `npm ci`, `npm run build:mobile`, `cap sync ios`, `xcodebuild` Debug with the release identity. [Build identities](ios01-native-fix/artifact.json).
- The fix build's **98/98 web files are byte-equal to the signed R2 archive** (entry `index-B6SM81l3.js`). Info.plist, entitlements and Capacitor config are identical, and the signature is valid. Only native binaries differ: `App.debug.dylib` carries 6 `holdMainScrollOrigin` symbols, against 0 in R2.
- Inspected before installing: account28 `/main/me` 200, session-cookie hash equal to the R2 install, 24 drafts (one with one character), 0 actions/mutations, durable journal equal, phone idle on Main Feed and not in use. The relay runner was idle.
- Installed in place 08:13Z (no uninstall or data clear) and relaunched. Preservation right after install: all 24 draft values, the journal, four push bindings and the session hash equal.

## Results on the device (R2 + fix)

Real WebDriverAgent touch and the software keyboard; values from read-only Web Inspector inspection. [All measurements](ios01-native-fix/measurements.json), [151 action receipts](ios01-native-fix/actions.jsonl).

| Check | R2 `4bc50183` | R2 + fix |
| --- | --- | --- |
| Reader 303/3452 empty composer tap, **half** | document 388, header −388 | **document 0, visual offset 0, header y 0**; visual height 508; sheet 48–508; caret in field (selection 0) |
| Same, **full** | document 388 | **document 0, header y 0**; sheet 48–508 expanded; caret in field |
| Create address tap from keyboard closed | page pans 214 | **document 0**, Create header 48–112 unchanged, field 444–493 above keyboard |
| Create description (multiline) tap | page pans ~285 | **document 0**; inner reveal intact: body 1346→1509, field bottom 500.27 above keyboard 508 |
| Same-session control: restored R2, half tap | — | document 388, header −388 (the defect returns without the fix) |

Frame recordings (about 10 fps) of the half-mode, full-mode and multiline taps show the background feed or Create header standing still while the keyboard and sheet rise; no frame shows a pan. Published captures: [half focus](ios01-native-fix/captures/reader-half-focus-screen.png), [full focus](ios01-native-fix/captures/reader-full-focus-screen.png), [Create address](ios01-native-fix/captures/create-address-screen.png), [Create multiline](ios01-native-fix/captures/create-multiline-screen.png), [R2 control](ios01-native-fix/captures/control-r2-half-focus-screen.png).

**Regressions, all pass:**
- **Direct Edit, full and half:** document 0. The sheet's bottom at 508 meets the keyboard, so there is no gap. "Hello" loads with the caret at its end (5,5). Cancel edit restored an empty composer; nothing was submitted. [full](ios01-native-fix/captures/reader-full-edit-screen.png), [half](ios01-native-fix/captures/reader-half-edit-screen.png).
- **Reply lower-left swipe** 35,477→35,555: before and after, document 0, sheet 48–508, focus kept. [capture](ios01-native-fix/captures/reader-reply-screen.png).
- **Inner scrolling with the keyboard open:** sheet list 0→123→0, document 0.
- **Isolation:** 33 inert background nodes while the sheet is open. A scrim tap over the Search button closes the sheet without opening Search.
- **Clean close:** by Close and by scrim, leaving no sheet, 0 inert nodes, 0 dialogs and document 0. Done always returns to document 0.
- **Create typing:** five temporary characters move the caret 0→5, and five backspaces restore 0. Done and Back leave no dialog or inert node, and no Create or Assemble action was taken.

## 50,000,000-byte local picker (official R2)

Two synthetic JPEGs of exactly **50,000,000** and **50,000,001** bytes (valid 720×720 images padded after the end-of-image marker) were placed in the Tailscale app's Files folder over USB; the phone was not opened in another app. In the Main Group composer (an empty group: opening it posts no read), Choose Files picked them through the native document picker:

- **50,000,000 bytes: accepted.** The decoded 720×720 preview appeared with "Remove rora-limit-50000000-bytes.jpg", and the draft recorded size 50000000. [capture](ios01-native-fix/captures/accepted-50000000-screen.png).
- **50,000,001 bytes: refused** with "That file is over the 50 MB (50,000,000 bytes) limit.", no preview, and Send disabled. [capture](ios01-native-fix/captures/refused-50000001-screen.png).

Nothing was sent; the accepted preview was removed through its ✕, and both fixtures were deleted from the Tailscale folder, which is empty again as before. Selection is local only; staging happens at Send (`mainAttachmentActions.js`).

## Restore and preservation

Official R2 was rebuilt exactly from clean `4bc50183` with the same recipe (98/98 web byte-equal to the signed R2 archive, 0 fix symbols) and installed in place at 08:29Z. [Comparison with the pre-install baseline](ios01-native-fix/preservation-comparison.json):

- account28, `/main/me` 200;
- **all 24 pre-existing draft values equal**, and the 4 push bindings and the session-cookie hash equal;
- durable journal equals working journal, with 0 actions, 0 mutations and no unknown types;
- final state: Main Feed, no keyboard, overlay or inert node, document 0. [Capture](ios01-native-fix/captures/final-feed-screen.png).

**One addition:** the picker test left an empty draft row for Main Group, `draft:message:main:66` (text 0, `files: []`). It holds no content, and removing it would need an app-storage write, which the phone rules exclude. The whole-journal bytes changed for that reason and through UI bookkeeping; byte equality is not claimed.

## Findings for the other tracks (not changed here)

- **R2's web bundle depends on where it is built.** `vite.config.js` sends every module whose id contains `node_modules` to the `vendor` chunk. R2 was built inside `rora-main-b4/node_modules/.ios-release-4bc50183/`, so every app module matched: 98 files. The same commit built at a normal path gives 159 files with a different entry. Both are the same source, but an artifact cannot be reproduced without the same kind of path. Suggest matching `/node_modules/` as a path segment relative to the project root (shared client: android's call).
- **The harness release profile is not R2's environment.** `~/.cache/rora-ios-tooling/harness/release-profile.env` sets `VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com`. R2 was built with `https://app.rorasocial.com`, and that one constant changes the entry chunk. Use the recorded R2 command, not the profile, to rebuild R2.

## Limits

- Restoration when leaving Main is verified from source. The observation exists only in the Main branch and is released in the unchanged off-Main branch. The reachable off-Main page (`/profile`) has no document-level scroll in either build, so a device measurement there could not tell the two apart.
- The caret evidence is the selection plus screenshots and frames, at a 10 fps sampling rate. VoiceOver, external keyboard, landscape and Android were not tested.
- The native change is iOS-only; no shared-client change was needed.

**Owner next:** retry `imac-mvc3jwcc-jm8bb`. The task can verify and publish `1ba12d7d9e8d95ecc0b39f514f198db64f017f37`; its relay gates are unchanged by this session.

[Verification](ios01-native-fix/verification.json) · [artifact identities](ios01-native-fix/artifact.json) · [measurements](ios01-native-fix/measurements.json) · [preservation](ios01-native-fix/preservation-comparison.json) · [actions](ios01-native-fix/actions.jsonl). Private screenshots, frame recordings and install logs remain local under `ios01-native-fix/private/`.
