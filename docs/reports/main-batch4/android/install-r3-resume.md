# MAIN-B4 Android R3 — installed on retry

Installed exact combined **410590b876cda4a004462c2a02d66b242d098b1c** in place on the Samsung A16 at **2026-10-17 18:05:59Z**. The pulled APK and running entry match the R3 artifact. Account 30, the session and all 15 existing draft row values survived replacement and the bounded regression smoke; pending actions remained zero.

Execution `android-mvcp4i78-6nb2r.a2`, task `android-release`. This completes blocked handoff #312 and supersedes the installation blocker in the [first-attempt report](install-r3-410590b8.md). [Delivery receipt](install-r3-resume.json). Private screenshots, snapshots and logs: `C:/Users/Joshua/.local/state/rora-device/evidence/main-b4-r3-410590b8/a2`.

## Retry inspection and artifact

Before replacement, read this execution's board messages and checked both remote heads: client documentation `7ce34a4e9`, combined R3 `410590b8`; fetched exact R3 again. The existing R3 build checkout and managed checkout were clean. #312 recorded no prior install, and the fresh device package still showed R2's last-update time `2026-10-17 02:04:13` local. No build was repeated.

At 18:04:37Z the phone was connected, awake/unlocked on its launcher, with no Rora process, diagnostic forwarding or device lock. Acquired the exclusive lock and launched for inspection. Account 30 returned HTTP 200; session fingerprint, all local/durable journal rows and current package were captured. No pending action, active editor, attachment or instrumentation was present. The installed APK was pulled and its signer compared with the R3 artifact. These findings were supplied to `check_go(android-install)`, which returned GO before one `adb install -r`.

The [first attempt](install-r3-410590b8.md) records build GO, clean exact-R3 provenance, required checks and all 159 bundled assets. The artifact is byte-identical to R2 because R3 changes only iOS runtime code. This retry establishes the requested replacement and fresh preservation boundary.

| Artifact check | Result |
|---|---|
| APK / freshly pulled installed APK | `f73bda837b86864bab74016656e4059c4bd6f3d7276dea2cf5fff08d022ab486`, 25,107,770 bytes |
| Package/version | `com.rorasocial.app`, 1.0.0/code 2 |
| Signer, unchanged | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| 159 assets, build/synced/installed APK | aggregate `41f257c8fadc2bacf930dfd8f5e6b40fa68939fc554020afe879883979ee2303` |
| Running `/assets/index-D2i4N1GG.js` | `8d4d8b3272f0792d77640d9caea2e2f322a5275582def7bbf9d013565b7bf512`, matches the APK |
| First-install / new last-update time | `2026-10-01 13:54:26` preserved / `2026-10-17 13:05:59` device-local |

## Preservation and cleanup

Before and immediately after replacement, both journals were byte-identical: **15 drafts, zero actions**, SHA256 `c5d1c26f49d6c1b1bc2d00fea6ba9b37842cb1be8fa2696ec7de186193c84a1b`. This continues the final R2 preservation snapshot.

After observations, every existing row's account/type/key/value hashes still matched, with no added or removed row. Draft-value aggregate stayed `3fd49a2f83c30a846fa53a4b69e6db0f452c553852d31dd1617045d99af43d83`; local and durable stores agreed. Raw serialization changed during UI visits to `4316304ce0334b1c32a5bb1dad84f4338ce2e7d8077ca25132395ca679a9a702`; this is not a byte-identical final journal claim. Session fingerprints and account 30/HTTP 200 matched at all three boundaries. No journal was manually changed.

Final inspection found no editor, attachment, keyboard cover or instrumentation. Returned to the original launcher at **18:10:35Z**, keyboard hidden; lock released and forwards empty. No synthetic device file was needed this retry. No uninstall, data clear, logout/account change, content submission, like, share, report, protected replay or production change occurred. One quoted-selector inspection failed before any tap; the corrected native target succeeded.

## Bounded installed smoke

Native taps/swipes/Back and screenshots establish interaction; read-only DOM inspection supplies geometry and decode measurements. These observations supplement [R2 DI2](install-r2-4bc50183.md); they do not repeat every fixture or establish iPhone behavior.

| Ledger IDs | R3 result and limit |
|---|---|
| B4-01.4/.5/.9/.12; B4-02.9/.12; B4-03.1/.2/.3 | Main Reader direct textarea focus shows the trusted keyboard, caret 0/0, root scroll 0 and 34 inert background nodes. Settled sheet bottom 474 meets the keyboard. Reply plus lower-left downward swipe retains root 0/bottom 474. Back and Close clear isolation and restore the discussion opener. Collapsed “View 1 reply” and honest subset wording remain. No text submitted, TalkBack/IME/selected-range/half-detent Edit repeat. |
| B4-04.4; B4-05.6 | Joined Feed lists all four My Library works. References discussion opens; six persona images decode 736×736. No access or like mutation. Other Reader works/Verses were not individually revisited. |
| B4-06.3 | Share opens with an opaque sheet/header; preview author and two recipient images decode. Recipient images measure 42×42, circular/cover, below the initial viewport. Dismissed without selecting a recipient; search/ranking/four-row tests carry prior evidence. |
| B4-07.1/.2/.3/.7; B4-09.1/.2 | Native left swipe selects Look Into, right returns to DMs, another right returns to the preceding Feed. Aesthetic row toggles expanded true then false. Existing Main Group composer is empty and says “start yapping.” Draft values preserved; exhaustive gesture arbitration/reading-position fixtures not repeated. |
| B4-10.1; B4-11.1/.2/.3/.4 | Joined IDs remain 1,306,303,140. Library contains all six unlisted IDs 139/153/219/228/231/234, recipe/Public/Invite-only/First generation sections; loaded cards expose no Join button. No join/default/favourite mutation or exhaustive search/pagination repeat. |
| B4-12.1/.2/.3/.5 | Direct address focus leaves root 0; lower multiline focus reveals the field using only `.vg-body` scroll 1425.42, textarea bottom 465.88 above keyboard top 474, caret 0/0. Back closes keyboard/form cleanly. No text/generation or IME sequence. |
| B4-13.1 | Overview loads four memberships; available backgrounds decode 545×765 and 404×400. Configured GIF/reduced-motion fixture not repeated. |
| B4-15.1/.2 | Reader Report opens “this post,” reasons and disabled Submit without a reason; Back dismisses. No submission or new persistence/failure claim. |
| B4-P.1 | Bounded navigation, loading, keyboard reveal and teardown completed without a visible lockup; no performance benchmark. |

B4-08 exact-50,000,000-byte preview/first-frame/playback and B4-14 detailed Profile-comment checks carry R2/source evidence unchanged; this byte-identical APK smoke did not reselect a large file or submit a comment. Initial/final own Profile loaded normally.

Android R3 delivery is complete. No new blocking Android finding was isolated. Independent iPhone R3 receipt, remaining fixture limitations, server reconciliation and owner acceptance remain separate. #310 supplies the unchanged backend release verification; this turn made no new production-capacity claim. Existing criterion states remain qualified; this receipt does not mark the entire batch verified.
