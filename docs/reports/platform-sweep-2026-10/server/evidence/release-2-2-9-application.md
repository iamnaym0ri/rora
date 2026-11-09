# PLATFORM-SWEEP release 2.2.9 application receipt

Release commit R2.2.9: **`4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`** on `server/platform-sweep-229-r` (release-source #2334,
manifest revision 4; product exactly `bd44b3e76fe75e3ae2eb1d429fcb806795952c93`, a direct child of live `dd94c0f1`, docs
only above it). One server fix: **PS-FUNC-API-501** (the viewer post routes load the post by id instead of the
author-only `get_verse_post`). Owner-granted direct operator session, rora-Server, 9 November 2026 UTC. Operator checkout:
`/home/iamnaym0ri/rora-ps-release22/wt` (new local branch tracking `origin/server/platform-sweep-229-r`, HEAD = R, no
force). Exact Git archive: `/home/iamnaym0ri/rora-ps-release229/src` (44,908 files). Proposal
`release-proposal-2-2-9.md` sha256 `97b2039d…` (checked).

## Final status — COMPLETE, 9 November 2026, 06:38 UTC

**R2.2.9 is live on the API. The smoke passed: like, comment and board save on an @rora Pexels post now answer 200
for a viewer who is not the author, and every action was reversed. `prod-pin` = R, and Railway SKIPPED its
pin-triggered build.** No migration, no web, worker or portal deploy, no variable. Nothing was rolled back.

| Component | Active deployment / source | Rollback target |
| --- | --- | --- |
| API | `3a0d981b-dddb-4acd-8ca7-8295523374ef` / `4b679c6d…` (SUCCESS 06:31:25Z) | `9782c7b5-bc59-4eb4-b92b-85fadadc9dea` / `dd94c0f1…`, canRollback=true (re-read 06:37Z) |
| Web, all three hosts | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` / `dd94c0f1…` (unchanged; it serves this release's client) | — |
| Embed worker | `8934d6d5-f6a4-4e64-90d9-d65919ba91f2` / `1813399e…` (unchanged) | — |
| Database | migrations 05–50 (none in this release) | none |
| `prod-pin` | **`4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`** (from `dd94c0f1`, fast-forward, 06:33:35Z) | — |

Throughout, one prod-pin trigger; API variable HMAC **`9606481ce9f8bc4e`** (P0 through the final read). Every other
Railway service unchanged since P0. **No variable was set, changed or printed; no PhotoDNA or NCMEC variable exists**
(names only).

## P0 (read-only), 06:25–06:27Z

| Check | Result | Evidence |
| --- | --- | --- |
| SSH / fetch | ED25519 listed; `origin/server/platform-sweep-229-r` = R; `origin/prod-pin` = `dd94c0f1`; local branch created tracking origin, HEAD = R | — |
| **CI on exact R** | **10/10 required jobs success**, Legal Artifact Integrity included. Baseline **42572085005**, Secret Scan **42572085059**, Backend Suites **42572085013**; re-read by the deploy guard at 06:27:24Z | `p0/ci.json`, `deploy/api-deploy.jsonl` |
| Railway | Login valid (refreshed before this session; expiry 06:46:20Z). API active = `9782c7b5` only, SUCCESS on `dd94c0f1`, branch prod-pin, **canRollback=true**; 1 trigger; HMAC `9606481ce9f8bc4e`. Worker `8934d6d5` on `1813399e` (SLEEPING, Railway's idle state) | `p0/rail-before.json`, `p0/prior.json`, `p0/worker-before.json` |
| Variable names | `PHOTODNA_*` and `NCMEC_CYBERTIP_*` (6 names) absent; `RORA_MEDIA_ALERT_EMAIL` present | `p0/envnames.json` |
| Health / G-0 | 200/ok on `dd94c0f1`, 19 workers, only `essential.account_deletion` non-ok (`deletion_review_pending`); photodna off. 3 protected paths direct 403 `origin_not_allowed` / Cloudflare 200; version floors null | `p0/health-before.json`, `p0/transport-before.json` |
| Web | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` READY production on `dd94c0f1`, all three hosts (unchanged; not deployed) | `p0/web-before.json` |
| **Source integrity** | **39/39**. R^ = `bd44b3e7`, whose parent is `dd94c0f1`; R docs-only over the product. R differs from `dd94c0f1` only in `backend-logic/verseArch/verseService.js`, `verseModel.js`, 3 test files, `shared/legal/release.json` and server docs (= `assembly-inputs.json`). `rora-frontend` (= `2537407b`), worker, portal, `priv-portal-dist` (hashes = the committed dist), native iOS/Android, `infra`, `scripts`, `.github`, `supabase` and `scripts/sql` = live; every lockfile = live; no SQL added. `release.json`: exactly the 2 bindings of the two service files changed, each = its file's sha256. **357 bindings, `activationAllowed=false`**, effective 2026-12-02, the 4 expected pre-activation issues. 3 Vercel guards false | `p0/source-integrity.json` |
| Backup reference | Newest verified point **`rora-recovery-20261109T041932Z.cms`**, **289,435,517 bytes**, local file present, off-site copy verified by download (7 off-site points), no review required. No migration ran; backup untouched | `p0/restore-point.json` |
| Smoke baselines (operator, READ ONLY, counts) | Official @rora account id 54 (1 match), activity rows 0; account 30: Aesthetic persona 1, Aesthetic boards 0 | `p0/catalog.json` |

