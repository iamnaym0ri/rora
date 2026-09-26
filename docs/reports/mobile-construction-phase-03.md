# Mobile construction Phase 3 — the phone experience

**Phase 3 mobile experience implemented; external and device verification deferred.** The phone
shell, the account screens, the Apple entry actions, the back stack, the protected-media boundary and
the unsupported-recipe screen are built into the real product and proven in a local browser. The
Phase 4 video and device work is carried forward and named. Nothing is merged, deployed, enabled or
submitted, and no shared-review sign-off is claimed.

---

## 1. Provenance and authority

| Item | Value |
| --- | --- |
| Worktree / branch | `/home/iamnaym0ri/projects/rora-p3-mobile-experience` · `track-b/p3-mobile-experience` |
| Base (verified Phase 2 tip) | **`dd5b1fda9614db9779ba6e6febb402c829242258`** — the closure addendum `472c7df2` and its legal re-record sit above the closure implementation `fb50d68c`; branching from `fb50d68c` would have dropped both |
| Implementation commits | `be62907942c4ef27e2960fe788d713df51c2e29d` (account states, Apple, back stack, sheet focus) · **`e5b6d657fa4a3fb4f7e8ee24bee78a1fd460a96d`** (media boundary, back-stack registrations, update-required screen, touch CSS, evidence spec) |
| Final implementation SHA | **`e5b6d657fa4a3fb4f7e8ee24bee78a1fd460a96d`** |
| Report-only commit | The commit adding this file; `git log -1 --format=%H -- docs/reports/mobile-construction-phase-03.md` |
| Legal re-record | The final commit on the branch, bindings only (§8). Re-run after any rebase |
| Track A | A2a and A2c are **merged on `main`** (`878d9c4f`); this line does not contain them. Overlap in §2 |

Authority is the September 22 brief in the original checkout's `docs/parking2.md` (rewritten by
the operator since Phase 2 recorded it; hash in [provenance.json](mobile-construction-phase-03-evidence/provenance.json)).
The September 20 and 21 packets are byte-identical to the Phase 1 and Phase 2 records. The
`exeInstruct.md` in the docs folder is Track A's A2c brief, not a Track B instruction, and was read
for coordination only.

Changed paths (90: 20 added, 70 modified) are in
[changed-files.txt](mobile-construction-phase-03-evidence/changed-files.txt).

### Context read before changing anything

`AGENTS.md`; the two packets; the Phase 1 report, the Phase 2 report and its closure addendum;
`docs/mobile/phase3-handoff.md`, `phase2-handoff.md`, `deferred-evidence.md`, the mobile and staging
READMEs; the B1 recon report; the cross-track `LOG.md` and `DATA_INVENTORY.md`; Track A's A2c
report. Implementation was traced through `main.jsx`, `Auth.jsx`, `accountState.js`, `protect.jsx`,
`MainShell.jsx` (phone top bar, dock, sheets, transitions), the mobile primitives, `Login.jsx`,
`Register.jsx`, `RegisterComplete.jsx`, the gate components, `NativePlatformBridge.jsx`,
`backStack.js`, `nativeMedia.js`, `mobileOAuth.js`, `urlPolicy.js`, `sessionBoundary.js`, the
backend `mobileArch` handoff and its tests, the installed-client contract on both sides, `verseNav.jsx`,
`Verse.jsx`, and every renderer that draws a server-minted image in Main and the three recipe families.
Three read-only inventories (recipe families, Main surfaces and media consumers, design tokens and
accessibility conventions) fed the digest and the surface inventory.

---

## 2. Track A reconciliation

Since the common base `f8374869`, Track A (now on `main`) and this line both touch **eight** files:

| File | Track A hunk | Phase 3 hunk | Disposition |
| --- | --- | --- | --- |
| `src/main.jsx` | `/p/:token` route + its import | one CSS import line | Adjacent, independent |
| `reader/parts/ReaderParts.jsx` | preview mode | import + `<img>` → `<ProtectedImage>` (4 sites) | Adjacent |
| `reader/roots/ReaderBroadsheetRoot.jsx` | preview mode | import + 1 site | Adjacent |
| `showcase/presentation/ShowcaseLayoutParts.jsx` | preview mode | import + 2 sites | Adjacent |
| `showcase/roots/ShowcaseHomeRailRoot.jsx` | preview mode | import + 2 sites | Adjacent |
| `showcase/roots/ShowcaseCabinetRoot.jsx` | preview mode | import + 1 site | Adjacent |
| `main/components/renderers/VerseOrbitCard.jsx` | founding badge | import + 1 site | Adjacent |
| `pages/VersePreviewPage.jsx` | founding badge | import + one hook call | Adjacent |

