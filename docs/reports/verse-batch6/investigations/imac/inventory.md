# Reader — source, route, state and control inventory

Base `ce477fc694f2805db541b2a8eec67dae869cd584` (= R3 code). Paths are under `rora-frontend/src/` unless stated. Responsibility key: **SM** shared mobile infrastructure · **SV** shared Verse runtime · **RD** Reader recipe (all layouts) · **L1/L2/L3** one layout only (Ink Archive / Reading Room / Broadsheet) · **CC** configuration/contract.

## 1. Render chain

| Step | File | Responsibility | Notes |
| --- | --- | --- | --- |
| Main → Verse route | `main.jsx:127` route `/verse/:slug/feed` behind `<Protect>`; opened from Main via `verseNav.jsx` | SV / shared entry point | Verse-open handler is a shared entry point (coexistence.md) |
| Verse shell, back seal, intents | `verseNav.jsx` (`OPEN_VERSE_READER` at :4595; seal described in `blocks/features/reader/readerRuntimeModel.js:148`), `Verse.jsx`, `verseContext.js` | SV | A self-Verse parks a history guard so browser/hardware Back cannot leave the Verse; the Command launcher is the way out |
| Phone shell selection | `verseNav.jsx:610-636` mounts the dedicated `verses/aestheticPhone/AestheticPhoneShell.jsx` **only** for Aesthetic; every other recipe gets `.rora-verse-runtime.is-phone` + recipe CSS; phone = `matchMedia('(max-width: 599.98px)')` (`main/mobile/useMobileViewport.js`) | SV / SM | Reader has no phone shell of its own |
| Command launcher | `blocks/features/selfVerseCommandLauncher.jsx` + `selfVerseCommandLauncher.css` (fixed puck; ≤640px: `top: safe-top + 64px; right: 12px`, 44px) | SV | Rendered by the shell beside every recipe; not inside `.rd` |
| Block resolution | `blocks/blockPayload.js` → `blocks/features/readerArchiveBlock.jsx` | SV → RD | |
| Runtime | `blocks/features/reader/useReaderRuntime.js` (1,373 lines): transport, cache, polling, drafts, URL/history, discussion, Resource access | RD | One runtime above all layouts |
| URL/history model | `reader/readerRuntimeModel.js` `parseReaderUrl` / `writeReaderUrl` (`section`, `topic`, `work`), `READER_HISTORY_STATE_KEY` stamps | RD | `openWork`, `closeWork`, `setSection`, **and `setTopic`** push history entries; compose pushes none |
| Host | `readerArchiveBlock.jsx`: design-style projection, Paper state, derived truth, one overlay set | RD | |
| Layout authority | `reader/presentation/readerLayoutCatalog.js`, `readerLayoutRegistry.js`, `readerLayoutBands.js`, `ReaderLayoutUnavailable.jsx`; server `backend-logic/verseArch/reader/layoutSelection.js` | CC | See `context.md` |
| Roots | `reader/roots/ReaderInkArchiveRoot.jsx` (431), `ReaderReadingRoomRoot.jsx` (618), `ReaderBroadsheetRoot.jsx` (728) | L1 / L2 / L3 | |
| Shared parts | `reader/parts/ReaderParts.jsx` (work row, featured card, curator card/page/mini, note board, topic index, setup panel, notices, skeletons), `parts/ReaderOverlays.jsx`, `ReaderDialog.jsx`, `ReaderComposer.jsx`, `ReaderReferenceShelf.jsx` | RD | |
| Reading surface | `reader/ReaderView.jsx` (567) | RD (+ legacy modal) | **B5 Android edits this file** (`ReaderDiscussionEntry` props) |
| Discussion | `components/discussion/NativeWorkDiscussion.jsx` + `useCommentController`, `CommentDelivery`, `ReplyGroup`… | **MAIN-B5 territory** | Reader renders entries via `ReaderDiscussionEntry` render-prop |
| Presentation tokens | `reader/readerPresentationTokens.js` → `--rdz-*`; contract in `designStudio/core/recipes/reader/` (V1/V2, 8 surfaces / 12 coordinates, frozen) | CC / RD | |
| Identity font | `verses/identityFonts.css:5` `--rora-reader-identity-font: "Cormorant Garamond"`; body `Spectral`; UI `Inter` (owner-overridable `--rdz-ui-font`); labels `JetBrains Mono` | CC (shared entry point) | |
| Stylesheets | `verse-reader.css` (1,894; shared, viewport media queries 1024/900/760/680/380 + coarse-pointer floor), `verse-reader-ink-archive.css` (viewport MQs), `verse-reader-reading-room.css` and `verse-reader-broadsheet.css` (element-width bands via `data-b`) | RD / L1–L3 | Two different responsive mechanisms coexist |
| Legacy modal path | `blocks/features/verseReaderBlock.jsx` (`OPEN_VERSE_READER` from `feedBlock.jsx:721`), renders `ReaderView` with `backLabel="Close"` | SV / RD | Separate from the three roots |
| Draft preview | `draftPreview/ReaderDraftPreview.jsx` (`/p/:token`, inert actions, placeholders) | RD | |

