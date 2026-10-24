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

## Round 3

### 3.1 The phone Command Panel, Reader chevrons, MyArchive notes (23 Oct)

**Ask.** "replace all back buttons in reader verse regardless of layout from the '<-' icon to just '<'"; in the Command Panel, in every Verse, "instead of displaying the verse title it should say command panel ... in its native command panel font ... always centered", no Back or swipe out of it, "the command panel button should act as the entry and exit ... heighlight to light", "when in a page within the command panel the add a back button and the swipe right"; Exit Verse "a danger red border" ("make the border subtler"); Focus: "the < and > icons arent centered inside their buttons"; MyArchive: the notes "only shown in the curator profile" move into the Verse info beside the subtitle and metadata, "symetrical ... a nice empty state", then "rectangular to take up as much space ... a nice clean gap", "center the contents", "have the notes title ... uptop, only the notes content gets centered", "dont make the notse square clickable"; "a yellow star icon next to the Featured title", then "on the right side"; "add a word limit to the note ... just a sentance".

**Change.**
- Reader: every `ArrowLeft` back is `ChevronLeft` (work bar, Broadsheet back, Command Panel "All packs").
- Phone Command Panel (`commandPanelBlock.jsx`, shared by Reader, Showcase and Channel Hub phone pages): "Command Panel" centred in Space Grotesk; the `>_` toggle (`VerseCommandIcon`) at the Verse header's position, lit (the Verse text colour), closes it; no Back on the index; a bare `<` on a page inside it. The index is the panel's home: `commandBackRef.current.atIndex`, read by `Verse.jsx` for Back and for the edge swipe (`useDismissLayer`'s `atHome` may be a function). Exit Verse has a 42% danger border.
- Focus page-turn chevrons are centred (44px, no padding).
- Ink Archive phone: `ReaderNoteSquare` (static `<aside>`, first note, centred, "Notes" header with a hairline; empty: "No notes from the curator yet" / "Pin a note for your readers") fills the masthead's free width with a 20px gap; the Curator page no longer carries the phone notes. The Featured star shows, yellow, after the title. Notes are written up to 90 characters (`READER_NOTE_MAX`, client only; the server bound is unchanged).

**Checks.** Freeze 9603/9603, CP contract 18/18, legal integrity, bundle guard 0 findings; platform and contract suites unchanged from the baseline. On the A16: panel name 64,51 256×25 centred, toggle 328,42 44×44 lit; index holds on Back and swipe; a section shows `<` 12,42; swipe returns to the index; the toggle closes the panel; Artwork (light) the same; Focus chevrons dx 0 dy 0; notes box 183–364 × 181–293 beside "Curated by" (163), static; star 103–123 after "Featured" (20–93).

**APK.** `s2-r4-panel-h.apk` sha256 `aa9c13b0d93705d9d3e9789cf9226667f12cea6e545f1e31d033f69801aa15eb`, in place; account 30, 7 drafts / 0 actions, journal exact.

**Owner verdict.** Accepted by moving on to the Broadsheet round.

## Round 4

### 4.1 Broadsheet (BroadR) edition, work options, panel search (23 Oct)

**Ask.** On BroadR: the lead work "make it clickable like the rest ... remove that big focus button"; "center the words within their buttons uptop"; the work's ellipsis "moved to the header ... inbetween the switch and the command panel button", "each option in the overlay in the own row and a name"; the catalogue's topic box replaced "with a filter button ... phones native dropdown selector ... numbers"; "Also in this edition" centred, sized to match. Every Verse: the Command Panel search "should highlight the whole" field "in a thin white border".

**Change.**
- Broadsheet phone (`roots/ReaderPhoneLayout.jsx`): the lead's title is a button whose stretched `::after` covers the whole lead; the BookOpen "Begin reading" button is gone. The catalogue head is the title and a Filter pill holding a transparent native `<select>` ("All works (N)", each topic with its count) that calls `setTopic`, so a topic opens its catalogue page as before; `ReaderTopicIndex` left this page. "Also in this edition" and "Catalogue" are 30px; "Also" is centred.
- Section tabs are centred in their pills (Broadsheet and Ink Archive phones).
- Work options (`parts/ReaderPhoneChrome.jsx` `ReaderWorkOptions`): a 44px circle in the header between Ink/Paper and the Command Panel, for managers only; it opens "Work options" with one named row each: Edit work, Feature this work / Remove from Featured, Archive work, Restore work, Delete work (danger). `ReaderView.jsx` lost its title-row options circle and dialog. Ink Archive uses the same header.
- Phone Command Panel search: the whole field takes a 1px border in the Verse text colour while focused (white in dark Verses, dark in light ones); the input's own outline is off.

**Checks.** Freeze 9603/9603, CP contract 18/18, legal integrity, bundle guard 0 findings; platform 248/249 and contracts 349/364, failures identical to the baseline. On the A16 (BroadR, account 30 as owner): tabs L20/R20; a native tap on the lead's byline opened work 3483; "Also in this edition" centred at 30px; the Filter pill opened Android's dropdown ("All works (4)", "Papers (0)" … "Front Page (1)"); work header back 6, title 48, paper 164–272, options 278, menu 328; options rows 347×52; panel search focused: border `rgb(241,241,242)`, input outline none.

**APK.** `s2-r5-broadsheet.apk` sha256 `4baeb9949eb6e453a8ef79552daf966bb9a18d312389ae2c3be6baa4dcd106e4`, in place; account 30, 7 drafts / 0 actions, journal exact.

**Owner verdict.** Accepted by moving on to Channel Hub.

## Round 5

### 5.1 Channel Hub: the Floor, the channel row, the composer and the GIF sheet (24 Oct)

**Ask.** On MY HANGOUT SPOT's Floor: "center those rooms on the x axis and allow for swiping left and right on the floor to switch between rooms". In a channel, the row of Channels, People, Material and References "in its own container, thin border and border radius to make the container a pill", "each an icon prepended", "the highlighted one should be in its own container, same pill like shape", spaced "to cleanly separate all 4", like Main's Joined / Library / Owned / Create, following the Verse's Studio colours. The input: "when selected it should highlight the entire container that holds the input feild, photo picker and gif selector and the send button in a thin border". The GIF picker: height kept to 80%, centred, the GIFs "even 2 row squares", then "instead of an overlay ... a half overlay that comes from the bottom like a comment section, do this for every verse that has the gif picker".

**Change.**
- Floor (`presentation/ChannelHubPhone.jsx`, switchboard mode): the room tabs are centred (auto margins, so a long strip still starts at its first room and scrolls). A sideways swipe on the Floor moves to the next or previous room with Main's hub gesture (`trackSidewaysSwipe`: the rooms lean with the finger, 0.12 resistance at the ends, 70px or a 35px flick); the open tab scrolls into view; a new room starts at its top. Off while searching.
- Channel row: one 1px pill (Verse `--sbw-*` tokens) with Hash, Users, FolderOpen and BookMarked before the labels, spread evenly; the open page has its own pill that slides to the next (measured from the button, like Main's Verse hub tabs). People, Material and References open under the row (the context pane is now `docked`, not a modal sheet, its redundant title hidden); Channels returns to the channel, and from the channel to the Floor. Back and the edge swipe close a page to the channel first.
- Composer: while the message field has focus, the whole field (text, photo, GIF, Send) takes a 1px border in the Verse text colour.
- GIF picker (`main/messages/components/GifPickerModal.jsx` opt-in `sheet`, set by `SwitchboardComposerFrame.jsx` on a phone, so every Channel Hub layout): Main's `MobileBottomSheet` at half the screen, its handle lifts it to 80%; searching holds 80% with the field above the keyboard on the sheet's colour. Two even square tiles per row (`grid-auto-rows: max-content`, `object-fit: cover`), no scrollbar gutter. Main's DM picker passes no `sheet` and is unchanged. Only Channel Hub has a GIF picker among the Verses.

**Checks.** Freeze 9603/9603, CP contract 18/18, bundle guard 0 findings; platform 248/249 and contracts 349/364, failures identical to the baseline. On the A16 (MY HANGOUT SPOT, account 30 as member): room tabs L62/R62; swipe Welcome → Media → Community and back, holds at Welcome; vertical scroll and Back on the Floor unchanged; row 12,96 360×51, highlight Channels 16+91 → People 107+76 → Material 183+83 → References 266+102, no label cut; People pane 157–784 under the row, non-modal; Back and edge swipe return to the channel; Channels → Floor; composer border `rgb(54,59,65)` → `rgb(234,237,243)` on focus; GIF sheet 398px (half) → 637px (80%) by the handle and with the keyboard, tiles 171×171 at 17 and 196; Back closes it.

**APK.** `s2-r6-floor-d.apk` sha256 `fb686dbe5ece488ad82034c58155084e123a5dd35b43dd3b13e7c74c22ade088`, in place; account 30, 5 drafts / 0 actions: two Aesthetics comment drafts older than the 7-day recovery TTL expired on the first cold start; journal exact across the following installs.

**Owner verdict.** Refined in 5.2 the same day.

### 5.2 Channel Hub: a thinner channel row, image previews, several images per message (24 Oct)

**Ask.** "The channels/people/material/reference container, make it thinner height wise and each section, when highlighted that container should have more padding on the sides but not enough to collide with the other ones." The input: "add image previews like in rora main and it should also be the same in look into, and also multi image selections as long as it doesnt surpass the limits". Asked how many, the owner chose "Up to 5 in one message", as in Main DMs.

**Change.**
- Channel row: 51 → 39px (32px pages, each still a 44px tap through `::before`); labels 11px as in Main's hub tabs, so the open page's pill has 11–12px either side and stays 11px clear of the next label.
- Previews: the send controller keeps a local `blob:` URL per picked image (released on remove, replace and settle; never a server URL), and the composer shows Main's 104px tile: the picture, the upload bar along the bottom clear of the ×, a 32px rose × in the corner (44px tap), Retry centred, the error under the tile. PDFs and text files keep the name chip. Look Into already uses Main's composer, so it already previews.
- Several images: the Android side is built behind `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles` (`main/messages/lib/channelHubAttachmentRelease.js`, 1 until the server takes five; `attachmentRelease.js` is legal-bound and untouched). Once released: up to five picks in one send identity, each staged in its own slot (never reused within a send), previews in a row that scrolls sideways, one message carrying every attachment in order, a two-column grid in the message list, Look Into channel replies the same, and "Up to N attachments per message; X left out." when a pick is clipped. At 1 everything behaves as before (a new pick replaces the attachment; the file input is single).
- Server contract for the five: `docs/reports/verse-batch6/stage2/contract-channel-hub-multi-attachment.md` (stage slot 0–15, message ordinal 0–4, the two CHECKs, `apply_channel_hub_message_send` taking a stage list, receipts). Its migration replaces the send function with a `DROP FUNCTION`: the owner's gate. Not posted: the relay is paused.

**Checks.** Freeze 9603/9603, CP contract 18/18, bundle guard 0 findings; platform 248/249 and contracts 349/364, failures identical to the baseline; Channel Hub contracts 43/43 with the new `reliableMultiAttachment.contract.mjs` 7/7 (at a limit of five, plus the released hold at one). On the A16 (MY HANGOUT SPOT): row 39px, highlight 11–12px either side, the neighbour label 11px clear; a probe tile in the composer 104×104 with the × at the corner and the bar clear of it, three probe tiles at x 12/122/232 in a sideways row; the file input single at the released limit. No file was picked from the owner's account (a pick uploads at once).

**APK.** `s2-r7-multi.apk` sha256 `4fccba0637058f64f6ea2e692c6a681802cea4efe80d3a4e7193d8c3f8d5f1c0`, in place; account 30, 6 drafts / 0 actions (the owner's own new #general draft kept, never sent), journal exact.

**Owner verdict.** Accepted by moving on to Channel Hub message fixes.
