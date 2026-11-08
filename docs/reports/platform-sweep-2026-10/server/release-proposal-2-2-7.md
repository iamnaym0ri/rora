# Release 2.2.7: combined source and owner grant proposal (second re-assembly: final additions and the video rule)

PLATFORM-SWEEP r4, round 2.2.7 (the MVP round). `server-assemble` / `server-mw89jfaz-bp8me` built release-source
`0265966a` (#2279). This second re-assembly, `server-assemble` / `server-mw8bjw1y-totbk`, follows the iMac's PASS #2289
on server-source `7aa8fb40` and the coordinator's lean review PASS. It supersedes `54b3f268` (#2264) and `0265966a`
(#2279).

The owner's final 2.2.7 decisions are all in:
- the moderation mapping `sfw-2026-11-08.2` (#2265), with the iMac's worker rounds (#2269, #2273, #2277);
- the one-line incoming call island;
- **V-1** (8 Nov 20:40Z): videos follow the image rule after layer one, with the iMac's rounds #2285 and #2289.

**Nothing in this turn is deployed, applied to production, activated or installed.** R is the exact release-source
SHA in the structured handoff: the head of `server/platform-sweep-227-r`. The product is exactly
`7aa8fb40e61fa75cc2f15a431712762befeb0f30`; only server documentation sits above it.

## 1. Exact assembly and review boundary

| Input | Exact SHA | Review |
|---|---|---|
| Live R2.2.6, prod-pin, required ancestor | `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9` | `/health` deployedSha read 2026-11-08 18:54:54Z (ok, 19 workers) |
| First 2.2.7 release-source (base of the additions) | `54b3f2682b84de02ed75f6e173a28b24e105e8c8` | assembled and checked in #2264: server-source `4204a891` (iMac PASS #2260) + android client-source `5a061584` (#2261, all 10 jobs green) + iOS 766 by path from `ba8ca5ca` (server ios-review PASS #2215), as product `7adcd67c` |
| Final server-source = the product | `7aa8fb40e61fa75cc2f15a431712762befeb0f30` | iMac PASS #2289 (exact delta of `2548eb28`; earlier rounds #2285 on `2548eb28`, #2277 on `a40fa619`, #2273, #2269); the iMac read all 10 required hosted jobs green on `7aa8fb40` (evaluateCi=true); coordinator lean review PASS |

**Commits from `54b3f268` to the product** (fast-forward only, on `server/platform-sweep-227-r`):

| Commit | What |
|---|---|
| `2785748f` | moderation mapping `sfw-2026-11-08.2` (PS-SAFE-WORKER-125), embed worker + the `rora_embed_worker.py` binding |
| `4e4d2c90` | the one-line incoming call island (PS-FUNC-WEB-126): `IncomingCallIsland.jsx`, its CSS, one test fixture |
| `4aeb6b01` | docs |
| `8358469a` | iMac #2269: 770 (a returned refusal survives another frame's failure) and 771 (malformed per-image errors), worker |
| `a40fa619` | iMac #2273: 770 residual (annotations beside an error or in a miscounted response) and 772 (every failure counts, in the coordinator's precedence), worker |
| `0265966a` | docs (the first re-assembly, #2279) |
| `2548eb28` | owner decision V-1: videos follow the image rule after layer one (PS-SAFE-WORKER-127) and the sampler keeps every returned answer (773), worker |
| `7aa8fb40` | iMac #2285: 774, RPC 7 / 16 inside a Video Intelligence answer is a setup failure, worker |
| R (the handoff SHA) | this proposal, the assembly evidence and the context file: docs only |

**The iOS file (carried from `54b3f268`):** `rora-frontend/ios/App/App/RoraCallDevice.swift` = `e67322fa`, applied by
path from `ba8ca5ca` in product `7adcd67c`. Why by path, not a merge: a real merge of `ba8ca5ca` conflicts on that one file, because the merge base predates both
sides. It would also bring 342 iMac report files and the iOS branch's history into R. As in 2.2.6, the reviewed native
delta is applied by path. The iMac's reports reach `main` at the seal, when the final `ios/platform-sweep` head is
merged.

**Trees** (`evidence/release-2-2-7-assembly/assembly-inputs.json`):
- Between `54b3f268` and the product, only the embed worker, the three island files under `rora-frontend`, one
  `shared/legal/release.json` binding (`embed-worker/rora_embed_worker.py`) and server docs change. Since `0265966a`,
  only the embed worker (and server docs) changed.
- `backend-logic` (including `priv-portal-dist` and every migration), `infra`, `.github`, `scripts`,
  `rora-admin-portal` and the native projects (`rora-frontend/ios`, `rora-frontend/android`) equal `54b3f268`.
- R contains `f8b758bf`, `54b3f268`, `0265966a` and `7aa8fb40`, so prod-pin and `server/platform-sweep-227-r` (at `7aa8fb40`)
  both fast-forward to R. No force push, no `main` or prod-pin push. The three Vercel automatic-deployment guards stay
  false (unchanged files).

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
- **124 + 125 (owner decisions 8 Nov), EMBED WORKER:** the default SafeSearch mapping becomes **`sfw-2026-11-08.2`**
  (`round-227.md` §8.4, §13.1, §13.3, §13.4):
  - only adult or violence VERY_LIKELY refuses; nothing is held or refused on a lower likelihood; racy never acts;
  - an image Vision could not check publishes, recorded `unchecked`;
  - the coordinator's precedence holds over every Vision entry and batch (iMac 770/771/772, see the table below).
  - **Unchanged and fail-closed:** known-content matching (Arachnid, PhotoDNA, Cloudflare), every child-safety rule,
    and Rora's own read of the file. The launch mapping and `.1` stay resolvable for results and policies that name
    them.

  | `.2` image decision, in order | Outcome |
  |---|---|
  | 1. Vision returned adult or violence VERY_LIKELY in ANY annotation (beside an error or in a miscounted response included) | refuse, at once |
  | 2. else, any observed failure is a Vision setup failure (no key, 401, 403) or Rora's own guard | retry, then hold for review (unchanged) |
  | 3. else, any observed failure is transient and retries remain | retry |
  | 4. else (only permanent, timeout, coverage or spent-transient failures; every answered frame passed) | publish, recorded `unchecked` |
  | a complete answer with no VERY_LIKELY (LIKELY, POSSIBLE and racy included) | publish |

- **127 (owner decision V-1, 8 Nov) + 773 + 774, EMBED WORKER:** videos follow the image rule under `.2`
  (`round-227.md` §15, §16). Layer one comes first and stays strict and fail-closed: every other required check on
  the video (known-content and child-safety) must have completed with no finding. No layer-one capability is changed.
  The supplementary frame sampler keeps every answer Vision returned (773).

  | `.2` video decision, in order | Outcome |
  |---|---|
  | 1. a RETURNED adult or violence VERY_LIKELY: a Video Intelligence frame (beside a per-video error, in a miscounted annotation list, in incomplete coverage) or a sampler frame | refuse, at once (never resubmitted away) |
  | 2. else, layer one has not completed clear | waits, retries or holds as before |
  | 3. else, a setup failure (no credentials, 401, token refresh, 403, RPC 7 / 16 inside an answer) or Rora's own read or limit (no operation store, over the inline limit) | retry, then hold for review |
  | 4. else, a transient failure with retries left | retry |
  | 5. else (a missing or UNKNOWN likelihood; a Video Intelligence error or timeout; LIKELY or lower) | publish, recorded `unchecked` |

**Shared client (owner-directed server write, #2265):** **126**, the incoming call island on ONE line:
"{name} is calling" / "is video calling" and the animated dots, no wrap, ellipsis or clipping. The type shrinks
until the line fits; when it fits it is unchanged. `IncomingCallIsland.jsx` and its CSS only (neither is legally
bound). android carries the commit forward.

**Client:** android's round 485–496: call intent and unity audio, owned prompts, fitting incoming text, direct in-app
Answer, the staged Aesthetic payload, the posting island and recovery guard, local-id guards, the Verse Logs reader
`.3`, and the 496 build-SHA lookup.

**iOS native:** 766, the call audio refusal when the app is not active.

**Register:** server 117, 120, 122, 123, 124, 125, 126, 127; 773; the iMac's 767–772 and 774; android's 485–496. All are
fixed-unverified on source, disposable PostgreSQL and fixtures. None is live-verified yet.

**Backlog, not in this release:**
- **PS-SAFE-WORKER-775:** a Vision per-image error with RPC 7 / 16 is still an ordinary per-image error, so under `.2`
  that image publishes unchecked. Rora sends inline bytes, so it is not expected.
- **PS-FUNC-WEB-495.**

## 3. Local checks on R's exact trees (`evidence/release-2-2-7-assembly/local-checks.json`)

All on a `git archive` export of the product `7aa8fb40` (CI placeholder environment where needed):
- **Whole backend vitest:** **4825/4825**, 310 files.
- **Security Node Suites:** `backend-logic` (every migration and proof) is byte-identical to `54b3f268`, whose same
  export ran `ciGate` 11/11 and **all 33** proofs on disposable `postgres:17` (`security-node-chain-R.txt`, carried).
  The hosted Security job on `7aa8fb40` ran the 33 PG17 proof groups green (iMac #2289).
- **Web:** `vite build` of `rora-frontend` passes (`check_go client-build-check` go; output in /tmp, nothing
  committed). Its prebuild Command Panel freeze passes **9813/9813**; the private-data bundle assertion finds 0.
- **Island:** `tests/fixtures/incomingCallOneLine227.browser.mjs`: 18 one-line cases + 1 refit, 0 external requests.
- **Worker:**
  - the CI worker proofs pass **9/9** (`media_policy_contract` 29, `unchecked_image_contract` 25,
    `unchecked_video_contract` 24);
  - the iMac's image probes on the export: `reviewer_vision_aggregation` **24/24** and
    `reviewer_vision_boundaries_after` (21 cases) passing;
  - the iMac's video probe `reviewer_video_boundaries`: **59/59**.
- **Legal:**
  - `assertLegalArtifactIntegrity` passes with 357 bindings, sources verified;
  - `activationAllowed=false`, `reviewedFinalDocuments=true`;
  - `checkLegalRelease` shows exactly the 4 pre-activation issues, with no source mismatch.
  - There is no legal document step in this release.
- **Dependencies:** the root, `backend-logic`, `rora-frontend` and `rora-admin-portal` lockfiles and the worker's
  `requirements.txt` equal live.
- **Hashes:** the 6 migration files equal section 5, and the worker files are listed (`migration-hashes.txt`).
- **Hosted CI** must pass EVERY required job on R itself, with no exception. The push of R starts it; P0 checks it
  with `rel.mjs ci R`. The product `7aa8fb40` already ran 10/10.

## 4. P0: the owner's direct session, after a one-time grant

1. **Pin R** to the handoff SHA.
   - Verify every input and tree, the 357 bindings, `activationAllowed=false` and the docs-only delta over
     the product `7aa8fb40`.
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
   Record the result (the prior value is the M-1 rollback value). It decides section 6 step 2.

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
   - check the authenticated capability report (owner session) shows the worker default mapping **`sfw-2026-11-08.2`**,
     which covers both images and videos (V-1);
   - the effective mapping is `.2` once step 2 leaves no other pin;
   - no worker environment change;
   - do not deploy the worker and the API concurrently.
2. **M-1 follow-up:**
   - If `active_mapping` is NULL (no pin), the worker default `.2` applies now; no write.
   - If it is `sfw-2026-10-06.1` or `sfw-2026-11-08.1`, the owner decides this ONE guarded production write. Expect
     exactly 1 row; anything else, stop:
     ```sql
     UPDATE public.moderation_policy_versions
        SET policy_config = jsonb_set(policy_config, '{mediaSafety,mappingVersion}', '"sfw-2026-11-08.2"')
      WHERE is_active
        AND policy_config->'mediaSafety'->>'mappingVersion' IN ('sfw-2026-10-06.1', 'sfw-2026-11-08.1')
     RETURNING id, version;
     ```
     **Rollback:** the same statement with the value recorded in M-1, `WHERE is_active AND
     policy_config->'mediaSafety'->>'mappingVersion' = 'sfw-2026-11-08.2'`.
   - Any other value: stop and ask (an unknown pin holds every image for review).
3. **API:** `node infra/release/rel.mjs deploy R <P0 active prior id> f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`, the
   guarded GitHub-sourced method; the owner moves prod-pin, never the relay. Require:
   - SUCCESS;
   - `/health` deployedSha = R and all workers healthy (`account_deletion` stays non-ok while review-pending, as in
     2.2.6);
   - the variables fingerprint unchanged;
   - the served portal index/JS hashes equal the committed dist (unchanged from live).
4. **Web:** a deliberate owner-granted Vercel production deploy from exact R, with the existing configuration and
   guards. Verify that the three hosts serve the new bundle and that `/.well-known` is unchanged.
5. **M-2, held images and videos** (owner session; read-only; counts only):
   ```sql
   BEGIN TRANSACTION READ ONLY;
   WITH h AS (
     SELECT coalesce(a.hold_reason, '') AS hold_reason,
            coalesce(a.assessment #>> '{childSafety,restrictedReview}', 'false') = 'true' AS restricted,
            a.assessment #> '{capabilities,suitability.image}' AS img,
            a.assessment #> '{capabilities,suitability.video}' AS vid
       FROM public.media_admissions a
      WHERE a.state = 'awaiting_review')
   SELECT CASE
            WHEN restricted THEN 'D stays held: child-safety review'
            WHEN hold_reason IN ('adult_policy_violation', 'violent_imagery')
              THEN 'A likelihood hold (publishes under .2)'
            WHEN hold_reason NOT IN ('screening_unavailable', 'coverage_incomplete')
              THEN 'D stays held: setup, Rora read, unsupported, other'
            WHEN img ->> 'status' = 'completed' AND img ->> 'outcome' = 'review'
              THEN 'B image: Vision answered incompletely (publishes under .2)'
            WHEN vid ->> 'status' = 'completed' AND vid ->> 'outcome' = 'review'
              THEN 'B video: Video Intelligence answered incompletely (publishes under .2)'
            WHEN (img #>> '{error,code}' IN ('transport_error', 'malformed_response', 'image_error', 'request_too_large')
                  OR img #>> '{error,code}' ~ '^http_[0-9]{3}$')
                 AND img #>> '{error,code}' IS DISTINCT FROM 'http_401'
                 AND coalesce(img #>> '{error,rpcCode}', '') NOT IN ('7', '16')
              THEN 'C image: Vision error or timeout (publishes under .2)'
            WHEN (vid #>> '{error,code}' IN ('transport_error', 'malformed_operation', 'operation_not_found',
                                              'operation_window_exceeded', 'operation_error',
                                              'malformed_annotation_results', 'video_error', 'coverage_incomplete',
                                              'submissions_exhausted', 'empty_frames')
                  OR vid #>> '{error,code}' ~ '^http_[0-9]{3}$')
                 AND vid #>> '{error,code}' IS DISTINCT FROM 'http_401'
                 AND coalesce(vid #>> '{error,rpcCode}', '') NOT IN ('7', '16')
              THEN 'C video: Video Intelligence error or timeout (publishes under .2)'
            ELSE 'D stays held: setup (401, 403, RPC 7/16, no key), Rora read or limit, unsupported, other'
          END AS class,
          count(*)
     FROM h
    GROUP BY 1 ORDER BY 1;
   ROLLBACK;
   ```
   - A, B and C are the holds the new rule would have published. The classes are indicative: the owner opens each
     item in the portal review queue and releases it (Clear) only by their own decision. Nothing is re-judged or
     released automatically.
   - D stays held. That includes every setup failure: Vision `http_401` and `http_403` (stored as `permission_denied`
     / `api_disabled`), Video Intelligence `http_401`, `token_refresh_failed`, `credentials_*`, and RPC 7 / 16. It
     also includes Rora's own read or limit, unsupported classes and child-safety review. Items already refused under
     the launch mapping are not re-judged.
   - Expected on 8 Nov: 4 admissions awaiting review in total. The query was checked on disposable PostgreSQL 17
     (`evidence/release-2-2-7-assembly/m2-query-check.sql`).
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
| Moderation (124, 125, 127) | The worker capability report shows mapping `sfw-2026-11-08.2` (images and videos). M-1 (and its write, if any) and the M-2 class counts are recorded. No video or image is uploaded to provoke a refusal |
| Call island (126) | Passive: the served web bundle contains the one-line island (`incoming-call-island-line`, `--incoming-call-line-scale`). No call is placed by the relay or the grant; the owner sees the one-line island on the installed phones |
| NCMEC, PhotoDNA | Both report OFF in `/health` known-content describe; no `NCMEC_*` / `PHOTODNA_*` variable exists (names only) |

## 7. Switch-on runbooks

Unchanged from release 2.2.6 §7: PhotoDNA and NCMEC automated reporting stay OFF. Each is its own later owner
decision. Nothing in this release sets them.

## 8. Explicit rollback order

1. **Stop further release actions.** Capture state read-only; delete nothing.
2. **Web:** promote P0's production deployment (expected `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`).
3. **API:** roll back to P0's active deployment (expected `bb003461` on `f8b758bf`) through the guarded path, and verify
   health and source.
4. **Worker:** roll back to P0's worker (expected `577d7bc1`, whose default is the launch mapping). If M-1 changed the
   policy pin, set it back first to the M-1 recorded value (the rollback statement in section 6).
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
- The worker mapping `.2` (images and, by V-1, videos) applies to every client's uploads (a decision change, not an
  API shape change).
- The one-line call island ships in the web bundle and the phone builds of R; installed 2.2.6 phones keep the
  two-line island until they install R.

Nothing requires a client data reset.

PS-3.11, PS-3.25 and PS-3.26 remain in progress. Implemented, reviewed, live-verified and owner-accepted states are
kept separate. MAIN UI TOUCHED: the incoming call island (126; an overlay that also shows over Main), by the owner's
8 Nov decision; nothing else at assembly. SWEEP-SOCIAL ledger delta 0. Skills used: none.
