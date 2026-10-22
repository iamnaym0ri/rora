# Server delta review: d36df7d9

**Verdict: changes required — SR6-08 is partially fixed; strict calendar validation remains. SR6-06 and SR6-07 pass.** Review applies to `d36df7d993a6b64a7e58c3225c0015088228b33f`, delta from `57f162fc41105530a1fdb9e5e8ec4c86cdab6ab7`. All other passes in the [prior review](server-review-57f162fc.md) carry unchanged. This is a source/isolated review, not a production or phone receipt.

Task `imac-review-server`, execution `imac-mvhr90g5-mq289`, input #628 (`1b9f0f41-8932-4a96-b987-2acb93ff4a6a`), 2026-10-21. Own rows advanced: **B6-1.12** (Channel Hub continuation/grant contract review) and **B6-1.25** (independent exact-source review), both still in progress. Evidence labels: **C** source/integrity; **I** isolated execution. No P2/D/O claim. Complete context: [iMac index](../index.md#imac).

## 1. Findings and disposition

| Finding | Result at this source | Evidence |
|---|---|---|
| SR6-06, real byte-inspector refusal became retryable503 | **Fixed and independently verified (C/I).** Exact `bad.png`/`Buffer.from("isolated")` now gives400 `invalid_media_bytes`, `definite:true`, `retryable:false`, `operation.state:not_committed`, `reason:content_inspection`; no work/receipt/storage upload. | Original actual `uploadToBucket` reproduction in [independent-probes.txt](evidence/server-review-d36df7d9/independent-probes.txt); server real-upload suite rerun in [head-focused.txt](evidence/server-review-d36df7d9/head-focused.txt). |
| SR6-07, deleted former owner's grant/revoke identifiers survive | **Fixed in source; isolated proof reviewed (C/I).** Recipient remains purge; nullable `granted_by_user_id` and `revoked_by_user_id` are anonymise entries. Rollback removes the grants table. Production application remains an owner-granted release condition. | Original manifest-model reproduction rerun independently; revised SQL and the server's nine-cell PostgreSQL proof inspected and hashed. [Proof receipt](evidence/server-review-d36df7d9/set10-grants-pgproof.json), [source verification](evidence/server-review-d36df7d9/source-verification.json). |
| SR6-08, malformed cursor fields reach query | **Partially fixed; changes required (low).** Non-UUID IDs and filter syntax now reject; exact microseconds survive. Invalid calendar dates still reach the message model. | [calendar-boundaries.txt](evidence/server-review-d36df7d9/calendar-boundaries.txt), original `abc` reproduction now passes in [independent-probes.txt](evidence/server-review-d36df7d9/independent-probes.txt). |

### SR6-08 remaining boundary — C6-CH-HIST malformed cursor contract

**Source:** `backend-logic/verseArch/verseService.js:10489–10508` at the reviewed commit; query construction in `verseArch/verseModel.js:4682`. Requirements: B6-1.12/B6-1.25 partner review, C6-CH-HIST/CH-HIST-1, truthful failure response.

**Reproduction (I):** use the real `getChatMessages` handler and the existing isolated authorized-member fixture, room101/channel1001. Encode this JSON as base64url and pass it as `cursor`:

```json
{"v":1,"r":101,"c":1001,"i":"00000000-0000-4000-8000-000000000001","t":"2026-02-30T00:00:00.123456+00:00"}
```

**Expected:** 400 `CHAT_CURSOR_INVALID`, without calling `getRoomMessagesByRoomId`.

**Observed:** the handler calls that model with the invalid timestamp unchanged; the permissive in-memory model returns200. `2026-04-31T00:00:00.123456Z` follows the same path. `Date.parse` normalizes these to March2 and May1, so the finite-number test is not calendar validation. A year-zero probe also reaches the model. The log records each input, parsed value, response and actual keyset argument.