`src/main/main.css`, which both Phase 1/2 and Track A touched, is **not** edited by this phase: all new
presentation lives in `src/mobile/mobileExperience.css` (imported once from `main.jsx`) and in two
appended blocks at the end of `verse-showcase.css` and `verse-channel-hub.css`. Track A's audience,
founding, outreach, support and `draftPreview` code is untouched; `/p/:token` stays in the OS-link
allowlist. The recomputation is from the graph, and the integrator should recompute it again at
integration time. **Shared review remains pending and is not manufactured**; every touch is logged in
`/home/iamnaym0ri/projects/docs/coordination/LOG.md` with a `_pending_` reviewer.

---

## 3. Interaction decisions

1. **One navigation pattern, kept.** The phone shell that shipped — fixed top bar (search, inbox,
   menu), five-destination dock with the rose active state, section slide, search top-sheet — is the
   app's navigation. It gains `aria-current` on the active dock item and a 44px hit area on the phone
   icon buttons. The dock stays icon-only with accessible names: labels would fight the pill and the
   star anchor, and every destination already has a spoken name.
2. **One back press closes one layer.** `useDismissLayer` registers an open overlay exactly once per
   open and reads its latest handler through a ref, so a re-render never lifts it above layers opened
   after it. The bridge's fallback now sends Escape to the **topmost** `aria-modal` element
   (bubbling), which reaches element-level handlers the old document-level dispatch never did. Only
   with nothing open does back mean one step of history. Gates (legal, birthday, deletion, account
   state) register a no-op so a press neither dismisses them nor reaches a layer beneath.
3. **Sheets are dialogs.** `useModalFocus` gives every `MobileBottomSheet` and `MobileDrawer` focus-in,
   Tab containment, Escape, an inert page behind, and focus restoration to the opener after unmount
   — the same contract `ConfirmDestructiveDialog` already followed.
4. **Render every account state; decide none.** `Protect` reads `accountState` through a pure
   decision (`accountGate.js`). An unreachable backend on a cold start is an **offline screen with
   retry**, not the login page; a warm session keeps its screen and gets an inline retry strip above
   the dock; suspended, banned, review-required and cold-deletion states each get a named screen on
   the legal-gate surface so a restriction reads like the other gates, in both themes.
5. **Apple leads when offered, and is absent otherwise.** The button follows Apple's guidelines
   (the logo mark, "Continue / Sign up with Apple", white on the dark auth surface and black in the
   light theme, 44pt, the neighbouring radius) and sits first. It renders only when
   `VITE_AUTH_APPLE_ENABLED` is on; the default build shows nothing (proven).
6. **Media is one boundary.** `ProtectedImage` and `ProtectedVideo` are drop-ins: identical on the
   web, credentialed fetch → blob in the bundled app, released on unmount, source change and account
   change, with the box reserved where the payload knows the size. A protected video on native shows
   an honest state rather than an element that never plays.
7. **An unknown recipe says so.** The build knows what it shipped; `verseNav` renders
   `VerseUpdateRequired` (Back, Open on the web) when the persisted recipe family is outside the
   declared set, preferring a server verdict when one appears. Identity and payload are untouched.
8. **Touch does not depend on hover.** The Showcase plate overlay and the legacy Channel Hub menu and
   reply action are visible where there is no hover.

---

## 4. Coverage

The surface-by-surface record is [docs/mobile/phase3-surface-inventory.md](../mobile/phase3-surface-inventory.md).
Summary against the brief's table:

