# MAIN-B4 U2 — native recipe comment composers

Implementation: [`f0509e356cc71bb342de7b04d935ac13ecc23491`](https://github.com/iamnaym0ri/rora/commit/f0509e356cc71bb342de7b04d935ac13ecc23491), on `android/main-batch4`. The following checkpoint adds this report, evidence, ledger and index only. This is **client progress**, not a complete candidate or installation source.

## Inputs and scope

Fetched exact validated client-progress `32bae57de493c9e5ea41ec2292dbe00f7fd5370f`, message `86c7713f-2848-4790-ad71-2b408aa08b5b` (#56). Its supplied consumption artifact hash matches. Started with a clean worktree on the managed branch. The consumed backend remains partial server source `b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9` (#48); no iOS source has been dispatched here.

This unit extends sections 2 and 3 to standalone Reader and Showcase work discussions, and checks Joined Feed as the affected existing consumer. Reader's three roots and Showcase's work view use the same controller. It does not implement Profile section 14 or change native iOS/Android projects.

## Implemented

- Extracted the existing sheet controller to `src/components/discussion/useCommentController.js`. A mechanical comparison proves its behavior is identical to the preceding implementation after removing the sheet's presentation-only detent/IME refs. `MainCommentsSheet.jsx` remains its sheet presentation consumer.
- `NativeWorkDiscussion.jsx` reuses that controller and existing native row renderers. Edit loads the existing composer, shows “Editing your comment.” and “Cancel edit”, and submits PATCH to the same canonical comment. The large row-level Save/Cancel editor was removed from Reader and Showcase. Confirmed rows retain their edited tag after a fresh read.
- Ordinary text uses the same durable account/Verse/recipe/work draft slot as the sheet. Reply and edit working buffers stay separate. Leaving a work unmounts its keyed discussion, clearing unsent reply/edit mode; reopening starts ordinary, with reply groups collapsed. A child overlay leaves the owning discussion mounted and preserves its mode. Cancel leaves canonical displayed text intact.
- Standalone creates now use the existing paired native operation-ID contract and reliable-action journal, replacing the previous independent unkeyed writer. Exact pending payloads survive leaving/reopening. A lost acknowledgment uses bounded receipt reads; it does not create another comment. Edits/deletes reuse durable intent evidence and are never automatically replayed. Absence in a paginated read cannot prove deletion.
- Management still requires the server-projected `canManage`; creation/reply require current native read capabilities. An existing comment may remain editable when new comments are disabled. Identity stays Verse-native. Native controllers key on account and canonical Verse/recipe/work, not display names or packet IDs.
- Reply groups reuse the “View N reply/replies” control. Root continuation remains available; unknown per-parent totals are not invented. Read errors are centered within their native state region, with a real 44px Try again button underneath for recoverable safe reads. Definitive denial and invalid/rate-limited reads do not expose that button.
- Composer focus uses the existing bounded internal-scroller reveal logic, extracted as `useComposerReveal.js`: prevent document focus scroll, observe the owning region, retire reveal after user scrolling. This is source behavior, **not physical iPhone keyboard/caret proof**.

The native runtimes no longer run a second discussion read or write pipeline behind these views. No broad performance optimization was attempted. Actual Android performance observation remains pending.

## Verification

- Focused ESLint: 14 changed JS/JSX files passed.
- `node --test src/main/feed/feedBatch.test.mjs src/main/feed/commentDelivery.test.mjs src/main/feed/commentReadFailure.test.mjs src/main/contracts/editOutcome.test.mjs`: **33/33 passed**. This includes existing native identity, recovery, IME and affected recipe work-editor contracts.
- Chromium CLI and desktop WebKit native composer journeys passed for Reader and Showcase: one textarea; canonical PATCH rather than POST; IME suppression; edited tag after read; ordinary draft preservation; close/reopen cleanup; uncertain edit persisted through reload; safe read reconciliation without replay. WebKit results: [unit-2-native.webkit.json](unit-2-native.webkit.json). Chromium composer result was observed in the CLI; its summary is recorded in the integrity receipt.
- [Chromium boundary proof](native-comments-boundaries.chromium.txt) and the WebKit native result: held edit cannot duplicate; a later working edit is not erased by the earlier acknowledgment; refusal preserves text; exact submitted reply survives unmount/reopen; late acknowledgment preserves ordinary text; no duplicate create. Recoverable error geometry places its button below the message at 44px; definitive 403 has no retry.
- [Chromium authority proof](native-comments-authority-settled.chromium.txt), [WebKit authority proof](unit-2-authority-settled.webkit.json): both recipes honor no-create/no-reply capabilities while permitting a manageable edit; another author's reply has no Edit; child overlay preserves edit text; unknown deletion survives a later empty page; lost create reconciles through a receipt with only one POST and matching header/body operation ID.
- [Joined Feed regression proof](unit-2-feed-regression.webkit.json): all four existing probes passed after extraction, covering generic/Aesthetic, Reader and Showcase sheets, detents, legacy R12 reply migration, child overlays, uncertain operations, and the five S1 Reader read-error cases.
- [Integrity receipt](unit-2-integrity.json): input artifact verified; controller extraction equivalent; source hashes captured; **306 legal bindings match**, `activationAllowed=false`; backend tree remains `42a5b36b0708e8428afd36fa468943a7db7401fe`. Backend, native projects, signing and deployment guards unchanged.

All network adapters are synthetic; browser requests outside the loopback fixture origin are blocked. No real comments, messages, shares, likes, reports or notifications were created. No phone access, build, install, deployment, environment change or migration occurred.

## Preserved failures and limits

The first authority-probe assertion inspected the composer before its acknowledgment render completed ([run](native-comments-authority.chromium.txt)); a snapshot showed the settled UI had correctly removed it. The next assertion counted deletes before the asynchronous journal flush/request completed ([Chromium](native-comments-authority-final.chromium.txt), [WebKit](unit-2-authority.webkit.json)); its later request trace contained exactly one DELETE. The corrected probe waits for the relevant operation state and uses fresh scoped fixture coordinates. No source change was needed for those timing failures. Earlier local syntax errors during extraction were corrected before verification and commit.

Profile's Verse cards are **Verse-publication** comments: existing routes are `/rora/main/profile/verses/:verseId/comments[/:commentId]` and bodies use `body`, not the native work `text` contract. They cannot be passed to `commentResource` as if the Verse ID were a work ID. Section 14 remains open; next unit must provide a distinct canonical adapter, reuse the full presentation, and retain that surface's actual identity/permissions/recovery contract. No fixture mapping or backend relaxation was introduced.

Native reply completeness beyond the capped response remains open under C-3.1: root pagination does not provide a per-parent total/cursor. The initial caret, iPhone touch/keyboard/root isolation, phone IME/accessibility and Android performance remain unverified. Broader sections, independent review, deployment, installation and owner acceptance are not complete.

## Reproduce and cleanup

Run `python docs/reports/main-batch4/android/prepare-native-comments-probe.py`; start the local Vite fixture with the generated empty-env config on port 4194. Use the three `native-comments-*.cjs` probes with the existing Playwright CLI. For the established Windows WebKit CLI startup limitation, the existing `run-comments-browser.mjs webkit <label> <probe...>` runner uses the installed browser library. These are isolated fixture journeys, not Playwright Test specs or phone gestures.

The named Chromium session `b4native` was closed; WebKit contexts closed in `finally`; the task's Vite process was stopped and port 4194 no longer listens. CLI diagnostics are retained under ignored workspace output. Other checkouts, daemons, interactive sessions and phones were untouched.
