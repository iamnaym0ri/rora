# CS-1 Showcase upload refusal recovery

PLATFORM-SWEEP r3, `android-fix-continue`, execution `android-mvvqyvv2-danhs`, input #1432 / `cd46794d-04f7-4a59-a92e-e310577021cc`. Base `59b410e43b166bfc88d9b0f9a9f8ef93f0282f5c`. The containing commit is client-work, not a reviewable final client-source or a release artifact.

**PS-SAFE-API-906: Showcase image upload/composer refusal handling is fixed-unverified on source and isolated fixtures.** The canonical finding and PS-3.20 remain in progress. Main/Aesthetic composers and VerseDM/LookInto consumers remain. No duplicate finding or whole-pipeline verification is claimed. Criteria: owner CS-1 decision of 30 October 2026, `cs1-scan-2026-10-30.1`, OWASP ASVS 5.0.0 L2 and MASVS v2.1 preservation boundaries. Existing 717 recovery is regression-covered; physical residue cleanup is not performed here.

## Change

`showcaseDraftRecovery.js` settles only a fresh upload's exact typed 400 file refusal through the shared classifier. It keeps the original upload coordinate and latest prose, records a durable `fileRefusal`, and removes the unresolved attempt/reselection instruction. Account, current upload ID, resource, save-attempt and discard-attempt checks guard settlement. The refused upload ID cannot be reused. Unknown errors, status/code lookalikes and `request_body_too_large` remain uncertain and require the existing status recovery; no automatic resend is added.

`ShowcaseComposer.jsx` renders the exact safe message, including **This file is too large to check.**, removes the rejected local file/preview, and preserves the refusal across reload. Editing prose cannot resend rejected bytes. An explicit replacement creates a new upload ID. **Remove refused image** clears the marker locally: a create still needs an image; an edit can then explicitly retain its existing cover. A refused replacement never silently publishes an edit using the old cover. Explicit draft discard preserves unrelated rows and sends no media deletion for a definite refusal.

`showcaseOperations.js` uses shared refusal copy before transport/provider text. Existing publication outcomes remain unchanged: pending review stays held; an uncertain upload recovered by status reuses its resource without uploading again. Accepted type lists and backend scanning are unchanged. The fixture uses benign generated pixels only and does not model illegal material.

## Verification

- **C, exact inputs:** fetched base 59b410e4 and verified the three #1432 artifact hashes. The CS-1 contract from exact server-work `60111dd39aab49edb06d8af276060040253514cf` matches SHA-256 `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`. It is a fixture, not an incorporated/deployed contract. Inbox read through #1433 supplied no later server source or binding refresh.
- **I, before:** the focused Node run reproduced four failing refusal/recovery/copy cases (41 pass, 4 fail). The observed output is `evidence/cs1-showcase/before.txt` (trailing whitespace normalized).
- **I, after:** 45/45 Node tests pass across `showcase-draft-recovery.test.mjs` and `verse-b6-showcase-operations.test.mjs`. Coverage includes exact typed refusals, changed account/coordinates/resources, latest prose, failed durable flush, old uncertain drafts, status-first recovery, resource reuse and explicit cleanup.
- **I, components:** 65 Chromium assertions exercise the actual composer and upload/status runtime with a mocked axios adapter. All three CS-1 refusal codes, reload, replacement, local discard, editing an existing work, late refusal after unmount, unknown 503 recovery and held publication pass. Zero runtime errors, external requests or real API requests. Synthetic account/Verse 999 only. The first fixture run had a missing closing function brace; the fixture was corrected before the complete passing run. The 390px screenshot was inspected. This is not physical touch parity or a live scanner test.
- **I, lint:** four product/fixture JS/JSX files, zero errors or warnings. Scoped diff check passes. Own browser and local fixture server are closed.
- **C, boundaries:** three product files changed, all in Showcase and none legally bound. No package/lock, native, backend, portal, shared, ledger or finding-register edit. Backend/shared/admin trees still equal `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`. Frontend lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; three deployment guards false; legal activation false. Twelve inherited untracked entries preserved.

Reproduce focused checks from `rora-frontend`:

```text
node --test tests/showcase-draft-recovery.test.mjs tests/verse-b6-showcase-operations.test.mjs
node node_modules/eslint/bin/eslint.js src/blocks/features/showcase/ShowcaseComposer.jsx src/blocks/features/showcase/showcaseDraftRecovery.js src/blocks/features/showcase/showcaseOperations.js tests/fixtures/platform-sweep-cs1-showcase.jsx
```

Browser fixture: serve-only `tests/fixtures/platform-sweep-cs1.vite.mjs` on 127.0.0.1:4253, page `tests/fixtures/platform-sweep-cs1-showcase.html`, Playwright run-code `tests/fixtures/platform-sweep-cs1-showcase.browser.mjs`. This fixture is outside application entrypoints, restricted to DEV/localhost, and uses no live API. No release artifact was built this turn, so artifact exclusion is not newly certified.

## Remaining limits and next step

The prior #1432 ordinary integrity preflight failure carries: **347/349 legal bindings match**, with the same two inherited mismatches in `settingsBlock.jsx` and `AestheticPhoneSettings.jsx`. No new mismatch or bound-file edit. The cumulative eight-file request retains exactly the prior required hashes; no extra intermediate refresh is requested. **BOUND FILES FINAL: yes for the carried narrow R3C correction candidate; the wider CS client delta remains incomplete.** The server-owned candidate prerequisite is pending; no build or guard bypass occurred.

Continue remaining Main/Aesthetic composers and VerseDM/LookInto checks, then incorporate the reviewed CS server source once when dispatched and publish the buildable delta client-source after the binding prerequisite and guarded ordinary build. R3C-1/R3C-2 corrections at 59b410e4 carry unchanged; their independent re-review awaits client-source. Server S-1/S-2 and #1405 corrections remain server-owned. No later server-work was merged. iMac parity has no new verdict; its owner native age-range consent prerequisite remains as last reported. Physical/live scanner and combined-release proof remain pending.

**MAIN UI TOUCHED:** none. **SWEEP-SOCIAL ledger delta:** zero. No phone access/install, social action, migration, production action, environment change or store action. **Skills used:** Playwright for isolated browser verification. No owner acceptance claimed.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs1-showcase.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs1-showcase/verification.json

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
