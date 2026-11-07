# Release 2.2.6: combined source and owner grant proposal

PLATFORM-SWEEP r4, round 2.2.6. **Revision 2, the re-assembly:** `server-assemble` / `server-mw7081ua-sl16n`, on the
coordinator's approval after the iMac's PASS #2196. Revision 1 (`server-mw6wr58h-k8070`, R `72e9a814`) is
SUPERSEDED for migration 43; its grant stopped in P0 (section 10). Everything not named as changed below carries
unchanged from revision 1.

**Nothing in this turn is deployed, applied to production, activated or installed.** R is the exact release-source
SHA in the structured handoff: the head of `server/platform-sweep-226-r`. Only server documentation sits above the
build commit `a5dec546615e49d0a412d42437ab266d3f3b6870` (the merge of the reviewed server-source).

## 1. Exact assembly and review boundary

| Input | Exact SHA | Review |
|---|---|---|
| Live R2.2.5, prod-pin, required ancestor | `868614a3c9e0fd38f6a840324501eeb134aa8393` | `/health` deployedSha read 7 Nov 21:33:45Z and again 23:04:12Z (ok, 19 workers) |
| Final server-source | `1d81fa09a21466b5e567ed527c35292757ef7f04` | iMac PASS #2196 on the delta `1526317c..1d81fa09` (PS-SEC-DB-763), after changes-required #2192 on `1526317c` (PS-SAFE-DB-116). It replaces `42eb6073` (PASS #2184 over the product PASS #2171) for migration 43 only |
| Final client-source | `6e479c01b10db7c0daae4db4b29c202fe7481ef8` | android #2185, all 10 required hosted jobs green on that head |
| iOS native | `2578550de1b7d0d23561d3fc1eb63a6fcbf629f6` | server ios-review PASS #2145 |

**Commits above the client-source** (all written with git plumbing; the checkout is never touched):

| Commit | What | Bytes |
|---|---|---|
| `afe55ad9be4c7da28eef8979a0b4c984bf1cf0be` | iOS native by path from `2578550d` | the 7 files of the iOS delta from its `1a915ab0` base (3 modified files that are unchanged in the client since that base, 4 new files) |
| `16d75ba32e6afb93a96f7ee5c25c6620c4d2c9b5` | owner confirmed r10 | `shared/legal/release.json` `requirements.reviewedFinalDocuments` false → true, one field (owner 7 Nov, in the approval note) |
| `18b689d18c79d1d21af2b5160ede53ffaac6a532` | admin portal dist | `backend-logic/priv-portal-dist` rebuilt from the reviewed portal source under `check_go admin-portal-build` (go), as release 2 `b91c9bc0` and 2.2.3 did |
| `72e9a81484bae10470af3b4e66e1ee09fc643559` | revision 1's R (superseded) | docs only |
| `a5dec546615e49d0a412d42437ab266d3f3b6870` | merge of server-source `1d81fa09` (parents `72e9a814`, `1d81fa09`) | the 43 verify (`fbeb0777`) and rollback (`fe5c5d52`), the 43 pgproof and its 3 fixtures. The three server docs that conflicted (context, round-226, this proposal) take the server side, which superseded R's identical copies |
| R (the handoff SHA) | this proposal (revision 2) and the re-assembly evidence | docs only |

