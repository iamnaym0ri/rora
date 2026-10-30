# Round 2 client candidate before the parent-tools delta

PLATFORM-SWEEP revision 2, android-fix-continue, execution android-mvv8xwq1-qn3hj.a2. Validated input: #1342 / 2bba9fd9-9aba-4d70-a1de-9f0ce92a4e36 at 9f0c90a8a142619e376b56049ce9ee2af702a44f. Retry base: 7249896a150e8c71e2ac1cfa8e5671db00a185c6. Candidate source: this containing commit, published once as client-source.

The coordinator's new standing directive explicitly requests the cumulative candidate now so server contract/security review, the binding refresh and iPhone parity work can proceed while the server completes Round 2. This supersedes the ordering recorded in idle handoff #1344. Parent tools 904 and minor-mode settings handling 014 follow in a delta candidate after incorporation of the exact Round 2 server-source. This candidate is not the complete final release and is not install-ready.

## Exact review boundary

Review the shared client and Android delta from **b5c927f4e56ee2451500688119f70fa7439c4abb** to this commit. That pre-fix checkpoint has an identical rora-frontend tree to installed/previously reviewed product **ccee4b3f**. The explicit changed-file list and current file hashes are in `evidence/round2-client-candidate/verification.json`; use `git diff <base> <candidate> -- rora-frontend` for the complete review.

The incorporated server is exactly **eeb1531515f5dc205f9dce9e617fa4d8968caf42**, held-text contract .6, with iMac pass #1311. Backend, portal, shared contracts/legal and server-report trees still equal that source. iOS is unchanged from the client review base. Later server-work is context only, including #1345/b1b9a5c4 (operations, no client wire change); nothing from it was merged or independently reviewed here.

The previous attempt's docs commit and informational #1344 were verified on the remote and board before any mutation. No uncertain install, push or production operation was repeated. All four #1342 artifact hashes match their exact commit.

## What is available to reviewers

These are source/fixture dispositions, not new whole-finding closures. Canonical server/iMac IDs remain in their owners' registers; Android findings.json is unchanged.

| IDs | Candidate behavior and evidence entry point | Remaining qualification |
| --- | --- | --- |
| PS-SAFE-API-011 | Shared refusal copy/guidelines, held receipts, sender-only review, exact operation lookup and durable draft recovery across Main comments/DM/Look Into; native Reader/Showcase discussions; Reader and Verse profiles/settings; Channel Hub composer/review; Aesthetic/legacy comments. See the held-text, profile and settings reports indexed below. | Contract .7's curator/profile server correction is not incorporated. Unkeyed normal writes retain uncertainty; absence/equal text is never a receipt. Final server/live canary and both-phone proof remain. |
| PS-SAFE-API-012 | Anonymous TAKE IT DOWN form, exact validation and idempotent status-first recovery, public safety/footer entry. `round2-safety-forms.md`. | Server portal/clock/copy-removal and final live benign proof are separate. |
| PS-SAFE-WEB-030 | Public community guidelines and generated no-JavaScript legal/child-safety readers. `round2-public-documents.md`. | Guarded build and deployed routes remain pending. |
| PS-SEC-WEB-400 | Enforcing client CSP, anti-framing and supporting headers; same-origin external share redirect with fixed allowlist. `round2-web-policy.md`. | Incorporate server share-HTML change #1334; configured production connect-src origins still UNKNOWN (owner supplies); deployment checks pending. |
| PS-SEC-ANDROID-401; PS-SEC-WEB-402/408 | Explicit Android extraction exclusions, resource URL validation/navigation, Axios/follow-redirects maintenance. `round2-security.md`. | Client source review and final native/web artifact proof remain. Earlier audit receipt is historical, not a new advisory scan. |
| PS-FUNC-ANDROID-406 | Reader creation uses matching operation identity and status-first publication recovery. `round2-safety-forms.md`. | Native/live proof pending. |
| PS-FUNC-IOS-717 | Showcase durable upload intent, exact upload status, receipt recovery and guarded explicit draft discard/cleanup. `round2-showcase-drafts.md`, `round2-upload-status.md`, `round2-server-signin.md`. | Original upload absence is server evidence; local iPhone residue cleanup remains iMac-owned and unperformed here. |
| PS-STORE-IOS-703 | Shared Apple sign-in eligibility controlled by server readiness; existing OAuth/system-browser route. `round2-server-apple.md`. | O-15 provider setup, iOS capability, real completion and deletion revocation proof remain. |
| PS-STORE-ANDROID-405; PS-AGE-API-031/903 | Play Age Signals bridge and bounded signup/launch reporting; IANA timezone/acknowledgment input for server quiet hours. `round2-age-signals.md`, `round2-server-age-recovery.md`, `round2-server-signin.md`. | Native provider/sandbox and both-phone proof remain; iOS bridge is the iMac's. No local legal-window calculation. |
| PS-AGE-API-902; PS-AGE-LEGAL-901; PS-GEO-API-905 | Locked birthday/support path; server-requested state confirmation at signup/sign-in; authoritative signup-country refusal. `round2-birthday-lock.md`, `round2-signup-gates.md`, `round2-server-signin.md`. | All eligibility tests use mocks. No real minors, country changes or client-side eligibility authority. |
| PS-COMPAT-ANDROID-409; PS-COMPAT-API-057 | Full-app update-required gate, fixed store destinations, recheck/Back/resume behavior without replaying work. `round2-app-update.md`. | Final minimum version and installed proof belong to the combined release. |
| PS-UX-ANDROID-403/413/412/422; PS-UX-IOS-716/704; overlapping 407 | Settings scroll, viewport-owned Block/Restrict sheet, shared-Verse return to the DM, timestamp contrast, lifecycle Close and overlapping targets. `round2-main-f.md`. | Physical swipes, keyboard, Back, safe areas and iPhone parity remain. 407 remainder stays deferred; separate404 lifecycle-bottom inset remainsopen and is not claimed fixed. |

