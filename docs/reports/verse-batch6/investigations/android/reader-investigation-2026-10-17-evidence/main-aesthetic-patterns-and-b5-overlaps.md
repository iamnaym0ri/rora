# Reader phone redesign: reusable Main/Aesthetic patterns and the exact MAIN-B5 overlaps

Agent C, read-only investigation, 2026-10-17.
Base checkout: `C:\rw\verse-reader` at `ce477fc694f2805db541b2a8eec67dae869cd584` (R3 410590b8 + docs). All three B5 branches have this commit as their merge-base.
B5 tips: android `9bede78cb3121aa77d67715f95008fdb9e0b1bc2` (16 commits), server `c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0` (18 commits), ios `ec19d603937fae926b34d98ffd03e721540610bd` (10 commits).
Paths below are relative to `rora-frontend/` unless they start with `backend-logic/`. Line numbers are at ce477fc6 unless marked B5.

Supporting files in this folder:
- `b5-{android,server,ios}-stat.txt` / `-files.txt`: full `git diff --stat` / name lists against ce477fc6
- `reader-closure.txt` (102 files at base), `reader-closure-b5a.txt` (104 at the B5 android tip), plus `*-why.txt` (the importer of each file)
- `aesthetic-closure.txt` (73 files), `closure.mjs` (the static import walker)
- `b5a/` is a source export of the B5 android tree, used only to compute the closure. Do not read it.

---

## 0. How the Reader is mounted (the recipe host)

- Registry: `src/blocks/blockPayload.js:51` imports `ReaderArchiveBlock`, and `:152` registers it as `readerArchive`. The legacy `verseReader: VerseReaderBlock` (the `OPEN_VERSE_READER` modal) is at `:21` and `:110`.
- Upward chain: `src/Verse.jsx:15` (blockPayload) → `src/verseNav.jsx`, which wraps every Verse in `.rora-verse-runtime[.is-phone]` (`verseNav.jsx:615-637`, render at `:5986-5991`).
- Host: `src/blocks/features/readerArchiveBlock.jsx`. It runs one `useReaderRuntime`, then the layout registry (`reader/presentation/readerLayoutRegistry.js`), then one of `roots/ReaderInkArchiveRoot.jsx`, `ReaderReadingRoomRoot.jsx` or `ReaderBroadsheetRoot.jsx`. CSS cascade is set at `:40-49` (verse.css, verse-reader.css, then the three layout sheets).
- The draft preview reuses the same contract: `src/draftPreview/ReaderDraftPreview.jsx:15-19`.

**Main also imports from the Reader.** These exports must survive a redesign:

| Consumer | Reader export |
|---|---|
| `src/main/feed/MainCommentsSheet.jsx:19` | `ReaderDiscussionEntry` (ReaderView.jsx) |
| `src/main/feed/useVersePresentation.js:5` | `readerPresentationStyle` (readerPresentationTokens.js); reads `--rdz-work-title-font` |
| `src/main/feed/commentReadFailure.js:1` | `readerErrorMessage` (readerRuntimeModel.js) |
| `src/main/messages/lib/lookIntoWorkPreview.js:1` | `normalizeWork` (readerWork.js) |
| `src/verseNav.jsx:72` | `READER_HISTORY_STATE_KEY` (readerRuntimeModel.js) |
| `src/pages/VerseCreatorFlow.jsx:48` | readerLayoutCatalog.js |
| tests: `src/main/contracts/editOutcome.test.mjs`, `src/api/__tests__/serviceNoticeStore.test.mjs` (B5) | `readerErrorMessage` |

Main CSS that targets the Reader's comment DOM:
- `src/main/feed/feedBatch.css:304-329`: `.rd-comment-avatar`, `.rd-comment-author`, `.rd-thread-content > p`, `.rd-reply > p`, `.rd-comment-actions`
- `src/main/main.css:37527`: `.main-look-work-discussion .rd-thread`
- B5 `components/discussion/discussion.css` (described in §2)

Main's comment sheet sends Reader comments to the Reader's own native route, `/verses/:id/reader/works/:workId/discussion` (`src/main/feed/commentModel.js:7-10`).

---

## 1. Task 1: reusable quality patterns

Territory: B5 owns `src/main/**` and `src/components/**`. The Verse lane owns `src/blocks/features/**`, `src/commands/**` and `src/designStudio/**`. Shared: `src/verses/**`, verseNav, the Main→Verse route, and `src/platform/**`.

