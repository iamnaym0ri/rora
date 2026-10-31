# CS-6 native Verse DM failure recovery

PLATFORM-SWEEP r3, `android-fix-continue`, execution `android-mvw7toiw-w3oxx`, input #1526 / `3a58b228-a29c-423f-b44f-1e5a4ad7fbe6`. Base `fbed6e4a48e6967f9e6dfc71340ed8afa17e4ee4`; branch `android/platform-sweep`. The commit containing this report is the progress source. No release or installed-artifact claim.

## Outcome and state

**PS-SAFE-API-912**: the native Verse phone and desktop DM subset is fixed-unverified, supported by source and local fixtures. **PS-3.26 remains in_progress**. Main, Look Into DM and post consumers carry their earlier evidence. Native rooms, Channel Hub and Look Into channel terminal recovery still need implementation. The 23 Android register rows are unchanged; 912 belongs to the coordinator's register.

The start check read context first, fetched the input from `origin/android/platform-sweep`, and verified all four supplied artifact hashes at the exact base. Server `60d18b34` is already incorporated in `e7ebbb06`; it was not incorporated again. Backend, admin, shared contracts/legal and embed-worker remain identical to that server source. No client contract was changed.

Criterion: owner-decided CS-6 of 31 October 2026, published `cs6-send-2026-10-31.3`; existing MASVS v2.1.0 storage/session boundaries and WCAG 2.2 AA controls. The fixture bytes equal the incorporated server contract, SHA-256 `f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c`. Fixture contracts are not claims about production.

## Implementation

`rora-frontend/src/platform/useNativeDmFailureRecovery.jsx` shares recovery between `AestheticPhoneMessages.jsx` and `chatBlock.jsx`. It uses the same `message:native:<verseKey>:<verseId>:<threadId>:scan_retry_<sourceUUID>` operation scope as Look Into. Switching renderers or routes therefore finds the saved replacement; it cannot create another replacement under a new local scope.

- Only sender-owned terminal `admission.failed` DMs get these controls. The failed media and ordinary reply/edit/share actions are hidden, the text is retained, and the phone closes an open failed-image viewer. The row says **Couldn't be sent**, with Retry and Remove. Accepted media retains its ordinary presentation; no scan marker was added.
- Retry freshly reads the native DM history, checking the exact Verse, thread, sender persona and failed state. It checks again after file selection. Missing, denied, released, human-review or account-retired results never authorize a new upload. The existing bounded lookup remains four pages of at most 100 rows.
- Original File objects are retained only in memory, capped at eight sends and 64 MiB, cleared on context/account change or unmount. After reload, selection is explicit. Selection must match the original attachment descriptors; the new saved operation then pins the exact file bytes. A saved retry reads operation/slot status before requesting files. Wrong bytes never reach the upload route.
- The replacement saves its exact text, reply, destination and new operation before uploading. The current composer is independent. Busy controls and the shared operation engine prevent duplicate concurrent sends.
- `nativeDmAdmissionRetry.js` saves the confirmed replacement receipt before issuing the native UUID DELETE for the failed original. Exact deletion acknowledgment precedes journal retirement. Lost send responses recover by status; lost deletion responses offer cleanup only. A late acceptance after navigation stores its receipt without deleting in the new conversation.
- Recovery rows include orphaned cleanup receipts if a DELETE committed but its reply was lost. A subsequent `MESSAGE_NOT_FOUND` is **unknown**, not an acknowledgment: the receipt and saved operation remain, and no new message is sent. This is an explicit contract limitation, carried from the earlier Look Into work.
- Typed file refusals retain the saved submission and original failed row, with no resend control. The current composer is never replaced. Styling inherits the Verse palette/font and supplies wrapping, focus indicators and 48px controls.

The original DM send routes and room transports are preserved. The helper is disabled for rooms and headless channel rendering. This chunk does not implement room recovery by substituting Main IDs or DM endpoints.

## Verification

**C / source + local fixture:**

1. `platform-sweep-verse-dm-retry.browser.mjs`: **114 assertions passed**, actual phone and desktop components at 412/1280px. Covers fresh authority checks, duplicate flight exclusion, original preservation, new UUID operation, status-first recovery, lost send/delete, committed deletion with missing acknowledgment, reload, cross-renderer recovery, byte fingerprint mismatch, retained original bytes, newer composer preservation, moderation change during selection, account change during upload, late acceptance after navigation, and typed file refusal. Targets checked at 16px and 32px root text size. Zero page exceptions, external requests or real API calls.
2. Existing `platform-sweep-cs6-verse.browser.mjs`, port-only adaptation: **167 assertions passed** across phone/desktop DM/room views. Ordinary checking/review/released projection, held-access frames, removals, replies, viewer lifecycle and composer retention carry without regression.
3. `node --test src/main/messages/lib/nativeDmAdmissionRetry.test.mjs src/main/contracts/nativeAttachmentActions.test.mjs src/platform/mediaAdmissionClient.test.mjs`: **52 passed, zero failed**.
4. ESLint on the three changed product JSX files and two fixture JSX files: **zero errors/warnings**. `git diff --check` passed.

**I / inspected:** failure controls at both font sizes and accepted-replacement screenshots. The OS file picker was suppressed only in the test harness; `setInputFiles` supplied generated benign PNG bytes. This does not certify native picker or touch behavior. Initial extended fixture selection used the wrong desktop Send label; corrected to its actual accessible name, then the complete pass succeeded. DELETE-loss fixture explicitly returns the server's real missing-row 404, rather than pretending it is an idempotent success.

**P2 / installed:** none. **D / deployed:** none. **O / owner acceptance:** none. No ordinary build, install or phone operation. `check_go(android-build)` approved the loopback serve-only Vite fixture. Owned browser sessions `versedm` / `versereg` and Vite port 41608 were stopped.

## Bindings, preservation and next action

**BOUND FILES FINAL: no.** No bound file changed in this chunk. Bindings remain **348/349**; only the prior `AestheticPhonePostFocus.jsx` change is pending. Required hash `082cdc32eaad344f2ae85acde268f00338f973291b89eb50f0b7e247cdd76058`. The cumulative 14-file request is current; no intermediate refresh is requested. Both exact lockfile hashes are unchanged, `activationAllowed=false`, and all three Vercel deployment guards are false. The 12 inherited untracked entries are preserved.

**MAIN UI TOUCHED: none in this chunk.** Earlier approved Main changes carry. **SWEEP-SOCIAL ledger delta: none**, zero phone/social actions. No production writes, migrations, deployments, environment changes, account switches, new accounts or actual calls. Skills used: **Playwright**, local browser fixtures only.

Next: finish native room, Channel Hub and Look Into channel terminal failed recovery using their own reliable transport/identity. Then publish one FINAL cumulative binding request with `BOUND FILES FINAL: yes`; after the server fold, run the guarded ordinary build on the exact lockfile and publish the complete client-source delta from `3eef61b3`. No re-incorporation of server60d18b34 and no new intermediate client review are requested.

Report: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-verse-dm-retry.md`

Evidence: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-verse-dm-retry/verification.json`

Context: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md`

Binding request: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json`
