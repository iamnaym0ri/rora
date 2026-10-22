# Reader phone repair — worker brief

For a Claude worker executing the Reader mobile redesign in the Verse lane. Read first: `context.md` (identities, base, territory), `findings.md`, `experience-blueprint.md`, `command-panel-presentation.md`, and run `prototype/index.html`. Do not redesign; implement the blueprint. Ask the owner only about the decisions listed in Stage 0.

**Ground rules (from AGENTS.md and the kit).** Own `verse/*` branch and worktree; never work in `/Users/josh/Projects/rora-main-b4` or any `*/main-batch5*` branch. Small reviewable diffs. No deploys, env changes, SQL or migrations. No phone install without the owner (Stage 7). Preserve request/response contracts, permissions, the fail-closed layout registry, the Design Studio contract and B5's discussion delivery semantics. End every completion message with absolute report paths.

**Harness.** `rora-frontend/tests/visual/reader-stabilization.fixture.ts` (+ `reader-closeout.fixture.ts`) mounts the real Reader with synthetic data; `tests/visual/verse-reader-investigation.spec.ts` records the journeys this brief accepts against. Use a **strict port** config (copy the pattern of `playwright.c7.config.ts`: own port, `--strictPort`, `reuseExistingServer: false`) so a run can never attach to another worktree's dev server. Node: `~/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin`.

---

## Stage 0 — Reconcile and pin (owner-routed; no product edits before it closes)

1. **Territory:** obtain `verse-lane-notice.md` (not found on this Mac) or the owner's confirmation that `coexistence.md` (relay `e0ba7afa`) is the rule. Until then: no product source edits, no phone use.
2. **Decisions — closed by the owner 2026-10-18:** Q1 yes (phones read as a continuous column; paging only in Focus) · Q2 yes (hardware/browser Back at the Verse root exits to Main) · Q3 all three layouts (Ink Archive, Reading Room, Broadsheet) · Q4 yes (hide hero/background image slots for Reader). Do not re-ask.
3. **Base:** start from the newest *reviewed* Main candidate that contains B5's `ReaderView.jsx` change (`ReaderDiscussionEntry` gains `timestamp`, `editedSuffix`; android `740ae3e9` → `6375aecf`) and B5's `components/discussion/**` and `platform/**` changes. If none is published yet, start from `ce477fc694f2805db541b2a8eec67dae869cd584` and keep `ReaderView.jsx` edits out of Stages 1–1d; rebase before Stage 2. Record full SHAs in your report.
4. **Overlap notice** via the owner to B5 Android (template in `handoff.md` §8): paths, intended change, sequence.

## Stage 1 — Verse phone frame, scroll ownership, position memory, exit, safe areas (Ink Archive first)

The first implementation slice; details below. Ships as 1a → 1d, each independently reviewable.

## Stage 2 — The work page and owner actions (all layouts share it)

- `blocks/features/reader/ReaderView.jsx` (**B5 overlap**; preserve `timestamp`/`editedSuffix` props and callers in `main/feed/MainCommentsSheet.jsx`): phone branch renders header + continuous body (Q1), references, discussion; desktop keeps the document page.
- New `reader/parts/ReaderWorkActionBar.jsx` (Save · Share · Discuss · Focus · More), `reader/parts/ReaderWorkMoreSheet.jsx` (owner: Edit, Feature, Archive…, Delete…; member: Report), `reader/parts/ReaderReadingSheet.jsx` (Ink/Paper, text size).
- Focus: phone paging where page = viewport; register a dismiss layer (`platform/useDismissLayer.js`).
- Rows: `reader/parts/ReaderParts.jsx` `ReaderWorkRow` → whole-row button; owner actions behind one "⋯" opening the More sheet.
- Dialogs (`ReaderDialog.jsx`, `parts/ReaderOverlays.jsx`): phone sheets consume `--mobile-keyboard-inset`; remove autofocus on open for edit dialogs (keep for Respond).
- Compose (`ReaderComposer.jsx`): full page with Cancel / Publish in the bar; push a history entry; dirty guard unchanged.
- **Acceptance:** first text line in the first viewport below the header; no horizontal scroller in default reading; action bar never wraps at 320; owner More has Delete last behind confirmation; dialog fields reachable with keyboard inset 300px simulated (set the CSS variable in the spec); Focus page height = viewport.

