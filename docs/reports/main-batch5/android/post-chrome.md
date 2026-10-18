# MAIN-B5 Android checkpoint 2: post chrome, reports, toast and title fonts

Task: `android-incorporate-ios`; execution `android-mvd1my8b-g9t9d`. Publication is **client-progress**, not a complete candidate. Parent: `6476b5b47d927c084dde2575e436c81f7ec961cb` on `android/main-batch5`, clean when dispatched. Required B5 base remains `ce477fc694f2805db541b2a8eec67dae869cd584`. No other branch was merged.

Implementation source: `4caa4523cee29c410809fd03655908d0b3d43e5a`. Publication tip adds this exact source pin only.

## Implemented

- **B5-05.1/05.2:** `src/main/feed/JoinedPostChrome.jsx` wraps every branch of `FeedSection.renderPacketCard`, including Reader, Showcase, Channel Hub/generic and pre-recipe media posts. One vertical 15px ellipsis in a 32px target opens Report and Save/Unsave. Main CSS reserves the corner so it does not cover title text or Showcase artwork. Existing inline Save/Report duplicates are hidden only inside this wrapper. Aesthetic's previous menu is suppressed only when Main supplies this chrome. Menu actions stop propagation and return focus to their trigger before opening Report.
- **B5-06.1/06.2/06.6:** the single provider-owned `ReportUserModal.jsx` now portals a centered, black, bordered 16px-radius dialog to `document.body`, at 80dvh, with internal content scrolling. It uses the existing body lock, modal-focus isolation, native Back stack, reduced-motion preference and session boundary. It works outside Main's DOM and above a Main comments sheet. No backend call occurs on open.
- **B5-06.3 UI:** the ten requested reasons, Additional information, then Report. Native radios support single selection. Other disables Report with an in-place explanation until the existing minimum of four non-whitespace characters is met. The existing legal contact/removal links remain. Two additive reason codes still require server integration (below).
- **B5-06.4:** confirmed 201 + report receipt closes with `Report sent`; the exact established duplicate response closes with `Already reported`, never a fabricated new receipt. Failure retains reason and text and displays a friendly red-X toast. Raw service/debug text is not rendered. Pending submissions resist close/Back; a session reset prevents stale completion or toast.
- **B5-07.1 foundation:** `confirmRora` now draws a check, `failRora` draws a red X, with enter/exit and reduced-motion handling. Existing share success callers reuse the new appearance. Report and Feed Save failures use the explicit user-action helper; the generic service/read notice host is unchanged. Remaining action callers will be wired in their units; this ID is partial.
- **B5-07.2:** existing Messages share-prompt joins, Library joins and public/invite Verse preview joins call the celebratory `Joined` toast after confirmation. Already joined is distinct. New cross-recipe sharing remains the next unit.
- **B5-08.1/08.2/15.1:** bundle headings and real Profile Verse titles use `NativeVerseTitle` and the existing `useVersePresentation` adapter. It prefers available authoritative identity font data, resolves recipe presentation when needed, and falls back to native identity faces. Profile's size, weight, spacing and colour are unchanged. Reads are once per mounted title needing resolution, not polling. Performance and physical observations remain open.
- **B5-17.1:** toast border/padding now fit its maximum width, avoiding horizontal clipping on narrow phones. Report no longer mounts below the visible screen.

## Report freeze: reproduced cause and correction

At parent `6476b5b4`, the existing isolated `batch4-report-overview.html` fixture at **390×844** reproduced the problem. Clicking Report produced a dialog at **x=8, y=870, width=374, height=870.640625**, CSS `position: static`, outside `.main-shell-root`. Main was inert and `body.style.overflow` was `hidden`. Mutation requests: **zero**. [Captured measurements](post-chrome-evidence/baseline-freeze.json).

The source chain is `UserModerationProvider.openReport` → its provider-level `ReportUserModal` → phone `MobileBottomSheet`. `MobileOverlayPrimitives.useMobileOverlayRoot` intentionally resolves a shell only from its own committed anchor; this provider's anchor is outside Main, so it renders inline. Main's sheet positioning in `main.css` is scoped beneath `.main-shell-root.is-phone`. Meanwhile `useBodyScrollLock` and `useModalFocus` lock and isolate the visible page. This is an inaccessible offscreen modal, not a network operation or a moderation task freezing the JS thread. The fix gives Report independent positioning and a body portal, while preserving isolation. Nested fixture checks prove focus returns to the parent comments sheet and Escape closes only the report.

## Existing save contracts and exceptions

`FeedSection.toggleSave` is reused unchanged in its transport/recovery semantics:

| Post | Existing path |
|---|---|
| Reader native work | `PUT /verses/:verseId/reader/works/:workId/save`, `{saved: desiredBoolean}` |
| Aesthetic, Showcase, Channel Hub/generic, Car, Tech, Anime | `POST /rora/main/saved/toggle`, existing `buildSavePayload(packet)` |

Read-only source inspection: `backend-logic/roraArch/services/savedContentService.js` accepts Main/Verse saves, requires Reader's native endpoint for a new Reader save, and retains authorization/read filtering. No listed type was found without an existing save API. Fixtures verify that each menu delegates the exact packet and reflects Saved/Unsave; they do not prove live catalog coverage or membership enforcement for every type. Existing uncertain-outcome read reconciliation is retained, never replaced by blind resending.