Who edits `src/platform`: since August, nearly every commit there comes from the Main/app tracks (mobile 14, messages 12, app 9, push 6, android 6, other 16). The one Verse-side commit is `d5d6c698 feat(command-panel)`. B5 itself changes 10 platform files. Treat platform as app-shell/Main-owned: the Verse lane consumes it and should not edit it without sequencing.

### 1.1 Shell structure: a fixed frame with a single inner scroller

**Main**
- `src/main/main.css:1131-1160`: `.main-shell-root.is-phone` is the phone root. It defines the tokens `--mobile-safe-*`, `--mobile-topbar-height: 48px`, `--mobile-dock-height: 58px`, `--mobile-keyboard-inset` and the z-layers, and sets `height: 100dvh; overflow: hidden`.
- `:1166-1176`: `.main-shell-stage` pads for the topbar, the dock and the safe areas, with `overflow: hidden`.
- `:1240-1255`: `.main-mobile-topbar` is `position: fixed`, padded by the safe-top inset, with blurred glass.
- `:1441-1454`: the floating dock, which hides while the keyboard is open (`.is-keyboard-open`).
- Each section owns its scroller. For example, `:391-403` makes `.main-feed-stream` a flex column with `min-height: 0`, and the head row is `flex: 0 0 auto`.

**Aesthetic (Verse id 1)**
- `src/verses/aestheticPhone/AestheticPhoneShell.jsx:577-675`: `.av-phone-shell` holds the Topbar, then `<main class="av-phone-content">` (the one scroller), then full-route layers, then the TabBar. While a layer is open the content is `inert` and `aria-hidden` (`:603-604`).
- CSS in `verse-aesthetic-phone.css`:
  - `:22-30` geometry tokens (`--av-topbar-h: 50px`, `--av-tabbar-h: 58px`, `--av-tab-clear: 86px`, `--av-safe-*`)
  - `:32-40` z-layer scale
  - `:151-165` the shell is a grid (`auto 1fr auto`, `height: 100dvh`, `overflow: hidden`)
  - `:295-305` the content is the scroller (`overflow-y: auto`, `overscroll-behavior: contain`)
- The Aesthetic phone path is mounted by `verseNav.jsx:622` (`normalizedVerseName === "aesthetics" && isVersePhone`).
- `src/index.css:85-92`: whenever `.rora-verse-runtime.is-phone` is mounted, `html`, `body` and `#root` get `overflow: hidden; overscroll-behavior: none`. **This already applies to the Reader on phones.**

**Reader today:** it already pins one scroller. `src/verse-reader.css:40-60` explains the `.verse-surface:has(.rd)` height chain, and `:358-367` makes `.rd-scroll` the scroller (`flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: 12px`). The structure is therefore close to native. The problems are the chrome sizes, layout widths and overlays inside it, not the scroll model.

**iOS caveat (B5, ios tip):** `ios/App/App/RoraMainScrollPolicy.swift` holds the native outer WebView scroll origin only on `/main` and `/profile/:u`. Its comment says "Do not extend this to recipe /verse/.../profile routes". So Verse routes rely only on the CSS lock in index.css:85-92.

**Reuse:** copy the pattern. Do not import Main's CSS: every rule is scoped to `.main-shell-root.is-phone`.

### 1.2 Sheets

| Primitive | Path | Reusable as-is in a recipe? | Territory |
|---|---|---|---|
| `MobileBottomSheet` / `MobileActionSheet` / `MobileDrawer` | `src/main/mobile/MobileOverlayPrimitives.jsx:65-310` (bottom sheet), `:370-417` (action sheet), `:312-368` (drawer) | **No.** It portals only into `.main-shell-root.is-phone` (`:16-33`); elsewhere it renders inline and unstyled. All its CSS is under `.main-shell-root.is-phone` (`main.css:1530-1736`). | B5 |
| `AestheticBottomSheet` | `src/verses/aestheticPhone/AestheticBottomSheet.jsx` (365 lines): module sheet stack `:15-60`, `useBodyScrollLock` `:156`, grip swipe-down `:280-346` | Partly. Its CSS is scoped to `[data-archetype="aesthetic"]`, so a recipe would need its own skin. | shared (`src/verses`) |
| Generic runtime overlay → bottom sheet | `src/verse.css:18339-18360`: `.v-overlay-root.variant-modal > .v-overlay-panel` becomes a bottom sheet on phones (`border-radius: 18px 18px 0 0`, safe-bottom padding, lifted by `--mobile-keyboard-inset`) | Yes, for overlays that go through Verse.jsx `.v-overlay-root`. The Reader's own `ReaderDialog` does not. | shared |
| Reader's own `ReaderDialog` | `src/blocks/features/reader/ReaderDialog.jsx` (focus trap, inert background, `useDismissLayer` at `:63`); CSS `verse-reader.css:1257-1258` (`.rd-note-scrim` centered, `.rd-note` `min(620px, 96vw)`, `max-height: 80vh`); side sheet `:1796-1812` | Its own primitive. On a phone it is a **centered desktop modal**: the main thing to change. | Verse |

