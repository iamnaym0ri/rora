# Reader on phones — technical investigation (coordinator report)

Verse lane · shared-client implementation owner (Claude, laptop) · 2026-10-17 Central / 2026-10-18 UTC
Audience: the Verse coordinator, via the owner. iMac leads experience design; the server investigates contracts.

## 0. Context, base and evidence class

| Item | Value |
| --- | --- |
| Kit | `rora-verse-claude-design-kit-2026-10-18.zip`, found at `C:\Users\Joshua\Documents\rora docs and prints\` (not in Downloads). 123/123 entries match `SHA256SUMS.txt`. Extracted to a new folder, `C:\Users\Joshua\rora-verse-reader\kit-2026-10-18-extract\`. The existing extraction beside the ZIP was left untouched. |
| Read | Kit `README.md`, `01`–`04`; `AGENTS.md`; `C:\Users\Joshua\rora-coordinator\b5\verse-lane-notice.md`; `b5\verse-lane-brief-2026-10-18.md`; latest B5 notes; `READER_ALTERNATIVE_LAYOUTS_BLUEPRINT.md` (historical) |
| Source base | `ce477fc694f2805db541b2a8eec67dae869cd584` = R3 `410590b876cda4a004462c2a02d66b242d098b1c` + one docs commit. No source differs between the two. This is the B5 base, and the merge-base of all three B5 tips. |
| Worktree / branch | `C:\rw\verse-reader`, local branch `verse/reader-investigation`. It is outside every B5 worktree. Not pushed. `vercel.json` keeps `git.deploymentEnabled: false`. |
| B5 tips compared | android `9bede78cb3121aa77d67715f95008fdb9e0b1bc2` · server `c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0` · ios `ec19d603` |
| Evidence class | **Source only.** No phone, install, browser render, deploy, SQL or production read was used; all phone access goes through the owner. Every finding below is one of: **SRC** (proven by source), **ARITH** (computed from source CSS, needs a device measurement) or **HYP** (needs reproduction). Nothing here is device-observed. |
| Helpers | Three read-only helpers mapped the shell, the Command Panel, and the Main/Aesthetic patterns plus B5 overlaps. I spot-checked their key claims against source. Their full notes are in the evidence folder (§10). |

## 1. What "Reader" actually is (identities)

There are **three** registered layouts, not two (`blocks/features/reader/presentation/readerLayoutCatalog.js:25-29`):

| Key | Label | Status | Root | Layout CSS |
| --- | --- | --- | --- | --- |
| `reader.layout.ink_archive.v1` | Ink Archive | **canonical**; every Reader Verse with no `layoutKey` renders it (`readerLayoutCatalog.js:113`) | `roots/ReaderInkArchiveRoot.jsx` | `verse-reader-ink-archive.css` |
| `reader.layout.reading_room.v1` | Reading Room | alternative "A" | `roots/ReaderReadingRoomRoot.jsx` | `verse-reader-reading-room.css` |
| `reader.layout.broadsheet.v1` | Broadsheet | alternative "B" | `roots/ReaderBroadsheetRoot.jsx` | `verse-reader-broadsheet.css` |

How the pieces fit:
- **Mount chain:** `blockPayload.js` (`readerArchive`) → `Verse.jsx` → `blocks/features/readerArchiveBlock.jsx`. That file mounts one `useReaderRuntime` (1,373 lines: transport, drafts, history, discussion, Resource Core) above a fail-closed registry (`readerLayoutRegistry.js:91-103`). One root is mounted at a time.
- **Shared by all three roots:** `ReaderView.jsx` (the work page), `ReaderDialog.jsx`, `ReaderComposer.jsx`, `parts/ReaderParts.jsx`, `parts/ReaderOverlays.jsx` and the 1,894-line `verse-reader.css`.
- **Layout is fixed at creation.** It is chosen in `VerseCreatorFlow.jsx`, it is structural (not appearance), and it is locked afterwards (`verseService.js:20551-20587`). The server owns the list in `backend-logic/verseArch/reader/layoutSelection.js`, pinned by `readerLayoutSelectionContract.mjs`.

**Scope question for the coordinator.** "Both layouts" presumably means Reading Room and Broadsheet. But Ink Archive is what every Reader Verse created before the layout coordinate renders, so it is probably most live Reader traffic. Every shared repair below lands on it too. **Server ask:** count live Reader Verses by `layoutKey`.

## 2. Surface map

Paths are under `rora-frontend/src/` unless noted.

| Area | Where it lives | Phone behaviour today |
| --- | --- | --- |
| **Shell** | `main.jsx:133` routes `/verse/:verseName/*` outside Main, so MainShell unmounts (`main/MainShell.jsx:931-947`). The tree is `div.rora-verse-runtime.is-phone` (`verseNav.jsx:5986`) → `Verse` → `.v-overlay-root` alongside `.verse-surface` (`Verse.jsx:559-726`) → `.layout-stack` → `.rd` | No Main top bar or dock. The only shell chrome is the floating Command launcher. |
| **Scroll** | Shell default: `.verse-surface` scrolls itself (`verse.css:1-16`); at ≤900px every self-verse stack switches to page-flow scrolling (`verse.css:16446-16454`). Reader overrides this and pins one scroller, `.rd-scroll` (`verse-reader.css:59-70, 358-369`). Below 600px, html/body/#root are frozen (`index.css:85-92`). | **Reader's scroll ownership is correct**: one inner scroller, as in Main and Aesthetic. Other recipes re-pin the chain by hand (`verse-showcase.css:28-35` etc.). |
| **Viewport** | The native build sets `viewport-fit=cover, user-scalable=no` (`vite.mobile.config.mjs:42-46`). `capacitor.config.ts`: `zoomEnabled:false`, iOS `contentInset:'never'`, `SystemBars insetsHandling:'disable'`, `server.hostname:'localhost'`. | Drawn edge to edge, so the page must pad itself for the status bar and gesture bar. |
| **Safe area** | `--verse-safe-top/bottom` exist on the phone runtime root (`verse.css:18310-18320`) but are applied only to overlays and the loading screen. Reader CSS uses an inset twice (`verse-reader.css:1478`, `:1891`); the three layout sheets use none. | Chrome may sit under the status bar or notch; bottom bars (the Reading Room dock) under the gesture bar. ARITH/HYP. |
| **Keyboard** | Android is never resized; `MainActivity.java:134-173` → `platform/nativeKeyboard.js` sets `--rora-keyboard-cover`. `useKeyboardInset` writes `--mobile-keyboard-inset` on the Verse root (`verseNav.jsx:615-617`), but the Verse root never sets `data-mobile-keyboard` the way Main does (`MainShell.jsx:2216`). | Reader CSS reads no keyboard variable. Inputs in sheets (identity/curator editors, Command Panel) can sit under the keyboard. HYP. |
| **Navigation / Back** | Reader writes `?section=&topic=&work=` with raw `history.pushState` and keeps React Router's `idx` (`useReaderRuntime.js:180-196`; `readerRuntimeModel.js:162-170`). Android Back follows the platform back stack: layers first, then history (`NativePlatformBridge.jsx:304-316`). `ReaderDialog` registers a layer (`ReaderDialog.jsx:63`). The self-Verse Back seal is at `verseNav.jsx:991-1033`. | Back works per work and section. **No swipe back** anywhere in a Verse. Focus mode is a dialog but registers no layer. The only shell exit is the launcher → panel → Exit Verse. |
| **Media** | Works have no cover art; the only images are avatars, through `components/media/ProtectedImage.jsx`/`ProtectedAvatar.jsx`. References: links and files open through `window.open` (`useReaderRuntime.js:829-847`), which the native bridge rewrites to the in-app browser or a native attachment export (`NativePlatformBridge.jsx:340-346`). Text notes open in a dialog. | Every PDF or file leaves the Rora surface for a browser sheet. A design point, not a defect. |
| **Discussion** | Inline at the end of the work (`ReaderView.jsx:560-564`), rendered by the shared `components/discussion/NativeWorkDiscussion.jsx` (B5 territory) with Reader's `ReaderDiscussionEntry`. Composer sits at the top of the section; "Load earlier discussion" button. | Desktop-card composition (`.rd-discussion` 28px padding, 18px radius; `verse-reader.css:1497`). |
| **Command Panel** | Floating launcher `blocks/features/selfVerseCommandLauncher.jsx` (CSS `selfVerseCommandLauncher.css:240-256`: phone puck 44px at top safe+64, right 12, drift animation) → action-sheet overlay → `CommandPanelBlock`. Panel CSS lives in `verse-channel-hub.css`. | **Modal plate** inset 6px (`verse.css:18361-18380`) with about 11 horizontally scrolling section tabs. Hardware Back closes the whole panel; unsaved forms aren't guarded. Details in §5. |

## 3. Why it clips, feels cramped and behaves like a webpage

### 3a. Root cause (SRC; the design-process evidence is in the files' own comments)

The Reader was **composed for desktop and squeezed down at width breakpoints**. It was never laid out as a phone screen.
- `verse-reader.css` describes the work page as "a WORD-PROCESSOR page… US Letter at 96dpi… ~880px wide with ~1in margins" (`:120-128`, `:1373-1405`). Its geometry notes are measured at 1440×900 (`:48-51`, `:198-201`).
- On phones it applies desktop-derived steps of 1024/900/760/680/380px (`:1543-1680`). It never uses the shell's own phone query (599.98px) or the `.rora-verse-runtime.is-phone` marker.
- The alternatives were certified by "no element exceeds its box" checks at 1440…320 browser frames (`READER_ALTERNATIVE_LAYOUTS_BLUEPRINT.md` §8, §16, §18). That proves nothing overflows. It does not prove the composition works on a phone.

The result is a stack of compressed desktop bands: identity, setup, featured, works, then context columns stacked underneath.

### 3b. Specific causes

| ID | Cause | Class | Responsibility | Evidence |
| --- | --- | --- | --- | --- |
| **S1** | No safe-area handling for recipe chrome or bottom bars on an edge-to-edge WebView | SRC; visual HYP | Shared infra (meet point) | §2; `verse-reader-ink-archive.css:42-47` (sticky chrome, `padding:14px`, no inset) |
| **S2** | The floating Command puck sits over recipe content. Each layout reserves a gutter for it by hand (Reading Room moved the reserve to the work toolbar after the puck covered "Focus"/"Archive" at 390: `verse-reader-reading-room.css:331-346`; Broadsheet `:428-432`; Ink `:36-42, 309`). | SRC | Shared Verse runtime (Verse lane) | The source of the repeated "clipped under the puck" fixes |
| **S3** | iPhone outer native-scroll hold covers only `/main` (base `SceneDelegate.swift:67-89`). B5's `RoraMainScrollPolicy.swift:9-12` adds `/profile` and says "Do not extend this to recipe /verse/... routes". The Verse body is not `position:fixed` (`index.css:85-92` vs `main/main.css:67-74`). | SRC gap; severity HYP (iPhone) | Shared infra; native is **B5-owned** | Risk: the B4-R-IOS-01 whole-page pan coming back inside a Verse |
| **S4** | Keyboard insets don't reach Verse sheets or footers; no `data-mobile-keyboard` on the Verse root | SRC; repro HYP | Shared meet point | `nativeKeyboard.js:105-111, 144-163` |
| **S5** | No larger-text handling in any Verse CSS (`platform/textScale.js` marker; 38 rules in `main.css`, 0 in Verse CSS) | SRC; clipping HYP | Shared meet point + recipe | Likely clipping at system text ≥112% |
| **S6** | Unscoped global `button { width: fit-content; }` | SRC | Shared (app-wide; regression-sensitive) | `verse.css:375-377` |
| **S7** | No swipe back or swipe-to-dismiss anywhere in a Verse. Reader bottom sheets draw a decorative grab handle with no drag. | SRC | Shared runtime + Reader | `verse-reader.css:1887-1890`; `ReaderDialog.jsx` has no touch handling |
| **S8** | Phone mode is gated at 600px, so landscape phones and foldables get the desktop shell | SRC | Shared infra | `main/mobile/useMobileViewport.js:3` |
| **R1** | **Work toolbar holds up to 9 controls in one row** (Back to archive · Archived · Ink/Paper · Focus · Save · Share · Edit · Archive/Restore · Delete). Below 900px it just wraps; with 44px touch floors that is 2–4 rows of pills before the title. | SRC + ARITH | Reader, all layouts (`ReaderView.jsx:403-463`) | `verse-reader.css:964, 1631-1663, 1668-1672` |
| **R2** | **The work body is a fixed-height, sideways-paged sheet inside a vertical scroller.** Phone height is `clamp(400px, 62vh, 620px)` (about 523px on an 844px-tall screen), `overflow:hidden; touch-action:pan-y`; a 48px horizontal swipe turns a page (`ReaderView.jsx:302-334`). You scroll down past the toolbar, title and byline to reach the page, then swipe sideways inside it, then scroll on to the references and discussion. | SRC + ARITH | Reader, all layouts | `verse-reader.css:1406-1433, 1576`. Also collides with the owner's "swipe right is back everywhere" once swipe back exists. |
| **R3** | Dialogs: centred desktop cards at `min(620px,96vw)` / `80vh` become bottom sheets only at ≤680px, with no drag. The index sheets are side sheets at `min(320px, 92%)`. | SRC | Reader, all layouts | `verse-reader.css:1257-1258, 1797-1817, 1879-1891` |
| **R4** | **No scroll restoration**: the list and the open work share `.rd-scroll`; opening or closing a work swaps its contents without saving or restoring `scrollTop` | SRC; HYP | Reader runtime | No scroll position code in `useReaderRuntime.js`; `openWork`/`closeWork` at `:418-428` |
| **R5** | **"Share archive" builds an app-local link**: `${window.location.origin}${path}` (`useReaderRuntime.js:799-818`, `readerRuntimeModel.js:244-249`). In the app the origin is `https://localhost` (Android) or `capacitor://localhost` (iOS) (`capacitor.config.ts`). The failure copy says "Copy it from your browser's address bar". Work share is fine: it goes to Main's share sheet via `SHARE_POST`. | SRC (likely real defect) | Reader runtime | Fix through the canonical-link helpers (`platform/native.js:26-33`) and B5's canonical `/s/...` grammar |
| **R6** | Reader runs its own unstyled web toast (`.rd-toast`, `verse-reader.css:1247-1254`, `bottom:24px`, no inset), including for access errors (`useReaderRuntime.js:156-160, 834-846`). Since 17 Oct the owner wants Rora's internal toast for action outcomes (animated check, or red X) and in-place errors otherwise. | SRC | Reader runtime + all three roots (`…InkArchiveRoot.jsx:426`, `…ReadingRoomRoot.jsx:613`, `…BroadsheetRoot.jsx:723`) | Use B5's `confirmRora`/`failRora` once merged |
| **R7** | Composer topic field uses `<datalist>` (`ReaderComposer.jsx:200`): the cheap system UI the owner replaces with Rora-styled pickers. The body textarea is a desktop `resize: vertical` box. | SRC | Reader | `verse-reader.css:1073-1074` |
| **R8** | Desktop rhythm carried to phones: 9.5px tracked mono kickers, `.rd-iconbtn.sm` 26px, curator cards and the noteboard as bordered 18px-radius panels with `min-block-size:200px`, an archive-identity band plus counts before content | SRC | Reader, mostly shared vocabulary | `verse-reader.css:395-400, 1240, 1317-1322, 1665-1666` |
| **L-RR** | Reading Room on phone: title-only top bar plus a bottom **dock bar** (Index · where-you-are · New/Share), left index sheet, a horizontal topic rail repeated above Works, and the context column (noteboard, curator card, reference shelf) stacked **after** the whole works list | SRC | Reading Room only | `ReaderReadingRoomRoot.jsx:195-205, 321-360, 569-586`; dock has no bottom inset |
| **L-BS** | Broadsheet on phone: 52px ribbon (title + Back/Index); lead stage stacked; catalogue one column; colophon and sources stacked last; trailing index sheet; under 360px the ribbon wraps into two rows | SRC | Broadsheet only | `ReaderBroadsheetRoot.jsx:613-646`; `verse-reader-broadsheet.css:38-56` |
| **L-IA** | Ink Archive on phone: sticky three-track masthead recomposed at ≤680px into title + actions + horizontal section rail. The blueprint itself logged the canonical title/action overlap (R-11) as "not applied here" (§16). | SRC; current state needs a device check | Ink Archive only | `verse-reader-ink-archive.css:230-339` |

### 3c. Shared infrastructure vs recipe vs layout

- **Shared mobile infrastructure** (meet points; B5 for native): S1, S3, S4, S5, S6, S8. These are the same for Channel Hub and Showcase. Fixing them once removes a whole class of per-recipe patches.
- **Shared Verse runtime** (Verse lane): S2 (launcher) and S7 (gestures and sheets), plus the Command Panel shell (§5).
- **Reader, all layouts** (recipe-shared `ReaderView`/`ReaderDialog`/runtime): R1–R8. This is where most of the "webpage" feeling lives: the work page, the dialogs and the feedback.
- **One layout only**: L-RR, L-BS, L-IA. These are composition, so iMac's design decides them.
- **Configuration / contract**: R5 (canonical share grammar), and Command Panel ledger items L5–L7 and L14 (§5).

## 4. Reusable Main and Aesthetic quality patterns

| Pattern | Source | Reuse decision |
| --- | --- | --- |
| Fixed frame, one inner scroller, full-route layers that inert the content, bottom tab bar | **Aesthetic phone runtime** `src/verses/aestheticPhone/AestheticPhoneShell.jsx:577-675`, CSS `verse-aesthetic-phone.css:22-40, 151-165, 295-305`; mounted as a special case at `verseNav.jsx:622` | **The model to follow.** It proves a dedicated phone shell works inside React/Capacitor. Copy the structure, not the Aesthetic skin. |
| Phone tokens (`--mobile-safe-*`, topbar 48, dock 58, overlay z) and the `data-mobile-keyboard` contract | `main/main.css:1131-1176`; `MainShell.jsx:2216` | Re-create on `.rora-verse-runtime.is-phone` (meet point). Don't import Main CSS: it is scoped to `.main-shell-root`. |
| Swipe-down-to-close for sheets "outside the main shell", Reduce Motion aware | `platform/useSwipeDownToClose.js:14-87` | Use as-is in `ReaderDialog` (already in Reader's import tree). |
| Back layers / dismiss | `platform/backStack.js`, `useDismissLayer.js` | Use; don't edit (platform is app-shell territory). |
| Sheet handle, swipe back, sideways-gesture arbitration | `main/mobile/useSheetHandle.js`, `swipeGestures.js` (`useSwipeBack :189`, `trackSidewaysSwipe :57`, `settleTranslate :144`) | B5-owned. Mechanics already run outside Main (`pages/VersePreviewPage.jsx:33`). Import after B5 merges, or ask B5 to lift them into `platform/`. |
| Field reveal and composer reveal | `main/mobile/useFormFieldReveal`, `components/discussion/useComposerReveal.js:16` | Composer reveal is already used by Reader discussion. Form reveal is needed for editor sheets. |
| Larger-text marker | `platform/textScale.js:57-68` | Key Verse CSS on `html[data-rora-text-scale]`. |
| Toast for action outcomes | `platform/confirmRora.js` (B5 adds `celebrate`/`failRora`), `AppNoticeHost.jsx` | Replace `.rd-toast`. |
| Image space reservation | `components/media/ProtectedImage.jsx:21-37` (`aspectRatio`) | Pass `aspectRatio` wherever the size is known. |
| Motion | `platform/motionPreference.js`; iOS curve `.32,.72,0,1` (`main.css:1211-1213`) | Use for sheet and transition timing. |

What **not** to reuse directly: `MobileBottomSheet`/`MobileDrawer`/`MobileActionSheet`. They portal only into `.main-shell-root.is-phone` (`MobileOverlayPrimitives.jsx:16-33`) and their CSS is scoped there.

## 5. Command Panel (presentation) — findings

**Today.** One intent (`OPEN_COMMAND_PANEL`), many entry points: the puck, Cmd/Ctrl+K, identity "Manage", Reader add-reference, new-Verse setup and Exit Verse. The tier comes from capabilities (operator / member / visitor; `commands/verseAuthority.js:849-885`). On phones it is a nested-`aria-modal` plate with about 11 scrolling section tabs. Problems with it:
- Hardware Back closes everything (`Verse.jsx:509`).
- Unsaved forms aren't guarded.
- Handoffs close the panel and don't return to it.
- Keyboard-aware sizing exists only for Channel Hub (`verse-channel-hub.css:6310-6321`).

Design Studio is a separate overlay; Apply reloads the page.

**Control inventory.** 34 rows (full table in the evidence file). Reader-relevant facts:
- Layout is creation-locked: show it as a read-only row.
- Archive identity and curator are each saved by **two parallel writes** that can half-land.
- The archive description writes the Verse-wide tagline.
- There is no rename or visibility control anywhere.
- Reader has no report-review queue.
- Mute isn't enforced by Reader code.

**Logic ledger for the final phase** (do not fix inside the presentation work, except where noted):

| Item | Finding | Evidence |
| --- | --- | --- |
| L1 | Member "Report this Verse" dead-ends | `commandPanelBlock.jsx:428-440, 665-672` |
| L2 | Add-reference round trip closes the panel | `useReaderRuntime.js:793-797` |
| L3 | "Continue setup" counts completed tasks | `runtimeCommands.js:51-52` |
| L4 | Reader setup is never recorded | |
| L5 | Bridge ignores the handler result, so refusals look like success | `recipeRuntimeActionRegistry.js:39-54` (verified) |
| L6 | Non-atomic dual writes | `useReaderRuntime.js:873-891, 1016-1032` |
| L7 | Description → tagline | `compiler.cjs:426,449,780` |
| L8 | Legacy design sheet: 7/8 dead controls, "saved locally", unconfirmed Reset | `actionSheetBlock.jsx:1175-1218, 1320-1325` |
| L9 | Focal point can't be saved | |
| L10 | Six rows are search-only | |
| L11 | No Reader moderation queue | |
| L12 | Mute is unenforced | |
| L13 | Legacy-design retirement guard covers Channel Hub only | |
| L14 | Front-end and back-end flags must agree | Operator confirms; we don't change it |
| L15 | Reopening on a different section doesn't navigate | |
| L16 | Verse info → settings page | |
| L17 | No rename/visibility | |
| L18 | Archive Verse is misfiled; "archived" is local only | |
| L19 | Missing test file | |
| L20 | Share uses the Reader toast | |

L2, L5 and L15 are **presentation-enabling**: a full-page panel with subpages needs the bridge to report real outcomes and to navigate between sections. Include them in the presentation slice.

**Shape the redesign can take.**
- A phone full page with its own subpage stack and one Back layer per subpage.
- A **presentation-level** section index over the existing 11 section keys (`commandPanelContract.cjs:28-39, 977-997`). This needs no compiler or manifest change. The six-group hypothesis (Identity, Appearance and layout, Content, People and access, Discussion/moderation, Advanced management) maps onto them.
- Current-value summaries today need several reads (`/reader/runtime`, `/design/visuals`, `recipeState`, members, roles). A single summary read is a **server contract question**.
- Pinned tests that will need deliberate updates:
  - `self-verse-command-launcher.spec.ts:721-800` (phone geometry)
  - about 25 Playwright specs on panel data-roles
  - `readerCommandsContract.mjs`
  - the inventory/destination/intent snapshots
  - `src/commands/__tests__` (9 tests)
  - `__harness__/CommandExecutionHarness.jsx`

## 6. Exact MAIN-B5 overlaps

B5 android touches exactly two recipe files and no Verse-lane CSS: no `src/verses/**`, `verseNav.jsx`, `verse.css`, `verse-reader*.css`, `src/commands/**` or `src/designStudio/**`. B5 server changes no Reader route (`verseArch/reader/**` and `recipes/**` show an empty diff). Reader comments stay on the v1 comment function because Reader passes no receipt (`readerRuntimeService.js:1284-1290`).

| File | B5 change | Implication |
| --- | --- | --- |
| `blocks/features/reader/ReaderView.jsx` (android `740ae3e9`) | `ReaderDiscussionEntry` gains optional `timestamp`/`editedSuffix`; body becomes `<p>{text}{editedSuffix}</p>` | **Must sequence.** Rebase onto B5 or carry the 3-line hunk exactly. `MainCommentsSheet.jsx:19` imports `ReaderDiscussionEntry`, and B5's `docs/reports/main-batch5/android/comment-cluster-evidence/reader-proof.js` drives it. Keep the export, props, classes (`rd-thread-content`, `rd-reply`, `rd-comment-author`, `rd-comment-avatar`, `rd-comment-actions`, `rd-alink`) and button names. |
| `components/discussion/*` (`useCommentController.js`, `discussion.css`, `ReplyGroup.jsx`, new `readCommentWindow.js`, `useBackgroundRefresh.js`, `CommentTime.jsx`) | `mainSurface` refresh, keyed edits for non-native, delivery styling | Behaviour is safe for Reader: native, no `mainSurface`, so "Native Reader/Showcase edits remain unkeyed" (B5-01.2). **Do not edit from the Verse lane.** To match Main's relative ages and trailing "edited", reuse `CommentTime`/`EditedMark` after B5 merges. |
| `platform/native.js`, `useReliableAction.js`, `reliableActions.js`, `confirmRora.js`, `NativePlatformBridge.jsx` | Additive | Safe; consume, don't edit. |
| `index.css` | `.vs-createButton` only | Reader's dependency (`index.css:85-92`) is unchanged. |
| Main code that depends on Reader | `useVersePresentation.js:5` (`readerPresentationStyle`, token `--rdz-work-title-font`); `commentReadFailure.js:1` (`readerErrorMessage`); `lookIntoWorkPreview.js:1` (`normalizeWork`); `verseNav.jsx:72` (`READER_HISTORY_STATE_KEY`); Main CSS on `.rd-*` comment classes (`main/feed/feedBatch.css:304-329`, `main.css:37527`); Main posts to `/verses/:id/reader/works/:id/discussion` (`main/feed/commentModel.js:7-10`) | **Keep these exports, tokens and classes stable.** |
| iOS native | `RoraMainScrollPolicy.swift` explicitly excludes `/verse/*` | Any widening is a B5 decision (S3). |

## 7. Implementation constraints (for the shared React/CSS work I will own)

1. **Territory.**
   - Verse lane: `blocks/features/**`, `commands/**`, `designStudio/**`, `backend-logic/verseArch/**`.
   - Meet points (tell the owner before editing): `verses/**`, `verseNav.jsx`, `Verse.jsx` overlay host, `verse.css` phone-runtime block (`:18310-18412`), `index.css:85-92`, the Main→Verse route.
   - B5-owned (no edits): `main/**`, `components/**` (including `components/discussion/**` and `components/media/**`), `platform/**` (use only), and the native projects.
2. **Contracts to preserve.**
   - The fail-closed layout registry and the server list it mirrors.
   - The frozen Design Studio contract: 8 surfaces, 12 coordinates, `--rdz-*` roles.
   - The `readerLayoutBands.contract.mjs` JS/CSS band agreement (it moves together with any band change).
   - Reliable-action semantics: same operation ID and payload, status-first recovery.
   - Membership and invite-only privacy.
   - The B4 iPhone outer-scroll hold.
   - The Main-facing exports listed in §6.
3. **Applies to every Reader Verse**, through the recipe and runtime. No demonstration-Verse special cases; all three layouts and the bound and unbound design states are covered.
4. **No backend, SQL, env or deploy changes** in this lane during B5. Contract needs go to the server through the owner.
5. **Phone access only through the owner**, with in-place upgrades. Account 30 had 16 drafts, account 28 had 32 drafts and 3 failed shares at the B5 snapshot; preserve all of them.

## 8. Proposed repair order (dependency-ordered; awaiting reconciliation with iMac and server)

1. **Reconcile and pin.**
   - Execution base = B5's merged android candidate (or rebase onto it), so `ReaderView.jsx` and `components/discussion` carry B5's work.
   - Owner approval for the meet-point files in step 2.
   - Route the S3 question to B5's iMac.
2. **Shared Verse phone shell contract** (meet point; one change that all three recipes inherit). On `.rora-verse-runtime.is-phone`:
   - Publish safe-area tokens and set `data-mobile-keyboard`.
   - Pad `.verse-surface` for the safe area.
   - Formalise the single-scroller contract so recipes stop re-pinning height chains.
   - Add text-scale hooks.
   - Scope the global `button` width rule with a regression check (S6).
   - **Dock the Command launcher into a recipe-declared chrome slot on phones** instead of floating over content, and remove the per-layout reserves; stop the drift animation (S2).
3. **Shared recipe overlay behaviour.** `ReaderDialog` becomes a real phone sheet:
   - Full width, safe-area and keyboard aware.
   - `useSwipeDownToClose`.
   - Focus, inert and Back layer preserved.
   - Focus mode gets a Back layer.

   The same pattern serves Showcase and Channel Hub dialogs later.
4. **Reader runtime fixes** (all layouts, low design risk):
   - R4 scroll save/restore per nav key, and top-of-work on open.
   - R5 canonical archive share link.
   - R6 Rora toast for outcomes and in-place errors.
   - R7 Rora picker instead of `<datalist>`.
5. **Reader work page on phones** (shared `ReaderView`; design input from iMac):
   - A compact app bar: Back, title, and an overflow menu for Save/Share/Edit/Archive/Restore/Delete.
   - Ink/Paper/Focus move into a reading-settings sheet.
   - A reading-body decision (R2, §9).
   - A discussion entry with a bottom-docked composer, carrying B5's comment markup.
6. **Layout compositions on phones**, in the order iMac decides. Reading Room, Broadsheet and Ink Archive stay structurally distinct and are built from the step 2–5 primitives.
7. **Command Panel phone full page.** Subpage stack with Back layers, an index over the existing keys, dirty guards, and L2/L5/L15. Then the logic ledger later.
8. **Typography, motion and resilience pass**, then **device review on both platforms** through the owner. Then one guarded handoff.

The first slice I can start once this is reconciled is steps 2–4. They are mostly mechanical and design-neutral, and they remove the shared causes before any composition work.

## 9. Decisions needed (material only)

1. **Reading on phones (R2).** Keep the fixed-height sideways-paged sheet, or switch phones to continuous vertical reading (keeping pages for tablet and desktop)? This decides the work page and whether swipe right can mean Back inside a work. iMac's experience design should own it; it may need the owner.
2. **Ink Archive scope.** Is the canonical layout part of this pass, or held at shared fixes only?
3. **Launcher on phones.** Dock it into recipe chrome (recommended) or keep a floating puck. This affects every recipe and B5's launcher geometry test.

## 10. For the coordinator: cross-lane items and B5 answers

**To B5 (via the owner):**
- **S3:** would B5 consider holding the outer native scroll on `/verse/*`? First a reproduction on account 28 inside a Verse, then B5's decision. No Verse edit to native.
- Confirm the B5 android candidate SHA to rebase onto. `ReaderView.jsx` will be edited after it.
- Optional: lift `useSwipeBack`/`settleTranslate` into `platform/`.

**To the server (contracts):**
- Reader Verse counts by `layoutKey`.
- A single Command Panel summary read: feasible?
- Atomic identity+notes and curator+favourites saves (L6).
- Description vs tagline (L7).
- Reader report-review queue and mute enforcement (L11, L12).
- The canonical `/s/` target for a whole Reader archive (R5). B5 defines verse-post, post and profile only.

**To iMac (design):** §9 items 1 and 3, and the per-layout phone compositions.

**Answers to B5's questions** (verse-lane brief §6):
1. This session accessed no phone, installed nothing and created no draft or action. It cannot speak for other Verse-lane agents.
2. Branch `verse/reader-investigation`, local only. No file in B5's §2 list, and no §4 table or function, has been changed.
3. No deploy, env change or production SQL is planned.

**Device checks to schedule through the owner**, with no rows created:
- A16: WebView version and font scale; S1 insets; keyboard over an editor sheet; Back after Exit Verse.
- iPhone: in-Verse page pan (S3).
- Both: R1/R2 measurements on a long work.
- Both: Command Panel L1/L2.

**Evidence folder** (helper notes, copied from the session scratchpad):
`C:\rw\verse-reader\docs\reports\verse-experience\reader\reader-investigation-2026-10-17-evidence\`
- `shared-shell-findings.md`: shell, scroll, viewport, keyboard, Back, ranked shared defects
- `command-panel-inventory.md`: full 34-row control table, ledger, test list
- `main-aesthetic-patterns-and-b5-overlaps.md`: patterns, Reader import tree, B5 diffs

**Status.** Investigation only. No product source changed, nothing fixed. Every item above is open, and nothing is device-verified.
