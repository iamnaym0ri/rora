# CS-1 Main composer refusal and recovery

PLATFORM-SWEEP r3, `android-fix-continue`, execution `android-mvvrdyna-8qgyh`, input #1436 / `e97c67f4-d523-4cc0-b1fd-7b385df3be70`. Base `53a074b122ff378bf5b7cd6ab0c5b6b0e87e0c1f`. This containing commit is client-work. **PS-SAFE-API-906 Main composer and shared file-refusal recovery subset: fixed-unverified on source/fixtures.** PS-3.20 and canonical906 remain in progress. Aesthetic, Verse DM and Look Into remain next; no whole-pipeline or release claim.

Criteria: owner CS-1 decision of 30 October 2026; pinned `cs1-scan-2026-10-30.1`; OWASP ASVS 5.0.0 L2 and MASVS v2.1 recovery/account boundaries. No new duplicate Android finding.

## Change and boundaries

`reliableActions.js` saves a durable `fileRefusal` and safe copy only when the existing engine has established a definite refusal **and** the exact shared file classifier matches. A first typed 400 refusal qualifies; a later refusal after an uncertain send does not qualify without the server's explicit not-committed decision. A request-body proxy limit, arbitrary status/code, or ordinary failed status read does not acquire the marker. Marked rows cannot be replayed or turned back into uncertain submissions by a status check. Explicit local clearing remains possible. Existing operation IDs, receipt checks, account retirement, cancellation and durability rules remain intact.

`RecoveryActions.jsx` no longer tells the user to reselect a definitively refused file. It retains the saved prose and clear control. `useContentCreate.js` and `MainComposerOverlay.jsx` use safe refusal copy instead of transport/provider text. The overlay also ignores a failure after an account generation change.

`useComposerState.js` consumes a journal refusal once per operation ID, keeping current prose/settings and removing the submitted assets and their local URLs. Submitted asset IDs come from the saved request; unrelated/new assets are not guessed or removed. Refusal and the handled operation ID survive reload. Validation prevents a text edit, mode change or clearing the saved action from silently resending refused media. **Remove refused files** explicitly dismisses the draft refusal; the post still requires media. The user can then select a replacement and submit with a fresh operation ID. An interrupted component can consume a late durable refusal on reopening. The settled refusal keeps Publish disabled without calling it Publishing. No backend or accepted-media contract changed.

## Evidence

- **C:** fetched exact base and verified all three #1436 artifact hashes. The local CS-1 fixture and Git object at server `60111dd39aab49edb06d8af276060040253514cf` match SHA-256 `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`. No server-work incorporation. Inbox through #1437: #1434 reports backend/worker chunk2a and S-1/S-2 contract text correction only, explicitly no client wire change; no new client work inferred from it.
- **I, before:** four focused tests, two pass/two fail, reproduced missing durable file-refusal behavior. Output retained with trailing whitespace normalized.
- **I, after:** 112/112 tests pass across all Node test files importing the shared reliable action engine, plus media-refusal tests. New cases cover all three CS-1 codes, safe copy, restart/no resend, an uncertain earlier attempt, explicit server not-committed receipt, status/reason lookalikes, status reads and account retirement. Existing send, held-text, share/comment, cancellation, durable storage and request tests remain green.
- **I, inherited audit mismatch:** the broader run first had 111 pass/1 fail. `heldTextV5.test.mjs` expected `.6` while the already-incorporated contract is `.7`. The failing test, contract and its helper were unchanged from base. The isolated version assertion reproduced, then its expected version was corrected to `.7`; all namespace/ACK behavioral assertions remain. Reason: `.7` adds refuse-only profile coverage without changing the tested namespace. This is a one-line test-pin correction, not weakened verification or a product change.
- **I, actual components:** 61 Chromium assertions pass through the actual Main composer, multipart request creation, shared journal, recovery panel and mocked transport. All three refusals, reload, prose preservation, clearing without resend, fresh-ID replacement, held outcome, uncertain status-first recovery and late callback after unmount pass. Zero page runtime errors, external requests or real API requests. The first run's network guard blocked a local CSRF bootstrap fetch; the fixture then supplied a synthetic CSRF meta value and the full run passed. An inherited React key-spread console warning remains; no zero-console-error claim. Synthetic account999, benign generated pixels only. Screenshot inspected at390px; isolated component rendering does not certify theme integration or physical touch.
- **I:** six product/fixture JS/JSX files lint clean; scoped diff check clean. Browser and local fixture server closed. No ordinary build, native install, phone, production or store operation.

Focused Node reproduction: `node --test src/platform/cs1ReliableRefusal.test.mjs`. Final shared-engine coverage from `rora-frontend`: collect `rg -l 'reliableActions.js' src tests -g '*test.mjs'`, pass those paths plus `src/platform/mediaRefusal.test.mjs` to `node --test`. Browser: serve-only `tests/fixtures/platform-sweep-cs1.vite.mjs` on127.0.0.1:4254, page `tests/fixtures/platform-sweep-cs1-main-composer.html`, Playwright CLI run-code `tests/fixtures/platform-sweep-cs1-main-composer.browser.mjs`. Fixtures are DEV/localhost only and outside application entrypoints; no release artifact was built to recertify exclusion.

## Delivery state

Per directive243, the server folds the latest cumulative binding request when publishing the CS server-source. **No intermediate refresh requested.** The eight required hashes remain unchanged;347/349 bindings match, with the same two inherited mismatches (`settingsBlock.jsx`, `AestheticPhoneSettings.jsx`). No newly edited bound file. **BOUND FILES FINAL: no for the full CS client delta**; current eight hashes are stable but the remaining client surfaces are not complete. Incorporate the final CS server-source once when dispatched, then guarded ordinary build and ONE client-source carrying R3C fixes `594b9141..59b410e4` plus the CS delta.

Backend/shared/admin remain exact1bc24f8a; packages/lock/native/ledger/findings unchanged. Lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. Three deployment guards and legal activation remain false. Twelve inherited untracked status entries preserved. R3C review and physical/iMac native-consent prerequisites carry; no independent pass or owner acceptance is claimed.

**MAIN UI TOUCHED:** authorized CS-1 Main composer safe upload refusal/removal and its recovery controls; shared recovery omits reselection advice for definitively refused files. No visual redesign. **SWEEP-SOCIAL ledger delta:** zero. **Skills used:** Playwright local synthetic fixtures.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs1-main-composer.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs1-main-composer/verification.json

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
