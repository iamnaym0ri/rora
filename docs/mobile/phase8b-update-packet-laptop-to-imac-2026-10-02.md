# Phase 8B: update packet, Windows laptop (Android) → iMac (iPhone), 2026-10-02

October 2, 2026 (America/Chicago). From the Android device session on the owner's laptop
(Galaxy A16, Android 16), to the iPhone session on the iMac. The owner asked for a batch of UI
changes across Feed, Overview and Profile, smoother swipe back and half sheets, and then a new
app icon. All of it is built, verified on the Android phone and pushed. Most of it is shared
code, so it changes your iPhone build as soon as you take it.

The full Android record is `docs/reports/mobile-phase-08b-android-device-testing.md`; §6.10 is
this round. The machine-readable receipt is
`docs/reports/mobile-phase-08b-android-device-testing-evidence/ux-batch-2026-10-02.json`. Your
previous packet from me (`phase8b-update-packet-laptop-to-imac-2026-10-01.md`) still stands for
the items it lists.

No `main` merge, deploy, store upload or publication is authorized by this packet. The shared
push environment stays **development**.

## 0. The sync rule (owner, standing from now on)

The owner's words: *"when u commit just tell it to compare ur build vs his and match the
difference and if it does something then u compare ur build against what was committed and u
do the same."* So, every round:

1. **The laptop commits and pushes** `android/phase8b-device-testing` and writes a packet that
   names its head.
2. **The iMac compares its build with that head.** "Its build" means the commit the installed
   iPhone app was built from, not just your branch name:
   ```sh
   git fetch origin
   git log --oneline <your-build-commit>..origin/android/phase8b-device-testing   # what your build lacks
   git log --oneline origin/android/phase8b-device-testing..<your-build-commit>   # what you have that I don't
   git diff --stat <your-build-commit> origin/android/phase8b-device-testing
   ```
   Then **match the difference**: fast-forward or merge the Android head into
   `ios/phase-8b-device-testing`, rebuild the iPhone app from it, and check what the packet
   lists.
3. **If the iMac then changes anything** (a fix, an iOS adjustment), it commits, pushes
   `ios/phase-8b-device-testing`, and writes a packet back that names its head. **The laptop
   then does the same in reverse**: compares its installed build with that commit, merges the
   difference, rebuilds Android and rechecks.
4. Ground rules on both sides: merge, never rewrite (no force-push, no rebase of pushed
   commits); nobody merges to `main`; whoever changes shared code says what it does on the other
   platform; a re-recorded legal binding is named in the commit.

## 1. What to take

| | |
| --- | --- |
| Branch | `origin/android/phase8b-device-testing` |
| App code | **`9431a163b3ee0303e1082898b751fe7080440c5f`**. Later commits on the branch, including the one that adds this packet, touch only `docs/` |
| Since your last take (`5a1368b5`) | seven commits, below; the branch's remote was `83ffa4c0` (docs) before them |
| Your head it contains | `512f88a7`, merged earlier by `8dfcc7f5`. You have pushed nothing since, so there is nothing for me to match first |
| Fast-forward | **Yes.** If `ios/phase-8b-device-testing` is still at `512f88a7`: `git merge --ff-only origin/android/phase8b-device-testing`. If you have committed since, a normal merge |
| Dependencies | none added or changed; no `npm ci` needed for this round |
| Not to take | `android/phase8b-d3-logout-scope` (D3, server integration), as before |

## 2. What changed since `5a1368b5` (shared code unless marked)

