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

## Round 6

### 6.1 Channel Hub: a sent picture leaves the composer; every message has its menu (24 Oct)

**Ask.** For every Channel Hub Verse: "When sending an image, make sure that the preview doesnt just remain there even after being sent", "each message is supposed to have its own ellipsis, the image doesnt, where the user could copy, reply or save a sent image into their gallery", and the ellipsis "too big, reduce it ... to fit inside the highlight shell of each message, make sure its a vertical ellipsis too and that its centered within the message itself".

**Change.**
- Sent picture: the controller releases a picture's local preview the moment the server's receipt commits it, and the composer shows only attachments that are not yet sent (`SwitchboardComposerFrame.jsx`; the committed record stays in the controller's view model, as the R4B contract states).
- Menu on every message (`SwitchboardMessageList.jsx`, all layouts through `ChannelHubPhone`): Reply (where the member can post), Copy text (when there is text), Save image / Save file for each attachment, and the sender's Edit and Delete. Save goes through the attachment's own byte route (`/verses/:id/channel-hub/messages/:m/attachments/:a/content`, which repeats the access check on every read) into Main's export ("Share or save a copy"). Reply sets the composer's reply target, which the reliable send already carries; the composer shows "Replying to {name} · {words or Photo}" with a cancel, the keyboard comes up, and a reply names what it answers above its words (the stage carries `replyTo` from the chat runtime, named from the message itself when it is in view). A reply swipes left, as in Rora's phone DMs (a swipe right is Back).
- Ellipsis: Main's vertical ellipsis (`triggerIcon="vertical"`), a 24px circle with a 44px tap, centred on the message's height, 5px inside the highlight's right edge; the message keeps a 34px lane so its words never run under it.

**Checks.** On the A16 (Another Lay #general, account 30): "What's happening" row 32px, trigger 24×24 at its centre (offset 0), 5px inside; the "Yes" + picture row 239px, trigger centred (offset 1px), 6px right of the picture; menus: text "Reply, Copy text, Edit message, Delete message", picture "Reply, Copy text, Save image, Delete message"; Back closes the menu and stays in the channel; Reply → "Replying to hack3r · Yes", keyboard up, composer focused; Cancel reply restores the empty draft (text 0, no reply target; its revision counter rose, its content did not change); Save image → "Export attachment · 60.jpg · Share or save a copy" → Android's share sheet (Quick Share, Photos upload, Bluetooth, Gmail, Messages), backed out with nothing chosen. Nothing was sent. New `stageAdapterReply.contract.mjs` 4/4 and a released-preview case in `reliableMultiAttachment.contract.mjs` (8/8); Channel Hub contracts 44/44.

**Open.** A direct "save to the phone's Gallery" needs a native MediaStore / Photos write on Android and the iPhone; Main's own Save image uses the same export today. Owner's call.

**APK.** `s2-r8-showcase-c.apk` sha256 `1767a48c2b2c5796d2627f14547ec27219ab9e2c2b2530e38e9bbec095e7dac7`, in place; account 30, 1 draft / 0 actions (the six drafts of the morning were gone before the round's first install), journal exact across every install.

**Owner verdict.** "Good" (24 Oct), moving on to Showcase fixes.

### 6.2 Showcase: section bars, the empty home, Featured Work, the work view (24 Oct)

**Ask.** In the Artwork Verse (Home Rail): the section panel "add gaps between them and increase their border radius and ... the icons are centered inside each cleanly"; the home's "empty state the same as the other sections"; on a work, the discussion "within the half overlay like how reader does it", the "huge share button" moved "to the right of the work title ... circular", the work expanded "to fill up that remaining empty space and also 100% width in respect to its frame", a comment button and a "full button (the diagonal arrow icon)" beside it showing "the full work on the screen and everything else is black"; on the home the featured work at "100% full width within its container" and the container "100% width end to end", the title above it replaced with "Featured Work", centred, cursive. The same logic in the other Showcase layouts; in anShow (Catalogue Cabinet) the "index and filters thing ... remove it entirely".

**Change.**
- Section bars (phone): Home Rail's tiles and Cabinet's tabs 44px high, 8px apart, 14px corners, the icon centred in each (`justify-content: center`; the Home Rail icon sat 6px high, Cabinet's at the tile's left). Cabinet's phone strip has no Index & filters button (tablets keep it); a series still opens from Series. Scroll owners no longer keep a 9px scrollbar gutter.
- Empty home: each layout's own board, the one its other pages show (Home Rail `ShowcaseCollectionEmpty`, Promenade and Cabinet `ShowcaseEmptyBoard`); the `.sw-empty` card's wash follows the Verse's colours (`--elev` → `--panel`) instead of a fixed dark grey.
- Featured Work: when the wall has a featured work, the heading above it reads "Featured Work", centred, in Playwrite IS (bundled; Courgette, then the system's cursive, as fallbacks), and the wall's statement follows the work; the lead work runs edge to edge at the picture's own height (its plaque keeps the 16px margin); the plaque's "Featured work" label is dropped under that heading. "All works" is a 44px circle.
- Work view (all layouts): no box above the work; the picture fills its frame (no alcove, matte or border; 6px corners); the title row carries 36px circles (44px taps) for Share, the discussion and Full; the discussion is Main's bottom sheet, as in Reader ("{Verse} discussion board", half height, the handle lifts it, the composer along its foot), in Showcase's colours; Full shows the work on black over the whole screen with a close circle, Back or Escape closes it and focus returns to Full. The owner's Manage work moved to a circle in the Verse header (as Reader's work options). Cabinet's "Inspection desk" bar is hidden on phones. While the sheet or the full view is open, the page that holds them rises above the section bar (`.sw-pad`'s own z-index 1 had put the sheet under the bar), and the stage's entry motion no longer keeps a transform.

**Checks.** On the A16 (account 30): caser home "Featured Work" 30px Playwrite IS, centred; lead 384×384 from x 0; Home Rail tiles x 12/86/159/233/306, 66×44, 14px, icon offset 0/0; work: picture 352×352, circles Share/discussion/Full at the row's right end; sheet 384×398 at the bottom over the bar, textarea on top (hit test) 299×44, one line; Full 384×832 black, picture 384×384 centred, close 44px, focus on close, Back closes, focus back on Full. Artwork home: the empty card as Works/Series. anShow: strip without the funnel, five 66px tabs, icons centred; record rules straight; work view without the desk bar, Share and discussion at the right (the work's image is reported unavailable by the server, as before this round, so no Full). No Verse on the phone uses Promenade. Freeze 9603/9603, CP contract 18/18, bundle guard 0 findings; platform 248/249 and contracts 349/364, failures identical to the baseline.

**APK.** `s2-r8-showcase-c.apk` sha256 `1767a48c2b2c5796d2627f14547ec27219ab9e2c2b2530e38e9bbec095e7dac7`, in place; account 30, 1 draft / 0 actions (the six drafts of the morning were gone before the round's first install), journal exact across every install.

**Owner verdict.** "Good" (24 Oct), with a further Showcase list (Round 7).

## Round 7

### 7.1 Showcase: titles, the works slideshow, anShow's catalogue and swipe, Full zoom, a series (25 Oct)

**Ask.** caser (Home Rail, shared by Artwork): "The featured work title, its too big so reduce its size to match the others"; the Verse title in the header "lets increase it as well, same as the other three recipies"; the Works page's "{username} works title" too big, "causing a scroll"; on the slideshow "the story is also overlayed ... remove that"; "put the < and > buttons ontop of the slide show ... center them and give them a dark background ... circular and transparent, make sure the works page doesnt scroll at all please and same thing for series if its also horizontal". anShow (Cabinet): "the anShow title above catalouge title be replaced to say catalouge and then the catalouge title below ... gets removed"; "allow for swiping left and right to switch sections". "center the empty states in the half overlays in all three recipies"; "find out why the showcase anShow verse dont display the work images"; "create a series and see how it renders and ... fix anything that comes of as a defect such as misAlignmment, clipping"; "add zooming of image when user views a work in full mode and add full mode to all showcase layouts".

**Change.**
- Header titles: every Verse header names its Verse at 28px (Showcase and Channel Hub were 23px, Reader 19px, Ink Archive 25px).
- Home Rail: "Featured Work" 22px, the size of "Works" and "Series", still centred script. The open section's tile is outlined in the Verse's accent (the tick riding on the tile's top edge is gone). Destination titles 28px (were 40px).
- Works and Series slideshows (Home Rail, `presentation/ShowcaseReel.jsx`): on a phone one slide at a time, in the wall's order, filling the height its heading leaves, so the page holds still; < and > are 44px dark glass circles (`rgba(0,0,0,.46)`, blur, white hairline) at the slide's middle, 10px inside its edges, stepping one slide; a circle goes at its end; no scrollbar. The slide carries no Story (it is on the work). The Series page is headed once.
- Promenade (no Verse uses it yet): its works row and rooms row get the same circles; a work fills the room's width and the page holds still; "All rooms" is as wide as its words.
- Cabinet (anShow): the phone home is headed "Catalogue" once (the Verse header names the Verse). A sideways swipe moves between the strip's sections (`useShowcaseSectionSwipe.js`, on Main's inbox gesture: vertical starts scroll, the 32px edges stay the phone's Back, sideways-scrolling things keep their swipe, nothing under an open sheet). On a phone an opened series is its own page, its works under its name (it used to stay on "Series groups" with only a filter set); the other groups keep their count instead of reading "medium unrecorded".
- Discussion sheets (Showcase and Reader): an empty board's words sit in the sheet's middle. Channel Hub's side pages are full pages whose empty words were already centred.
- Full (every layout; the shared work view): pinch from 1× to 5× about the fingers, one finger moves a zoomed work up to its edges, a double tap zooms to 2.5× at the tap or back out (`useShowcaseFullZoom.js`). Full appears wherever the work has a picture; anShow's two works have none to show (below).

**anShow's pictures.** Both works (3485, 3486, posted 24 Oct 18:01 and 18:03) carry a stored cover, but the server's image check (`describeDelegatedImages`) returns nothing for them, so the wall projects `unavailable / media_unavailable`; caser's work posted at 17:47 the same way shows. The check returns a cover only when it is this Verse's, an image, under the Showcase authority, active and `clean`; a new upload is stored `removed` with a pending media-safety marker and turns `clean` when screening releases it (`resourceMediaAdmission.js`). The likeliest state is that screening has not released these two (held or refused). Not confirmed: this laptop's backend credentials are stale (the project host no longer resolves) and account 30 is not anShow's owner. Owner's call; nothing was released or changed.

**A series.** Account 30 cannot publish in these Verses, so the series was rendered from the Showcase test fixture (two "Tidewrack" works and one "Long Horizons") at the A16's 384×832 in all three layouts. Defects found and fixed: Cabinet's opened series showed no works; Cabinet's groups degraded to "medium unrecorded" under a filter and named the filter three times; Promenade's rows had no sign of more and its "All rooms" pill ran across the page; Home Rail's Series page repeated its heading.

**Checks.** On the A16 (account 30): caser header 28px, "Featured Work" 22px (Works 22px); Works page 635/635 (no scroll), slide 352×484, > at 314,444 44×44, Next → scrollLeft 368 and only < left, Previous → 0; Story hidden. anShow: one h1 "Catalogue"; swipes left → Works → Series, right → Works, a vertical drag stays. Another Lay header 28px; MY LIBLARY header 28px. caser Duos discussion sheet: "No responses yet." centred (sheet body 515–732, words 610–632). Full: native double tap → 2.5× (960×720), drag → 176px, double tap → 1×, Back closes, focus on Full. Fixture probe (Playwright, 384×832): Home Rail series/works/opened series 718/718, Promenade 722/722; a pinch 60→240px → 4×, a one-finger pan −80px, double taps 1×/2.5×. Freeze 9603/9603, CP contract 18/18, bundle guard 0 findings; platform 248/249 and contracts 349/364, failures identical to the baseline; Showcase tests 14/14 and the new `verse-b6-showcase-fullzoom.test.mjs` 2/2.

**APK.** `s2-r9c.apk` sha256 `e37d9d12580982d3b0a4ca95086a9af3bddbbbc05bd6a99d7dcf4ff44f43252a`, in place; account 30, 1 draft, journal `8c5d3f23…` exact across every install.

**Owner verdict.** Moved on to the Exhibition Promenade (25 Oct), which accepts the round.

### 7.2 The Exhibition Promenade on the phone ("shower"), and a < in every Verse header (25 Oct)

**Ask.** In shower (Exhibition Promenade): its menu "uses the half overlay ... a lower grade half overlay so switch it to the one used by comments and discussions where u can swipe down and extend it and takes full width"; the "now showing x" bar "make that entire bar clickable ... isolate the bar, make it look like an island, like how roras section island navbar looks like ... if im on series it says now showing series and if works then it says works ... with its icon instead of that floor icon"; in Works "remove the filter option to see a series ... the only place series and works gets viewed together is in the wall section"; Series "should always show the rooms of work page first ... remove the walk every work button"; an opened series without "filter by series", "all the works in that series scrolling sideways like the other showcase layout", each work's container adapting to the image "but width is always 100%", "move the all rooms button to the top navbar, match its height to that of the command button"; in the sheet remove the series rooms and the Press Kit button at the base, the Artist button on the left with "the actual pfp of the owner", Share wall to its right, the close × "circular and centered", the title "{verseName} sections"; an unavailable image on the wall "a container that is the size of said image, full width"; and "a global rule where in the header, add the < as a back button".

**Change.**
- Sections (Promenade, phone): Rora's bottom sheet (`MobileBottomSheet`, as the discussion board: half height, the handle lifts it to full, a swipe down closes it), titled "{Verse} sections" in the Verse's font, a 44px round ×; the five sections in two columns; at its foot Artist with the artist's picture (or initial), then Share wall (and New work for a publisher). No series chips, no Press Kit button.
- The island (Promenade, phone): the whole bar is one 340px pill (Main's dock: 999px corners, hairline, glass, shadow), "Now showing {section}" with that section's icon in an accent circle.
- Series filter (every Showcase layout on a phone): changing section clears it (the host's `goSection`, replacing the history entry), so Works is every work and Series opens on its index; Works has no series chips (Promenade and Home Rail); an opened Promenade series has no "Filtered by series" bar; "Walk every work" is gone on the phone.
- Promenade rows: each work's frame is the full width at the work's own shape (`--sp-ar`), giving way only when the room is too short; the < > circles sit at the middle of the shown work's picture and re-measure when the row's works change (a single work showed a > before).
- Header (Showcase, all layouts): a bare < (28px chevron, 36×44) before the Verse title on every page but the home, the same step as Back and the edge swipe; in a Promenade series room an "All rooms" pill (44px, the Command Panel button's height) before the Command Panel button. The same < on Reader's rooms, Saved, References and Curator (Reading Room/Broadsheet and Ink Archive; it was only on a work) and on Channel Hub's channel, its pages and search.
- Wall: a lead whose picture is unavailable keeps a full-width frame at the work's shape (1.28:1 when its size is unknown), its words centred.
- Fixes found on the way: the discussion sheets (Showcase and Reader) handed the focus helper a ref where it expects a function, so closing a sheet threw and focus never returned to the comment button; a plaque with no medium or year began with a separator.

**Checks.** On the A16 (account 30, shower): wall lead 384×300 (unavailable), island 340×56 at x 22, "Sections, now showing Wall"; a tap on the island's words opens the sheet (384×398 at 434), "shower sections", × 44px round, Artist with the artist's picture, Share wall; the handle drags it to full (top 36, 796px), back to half, a swipe down closes it; Series → rooms page (no Walk every work), Pro → header `<` · shower · All rooms (44px, beside the 44px Command button) · `>_`, no filter bar, no step circle for its single work, frame 352×275; < → rooms; Works → `?sw=works`, no chips, frames 352×275 and 352×241, Next → Previous only, a tap opens work 2898. Another Lay: `<` in the channel, → floor without `<`. MY LIBLARY: Saved shows `<`, → home without it. Fixture probe (Playwright, 384×832, Promenade): the filter clears on every section change, frames 198/464/352px high by shape. Freeze 9603/9603, CP contract 18/18, bundle guard 0 findings; platform 248/249 and contracts 349/364, failures identical to the baseline; Showcase tests 16/16; Channel Hub contracts 44/44.

**Observed.** shower's "The base" (posted after 24 Oct 18:00) is withheld like anShow's two works; caser's 17:47 upload is the last Showcase picture that shows. Server-side (media screening), for the server round.

**APK.** `s2-r10b.apk` sha256 `30cc6af7af22c073f6db416e8e2fcdb482f8953f50dabe971781cbf4aa497ceb`, in place; account 30, 1 draft, journal `8c5d3f23…` exact.

**Owner verdict.** Moved on to the Command Panel investigation (25 Oct), which accepts the round.

## Command Panel increment 1 (26 Oct UTC / 25 Oct laptop)

Coordinator critique folded into the connected CP02 prototype and CP03 foundation; server fb33769f freeze9603 consumed. Product3fdf8f52c (source tree11ad77ca), ordinary APK770578d2f2a258984bb8a2e297a1fd8f8d604c6fd496361639dc951958e5f142 installed in place. Account30,0drafts/0actions,journal/localStorage/session/pushcookie exact; XSRFcookie rotated. Separate final fixture383238e1 supplies native keyboard/scroll/Save/Back/picker/refusal/report/Health proof. 58/58 focused,64browserrenders,152ordinaryassetsmatch,fixtureabsent. Raw Windows harness/packaging failures retained in the round report; none renamed PASS. Design gate pending; iMac/server review next; no page-family implementation or owner verdict.

Report: android/cp-increment1-round.md; receipt: android/cp-increment1-round-evidence/android-install-receipt.json. MAIN UI TOUCHED: owner Q13 carried, no new Main edit.
## Command Panel S2-16 DESIGN GATE successor (26 Oct 2026)

Product b16802ddcc166d87b9437ee0cd01766fa0a7ca68 on server55927c6a, base715df451. RC-REC-01 final-author attribution and CP02-IOS-02 review composition corrected. 130/130 focused; freeze9603/9603. Ordinary APK962dbcacbe1a902fdbc46dba60d7d52a24356f79f852f3dedca402a902e11153 installed in place08:06Z. Account30/session/push/localStorage/journal exact; zero drafts/actions; normalXSRF rotation. Native first-focus200,edge/dirtyBack,recovery/noresend,namedreceipt,reportcontext and ordinarysinglefocusring proof. Owner acceptance:none; independent delta review/designgatepending. Report android/cp-inc1-s2-16.md; receipt android/cp-inc1-s2-16-evidence/android-install-receipt.json.

## Command Panel UX round 1: the member view (27 Oct 2026, realtime, laptop)

Branch `android/verse-b6-s2-ux` from `5a7e2c87` (the R2 client). The laptop session is the temporary client writer (directive #157); the iPhone gets this through the relay at the end of the track.

**Ask (owner, caser as the example, global).** Header reads Command Panel/{section}; each page's own subtitle moves to the top with the Verse's name ("{Verse} Resources", "{Verse} Overview", "{Verse} Members", "{Verse} About Page"); no visible Back inside pages (swipe back); the People refresh animates and confirms. Resources: the three filters become one circular filter button inside the search field opening a Verse-coloured overlay (button and chosen filter lit); "Shared resources available in this Verse" becomes a subtitle with a circular info button opening a centred overlay; a resource's page starts with its own title. People: member pictures in the list; a member's page has picture and name side by side, the role in grey, the bio below, a "Member actions" group with Report member, and no Settings block (nor on the People page). About: only the Verse and Your access (no Verse profile); the Report section gains Report this Verse.

**Change.**
- Header: `Command Panel` on the index, `Command Panel/{section}` inside (19px, 16px and two lines for long names).
- Subtitles: task pages take `verseScoped` (CommandTaskPage prefixes the Verse's name); pages without one use the section headline as "{Verse} {page}" in the page-title type; the headline hides when the page begins with its own title. Visible task-page Back hidden on the phone (native Back and the edge swipe unchanged; every such page registers `useCommandPageBack`).
- `CommandRefreshButton`: the icon turns (at least 650 ms) and a confirmation says "Members refreshed".
- Found and fixed: Rora's confirmation pill (z 12000) sat under Verse overlays (z 99999), so no confirmation raised inside the phone Command Panel was ever visible; lifted only while a Verse overlay is open (Main's layering unchanged).
- Resources: filter pills in a Verse-coloured sheet (Type, Visibility, Status; Clear filters); the info notes in a centred overlay; the read-only line is a subtitle with its 44px circular info button beside it.
- People: 48px pictures in rows, 56px on a member's page; a picture that fails to load falls back to the default avatar (the members route returns a stale legacy storage path for some members: a server item); your own row uses your Verse profile picture. The empty "Settings" block is not drawn, and section controls hide while a member's page is open.
- About: Verse identity + Your access only. Report: a recipe's verse-report command (Showcase "Report this wall", Reader "Report this archive", Hub "Report this verse") reads "Report this Verse" with "Flag this shared space for review."; a single group drops its label; the recipe source letter is hidden on the phone.

**Checks.** Freeze 9813/9813 unchanged (no regeneration: the new logic sits outside the frozen destination bodies' imported calls); lint clean. On the A16 (account 30): caser and HANGOUT member panels, every page's header/subtitle/back read back; resource page, member page, filter sheet (choice lit, button lit while a filter is on, cleared), info overlay centred, refresh turn + "Members refreshed" pill captured; headline x = card x (18).

**APK.** `s2-ux1e.apk` sha256 `8ddcf534b1d1be11258189e48d4a7ecc70db463da2707b37df987d4ed4ae4ef8`, in place; account 30, 4 drafts, journal `54b653cb…` exact.

## Command Panel UX round 2: owner and member views (27 Oct 2026, realtime, laptop)

On `android/verse-b6-s2-ux` after round 1 (`e73137ef`). The owner's 23-item list (BroadR owner; HANGOUT and caser member) is done except Moderation (owner: no change). Two items are implemented but not exercised because the test Verses have no data for them: the member list's 5-row cap and the resource row chevron.

**Change.**
- Member "Report" is now "Settings": Channel access, Pinned, Report, and Leave last as a plain row.
- Panel sheets (report, request, pinned) wear the panel and fill the screen. Cancel, ×, Close and native Back return to the page that opened them, every time.
- Channel pickers on request access and channel reports.
- Owner pages carry section and group icons.
- Refresh opposite the title on Overview, Insights and Health. The History window uses a filter pill.
- Charts on one scale over the drawn fields, with green and red bars, deltas, Year metadata and 10/23 dates.
- Resources "+ Add" overlay.
- Inline Danger zone ("Archive BroadR").
- Members by power, with Roles on its own page.
- Design aligned with the other pages.

**Checks.** Freeze 9813/9813 unchanged; lint shows no errors. Resource, reporting and pack contracts pass. One pre-existing copy mismatch remains in `verseResources.contract.mjs`, from 67587ac92. The A16 walk covered every listed page.

**APK.** `s2-ux2k.apk` sha256 `484a9794d83692c09a51b3efd60b481fa670724b335522f977d18553f2f52aaf`, in place; account 30, 4 drafts, journal `54b653cb…` exact.

Report: android/cp-ux-round2.md; receipt: android/cp-ux-round2-evidence/android-install-receipt.json.
