# Reader on phones — experience blueprint

Proposed direction for every Reader Verse, all three layouts, at phone width (< 600 CSS px, the app's existing phone breakpoint `main/mobile/useMobileViewport.js`). Tablet and desktop keep their current compositions unless a shared primitive improves them for free. Prototype: `prototype/index.html` (open locally; journeys listed in its left column). Before/after boards: `evidence/annotated/B1–B4`.

## 1. Direction

**One reading room, three temperaments.** On a phone a Reader Verse behaves like a carefully made reading app that lives inside Rora: a stable frame, one scroller, the work as the page, and a predictable way home. Each layout keeps its own composition and signature inside that frame:

- **Ink Archive — "the archive".** Identity first, then what the curator recommends, then the whole index. Familiar top navigation.
- **Reading Room — "the index".** Orientation before consumption: the home *is* the index (rooms and the whole topic vocabulary), the dock always says where you are.
- **Broadsheet — "the edition".** The publication leads: the current work and *Begin reading* own the first screen; the catalogue follows like a printed sheet.

Rationale grounded in the content: Reader holds long prose, a curator, topics and references. Readers arrive either to read *the* thing (Broadsheet), to look something up (Reading Room) or to browse an archive (Ink Archive) — the three layouts' own server-side "intent" copy says exactly this (`backend-logic/verseArch/reader/layoutSelection.js:60-90`). The phone design keeps those three answers distinct and fixes the shared failures underneath them: position loss, a desktop page inside a phone scroller, a floating control on top of content, chrome that ignores safe areas, and owner tools inlined everywhere.

What it is not: a colour/spacing pass, a single global theme, a framework rewrite, a landing page, or decorative motion.

**Modes (Impeccable):** arrival = identity/orientation; work page = **Read**; discussion, owner tools and Manage = **Operate**.

## 2. Destination map and Back rules

```
Rora (Main) ──open──▶ Verse root (layout home)
                         ├─ push ▶ Section page: Saved · References · Curator · Archived(owner)
                         ├─ push ▶ Topic shelf (Reading Room; elsewhere topics filter in place)
                         ├─ push ▶ Work ──▶ [sheet] Respond · [sheet] Aa · [sheet] More · [layer] Focus
                         ├─ push ▶ Compose / Edit work (full page, Cancel · Publish in bar)
                         ├─ [sheet] Index (Reading Room, Broadsheet) · [sheet] Verse menu (members)
                         └─ push ▶ Manage (owner/mod) ──push▶ Manage › section ──push▶ Manage › item
```

| Rule | Behaviour |
| --- | --- |
| Destinations push | Work, sections, topic shelf (Room), compose, Manage and its pages are history entries (stamped as Reader/Verse entries) with their own scroll position. |
| Filters replace | Topic chips (Ink, Broadsheet) and Manage filters `replaceState`; Back never walks through filter taps. |
| Sheets are dismiss layers | Index, Aa, More, Respond, confirmations, Verse menu register with `platform/useDismissLayer.js`; hardware Back / Escape / scrim tap close the top sheet first. |
| Focus is a layer | Focus registers a dismiss layer; Back exits Focus, not the work. |
| Back restores | Popping to a list restores its scroll position and focuses the row that was opened; popping to a work restores the reading position. |
| Bar leading control | Depth > 0: "‹ {previous destination}". Verse root: "‹ Rora" (visible exit). |
| Root Back | At the Verse root, hardware/browser Back exits to the stored Main origin — **owner decision Q2: accepted 2026-10-18** (today the seal keeps the user in the Verse). |
| Dirty guard | Compose and Manage forms ask before discarding on Back, bar Back, sheet dismissal and Exit. |
| Deep links | `?section&topic&work` keep working; a direct entry to a work builds a synthetic stack (root ▸ work) so Back lands on the root, not outside the Verse. |

## 3. The shared Verse phone frame (shared Verse runtime)

Reusable by Channel Hub and Showcase later; Reader is the first adopter.

| Region | Spec |
| --- | --- |
| Top bar | `padding-top: env(safe-area-inset-top)`; 52px row: leading Back/"‹ Rora", centre title (Verse title in its identity font at root, destination title deeper; fades in once the large title scrolls away), trailing actions (≤ 2) + **Verse control** (owner/mod: Manage; member: "⋯" Verse menu). Optional second row for a layout's section strip (Ink). Hairline appears on scroll. |
| Scroller | Exactly one vertical scroller between bar and bottom bar; `overscroll-behavior: contain`; per-entry scroll memory. No nested horizontal scrollers in default reading states (chip rails are the one exception and must show a fade affordance). |
| Bottom bar (optional) | Layout dock (Reading Room) or Work action bar; `padding-bottom: env(safe-area-inset-bottom)`; hidden while the keyboard is open. |
| Sheets | Bottom sheets with grip, `max-height: calc(100% - safe-top - 24px - keyboard)`, `bottom: keyboard inset`, scrim, focus trap, dismiss layer, `overscroll-behavior: contain`. |
| Keyboard | Consume the existing `--mobile-keyboard-inset` / `--mobile-visible-*` from `main/mobile/useKeyboardInset.js` (set on `.rora-verse-runtime`); never autofocus on open except the Respond composer, which is opened deliberately. |
| Launcher | The global Command launcher renders **into the bar slot** when the recipe adopts the frame; the floating puck stays only for unmigrated recipes; it is inert while a Reader sheet or dialog is open. |
| Toasts | Above the bottom bar, `role="status"`, safe-area aware. |
| Motion | Push/pop slide 200–240 ms (standard ease), sheets rise 220 ms; Reduce Motion → crossfade or instant. No animation on topic filtering or repeated reading. |

Internal references: the Aesthetic phone shell already proves most of this (`verses/aestheticPhone/AestheticPhoneShell.jsx`, `verse-aesthetic-phone.css`: safe-area topbar, one scroller, tab bar, full-route layers, bottom sheet, "replace for tabs / push for depth", scroll memory). Reuse its *primitives and rules*, not its styling or tab bar.

## 4. Layout compositions on a phone

### Ink Archive (`reader.layout.ink_archive.v1`) — canonical; every pre-selection Reader Verse
- **Bar:** "‹ Rora" · Verse title (after scroll) · Verse control. **Second row:** section strip Archive · Saved · References · Curator (+ Archived for owners), 36–40px chips, collapses on scroll down, returns on scroll up.
- **First screen:** kicker "Reader · Archive" → Verse title as an iOS-style large title (identity font, ~34px) → archive display name (smaller, keeps the "archive name ≤ Verse title" rule) → one-line description → curator chip ("Curated by …", opens Curator) → Featured (one lead card, "n more" inline) → Works heading with count → topic chips → first rows. The first work is in the first screen.
- **Moves off the home:** the curator card's avatar/bio/stat tiles (to Curator), "… loaded" counts (gone), the duplicated archive Share (to the Verse menu / Manage).
- **Signature kept:** the masthead rule and kicker, italic identity, Notes in the hand face (as one quiet "From the curator's notes" line linking to Curator).

### Reading Room (`reader.layout.reading_room.v1`)
- **Bar:** "‹ Rora" · title · Verse control. **Dock (signature):** Index · live location ("Topic · Essays") · New (owner) / Share (member); safe-area aware.
- **Home = the index:** kicker, large title, archive name, description → **Rooms** (01 All works, 02 Saved, 03 References, 04 Curator, 05 Archived for owners) as a ruled card with folio numerals and counts → **Topics** (whole vocabulary with counts, zero-count topics hidden for members) → **On the desk** (the featured work).
- **Topic or room = a pushed shelf page**; Back returns to the index at the same position. The dock persists on shelves; on a work it gives way to the work action bar.
- **Removes:** the "parallel shelves" note, "Archive identity" kicker.

### Broadsheet (`reader.layout.broadsheet.v1`)
- **Bar:** "‹ Rora" · title · **Index** (opens the Index sheet) · Verse control. One Back only.
- **First screen:** the lead (folio numeral, kicker, display title in the work-title font, deck, byline with the author's own avatar, response count) with **Begin reading** primary, Save and Share as icon buttons → "Also in this edition" (three compact rows).
- **Catalogue:** "The catalogue" + topic chips + **compact rows in the "Also in this edition" form** (~80–100px: topic, title, date · minutes) — the density the layout promises. Colophon (curator, sources) closes the sheet. Owner "New work" lives in the Index sheet's Publish group and the Verse control.

### Shared across all three
Work page, compose, sections, Manage, sheets, states and row behaviour are one implementation; layouts differ in home composition, navigation furniture and density only.

## 5. The work page (Read mode)

- **Header:** topic kicker; title (work-title font, 28–32px, wraps fully); deck (body serif, dim); byline (author avatar + name → profile, date, "n min read", visibility tag); presence as one quiet line.
- **Body:** one continuous column, Spectral 300 at 18px (user sizes 16 / 18 / 21), line-height 1.7, 20px side gutters (≈ 38–42 characters per line at 390 CSS px), brass drop cap on the first paragraph, paragraph spacing 1.15em. No fixed-height box, no horizontal scroller.
- **After the text:** attached references (full-width rows, type badge, two-line title, access via Resource Core at open time), source label, then **Discussion** (count in heading; entries with Reply/Report as text buttons; B5's delivery states preserved: optimistic grey → confirmed, red Retry · Report bug); a "Write a response…" field that opens the Respond sheet.
- **Action bar (bottom):** Save · Share · Discuss (count; scrolls to discussion) · Focus · More. Owners: More holds Edit, Feature/Unfeature, Archive…, Delete… (separator, confirmed). Members: More holds Report.
- **Aa sheet:** Ink / Paper, text size; the existing `paperMode` is presentation-only and can be remembered per device.
- **Focus:** full-screen layer, chrome reduced to Close, title and Aa; **paged here only**: one page = the available screen (CSS columns sized to the viewport), tap left/right thirds, swipe, keys; "Page n of N" at the bottom; Back/Escape closes Focus.
- **Reading position:** remembered per work (scroll fraction or page), offered as "Continue where you left off" on return.

## 6. Lists and owner density

- **Row:** kicker (topic · date), title (work-title font 20–21px), two-line excerpt, meta (minutes · responses · visibility · Saved). The whole row is one button (the title remains the accessible name). Target height 110–150px.
- **Owner:** one "⋯" per row (44×44) opening the same More sheet as the work page; no inline Edit/Feature/Archive/Delete pills.
- **Rails:** horizontal chip rails show a trailing fade and keep the selected chip in view.

## 7. Type, spacing and action roles (phone)

| Role | Face (token) | Size / line | Notes |
| --- | --- | --- | --- |
| Verse title, large | identity (`--rora-reader-identity-font`, Cormorant) | 34 / 1.05 italic 600 | collapses into the bar title (18px) |
| Archive display name | `--rdz-archive-name-font` | 21 / 1.15 | always ≤ Verse title (existing rule) |
| Section heading | identity | 26 / 1.1 italic | |
| Work title (page / row / lead) | `--rdz-work-title-font` | 32 / 21 / 34 | |
| Body | Spectral 300 | 18 / 1.7 (16, 21 options) | never a display face |
| Deck / excerpt | Spectral 300 | 17 / 1.5, 14.5 / 1.5 | |
| UI labels, buttons | `--rdz-ui-font` (Inter) | 13–15.5 | |
| Kicker / folio | JetBrains Mono | 10.5, tracking .14–.16em | labels only, never running text; ≥ 10.5px |

Spacing: 20px gutters; 4/8px rhythm; 26px before section headings. Targets: ≥ 44 pt (iOS) / 48 dp (Android) for every control; rows are larger. Action hierarchy per screen: one primary (brass fill) at most; secondary as outline pills or icon buttons; destructive only inside More/confirmations.

## 8. Per-Verse configuration boundaries

| Configurable per Verse (unchanged contract) | Recipe-fixed (all Reader Verses) | Layout-fixed |
| --- | --- | --- |
| The 12 Reader Design Studio coordinates (background, UI font, mast background, Verse title colour, archive name font/colour/scale, topic rail bed, curator bed, curator name font, work title font, discussion background) via `--rdz-*`; accent via `--rora-accent`; identity font; archive identity, notes, curator profile; content | the frame (bar, scroller, sheets, insets), the work page structure, action bar, Back rules, row behaviour, state copy, reading sizes | home composition, navigation furniture (section strip / dock / Index), catalogue density, signature details (masthead / folios / edition rules) |

No new appearance coordinates are introduced; the frame consumes the existing roles (bar = `--rdz-mast-bg`, chips = topic rail roles, discussion = discussion roles). Pure black and owner-chosen fonts remain legitimate.

## 9. Component and state map

| Surface | Normal | Empty | Loading | Error | Denied / unavailable | Offline | Keyboard |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home (each layout) | as §4 | layout's own editorial empty state; owner CTA "Publish the first work"; member copy never shows owner guidance | skeleton rows; identity renders first | scoped card ("Works couldn't load" + one Try again); identity, curator, sources stay | n/a | strip under the bar; cached content readable | — |
| Section pages | list | per-section empty copy | skeleton | scoped card | owner-only sections hidden from members | strip | — |
| Work | §5 | file-published / reference-entry copy (existing) | title + skeleton body | "This work couldn't load" + Try again; Back works | "You don't have access to this work" (distinct from failure) | read cached; actions disabled with reason | Respond sheet above keyboard |
| Discussion | entries | "No responses yet" | skeleton | scoped retry | discussion off → section hidden | send queued per B5 contract | composer docks above keyboard |
| Sheets | | | inline spinners only for non-optimistic writes | inline error, stays open | | disabled with reason | sheet `bottom` = keyboard inset |
| Manage | `command-panel-presentation.md` | | | | | | |

Only one retry per failure is visible at a time; the global service notice is not raised for a scoped recipe failure (dependency R-17).

## 10. Accessibility

Landmarks: one `main` (the scroller), the bar as `header`, the dock/action bar as `nav`. Headings: large title `h1`, sections `h2`, rows `h3` (name = work title). Sheets: `role="dialog"`, `aria-modal`, labelled, focus returns to the trigger. Live regions: toasts and pending states. Text size: honour iOS `-webkit-text-size-adjust` and Android font scale without clipping (continuous body makes this tractable); Reduce Motion respected. Selection and copy work in the reading column (no `touch-action` restrictions there).

## 11. What does not change

Endpoints, permissions and server checks; the fail-closed layout registry and creation-time layout choice; the one runtime above the roots; the Design Studio contract; discussion delivery semantics (B5); URL coordinates; tablet/desktop compositions (they may adopt shared primitives later).
