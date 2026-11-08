# Release 2.2.7: deploy verification (read-only)

`server-verify-deploy` / `server-mw8du9w7-rhwrp`, on the owner's backend-live confirmation (#2292). Release commit R =
**`1813399ec330a78223034c69073ac228effcea32`** (release-source #2291; product `7aa8fb40`, docs only above it). Operator
receipt: `evidence/release-2-2-7-application.md` at `6fccd605` on `server/platform-sweep-227-r`.

**Verdict: DEPLOY-VERIFIED.** Every check below matches the receipt.
- Nothing was written, deployed, switched or released.
- No variable value was read.
- Production reads were the `/health` and public web fetches, Railway and Vercel read-only listings and logs (aggregated, then
  the raw rows deleted), and the audit role `rora_audit_ro` in one READ ONLY transaction (95 queries, all recorded in
  `evidence/release-2-2-7-verification/catalog.json`).

## Checks

| Check | Result | Evidence |
|---|---|---|
| `/health` | 200 ok, `deployedSha` = R, 19 workers; only `essential.account_deletion` non-ok (the 2 review-pending deletions awaiting the owner, as in 2.2.6); supabase, session store, redis healthy; known content `ready`, Arachnid on, PhotoDNA `off`, 43 scans at success rate 1, 0 not-ready or matcher-error holds | `health.json` |
| API | `3c80867a` SUCCESS on R, the only SUCCESS deployment; the prod-pin build `ca3c2be1` SKIPPED; rollback `bb003461` (on `f8b758bf`) REMOVED with its image kept. canRollback=true carried from the receipt (the CLI list does not show it) | `railway-deployments.json` |
| Embed worker | `8934d6d5` on R, the only non-removed deployment (SLEEPING is its normal idle state, as in every earlier release); rollback `577d7bc1` (on `9f9cb210`) REMOVED with its image kept | `railway-deployments.json` |
| Worker mapping | the authenticated capability report (receipt, boot 21:43:05Z = `8934d6d5`): default and active-policy mapping **`sfw-2026-11-08.2`**, image and video configured, no specialist required. Carried: it needs the worker credential, which a relay turn does not use | receipt `deploy/worker-capabilities-after.json` |
| prod-pin, main | `prod-pin` = R (fast-forward from `f8b758bf`); `main` = `b4642c05` (8 Oct), unchanged | `git ls-remote` |
| Web | `dpl_G2q2ZgYM7fpEfDTcj2VF2WoScd7h` READY production on rorasocial.com, app. and www.; rollback `dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy` READY | `vercel inspect` |
| Web content | 6/6 `/.well-known` files 200 `application/json`, no redirect, bytes = R's source; 18/18 legal pages equal a local build of R (bundle names normalised); `/privacy` carries all 6 notices with their catalog sha256; the served entry bundle (`index-DR2Jf8Bl.js`, `index-CVQZhc5a.css`) carries the one-line island on all 3 hosts | `web.json` |
| Migrations 46, 47 | the live catalog equals the operator's post-apply capture: relations, indexes (both 46 indexes unique, valid, ready, on the owner log), triggers (46's trigger exact), table privileges, policies. Both functions SECURITY DEFINER with exactly `search_path=pg_catalog, public`, owner postgres, definition md5 = the capture; **no EXECUTE for PUBLIC, anon or authenticated**; 47 EXECUTE for `service_role` only | `catalog.json` E |
| D-066 | the runtime reads (owner-log count 0; `composer_stage_consumer_v1` 0 rows, both as `service_role`, READ ONLY) are carried from the receipt; the audit role cannot switch roles. Confirmed here: `service_role` can SELECT the owner log and EXECUTE the function | `catalog.json` E |
| 05–45 unchanged | the 2.2.4 full-catalog baseline (tables, columns, constraints, indexes, policies, triggers) is preserved, with only the named additions (2.2.5, 2.2.6 and 46's two indexes and trigger); 31–42 exact (42's md5s); 43 storage facts; 44 and 45 equal the 2.2.6 receipt | `catalog.json` A–D |
| Legal | 357 bindings, `activationAllowed=false` in R (source; R's `shared/` = the reviewed product's); the receipt's legal catalog read (upcoming r10 pair, effective 2026-12-02) carried | source, receipt |
| Logs | API `3c80867a`: 784 lines since start (21:47:14Z), 0 error-like. Worker `8934d6d5`: 19 lines, 0 error lines | `api-log-aggregate.json`, `worker-log-aggregate.json` |