**Trees** (`evidence/release-2-2-6-reassembly/assembly-inputs.json`; revision 1's in `evidence/release-2-2-6-assembly/`):
- `backend-logic` (except the dist), `rora-admin-portal`, `infra`, `.github`, `embed-worker`, `scripts`, `shared`
  (except the one `release.json` field) equal the server-source `1d81fa09`.
- `rora-frontend` (except `ios`) and Android native equal the client-source.
- `rora-frontend/ios` equals the iOS source exactly.
- R contains `868614a3`, so prod-pin fast-forwards to R.

**The branch** is `server/platform-sweep-226-r`, fast-forwarded from revision 1's `72e9a814` (no force push). `server/platform-sweep-r` (`5549b386`) and
`server/platform-sweep-22-r` (`6c8e32d7`) are not ancestors of the live commit, so either would need a force push,
which is never done. No main or prod-pin push happens here. The Vercel automatic-deployment guards stay false.

**The portal dist:**
- Two builds are byte-identical: `index-YnVuOEgf.js` sha256 `0d401a05…`, `index.html` `a282916e…`, and the CSS
  `index-CcOtrPp8.css` unchanged (`16fb74f3…`).
- The new bundle carries the Cloudflare CSAM notice action and the automated NCMEC report state; the old one has
  neither.
- Re-assembly: rebuilt twice again from the unchanged portal source under `check_go admin-portal-build` (go);
  both builds are byte-identical to the committed dist, so the dist is unchanged.
- No speculative rebuild is needed at the grant.

**Dependencies and variables:**
- The lockfiles of `rora-frontend`, `backend-logic` and `rora-admin-portal` equal live.
- No dependency change and **no variable is set or changed by this release**. PhotoDNA and NCMEC stay OFF (section 7).

## 2. What ships

Round 2.2.6 (`round-226.md`, sections 1–5n, plus 5p and 5q for migration 43's verify and rollback):
- **Calls:** `GET /calls/incoming` (the island) and the `call_media` video event (S-01). Incoming calls are now read by
  the recipient's own threads (760).
- **Deletion:**
  - review-waiting items keep `essential.account_deletion` non-ok (S-05, 110);
  - first alerts are never starved (761);
  - the outreach creator is in the deletion manifest (S-06);
  - a held account is hidden from search, profile and friend requests (S-08), and an unreadable hold refuses
    `/pullUser` with 503 (762).
- **Child safety:**
  - PhotoDNA as a second matcher, OFF (S-02), with migration 43's private bucket; clearance and forward reuse require
    matcher readiness and its runtime generation (759);
  - the automated CyberTipline reporter, OFF (S-03), with migration 44's per-case state, strict XML and identity
    before completion (757), and a claim hand-off (758);
  - the Cloudflare CSAM notice portal action (S-04), with migration 45's resumable, fenced intake (756).
- **Legal:**
  - r10 = r9 plus the deletion correction (S-07; owner confirmed 7 Nov);
  - notices `deletion-interim` and `cloudflare-edge-check` (S-09; owner: the Cloudflare tool is ON).
- **Fixes:** `/verses/event` answers 400 for a validation rejection (115).
- **Client and native:** android's round (the 2.2.6 client, A-items) and the iOS native call device effects and
  trusted capture gate (`2578550d`).

**Register:** 110, 111, 112, 113, 114 (deferred to the NCMEC switch-on), 115, 116 (PS-SAFE-DB-116, P1: 43's verify
and rollback vs live storage delete protection), and the iMac's 756–763 (763: the verify's full role closure). All are
fixed-unverified on source, disposable PostgreSQL and fixtures; none is live-verified yet.

## 3. Local checks on R's exact trees (`evidence/release-2-2-6-reassembly/local-checks.json`)

- **Whole backend vitest** on the final product tree (`a5dec546`, exported with `git archive`): **4793/4793**.
- **Security Node Suites**, run as the workflow does: `infra/release/ciGate.test.mjs` 11/11, and **all 32**
  proofs on disposable `postgres:17` on the same tree (`security-node-chain-R.txt`); `photoDnaRuntimeBucket` 21 checks.
- **Web:** `vite build` of `rora-frontend` passes (`check_go client-build-check` go; output in /tmp, nothing committed).
  The portal build is as above.
- **Legal:**
  - `checkLegalRelease` shows exactly the 4 pre-activation issues, with **no** source mismatch on the combined tree;
  - `assertLegalArtifactIntegrity` passes; 357 bindings;
  - `activationAllowed=false`, `reviewedFinalDocuments=true`;
  - the L10 SQL regenerated from R's catalog is byte-identical (`1315ee24…` / `bfd6e6bc…`).
- **Hashes:** all 9 migration, verify and L10 files equal the table in section 5 (`migration-hashes.txt`).
- **Hosted CI** must pass EVERY required job on R itself, with no exception. The push of R starts it; P0 checks it
  with `rel.mjs ci R`.

## 4. P0: the owner's direct session, after a one-time grant

1. **Pin R** to the handoff SHA.
   - Verify every input, tree and lock, the 357 bindings, `activationAllowed=false` and the docs-only delta over
     `a5dec546`.
   - `node infra/release/rel.mjs ci R`: every required job successful on exactly R. No override, exception, skipped or
     missing required check. Hand rel.mjs the read-only GitHub token at use; never print it.
2. **API.** `node infra/release/rel.mjs rail` and `dep` (the owner refreshed the Railway CLI login after revision 1's
   stop; if it still answers Not Authorized, stop, as then):
   - the active API deployment is expected to be **`e0edeccd-8900-422e-9cb6-0977bb8891ad`** on `868614a3`, the
     rollback target (receipt-carried; re-read now, require canRollback=true);
   - exactly the one prod-pin trigger;
   - prod-pin = `868614a3`;
   - record the variable fingerprint.
   - If live differs, stop and reconcile before any write. Never use the Railway dashboard Deploy. Never redeploy
     `446995f5`, `79b56524` or `4d2327da`.
3. **Worker and web.**
   - The worker stays as is (expected `577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb` on `9f9cb210`): `embed-worker` is
     unchanged, so it is not deployed.
   - Record the web production deployment on rorasocial.com, app. and www., expected
     **`dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`**: the web rollback target.
   - Record the latest verified backup and restore receipt, read fresh immediately before migration 43 (revision 1's
     session never reached it).
4. **Prerequisite reads,** with `rora_audit_ro`, `BEGIN TRANSACTION READ ONLY`, names and counts only, every query
   recorded:
   - `storage.buckets` has no `photodna-runtime`, and the `storage.objects` policies for anon/authenticated/public
     (migration 43's guard inputs);
   - for 43's verify (by OID through the `pg_*` catalogs, as `evidence/round-226/m43-storage-catalog.mjs` does): the
     `protect_objects_delete` / `protect_buckets_delete` triggers, and the SET-enabled role closure of
     `authenticator` and `supabase_storage_admin`. Expected on 7 Nov 22:48Z: both triggers enabled; targets anon,
     authenticated, authenticator (none BYPASSRLS; postgres can SET each);
   - `child_safety_cases` has no `ncmec_%` column, plus its row count and active writers;
   - `media_object_withholds`, `media_object_withhold_events` and `enqueue_media_invalidation_v1` exist;
     `cloudflare_notice_intakes` is absent; `child_safety_known_content_evidence` and `child_safety_known_content_pending`
     exist;
   - `legal_upcoming_notice` = the r9 pair, 31 days, published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective
     2026-12-02 (L10's precondition; the public catalog read already matched it on 7 Nov 11:43Z);
   - `account_deletion_verifications`: completed-unverified count (expected 2). After the deploy, health shows
     `account_deletion` non-ok (`deletion_review_pending`) until the owner verifies them in the portal. This is
     expected (S-05), not a regression.

## 5. Migrations, in order, BEFORE the API

Apply with the sha-checked method (`tools/apply.sh <NN> <sha256>`, i.e. `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly
as written; each file is one transaction with `lock_timeout 5s`). Stop before the API on any failure. All are
pre-approved, SENSITIVE (child safety), proven on disposable PostgreSQL 17, never applied yet.

| File (`backend-logic/scripts/sql/`) | Forward sha256 | Rollback sha256 |
|---|---|---|
| `PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql` | `6dbad947f60b8a40620af5e7cf33c54728221e3c614b2d26ba2320654e2406c6` | `fe5c5d52d92f6395cbaf37006204d02797ab20ef8333d9e2ef58e32031b40826` |
| `…_43_photodna_runtime_bucket.verify.sql` (post-apply check) | `fbeb077794dcad68ea3889b4b9c31d974d036cd50029ff1122f79b816c379d65` | (rolls itself back) |
| `PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.sql` | `dcd7c7a6ea8b9731712189aa14ff3f31777bbb5df869797c4ff43156c3efc3f1` | `effb65f3fa17f13bec4193bacfaa6de2d00dfbc27654ad746f31e358fccdcb26` |
| `PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql` | `ea0750fee13516aacbc6763962fc672ed22a5ca912f9fae60c10584ab33404c1` | `8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d` |

**43, the private `photodna-runtime` bucket.**
- **What it does:** one `storage.buckets` row; no existing row rewritten; no grant or policy on an existing table
  changes. It refuses when an API-role `storage.objects` policy is not tied to a named bucket or names this one.
- **Locks and backfill:** the row insert only; no backfill.
- **Then the verify script** (`fbeb0777`; PS-SAFE-DB-116 and PS-SEC-DB-763): it must end with the notice
  **`migration_43_verify_passed`** and its own ROLLBACK; any other result: stop.
  - Expected notice just before it, on 7 Nov's catalog:
    `migration_43_verify_roles: anon,authenticated,authenticator; delete protection: present`.
  - It probes behaviourally. Every non-backend role must fail to list, upload, update or delete in the bucket,
    once with Supabase's delete-protection trigger active and once with it bypassed transaction-locally (grants
    and RLS alone).
  - Those roles are anon, authenticated, and the SET-enabled role closure of `authenticator` and
    `supabase_storage_admin`, excluding service_role.
  - Controls prove the bypass took effect. service_role must read the probe.
  - Any exposure raises `migration_43_verify_<role>_can_<action> (trigger <mode>)`.
- **D-066:** the backend's runtime identity lists the empty bucket without error, read-only (or `SET LOCAL ROLE
  service_role` in a READ ONLY transaction).
- **Rollback** (`fe5c5d52`): lock-first; refuses while the bucket has any object or unfinished multipart upload.
  Only then does it delete the one bucket row through the protection trigger's own opt-in
  (`storage.allow_delete_query`, transaction-local, cleared straight after; the flag the Storage API sets). It
  never deletes an owner upload. The operator alternative is the Storage API's bucket delete with service authority.

**44, per-case automated report state.**
- **What it does:** 7 nullable/defaulted `ncmec_*` columns plus 5 CHECKs on `child_safety_cases`, and 3 SECURITY
  DEFINER functions (claim, advance, list_stale) for service_role.
- **Locks and backfill:** ACCESS EXCLUSIVE on `child_safety_cases` for the ALTER only; constant defaults are
  metadata-only; no row rewritten, no backfill.
- **Catalog check:** columns, CHECKs, function definitions, fixed search_path, and EXECUTE for service_role only.
- **D-066:** `SELECT ncmec_report_state, ncmec_environment, ncmec_report_id, ncmec_updated_at FROM
  child_safety_cases LIMIT 0` through the runtime identity. After the deploy, the portal case list reads them.
- **Rollback:** drops the 3 functions only; columns and every recorded state are kept.

**45, the Cloudflare notice intake.**
- **What it does:** the new table `cloudflare_notice_intakes` (RLS on, no policy, service_role SELECT only, writes
  only through the functions), a unique index per withhold episode, and 4 SECURITY DEFINER functions (`withhold_`,
  `begin_`, `advance_cloudflare_notice_v1`, `known_content_attempt_recorded_v1`).
- **Writes to existing tables:** only the object fence's own rows, when a notice runs.
- **Locks and backfill:** the new table, plus an advisory lock per object at run time; no backfill.
- **Catalog check:** table, RLS, grants (none for anon/authenticated; service_role SELECT only) and functions.
- **D-066 (new table):** `SELECT count(*) FROM public.cloudflare_notice_intakes` through the backend runtime
  identity: 0, no error. An admin catalog check does not satisfy D-066.
- **Rollback:** drops the functions; drops the table only when EMPTY (locked first), otherwise keeps it; every
  withhold and event stays.

**Order:** 43 → its verify → 44 → 45, each with its own sha, application, catalog and runtime receipt before the next.
No DROP, row delete, lossy type change or backfill. The pinned live preimages are taken at P0 step 4 (no historical
migration is replayed).

## 6. Deploy and verification sequence

1. **API:** `node infra/release/rel.mjs deploy R <P0 active prior id> 868614a3c9e0fd38f6a840324501eeb134aa8393`, the
   guarded GitHub-sourced method; the owner moves prod-pin, never the relay. Require:
   - SUCCESS;
   - `/health` deployedSha = R, all workers healthy (knownContent ready; `account_deletion` non-ok as above);
   - the variables fingerprint unchanged;
   - the served portal index/JS hashes equal the committed dist (`index-YnVuOEgf.js`).
2. **Web:** a deliberate owner-granted Vercel production deploy from exact R with the existing configuration and
   guards.
   - Verify the three hosts serve the new bundle.
   - `/privacy` shows `deletion-interim` and `cloudflare-edge-check`.
   - `/.well-known` files are unchanged (200 application/json, no redirect).
3. **L10 (SENSITIVE legal), after the web build:**
   - check both sha256, then `psql -X -v ON_ERROR_STOP=1 -f docs/reports/platform-sweep-2026-10/server/release-2-2-6/legal-r10-notice.sql`
     (`1315ee24…`).
   - **What it does:** inserts the two r10 documents (drift-checked); refuses unless the record is exactly the r9
     step-L state; repoints it to r10 with the SAME events, 31 days and 2026-12-02 (the notice is not restarted).
   - **Verify:** `GET /rora/main/legal/catalog` `upcoming` = `terms:2026-11-07.r10:061447ce159b0e4f` /
     `privacy:2026-11-07.r10:d9d31006a4682a3d` with the same dates; `/legal/upcoming` shows r10 with "Changes in
     this version".
   - **Rollback:** `legal-r10-notice.rollback.sql` (`bfd6e6bc…`) points back at r9 with the same events.
   - It activates nothing: `activationAllowed=false`, and activation is the 2 December grant. No user email.
4. **Smoke** (below); reverse only grant-owned test content.
5. **One deployment receipt** with every source, migration, deployment and rollback id. The owner confirms Backend
   live on R. The relay verifies read-only. Then both phones build and install this same R under fresh availability
   and preservation terms.

| Smoke | Required evidence (no real call, no child-safety material, no user email) |
|---|---|
| Health, legal | R served; workers healthy except the expected `account_deletion` review-pending; 357 bindings; the two notices and r10 upcoming as above |
| Call ring and history | On an existing owner thread (accounts 28/30): `GET /calls/incoming` answers `{available:true, calls:[]}` with no ringing call. Call history reads. No call is placed, joined, answered or hung up; no token minted |
| Polling cadence | From the new web build (and the phones once installed), read-only Railway HTTP logs, counts only: `calls/active`, `calls/history` and `calls/incoming` requests per minute per client against the S-10 baseline (iPhone 2.2.5: `calls/active` about 4/min, `calls/history` about 5/min). Report numbers; no IP or user agent |
| Deletion | The portal Deletion requests screen shows the review-pending items. Verifying them is the owner's own decision; the health job clears when they are verified. Search, profile and friend-request hiding for a held account is carried as fixture proof (no real account is put on hold) |
| Cloudflare notice | The portal action `/cloudflare-notice` loads for root and asks for the step-up. **Do not submit** (no notice exists). The intake table count stays 0 |
| NCMEC, PhotoDNA | Both report OFF in `/health` known-content describe; no `NCMEC_*` / `PHOTODNA_*` variable exists (names only) |

## 7. Switch-on runbooks (LATER, each its own owner decision; nothing here sets them)

**PhotoDNA** (licence rules bind; agents never handle SDK files, terms, test hashes or results):
1. The owner uploads their runtime bundle (hasher.mjs, the SDK's WebAssembly files, selfcheck.jpg) to the private
   `photodna-runtime` bucket.
2. Locally, `node backend-logic/scripts/photodna-pins.mjs <folder>` prints `PHOTODNA_RUNTIME_PINS`.
3. Set the three variables `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT` and `PHOTODNA_RUNTIME_PINS` together in
   Railway.
4. After the restart, `/health` known-content must show photodna `ready` (the self-check passed). `not_ready` holds
   image uploads; remove the variables to switch off.
5. Publish the staged PhotoDNA notice with a web deploy (wording in `legal-226.md`: "Rora uses PhotoDNA technology
   licensed by Microsoft at no cost…"). It is not in the catalog now.

**NCMEC CyberTipline automated reporting** (unverified against NCMEC):
1. **Test credentials first.** Set `NCMEC_CYBERTIP_USERNAME`, `_PASSWORD` and `_ENVIRONMENT=test`. Follow NCMEC's
   onboarding for the test environment, and validate the XML against `GET /xsd`.
2. **Before production credentials,** publish the PS-LEGAL-WEB-114 correction notice: the reporter files
   automatically and uploads the file (staged text in `legal-226.md`).
3. **Production:** `_ENVIRONMENT=production`. A partial or invalid configuration stays manual. The owner alert states
   each case's real report state.

## 8. Explicit rollback order

1. **Stop further release actions.** Capture in-flight notice intakes and report claims (read-only); delete nothing.
2. **L10 first** (if applied): `legal-r10-notice.rollback.sql` (`bfd6e6bc…`), so the served upcoming record points at
   r9 again. An older API or web build lacks r10, and would otherwise show no upcoming pair.
3. **Web:** promote P0's production deployment (expected `dpl_9bKbUgsG…`).
4. **API:** roll back to P0's active deployment (expected `e0edeccd…` on `868614a3`) through the guarded path. Verify
   health and source. The worker is unchanged. The old API does not use 43–45, and the migrations are additive, so
   they can stay.
5. **SQL only if reverting schema,** sha-checked, in order **45 → 44 → 43**:
   - 45 drops its functions and drops the table only if empty;
   - 44 drops its functions and keeps the columns and states;
   - 43 removes the bucket only if empty (no object, no unfinished upload), through the trigger's opt-in.

   Verify the catalog after each. Everything recorded is kept; never DROP or erase data.
6. **Reconcile prod-pin** under the owner. Phones: separate instructions if needed; no uninstall, data clearing or
   user email.

## 9. Old-client compatibility

The installed phones run 2.2.5 until the post-release install.

**Additive changes:**
- `/calls/incoming` (new);
- the optional `video` on `createCall`;
- the 400 on `/verses/event` (the client's events are fire-and-forget).

**Answers that may now differ:**
- 404 for held accounts in search, profile and friend requests;
- 503 on an unreadable hold in `/pullUser`, handled as a generic lookup failure.

**Other:**
- **Portal:** the new screens ship with the API's dist.
- **Legal:** the web carries the catalog; the API serves the notice record.
- **Deletion health:** non-ok until the owner verifies, which is expected.

Nothing requires a client data reset.

PS-3.06, PS-3.11, PS-3.19 and PS-4.02 remain in progress. Implemented, reviewed, live-verified and owner-accepted
states are kept separate. MAIN UI TOUCHED: none authored at assembly (the client's approved changes are exactly
android's final source). SWEEP-SOCIAL ledger delta 0. Skills used: none applicable.

## 10. History

- **Revision 1** (R `72e9a81484bae10470af3b4e66e1ee09fc643559`, #2187): the owner's grant session **stopped in P0,
  7 Nov 2026 22:02–22:03Z, with nothing applied or deployed**. Two blockers:
  1. Railway answered Not Authorized: the CLI access token had expired at 12:48:04Z.
  2. Migration 43's verify `babab905` and rollback `cba3dd0e` are refused by live storage's statement-level
     delete-protection triggers. The session proved this on a disposable replica, and 43 was deliberately not applied.

  The receipt stayed local in the operator checkout (`release-2-2-6-application.md`). CI on that R was 10/10 green,
  source integrity was 54/54 and the prerequisite catalog was 28/28; all of that is point-in-time and must be re-read.
- **Fix:** PS-SAFE-DB-116 (`1526317c`, the two-mode verify and the opt-in rollback; iMac changes-required #2192:
  PS-SEC-DB-763), then `1d81fa09` (the full role closure; iMac PASS #2196).
- **Revision 2** (this proposal): R re-assembled on the same branch by fast-forward. The product delta over
  revision 1 is exactly the 43 verify, rollback, proof and fixtures. The owner refreshed the Railway CLI login
  (coordinator, 7 Nov).

