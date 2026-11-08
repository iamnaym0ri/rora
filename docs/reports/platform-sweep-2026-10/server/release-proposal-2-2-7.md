# Release 2.2.7: combined source and owner grant proposal

PLATFORM-SWEEP r4, round 2.2.7 (the MVP round). `server-assemble` / `server-mw7pg5m5-kowt6`, on the coordinator's
approval after the iMac's PASS #2260, android's client-source #2261 and the server's ios-review PASS #2215. The first
attempt was interrupted after building the product commit and before any push. This retry re-verified that commit,
reran every check and pushed nothing else.

**Nothing in this turn is deployed, applied to production, activated or installed.** R is the exact release-source
SHA in the structured handoff: the head of `server/platform-sweep-227-r`. Only server documentation sits above the
product commit `7adcd67c56458fe8b0fc930dbcedd94287b40995`.

## 1. Exact assembly and review boundary

| Input | Exact SHA | Review |
|---|---|---|
| Live R2.2.6, prod-pin, required ancestor | `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9` | `/health` deployedSha read 2026-11-08 18:54:54Z (ok, 19 workers) |
| Final server-source | `4204a891255fbe369eaf43c52a6c46fc210389a1` | iMac PASS #2260: the delta of `cb5ddce5` (PASS #2254) under the coordinator's 2.2.7 CI disposition. Earlier passes carry: `3bbac40d` #2234 (769), `bdb7840f` #2241 (492 and migration 47), `04d43b91` (767, 768, 124), `0bbc5f51` (487, 123, 490), `97472765` (117, 120, 122) |
| Final client-source | `5a0615840fdc2e9ce0605ba97aa50f62b9d56173` | android #2261: **all 10 required hosted jobs green on that exact head**; coordinator lean review PASS. It already contains the server-source and live R2.2.6 |
| iOS native | `ba8ca5cab5db41c1da5a667a869930090ed8da57` | server ios-review PASS #2215 (766) |

**Commits above the client-source** (git plumbing; the checkout is never touched):

| Commit | What | Bytes |
|---|---|---|
| `7adcd67c56458fe8b0fc930dbcedd94287b40995` | iOS native 766 by path from `ba8ca5ca` | one file, `rora-frontend/ios/App/App/RoraCallDevice.swift`, `fbb300d1` → `e67322fa`. The client-source carries exactly the iOS source's base blob `fbb300d1` |
| R (the handoff SHA) | this proposal, the assembly evidence and the context file | docs only |

**Why by path, not a merge:** a real merge of `ba8ca5ca` conflicts on that one file, because the merge base predates both
sides. It would also bring 342 iMac report files and the iOS branch's history into R. As in 2.2.6, the reviewed native
delta is applied by path. The iMac's reports reach `main` at the seal, when the final `ios/platform-sweep` head is
merged.

**Trees** (`evidence/release-2-2-7-assembly/assembly-inputs.json`):
- `backend-logic` (including `priv-portal-dist`), `shared`, `embed-worker`, `infra`, `.github`, `scripts`,
  `rora-admin-portal` and `supabase` equal the server-source `4204a891`.
- The whole tree equals the client-source except that one Swift file. `rora-frontend/ios` equals the iOS source
  exactly; Android native equals the client-source.
- R contains `f8b758bf`, `4204a891` and `5a061584`, so prod-pin and `server/platform-sweep-227-r` (at `4204a891`)
  both fast-forward to R. No force push, no `main` or prod-pin push. The three Vercel automatic-deployment guards stay
  false.

**The portal:** `rora-admin-portal` and `backend-logic/priv-portal-dist` equal live, so there is no portal rebuild.

**Dependencies and variables:** the lockfiles of `backend-logic`, `rora-frontend`, `rora-admin-portal` and the worker's
`requirements.txt` equal live. There is **no dependency change, and no variable is set or changed**. No threshold is a
variable. PhotoDNA and NCMEC stay OFF.

