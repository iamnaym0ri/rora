# CS-1 desktop Aesthetic composer — client-work

Execution `android-mvvsqbcn-jcpq2`, task `android-fix-continue`, PLATFORM-SWEEP r3. Exact base/last handoff: `4330fa5310c36da3d428e9f7ea30d1b8171d0ba7` / #1455. Source is this containing commit. This completes the desktop Aesthetic create/edit refusal consumer as a coherent chunk; it is not the combined client-source candidate.

## Disposition and scope

**PS-SAFE-API-906:** desktop composer subset proposed **fixed-unverified** on source and isolated fixtures. Canonical906 remains open; pinboard PS-3.20 remains in_progress. No duplicate Android register row. Criteria: OWASP ASVS **5.0.0 L2**, Play policies pinned **28 Oct 2026**, owner CS-1 decision **30 Oct 2026**, published contract `cs1-scan-2026-10-30.1`.

Start check fetched the exact input branch and server branch, matched local HEAD to #1455, preserved all twelve inherited untracked entries, and verified all three supplied input artifact hashes. Combined inbox through #1456 was read once. Server #1452 / `57b54df1` requires no client change for its Discord avatar projection. iMac #1450 / `fd0984c5` records native capability/717 observations; #1454 confirms native source `2f5ea072` already passed server #1442. No peer source was merged, no prior accepted facet re-reviewed.

## Product change

`rora-frontend/src/blocks/features/overlays/postCuration.jsx` previously displayed the raw response error for CS-1 refusals and retained the same staged files for another multipart POST (source trace at the exact base, not a before-fix browser verdict).

- The shared `unusableFileError` classifier now handles only the definite HTTP400 codes. `file_too_large_to_check` shows **This file is too large to check.** Other typed file refusals keep the owner's generic copy. Provider details are not displayed for these outcomes.
- A refusal removes the submitted local files and revokes their preview URLs. Text, settings, existing edit media and any changes made while the request waited remain. Publish and Add media stay disabled until **Remove refused files** explicitly clears the fence; that action is local. A changed caption cannot bypass it. Accepted/held handling and multipart request fields remain unchanged.
- The existing account-scoped durable-draft hook stores a refusal snapshot keyed by Verse and edit post/create identity. It contains no File objects or temporary preview URLs. Reload restores the fence and draft. Acknowledging the refusal preserves the draft; later newly selected files restore as metadata with a reselection notice. Acceptance clears the snapshot. Explicit discard removes it. Storage failure leaves the current fence in place and displays the save warning; no durable guarantee is claimed after such a failure.
- Submission captures the session generation and destination. Late responses cannot write another destination or retired account. The destination's loading/editor state resets on bootstrap; persistence waits for its committed bootstrap state so an old draft cannot transiently overwrite recovered data in the new destination. A synchronous submission guard prevents duplicate dispatch before React commits the busy state.

Contract SHA-256 from exact server `60111dd39aab49edb06d8af276060040253514cf` and the local fixture both equal `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`. No backend API, scan list, admission policy or success shape was changed.

## Verification

**I — actual-component local browser fixtures: 164 assertions passed**, zero page runtime errors, zero external or real API requests. Synthetic account999/Verses998 and996; Axios adapter returns the exact contract cases. All selected images are generated eight-pixel shapes. The fixture is DEV/loopback-only, served through the existing serve-only Vite configuration; it is not imported into an app entry.

Covered create and edit for the three CS-1 codes, private visibility, latest prose, existing server media, URL cleanup, no same-file retry, no attachment before explicit removal, reload before and after removal, replacement-only multipart payloads, accepted-held messaging without POST_CREATED, unrelated recovery-row preservation, existing422 text refusal, wrong-status503 and request-body-limit nonclassification, delayed refusal after unmount and before reopen, changed destination with and without an existing recovered draft, no intermediate wrong-destination write, quota failure, and retired-account rejection. No physical phone or live-server verdict is implied.

The CLI's unsaved-changes dialog interrupted the first automation attempt; the test harness suppresses only beforeunload registration for its synthetic page. Product beforeunload behavior stays unchanged and is not certified by this test. The late-settings case uses the visible Review selector because stage navigation is intentionally locked while busy. A stale synthetic996 draft from an earlier run was cleared between independent cases. These are fixture corrections, not product bypasses. The destination busy-state and recovery-write guards are product fixes supported by the final tests.

**C — focused Node tests: 33/33**, command from `rora-frontend`:

`node --test src/platform/mediaRefusal.test.mjs src/main/contracts/editOutcome.test.mjs src/platform/recovery.test.mjs`

**C — three-file ESLint passed** for the changed component, fixture JSX and browser script. `git diff --check` passed. Final screenshot inspected: `evidence/cs1-desktop/refusal.png`. Own browser session and Vite process were stopped.

Reproduction from `rora-frontend`: serve with `node node_modules/vite/bin/vite.js --config tests/fixtures/platform-sweep-cs1.vite.mjs --port 4254`, open `/tests/fixtures/platform-sweep-cs1-desktop.html` in a dedicated Playwright CLI session, then `run-code --filename tests/fixtures/platform-sweep-cs1-desktop.browser.mjs`. Use only the isolated fixture. Receipt: `evidence/cs1-desktop/verification.json`.

## Bindings, preservation and limits

**BOUND FILES FINAL: no** for the full CS delta. **No new bound-file edit; all nine required hashes are unchanged.** 346/349 current bindings match. The only mismatches remain settingsBlock, AestheticPhoneSettings and SettingsDangerZone. Cumulative `legal-binding-request.json` is current. Directive243: server folds it once at final CS server-source; no intermediate refresh. The legal checker remains not-ready for these known mismatches plus its existing prerequisites/document selection/evidence gates. No ordinary build or candidate is claimed.

Backend/shared/admin still equal `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`; lock SHA `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; activationAllowed=false and all three Vercel deployment guards=false. No migration, environment, deployment, install or store action. MAIN UI TOUCHED: **none**. SWEEP-SOCIAL ledger delta: **0**; phones untouched. Skills used: **playwright**.

Remaining: Verse DM and Look Into CS-1 consumers, later CS client parts against published contracts, final CS-source incorporation once, guarded ordinary build, one combined R3C+CS+719 client-source, independent review and both-phone parity. Legacy desktop direct-multipart unknown-outcome recovery is unchanged; this chunk does not add a status/retry contract. Late-unmount settlement was proved before reopening, not with two simultaneous instances. The inherited desktop **Mark as NSFW** label was observed in the fixture and remains outside this refusal delta; no toggle behavior or policy was enabled. Coordinator can record that copy issue separately.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs1-desktop.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs1-desktop/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
