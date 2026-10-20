# Android R3 release receipt

Exactly **c61133d3176fd063ba97c455ebded0f5de874ad4** was built and installed **once in place** on the Samsung A16, following deploy-verified **#469**, standing availability **#443**, and both relay GO gates. The pulled installed APK equals the build artifact. No application source changed in this turn.

## Source and artifact

| Item | Result |
| --- | --- |
| Source | `c61133d3176fd063ba97c455ebded0f5de874ad4` |
| Package/version | `com.rorasocial.app`, `1.0.0`, versionCode `2` |
| APK SHA-256 | `0562f1918de0bed43ace1fc182ed4990691705b205b94f619607b51379429322` |
| Signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Installed update | 2026-10-20 02:09:13Z; one `adb install -r`, Success |
| Web assets | **160/160** APK files equal synced assets; **158/158** mobile-dist files match; two generated Cordova files accounted for |
| Loaded mobile entry | `index-NQALGmRe.js` |
| Previous build | Dev `16b5e43252dd23c8af4f1cc2e466d2314215798e`; pulled APK has the same hash |

The identical previous/new APK is expected: R3's application trees equal the reviewed client. The managed branch was fast-forwarded to **exact R3 before building**, the build ran again, and the requested single release installation was performed. This receipt binds that build to R3; it does not infer a new artifact from the earlier installation.

The release-proposal and deployment-verification artifact hashes match #466/#469. Mobile build, Capacitor sync and Gradle `assembleDebug` passed (277 tasks, 24 executed). Private-plane guard: **67 text assets, 8,086,375 bytes, zero forbidden findings**. JDK21 and approved API/site configuration were selected only in the build process. No production deployment, environment change, migration or main push occurred.

[Machine receipt](release-r3-c61133d3/receipt.json), [source trees and asset manifest](release-r3-c61133d3/build-verify.json), [signer](release-r3-c61133d3/signer.txt), [install result](release-r3-c61133d3/install.txt).

## Fresh preservation

Four snapshots—before build **02:06:25Z**, immediately pre-install **02:08:06Z**, settled post-install **02:10:19Z**, and final **03:01:27Z**—agree:

- Account **30**, **15 drafts**, **0 actions**, **0 mutations**.
- Every complete recovery-row hash, durable/working journal, and recovery/push storage hash is identical.
- Durable and working SHA-256: **5e762f3b2387ec260851e800f0a891045b10c68970b34859c5834c72b6e44dda**.
- Session and push-install cookies are identical. CSRF rotated on launch; this is recorded separately.
- No uninstall, storage clearing, logout, account switch, draft modification or restoration.

The historical 16-versus-15 discrepancy **predates this installation** and remains H1 for owner reconciliation. This receipt proves preservation of all actual fresh 15 drafts.

An initial background read timed out; foregrounding Rora allowed the before-build snapshot. The first immediate post-launch read encountered a not-yet-ready document; the settled read succeeded. Neither event caused another installation. A malformed quoted selector during menu inspection produced no menu tap; the sequence was corrected using a native tap after foregrounding Rora. No diagnostic source was changed.

## Installed observations

Native Android taps, swipes and keyboard input provide physical evidence. Read-only DOM measurements supplement it. Screenshots and recordings stay private because they contain member content; their hashes are in the [evidence manifest](release-r3-c61133d3/private-evidence-manifest.json).

| IDs / finding | R3 result | Evidence and limits |
| --- | --- | --- |
| B5-2.06.2 / A1 | **PASS:** actual Samsung keyboard leaves three full result rows and Send visible | Three 56px rows in 170px list; Send bottom464.811 below visible bottom474. Native swipe moves inner list0→107.733 while outer scroll331.022 and sheet top24/bottom474 stay fixed. Temporary `a` removed; keyboard cover returns0 |
| B5-2.11.2, .12.2 / A2 | **PASS:** Reader centre's share sheet is above its parent | Child z3200, parent1900; parent inert, focus in child. Native Back closes child only and restores active centre. Other centre families retain seven-family isolated evidence and iMac #464 Reader/Aesthetic physical evidence on identical application source; not newly exercised on Android |
| B5-2.12.2, .13.1 / E1 | **Observed:** Saved ellipsis opens Report/Unsave; circular X works | No menu action selected. X40×40, thin white border, 50% radius, icon centre offsets0. Native open/close captured in `centre-motion.mp4`; intermediate-height/reduced-motion assertions carried from reviewed fixtures, not new frame-time certification |
| B5-2.01.1–.2 | Reader Share opens the common sheet with original static counts | One like/two discussions, external row visible. No recipient selected or send performed |
| B5-2.04.1 / L1 | **Partial:** both hosts Android-verified; three warm Notes destinations pass | See exact cases below. Main-post/custom-scheme/cold/chat-app cases remain unverified |
| B5-2.R.4–.6 | Exact R3 installed, actual whole15/session/push preserved; diagnostics cleaned | iPhone's separate R3 receipt and final server reconciliation still required; no owner acceptance inferred |

The permitted temporary local Samsung Notes fixture was created in an empty Notes library. Native link → “Open link” taps foregrounded Rora and resolved:

| URL | Observed destination |
| --- | --- |
| `https://rorasocial.com/s/profile/rora` | `/profile/rora` |
| `https://rorasocial.com/s/verse-post/3449` | `/main/feed?sharedPost=3449`, settled Reader “Papers” centre |
| `https://app.rorasocial.com/s/verse/303` | `/main/my-liblary/preview`, “MY LIBLARY” |

`roratrial://link/s/profile/rora` stayed plain text in Samsung Notes, so no custom-scheme tap is claimed. Main `/s/post`, cold starts and taps inside chat apps were not exercised. **L1 remains partial.** The previously policy-rejected adb VIEW command was not retried. [Fresh Android domain verification](release-r3-c61133d3/app-links.txt) is separate from destination proof.

Copy-before-open remains in shared JS `performExternalShare` on **both Android and iOS**, including X; native handoff/fallback code and earlier evidence are unchanged. No new external app handoff or delivery claim is made here.

The temporary note alone was moved to Trash through its confirmation; no other note or Trash contents were altered. Profile search is empty. Final Rora route is Feed; phone returned to HOME as found, keyboard hidden, lock released and no adb forward remains.

## Review and handoff

**#464 independently passed exact client04d828ef**, including the owner's extras and A1/A2, and applied/tested them on the iPhone development build before assembly. R3 contains that same application source. This satisfies the owner's requested ordering for review/application of the extras. Server should now reconcile this Android receipt with the independent **R3 iPhone receipt**, retaining H1 and L1 limits and remaining owner chat-app/unfurl/sign-up/X-fallback checks. This is installed-and-observed evidence, not owner acceptance or final batch verification.

VERSE-LANE FILES TOUCHED: none this turn; reporting only. R3 retains the previously declared B5 inventory.

VERSE-LANE CONTACT: none. Expected B5 dev16b5e432 found; no Verse branches, worktrees, commits or sessions used.