## 2. What ships

**Server** (`round-227.md` §1–12):
- **117:** Aesthetic image posts publish again (the staged create is no longer misrouted into the text receipt).
- **120:** a feed event for a `local:` id answers 400.
- **Verse Logs (122, 487, 123, 767, 768, 769):** the owner sees generic entries for refused, failed and removed posts.
  - Owner-only reads, a post-outcomes filter and a keyset cursor.
  - Once-only and every removal path are guaranteed by **migration 46**.
  - "Failed" is never logged for a committed retry.
- **490:** the call cards carry the call's original `video` intent, and join refusals carry codes.
- **492:** the author's exact receipt for a lost staged create (the post that consumed each file), through **migration
  47**. The contract `composer-stage-2026-11-01.3` is additive.
- **124 (owner decision 8 Nov), EMBED WORKER:** the default SafeSearch mapping becomes `sfw-2026-11-08.1`. Only adult
  or violence VERY_LIKELY refuses; nothing is held or refused on a lower likelihood; racy never acts. A missing or
  UNKNOWN dimension stays review. Known-content and child-safety rules are unchanged. The launch mapping stays
  resolvable for results and policies that name it.

**Client:** android's round 485–496: call intent and unity audio, owned prompts, fitting incoming text, direct in-app
Answer, the staged Aesthetic payload, the posting island and recovery guard, local-id guards, the Verse Logs reader
`.3`, and the 496 build-SHA lookup.

**iOS native:** 766, the call audio refusal when the app is not active.

**Register:** server 117, 120, 122, 123, 124; the iMac's 767, 768 and 769; android's 485–496. All are fixed-unverified on
source, disposable PostgreSQL and fixtures. None is live-verified yet.

## 3. Local checks on R's exact trees (`evidence/release-2-2-7-assembly/local-checks.json`)

- **Whole backend vitest** on the product tree (`7adcd67c`, `git archive` export, CI placeholder environment):
  **4825/4825**, 310 files.
- **Security Node Suites**, run as the workflow does: `infra/release/ciGate.test.mjs` 11/11, and **all 33** proofs on
  disposable `postgres:17` on the same export (`security-node-chain-R.txt`). These include `versePostOutcomeOnce` and
  `composerStageConsumers` (migrations 46 and 47).
- **Web:** `vite build` of `rora-frontend` passes (`check_go client-build-check` go; output in /tmp, nothing
  committed). The Command Panel freeze passes **9813/9813**.
- **Worker:** the CI worker proofs pass 7/7, including `media_policy_contract` 23/23.
- **Legal:**
  - `assertLegalArtifactIntegrity` passes with 357 bindings;
  - `activationAllowed=false`, `reviewedFinalDocuments=true`;
  - `checkLegalRelease` shows exactly the 4 pre-activation issues, with no source mismatch.
  - There is no legal document step in this release.
- **Hashes:** the 6 migration files and the worker mapping equal the table in section 5 (`migration-hashes.txt`).
- **Hosted CI** must pass EVERY required job on R itself, with no exception (the server-only CI dispositions do not
  apply to R). The push of R starts it; P0 checks it with `rel.mjs ci R`.

## 4. P0: the owner's direct session, after a one-time grant

1. **Pin R** to the handoff SHA.
   - Verify every input and tree, the 357 bindings, `activationAllowed=false` and the docs-only delta over
     `7adcd67c`.
   - `node infra/release/rel.mjs ci R`: every required job successful on exactly R. No override, exception, skipped or
     missing required check. Hand rel.mjs the read-only GitHub token at use; never print it.
2. **API** (`node infra/release/rel.mjs rail` and `dep`):
   - the active API deployment is expected to be **`bb003461`** on `f8b758bf`, the rollback target (receipt-carried;
     re-read the full id now and require canRollback=true);
   - exactly the one prod-pin trigger;
   - prod-pin = `f8b758bf`;
   - record the variable fingerprint.
   - If live differs, stop and reconcile before any write. Never use the Railway dashboard Deploy. Never redeploy
     `446995f5`, `79b56524` or `4d2327da`.
