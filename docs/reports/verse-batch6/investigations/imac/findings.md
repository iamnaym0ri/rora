# Reader on phones — findings

Base `ce477fc6` (= R3 Reader code). Evidence folder: `evidence/` (captures, `measurements.ndjson`, annotated boards `evidence/annotated/A1–A6`). Browser evidence is Chromium mobile emulation (390×844 unless stated; also 414×896, 375×667, 360×780) and desktop WebKit; it does not certify native keyboard, safe areas, Back gestures or touch physics.

**Classes:** **OBS** observed in the browser harness · **SRC** source-supported defect · **DEV** previously observed on a physical device (attributed) · **HYP** hypothesis needing reproduction · **DES** design critique · **UNV** unavailable evidence.
**Priority:** P0 blocks the core task · P1 major, shapes the redesign · P2 moderate · P3 polish.
**Responsibility:** SM shared mobile infra · SV shared Verse runtime · RD Reader (all layouts) · L1/L2/L3 one layout · CC contract/config · X cross-lane.

## What blocks a meaningful redesign vs later polish

Blocking (must be decided or built first, because every screen depends on them): **R-01** position loss, **R-02** exit/Back model, **R-03** floating launcher, **R-04** safe areas, **R-07** reading model (needs an owner decision), **R-08/R-11** action placement. Everything in Identity/Copy, most State items and all P3s are later polish that rides on the new frame.

---

## A. Structure and navigation

### R-01 · Collection → work → Back loses the reader's place, both ways — OBS · P1 · all layouts · RD
- **Repro:** archive at 390×844, scroll to the 15th work (list `scrollTop` 3,791–5,708), open it, press the work's Back.
- **Actual:** the work opens at the list's old offset (`scrollTop` 560 / 566 / 631 for Ink / Room / Broad): title, Back and page turner are above the screen and the first visible line is clipped under the chrome. After Back the list is at `scrollTop` 0 and the opened row is not on screen (`targetRowVisibleAfterBack: false`, all three).
- **Expected:** a work opens at its title; Back returns to the same list position with the row visible.
- **Evidence:** `measurements.ndjson` kind `journey-deep-work`; captures `*-p390-member-10/11/15-*`; board `annotated/A2-open-work-from-deep-list.png`.
- **Cause (source):** `openWork`/`closeWork` only write the URL and swap state (`reader/useReaderRuntime.js:418-428`); every root renders the work inside the same `.rd-scroll` that held the list (`roots/ReaderInkArchiveRoot.jsx:372-388, 414`; same in the other roots); there is no scroll save/restore anywhere in `blocks/features/reader/` (only the skip-link `scrollIntoView`). `ReaderView.jsx:151` also resets the page to 1 whenever a work is reopened.
- **Change:** a work is a destination with its own scroll context; per-history-entry scroll memory for lists; restore and focus the originating row on Back.
- **Acceptance:** the investigation spec's deep-work journey reports open `scrollTop` 0 with the title in view and after-Back position within 4px with the row visible, in all three layouts; repeated on iPhone and Android.

### R-02 · Leaving the Verse is only possible through an unlabeled floating control; Back is sealed — OBS + SRC · P1 · SV
- **Observed:** three browser Back presses from a work walk work → topic → archive and then stop; the Reader stays mounted (`journey-history`).
- **Source:** a self-Verse parks a history guard and re-parks it on every unstamped `popstate` (`verseNav.jsx:980-1034`); the launcher is deliberately the only way out (`selfVerseCommandLauncher.jsx:61-80`), and "Exit Verse" lives in the Command Panel header (`commandPanelBlock.jsx:805-818, 888-897`). iOS has no system Back and the in-app swipe-back (`main/mobile/swipeGestures.js`) is registered only by Main screens, so on iPhone the puck is the only exit. The puck is icon-only (sliders for members, `>_` for owners).
- **Change:** a visible leading "‹ Rora" control in the Verse phone bar at the Verse root; Back inside the Verse pops the Verse's own stack. Hardware/browser Back at the Verse root exits to Main — owner decision Q2, accepted 2026-10-18 (see `handoff.md` §7).
- **Acceptance:** from any Reader destination a first-time user can reach Main in one visible tap from the root and by repeated Back from depth; no accidental exit from a dirty draft.

