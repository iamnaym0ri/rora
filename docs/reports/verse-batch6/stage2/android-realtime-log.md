# VERSE-B6 Stage 2: Android realtime log (Track A)

The laptop session and the owner refine the Android UI of the three self-made Verse recipes in realtime on the Galaxy A16 (R5GL54K932P, account 30). Branch `android/verse-b6-s2` from R `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc`, worktree `C:\rw\verse-s2`. Builds are the ordinary release profile (`C:\Users\Joshua\rora-coordinator\b6s2\track-a\build.ps1`: freeze gate, Vite mobile build, bundle guard, cap sync, Gradle); installs are in place (`install.sh`: `adb install -r`, preservation read before and after). The owner's eyes on the phone are the acceptance.

Each entry: the ask (owner's words), the change, the files, the APK sha256, the preservation result and the owner's verdict.

## Round 1

### 1.1 The Verse header (23 Oct)

**Ask.** "remove that back button from that hearder completly... users should ONLY be able to exit a verse via a command panel exit verse button... have the title sit at the left side instead of the center and increase itse size a bit... the command panel icon, change it to the actal icon it had before which was the >/ ... that icon should be used globaly for every verse in rora."

**Change.** The phone headers of Reader (Reading Room, Broadsheet, Ink Archive), Showcase and Channel Hub lose their Back/Exit button. The Verse title leads at the start edge, a little larger (Reader 19px, Ink Archive 25px, Showcase and Channel Hub 23px). The Command Panel button shows the desktop's `>_` (lucide `Terminal`) on every Verse and tier, including the floating launcher. A public Showcase wall, which has no Command Panel, keeps its Back.

**APK.** `s2-r1-header.apk` sha256 `78d11458bd379959413d19680f0139e2ce5aa68d412cc0db783da4b99a7c19a7`. Freeze 9603/9603, CP contract 18/18, bundle guard 0 findings. In place; account 30, 7 drafts / 0 actions, journal exact.

### 1.2 The Command Panel button is a circle (23 Oct)

**Ask.** "MAke the command panel icon always circular in all verses please, center the icon withing as well"

**Change.** One shared `VerseCommandIcon` (`blocks/features/verseCommandIcon.jsx`, `verseCommandIcon.css`) renders the `>_` in every Verse header and in the floating launcher. Its ink is heavier at the chevron, so it is nudged half way to its optical centre (1px right, 0.5px up). Reader, Showcase and Channel Hub draw the button as the same 44px circle in each Verse's own tokens; Showcase's edge gap went from 8px to 12px to match the others.

**APK.** `s2-r2-circle-b.apk` sha256 `63b076ece46a00a8fbd305ec53672268ae4f5c773d687a7d50b4ab2542949519`. Gates as above. In place; account 30, 7 drafts / 0 actions, journal exact. Measured on the A16 in Artwork, MY LIBLARY and MY HANGOUT SPOT: button 328,42 44×44, radius 50%, glyph +1/−0.5px.

**Owner verdict.** Accepted by moving on to the next round ("yes stop back from re-entering the verse...").

**Files.** `rora-frontend/src/blocks/features/reader/roots/{ReaderPhoneLayout,ReaderInkArchiveRoot}.jsx`, `.../showcase/presentation/ShowcasePhoneFrame.jsx`, `.../channel-hub/presentation/{ChannelHubPhone.jsx,channelHubPhone.css}`, `.../selfVerseCommandLauncher.jsx`, `.../verseCommandIcon.jsx`, `src/{verseCommandIcon.css,verse-reader-phone.css,verse-showcase-phone.css}`.

## Round 2

### 2.1 Back, the edge swipe, and the Reader work view (23 Oct)

**Ask.** "yes stop back from re-entering the verse"; "whenever a user is in a page within a verse, swiping right from the left edge will always trigger back action to the previous page all up until the home page where they only exit via command panel"; MY LIBLARY's layout: "On the desk" above Rooms with its title centred; in a work, Discuss, Share and Save as same-size circles beside the work title, the Ink/Paper switch beside the Command Panel button, Back moved before the Verse title as a bare "<"; the discussion board "in an half overlay EXACTLY like the ones in rora main"; in Focus, Back, the title in the middle and Focus at the other end; the same for MyArchive and every Reader layout. Follow-ups: Focus "on the right side ... with space between the rest"; "the edited tag ... appended next to the content itself"; "Reduce those icon sizes".

**Change.**
- Back on the screen a Verse was left to (Exit Verse, a deep-link origin return) skips every Verse entry under it (`platform/verseHistory.js`, used by the native Back handler in `NativePlatformBridge.jsx`). The frozen `EXIT_VERSE` body is unchanged; the Verse records where it began and, as it unmounts after an explicit exit, where it was left to.
- A Verse frame's back layer can mark its home (`useDismissLayer(open, onDismiss, atHome)`, `backStack.nativeBackGoesBack`). Reader (all layouts), Showcase and Channel Hub absorb Back on their home; a public Showcase wall still returns to Main. A work keeps history Back, so a work opened from Main still returns to Main.
- `verseNav.jsx` registers Main's `useSwipeBack` for every self-Verse on a phone: an edge swipe steps one page back exactly as the hardware Back does, and never starts on a Verse home or over a dialog (Focus, sheets).
- Reading Room: the desk leads the room, its title centred.
- Phone work view (`ReaderView.jsx`, shared by Reading Room, Broadsheet and Ink Archive): header `<` + Verse title + Ink/Paper switch + Command Panel (`parts/ReaderPhoneChrome.jsx`); title row with 36px circles (44px taps) Discuss, Save, Share (and Work options for managers) after the title, Focus at the far end; Focus toolbar `<`, title centred, Focus. The Archived tag moved to the meta line.
- The phone discussion is Main's `MobileBottomSheet` (half height, handle to full, composer in the footer) inside `NativeWorkDiscussion`'s new `sheet` mode, painted with the Verse's discussion tokens.
- "edited" follows the comment text in every Reader discussion (Main's `EditedMark`, the discussion's dim colour).
- `shared/legal/release.json`: `verseNav.jsx` binding re-pinned (bound source, same step as d2a386cc1).

**Checks.** Freeze 9603/9603, CP contract 18/18, legal integrity, bundle guard 0 findings. New `platform/verseHistory.test.mjs` (5) and a bridge skip case in `fullscreenBack.test.mjs`; platform 248/249 and contracts 349/364, the failures identical to the committed baseline. On the A16: desk above Rooms (centred); work header and title row measured; sheet half 434→ full top 36; Back closes the sheet; edge swipe work → home; home holds on swipe and Back; Exit Verse → Hub → Back → profile, also after leaving two Verses in a row; Channel Hub channel → floor by swipe, floor holds; Showcase Works → wall by swipe, wall holds; Ink Archive work and Focus (Page 1 of 3) measured.

**APK.** `s2-r3-reader-work-e.apk` sha256 `98f31a39a0ac7fcb9b751e7878b6d0c27d8c0d85b46be9a463fb8fd2c5a47a79`, in place; account 30, 7 drafts / 0 actions, journal exact across every install.

**Owner verdict.** Accepted by moving on to the next round.
