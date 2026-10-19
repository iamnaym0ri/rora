# MAIN-B5 release proposal for combined R

**This is a proposal. Nothing in it has been deployed or applied.** It was finalized on 2026-10-18 from [release-steps-draft.md](release-steps-draft.md) (unchanged since server `9eea9318`, the commit the iMac passed in #374) by the owner's direct server session, under the owner's grant of 2026-10-18. That session finished `server-assemble` after the relay's `check_go` refused the A1 build (#387). Only this paragraph, §1 (with A1) and the hash re-confirmation line in §2 differ from the draft; the steps, SQL hashes, checks and rollback are the reviewed draft's, word for word. The owner decides it **as one bundle**: one approval for the routine steps, plus the sensitive steps listed separately. D4, D5 and D6 are sensitive steps the owner has already approved (2026-10-18). They are applied only under the owner's production grant, never through the relay, with rollback to Railway `19ff295a`. The owner usually grants a direct server session to run the steps marked **[operator]**. Steps marked **[owner]** are readings only the owner can take. The relay never deploys, changes environment variables or runs production SQL.

## 0. The decision

| Decision | Steps | What the owner approves |
|---|---|---|
| **One approval** | P0, D1, D2, D3, D7, B1, W1, V (A1 is inside R) | Four widening migrations, the API deploy of R and the website deploy of R. No environment, worker or configuration change. |
| **Sensitive, OWNER-APPROVED 2026-10-18** | D4 | Aesthetic (verse 1) becomes a public Verse with auto-join again, reversing MAIN-B4 step 5 for Aesthetic only (owner decision ~01:15Z, "approved for the release grant"). |
| **Sensitive, OWNER-APPROVED 2026-10-18** | D5 | Deactivate makes a persona dormant, with no purge timer (B5-14.2, P1–P4, P3 = no duration). A new function only. |
| **Sensitive (moderation and child-safety storage), OWNER-APPROVED 2026-10-18** | D6 | The CSAM option A preservation (B5-06.7): two restricted tables, the preserving function, and one extra refusal in the byte-removal gate. The owner chose option A on 2026-10-18 (~01:30Z) and asked for these migrations in this proposal. Applied only under the owner's production grant; API rollback to Railway `19ff295a`. |

## 1. What R is

| Item | Value |
|---|---|
| **R** | The commit at the head of `server/main-batch5-r` that carries this file, given exactly in the `combined-source` handoff (a file cannot contain its own commit hash). It is built from `ce477fc6` (the R3 lineage) and contains no Verse-lane commit. Its history is: `0ba4abd9` merge server, `cab12810` merge iOS, `b286d46c` merge client, `8dacbb31` assembly log, `3123dbcf` A1, then one docs commit (this proposal and the assembly evidence). |
| **R's code trees** | `backend-logic` `1c1e84847adb6806127d71524aee8e16136bf11c` (= server `9eea9318` plus only `priv-portal-dist`), `rora-frontend` `659b7db252cc164ec65a7adfbf00c8ad9f4e9ecb`, `shared` `e265ee5018fded00790763bdcfedc5c7d4b4b35b`, `infra` `05c948f48cb9ef0021620d19a472168e042663d6`, `rora-admin-portal` `32ac791c2dc61f4450a10686bf4bae081a98016f`, `embed-worker` `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770`. The docs commit changes only `docs/`. |
| **Inputs** | Server `9eea9318f00346b9be91948c2ade088aab3550ae` (iMac pass #374, server-complete #377). Client `3a2c4c5351943f94bf9ce0d60541ce6c08c7e766` (iMac client-review pass #385, on the physical iPhone). iOS `ec19d603937fae926b34d98ffd03e721540610bd` (server ios-review pass #358, ios-complete #352). |
| **Tree checks at R** | `rora-frontend/src` `985f658f…` = client; `rora-frontend/ios` `6c7be40e…` = iOS; `rora-frontend/android`, `tests`, `package.json`, `package-lock.json` = client; `rora-frontend/public` (with `.well-known`) and `vercel.json` = server, `git.deploymentEnabled:false`; `infra` and `embed-worker` = server = R2; `rora-admin-portal` = server; `shared` differs from both inputs only in `shared/legal/release.json` (the by-path merge, 349 bindings, `activationAllowed=false`). See [assembly/tree-verify-r.txt](assembly/tree-verify-r.txt). |
| **Production now** | API Railway deployment `19ff295a-51cc-42d3-bd3e-dcb0db29c360` serving R2 `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35`. `/health` `deployedSha` was read as `4bc50183…` on 2026-10-17. |
| **`backend-logic` vs `4bc50183`** | **Differs:** the B5 API changes, contracts C5-x in [contracts.md](../contracts.md). Recounted at R: 103 files (6,911 insertions, 692 deletions), of which 4 are the rebuilt `priv-portal-dist` and 99 are source, tests, fixtures and the SQL files below (6,777 insertions, 558 deletions). |
| **`shared` vs `4bc50183`** | **Differs:** only `shared/legal/release.json` source bindings, with `activationAllowed=false`. |
| **`infra` vs `4bc50183`** | **Identical** (tree `05c948f48cb9…`). |
| **Admin portal** | `rora-admin-portal` source differs (6 files): the Reports reason chips, context and Remove/Keep (C5-6.3), the Failed-delivery panel (C5-1.5), and the pinned CSAM panel with blurred media, root reveal, Remove-and-preserve and the NCMEC record (C5-6.7). The backend serves the committed build `backend-logic/priv-portal-dist`; **A1 rebuilt it into R** (`3123dbcf`, below). |
| **Website** | `rora-frontend` differs: the combined R web client, plus three hosting files (§4 W1). |
| **Environment and configuration** | **None.** No Railway variable, no Vercel environment, no secret, no worker setting (see the C5-11.6 worker note in §2). Links keep `FRONTEND_ORIGIN=https://rorasocial.com`. The automatic-deploy guards stay: Vercel `git.deploymentEnabled:false` (unchanged in `vercel.json`) and no automatic API trigger. |

### A1. Admin-portal build, inside R (assembly; not a production step): DONE

`npm ci && npm run build` in `rora-admin-portal` writes `backend-logic/priv-portal-dist` (vite `outDir`). That output is committed into R as `build(admin-portal): rebuild priv-portal-dist …`, as in earlier batches (`982808d5`). `check_go` denied the build in `server-continue-after-source` (2026-10-17) and again in `server-assemble` (#387), so **the owner's direct session ran A1** on 2026-10-18 at 18:48–18:49Z, under the owner's grant.

**A1 commit:** `3123dbcf3003383e53890bd60f92b7c10973813a`, `build(admin-portal): rebuild priv-portal-dist with the B5 Reports reasons, Remove/Keep, Failed-delivery and CSAM panels (A1)`. It changes only `backend-logic/priv-portal-dist` (4 paths).

**Asset receipt** (inputs: portal tree `32ac791c…` = server; `package-lock.json` sha256 `3181c4b50234e806f432521f2377930d1610bc0e7a7cb34edf032ed4056317ea`; node v24.14.1, npm 11.11.0, vite 6.4.1):

```
1291f4eff02899c11789ed0eddffa55fcec37433fece927cb3374b3f8be49f9b  assets/index-BYDS45IZ.js
e40bce05d0dd93130a7cfb19fd1cb807f8890b61eec2838943152db6f938fdc6  assets/index-gWww-0Dk.css
4e1433bcb4ed3ece1e76feb7f606b1d58955ba6d75976e6363deb05a90d2bef4  index.html
```

It replaces the B4 bundle (`index-7XV-J6AN.js`, `index-SruM_Mj3.css`). `index.html` changes only the two asset names.

**Check (in R, no production access): PASS.** `assets/index-BYDS45IZ.js` contains `Failed delivery`, `/decide` and `Reveal (root, audited)` (one occurrence each), and `privPortalMount` passes 10/10 at R. After B1, the owner sees the reason chips in the portal (its base path is the private `/p/<token>`).

**Other checks at R (assembly, no production access):**
- **Client build check:** `npm ci` and `npm run build` of `rora-frontend` (prebuild contract tests, the legal-release check, `vite build`, and the private-data-plane bundle assertion: 69 text assets, 0 forbidden findings). Local only; nothing committed.
- **Backend B5 Vitest set:** 44 files, **944 tests pass** ([log](assembly/vitest-r.txt)). `node:test`: media review 15/15, portal mount 10/10, chat limits 31/31, message media safety 23/23 ([log](assembly/node-test-r.txt)).
- **Legal:** `checkLegalRelease.mjs` reports only the 4 inherited readiness issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`); no binding mismatch; `activationAllowed=false`.
- **SQL:** all 15 files in §2 hash exactly to the list below at R, which is the list the iMac reviewed (#374).

The receipt for these checks is [assembly/a1-and-checks-r.md](assembly/a1-and-checks-r.md).

## 2. Database migrations

All files are in `backend-logic/scripts/sql/`, and each was proven on disposable PostgreSQL 17.6. **D1, D2, D3, D5, D6 and D7 run before B1, in this order.** D4 is safe in any order relative to B1; apply it with or after B1.

| # | File (sha256) | Change | Sensitivity and locking | If skipped |
|---|---|---|---|---|
| **D1** | `MAIN_B5_2026-10-17_report_reason_categories.sql` `1faafbf9b2f0…e6`, rollback `…rollback.sql` `eac7707dcc00…47` | Widen `content_reports_reason_code_check` with `hate_speech` and `violent_content` (C5-6.1) | **Moderation table** (AGENTS.md): widening only; no row rewritten. Transaction 1 is a catalog-only DROP/ADD `NOT VALID` under ACCESS EXCLUSIVE, lasting milliseconds and bounded by `lock_timeout` 5 s. Transaction 2 is VALIDATE under SHARE UPDATE EXCLUSIVE, which blocks no reads or writes. | Those two reasons answer `503 report_unavailable` |
| **D2** | `MAIN_B5_2026-10-18_comment_operation_receipts.sql` `d5adcf98f92f…86`, rollback `f9627eff9c45…a3` | Three new receipt kinds; nullable `client_operation_id`/`client_request_hash` on `profile_verse_comments` with the existing `record_client_operation` trigger; `service_role`-only `mutate_owned_rora_comment_v2` and `mutate_owned_profile_verse_comment_v2` (C5-1.4) | Moderate: widening; nullable columns (catalog-only, no rewrite); no FK, so the purge guard is unaffected; no RLS or grant change on existing tables; the new functions are `service_role` only. Proof 10/10. The runtime identity is proved on **one persistent role-switched client** (`service_role` with BYPASSRLS, as live): both v2 functions, plus the read of the new column; anon and authenticated are refused (review of c27eca4c). | Keyed comment edits and Profile comment creates answer `503 reliable_operation_unavailable` |
| **D3** | `MAIN_B5_2026-10-18_bug_report_failure_dedup.sql` `c88b201189fe…9f`, rollback `0eec304394e7…62` | Unique partial index `bug_reports_failure_operation_uidx` (C5-1.5, review R1) | Low: a new index. Its preflight refuses if duplicates exist; 0 duplicate groups live on 2026-10-17. SHARE lock on `bug_reports` until COMMIT (4 rows). | Two concurrent "Report bug" taps may file two reports |
| **D4** | `MAIN_B5_2026-10-18_aesthetic_public.sql` `c41e0244a11e…d6`, rollback `c25fb00b3ebe…a0` | Verse 1 `visibility` `invite_only` → `public`, guarded by B4's identity preconditions (C5-12, B5-12.2) | **SENSITIVE, OWNER-APPROVED 2026-10-18.** It rewrites an existing row and changes access semantics. With the B5 backend: Aesthetic posts follow the public-Verse rule; non-members may join from a share or preview; the Library lists it under Public; new users are joined to it again. The existing triggers recompute verse 1's media authority. A re-run is a no-op; drift refuses. | B4's behaviour stays: first generation, Invite-only shelf, no auto-join |
| **D5** | `MAIN_B5_2026-10-18_dormant_subaccounts.sql` `b0484d6cf646…91`, rollback `4d0f21c64aa6…c9` | `set_self_verse_identity_dormant_v1`: Deactivate makes a self-Verse persona dormant. Membership `inactive`, `deactivated_at`, **no `purge_after`**, `acc_settings.deactivation.mode = 'dormant'`. It refuses the owner, a banned membership and a persona that has left (C5-14.2, B5-14.2) | **SENSITIVE (persona lifecycle), OWNER-APPROVED 2026-10-18** (P1–P4, P3 = no duration). A new function only: no row rewritten, no table, RLS or existing grant changed; `service_role` EXECUTE only. Leave keeps its 30-day purge. Proof 10/10, beside the live leave and restore functions. | `POST /cockpit/deactivate` on a self-Verse persona answers `503 deactivate_unavailable`; it never falls back to Leave |
| **D6** | `MAIN_B5_2026-10-18_child_safety_preservation.sql` `b014c411b36e…38`, rollback `04571ff239b0…b6` | CSAM option A preservation (C5-6.7, B5-06.7). Two RLS-on tables with no privilege for `service_role`, `anon` or `authenticated`: `child_safety_preservations`, one written-once snapshot per case and subject, and `child_safety_preserved_media`. Also `preserve_child_safety_report_subject_v1`, `child_safety_preservation_status_v1`, and `begin_media_storage_removal_v1` patched from its live definition to refuse a preserved object | **SENSITIVE (moderation and child-safety audit storage), OWNER-APPROVED 2026-10-18** (CSAM option A). Applied only under the owner's production grant. New tables and functions. The one change to an existing function is a stricter refusal, inserted beside its two existing hold checks; drift refuses and changes nothing. No existing row, RLS or grant changes. Nothing prunes preservations (retention past one year is a later owner decision). Under each object's storage fence the preservation **refuses** an original whose deletion already began (review R7), so a returned date means every referenced original is held against every deletion through the gate. The rollback refuses while any evidence exists. Proof 13/13, beside the live gate, fence and case functions, including both race orders and a partial multi-object rollback. | Remove on a CSAM report answers `503 child_safety_preservation_unavailable` and removes nothing. With D6, an original already being deleted gives `409 child_safety_preservation_incomplete`, so the operator quarantines it from its queue item instead. |
| **D7** | `MAIN_B5_2026-10-18_lookinto_five_attachments.sql` `f011144ae9b3…e0`, rollback `fcc5c20971c2…72` | `commit_staged_verse_dm_v1` accepts 1–6 stages instead of 1–4 (5 files plus a GIF, C5-11.6). Patched from the live definition: exactly one token changes | Low. One widened bound; ACL, owner and SECURITY DEFINER kept; per-file 50,000,000 unchanged; drift refuses. Proof: the B4 native-commit suite plus the D7 check, 19/19. | A Look Into message with 4 or 5 files is refused (`invalid_staged_message`); Main DMs are unaffected |

**Full sha256:**

```
1faafbf9b2f08a6503303a7642544789b1bf8f37fe210cd06de2a9037b2300e6  MAIN_B5_2026-10-17_report_reason_categories.sql
eac7707dcc00e03600848098afc876a6ead46d7ee439b87538614adf7a944f47  MAIN_B5_2026-10-17_report_reason_categories.rollback.sql
d5adcf98f92f8dc0a4b200c70c1b837bf6beff79fba5c401637e9021d2758e86  MAIN_B5_2026-10-18_comment_operation_receipts.sql
f9627eff9c451ff290b8824d9247d43fa05d8c749fb7117103e1668997d3a472  MAIN_B5_2026-10-18_comment_operation_receipts.rollback.sql
c88b201189fef646fee577099439146096b89372f8e4f8683c0248d7a57caf39  MAIN_B5_2026-10-18_bug_report_failure_dedup.sql
0eec304394e7a0d43d50da6192f0d7774c7224c9cb4e1ff5cf6e3f0115bbbd62  MAIN_B5_2026-10-18_bug_report_failure_dedup.rollback.sql
c41e0244a11e73d7ef78ae52de742c86841fe7cfa6ccd23203d1f557052b85d6  MAIN_B5_2026-10-18_aesthetic_public.sql
c25fb00b3ebea2cd07204059e95bf5d6f7514b6a403a0a9f0c44ce3d6f4121a0  MAIN_B5_2026-10-18_aesthetic_public.rollback.sql
b0484d6cf64665dd9108174888b4dcecbdb68020b6ce6be7d342bd81f4745491  MAIN_B5_2026-10-18_dormant_subaccounts.sql
4d0f21c64aa681f734f32a107c4ce5eff14504a6cc52f464c387de2ad919f4c9  MAIN_B5_2026-10-18_dormant_subaccounts.rollback.sql
b014c411b36ee55a2d80c70a1cd3e1f3504dff3101b1ebd355092a2993849738  MAIN_B5_2026-10-18_child_safety_preservation.sql
04571ff239b02ec127ced07b04f4ad5b4698982c00a1179ef24a658ab992fab6  MAIN_B5_2026-10-18_child_safety_preservation.rollback.sql
f011144ae9b35f07936b53aff7ab9df3422241ffaf8a8ca35778be9f076ed4e0  MAIN_B5_2026-10-18_lookinto_five_attachments.sql
fcc5c20971c2fbd2249a42c115516b456c41145bc4ea76d4783a0359b6368c72  MAIN_B5_2026-10-18_lookinto_five_attachments.rollback.sql
ac55d2675339c450e0605ea4ac92888cf1447ee5b3f9e772871fbba75c969c57  MAIN_B5_verify_readonly.sql
```

**Re-confirmed at R (2026-10-18):** `sha256sum -c` passes for all 15 files, and each file is byte-identical to server `9eea9318`. Before applying each step, the operator checks its file again against this list.

**C5-11.6 worker budget (no change proposed):** the media worker (`adorable-analysis`, 5 GB limit, 2 video and 2 image slots) screens one object per job.
- **The budget:** B4's capacity bound reserves 2.5 GiB above the worker's normal 24-hour peak for the 2/2 slots: 1.25 × (2 × 240 MiB per video job + 2 × 768 MiB per image job). B4 observed only **about 0.1–0.3 GiB of margin left above that reservation** (`main-batch4/final-report.md`, row P). That margin is real and thin.
- **What 5 files change:** nothing in that budget. Each job holds one object, at most 50,000,000 bytes, and the slots cap how many run at once, so a 5 × 50 MB message still has at most 2 video and 2 image jobs in memory. It doesn't consume any of the 0.1–0.3 GiB.
- **Risks that remain:**
  - **Latency:** a full message is five queued jobs, about three rounds instead of two, so it stays held a little longer, and bursts queue longer.
  - **Margin:** the thin B4 margin is unchanged by B5 but still a watch item. If the worker's 24-hour peak grows (models, traffic), the owner's options are fewer slots (2/1 needs 1.6 GiB) or a larger limit. Neither is proposed here.
- **No five-file load test was run;** this is the arithmetic bound, not a measurement.
- **Other effects:** storage per message is up to 250 MB. API staging stays one file per request (`msg-upload` 30 a minute).

**Read-only verification script:** `MAIN_B5_verify_readonly.sql` returns one row per check (`step`, `check`, `ok`, `detail`). Run it inside `BEGIN TRANSACTION READ ONLY; … ROLLBACK;`. **Pre-release baseline (2026-10-18, live, read-only)** is in [evidence/verify-readonly-pre-release.txt](evidence/verify-readonly-pre-release.txt):
- every D1–D7 row is `f`;
- the D3 duplicate preflight is `t`;
- the invariants are `t`: RLS on the five touched tables, the anon and authenticated grant signature, and Tech/Anime/Car still invite-only.

After each step, that step's rows must read `t` and the invariants must still read `t`.

## 3. Order of operations

| # | Step | Who | Verify (read-only) |
|---|---|---|---|
| **P0** | Preflight: `/health` `deployedSha=4bc50183…`, `status=ok`; the Railway API's active deployment is `19ff295a` and there are no automatic triggers; run `MAIN_B5_verify_readonly.sql` and expect the baseline above; **note the current Vercel production deployment ID of project `rora`** (`prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`, scope `joshua-nyamoris-projects`) for rollback. | operator | Every read matches. Any drift: stop and report. |
| **D1** | Apply D1. It runs as two transactions, so execute the whole file and don't wrap it in one transaction. | operator | D1 row `t` |
| **D2** | Apply D2 | operator | D2 rows `t` (kinds CHECK, columns, trigger, functions and privileges). **Runtime-identity read (D-066):** one `SELECT client_operation_id FROM profile_verse_comments LIMIT 1` through the backend's service role succeeds. |
| **D3** | Apply D3 | operator | D3 rows `t` |
| **D5** | Apply D5 (owner-approved) | operator | D5 row `t` |
| **D6** | Apply D6 (owner-approved, sensitive) | operator | D6 rows `t`. **Runtime identity (D-066):** through the backend's service role, `SELECT * FROM child_safety_preservation_status_v1('{}')` returns 0 rows without error, and `SELECT 1 FROM child_safety_preservations` is refused (`42501`), as intended. |
| **D7** | Apply D7 | operator | D7 row `t` |
| **B1** | Deploy R to the Railway API (project `694d97d3-76cc-4fac-a1e0-1c376221b722`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`). Use the same guarded, GitHub-sourced method as B4 (`release-application-2ccb0ec0.md`), so that `RAILWAY_GIT_COMMIT_SHA` = R. Don't push `main`; don't merge. | operator | `/health` `deployedSha=R`, `status=ok`, workers all ok. The previous deployment is `REMOVED` or inactive. See §5 for the probes. |
| **D4** | Apply D4 (owner-approved). | operator | D4 row `t`; invariants `t`. `GET /verses/discover?section=public` (signed-in fixture) lists `aesthetics` with `join_mode: "public"` and `library_section: "public"`; `?section=predefined` lists `anime`, `car`, `tech`. |
| **W1** | Website deploy of R to Vercel project `rora` (root `rora-frontend`) as a deliberate production deployment from R's exact source, after B1. Git deploys stay disabled. | operator | §4 checks |
| **V** | The owner confirms Backend live for R on the relay. The server then publishes `deploy-verified` (read-only), and only after that do the phones install R. | owner, then server | `deploy-verified` bound to R |

**Why this order:**
- D1–D3, D5–D7 first, because the B5 code writes the new reason codes, kinds and columns and calls the new functions. The old R2 code ignores all of them: it never calls the dormant or preservation functions, and never sends more than 3 files. So applying them under R2 is safe.
- D6's gate refusal applies to R2 too. Under R2 nothing writes preservations, so the gate refuses nothing new.
- W1 after B1, because the website's crawler rewrite targets the B5 API card (`/s/…?card=1`).

## 4. W1: website and domain

**R's website build carries the combined R web client** to every web user, plus three hosting changes:

| File | Change | Requirement |
|---|---|---|
| `rora-frontend/vercel.json` | A crawler-only rewrite: `/s/:path*` with a known preview-bot user agent and no `rora_web` query goes to `https://api.rorasocial.com/s/:path*?card=1`. People still get the SPA. The existing headers, the SPA fallback and `git.deploymentEnabled:false` are unchanged. | B5-09.15 / B5-10.1 (C5-9.15) |
| `rora-frontend/public/.well-known/assetlinks.json` | Adds the installed build's signer `28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56` (2883ac87) next to `4B:7C:F5:6F…`. Without it, Android can't verify App Links for the phone's installed build. | B5-09.16 / B5-10.1 (C5-9.16) |
| `rora-frontend/public/.well-known/apple-app-site-association` | Excludes `/s/*?rora_web=1`, the web-open copy of a share link, so "Open in browser" stays in the browser and doesn't loop into the app | C5-9.16 |

**Live before W1 (2026-10-17, read-only):** both hosts serve both association files `200 application/json` without redirects. Neither has the 2883ac87 fingerprint or the `rora_web` exclusion yet, and a Discordbot request for `/s/profile/x` returns the SPA (no `og:title`).

**Checks after W1** (on both `rorasocial.com` and `app.rorasocial.com`; no redirect; `Content-Type: application/json` for both association files):
- `curl -sI https://<host>/.well-known/apple-app-site-association` gives 200 `application/json`, and the body contains `rora_web`.
- `curl -s https://<host>/.well-known/assetlinks.json` lists both fingerprints.
- `curl -s -A 'Discordbot/2.0' https://rorasocial.com/s/profile/<public username>` contains `og:title` and `twitter:card`.
- `curl -s -A 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' https://rorasocial.com/s/profile/<public username>` returns the SPA `index.html`.
- `curl -s -A 'Discordbot/2.0' 'https://rorasocial.com/s/profile/<public username>?rora_web=1'` returns the SPA, so there is no loop.
- The served HTML entry and its JS/CSS graph come from R (asset receipt, as in C7 R7).

**App Links verification, after the R install (android, read-only):** `adb shell pm get-app-links com.rorasocial.app` shows `rorasocial.com` (and `app.rorasocial.com`, if declared) as `verified` for the installed signer 2883ac87. If it shows `1024`/`none`, run `adb shell pm verify-app-links --re-verify com.rorasocial.app` (read-only toward the account and its data) and read it again. This requires android's manifest to declare the host with `autoVerify` (android's part of B5-09.16).

**iPhone:** Apple's CDN caches AASA, so expect a delay of up to about a day. The imac verifies with a link tap on the device.

## 5. Verification after B1 (read-only probes; the server repeats them in `deploy-verified`)

- `/health`: `deployedSha` = R; `status=ok`.
- `GET /rora/main/moderation/report-reasons` → 10 reasons in the owner's order, with Other `detailsRequired`.
- Admin portal (owner or operator session, under the private `/p/<token>` base): `GET /reports?groupBy=reason` carries `reasonCounts` and per-row `context`; the Reports screen shows the reason chips (after A1).
- `GET /rora/main/feed/posts/<public fixture post>/packet` → 200 for a signed-in fixture viewer, with `packet.verse.identity`.
- `GET /verses/discover?section=predefined` → 200 (it answered 400 before B5); a repeated read with its `ETag` in `If-None-Match` → 304.
- `GET https://api.rorasocial.com/s/profile/<public username>?card=1` → Open Graph HTML.
- Admin portal: `GET /reports?groupBy=reason` carries `childSafetyReports` and `childSafetyCount`, which is 0 live (no CSAM report exists, read 2026-10-18).
- `MAIN_B5_verify_readonly.sql`: every D1–D7 row `t`, invariants `t`.

No probe creates content, a report, a bug report, a share or a join (U3).

## 6. Rollback

| Layer | Rollback | Notes |
|---|---|---|
| **API** | Redeploy Railway `19ff295a-51cc-42d3-bd3e-dcb0db29c360` (R2 `4bc50183`) by the same guarded method | R2 runs correctly on top of D1–D3: it never sends the new reason codes, never calls the v2 functions, and inserts Profile comments without the operation columns. **Never** redeploy `79b56524`/`4d2327da`. |
| **Database** | D1, D2 and D3 **stay** after an API rollback. Their rollback scripts exist, are guarded, and each refuses (changing nothing) while data uses the new shape. | Reverting a widening can only lose information. |
| **D5** | Stays. `…dormant_subaccounts.rollback.sql` drops only the function, after the API rollback. | Dormant personas keep no purge timer, so nothing purges them; non-first-generation ones restore through the existing path. |
| **D6** | **Stays.** The rollback refuses while any preservation exists: preserved evidence is never dropped. | R2 never writes preservations. The gate refusal only protects preserved objects. |
| **D7** | Stays. Its rollback restores the 1–4 bound exactly. | R2 never sends more than 3 files. |
| **D4** | `MAIN_B5_2026-10-18_aesthetic_public.rollback.sql` (guarded) only if the owner reverses B5-12.2 | If the API rolls back to R2 while D4 stays, Aesthetic is readable as a public Verse, but B4's code still lists and admits it as first generation (Invite-only shelf; joins need an existing seat). |
| **Website** | `vercel rollback <deployment ID noted at P0> --scope joshua-nyamoris-projects --yes` | The association files and the crawler rewrite revert with it. |
| **Admin portal** | Reverts with the API rollback, because `priv-portal-dist` is in the deployed tree | — |
| **Phones** | Not rolled back by this proposal. They install only after `deploy-verified`. | — |

## 7. Owner command on the relay

After applying (or granting the server's direct session to apply) the bundle: **`backend-live` for R**, stating which of D4, D5 and D6 were applied. The server then verifies read-only and publishes `deploy-verified` or `blocked` with the exact discrepancy.
