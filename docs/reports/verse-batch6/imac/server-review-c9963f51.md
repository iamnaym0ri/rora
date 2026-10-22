# Q10/Q11 server delta review — c9963f51

**CHANGES-REQUIRED: SR6-09, a client-contract wording correction.** The Q10 executable repair and Q11 manifest entry pass their scoped checks. No new product-code repair is requested. Exact reviewed source: **c9963f5161304e60a89c52dc2b8de4c6da66cfdc**, delta from **3ea20bb25922dc3d65add57c69979db2ea2953bb**. All unchanged passes, including SR6-01–08, carry from the [previous server review](server-review-3ea20bb2.md).

Task `imac-review-server`; execution `imac-mvhxk2xj-ik7qc`; input #647 (`ca13392e-0a5c-4a02-b49b-1ad339a52125`). 21 October 2026. **C** = source/integrity; **I** = isolated execution. No production or owner acceptance is claimed. B6-1.25 advances in progress. The owner's additional request to reconnect the phone is handled separately below; it does not certify the pending client slice.

## SR6-09 — distinguish a file refusal from the operation's outcome [C/I]

**Scope:** B6-1.25 review input, server-owned C6-MAIN-UPLOAD contract. Medium priority; blocks this exact contract-source verdict, not the verified executable fixes. Source state: `c9963f51`, isolated Main message/Look Into/group handlers, no phone or real account action.

**Expected:** the new client contract describes each existing response exactly. A permanent refusal means these bytes cannot be used. Receipt fields and whether other parts of a request already saved remain surface-specific.

**Observed:** `docs/reports/verse-batch6/contracts.md:548` groups Main DM and Look Into inline sends together and promises `definite: true` plus `operation: {state: "not_committed"}` for a prepare-phase refusal. The real Look Into handler returns neither field. Its `sendLookIntoTypedError` calls `mediaErrorResponse(typed)` without the receipt option (`backend-logic/roraArch/services/lookIntoService.js:1078`). Main DM does pass the option (`messagingService.js:1099`). The broad no-write wording at contracts line541 also needs to be explicitly limited to the refused file: a group update can save its title/description before its avatar fails (`messagingService.js:1793`). Group creation's existing201 partial-success distinction is already documented and must stay.

The reviewer ran the actual handlers through the actual `uploadToBucket → stageMediaUpload → uploadBytes → inspector` path, isolating account/storage/model edges. One mislabeled image yielded:

| Handler and request | Observed answer | Other state |
| --- | --- | --- |
| Main DM inline file |400 `invalid_media_bytes`, `reason: content_inspection`, `definite:true`, `operation.state:not_committed` |No message insert |
| Look Into inline file |400 `invalid_media_bytes`, same reason, existing `error` field; **no `definite` or `operation` fields** |No message insert |
| Group update with title `Renamed fixture` and invalid avatar |400 `invalid_media_bytes`, same reason |Real handler invoked `updateThread({threadId:"77", title:"Renamed fixture"})` before refusing the avatar; no avatar admission. The model write is recorded in memory, not a live DB write |

Evidence: [three handler probes and exact response bodies](evidence/server-review-c9963f51/send-contract-probes.txt); [reproducer generator](evidence/server-review-c9963f51/make-send-probes.py); [immutable received contract](evidence/server-review-c9963f51/received-contracts.md).

**Requested correction:** split the inline-send row, document Look Into's actual body and Main DM's receipt-aware fields separately, and restrict “nothing reserved/uploaded/admitted/written” to this refused file. Name the preserved group metadata/creation result so consumers never treat an avatar refusal as a rollback of the whole request. Update the set12 summary consistently. Keep the existing handlers and response contracts unchanged; this finding does not authorize adding receipt fields or making group updates atomic. A docs-only correction can carry all executable passes.

## Q10 executable repair — pass [C/I]

The executable stage delta is one substitution: `typedUploadRefusal(error) || error` replaces `toTypedMediaError(error) || error` inside byte preparation's catch. The mapper's executable content is unchanged; its delta is comments only. Preparation still precedes the bucket check, retry-key creation, reservation, upload and admission. Typed decoder/storage outcomes, unknown-error handling, authorization, receipts and current successful flows are preserved.

Independent local execution:

- [Focused suites](evidence/server-review-c9963f51/head-focused.txt): **120/120** across Main DM attachment staging, Look Into staging, profile media and Reader upload refusals. Real registered transports, inspector and decoder; isolated persistence. Includes authority/refusal/recovery and genuine-file controls.
- [Additional reviewer probes](evidence/server-review-c9963f51/reviewer-probes.txt): **17/17**. All three profile slots (picture/banner/background) reject actual bad bytes with400 and no stage/admission/profile write; unsupported types and decoder refusals stay permanent; unauthenticated/cross-account updates remain refused. Six cases verify Q11 manifest/API wiring and claim/error guards.
- [Inline/group handler probes](evidence/server-review-c9963f51/send-contract-probes.txt): **3/3**, responses above. These establish the contract discrepancy, not a product failure.
- [Node regression suites](evidence/server-review-c9963f51/node-regression.txt): **27/27** (`msgMediaSafetyUnits`23, `stagedMediaUpload`4).
- [Old-source sensitivity](evidence/server-review-c9963f51/base-negative-controls.txt): all three new Q10 refusal cases fail against exact3ea20bb2 as expected: both staging routes answer503; profile's raw inspection error escapes.105 unrelated cases skipped. No old-source product mutation.