### Where Main reuses Reader code (do not break)

`main/feed/MainCommentsSheet.jsx` imports `ReaderDiscussionEntry`; `main/feed/useVersePresentation.js` reads the Reader identity font; `main/feed/commentReadFailure.js`, `main/messages/lib/lookIntoWorkPreview.js`; `pages/VerseCreatorFlow.jsx` imports `readerLayoutCatalog.js` for the layout selector. Commands: `commands/providers/readerCommands.js`, `commands/commandHandlerRegistry.js`.

## 2. Destinations and surfaces (all layouts share these semantics)

| Destination / surface | URL coordinate | Ink Archive (L1) placement | Reading Room (L2) placement | Broadsheet (L3) placement | Kind today |
| --- | --- | --- | --- | --- | --- |
| Archive home | `section=archive` | mast (title/Share/nav) → masthead → curator card + notes → Featured → Works heading + topic rail → index | top bar (title only) → identity band → setup → Featured → shelf note → Works + rail → context (notes, curator card, reference preview) → **dock** (Index · where · New/Share) | ribbon (title · Index) → **lead stage** (lead work, Begin reading/Save/Share, preview, Also in this edition, notes) → identity strip + counts → setup → catalogue (1 col) → colophon (curator, sources) | inline page |
| Topic filter | `topic=<key>` (push) | horizontal rail under Works heading | rail above Works + list in Index sheet | rail in catalogue head + list in Index sheet | inline filter (but **history entry**) |
| Saved | `section=saved` | nav pill | Index sheet room 02 | Index sheet room 02 | page swap in same scroller |
| References | `section=references` | nav pill | room 03 | room 03 | page swap |
| Curator | `section=curator` | nav pill | room 04 | room 04 | page swap |
| Archived (owner) | `section=archived` | nav pill (owner) | room 05 | room 05 | page swap |
| Profile | — | nav "Profile" (opens overlay) | "Your profile" / "Identity & profile" | same | dialog |
| Work | `work=<id>` (push) | replaces body in `.rd-scroll`; chrome stays | replaces canvas; top bar + dock stay | replaces body + "Next in the archive" strip; ribbon gets Back | page swap, **no scroll reset** |
| Focus | — (local state) | fixed full-screen layer | same | same | modal reading layer (Escape only; not on dismiss layer) |
| Compose / edit | — (no URL, no history) | replaces body | same + "Draft protected…" strip | same + strip | page swap; dirty guard intercepts nav/popstate/links/beforeunload |
| Index | — (local state) | n/a | `ReaderDialog` side sheet (left, 320px) | `ReaderDialog` side sheet (right, ≤404px) | dialog, on dismiss layer |
| Dialogs | — | identity editor, curator profile editor, member profile, text note, discard guard, destructive confirm | same | same | `ReaderDialog`; bottom sheets ≤680px; on dismiss layer (`platform/useDismissLayer.js`) |

## 3. State coverage per surface (as implemented)

