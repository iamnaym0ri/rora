# MAIN-B5 deployment verification of R `28f1646a` (read-only)

**Task:** `server-verify-deploy`, execution `server-mve7n5gw-se32c`, 2026-10-18 from 19:22Z, by the server agent on rora-Server. It follows the owner's Backend live #389 for combined-source #388.
**Result: VERIFIED.** Production runs exactly R `28f1646a64f980bfbb9711d3cdc1727168102e94`. Every check in [release-proposal.md](../../release-proposal.md) §4 and §5 that can be made without a session passes, independently of the direct session's [application receipt](../release-application-b5.md). That receipt agrees on every point I checked. Nothing was written: no session, content, report, share, join or SQL write.

## API and database

| Check | Evidence | Result |
|---|---|---|
| Railway API deployment | `railway deployment list` (project `694d97d3`, service `6c69ae7e`, environment `85b92c97`): `8877da0d-2dd6-428f-b567-4c2347cc9d44` `SUCCESS`, commit `28f1646a64f9…`, created 19:03:55Z. Previous `19ff295a` (R2 `4bc50183`) `REMOVED`. [railway-deployments.json](railway-deployments.json) | PASS: the only active API deployment is R. The rollback target is retained in the list. |
| `/health` | `deployedSha=28f1646a64f980bfbb9711d3cdc1727168102e94`, `status=ok`; supabase, sessionStore and redis healthy; **14/14 workers ok** (`drift` included). [health.json](health.json) | PASS |
| `main` | `origin/main` is still `b4642c052118e47f296f9373b494e0deb673d1ae` and does not contain R. Railway's deployment metadata names `main` as its branch field, as with B4's GitHub-sourced commit deploys, but the deployed commit is R. | PASS: `main` was not pushed |
| `MAIN_B5_verify_readonly.sql` | The file is taken byte-exact from R (sha256 `ac55d267…`) and run in `BEGIN TRANSACTION … READ ONLY` with `transaction_read_only=on`, then rolled back. **Every D1–D7 row is `t`** (16 rows), and the invariants are `t`: grants unchanged, RLS on, Tech/Anime/Car invite-only. [verify-readonly-post-release.txt](verify-readonly-post-release.txt) | PASS |
| D4 data | verse 1 `aesthetics` `public`; 2 `tech`, 3 `anime`, 4 `car` `invite_only` | PASS |
| CSAM count | `content_reports` with a child-safety code: **0** (read-only). The portal's CSAM section is therefore empty. | PASS |

## Public contract probes (no session)

| Probe | Result |
|---|---|
| `GET /rora/main/moderation/report-reasons`, `GET /verses/discover?section=predefined` | **401**, while an unknown route answers 404, so both routes exist in the deployed build. Their authenticated bodies (10 reasons in order; predefined 200; 304 on re-read) are the receipt's test-account probes. I did not create a session, because that is a write. |
| `GET https://api.rorasocial.com/s/profile/rora?card=1` | 200 `text/html`; `og:title` "@rora · Rora"; `twitter:card` `summary_large_image` |
| Conditional re-read (deployed Express ETag) | `GET /api/share/resolve/profile/rora` gives `ETag W/"432-…"`; the same GET with `If-None-Match` gives **304 with no body** (curl adds no `no-cache`) |
| Admin portal bundle | Production serves R, and R's `backend-logic/priv-portal-dist` (A1 `3123dbcf`) contains `Reveal (root, audited)`, `Failed delivery`, `/decide`, `childSafetyOffset` and `CSAM reports`. **What the portal renders, including the reason chips and the empty CSAM section, is the owner's check** under the private `/p/<token>` base; I hold no privileged session. |

## W1: website and association files (both hosts)

| Check | `rorasocial.com` | `app.rorasocial.com` |
|---|---|---|
| `apple-app-site-association` | 200 `application/json`, 0 redirects, contains `rora_web`, appID `9W8CN9V8NR.com.rorasocial.app`, **byte-identical to R's file** (`ef68f6b2…`) | same |
| `assetlinks.json` | 200 `application/json; charset=utf-8`, 0 redirects, fingerprints `4B:7C:F5:6F…` and `28:83:AC:87…`, **byte-identical to R's file** (`25eec099…`) | same |
| Served `index.html` | sha256 `b55b3bc04865864e7c38b208d5a61cd193576279be01ea3b0500bb36de5009c6`, equal to the receipt | identical bytes |
| Entry asset `assets/index-DIMtlfby.js` | 4,391,801 bytes, sha256 `9496269ee454cd6bd88c6176ac2a207bd1fca55c0df441e73432413564fab1c6`, equal to the receipt | — |

Crawler routing on `rorasocial.com/s/profile/rora`:
- **Discordbot:** 200 with `og:title` (crawler rewrite to the API card).
- **iPhone Safari user agent:** 200, the SPA, no `og:title`.
- **Discordbot with `?rora_web=1`:** 200, the SPA (the same bytes as the iPhone response), 0 redirects, so there is **no loop**.
- **Deploy guard:** R's `vercel.json` keeps `git.deploymentEnabled:false`.

## Cross-check with the direct session's receipt

| Receipt claim | Check |
|---|---|
| API `8877da0d` from R, `19ff295a` `REMOVED` | Matches Railway |
| `/health` R, ok | Matches (14/14 workers now, against 13/13 in the receipt: `drift` has since run, as the receipt anticipated) |
| D1–D7 applied, verify all `t` | Matches my read-only run |
| D4 public; Tech/Anime/Car invite-only | Matches |
| W1 `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`: HTML `b55b3bc0…`, entry `9496269e…`, both fingerprints, AASA `rora_web` | Served bytes match. I did not query Vercel metadata, because the CLI is not installed here; source identity rests on the receipt plus the byte-identical served association files and entry. |
| `childSafetyCount` 0 | Matches the read-only count |

## Not verified here (by design)

- Authenticated responses (they would need a session) and the portal's rendering, which needs a privileged session. Both are carried from the receipt and the owner's check.
- Live Universal Links and App Links on the phones. Those are the phone installs' evidence (iMac, android), after this verification.
