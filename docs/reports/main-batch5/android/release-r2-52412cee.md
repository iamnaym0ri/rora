# Android round-2 release receipt — R52412cee

Exact **52412cee98a93b871658fb7da05a26f795028267** was built and installed **once, in place**, under `android-build` / `android-install` GO, deployment verification **#454**, and standing availability **#443**. The pulled installed APK matches the built artifact byte for byte. This is an installation receipt with unresolved findings, not final batch verification or owner acceptance.

The owner subsequently requested a circular X, smooth centred-post transitions, and an ellipsis on Saved works. Those changes are committed separately at **13be50d32e1ecd4abe202db9707703fca01a1a63**, on top of R. They are **not in the installed APK**. See [the implementation report](owner-extras.md). The owner explicitly asks the coordinator to have iMac apply them on the iPhone **before the server's final checks**; schedule the bounded review and delivery accordingly.

## Artifact and source

| Field | Verified value |
| --- | --- |
| Installed source | `52412cee98a93b871658fb7da05a26f795028267` |
| Package | `com.rorasocial.app` |
| Version / versionCode | `1.0.0` / `2` |
| APK SHA-256 | `6ad6e481c384ebac38d8362ebe83ee5e55e72540f518bb8244df4c5dc6ba72b7` |
| Signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Install | One `adb install -r`, Success, 2026-10-19 23:55Z |
| Installed artifact | Pulled `base.apk` has the identical full SHA-256 |
| Web assets | **160/160** synced public files match APK; **158/158** mobile-dist files match; two additional generated Cordova files accounted for |
| Mobile entry | `index-CLA54J3P.js`; mobile build is distinct from website build |
| Config | Approved API `https://api.rorasocial.com`; zoom disabled |
| Previous artifact | `d206008942179a344d98d15c71a821e2110a432ab312650d03ef8b211f695f09`, matching accepted round-1 R28f1646a |

[Receipt](release-r2-52412cee/receipt.json), [asset manifest](release-r2-52412cee/build-verify.json), [signer](release-r2-52412cee/signer.txt), [install result](release-r2-52412cee/install.txt). The APK is retained privately at `C:/rw/main-b4/output/main-b5-r2-release/rora-52412cee.apk`.

The managed branch was fast-forwarded to exact R before building; no tracked source was changed during that build. The release-proposal and deployment-verification artifact hashes matched the validated inputs. Mobile build/prebuild checks, Capacitor sync and private-plane guard passed: **67 text assets / 8,082,124 bytes / zero forbidden findings**. Initial Gradle execution under inherited JDK25 stopped before compilation because toolchain21 was unavailable to it. Selecting the already-installed JDK21 process-locally, with a fresh build GO, passed `assembleDebug`: **277 tasks, 1m22s**. No machine or production environment was changed. The later owner extras used only isolated fixture compilation; no second APK build/install occurred.

## Preservation: actual 15 drafts retained; historical 16 discrepancy remains

Fresh inspection **before the build/install**, at 23:44Z, found account **30 with 15 drafts**, zero actions and zero mutations. This disagrees with the standing expectation of 16. Repeated pre-install inspection at 23:54:13Z, immediate post-install at 23:55:44Z, and final inspection after all observations at **2026-10-20 00:10:24Z** match:

- All **15 complete row hashes** are identical before and after.
- Durable and working journal SHA-256: **5e762f3b2387ec260851e800f0a891045b10c68970b34859c5834c72b6e44dda** throughout.
- Account, `connect.sid`, push-install cookie and all push/recovery storage hashes remain identical. The CSRF token rotated normally on launch; the session did not change.
- No uninstall, storage clearing, logout, account switch, draft edit or restoration occurred. The temporary one-character profile search was removed before final inspection.

Compared with the retained round-1 16-row receipt, **13 rows match, two rows already differed, and one Look Into Aesthetic draft was already absent** before any install in this execution. Cause is unknown. The receipt contains key hashes for reconciliation without publishing draft contents. The install GO was requested with this discrepancy explicitly disclosed and returned GO. This proves preservation of the actual fresh 15 rows; it does **not** establish preservation of the historical 16-row set. The coordinator should reconcile the older baseline separately, without restoring or deleting owner data automatically.

The device was returned to Feed and then HOME, as found. Keyboard dismissed; exclusive lock released; no DevTools forward remained. The owned browser and Vite fixture diagnostics were also stopped.

## Installed observations and remaining findings

Physical inputs used the Android skill's native taps, swipes, keyboard and cancelled system sheets. DOM inspection supplements those observations; it does not stand in for physical input. Raw screenshots/recording remain private because they show account/member content; [their hashes and paths](release-r2-52412cee/private-evidence-manifest.json) are retained.

