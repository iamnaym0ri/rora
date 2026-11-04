# Release 2.2.5: W07 Verse entry

Base: `4d968d4da6a3830da78cf87ba818b6d969b8c41f` (#1906). Source: the commit containing this report, published as client-work. Task `android-fix-continue`, execution `android-mw1gltwi-i4ayp`, causation `c466a4c0-1ac6-4390-a1a5-0ac55274a4fc`. Criterion: owner walkthrough-225.md W07, pinned 2026-11-03, directive308, PLATFORM-SWEEP r3.

## Result and limits

W07 is partially implemented. Warm Verse entry now presents the requested recipe identity: a literature/archive composition for Reader, channels and conversation for Channel Hub, a geometric photography composition for Showcase, and Aesthetic's own pink orbital motif. Names use the projected native font when present, with the existing recipe font stacks as fallbacks. Animation is limited to decorative arrival dots and is disabled for reduced motion. All artwork is CSS or a text glyph, not downloaded imagery. This screen lasts only as long as the existing entry request: no artificial delay, percentage, extra read or client admission decision.

Cold links remain neutral because the current resolver supplies identity name/font but no canonical recipe. They switch to the authorized native title after resolution, and then directly to runtime on success. `entry-loading-contract-request.json` asks the server for additive `identity.recipeKey` under the existing resolver gates. No guessed response contract is consumed. This blocks complete W07 cold-recipe coverage, not the next independent client chunk.

A confirmed entry race is fixed in the same chunk: after an entry refusal, Try again started a fresh resolver and also posted entry using the previous ID. Replacing a route could similarly dispatch the prior ID under the new slug. The resolver now owns a slug/ID target reference; entry dispatch requires that exact current pair. Retry invalidates the target before scheduling its next attempt, and clears a resolver-derived ID. Known-ID entries retain their existing direct-entry path. Existing request payload, timeout, signal, authority/refusal handling, manual Retry and Leave behavior remain.

## Source changes

- `src/verses/VerseEntryLoading.jsx`, `verse-entry-loading.css` and `verseEntryPresentation.js` implement presentation only. History hints are bound to the same account and destination and allowlist recipe keys. Unknown recipes, unscoped legacy hints, other-account hints, old destinations and opaque slugs cannot provide a title or recipe.
- `src/verseNav.jsx` renders the presentation while pending and preserves the error screen. It also owns the retry/route target fix.
- `src/main/sections/VersesSection.jsx`, `src/main/MainShell.jsx`, `src/main/sections/OverviewSection.jsx`, `src/main/utils/overviewEntry.js` and `src/pages/VersePreviewPage.jsx` pass existing projected name/font/recipe metadata at entry. Destination, ID/resolver path, access check and Overview return state are preserved. Overview takes selected payload metadata only for the matching Verse ID. Its non-blocking analytics catch from the prior reviewed correction remains.
- DEV-only `tests/fixtures/sweep225-entry.html` and `.jsx` mount the actual router and presentation with synthetic account900001 and Verse900010. Network access outside localhost is refused; resolve/entry/auxiliary reads are mocked. No product mutation reaches a server.

MAIN UI TOUCHED: approved W07 Main-to-Verse entry integration (owned Verses, shared Main entry, Overview and Preview). Recipe loading appears after entering the Verse. No existing Main page appearance was changed.

## Verification

I/C source and isolated fixtures only; none of this is installed or physical evidence.

- 27/27 focused Node tests: presentation, account/destination identity, actual navigation callbacks, entry lifecycle and existing Overview return-state coverage. Command: `node --test rora-frontend/src/verses/verseEntryPresentation.test.mjs rora-frontend/tests/contracts/verseEntryPresentation.seams.test.mjs rora-frontend/tests/contracts/verseEntryLifecycle.test.mjs rora-frontend/src/main/utils/overviewEntry.test.mjs`.
- Exact unchanged base execution of the six lifecycle tests fails five safety boundaries; the matching-target positive control already passes. All six pass after the fix. `baseline-lifecycle.tap` and `baseline-results.json` record this. The before-fix browser capture had the new presentation but unchanged base entry lifecycle; it is explicitly not a pristine base render.
- 17 Chromium scenarios: twelve artwork/viewport/native-title/reduced-motion cases across four presentations at390x844,360x844 with200% root text and1280x800; five actual VerseNav scenarios covering warm/cold resolution,403/404, manual Retry, Leave, route replacement before/after resolution, stale responses, unmount abort, known-ID direct entry and ready removal without delay. Zero page errors, external requests or live writes. Screenshots visually inspected; Aesthetic glyph encoding corrected and asserted exactly. The browser harness is the actual VerseNav with mocked HTTP, not the complete signed-in app.
- Focused lint:0 errors,3 existing react-hooks warnings in VerseNav. Exact-base lint text comparison proves the same messages. No warning suppression or test assertion weakened.
- check_go(android-build) allowed local Vite and the ordinary `npm run build`. CP Phase2 17/17, operations18/18 and freeze9813/9813 pass. The ordinary build then exits1 solely at the unchanged coordinated legal guard, before transforming modules.351/357 source bindings match. Six mismatches are carried exactly in cumulative `legal-binding-request.json`: MainShell, FeedSection, VersesSection, VerseGenerateFlow, UpcomingPolicy and verseNav. The three newly changed bound files are MainShell, VersesSection and verseNav. No intermediate refresh requested; no new ordinary artifact or release-bundle fixture-absence claim. BOUND FILES FINAL: no.
- `activationAllowed=false`, provider GIF gatefalse, lockfile SHA2562105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e unchanged. Three branch Vercel guards remain false. Final staged diff check and exact staged binding hashes checked before commit.

Seven prior artifact hashes verified against the exact fetched base. Prior1906 handoff was delivered. One inbox read through1909: server1908/d8b5268f carries partial W04 authorized content-count reads, not needed for this W07 work; context only, not fetched/consumed/merged. The last incorporated server remainsf6b4e0fb. Provider contract walkthrough.2 remains the last consumed fixture; its feature gate remains off.

## Register, preservation and next work

PS-UX-WEB-425 stays open (partial W07, cold recipe dependency). PS-FUNC-WEB-426 is fixed-unverified (entry stale-target race). PS-3.11 stays in_progress; no release-completion claim. Coordinator review, final legal fold/build, and physical parity remain. The iMac retains ONE parity on the final fix client-source; include warm/cold entry, native titles, reduced motion and refusal/Back. No owner acceptance inferred.

SWEEP-SOCIAL ledger delta:0. No phone access/install, live social action, production action, variable, server/iOS edit, migration or user email. Historical A16 preservation is unchanged, not re-observed. Sixteen pre-existing untracked paths are preserved. Owned browser sweep225-entry and Vite5197 stopped; only this turn's diagnostic files moved under output.

Skills used: Playwright, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`. No image generation needed for code-native decoration.

Coordinator: review this delta and route W07-ENTRY-RECIPE-METADATA to server. Android continues W08 Main DM notification island and remaining independent walkthrough; W18 remains last after all fixes/final client-source. Server retains the cumulative hashes for the final fold, no intermediate fold requested.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-entry.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/entry-loading-contract-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-entry/