| State | How it renders | Notes |
| --- | --- | --- |
| Loading | Ink: screen-reader live region only; L2/L3: `BusyStrip` "Resolving this archive — identity first, then works and references."; skeleton rows | Counting copy "Counting works…" in mast line |
| Empty (member) | first-run leaf/desk/edition-zero per layout | Ink shows owner guidance ("Suggested filing · rename or ignore") to members (capture A6) |
| Empty (owner) | same with "Publish the first work" | |
| Works failure | `ScopedFailure` (L2/L3 stage), `ReaderWorksIndex` error | identity/curator/sources remain |
| Total failure | `ReaderFatal` with retry | only when no runtime and no works |
| Offline | `OfflineStrip` | browser `online/offline` events only |
| Layout unknown | `ReaderLayoutUnavailable` | fail-closed |
| Denied / private work | `fetchWork` failure → "That work is unavailable." + URL repair | lack of access vs service failure not distinguished in this path (source) |
| Pending mutations | per-key `pending` map; `aria-busy`; "Working…" | |
| Toast | `.rd-toast` fixed bottom 24px | not safe-area aware |

## 4. Reader control inventory (non-Command Panel)

| Task | Control (label) | Where (phone) | Roles | Path | Save model |
| --- | --- | --- | --- | --- | --- |
| Open work | work title button `.rd-work-open`, featured card, "Begin reading" (L3) | lists | all | `openWork` → `GET /verses/:id/reader/works/:workId` when not local | navigation |
| Save / unsave work | "Save"/"Saved" | reader bar, row foot, L3 lead | members+ | `actions.toggleSave` → `/reader/works/:id/save` | immediate, per-key pending |
| Share work | "Share" | reader bar, row foot, L3 lead | all (hidden when archived; legacy modal hides for non-public) | `actions.shareWork` → `SHARE_POST` intent → `platform/sharePolicy.js` (**B5 editing**) | system share |
| Share archive | "Share" (mast/top bar/dock/sheet), "Share archive" (curator card) | chrome + curator card | all | `actions.shareArchive` | system share |
| Reading mode | "Ink" / "Paper" segmented | reader bar | all | local state (`paperMode`, not persisted) | immediate |
| Focus | "Focus" / "Close focus" | reader bar | all | local state | immediate |
| Turn page | "Previous page" / "Next page", ←/→/PgUp/PgDn, wheel, horizontal swipe ≥48px | byline row | all | `ReaderView.goToPage` | — |
| Open reference | reference row "Open" | work page, shelf | per Resource Core visibility | `actions.openResource` → fresh access link → `window.open` | — |
| Discussion | comment, reply, edit, delete, report | work page | per discussion contract | `NativeWorkDiscussion` (components/discussion) | optimistic, B5 delivery states |
| Profile | "Profile" / "Your profile" | nav / index | members | profile overlay, `/reader/profiles/**` | explicit save in dialog |
| Compose | "New work" / "New" / "Publish the first work" | mast / dock / sheet / first run | owner (`canManageWorks`) | `ReaderComposer` → works POST/PATCH | explicit "Publish work" / "Save changes"; dirty guard |
| Edit work | "Edit" | reader bar, row foot | owner | `beginCompose(work)` | explicit |
| Feature | "Feature"/"Unfeature" | row foot, L3 lead (not on phone) | owner | `actions.featureWork` | immediate |
| Archive / Restore | "Archive" / "Restore" | reader bar, row foot | owner | `requestArchive` / `requestRestore` → confirm dialog | confirm then immediate |
| Delete | "Delete" | reader bar, row foot | owner | `requestDelete` → confirm dialog | confirm then immediate |
| Archive identity | "Edit archive identity" | L2/L3 identity line; notes "Edit" | owner (`canEditArchiveIdentity`, `canEditNotes`) | identity dialog (title, notes, description) | explicit save |
| Curator profile | curator card actions / "Identity & profile" | curator card, index | owner (`canEditCuratorProfile`) | curator dialog (name, bio, links, favourites) → `/reader/curator/me` | explicit save |
| Add reference | "Add reference" | reference shelf | `canManageReferences` | Resource Core | explicit |
| Setup tasks | setup panel "Show steps", task buttons, dismiss | home | owner | `activateSetupTask`, `setSetupVisible` | local / derived |

The Command Panel controls are inventoried separately in `command-panel-presentation.md`.
