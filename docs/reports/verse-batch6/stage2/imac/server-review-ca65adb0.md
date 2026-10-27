# Server review: ca65adb0 — review pass

26 October 2026. VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvprnmz8-u7ept`, input #921 / `21998d90-1f3d-43f5-bc60-2f3bffba55d9`.

**REVIEW-PASS on ca65adb0097007a05613f67f26c7d18d42aa09a6**, fetched from origin. Scope: delta from `e0854ff535a69717833ab50153142b5e11b187fe`, which received changes-required in #916; the positive portions of that review carry. This includes progress #919 (`1d1c3351`), code `7a50a15b`, freeze `daf34a5d`, and the publication documents. Client consumer: fetched `890ddcbcc283468d3d3e4b2434a927aab1f5e429`. Own report parent `8fc9d1728f5888e05ead4bb390c0136919e07d6e`, branch `ios/verse-b6-s2`.

The three blocking findings from #916 are resolved in the reviewed server delta. The amended migration, legal bindings, freeze change and Phase 6 negative control also pass. There is no new server blocker. Android's four S2-23 consumption findings remain part of the CP-05 client round; this is not a client, phone or release verdict.

Evidence: **C** source/contract trace; **I** isolated executable checks; **I-PG** disposable Postgres. No new **P2** phone proof, **D** deployment or **O** owner observation. No product files were edited.

## Findings resolved

### SR-RESOPS-03: current authority governs operation reads — C/I/I-PG

The read now requires `canCreateResource(loaded.context)` before looking up the operation. For a committed resource it also applies the ordinary `canViewResource` and `workGatedResource` checks before projection. This uses current capabilities and membership rather than treating an old operation key as continuing access.

My original moderator-who-left scenario passes: a moderator creates members-only text in a private Verse, then their fixture membership becomes `left`. Ordinary detail remains **404 RESOURCE_NOT_FOUND**; operation read is now **403 FORBIDDEN**, with no title, text or resource id. The original revoked-content assertion is unchanged.

The server's focused HTTP tests and P12 additionally prove:

- committed and never-committed valid keys return the identical 403 body when the actor lacks create authority;
- a demoted member is refused; a resend is also refused, so the read does not imply safe retry;
- another current manager's key returns `not_found` without disclosure;
- moderator authority after owner-only narrowing matches ordinary detail; anonymous/malformed identity guards remain;
- a real SQL membership change causes refusal with no write; returning to the authorized role restores the read.

This resolves SR-RESOPS-03. The canonical resource detail/authority proof link is reviewed; no general expansion of private access is accepted.

### SR-RESOPS-01: settlement preserves the requested placement's result — C/I/I-PG

A keyed create now stores normalized `{scopeType,scopeId}` in `client_requested_placement`. Both replay and settlement read use the current link table to reconstruct the result. Neither re-attaches the resource.

My original missing-channel scenario passes without changing its assertions: the first create and the identical replay remain **partially_applied**, with the same resource id and zero links. The read agrees with replay. Rebuilt reason `REQUESTED_PLACEMENT_NOT_ATTACHED` deliberately describes current placement; the original `CHANNEL_SCOPE_NOT_FOUND` reason is not stored.

The real link-table proof additionally verifies successful placement (`resource_created` and `requested_placement_attached`, one link, correct `changedScopes`, no new write). An unavailable link read produces **`links:null`**, **`unknown:["requested_placement_attached"]`**, and `PLACEMENT_STATE_UNAVAILABLE`, not an empty successful result. When no placement was requested, the create itself can remain complete while links are unknown. Stored placement and request digest are excluded from public shapes.

This resolves SR-RESOPS-01 for LG-ALL-res-03/08 and the server portions of LG-ALL-TERM-02 / UX-ALL-RCPT-01. Client read consumption remains CP05-RESOPS-CLIENT-03.

### SR-RESOPS-02: stored-and-held is distinct from a queued check — C/I/I-PG

The first admission failure remains 503 but now includes **`details:{committed:true,resourceId,held:true}`**. An operation read of the orphaned held row performs no queue write and returns `admission.state:"not_queued"` with a partial outcome naming `media_check_queued` as not applied.

An explicit identical replay can recover that condition by reading the **existing stored object** and passing those bytes to the existing admission path. It does not upload again or release anything. The P12 database proof uses the actual MS01 admission table and constraints. Storage deliberately returns bytes different from the submitted file; the admission ledger's SHA256 matches **stored bytes**, one resource upload occurred, and the resource stays `moderation_status:"removed"`. A subsequent replay reads the existing queued admission and makes no new admission call.

My original admission-failure scenario now gives typed 503 on both attempts, one upload, two attempted admissions, and a read showing held/not_queued. The C6-S2-RS classifier reads **unavailable**, not confirmed. The safety expectation is unchanged; the assertion now reads the held resource from the operation endpoint because the new replay intentionally returns a 503 envelope instead of a 200 resource. A local double supplies the new storage-read dependency; no live storage request is made.

Other focused cases pass: failure to re-queue remains stored-and-held 503; unreadable admission state returns **503 MEDIA_ADMISSION_STATE_UNAVAILABLE** and does not re-queue; a Verse-withdrawn held item is never re-queued. The documented disposition after repeated failure is to keep the resource held and allow its removal. No automatic release is added.

I independently exercised the actual new `readResourceObject` function with an injected storage client: exact bucket/key and binary bytes are preserved; storage error, missing data and empty data refuse with `OBJECT_UNREADABLE`; missing coordinates refuse before storage access. Five checks pass. Live storage credentials and the worker/release transaction were not exercised.

This resolves SR-RESOPS-02 for the server upload/receipt proof links (LG-ALL-res-04 and receipt IDs). Android must still handle saved-and-held 503s and `admission.state` under CP05-RESOPS-CLIENT-01/02.

## Migration #5 amendment and rollback — C/I-PG

| Artifact | SHA256 |
|---|---|
| Forward SQL | `7d5509f1cf731b889699e2fc8c42dcff963252581b44cce904e9074ea9b40aff` |
| Rollback SQL | `ae7d54364fd288d7643fd936c3871ed12072d0aca682b78501d91181e5414e78` |

The amendment adds one nullable `jsonb` column, `client_requested_placement`, without a default or backfill. The whole migration now adds three nullable columns and the same partial unique index. No UPDATE, row rewrite, RLS, grant, FK, existing-constraint or function change. Both current hashes appear in the release proposal and migration ledger; owner-run checks now name all three columns and the runtime read.

The exact resource proof passes **74/74**. My independent augmentation passes **78/78**, adding:

1. All nine pre-existing resource rows retain their complete old-column values, `xmin` and `ctid` after applying the amendment's file twice.
2. Table ACL/RLS, policies, constraints/FKs and public function definitions remain identical.
3. A synthetic runtime role with a pre-existing table SELECT grant reads all three new columns. This is a disposable runtime-grant inheritance proof, not the production receipt.
4. Rollback removes the three operation columns and index while preserving all resource old-column data, `xmin` and `ctid`.

The rollback loses operation keys, fingerprints and requested-placement records. Roll the API back first; retaining the additive schema preserves those records during an API rollback. The earlier two-connection image-race pass carries; this turn does not claim a new storage-race proof.

**Not applied in production.** The migration remains release-gated and must precede the API. No production SQL, including read-only access, was used.

## Freeze, Phase 6 and legal bindings — C/I

**CP03-FREEZE-06:** independent JSON comparison finds exactly one changed path, `/embedded/resources/http/viaImportedHelper`, adding only `recoverResourceAddition` and `useDurableDraft`. `command-inventory.json` is byte-identical; no line-key, capability or role-state delta.

Source trace on client 890ddcbc:

- `resourceRecovery.js` reads the operation through `getResourceOperation`, and resends only after an explicit retry and another read. `api/verseResourcesCore.js:208`–227 carries the journaled operation id as an explicit header on create/upload and exposes the operation GET.
- `useDurableDraft.js` is exactly blob `de5792e11b12bd7049a5c9cb32d2fd1239117a67` in both 6992502c and 890ddcbc; it adds no HTTP authority.

Local result: freeze **9813/9813**, operations **18/18**, isolation **17 clean**, scanner **24/24**, Phase 6 **39/39**, against the exact client/server composition. The server's supplied 9812/9813 negative is retained as supplied evidence. iMac did not regenerate the freeze.

**CP05-PHASE6-02:** the product owner-gate predicate is byte-identical to the reviewed one. Its second negative now really appends a single guard after render, proves those positions and the single occurrence, then asserts refusal. The redundant missing-guard mutation is corrected. Reviewed.

**Legal:** `shared/legal/release.json` changes exactly the hashes of Resource Service, Resource Model and `shared/resourceStorage.js`; all match their source bytes. `activationAllowed=false`. There is no legal policy/version, account-deletion, consent-gate or auth-schema change. The new storage read remains server-internal and takes stored coordinates; it is not a new client byte-access route.

Eight supplied artifact hashes match. Kit SHA256SUMS: **123/123**. Archived original-source audit: **4,477 files**, with only the documented git-archive CRLF conversion of `android/gradlew.bat`; its normalized bytes match. No unexplained mismatch and no original product/test file changed in the review snapshot.

## Validation and limits

| Evidence | Result |
|---|---|
| Published recovery + fixture + readiness tests | **152/152** = 17 + 29 + 106 |
| Exact resource SQL proof | **74/74**, local Postgres 18.4 |
| Same proof with four independent migration checks | **78/78** |
| Prior independent HTTP scenarios adapted only for S2-23 envelopes + new storage adapter | **9/9** = four scenarios + five storage cases |
| Freeze / operations / isolation / scanner / Phase 6 | **9813 / 18 / 17 clean / 24 / 39** |

The old three failing boundary outputs remain under `server-review-e0854ff5-evidence/`; they are not overwritten or renamed. The original partial and revoked assertions are unchanged. The old generic member-read expectation (`not_found`) is updated to the intentionally published member refusal (403); the other manager `not_found` behavior is separately covered. The admission assertion change is explained above. No failing current assertion was suppressed.

The server's negative controls (14/17 recovery tests fail on e085; 66/74 with old code and the amended migration) were inspected and carried; no need to repeat them in addition to the original independent failures. Broad **2913/2919**, execution **146/150**, Phase 4 **17/18**, interpretation **35/36**, resource-contract historical failures and four legal-check issues remain supplied inherited results, not new passes. SR-TEST-INH-01 and SR-ORPHAN-VIS-01 remain open.

Tests ran against an archived composition with explicit dummy environment and existing local dependencies. Docker is absent; the only launcher substitution is local embedded Postgres **18.4** instead of supplied server **postgres:17**. The actual SQL and test assertions remain intact. HTTP identity/storage/purge use isolated doubles; SQL uses the existing REST-builder adapter. Real admission ledger checks do not establish production storage, worker or release-transaction health.

## Register proposals and next input

- **SR-RESOPS-01/02/03 → reviewed**, server scope; preserve their prior reproduced state in history.
- **CP05-PHASE6-02 and CP03-FREEZE-06 → reviewed**.
- **CP05-RECOVERY-01 / C6-S2-RES-OPS S2-23 → reviewed server subset**; amended migration written/proven/reviewed, not dependency-live.
- **CP05-RESOPS-CLIENT-01..04 remain Android findings**: keep journal/draft on committed 503, distinguish unqueued from pending review, preserve placement/unknown outcomes on settlement, and settle access refusal without resending. They prevent client-family completion, not this server-source pass.

The separately dispatched CP-05 client round triggers the iPhone adaptation and the CP04-IOS-01/02 recheck. No owner action is needed in this task. The coordinator owns milestone/done states; only CP-05/09 notes are advanced.

**Implemented:** server delta present at the reviewed commit. **Independently reviewed:** scoped source and isolated proofs pass. **Installed and observed:** none this turn. **Owner accepted:** no claim. **Unverified:** production migration/runtime/storage, client S2-23 adoption and physical recovery behavior.

Skills used: Impeccable **08d5b470**, `harden` error/permission/concurrency boundaries and `clarify` truthful outcome categories, text only. These kept the acceptance criteria on current authority, partial versus unknown placement, and stored versus queued media; validation is the independent HTTP/SQL evidence and the unchanged safety assertions. Prior native references carry; no native scoring or UI claim is made. Kit verified; no launcher, installer or hooks ran.

Review engines exited. No build, install, phone input, live data, production SQL, environment/deploy action or shared-daemon restart. Five inherited untracked groups preserved. Only iMac report/evidence/context and its index section are authored.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.**

Fresh-session entry: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the report commit named in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ca65adb0.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ca65adb0-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
