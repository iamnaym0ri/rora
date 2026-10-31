# CS-6 Look Into channel failure recovery

PLATFORM-SWEEP r3, android-fix-continue, execution android-mvw95p17-vqfgm. Base: 8d93c44fd9d19bb0fb27aaed64964f9e985f6284 (#1530). Source is the commit containing this report. Read the context first; the prior chunk was complete. Fetched the exact branch input and matched all five supplied artifact hashes. Server 60d18b34569083fc627427fb400fc525fd3326e5 is already incorporated; no remerge or new contract import.

## Implemented

PS-SAFE-API-912: Look Into channel terminal-failure subset is fixed-unverified on source and fixtures. PS-3.26 remains in_progress. Criterion: owner CS-6 decision 31 Oct 2026 and cs6-send-2026-10-31.3, fixture SHA-256 f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c. Android's 23 finding rows are unchanged; 912 is coordinator-owned.

The actual Messages screen now uses useChannelFailureRecovery for a loaded Channel Hub target. It supplies the account, native persona, numeric Verse/room/channel coordinates and a quiet refresh of the same conversation. Recovery is disabled while loading, denied, on another surface, or when the phone returns to its conversation list. Work discussions and native DMs keep their existing controllers.

LookIntoNativeConversation shows Couldn't be sent with the shared Retry/Remove controls for the owner's failed source. Failed media previews, copy, save, reply, edit and ordinary delete actions are suppressed. The source text remains visible. Saved recovery rows stay reachable even if a lost DELETE response removed the source from history. Controls inherit Main's existing styling and have 48px minimum targets. No scan state or new scan-on-attach behavior was added.

The unchanged shared recovery engine retains its proof from #1530: fresh exact owned history before and after file selection, native UUID identity, original body/reply, exact-byte saved replay, one durable replacement key, status-first bounded recovery, canonical receipt flushed before old-copy deletion. Look Into and Channel Hub use the same journal namespace, so switching renderers cannot mint a second replacement for the same source. Current composer text is never used for the retry. An unconfirmed outcome keeps the operation and original copy.

## Evidence

- **C/I:** 102 new browser assertions against the actual MessagesSection and LookIntoNativeConversation at 412px/1280px, with 16px/32px text checks. Success, source authority changes, wrong routing, wrong sender, missing source, account reset, changed source during picker, mismatched file, Remove, definite CS-1 refusal, unknown status, lost send, lost DELETE, missing-source DELETE response, reload, late navigation and phone Back passed. The exact action is replayed only after the published explicit absent result; cleanup never sends again. Zero page runtime errors, external requests or real API requests.
- **C/I:** 148 existing CS-6 Look Into DM/channel assertions passed, including ordinary held/released presentation, quiet media access, generic removal, guidelines links, viewer closure and retained composer/reply identity.
- **C:** 93 Node tests passed: Channel Hub admission recovery, held review, stage-media projection, Look Into held scopes, and C6 Messages regressions. Five-file ESLint passed with zero errors/warnings. git diff --check passed.
- **Audit mismatch corrected:** C6's protected-image and protected-video checks required exact JSX prop order. Both were already stale on base8d93c44f because earlier CS-6 added key/loadingOnError props. The assertions now tolerate other props while still requiring the protected renderer, source, video controls and inline playback. No test removed. The fixture initially used an invalid replay status; it was corrected to the published duplicate receipt value. No product contract was relaxed.
- **I:** both large-text screenshots inspected. Retry/Remove fit the conversation at both widths. This is not a full large-text accessibility pass; the inherited desktop rail truncation at 32px remains outside this change.
- **P2/D/O:** none this turn. No phone, production, store, deploy, install, migration or account action. No independent review or owner acceptance claimed.

The fixture uses account999/persona9001, a generated shape PNG and local HTTP doubles. Native file-picker activation is suppressed only in the harness. Physical picker, keyboard, touch, Android Back and installed/live behavior remain unverified. check_go(android-build) allowed the loopback serve-only fixture; no ordinary artifact build. Owned Vite41610 and browsers lichannel/lichannelreg were stopped.

## Remaining work and preservation

Two requests from cs6-room-recovery-request.json remain unanswered at the validated source: CS6-ROOM-RETRY (legacy native rooms lack an idempotent send/status contract) and CS6-HUB-RELEASE-RECEIPT (a text-held replacement's released boolean is insufficient for canonical receipt cleanup). Do not invent routes, replay legacy multipart, or delete from that boolean. These are agent dependencies. No owner action is needed for this source checkpoint.

All independent DM/post/Hub/Look Into consumers now have source/fixture coverage. Next: consume the published narrow room/receipt contracts, complete those consumers, then one FINAL binding request, server fold, guarded exact-lock ordinary build and the full client-source delta from3eef61b3. Do not request an intermediate review or binding refresh.

348/349 legal bindings match. The only pending hash remains the earlier AestheticPhonePostFocus.jsx (082cdc32eaad344f2ae85acde268f00338f973291b89eb50f0b7e247cdd76058); no new bound file changed. The cumulative14-file request remains current. BOUND FILES FINAL: no. activationAllowed=false; both lockfiles unchanged; backend/admin/shared/embed equal60d18b34; all three Vercel deployment guards remain false.

MAIN UI TOUCHED: approved CS-6 Look Into channel failure copy/controls, failed-media/action suppression and recovery rows. SWEEP-SOCIAL ledger delta: zero. A16 untouched; prior preservation evidence is historical, not a current availability claim. The12 inherited untracked entries remain. Skills used: Playwright for isolated browser verification.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-lookinto-channel-retry.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-lookinto-channel-retry/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/cs6-room-recovery-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
