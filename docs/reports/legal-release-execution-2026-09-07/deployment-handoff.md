# Coordinated deployment handoff — September 9

This is the execution sequence, not a receipt. Joshua pushes; the repository
agent owns the migrations, the origin closure, live acceptance and the notice.

## The one action that starts the window

```sh
cd /home/iamnaym0ri/projects/rora
git push origin main
```

There is now a single checkout. `/home/iamnaym0ri/projects/rora-legal-release-2026-09-07`
was a linked worktree of this same repository — it shared
`/home/iamnaym0ri/projects/rora/.git`, so its branch and every object were
always here. Its work is merged into `main`, its unique untracked evidence is
preserved, and the directory has been removed. `release/public-media-cache-2026-09-08`
is retained as a branch ref, alongside `refs/backup/2026-09-09-main` and
`refs/backup/2026-09-09-release` recording both tips as they stood before the
merge.

Both Vercel and Railway deploy from GitHub `main`, so this single push moves the
frontend, the backend and the cron services together. Re-check remote ancestry
immediately before pushing and use the actual head then, rather than a SHA
copied from a report.

## Apply these settings WITH the push, not before

`serviceInstanceUpdate` on this Railway environment **applies live** — it does
not stage. The one staged patch predates this pass. So none of this can be
staged ahead of time: applied early, these settings point at a Dockerfile that
does not exist in the currently deployed commit and the next build fails.

**1. Main service `rora` (`6c69ae7e-7a42-40a1-9cf7-45936d7e298c`) — apply the
existing staged patch `fb3a0cbe-bb6b-48e6-900f-507b5d4527fa`.** Verified still
`STAGED`, `appliedAt: null`, and correct as written:

- builder Dockerfile, `dockerfilePath` `infra/legal-release/backend.Dockerfile`
- `rootDirectory` `/`, `buildCommand` cleared
- watch `/backend-logic/**`, `/shared/**`, `/infra/legal-release/**`
- `RORA_MEDIA_CLEANUP_SCHEDULER`, `RORA_MEDIA_ALERT_EMAIL`

Keep `CLOUDFLARE_PURGE_TOKEN`, `CLOUDFLARE_ZONE_ID`, `RORA_PUBLIC_MEDIA_ORIGIN`
and `SESSION_SECRET` exactly as they are. Do not rotate a working signing key.

**2. The three cron services need the same packaging.** This is new. Their
entrypoints — `computeDailyStats.js`, `computeAudienceDaily.mjs`,
`licensedAssetFetcher.js` — all import root `shared/legal/releaseGuard.mjs`.
Under their current `rootDirectory` of `/backend-logic` that file is outside the
build context, so after the push their builds still succeed and their next
scheduled **run** fails on a missing module.

| service | id | keep | change |
| --- | --- | --- | --- |
| verse rec worker | `26a2ef99-…` | `npm run compute:verseStats`, `0 0 * * *` | root `/`, `infra/legal-release/backend.Dockerfile`, watch `/backend-logic/**` `/shared/**` `/infra/legal-release/**` |
| audience daily | `d781f166-…` | `npm run compute:audienceDaily`, `55 23 * * *` | same |
| scrapper | `20b62884-…` | `npm run fetch:licensedAssets`, `0 0 * * *` | same |

The agent applies these immediately after the push lands, when the Dockerfile
exists in the deployed commit. No purge or alert credentials go to these
services.

**`audience daily` has been suspended, not repaired.** It had been crashing
nightly since 2026-09-08T23:57Z: it holds no database credentials, so it failed
at import. Giving it credentials would hand a paused workload data access it has
no approved purpose for, and both its release gate and its purpose gate would
refuse it regardless while audience processing is paused. Its Railway cron
schedule is now cleared, so the nightly failure stops. Nothing else about the
service changed.

To resume it once audience processing is approved and activated: set the cron
schedule on service `d781f166-00c8-4316-aa08-3db476e1557d` back to
`55 23 * * *`, keeping its start command `npm run compute:audienceDaily`, and
give it the database credentials it needs at that point.

**3. Vercel needs nothing.** Project `rora`
(`prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`), production branch `main`, root
`rora-frontend`, `sourceFilesOutsideRootDirectory` already **true** — which is
what lets the build reach root `shared/`, imported by both `vite.config.js` and
the legal pages. Framework defaults supply `npm run build` and `dist`. The
prebuild runs backend contract scripts that use only Node builtins and already
succeed on the serving deployment, so no `backend-logic` install is needed.
Node 24.x built the final source locally. Domains: `rorasocial.com`,
`www` redirecting to it, `rora-iota.vercel.app`. Serving `4fc7df43` since
2026-09-05.

**4. Cloudflare needs nothing.** Read access now works through
`RORA_RELEASE_TOKEN` (the brief calls it `CLOUDFLARE_RELEASE_TOKEN`; the
variable is named differently). Full capture in
`public-cache-cloudflare-effective-state.json`:

