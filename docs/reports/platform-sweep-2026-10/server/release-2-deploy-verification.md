# Release 2 deploy verification (read-only)

- Task: `server-verify-deploy`, exec `server-mvwx5fyt-m2337`, PLATFORM-SWEEP r3, 31 Oct 2026.
- Inputs: release-source #1582, R **`85b10e22ccc7936024b58d116487b95e304f324a`**. The owner's `backend-live` #1583. The application receipt `9cf3b145` on `server/platform-sweep-r` (`evidence/release-2-application.md`): owner grant plus amendment 1, applied 19:58–21:09Z.
- Evidence: `evidence/release-2-verify/`:
  - `probes.txt`;
  - `health.json`;
  - `railway-deployments.json`;
  - `catalog-verify.mjs` and `catalog-verify-results.json`.
- **Method:** only read-only checks: passive HTTP GETs, `railway deployment list` and `railway logs`, `vercel inspect`, and one READ ONLY database transaction as the audit role `rora_audit_ro` (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, so the privileged fallback is refused). No write, deploy, variable read or portal login. Names and counts only.

## Verdict: DEPLOY-VERIFIED (review-pass `deploy-verified`, bound to R)

| Check (coordinator's list) | Result | Evidence |
|---|---|---|
| `/health` | 200 `status: ok`, `deployedSha` = R, **18/18 workers ok** (including the new `takedown_alerts`, `held_texts`, `parent_links`), `knownContent.state: ready` (Arachnid Shield enabled; PhotoDNA `not_configured` by design) | `health.json` |
| One active API deployment on R | **63caf485** is the only SUCCESS (commit R, branch `prod-pin`). The owner's `prod-pin` move to R produced **bdcb62f2 SKIPPED** ("No changes to watched files"), as release 1 did, so 63caf485 stays live | `railway-deployments.json` |
| Embed worker | the only active deployment is **853c5a44** (commit R; SLEEPING is Railway's idle state) | same |
| Web | **`dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ`**, production, Ready, on rorasocial.com, app. and www. The receipt's API read shows `gitSource.sha` = R | `vercel inspect` ×3 |
| `main` / `prod-pin` | `main` = `b4642c05` (unchanged); `prod-pin` = R | `git ls-remote` |
| Migrations 05–20 | Objects derived from R's 16 files are all present: **tables 22/22, functions 50/50, triggers 10/10, indexes 25/25, role 1/1, schema 1/1** (the session-only `pg_temp` helper excluded) | `catalog-verify-results.json` |
| Spot checks | **RLS on, 0 policies** for each. Privileges match the migration GRANT lines exactly:<br>- `held_texts`: service_role S/I/U/D (11:144);<br>- `takedown_requests`: S/I/U, **no DELETE** (06:308);<br>- the 3 takedown removal tables: SELECT;<br>- `parent_links`: SELECT only (12:91);<br>- anon and authenticated: nothing on any of them | same |
| `rora_audit_ro` (14) | login, NOINHERIT, no superuser, createrole, createdb, bypassrls or replication; connection limit 3; read-only default set. This session ran as it (`current_user` = `rora_audit_ro`, `transaction_read_only` on); its row read of `held_texts` is refused **42501** | same |
| `authorize_owned_media_v4` (19) | md5 **`1592aaed67aacbe012d5030725b3fbe1`** (raw and CR-stripped) | same |
| 18 and 20 | 1 CHECK carries `child_grooming`; 1 admission state CHECK carries `'failed'` | same |
| D-066 runtime reads | **Live, through the backend's runtime identity:**<br>- `essential.takedown_alerts` (reads `takedown_requests`), `essential.held_texts` (`held_texts`) and `essential.parent_links` (`parent_links` and `parent_link_usage_retention_v1`): **28/28 successful runs each** on R;<br>- the public legal catalog serves the step-L record from the database.<br>The privilege inquiry shows service_role on every spot table. The receipt's per-migration `SET LOCAL ROLE service_role` reads carry | `health.json`; `probes.txt` |
| Legal catalog | `current` unchanged (`terms:2026-03-12…`, `privacy:2026-09-05…`): **nothing activated**. `upcoming` = the v2 pair, `noticeIntervalDays` 31, published 15:47:40Z, notified 15:49:18Z, **`effectiveDate` 2026-12-02**. `interimNotices` = `safety-checks-interim`, `release-2-interim`. `activationAllowed=false` is R's `shared/legal/release.json`, and the API runs R | `probes.txt` |
| `/privacy` on the web | 200 on all three hosts; the prerendered page (no JavaScript) shows **both** "Safety checks on images and videos" and "Further changes before 2 December 2026" | `probes.txt` |
| G-0 (047) | Direct to the Railway edge: `/rora/main/legal/catalog`, `version-policy` and `signup/mode` all **403 `origin_not_allowed`**; `/health` direct **200** (exempt). Through Cloudflare: all **200** | `probes.txt` |
| Version policy (057) | ios and android: `minimumVersion: null`, `updateRequired: false` | `probes.txt` |
| Country headers | `/rora/main/auth/signup/mode` through Cloudflare: `available: true` (the gate is enforced, so `cf-ipcountry` arrives with an approved country) | `probes.txt` |
| API logs since container start | 1695 lines, **0 ERROR, 0 WARN** | `railway logs 63caf485` |
| Rollback targets | API **`e192f47f`** (`662e3cf2`; REMOVED with its image digest; Railway rollback, receipt §7); worker **`2cce0a2c`** (`b4642c05`; image digest kept); web **`dpl_ALwXMC7jLxMR7LFhEepoQyzqSZpM`** (production, Ready). Never `446995f5`, `79b56524` or `4d2327da` | `railway-deployments.json`; `vercel inspect` |

## Known and handled separately (recorded, not failed on, not fixed here)

- **`essential.account_deletion`:**
  - 26/28 successful runs, now ok;
  - each run: due 2 (requests 3 and 4), skipped 2, failed 0;
  - the two unsuccessful runs are `copy_review_required` ("Cleanup incomplete; content remains hidden and the claim will retry").
  - This is 008's root copy review waiting for the owner as root (receipt §10). It fails safe: the content stays hidden.
- **F1** (receipt §9; P1 for users; fails safe): a post video with cover art is screened (video plus cover pass) but held for a person, because `release_publication_hold` counts the cover as extra media. For release 2.1.
- **F2** (P2; fails safe): re-uploading the same video bytes with a cover within 24 h hits `scan_part_reserve_failed`, which the user sees as a retryable upload error. For release 2.1.
- **F3** (ops, rora-Server): the legal timers' `RORA_NODE_BINARY` path and the missing mail key. An owner item for the 2.1 grant.
- **By design:** parent links have no portal screen (an app feature). Deletion requests are root-only in the portal.
- **The receipt's observation:** `rora_audit_ro` has USAGE on schema `net` through PUBLIC. Its sessions are read-only by default.

## What this does not cover

- No phone install, no portal action, no user-visible flow beyond the passive GETs.
- **Per-item live closure** of the fixed-unverified IDs happens at `server-verify-release`, after both phones install R.
- **Owner steps still open:**
  - the root deletion review (requests 3 and 4), then O-16;
  - the off-site R2 backup with the corrected wording (LEGAL-SLIP-1, receipt amendment 5);
  - F1–F3 in release 2.1.
- **No user email was sent** (owner rule, 31 Oct).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-deploy-verification.md
