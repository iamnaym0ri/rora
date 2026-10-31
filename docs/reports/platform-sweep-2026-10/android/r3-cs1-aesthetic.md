# CS-1 Aesthetic phone composer refusals

PLATFORM-SWEEP r3; execution `android-mvvrtcwl-j7on3`; task `android-fix-continue`. Base: `a8409961fdc470fa118760862c4e565eb826b4bd` (#1444). The containing commit is the new client-work source.

## Disposition

PS-SAFE-API-906 (P0), Aesthetic phone create/edit subset: **fixed-unverified on source and isolated fixtures**. Canonical 906 and PS-3.20 remain in progress. Criterion: owner CS-1 addendum of 30 October 2026; fixture `cs1-scan-2026-10-30.1`; Google Play policy snapshot 28 October 2026 / Apple 1.2 snapshot 28 October 2026. This does not certify scanning, a deployed contract, store compliance, or physical phone behavior.

The start check found the exact base locally and remotely, no tracked changes, and twelve inherited untracked status entries. The exact base was fetched and all three validated input artifacts were verified against their Git-blob SHA-256 values. Group updates through #1445 were read once. No previous work was repeated.

## Failure and correction

The real `AestheticPhoneComposer` originally displayed the provider error for a typed scan-limit refusal, kept the submitted files, and offered Retry. The local browser reproduction failed its first safe-copy assertion before the product edit (`evidence/cs1-aesthetic/before.txt`).

The composer now uses the shared exact typed-400 classifier. `file_too_large_to_check` displays **This file is too large to check.** The unsupported-type and invalid-bytes refusals retain the owner's generic file copy. Neither the provider error nor an embedded-file inspection detail is displayed for these refusals.

A durable `fileRefusal` field holds the submission fence. The rejected submission's local files and object URLs are removed; caption, tags, visibility, other settings, and existing server media in edit mode stay. Missing-file metadata is cleared, so reload does not advise reselecting refused bytes. Post/Save and media selection stay disabled until the person explicitly selects **Remove refused files**. Text edits and reload cannot release this fence. Removal is local; a later submission contains only a newly selected replacement file.

Progress, success, and error callbacks check the captured account generation and draft scope. A refusal arriving after unmount is persisted for reopening; the fixture covers settlement before reopening. Responses after the account is retired cannot write the refusal. No endpoint, request shape, publication status, or server authority changed.

Existing 422 text refusals still keep files, hide Retry, and allow submission after the text changes. Wrong-status responses and whole-request size failures are not classified as definite file refusals. The existing direct multipart transport and its handling of uncertain outcomes were not redesigned here; this subset establishes no broader status-first recovery claim for that legacy path.

## Verification

- **I, browser:** 107 assertions through the actual component, for all three codes in both create and edit flows, reload, draft preservation, explicit removal and replacement, existing edit media, held responses, 422 text refusals, wrong-status and whole-body negative controls, late unmounted settlement, account retirement, and preservation of an unrelated synthetic row. Zero page runtime errors, external requests, or real API requests. All mutation responses came from a local Axios adapter; images were generated eight-pixel benign squares.
- **I, Node:** 37/37 across `mediaRefusal.test.mjs`, `cs1Refusals.test.mjs`, and `editOutcome.test.mjs`. The existing text-refusal source test originally stopped at the first `return`, now the account guard; it now reads the catch through the callback dependency boundary. The no-discard/no-navigation and refusal assertions remain. Runtime text-refusal behavior is additionally covered in the browser.
- **I, lint:** four changed JavaScript/JSX fixture and product/test files, zero warnings/errors. Scoped `git diff --check` passes.
- **C:** exact CS-1 fixture at `60111dd39aab49edb06d8af276060040253514cf`, SHA-256 `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`, matches the local fixture. No server incorporation.
- **C:** 347/349 legal bindings match; the same two inherited settings bindings differ. Eight cumulative requested hashes are unchanged. No new bound-file edit. `activationAllowed=false`; all three Vercel deployment guards remain false. Backend/shared/admin trees remain `1bc24f8a`; package, lockfile, native projects, findings register, and social ledger are unchanged.
- Screenshot inspected at 390px. This is a local component observation, not a physical iPhone/A16 or accessibility verdict. The named browser and local Vite process were closed.

Reproduce with the serve-only `tests/fixtures/platform-sweep-cs1.vite.mjs` config on loopback port 4255, then the Playwright CLI `run-code --filename tests/fixtures/platform-sweep-cs1-aesthetic.browser.mjs`. Fixture code is separate from application entry points and refuses non-development/non-loopback use. An ordinary release build was not run; final artifact exclusion is checked with the final candidate.

## Dependencies and next work

Directive 243 stands: the server folds the latest cumulative legal-binding request with the final CS server-source; no intermediate refresh. Android then incorporates that source once, runs the guarded ordinary build, and publishes one client-source including the R3C corrections (`594b9141..59b410e4`), CS client delta, and Settings 719. BOUND FILES FINAL: **no**, for the full CS delta.

The legacy desktop Aesthetic `postCuration.jsx` still uses direct multipart submission and generic error handling; it remains on the CS-1 consumer checklist alongside Verse DM and Look Into. This report closes only the phone composer subset. Later CS client parts need published contracts.

PS-UX-IOS-719 is acknowledged, not fixed here: visible-viewport modal sizing, focused editor reveal, and large-text overlay stacking in the approved 704/407 Settings flow. iMac #1438 fixed its native outer pan at `2f5ea072`; server #1442 passed that native delta. The Apple prompt was gone at the iMac's latest read, but the owner's choice is unknown; no client-parity verdict was issued. No native source was merged here. Server #1440 (`5101cced`) is context-only CS-1 part scanning progress with no client wire change; not incorporated or treated as deployed.

R3C corrections and prior accepted facets carry. Final CS server source, candidate build/reviews, release grant, both-phone parity, and live proof remain outstanding. No owner acceptance is claimed.

MAIN UI TOUCHED: **none** this turn; Aesthetic phone composer only. SWEEP-SOCIAL ledger delta: **0**. No phone interaction, install, build, production write, deploy, environment change, or store action. Skills used: **playwright**, local synthetic fixtures.

Context: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit. Machine-readable proof: `evidence/cs1-aesthetic/verification.json`; cumulative server request: `legal-binding-request.json`.
