# PLATFORM-SWEEP release 2.2.6 application receipt

Release commit R2.2.6: **`72e9a81484bae10470af3b4e66e1ee09fc643559`** on `server/platform-sweep-226-r` (release-source #2187).
Owner-granted direct operator session, rora-Server, 7 November 2026. Operator checkout:
`/home/iamnaym0ri/rora-ps-release22/wt`. Exact Git archive: `/home/iamnaym0ri/rora-ps-release226/src`.

## Status — STOPPED IN P0, 7 November 2026, 22:03 UTC. Nothing applied or deployed.

Two separate blockers. **No production write of any kind occurred:** no migration, verify script, deployment,
L10, smoke session or social action, `prod-pin` move, receipt push, or variable read or change.

| # | Blocker | Kind | What unblocks it |
|---|---|---|---|
| 1 | **Railway answered `Not Authorized`** to `rel.mjs rail`, `envnames` and `dep` (21:51:42Z, again 22:02:20Z). The CLI login's access token expired at **2026-11-07T12:48:04Z**; the stored refresh token was not used (the grant reserves a Railway refresh for the owner). | Auth stop rule | Owner refreshes the Railway CLI login |
| 2 | **Migration 43's mandatory verify script cannot pass on live storage as written.** Live `storage.objects` and `storage.buckets` carry Supabase's statement-level `BEFORE DELETE` triggers `protect_objects_delete` / `protect_buckets_delete` → `storage.protect_delete()`, which raise SQLSTATE 42501 *"Direct deletion from storage tables is not allowed"* unless `storage.allow_delete_query='true'`. The verify script's anon `DELETE` probe is not inside an exception handler, so it aborts before `migration_43_verify_passed`. The 43 SQL rollback (`DELETE FROM storage.buckets`) is refused by the same trigger. **Proven on disposable postgres:17** (below). | P0 mismatch: the grant's "must raise `migration_43_verify_passed`; any other result: stop" is predictably unmet | Owner decision (options below). Needs reviewed SQL changes or other SQL, which this grant does not authorise. |

Blocker 2 was found **before** migration 43 was applied, so migration 43 was deliberately **not applied**. If it had
been, the session would have stopped with 43 in place and its planned SQL rollback refused.

## Completed P0 checks (read-only)

| Check | Result | Evidence |
|---|---|---|
| SSH agent | ED25519 identity listed; fetch succeeded | — |
| Fetch | `origin/server/platform-sweep-226-r` = R exactly (nothing above R); `origin/prod-pin` = `868614a3c9e0fd38f6a840324501eeb134aa8393`; iOS commit `2578550d` fetched by SHA for the tree check | — |
| **CI on exact R** | **10/10 required jobs success**, Legal Artifact Integrity included. Runs: Baseline **42417009840**, Secret Scan **42417009736**, Backend Suites **42417009873** | `p0/ci.json` |
| `/health` | 200 / ok, deployedSha `868614a3`, 19 workers all ok; Supabase, sessionStore, Redis healthy | `p0/health-before.json` |
| G-0 / version | 3 protected paths: direct 403 `origin_not_allowed`, Cloudflare 200; direct and Cloudflare health 200 on `868614a3`; iOS and Android version floors null, `updateRequired=false` | `p0/transport-before.json` |
| Web (rollback target) | `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU` READY production on `9f9cb210`, the production target and alias of `rorasocial.com`, `app.` and `www.` | `p0/web-before.json` |
| **Source integrity** | **54/54 passed**: R → `18b689d1` → `16d75ba3` → `afe55ad9` → client `6e479c01`, one parent each; R is docs-only over `18b689d1`; client → `18b689d1` delta is exactly the 10 release files; `backend-logic` (except dist), `rora-admin-portal`, `infra`, `.github`, `embed-worker`, `scripts`, `rora-landing`, `rora-waitlist` equal server-source `42eb6073`; `shared` differs only by `requirements.reviewedFinalDocuments` false → true; `rora-frontend` (except ios) and android equal client-source; `rora-frontend/ios` tree `1b393de7` equals `2578550d`; `embed-worker` equals live (no worker deploy); the 3 lockfiles equal live; the portal dist `index-YnVuOEgf.js` `0d401a05…`, CSS `16fb74f3…`, `index.html` `a282916e…`; the 3 Vercel guards false | `p0/source-integrity.json` |
| **Migration / L10 hashes** | All 9 match the proposal and grant in both the export and git: 43 `6dbad947…`, verify `babab905…`, rollback `cba3dd0e…`; 44 `dcd7c7a6…` / `effb65f3…`; 45 `ea0750fe…` / `8c35c5d0…`; L10 `1315ee24…` / `bfd6e6bc…`. No other 2026-11-07 file, nothing numbered above 45 | `p0/source-integrity.json` |
| **Legal** | `assertLegalArtifactIntegrity` passes; **357 bindings**; `activationAllowed=false`; effective 2026-12-02; `reviewedFinalDocuments=true`; exactly the 4 expected pre-activation issues | `p0/source-integrity.json` |
| **Prerequisite catalog** | **28/28 passed** (below) | `p0/catalog.json` |
| Tools | All 36 + 11 published 2.2.5 tool hashes matched before reuse; `rel.mjs` `83ab9619…` unchanged since live. Retargets recorded | `tool-hashes.json` |

### Prerequisite catalog (REPEATABLE READ READ ONLY, rolled back)

Public-schema catalog reads ran as **`rora_audit_ro`**. That role has no `storage` schema usage and no SELECT on the
target tables, as probed. Storage reads and count-only row reads therefore ran on the operator connection
(`postgres`: not superuser, BYPASSRLS), also READ ONLY. No foreign locks on any target relation.

- **43:** `storage.buckets` / `storage.objects` present; no `photodna-runtime` bucket or objects; **zero** `storage.objects` policies, so the migration's text guard passes; `postgres` holds INSERT on both tables and is a member of anon, authenticated and service_role. Every NOT NULL storage column has a default.
- **44:** `child_safety_cases` has no `ncmec_*` column; every column the new functions reference exists; `case_reference` is keyed; every state value the functions use is allowed by the live CHECKs; RLS on, no policy, no trigger; **2 rows, both `not_reported`**.
- **45:** `media_object_withholds` (PK `(bucket, object_key)`), `media_object_withhold_events` (event CHECK allows `withheld`), `enqueue_media_invalidation_v1()`, and both known-content tables (with `evidence_id`) present; `cloudflare_notice_intakes` absent. **None of the 7 new functions (44's three, 45's four) exists yet**, so 44 and 45 only create, and their rollbacks drop only what they added.
- **L10:** `legal_upcoming_notice` is exactly the r9 step-L state: r9 pair, `/legal/upcoming`, 31 days, published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02; no r10 document yet.
- **Deletion:** `account_deletion_verifications` = 2 completed items in state `pending` (unverified), matching the proposal's expected 2.

## Blocker 2 in detail: the migration 43 verify script on live storage

**Live facts** (`p0/catalog.json`, operator storage reads):
- triggers `protect_buckets_delete` (BEFORE DELETE ON `storage.buckets`, FOR EACH STATEMENT) and `protect_objects_delete` (BEFORE DELETE ON `storage.objects`, FOR EACH STATEMENT), both calling `storage.protect_delete()`;
- that function raises `ERRCODE 42501` unless `storage.allow_delete_query='true'`, and the setting is unset;
- anon and authenticated hold DELETE on `storage.objects`, so the statement trigger fires even though RLS (zero policies) would filter every row.

**Why the repo proof passed:** `backend-logic/tests/photoDnaRuntimeBucket.pgproof.mjs` models `storage` without these triggers.

**Disposable proof** (`p0/proof43-disposable.txt`, `p0/proof43-replica.sql`): postgres:17.11, no published port. A
replica of the live storage shape (exact columns and defaults, RLS on with zero policies, API grants, the exact live
trigger function bodies) and an operator role modelling `postgres`. The **unedited** R2.2.6 files ran with
`psql -X -v ON_ERROR_STOP=1 -f`:

| Step | Live-shape replica (with protect triggers) | Control (same, triggers removed) |
|---|---|---|
| 43 forward `6dbad947` | exit 0; bucket created | exit 0; bucket created |
| 43 verify `babab905` | **exit 3** at the anon `DELETE`: *Direct deletion from storage tables is not allowed* (42501). **No `migration_43_verify_passed`.** Nothing persists | exit 0, **`NOTICE: migration_43_verify_passed`**, ROLLBACK |
| 43 rollback `cba3dd0e` | **exit 3**, same trigger; bucket kept | exit 0; bucket removed |

The trigger is the only difference. The refusal is not a security exposure: the delete is refused. But the verify
script reports it as a failure, and the grant requires its exact pass notice.

**What each rollback would do on live today** (none run):
- **43:** refused by `protect_buckets_delete`; an empty private bucket would remain. It is inert while PhotoDNA is OFF. Removing it would need the Storage API (service role) or a reviewed rollback that sets `storage.allow_delete_query` locally.
- **44:** drops its 3 functions; columns and states kept.
- **45:** drops its 4 functions; drops the intake table only if empty.
- **L10:** points the notice back at r9 with the same events.

**Options for the owner** (none is authorised by this grant):
1. **Recommended:** have the server track correct the 43 verify script and rollback for the live storage triggers, and re-prove them on a replica that includes the triggers (`p0/proof43-replica.sql` can serve). Possible changes include catching 42501 on the API-role DELETE probe, or proving the RLS outcome with `SET LOCAL storage.allow_delete_query='true'` inside the rolled-back verify; and setting the same flag locally inside the rollback after its emptiness check. Then hand over new hashes, a new release commit and CI, and a new grant.
2. Approve a specific one-off amended verify for this session. That is other SQL outside the pinned hashes; less clean.
3. Any re-ordering, such as 44/45 and the API without 43, departs from the grant's fixed order and needs explicit owner instruction.

## Not performed

| Item | State |
|---|---|
| Railway reads: active/prior deployment, `canRollback`, trigger, variable fingerprint, variable names (PhotoDNA/NCMEC absence) | **Not established** (Not Authorized). The refusals are in `p0/rail-before.json`, `p0/envnames.json`, `p0/prior.json` |
| Restore point (step 2) | Not read. It must be read fresh immediately before migration 43 on resumption |
| Migrations 43, 44, 45; 43 verify; D-066 | **NOT APPLIED / not run** |
| API, worker, web deployments | Not performed. The worker is unchanged by R anyway |
| L10 | Not applied; the notice record remains r9 |
| Smoke, social ledger | Not started; ledger delta 0; no test session created |
| PhotoDNA and NCMEC runbooks (step 6) | Present in the proposal, section 7; not run |
| `prod-pin` | Unchanged at `868614a3c9e0fd38f6a840324501eeb134aa8393`; no push |
| This receipt | **Local and uncommitted**, as in the 2.2.5 stop receipts; not pushed |

## Local actions taken (operator files only)

- Created local branch `server/platform-sweep-226-r` tracking origin at R. Previously the checkout was on `server/platform-sweep-225-del-r`. No commit.
- Created the export `~/rora-ps-release226/src` with `git archive R`, excluding the six `docs/parking*` paths, which were never opened. 44,432 files, equal to R minus parking.
- The Vercel CLI login (token expired 2026-11-06T15:51:25Z) renewed itself through its refresh token via the cached CLI's `whoami` (vercel 62.1.0), as the grant allows. No other Vercel call beyond the read-only web state.
- Ran disposable postgres:17 containers for the 43 proof; all stopped and removed.
- The two pre-existing untracked helper files under `release-2-2-5-deletion/` were preserved untouched.

No production variable, secret, product code, backup, legal activation, other service, relay checkout or service,
phone, real call or user email was touched. **2.2.6 is not live; do not confirm the backend-live gate.**

## Resumption

When the owner has refreshed Railway and decided on blocker 2, a fresh P0 is required. That means CI on whatever
commit is then approved, the Railway reads, the restore point, and the prerequisite catalog again (it is
point-in-time) before migration 43.