- One zone-owned ruleset, the two certified cache rules: everything on
  `api.rorasocial.com` bypasses cache except `GET|HEAD /media/v1/o/*`, which
  respects the origin for both edge and browser TTL.
- **Every transform phase is absent** — `10003 could not find entrypoint
  ruleset`, which is absence and not denial, because the same token reads the
  cache entrypoint successfully.
- **Zero Worker routes.** No Worker can alter delivery, so the account-level
  Workers Scripts read that was requested is not needed.
- `api` is the only proxied host; apex and `www` go straight to Vercel.
- Cache Reserve and Regional Tiered Cache return `1135`, not entitled.
  `always_online` off, `browser_cache_ttl` 0.

So **`RORA_MEDIA_PURGE_EXTRA_PREFIXES` stays empty** — there is no alternate
delivery, rewrite or alias namespace for a purge to miss. That was an open
question; it is now answered from the live zone.

## What the app does the moment it is deployed

Signup, login, password reset, birthday, assent and the ordinary account API
**work**. They used to answer 503 because the request-time gate was asking
whether the *future* September documents could be activated — false on purpose
while existing holders are inside their notice period.

The deployed selection is Terms `2026-03-12` (unchanged, so no new obligation
lands on anyone) and Privacy `2026-09-05`, which is the live March text plus the
two disclosures the new code makes necessary — that a date of birth is
collected and checked against the minimum age — plus the working contact
address. Disclosure precedes collection.

Terms `2026-09-08.r5` and Privacy `2026-09-09.r6` ship as readable, immutable,
**not in effect** records at `/legal/upcoming`, named on the current documents
and in the legal history. Reading them records nothing.

## After the push — the agent's sequence

1. Verify serving identity: Vercel deployment, Railway deployment, `/health`
   `deployedSha`, admin bundle.
2. Apply the cron packaging above.
3. Fresh backup and restriction/erasure authority capture; quiesce incompatible
   writers. Public legal, help and exit stay reachable throughout.
4. Run the **fourteen** registered transitions once:

```sh
node -- backend-logic/scripts/applyLegalMigration.mjs --target=production \
  --phase=transition --transition-window=controlled \
  --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env \
  --receipt=/absolute/private/NEW-transition-receipt.json
```

   Thirteen as before, plus `2026-09-09_legal_upcoming_notice.sql` last. It is
   additive: it records the upcoming pair and derives the effective date from
   the actual publication and delivery events. Rehearsed on an isolated 17.6
   database — the UTC round-up, the exact-midnight case that must not round,
   later-of-two, and four refusals. The media cutover still runs after the older
   authorizer postlude. `2026-09-08_owned_media_historical_inventory.sql` stays
   external and is not replayed.
5. Close both raw origins: `rora-media` on the self-managed origin, and the
   retired hosted bucket **if** its own administration is supplied. Verify
   anonymous denial at the raw URL and at a warmed edge path.
6. Live acceptance: warm HIT with POP and Age, origin-byte saving, private
   denial, real revocation against warmed GET/HEAD/Range/conditional URLs,
   shared-reference cleanup, worker failure/retry/drain/restart, and the
   deployed cleanup and attention route.
7. Only then record the publication and delivery events, read back the derived
   date, and send the authorized notice to the refreshed recipient list.

## Still genuinely outstanding

- **Retired hosted project `tsghhaohnxlbdsrawsbc`.** Its administration is not
  in `.env`; the self-managed key must never be sent to it. Its public delivery
  path cannot be closed without that access. The S3 endpoint for it is still
  configured in the backend environment.
- **Ten of fourteen release requirements** are unverified, and most of them are
  the live measurements in step 6. `reviewedFinalDocuments` is now verified:
  r6 is r5 plus exactly the three approved paragraphs, one each in P8/P9/P10,
  nothing removed, nothing else added — checked by
  `harness/verify-privacy-r6-approval.mjs`, recorded in
  `owner-approval-2026-09-09-privacy-r6.json`.
- **The effective date does not exist yet, by design.** It is the later of
  publication and delivery plus 30 calendar days, rounded up to the next
  00:00 UTC.

  Activation is a separate step roughly a month after the notice, and it does
  not depend on anyone remembering it. Run

  ```sh
  npm --prefix backend-logic run check:legalActivation -- --env-file=/absolute/path/.env
  ```

  read-only and safe to schedule. It answers whether the date has arrived and,
  if it has not, why — no transition yet, no recorded events, or a date still
  ahead with the days remaining. If the date has arrived it either names every
  unmet prerequisite or prints the two steps activation actually needs: the
  database swap through `activateLegalCatalog.mjs`, and a deployment installing
  `catalog.next.json` as `shared/legal/catalog.json`, because the app reads its
  selected documents from that file at build time. Reporting that activation is
  due is not activation.

Owner facts are consolidated in [owner-decisions.md](owner-decisions.md);
timing in [notice-timing.md](notice-timing.md).
