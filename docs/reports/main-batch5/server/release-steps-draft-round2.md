# MAIN-B5 round 2 release proposal: server draft (grows each unit; finalized at assembly)

**This is a proposal. Agents applied nothing.** At round-2 `server-assemble` the server copies this file to `docs/reports/main-batch5/server/release-proposal-round2.md` on `server/main-batch5-r` (on top of `cee77187`), fills in R, and publishes it as the `combined-source` body. The owner decides it as one bundle under a direct server session. **Rollback target: Railway `8877da0d` (R `28f1646a`).** Never redeploy `79b56524` or `4d2327da`.

## Production now (read only, 2026-10-19)

- API: Railway `8877da0d-2dd6-428f-b567-4c2347cc9d44` SUCCESS, `/health` `deployedSha` `28f1646a64f980bfbb9711d3cdc1727168102e94`.
- Website: Vercel production from R (round 1 W1). Its production deployment ID is recorded at P0 as the website rollback.

## Database steps so far

| # | File (sha256) | Change | Sensitivity | If skipped |
|---|---|---|---|---|
| **D8** | `MAIN_B5R2_2026-10-19_verse_engagement_settings.sql` `3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff`; rollback `f05a89222ca7630588ad4978f802cae16b65c32226e902af64bb8d645d9d8a30` | New table `verse_engagement_settings` (members-only comments, anonymous author). RLS on, no policy, `service_role` only | **Low** (new empty table; nothing existing changes). **Owner-approved 19 Oct** (round-2 migrations implementing B5-2.08/2.09). Risk: none to existing data. Rollback: the rollback file drops the table after the API is rolled back to `8877da0d` | Members-only and the anonymous name answer `503`; everything else reads defaults |

**Apply D8 before the API deploy.** Verify after: the table, its two CHECKs, primary key and foreign keys, RLS on, no policy, grants (`service_role` SELECT/INSERT/UPDATE/DELETE only), and a runtime read as `service_role` (D-066).

## Website step so far

- **W1 (round 2):** deploy the website from R. It carries the C5-2.04.1 crawler-rule change in `rora-frontend/vercel.json` (in-app browsers are people; crawlers keep the card). No association-file change. Verify with UA probes (a TikTok in-app iPhone UA gets the site, `Discordbot` gets the card, `?rora_web=1` is never proxied). Rollback: the Vercel production deployment recorded at P0. Git deploys stay disabled.

## Expected additional steps (later units, not yet written)

- A message-bound media grant for posts shared in a DM (B5-2.11.3), an `authorize_owned_media_v4` successor: **sensitive** (media authorization).
- The link-preview image route and deep-link page changes (B5-2.04): website deploy from R, association files unchanged unless a unit says otherwise.
- The API deploy of R, the website deploy of R, the admin-portal build if the portal changes (not so far), verification and rollback.