## Stage 3 — Reading Room phone composition

`roots/ReaderReadingRoomRoot.jsx`, `verse-reader-reading-room.css`: index-first home (Rooms, Topics with counts, On the desk), topic/room shelves as pushed pages, dock on the frame's bottom slot with safe area; delete the shelf note and "Archive identity" kicker. Acceptance: Back from a shelf returns to the index position; dock never overlaps content; members never see zero-count topics.

## Stage 4 — Broadsheet phone composition

`roots/ReaderBroadsheetRoot.jsx`, `verse-reader-broadsheet.css`: single Back (frame bar), Index in the bar, lead with author avatar, compact catalogue rows (the "Also in this edition" form), owner New work in Index sheet + Manage. Acceptance: row height ≤ 110px; one Back control on every screen.

## Stage 5 — Command Panel phone page (shared)

`blocks/features/commandPanelBlock.jsx` (+ section components as page bodies), `verse-channel-hub.css` panel rules, `commands/commandPanelContract.js` (member list unchanged). Implement §2 of `command-panel-presentation.md`: page stack with per-page dismiss layers, index rows with value summaries, Save bar pattern, locked Layout row, no autofocus, keyboard inset (fix L-4), Back/dirty guards (L-5), member "Report this Verse" opens the form (L-2). Hide for Reader: hero/background image slots, legacy Customize design/Reset, Invites, Pins, owner self-report. Do **not** fix other ledger items. Acceptance: Back pops one page; unsaved Design Studio draft asks before closing; member Report sends a report through the existing endpoint in the fixture; Channel Hub and Showcase panels still render (their existing specs pass).

## Stage 6 — Typography, copy, states, motion, resilience

Copy pass (findings R-14, R-15), byline avatar (R-16), single retry per failure (R-17 needs the shared service-notice decision), text-size runs (Chromium `-webkit-text-size-adjust` 135%/200% technique in `docs/reports/phase8b-a11y-text-scale-clipping-motion-2026-10-05.md`), Reduce Motion, empty/denied/offline states per blueprint §9, `transition: all` cleanup.

## Stage 7 — Device review (owner-coordinated)

Through the owner only: confirm the installed source on each phone, inspect drafts/pending/failed actions, preserve session and signing, upgrade in place (no uninstall/clear/logout/account switch), one instrumentation session per phone. Journeys: blueprint §2 and the acceptance list in Stage 1–5 on iPhone (WKWebView) and Android; keyboard, safe areas, text size, Back gesture/hardware Back, VoiceOver/TalkBack spot checks. Fix in batches.

## Stage 8 — Publish and hand off

Reviewed sources on `verse/*`, exact-build manifest, device evidence, unverified list; injection through the owner to B5 for any shared file touched.

---

## First implementation slice (Stage 1) — exact

**Goal:** on phones, every Reader Verse (start with Ink Archive, then switch the other two roots onto the frame without changing their compositions yet) has one bar with a visible way home, one scroller, safe-area insets, a launcher that never covers content, works that open at their title, and Back that restores the list.

### 1a. Position memory and scroll reset (Reader only; no shared files)
- `blocks/features/reader/useReaderRuntime.js`: add a scroll registry keyed by the history entry (`history.state.key` or `section|topic|work` when absent). `openWork`: save the current `.rd-scroll` `scrollTop` under the list entry, then reset to 0 after the work renders. `closeWork` and `popstate` to a list: restore the saved value after render, then focus the row's open button (`[data-work-id]`). `setTopic`: `applyUrl(…, { replace: true })`.
- Roots (`roots/*.jsx`): expose the scroller ref to the runtime (via the existing `focusRefs`), add `data-work-id` to rows (`parts/ReaderParts.jsx`).
- **Acceptance (all three layouts, 390×844 and 360×780):** `journey-deep-work` → open `scrollTop` 0 and title in view; after Back the row is visible and `|scrollTop − before| ≤ 4`; topic taps add no history entries (`journey-history` shows only work entries).