The cumulative report/receipt index in verification.json pins every historical Round 2 report and available verification receipt by SHA-256 and report commit. Historical browser fixtures are evidence at their recorded checkpoint, not a claim that every browser driver was rerun on this commit. Current combined regression evidence is below. No reopened Phase 1 audit or new finding ID.

## Current verification and test corrections

**I — 130 tracked frontend test files:** 1,007 tests, **1,003 pass, 0 fail, 4 skipped**. The four existing skips require macOS/Xcode: network-path observation and three notification-extension/store proofs. They remain iMac verification obligations, never counted as passes. The command includes every tracked `src`/`scripts` Node test plus four changed `tests` Node files since the review base. Exact filenames and full output are committed; captured logs normalize line endings and trailing whitespace only. This is not the Playwright visual suite.

The first broad run found 24 failures (955 tests, 927 pass, 4 skips). An isolated extraction of the exact pre-fix base, with the same installed JS dependencies, reproduced 13 failures across the 11 affected test files (123 tests, 110 pass). The remaining 11 followed intentional current changes. All were corrected in test code after tracing the actual implementation; no product behavior changed or assertion was skipped/retired in this turn. The repaired set passes 124/124, including one new update-required Back case.

| Test file | Cause and correction |
| --- | --- |
| accessibility.test.mjs | Two source checks still read FeedSection after comments moved to JoinedVerseMediaTile. Check the actual owner, preserving focus and dialog assertions. |
| editOutcome.test.mjs | Three checks predated Reader's explicit unknown-review recovery and Showcase's extracted operation helpers. Check current wiring plus held/unknown/visible outcomes and draft-preserving refusal/stale-write copy. |
| mainBatch5MediaSections.test.mjs | Two fixtures omitted the server's libraryShelves/library_shelves contract. Supply authoritative placement; additionally prove missing metadata never invents shelves. |
| mainPostDelete.test.mjs | Old backdrop-click cancellation expectation; current desktop confirmation requires explicit controls. Preserve busy/focus/receipt assertions and prove the backdrop has no cancel handler. |
| reducedMotion.test.mjs | Two close paths now take configurable exitDuration. Verify both still pass it through exitMs and retain the default. |
| storeControls.test.mjs | Report controls moved to JoinedVerseMediaTile; urgency belongs to the server's HARD_POLICY_REASONS, not a client flag. Check canonical target controls and real server immediate-quarantine branch by source only. No report is submitted. |
| mainAttachmentActions.test.mjs | Cancellation fixture lacked HTTP 200 and operationId required by the truthful-receipt guard. Provide the actual envelope; rollback cancellation still executes the real controller. |
| savedSubmissionsLive.test.mjs | Confirmed rows now recover receipts before delivery rather than entering the old branch. Check live-row ownership, no missing-file demand for confirmed rows and check-before-retry dispatch. |
| sendCopies.test.mjs | Old source pattern assumed unconditional retry. Verify marking order and the new confirmed-receipt check branch without permitting a resend. |
| fullscreenBack.test.mjs | The extracted actual bridge callback lacked appVersionPolicy. Supply that dependency; six existing Back cases pass and a new required-update case proves only minimize runs. |
| mediaAdmissionClient.test.mjs | Missing-cancel-route semantics, missing HTTP status and two stale copy assertions. Retain uncertain submissions on either 404; require a 200 cancellation envelope; prove a missing status stays uncertain; check current generic file refusal and pending-image notice. |

