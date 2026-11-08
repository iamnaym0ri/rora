# Release 2.2.6 deploy verification (read-only)

Task `server-verify-deploy` / exec `server-mw737gq4-1qiem`, causation `9d798e8f-12e1-4b2e-bec9-3294ac5fe446` (the
owner's backend-live #2199). Release **R = `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`** (release-source #2198). The
owner's grant receipt is `64d4b3ea5` on `server/platform-sweep-226-r` (docs-only over R).

**Verdict: DEPLOY-VERIFIED.** No write, deploy, variable read or value, login or user email in this turn.

## Independent read-only checks (this turn, 8 Nov 00:23–00:35Z)

| Check | Result | Evidence |
|---|---|---|
| `/health` | 200 ok, **deployedSha = R**; supabase, sessionStore and redis healthy; **19 workers, 18 ok**. The one not ok is `essential.account_deletion` failed (`deletion_review_pending`: 2 purged deletions await the owner's portal verification; expected, S-05). `media_recheck` runs (29/29). Known content `ready`: arachnid_shield enabled, **photodna enabled=false, state `off`**; evidence store ready, alert route present, holds 0/0 | `evidence/release-2-2-6-verification/http.json` |
| G-0 | On both Railway edge IPs (69.46.46.98, 153.52.255.58): 3 protected paths answer direct **403 `origin_not_allowed`**, Cloudflare **200**. Direct `/health` 200 on R (the healthcheck exemption) | `http.json` |
| Version policy | iOS and Android: 200, `minimumVersion` null, `updateRequired` false | `http.json` |
| Legal (L10) | `GET /rora/main/legal/catalog` `upcoming` = **`terms:2026-11-07.r10:061447ce159b0e4f` / `privacy:2026-11-07.r10:d9d31006a4682a3d`**, `/legal/upcoming`, 31 days, published 2026-10-31T15:47:40Z, notified 15:49:18Z, effective 2026-12-02 (dates unchanged). R: 357 bindings, `activationAllowed=false` | `http.json` |
| Railway API | **`bb003461` SUCCESS on R, the only SUCCESS**. Pin build `5f773c46` SKIPPED (R). Rollback **`e0edeccd`** (868614a3) REMOVED with its image digest kept (canRollback=true is carried from the receipt; the CLI list does not expose it). Worker **`577d7bc1`** on `9f9cb210` is the newest worker deployment (SLEEPING, app sleep), unchanged | `railway-deployments.jsonl` |
| Git | `prod-pin` = R; `main` = `b4642c05` (unchanged) | `git ls-remote` |
| Web | All three hosts → **`dpl_Bsm1i7YR6HSZgJjpsj6QE7oktNJy`** production Ready. Rollback `dpl_9bKbUgsG…` still Ready. 18 served legal pages (6 paths × 3 hosts) equal a local vite build of R's exact `rora-frontend` (bundle names normalised). `/privacy` on all three hosts carries **all 6** current-policy notices with their catalog sha256, including **`deletion-interim`** and **`cloudflare-edge-check`** | `web.json`, `vercel.json` |
| Association files | All **6** URLs (3 hosts × `assetlinks.json` / `apple-app-site-association`): 200, `application/json`, no redirect, bytes = R's source | `web.json` |
| Catalog (audit role `rora_audit_ro`, READ ONLY) | **39/39 checks, 46 queries.** **44** `child_safety_cases` and **45** `cloudflare_notice_intakes`: columns, constraints, indexes, RLS, policies (0), triggers (0) and privileges equal the operator's post-apply receipt exactly. All 7 new functions are SECURITY DEFINER, `search_path=pg_catalog, public`, EXECUTE service_role only. Existing withhold/known-content constraints unchanged. **43**: the storage protect triggers, protect_delete md5 `998d324e`, API-role privileges, 0 storage policies, RLS on, and the verify's role closure (anon, authenticated, authenticator) all equal the 22:48Z capture. **05–42 unchanged:** every row of the 2.2.4 full-catalog baseline is present (tables 382, columns 3543, constraints 1469, indexes 919, policies 164, triggers 208, public + storage), and every addition is named (2.2.5's and 2.2.6's own). **31–42** equal their 2.2.5 receipts (functions with 42's md5s) | `catalog.json` |
| Counts | `child_safety_cases` 2; `cloudflare_notice_intakes` **0**; object withholds 0 (0 released); withhold events 0; essential error codes: 1 `deletion_review_pending`, 16 none; deletion requests: 2 purged | `catalog.json` |
| API logs (`bb003461`, boot → 00:31Z, 981 lines, aggregated) | Requests 74 2xx / 28 4xx, 0 5xx. Codes: `deletion_review_pending` 33 (expected), `media_purge_pending` 2 (the smoke's own media removal, retried and drained: the last heartbeats show pending 0, invalidation false), **`media_cleanup_sweep_failed` 1** (23:25:37Z, 20 s after boot; next ticks fine), `Platform probe latest-observation read failed` 1, `incident promotion skipped` 3. The last three also occur on the prior `e0edeccd` (1, 2, 38), so they predate this release | `api-log-aggregate.json` |

## Carried from the receipt (`64d4b3ea5`), not re-read

Each of these needs an identity or a setting this turn does not use:
- **D-066 runtime reads for 43–45:** service_role reads, and for 43 the Storage API list with the backend service
  key (200 / 0 items).
- **The bucket row:** `photodna-runtime`, private, 50 MiB, no MIME list, 0 objects. The audit role has no storage
  USAGE.
- **The 43 verify notices:** `roles: anon,authenticated,authenticator; delete protection: present`, then
  `migration_43_verify_passed`.
- **Variable names:** no `PHOTODNA_*` / `NCMEC_*` name exists, and the HMAC is unchanged.
- **The Railway rollback flag:** canRollback=true.
- **The re-check mode:** ON. The audit role gets 42501 reading it, as at 2.2.5; the worker runs.
- **Smoke reversal.**

## Observations (not blocking)

- `essential.account_deletion` stays failed until the owner verifies the 2 purged deletions in the portal (S-05
  design).
- The single boot-time `media_cleanup_sweep_failed` raises the media operator alert (platform mailbox) by design,
  and recovered on the next tick. The same one-off occurred on the two previous API deployments.
- The polling cadence remains a post-install check with the phones (receipt).

Evidence folder: `evidence/release-2-2-6-verification/` (`http.mjs`, `web.mjs`, `catalog.mjs` and their JSON,
`railway-deployments.jsonl`, `vercel.json`, `api-log-aggregate.json`).

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta 0. Skills used: none.
