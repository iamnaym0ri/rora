# Phase 3 r3: in-call reporting

Task android-fix-continue; execution android-mvvv9hdj-wyvgy. Exact base/input d7e03fbcd0166f75f2a555b175230a2836c64a18 (#1473). This is client-work, not a reviewed or installed candidate. The containing commit is the source pin.

## Scope and state

PS-AGE-API-907 (CS-2): in-call report client subset proposed fixed-unverified on source/fixtures. Together with the previous terminal admission subset, the published call client contract is implemented. Canonical907 and PS-3.21 remain in_progress for independent review, release and platform verification. PS-PRIV-API-911 / PS-3.25: report copy says calls are encrypted in transit and not recorded; this is a client-copy subset only. No call encryption feature is enabled. DMs remain server-readable.

Pinned criteria: owner child-safety addendum CS-2 dated30Oct2026, call-report-2026-10-31.1, ASVS5.0.0 L2, MASVS2.1.0 and WCAG2.2 AA for the affected report controls. This does not claim overall criterion conformance. No duplicate canonical findings added to Android findings.json.

## Contract and implementation

Fetched android/platform-sweep and server/platform-sweep. All three validated #1473 artifact hashes match their exact git blobs. Inbox read once through1474. Copied the published call-report contract from cc449b68a2a815199f837d85df62e8a83e91450e and recorded SHA256 da9259cfe2cd0d69217e96967cde1662699702a10c5a418d5eef115f52b7520c in evidence/cs2-report/inputs.json. No server-work tree was incorporated.

- MessagesSection supplies its current call session and scope to the shared VcRoomOverlay/VcParticipants. Each valid remote participant has a Report control. Local/self, malformed, unknown and wrong-scope identities have none. The identity parser uses server-issued user:<id> or sub:<id>, never a name, tile SID or profile object's ID. The existing callService.js token-identity source was checked before editing.
- Main reports use user_profile/account ID; Verse component reports use verse_profile/persona ID. subaccount_id remains the reporter persona, not the reported participant. IDs and scope remain distinct.
- UserModerationProvider preserves optional callSessionId. submitContentReport validates it and adds only call_session_id to the existing report body. Ordinary reports keep their existing payload. Confirmed201 receipts are final for attached, not_attached, unavailable, absent or future callContext values. Enrichment does not cause a retry; existing exact409 duplicate handling and receipt validation remain.
- The existing portal report dialog owns focus and dismissal while its underlying call controls are inert. It keeps the call mounted, returns focus to the participant report control, preserves pending report ownership and suppresses stale account-session results. No call media is recorded or included by this client. Its scoped label identifies the participant instead of saying this Verse.

MAIN UI TOUCHED: approved CS-2 participant Report control, call-report dialog participant label and truthful transport/recording copy. Existing admission, call setup and other report flows retain their contracts. No new Verse call entry: Look Into still hides its call buttons.

## Verification

Final results: 290 reporting browser assertions, 156 admission regression assertions, 21/21 Node tests, 13-file focused ESLint and diff-check pass. Final0 runtime/external/real API errors. Own browser and Vite process stopped. See evidence/cs2-report/verification.json for executable results and artifact hashes. The browser fixture mounts the actual MessagesSection, call hook, shared room/participants, moderation provider and report dialog. Only the HTTP and LiveKit boundaries are doubled. A separate Verse component fixture proves the persona request without exposing hidden production call entry controls.

The negative control loads exact base d7e03fbc MessagesSection and has no in-call reporting control. Browser checks cover desktop1280 and phone-width412, canonical payloads, neutral spam/other reasons, all three enrichment outcomes, duplicate409, failure503/detail retention, single submission while pending, Escape, inert background, focus return, draft/call preservation and account reset with a late receipt. Node checks cover malformed IDs, self/wrong scope, unchanged non-call payloads, receipt/duplicate/error rules and call-lifetime recovery. The existing admission browser regression is rerun because the shared fixture and call overlay changed. Screenshots are inspected; CSS target is at least48px. Browser geometry is not physical phone proof.

Test setup corrections: Playwright role queries also counted an inert dialog, so the isolation assertion checks the actual inert boundary and focus. A rerun overlapping the next browser command was discarded; final runs use one browser command at a time. No production mutation or real call occurred in any attempt.

## Bindings, preservation and limits

Thirteen cumulative hashes in legal-binding-request.json; the prior eleven required hashes are unchanged. Added ReportUserModal.jsx and reportSubmission.js. 342/349 local source bindings match; seven expected mismatches are the prior five plus those two. BOUND FILES FINAL: no for the remaining CS work. Directive243: no intermediate refresh; server folds the latest cumulative request at final CS server-source. The isolated interim renderer c37dee83c remains the only Android commit for that separate web assembly. Server1471 reports its assembly ready, not live; no publication claim here.

Backend/shared/admin remain exact1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318. Frontend lock SHA2562105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. activationAllowed=false; all three Vercel deploymentEnabled guards false. No build, install, deploy, environment change, migration or server edit. The original12 untracked entries are preserved.

SWEEP-SOCIAL ledger delta: zero. No phone touched, no call/media capture, no production report or social action. Browser accounts999/998/997 and personas9001/9002 are synthetic. Only spam/other reasons in this turn's browser mutations. Historical A16 preservation carries, not a fresh-read claim.

Remaining: CS-6 missing scan-on-attach/optimistic clients against published contracts. Server1469 forward reuse adds no client wire field; server1471 records Main's friends stand-in decided. Final CS server-source is incorporated once, then guarded ordinary build/exact lock and one combined R3C+CS+719 client-source for contract/iPhone parity and authorized physical checks. Migration17 and live attachment of call context remain server/release responsibilities. Real calls remain forbidden in this sweep. Native/store/provider proofs, final release and owner gates remain open. Confirmed earlier evidence carries; no owner acceptance claimed.

Skills used: playwright (CLI, local actual-component fixtures). No phone skill needed this turn.

Report: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-in-call-reporting.md
Evidence: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs2-report/
Context: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
Binding request: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