The four earlier persistence source snapshots were already retired with individual reasons in `round2-held-v6.md` (#1314); that disposition carries. All 17 retained tests pass in this run.

**I — lint:** 11 changed test files, 0 errors and 0 warnings. `git diff --check` passes. Prior focused product lint evidence remains attached to its source reports; this turn edits no product JS/CSS/native code.

**C — ordinary build:** check_go(android-build) returned GO with retry-state evidence. `npm run build -- --outDir ../output/platform-sweep-candidate-a2-build` ran the normal prebuild: 17-file isolation, 18/18 operations and **9,813/9,813 freeze checks passed**. Vite then stopped with **exactly six source binding mismatches, before any module transformation**. No guard bypass, legal-preview build or release artifact was produced. No second build is warranted until the server refreshes bindings.

## Cumulative binding request and later delta

`legal-binding-request.json` is now submitted with this candidate, as directed. It lists the exact required SHA-256 for Auth.jsx, Login.jsx, oauthErrorCopy.js, settingsBlock.jsx, AestheticPhoneSettings.jsx and AestheticPhonePostFocus.jsx. All six match current bytes and exhaust the ordinary build's mismatches. Server applies them once against this source while keeping document selections, unrelated bindings and activationAllowed=false. Android has not edited shared/legal.

The coordinator's candidate-first directive permits source review to start before this mechanical dependency is returned. It does not make the failed build a pass. Ordinary build, APK packaging, A16 install and installed parity must follow a consumable binding refresh and appropriate check_go. Reviewers must preserve this limitation in their verdict.

After the Round 2 server-source lands: incorporate it, implement 904 mutual-consent parent screens and 014 handling of setting_limited_by_minor_mode/meta.minorMode.limits, reconcile profile .7/share CSP, then publish a delta client-source. The full backend authOAuthContract remains an assembly check on the server's installed dependencies. No duplicate contract request or intermediate binding refresh request.

## Main UI, phone and delivery state

MAIN UI TOUCHED (cumulative owner-approved scope): public guidelines/TAKE IT DOWN and legal/footer links; Apple eligibility; signup/sign-in birthday, age, state and country gates/support; full-app update-required screen; text-refusal/guidelines and held-review/recovery controls in Main DM, Look Into, comments and profiles; Settings scroll/overlapping targets; viewport Block/Restrict sheet; shared-Verse DM return state; DM timestamp contrast; lifecycle Close. This turn changes tests and reports only. Verse-specific changes retain each Verse's design and ownership.

Fresh retry checks at 18:12–18:13Z on 30 October: A16 app foreground on /main/messages, no keyboard/keyguard, no lock/forward. Installed APK remains **46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b**, version 1.0.0/build 2, last update 28 October. Read-only durable journal: account namespace 30, 5 drafts, 0 actions, 0 mutations; hash **324e4d1d3315b157f006efafc5e7cd0dfa10f05f857464a910254de59bed7e89**, equal to prior Release 1 preservation. This is storage observation, not a fresh authentication/signing validation or a phone flow pass. No screen input, install, account/session change or phone setting change; no retained forward. Because the app is foreground, no safe installation stop is inferred.

SWEEP-SOCIAL ledger delta: none; ledger bytes unchanged. Skills used: rora-android-phone and its README for status/read-only journal inspection. Historical Playwright skill use is recorded in individual reports; no browser was launched this turn. Original 12 untracked entries preserved; new scratch baseline/build paths are under the existing output directory. All three Vercel deploy guards remain false. No production requests/writes, deploys, environment changes, migrations, store actions or legal activation.

Implemented: the client facets listed above, on source. Independently reviewed: no current cumulative client-contract/client-parity verdict; exact earlier server pass #1311 carries only for eeb15315. Installed and observed: prior ccee4b3f/Release 1 evidence only. Owner accepted: no claim. Unverified: candidate artifact, native/physical/live behavior and final release; 904/014 later delta is explicitly outstanding.

Next: server reviews contract/security and folds the six bindings into its consumable Round 2 source; iMac reviews this exact client delta and coordinates guarded iPhone parity after build dependencies resolve. No new owner action is required to publish or review this source.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-client-candidate.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-client-candidate/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