The existing `postReportSubject` forbids self-reporting and rejects invalid canonical IDs. The new menu preserves that rule by disabling Report when no valid report subject exists. **Brief difference to reconcile:** “Report for every post” vs the existing self-report restriction. No authorization change was made; server/owner should resolve if self-reporting is intended.

## Pending server integration

`submitContentReport` remains the thin existing endpoint adapter with persisted-receipt validation. B5 catalog proposes `hate_speech` and `violence_gore`; the inherited backend does not accept these two codes. They must be matched to C5-6 and reviewed before release. Do not equate gore with `credible_threat` or with a system-only classification. Existing codes remain `spam`, `targeted_harassment`, `adult_policy_violation`, `csam`, `self_harm`, `copyright`, `misinformation`, `other`. Other's four-character minimum is inherited; reconcile if C5-6 allows any nonblank text. No migration, backend or admin file was changed, and no production report was created.

Checkpoint 1's edit/Profile reliable-action receipts and Report bug contract are still pending. The animated `Reported` toast helper is available, but no bug-report submission is claimed.

## Received iOS source; integration deliberately deferred

Per the coordinator, fetched and read **#322** (`dda4caae-a11c-4245-97bd-451bb9b40d40`) at exact `065b98d859cc4d00ec49813e21c0c140cc5fa028`. Native share wiring and **B5-IOS-LINK-01** are for the share unit together with server link contracts; no iOS file was cherry-picked or edited.

- `native-share-contract.md` git-blob SHA256 `1b26d422aeab1a49e349a368186ece8e5dc25d598686d5c0209eee7a80f58200`, matched validated input.
- `unit-1/verification.json` SHA256 `976d316c75110a00391a036b15ae2e31a7d3ff7583005fa06bbac59d57cbe8f1`, matched validated input.
- Source reports `RoraShare.share/copyLink/openApp`, 37 Swift fixture checks/typecheck; these are peer-reported implementation evidence, not our independent review or physical observation.
- B5-IOS-LINK-01: `NativePlatformBridge.receiveUrl` normal product URL path bypasses the push/capture launch cover and uses a sign-in error message on product-link failure. Shared correction is deferred as directed. Domain/route/AASA contracts remain pending.
- Owner availability #318 (`de43d9c3-0344-48cc-9c92-6fc6704bbfab`) is recorded; fresh readiness/preservation and relay check_go remain required for every install.

## Verification and limits

- Node tests: **7/7**, report canonical IDs/validation/persisted receipt/duplicate/failure/code preservation and session-bound title cache.
- Browser fixture: **39 assertions passed** in Chromium. [Machine-readable results](post-chrome-evidence/browser-proof.json), [replay script](post-chrome-evidence/browser-proof.cjs). Report measured at 390×844, 360×800 and 430×932; screenshots saved. Real Reader/Showcase/generic renderer components and real Profile cards are mounted. Main Aesthetic tile selection is checked in source; its full feed is not mounted in this fixture.
- Browser checks cover seven menu types, exact save callback packet, ten reasons, no mutation on report open, Other gating, retained failure form, hidden raw debug text, toast width, pending close suppression, confirmed success, focus return, nested Escape, session reset, native/configured title families and Profile size/weight preservation.
- Targeted ESLint passed. Broader FeedSection lint has four unchanged unused legacy-share variables from baseline; no new lint issue remains.
- Production Vite web build and private-data-plane bundle check passed; see [build log](post-chrome-evidence/build.txt). Legal source bindings updated only for four affected frontend entries. `checkLegalRelease.mjs` has the same four inherited readiness issues and no source mismatch; activation remains false.
- All mutations used isolated fixtures with axios replaced and an `.invalid` backend. No real reports, joins, likes, saves, shares, comments, messages or bug reports were created. No APK, phone interaction or install; both-phone visual/touch/keyboard observation and independent review remain unverified.
- Fixture browser and own Vite process were stopped. Tool policy rejected temporary diagnostic removal; `rora-frontend/.playwright-cli/` remains untracked and excluded from publication.
- B5-P.1 remains open for physical smoothness and whole-batch refresh cost. These titles add no interval; per-mounted-heading recipe fallback reads should be reconciled with the upcoming supplied identity contract.

## Coexistence

VERSE-LANE FILES TOUCHED: `rora-frontend/src/main/sections/FeedSection.jsx` (B5-05/08: Main wrapper, existing save toast, heading font); `rora-frontend/src/main/feed/useVersePresentation.js` (B5-08: reuse supplied identity and native fallback fonts); `rora-frontend/src/main/sections/VersesSection.jsx` (B5-07.2: confirmed join toast only); `rora-frontend/src/main/messages/MessagesSection.jsx` (B5-07.2: confirmed join toast only, remove now-unused label formatter); `rora-frontend/src/pages/VersePreviewPage.jsx` (B5-07.2: confirmed join toast only, no routing/admission change). No new `blocks/features/**` edit. Checkpoint 1's declared ReaderView/ShowcaseDiscussion optional props remain unchanged.

VERSE-LANE CONTACT: none. No Verse-lane branch/worktree/schema/phone build was inspected or used. iOS source #322 was fetched from the B5 branch only.

## Next

Continue shared/internal/external sharing with exact server and iOS contracts. Reconcile report wire codes and the inherited self-report restriction; complete comment receipt/bug-report adapters when server-source arrives. Keep this progress source separate from candidate/review/install evidence.
