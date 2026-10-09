# Update010 — corrected deletion checkpoint source review

**PASS for source review. IOS-REVIEW-DELETE-CHECKPOINT is closed against the exact replacement below.** No concrete blocker was found by the targeted desktop WebKit re-review. Physical iPhone durability and acceptance remain pending; this report does not certify a replacement installation or authorize deployment/live tests.

## Identity and reconstruction

- Source: `caf423b2f4fd4d6ab202467500c793b26f311a9c`.
- Frontend tree: `c43f4b6af183179ccd8f2703d412b3c85bf73e14`.
- Documentation head: `5a9dc04bd54eb0c93da188fe1b0fdcfe5c8e0b8a`.
- Supersedes blocked client `fbcc339470634ec16e63d8c65810fe6a70dbcc69`; does not supersede installed/live R1.
- Existing authorized GitHub access fetched pinned source/report/receipt after the previously established SSH failure. In isolated `/Users/josh/Projects/rora-ios-c7-delete-review`, applied the previous repair patch and replacement patch onto detached `304b9d1422a7702080cb77315198cd1f681a56d1`. The staged frontend tree exactly matches the expected tree. Local HEAD is still the reconstruction base; no claim of a local caf423b2 checkout.
- Verified all seven Android SHA256 entries and the actual runtime delta: only MessagesSection.jsx, recoveryStore.js and reliableActions.js changed from the blocked review. The two reviewed server test corrections are included; no duplicate patch was applied. Additional untracked reproducer files are test-only overlays. Runtime source was not edited.
- All three Vercel deployment guards remain false. Reporting branch is ios/phase-8b-device-testing; existing work and installed app remain intact.

## Final-source verification

| Check | Result |
| --- | --- |
| Supplied deletion checkpoint suite in desktop WebKit | 15/15 PASS (11 module, 4 Main feedback) |
| Original update007 Main handler reproducer, unchanged | PASS; no unhandled rejection, visible feedback, zero sends |
| Original update007 module reproducer with narrowly corrected harness | PASS; repeated removal rejects visibly, same ID and attachment digest survive, zero POSTs |
| Focused recovery/native-boundary/media-admission/refusal/Main contracts | 75/75 PASS |

Commands used Node22.23.3 and Playwright's WebKit on localhost with synthetic journal data and mocked HTTP. Browser command: `npx playwright test --config playwright.c7.config.ts --browser webkit --workers 1 tests/visual/c7-delete-checkpoint.spec.ts tests/visual/c7-delete-checkpoint-ui.spec.ts`. Original reproducers were separately selected with `--grep 'owner review: failed'`. Contracts: `node --test src/platform/recovery.test.mjs src/platform/mediaAdmissionClient.test.mjs src/platform/sendRefusalRelease.test.mjs src/platform/nativeBoundaries.test.mjs src/main/contracts/failedSendsPersist.test.mjs src/main/contracts/messagesSendReconcile.test.mjs src/main/contracts/c6MessagesPolish.test.mjs`.

The literal original module test stopped at its unguarded second cancel call because corrected code now rejects repeated removal instead of returning `none`. The overlay catches that second error and checks `operation_storage_unavailable`, retained original ID, attachment digest, reopened snapshot equality and zero POSTs. An intermediate overlay run had a test-only numeric-counter matcher mistake (`toHaveLength` on 0); it was corrected to `toBe(0)`. Both intermediate logs are retained. The final adapted run passes. Neither harness issue is reported as a runtime defect or concealed as an unchanged test pass.

## Findings

1. Pending deletion is retained in a separate in-memory map until the deletion checkpoint succeeds. Reads/listing retain the original operation; ordinary put/remove cannot replace it while pending. Retained rows are excluded from subsequent persisted snapshots, preventing an old removal row from overwriting a newer draft or being resurrected by later writes.
2. Removal first checkpoints no-send intent, then contacts the server, then checkpoints its terminal outcome, then removes durably. Failed intent checkpoint makes no server cancellation call. Failed terminal/deletion checkpoints retain identity and truthful state. A storage failure before intent can be persisted necessarily reopens the earlier original record; feedback explicitly reports failure, and no server cancellation/acceptance was newly performed at that failed stage.
3. Repeated/concurrent removals keep ownership; unknown cancellation remains removable and cannot dispatch. Known server cancellation and acceptance remain no-send states. An offline lookup cannot downgrade known acceptance. The late cancelled-status guard prevents an aborted flight from recreating a deleted row or modifying a new draft.
4. Real IndexedDB request/transaction fault cases cover intent, terminal and deletion aborts; uncertain timeout with late completion; cancellation while an attempt checkpoint waits; concurrent removal/new draft; and account reset during delayed acknowledgement. Old-account ownership is rejected, the next account's draft survives, and completed deletion remains absent after reopening, including stale legacy storage.
5. Main catches removal failures, presents usable feedback, retains Remove with Retry disabled, and distinguishes cancelled, accepted and unknown outcomes. Accepted messages settle to the server payload; cleanup failure is not described as recall. Synthetic module and UI cases make no real sends. These are desktop handler/DOM proofs, not touch ergonomics certification.

## Carried evidence and limits

Update007's unaffected early-jump (both motion modes), late-media/user-takeover, reconnect, reselection and edit-layout passes remain carried. The scroll hook is unchanged. Recovery still preserves attached-input/live-journal and preparation/queue ownership protections; the removal branches add explicit no-send recovery. The native strict adapter, startup gate, draft hook and action hook are unchanged, so startup hydration, migration, transaction-complete acknowledgement and blocked/error gate evidence carry forward. Shared caller contracts passed; no new website durability or Channel Hub synchronous-dispatch claim is made. Broader Verse durability remains later acceptance.

Android's final source evidence includes 15 Chromium deletion cases, 87 contracts and final lint/build. Its 12 affected regression cases and four production-module Chromium crash cases preceded the final late-cancelled-status and known-acceptance lookup guards and are explicitly **carried**, not rerun against final source. This review independently ran the final 15-case suite in WebKit, including those guards. Desktop IndexedDB transaction evidence is not physical WKWebView abrupt-termination proof or a guarantee against device power loss.

## Consolidated owner handoff

Source-review gate is PASS: close IOS-REVIEW-DELETE-CHECKPOINT and let the server assemble the next coherent candidate from this exact client, preserving backend fixes/guards. The future candidate receipt must identify its actual combined frontend tree and any test-only differences; old R1 installation receipts do not certify it. Await the coordinator's candidate/build instruction before replacing R1, and a separately named live window before any live test.

Installed/live R1 remains `b4642c052118e47f296f9373b494e0deb673d1ae`, revision1, account28; no phone commands, installation, signing/account/data changes, collectors, production actions or live sends were performed. Physical recovery/re-pick/offline behavior, live F-MW2 labels, U1 cold tap and remaining Main/media checks (including incoming video) remain explicit. Historical A1, iPhone A7 and photo312/op7cd04a94/event1917 remain closed without replay; banner/sound/vibration were not separately certified.