| Surface | Outcome |
| --- | --- |
| App entry and account gates | **Implemented.** Offline (cold and warm), suspended, banned, review, cold deletion, sign-in redirect with `next`, existing legal/birthday/deletion gates retained. Local browser: offline screen + recovery, suspended, banned, redirect |
| Main feed and post detail | **Implemented.** Post focus on the back stack; feed keeps scroll position (it never unmounts); media through the protected path with reserved aspect boxes |
| Discovery/search and Verse Hub | **Retained + proven.** Search sheet focus contract and Escape close proven; hub at 360/390/430 and 390×660, no overflow |
| Messaging and chat | **Retained + wired.** Thread list, message view avatars and attachments through the protected path; group dialogs, GIF picker, close-DM confirm on the back stack; composer keyboard inset unchanged. Attachment **links** carried to Phase 4 |
| Reader, Showcase, Channel Hub | **Implemented.** Dialogs and sheets on the back stack; Showcase overlay and legacy hub controls touch-visible; images through the protected path. Reader and Showcase at 390 proven; Channel Hub proven through the fixture-only layouts harness (context sheet is a dialog, Escape closes) |
| Profile, notifications, settings | **Retained + wired.** Avatar, banner (CSS background resolved through the same hook), post media, full-image viewer on the back stack; inbox sheet registered; settings index at 390 proven |
| Verse creation and owner controls | **Retained.** Command Panel, Design Studio and action sheets registered through the Verse overlay host; no control removed |
| Invites, previews, shared links, unavailable | **Retained + one new state.** Preview drawer registered; `VerseUpdateRequired` for a recipe this build cannot render |

Nothing was removed for being awkward on a small screen.

---

## 5. Implementation

### A. Navigation and app shell

`src/platform/backStack.js` (registry + `escapeTopModal`), `src/platform/useDismissLayer.js`,
`NativePlatformBridge.jsx` (back handler order), `src/main/mobile/useModalFocus.js`,
`MobileOverlayPrimitives.jsx`. Registered surfaces: Reader and Showcase dialogs, Switchboard context
sheet, the alternative-layout surfaces (`useModalSurface`), the Channel Hub profile overlay (with its
unsaved-change protection), the Verse overlay host, `MainSurfaceModal`, the inbox sheet, the
destructive confirm, GIF picker, group create/manage, close-DM confirm, block and report dialogs, the
saved-content focus overlay, the feed post focus, the profile full-image viewer, the verse-settings
drawer, the preview drawer; gates register a no-op. `aria-current="page"` on the dock. Proof:
`src/platform/dismissLayer.test.mjs` (stack order, topmost-dialog Escape, bubbling to document) and the
browser spec (search sheet: focus in, stage inert, Escape closes, focus returns to the opener; menu sheet
closes without leaving the section).

### B. Touch, keyboard, sheets, composition

Sheets gain the modal contract above. Phone icon buttons paint at 40px and hit at 44px
(`::after`). The keyboard path is unchanged on purpose: one hook feeds one CSS variable and the
composer padding reads it. Nothing else listens for resize. OS keyboard behaviour is device evidence.

### C. Account screens, including Apple

`src/main/contracts/accountGate.js` (+ 11 tests), `pages/Components/protect.jsx`,
`components/AccountStateScreen.jsx`, `components/ConnectivityBanner.jsx`; `Auth.jsx#refreshUser`
keeps a named restriction in the probe. Apple: `OAuthProviderIcon.jsx` (mark in `currentColor`),
`Login.jsx`, `Register.jsx`, `RegisterComplete.jsx`, `.is-apple` styles; `mobileOAuth.js` and backend
`mobileArch/handoffProviders.js` (one allowlist read by the store and every completion predicate;
three tests switched their "unknown provider" from `apple` to `github` and each gained a positive Apple
case). Register on the installed app now runs birthday → provider → complete-profile through the
handoff instead of refusing with a trial toast. Live Apple enablement stays deferred with its storage
migration prerequisite (§7).

### D. Media and asynchronous states

`src/platform/nativeMedia.js` (`isProtectedMediaUrl`, `createProtectedMediaController`),
`src/platform/useProtectedMedia.js`, `src/components/media/ProtectedImage.jsx`, `ProtectedVideo.jsx`.
Consumers: feed cells and post focus, packet cards, renderer families, orbit cards, membership
widget, profile (avatar, banner, posts, previews, tweet media), messages (attachments, sender and thread
avatars, Look Into, shared-post cards), inbox items, search rows, saved content, activity cards;
Showcase plates, work view, layout parts, Home Rail, Cabinet, About, Discussion; Reader avatars (parts,
overlays, Broadsheet); Channel Hub avatars, banners and edit preview. Proof:
`src/platform/protectedMedia.test.mjs` (6 tests: gating, revoke-once, fail-closed on refusal and
mislabelled type, release on re-request, account-change revocation with a late response dropped and
revoked, abort on release). Retry re-requests a read and can never duplicate a write.