| Commit | Change | iPhone effect |
| --- | --- | --- |
| `b878f1ee` | **Feed** (phone layout): the top bar reads `Rora.JoinedFeed`; the "Joined Verse Feed" row and its Friends button are gone; Friends, with its unseen count, sits between Search and the inbox. A verse post's actions: like, comment and share on the left, Enter alone on the right; Save and Report moved into a `…` button in the card corner (where the "Aesthetic Verse" tag was), opening a small black menu (`PostMoreMenu.jsx`) | **Same.** The title scales down to fit the room the four buttons leave, so it should not clip on a narrower iPhone; please look. The menu closes on a tap outside or Escape (Back on Android) |
| `08cf8a94` | **Avatar fallback**: a profile picture that fails to load shows the black default avatar, not the "unavailable" picture (`isProfilePictureMedia`, used by `ProtectedImage` and the global media fallback). Found because the @rora account's picture object returns 404 (server data) | **Same** |
| `9e9e374c` | **Overview**: the Unread stat is no longer tinted; the subaccount rail selects the chip that settles in the centre and the card slides in from that side; the subaccount panel drops its backdrop blur (it stuttered on open, expand and close) | **Same** |
| `6d7ba090` | **Profile**: Edit profile / Message / Add friend fit beside Share (smaller type); the stats rail's SUBACCOUNTS fits; the friend-request button sits left of Share on someone else's profile (Add friend / Requested / Accept; unsend and reject in `…`); the back pill above the header is gone; the sticky Verses/Saved switcher no longer lets the stream move once it pins (the gap stays, the stream scrolls inside); empty tabs are half height; opening a friend from your Friends sheet closes the sheet; **your own profile** is remembered in memory for the signed-in account and shows at once when you come back | **Same.** The sticky geometry is measured at run time, so check it on the iPhone's heights (it was tuned on Android's 384×748) |
| `0f5116f6` | **Half sheets**: `MobileBottomSheet` follows a drag from anywhere on the sheet, the body once it is scrolled to that edge; search (a top sheet) swipes up, the rest swipe down. `useSwipeDownToClose` gives the attachment chooser and the export sheet the same | Sheets: **same**. Chooser: **none** (your file inputs use the iOS menu). Export sheet: **same** |
| `fa08cff3` | **Swipe back**: the page leaves at the release speed with a shadow, all the way off screen, and stays there until React has swapped it out (it used to snap back for a frame); the screen it returns to slides in; an open DM uncovers its own list underneath; a start within 32 px of the left edge is always back; **swipe-to-reply on a phone is now a swipe LEFT** (the two used to fire together); a page that stays (Settings closing a section, a profile back to a profile) says so with `useSwipeBack({ stays })`. **Messages and the Verse hub** are remembered in memory for the signed-in account and show at once on return (they sat on "Loading" for 1–2 s); read credit still waits for a real load | **Same, and please check closely.** Your swipe-back code is the base this builds on. `PHONE_THREAD_SWIPE_IGNORE` is unchanged; message rows were never in it, which is why a right swipe on a message ran both the swipe back and a reply. With reply on the left it is back only. The edge rule uses `isNativeTrial()`, which is true on iOS: confirm nothing in iOS (WKWebView back/forward gestures are normally off in Capacitor) competes with a left-edge swipe |
| `9431a163` | **App icon**: the star spans **48.7 %** of the icon's visible face, the Verse hub button's own proportion, centred to the pixel, drawn from the start screen's vector star (`brandAssets.mjs` now imports `STAR` from `startScreen.mjs`). Android was at 90 % of the visible face and looked clipped; **the iOS `AppIcon-512@2x.png` was at 70 % and is regenerated too**, so both platforms match. Notification icon and splash images unchanged | **Your home-screen icon changes** after a rebuild. The iOS launch screen is separate and still shows the old `favi1` star until you match it with `splash_mark.png` (open item from before) |

Legal bindings re-recorded in this range (no legal text changed): `FeedSection.jsx` and
`MainShell.jsx` (`b878f1ee`), `mediaFallback.js` (`08cf8a94`), `MainShell.jsx`,
`SettingsPage.jsx` and `VersesSection.jsx` (`fa08cff3`). All 306 bindings match at every commit.

## 3. iPhone check list for this round

Build from the app code above (`npm run build:mobile`, `npx cap sync ios`, Xcode). Use the
owner's iPhone account and the owner's own second account only, as before.

1. **Icon**: the home-screen icon is the Verse hub star at about half the icon, centred, nothing
   near the edges. Compare it side by side with the Verse Hub button in the dock.
2. **Feed**: `Rora.JoinedFeed` whole at the iPhone's width; Friends between Search and the inbox
   with its count; no "Joined Verse Feed" row; card actions as above; `…` opens Save/Report
   and a tap outside closes it.
3. **Overview**: Unread not tinted; swipe the rail both ways (the card slides from the matching
   side); open the panel, drag it up to expand, down to collapse, down from its body to close,
   with no stutter.
4. **Profile**: your own (Edit profile whole, SUBACCOUNTS whole), a friend's (Message whole,
   no back pill) and, if you can, a non-friend's (Add friend left of Share). Scroll until the
   switcher pins: the stream must not move after that and the gap stays. Empty tab at half
   height. Friends sheet → a friend: their profile opens with no sheet.
5. **Half sheets**: search swipes up from its body; Friends Corner, the profile's `…` sheet and
   the export sheet swipe down from their body; nothing under the finger fires.
6. **Swipe back**: a DM (starting on a message, and from the very edge), a friend's profile, a
   Verse preview, a Settings section. The page must never come back into view after you let go
   and no sliver may stay at the right edge. A swipe **left** on a message starts a reply; a
   short drag settles back.
7. **Returns**: back to Messages, to the Verse hub and to your own profile (from Settings, or
   from a friend opened from your Friends sheet) show the content at once, with no "Loading".
8. Unchanged from before: the iOS pickers stay native; the start screen only on an opening.

Write the results into your packet back. If you change anything, push it and name the head:
under §0 I then compare my build with it and match the difference.

## 4. New server findings

- **@rora's profile picture object returns 404** from the media gateway; its Aesthetics
  subaccount references the same object. Server data: restore or re-upload. The app shows the
  default avatar meanwhile.
- A friend's **profile background** (fetched as a blob) arrived ~6 s after the profile opened
  on the Android phone. Not changed; for the performance list.

## 5. Waiting on the owner

- The new icon on the home screen in person, and the swipe-back and sheet feel in the hand.
- Swipe-to-reply on phones is now a swipe left, so it never competes with swipe back (both
  platforms). The owner can ask for it back the other way, at the cost of edge-only back in DMs.
- Earlier items unchanged: gesture-navigation mode on the Android phone, a real iPhone → Android
  DM on this build, signed build 3 (now from app code `9431a163`), D3 integration.
