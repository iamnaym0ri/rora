# MAIN-B5 round 3 release proposal for combined R

**This is a proposal. Nothing in it has been deployed or applied.** The server agent wrote it at round-3 assembly (2026-10-20), from [release-steps-draft-round3.md](release-steps-draft-round3.md), which the iMac reviewed with each server-source (last pass #528 on `703aa118`).

The owner decides it **as one bundle**: one approval covers every step below. D11 and D12 implement the owner's recorded round-3 answers (B1: Accept makes a member at once), so they are **pre-approved under answer E3**, D12's sensitivity included. Neither drops data, rewrites an existing row, or changes auth, legal or audit semantics.

Production is applied only under the owner's grant, usually a direct server session. The relay never deploys, changes environment variables or runs production SQL. Steps marked **[operator]** are for that session.

**Rollback targets:**
- **API:** Railway `446995f5` (`52412cee`).
- **Website:** Vercel `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` (R3 `c61133d3`), read again at P0.
- **Never redeploy** `79b56524` or `4d2327da`.

## 0. The decision

| Decision | Steps | What the owner approves |
|---|---|---|
| **One approval, round 3** | P0, D11, D12, B1, W1, V | One widened CHECK (D11), one new function (D12), the API deploy of R and the website deploy of R. No environment, secret, worker or configuration change. |
| **Within it, PRE-APPROVED (E3)** | D11 (low), D12 (**high by kind**) | B5-3.04.5 `verse_join_accepted` notice type; B5-3.04.4/04.6 the one-transaction Accept (a `SECURITY DEFINER` function that creates the membership). Risk and rollback in §2. |
| **Not in this bundle** | O1 (§7) | An owner decision that does not block the release. |

## 1. What R is

| Item | Value |
|---|---|
| **R** | The commit at the head of `server/main-batch5-r` that carries this file. The `combined-source` handoff gives it exactly, because a file cannot contain its own hash. R is built on `353dd5bf` (round 2's final-report commit after R3 `c61133d3`) and contains no Verse-lane commit. History: `fa417e7f` merge server, `be690c7e` merge iOS, `ab481e59` merge client, then one docs commit (this proposal and the assembly evidence). |
| **Inputs** | Server `703aa11895c888c48f3afc07916f732284d34a59`: iMac pass #528, server-complete #527. Client `5bee7b25893ceb6afab38d94cd7753b2b2037c8b`: iMac client-review pass #535. iOS `795bfbe491c300006012f844e9c46a626e6db6ab`: server ios-review pass #489, ios-complete #483 (docs only, no native change). |
| **Tree checks** | The code tree after the three merges **equals client `5bee7b25`'s root tree** (`326878a2…`); the client already contained the other two inputs. Details: [tree-verify-r3.txt](assembly-r3/tree-verify-r3.txt). |
| | `rora-frontend/src` `96405b8c…` and `tests` match the client. `rora-frontend/ios` `0ca57431…` and `android` `406850ec…` are unchanged since R3. |
| | `backend-logic` `f294d256…` matches server `703aa118`. `priv-portal-dist` `6d8a91be…` is unchanged since R3. `rora-frontend/vercel.json` (`git.deploymentEnabled:false`), `public` and `.well-known` are unchanged since R3. |
| | `infra`, `embed-worker` and `rora-admin-portal` are unchanged since R3. |
| | `shared` differs from the server only in `shared/legal/release.json`: the client's by-path merge of the bindings (349), with `activationAllowed=false`. |
| **Production now** (read-only, 2026-10-20T10:27Z, [production-read-r3.txt](assembly-r3/production-read-r3.txt)) | API: Railway `446995f5` SUCCESS serving `52412cee`. `/health` returns `deployedSha=52412cee…`, `status=ok`, workers 14/14. Website: Vercel production `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` on both `rorasocial.com` and `app.rorasocial.com`. |
| **`backend-logic` vs deployed `52412cee`** | **Differs:** 31 files, +2,296/−156. 21 are outside tests: the join-request service and model, the inbox (v1, v2, Verse projection), the vocabulary, the push contract, card identity, the own-description rule, the catalog preview, the access registry, one Verse-lane adapter (`verseArch/verseService.js`, 8 lines, declared) and the 4 SQL files below. The contracts are C5-3.x in [contracts.md](../contracts.md), round 3. There is no new npm dependency. |
| **`shared` vs `52412cee`** | **Differs:** only `shared/legal/release.json` source bindings (5 lines). `activationAllowed=false`. |
| **`infra`, `embed-worker`, `rora-admin-portal`** | **Identical** to R3 and `52412cee`. |
| **Admin portal (A1)** | **Not needed.** Neither `rora-admin-portal` nor `backend-logic/priv-portal-dist` changed since R3. |
| **Website** | `rora-frontend/src` differs from R3 in 78 files: the round-3 web client. `vercel.json`, `public`, `.well-known` and the package files are unchanged. |
| **Verse-lane files in R** (declared, reviewed) | **Client:** 18 frontend edits declared by android and reviewed by the iMac (#531, #535): the paper-airplane share icon on 16 recipe files (B5-3.05.2, B5-3.07.3), the `postBlock` liked prop and the Aesthetic phone scarlet (B5-3.01.6). **Server:** `backend-logic/verseArch/verseService.js` (B5-3.04.2, `getVersePreview` denied branch). |
| **Environment and configuration** | **None.** No Railway variable, Vercel environment, secret, worker setting or configuration change. The automatic-deploy guards stay: Vercel `git.deploymentEnabled:false` and no automatic API trigger. |

### Checks at R (assembly; no production write)

- **Client build check** (`check_go client-build-check`: go). In `rora-frontend`, `npm ci` and `npm run build` both pass. That includes the prebuild Command Panel contracts, the vite build, and the private-data-plane bundle assertion: 69 text assets, 0 forbidden findings. Nothing was committed. [client-build-check-r3.txt](assembly-r3/client-build-check-r3.txt)
- **Backend:** the whole Vitest suite on R's tree has **0 newly failing files or tests** against R3's backend. 2,293 tests pass; the 6 failures are the same tests that fail at R3, with the same placeholder environment. [vitest-full-vs-base-r3.txt](assembly-r3/vitest-full-vs-base-r3.txt)
- **`node:test`:**
  - media review 15/15, portal mount 10/10, chat limits 31/31, message media safety 23/23, message cursor 7/7;
  - push v2 38/38, push contract 17/17, push eligibility 7/7;
  - legal artifact guard 2/2;
  - **inbox vocabulary contract 31/31** (with android's registry entry).

  [node-test-r3.txt](assembly-r3/node-test-r3.txt)
- **Legal:** `checkLegalRelease.mjs` reports only the 4 inherited readiness issues, with no binding mismatch; `activationAllowed=false`. [legal-r3.txt](assembly-r3/legal-r3.txt)
- **SQL:** D11 and D12 on disposable PostgreSQL 17.6 in R's tree: 8/8 and 9/9. D12's proof runs the **live** `ensure_self_verse_identity_v1` verbatim, including a real two-connection lock race. [d11-d12-pgproof-r3.txt](assembly-r3/d11-d12-pgproof-r3.txt)
- **Live drift check** (read-only): the live `ensure_self_verse_identity_v1` equals the D12 proof fixture (md5 without carriage returns `35ffe805…`). This is the verification script's third P row.

## 2. Database migrations

| Step | File (in R) | sha256 | Sensitivity | Risk | Rollback (sha256) |
|---|---|---|---|---|---|
| **D11** | `backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql` | `4d1aecd2599c3f17899e42310d47cb108b988584781f6b799ee6b16a9ea02e9f` | **Low.** It widens one CHECK on `inbox_events` (adds `verse_join_accepted`). Pre-approved (E3, B1). | No row is rewritten. `ALTER TABLE … DROP/ADD CONSTRAINT` validates the existing rows under a brief exclusive lock on `inbox_events`. It extends the live expression, so any other track's value survives. Idempotent. | `…verse_join_accepted_event.rollback.sql` (`5afba3a75830fe489091b483279a009319cc26b4f23ed8015401ed7c8b3c7ba6`). It narrows the CHECK back only while no `verse_join_accepted` row exists; otherwise it stops and deletes nothing. |
| **D12** | `backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.sql` | `09213bbe0c57e5037cccfcdcd17f6855e9bfa7262cbc63fac856da921b740b26` | **High by kind**: a new `SECURITY DEFINER` function that creates memberships. Pre-approved (E3, B1). | New function only (`accept_verse_join_request_v1`), with `search_path` pinned. `EXECUTE` is for `service_role` only (`PUBLIC`, `anon` and `authenticated` are revoked). It acts only on a request the calling attempt holds: row lock `FOR UPDATE`, the attempt id, the current owner. It creates the membership through the live identity function in the same transaction, so ban refusal and its advisory lock still apply. A superseded attempt commits nothing. No table, row, grant or policy of an existing object changes. | `…accept_verse_join_request.rollback.sql` (`1c98b123aba96a4dd5bca1c140d180ec4413313f09312d3e7014e9f88e08567c`). It drops the function; the memberships it created stay. **Roll the API back first.** |

No new table, so no D-066 table read. **D12's runtime-identity call** (step D12 below) proves the backend's own identity can execute the new function.

### Read-only verification: `assembly-r3/MAIN_B5R3_verify_readonly.sql`

This is one query with seven rows (step, check, ok, detail). Run it inside `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; … ROLLBACK;`.
- **P rows (prerequisites):**
  - the inbox CHECK with the TRACK_B addition;
  - `verse_join_requests` statuses and the pending-unique index;
  - the live identity function equal to the D12 proof fixture.
- **D11:** the CHECK accepts `verse_join_accepted` and keeps the earlier values.
- **D12:**
  - the function exists, `SECURITY DEFINER`, `search_path`;
  - `EXECUTE` held by `service_role` only;
  - the body is D12's.

It is proved on disposable PostgreSQL, 5/5 ([proof](assembly-r3/verify-readonly.pgproof.mjs), [output](assembly-r3/verify-readonly-proof-r3.txt)):
- before the release, P `t` and D `f`;
- each step `t` as it lands;
- idempotent;
- rollback D12, then D11, reads `f` again.

**Pre-release baseline** (production, read-only, 2026-10-20T10:27Z): every P row `t`; D11 and D12 rows `f` ([verify-readonly-pre-release-r3.txt](assembly-r3/verify-readonly-pre-release-r3.txt)). After each step that step's rows must read `t`, and P rows must still read `t`.

## 3. Order of operations

| # | Step | Who | Verify (read-only) and stop rule |
|---|---|---|---|
| **P0** | Preflight. Every reading must match the baseline:<br>• `/health` returns `deployedSha=52412cee…`, `status=ok`, workers all ok;<br>• the Railway API's active deployment is `446995f5`, with no automatic trigger;<br>• `vercel inspect https://rorasocial.com` and `https://app.rorasocial.com` (scope `joshua-nyamoris-projects`) both read `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`. Record the ID as the website rollback;<br>• `MAIN_B5R3_verify_readonly.sql` reads the baseline above;<br>• R's four SQL files pass `sha256sum -c` against §2. | operator | **Stop** on any difference, and report it. |
| **D11** | Apply D11 (`psql -v ON_ERROR_STOP=1 -f`) | operator | The D11 row `t`; P `t`. **Stop** on an error: nothing changed. |
| **D12** | Apply D12 (`psql -v ON_ERROR_STOP=1 -f`) | operator | Every D12 row `t`; P `t`. **Runtime identity:** through the backend's own service role (PostgREST with the service key, or one role-switched `service_role` session), `select public.accept_verse_join_request_v1(-1, 'probe', -1, '{}'::jsonb)` returns `{"outcome": "missing"}` and locks and writes nothing. As `authenticated` it is refused (`42501`). **Stop** on an error. |
| **B1** | Deploy R to the Railway API (project `694d97d3-76cc-4fac-a1e0-1c376221b722`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`), **because the backend changed**. Use round 2's guarded, GitHub-sourced method: `rel.mjs`, `serviceInstanceDeployV2` with `commitSha` = R; the variables fingerprint is unchanged; no other service is touched. Don't push `main`; don't merge. | operator | `/health` returns `deployedSha=R`, `status=ok`, workers all ok; `446995f5` is `REMOVED` or inactive. §5 probes. **If health fails:** API rollback to `446995f5` (§6). |
| **W1** | Website deploy of R to Vercel project `rora` (root `rora-frontend`), as a deliberate production deployment from R's exact source (`gitSource.sha`=R, ref `server/main-batch5-r`), **after B1**. Git deploys stay disabled. | operator | §4 checks. **If a check fails:** `vercel rollback dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`. |
| **V** | The owner confirms `backend-live` for R on the relay, stating that D11 and D12 were applied. The server then publishes `deploy-verified` (read-only). Only after that do the phones install R (standing availability). | owner, then server | `deploy-verified` bound to R |

**Why this order:**
- **D11, then D12, before B1:**
  - R's Accept calls D12. Without it every Accept answers `503` and hands the request back: no harm, but no acceptance.
  - R writes `verse_join_accepted`. Without D11 that notice would be refused by the CHECK (logged and lost).
  - The deployed `52412cee` uses neither, so applying them first is safe.
- **W1 after B1:** R's web client reads the round-3 API: `joinState`, the card-only preview, card `identity`, `verse_identity`, and the `verse_join_accepted` registry entry.

## 4. W1: website

**R's website build** carries the round-3 web client to every web user. It has no hosting change: `vercel.json`, the crawler rule and the association files are identical to R3.

**Checks after W1**, on both `rorasocial.com` and `app.rorasocial.com` (no redirects). **Use profile and Verse links only:** a crawler fetch of a post link increments that post's share-open counter (U3).
- **The card path:** `WhatsApp/2.23.20.0` and `Discordbot/2.0` on `/s/profile/rora` return the card (`og:title` "@rora · Rora", `twitter:card`). Discordbot on `/s/verse/303` returns the Verse's card. Its `og:image` is `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=…`, which answers `200 image/jpeg`.
- **The SPA path:**
  - iPhone Safari and the TikTok in-app iPhone user agent on `/s/profile/rora` return the SPA `index.html`;
  - Discordbot on `/s/profile/rora?rora_web=1` returns the SPA (no loop).
- **The association files:** `apple-app-site-association` is 200 `application/json` and contains `rora_web`; `assetlinks.json` lists both fingerprints. Both are unchanged.
- **The served build:** the HTML entry and its JS/CSS graph come from R (an asset receipt, as in round 2).

Live chat-app unfurls and taps in other apps remain the owner's own checks; this proposal does not certify them.

## 5. Verification after B1 (read-only probes; the server repeats them in `deploy-verified`)

- `/health`: `deployedSha` = R; `status=ok`; workers all ok.
- `MAIN_B5R3_verify_readonly.sql`: every row `t`.
- D12's runtime-identity call answers `{"outcome": "missing"}`.
- **Signed-in reads**, run as **R's own read path** from R's checkout with the service role, as in round 2, for existing accounts as viewers. No session is created and nothing is written:
  - `GET /verses/preview/anime` for account 30 (not a member): `access: "catalog"`, `viewer.joinState: "in_development"`, Verse 3, registry name;
  - `GET /rora/main/verses/2/join-request` for account 28 (a Tech member): `joinState: "member"`, `inDevelopment: true`;
  - `GET /rora/main/verses/engagement?ids=303`: the item carries `identity` (name `MY LIBLARY`, own description);
  - the inbox v2 projection for an existing viewer: Verse events carry `verse_identity`, with no `idempotency_key`.
- No probe creates content, a request, a join, a comment, a like, a share, a report, a bug report or a notification (U3).

## 6. Rollback

| Layer | Rollback | Notes |
|---|---|---|
| **API** | Redeploy Railway `446995f5-4a07-4577-b7b9-82fd507d8d3f` (`52412cee`) by the same guarded method | `52412cee` runs correctly on top of D11 and D12; it uses neither. **Never** redeploy `79b56524` or `4d2327da`. |
| **D12, D11** | **Stay** after an API rollback by default. They are reversed **only on the owner's request**, after the API rollback, **in order D12, then D11**. | D12's rollback drops the function (the memberships it made stay). D11's narrows the CHECK and refuses while any `verse_join_accepted` notice exists: it never deletes notifications. |
| **Website** | `vercel rollback dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W --scope joshua-nyamoris-projects --yes` (the ID read again at P0) | The round-3 web client reverts with it. |
| **Admin portal** | Unchanged in round 3 | — |
| **Phones** | Not rolled back by this proposal. They install R only after `deploy-verified`. | — |

## 7. Owner decision that does not block this release

- **O1, profile share vs the DM policy (B5-3.06.2):**
  - Profile share reaches anyone whose **own** message setting allows it (C1, kept as the default).
  - In production, 36 of 43 accounts store `friends` and 2 are unset (treated as friends only by privacy repair A01–A10). So most strangers show greyed with "Can't receive".
  - Changing stored settings or the unset default would be a data and privacy change outside the recorded answers. It is not part of this bundle and nothing is built for it. The owner may decide it separately.

## 8. Phones (after `deploy-verified`; not part of the grant)

| Phone | Baseline at install |
|---|---|
| **Android** | Account 30 with **12** drafts. 15 became 12 by the unchanged 7-day draft lifetime (three drafts saved on 13 Oct expired on 20 Oct), separately from H1. |
| **iPhone** | Account 28 with **30 drafts + 3 failed actions**: the 31+3 → 29+3 lifetime expiry (reviewed #489), plus one empty DM draft left by the #531 incident. |

- **The #531 incident:** a reused tap position joined a real call; the call was left at 10:00:05Z. Notification and history effects are not established. The phone-safety directive now applies: re-locate every target, and never tap call, send, join or similar controls.
- **Checks still due at the R install:**
  - the corrected Aesthetic font;
  - the Saved Reader retry;
  - the carried owner checks.

## 9. Owner command on the relay

Apply the bundle, or grant the server's direct session to apply it once. Then send **`backend-live` for R**, stating that D11 and D12 were applied. The server verifies read-only and publishes `deploy-verified`, or `blocked` with the exact discrepancy.