That is167 passing local cases across these final runs. The source does not include Android's new profile/group copy mapping; it remains the client's Q10 task. Reader's existing SR6-06 behavior still passes. No unapproved Main UI change appears in this delta; frontend/admin source and Main controllers/services/middleware/models are unchanged.

## Q11 deletion-manifest repair — pass with stated proof scope [C/I]

The real manifest adds exactly one flattened entry, `audience_token_verse_grants.granted_by_user_id: anonymise`, retaining every old entry and its order. The unchanged `purgeUserData` sends the new118-entry manifest to `purge_account_database_v2` under the existing request/claim token. Missing claims still stop before any RPC; a DB error propagates without a success claim. These paths execute locally in the reviewer probes.

The server's [PostgreSQL17.11 receipt](evidence/server-review-c9963f51/received-pgproof.json) and exact proof source were independently inspected. The six cases cover:

1. Historical Track A table creation verbatim; nullable bigint operator reference, no operator FK or trigger, existing token/Verse cascades.
2. New classification, census inclusion and nullable target.
3. Old-manifest negative control leaves the operator ID; that isolated transaction rolls back.
4. The captured live manifest loop clears only the deleted operator's references, retaining grants, owner bindings, timestamps, revocation and effective access; another operator's references stay.
5. A controlled owner/Verse cascade removes only that Verse's grants.
6. A `service_role` read of all API-selected columns succeeds after detachment.

The proof runs the captured manifest loop and a synthetic account/Verse cascade, **not the full live purge lifecycle**. The API does not select the operator column and continues to bind access to current Verse ownership and revocation. Recipient/owner behavior and grant authority are therefore unchanged by this one classification; wider identity references are not declared repaired.

[Independent proof provenance](evidence/server-review-c9963f51/pg-proof-scope.json): historical Track A SQL SHA256 `c144084cb9913cf574332c3c07db21e1af0ab324a8401fcb17dc09c7df68ff57`; captured purge definition MD5 `9772ff20bb95261259ab035613c2f616`; exact loop SHA256 `77b8e82359b09da472c179694bede5ea9843d21418d51afe0cb6cbe056dba278`. All match the received receipt. Docker and local PostgreSQL are absent on this iMac; the6/6 SQL execution is **server evidence**, independently inspected, not a new iMac execution. No production fallback/read occurred.

**No new SQL was authored in this delta.** Q11 is a backend manifest change, separately identified as **SENSITIVE (account deletion)** in [set12 §3](evidence/server-review-c9963f51/received-set12.md) and C6-DEL-TRACKA. It remains undeployed and must be a separate item in the eventual single owner-granted release proposal. API rollback stops future anonymisation; already-cleared identifiers remain cleared. There is no new SQL hash or database rollback to invent.

The earlier SENSITIVE Channel Hub grants migration (`6f383961…`, rollback `370c1675…`) remains unapplied and goes **BEFORE API**; report index (`d41a871b…`) **AFTER API**. Their SQL trees are identical. Their earlier review/release conditions carry, including API-first destructive rollback ordering.

## Integrity, limits and carried work [C/I]

[Source verification](evidence/server-review-c9963f51/source-verification.json):2114 backend/shared snapshot blobs and349 legal bindings match exact Git source. Only `stagedMediaUpload.js` and `accountDeletion.js` bindings change; `activationAllowed=false`. Dependency locks equal the already-installed review dependencies; no package installation. The server's broader freeze/whole-suite results are retained in [received tests](evidence/server-review-c9963f51/received-tests.txt), attributed to the server and not redundantly rerun.

SR6-01–08, Q4/Q5/Q6, identity/persona projection and authorization passes carry by bounded diff/source equality. No Stage1 completion, deployment or owner acceptance is inferred. Separate pre-existing gaps raised by the server—`audience_service_tokens.created_by_user_id`, `audience_token_verse_grants.granted_owner_user_id`, the wider actor-column census and Main post/legacy Feed error mapping—remain outside this delta for owner disposition. They do not add findings here.

## Owner-requested phone reconnection [P2 component/C]

During this server review the owner asked to reconnect the phone. Fresh device inspection found no exclusive-lock holder, `passcodeRequired:false` and `unlockedSinceBoot:true`. Starting the existing WebDriverAgent via **test-without-building** succeeded. A native screenshot and accessibility tree were captured and inspected: Rora is foreground on Main Joined Feed, with no keyboard or OS prompt. No native tap, Rora build/install, account change or data write occurred. This clears the previously observed automation connection failure **at this check**.

[Reconnection receipt](evidence/server-review-c9963f51/phone-reconnect.json) records private capture hashes; raw owner-screen captures remain outside Git. Per the [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md), WDA/USB forwards were stopped and the device lock released after checking. The phone remains on Main. This is connection proof only, not fresh journal preservation or a4662cfa color proof. The next managed slice turn must inspect fresh state and use the existing verified artifacts under check_go/preservation; it need not request the already-completed unlock prerequisite again unless it recurs.

MAIN UI TOUCHED: **owner Q10 21 Oct**, approved typed server refusal on Main's staged uploads; prior **owner Q5 21 Oct** carried. No other Main source/UI change in this delta or review.

VERSE DIRECTION: D8 truthful upload outcomes verified C/I, with SR6-09 contract precision still required; D10 approved Main boundary verified C. No new Verse visual certification.

NEW SYSTEM: none.

Next: server corrects only SR6-09 documentation and republishes exact source; carry all executable/Q11/prior passes. Coordinator can resume the pending a4662cfa iPhone color delta after this handoff. Fresh context: [iMac index](../index.md#imac), [reproduction README](evidence/server-review-c9963f51/README.md).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-c9963f51.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-c9963f51/

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
