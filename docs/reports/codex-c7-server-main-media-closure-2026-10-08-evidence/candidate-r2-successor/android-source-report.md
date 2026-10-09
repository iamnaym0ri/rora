# C7 Android repair: failed deletion checkpoint

## Disposition and handoff

Replacement source: `caf423b2f4fd4d6ab202467500c793b26f311a9c`. Complete frontend tree: `c43f4b6af183179ccd8f2703d412b3c85bf73e14`.

**IOS-REVIEW-DELETE-CHECKPOINT corrected in source; ready for matching iMac re-review. Physical acceptance remains NOT RUN.** The replacement source and complete frontend tree are pinned in `docs/mobile/product-readiness/c7-2026-10-08/android-repair-source.json` on guarded `android/c7-reconnect-fix`. This explicitly supersedes proposal **fbcc339470634ec16e63d8c65810fe6a70dbcc69** / frontend **0af69dc6af60398303c65d80261fd666a7bc848e** for review and integration. The later documentation head is not another runtime candidate.

Installed/live **R b4642c052118e47f296f9373b494e0deb673d1ae, revision1, Android pr-10** remains unchanged. No APK build, installation, phone command, collector, account change, message send, production configuration, database migration or deployment occurred in this work. Compilation and all browser traffic were local verification with synthetic fixtures. Original0947aa67 and comparison20dcb1ce evidence remains intact; neither operation was replayed. Photo312 / operation7cd04a94 / event1917 remains PASS CLOSED; banner/sound/vibration were not separately certified.

Next dependency: owner-relayed iMac review of this exact replacement, then the server's agreed combined candidate. The old blocked integration is not an installation candidate. Main/media and beta readiness remain false.

## Reproduction and mechanism

Read the owner parking brief, iMac review **fa1f9e0565640b711dda1ddeac8d63794415ce7b**, and server preparation **a518b75b29afeea7e2f56b373005fdd0dc20d0c6**. Exact peer fixtures and reviews are retained in the sibling evidence folder.

The peer real-module and Main-handler reproductions both fail locally before the cancellation/UI correction: aborting the actual IndexedDB removal transaction leaves the working action absent, repeated removal returns `none`, the draft is empty, and reopening restores the original pending operation. Main reports an unhandled rejection with no visible error and zero sends. `before.log` records both failures. The reproduction ran while an unused `removeAndFlush` store method had been added; cancellation still used the original removal path. The iMac receipt separately pins its reproduction to exact fbcc3394.

The storage adapter updates its synchronous working copy before the strict transaction completes. Deleting that copy before acknowledgement erased the action handle, even though the durable record remained. Catching only a false synchronous `remove()` result did not exercise this boundary. The error also falsely promised a retained draft despite the already committed empty draft.

## Correction

Application runtime changes are confined to three files:

1. **`recoveryStore.js`: acknowledged removal with retained visibility.** `removeAndFlush` keeps the original row in the public `get`/`entries` view until deletion is acknowledged. Failure or timeout keeps its original ID, snapshot and attempt information actionable. The retained rows are not merged into subsequent writes: an unrelated newer draft cannot resurrect an old operation after a late successful delete. Conflicting writes/ordinary removals of that key are refused. Account clearing/retention removes the corresponding retained entries; late callbacks cannot restore them.
2. **`reliableActions.js`: cancellation ownership and durable intent.** Concurrent removals share one operation promise. Abort an active send, save the no-send intent, and await its strict checkpoint before contacting cancellation. Persist the server outcome before deleting. Unattempted, server-cancelled, committed, unknown and legacy-route-discarded outcomes remain distinct. Pending removal blocks Send, clear and discard. Repeated failure never returns `none` merely because the working copy was deleted. Accepted result data is retained in memory only; after restart it is recovered through the existing original-ID cancellation/receipt contract. Failed retrieval cannot downgrade known acceptance. A late cancelled-status response from an aborted flight cannot recreate a removed row. Existing account-generation checks remain after asynchronous boundaries.
3. **`MessagesSection.jsx`: actual confirmation path catches failures.** Failed or unresolved removal leaves a visible, removable row with its saved snapshot and Send disabled. Known cancellation says it will not be sent again; known acceptance settles the real message and reports incomplete local cleanup. Reopening hydrates the marker, resumes cleanup and never enqueues it as a send. Adopted stopped rows also respect the removal marker. The live-journal re-read and preparation/queue/failed-job ownership protections both remain in the overlapping recovery effect.

Only successful deletion acknowledgement releases the action. Successful cancellation still returns the original snapshot to the existing composer-restoration path. A failed native adapter stays closed to writes until reopening; the UI does not promise that pressing Remove again repairs unavailable storage. A timeout is uncertain: retain the live representation, then reopen against committed IndexedDB state. If deletion actually committed, hydration sees the authoritative absence; if it aborted, hydration sees the original removal intent/outcome. Neither case imports stale localStorage or allocates a replacement operation.