3. **Worker and web:**
   - Record the active worker deployment, expected **`577d7bc1`** on `9f9cb210`: the worker rollback target. This
     release deploys the worker (section 6).
   - Record the web production deployment on rorasocial.com, app. and www., expected
     **`dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`**: the web rollback target.
   - Record the latest verified backup and restore receipt, read fresh immediately before migration 46.
4. **Prerequisite reads,** with `rora_audit_ro`, `BEGIN TRANSACTION READ ONLY`, names and counts only, every query
   recorded. They repeat `evidence/round-227/m46-and-moderation-catalog.mjs` and `m47-catalog.mjs`. Expected on
   8 Nov:
   - no `verse_owner_audit_post_%` index and no `verse_post_outcome%` function or trigger;
   - `moderation_subject_state` has exactly `media_cache_invalidation`, `media_safety_release_guard` and
     `reader_work_file_release_guard`;
   - `composer_stage_consumers` exists with RLS on and no API-role SELECT;
   - `media_upload_stages.request_key` is unique;
   - no `composer_stage_consumer_v1`;
   - PG 17.
5. **M-1, the moderation policy pin** (owner session; read-only):
   ```sql
   BEGIN TRANSACTION READ ONLY;
   SELECT count(*) FILTER (WHERE is_active) AS active,
          count(*) FILTER (WHERE is_active AND policy_config->'mediaSafety' ? 'mappingVersion') AS active_pinned,
          max(policy_config->'mediaSafety'->>'mappingVersion') FILTER (WHERE is_active) AS active_mapping
     FROM public.moderation_policy_versions;
   ROLLBACK;
   ```
   Record the result. It decides section 6 step 2.

## 5. Migrations, in order, BEFORE the worker and the API

Apply with the sha-checked method (`tools/apply.sh <NN> <sha256>`, i.e. `psql -X -v ON_ERROR_STOP=1 -f <file>` exactly
as written; each file is one transaction with `lock_timeout 5s`). Stop before any deploy on any failure. Both are
pre-approved and SENSITIVE, proven on disposable PostgreSQL 17, and never applied yet.

| File (`backend-logic/scripts/sql/`) | sha256 |
|---|---|
| `PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.sql` | `f68c8987b08fc5166bcf1a006b5512597ef8bc6b1713c379dddc2aad9300f089` |
| `…_46_verse_post_outcome_once.verify.sql` (read-only, fail-closed; PS-SEC-DB-769) | `9a900d6fa6fdb54df1cf6263feaabebe1fd4aaf137770a82f2e58fdb8b567264` |
| `…_46_verse_post_outcome_once.rollback.sql` | `b5a602dd15fecb7cf50f773976072cf0fff5370241c70e5e6d1a2e53dfa48216` |
| `PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.sql` | `9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6` |
| `…_47_composer_stage_consumer_read.verify.sql` (read-only, fail-closed) | `03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38` |
| `…_47_composer_stage_consumer_read.rollback.sql` | `17e9b1b078c2798bb80ca9949b2e5abeb6fcfbff3aa501325f239457e50ddea6` |

**46: Verse Logs once-only, on every removal path.**
- **What it does:**
  - two partial unique indexes on `verse_owner_audit_events`: one `verse.post.removed` entry per (Verse, post); one
    refused or failed entry per (Verse, outcome, author operation);
  - an AFTER trigger `verse_post_outcome_removed` on `moderation_subject_state` (INSERT, UPDATE OF
    `visibility_state`), which records a post becoming `removed` with the generic summary. Its function is SECURITY
    DEFINER, with a fixed search_path and no PUBLIC EXECUTE. Any failure is a WARNING, so it never blocks a removal.