What makes Main's sheet feel native, primitive by primitive. All of these are reusable even though the component itself is not:
- `registerNativeDismiss` (`platform/backStack.js:19`) puts the sheet on the hardware Back stack (`MobileOverlayPrimitives.jsx:152-155`).
- `useModalFocus` (`main/mobile/useModalFocus.js`, B5 territory): focus trap, Escape, inert background. It is already imported by the platform via `NativeFileInput.jsx`.
- `useBodyScrollLock` (`main/mobile/useBodyScrollLock.js`) is already reused by Aesthetic.
- `useSheetHandle` (`main/mobile/useSheetHandle.js`) handles drag to dismiss and detents. B5 adds a `tapToDismiss` option.
- `exitMs` and `prefersReducedMotion` (`platform/motionPreference.js:18-34`) give an exit animation, or a 160ms fade with Reduce Motion (`MobileOverlayPrimitives.jsx:238-248`).
- Geometry: `max-height: min(85dvh, calc(100dvh - safe-top - 14px))`, plus safe-bottom and keyboard-inset padding (`main.css:1552-1563`).

### 1.3 Swipe to dismiss, and swipe back

- `src/platform/useSwipeDownToClose.js:14-87` exists explicitly "for sheets outside the main shell". It is touch-driven, ignores fields and content scrolled away from the top, and honours Reduce Motion. **It is the best drop-in for Reader sheets** and is already in the Reader closure (via `NativeFileInput.jsx:34`). Platform territory; consume it, don't edit it.
- `src/main/mobile/swipeGestures.js` provides `useSwipeBack` (`:189+`), `trackSidewaysSwipe` (`:57`), `settleTranslate` (`:144`, Reduce Motion aware) and `startsOnSideways` (`:31`). It sets document classes `is-swipe-back-active` and `rora-swipe-page`, but their visual CSS is scoped to Main (`main.css:36974-37013`). The mechanics are reusable from outside Main: `src/pages/VersePreviewPage.jsx:33` already imports `useSwipeBack`. B5 territory.
- B5 adds `src/main/mobile/useCreatorSwipeBack.js` (B5 android, 26 lines), which applies swipe-back to a modal using the same helpers.
- Aesthetic has its own: `AestheticPhonePostFocus.jsx:543-581` (swipe home), `AestheticPhoneComposer.jsx:690-745` (swipe to close, armed from the chrome only), `AestheticPhoneMessages.jsx:491-517`.
- **The Reader has no swipe gestures at all.**

### 1.4 Keyboard overlay (the composer moves, the screen doesn't)

- Android native: `android/.../MainActivity.java:134-174` (`keepKeyboardOverTheApp`). The app is never resized. It reports the covered height through `window.__roraKeyboardCover` and the `rora:keyboard` event.
- `src/platform/nativeKeyboard.js`:
  - `:95-101` sets `--rora-keyboard-cover` and `data-rora-keyboard` on `<html>`
  - `:52-92` reveals the focused field by padding and scrolling its scroll ancestor
  - fields inside `[data-field-reveal="contained"]` are skipped (`:58`)