### 1b. `VersePhoneFrame` primitive (shared Verse runtime, Verse-lane territory)
- New `rora-frontend/src/blocks/features/versePhoneFrame/VersePhoneFrame.jsx` + `versePhoneFrame.css`: props `title`, `leading` (`{ kind: "exit" } | { kind: "back", label, onBack }`), `actions`, `secondRow`, `bottom`, `children`; renders bar (safe-top padding, 52px row, title fade on scroll), the single scroller (`overscroll-behavior: contain`), optional bottom slot (safe-bottom padding, hidden when `--mobile-keyboard-inset > 0`), and a `data-verse-command-slot` element in the bar's trailing area. Scoped to `.rora-verse-runtime.is-phone`; tablet/desktop untouched.
- Exit: the "‹ Rora" control emits `EXIT_VERSE` with a dedicated source. **Shared touch point (declare):** `verseNav.jsx` currently turns non-panel `EXIT_VERSE` into "open the panel" (`:2293-2317`); add the frame's source to the allow path. Coordinate through the owner (B5 has not touched `verseNav.jsx` since `ce477fc6` as of this investigation).
- **Acceptance:** with simulated insets (inject `--verse-safe-top: 47px; --verse-safe-bottom: 34px` in the spec) the bar and bottom slot clear them; one scroller; exit control visible at root.

### 1c. Ink Archive adopts the frame on phones
- `roots/ReaderInkArchiveRoot.jsx`, `verse-reader-ink-archive.css`: below 600px render inside `VersePhoneFrame`: leading exit at root / Back in a work; section strip as `secondRow`; mast reduced per blueprint §4 (large title, archive name, description, curator chip, Featured, Works); remove the three-row phone mast and its launcher padding.
- Reading Room and Broadsheet: wrap their existing phone layouts in the frame (bar + their own dock/ribbon content moved into frame slots) with no composition change yet.
- **Update deliberately (they assert today's geometry):** `tests/visual/reader-responsive-a11y.spec.ts` (mast R-11 composition, launcher collision at 390/320) and `tests/visual/reader-layouts.spec.ts` (launcher gutter, mast checks). Replace with frame assertions; keep no-overflow and touch-target floors.

### 1d. Launcher slot
- `blocks/features/selfVerseCommandLauncher.jsx` + `src/selfVerseCommandLauncher.css`: when a `[data-verse-command-slot]` exists in the active Verse runtime, portal an inline 44×44 control into it (same label, intent and tier logic) instead of the floating puck; otherwise unchanged. Set `inert` on it while a Reader sheet/dialog is open (listen for `[data-reader-overlay]`). No change to `Verse.jsx`.
- **Acceptance:** `underPuck` empty in every journey; no element intersects the control at any scroll position; Channel Hub/Showcase/Aesthetic unchanged (their launcher specs pass).

### Focused checks for the slice
`npx playwright test tests/visual/verse-reader-investigation.spec.ts reader-layouts.spec.ts reader-responsive-a11y.spec.ts reader-stabilization.spec.ts self-verse-command-launcher.spec.ts` (strict-port config), `node backend-logic/tests/readerLayoutSelectionContract.mjs`, `npm run lint` in `rora-frontend`. Desktop/tablet goldens for Reader must be unchanged.

**Done means:** acceptance above in Chromium mobile and WebKit, unchanged desktop/tablet, a report under `docs/reports/verse-experience/reader/` with before/after captures from the same harness, and the shared-file declaration sent through the owner. Device verification is Stage 7, not part of the slice.
