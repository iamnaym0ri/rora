# PLATFORM-SWEEP release 1 (CHILD-SAFETY-L1): release receipt

**Task:** `server-verify-release`, exec `server-mvu7x7g6-smxot`.
**Release:** R `662e3cf2f48468b657189c424bf9c95a12ab5f41` (`server/platform-sweep-r`), release-source #1188, deploy-verified #1226 (`release-1-deploy-verification.md`).
**Inputs:** android-installed #1243, ios-installed #1247.
**Method:** read-only under batch brief §1.3:
- passive `/health`;
- the Railway CLI deployment list and logs;
- one REPEATABLE READ READ ONLY transaction, rolled back (`evidence/catalog/release-1-receipts.mjs`, results beside it);
- the receipts' artifacts fetched by exact commit and rehashed.

No write, deploy, variable read or phone action.

**Verdict: release-verified.**

## 1. The release is what runs

| Check | Result |
|---|---|
| `/health` (`evidence/release-1/health-release-verify.json`) | `status` ok, **`deployedSha` = R**. `knownContent`:<br>- **ready**, `arachnid_shield` enabled, PhotoDNA slot not configured;<br>- window **scans 2, successRate 1** (p50/p95 204 ms);<br>- holds **not_ready 0, matcher_error 0**;<br>- lastSuccess 2026-10-30T00:00:33.559Z, **lastError none**;<br>- configuration: 1 enabled matcher, evidence key present, evidence store **ready**, alert route present. |
| Active deployment | **`724afc3a` SUCCESS** (2026-10-29T23:52:56Z, commit R, branch `prod-pin`). This is the owner's redeploy after re-entering the Shield values. Earlier: `7078c707` (R, REMOVED, image kept), `a2063235` (SKIPPED), `c2a5d425` (`76f721a6`, the pre-L1 rollback target). |
| `prod-pin` | `origin/prod-pin` = R. |
| Logs (`724afc3a`, read-only, up to 500 lines per filter) | `"http_401"` 0, `"matcher_error"` 0. |

