# Feed Batch 2 — IR-FB2-S01 correction and source-bound authorization

**Source-fixed; successor review and successor-specific production authorization pending. Nothing deployed or installed.** Matching iMac review `ffb722581d16a81790149777f1288cf597d3ba82` requests changes on S2 `802668777139f01d7ff459203352587c58a93d35`. Its blocking finding was consumed before any production prerequisite or deployment action. Review `273eb62d3e6c6b76edad668d0063c35de0b7ec41` now rejects complete C `1ac209133238dac02adb3dce6e8ed616e35263f9` for IR-FB2-C01 and carries the same S2 rejection. Android is correcting its successor; see `coordinator-reconciliation.md`.

Proposed successor **S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`**, branch `server/feed-batch2`; root `3f40aeabcbdc7a4b7817642884d6ab732549f6e0`; backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1`. The implementation commit changes only `feedInteractionService.js` and adds `feedBatch2ModerationProjection.test.mjs` over publication `fc70a1c1345abd57811de93d5cc2d4da4ad4768b`. Frontend, shared/legal manifest, native projects, dependencies, SQL/RPC and deployment guards are unchanged.

## Cause and correction

S2 commits a generic Verse comment and increments its root counter before projecting its persona. A failed persona/Verse/membership/block read returns500 before the existing moderation hook is invoked. The subsequent receipt replay correctly skips creation/counter/hooks, so moderation is never invoked for that committed action. iMac retained one insert, one counter increment and zero moderation calls; its same invariant passes on R9 and fails on S2.

S3 invokes the existing write-time moderation hook before the fallible response/persona projection, still only when `operationReplayed` is false. Identity projection failures still return500 with no account fallback. Replay still returns the canonical comment with no second insert, counter increment or moderation invocation. Existing notification emitter position/routing and its replay guard are unchanged; the separately deferred Verse notification ownership mismatch remains open.

This correction preserves the existing fire-and-forget hook and logging. It does not claim durable queue delivery, close pre-existing hook/process-failure windows, alter SQL/receipt transactions or introduce notification retries.

## Focused evidence

- Before editing: reproduced the exact iMac S01 test against S2: **1 expected failure**, zero moderation calls. Preserved `moderation-s2-before.txt`.
- After correction: **51 affected checks pass**: eight new root/reply cases across persona, Verse, membership and block lookup failures; 20 existing persona/create/read checks; 9 recovery/matcher checks; 14 existing comment boundary checks.
- The exact iMac boundary fixture was then run against the changed paths: **17 pass, 2 intentionally unselected**. It exercises real create/read/edit/recovery/persona projection, failed identity reads, the actual retry engine/matcher, original-payload retry and local abort/commit race. Its website-normalizer and browser-export-only cases were carried, not rerun. The original S01 assertion is unchanged and passes.
- Syntax/diff checks pass; all **306 legal bindings** match, activation remains false. The changed service has no separate existing legal binding; S2's `mainContentService` binding is unchanged, as is C's independent FeedSection contribution in the prepared combined manifest.

Tests used Node24.14.1/Vitest4.1.4 already present locally. External DB/RPC/receipt/authority/media boundaries were mocked; no production request or live social fixture was used. iMac's original report, handoff, fixture and verification are preserved byte-for-byte under `../feed-batch2-server-review-repair-evidence`. The temporary executable fixture copy was removed after execution. Unaffected native/avatar/SQL evidence carries; no broad baseline/build restart. This is author verification, not a successor review PASS.

## Authorization and next boundary

The owner explicitly authorized the API-only proposal at `fc70a1c1345abd57811de93d5cc2d4da4ad4768b` **using exact S2 `802668777139f01d7ff459203352587c58a93d35`, after matching client and backend reviews pass**, including restoration of the verified prior API deployment if needed and retaining the RPC/all data. That grant is recorded in `authorization.json`; it is not discarded or treated as pending for S2. Its review condition is unsatisfied because S2 is changes-requested.

S3 is a different immutable source. The revised [API-only proposal](rollout.md) has the same service/environment, compatibility, verification, rollback and exclusions, but needs exact successor authorization as well as matching review. No general readiness approval is added. Do not deploy rejected S2 or silently substitute S3 under the source-bound S2 grant.

Prepared C+S3 tree **`b626d51a1dd658737c840a1cb878592fabe3cdde`** reads back exact C frontend, S3 backend and both legal contributions. It supersedes the blocked C+S2 preparation, remains a tree object only and is not a cleared combined R/device handoff. Review273eb62d now requires a C01 client successor, so this prepared tree is historical only and must not be assembled or built. The successful authorized API dependency receipt must precede phone builds/installations at safe owner stopping points.

Both phones remain installed R9. API remains S `ad5159af8b7157ff8a38319a364ca6b833403191`; prior deployment `fe533e38-79d6-45c8-8d87-c2d6662582e5` is historical expected rollback until reverified at the release boundary. W/Aesthetic is unchanged. IR-FB2-S02 records the existing W/R9 raw-image and Main-profile-navigation consumer gap; preserve W and handle its media/navigation integration in the website phase. Native viewer media bytes, notification delivery/Overview, pagination, broader accessibility and prior unexplained session-reset assertion remain explicit limitations. Protected media and closed operations remain intact.
