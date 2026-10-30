# Round 2 — server incorporation and sign-in state confirmation

PLATFORM-SWEEP revision 2; android-incorporate-server / android-mvuad5l1-decbm.a1. Base **7edbe7bcce84e043a271e4f525ebfa3245a69f1a**, previous handoff #1281. Validated server-source #1273, message 6b155360-71fc-4740-85a4-7e656e65e6c0, exact **fc6c3cf7f582ce4fadb6e910a8735023c25b7e8e**. Source is the containing merge commit on android/platform-sweep.

Read the context first and confirmed the previous checkpoint and handoff complete. Fetched server/platform-sweep and merged only the approved exact source, without conflicts. Original 12 untracked entries preserved. Backend, admin, shared/legal, embed-worker and server-report bytes equal that source; Android authored no changes there. iOS unchanged. Imported migration files are the server's release work, not new Android migrations; no SQL was applied here.

## IDs and review boundaries

- **PS-AGE-LEGAL-901:** sign-in client fallback implemented on source, with actual-component fixture proof. PS-3.14 remains implemented, not installed or live-verified. Criterion: owner Part 4 16-11 and pinned 28 October 2026 state-gate requirements; ASVS 5.0.0 L2 for session/redirect authority. No client eligibility decision or age list.
- **PS-FUNC-IOS-717:** client adaptation to upload-status v2 implemented on source; iPhone residue cleanup remains the iMac's. No new finding or closure of the canonical iMac row. Criteria: WCAG 2.2 AA feedback and the preserved reliable-action contract.
- **PS-AGE-API-903:** consumed the server's corrected generation semantics. Existing client already sends the zone and handles timeZoneRecorded=false with bounded foreground renewal; its tests pass unchanged. No new client suppression or policy window.
- **PS-SAFE-API-011:** consumed held-text .1 part-1 implementation and recorded its defects. Existing common-comment and Main DM client work carries, but this is not backend/live verification. Native edit receipt questions remain open as directed.

Grouped updates #1278–1280: iMac #1278 accepts 901 S and 054 A on source, carrying 903/717 and earlier accepted subsets, but requests changes for 011 H1–H4. These concern exact held payload/namespace identity, staged attachments, canonical target/context and decision timestamps. Server #1279/91676c46 is context only and **not merged**: part-2 decisions/notices remain awaiting the next source and review. Its stated duplicate-write limit on receipt-less release routes is not accepted or hidden by this client checkpoint. No owner step is needed for those server corrections.

## Implemented behavior

Password and second-factor sign-in recognize only exact 428 region_required. OAuth region_required now has explicit neutral copy/action and opens the same existing state picker. The only persisted navigation hint is that error code; no state declaration, password, verification code, account ID or sign-in token is stored in the URL. The state is not inferred from the device or used for eligibility by the client.

The picker posts only `{region}` to the fixed `/rora/main/auth/region` path through existing Axios cookie/CSRF handling. A response-provided confirmPath is never followed. The callback accepts only 200 with successful=true and a user; account-generation changes or cancellation prevent a late response being applied. Pending submission disables repeats. The existing legal/age/session gates still own account access. Actual-provider testing caught a legal-read unmount between authentication and navigation; the screen now resumes the safe internal next route from the confirmed auth state after remount.

403 region_requires_adult shows the existing availability screen. Expired pending sign-in returns to credential entry and removes the UI hint. 400 invalid_region and 503 keep the selected state and allow an explicit retry. Missing/malformed/network results grant no access and never automatically resend. Return to sign-in aborts local handling; it does not claim to revoke a session the server may already have created. Ordinary login and safe-next behavior remain. The old raw Axios login-error log was removed because a new expected challenge must not emit the submitted credentials in its request object.

Showcase v2 status recovery reads the cleanup resource handle from `discarded/retry_required`, validates it against any existing handle and persists it before an explicit DELETE. Missing or conflicting handles retain the original draft. Expired pending/complete uploads retain their original identity as retired; they cannot resend bytes under that ID, and a deliberate new file selection creates a new ID. Temporary-byte cleanup remains the server's job. Explicit local discard after authoritative expiry sends no DELETE. Completed discarded uploads also retire their ID. Bound/in-flight/unknown/read-failure protections and newer draft text remain.

**MAIN UI TOUCHED:** owner-approved 901 sign-in state picker entry, OAuth confirmation action, expiry/refusal/retry copy and completion navigation. No other Main look or controls changed. Showcase retains its own existing presentation; no shared Verse styling changes.