HTTP routes and request/response shapes are unchanged. No backend/native interface/auth policy changes. The native strict-commit adapter and its startup migration are unchanged in this correction. Website storage keeps its existing durability contract; the shared action/UI correctness changes apply there too.

## Server test corrections and tree identity

Applied the exact reviewed zero-context patch from server a518b75b to the Android branch, without merging its blocked combined source:

- `c6MessagesPolish.test.mjs` requires the intentional edit-mode exclusion of the jump button.
- `messages-profile-return-history.spec.ts` waits for the canonical Verse destination before Back and polls at 50/100/200 ms. The two-second bound, two-pixel threshold, immediate Jump and post-settle assertion remain intact.

Both resulting test blobs match a reconstruction of the server's prepared comparison **8419ecc2be9cd72ad112a5598f36f5961ac88bd9**. That commit object is not available on this track: verification applied the supplied patch over exact fbcc3394 in a separate temporary Git index and reproduced the reported frontend **888b371d552dd08a32bcb7e0ef94b8750ffe4a79** exactly. That earlier combined frontend was runtime-equivalent to fbcc3394 except its two test corrections. This replacement has real runtime changes in the three files above, additional regression tests and the carried test corrections. Its complete frontend tree must be recorded as its own identity; it is not labelled fbcc3394 or the old combined tree. The server must record the actual eventual combined R tree even if application runtime matches the client. Preserve all existing server/backend fixes during assembly.

Existing source-shape contracts were updated for the guarded try/catch and extracted action handle; their original ownership/no-send checks remain. The old failed-delete unit stub now targets acknowledged removal. Real transaction and actual Main-handler tests supply the behavioral proof that the earlier stub missed.

## Focused evidence

Evidence: `docs/reports/codex-c7-delete-checkpoint-2026-10-09-evidence/`. `verification.json` lists changed-source hashes, provenance and checks; `evidence-manifest.json` hashes the retained files.

| Check | Result | Evidence |
| --- | --- | --- |
| Original peer module and Main reproducers on original cancellation/UI path | 2 expected failures reproduced | `before.log`, exact peer `.txt` fixtures, `review-receipt.json` |
| Real IndexedDB removal + Main confirmation regression cases | **15/15 PASS**, Chromium | `focused-release.log`, two `c7-delete-checkpoint*.spec.ts` files |
| Affected storage, send/re-pick, Back/late media, edit and both Jump motion modes | **12/12 PASS** | `affected-regressions.log` |
| Recovery/admission/refusal/boundary/failed-send/reconciliation/polish contracts | **87/87 PASS** on final source | `contracts-release.log` |
| Actual production-module process-kill/reopen | **4/4 PASS**, isolated Chromium | `actual-journal-crash.json`, original harness `scripts/mobile/journalCrashProbe.mjs` |
| Changed runtime ESLint | **PASS** on final source | `eslint-release.log` |
| Bundled frontend compile | **PASS** on final source; existing chunk-size advisory | `build-release.log` |
| Legal integrity | **306/306 matched**, zero binding changes | `legal-bindings.json` |
| Deployment guards / ancestry | all three Git-deployment guards false; guard ancestor retained | `verification.json` |

The 15 cases cover:

- Real delete abort after request success for unattempted, cancelled and committed operations; original snapshot/ID/attempts remain in public lookup/list; repeated removal errors; clear/discard/retry cannot bypass removal. Reopen recovers the durable marker and completes deletion. An intentionally stale localStorage copy cannot resurrect an acknowledged deletion.
- Failure of the pre-cancellation intent checkpoint (zero cancellation requests) and post-server-outcome checkpoint (durable no-send intent retained); retry by the same ID.
- Unknown server cancellation across reopen with zero message dispatch; known acceptance retained even when its later lookup fails.
- Missing deletion acknowledgement, bounded timeout and late completion: live snapshot retained; adapter still reports failure; reopening reconciles the committed deletion.
- Concurrent cancellation, newer draft writes during deletion, account reset while acknowledgement waits, cancellation during the attempt checkpoint and a late cancelled-status response after removal. No stale state resurrection or late send.
- Main's actual confirmation path for first-checkpoint failure, successful server cancellation followed by delete abort, accepted-message cleanup failure, and unresolved cancellation. Visible truthful feedback, repeated actionable removal, zero test sends, no unhandled page errors. Reopening a saved cancellation finishes cleanup without file reselection or duplicate send.

