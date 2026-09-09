# Coordinated deployment handoff — September 9 correction

The local implementation and ordinary artifacts are prepared. This document is an execution sequence, not a deployment receipt. Joshua reserves code push/deployment. The repository agent owns the migration portion when Joshua provides the matching controlled window. Do not assign the SQL work to another agent or replay the historical inventory.

## Immutable package and artifacts

Checkout `/home/iamnaym0ri/projects/rora-legal-release-2026-09-07`, branch `release/public-media-cache-2026-09-08`, base commit `cce28d591239eb123e5e678d2aebeaf989692b6d`; final local commit identity is in the Git receipt. The manifests bind the reviewed file contents. Review `file-manifest.json`, `release-manifest.json` and `manifest-integrity-closure.json`. Preserve unrelated landing/admin work. Exclude `.env`, private inventories/backups/cases and `docs/parking.md` from commits and deployment artifacts.

- Frontend: `rora-frontend/dist`; ordinary build and its pre/post checks passed.
- Admin: `backend-logic/priv-portal-dist`; ordinary build passed; served by the backend.
- Backend: private staged runtime at `/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909/backend-artifact`; Node 22, ordinary runtime layout/startup/failure checks passed. It includes the backend and narrow `shared/legal` / `shared/auth` dependencies, with no uploaded files, environment credentials or dependency installation copied into the artifact. The dependency lock remains the install contract. The actual repository-root Dockerfile also built and passed nine isolated image checks. Image `sha256:a6152645a526d078e8cc2814e044c27042c3f9a858c30312a9a49f33b2a3e864` contains 942 checked source files; see `predeployment-docker-proof.json`. The retained Node tree is supplemental evidence.
- Future policy: `docs/reports/legal-completion-2026-09-06/refinement/release/`; Terms r5 and Privacy r6 are staged, current readers remain selected. Notice preparation is not publication or consent. Never deploy `dist-legal-preview` as the ordinary app.

## Account availability and staged configuration

**Signup, login, password reset, birthday collection, assent and other account/application requests remain closed by `legalReleaseBoundary` until genuine publication/selection/readiness gates pass.** A media-ready deployment can serve protected media and public help/catalog/CSRF/logout, but cannot be advertised as a fully open account release. Do not bypass these guards for acceptance tests.

Railway patch `fb3a0cbe-bb6b-48e6-900f-507b5d4527fa` is **STAGED, not applied**, in project `694d97d3-76cc-4fac-a1e0-1c376221b722`, production environment `85b92c97-449a-42ec-9919-0be2d81e43b8`. The agent used the stage-only API after the CLI reported a no-op. Eight intended settings and unchanged live deployments were checked. Joshua reviews/applies this patch only with the selected code rollout. No config commit or deploy has occurred.

## Access and configuration to settle before the window

Cloudflare account `9f2dcb0fd71fe0e1a4d98be0a249adf8`, zone `d1343ab529fc97ee0f1281eca178a637` (`rorasocial.com`): both current tokens get 403/code 10000 for cache-rule, request-transform, response-header-transform and Worker-route inspection. Supply narrowly scoped **read access to Cache Rules, Transform Rules and Workers Routes for this zone**. If a route names a Worker, also supply read access to that account's relevant Worker script/configuration. Permit only the scoped edits demonstrated necessary after inspection. The main runtime already has tested Cache Purge permission; do not replace it merely because inspection permissions differ.

Verify the effective aliases/transform prefixes and add only demonstrated extras to `RORA_MEDIA_PURGE_EXTRA_PREFIXES`. `infra/cloudflare/cache-rules.json` and `purge-runbook.md` are intended configuration, not evidence of live state. Confirm origin Cache-Control is respected and no rule/Worker caches private/error responses or evades the purge namespaces. Close the retired managed project only with its actual administrator access; existing self-managed credentials do not establish that grant.

