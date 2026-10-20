# MAIN-B5 round 2 release proposal for combined R

**This is a proposal. Nothing in it has been deployed or applied.** The server agent wrote it at round-2 assembly (2026-10-19), from [release-steps-draft-round2.md](release-steps-draft-round2.md), which the iMac passed at server `58fd97c7` (#434). The owner decides it **as one bundle**, as in round 1 (F8): one approval covers every step below. D8, D9 and D10 are the round-2 migrations the owner **pre-approved on 19 Oct** ("owner-approved 19 Oct"), as far as they implement the recorded answers. None of them goes beyond those answers: none drops data, rewrites an unrelated row, or changes auth, legal or audit semantics.

Production is applied only under the owner's grant, usually a direct server session. The relay never deploys, changes environment variables or runs production SQL. Steps marked **[operator]** are for that session. **API rollback target: Railway `8877da0d` (R `28f1646a`). Never redeploy `79b56524` or `4d2327da`.**

## 0. The decision

| Decision | Steps | What the owner approves |
|---|---|---|
| **One approval, round 2 (F8)** | P0, D8, D9, D10, B1, W1, V | One new table (D8). Two media-authority widenings (D9, D10). The API deploy of R and the website deploy of R. No environment, secret, worker or configuration change. |
| **Within it, OWNER-APPROVED 19 Oct** | D8 (low), D9 (high by kind), D10 (high by kind) | B5-2.08.4/2.09.3 settings table; B5-2.11.3 media of a post shared in a DM (answer D4); B5-2.09.3 anonymous author's picture through media safety (answer C16). Risk and rollback in §2. |
| **Not in this bundle** | — | Nothing beyond the recorded answers. There is no destructive SQL, no rewrite of existing rows and no auth, legal or audit change. |

## 1. What R is

| Item | Value |
|---|---|
| **R** | The commit at the head of `server/main-batch5-r` that carries this file. The `combined-source` handoff gives it exactly, because a file cannot contain its own hash. R is built on `cee77187` (round 1's final-report commit after R `28f1646a`) and contains no Verse-lane commit. History: `d76a086e` merge server, `c1125812` merge iOS, `1bf0b2ca` merge client, then one docs commit (this proposal and the assembly evidence). |
| **Inputs** | Server `58fd97c7be5b6af75acf63910e1b32a12f265667`: iMac pass #434, server-complete #436. Client `02929ff8504badd805316a9df5fdaf63407088c9`: iMac client-review pass #446. iOS `6a5282e00e3e999ee7dad1f399ee8a0a54f89a49`: server ios-review pass #427, ios-complete #448. |
| **Tree checks** | The code tree after the three merges equals client `02929ff8`'s root tree, `1a72490e…`. The client already contained the other two inputs. Details: [tree-verify-r2.txt](assembly-r2/tree-verify-r2.txt). |
| | `rora-frontend/src` `2fd8edb1…` and `rora-frontend/android` `406850ec…` match the client. `rora-frontend/ios` `0ca57431…` matches iOS `6a5282e0`. |
| | `backend-logic` `c11fbb69…` matches server `58fd97c7` (`priv-portal-dist` `6d8a91be…` matches R). `rora-frontend/vercel.json` `7309c0ca…` matches the server, with `git.deploymentEnabled:false`. `rora-frontend/public` and `.well-known` (`732447ca…`) match the server and R. |
| | `infra` `05c948f4…`, `embed-worker` `4c0ffe3e…` and `rora-admin-portal` `32ac791c…` match R. |
| | `shared` differs from the server only in `shared/legal/release.json`: the client's by-path merge of the bindings (349), with `activationAllowed=false`. |
| **Production now** (read-only, 2026-10-19T22:40Z, [production-read-r2.txt](assembly-r2/production-read-r2.txt)) | API: Railway `8877da0d-2dd6-428f-b567-4c2347cc9d44` SUCCESS serving R `28f1646a`. `/health` returns `deployedSha=28f1646a…`, `status=ok`, workers 14/14. Website: Vercel production `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz` (project `rora`) on both `rorasocial.com` and `app.rorasocial.com`. |
| **`backend-logic` vs deployed `28f1646a`** | **Differs:** 53 files, +5,183/−323. Of these, 32 are outside tests: services, the share route, preview fonts and the 6 SQL files below. The contracts are C5-2.x in [contracts.md](../contracts.md), round 2. There is no new npm dependency (`package.json` and the lockfile are unchanged); the preview fonts are bundled. |
| **`shared` vs `28f1646a`** | **Differs:** only `shared/legal/release.json` source bindings (8 lines); `activationAllowed=false`. |
| **`infra`, `embed-worker`, `rora-admin-portal`** | **Identical** to R. |
| **Admin portal (A1)** | **Not needed.** Neither `rora-admin-portal` nor its build inputs changed since R. Those inputs are the two `backend-logic/moderationArch/privilege/privPortal*` modules its vite config imports. `backend-logic/priv-portal-dist` equals R's (`6d8a91be…`). |
| **Website** | `rora-frontend` differs: the round-2 web client (75 files in `src`) and the C5-2.04.1 crawler rule in `vercel.json`. The association files are unchanged. |
| **Environment and configuration** | **None.** No Railway variable, Vercel environment, secret, worker setting or configuration change. Preview image URLs use the existing `RORA_PUBLIC_MEDIA_ORIGIN`; links keep `FRONTEND_ORIGIN=https://rorasocial.com`. The automatic-deploy guards stay: Vercel `git.deploymentEnabled:false` and no automatic API trigger. |

### Checks at R (assembly; no production write)

- **Client build check** (`check_go client-build-check`: go). In `rora-frontend`, `npm ci` and `npm run build` both pass: the prebuild Command Panel contracts pass 18/18 and 9,526/9,526, the vite build passes, and the private-data-plane bundle assertion finds 69 text assets with 0 forbidden findings. Nothing was committed. [client-build-check-r2.txt](assembly-r2/client-build-check-r2.txt).
- **Backend:** the whole Vitest suite on R's tree has **0 newly failing files or tests** against R `28f1646a`. 2,246 tests pass. The 6 failures are the same tests that fail at R, with the same placeholder environment. [vitest-full-vs-base-r2.txt](assembly-r2/vitest-full-vs-base-r2.txt).
- **`node:test`:** media review 15/15, portal mount 10/10, chat limits 31/31, message media safety 23/23, message cursor 7/7, push v2 38/38. [node-test-r2.txt](assembly-r2/node-test-r2.txt).
- **Legal:** `checkLegalRelease.mjs` reports only the 4 inherited readiness issues, with no binding mismatch; `activationAllowed=false`. [legal-r2.txt](assembly-r2/legal-r2.txt).
- **SQL:** the 6 files in §2 hash exactly as listed. They are byte-identical to server `58fd97c7`, the commit the iMac reviewed (#428 and #434).
- **Live drift check** (read-only, 2026-10-19). The three live functions D9 and D10 patch (`authorize_owned_media_v4`, `media_safety_slot_target_check_v1`, `media_safety_install_slot_v1`) are **byte-identical** to the captured fixtures the D9 and D10 proofs ran on. They contain no carriage return. Every anchor occurs exactly once. [live-vs-fixture-r2.txt](assembly-r2/live-vs-fixture-r2.txt), [verify-readonly-pre-release-r2.txt](assembly-r2/verify-readonly-pre-release-r2.txt).

## 2. Database migrations

All files are in `backend-logic/scripts/sql/`, and each was proven on disposable PostgreSQL 17:
- D8: 6/6.
- D9: 9/9, including the #423 pending-review case; the iMac's own pending-review probe also passed 10/10.
- D10: 10/10, plus the iMac's late-drift proof, 11/11.

**Apply D8, then D9, then D10, all before B1.** D10 refuses without D8. D9 and D10 only widen what the media gateway and media safety accept, so the deployed R `28f1646a` runs correctly on top of them: it never reads the table, and never admits an anonymous-author picture.

| # | File | Change | Sensitivity, risk and locking | If skipped |
|---|---|---|---|---|
| **D8** | `MAIN_B5R2_2026-10-19_verse_engagement_settings.sql`, rollback `…rollback.sql` | New table `verse_engagement_settings`, one row per Verse: members-only comments, anonymous name and picture. RLS on with no policy; `service_role` only (SELECT, INSERT, UPDATE, DELETE); `anon` and `authenticated` have nothing. | **Low. OWNER-APPROVED 19 Oct** (B5-2.08.4, 2.09.3). A new empty table; nothing existing changes. Its FK creation briefly locks `verses` and `rora` (SHARE ROW EXCLUSIVE, milliseconds, `lock_timeout` 5 s). | Members-only and the anonymous name answer `503`; everything else reads defaults |
| **D9** | `MAIN_B5R2_2026-10-19_dm_shared_post_media.sql`, rollback `…rollback.sql` | Three parts:<br>• the partial index `main_messages_shared_content_idx`;<br>• the helper `media_post_shared_with_v1` (SECURITY DEFINER; no EXECUTE for PUBLIC, `anon` or `authenticated`);<br>• one block inserted into the live `authorize_owned_media_v4`, read from the catalog. | **High by kind (media authorization). OWNER-APPROVED 19 Oct** (answer D4). It only **adds** access, only to that post's own media. The viewer must hold an **open** seat in a thread containing a released, visible, not-pending-review shared-post message, with no block between viewer and sender. Only tiers a member could read are granted, and every earlier refusal still runs first. It refuses unless its anchor occurs exactly once. The index build takes a SHARE lock on `main_messages` (245 rows, milliseconds; `lock_timeout` 5 s). | A non-member sees a shared post's text in the DM, but its media is unavailable |
| **D10** | `MAIN_B5R2_2026-10-19_anonymous_author_picture.sql`, rollback `…rollback.sql` | Three live functions patched in one transaction:<br>• `media_safety_slot_target_check_v1`: the owner may target `verse_engagement_settings.anonymous_picture`;<br>• `media_safety_install_slot_v1`: installs it by upsert on release;<br>• `authorize_owned_media_v4`: the released picture is viewable by anyone who can see the Verse.<br>No table, constraint, RLS or grant change. | **High by kind (media safety and media authorization). OWNER-APPROVED 19 Oct** (answer C16: length plus image moderation). It adds one slot target and one viewable reference; blocks with the owner, an unavailable Verse and copyright still refuse. It refuses without D8 and unless every anchor occurs exactly once, and it is all-or-nothing (the iMac proved rollback when the third function drifts). | The upload is refused by media safety (`slot_target_unsupported`), so no anonymous picture can be set |

**Full sha256** (check each file again before applying it):

```
3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff  MAIN_B5R2_2026-10-19_verse_engagement_settings.sql
67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec  MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql
903772d8b1dba16531b07a7d4eb5c6e49bfdb71b78abf0a20e0c25e432e15ad4  MAIN_B5R2_2026-10-19_dm_shared_post_media.sql
e1e809be476e305f443566856c3bdaba01df2a7376fb156efe3ac01386ea7f85  MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql
b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba  MAIN_B5R2_2026-10-19_anonymous_author_picture.sql
70268f60f4fd627f298ffb67a1cd4bbc467cdfd4e62165a423e507d48af6412c  MAIN_B5R2_2026-10-19_anonymous_author_picture.rollback.sql
99c140fe0b1a6d677357be56049a818550fba2d6fdcf91c0e4612a4160e80e88  docs/reports/main-batch5/server/assembly-r2/MAIN_B5R2_verify_readonly.sql
```

### Read-only verification: `assembly-r2/MAIN_B5R2_verify_readonly.sql`

The script returns one row per check (`step`, `check`, `ok`, `detail`). Run it only inside `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; … ROLLBACK;` and confirm that `SHOW transaction_read_only` reads `on`. Its D9 anchor and D10 anchor pairs are copied programmatically from the R files.

- **P rows (preflight).** Each anchor occurs exactly once (or the step is already applied), and no function carries a carriage return.
- **D8 rows:** the table, its columns, its constraints (primary key, two CHECKs, two FKs: `verses` cascade, `rora` set null), RLS with no policy, and the grants.
- **D9 rows:** the index; the helper (SECURITY DEFINER, no EXECUTE for `anon` or `authenticated`); the authority calls it.
- **D10 rows:** each of the three functions carries the change.
- **INV rows (invariants):** the three functions stay SECURITY DEFINER, owned by `postgres`, with live ACLs (`authorize_owned_media_v4`: `{postgres=X/postgres,service_role=X/postgres}`; the two slot functions: `{postgres=X/postgres}`).

**Proven** on disposable PostgreSQL over those definitions, 7/7 ([proof](assembly-r2/verify-readonly.pgproof.mjs), [output](assembly-r2/verify-readonly-proof-r2.txt)):
- baseline;
- each apply step;
- an idempotent re-run;
- rollback D10, D9, D8, back to byte-identical functions;
- a drifted anchor turns its P row `f`.

**Pre-release baseline (production, read-only, 2026-10-19):** every P and INV row `t`; every D8, D9 and D10 row `f` ([verify-readonly-pre-release-r2.txt](assembly-r2/verify-readonly-pre-release-r2.txt)). After each step, that step's rows must read `t`, and P and INV rows must still read `t`.

## 3. Order of operations

| # | Step | Who | Verify (read-only) and stop rule |
|---|---|---|---|
| **P0** | Preflight. Every reading must match the baseline:<br>• `/health` returns `deployedSha=28f1646a…`, `status=ok`, workers all ok;<br>• the Railway API's active deployment is `8877da0d`, with no automatic trigger;<br>• `vercel inspect https://rorasocial.com` and `https://app.rorasocial.com` (scope `joshua-nyamoris-projects`) both read `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`. Record the ID as the website rollback;<br>• `MAIN_B5R2_verify_readonly.sql` reads the baseline above;<br>• R's six SQL files pass `sha256sum -c` against §2. | operator | **Stop** on any difference, and report it. |
| **D8** | Apply D8 (`psql -v ON_ERROR_STOP=1 -f`; the file is one transaction) | operator | D8 rows `t`; P and INV `t`. **Runtime identity (D-066):** through the backend's own service role (PostgREST with the service key, or one role-switched `service_role` session), `SELECT verse_id FROM verse_engagement_settings LIMIT 1` returns 0 rows without error, and as `authenticated` it is refused (`42501`). **Stop** on an error: the transaction changed nothing. |
| **D9** | Apply D9 | operator | D9 rows `t`; P row reads `applied`; INV `t`. **Stop** if it refuses (anchor drift): nothing changed. |
| **D10** | Apply D10 | operator | D10 rows `t`; every row `t`. **Stop** if it refuses: nothing changed. |
| **B1** | Deploy R to the Railway API (project `694d97d3-76cc-4fac-a1e0-1c376221b722`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`). Use the same guarded, GitHub-sourced method as round 1 (`rel.mjs`, `serviceInstanceDeployV2` with `commitSha` = R; the variables fingerprint is unchanged; no other service is touched). Don't push `main`; don't merge. | operator | `/health` returns `deployedSha=R`, `status=ok`, workers all ok; `8877da0d` is `REMOVED` or inactive. §5 probes. **If health fails:** API rollback to `8877da0d` (§6). |
| **W1** | Website deploy of R to Vercel project `rora` (root `rora-frontend`), as a deliberate production deployment from R's exact source (round 1's method: `gitSource.sha`=R, ref `server/main-batch5-r`), **after B1**. Git deploys stay disabled. | operator | §4 checks. **If a check fails:** `vercel rollback dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`. |
| **V** | The owner confirms `backend-live` for R on the relay, stating that D8, D9 and D10 were applied. The server then publishes `deploy-verified` (read-only). Only after that do the phones install R (standing availability, #443). | owner, then server | `deploy-verified` bound to R |

**Why this order:**
- **Migrations before B1:** R's code reads `verse_engagement_settings` and admits anonymous-author pictures into media safety. The deployed `28f1646a` ignores all three changes, so applying them first is safe.
- **W1 after B1:** R's web client calls the round-2 API routes (engagement, comments by Verse, share card, the message-bound shared post and cover). Its crawler rule also sends link previews to the R API's card, which knows Verse links and preview images.

## 4. W1: website

**R's website build** carries the round-2 web client to every web user. It has one hosting change: the C5-2.04.1 crawler rule in `vercel.json`.
- **Preview bots get the API card:** `Discordbot`, `Twitterbot`, `facebookexternalhit`, `WhatsApp/…`, `TikTokBot`, …
- **In-app browsers of chat apps are people.** A user agent naming TikTok, Snapchat, Pinterest, Tumblr or WhatsApp *and* carrying a mobile in-app marker (`Mobile/…`, `; wv)`, `Mobile Safari/`, `musical_ly`, `BytedanceWebview`) gets the SPA. Its share page opens the app first.
- `?rora_web=1` is never proxied.

The association files are unchanged, so Apple's AASA cache is not a factor.

**Live before W1** (2026-10-19, read-only, [w1-before-r2.txt](assembly-r2/w1-before-r2.txt)), identical on both hosts:
- a TikTok in-app iPhone user agent on `/s/profile/rora` gets the **card** (the #402 defect);
- WhatsApp and Discordbot get the card;
- iPhone Safari and `?rora_web=1` get the SPA;
- Discordbot on `/s/verse/303` gets a generic "Rora" card (Verse links did not exist).

**Checks after W1**, on both `rorasocial.com` and `app.rorasocial.com` (no redirects). **Use profile and Verse links only:** a crawler fetch of a post link increments that post's share-open counter (U3).
- TikTok in-app iPhone user agent (`… Mobile/22A3354 musical_ly_47.1.0 … TikTok/47.1.0`) on `/s/profile/rora` returns the **SPA** `index.html`, not the card.
- `WhatsApp/2.23.20.0` and `Discordbot/2.0` on `/s/profile/rora` return the card (`og:title` "@rora · Rora", `twitter:card`).
- iPhone Safari on `/s/profile/rora` returns the SPA. Discordbot on `/s/profile/rora?rora_web=1` returns the SPA (no loop).
- Discordbot on `/s/verse/303` returns the Verse's card. Its `og:image` is `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=…`, and that URL answers `200 image/jpeg` 1080×1080, `Cache-Control: public, max-age=900`.
- The association files: `apple-app-site-association` is 200 `application/json` and contains `rora_web`; `assetlinks.json` lists both fingerprints (`4B:7C:F5:6F…` and `28:83:AC:87…`). Both are unchanged from round 1.
- The served HTML entry and its JS/CSS graph come from R (asset receipt, as in round 1).

Live chat-app unfurls and taps in other apps (Discord, WhatsApp, TikTok, Instagram) are the owner's own natural checks after release; this proposal does not certify them.

## 5. Verification after B1 (read-only probes; the server repeats them in `deploy-verified`)

- `/health`: `deployedSha` = R; `status=ok`; workers all ok.
- `MAIN_B5R2_verify_readonly.sql`: every row `t`.
- `GET https://api.rorasocial.com/s/verse/303` as iPhone Safari returns `302` to `https://rorasocial.com/s/verse/303…` (the person path, without resolving). With `?card=1` it returns the Verse card HTML.
- `GET https://api.rorasocial.com/api/share/preview/verse/303.jpg` returns `200 image/jpeg`.
- Signed-in reads, run as **R's own read path** from R's checkout with the service role, as in round 1, for an existing account as viewer (no session is created):
  - the Verse 303 engagement card (`commentAccess`, counts);
  - `GET /verses/discover?section=predefined` (Tech, Anime, Car);
  - the Library sections in round-2 order;
  - the inbox v2 projection for that viewer, which carries no `idempotency_key`.
- No probe creates content, a comment, a like, a share, a join, a report, a bug report or a notification (U3).

## 6. Rollback

| Layer | Rollback | Notes |
|---|---|---|
| **API** | Redeploy Railway `8877da0d-2dd6-428f-b567-4c2347cc9d44` (R `28f1646a`) by the same guarded method | `28f1646a` runs correctly on top of D8, D9 and D10. **Never** redeploy `79b56524` or `4d2327da`. |
| **D8, D9, D10** | **Stay** after an API rollback, by default. A full database reversal uses the rollback files **in order D10, D9, D8**, each after the API rollback. | D10's rollback restores the three functions byte for byte (proved). D9's removes its block exactly, then drops the helper and the index. D8's drops the table; it refuses while D10 is applied. **D8's rollback deletes the stored settings** (members-only choices, anonymous names and pictures), so run it only if the owner reverses B5-2.08.4 and B5-2.09.3. |
| **Website** | `vercel rollback dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz --scope joshua-nyamoris-projects --yes` (the ID read again at P0) | The crawler rule and the web client revert with it. |
| **Admin portal** | Unchanged in round 2 | — |
| **Phones** | Not rolled back by this proposal. They install R only after `deploy-verified`. | — |

## 7. Owner command on the relay

Apply the bundle, or grant the server's direct session to apply it once. Then send **`backend-live` for R**, stating which of D8, D9 and D10 were applied. The server verifies read-only and publishes `deploy-verified`, or `blocked` with the exact discrepancy.