## API

By `rel.mjs deploy R 9782c7b5… dd94c0f1…`. The guard re-read 10/10 CI, the single prod-pin trigger, the prior as the
active deployment with canRollback=true, and health ok on the prior. It triggered **`3a0d981b`** (06:27:26Z): BUILDING →
DEPLOYING → **SUCCESS 06:31:25Z** on exactly R. Health 200/ok with deployedSha = R; variables and unrelated services
unchanged; 1 trigger. Evidence: `deploy/api-deploy.jsonl`.
- G-0 after the deploy: direct 403 / Cloudflare 200 on all 3 paths; direct and Cloudflare health on R; version floors
  null (`deploy/transport-after-api.json`). Health: only `essential.account_deletion` non-ok
  (`deletion_review_pending`; 17 workers reported right after boot, 18 at the final read: the drift scan reports on its
  15-minute interval, as in 2.2.7 and 2.2.8) (`deploy/health-after-api.json`, `deploy/health-final.json`).
- **Served portal hashes: not read directly**, as in 2.2.6–2.2.8 (the portal path is the value of a Railway variable that
  is not read). The API was built from exact R, whose `priv-portal-dist` equals live byte for byte and matches the
  committed dist hashes (source integrity).

## Smoke (06:32–06:33Z), account 30 — PASSED, reversed, ledgered

