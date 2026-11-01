# PLATFORM-SWEEP release 2.1: application receipt (owner grant, 31 Oct 2026)

- **Release commit R2.1:** `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd` (release-source #1608, product `4c77aa54`), following `release-proposal-2-1.md` at R2.1.
- **Where:** the owner-granted direct session on rora-Server, working in its own clone (`~/rora-ps-release21/wt`) and a git archive of R2.1 (`~/rora-ps-release21/src`). The shared checkout was not switched or modified.
- **Times:** all UTC, from 23:53Z on 31 Oct to 00:17Z on 1 Nov.

## Result

| Unit | Result | Rollback target |
|---|---|---|
| API | **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`**, SUCCESS on R2.1; `/health` ok on R2.1, 18/18 workers | Railway rollback to **`8e384f6c-50c9-4910-8d6d-733d62256560`** (R `85b10e22`) with `tools/rollback-api21.mjs`; second fallback `e192f47f-944f-4daa-a917-90f943774d8b`; never `446995f5`, `79b56524` or `4d2327da` |
| Embed worker | **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`**, SUCCESS on R2.1; worker `/health` ok | Railway rollback to **`853c5a44-1dda-4418-b5a8-91d145f9b3ac`** (R; F1 returns, failing safe) |
| Migration 21 | **applied and verified**; `/auth/providers` reports **apple true** 34 s after commit | Owner first unsets the `APPLE_*` variables, then `…_21_…rollback.sql` (`9df8429a`). It refuses while any Apple token is stored. |
| Web | not deployed; `dpl_BbpJ62dpwnFtaestwzM3c5QRCToQ` serves R2.1's web bytes | nothing to roll back |
| Smoke S1–S7 | **all pass** | — |
| Legal timers (F3) | node **v22.23.4** (nvm); both services exit 0; **one test alert sent (`{sent: true}`)** to `rora-contact@rorasocial.com` | restore the two pre-change env copies |
| Restore point | `rora-recovery-20261031T200416Z.cms` (data host, same host; migration 21 neither deletes nor rewrites rows) | — |

## 1. P0 (23:53–23:55Z, read-only): MATCH

| Check | Result |
|---|---|
| `/health` | 200 ok, `deployedSha` `85b10e22…`, 18/18 workers ok; knownContent `holding`/`not_checked` (062, expected), holds 0/0 |
| API active deployment | `8e384f6c-50c9-4910-8d6d-733d62256560`: SUCCESS, `85b10e22`, prod-pin, created 22:03:08Z, canRollback. **This is the deploy's prior and the rollback target.** |
| Triggers | exactly 1: `prod-pin`, `iamnaym0ri/rora`; `origin/prod-pin` = `85b10e22`; `main` = `b4642c05` |
| Variables fingerprint | `9606481ce9f8bc4e` (release 2 had `401132f6`; the change is the owner's `APPLE_*` variables) |
| Staged changes | one STAGED record from 22:04:20Z with an empty patch (`{}`, no services): nothing staged |
| `envnames` | the L1 five, `RORA_ERROR_TRACKER_DSN` and `RORA_ORIGIN_LOCK_SECRET` are all present. The six `APPLE_*` names on the API are `APPLE_CALLBACK_URL`, `APPLE_CLIENT_ID`, `APPLE_KEY_ID`, `APPLE_NATIVE_CLIENT_IDS`, `APPLE_PRIVATE_KEY` and `APPLE_TEAM_ID` (names only) |
| Embed worker | active `853c5a44…` on R (canRollback), no trigger, root `/embed-worker` |
| R2.1 | the branch head is R2.1, and R2.1^ is `4c77aa54`. `git diff --name-only 4c77aa54 R2.1` shows 4 docs files under `server/` |
| §1.3 trees | all equal:<br>- `backend-logic` `01ed6871`, `shared` `e2031476`, `embed-worker` `f259b081` and `.github` `4cba5746` = `bea6b2a7`;<br>- `rora-frontend` `b5abd635` differs from R only in `ios/App/App/PrivacyInfo.xcprivacy`, and `ios` `50736967` = `35b27392`;<br>- portal `587bf0b6`, priv-portal-dist `91e52c02`, infra `c373a48f`, scripts `da2e5c60`, landing `b7f56922`, waitlist `fa1f440d` and android `67e061c2` = R;<br>- `git.deploymentEnabled: false` on all three sites, and the lock `c71cf5a5` is unchanged |
| **CI** (`rel.mjs ci R2.1`, ok=true) | Rora Baseline Checks **41253680890**, Secret Scan **41253680901** and Rora Backend Suites **41253680886**: every job success |
| Hashes | `rel.mjs` `83ab9619…`, `ciGate.mjs` `547d0ad2…`, migration 21 **`fa181832…`**, rollback **`9df8429a…`** (PS-SEC-DB-721: the corrected file), `oauth-identities-usage.mjs` `ed3acd94…`, `rel-worker.mjs` `10ce2566…` |
| Legal | `checkLegalRelease` shows the 4 inherited issues; 349 bindings; `activationAllowed=false`; effectiveDate 2026-12-02 |
| Web | `dpl_BbpJ62…` is production on rorasocial.com, app. and www. |
| Migration 21 prerequisite | `oauth-identities-usage.mjs`, unmodified, as `rora_audit_ro` with `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`, READ ONLY (23:55:09Z): **all 11 sections equal the 31 Oct capture** (ACL, column ACLs 0, RLS, the 2 policies, triggers 0, the 3 SECURITY DEFINER functions with no anon/authenticated EXECUTE, views 0, dependents = 2 policies, publications 0, column absent, PG 17.6) |
| `/auth/providers` | google true, discord true, **apple false** |
| Restore point | `rora-recovery-20261031T200416Z.cms`: succeeded 20:04:41Z, 261,618,672 bytes, 511 objects, `same_host`, review clean; 7 points; the timer is enabled |

## 2. Migration 21 (owner-approved in this grant)

`tools/apply21.sh`:
1. checked the sha256 against R2.1's export;
2. ran `psql -X -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.sql` (postgres:17 client) exactly as written, inside the file's own `BEGIN; SET LOCAL lock_timeout = '5s'; … COMMIT`.

The run went from **23:56:15.6Z to 23:56:17.8Z**, with output `BEGIN, SET, DO, REVOKE, ALTER TABLE, COMMENT, DO, COMMIT` and exit 0. The drift guard and the after-guard both passed.

### Verify
Live catalog, privileged connection, every transaction READ ONLY and rolled back (`tools/m21-verify.mjs`, 23:56:46Z; `pass: true`):
- **ACL:** `{postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres}`. anon and authenticated hold nothing (0 entries; every `has_table_privilege` is false). There are 0 column ACLs.
- **service_role** holds SELECT, INSERT, UPDATE and DELETE (its ACL entry is unchanged, `arwdDxtm`), and so does postgres. RLS is on (not forced). The 2 policies are unchanged (`owner_select`, `owner_delete`, `user_id = get_app_user_id()`).
- **The column:** `provider_refresh_token_enc` is `text`, nullable, with no default, and carries the exact TRACK_B comment.
- **Client roles:** `SET LOCAL ROLE anon` and then `authenticated`, each running `SELECT 1 FROM public.oauth_identities LIMIT 0`, give **42501** for both.

### Other checks
- **D-066:**
  - **the backend's own probe:** `GET /rora/main/auth/providers` reports **`apple: true` at 23:56:51Z**, 34 s after commit, with no restart. Google and Discord are unchanged.
  - **direct:** as service_role, `count(*) FILTER (WHERE provider_refresh_token_enc IS NOT NULL)` = **0**, out of 8 identities.
- **Deletion manifest:** `tests/accountDeletionManifest.pgproof.mjs` against the live catalog gives **6/6** (124 entries / 132 columns).
- **API logs** (`8e384f6c`, since 23:56:15Z): 0 ERROR and 0 WARN, and 0 hits for `42703`, `PGRST204`, `oauth.apple` or `Apple storage`.

## 3. API deploy

`tools/rel.sh deploy 78a8a608… 8e384f6c-50c9-4910-8d6d-733d62256560 85b10e22…`, which hash-checks R2.1's `rel.mjs`.

| Time (UTC) | Step |
|---|---|
| 23:57:28 | CI gate ok (the three runs above) |
| 23:57:29 | Preconditions: one prod-pin trigger; prior = active, canRollback; `/health` ok on `85b10e22`; `varsBefore` `9606481c` |
| 23:57:30 | `serviceInstanceDeployV2` started **`98264d5f-a2ed-42cb-adf9-1ff9b8a7dde0`** |
| 00:00:23 | SUCCESS on R2.1 |
| 00:00:25 | **PASS**: `/health` 200 ok with `deployedSha` R2.1; variables unchanged; unrelated services unchanged; 1 trigger |

After the deploy:
- `98264d5f` is the only active API deployment.
- **knownContent was `ready` by 00:00:56Z with no upload** (062 is fixed live), and `holds.not_ready`/`matcher_error` stayed 0.
- Workers first listed 17/17. The `drift` worker registers only on its first 15-minute tick (`setInterval`, no run at start-up).
  - `essential.account_deletion` showed `failed` from 00:10:20Z for under 5 minutes. That is the known copy-review wait (PS-DEL-API-008/009), not a release mismatch.
  - **18/18 workers were ok at 00:15:37Z.**
- API logs since 00:00Z on `98264d5f`: 248 lines, all info, **0 ERROR and 0 WARN**.

## 4. Embed worker deploy

`tools/rel-worker.mjs deploy R2.1 853c5a44-1dda-4418-b5a8-91d145f9b3ac 85b10e22…`. This is the release 2 tool, unchanged (sha256 `10ce2566…`; its `ciGate.mjs` import is byte-identical to R2.1's).

| Time (UTC) | Step |
|---|---|
| 00:11:53 | CI ok |
| 00:11:56 | Preconditions: the worker has no trigger; prior `853c5a44` active, canRollback; worker `/health` ok; worker variables `0e386588` |
| 00:11:57 | Started **`99362cd7-9281-40fe-a4cf-8f6bd88d55db`** |
| 00:15:11 | SUCCESS on R2.1 |
| 00:15:12 | **PASS**: worker `/health` ok; worker variables unchanged; API unchanged; 0 worker triggers |

`99362cd7` is the only active worker deployment.

## 5. Web
No deploy. `rora-frontend` outside `ios/**` is byte-identical to R, so `dpl_BbpJ62…` already serves R2.1's web bytes.

## 6. Smoke (00:13–00:17Z)

The smoke ran as test account mr.test (50), through R2.1's `e2eSession.mjs` (a new session row, dropped after), in its private Verse 293. The media were a generated test pattern with a colour-square cover in `covr`, fresh bytes `427647d2…`. Ledger: `social-ledger.md`.

| # | Check | Result |
|---|---|---|
| S1 | `/health` | ok, `deployedSha` R2.1, 18/18 workers; knownContent **`ready`**, holds 0/0; after the smoke, window scans 1 at success rate 1 **PASS** |
| S2 | **F1**: post **3492** (job 105) | screened 2 objects: the video and 1 cover (`partOf`). `completed` 2, `scanned` 2, **`released: true`**, decision `release`. **Visible/clean at 00:15:51Z, about 23 s after create, without a person.** **PASS** |
| S3 | **F2**: the same bytes again, post **3493** (job 106) | upload **200** (no `media_upload_transient`); `completed` 2, `scanned` 2, `released: true`, visible/clean at 00:16:06Z. Part stages for that video: **2 stages, 2 distinct object keys, 2 distinct parent tags**, both in the new per-parent key shape, both `stored`. **PASS** |
| S4 | Reverse | 3492 and 3493 both `DELETE` 200, then `GET` 404; the session was dropped. **PASS** |
| S5 | Apple | `/auth/providers` apple true; API logs 0 ERROR/WARN since the deploy. **PASS** |
| S6 | G-0 (00:13:04Z) | Direct to the Railway edge: `/rora/main/legal/catalog`, `/auth/signup/mode` and `/auth/providers` all **403 `origin_not_allowed`**. Through Cloudflare all are **200**. `/health` direct is 200 on R2.1. **PASS** |
| S7 | Version policy | `minimumVersion` null on ios and android, `updateRequired` false. **PASS** |

Notes on the smoke:
- **S2's `expected` and `attachments`:** the worker does not save these two fields (`result.legacy` keeps `action, completed, scanned, released`). Under R2.1's `release_publication_hold`, `released: true` requires `completed == expected == scanned` and `attachments == ` the number of media, so with one attachment and `completed` 2 they were 2 and 1.
- **S3's count:** the audit role was refused on `media_upload_stages` rows (**42501**), so the count ran on the privileged READ ONLY connection, as release 2's row reads did. It printed counts only.
- **Residue:** the moderation state rows of 3492 and 3493 (`visible`/`clean`, with no post behind them). Their staged uploads and part stages expire through the cleaner (24 h).

## 7. Legal timers (F3, §3.6)

### Node 22
At 00:00:13Z, `nvm install 22` installed **v22.23.4** (`~/.nvm/versions/node/v22.23.4/bin/node -v` = v22.23.4; checksums matched).
- The `default` alias was not touched: its file still reads `lts/*`, dated April.
- However, the install refreshed nvm's LTS name cache. `lts/*` now names `lts/lithium`, which is not installed, so `nvm alias default` shows `default -> lts/* (-> N/A)` where it showed `(-> v24.14.1)` before.
- A fresh shell still resolves `node` to v24.14.1.

### Repoint (00:12:10Z)
One line per file. Mode 600 and line counts are kept (8 and 2), and no other line changed. The pre-change copies are on the server in a mode-700 directory and are not in this commit, because one holds the mail key.

```
~/.config/rora/legal-case-watch.env
-RORA_NODE_BINARY=/home/iamnaym0ri/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin/node
+RORA_NODE_BINARY=/home/iamnaym0ri/.nvm/versions/node/v22.23.4/bin/node
~/.config/rora/privacy-delivery-expiry.env
-PATH=/home/iamnaym0ri/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin:/usr/bin:/bin
+PATH=/home/iamnaym0ri/.nvm/versions/node/v22.23.4/bin:/usr/bin:/bin
```

### Runs
- **`rora-legal-case-watch.service`** (00:12:16Z): `ExecMainStatus=0`, `Result=success`; active 0, emitted 0, failed 0.
- **`rora-privacy-delivery-expiry.service`** (00:12:17Z): `ExecMainStatus=0`, `Result=success`; examined 0.
- Both timers resumed on their schedule.

### Mail
- **Mode:** the owner placed `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS` and `EMAIL_SENDER_MODE` in `legal-case-watch.env`; names only were checked. The database setting `system_settings.email_sender_mode` reads `"resend"` (READ ONLY). Nothing was added.
- **Test alert, 00:12:53Z:** one alert, sent through `systemd-run --user --wait --pipe` with the watcher unit's `WorkingDirectory=%h/projects/rora/backend-logic` and `EnvironmentFile=%h/.config/rora/legal-case-watch.env`.
  - The call was the timers' checkout's `shared/legalCaseAlerts.js` `emitLegalCaseAlert({caseReference: 'MAIL-PATH-TEST-R2.1', severity: 'test (no case)', deadline: 'none'})`, under node v22.23.4.
  - The checkout's `legalCaseAlerts.js`, `emailSender.js`, `systemSettings.js` and both timer scripts are byte-identical to R2.1's.
  - It refused unless the recipient was `rora-contact@rorasocial.com` and `RORA_LEGAL_ALERT_SEND=true`.
  - **Result: `{sent: true}` to `rora-contact@rorasocial.com`.** The subject is "Rora: restricted case review required" and the body names `MAIL-PATH-TEST-R2.1`.
  - The owner still has to confirm receipt in the mailbox. No user was addressed, and the key was never printed.

## 8. After this receipt
- `prod-pin` → R2.1 (§3.7), on the owner's word with this grant.
- The phones and the server's verification go through the coordinator (`phones-available`).

## Not done
- No SQL beyond the proposal's reads, migration 21 and its verification.
- No variable or secret set, changed or printed (envnames and the `APPLE_*` listing were names only).
- No code edit, no push to `main`, no legal activation (`activationAllowed=false`), no store build, no phone action, no dashboard Deploy.
- No social action beyond the ledgered smoke, and no email except the one test alert to the platform mailbox.