### R-03 · The floating Command puck covers content and controls; each layout patches around it — OBS · P1 · SV + RD
- **Observed:** at 390 the puck (44px, `top: safe+64px; right: 12px`) sits on Ink's "Curator"/"Profile" section pills and, while reading, on body text and the deck in Reading Room and Broadsheet (`underPuck` in `journey-deep-work`); it overlaps the Broadsheet index-sheet header and stays visible and clickable above Reader dialog scrims (z-index 220 vs `.rd-note-scrim` 41; `ReaderDialog` only inerts siblings inside `.rd`). Boards A1, A3, A5.
- **Source:** `selfVerseCommandLauncher.css:240-258`; per-layout reserves `verse-reader-ink-archive.css:36-45, 273-275`, `verse-reader-reading-room.css:262-271, 341-352`, `verse-reader-broadsheet.css:32-41, 428-439` (each comment records a previous collision). The puck is draggable and its position is stored globally (`selfVerseCommandLauncher.jsx:31-32`), so a moved puck lands anywhere.
- **Change:** the launcher becomes a slot in the Verse phone bar (trailing control) for recipes that adopt the frame; the floating puck remains only as a fallback for unmigrated recipes; it is inert and hidden while a Reader modal is open.
- **Acceptance:** no Reader element intersects the launcher at any scroll position; launcher not reachable while a Reader dialog is open (pointer, keyboard, screen reader).

### R-04 · Reader chrome ignores safe areas — DEV + SRC · P1 · SV/RD
- **Device (attributed):** iPhone, 2026-10-05: "Reader's title draws under the status bar clock" (`docs/reports/phase8b-main-acceptance-ios-followup-2026-10-05.md:26`; `phase8b-product-readiness-android-2026-10-05-evidence/verse-inventory.md` §8 R3/R4). Still true at this base.
- **Source:** the only top inset in Reader CSS is the Focus bar (`verse-reader.css:1478`); the Reading Room dock has `padding: 9px 12px` with no bottom inset (`verse-reader-reading-room.css:290-294`); `.rd-toast` is fixed at `bottom: 24px` (`verse-reader.css:1248`). Native builds use `viewport-fit=cover` (`vite.mobile.config.mjs:42-46`), `ios.contentInset: 'never'` (`capacitor.config.ts`) and edge-to-edge Android WebView ≥140 (`MainActivity.java:116-160`).
- **HYP:** the dock and toasts sit under the iPhone home indicator / Android gesture bar.
- **Change:** the frame owns insets (bar `padding-top: safe-top`; dock/action/save bars `padding-bottom: safe-bottom`; toasts above bars).
- **Acceptance:** device captures on iPhone (notch/Dynamic Island class) and Android gesture navigation, both orientations the app supports (portrait only today).

### R-05 · Ink Archive chrome takes 151–155px permanently and hides two sections — OBS · P2 · L1
- Three stacked rows (title / actions / scrolling section pills) outside the scroller, 18% of a 390×844 screen, 23% at 375×667. "Curator" and "Profile" are off-screen behind the puck with no scroll cue (`ink-a360/p375-member-01-arrival`). Member chrome shows a lone "Share" row; owner chrome adds "New work". It is the only layout without an index sheet. Source `verse-reader-ink-archive.css:273-305`.
- **Change:** in the shared frame, one 52px bar plus one 36–44px section row that can collapse on scroll.

### R-06 · Back has several meanings — OBS + SRC · P2 · RD/SV
- Each topic chip tap pushes a history entry (`setTopic` → `applyUrl` push; URLs in `journey-history`), so Back walks back through filter taps. Compose/edit has no history entry, so Back from a dirty composer becomes a `popstate` that the runtime then guards (`useReaderRuntime.js:359-383`).
- Opening/closing the Command Panel rewrites the current entry with a router `replace` and **removes Reader's `__readerSemanticV1` stamp** (OBS: `stampBefore` has it, `stampAfter` does not; `journey-panel-back`). Back *onto* that unstamped entry did **not** exit in the harness (`journey-unstamped-back`: Reader stayed, work reopened), so the feared exit is **HYP** for native/with-Main-origin only.
- One Back press closes the whole Command Panel from any depth (`Verse.jsx:509` one dismiss layer; `useDismissLayer`), losing unsaved panel forms (SRC).
- **Change:** filters replace; destinations push; sheets/dialogs are dismiss layers; the panel is a stack of pages with its own Back.

