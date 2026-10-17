# MAIN-B4 release proposal: one owner checklist

**This is a proposal for the owner. Nothing in it has been applied.** Agents have not deployed, changed environment variables or run production SQL. The owner applies every step below, in order. When it is done, the owner confirms **Backend live for R**. The server then verifies the deployment read-only, and the phones are built from exactly R.

This file supersedes [`release-proposal-draft.md`](release-proposal-draft.md). The draft remains the detailed rationale and evidence index.

## 1. Exact sources

| Name | Commit | Notes |
| --- | --- | --- |
| **R**, combined release | Assembly commit at the head of `server/main-batch4-r`, published in the `combined-source` handoff. Its parents are exactly S, C and I. | backend `5f091d88700b779d3de1f59ff5b3c1933723692c`, frontend `ef514eecbdea969de83bf3615abca0577cf84006`, shared `00de332803ce994556f8d23fa7da815b947b72dc`, infra `05c948f48cb9ef0021620d19a472168e042663d6`. Root tree is in the handoff, because a file cannot contain its own tree hash. |
| S, server | `fef172f42501240bb73fd2f577df0f1450ca0a17` | server-complete #227. iMac PASS #224 (S18-R1/R2), #222 (S16-R1), #201, #182. |
| C, shared client | `d529d1e99202924b259e8be98adcc00798ffc015` | iMac full PASS #216 (fe5ec06f), delta PASS #218. Republished unchanged against S (#228). |
| I, iOS | `d98701fe06de43f4d56baabf79e9126cd99de809` | Evidence only, no native runtime change. ios-complete #169, server ios-review PASS #173. |
| **B**, compatibility backend | `69ff67d5e549fdcd4e78bbc34925eae7922d931d` on `server/main-batch4-b` | Parent: deployed `79b56524`. Root `1c65dbbad9863ca86e6949b299e82c645806292a`, backend `6fac4ac307a51507fe4e04cc2940038e3c6b3eb5`, shared `bcc3b94fb289aaeda8228ee2cd76551c3db857d4`. It is the reviewed three-file patch (`cf585eb6…`, iMac #222). **API only. It is never a phone or website build source.** |
| Deployed now | `79b56524cfd64e52d574a683a9f42fef4a7175e9`, deployment `4d2327da-13f7-48a8-9759-23fa5f62a704` | Read-only `/health` on 2026-10-17 returned `deployedSha=79b56524…`, `status=ok`. |

**What R changes compared with the deployed backend `79b56524`:**

- **`backend-logic`:** changes. All B4 server contracts C-4 through C-15 are listed in [`contracts.md`](../contracts.md).
- **`shared`:** only `shared/legal/release.json` changes. That is source bindings, 342 in total, with `activationAllowed=false`. Every non-binding legal field is unchanged.
- **`infra`, worker source, native projects, frontend package and Capacitor configuration:** unchanged.
- **Environment:** R needs **no environment variable change**. The 50 MB settings in step 6 are not needed for this release; see step 6.
- **Phones:** the 50 MB client gate in R stays **closed**: `MESSAGE_ATTACHMENT_RELEASE.enabled=false`. Users keep the current limits, which are 12,582,912 bytes for chat and 10,485,760 bytes for Hub.

## 2. Sensitive items, decided once here

| Step | What changes | Why it is sensitive |
| --- | --- | --- |
| 1 | New service-only function `expire_verse_dm_operations_v1`. It creates no table and no foreign key. | Account-deletion lifecycle. It is deliberately safe for the current backend. |
| 3 | New private table `verse_dm_operation_receipts`, with RLS, service-only access, and an actor FK to `rora ON DELETE CASCADE`. Also the native commit and compactor functions. | **Account-deletion and audit semantics.** |
| 3 | Replaces the Hub size CHECK constraints and allocator so they allow up to 50,000,000 bytes. | **Constraint change on existing tables.** It narrows nothing. |
| 3 | Replaces the favourite RPC, keeping the same signature and authorization. | **Replaces an existing function.** |
| 3 | New unique index on `content_reports`. | **Moderation table.** No report is deleted. The preflight query must return zero rows first. |
| 5 | Rewrites **6 existing Verse rows**: `visibility` becomes `invite_only` for **1, 2, 3, 4, 13, 139**, and `builder_config.privacy` becomes `invite_only` for **13 and 139**. | **Rewrites existing rows.** No member, persona, post or invite row changes. |
| 5 | `authorize_owned_media_v4(uuid,bigint)` gains four active, non-purged, exact-scope persona predicates. | **Auth and media authorization.** ACL, owner and security-definer settings are preserved. It refuses to run if the live function fingerprint differs from `e03159ad…`. |

## 3. Files (all in `release/`, all on R)

| File | sha256 | What it is |
| --- | --- | --- |
| [`step1-native-prelude.sql`](release/step1-native-prelude.sql) | `6768c912f28d22688e08e086523bc1bfd8f554ee2d45bc1c5891081b312d2a6d` | `batch4NativeLifecyclePreludeSql`, verbatim |
| [`step3-schema-bundle.sql`](release/step3-schema-bundle.sql) | `0f88a0bbf44e7d00122ae911e1a867882da03d433eda635501181719d28823ec` | native message, Hub limit, favourite and report-index exports, verbatim, in **one** transaction |
| [`step5-first-generation.sql`](release/step5-first-generation.sql) | `2a84dce02ba2ddc884f5b58de74c03057e7f694879e0e185acd00e84397e961a` | the reviewed `evidence/catalog-owner-policy-proposal.sql`, verbatim |
| [`step5-rollback.sql`](release/step5-rollback.sql) | `f79b9264224da8bf1f73594c7320021f2651cea3834c3503af434cfac7cce79c` | guarded restore of the six rows' before-values |
| [`verify-readonly.sql`](release/verify-readonly.sql) | `05ab03f0447689f746558645928c2a1ea64d829993f44b22d73b9f3e7d78b876` | read-only checks for each step |

How the files are built and run:

- Each step file embeds the reviewed export with its sha256. The whole step runs as `BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='120s'; … COMMIT;`.
- Run each file with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`. Any error aborts psql and rolls the whole step back.
- [`materialize.mjs`](release/materialize.mjs) regenerates the three step files byte for byte from R.
- [SQL smoke check](assembly/sql-check.txt) on disposable PostgreSQL 17.6 found:
  - the prelude applies, and a replay is refused with `native_receipt_prelude_state_drift`;
  - service-role execution returns 0; anon and authenticated cannot execute;
  - the duplicate preflight detects a duplicate group;
  - the rollback restores exactly 4+1+1 rows, keeps unrelated config, and a replay changes 0 rows.

## 4. Owner checklist

**Step 0: preflight, read-only.**
- `/health` shows `deployedSha=79b56524…`.
- No other migration is in flight on these tables or functions.
- Running `verify-readonly.sql` shows `receipt_table` NULL and no `expire_verse_dm_operations_v1`.
- If anything differs, stop and ask the server to re-check before going on.

**Step 1: apply `step1-native-prelude.sql`.**
- Then refresh the PostgREST schema cache with your usual mechanism.
- **Verify:** in the STEP 1 block, `receipt_table` is NULL, `prelude_body=true`, `security_definer=true`, `anon_exec=false`, `authenticated_exec=false` and `service_exec=true`.
- **Rollback:** none needed. The current backend stays fully compatible, because the function only returns 0 while no table exists.

**Step 2: deploy B `69ff67d5e549fdcd4e78bbc34925eae7922d931d` to the API service only.**
- Use the same guarded, GitHub-sourced Railway method used for `4d2327da`, so that `RAILWAY_GIT_COMMIT_SHA` equals B. Do not push `main`. B is not a website or phone build.
- **Verify:**
  - `/health` shows `deployedSha=69ff67d5…` and `status=ok`, and its workers are healthy;
  - an `essential.action_receipts` retention tick succeeds with `nativeExpired` 0;
  - the old `79b56524` deployment is fully replaced, with no old API or lifecycle process left and in-flight purge leases finished. Account deletion is never disabled.
- **Record B's Railway deployment ID.** It is the rollback target from here on.
- **Rollback:** before step 3 only, redeploying `79b56524` (`4d2327da`) is still safe.

**Step 3: apply `step3-schema-bundle.sql`.**
- First run the **STEP 3 PREFLIGHT** query in `verify-readonly.sql`. It must return **zero rows**. If it returns any row, stop: duplicate reports need an owner decision, and no report is deleted.
- The bundle checks that the exact prelude body is present. It creates the receipt table and swaps in the real 30-day bounded compactor in the same transaction. It also replaces the Hub limits and the favourite RPC, and adds the report index. If anything fails, it all rolls back and B stays compatible.
- **Verify, STEP 3 block:**
  - table present, `rls=true`, anon and authenticated SELECT false, service SELECT true;
  - FK to `rora`, `on_delete='c'`;
  - the commit and compactor functions are service-only, with `prelude_body=false`;
  - both Hub checks allow `50000000`;
  - report index `valid=true`, `uniq=true`.
- **Runtime-identity read (D-066):** B's next `essential.action_receipts` tick succeeds against the real table, through the backend's own service role.
- **Rollback:** the schema stays. The rollback target is **B** and never `79b56524`: the raw old backend fails account purge once the FK exists.

**Step 4: deploy R to the API service.**
- Use the same method as step 2, with the exact R commit from the handoff.
- **Verify:** `/health` shows `deployedSha=R` and `status=ok`, with workers healthy.
- **Rollback:** deploy B. Never `79b56524` or `4d2327da`.

**Step 5: apply `step5-first-generation.sql`, only after R is live.**
- R's legacy-persona preservation must already be serving. Applying this before R would cut existing Aesthetics personas off from posts and media.
- The SQL re-checks the media function fingerprint and all 13 audited identities under row locks. It writes 6 rows the first time and 0 on replay.
- **Verify, STEP 5 block:**
  - all 13 rows (1, 2, 3, 4, 11, 12, 13, 14, 137, 138, 139, 140, 145) show `invite_only`;
  - privacy is `invite_only` for 13 and 139, and NULL for 1–4;
  - the media function has `seat_predicates=4`;
  - owner, security definer, config and ACL are unchanged from `evidence/catalog-owner-policy-media-before.json`.
- **Rollback:** run `step5-rollback.sql` **before** any API rollback to B. It is guarded, restores 6 rows, and leaves later edits alone. B's older catalog shows invite-only rows with their tagline and description, so 139 must be unlisted again before B serves.

**Step 6: 50 MB capacity settings. Not needed for this release.** The client gate stays closed in R, so no phone sends files above today's limits. These settings are prerequisites for a **later** reviewed activation (a new client source and a new R):
- **Cloudflare:** provide a read-only numeric zone upload-limit receipt that covers a **51,048,576-byte** request body, or restore read-only token access. The last read returned HTTP 403.
- **Worker environment (owner only, conditional on provider, memory and timeout proof):** `RORA_SCAN_MAX_INLINE_BYTES=50000000` and `RORA_VIDEO_INLINE_MAX_BYTES=50000000`. The deployed worker source is `ae721153…` with 12 MiB defaults.
- **Storage:** `FILE_SIZE_LIMIT` and the bucket caps are already 52,428,800 bytes. The proxy has no body cap, and its storage route timeout is 30 s.

If you leave step 6 alone now, nothing breaks. A file that is too large for the current screening is held for review, never silently released.

**Then confirm `Backend live for <R short>`.**

## 5. After Backend live

The server verifies the following read-only, then publishes `deploy-verified` bound to R:
- deployment ID, `deployedSha` and backend tree equal R's;
- the STEP 1, 3 and 5 states;
- read-only contract probes;
- Verse **139** in `/verses/discover` returns null tagline, description and `founding_at`, only the hero/banner showcase fields, and no tagline-search match;
- the catalog total (63), the six formerly unlisted IDs, First generation 13, and Public/Invite-only 14/49.

Android and iMac then build **exactly R**. They check accounts, sessions, drafts and pending work, and install in place under your phone availability terms.

## 6. Rollback summary

- Before step 3: `79b56524` is still a valid target.
- From step 3 on: **B only**.
- If step 5 was applied: run `step5-rollback.sql` first, then deploy B.
- Never drop the receipt table, FK or receipts, and never re-apply the prelude.
- The favourite RPC and report index stay unless you decide otherwise. Removing the index needs a reviewed decision, and every report is kept.
- Pending phone journals survive B's 404s on the new endpoints. There is no legacy-send fallback.
- No rollback changes legal activation, owner drafts, protected recovery evidence, Photo312/event1917, Video323/event1928 or phone accounts.

## 7. Known limits carried with R

- **Test-only defect:** in `backend-logic/tests/mainBatch4JoinedFeed.test.mjs`, the persona fixture omits `purged_at`. Its fake database does not project columns, so 7 of its 18 tests fail on R. Production selects the column. With the one-line fixture correction they pass 18/18 ([evidence](assembly/tests.txt)). The correction will travel with the next server change. R keeps the exact reviewed S tree.
- **Not run by the server:** the client production build. The relay gate denies a build during assembly. Both platform leads build R at install. 126/127 client node tests pass on R; the remaining one needs `react` installed.
- Carried from earlier review:
  - containment read errors fail open and are logged;
  - the strict middleware-order coverage mismatch;
  - the four inherited legal-readiness items (`activationAllowed=false`);
  - the Cloudflare read token;
  - physical iPhone section 1, caret, Create and picker acceptance, which belongs to installation.