- `src/main/mobile/useKeyboardInset.js:40-106` publishes `--mobile-keyboard-inset`, `--mobile-visible-top` and `--mobile-visible-height`. **verseNav already runs it on `.rora-verse-runtime.is-phone`** (`verseNav.jsx:615-617`), so the Reader can read those variables now without importing anything.
- `src/main/mobile/useFormFieldReveal.js:9` reveals fields within one form only, without `scrollIntoView`.
- Aesthetic hides the tab bar while the keyboard is up (`AestheticPhoneShell.jsx:285-315, 575`) and lifts its composer toolbar (`verse-aesthetic-phone.css:3904-3908`).
- The 16px input floor (no iOS zoom) is set at `main.css:1158`, `verse.css:18327` (`!important`, so it already covers the Reader) and `verse-aesthetic-phone.css:104-108`.
- **The Reader composer (`ReaderComposer.jsx`) uses none of the keyboard variables.**

### 1.5 Safe area

- Main: `--mobile-safe-*` (`main.css:1132-1135`).
- Runtime: `--verse-safe-top` and `--verse-safe-bottom` on `.rora-verse-runtime.is-phone` (`verse.css:18315-18320`). These are available to the Reader today.
- Aesthetic: `--av-safe-*` (`verse-aesthetic-phone.css:28-29`).
- The Reader uses a safe-area inset in one place only, the Focus header (`verse-reader.css:1478`). `.rd-toast` sits at `bottom: 24px` with no safe-area inset (`:1247-1254`).

### 1.6 Typography, spacing and touch targets

- `src/theme/theme.css` holds colour tokens only (`--rora-text-*` `:138-142`, alpha ramps). There is no spacing or type scale. Main's phone type is hand-set:
  - Pacifico brand title, 1.62rem with container-query fit (`main.css:1291-1295`)
  - feed head h2 1.16rem/480 (`:419`)
  - sheet kicker .66rem, sheet h2 1.05rem (`main.css:1627-1640`)
- Larger text: `src/platform/textScale.js` sets `html[data-rora-text-scale]`; Main keys its wrap rules on it. Recipes can key on the same attribute.
- Touch targets:
  - Main icon buttons paint 40px (`main.css:1311-1316`) with a 44px hit area through `::after { inset: -2px }` (`src/mobile/mobileExperience.css:246-256`).
  - Aesthetic's dock and tab buttons are 46-58px.
  - Reader:
    - 44px only under `(max-width: 1024px) and (pointer: coarse)` (`verse-reader.css:1631-1662`)
    - `.rd-iconbtn.sm` is 26px (`:1240`)
    - the Ink nav buttons are 40px (`verse-reader-ink-archive.css:244`)
- The Reader's breakpoints are desktop-derived (1024, 900, 760, 680, 380px). It never uses the runtime phone marker or the 599.98px phone query that Main, Aesthetic and verse.css use (`main/mobile/useMobileViewport.js:3`).

### 1.7 Lists and images

- There is no list virtualization anywhere in Main, Aesthetic or the Reader.
- Aesthetic uses `IntersectionObserver` inside `[data-role="phone-content"]` for view tracking (`AestheticPhoneFeed.jsx:358-371`).
- `src/components/media/ProtectedImage.jsx:21-37` handles credentialed native bytes, reserves the box through `aspectRatio` to prevent layout jump, fades in, and shows an unavailable fallback. The Reader already uses it, along with `ProtectedAvatar`. Pass `aspectRatio` wherever the work payload knows the size.

### 1.8 Loading, empty and error states

- `src/platform/AppNoticeHost.jsx:9-21`: in the app, toasts become a line at the tapped control or under the header. Header anchors are Main-only (`:27-28`); in a Verse it falls back to just below the safe top.
- `src/platform/confirmRora.js` / `RoraConfirmation.jsx` is the confirmation pill. B5 makes it additive: `confirmRora(msg, { error, celebrate })` plus a new `failRora`.
- `src/components/ServiceAccessPlaceholder.jsx`, `ConnectivityBanner.jsx` and `LoadingState.jsx` (the start-screen star) are B5/components territory.
- In-place errors (owner rule: no toasts) are the Main pattern, e.g. `.main-comments-error` with Try again (`MainCommentsSheet.jsx`).
- The Reader has its own skeletons (`.rd-skel`, `ReaderParts.jsx:119`) and `ReaderLayoutUnavailable.jsx`. **But the Reader still shows a web toast:** `useReaderRuntime.js:134-159` (2.6s timer) and `.rd-toast` in all three roots (`ReaderInkArchiveRoot.jsx:426`, `ReaderReadingRoomRoot.jsx:613`, `ReaderBroadsheetRoot.jsx:723`). This conflicts with the owner's no-toast rule.

