# CS-6 Channel Hub terminal failure recovery

Phase 3, PLATFORM-SWEEP r3. Task android-fix-continue, execution android-mvw8erwl-caaft. Base edb685a79a394127baa30cecf5f8d4e44b0a6261 (#1528). Source is the commit containing this report. Server 60d18b34569083fc627427fb400fc525fd3326e5 was already incorporated and was not merged again. All four input artifact hashes matched after fetch; tracked worktree was clean and 12 inherited untracked entries were preserved.

## Implemented on source and fixtures

PS-SAFE-API-912: Channel Hub terminal admission.failed recovery, proposed fixed-unverified for this subset; PS-3.26 stays in_progress. Criterion: owner CS-6 decision of 31 Oct 2026 and cs6-send-2026-10-31.3 (fixture SHA-256 f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c). This is not a live or physical verification claim. Android's own 23 finding rows are unchanged; 912 belongs to the coordinator.

The shared Switchboard stage used by phone and desktop now shows Couldn't be sent with Retry and Remove for an owned terminal failure. It unmounts media previews and hides save/open/reply/edit controls. Recovery rows remain reachable when the old copy disappears after a lost DELETE response. Current composer state is not used or overwritten. Existing palette/font inheritance and 48px control minimums remain.

`runtime/send/channelAdmissionRetry.js` uses only the published Channel Hub transport and native UUID delete. It validates account, persona, Verse, room and channel, then reads fresh history before opening the picker and again after selection. CH-HIST-1 opaque cursors pass through unchanged, including empty filtered pages, bounded to four pages. Missing, denied, mismatched or no-longer-failed source rows do not authorize a new operation. Retrying requires reselecting original descriptors; once saved, the exact SHA-256 bytes are required for the same operation. Source body and reply are pinned too.

One journal entry per account/Verse/room/channel/source UUID is flushed before staging. Lost staging responses replay the same action key and ordinal with identical bytes. Staged receipts and the complete action are retained. Lost send recovery reads the exact held-operation namespace first; only explicit held_operation_not_found allows the same idempotent action to replay. An ordinary 404 or unknown response never does. Six attempts and the existing 24-hour recovery window bound replay; Retry-After is honored.

The canonical accepted replacement receipt is flushed before deleting the failed source. Late receipt acceptance can save in the original account, but cannot delete after navigation. Reload/remount then offers cleanup only. A missing, denied or malformed DELETE acknowledgement keeps the receipt; it never permits a new replacement. Definite CS-1 refusals and text refusals retain the entry without resend. File reselection uses the existing Channel Hub type/size limits. New scan-on-attach behavior remains deferred.

## Verification

- 55 browser assertions against the actual hook and shared stage at 412/1280px; 16px/32px text target/overflow checks. Generated shape PNG only; fixture account 999/persona 998. Zero runtime exceptions, external requests or real API calls.
- 91 existing CS-6 Hub browser assertions passed. Ordinary checking/held/released presentation, generic removals, byte-error handling, reply scrubbing and preview cleanup carry.
- 71 Node tests passed: 34 new recovery boundaries plus 37 existing Hub review/stage tests. Covered lost stage/send/delete, exact-action replay, wrong bytes, fresh authority, opaque cursors, late navigation, account reset, disk-flush failure, corrupt saved target, expiration, parallel taps, typed refusal and known text holds.
- Six-file ESLint: zero errors/warnings. git diff --check passed. Both screenshots inspected.
- Fixture-only check_go(android-build) returned go=true. No ordinary build, install or production action. Owned Vite41609 and browsers hubretry/hubreg stopped. OS picker activation is suppressed only in the harness; physical picker/touch, installed and live outcomes are unverified.

## Remaining contract and client work

`cs6-room-recovery-request.json` records two source-proven questions for coordinator routing to server. These are agent-resolvable dependencies, not owner stops.

1. **CS6-ROOM-RETRY:** legacy `/verses/chat/send` has no durable operation key/receipt/status in its schema/service. The reliable Channel Hub service explicitly requires an active channel_hub recipe, so it cannot safely substitute for predefined native rooms. Request a published idempotent room send/stage and status contract, preserving room/channel routing and original reply identity. Do not use the native DM operation path or invent a status URL. Native room recovery remains open.
2. **CS6-HUB-RELEASE-RECEIPT:** a replacement held for text review can become released, but the held-operation read has no canonical message ID/receipt. This implementation retains the original and saved action without resending or deleting from a boolean committed flag. Request an authoritative receipt lookup (or an explicit existing read) for accepted cleanup. The normal and lost-ACK paths with canonical receipts are implemented; the text-hold-release cleanup remains unverified/incomplete.

Next independent chunk: connect the same Channel Hub recovery to Look Into channel using its existing numeric room/channel and native UUID identities. Main/Look Into/native Verse DMs and all post consumers already have source/fixture evidence and carry.

## Bindings, preservation and handoff

348/349 bindings match. Only the prior AestheticPhonePostFocus.jsx hash is pending (required 082cdc32eaad344f2ae85acde268f00338f973291b89eb50f0b7e247cdd76058). No new bound file was edited. BOUND FILES FINAL: no. The cumulative 14-file request stays current; no intermediate refresh requested. After all consumers, one FINAL request, server fold, guarded exact-lock ordinary build and complete client-source delta from 3eef61b3.

Both package locks are unchanged; backend/admin/shared/embed equal server60d18b34. activationAllowed=false and all three Vercel deployment guards=false. MAIN UI TOUCHED: none in this chunk. SWEEP-SOCIAL ledger delta: zero; A16 untouched, no new preservation claim. Skills used: Playwright. No independent review or owner acceptance claimed.

Evidence: evidence/cs6-channel-retry/verification.json, browser.json, regression.json and 412-large.png/1280-large.png. Context: context.md at this commit. Full paths:

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-channel-retry.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/cs6-room-recovery-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-channel-retry/