## B. Reading

### R-07 · The phone reading model is a fixed-height desktop "page" inside a vertical scroller — OBS · P1 · RD — **owner decision Q1 accepted 2026-10-18: continuous column on phones, paging only in Focus**
- **Observed (390×844):** the work body is a 523px box (`clamp(400px, 62vh, 620px)`, `verse-reader.css:1576`) with `overflow: hidden` and horizontal pages (`:1406-1432`); a 14-paragraph work is "Page 1 of 19"; ~31 characters per line. At the top of a work the first text line is 527–692px down (owner Ink: 648px) and the page box ends 207–371px below the screen. The page turner sits in the header above the page (`ReaderView.jsx:475-494`), so after reading to the bottom of a page the reader must scroll back up or discover the swipe. A vertical swipe scrolls the archive, not the text (`touch-action: pan-y`, `:1431`), which also removes pinch-zoom on the text.
- **Focus mode is worse on a phone:** a 189px sticky toolbar (3 rows), a 709px page box taller than the remaining screen, 26 chars/line (`focus` records; `room-p390-owner-23-focus`).
- **Why:** vertical scrolling is how phones read; a page box that is neither the screen nor the scroller splits one task across two axes.
- **Proposed:** phones read as one continuous vertical column; paging survives only inside Focus, where one page equals the screen (tap edges / swipe / keys), with the turner in thumb reach. Desktop keeps its document page.
- **Acceptance:** first text line within the first viewport below the work header; no nested horizontal scroll in the default reading state; Focus page height = available viewport; text-size states pass.

### R-08 · The work toolbar puts 6–9 controls on 2–3 rows before the title — OBS · P1 · RD
- Member: Back, Ink, Paper, Focus, Save, Share (106px, 2 rows). Owner adds Edit, Archive, Delete (160px, 3 rows) (`owner-reading`). Owner screens show two different Shares (archive in the chrome, work in the bar) (A3). Delete is a full-size pill beside Archive. Source `ReaderView.jsx:399-463`.
- **Proposed:** bottom action bar (Save · Share · Discuss · Focus · More); owner tools in More with Delete last and confirmed; reading preferences (Ink/Paper, text size) behind "Aa".

### R-09 · Two Back controls and four Back labels — OBS · P2 · L3/RD
- Broadsheet shows the ribbon "Back" and the reader bar "Back to the edition" together (`broad-p390-member-14-work-page2`). Labels: "Back to archive", "Back to the edition", "Back", "Close" (legacy modal).

### R-10 · Disabled page-turn buttons look enabled — SRC · P3 · RD
- `.rd-btn:disabled { opacity: .72 }` (`verse-reader.css:1149`) on "Previous page" at page 1.

## C. Collection and owner density

### R-11 · Work rows are 302–438px tall; only the title opens; owners get six pills per row — OBS · P1 · RD
- Row heights at 390: Ink 386 (owner 438), Room 325 (377), Broad 302 (354) (`arrival` records). Ink keeps `min-height: 232px; padding: 38px 2px` on phones (`verse-reader-ink-archive.css:209`). Only `.rd-work-open` (the title) is a control (`parts/ReaderParts.jsx:296-298`). Owner rows: Edit · Feature · Archive · Delete · Save · Share (`ReaderParts.jsx:313-367`; board A4) — 36 Delete buttons in a 36-work archive.
- **Proposed:** a compact row (~110–150px) whose whole body opens the work; owner actions behind one "⋯" per row.

### R-12 · Ink Archive arrival shows no work in the first screen — OBS · P2 · L1
- First work at 1,519px (member) / 1,845px (owner) in a 693px scroller; the first screen is masthead + a curator card with a 104px avatar, "Share archive" and four "… loaded" stat tiles (board A1). Reading Room: first work 702px. Broadsheet: lead at 0, catalogue at 1,181px.

