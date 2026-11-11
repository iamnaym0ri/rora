# Release 2.2.13: deploy verification (read-only)

`server-verify-deploy` / `server-mwa3rk02-273sc`, on the owner's backend-live confirmation (#2383).
- **Release commit R:** **`c1e0562f607591bb36cc0bd63363f01a8894f86e`** (release-source #2382).
- **Operator receipt:** `evidence/release-2-2-13-application.md` at `cf5dfde9` on `server/platform-sweep-2213-r`
  (docs only over R).

**Verdict: DEPLOY-VERIFIED.** The live API, web and legal record match the receipt and the proposal.
- Nothing was written, deployed or switched, and no variable value was read. The NCMEC reporter was not exercised.
- **Production reads:**
  - `/health`, the public legal catalog and passive web fetches;
  - one unauthenticated CORS probe per origin;
  - Railway and Vercel read-only listings;
  - the API deployment log, aggregated (raw deleted);
  - the audit role `rora_audit_ro` in one REPEATABLE READ READ ONLY transaction: 72 queries, all recorded in
    `evidence/release-2-2-13-verification/catalog.json`.

## 1. Checks

| Check | Result | Evidence |
|---|---|---|
| `/health` | 200 ok, `deployedSha` = R, 19 workers. Only `essential.account_deletion` is non-ok (`failed` = review-pending, as since 2.2.6). Known content `ready`: Arachnid on, PhotoDNA `off`; 0 not_ready and 0 matcher_error holds | `health.json` |
| API | **`108e1616`** SUCCESS on R (the owner's NCMEC variable Apply), the only SUCCESS deployment. `426b7faf` (R, variables absent) REMOVED, with its image kept. The prod-pin build `75c98eeb` SKIPPED. Rollback **`3a0d981b`** (R2.2.9) REMOVED, with its image kept; canRollback=true carried from the receipt's 02:34Z re-read | `railway-deployments.json` |
| Worker | `8934d6d5` on `1813399e`, unchanged (SLEEPING, its idle state); not deployed | `railway-deployments.json` |
| prod-pin, main | `prod-pin` = R (fast-forward from `4b679c6d`); `main` = `b4642c05`, unchanged | `git ls-remote` |
| Web | **`dpl_631up54bANGLjHi6UbqfgWZQ97Bi`** READY production on rorasocial.com, app. and www. Rollback `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` READY | `vercel.json` |
| Web content | 6/6 `/.well-known` = R's bytes. 18/18 legal pages 200, and `/privacy` carries every current notice with its catalog hash. **`/child-safety` on all three hosts carries the new sentence** ("Material that matches known child sexual abuse material is reported to NCMEC automatically; other confirmed material is reported by a designated person."). The served bundle on all three hosts carries: the 2.2.10 masonry (`av-phone-masonry__column`), the 2.2.12 call notice island (`call-notice-island-body`), the r11 id and its new paragraph ("reported automatically through NCMEC"), and the 2.2.7/2.2.8 markers | `web.json` |
| Legal record (L11) | `GET /rora/main/legal/catalog` upcoming = `terms:2026-11-07.r10:061447ce159b0e4f` + **`privacy:2026-11-10.r11:d28d9ff3fd6170fe`**, `/legal/upcoming`, 31 days, published 2026-10-31T15:47:40Z, notified 15:49:18Z, **effective 2026-12-02**. The notice was not restarted. Audit role: `legal_documents` = **11** (privacy 7 + terms 4: the r9/r10 rows kept, one r11 row added); `legal_upcoming_notice` still 1 row | `legal-catalog-public.json`, `catalog.json` I |
| Database: no migration | Every 2.2.9 check passes unchanged: A–E (05–47), G (48/50/49), H (`get_verse_post` md5 `2943e622`, untouched). Still 648 ordinary public functions, with the same newest five. **67/67 checks pass** | `catalog.json` |
| NCMEC | The API log of `108e1616` (1,386 lines): **0 "NCMEC reporter partly configured" lines**, 0 WARN and 0 ERROR. The three variable names (all set after Apply) are carried from the receipt's `envnames`: names only, never values, and not re-read here, because reading the variables API would load the values. The reporter mode is not exposed in `/health`. No report and no test submission | `api-log-aggregate.json`, receipt |
| Legal (source) | 357 bindings, `activationAllowed=false`, `reviewedFinalDocuments=true`, terms r10 / privacy r11 (R) | R source, receipt |
| CORS (outside the release, the owner's step 6) | `GET /rora/main/me` with an Origin header: www, apex and app. each answer 401 with their own `access-control-allow-origin`. The receipt's pre-existing www "Can't reach Rora" finding is resolved by the owner's `FRONTEND_ALLOWED_ORIGINS` www entry | `api-log-aggregate.json` |
| Verify mismatches | **None** | — |

## 2. Register

- **PS-REL-2213: fixed-unverified, live.** API, web and legal are verified live here. It closes on the two phone
  installs (`server-verify-release`).
- **782/783:** device proof at install (iMac). PS-FUNC-API-501 stays verified.

## 3. Observations (not findings)

- **`rora_post_likes` = 122** (119 after 2.2.8 and 2.2.9's smoke). That is organic likes since 2.2.9 made non-author likes
  work; no row is read.
- **The www CORS gap** was a production setting that predates 2.2.13 (the API's `FRONTEND_ALLOWED_ORIGINS`). The owner
  fixed it in this grant, and it stays independent of any rollback (receipt).

## 4. Carried from the receipt (not re-read here)

- canRollback=true for `3a0d981b` (02:34Z) and for `426b7faf`.
- Both variable fingerprints: `9606481ce9f8bc4e` through step 5, `23892926af75a98c` after the owner's Apply.
- The NCMEC variable names (all true after the Apply). The value `production` is the owner's.
- CI 10/10 on exact R: Baseline 42735943121, Secret 42735943101, Backend 42735942855.
- The L11 apply log, its closing row and the READ ONLY DB verify.
- The restore point `rora-recovery-20261109T041932Z.cms`, read fresh before L11.
- The served portal hashes (source-level).

## 5. Next

- Both phones install R2.2.13 in place under `phones-available`. The owner tests calls, the Aesthetic feed and the Child
  Safety page; the iMac checks 782/783 on the device.
- Then `server-verify-release`.

MAIN UI TOUCHED: none (verification). SWEEP-SOCIAL delta 0. Skills used: none.