## The receipt's open observation: smoke post 3523's two staged images

The receipt found no `media_admissions` row with `subject_type='post'` for post 3523. **That is expected, not a gap:** a
post is screened by the worker's post path, not by media admissions.
- The publication gate (`publicationGate.screenForPublication`) always holds a post that has images, with
  `uncertain_result`. It never consults the stage prescreen.
- The insert trigger turns that hold into the post's moderation state and one `moderation_media_jobs` row per attachment
  (`subject_type='post'`).
- The worker's `run_media_job` then runs `screen_post_for_publication`: one whole-post assessment, through the same
  `screen_reference` path, which now applies the `.2` rule.

Windowed counts (audit role, no row read) for the smoke window 21:50:30–21:54:00Z, against an equal quiet window before
it:

| Read | Quiet | Smoke |
|---|---:|---:|
| L2 prescreen jobs created / finished | 0 / 0 | **2 / 2** |
| L2 screening results created / completed (complete Vision answers stored) | 0 / 0 | **2 / 2** |
| `moderation_media_jobs` created (by status) | 0 | **2: `done` 1, `skipped` 1** |
| `moderation_subject_state` created (visibility / decision) | 0 | **1: `visible` / `clean`** |
| `media_admissions` updated | 0 | 0 |
| L1 known-content clearances (`cleared_at`) | 5 | 6 |

**What this shows:**
- **The images were screened.** Each staged PNG got its stage-time Vision prescreen. The post's first attachment job
  assessed the whole post and released it (`done`); the second was skipped because the post was already decided (the
  `already_decided` path), and the post's state was `visible` / `clean`.
- **The decision was made under `.2`.** Only `8934d6d5` was serving the image checker; its log shows the 3
  `/moderation/dispatch` calls of that minute, and its capability report gives `sfw-2026-11-08.2` with no policy pin.
- **Layer one was complete before storage.** Both stages answered 201 `stored` (receipt), and a stage stores only after
  its known-content check clears. Known content was `ready` with no hold.
- **Clearances are not attributable.** They also arrive from other activity (5 in the quiet window), so they are not
  attributed to the smoke.

The worker's embedding job for the post (`job_id 337`, `safety_scanned=0`) is the separate embedding queue, not the
screening.

## Carried from the receipt (not re-read here)

- canRollback=true for `bb003461` and `577d7bc1` (re-read by the operator after replacement).
- The authenticated worker capability report.
- The D-066 runtime reads.
- The variables HMACs.
- The served portal hashes: source-level, the portal mount path is a secret variable.
- The restore point `rora-recovery-20261108T042012Z` and its verified off-site copy.
- M-1 (no pin, no write) and M-2 (4 held: A 3, D 1; nothing released).

## Open (not blocking)

- **Owner, in the portal:** decide the 3 class-A held items and the 1 class-D item. Verifying the 2 review-pending
  deletions clears `essential.account_deletion`.
- **Backlog:** PS-SAFE-WORKER-775 (image per-image RPC 7/16), PS-FUNC-WEB-495, PS-FEAT-CALL-PUSH. Owner choice: setup
  failures hold under `.2`.
- **Next:** both phones build and install exactly R, then `server-verify-release`.

MAIN UI TOUCHED: none (verification). SWEEP-SOCIAL delta 0. Skills used: none.
