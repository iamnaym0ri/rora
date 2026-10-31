# CS-1 Verse message consumers — client-work

Execution `android-mvvterb1-bqhee`, task `android-fix-continue`, PLATFORM-SWEEP r3. Exact base and previous handoff: `c17343f76215798a825b0d0a31e8f3b9cfe26da0` / #1461. Source is this containing commit. This chunk covers the Aesthetic phone and generic desktop Verse DM/room composers, not the combined client-source candidate.

## Disposition and scope

**PS-SAFE-API-906:** these four composer variants are proposed **fixed-unverified** on source and isolated fixtures. The canonical finding remains open; PS-3.20 remains in_progress. No duplicate Android register row. Criteria: OWASP ASVS **5.0.0 L2**, Play policies pinned **28 Oct 2026**, owner CS-1 decision **30 Oct 2026**, published contract `cs1-scan-2026-10-30.1`.

The start check read the context first, fetched the exact input and server branches, verified all three supplied artifact hashes, and preserved the twelve inherited untracked entries. The combined inbox was read once through #1462. Server #1457/4183e3d4 adds verdict caching without a client wire change. #1459/05b7fa6e supplies the later call/birthday work; those contracts were recorded for the next chunks, not incorporated or treated as live. The owner's followed-accounts decision supersedes the old friends predicate; the client copy update awaits the matching contract bump. No peer product source was merged.

## Changes

At the exact base, `AestheticPhoneMessages.jsx` and `chatBlock.jsx` retained rejected attachments and offered another send after a CS-1 file refusal (source inspection, not a before-fix browser verdict).

- Both consumers now use the existing strict classifier: HTTP400 with a recognized file code, excluding the whole-request body limit. `file_too_large_to_check` shows **This file is too large to check.** Other typed refusals keep the owner's generic file copy. Provider details are not shown for these outcomes.
- A definite refusal removes submitted local files and their preview URLs, removes the optimistic row, and retains the text and reply draft. Send and attachment selection stay disabled until **Remove refused files** clears the refusal locally. Editing text or pressing Enter cannot bypass it. Replacing a file requires an explicit new selection; no request is automatically repeated.
- Existing recovery hooks persist only text, a compact reply reference/snippet, and the refusal code under account and complete Verse conversation identity. Desktop reply persistence excludes message/media snapshots and signed URLs. Reload before or after explicit removal retains the draft. Unrelated recovery records remain intact. Storage failure leaves the in-memory refusal in place and warns the user; persistence is not claimed if storage fails.
- Session/destination checks remain around response settlement. Scoped recovery replaces unconditional draft resets when destinations change. Phone unmount cleanup now reads the current file list rather than its initial empty closure. API request fields and success responses are unchanged.
- Existing text-only held receipts still clear the submitted composer and enter the review list. A held-text response for a multipart upload is not treated as delivery or a valid text hold. Wrong-status and request-body-limit errors remain on their existing uncertain-outcome paths.

The exact server contract at `60111dd39aab49edb06d8af276060040253514cf` and the local fixture both hash to `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`. Backend admission, allowed types, authorization and scan ordering were not changed.

## Verification

**I — 239 actual-component CS-1 browser assertions passed**, covering phone/desktop × DM/room × three typed refusals. **84 existing held-message regression assertions passed**, covering create/edit, malformed and unavailable receipts, delayed settlement, account/destination changes, held list refresh and ordinary success. Both runs reported zero page runtime errors, external requests and real API requests.

The local Axios fixture uses synthetic accounts999/994 and Verse9999 only, generated eight-pixel PNGs, no real accounts or production actions. It is DEV/loopback-only behind the existing serve-only Vite configuration. The desktop fixture now uses the production Verse surface class and a nonzero polling interval; initial harness selector/polling corrections were test-only. Screenshots are fixture evidence, not installed-device, contrast or full-page layout certification.

CS-1 checks include exact safe copy, revoked preview URLs, one multipart send, no retry, durable refusal and reply, text/Enter fences, reload without replay, local acknowledgement, replacement-only payloads, successful clearing, unrelated-row preservation, 503/body-limit nonclassification, rejection of a held-text receipt with media, late account/destination isolation, and storage failure. The separate held regression checks preserve its prior accepted behavior; fixture state is now cleared between independent cases because drafts are durable.

**C — 27/27 Node tests passed:** `node --test src/platform/mediaRefusal.test.mjs src/platform/verseHeldMessages.test.mjs src/platform/recovery.test.mjs src/platform/textScreeningOutcome.test.mjs`. Five-file ESLint and diff whitespace checks passed. Commands, hashes and guards are in `evidence/cs1-verse/verification.json`.

## Bindings, limits and next work

The nine cumulative required binding hashes are unchanged; **346/349 bindings match**. This chunk adds no bound-file edit. The three inherited mismatches are settingsBlock, AestheticPhoneSettings and SettingsDangerZone. **BOUND FILES FINAL: no** for the cumulative CS delta. Directive243 still applies: server folds the latest cumulative request only at the final CS server-source; no intermediate refresh. Backend/shared/admin remain exactly at `1bc24f8a`; the frontend lockfile is unchanged, activationAllowed remains false, and all three Vercel deployment guards remain false.

**MAIN UI TOUCHED: none.** Skills used: playwright. SWEEP-SOCIAL ledger delta: zero. No phone access, build, install, deploy, environment change or production write. Own browser and Vite session were closed after verification.

Remaining: Main Look Into CS-1 consumer; authorized call refusal/report, birthday completion and scan-on-attach work against hash-verified published contracts; followed-accounts contract/copy update; final CS-source incorporation once; guarded ordinary build; one combined R3C+CS+719 client-source; independent reviews and both-phone parity. Unknown direct-multipart outcome recovery remains inherited; this chunk adds no operation/status contract or blind retry. Ordinary file bytes are not persisted by these draft hooks. A refusal arriving after unmount is ignored by the existing mounted guard; no late-unmount fence restoration or concurrent-instance guarantee is claimed. No independently reviewed, installed/live or owner-accepted state is asserted.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs1-verse.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs1-verse/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
