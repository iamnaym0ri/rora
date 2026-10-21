# Reader mobile experience — coordinator report

Verse lane · Claude design lead · 2026-10-18 UTC. Investigation and isolated prototyping only: no product source edited, no phone touched, no deploy/env/SQL, nothing pushed.

## 0. Exact source and identities

- **Kit:** `/Users/josh/Downloads/rora-verse-claude-design-kit-2026-10-18.zip` (sha256 `8fd6406b…87e9fb`) extracted fresh to `/Users/josh/rora-verse-design/kit-2026-10-18/` — 123/123 checksums OK; nothing pre-existing to preserve.
- **Workspace:** new clone `/Users/josh/Projects/rora-verse-reader`, local branch `verse/reader-investigation` at **`ce477fc694f2805db541b2a8eec67dae869cd584`** (B5 base; differs from R3 **`410590b876cda4a004462c2a02d66b242d098b1c`** only in one report, so the Reader code examined is R3). Production R2 **`4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35`**; Railway `19ff295a` is a deployment id, not verifiable here.
- **B5 at 05:16Z:** `android/main-batch5 abd102d7…`, `ios/main-batch5 5ae80bc5…`, `server/main-batch5 c27eca4c…`. Only Android touches Reader territory: `blocks/features/reader/ReaderView.jsx` (`ReaderDiscussionEntry` gains `timestamp`, `editedSuffix`) plus `components/discussion/**` and `platform/**`, which Reader uses.
- **Layouts — three, not two.** `reader.layout.ink_archive.v1` "Ink Archive" (canonical; every pre-selection Reader Verse), `reader.layout.reading_room.v1` "Reading Room", `reader.layout.broadsheet.v1` "Broadsheet". Server authority `backend-logic/verseArch/reader/layoutSelection.js` → `recipeState.layoutKey` → `presentation/readerLayoutCatalog.js` / `readerLayoutRegistry.js` → one root under `readerArchiveBlock.jsx`. The code calls Reading Room and Broadsheet "both alternative roots"; I covered all three.
- **`verse-lane-notice.md`: not found** anywhere on this Mac or in any remote ref. Territory taken from relay `docs/batch5/coexistence.md` @ `e0ba7afa` and the kit. **No product edits or phone use until the owner confirms.**

## 1. What is structurally wrong (evidence)

Browser evidence (Chromium mobile emulation + WebKit, real Reader runtime, synthetic 36-work archive) and source; see `findings.md` and the boards in `evidence/annotated/`.

