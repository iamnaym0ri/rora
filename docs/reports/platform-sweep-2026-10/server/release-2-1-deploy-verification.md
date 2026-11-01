# Release 2.1 deploy verification (read-only)

- **Task:** `server-verify-deploy`, exec `server-mvx3gqwi-4o899`, PLATFORM-SWEEP r3, 1 Nov 2026.
- **Inputs:**
  - release-source #1608, R2.1 **`78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`**;
  - the owner's `backend-live` #1614;
  - the application receipt `5549b386` on `server/platform-sweep-r` (`evidence/release-2-1-application.md`: the owner grant, 31 Oct 23:53Z – 1 Nov 00:17Z).
- **Evidence:** `evidence/release-2-1-verify/`:
  - `probes.txt`, `health.json`, `railway-deployments.json`;
  - `catalog-verify.mjs` and `catalog-verify-results.json`.
- **Method, read-only only:** passive HTTP GETs; `railway deployment list` and `railway logs`; `git ls-remote`; one READ ONLY transaction as the audit role `rora_audit_ro`.
  - The audit-role read ran with `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, so no privileged fallback: `current_user` = `rora_audit_ro`, `transaction_read_only` on.
  - It read catalog facts only: no row read, no value printed.
  - No write, deploy, variable read or email.

## Verdict: DEPLOY-VERIFIED (review-pass `deploy-verified`, bound to R2.1)

| Check (coordinator's list) | Result | Evidence |
|---|---|---|
| `/health` | 200 `status: ok`, **`deployedSha` = R2.1**, **18/18 workers ok** | `health.json` |
| knownContent truthful (062) | **`ready`** (Arachnid Shield enabled, PhotoDNA `not_configured` by design); holds `not_ready` 0, `matcher_error` 0. The receipt records **`ready` by 00:00:56Z with no upload** after the restart: 062 is fixed live. It is never a fake `holding` | `health.json`; receipt §3 |
| One active API deployment on R2.1 | **`98264d5f`** is the only SUCCESS (commit R2.1, `prod-pin`, with image). See the observation on `b61936ac` below | `railway-deployments.json` |
| Embed worker on R2.1 only | the only active deployment is **`99362cd7`** (R2.1, with image; SLEEPING is Railway's idle state). Worker `/health` 200 ok | same, `probes.txt` |
| Web | **not deployed** (the receipt, §5): `rora-frontend` outside `ios/**` is R's. `/privacy` serves the prerendered page with both interim titles on rorasocial.com and app. (12,236 bytes each); www. answers 307 to the apex, which shows the same page. The `vercel` CLI isn't installed on rora-Server now, and nothing was installed in a verify turn, so the deployment id `dpl_BbpJ62…` is carried from the receipt | `probes.txt` |
| `main` / `prod-pin` | `main` = `b4642c05` (unchanged); **`prod-pin` = R2.1** (moved by the owner) | `git ls-remote` |
| Migration 21: column and comment | `provider_refresh_token_enc` is `text`, nullable, with no default; **its comment equals TRACK_B's exactly** | `catalog-verify-results.json` |
| Migration 21: grants | The table ACL is exactly postgres and service_role (8 privileges each); **anon and authenticated hold nothing** (each of the 8 `has_table_privilege` false, and no column SELECT). There are 0 column ACLs. **service_role** keeps SELECT, INSERT, UPDATE and DELETE (unchanged). RLS is on (not forced). The 2 policies are unchanged (`owner_select`, `owner_delete`, `{authenticated}`). The 3 SECURITY DEFINER readers have no anon or authenticated EXECUTE. PostgreSQL 17.6 | same; `pass: true` |
| D-066 runtime read | **Live, through the backend's runtime identity:** `GET /rora/main/auth/providers` → **`apple: {available: true}`**. That is the API's own service-role probe of the new column (`appleStorageReady`). Google and Discord are true. The receipt's direct service_role read gave 0 stored tokens out of 8 identities, and the live `accountDeletionManifest` proof gave 6/6 | `probes.txt`; receipt §2 |
| F1 (cover video auto-released) | Receipt S2: post 3492, video plus 1 cover, `completed` 2, `scanned` 2, **`released: true`**, visible without a person about 23 s after create. Reversed (DELETE 200, GET 404) | receipt §6 |
| F2 (same-bytes re-upload) | Receipt S3: post 3493 with the same bytes: upload **200**, its own part stages (2 stages, 2 object keys, 2 parent tags), released. Reversed | receipt §6 |
| Smoke reversal | Both posts deleted and the session dropped. The residue is the moderation state rows only (no post behind them), plus staged objects that expire through the cleaner. Ledgered in `social-ledger.md` on the R branch | receipt §6 |
| Legal catalog | `current` unchanged (`terms:2026-03-12:0fd2e027…`, `privacy:2026-09-05:067c5d43…`): **nothing activated**. `upcoming` = the v2 pair, `noticeIntervalDays` 31, published 15:47:40Z, notified 15:49:18Z, **`effectiveDate` 2026-12-02**. `interimNotices` `safety-checks-interim` and `release-2-interim`. `activationAllowed=false` in R2.1's `release.json` | `probes.txt` |
| G-0 (047) | Direct to the Railway edge (`--resolve …:69.46.46.38`): `/rora/main/legal/catalog`, `version-policy`, `signup/mode` and `auth/providers` all **403 `origin_not_allowed`**; `/health` direct **200** (exempt). Through Cloudflare: all **200** | `probes.txt` |
| Version floor (057) | ios and android: `minimumVersion: null`, `updateRequired: false` | `probes.txt` |
| Country gate | `/auth/signup/mode` through Cloudflare: `available: true` (an approved country) | `probes.txt` |
| API logs | `railway logs 98264d5f -d -n 3000`: 636 lines, **0 ERROR, 0 WARN** | `probes.txt` |
| Rollback targets | API **`8e384f6c-50c9-4910-8d6d-733d62256560`** (R `85b10e22`, REMOVED with image = still a rollback target), second fallback `e192f47f` (`662e3cf2`, with image); worker **`853c5a44-1dda-4418-b5a8-91d145f9b3ac`** (R, with image). Migration 21: unset the `APPLE_*` variables first, then rollback `9df8429a` (it refuses while any Apple token is stored). Never `446995f5`, `79b56524` or `4d2327da` | `railway-deployments.json`; receipt §Result |
| F3 (legal timers) | Receipt §7: node v22.23.4 through nvm, both env files repointed, both services exit 0, and one test alert returned `{sent: true}` to `rora-contact@rorasocial.com` only. **The owner confirms receipt in the mailbox** (not readable here) | receipt §7 |

## Observation (not a mismatch)

- **`b61936ac`:** the API service has a deployment `b61936ac-acf6-404a-84ed-4cd9a48aeb24` on R2.1 (`prod-pin`), created **00:19:34Z**, after the receipt ends. It is REMOVED with **no image**, and its build log ends `failed to fetch snapshot`. This is Railway's GitHub build for the owner's `prod-pin` move; release 1 and release 2 got a SKIPPED record at that step instead.
  - It never ran, and the live process is `98264d5f`'s: `/health` still holds the smoke's 00:15Z knownContent window.
  - Production is unchanged and still R2.1. So the `prod-pin` move went through, and the dashboard path can only build R2.1 (which is live).
  - Why the snapshot fetch failed is unknown; it may be how Railway handles the protected branch. It is worth one look by the owner in the Railway dashboard, **without pressing Deploy**.

## Not checked here, and why

- **The web deployment id:** no `vercel` CLI on this host now. The content was checked passively instead; it was not redeployed.
- **Smoke row reads:** the audit role cannot read rows (42501) by design. F1/F2 rely on the receipt's session-authenticated reads, and live `/health` agrees (window scans 1, success 1, holds 0).

## Register

- **PS-MON-API-062** → **verified** (live: `ready` without an upload after the restart).
- **F1** (PS-SAFE-API-906 surface) and **F2** (PS-SAFE-API-912/906): verified live by the receipt's S2/S3 smoke, consistent with live `/health`.
- **PS-SEC-DB-721** (iMac): its rollback file sha `9df8429a` was checked at P0. It is never run unless a rollback is needed.
- **PS-STORE-IOS-703:** the storage prerequisite is **live** (`apple: true`). 703 itself stays open for the iMac's full sign-in and revocation test (O-16 deletion proof; never accounts 28 or 30).
- **iOS PhoneNumber:** in R2.1's iOS tree (`35b27392`); on the iPhone with its next build of R2.1 (the iMac's call).

## Next

- Phones (`phones-available`, coordinator): android needs no rebuild; for the iPhone, a build of R2.1 or recording the installed ZIP is the iMac's call.
- Then `server-verify-release`.
- Release 2.2 continues on `server/platform-sweep-22`: CS6-PRESEND-1 next.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-1-deploy-verification.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-1-verify/
