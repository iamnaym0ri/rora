# MAIN-B4 U3 — Profile publication comments

Implementation: [`907bf8a4246b2e1538716f1a48ce901eca40bba7`](https://github.com/iamnaym0ri/rora/commit/907bf8a4246b2e1538716f1a48ce901eca40bba7), `android/main-batch4`. The subsequent documentation checkpoint is the relay's exact published source. Task `android-continue`, execution `android-mvapmmze-95vpl`, 2026-10-16.

## Input and scope

Fetched exact input `004919d366c51ec6351a91f30f0cb767e2da1b0a` from origin. Both supplied artifact hashes match: `unit-2-integrity.json` (`92a0fd5f…`) and `unit-2-native-comments.md` (`58f3fa82…`). Input handoff #61 / `1f8811a9-7dc7-44c6-8496-8452afe5e1c3`. Latest consumed server source remains documentation-only `b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`, message #48. No validated iOS source was supplied for this task.

This unit implements the client portion of B4-14 and carries the unified composer, dismissal, reply presentation and safe read behavior from B4-02/03 into Profile Verse cards. It is **partial batch progress**, not a complete client candidate, independent review, installed evidence or owner acceptance.

## Implemented

- `ProfileVerseLibrary.jsx` replaces its independent comments transport, inline editor and reply state with `useCommentController`. Desktop rotating previews consume that same controller's canonical rows after loading. Main account/Verse identity changes key the owning component separately.
- `ProfileVerseComments.jsx` shows a centered native-font Verse title followed by “comments,” with an accessible expand control. It measures up to three closed root rows; additional rows and expanded replies scroll inside that budget. Long text remains intact and scrollable. Shorter lists fit their content. Row padding is reduced while action targets are at least 32px high and 40px wide; the expand target is 40px square.
- Expansion uses `CommentsSheetView`, extracted from the existing Joined Feed sheet, starting at the full detent. `CommentsBody` and `CommentsComposer` are reused inline and in the sheet. Both presentations share one controller, one canonical resource, one draft/journal and the same mutation handlers. Expansion does not issue a duplicate comments GET. The active composer owns the input ref through sheet exit transitions.
- Edit loads the ordinary bottom composer and submits PATCH to the exact publication comment. Cancel and explicit dismissal discard only the edit/reply working buffer. Ordinary drafts and dispatched/uncertain operation evidence survive. Closing the full sheet resets reply disclosure, preserves Profile's position and returns focus to its expand control; leaving the Profile card resets working modes too. Existing shared modal inert/focus/scroll isolation remains in use.
- `profileVerseCommentResource.js` keeps the publication's Main author identity and `{body}` API. It validates acknowledged Verse ID, comment text and parent, rejects mismatched results, and keeps ownership/edit markers. Replies retain the publication API's root-only restriction. Publication counts include replies, unlike the native work root-count contract.
- `useUnreceiptedCommentAction.js` is a conservative adapter for the existing publication create endpoint: persist intent before one POST, keep its exact text/parent on ambiguous outcome, and prohibit duplicate submission. Typed pre-insert refusals can be cancelled without losing the draft. A confirmed response arriving after unmount is stored and observed by the newly mounted controller. A lost response never triggers a fabricated Main receipt lookup or an automatic/new-ID resend. An authorized GET containing similar text is not treated as proof of attribution.

## Actual publication contract and remaining server work

Read-only source trace at the accepted backend tree `42a5b36b0708e8428afd36fa468943a7db7401fe`:

| Area | Existing behavior / source |
|---|---|
| Routes | `backend-logic/roraArch/mainController.js:1385` onward: authenticated GET/POST `/rora/main/profile/verses/:verseId/comments`, PATCH/DELETE `/:commentId`, existing read/write/mutate rate limits and schemas |
| Authority | `roraArch/services/profileVerseLibraryService.js`: `loadPublishedProfileVerse` controls visibility; `hydrateComments` projects Main accounts/profile images. These are **Verse-publication comments**, not Reader/Showcase work discussions. |
| Reads | `listComments` orders ascending by creation/ID, takes 160 rows, then filters hidden commenters/orphans. Response is `{comments}` without cursor, total or completeness. Fewer than 160 returned rows cannot prove completeness. |
| Creates | `createComment` validates body/root parent and access, inserts, hydrates and performs existing notification fanout. There is no idempotency/operation receipt contract; a 500 may occur after insertion. |
| Mutations | `mutate_owned_profile_verse_comment_v1` enforces canonical ownership. PATCH takes strict `{body}` and returns hydrated `comment`/`editedAt`; DELETE returns `{deleted:true,commentId}`. Root deletion cascades replies. |

**Needed to close B4-14.5 / B4-03.3:** publication pagination and truthful per-parent completeness/continuation, including visibility filtering; a canonical publication create idempotency/receipt contract with exact resource, parent, actor, body and result binding. Neither omission is repaired by this client commit. The UI explicitly warns that this view may not include every comment/reply. Unknown publication creates remain safely blocked with durable evidence until a server contract can reconcile them; full uncertain-send recovery is therefore unresolved. No backend file, schema, permission, membership or production data was changed.

## Verification

- Focused ESLint: all eight changed/new JS/JSX files passed. Focused tests: **35/35 passed** (existing feed/delivery/read-error/edit-outcome tests plus publication identity/wire/retry-boundary tests).
- [Final Chromium evidence](unit-3-final.chromium.json): Profile layout/composer and recovery journeys passed. CLI-first execution also passed; [final CLI UI receipt](unit-3-profile-final.chromium.txt) and [recovery receipt](unit-3-recovery-settled.chromium.txt) are retained. The final installed-library run uses fresh isolated contexts and additionally covers leaving/reopening before a held response resolves.
- [Final desktop WebKit evidence](unit-3-final.webkit.json): both Profile probes plus the four existing Joined Feed probes and standalone native composer probe passed. This rechecks canonical PATCH vs POST, ordinary draft preservation, IME guard, detents, legacy R12 draft migration, child overlay behavior, exact Reader error coordinates and uncertain mutation recovery after the presentation extraction. The existing Windows WebKit CLI startup limitation remains; the installed Playwright library ran these probes.
- Profile checks include five roots plus a reply, initial collapse, actual three-row scroll budget, one-row fitting, shared edit/draft state, full entry, inherited background inertness, focus/Profile scroll restoration, safe GET retry, definitive denial, edit read reconciliation, typed create refusal, confirmed response after close and after unmount/remount, lost create response across reload, no duplicate POST and no false receipt lookup. All mutations were in isolated in-memory fixtures for account 90001 with external browser requests blocked.
- At 390×844, the three-root budget was 336px for 535px content in Chromium and 333px for 531px content in WebKit. One row fit in 92px / 91px. [Inline capture](unit-3-inline.png) and [full capture](unit-3-full.png) were visually inspected; these are browser fixtures, not phone screenshots.
- [Integrity receipt](unit-3-integrity.json): both exact input hashes, nine source file hashes matching committed bytes, **306 legal bindings matched**, activation remains false; backend and both native trees unchanged. No build/install/deployment or phone access occurred.

Historical verification failures remain in `unit-3-recovery-first.chromium.txt` and `unit-3-profile.webkit.json`. The initial recovery probe changed its mocked canonical response before the reopen GET settled; that GET correctly reconciled the edit and removed the button the probe was about to click. The probe now waits for the reopen read/operation to settle before testing explicit reconciliation. There was also source HMR during early development; final runs used frozen source. Initial one-row screenshots used the isolated fixture's intentionally unchanged comment-count prop after changing the mock read result; this is not evidence of a production count refresh contract.

## Limits and next unit

The initial caret, actual iPhone keyboard boundary/root-scroll/background isolation, physical gestures/accessibility and affected Android performance remain unverified. Native reply continuation also remains open from earlier units. Profile pagination and uncertain create reconciliation above must be resolved before claiming complete section 14 behavior. Backend Reader/media corrections and all other batch units remain tracked in the ledger. No independent review or owner acceptance is claimed.

The changed Profile path removes duplicate transport/state and does not refetch comments on expansion. There is no image/video processing change or broad performance claim. The bounded row measurement observes the first three roots and cleans up its observer; actual Android sluggishness still requires affected-device evidence.

Named browser sessions and the local Vite process were stopped. CLI diagnostics were archived under the managed worktree's ignored `rora-frontend/output/playwright/main-batch4-comments/unit-3-cli-artifacts`; other sessions/checkouts and both phones were untouched. Photo312/event1917, Video323/event1928 and closed recovery evidence were untouched; neither prohibited operation was replayed.

Next independent unit: section 7 Messages swipe direction and real Main page history, unless a validated peer source dispatch takes precedence. The iMac can carry this delta into its reproduction context; complete-client independent review waits for `client-candidate`. Server should carry the publication contract omissions above into its existing B4-03/14 work. This remains `client-progress` while independent client work is available.
