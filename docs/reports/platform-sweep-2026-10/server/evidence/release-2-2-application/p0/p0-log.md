# PLATFORM-SWEEP release 2.2, P0 (owner grant 1 Nov 2026): MATCH

- **When:** 17:57–18:05Z, read-only.
- **R2.2:** `1a3d4bd4c4ca8a4c861b725ea3de61cbe27c542a` (release-source #1681; product `768e7c85`).
- **Clone / export:** `~/rora-ps-release22/wt` (own clone) and `~/rora-ps-release22/src` (git archive of R2.2; 40,058 files = the tree).

| Check | Result |
|---|---|
| **CI** (`rel.mjs ci R2.2`, R2.2's `ciGate.mjs` `91201d7b…`, ok=true) | Rora Baseline Checks **41279893656**, Secret Scan **41279893659**, Rora Backend Suites **41279893643** (incl. **Embed Worker Proofs**): every required job success. All 3 runs on R2.2 (push, attempt 1): every job that ran = success; one job `Public Schema Exposure Gate` = **skipped by its own `if:`** (main/PR only, reads the live catalog through a repo secret); R2.1's gated run 41253680890 skipped it identically |
| `/health` | 200 ok, `deployedSha` `78a8a608…` (R2.1), **18/18 workers ok**; knownContent `ready`, holds `not_ready` 0 / `matcher_error` 0 |
| API active deployment | **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`**: SUCCESS, R2.1, prod-pin, canRollback, the only active and the latest. **Prior and rollback target.** |
| Triggers | exactly 1 (`prod-pin`, `iamnaym0ri/rora`); `origin/prod-pin` = `78a8a608` |
| Variables fingerprint | `9606481ce9f8bc4e` (= R2.1's) |
| envnames | all 13 true: the L1 five, `RORA_ERROR_TRACKER_DSN`, `RORA_ORIGIN_LOCK_SECRET`, the six `APPLE_*` |
| Embed worker | active **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`** on R2.1 (SLEEPING, canRollback), **0 triggers**, worker variables `0e38658832554144`, worker `/health` ok |
| R2.2 | branch head = R2.2; R2.2^ = `768e7c85`; `git diff --name-only 768e7c85 R2.2` = the 3 docs files under `docs/reports/platform-sweep-2026-10/server/` |
| §1.3 trees | all equal: backend-logic `99902e07`, shared `21fe633b`, embed-worker `0fad2e61`, .github `20330c7f`, infra `f4f81a22` = `4f170af9`; rora-frontend `f3b7ce06` = `9b6e919c`; ios `50736967` = `35b27392` = R2.1; scripts, portal, priv-portal-dist, landing, waitlist, android = R2.1. Files vs R2.1: 60 / 2 / 3 / 1 / 2 / 46. Locks `c71cf5a5…` and `2105a67b…` unchanged. `git.deploymentEnabled: false` ×3 |
| Legal | `checkLegalRelease` = the 4 inherited issues; `assertLegalArtifactIntegrity({verifySources:true})` PASS, **349** source bindings; `activationAllowed=false`; effectiveDate 2026-12-02 |
| Hashes | `rel.mjs` `83ab9619…`; 22 `1cba01a1…`/`82564c22…`, 23 `50ac3c42…`/`5237e52d…`, 24 `a9611a72…`/`cba9a671…`, 25 `a36b728d…`/`4d1adc26…` (forward/rollback, all MATCH); PS-SEC-DB-063 rollbacks 01 `9a59dfe7`, 04 `e03f68c8`, 06 `23109a1d`, 11 `0d40852b`, 12 `0b519d5c`, 13 `99432442` all MATCH (never run). Since R2.1 the SQL directory changed in exactly these 14 files. `rel-worker.mjs` `10ce2566…` (imports release 2's `ciGate.mjs` `547d0ad2…`) |
| Web | production `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` READY on rorasocial.com, app. and www. (source `85b10e22`). **Web rollback target.** (Vercel CLI session had expired at 07:54Z; renewed with `vercel whoami` from the cached CLI 62.1.0 before this read.) |
| Prerequisite reads | `rora_audit_ro`, READ ONLY, PG 17.6 (`p0/prereq.json`, `p0/prereq-b.json`): every §3.1 item PASS for 22–25. Two extra reads were re-asked through `pg_catalog` because the audit role cannot see them otherwise (42501 on schema `storage`; `information_schema` hides columns without a privilege): all present. Default privileges in `public` for objects created by `postgres`: grants to `postgres` only (tables, sequences, functions; no PUBLIC EXECUTE) |
| Apply identity | `DATABASE_URL` connects as `postgres` (not superuser), owner of `verse_chat_messages` and `channel_hub_send_receipts` |
| Restore point | data host `rora-recovery-20261101T041548Z.cms`: succeeded 04:16:16Z, 262,228,241 bytes, 517 objects, `same_host`, review clean; 7 points; timer enabled, next 2026-11-02 04:17Z; no `offhost` key |