- **Writes to existing tables:** only new owner-log rows when a post is removed. No existing row is rewritten; no
  column, RLS or grant changes. No existing row is in the indexes' scope (the `verse.post.*` entries were never
  deployed).
- **Locks and backfill:** SHARE on the owner log while the indexes build (about 1,000 rows); SHARE ROW EXCLUSIVE on
  `moderation_subject_state` for CREATE TRIGGER. No backfill.
- **Then the verify script** (`9a900d6f`): it must end with the notice **`migration_46_verify_passed`** and its own
  ROLLBACK. It checks that both indexes are on the owner log (by `indrelid`) with their exact definitions, the trigger,
  and the function settings. A NULL or missing setting fails.
- **D-066 (no new table):** through the backend's runtime identity (`SET LOCAL ROLE service_role` in a READ ONLY
  transaction), `SELECT count(*) FROM public.verse_owner_audit_events WHERE action_type LIKE 'verse.post.%'` answers
  without error (expected 0).
- **Rollback** (`b5a602dd`): lock-first; drops the trigger, its function and both indexes. Every owner-log row stays.

**47: the author's staged-create receipt.**
- **What it does:** one function, `composer_stage_consumer_v1(p_owner bigint, p_request_keys text[])`: STABLE,
  SECURITY DEFINER, pinned search_path. It returns the consuming parent of the caller's own stages (1–6 keys), with
  EXECUTE for `service_role` only.
- **Writes and locks:** no table, column, RLS or table-grant change; no row written; no backfill; catalog locks only.
- **Then the verify script** (`03eb24eb`): it must end with **`migration_47_verify_passed`**. It checks a STABLE
  set-returning definer function, exactly one setting `search_path=pg_catalog, public`, EXECUTE for `service_role`
  only, and that the consumer table is still private.
- **D-066:** through the runtime identity (READ ONLY, `SET LOCAL ROLE service_role`),
  `SELECT * FROM public.composer_stage_consumer_v1(30, ARRAY['receipt-probe-not-a-key'])` answers 0 rows without error.
- **Rollback** (`17e9b1b0`): drops the function only. The API then answers the `.2` stage status, which is still safe.

**Order:** 46 → its verify → 47 → its verify, each with its own sha, application, catalog and runtime receipt before
the next. No DROP of data, row delete, lossy type change or backfill. No historical migration is replayed.

## 6. Deploy and verification sequence

1. **Worker:** deploy the exact R embed worker through the existing owner-operated GitHub SHA method (as 2.2.5). Then:
   - record the deployment, source and health;
   - check the authenticated capability report (owner session) shows mapping `sfw-2026-11-08.1`, unless M-1 shows the
     active policy pins the launch mapping;
   - no worker environment change;
   - do not deploy the worker and the API concurrently.
2. **M-1 follow-up:**
   - If `active_mapping` is NULL, the new default applies now; no write.
   - If it is `sfw-2026-10-06.1`, the owner decides this one production write (rollback: the same statement with the
     versions swapped):
     ```sql
     UPDATE public.moderation_policy_versions
        SET policy_config = jsonb_set(policy_config, '{mediaSafety,mappingVersion}', '"sfw-2026-11-08.1"')
      WHERE is_active AND policy_config->'mediaSafety'->>'mappingVersion' = 'sfw-2026-10-06.1'
     RETURNING id, version;
     ```
     Expect exactly 1 row.
3. **API:** `node infra/release/rel.mjs deploy R <P0 active prior id> f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`, the
   guarded GitHub-sourced method; the owner moves prod-pin, never the relay. Require:
   - SUCCESS;
   - `/health` deployedSha = R and all workers healthy (`account_deletion` stays non-ok while review-pending, as in
     2.2.6);
   - the variables fingerprint unchanged;
   - the served portal index/JS hashes equal the committed dist (unchanged from live).
4. **Web:** a deliberate owner-granted Vercel production deploy from exact R, with the existing configuration and
   guards. Verify that the three hosts serve the new bundle and that `/.well-known` is unchanged.