Target: **post 3441**, an existing @rora Pexels post in the Aesthetic Verse (curation `seed_curation_v1`), not liked by
account 30, likes 1, comments 0 (the same post whose like answered 404 on 2.2.8). Sessions from R2.2.9's
`e2eSession.mjs` (sha256 = R's blob): **4 minted / 4 dropped / 0 drop failures, 0 errors**. Every line is in
`social-ledger.md` ("Release 2.2.9 operator smoke") and `smoke/ledger.jsonl`. No report was submitted.

| Step | Status code | Result |
| --- | --- | --- |
| Health | **200** | ok on R; only the expected `account_deletion` non-ok; photodna off. Legal catalog 200 (upcoming r10 pair, effective 2026-12-02). Unauthenticated feed 401. Feed as account 30: 143 distinct posts, all @rora Pexels with the full credit, no two sharing a cover or seedAssetId (the known page-boundary repeat of one post, as in 2.2.8). **PASS** |
| Like | **200** | `liked:true`, `counts.likeCount` 1 → 2; 1 like row. **PASS** |
| Unlike | **200** | `liked:false`, `likeCount` back to 1; 0 like rows; Post Focus `likedByMe:false`, likes 1. **PASS** |
| Comment (`[sweep-test]`) | **200** | comment 164, `counts.commentCount` 1. **PASS** |
| Comment delete (author) | **200** | `deleted:true`, `commentCount` 0; the row is gone. **PASS** |
| Board create (`[sweep-test]`, private) | **201** | board `fcab35fb-76b7-4c19-ad77-a734b271e8b6` (account 30 had no Aesthetic board). **PASS** |
| Board save | **200** | `added:true`, `postSaveCount` 1. **PASS** |
| Board unsave | **200** | `removed:true`, `postSaveCount` 0. **PASS** |
| Board delete | **200** | `ok`; 0 board and 0 item rows remain. **PASS** |
| Notifications | — | official account activity rows 0 before and after every step (no like or comment notification to @rora) |
| Refused cases | — | not provoked live (would need another account's held, Only-me or private content); source-proven by `viewerPostRoutes229` in the hosted Backend Vitest job on R |
| Residue | — | 0 like rows, 0 comments by account 30 on 3441, 0 saves, the smoke's board gone, official activity 0 (`smoke/residue.json`) |

Observation, not a gate: the `board_unsave` ledger line is stamped 0.27 s before the `board_save` line although the tool
awaits them in that order (a host clock adjustment); the order of the requests is the code's.

## prod-pin (step 5)

Steps 1–3 passed and nothing was rolled back. Railway re-read first (one trigger, `3a0d981b` the only active API, HMAC
unchanged); HEAD = R. The grant's check printed **`fast-forward ok`** before the one non-forced push,
`dd94c0f1d..4b679c6d2 → prod-pin` (06:33:35Z). **`git ls-remote`: `refs/heads/prod-pin` =
`4b679c6d2d87ff67f0890fc0ebfed2393c2fe747`.** Evidence: `deploy/prod-pin-check.txt`, `deploy/prod-pin-push.txt`.

Railway's pin-triggered job **`f9960f68-32aa-48da-947b-c110f6a1ea4d`** (`4b679c6d`, branch prod-pin) was BUILDING at
06:33:44Z and was left untouched; it was **SKIPPED** by **06:37:22Z**. The final read (06:37Z) confirms **`3a0d981b` is
still the only active API**, on R, with 1 trigger, HMAC unchanged and every other service unchanged since P0;
`9782c7b5` keeps canRollback=true. G-0 final passes on R. Evidence: `deploy/pin-trigger-observations.jsonl`,
`deploy/pin-trigger-final.json`, `deploy/rail-final.json`, `deploy/api-prior-final.json`, `smoke/transport-final.json`,
`deploy/account-deletion-state.json`.

## Rollback guidance (none run)

Proposal section 5: stop further release actions and capture state read-only; **API:** guarded rollback to
`9782c7b5-bc59-4eb4-b92b-85fadadc9dea` (`dd94c0f1`, canRollback=true); no SQL to revert; reconcile prod-pin under the
owner. Never `446995f5`, `79b56524` or `4d2327da`.

## Tools

All 18 published 2.2.8 tool hashes (`tool-hashes.json` at `eab8e6bd`) matched before retargeting. `rel.mjs` `83ab9619…`,
`ciGate.mjs` `91201d7b…`, `web-read.mjs` `e4ede77b…` and `e2eSession.mjs` `9ba62edf…` are unchanged R blobs. Retargets,
with their sha256, are in `release-2-2-9-application/tool-hashes.json`. `db.mjs` and `restore-point.py` provenance
comments were fixed before first use. No tool failed or was changed after first use. The publication secret scan
(`publication-secret-scan.json`) covered every published file: 0 findings.

`social-ledger.md`: the 2.2.6, 2.2.7 and 2.2.8 operator smoke sections exist only on `eab8e6bd` (not an ancestor of R;
R's ledger is an exact 326-line prefix of that version). They were carried over verbatim before the 2.2.9 section was
appended.

## Not performed / not touched

- No variable, secret or Railway/Vercel setting was set, changed or printed.
- No migration or SQL write; no web, worker or portal deploy; no PhotoDNA/NCMEC or moderation setting.
- No product code edit. No push to `main`. `prod-pin` moved only in step 5.
- No dashboard Deploy. No legal activation. Backup untouched.
- No report, notice or child-safety report submitted. No user email.
- No backend-live gate confirmed. No store build or phone action.
- No social action beyond the ledgered, reversed smoke.
- No relay checkout or service touched; no relay board tool used. `~/projects/rora` was only read, for
  `backend-logic/.env`.
- The two pre-existing untracked helpers under `release-2-2-5-deletion/` were preserved and not published.

Next, per the grant's part B: confirm the backend-live gate, have both phones install R2.2.9 in place, then run the
phone checklist.
