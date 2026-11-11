# PLATFORM-SWEEP release 2.2.13 application receipt

Release commit R2.2.13: **`c1e0562f607591bb36cc0bd63363f01a8894f86e`** on `server/platform-sweep-2213-r` (release-source #2382,
manifest revision 4): the reviewed server-source `17f1aea16cd4dfcb7eca9b00d20f5b6139bd3dbc` + the owner-confirmed r11 flag
commit `a1a7fe9e` (`reviewedFinalDocuments` false → true, its test pin, the build script) + one docs commit. Owner-granted
direct operator session, rora-Server, 10 November 2026 UTC. Operator checkout: `/home/iamnaym0ri/rora-ps-release22/wt` (new
local branch tracking `origin/server/platform-sweep-2213-r`, HEAD = R, no force). Exact Git archive:
`/home/iamnaym0ri/rora-ps-release2213/src` (44,984 files). Proposal `release-proposal-2-2-13.md` sha256 `45eeb8f0…` (checked).

## Final status — COMPLETE, 10 November 2026, 02:35 UTC

**R2.2.13 is live on the API and the web; L11 points the 2 December notice at Privacy r11; the owner set the three NCMEC
variables after the API deploy and the prod-pin move, so the automated reporter is configured on R (names only checked);
`prod-pin` = R and Railway SKIPPED its pin-triggered build.** No migration, no worker or portal deploy. Nothing was rolled
back. No NCMEC report or test submission was made, and the reporter was never exercised.