### 1.9 Motion and reduced motion

- `platform/motionPreference.js` (`slideMs` / `exitMs`).
- Main: section enter animation with the iOS curve `cubic-bezier(.32, .72, 0, 1)` (`main.css:1211-1213`), and many `prefers-reduced-motion` blocks.
- Aesthetic: route motion phases on the shell (`AestheticPhoneShell.jsx:587-588`) and reduced-motion blocks at `verse-aesthetic-phone.css:5898` and `6269`.
- Reader: it already has reduced-motion rules (`verse-reader.css:253, 330, 687, 1188, 1273, 1533`, side sheet `:1812`), but no JavaScript motion control.

### 1.10 What the Reader imports today (shared primitives)

Direct imports: `platform/NativeFileInput.jsx`, `platform/useDismissLayer.js` (ReaderDialog), `platform/browserRecovery.js`, `components/media/ProtectedImage.jsx` and `ProtectedAvatar.jsx`, `components/discussion/NativeWorkDiscussion.jsx`, `main/contracts/editOutcome.js`, `api/servicePresentation.js`, `api/verseResourcesCore.js`, `displayScale/displayScale.js`, `draftPreview/*`, `verses/configCore/ownerConfigMutationAdapter.js`, `commands/recipeRuntimeActionRegistry.js`.

Transitively: `useSwipeDownToClose`, `useModalFocus`, `motionPreference`, `backStack`, `native.js`.

The Reader does **not** import `MobileBottomSheet`, `useSheetHandle`, `useSwipeBack`, `useKeyboardInset`, `useMobileViewport`, `useBodyScrollLock` or `confirmRora`.

---

## 2. Task 2: exact MAIN-B5 overlaps

### (a) Diff stats against ce477fc6

- **android 9bede78c:** 246 files, +11778/−973. About 110 are source files (list in `b5-android-files.txt`).
  - Recipe-folder touches: only `src/blocks/features/reader/ReaderView.jsx` and `src/blocks/features/showcase/ShowcaseDiscussion.jsx`.
  - Shared CSS: `index.css`, `verse-generate.css`, `components/discussion/discussion.css`, `main/main.css`, `main/moderation/moderation.css`, `platform/roraConfirmation.css`.
  - Platform: `NativePlatformBridge.jsx`, `RoraConfirmation.jsx`, `confirmRora.js`, `native.js`, `reliableActions.js`, `useReliableAction.js`, plus new `externalShare.js` and `sharePolicy.js`.
  - Not touched: `src/verses/**`, `verseNav.jsx`, `verse.css`, `verse-reader*.css`, `src/commands/**`, `src/designStudio/**`.
- **server c27eca4c:** 137 files, +9397/−584.
  - verseArch: `shared/firstGenerationAdmission.js`, `shared/legacyVerseCatalog.js`, `verseModel.js`, `verseService.js`.
  - Frontend: `public/.well-known/*` and `vercel.json` only.
- **ios ec19d603:** 152 files, +8411/−5. Native iOS only (`RoraMainScrollPolicy.swift`, `RoraSharePlugin.swift`, `SceneDelegate.swift`, `Info.plist`, pbxproj) plus docs.

### (b) Reader closure ∩ B5 changes

The closure is 102 files at base and 104 at the B5 tip; B5 adds `readCommentWindow.js` and `useBackgroundRefresh.js`. Sixteen closure files are changed by B5 android; none by server or ios.