Railway production main service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c` currently uses root `/backend-logic`, watches only `/backend-logic/**`, and starts `node server.js`. Deploy from repository root with `infra/legal-release/backend.Dockerfile` so both `shared/legal/` and `shared/auth/` reach `/app/shared/`. Watch `/backend-logic/**`, `/shared/**` and `/infra/legal-release/**`. Keep Docker's backend working directory and the existing start command. For the three independent backend Node cron services, preserve their specific start commands but use the same root/shared packaging if redeployed. Other optional workers stay paused until their existing gates are met; do not give unrelated workers purge credentials.

The staged patch sets `RORA_MEDIA_CLEANUP_SCHEDULER=true` **on the matching main runtime**, with `RORA_MEDIA_ALERT_EMAIL=rora-contact@rorasocial.com`. The existing Resend sender is configured. No email was sent during this pass; verify the sender mode and actual alert receipt during the controlled window. Confirm inbox notifications/absence coverage before relying on it. The route throttles by process, can repeat after restart, and does not replace monitoring for a stopped runtime. Keep the existing `CLOUDFLARE_PURGE_TOKEN`, zone and public origin settings. `SESSION_SECRET` already supplies the supported signing fallback; a dedicated signing key is optional and should not invalidate existing URLs through an unplanned rotation. Media readiness fails closed if the SQL capability, scheduler, purge, signing or origin configuration is absent. Account/other retention scheduling remains governed by its separate existing release guard.

Vercel: apex currently returns 200 and `www` redirects to it; authenticated project/alias/plan/root metadata is unavailable. Provide a project-scoped read connection or the authoritative project settings. Its build must have access to root `shared/`, run the ordinary frontend command, and serve `rora-frontend/dist`. Preserve actual app aliases and SPA routing. Do not claim that public HTTP headers establish project ownership or DPA-plan coverage.

## One SQL plan and controlled route switch

Ten preparation/control migrations are committed in the production ledger, freshly read September 9 at 16:47 UTC; no further compatible preparation is outstanding. All hashes match `public-cache-ledger-current.json`; the new preparation receipt is `public-cache-production-preparation-receipt.json`. Thirteen transitions follow below. The existing runner uses one transaction per identity, a common advisory lock, five-second lock timeout and sixty-second statement timeout. On failure, retain the receipt, keep traffic held, and fix/rehearse only the demonstrated issue. Never edit an applied migration.

1. Joshua identifies the reviewed pushed commit and controlled writer/traffic window. Verify host pressure and current production identity/ledger. Prepare a current data backup and fresh restriction/erasure authority capture under the existing restore procedure. The additive-preparation metadata backup is not enough for this transition. Do not reuse the expired September 7 authority snapshot.
2. Quiesce old account/media writers and independent jobs. Keep public legal/help and safe exit available. Stage the matching backend, frontend and admin artifacts. Do not allow mixed old/new registration or cleanup writers.
3. The repository agent runs the registered transition once, with a new private receipt path:

```sh
node -- backend-logic/scripts/applyLegalMigration.mjs --target=production --phase=transition --transition-window=controlled --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env --receipt=/absolute/private/NEW-transition-receipt.json
```

The runner now validates source/document integrity without requiring future live observations or policy publication. This does not activate new policies, collect birthdays or record agreement. The cutover installs guards for all supported reference tables, bootstraps their indexed metadata in batches of at most 100, and exposes its readiness capability only on successful commit.

4. Start the matching backend with media scheduling enabled. Verify protected legacy/owned/Resource/ChannelHub paths on harmless fixtures and the current SQL capability/ledger. Inspect successful worker heartbeats and retry/error alerts. Keep affected traffic held while closing the current `rora-media` raw-public bypass and the retired managed public route. Use authenticated Storage administration for each actual origin, preserve private object delivery, and verify unauthenticated byte denial at both origins. A bucket flag or an origin-only check is insufficient if a proxy still serves a warmed copy.
5. Run the live acceptance matrix below. Do not reopen affected traffic after an authorization/removal failure. Record exact timestamps, response headers, fixture references and receipts in a restricted evidence capture; publish only sanitized outcomes.

### Registered transition order

1. `2026-09-06_legal_account_lifecycle.sql`
2. `2026-09-06_legal_content_boundaries.sql`
3. `2026-09-06_legal_media_authority.sql`
4. `2026-09-06_legal_purge_authority.sql`
5. `2026-09-06_legal_learning_controls.sql`
6. `2026-09-06_legal_assent_authority.sql`
7. `2026-09-06_legal_catalog_seed.sql`
8. `2026-09-06_legal_retention.sql`
9. `2026-09-07_legal_eligibility.sql`
10. `2026-09-07_legal_admin_transition.sql`
11. `2026-09-08_legal_media_invalidation.sql`
12. `2026-09-08_legal_media_transition_postlude.sql`
13. `2026-09-08_media_cache_cutover.sql`

The final cutover is last so older transitions cannot overwrite v3. The historical inventory (`2026-09-08_owned_media_historical_inventory.sql`) is **not** part of this sequence.

## Live acceptance under the hold

Use a few harmless small image fixtures owned by a designated test account, not a real user's deletion. Where a full application action needs collection/assent readiness, first satisfy its genuine preflight/publication gate and perform it inside the controlled window; never bypass the guard for a test. Media-only deployment can precede future policy activation, but does not by itself prove account-action acceptance.

| Check | Required observation |
| --- | --- |
| Public user upload, public Resource and reviewed independent fixture | Cold request followed by actual `CF-Cache-Status: HIT` on a warm GET; record POP, Age, content identity, timing and cache policy. No historical unsupported asset approval is inferred. |
| Origin savings | Correlate the tiny fixture requests with origin/Storage request and byte records. Measure cold versus warm origin transfers. Client download size alone is not origin-byte reduction. |
| Private media | Owner/member succeeds without shared caching; anonymous/outsider denies. A public-first lookup failure cannot use a signed-in viewer to produce public headers. |
| Real restrictions/removals | Warm the original and actual query/resize/transform variants, then use the real post replacement/deletion, privacy/Verse/membership, moderation and last-seat/resource actions. Poll the exact warmed GET/HEAD/Range/conditional URLs; no denied bytes or validating 304 may remain after reported completion. |
| Shared copy/reference | Keep one legitimate reference, remove the other, verify retained bytes and correct remaining audience. Then remove the final reference and verify cleanup. Never broaden a private context to make this test pass. |
| Failure/retry/refill/restart | Under isolated fixture traffic, demonstrate a failed purge without a completion claim, resume valid purge execution, observe the refill drain and second purge, and restart the matching worker between stages. Record actual elapsed revocation time and inspection scope. Existing mocked restart proof is only local evidence. |
| Maintenance/alerts | Observe bounded recurring cleanup and its failure/overdue attention route on the deployed runtime. Record where alerts reach the responsible person; a Railway log or workstation timer alone does not prove someone receives it while absent. |

No production timing, byte-saving, warmed denial or always-on alert result has been recorded yet. Do not fill these rows from mocks, health checks or the earlier empty-prefix purge receipt.

## Policy activation and recovery

The unchanged Terms r5 remain owner-approved. Privacy r6 adds three cache/removal paragraphs; its exact text and hash need the appropriate final wording/publication decision. Reuse the known operator, age, retention and email-arrival decisions. Consolidated outstanding facts are in `owner-decisions.md`; no general audit restart is required.

Set real publication/effective dates and deliver the reviewed service notice only through the authorized plan. Do not invent elapsed notice time or send a bulk notice now. Regenerate the catalog/release metadata and source-bound artifacts after the actual decision. Only then use `activateLegalCatalog.mjs` with its existing prerequisite/ledger gate and a new private receipt. Separate Terms agreement and Privacy acknowledgment remain required; do not backfill acceptance.

For recovery, leave applied additive preparation in place. Do not restore old public delivery to solve a failure. A database restore goes to a new quarantined target, with fresh schema-2 authority captured by `exportRestorePrivacy.mjs`; its live-object allowlist now excludes fenced removals. `infra/vps/restore-database.sh` and `restore-storage.sh` retain their one-hour freshness, private-target and overlay requirements. Never overwrite live state or start the retired stack. Keep restricted raw-data/evidence backups outside Git and public artifacts.

## Exact remaining provider settings and storage commands

Vercel project checklist (authenticated project data still unavailable): identify the existing project for `rorasocial.com` / `www.rorasocial.com`; use Node 22, project root `rora-frontend`, enable access to files outside that root, install with `npm ci --include=dev && npm --prefix ../backend-logic ci --include=dev`, build with `npm run build`, output `dist`. Preserve the current SPA routing and aliases. Verify the account's actual plan/regions/processor settings. Upcoming readers use `/legal/upcoming/2026-09-09.r6/`; map required headers in Vercel configuration because `_headers` alone is not applied there. Prepare/review before Joshua deploys.

The three independent backend cron commands are preserved: `verse rec worker` (`26a2ef99-1d85-41e3-abd9-410055bc19cc`) runs `npm run compute:verseStats` at `0 0 * * *`; `audience daily` (`d781f166-00c8-4316-aa08-3db476e1557d`) runs `npm run compute:audienceDaily` at `55 23 * * *`; `scrapper` (`20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38`) runs `npm run fetch:licensedAssets` at `0 0 * * *`. If included in rollout, stage repository-root Docker packaging and shared watch paths for each while retaining its command/schedule. Do not start optional paused processing or set media purge/alert credentials on them. This pass staged only the main service.

Current Storage administration was authenticated on the self-managed `rora-media` bucket (GET 200, still public). The previous controlled provider proof established bucket-update authority; do not repeat a write now. In the held window use the existing Supabase client against its actual origin: `storage.updateBucket('rora-media', { public: false })`; check its error, then `storage.getBucket('rora-media')`, protected authenticated download and anonymous/raw/edge denial. Keep credentials in the established private environment; do not place them in shell arguments or a report.

The retired origin is project `tsghhaohnxlbdsrawsbc` (`https://tsghhaohnxlbdsrawsbc.supabase.co`). Its own project administrator or scoped service-role access is missing. With that access, inspect the known historical bucket there, apply the same `updateBucket` operation to that actual bucket, preserve necessary private recovery access, then verify historical public URLs/variants deny bytes. Never send the self-managed service key to the retired project. Do not close either serving dependency before the matching gateway switch. Provider/CDN warmed-copy closure remains a separate live check.

Publication decision is concretely prepared in [notice-timing.md](notice-timing.md): exact Privacy r6 approval, upcoming readers/current-app notice, actual event timestamps, and the proposed 30-calendar-day interval with UTC round-up. No date or bulk sending authorization is invented. Owner facts remain consolidated in [owner-decisions.md](owner-decisions.md).
