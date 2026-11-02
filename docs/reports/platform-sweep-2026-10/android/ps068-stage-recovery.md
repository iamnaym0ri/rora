# PS-FUNC-WEB-068: recover frozen Verse post uploads

## Scope and result

PLATFORM-SWEEP r3, android-address-contract, execution android-mvymmf8j-jh9lb. Input server client-contract #1742 (c0b0144f-0b02-49a3-9e53-b45bc2bd2e6f), reviewing client7dfa382b983809ab185d643ccb4bc4066b3ffba0. Server evidence fetched from c30f811fac3fab1aae5de055dc444b12705d15b0; both supplied SHA-256 values verified. Server700de4fb is already incorporated; no server change/merge this turn.

PS-FUNC-WEB-068 is implemented and fixture-verified, proposed fixed-unverified pending independent review and release proof. The ordinary build correctly stops at the two changed platform-module bindings. This checkpoint requests that fold; it is **not** a buildable client-source and has no new-head CI pass claim. No guard was bypassed. All other #1742 accepted facets carry. The two optional P3 observations in that review remain outside the explicit 068-only fix instruction.

Criterion: WCAG2.2 AA (recoverable error feedback) and the pinned composer-stage-2026-11-01.2 recovery contract; owner's #286 author-normal completion applies. No wire contract changed.

## Reproduction (I)

The server's unmodified, hash-verified lockout probe ran against7dfa382b product sources before editing: lost Create response refused a new media selection with **zero** status reads, remained refused at six days, and escaped only through seven-day draft expiry. Definite429 had the same lockout. Text-only Create bypassed the frozen row. Exact probe and output are in evidence/ps068.

## Change (C/I)

`composerStages.js` reads every submitted slot using its original operationId, slot and source descriptor. New freezes record the exact submitted subset; unused picked slots are not publication evidence. Legacy freezes conservatively inspect their saved slots. Account, destination, contract, source, slot and expiry checks remain enforced. Frozen submissions use the recovery store's non-evictable action category, so uncertain operations cannot silently turn into a new Create at the draft TTL.

| Frozen status | Result | Mutation boundary |
| --- | --- | --- |
| All published | Consume the recovery row; complete through the existing posted/feed-refresh path | Zero new Creates or uploads |
| All stored | Explicit Publish may retry the same operation and selected slots | One user-requested Create, same refs; never rotate by age or allocate replacement slots |
| All absent/typed410 media_upload_expired | Retire the old operation; a later explicit Publish can use new stages | Check itself never uploads or creates |
| Mixed,503,untyped410,wrong contract/source or unreadable | Preserve fence and draft; show truthful uncertainty with Check again | Status reads only; no Create/upload |
| Create races409/503, or other non-refusal error | Immediately read original slots; reconcile a committed result or retain fence | No automatic retry and no new slot |

A different file selection cannot bypass a still-live original request after a stored status read: reselect the same files to retry safely, or Check again. An optional ambiguous-new-operation exit is not added. The same-slot database consumer guard resolves a late original Create versus explicit retry. Explicit422 content_refused retains the existing no-write handling.

`useComposerStages.js` keeps pick-time stage behavior, adds read-only Check, reconciles Create failures, and exposes recovery feedback even after restart with no File bytes. Check is guarded against account change, unmount and destination changes; concurrent check/send within one hook cannot create twice. Confirming the earlier post does not delete a possibly changed current draft: the existing feed-return/refresh path runs and its draft is retained. No fabricated post ID is needed for refresh.

The Aesthetic phone and desktop composers, Collection Atlas and Discovery Loop wire Check again in their existing error areas, with minimum48px controls. Their normal Create success cleanup is unchanged. Main post, native room, Reader and text-only transport/recovery code is unchanged; accepted sender invisibility, room guarantees and Look Into wiring carry.

MAIN UI TOUCHED: none in this delta. The changes are only the four assigned Verse composers and their shared staging modules. No new scan state, review notice, Done step or visibility override.

## Verification

- I: focused145/145, including28 new recovery/consumer cases; restored stage/recovery subset46/46.
- I: pipelineReconstructionPhase4 63/63; cp05-recovery23/23; Phase6 39/39.
- I: lint0errors,114 inherited warnings.
- I: nine negative-control runs caught: old7dfa head (11 selected cases fail), remove published reconciliation, replace stored operation, allocate a fresh slot after raced409/503, treat mixed as published, treat unknown as expired, retain an expired row, accept mismatched source, route text-only into recovery. Mutations ran only in the verification snapshot and were restored;46/46 passed afterwards.
- C/I: check_go(android-build)=go. Ordinary npm run build passed operations18/18 and freeze9813/9813, then stopped at exactly composerStages.js and useComposerStages.js source_mismatch. No Vite artifact or successful build claimed. The cumulative binding request contains their final hashes and preserves activationAllowed=false.
- C: no backend, shared/legal, admin, iOS, dependency, migration or workflow edits. Three Vercel deployment guards remain false before push. Twelve inherited untracked entries preserved.

Evidence uses benign local fixtures only. No physical/installed/live result or owner acceptance is claimed. Skills used:none.

## Next and limits

Server folds the two hashes from legal-binding-request.json onto reviewed700de4fb (or its authorized successor) and publishes the fold source. Android then incorporates once, runs the guarded ordinary build and exact-head CI, and publishes the delta client-source for068-only re-review, carrying the accepted facets. Independent iPhone parity and granted2.2.2 install/live proof remain separate, including Look Into pick-time upload and prescreen reuse.

PS-3.26 remains in_progress. No phone, install, production, environment, user email, store action or migration application occurred.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/ps068-stage-recovery.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/ps068/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