5. **M-2, held images** (owner session; read-only):
   ```sql
   SELECT hold_reason, count(*) FROM public.media_admissions WHERE state = 'awaiting_review' GROUP BY 1;
   ```
   - Rows with `adult_policy_violation` or `violent_imagery` are likelihood holds that the new rule would publish. The
     owner releases them only by their own decision, in the portal review queue (Clear).
   - Items already refused under the launch mapping are not re-judged automatically.
   - Expected on 8 Nov: 4 admissions awaiting review in total.
6. **Smoke** (below). Reverse only grant-owned test content.
7. **One deployment receipt** with every source, migration, deployment and rollback id. The owner confirms Backend live
   on R. The relay verifies read-only. Then both phones build and install this same R under fresh availability and
   preservation terms.

| Smoke | Required evidence (benign generated images only; no real call, no child-safety material, no user email) |
|---|---|
| Health, legal | R served, workers healthy except the expected review-pending; 357 bindings; `activationAllowed=false` |
| Aesthetic posting (117, 492) | Account 30 (or 28) posts 2 benign generated images to an existing owner Aesthetic Verse with a `[sweep-test]` caption: create 200 and one post with both images. Each slot's stage status names that post (`consumer.state: post`). The post is then deleted by its author (reversed) |
| Verse Logs (122, 46) | On the owner's own Verse, `GET /verses/:id/admin/audit?kind=post_outcomes` answers `available: true`. No refusal is provoked. The migration 46 runtime read is as in section 5 |
| Calls (490) | `GET /calls/incoming` `{available:true, calls:[]}`; no call is placed, joined or answered |
| Moderation (124) | The worker capability report shows the mapping. M-1 and M-2 are recorded |
| NCMEC, PhotoDNA | Both report OFF in `/health` known-content describe; no `NCMEC_*` / `PHOTODNA_*` variable exists (names only) |

## 7. Switch-on runbooks

Unchanged from release 2.2.6 §7: PhotoDNA and NCMEC automated reporting stay OFF. Each is its own later owner
decision. Nothing in this release sets them.

## 8. Explicit rollback order

1. **Stop further release actions.** Capture state read-only; delete nothing.
2. **Web:** promote P0's production deployment (expected `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`).
3. **API:** roll back to P0's active deployment (expected `bb003461` on `f8b758bf`) through the guarded path, and verify
   health and source.
4. **Worker:** roll back to P0's worker (expected `577d7bc1`). If M-1 changed the policy pin, set it back first (the
   swapped statement).
5. **SQL only if reverting schema,** sha-checked, in order **47 → 46**:
   - 47 drops its function;
   - 46 drops its trigger, function and indexes, and keeps every owner-log row.

   The old API uses neither, and both migrations are additive, so they can stay. Verify the catalog after each. Never
   DROP or erase data.
6. **Reconcile prod-pin** under the owner. Phones: separate instructions if needed; no uninstall, data clearing or
   user email.

## 9. Old-client compatibility

The installed phones run 2.2.6 until the post-release install.

**Additive changes:**
- `video` on the call state and history cards;
- `code` on the join refusals;
- `kind` and `cursor` on the owner audit read;
- `consumer` on the post-stage status.

**Answers that may differ:**
- A feed event for a non-integer post id answers 400 (events are fire-and-forget).
- A consumed post stage past its window answers 200 `consumed` instead of 410.
- An old client's Verse Logs page lists the new generic entries like any other entry.

**Other:**
- Aesthetic image posts publish again for every client.
- The worker mapping change applies to every client's uploads.

Nothing requires a client data reset.

PS-3.11, PS-3.25 and PS-3.26 remain in progress. Implemented, reviewed, live-verified and owner-accepted states are
kept separate. MAIN UI TOUCHED: none authored at assembly (the client's approved changes are exactly android's final
source). SWEEP-SOCIAL ledger delta 0. Skills used: none.