| File | What B5 changed | Implication for the Reader redesign |
|---|---|---|
| `blocks/features/reader/ReaderView.jsx` | `ReaderDiscussionEntry` gains optional `timestamp` and `editedSuffix` props: header shows `timestamp ?? formatWorkDate(createdAt)`; "· edited" is shown only when `editedSuffix === undefined`; `<p>{text}{editedSuffix}</p>` (B5 hunks `@@-73` and `@@-90`) | **Must preserve and sequence.** The only overlapping recipe file. Keep the export name, the props (`entry, reply, onOpenProfile, onReply, onBeginEdit, editing, onDelete, onReport, busy, timestamp, editedSuffix`), the DOM classes (`.rd-thread-content` / `.rd-reply`, `header`, `p`, `.rd-comment-author`, `.rd-comment-avatar`, `.rd-comment-actions`, `.rd-alink`) and the button names "Reply", "Report", "Edit", "Delete", "Confirm delete". Main's sheet (`MainCommentsSheet.jsx` B5 `:116-120`) and the B5 Playwright proof (`docs/reports/main-batch5/android/comment-cluster-evidence/reader-proof.js`) depend on them. Rebase onto B5, or carry this 3-line hunk verbatim. |
| `components/discussion/useCommentController.js` | +123/−?: `mainSurface` flag (background refresh, failed edits kept in place); keyed edits through `submissionHandle(..., {method: 'patch'})` only when `!resource.native`; `resource.actionKind`, `createBody`, `editKind`; `retryMutation`, `refresh`, `beforeRefresh`; stricter edit guard; fixed message 'Could not delete this comment.' | **Safe in behaviour.** The Reader's native discussion is `resource.native` and has no `mainSurface`, so it stays unkeyed with no polling. The B5 ledger B5-01.2 confirms "Native Reader/Showcase edits remain unkeyed". Do not edit this file from the Verse lane. Reader keyed edits would be a later, separately sequenced change. |
| `components/discussion/ReplyGroup.jsx` | Removes the "Only replies in this view are counted." note and its `aria-describedby` | Safe. A small visual change to Reader reply groups. |
| `components/discussion/discussion.css` | +11 lines: `.rora-comment-edited` and `.rora-comment-author`; `.rora-comment-delivering :is(.rd-thread-content > p, .rd-reply > p, …)`; `.main-shell-root`-scoped pending and failed colours; `.rora-comment-delivery` buttons `min-height: 36px`; reduced motion | **Must preserve** the `.rd-thread-content > p` and `.rd-reply > p` structure. The colouring is scoped to `.main-shell-root`, so it does not affect the in-Verse Reader. |
| `components/discussion/readCommentWindow.js`, `useBackgroundRefresh.js` (new) | Read-only window refetch and 30s / focus / resume polling | Safe. Only enabled when `mainSurface` is set. |
| `platform/useReliableAction.js`, `reliableActions.js` | `submissionHandle` and `prepare` accept `{method: 'patch'}`; the row records `method`; `http[patch\|post]` | Safe (additive). The default stays POST. |
| `platform/native.js` | `appLinkOrigins()` always includes rorasocial.com and app.rorasocial.com | Safe for the Reader (it reaches it only through NativeFileInput). |
| `main/messages/lib/attachmentTypes.js`, `mainAttachmentActions.js`, `nativeAttachmentActions.js` | Chat attachments go from 3 to 5 files (250MB selection) | Safe. Transitive only; the Reader composer uses `NativeFileInput`, not chat rules. |
| `main/moderation/reportCatalog.js` | New B5 reason vocabulary (adds hate_speech and violent_content); header comment removed | Safe. Reader report entries go through `NativeWorkDiscussion` → `reportSubmission`. Do not hard-code reasons. |
| `main/moderation/reportSubmission.js` | New `reportFailureMessage` | Safe (additive). |

Outside the closure, but coupled to the Reader:
- `src/main/feed/MainCommentsSheet.jsx` (B5) renders Reader-style rows with `CommentTime` / `EditedMark` and `CommentDelivery`.
- `src/main/feed/useVersePresentation.js` (B5) drops the `titleTokens` map (`--rdz-archive-name-font`). It still reads `readerPresentationStyle(...)['--rdz-work-title-font']`, falling back to `var(--rora-reader-identity-font)`. **Keep the `--rdz-work-title-font` token name and the `readerPresentationStyle` signature.**
- `src/blocks/features/showcase/ShowcaseDiscussion.jsx` gets the same props change. It is a sibling recipe, not the Reader.
- In-Verse Reader comments (`ReaderView.jsx:561-563` → `NativeWorkDiscussion` `renderComment`) still use `formatWorkDate` and "· edited". If the redesign should match Main's relative time and trailing "edited" mark (owner rule), reuse B5's `components/discussion/CommentTime.jsx` (`CommentTime`, `EditedMark`) and `commentTime.js` **after B5 merges**. They do not exist at ce477fc6.

### (c) B5 CSS, global style and platform changes the Reader depends on

