# MAIN-B5 Android checkpoint 1 — comment cluster

Task `android-start`, execution `android-mvd1bkvk-alk33`. Input: owner kickoff #317, message `5889f2ec-7520-4332-9801-e197ccc7d8b7`. This is a **client-progress checkpoint**, not the complete client candidate or a release receipt.

## Baseline and preservation

The managed tree was clean on `android/main-batch4` at `92c6eaad88b6e37306ed8abed4909a64d31fcacd`. Fetched origin, read AGENTS.md, the installed role brief, coexistence rules, injection template and B4 final report. Created `android/main-batch5` from the required `ce477fc694f2805db541b2a8eec67dae869cd584` (R3 plus documentation). Existing detached B4 release worktrees were left alone. No Verse branches were found in the fetched remote-tracking list, and none were used.

Seeded all **86 stable requirement IDs** from the revision 1 requirements into [the ledger](../ledger.md). Implementation, review, Android observation, iPhone observation and owner acceptance remain separate. No peer source has been consumed in this task.

No phone connection, build, install, logout, account switch, storage clearing, production request, production mutation or deployment occurred. The production **web bundle** was built locally after relay `check_go(android-build)` returned GO. This is not an Android APK or an installable combined R receipt.

## Implemented here

- **B5-01.1, 01.2–01.4 (partial), 01.6:** Main's shared comment body renders submitted edits in place, grey while running, normal after canonical acknowledgement, red on failure. New comments and replies use the same presentation. Retry and Report bug are plain text controls. Removed the top unconfirmed-change banner. Edited markers follow the comment text. The existing reliable create/reply journal remains responsible for operation ID, original payload, bounded status-first recovery, access denial and cancellation. A failed edit persists its intent and correlation ID; its Retry is currently a read-only reconciliation, never another PATCH.
- **B5-02.1–02.3:** removed displayed read-limit metadata, Refresh comments, Look Into's Refresh discussion, and reply-count disclaimers. The internal read-limit metadata remains in resource descriptors so no completeness guarantee is invented. Main comment controllers refresh on open, browser focus/visibility, native app resume, and every 30 seconds while visible. Focus/resume events are coalesced for five seconds and slow reads do not overlap. Refresh reads the already-opened root and reply pages, preserves composer/disclosure state, anchors the visible comment during replacement and defers while text is selected. Access denial withdraws cached content. Standalone recipe controllers retain their original behavior; the new behavior is explicitly enabled with `mainSurface` at Main call sites.
- **B5-03.1–03.2:** one `formatCommentAge` implementation, used through `CommentTime`, serves Main comment timestamps, Profile rows and Look Into work discussions. It covers seconds, minutes, hours, days, weeks 1–4, then `D Mon` and a year for older years. One visibility-aware clock serves mounted timestamps; React updates only labels that changed.
- **B5-15.2–15.6:** Profile Verse comments use the cleaned shared body, two-diagonal-arrow expand control, measured three-visible-comment window (including expanded replies), internal scrolling, an 8 px composer gap and a white focused border. Avatars grow from 27 to 34 px and display names use the Profile name font.
- **B5-15.7–15.8 (partial):** focused Profile composers use the existing owning-scroller reveal hook and its 8 px visible-edge margin. An Author marker renders only for explicit `row.isAuthor === true`; this is provisional until the server contract arrives. No author identity is inferred from duplicate Verse names or persona/Main IDs.
- **B5-17.1/P.1 groundwork:** corrected a CSS specificity collision that initially kept Profile avatars at 27 px. The browser fixture verifies three rows, spacing and no horizontal overflow at 390 and 412 CSS px. Shared refresh does not replace drafts or block input; native zoom, drag, motion and device profiling are still open.

Key source files: `components/discussion/useCommentController.js`, `readCommentWindow.js`, `useBackgroundRefresh.js`, `useCommentScrollAnchor.js`, `CommentDelivery.jsx`, `CommentTime.jsx`, `main/feed/MainCommentsSheet.jsx`, and `main/profileLibrary/ProfileVerseComments.jsx`. Paths are relative to `rora-frontend/src/`.

## Dependencies and remaining work

**B5-01.5 is not implemented end to end.** `CommentDelivery` exposes a report callback slot; until a server adapter is supplied, Report bug says it is unavailable and never claims a report was sent. Needs the exact bug-report endpoint, idempotency/dedup contract, allowed diagnostic fields and content policy, plus the B5 toast.

**B5-01.2/01.3/01.4 remain partial.** Baseline edits/deletes have no server receipts, and Profile publication creates use the separate unreceipted adapter. A client-generated edit correlation ID is not a server operation receipt. Need a server-supported retry contract for edits and Profile creates before resending them. The UI already retains exact text and demonstrates the safe read-only fallback. Definite refusals, expired operations and access loss must not become blind retries.