### R-13 · The three layouts converge into the same list below the first screen — DES · P2 · RD
- Past the first ~1,000px all three render the same `ReaderWorkRow` stack (`*-p390-member-10-list-deep`). Broadsheet's "dense catalogue" is one column of the same tall rows (`ReaderBroadsheetRoot.jsx:82`).

## D. Identity and copy

### R-14 · Implementation and designer language shown to readers — OBS · P2 · RD/L1–L3
| Visible text | Where | Source |
| --- | --- | --- |
| "36 works loaded · 7 topics loaded · 4 references loaded", "Counting works…", stat tiles "WORKS LOADED"/"FEATURED LOADED" | Ink/Room mast line, curator card | `ReaderInkArchiveRoot.jsx:216-219`, `ReaderReadingRoomRoot.jsx:236-238`, `parts/ReaderParts.jsx:516` (and siblings) |
| "Archive identity" kicker | Room | `ReaderReadingRoomRoot.jsx:226` |
| "Featured and Works are parallel shelves in this room — the catalogue is never below the fold of a promoted work." | Room, every arrival | `ReaderReadingRoomRoot.jsx:293-295` (and false at 375×667) |
| "Draft protected — the ribbon, the catalogue index and browser Back all ask before discarding." | Broadsheet composer (Reading Room has a sibling at :379) | `ReaderBroadsheetRoot.jsx:444` |
| "Access remains governed by Resource Core." | References | `ReaderInkArchiveRoot.jsx:306` and both alternatives |
| "Suggested filing · rename or ignore" shown to members | Ink empty (member) | `ReaderInkArchiveRoot.jsx:247` (also Broadsheet "Suggested desks…") |
| "1 responses" | Broadsheet "Also in this edition" | `ReaderBroadsheetRoot.jsx:275` |
| "Rora is temporarily unavailable The archive identity…" (missing stop) | Broadsheet works failure | `ReaderBroadsheetRoot.jsx:149` |

### R-15 · "Archive" means four things on one owner screen — DES · P3
Layout name (Ink Archive), home tab (Archive), soft-delete action (Archive), destination (Archived) and "Back to archive".

### R-16 · Broadsheet byline shows the curator's avatar next to the work author's name — SRC · P3 · L3
`ReaderBroadsheetRoot.jsx:211-219` uses `curator.avatar` while printing `lead.author.name`.

## E. States and feedback

### R-17 · One works failure produces three "Try again" buttons and a global modal — OBS (synthetic 503) · P2 · RD + X
- A synthetic 503 on the works endpoint shows the app-wide "Rora is temporarily unavailable" modal over two scoped failure cards (lead stage + works index), each with its own retry (`broad-p390-member-52-works-failure`). The global notice belongs to shared app infrastructure (`src/api/serviceNoticeStore.js`, B5-adjacent). **Dependency:** whether a scoped recipe GET failure should raise the global notice is a shared policy question.

### R-18 · Dialog sheets raise the keyboard on open and do not track it — SRC/HYP · P2 · RD + SM
- Identity, curator and profile dialogs autofocus an input (`parts/ReaderOverlays.jsx:62` `data-reader-autofocus`), so the keyboard appears as the sheet rises. Phone sheets size to `min(86dvh, calc(100dvh - 120px))` with no keyboard term (`verse-reader.css:1882`); no `@capacitor/keyboard`; Android strips IME insets and reports `--mobile-keyboard-inset` instead (`MainActivity.java:116-173`, `main/mobile/useKeyboardInset.js`). **HYP:** lower fields (links, favourites) sit under the keyboard on Android. **UNV:** physical keyboard behaviour.

### R-19 · Discussion composer behaviour is unverified on phones — UNV · P2 · X
- Reader discussion is `components/discussion/NativeWorkDiscussion.jsx` (MAIN-B5 territory, actively changing on `android/main-batch5`). The owner fixture showed entries with Report links but no composer; whether that is fixture capability or product was not determined. Keyboard reveal relies on `useComposerReveal.js` reading `--mobile-visible-*`. **Dependency:** B5's discussion changes must land before Reader discussion is redesigned or device-tested.

