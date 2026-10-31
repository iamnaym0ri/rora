# CS-6 release-2 room and Hub fallback; final bindings

PLATFORM-SWEEP r3, android-fix-continue, execution android-mvw9kk2d-470o3. Base cfd1187b89657c12d0d24b5dc2cb495dd86126c6 (#1532). Source is the commit containing this report. Start check read context first, fetched the exact remote input and verified all five supplied artifact hashes. Server60d18b34569083fc627427fb400fc525fd3326e5 is already incorporated; no remerge.

## Implemented

PS-SAFE-API-912: the coordinator's release-2 fallback is fixed-unverified on source and fixtures. PS-3.26 remains in_progress. Criterion: owner CS-6 decision of 31 Oct 2026, cs6-send-2026-10-31.3, and the coordinator decision on #1530 included in this dispatch. No new finding row: 912 is coordinator-owned; Android's23 rows are unchanged.

Native Verse rooms in ChatBlock and AestheticPhoneChatDetail show Couldn't be sent with Remove only for the sender's terminal failed message. Failed media and ordinary actions are hidden. The phone viewer closes if an open message later fails. Controls have at least48px targets. There is no replacement retry and no replay of legacy chat/send. The ordinary composer, including its existing draft and reply, remains independent.

The removal helper uses existing server routes only. It first reads current room history with no-store, validates the native UUID, owned persona, terminal failed state and exact room/channel routing, then invokes the existing owned UUID DELETE. Predefined key-only rooms validate the authoritative requested/resolved lane. A changed account or conversation stops the operation. A strict deletion receipt is required; lost acknowledgement,404, malformed receipt, denied history or missing source is reported as unconfirmed. A late response cannot reopen or refresh another conversation. No operation, upload, stage or send is minted.

Channel Hub and Look Into share the fallback for a text-held replacement that later returns released + committed=true without a canonical message receipt. The replacement remains saved, with no resend or automatic deletion. Only the still-failed original gets manual Remove. The helper rechecks that original's ownership, failed state and routing, deletes only that original UUID, and leaves the entire saved replacement byte-for-byte unchanged. A bare committed boolean or an unreleased hold cannot enable this path. Canonical receipt recovery is unchanged.

Before editing, the existing server implementation was inspected: verseService.js resolveOwnedChatMutationTarget/mutateChatMessage enforce ownership and room/channel routing; the DELETE returns ok/deleted/messageId. The history response exposes authoritative routing. No server, admin, shared, embed-worker or iOS-native file changed.

## Verification

- **C/I:** 80 new room browser assertions on the actual phone and desktop renderers at412px/1280px. Covered Remove only, hidden media/actions,16px/32px text,48px controls, exact UUID/target, duplicate-click suppression, draft preservation, no operation creation, denied/missing/changed/foreign/wrong-routing sources, account boundary, lost/404/malformed deletion response, unmount/reopen and a late failure closing the phone viewer.
- **C/I:** 39 new Hub/Look Into browser assertions at both widths. Covered held-to-released transition, no source deletion from release alone, manual Remove only, saved replacement retained exactly, no upload/send replay and unrelated composer preservation.
- **C/I:** 324 existing browser assertions passed:167 Verse DM/room,55 Hub retry,102 Look Into retry. All five browser runs recorded zero page runtime errors, external requests and real API requests. The existing media-loading regression deliberately returns a local404; that is fixture evidence, not a production error.
- **C:** 103 Node tests passed, including32 new tests (22 room removal and10 Hub fallback), plus existing held-review and stage-media checks. Eight-file ESLint passed with zero errors/warnings. git diff --check passed. The first browser attempt used a nonexistent image selector; the fixture selector was corrected to the actual image control and the complete room suite passed. No assertion or product protection was removed.
- **I:** representative screenshots inspected. Failure controls fit at both widths and large text. This is not a full accessibility certification; inherited large-text surrounding layout limits remain.
- **P2/D/O:** none. No phone, production, store, install, deployment, migration, social action or owner acceptance. Physical touch, keyboard, picker, Back and both-phone parity remain unverified.

Playwright used isolated loopback fixtures with generated shapes and synthetic account999/personas only. check_go(android-build) allowed serve-only Vite41611. No ordinary artifact build was attempted while the legal binding remains outstanding. Owned Vite and browsers roomfallback/hubrelease were stopped. Tests, fixture source, JSON results and screenshots are committed beside this evidence.

## Final binding request and deferred work

BOUND FILES FINAL: yes. All release-2 CS client consumers are complete on source/fixtures. legal-binding-request.json is now the ONE FINAL cumulative request,14 files. Of349 current bindings,348 match. Only the earlier AestheticPhonePostFocus.jsx hash needs folding:082cdc32eaad344f2ae85acde268f00338f973291b89eb50f0b7e247cdd76058. This chunk changes no bound file. The server owns that correction; activationAllowed remains false.

Next: server folds that binding once and publishes the exact source; Android incorporates only the binding delta, runs the guarded ordinary build with the unchanged exact lockfile, then publishes ONE complete client-source delta from3eef61b3212a2a24bbebf739abd1d13b20a643ce covering R3C, CS clients,719 and grooming. No intermediate client review or broad remerge.

CS6-ROOM-RETRY and CS6-HUB-RELEASE-RECEIPT are deferred after release2 by the coordinator, alongside CS-6 items1 and5. cs6-room-recovery-request.json records that decision and must not be routed as a current contract request. Saved Hub replacements cannot be automatically retired without the future canonical receipt contract. Native room removal requires finding the failed source in the fresh100-message window; an older, filtered or absent source stays unknown and is not deleted. Hub retains its existing bounded cursor lookup. These conservative limits never authorize a send.

Both lockfiles are unchanged. Backend/admin/shared/embed still match60d18b34. All three Vercel deployment guards remain false. The12 inherited untracked entries are preserved.

MAIN UI TOUCHED: approved CS-6 Look Into fallback copy/controls through the shared Hub hook: released replacement stays saved; original has manual Remove only. Native room changes are Verse-only. SWEEP-SOCIAL ledger delta: zero. A16 untouched; historical preservation is not current availability. Skills used: Playwright for isolated browser verification.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-room-fallback.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-room-fallback/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/cs6-room-recovery-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
