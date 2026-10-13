# Feed Batch 1 — contract delta, rejected client and operator handoff

Historical reconciliation at publication `a80e6313`. Subsequent corrected C and explicit conditional production authorization are recorded in [current integration preparation](feed-batch1-integration-preparation-2026-10-13.md); they supersede this report's earlier waiting-for-source/unapproved states. The contract comparison below is unchanged.

State: documentation reconciliation only. No runtime edit, test rerun, combined assembly, device polling/build/install, shared SQL, deployment or production mutation occurred for this handoff. Production RPC/API rollout remains separately unapproved.

## Consumed contract versus final server source

Compared complete consumed B `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75` with final S `ad5159af8b7157ff8a38319a364ca6b833403191`. The sole runtime delta is `backend-logic/roraArch/services/savedContentService.js`; remaining changes are its focused test, contract and recorded evidence. S root `c4a6e106115c7c8c95c54e32ed0c8aeca403a8ac`, backend `c465ff15d117db7ffdea2b479044f6c2019c3a27`, frontend unchanged R7 `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f`.

| Consumer | B to S compatibility |
| --- | --- |
| Reader/Showcase native comment create and recovery | Byte-identical routes, adapter, runtime services, recovery endpoint and additive SQL. Existing paired body/header UUID, acknowledgment/recovery shapes and authority checks are unchanged. No client adaptation is required for this delta. |
| Reader native save PUT and Feed/Main Saved projections | Unchanged between B and S. Continue `PUT /verses/:verseId/reader/works/:workId/save` with `{saved:boolean}` and canonical `reader_work` / `verse:<id>` identity. |
| Existing Reader bookmark removed through Main Saved | B rejected every generic `contentType:"reader_work"` toggle. S rechecks source access and permits removal of an existing owned bookmark, deleting by saved-row ID **and account ID**, returning `{saved:false}`. Creating a new generic Reader bookmark still returns 409 `native_save_required`; use native PUT. Inaccessible/deleted source remains subject to the existing 404 gate. |
| Generic saved toggle failures | S handles lookup/delete errors through the existing 500 error contract instead of proceeding or falsely acknowledging success. Success payload schema is unchanged. A generic toggle remains non-idempotent: never blindly retry an uncertain outcome. |

Native requests still use the existing `/verses/:verseId/{reader|showcase}/works/:workId/discussion` POST, the same UUID in `Idempotency-Key` and body `operationId`, and the exact original body on retry (including omitted versus null parent). Ack is `{ok:true,comment}`; Reader status200, Showcase201. Recovery remains `GET /rora/main/actions/main_comment/:operationId`, committed envelope `{state:"committed",committed:true,operationId,result:{interaction}}`. Reconcile the canonical ID/work/parent, then hydrate the native persona/capabilities through the typed read. Resource loss, expiry and uncertain status do not authorize a new-ID resend or an unkeyed/generic fallback. This is source compatibility, not proof the production dependency exists.

## Client/review reconciliation

Read Android's complete C `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b` handoff and iMac's exact review `519836cc943964c0804a4860855202d79019fe12`, report `docs/reports/codex-ios-feed-batch1-exact-review-2026-10-13.md`. Reviewed C root `af8cde586eb2d59594809433763c0275bd281345`, frontend `154c2490ecade00e34ff7220efd1adc76f607ffe`. Disposition **changes requested**, with no identity mismatch:

- IR-FB1-01: stale like-reconciliation GET can overwrite a later acknowledged save; protect newer mutations and scope reconciliation to authoritative fields/consumers.
- IR-FB1-02: Escape closes both comments and underlying Reader preview; preserve modal ownership and check nested Share.
- IR-FB1-03: Inbox focus-hook structure leaves background controls uninert and lacks dialog semantics; supply the correct modal boundary and restore isolation on exit.

Android owns all three shared-client corrections, affecting both phones; iMac owns independent exact-corrected-C review. Server owns the rollout dependency and subsequent combined assembly. These findings remain reported/reproduced, awaiting corrected publication and matching review. The single 61-requirement ledger remains Android's `docs/reports/feed-batch1/ledger.md`; this report does not replace it. Server hidden checks remain separately recorded in `feed-batch1-server-contracts.md`.

The current C is **not ready for assembly or installation**. Do not promote iMac's partial passing evidence to approval, and do not treat its review of consumed B contracts as independent approval of final S. No additional evidence request or duplicate implementation was sent to either client owner.

## Concrete operator handoff

The self-contained [rollout brief](feed-batch1-proposal/rollout.md) now pins immutable S, backend tree, exact forward/rollback SQL digests, RPC signature, API service, recorded rollback deployment, ordering, compatibility, verification and rollback. Approval can name this scope now and remain conditional on matching source review; waiting for corrected C need not postpone preparation of the authorization decision. Approval is **not granted by preparing this handoff**.

Required sequence is reviewed sources/combined preparation → explicit operator authorization → additive RPC/catalog and runtime-identity receipt → API-only deployment/health/source/read receipt → coordinated same-combined-source phone installations. An earlier API rollout after its own matching review would still require explicit operator authorization; no such action is being inferred here. Installation permission already exists, subject to dependencies and a safe owner stopping point.

SQL digests were rechecked against the prepared files; runtime delta and exact tree identities were inspected. Existing isolated service/SQL evidence remains in `feed-batch1-server-evidence/verification.json`; source tests were not rerun. Native comment notification parity, large-thread reply continuation, real phone input/gestures/accessibility and production write/recovery evidence remain explicit limitations.

## Preserved state

Both installed phones remain accepted R7: R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`, revision7, root `6635b2ac74d3d2a2d664ed89f81b622df2837cba`. Android pr-18/account30; iPhone account28. Historical three-draft receipts are not a fresh replacement-boundary inspection; preserve all legitimate intervening state.

Website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, Aesthetic source `1c37a9ed053d366d28723897a6038185245cf548`, deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` remain separate and untouched. API R1/rollback deployment is recorded, not freshly polled. Automatic deployments remain disabled. No dispatcher/media worker/unrelated service alignment. Photo312, Video323/event1928 and closed recovery proof remain intact; forbidden operations `0947aa67` and `20dcb1ce` were not replayed.

Owner retry: none yet. Await Android's corrected C and matching iMac review; separately resolve operator authorization and actual rollout receipt before installing dependent clients.
