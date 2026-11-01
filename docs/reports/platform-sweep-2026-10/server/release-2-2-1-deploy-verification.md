# Release 2.2.1 deploy verification (read-only)

- **Task:** `server-verify-deploy`, exec `server-mvyc3lc0-idnoe`, PLATFORM-SWEEP r3, 1 Nov 2026 (21:21–21:45Z).
- **Inputs:**
  - release-source #1686, **R2.2.1 `e298456f4e6fdee3d46066e6f6bc922e0e666d42`** (proposal `release-proposal-2-2-1.md` @ `93ff98f6`);
  - the owner's `backend-live` #1687;
  - the grant receipt `d2132d35` (`evidence/release-2-2-application.md`, the owner's 2.2 grant session, 17:57–20:25Z).
- **Evidence:** `evidence/release-2-2-1-verify/`:
  - `probes.txt`, `health.json`, `railway-deployments.json`;
  - `catalog-verify.mjs` with `catalog-verify-results.json` and `run.txt`;
  - `page-hash.py`.
- **Method (read-only only):**
  - passive HTTP GETs through Cloudflare, plus direct to the Railway edge for G-0;
  - `railway deployment list` and `railway logs`;
  - `vercel inspect` (the cached CLI);
  - `git ls-remote`;
  - **one READ ONLY transaction as the audit role `rora_audit_ro`** (`RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, so there is no privileged fallback; `current_user` = `rora_audit_ro`, `transaction_read_only` on, PostgreSQL 17.6). It read catalog facts, privilege inquiries, and counts through `sweep_audit.row_count` (whole tables, or a time window). No row was read and no value was printed.
  - No write, deploy, variable read, data-host access or email.

## Verdict: DEPLOY-VERIFIED (review-pass `deploy-verified`, bound to R2.2.1)

| Check (coordinator's list) | Result | Evidence |
|---|---|---|
| `/health` | 200 `status: ok`, **`deployedSha` = `e298456f`**, **19/19 workers ok** (`essential.media_recheck` 41/41, `drift` 5/5) | `health.json` |
| knownContent | **`ready`**: Arachnid Shield enabled; PhotoDNA `not_configured` (by design); the evidence key and alert route are present. Holds: `not_ready` 0, `matcher_error` 0. Window: 150 scans, success rate 1, p95 433 ms (the re-check pass is scanning; no upload is needed) | `health.json` |
| API | the only SUCCESS deployment is **`e5fde932-bf87-413e-b88e-4d4589892014`** on `e298456f` (`prod-pin`, with image). `f8361b53` is SKIPPED ("No changes to watched files": the owner's `prod-pin` move) | `railway-deployments.json` |
| Embed worker | the only active deployment is **`8cba9d56-433e-4431-b69b-ceab29cd781c`** on `e298456f` (SLEEPING = Railway's idle state, with image). Worker `/health` 200 ok. Logs: 27 lines, 0 errors or warnings | same; `probes.txt` |
| `prod-pin` / `main` | **`prod-pin` = `e298456f`**; `main` = `b4642c05` (unchanged); `server/platform-sweep-r` = `5549b386` (unchanged) | `probes.txt` (refs) |
| API logs | `e5fde932`, 19:59:23Z–21:22:07Z: 1,488 lines, **all INFO** (0 ERROR, 0 WARN). 0 lines for withhold, fence or `media_withhold_unknown`. 4 INFO lines show the known deletion copy-review wait (`copy_review_required`, requests 3 and 4) | `probes.txt` |
| Web | **`dpl_3NQNSjGc6T4wBfoS8GbD7g2G4h3g`**, production, Ready, on rorasocial.com, app. and www. (`vercel inspect`). On `/privacy` (served static HTML, both hosts, 13,727 bytes), the paragraph hashes match the catalog: **`backups-interim` `4d97ea25…`**, `safety-checks-interim` `254dba5b…`, `release-2-interim` `a555c602…`. www. answers 307 to the apex, which serves the same page | `probes.txt`, `page-hash.py` |
| Migrations 22–25: objects | **476/476 catalog checks pass**: 22 89, 23 66, 24 262, 25 59. Every object the files create exists: tables, RLS on, indexes, triggers enabled, columns, functions. Every GRANT and REVOKE in the files holds, checked with `has_*_privilege` (and the ACL for PUBLIC). The proposal §3.3 extras also pass: exact service_role table privileges; anon, authenticated and the worker hold nothing; 24's five tables give no privilege to any API role; trigger types (22 guard BEFORE INSERT, recorder AFTER INSERT; 24 events append-only BEFORE UPDATE/DELETE; 25 BEFORE DELETE plus BEFORE INSERT guard); SECURITY DEFINER with a pinned `search_path`; the EXECUTE sets (`set_media_recheck_mode_v1` and `release_media_withhold_v1` for postgres only); 23's surface CHECK. The files parsed with 0 unparsed statements (sha256 22 `1cba01a1…`, 23 `50ac3c42…`, 24 `a9611a72…`, 25 `a36b728d…`, the R2.2.1 export) | `catalog-verify-results.json`, `run.txt` |
| Migrations 22–25: D-066 runtime reads | The audit role cannot `SET ROLE service_role`, by design. The runtime reads are the receipt's (as service_role, in `apply/verify-NN-after.json`) **plus live use by the backend's own identity since then**: `essential.media_recheck` 41/41 runs on `e5fde932` have checked **164** items (24's tables and functions); the R2.2.1 re-smoke wrote the S4 tombstones through 25's trigger and got lookups through the API; S2's prescreen job was claimed and finished by the worker role (23); S3 left a room receipt (22). Live counts (owner function `sweep_audit.row_count`): room receipts 1 and tombstones 0 (22); prescreen jobs 2 (23); Hub tombstones 4 (25). These equal the receipt's smoke residue | same; receipt §8–§10 |
| The withhold list | **0 withholds and 0 withhold events** (whole table, and since the switch). `media_object_withholds_v1()` itself runs only as service_role; its complete, empty envelope is the receipt's S5 on R2.2.1 (20:04Z). No `media_withhold_unknown` and no fence line in the API logs | `catalog-verify-results.json`; receipt §10 |
| Re-check | **ON, first pass running.** `media_recheck_mode_log`: 1 entry, changed since 20:05Z (the owner's `on`, with no `off` after it). The control row's cycle started since the switch (1) and has not completed (0). **164 of 513** items have been checked since 20:05:47Z, 24 of them in the last 15 minutes (an OFF tick writes nothing). Withholds 0, events 0 | same |
| `/auth/providers` | Google, Discord and **Apple `available: true`** (migration 21 storage, unchanged) | `probes.txt` |
| G-0 | direct to the Railway edge (69.46.46.98): `legal/catalog`, `version-policy`, `signup/mode` and `auth/providers` all **403 `origin_not_allowed`**; `/health` direct 200 (exempt). Through Cloudflare: all 200 | `probes.txt` |
| Version floor | ios and android: `minimumVersion: null`, `updateRequired: false` | `probes.txt` |
| Country gate | `/auth/signup/mode` through Cloudflare: `available: true` (an approved country) | `probes.txt` |
| Legal | `current` unchanged (`terms:2026-03-12:0fd2e027…`, `privacy:2026-09-05:067c5d43…`): **nothing activated**. `upcoming` is the v2 pair with **`effectiveDate` 2026-12-02**, 31 days notice, published 15:47:40Z and notified 15:49:18Z on 31 Oct. Three interim notices, each catalog hash recomputing from its own paragraphs. `release.json` at `e298456f`: **`activationAllowed=false`**, 349 bindings | `probes.txt`; release-source checks |
| Rollback targets | **API:** `f2b5aab7-3161-429f-ba55-8fb2b23b29e3` (R2.2, REMOVED with image), then `98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0` (R2.1, REMOVED with image). **Worker:** `00334ee5-02fc-451b-9fb6-76ec2b641ab6` (R2.2, image), then `99362cd7-9281-40fe-a4cf-8f6bd88d55db` (R2.1, image). **Web:** `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` (production, Ready), only after the off-site copy is turned off. Never `446995f5`, `79b56524` or `4d2327da` | `railway-deployments.json`, `probes.txt` |

## Not re-read here, and why (none is a mismatch)

- **The off-site copy (036).** It can only be read on the data host (`status.json`, root, over the tailnet) or in the R2 bucket (credentials only in the data host's `rclone.conf`). Neither is among the batch's relay read-only reads, so it was not touched. The carried evidence is receipt §6: `offhost.state = copied`, verified by download, and 1 object of 262,188,557 bytes in `offsite-backups`. **For the coordinator:** an owner-run read of `status.json` (names and counts) at the next grant, or an explicit allowance for this role.
- **The withhold envelope and the re-check mode value.** These are readable only by service_role, which the audit role cannot become. They are covered by counts and by the backend's own runs (above).

## Observations (not mismatches)

- **Re-check inventory 513 rows** now, against the receipt's `inventory` of 517 at 20:08Z (read through `media_recheck_status_v1`). The audit role cannot see which rows changed (row reads are refused). Media deleted since then is excluded by design, which would account for it. Not a safety concern: withholds and events are 0.
- **`essential.account_deletion` 39/41:** the two failed runs are the known copy-review wait (`copy_review_required`, PS-DEL-API-008/009; requests 3 and 4 await the root copy review). Its status is ok.

## Register (proposed states)

- **PS-FUNC-API-726 / CS6-HUB-RELEASE-RECEIPT:** live on R2.2.1. The lookup fix was verified by the receipt's S4 re-smoke, and 25's objects by this check. To be closed at `release-verified`.
- **PS-SAFE-API-912 items 1–2 (CS6-PRESEND-1 on Main DM, Look Into, Hub):** live; 23's objects verified here; S2 re-smoke `done/completed`.
- **PS-SAFE-API-723/724, PS-SEC-DB-727:** 24's objects verified here; withholds 0.
- **PS-SEC-API-725:** 22's objects verified here; S3 (receipt).
- **CS-6 item 5 / PS-U.05:** the switch is ON and the first pass is running (164 of 513); it stays in progress until the pass completes.
- **PS-OPS-INFRA-036:** the off-site copy is carried from the receipt; the restore proof is still open.
- **LEGAL-SLIP-1 / PS-LEGAL-API-042 (interim):** `backups-interim` live on both hosts with the catalog hash.

## Next

- Both phones build R2.2.1 in place under `phones-available` (the client is R2.2's, android `9b6e919c`), with the PS-FUNC-WEB-064 and PS-FUNC-IOS-722 physical proofs and a benign generated-image upload.
- Then `server-verify-release` bound to R2.2.1.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-1-deploy-verification.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-1-verify/