- `index.css` B5 hunk `@@-1425`: only `.vs-createButton` (background `#5c1822`, `#fff`), used by `pages/VerseCreatorFlow.jsx:1281`. **Not a Reader dependency.** The rule the Reader depends on, `index.css:85-92` (document freeze), is unchanged.
- `verse-generate.css`: `.vg-primary.vg-assemble` maroon. Not the Reader.
- New `main/main.css` rules are scoped `.main-*`. The one exception is `.main-joined-post-chrome .main-reader-work-topline { padding-right: 44px }`, which is Main's own Reader work card. No `.rd` rules.
- `platform/RoraConfirmation.jsx` and `confirmRora.js`: additive `error` and `celebrate` options. If the Reader replaces `.rd-toast` with `confirmRora`, the base signature `confirmRora(msg)` stays compatible.
- `platform/NativePlatformBridge.jsx`: the share-link launch hold (`rora:share-destination-ready`). A Reader share landing is not involved (verse-post and profile only).
- `main/mobile/useSheetHandle.js`: adds `tapToDismiss`. Matters only if the Reader adopts it.
- iOS `RoraMainScrollPolicy.swift`: Main and Profile only (see §1.1).

### (d) Server side

- `backend-logic/verseArch/recipes/**` (readerRoutes.js, readerRuntimeService.js, discussionOperation.js, nativeDiscussionReplies.js, readerSavedProjection.js…) and `verseArch/reader/layoutSelection.js`: **untouched by B5** (`git diff --stat` is empty).
- `backend-logic/shared/commentMutationModel.js`: `mutateOwnedComment` gains an optional `receipt`, which routes to `mutate_owned_rora_comment_v2`. Without it the call is unchanged v1. The Reader calls it without `receipt` (`readerRuntimeService.js:1284-1290`), so it is unaffected.
- `roraArch/reliability/operationIdentity.js`: new `OPERATION_TABLES` kinds (`main_comment_edit`, `profile_verse_*`) and a new `reliable_operation_unavailable` error code in `operationError`. readerRoutes.js:2 imports `operationError`; this is an additive branch with no change to Reader codes.
- `roraArch/services/verseCommentProjection.js`: adds `isAuthor`. It is used by Main, feed and operation services, not by the Reader runtime. Reader rows carry no `isAuthor`.
- `roraArch/contracts/contentPacket.js`: the packet verse gains `identity.nativeFontFamily` (Main bundle titles).
- `verseArch/shared/legacyVerseCatalog.js`: `PUBLIC_AGAIN_VERSE_IDS = {1}`. Aesthetic counts as `unknown` rather than `first_generation` once it is public. This needs the operator's data change `MAIN_B5_2026-10-18_aesthetic_public.sql`. It does not affect the Reader.
- `verseModel.js` and `verseService.js`: Library `library_section`, a section filter over `LIBRARY_SECTIONS`, and an ETag on discover. Not the Reader.
- `firstGenerationAdmission.js`: dormant-persona reactivation. Not the Reader.
- **No Reader contract (reader routes, Reader discussion route, Reader projection) is changed by B5 server.**

---

## 3. Recommendations for the Reader redesign

1. Keep the single `.rd-scroll` model. Add a phone tier keyed on `.rora-verse-runtime.is-phone` and `@media (max-width: 599.98px)`, using `--verse-safe-*` and `--mobile-keyboard-inset`. Nothing needs importing; verse.css and verseNav already provide them.
2. Replace the centered `ReaderDialog` geometry with a bottom-sheet skin on phones, and add `useSwipeDownToClose` (platform; consume only). Keep ReaderDialog's focus, inert and Back contract.
3. Remove `.rd-toast` in favour of in-place status. Use `confirmRora` only for confirmations (it is additive across B5).
4. Raise every control to a 44px hit area on phones regardless of pointer type: use the `::after` hit-area pattern, or fix the 26px `.rd-iconbtn.sm` and the 40px nav.
5. Swipe-back from a work to the archive: reuse the mechanics of `useSwipeBack` and `settleTranslate` (B5 `src/main/mobile`), as `pages/VersePreviewPage.jsx:33` already does. Start this after B5 merges, because B5 adds `useCreatorSwipeBack` beside it.
6. Sequencing: rebase onto B5 android before touching `ReaderView.jsx`, or keep `ReaderDiscussionEntry` byte-compatible (the 3-line hunk). Never edit `components/discussion/*`, `main/**` or `platform/**` from the Verse lane. Re-run B5's `reader-proof.js` fixture flow against the redesigned `ReaderDiscussionEntry`.