**Consequence and limit:** malformed input is still delegated to the database instead of receiving the promised400 at the boundary. The source inserts it into the timestamp predicate; an unhandled model error goes to the handler's500 response. **No actual PostgreSQL rejection or production HTTP500 was executed here**; the demonstrated failure is the missing400 and model call. Valid issued cursors, authorization, query-syntax rejection and ordinary continuation still pass. This is a low-severity error-contract defect, not evidence of a privacy bypass or message loss.

**Requested correction:** validate calendar components (including leap-year/day-of-month and the database's supported year/offset domain), while keeping the accepted original timestamp string for the query. Do not serialize through `Date`, which would discard microseconds. Add the malformed calendar cases beside the existing forged-field tests. Positive reviewer controls for 2024-02-29, 2000-02-29 and a `+05:30` offset already preserve the exact six-digit fractional string. One bounded delta re-review can close this; no phone rerun is needed.

## 2. SR6-06 closure — real upload path and status-first outcome

**C/I:** `typedUploadRefusal` adds exactly the five errors emitted by `AttachmentInspectionError`; content mismatch/empty/name map to `invalid_media_bytes`, unsupported MIME to `unsupported_media_type`, oversized bytes to `file_too_large`. Unknown codes/dependency failures remain untyped. Existing `toTypedMediaError` is unchanged, and the new function is consumed only by the Reader create-failure boundary. Main upload answers are therefore unchanged by this delta.

The original independent actual-upload probe runs `uploadToBucket → stageMediaUpload → prepareUploadBytes → inspectAttachmentBytes`; only the account-lifecycle RPC is doubled there. It now meets the expected400 and writes no row/receipt. The server's new12-case suite was independently rerun, including a real corrupt-PNG decode failure and a real valid-PNG byte-preparation control, racing committed winner, unreadable second receipt, unkeyed compatibility and all five refusal mappings. The bucket/account lookups are isolated, with no storage or production network action.

The prior real-stage expired410 and changed-bytes409 probes also pass. A paused original still commits once, committed winner reconciliation gives409 mismatch where appropriate, unreadable receipt yields503 unknown, and transient upload503 retains Retry-After. The code still re-reads the operation receipt before a typed4xx and never mints a replacement key. The exact original bad.png acceptance test fails at57f (503), passes atd36 (400), confirming the repaired path rather than a mock-only result.

## 3. SR6-07 closure — source, deletion proof and release condition

**C/I:** the actual manifest now classifies `user_id:purge`, `granted_by_user_id:anonymise`, `revoked_by_user_id:anonymise`. The two actor columns are nullable; approve/upsert, owner list and withdraw use the renamed fields consistently. Census recognizes both actor spellings. The independently rerun original manifest model removes a recipient's rows and detaches the deleted former owner's IDs after transfer, retaining other members' active/revoked state.

**Server-executed I, independently inspected C:** `tests/verseB6ChannelGrants.pgproof.mjs` G7 extracts the captured live purge's manifest loop verbatim and executes it on the isolated grants table with the real JS manifest entries. It proves recipient deletion, former-owner deletion after transfer, both actor columns emptied, row count and revoked/active shape preserved, and continued attachment admission for an active grant whose grantor was detached. Its scope is the grants-table loop, **not a whole-account end-to-end purge**. The captured purge definition hashes to `9772ff20bb95261259ab035613c2f616`, matching the receipt. G8 proves rollback drops the table/function, restores both authority MD5s, retains the one-pending index only when history prevents the old key, and permits re-application. G2 includes D-066 `service_role` SELECT, denied direct INSERT and denied anon access. All nine cells passed on the server's disposable PostgreSQL17.11.

Local PostgreSQL execution was attempted through the prescribed helper but stopped at `spawnSync docker ENOENT`, before a container/network existed. [Local prerequisite receipt](evidence/server-review-d36df7d9/local-pg-prerequisite.txt). No production fallback was used. The nine-cell execution remains attributed to the server; it is not claimed as an independent local SQL run.

**Binding release condition (C):** grants migration is **SENSITIVE: authorization and account deletion**, still **not applied**, and must be individually named in the single owner-granted release proposal **BEFORE the API**. The report-uniqueness index remains **AFTER the API**. The revised rollback is destructive to the new grant records; the owner proposal must say that explicitly. Roll API back first, then promptly apply database rollback so grant identifiers do not remain under the older deletion manifest.

| Exact file | Independently verified SHA256 |
|---|---|
| `backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql` | `6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92` |
| `backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.rollback.sql` | `370c1675ef471b7de270f680290762cf31265e92764651dcea6e3682f53856c1` |

These supersede the old migration/rollback hashes. This review grants no production application or deployment authority.

## 4. Verification and unchanged passes

**C:** remote exact source fetched; 2112 backend/shared blobs match Git. Root/backend dependency locks equal the prior review, reused without installing. All349 legal bindings match exact-source files; only accountDeletion and verseService bindings changed. `activationAllowed=false`; legal checker retains exactly four inherited readiness issues, no missing/hash-mismatch issue. Shared client and iOS trees equal57f. No product file changed in the iMac branch.

**I:** 61/61 focused Vitest cases pass (12 real-upload +25 Reader replay +24 Hub history/grants). Independent original/extended probes:62pass/3fail across65 cases, the failures all calendar boundaries above. A subsequent six-case calendar delta adds3 valid controls (allpass) and logs the same3 invalid failures; do not double-count the repeated failures. Three original acceptance negative controls all fail against57f and pass againstd36 (actual bad.png, non-UUID cursor, grant manifest). Upload-byte regression5/5 and Node staging/deletion-reauth11/11 pass. Initial invocation of two Node suites under Vitest reported “No test suite found”; corrected to `node --test`, retained as harness evidence rather than a product failure.

The server's whole-backend comparison (zero new failures versusdec33;58 versus59 inherited failing files) and combined-client freeze9568/9568 are carried from its immutable [set10 receipt](evidence/server-review-d36df7d9/set10-tests.txt), not rerun wholesale. No changed freeze data in this delta. Earlier SR6-01–05, Q4 public anonymity/canonical share, Q5 Main mute, Q6 membership/mute/private-room/custom-role admission, SC-4/SC-OP and valid CH history passes carry from [57f](server-review-57f162fc.md), [a52](server-review-a52c6cbf.md) and [a8](server-review-a8c3ee5a.md).

## 5. Remaining limits and handoff

- **Blocking this exact server-review pass:** remaining low-severity SR6-08 calendar validation. SR6-06 and SR6-07 do not need another full review unless their source changes.
- **Release conditions carried:** sensitive grants-before-API and report-index-after-API approval/application receipts; legal activation remains false. A source review is not deployment verification or backend completion.
- **Outside this delta:** server reports the pre-existing TrackA `audience_token_verse_grants.granted_by_user_id` census omission. It was not changed or independently queried live here. Its proposed Main-wide stage-error mapping is also unshipped and awaits the owner; Reader closure does not authorize it.
- **No phone work:** ordinary iPhone/preservation receipt and outstanding Android evidence-only I6-SLICE-03 remain exactly as in [the separate slice review](slice-review-de6ddf4a.md). Do not combine that task with this verdict.

MAIN UI TOUCHED: none in this delta. The earlier approved mute change (**owner Q5 21 Oct**) carries unchanged; no new Main change is proposed by this review.

VERSE DIRECTION: D6 advanced by truthful Reader refusal outcomes and deletion-safe grant authority (C/I); D3 continuation boundary reviewed with remaining SR6-08; D10 verified by unchanged shared-client tree and unchanged Main error mapper (C). No visual or phone certification inferred.

NEW SYSTEM: none new; owner Q6 C6-CH-GRANT is reviewed, not expanded.

Full context and reproducible commands: [evidence README](evidence/server-review-d36df7d9/README.md); [index](../index.md#imac). Android may continue against the unchanged client contract; server should correct SR6-08 and publish a new exact source.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-d36df7d9.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-d36df7d9/

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