**The earlier http_401** (android #1235):
- Root cause per the coordinator: the Railway credential values were wrong; the owner re-entered them and redeployed (`724afc3a`).
- The server-side guard against padded values (trimming) is in server-work `c68a7c29` (§19). It is not in R and ships with the next release.
- During the 401 period the stage held uploads as designed (§3).

## 2. Both phone receipts bind to R

| Receipt | Artifact and binding | Physical/live result | Preservation |
|---|---|---|---|
| **Android #1243** (`e1c5351a`) | APK `s2-s2-ux2r.apk` sha256 `46caa42f…` (installed, before and after); R, `ca86a9e1` and `ccee4b3f` share frontend tree `d4121602…`. Rehashed and matching: `release1-upload-verified.md` `e6c3348c…`, `evidence/release1-retry/verification.json` `b2847904…`. | One native Send by account 30 into thread 2: upload `733c1dce` slot 0 → 201 stored, message 339; the image loaded and persisted. Unsent: `DELETE /messages/339` 200, absent on reopen. | Account 30: four original rows unchanged, five drafts, zero actions/mutations; session, push and CSRF cookies unchanged; no install, build, logout or network change. |
| **iPhone #1247** (`86fcb07a`) | App ZIP `527312c1…` rehashed, 152/152 assets (installed = `ccee4b3f`, no rebuild). Rehashed and matching: `receipt.json` `55bd32cc…`, `release1-iphone-receipt.md` `70465684…`. | One native post by account 28 (persona 1, private): post 3488 with media `8b2ec316`, released admission, visible, image rendered. Deleted: `DELETE 3488` 200, then GET 404, and 0 matches on the own profile. | Account 28: 5 recovery rows and journals exact, 2 drafts, 3 old failed, 0 mutations; WDA and forwards stopped. |

## 3. Server-side reconciliation (names, enums and counts only)

| Object | Live state |
|---|---|
| Message 339 | **Row absent** (unsend removes it). |
| Upload `733c1dce` (registry key from the product derivation) | Stage `published` (bound), not expired; its owned media object has `deleted_at` set. **0** storage objects remain under its staged folder. |
| Post 3488 | **Row absent.** |
| Media `8b2ec316` | Owner is account 28; `deleted_at` set; **0** storage objects remain. |
| **Cancelled Android operation `5d6d1532`** (two `503 media_upload_transient` holds while Shield answered 401) | **0** upload stages, **0** storage objects under its folder in any bucket, **0** client operation receipts. **1** client operation tombstone: the durable record of its cancellation, which stops a replay (by design; not temporary storage). **No orphaned temporary storage.** This matches the stage's contract: on a matcher error the bytes are dropped and nothing is reserved or written. **No reconciliation write was needed, and none was made.** |
| Known-content stores | `child_safety_known_content_pending` 0, `..._evidence` 0, `..._alerts` 0; `child-safety-evidence` bucket 0 objects (pending prefix 0). No match occurred, and nothing is pending. |

## 4. Register states

States are labelled by proof. The block (match) path stays fixture and disposable-DB only under the absolute testing rule; a live match proof is forbidden.

| ID | New state | Proof |
|---|---|---|
| PS-SAFE-API-001 (pipeline-L1 / D2-L5 at admission) | **verified** | Live readiness; 2 real benign scans through Shield (DM attachment and post entry points); both published and removed. Other entry points and the match path are proven by fixtures and the disposable DB. |
| PS-SEC-DB-003 (moderation history append-only, migration 02; supersedes SR-MODHIST-GRANT-01) | **verified** | Live catalog after the owner-granted application (deploy verification: catalog 36/36, D-066). **SR-MODHIST-GRANT-01 closes with it.** |
| PS-SAFE-API-005 (existing media quarantined on a match) | **verified** | Live: the hold and quarantine functions answer as service_role (D-066). Behaviour on a match by fixtures/disposable DB. |
| PS-SAFE-ADMIN-006 (portal report_pending view with a timer) | **verified** | Installed: the rebuilt `priv-portal-dist` is in R, and `deployedSha` = R. No case exists, so no rendered case view (a live case needs a match). |
| PS-SAFE-API-043 (L1 log nit) | **verified** | Installed (R); deployment logs clean. |
| PS-LEGAL-API-044 (L1 bound files) | **verified** | R carries the refreshed bindings; `activationAllowed=false`. |
| iMac PS-SAFE-API-709 to 714 (L1 review findings) | **proposed verified** (the iMac's IDs; the coordinator merges) | Their fixes are in R (`656d99b1`, iMac pass #1103/#1181), deployed and exercised by both live scans. |
| PS-SAFE-API-013 (D2-L4) | **open** (P0) | L1 match handling is live, but L4 needs the owner's NCMEC registration (O-1) and the portal flow. |
| PS-SAFE-INFRA-007 (Shield limits and test input) | **open** | UNKNOWN (owner supplies, O-11). |

**Pinboard:**
- PS-3.12 (Round 1 released, verified live, benign upload on both phones, `prod-pin` moved): **verified**.
- PS-U.04: **verified**.
- PS-U.01: **verified** (live on two entry points, the rest by fixtures).
- PS-U.03 (fail closed; Shield health in `/health`): **verified**. The 401 period is live proof: the uploads were held with `503 media_upload_transient` and nothing was staged (§3).
- PS-U.02 (match handling): stays **implemented**. Live readiness (evidence store ready, key and alert route present) is confirmed, but the match path itself is mock-only by rule.
- PS-3.11 stays in_progress (release 2 pending).
- PS-U.05 (backfill) stays open: a separate owner grant.

## 5. Follow-ups (do not block this release)

- **Cached Post Focus after deletion (#1247):** a client follow-up for android (shared client). Not a release blocker; no fix claimed.
- **The Shield credential trim** ships with the next release (`c68a7c29`).
- **The L1 backfill (PS-U.05):** owner grant, after this verification.
- **The owner moves `prod-pin`:** already at R. No action for release 1.

## 6. Queries

All queries are in `evidence/catalog/release-1-receipts.mjs` (results in `release-1-receipts-results.json`). It reads:
- `information_schema.columns` (column names) for `main_messages`, `rora_posts` and `owned_media_objects`;
- one row each from `main_messages` (id 339) and `rora_posts` (id 3488), as booleans and enums;
- `media_upload_stages` by the two derived registry keys (status, or a count);
- `owned_media_objects` by object id (owner match and the `deleted_at` flag);
- `storage.objects` counts, by folder prefix and for the media object's key;
- `client_operation_receipts` and `client_operation_tombstones` counts for `5d6d1532`;
- counts of the three known-content tables and of the evidence bucket.

No values beyond the receipts' own ids were printed.