### E. Accessibility, motion, layout quality

Sheets are dialogs with the contract above; `aria-current` on the dock; a global `.rora-sr-only`;
status roles on the banner and the unavailable-video state; `prefers-reduced-motion` disables the
banner spinner, the media shimmer and the fade-ins. Light theme and 125 % text proven on the feed;
the desktop baseline proven unchanged (no phone chrome at 1440).

---

## 6. Verification

| Check | Result |
| --- | --- |
| `npm run test:mobile` (platform boundaries, back stack, protected media) | **25/25** |
| `npm run test:account-state` (account state, gate decision, installed-client verdict) | **29/29** (13 + 11 + 4 + 1 existing) |
| Backend `node --test mobileArch/tests/*.test.mjs` | **30 pass, 0 fail, 7 skipped** (the Redis-backed cases skip without `RORA_TRIAL_TEST_REDIS_URL`, as before) |
| Backend `test:auth-oauth` | **88/88** |
| Backend `check:syntax` | Pass |
| Phase 3 browser spec, `playwright.phase3.config.ts` on port 4187 | **19/19** on the final full run (see [verification.json](mobile-construction-phase-03-evidence/verification.json)); the first run was 18/19 with the fixture-driven Channel Hub runtime route, which fails identically on the Phase 2 base (§7) and was replaced by the fixture-only layouts harness |
| Ordinary web build (`vite build`) + legal artifact guard | **Pass** after the bindings re-record |
| Native bundle (`build:mobile`, trial origins) + private-data-plane guard | **Pass** — 65 text assets, 7 386 105 bytes, 0 forbidden findings |
| `npx cap sync` | **Pass** — android, ios and web copied; **not a compile** |
| Android / iOS compilation | **Not run** — no JDK / Android SDK / Mac in this environment (Phase 8) |
| `eslint src` | **14 errors, the same 14 as the base, in the same five files** (`collectionAtlasBlock`, `exploreBlock`, `ownerSetupBlock`, `verseContext`, and `FeedSection`). `FeedSection.jsx` **is** modified by this phase (protected media, post focus on the back stack), but its four errors (`shareTargetsError`, `sharingFriendId`, `loadShareTargets`, `sharePacketToFriend` unused) are present at the base `dd5b1fda` at the same names; the other four files are untouched. No error was introduced. *(Corrected by the closure pass; the first wording called all five files untouched.)* |

Screens (21) are in [screens/](mobile-construction-phase-03-evidence/screens/): route, fixture,
viewport and theme are in each name; every one is a Chromium viewport against mocked APIs on the
Phase 3 dev server, build = the working tree at `e5b6d657`. They are evidence of layout and DOM
behaviour, not of an OS keyboard, a native gesture, a screen reader or a frame rate.

Not exercised: the isolated staging stack (still bound to the Phase 2 worktree; not rebound), any
real provider, any device.

---

## 7. Findings, audit mismatches and inherited failures

| Finding | Disposition |
| --- | --- |
| **The backend never attached the recipe compatibility verdict.** `roraArch/contracts/installedClient.js#recipeCompatibility` existed, was unit-tested, and was imported nowhere but the middleware; no Verse response carried `compatibility` and no write route withheld mutations for an undeclared family. The Phase 2 report's "an unknown recipe now receives a verdict … over HTTP" described the pure function | **Closed by the [closure pass](mobile-construction-phase-03-closure.md):** the entry payload carries the verdict and recipe-specific writes from a declared, incompatible build are refused before any side effect. The client still prefers the server field and keeps its own derivation as the fallback |
| **Register on the installed app refused provider signup** with a trial toast although Phase 2 shipped the birthday-first handoff | **Fixed** in this phase |
| **`nativeMedia.js` had no consumers**, so every protected image in a bundled build was a bare `<img>` CORP would drop | **Fixed** (§5D) |
| **Only two of ~40 modal surfaces were on the back stack**, and the fallback dispatched Escape on `document`, which element-level handlers never saw | **Fixed** (§5A) |
| **Login page in the light theme was unreadable** — dark ink over the dark galaxy — **at the Phase 2 base** (verified: `base-phase2-login-390-light.png`, heading colour `rgba(11,15,25,.89)` on a transparent card). No auth stylesheet had a light-theme rule | **Closed by the [closure pass](mobile-construction-phase-03-closure.md):** the auth shell and the gate overlays joined the theme's existing dark-island list, so they render their dark design in both themes. The uncommitted light-theme refinement in the original checkout does not touch these surfaces |
| **`mobile-channel-hub-phase7.spec.ts` times out identically on the base** (41 s on both; the fixture route renders "Switchboard is temporarily unavailable") | **Inherited**, consistent with the known Channel Hub timeouts on `main`; not attributed and not fixed. Evidence uses the layouts harness instead |
| Message attachment links open the raw API URL in the system browser (no session) | **Carried** to Phase 4 (native files) |
| Private video / Range in the bundled WebView | **Unfinished software**, assigned to Astra, Phase 4; `ProtectedVideo` is the seam and states so plainly |