## F. Accessibility and resilience

### R-20 · Text enlargement path is fragile — SRC/HYP · P2 · RD
- Native builds disable zoom (`user-scalable=no`, `zoomEnabled: false`); iOS text size arrives as `-webkit-text-size-adjust` 85–200% (`SceneDelegate.swift:181-212`). The paged box is fixed at `62vh`, so larger text multiplies pages; the reading body also sets `touch-action: pan-y`. **UNV:** Dynamic Type / Android font scale on device; screen reader traversal.

### R-21 · Interaction details (Vercel checklist) — SRC · P3 · RD
- `transition: .14s` (implicitly `all`) ×11 in `verse-reader.css` (e.g. :341, :515, :575, :604, :698). Dates via `toLocaleDateString` (fine). No `user-scalable=no` on web; native disables zoom by design.

## G. Command Panel (presentation) — summary

Full inventory, phone IA and logic ledger: `command-panel-presentation.md`. Presentation findings that block the phone page: an overlay styled as a desktop command palette (search-first, autofocused, keyboard legend, 11 horizontally clipped tabs; board A5); one Back closes everything; keyboard-inset rules never match (`verse-channel-hub.css:6311-6326` target `.verse-surface …`, but the overlay is a sibling); Exit Verse is a header button inside it. Logic defects found (Setup non-functional for Reader, member "Report this Verse" dead-ends, custom roles fail, held uploads reported as created, shelf not refreshed) are logged there for the final phase, not fixed in the Reader slice.

## H. Cross-lane hazards (hypotheses for the owning lanes)

- **H-1** "Exit Verse" uses `navigate(…, {replace:true})` (`verseNav.jsx:2319-2333`); Verse entries remain below Main, so Android Back from Main may re-enter the Verse (`NativePlatformBridge.jsx:314`). Owner: shared Verse runtime + Android.
- **H-2** iOS: the outer WKWebView scroll is pinned only on `/main` (`ios/App/App/SceneDelegate.swift:67-90`); on `/verse/…` it stays enabled, so a focus-pan class bug like B4-R-IOS-01 may exist in Verse forms. Owner: iOS native (B5).
- **H-3** Reader's work view is reachable from Main (`main/feed/MainCommentsSheet.jsx` imports `ReaderDiscussionEntry`; `lookIntoWorkPreview.js`). Changing `ReaderView`/`ReaderDiscussionEntry` signatures affects Main. Owner: B5 Android (file overlap).

## I. What is good and must be kept

The authored identity is real and should survive every change: Cormorant Garamond identity and work titles, Spectral body with the brass drop cap, warm near-black (not flat black) and the Ink/Paper theme; Notes in the hand face; the editorial empty states ("The first leaf is still open", "Edition zero · ready for press", the reading desk); Broadsheet's lead block and its compact "Also in this edition" / "Next in the archive" rows; Reading Room's bottom dock with a live location label; folio-numbered rooms with counts; presence ("Ada and 2 others are reading"); consequence-stating confirmations; scoped failure cards; URL-addressable state; the fail-closed layout registry; one runtime above all layouts; no horizontal page overflow at any tested width.

## Independent critique (Impeccable Assessment A)

Run as an isolated sub-agent with captures and source but not these findings. Its conclusions match A–F above; its heuristic scores (basis: the captures and measurements named above, phone experience overall) were: status 3, real-world match 2, user control 2, consistency 2, error prevention 3, recognition 2, efficiency 2, minimalist design 2, error recovery 2, help 3 — **23/40**. It added R-10, R-15, R-16 and the "preserve" list in §I. Two items it raised are fixture artefacts and are **not** product findings: the member fixture shows the viewer as curator, and Broadsheet's lead count ("5 in discussion") does not match the comments the fixture returns.

Method note: Impeccable's bundled detector (`impeccable detect`) was not run (kit: text-guidance mode, no third-party scripts), so the critique's "Assessment B" is this lane's Playwright measurement ledger instead.