**B5-15.8** needs the authoritative publication-author field contract; `isAuthor` is a thin provisional UI input. **B5-15.7** needs physical Android/iPhone keyboard observation. **B5-15.1/08.2 native title font** is deferred to the post-chrome unit. **B5-07 toast** was not started. Other batch sections are open in the ledger. This checkpoint does not claim a complete client candidate.

Full-surface visual coverage, native lifecycle observation, every recipe variant, legacy inline desktop paths, large pagination/scroll/selection scenarios and both-phone performance remain unverified. Browser fixtures exercise the actual shared controller and Profile components with isolated transports; they do not certify iPhone keyboard placement or touch. Native renderer fixtures were functional checks without a complete app shell and are not visual certification.

## Verification

- `node --test src/components/discussion/*.test.mjs src/main/feed/commentDelivery.test.mjs src/main/feed/nativeReplyPage.test.mjs src/main/feed/commentReadFailure.test.mjs src/main/profileLibrary/profileVerseCommentResource.test.mjs src/main/feed/feedBatch3.test.mjs`: **28/28 pass**. Includes date boundaries, loaded-page refresh, dismissal cancellation, reply access denial, generic/Profile normalization, exact reply ancestry, stopped-operation recovery and projection guards.
- Targeted ESLint over new/shared discussion code, Main sheet, Profile comment/library components, Look Into work discussion and the two optional recipe presentation changes: **pass**. Broader lint reports four unused variables in FeedSection's old share code; verified the same four at `ce477fc6` using `git show ... | npx eslint --stdin`. ProfileSection also has its inherited ref-cleanup warning. No unrelated cleanup was made.
- Local Playwright CLI fixture: **pass** at 390/412 × 844. Profile has three visible rows, 8 px gap, white focus border, 34 px avatar and no horizontal overflow. Held/confirmed/failed edit states pass. Failed edit Retry adds no PATCH. Report bug is truthfully unavailable. Reader create/reply succeeds; original parent survives; refresh inserts/updates/deletes while preserving draft and expanded replies. Failed create retry sends the identical body and header after status lookup. Final fixture operation ID: `0235c7ac-6d13-465d-a367-dc6aae948a37`.
- `npx vite build`: **pass**, 2780 modules, with the inherited large-chunk warning. [Build output](build.txt). `node scripts/assertPrivateDataPlaneBundle.mjs`: **pass**, 69 text assets / 7,917,023 bytes / zero forbidden findings.
- `node scripts/checkLegalRelease.mjs`: no source mismatch after updating the FeedSection client binding. Only the four inherited readiness items remain (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`). Activation stays false. The first build correctly stopped on the stale binding; it was updated before the successful builds.
- `git diff --check`: pass. No backend, admin-portal or native iOS changes.

The fixture uses only synthetic records on a local server with axios replaced and a `.invalid` API origin. No real social action was created. [Evidence and hashes](comment-cluster-evidence/verification.json), [Profile screenshot](comment-cluster-evidence/profile-final-412.png), [pending edit](comment-cluster-evidence/edit-pending-412.png), [failed edit](comment-cluster-evidence/edit-failed-412.png), and the two CLI proof scripts sit beside this report. Playwright skill: `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`.

## Coexistence declaration

VERSE-LANE FILES TOUCHED:
- `rora-frontend/src/blocks/features/reader/ReaderView.jsx` — B5-01.6/03, optional timestamp and edited-suffix props only (3 changed lines); standalone defaults preserved.
- `rora-frontend/src/blocks/features/showcase/ShowcaseDiscussion.jsx` — B5-01.6/03, same optional presentation props only (3 changed lines); standalone defaults preserved.
- `rora-frontend/src/main/feed/MainCommentsSheet.jsx` — B5-01/02/03, Main-owned presentation and controller opt-in.
- `rora-frontend/src/main/sections/FeedSection.jsx` — B5-01.6/03, existing inline comment timestamps and edited suffix only.
- `rora-frontend/src/main/messages/components/LookIntoWorkDiscussion.jsx` — B5-02/03, timestamp, automatic refresh and Main controller opt-in.

VERSE-LANE CONTACT: none. No Verse-lane checkout, commit, phone build or live schema was accessed or incorporated.

Independently reviewed: **no**. Installed and observed (Android / iPhone): **no / no**. Owner accepted: **not claimed**.

Implementation source: `740ae3e995b7b5ce74e472457de1b2caa547f653`. The following commit only pins this source in the index and ledger. The named Playwright session was closed, its temporary diagnostics removed, and the owned local Vite server stopped after verification.