## Evidence

| Proof | Result |
| --- | --- |
| I: focused Node (state confirmation, exact merged OAuth vocabulary, Showcase recovery, push renewals, account state/gates) | 79 passed, 0 failed |
| I: actual Login + AuthProvider + Axios browser checks | 81 assertions passed |
| I: actual Showcase runtime/composer browser checks | 57 assertions passed |
| Both browser suites: external / real API requests | 0 / 0 |
| Focused ESLint | 14 files, 0 errors, 0 warnings |
| C: source/test hashes, verified against staged bytes | 15 |
| P2/D/O: physical / deployment / owner acceptance | None claimed |

Sign-in coverage: password/2FA/OAuth on 412- and 1280-pixel frames; heading focus; no overflow; required input; exact endpoint/body/cookie/CSRF; internal next; hostile confirmPath/next; reload; no persisted declaration; refusal; expiry; invalid state; 503 explicit retry; missing user; lost response; return/account change during pending submission; ordinary login. No real minors, accounts or provider login. Screenshot is a fixture, not phone touch evidence.

Showcase coverage: absent, staged, bound, in-flight, failed/malformed/mismatched status, v2 restored cleanup handle, explicit cleanup once, both expiry states and restart, no expired-ID replay, local discard, late receipts/newer text and 320-pixel width. Existing old-contract fixtures were updated to supply the new cleanup handle; missing-handle tests still fail closed.

Fixture corrections: added the ordinary App.css import after a desktop fixture omitted the base auth styles; corrected a test to select the busy “Checking…” button by its actual label. Neither required a product layout change. Final complete suites pass. The unrelated broader six failures recorded in #1281 carry; that broader suite was not rerun.

The full backend authOAuthContract runner could not complete because backend service dependencies are absent on this client checkout. An isolated cached dotenv install did not resolve the subsequent missing Supabase client. The original runner is **not** claimed 88/88. Its exact pure emitted-code vocabulary check passes here against the imported backend; the full runner remains required on the assembled source. See oauth-contract.txt.

Commands from rora-frontend:

```
node --test src/pages/auth/signInRegion.test.mjs tests/showcase-draft-recovery.test.mjs src/platform/pushReconciler.test.mjs src/main/contracts/accountState.test.mjs src/main/contracts/accountGate.test.mjs
npx --offline vite --config tests/fixtures/platform-sweep-server-incorporation.vite.mjs
npx --offline @playwright/cli -s=sweep-signin run-code --filename tests/fixtures/platform-sweep-signin-region.browser.mjs
npx --offline @playwright/cli -s=sweep-upload-v2 run-code --filename tests/fixtures/platform-sweep-upload-status.browser.mjs
```

Both build checks allowed local fixture serving/isolated dependency preparation. No ordinary artifact or install. Server-imported bindings resolve the prior nine mismatches; exactly **three current mismatches** remain: Auth.jsx, Login.jsx and oauthErrorCopy.js. The legal guard rejects those, as expected. `android/legal-binding-request.json` is the cumulative candidate request; **do not request an intermediate refresh**. activationAllowed=false; all Vercel deploy guards=false.

## Remaining work

Continue 011 Verse DM/chat/bio and remaining legacy comment controllers where contracts are sufficient. Do not paper over H1–H4 or lost unkeyed-edit/held-operation receipt uncertainty. Main DM and native comment recovery need exact held GET/cancel/decision semantics; mixed profile saves need exact target and held-field rules. Consume only a newly dispatched corrected server-source. The newer held decision notification shape is not incorporated in this checkpoint.

Cumulative client-source, candidate binding refresh, ordinary build, guarded A16 in-place installation with fresh preservation, iPhone parity, physical keyboard/Back/scrolling, server contract review and final combined release remain. Sign-in provider setup and store consoles remain owner steps at their stated gates. No retry of Release 1 uploads or previous cleanup.

SWEEP-SOCIAL ledger delta **zero**; findings/social-ledger unchanged. Phone untouched; no fresh preservation claim. Own named browser sessions and Vite4230 stopped. No production/environment change, deploy, store operation, other-checkout edit or subagent.

Skills used: **playwright**, C:/Users/Joshua/.codex/skills/playwright/SKILL.md, continuing the isolated actual-component verification workflow. No design or phone skill this turn.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-server-signin.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-server-signin/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
