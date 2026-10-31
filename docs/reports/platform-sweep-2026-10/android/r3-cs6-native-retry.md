# CS-6: reviewed server correction and Look Into DM failure recovery

31 October 2026. PLATFORM-SWEEP r3, task `android-incorporate-server`, execution `android-mvw6dihq-0kwr3`, causation `c916291b-6928-4a94-8db5-0c21a65eaf5f` (#1521).

## Result and exact inputs

This is a **client-work checkpoint**, not the final client-source. PS-SAFE-API-912's Look Into DM terminal-failure consumer is fixed-unverified on source and fixtures. The whole CS-6 item and PS-3.26 remain in progress. The pinned criterion is the owner's 31 October CS-6 decision and `cs6-send-2026-10-31.3`; target checks use the carried WCAG 2.2/Android 48px requirement. Canonical 912 is coordinator-owned; Android's 23 finding rows are unchanged.

The start check read context first and found the prior native post work already completed in `1a1871905cb093d40e309f39b712b376dc189776` (#1524). It was not repeated. The tracked tree was clean; all 12 inherited untracked entries were preserved. The supplied inbox was read together through #1525.

Fetched exact server-source `60d18b34569083fc627427fb400fc525fd3326e5` and verified all three supplied artifact hashes. Incorporated it once in merge `e7ebbb06544e412a5c6d0576f70d6e640b4964ff`, on the already incorporated `211f625c`. This is the narrow R3-A/R3-B cache correction plus FeedSection binding. No client wire-contract change. iMac pass #1523 applies to that exact server commit; earlier accepted facets carry. Backend, admin, embed-worker and shared trees still equal that server source. This is incorporation, not an Android re-review of its backend proofs.

## Implemented

`MessagesSection.jsx` now renders an owner's native DM `admission.state=failed` as **Couldn't be sent**, with Retry and Remove. It hides failed media and media/reply/edit/delete actions, closes an open failed-media viewer and retains the original text. Automatic checking/awaiting-review states keep their earlier normal appearance; human/text holds do not become retryable failures. The new controls have minimum 48px height and width.

The recovery path uses the published native staged operation contract and native UUID identities:

1. Re-read `/verses/dm/messages` with the exact Verse instance, thread and native persona. Use its creation-time `before` history route, at most four pages of 100. Never use Look Into's delivery cursor to find an undelivered failure, nor Main integer-ID message routes.
2. Require a fresh, owned, still-failed row. Missing, changed, removed, held, wrong-persona, wrong-thread and denied results do not permit a replacement. Recheck after file selection too.
3. Retain original File objects in memory only, bounded to eight sends/64 MiB, scoped by Verse and thread. On reload or eviction, request explicit reselection. Count/name/type/size are checked against the source descriptors; the new staged operation then pins exact byte fingerprints. No signed media URL or file bytes enter the recovery journal.
4. Persist one replacement under a deterministic local scope for the source UUID, with a **new** server operation UUID and the original text/reply. Duplicate Retry cannot prepare another replacement. Unrelated composer text, selections and drafts remain separate.
5. Use the existing native status-first recovery on lost responses. An unreadable receipt never permits upload/send. Recovering a committed replacement reads its receipt without resending.
6. Durably save the exact replacement receipt before deleting the old failed copy. The deletion uses `/verses/dm/messages/:uuid`, with the native Verse/thread body. Require the actual `{ok:true, deleted:true, messageId}` acknowledgment before retiring the action and cleanup journal. Lost/denied/missing/malformed deletion results keep both records. After reload, Finish removal/Refresh delivered message can only repeat cleanup.
7. Scope changes preserve the late replacement receipt without deleting or repainting another conversation. Account reset/unmount clears retained file memory and an outstanding picker. The new `nativeDmAdmissionRetry.js` helper is reusable by the remaining native DM consumers; it explicitly rejects Channel Hub identities.

**MAIN UI TOUCHED:** approved CS-6 Look Into native-DM terminal failure copy, Retry/Remove/Finish removal controls and failed-media action/viewer suppression. No unrelated Main changes. No Verse redesign.

## Verification

- **C/I:** 88 actual-component Chromium assertions at 412 and 1280. New-operation and durable-receipt order, double Retry, successful replacement, denial/change/missing/human hold, account retirement, Remove, lost send/cleanup responses, unreadable status, reload, changed state during selection, distinct-conversation late acknowledgment, retained original bytes and unrelated drafts.
- **C/I:** 148 unchanged Look Into media-consumer assertions pass at both widths, for native DM and Channel Hub rendering/removal. This is the existing `platform-sweep-cs6-lookinto.browser.mjs`, with only its localhost port changed from 4256 to 41607 for execution.
- **I:** 12 target checks at both widths, 16px and 32px root text sizes. New controls are at least 48px and remain inside the viewport. Failure, success and enlarged-text screenshots inspected. Browser geometry does not certify physical touch, keyboard or native picker behavior.
- **C:** 52/52 Node tests (21 new helper cases plus native attachment and admission regressions). Four-file ESLint has zero errors and zero warnings. Diff whitespace check passes.
- Browser fixtures use account999, benign generated colour blocks and a local Axios adapter. Zero page exceptions, external requests or real API requests. The OS picker is suppressed only in the test harness; Playwright supplies generated bytes to the actual input. No real account, content or network mutation.
- The first extended navigation test changed only the rail tab, leaving the same thread active; it was corrected to select a different actual conversation. No product change was made to satisfy that mistaken assertion. A temporary Windows text-encoding change was corrected before final verification; the final diff has no unrelated copy changes.
- `check_go(android-build)` granted the serve-only Vite fixture. No ordinary build, release artifact or install. Owned browsers `nativerecovery`/`nativereg` and Vite41607 are stopped before handoff.
- **P2/D/O:** none this turn. No physical, live, independent client-review or owner-acceptance claim.

Evidence, executable test paths, hashes and limits are in `evidence/cs6-native-retry/verification.json`, `browser.json`, `regression.json`, `targets.json` and `node.txt`. The new actual-component fixture is `rora-frontend/tests/fixtures/platform-sweep-native-retry.*`.

## Remaining work and limits

Native Verse phone/desktop DM and room consumers, Channel Hub and Look Into's channel consumer still need terminal-failure recovery. Their previous normal/removed media behavior and all completed post consumers carry. This checkpoint does not mark the whole consumer chain complete.

Native history is deliberately bounded; a failed row outside those pages or omitted at a timestamp boundary is unknown and cannot be resent. A missing/denied cleanup response cannot prove removal, so the saved operation and receipt remain; they never authorize another replacement. These are conservative recovery limits, not claims of successful delivery or deletion.

348/349 bindings match. Only the prior `AestheticPhonePostFocus.jsx` hash remains pending; this chunk edits no bound file. Cumulative `legal-binding-request.json` has the current 14-file hashes and names the incorporated server. **BOUND FILES FINAL: no.** No intermediate refresh requested. After all remaining consumers are finished: final binding request if needed, one server fold, guarded ordinary build on the unchanged exact lockfile, then one complete R3C+CS+719+grooming client-source delta from `3eef61b3` for contract and iPhone parity reviews. Full physical parity/release proofs remain separate.

Both lockfile hashes are unchanged; activationAllowed=false; all three Vercel deployment guards remain false. No production deploy/environment/write, SQL migration, other checkout edit, phone operation or social action. No owner action is needed for the next source chunk. Skills used: Playwright; no subagents. The social ledger is unchanged.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-native-retry.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-native-retry/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
