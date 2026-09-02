# UI and account lifecycle alignment — 2026-09-01

## Delivered

- Rebuilt the quick Verse Settings surface with fixed geometry, animated mount/unmount, stable skeleton loading, reordered quick pins, removable chips, Default Verse help, and a Pin a Verse selector.
- Added desktop hover feedback to actionable Main/Verse settings controls while keeping passive rows and cards static.
- Made the message ellipsis circular and moved its action menu to a body portal so ancestor clipping cannot hide it.
- Unified Aesthetics user/aesthetic search in the centered navbar (`@` selects user mode), with separate five-item recent user and aesthetic groups. The vacated rail now renders a larger adaptive filter set.
- Compressed repetitive session and Verse handover rows into target/action selectors with an All option.
- Added deactivation and forced deletion confirmation flows, reason capture, optional feedback, 30-day deletion recovery, timed deactivation, durable Verse dormancy, member notices, lifecycle previews, and login-time restoration.
- Added deletion/deactivation event categories to the admin Feedback surface; the privilege gate remains admin-or-higher.

## Data rollout

`backend-logic/scripts/sql/2026-09-01_account_lifecycle.sql` is a required reviewed migration. It was intentionally not applied automatically because it changes account, ownership, and retention state. It creates backend-only deactivation/dormancy tables, transactional lifecycle functions, feedback anonymisation support, RLS, and service-role-only grants.

## Verification

- Targeted frontend ESLint: passed.
- Frontend production build and private-data-plane bundle assertion: passed.
- Backend syntax suite: passed.
- Admin portal production build: passed.
- Verse lifecycle read-path contract: 14 passed.
- Account lifecycle contract: passed.

The full frontend lint command still scans pre-existing generated `dist-recon` bundles and unrelated existing source violations; targeted lint over every changed source file is clean.

## Follow-up visual alignment

### Fixed

- Expanded the Verse Settings QA drawer to a 560px desktop surface while preserving edge-safe widths on compact viewports. The title and Open Verse Settings action remain on one line, the action is pill-shaped, and the close control now has a reliably winning danger hover state.
- Removed hover lift/highlight behavior from the three non-interactive Verse Settings cards. Only their actual controls communicate interactivity.
- Removed the extra button chrome surrounding Default Verse information, raised its popover to the top local layer, and increased both the pinned card and horizontal scrollport clearance so hover-remove badges remain fully visible.
- Isolated embedded Verse Settings from the Verse Studio's global `.vs-field` and `.vs-toggle` selectors. General controls now have stable 72px rows, related controls are separated into described groups, and the served `profile` field kind once again renders the complete Verse profile editor.
- Widened and centred the unified Aesthetic Verse navbar search, including its placeholder. Aesthetic discovery now accepts the stored image URL variants used by the seed pipeline and falls back to an initial only when an image is absent or fails to load.
- Restored the Messages conversation-header display name to the thin `Edu AU VIC WA NT Pre` face at weight 400. Its hover state is transform-only and does not underline.

### Verification

- Three focused Chromium regressions passed together: Aesthetic Settings separation/Profile restoration/search thumbnails, Verse Settings desktop + 390px compact geometry, and Messages header typography/hover behavior.
- The Aesthetic Settings regression proves zero row/group overlaps, no escaped labels or controls, a fixed document viewport, a full-height Profile editor, a 700px+ unified search, centred placeholder styling, and successfully decoded representative images.
- The Verse Settings regression proves a 550px+ desktop drawer, single-line header action, unchanged card surface styles on hover, in-bounds pinned remove controls, a borderless info trigger, a top-layer popover, danger close styling, and an in-bounds compact header at 390px.
- Verse settings declaration contract: 15/15 passed.
- Targeted frontend ESLint: 0 errors. The existing navbar hook-composition warnings remain warnings only; Playwright TypeScript specs are outside the ESLint configuration.
- Frontend production build, Command Panel prebuild contracts, and private-data-plane bundle assertion passed.

## Verse manager compression follow-up

### Fixed

- `Your Verses` no longer renders one full editor row per owned Verse. Active and archived Verses now share one grouped dropdown and one selected-Verse action workspace.
- The selected owned Verse alone exposes its applicable controls: Archive with inline confirmation and author-note editing for active Verses, or Restore for archived Verses.
- `Join Manager` now uses one joined-Verse dropdown and one action area. Leave and the selected subaccount's Backer Badge toggle share that workspace, removing the prior second Verse selector.
- Selected-Verse status tags render directly beneath each dropdown. When the selected Verse has no visibility/default/pinned/favourite/backer status tags, the tag container is omitted entirely with no empty placeholder space.
- The retired repetitive-row and duplicate Backer Manager CSS was removed. The new workspace stacks its controls below 760px and remains inside the fixed settings viewport.

### Verification

- A dedicated Chromium regression covers three owned choices (two active, one archived) and two joined choices. It proves one workspace per section, zero legacy repeated rows, choice/action switching, tag rendering and tagless omission, Archive confirmation, Restore, author-note binding, Backer Badge availability, and Leave modal wiring.
- The same regression proves every selector/action group remains inside its workspace at 1600×1000 and 390×844, with no document-width overflow. Desktop and compact screenshots were inspected.
- Combined Settings/VC browser regressions: 7/7 passed.
- Targeted ESLint, the production build, Command Panel prebuild contracts, and the private-data-plane bundle assertion passed.

## Responsive settings alignment follow-up — 2026-09-02

### Fixed

- Centred the Aesthetic Verse settings identity block (`User Settings` and its subtitle) without changing the alignment of unrelated vertical navigation surfaces.
- Aligned the Aesthetic tablet CSS breakpoint with the runtime breakpoint. Widths from 600–1099px now receive the tablet layout even when the browser reports a fine pointer, preventing the hidden desktop rail from intercepting the tablet controls drawer.
- Removed the phantom tablet topbar row on routes that do not render a topbar, so short settings sections start at the top instead of being pushed beneath an empty viewport band.
- Made the Aesthetic profile editor switch from its two-column desktop composition to a single grouped tablet column before its minimum column widths can clip. The form remains above the live preview and uses the settings panel's own vertical scroller.
- Increased Main phone settings switches to 48×28px with a proportionate thumb so the compact control remains easy to target without crowding its row.
- Updated the Main phone settings regression to follow the current index-to-detail navigation model, including Connected Accounts, Legal, Sessions & Password, Privacy, and the back-to-index path.
- Added tablet geometry coverage to the compressed `Your Verses` and `Join Manager` workspaces.

### Verification

- The Aesthetic settings regression passes at 1905×863, 820×1180, and 390×844. It proves centred desktop identity text, separated groups/rows, an in-bounds settled tablet drawer, a stacked non-overlapping tablet profile editor, contained tablet unified search, and a dedicated phone settings surface with no horizontal escape.
- Responsive Aesthetic/Main phone settings regressions: 9/9 passed, covering 360×740, 390×844, and 430×932 plus the real Aesthetic phone settings PATCH flow.
- Neighboring UI regressions: 9/9 passed for Verse Settings QA, compressed Verse managers, Main settings/handover, Messages header typography, phone DM controls, and VC layouts at desktop/tablet/phone widths.
- Targeted ESLint: 0 errors (existing navbar hook dependency warnings only; Playwright specs remain outside the ESLint configuration).
- Frontend production build, Command Panel prebuild contracts, and private-data-plane bundle assertion passed.