| Component | Active deployment / source | Rollback target |
| --- | --- | --- |
| API | **`108e1616-ca80-46c4-91a8-d2084d550821`** / `c1e0562f…` (the owner's variable Apply, SUCCESS; created 02:28:59Z) | **`3a0d981b-dddb-4acd-8ca7-8295523374ef`** / `4b679c6d…` (R2.2.9), canRollback=true (re-read 02:34Z), **only after the NCMEC variables are removed and applied** |
| API, step 2 (R, variables absent) | `426b7faf-4731-4eae-bd6b-ec82abd63f5a` / `c1e0562f…` (SUCCESS 01:59:43Z; replaced by `108e1616`) | canRollback=true |
| Web, all three hosts | **`dpl_631up54bANGLjHi6UbqfgWZQ97Bi`** / `c1e0562f…` (READY 02:06:37Z) | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` / `dd94c0f1…` |
| Embed worker | `8934d6d5-f6a4-4e64-90d9-d65919ba91f2` / `1813399e…` (unchanged) | — |
| Database | migrations 05–50 (none in this release); legal record: L11 applied | `legal-r11-notice.rollback.sql` (`a8391885…`), only on the owner's word |
| `prod-pin` | **`c1e0562f607591bb36cc0bd63363f01a8894f86e`** (from `4b679c6d`, fast-forward, 02:01:04Z) | — |

API variable HMAC: **`9606481ce9f8bc4e`** from P0 through step 5 (the deploy guard confirmed it unchanged during the
deploy); **`23892926af75a98c`** after the owner's step-6 Apply (the three NCMEC variables and the `FRONTEND_ALLOWED_ORIGINS`
edit below). Every other Railway service unchanged since P0. The session never set, changed, read or printed a variable
value; it checked names only. PhotoDNA stays off (no `PHOTODNA_*` name).

## P0 (read-only), 01:32–01:56Z

| Check | Result | Evidence |
| --- | --- | --- |
| SSH / fetch | ED25519 listed (the owner reloaded the agent at ~01:33Z; re-checked: it lists and authenticates); `origin/server/platform-sweep-2213-r` = R; `origin/prod-pin` = `4b679c6d`; local branch created tracking origin, HEAD = R | — |
| **CI on exact R** | **10/10 required jobs success**, Legal Artifact Integrity included. Baseline **42735943121**, Secret Scan **42735943101**, Backend Suites **42735942855**. The first read (01:33Z) had Backend Vitest in progress; green at 01:38Z, re-read by the deploy guard at 01:56:36Z | `p0/ci-initial-in-progress.json`, `p0/ci.json` |
| **Railway auth** | First read (01:40Z): **Not Authorized** (CLI token expired 2026-11-09 08:24:15Z). Stopped before any write; the stored refresh token was not used. The owner refreshed the login; every Railway read from 01:56Z ran on it | `p0/preflight-auth-stop.json` |
| Railway | API active = `3a0d981b` only, SUCCESS on `4b679c6d`, branch prod-pin, **canRollback=true**; 1 trigger; HMAC `9606481ce9f8bc4e`. Worker `8934d6d5` on `1813399e` (SLEEPING) | `p0/rail-before.json`, `p0/prior.json`, `p0/worker-before.json` |
| Variable names | **`NCMEC_CYBERTIP_USERNAME`, `_PASSWORD`, `_ENVIRONMENT` all absent**; `PHOTODNA_*` absent; `RORA_MEDIA_ALERT_EMAIL` present | `p0/envnames.json` |
| Health / G-0 | 200/ok on `4b679c6d`, 19 workers, only `essential.account_deletion` non-ok (`deletion_review_pending`); known content `ready`; photodna off. 3 protected paths direct 403 `origin_not_allowed` / Cloudflare 200; version floors null | `p0/health-before.json`, `p0/transport-before.json` |
| Web | `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` READY production on `dd94c0f1`, all three hosts. The Vercel CLI renewed its own login (`whoami`, output discarded) after a 403. Baseline crawl: the 2.2.13 markers absent (control `av-phone-composer__alert--error` found); the new Child Safety sentence absent on all three hosts | `p0/web-before.json`, `web/verify-before.json` |
| **Source integrity** | **45/45**. R^ = `a1a7fe9e`, whose parent is `17f1aea1`; R docs-only over `a1a7fe9e`; `a1a7fe9e` changes only `shared/legal/release.json` (`reviewedFinalDocuments` false → true, nothing else) and `legalR11Correction.test.mjs`. `4b679c6d`, `17f1aea1`, `b2c2bd95`, `4322fbc4`, `ca52807d`, `4eed3a5f`, `f5b4c195` are ancestors. Against live `4b679c6d`: exactly the 51 section-1 paths (= `assembly-inputs.json`): the reporter, `ncmecTestRun.mjs`, backend tests, `rora-frontend` src/tests/android/ios, `shared/legal/catalog.json` and `release.json`. **No SQL, no `supabase`; worker, portal, `priv-portal-dist` (hashes = the committed dist), `infra`, `scripts`, `.github` and every lockfile = live.** Native iOS/Android = candidate `b2c2bd95`; `rora-frontend` = `b2c2bd95` except the `UpcomingPolicy.test.mjs` r11 pin. **L11 `8087719c…` and its rollback `a8391885…` = the grant** (export and git). **357 bindings, `activationAllowed=false`**, effective 2026-12-02, `reviewedFinalDocuments=true`, the 4 pre-activation issues; catalog: r11 privacy present (`d28d9ff3…893a`), upcoming = r10 terms + r11 privacy. 3 Vercel guards false | `p0/source-integrity.json` |
| **Legal state = L11's precondition** | `GET /rora/main/legal/catalog` upcoming = `terms:2026-11-07.r10:061447ce159b0e4f` / `privacy:2026-11-07.r10:d9d31006a4682a3d`, `/legal/upcoming`, 31 days, published 2026-10-31T15:47:40Z, notified 15:49:18Z, effective 2026-12-02 | `p0/legal-catalog-before.json`, `p0/legal-precondition.json` |
| Restore point | **`rora-recovery-20261109T041932Z.cms`**, **289,435,517 bytes**, local file present, off-site copy verified by download (7 off-site points), no review required. Read at 01:34Z and **again at 02:14:22Z, immediately before L11**; backup untouched | `p0/restore-point.json`, `p0/restore-point-preL11.json` |

## API (step 2), NCMEC variables absent

By `rel.mjs deploy R 3a0d981b… 4b679c6d…`. The guard re-read 10/10 CI, the single prod-pin trigger, the prior as the active
deployment with canRollback=true, and health ok on the prior. It triggered **`426b7faf`** (01:56:39Z): BUILDING → DEPLOYING →
**SUCCESS 01:59:43Z** on exactly R. Health 200/ok with deployedSha = R; variables and unrelated services unchanged; 1
trigger. Evidence: `deploy/api-deploy.jsonl`, `deploy/post-api.json`.
- G-0: direct 403 / Cloudflare 200 on all 3 paths; health on R; version floors null (`deploy/transport-after-api.json`).
- Workers: the first health read (~20 s after boot) had none reported yet; polled until they had (02:00:49Z): **18
  workers, only `essential.account_deletion` non-ok**; known content `ready`; **photodna off** (`deploy/health-after-api.json`).
- Fingerprint unchanged (`9606481ce9f8bc4e`); `426b7faf` the only active API; `3a0d981b` canRollback=true.
- **NCMEC names all false: the manual reporter runs, exactly as on R2.2.9**; the API log of `426b7faf` (69 lines): 0
  "NCMEC reporter partly configured" lines (`deploy/ncmec-after-api.json`).
- **Served portal hashes: not read directly**, as in 2.2.6–2.2.9 (the portal path is a variable value, not read). The API
  was built from exact R, whose `priv-portal-dist` equals live and matches the committed dist hashes.

## prod-pin (step 3)

Steps 1–2 passed, nothing rolled back, HEAD = R, no tracked change. The grant's check printed **`fast-forward ok`** before the
one non-forced push, `4b679c6d2..c1e0562f6 → prod-pin` (02:01:04Z). **`git ls-remote`: `refs/heads/prod-pin` =
`c1e0562f607591bb36cc0bd63363f01a8894f86e`.** Railway's pin-triggered job **`75c98eeb-2407-4c64-9ba0-f5a29d2b78da`** (R,
branch prod-pin) was BUILDING at 02:01:26Z and left untouched; **SKIPPED** by 02:04:30Z; `426b7faf` still the only active API,
1 trigger, HMAC unchanged, every other service unchanged. Evidence: `deploy/prod-pin-check.txt`, `deploy/prod-pin-push.txt`,
`deploy/pin-trigger-observations.jsonl`, `deploy/pin-final.json`, `deploy/pin-trigger-final.json`.

## Web (step 4)

One production POST from exact R, ref `server/platform-sweep-2213-r`, existing configuration and guards (production target
re-checked = `dpl_7zzpcjfq…` first). **`dpl_631up54bANGLjHi6UbqfgWZQ97Bi`** READY 02:06:37Z; Vercel identity: production,
`gitSource.sha` = R, `rorasocial.com`, `app.` and `www.` all on it. Evidence: `web/logs/` (gitignored), `web/verification-step4.json`.
- **6/6 `/.well-known`** 200 `application/json`, no redirect, exact source hashes (unchanged).
- `/privacy` on all three hosts renders the current policy's notices with their catalog sha256.
- The served bundle on all three hosts contains `call-notice-island-body` (2.2.12 call notice island) and
  `av-phone-masonry__column` (2.2.10 masonry); both absent before.
- **`/child-safety` on all three hosts shows the new sentence** "Material that matches known child sexual abuse material is
  reported to NCMEC automatically; other confirmed material is reported by a designated person." (section 03 "What we do
  about it"; screenshots `web/*-child-safety.png`).

Check corrections (no failed deploy, no criterion weakened; first results kept): the page shows one section at a time and the
first check read only section 01 (`web/verification-first-check.json`; a chained rerun before the fix applied repeated it,
`web/verification-first-check-repeat.json`); the check now opens section 03 as a reader would. On www that click was blocked by
a service notice, which led to the finding below; the check records such a layer and closes it with its own Close button.

### Finding: "Can't reach Rora" on www.rorasocial.com (pre-existing; fixed by the owner in step 6)

On `www.rorasocial.com`, every public page showed the service notice "Can't reach Rora. The connection timed out." (4/4
loads; 0/8 on the apex and `app.`). Cause, read-only: the API sent no `Access-Control-Allow-Origin` for
`https://www.rorasocial.com` on the signed-out `/rora/main/me`, so the browser blocked it (`net::ERR_FAILED`).
`backend-logic/server.js` builds the CORS allowlist from `FRONTEND_URL`, `FRONTEND_ORIGIN` and `FRONTEND_ALLOWED_ORIGINS`,
none of which listed www; `server.js` and the variables were unchanged by this release, and the client's service-notice code
is unchanged since `dd94c0f1`: not caused by R2.2.13. The session advised the variable name and format only. **The owner
added `https://www.rorasocial.com` to `FRONTEND_ALLOWED_ORIGINS` and applied it with the NCMEC variables**; afterwards www's
`/me` answers 401 with `access-control-allow-origin: https://www.rorasocial.com` and www pages show no notice. Evidence:
`web/www-cors-finding.json`.

## L11 (step 5), SENSITIVE legal data

The restore point was read fresh at 02:14:22Z; the legal record was re-read through the API as exactly the precondition;
the file's sha256 was re-checked (export and git blob = `8087719c…`, rollback `a8391885…`) and framing-checked (one
transaction, `lock_timeout='5s'`, `statement_timeout='15s'`). Applied unedited with `psql -X -v ON_ERROR_STOP=1 -f`:
**COMMIT 02:14:29Z** (BEGIN, SET ×2, DO, INSERT 0 1, DO, UPDATE 1, DO, COMMIT). Its closing verification passed; its closing
row: `terms:2026-11-07.r10:061447ce159b0e4f | privacy:2026-11-10.r11:d28d9ff3fd6170fe | 31 | 2026-10-31 15:47:40+00 |
2026-10-31 15:49:18+00 | 2026-12-02`. Evidence: `apply/apply-L11.json` (log gitignored).
- **Database (READ ONLY):** the record = r10 terms + **r11 privacy**, `/legal/upcoming`, 31 days, the same 2026-10-31 events;
  the r11 row present (`d28d9ff3…`, version `2026-11-10.r11`); both r10 rows kept; documents privacy 7, terms 4
  (`apply/verify-L11-db.json`).
- **`GET /rora/main/legal/catalog`** upcoming = r10 terms + **`privacy:2026-11-10.r11:d28d9ff3fd6170fe`**, `/legal/upcoming`,
  31 days, published 2026-10-31T15:47:40Z, notified 15:49:18Z, **effective 2026-12-02**. No new 30-day clock.
- **`/legal/upcoming?document=privacy:2026-11-10.r11:d28d9ff3fd6170fe`** 200, "Version 2026-11-10.r11. Not in effect.";
  section 09 shows the new NCMEC paragraph; section 24 shows the 10 November changelog line (screenshots
  `web/upcoming-r11*.png`).
- **`/privacy`** on all three hosts shows the upcoming notice linking r11.
- Nothing was activated (`activationAllowed=false`); no user was emailed. Evidence: `web/l11-verification-step5.json`.

Check correction (no L11 failure): the r11 page shows one section at a time; the first check read only the page shown on
load (`web/l11-verification-first-check.json`); the check now opens sections 09 and 24.

## NCMEC variables (step 6), set by the owner

The session said "Ready for the NCMEC variables" and waited. The owner added `NCMEC_CYBERTIP_USERNAME`,
`NCMEC_CYBERTIP_PASSWORD` and `NCMEC_CYBERTIP_ENVIRONMENT` (= `production`, the owner's value; never read here), together with
the `FRONTEND_ALLOWED_ORIGINS` edit. A first check at 02:28Z (owner: "not deployed yet") found them still staged (names false,
fingerprint unchanged, no new deployment); the session did not apply them. After the owner's Apply:
- **`108e1616-ca80-46c4-91a8-d2084d550821`** SUCCESS on **R** (`c1e0562f`, branch prod-pin), the only active API, 1 trigger.
- **`/health` deployedSha = R**, 18 workers, only `essential.account_deletion` non-ok; known content `ready`; photodna off.
- **`envnames`: all three NCMEC names true.**
- API log since that deployment: **0** "NCMEC reporter partly configured" lines (97 lines at 02:33Z; **238 lines** at the
  final read 02:34:44Z).
- **New fingerprint `23892926af75a98c`.** Every other service unchanged.
- The automated reporter is therefore configured on R. It files only on a real known-content match; it was not exercised.
Evidence: `deploy/rail-step6-check.json`, `deploy/vars-apply-deployment.json`, `deploy/rail-after-vars.json`,
`deploy/ncmec-after-vars.json`, `deploy/ncmec-final.json`.

## Smoke (step 7), read-only, 02:33–02:35Z

| Smoke | Result |
| --- | --- |
| Health | `/health` 200/ok on R; 18 workers, only the expected `account_deletion`; known content ready; photodna off. **PASS** |
| Web | Vercel identity on R; 6/6 `/.well-known` unchanged; `/privacy` notices; both markers on all three hosts; `/child-safety` sentence on all three hosts, **www now with no service notice**. **PASS** (`web/verification.json`) |
| Legal | API upcoming = r10 + r11 with the same events and 2026-12-02; the r11 page with the paragraph and the changelog line; `/privacy` links r11 on all three hosts. **PASS** (`web/l11-verification.json`) |
| NCMEC | names all three present; 0 "partly configured" lines. **PASS** |
| G-0 final | direct 403 / Cloudflare 200 on all 3 paths; health on R. **PASS** (`smoke/transport-final.json`) |
| Calls, Aesthetic feed | owner-observed on the phones after the installs (not a session step) |

No social action, no report, no NCMEC submission.

## Rollback guidance (none run)

In this order (grant; proposal section 5):
1. **The NCMEC variables off (owner):** remove the three and Apply; that rebuilds R with the manual reporter. The older
   2.2.9 reporter must never run with them.
2. **API:** guarded rollback to `3a0d981b-dddb-4acd-8ca7-8295523374ef` (`4b679c6d`, canRollback=true).
3. **Web:** promote `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e`.
4. **L11, only if needed and on the owner's word:** `legal-r11-notice.rollback.sql` (`a8391885…`) points the record back at
   the r10 pair with the same events; the r11 row stays (append-only). Named restore point
   `rora-recovery-20261109T041932Z.cms`.
5. Reconcile prod-pin under the owner. Never `446995f5`, `79b56524` or `4d2327da`.

The `FRONTEND_ALLOWED_ORIGINS` www entry is independent of the release and can stay through any of these.

## Tools

All 10 published 2.2.9 tool hashes (`1292cdef`) and all 18 published 2.2.8 tool hashes (`eab8e6bd`) matched before
retargeting. `rel.mjs` `83ab9619…`, `ciGate.mjs` `91201d7b…` and `web-read.mjs` `e4ede77b…` are unchanged R blobs. Retargets
and new tools, with their sha256 (and the pre-use hash of the one tool changed after first use, `web-verify2213.mjs`), are in
`release-2-2-13-application/tool-hashes.json`. The redacted psql log and `web/logs/` are gitignored. The publication secret
scan (`publication-secret-scan.json`) covered every published file: 0 findings.

## Not performed / not touched

- No variable or secret set, changed, read or printed by the session (the owner set the NCMEC variables and the www origin).
- No NCMEC report or test submission; the reporter was never exercised. No other report or notice.
- No migration; no SQL other than L11 as written; no worker or portal deploy.
- No product code edit. No push to `main`. `prod-pin` moved only in step 3.
- No dashboard Deploy. No legal activation. Backup untouched.
- No backend-live gate confirmed. No store build or phone action. No social action. No user email.
- No relay checkout or service touched; no relay board tool used. `~/projects/rora` was only read, for `backend-logic/.env`.
- The two pre-existing untracked helpers under `release-2-2-5-deletion/` were preserved and not published.

Next, per the grant's part B: confirm the backend-live gate, have both phones install R2.2.13 in place, then test calls,
the Aesthetic feed and the Child Safety page on both phones.