| IDs | Observed on installed R | Limit / result |
| --- | --- | --- |
| B5-2.01.1–.2, .03.1–.2 | Reader share preview contains original 1-like/2-discussion static stats, internal friends and external six-button row; paper airplane on Main Share to | **A2:** the originating centred Reader remains in front of the share sheet; see below. Other renderers not re-certified here |
| B5-2.03.4, .06.1 | Own-profile external row; Instagram, TikTok and Discord are absent, and each opens Android's native chooser, then is cancelled. Instagram transition shows Copied. Banner retained | No installed-target chat-picker claim, X physical claim, recipient selection or delivery claim |
| B5-2.04.1 | Android reports **both rorasocial.com and app.rorasocial.com verified**, matching signer | **Zero adb VIEW tests executed**: automatic approval review rejected the requested command. Four destinations remain unverified |
| B5-2.05.1–.3, .07.1–.4, .08.1–.2 | Joined phone cards, Enter labels, outline favourite stars, live canonical counts and airplane share stat. Aesthetic share overlay shows non-tappable Rora star/name, 28 members, static stats, no Preview, external row first. Aesthetic comment stat opens normal comment overlay | Likes, favourites, shares and comments were not submitted. Profile/card reciprocal writes and anonymous variants retain isolated/backend evidence |
| B5-2.06.2 | Physical focus/search returns 18 matches; three 56px rows in approximately169px scrolling list | **A1 fails on Android:** results and Send are behind Samsung keyboard |
| B5-2.07.3, .10.1–.3 | Library begins Predefined (Anime, Car, Tech), then Public. Unjoined cards say Preview; joined Aesthetic says Enter | Owned tab is empty for account30. No physical Owned-card or tablet/desktop claim |
| B5-2.11.2, .12.2 | Native swipes over saved Reader switch Saved ↔ Verses without opening the post; tap opens actual Joined Reader centre with actions and corrected loading ellipsis | DM thread path, Android Saved Aesthetic/multi-slide matrix remain unexercised. **A2** affects opening share from centre |
| B5-2.12.4 | Native pull on own profile shows refreshing indicator and performs one new profile30 GET; recording retained | Other-profile Android gesture and quantitative frame-time proof not claimed |
| B5-2.R.4–.6 | Exact-R in-place install, unchanged fresh15 journal/session/push, no social mutations, no Verse-lane checkout | Historical16 mismatch unresolved; new owner source is not installed |

**A1 — keyboard overlap, B5-2.06.2.** Actual Samsung keyboard covers profile-share search/results and Send. `visualViewport.height` stays **832**, search bottom **580.89**, list bottom **760.89**, Send bottom **822.58** CSS pixels. Physical screenshot `profile-keyboard.png` shows the obstruction; [sanitized geometry](release-r2-52412cee/keyboard-geometry.json) accompanies it. The native overlay-keyboard/inset path needs investigation in a scoped client correction. No source fix is claimed in this release turn. The earlier iPhone pass remains bound to its own device/source.

**A2 — centred Reader over share sheet, B5-2.11.2/.12.2.** A native Share tap in the saved Reader centre mounts the expected share sheet, but the originating centre remains visually above it, obstructing the sheet. `post-share.png` and settled DOM evidence show both dialogs. Native Back dismisses the layers in sequence. This needs shared modal stacking/focus review; the owner-requested X/motion changes do not claim to fix stacking.

**Deep-link test policy block.** Automatic approval review rejected `adb … am start -W -a android.intent.action.VIEW -d https://rorasocial.com/s/profile/rora` before execution with **“blocked by policy”**, and supplied no more specific reason. The command was not rerouted through another shell. `/s/post`, `/s/verse`, `/s/profile` and `roratrial://link` destination checks are unverified on this Android release. Association verification is not equivalent to navigation proof. Owner chat-app cold/warm taps remain separate.

Copy-before-open stays in shared JS `performExternalShare` on **both iOS and Android**; iOS copy resolves after UIPasteboard write, while Android's native bridge also copies before attempting targeted intent/launcher/sheet. Physical absent-app fallback plus existing isolated policy evidence establishes handoff behavior, not delivery to anyone. No real send/share/count-producing Verse action was used.

## Handoff

Server/coordinator: retain this installed receipt bound to R, but do not declare final reconciliation complete. Schedule A1/A2 corrections and the owner extras' bounded iMac review and iPhone application **before final server checks**, per the owner's direct instruction. The owner extras at13be50d32 are separate from the installed artifact; later combined delivery must still keep both phones on the same reviewed release. Reconcile the historical draft mismatch and provide an allowed deep-link verification path or owner observation. Remaining browser/backend privacy and reliability proofs carry from their exact reviewed sources, not from these read-only phone observations.

VERSE-LANE FILES TOUCHED: none new; owner extras modify only Main wrappers, Main CSS, Saved client actions and isolated fixtures. R carries the already-declared candidate contacts.

VERSE-LANE CONTACT: none. Installed baseline matched round-1 B5; no Verse branch, worktree or source was used. Historical draft drift is recorded without attributing it to another lane.