1. **Collection → work → Back loses the reader's place** (all layouts, observed). A work opened from deep in the list inherits the list's scroll offset (`scrollTop` 560–631: title, Back and page controls off-screen); Back returns the list to the top with the row gone. No scroll memory exists anywhere in the Reader. *(R-01, board A2)*
2. **There is no visible way home.** Self-Verses seal Back (`verseNav.jsx:980-1034`; three browser Backs stay inside); the only exit is an unlabeled floating puck → Command Panel → "Exit Verse". On iPhone there is no swipe-back in Verses. *(R-02)*
3. **The floating Command puck sits on content and controls** (Ink's Curator/Profile pills, reading text, sheet headers) and stays clickable above Reader dialogs; each layout carries its own historical padding workaround. *(R-03, A1/A5)*
4. **Chrome ignores safe areas.** Device-observed on iPhone (title under the status bar, 2026-10-05 report); only Focus uses `env(safe-area-inset-top)`; the Reading Room dock and toasts have no bottom inset. *(R-04)*
5. **The reading surface is a desktop "document page" inside a phone scroller.** A fixed 523px box of horizontal pages ("Page 1 of 19", ~31 chars/line), page turner above the page, vertical swipe scrolls the archive not the text, pinch-zoom removed; Focus is worse (189px sticky toolbar, page taller than the screen). *(R-07, A3)*
6. **Actions are desktop toolbars.** 6–9 pills on 2–3 rows before a work's title; owner list rows carry Edit · Feature · Archive · Delete · Save · Share each (rows 302–438px; 36 Delete buttons in a 36-work archive). *(R-08, R-11, A4)*
7. **Ink Archive shows no work in the first screen** (first work at 1,519px member / 1,845px owner behind a curator card and "… loaded" stat tiles); below the first screen all three layouts become the same tall list. *(R-12, R-13)*
8. **Implementation and designer copy reaches readers:** "36 works loaded", "Archive identity", "Access remains governed by Resource Core.", "Featured and Works are parallel shelves in this room — the catalogue is never below the fold…", owner guidance shown to members, "1 responses". One synthetic works failure produces a global "Rora is temporarily unavailable" modal plus two scoped cards (three Try again). *(R-14, R-17, A6)*
9. **The Command Panel on a phone is a desktop command palette:** search-first and autofocused, 11 clipped tabs, keyboard legend, one Back closes everything, its keyboard rules never match, and Exit lives in its header. *(command-panel-presentation.md §1, A5)*

What is genuinely good (kept): the editorial identity (Cormorant identity/titles, Spectral body, brass drop cap, warm near-black, Ink/Paper), Notes in the hand face, the empty-state writing, Broadsheet's lead and compact "Also in this edition" rows, Reading Room's dock, folio-numbered rooms, presence, consequence-stating confirmations, scoped failure cards, URL state, the fail-closed layout registry, one runtime above all roots, zero horizontal page overflow. An independent Impeccable critique (isolated sub-agent) reached the same conclusions (23/40 on Nielsen heuristics; basis in `findings.md`).

## 2. The new Reader experience and why

**One reading room, three temperaments** (`experience-blueprint.md`, prototype `prototype/index.html`):
- A shared **Verse phone frame**: a safe-area bar with a visible "‹ Rora" at the root and "‹ {previous}" deeper, the Verse control in a bar slot (no floating puck), one scroller with per-entry scroll memory, optional bottom bar, bottom sheets that sit on the keyboard. Destinations push; filters replace; sheets and Focus are dismiss layers; Back always restores.
- **The work is the page:** title, deck, byline and text in the first screen; one continuous column at 18px Spectral (16/18/21 user sizes); references and discussion follow; a bottom action bar (Save · Share · Discuss · Focus · More); owner tools in More (Delete last, confirmed); Ink/Paper and size behind "Aa"; paging survives only in Focus where one page equals the screen.
- **Compact rows** (whole row opens; owner "⋯" menu), and copy that speaks the reader's language.
Why: phones read vertically, readers need their place kept, and the owner asked for a predictable route home and a surface that feels like its own app; the existing identity is already strong, so the work is structural, not cosmetic.

## 3. How the layouts stay distinct and coherent

Same frame, work page, sheets, states and rows; different homes and furniture:
- **Ink Archive — the archive:** large Verse title → archive name → curator chip → Featured → Works with topic chips in the first screen; a section strip under the bar ("familiar top navigation").
- **Reading Room — the index:** the home *is* the index (folio rooms, every topic with counts, the work on the desk); topics open shelves; the dock always says where you are.
- **Broadsheet — the edition:** the lead and *Begin reading* own the first screen; "Also in this edition"; a genuinely dense catalogue in the compact edition-row form; Index in the bar; one Back.
Per-Verse configuration is unchanged (the 12 Design Studio coordinates, accent, identity font, content); recipe-fixed: frame, work page, actions, Back rules; layout-fixed: home composition, navigation furniture, density.

## 4. The shared phone Command Panel

A **dedicated page with subordinate pages** inside the frame, each page a dismiss layer (`command-panel-presentation.md`). Operator index: status card (name, Reader · layout, visibility/join as facts) → "Finish setting up · n of 6" → **Archive** (Identity, Works, References) → **Look** (Appearance/Design Studio, Image in Rora search, Layout — locked "set at creation") → **People & safety** (Members & roles, Reports & moderation) → **Activity** (Activity, Health, Owner log) → **Leave & lifecycle** (Exit to Rora, Archive this Verse…) → secondary "Search settings and actions". Member "Verse menu": You & this Verse, Your resources, People, Share, Report (opens the form), Leave…, Exit. Forms get a Save bar with unsaved/saving/saved/failed states; hand-offs land in the Reader page; locked settings explained. Tablet/desktop keep the current overlay.
Logic ledger (L-1…L-17) for the final phase includes: Reader setup tasks have no frontend handlers and never complete ✓; member "Report this Verse" dead-ends ✓; custom role assignment always fails (`z.enum(["member","mod"])`) ✓; held uploads reported as created; shelf not refreshed after panel changes; hero/background images never drawn by Reader; telemetry gaps. Only L-2 (member Report), L-4 (keyboard) and L-5 (Back/dirty guards) are in the presentation slice.

## 5. Staged plan and first slice

`worker-brief.md`: **0** reconcile territory, decisions, base, overlap notice → **1** frame + scroll ownership + position memory + exit + safe areas + launcher slot (Ink Archive first) → **2** work page, action bar, More/Aa sheets, Focus paging, rows, dialogs, compose → **3** Reading Room composition → **4** Broadsheet composition → **5** Command Panel phone page → **6** copy/states/type/motion/text size → **7** owner-coordinated device review on iPhone and Android → **8** publish and hand off.

**First implementation slice (Stage 1), four reviewable parts:**
- **1a** position memory + scroll reset + topic filters as replace (`reader/useReaderRuntime.js`, roots, `parts/ReaderParts.jsx`; no shared files). Accept: work opens at `scrollTop` 0 with title visible; Back restores within 4px with the row visible; topic taps add no history.
- **1b** `blocks/features/versePhoneFrame/` primitive (bar, scroller, bottom slot, command slot, insets); one shared touch point: let the frame's `EXIT_VERSE` source exit in `verseNav.jsx:2293-2317` (today non-panel exits open the panel).
- **1c** Ink Archive adopts the frame on phones; the other two roots are wrapped without composition change; update `reader-responsive-a11y.spec.ts` / `reader-layouts.spec.ts` assertions deliberately.
- **1d** launcher portals into the bar slot when present (no `Verse.jsx` change), inert under Reader dialogs.

## 6. Branch, base and overlap needs

- Implementation needs its own `verse/*` branch/worktree (this clone's local branch is investigation-only). Base: the newest reviewed Main candidate containing B5's `ReaderView.jsx` + `components/discussion/**` + `platform/**` changes; until then `ce477fc6`, with `ReaderView.jsx` untouched through Stage 1.
- Files Stage 1 touches outside `blocks/features/**`: `verseNav.jsx` (EXIT_VERSE source allow-list), `src/selfVerseCommandLauncher.css`. Stage 2 touches `ReaderView.jsx` (B5 overlap). Stage 5 touches `verse-channel-hub.css` panel rules (shared by all recipes).

## 7. Decisions and unverified items

**Product decisions — decided by the owner 2026-10-18 (all as recommended):**
- **Q1 — yes.** Phones read a work as one continuous column; paging exists only inside Focus. The paged document page stays on desktop.
- **Q2 — yes.** At the Verse root, hardware/browser Back exits to the stored Main origin. Inside the Verse, Back keeps popping the Verse's own stack; the visible "‹ Rora" exit stays.
- **Q3 — all three layouts.** Ink Archive (canonical, every older Reader Verse), Reading Room and Broadsheet are all in scope; Stage 1 starts with Ink Archive.
- **Q4 — yes, hide.** Hero/background design-image slots are hidden for Reader in the Command Panel, because Reader never draws them; Reader does not start drawing them.

**Unverified:** physical keyboard behaviour (Reader dialogs, discussion composer, panel), real safe-area values on Android WebView ≥140 vs older, Dynamic Type / Android font scale, VoiceOver/TalkBack traversal, iOS outer-WebView focus pan on `/verse` (H-2), Android Back from Main re-entering a Verse after Exit (H-1), Back onto a panel-unstamped entry with a real Main origin (R-06), the owner discussion composer (fixture showed none), performance on device, landscape (app is portrait-only today).

## 8. Dependencies on other lanes (questions, not answers)

**Android (shared client + Android behaviour):**
- When will a reviewed candidate containing `740ae3e9`/`6375aecf` (`ReaderView.jsx`, `components/discussion/**`, `platform/**`) be available as a base, and can Reader own `ReaderView.jsx` after it lands?
- On Android, is `--mobile-keyboard-inset` published inside Verses on device (via `useKeyboardInset`) and which WebView versions are in use (≥140 edge-to-edge vs padded)?
- Hardware Back order (`NativePlatformBridge.jsx:301-316`) now that Q2 is decided (Back at the Verse root exits to Main), and whether H-1 (re-entry after Exit) reproduces.
- Should a scoped recipe GET failure raise the global service notice (`src/api/serviceNoticeStore.js`)? (R-17)

**Server (contracts/configuration):**
- Live distribution of Reader `layoutId` values (two September docs disagree: 6/5/4 vs 5/4/6) — all three are in scope (Q3), so this informs ordering of Stages 3–4 only.
- Does the work projection carry the author's own avatar for bylines (R-16)?
- Contract owners for ledger items L-1 (Reader setup progress; `deriveReaderSetup` has no callers), L-6 (Reader report queue), L-8 (role schema), L-9 (held-upload status, paging), L-11 (telemetry), L-15 (description field), L-16 (atomic identity save).
- Native Reader discussion edit retry: B5's receipts cover Main/Profile only — what contract applies to Reader edits?

**Owner (devices):** a read-only iPhone observation window (iMac USB/WDA) on whatever build is installed, for an authorised Reader Verse, when B5 is not instrumenting: arrival, reading, an identity dialog with the keyboard, discussion composer, safe areas, launcher, Back. No install, no writes. Android equivalent through the laptop lane.

### Cross-lane injection (ready to forward)
> From: Verse / To: owner → B5 Android · Type: overlap + sequence · Exact source: Verse investigation at `ce477fc6`; B5 `android/main-batch5 abd102d7`. · Files: `rora-frontend/src/blocks/features/reader/ReaderView.jsx` (Verse lane will restructure its phone branch in Stage 2; B5's `timestamp`/`editedSuffix` props and `MainCommentsSheet.jsx` callers will be preserved), `rora-frontend/src/verseNav.jsx` (Stage 1: allow `EXIT_VERSE` from the new Verse phone frame; no other change). · Action: tell the owner when the reviewed candidate with `740ae3e9`/`6375aecf` is available; flag any planned B5 edit to `verseNav.jsx` or `selfVerseCommandLauncher.*`. · Evidence: `docs/reports/verse-experience/reader/` in the Verse clone. · Continues independently: everything in `blocks/features/reader/**` except `ReaderView.jsx`. · Production/device changes planned: none.

## Files

`context.md` · `inventory.md` · `findings.md` · `experience-blueprint.md` · `command-panel-presentation.md` · `worker-brief.md` · `prototype/index.html` · `evidence/README.md` (captures, ledger, A/B boards, prototype captures, tools) · investigation spec `rora-frontend/tests/visual/verse-reader-investigation.spec.ts`. All are untracked in the local clone (not committed, not pushed).