---

## 8. Legal bindings

Editing a legally bound source fails `vite build` until its fingerprint is re-recorded. Ten bound
files changed here (`Auth.jsx`, `DeletionRecovery.jsx`, `main.jsx`, `ReportUserModal.jsx`,
`FeedSection.jsx`, `Login.jsx`, `Register.jsx`, `RegisterComplete.jsx`, `verseNav.jsx`,
`MainShell.jsx`). Their SHA-256 values are re-recorded in `shared/legal/release.json` as the final
commit — bindings only; no document, catalog, selection, prerequisite, effective date or
`activationAllowed` change. Re-run after any rebase.

---

## 9. Deferred register and Phase 4 handoff

[docs/mobile/deferred-evidence.md](../mobile/deferred-evidence.md) gains a Phase 3 section with two
lists kept apart: carried software (video/Range, attachment links, camera/files/share, the
server-side verdict, the Apple migration prerequisite, OAuth-only deactivation) and device/provider
verification (iOS keyboard and safe areas, Android back across every registered layer, VoiceOver /
TalkBack, the warm offline strip, protected images on device, Apple on device, enlarged text and
reduced motion, frame rate).

[docs/mobile/phase4-handoff.md](../mobile/phase4-handoff.md) names the exact components and
functions, the native action locations and adapter requirements, back and lifecycle ownership, the
media integration points, the two candidate designs for private video with the `useProtectedMedia`
seam, and carries the standing external-gate rule.

---

## Shared-zone touches

Logged in `/home/iamnaym0ri/projects/docs/coordination/LOG.md`, reviewer `_pending_` on every row:
auth and session (`protect.jsx`, `accountGate.js`, `AccountStateScreen`, `Auth.jsx#refreshUser`);
auth UI (`Login`, `Register`, `RegisterComplete`, `OAuthProviderIcon`); backend auth
(`mobileArch/handoffProviders.js`, store and predicates, tests); routing (`main.jsx` import,
`verseNav.jsx` update-required); shared UI (protected media in Main and recipe leaves; the eight
files that also carry Track A hunks; back-stack registrations; sheet focus contract); privacy and
legal text (`release.json` bindings). `DATA_INVENTORY.md` records that Phase 3 adds no table, column,
identifier or token — only transient `blob:` URLs released on unmount and account change. No
migration was written or applied.

## Owner actions

1. **Review the branch** — two implementation commits, this report, and the legal re-record last;
   unpushed and unmerged. Route the shared-zone diff to the Track A / Main / auth owners; review is
   genuinely pending.
2. **Reconcile the eight adjacent-hunk files** (§2) at integration with `main`, which now carries
   A2a and A2c.
3. **Decide the server-side verdict** (§7): attach `recipeCompatibility()` to the enter payload and
   withhold recipe-specific writes for an undeclared family, or accept the client-derived verdict as
   the contract. Not a Phase 4 task.
4. **Hand the light-theme login defect** to the light-theme pass (§7).
5. **Keep Apple dark** until the console registration exists and the storage migration
   `TRACK_B_2026-09-22_apple_revocation_token.sql` is applied with both strategies' sign-off; then
   set `VITE_AUTH_APPLE_ENABLED=true`. The button is ready and appears only then.
6. **Issue the Phase 4 brief to Astra** from the handoff: camera/photos/files, system share, links,
   private video/Range, attachment saves.

**No hardware acquisition, account enrollment, merge, deployment, store submission or later-phase
execution is requested or performed.**