The four process-kill cases retain the exact operation and descriptor through preparation/attempt/lost-reply recovery; accepted lost reply has one POST and one accepted copy total. Acknowledged cancellation has zero sends and no recovered action. Termination intervals were 245–453 ms after controller acknowledgement, without an intentional durability wait. This run preceded the final two cancellation-status/known-acceptance guards; those guards do not affect these four paths and are covered by the final 15-case suite. The 12 affected regressions likewise carry forward across only those final guards. Final lint/contracts/compile and the deletion suite use the final runtime bytes.

All tests use synthetic local accounts and mocked/local endpoints. Desktop Chromium proof is not WebKit or physical app-origin acceptance, power-loss survival, storage-eviction immunity, or a claim that every OS storage helper terminated.

### Retained unsuccessful verification runs

- `focused-first.log`: ten passed, four harness failures. The acknowledgement-hold listener was initially registered from `put()`, after the adapter's `oncomplete` listener; it could not prevent acknowledgement. The corrected fixture registers before the adapter assigns `oncomplete`, selects the target transaction when `put()` occurs, and releases the captured acknowledgement explicitly. `focused-final.log` passes all initial14; `focused-release.log` adds the late-status case and passes15.
- `eslint.log`: one unused catch binding, corrected; final lint passes.
- `contracts-final.log` and `contracts-corrected.log`: source-shape assertions expected the former unguarded removal declaration and inline handle/old final-state expression. Corrected assertions preserve the contracts while requiring the new guarded handler/blocked removal. `contracts-pass.log` and final `contracts-release.log` pass87. `contracts-first.log` was a smaller47-case pass.
- `build.log` was the first successful compile; `build-release.log` verifies the final guard edits. No failed verification is represented as a pass.

## Exact physical reruns and remaining dependencies

Carry the prepared ten-case plan forward, with the following expanded **R-REMOVE** evidence. All revised-device cases remain **NOT RUN** until a matching review, agreed combined R, fresh exact-R build/install receipt and applicable named window. Do not replay0947aa67/20dcb1ce or repeat photo312.

| Case | Required affected rerun |
| --- | --- |
| R-MIG | Existing native-origin draft/operation migration and hydration; acknowledged empty/deleted journal beats stale legacy data. Preserve signer/container/data. No fabricated historical pending action. |
| R-PREP | Fresh operation: acknowledged preparation then immediate stop; recover same ID, caption and attachment descriptor before dispatch. Record actual checkpoint/stop times. |
| R-ATTEMPT | Attempt/unknown stop and restart; original-file selection, wrong file refusal then correct retry, exactly one acceptance. |
| R-REPLY | Accepted/lost response resolves by original receipt, with separate POST and accepted-copy counts. |
| R-REMOVE | Unattempted removal and cancellation during checkpoint; acknowledged deletion then restart. At a safe isolated native-origin fault seam, exercise aborted removal, repeated Remove, timeout/late completion, cancelled vs accepted vs unknown outcomes, visible feedback and no Send re-enable. Copy/snapshot identity and newer draft must survive failed cleanup; late status cannot resurrect. Never corrupt private app data or fill device storage to cause a fault. An unobservable boundary remains NOT RUN. |
| R-OWN | One real Send online/offline; text beside pending media; refresh/recovery does not duplicate rows or lose composer. Removal feedback remains actionable after returning to the conversation. |
| R-COLD | Cold offline launch/reconnect with completed native hydration and no account drift; boundary reset races only under the server-led C7-S authority. |
| R-BACK | Verse/profile return preserves reading anchor through late media; user scroll takeover wins. |
| R-JUMP | Immediate Jump after return, normal and reduced motion; reaches/stays latest inside unchanged bounds. |
| R-EDIT | Real keyboard Save/Cancel unobstructed; jump control returns after edit. |

Group owner original-file selection, keyboard, motion variants and visible error observations in one physical block when cued. Android runs safe autonomous checks; iPhone counterpart actions go through the owner. Camera/permissions, TalkBack, actual export, coordinated call and incoming video remain explicit unrun cases. No video watcher/send starts from this source publication. A4/A8/A9, privileged moderation and exact-session/account changes remain C7-S.

At the final bounded handoff fetch, server and iMac refs remained a518b75b/fa1f9e05. The published candidate/live receipts still name current non-superseded R1; copies are retained solely as handoff-state evidence, not new live health/device attestations. The source branch does not independently integrate backend fixes. The server determines the eventual release scope from actual runtime differences and must not redeploy unchanged services for SHA-label parity.

Source correction is complete locally. Matching final iMac review, agreed combined candidate, fresh device installation and affected physical acceptance remain external dependencies. Channel Hub's separate synchronous send controller, website abrupt-stop durability, storage eviction and power-loss guarantees remain outside this Main repair certification.
