# Deployment handoff — approved r5; compatible partial release prepared

Worktree: `/home/iamnaym0ri/projects/rora-legal-release-2026-09-07`, detached from `cce28d591239eb123e5e678d2aebeaf989692b6d`. This is the release source, including the inherited signup/legal UI changes and necessary dependencies. Preserve the original `/home/iamnaym0ri/projects/rora` working tree. No application code was pushed or deployed. Do not deploy `dist-legal-preview`, an old r3 patch, the whole reports baseline, or the current unready backend.

`release-manifest.json` identifies exact source, generated assets, worker configuration, nine applied preparation/control migrations plus the external non-ledger inventory action and the code-dependent transition hashes. `file-manifest.json` hashes every release difference from HEAD, including deletions; `evidence-index.json` hashes the current evidence. Baseline/reference snapshots and private inventories are evidence, not runtime content. Never copy the original .env or the private restore/case files into a deployment or Git. The modified `docs/parking.md` is the private owner handoff; exclude it from public commits and deployment artifacts.


The release base also contains 15 existing committed admin/support changes newer than the observed running backend. [baseline-vs-running.json](baseline-vs-running.json) lists those commits and 316 affected paths separately from this pass. They are not new legal edits, but are part of deploying this checkout. The captured production schema already has the support first-view columns/indexes; no unrelated support migration was re-applied.


## Compatible partial release and honest gate sequencing

The private operator intake fix is already usable from this checkout and tested under the current unready manifest. It has no public app/database effect. Joshua can publish the static `docs/reports/legal-completion-2026-09-06/refinement/release/notice-package/` after approving actual notice publication/date; this does not select new policies or activate signup. Use the route/headers and account/current-app notification plan in notice-timing.md. Never copy future Contact workflow claims onto the old application as if already implemented. Current contact/history routes remain linked. No new data, provider purpose or assent is collected by the static package.

Do not use the full frontend/backend bundle for this partial release: its shared guard correctly requires the coordinated new contracts. The actual currently serving frontend alias/commit must be identified before preparing its narrow in-app notice integration; Vercel account access was not available. This dependency does not prevent serving the standalone upcoming readers or using existing private intake.

The 13 prerequisite gates are retained. For code-dependent media, scheduling and audit controls, **preflight verification** means the reviewed/rehearsed implementation, actual access, staged configuration, responsible responder and enforceable traffic/writer hold are ready. It cannot mean that future production responses have already been observed. The closure register separately labels the actual migration, origin closure and newly serving tests as performed at cutover / verified after deployment (pending). After genuine preflight blockers close, record that precise preflight evidence and a controlled window; do not mark future outcomes complete. Then generate/build/stage, run the ordered transition under the hold, and obtain the production results before reopening. This resolves the sequencing dependency without bypassing or removing any guard today.

If a cache test requires new code, require the repair configuration/access and harmless scoped rehearsal first; retain the final original/copy denial check under the controlled cutover. If final denial or scheduling fails, keep affected traffic held. Do not label a proposed future check verified just to obtain an ordinary build. Full command execution remains Joshua's responsibility.

## 1. Resolve only the outstanding gates and publish the advance notice

Use [owner-decisions.md](owner-decisions.md) and the 13-gate [readiness register](../legal-final-repair-2026-09-07/readiness.json). Identity and essential retention are settled and applied as preparation. Exact r5/T19 approval is recorded in owner-approval-2026-09-08.json; finish only the specific regional/provider/reply/absence prerequisites; optional audience/contact lookup/portal notes can remain off. Do not turn a future planned action into verified evidence. Publish/deliver the [changes notice](changes-notice.md) through an authorized route with actual timestamps and an appropriate advance period, tied to the final document hashes. If a fact changes wording, regenerate the candidate and notice and obtain approval for that exact version. Public information, Contact, rights and exit must remain reachable without new assent.

The old public origin and cached content remain real blockers. Use the integrated route/audience policy in `cache-repair-consumption.md`: user and viewer-dependent content must respect private/no-store, while only explicitly reviewed stable independent assets may share bounded caches. Do not apply the former blanket-bypass instruction to every reviewed public asset. Existing cached copies require actual invalidation and byte checks; new origin headers cannot evict them. Claude owns effective configuration/transform/Worker work, whose read permissions still return 403. The main runtime's accepted empty-prefix purge establishes only tested API permission. At the matching-media cutover close both retired managed Supabase public delivery and current raw Storage bypasses. Current production RPCs resolve all post-bound historical objects, allow sender and recipient for the DM, and deny all 307 unreviewed independent assets. Two shared profile/persona images remain denied by an orphan and unavailable Verse context. Exact 441/448/460 inventory and retained-copy dispositions are in `closure-copy-provider-dispositions.md`; no mass delete or backfill replay is needed.

These final environment checks may require a controlled account-traffic maintenance window while the old legal/help surfaces remain available. Record the real cutover results before marking their gates verified. Never deploy the unresolved replacement backend to normal account traffic merely to obtain a heartbeat: it returns `legal_release_not_ready`. If an indispensable provider action fails, stop the transition and preserve the old application's compatible preparation state; do not compensate by re-exposing restricted copies.

## 2. Final regeneration and ordinary builds

From the release root, use the accepted **actual** effective date after the advance period. The date below is supplied as an environment value, not an invented example:

```sh
export RORA_LEGAL_EFFECTIVE_DATE=OWNER_APPROVED_DATE
python3 docs/reports/legal-update-2026-09-06/build-drafts.py
python3 docs/reports/legal-update-2026-09-06/build-reader-assets.py
python3 docs/reports/legal-completion-2026-09-06/build-candidate.py
python3 docs/reports/legal-completion-2026-09-06/refinement/prepare-release.py --version=2026-09-08.r5 --effective-date="$RORA_LEGAL_EFFECTIVE_DATE"
python3 docs/reports/legal-final-repair-2026-09-07/build-package.py
python3 docs/reports/privacy-admin-coverage-2026-09-07/build-review.py
python3 docs/reports/legal-completion-2026-09-06/build-completion-register.py
python3 docs/reports/legal-completion-2026-09-06/refinement/build-report.py
python3 docs/reports/legal-update-2026-09-06/build-maps.py
python3 docs/reports/legal-update-2026-09-06/verify-package.py
```

Change the version if the owner-approved document body changes after a version has actually been published/inserted. Record final reviewed hashes and gate evidence first. The legacy `--publication-facts-confirmed`, `--operations-confirmed` and `--liability-approved` flags cannot override missing evidence. The installer below must abort when the prepared manifest remains unready; that is the expected result for today's package.

```sh
python3 - <<'PYINSTALL'
from pathlib import Path
import json, hashlib, shutil
r=Path('docs/reports/legal-completion-2026-09-06/refinement/release')
m=json.loads((r/'manifest.json').read_text())
assert m['activationAllowed'] and all(m['requirements'].values()), 'Unresolved release prerequisites'
for name in ['catalog.next.json','release.next.json']:
    assert hashlib.sha256((r/name).read_bytes()).hexdigest()==m['files'][name], 'Changed artifact'
shutil.copyfile(r/'release.next.json','shared/legal/release.json')
shutil.copyfile(r/'catalog.next.json','shared/legal/catalog.json')
PYINSTALL
node scripts/checkLegalRelease.mjs
npm --prefix rora-admin-portal run build
npm --prefix rora-frontend run build
```

Use Node 22 for the backend. The frontend prebuild/production build is required; the separate preview compile is not a substitute. The present ordinary frontend build was actually attempted and blocked by readiness. Admin production compilation and a Node 22 production dependency/install/module/startup rehearsal passed; startup used unreachable synthetic dependencies, not production traffic. Run the ordinary builds again after actual preflight readiness and exact catalog selection. Wording approval alone does not suffice. Source bindings exclude generated admin chunks and the self-validating catalog/manifest, but cover changed runtime and worker sources. Regenerate the final source/artifact manifest after these builds.

## 3. Package all runtimes from the same root

Railway currently builds backend/Node jobs from `/backend-logic`; that loses the new parent `shared/legal` and `shared/auth` dependencies. For backend, audience, scraper and Verse stats use repository root `/`, Dockerfile `infra/legal-release/backend.Dockerfile` (`RAILWAY_DOCKERFILE_PATH`), and the table below. Build locally after readiness with `docker build -f infra/legal-release/backend.Dockerfile -t rora-legal-backend:2026-09-08.r5 .`. This uses pinned Node 22 and excludes env files, node_modules, tests, upload bytes and migration SQL from the image. It includes the rebuilt admin assets and the exact shared catalog. Run migration commands from the full release checkout, not this reduced runtime image.

| Railway service | Current schedule (UTC) | Replacement command / state |
|---|---|---|
| backend (`rora`) | resident | `node server.js`; keep lifecycle scheduler false until supervised activation below |
| audience daily | `55 23 * * *` | `npm run compute:audienceDaily`; source purpose flag and DB authority remain false, so no new snapshots; old `--backfill --days=365` only reads frozen protected results |
| scrapper | `0 0 * * *` | `npm run fetch:licensedAssets`; same release guard and source/provider boundaries |
| verse rec worker | `0 0 * * *` | `npm run compute:verseStats`; same release guard, no paused pooled restart |
| builder | `0 0 * * 1` | Existing `/aestheticBuilder` package, `npm ci`, `npm start`; emergent sampling is source-disabled; deploy the changed script before any run, do not enable naming/sampling through environment settings |
| embed-worker | resident if enabled | Root context, `infra/legal-release/embed.Dockerfile`, default uvicorn command with Railway `PORT`; exact shared documents and Python 3.11.12 guard required; keep unreviewed seed/image dispatch paused |

The current audience cron has a CRASHED attempt, not proof of successful recurring processing. Do not reschedule the old commit as a “retry.” Earlier service configuration and commits are in `railway-baseline.json`; `serving-followup.json` records current observations, including successful targeted retries after three failed reads. Their deployment controls were not changed here. For the embed worker, Python 3.11.12 release/privacy boundary checks passed; full ML dependency resolution/model/provider runtime remains a deployment check. The Dockerfile has no review bypass and cannot build an unready package.

Frontend builds also require root `shared/`; preserve the Vercel build's access to the repository root. Current Vercel alias/root metadata could not be authenticated, so do not invent a project/root setting. Verify the actual main frontend and any separately served admin alias against this manifest. `backend-logic/priv-portal-dist` is the rebuilt backend-served admin artifact. The unrelated landing redesign is not added to this release; its two referenced files are evidence snapshots only.

## 4. Coordinated database transition, policy selection and traffic

Before the window: verify target and version are still `rora-data-vps.tail3e8e6b.ts.net` / `postgres` / role `postgres` / PostgreSQL `17.6`; obtain a fresh current backup and a fresh erasure/restriction authority snapshot. The schema-only rehearsal capture is not a data backup. Quiesce old write traffic and independent workers; retain public legal/help and safe exit access. Stage the tested replacement artifacts. Do not mix old registration/finalization writers with the new birthday/learning/purge triggers.

The nine **already applied** files must remain byte-identical. The original six preparation/control identities are preserved; three reviewed media controls follow them: `2026-09-08_legal_media_integration.sql`, `2026-09-08_legal_media_legacy_context.sql`, and `2026-09-08_legal_media_historical_alias.sql`. `production-media-after.json` records every identity/hash/time. Claude's already-executed inventory SQL is an external baseline action with no legal-ledger entry; never replay its inserts. The runner skips matching applied identities. The combined schema and synthetic external inventory were rehearsed successfully. The remaining twelve-file order is exact:

1. `2026-09-06_legal_account_lifecycle.sql`
2. `2026-09-06_legal_content_boundaries.sql`
3. `2026-09-06_legal_media_authority.sql`
4. `2026-09-06_legal_purge_authority.sql`
5. `2026-09-06_legal_learning_controls.sql`
6. `2026-09-06_legal_assent_authority.sql`
7. `2026-09-06_legal_catalog_seed.sql` (preserves old selected history)
8. `2026-09-06_legal_retention.sql`
9. `2026-09-07_legal_eligibility.sql`
10. `2026-09-07_legal_admin_transition.sql` (postlude: reviewed staff erasure, retention queue, revoke old purge paths)
11. `2026-09-08_legal_media_invalidation.sql` (durable namespace generations, removal checkpoints, authority-change triggers and leased retry)
12. `2026-09-08_legal_media_transition_postlude.sql` (restore final v2 compatibility authority after the original transition definitions)

The dependency order, full-schema/adapter rehearsal and retry/rollback checks passed. New existing-table triggers, finalizer replacement, purge behavior and legacy RPC revocations would conflict with the old application, so they were not applied early. Each file uses a transaction, durable identity/hash ledger, advisory lock, 5-second lock timeout and 60-second statement timeout, with PostgREST schema reload. A batch can stop between committed files; the exact same batch resumes by ledger, without rewriting earlier identities.

On the effective date, with truthful readiness and matching source selection, run from this full checkout:

```sh
node -- backend-logic/scripts/applyLegalMigration.mjs --target=production --phase=transition --transition-window=controlled --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env --receipt=/absolute/private/transition-receipt.json
node -- backend-logic/scripts/activateLegalCatalog.mjs --target=production --transition-window=controlled --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env --receipt=/absolute/private/activation-receipt.json
```

Use real new absolute receipt paths. The activation tool requires every transition hash in the DB ledger, current readiness, exact generated SQL hash and target identity, then uses the same transaction/ledger mechanism to insert immutable documents and switch the pair. It does not record user acceptance. Today both commands stop before connecting because readiness is unresolved. No SQL “fix” should record retroactive assent.

Bring up the replacement backend with normal traffic still controlled and the scheduler disabled. Verify its current-pair endpoint/reader responses against the database and the installed frontend. Complete the coordinated media-origin/cache actions and denial checks. Route only the matching frontend/admin/backend, then resume account traffic after the checks below. Keep optional admin purposes paused.

### Media cutover dependency

Use `cache-repair-consumption.md` and `infra/cloudflare/purge-runbook.md` as the single media action matrix. The main backend's actual purge token accepted one empty-prefix permission probe; that is not a warm/revoke byte proof. Each runtime that executes removals must have its own scoped `CLOUDFLARE_PURGE_TOKEN`, the configured `CLOUDFLARE_ZONE_ID` and verified media origin/extra-prefix scope. Other observed workers did not have that token, and the local environment is not a deployment credential source. Do not enable a new removal executor until its permissions are tested.

Claude owns effective Cloudflare rule/Worker/transform inspection and configuration. Respect the origin's no-store responses for all user/viewer-specific media and cache only reviewed stable independent assets within the 300/3600 and 60/300 caps. The 307 existing independent objects currently have no rights review and must not be re-enabled through a cache rule. Repair the two documented shared profile/persona bindings through reviewed relationship changes; do not override the unavailable/orphan context checks.

After bringing up the matching backend while traffic is controlled, verify legitimate legacy/DM reads, warm harmless originals and known-identical copies, revoke through real actions and verify GET/HEAD/Range/conditional and transformed/query variants. Test failure, retry, restart and the second purge after the refill drain. Then close both current raw-public storage and the retired managed origin, and verify byte denial there before releasing affected traffic. Neither source configuration, a purge receipt nor a MISS closes these checks in advance.

## 5. Supervised workers and immediate checks

Inspect due work first with `node backend-logic/scripts/runAccountDeletionSweep.mjs --dry-run` in the correctly configured backend environment. Never use a real account purge as a smoke test. With copy/retention review, notices, routing and alerts established, set `RORA_ACCOUNT_LIFECYCLE_SCHEDULER=true` on the replacement backend. It runs bounded media invalidation/removal retry, completed-step pruning and maintenance plus the common claimed account purge each minute; check due/purged/failed/skipped, review-overdue/hold/changed-record counts and notice delivery. Deliberately exercise retries/concurrent claims only with authorized controlled fixtures. The compatible maintenance run here removed zero records and did not establish live future scheduling or alerts.

Check immediately, before any optional processing:

- Public `/terms`, `/privacy`, `/contact` and version history work signed out, with old/missing assent, eligibility restriction and pending closure; Back returns to the source page. Confirm actual serving build/alias and the exact current IDs/content hashes.
- A birthday exactly 16 today is eligible; tomorrow's 16th birthday, missing, malformed, impossible or future dates are rejected across email/OAuth/profile completion. An eligible self-declaration is not adult verification. Terms agreement and Privacy acknowledgment remain separate; wrong/stale shown versions fail without an acceptance event.
- Returning users missing birthdays enter the neutral completion flow. A report alone does not auto-confirm age. Review/confirmed restriction/closure and correction-before-claim work; a claimed purge cannot be reversed by submitting another birthday. Known-under-13 handling is prompt and separately assessed.
- Controlled profile, post, board, design, Main DM, Verse DM and ChannelHub files deny outsiders/removed members/restricted owners where applicable, including legacy URLs, CDN variants and deleted originals. Verify current room/Verse/privacy conditions; no query-only fake media binding.
- Confirm raw audience/audit/task/media-ledger denial through actual unauthorized roles and API credentials. General staff user search has no email. Optional audience/contact lookup/portal notes report paused and perform no underlying processing. An old cron must not repopulate statistics.
- Rights retrieval is complete for the reviewed scope, requires per-record and third-party assessment, rejects stale hashes, prepares only reviewed encrypted text and requires actual restricted delivery. Account erasure remains incomplete on missing copy review, changed staff text, justified holds, storage/CDN failure or unfinished derived cleanup; retries do not re-open hidden data.
- Observe lifecycle/other retention workers, separate persona-deletion scheduling, overdue/failure alerts, actual mail receipt/reply and operating coverage. A green health response alone proves none of these.

## Recovery

Before the transition, the applied preparation is additive and current service remains on the old pair; leave it in place. Do not destructively drop new tables or roll back any of the nine applied preparation/control identities. If a migration fails, its transaction rolls back and has no successful ledger entry; stop traffic changes, inspect the receipt and retry the identical sequence after fixing the cause. If source must change, issue a new amendment identity and rehearse it.

After incompatible transition functions/triggers have committed, do not simply restart the old application. Keep affected account traffic controlled and repair forward with the replacement version; old registration, finalization and purge semantics no longer match. The generated `rollback.sql` restores only document selection under an exact expected-pair check: it is not application/data rollback and does not erase acceptance events. Do not use it after new assent/processing as if those events never occurred. A later corrective policy must preserve readable history and actual assent provenance.

A data restore must target a **new quarantined** database, never overwrite live state. Use `exportRestorePrivacy.mjs --env-file=... --directory=/absolute/private/new-capture` against current authority, then `infra/vps/restore-database.sh --container=LABELLED_PRIVATE_CONTAINER --database=rora_restore_UNIQUE_NAME --dump=/absolute/backup.dump --roles=/absolute/password-free-roles.sql --authority=/absolute/new-capture/restore-authority.json --authority-sha=EXACT_HASH --receipt=/absolute/private/restore-receipt.json`, with `RORA_RESTORE_PASSWORD` loaded privately. Use `node --` before a Node script entrypoint when passing the script’s `--env-file` option, to keep it out of Node’s own option parsing. The one-hour freshness check, internal Docker network/no published ports and `rora.restore=quarantine` label are mandatory. The script requires fresh authority schema 2 and applies the current restriction/erasure/review overlay, including replacement of stale closed-rights records with the current minimal index and private buckets before any storage import. `restore-storage.sh` likewise requires the fresh authority, database overlay receipt and labelled private Storage target. See its explicit argument validation. Never reuse the expired September 7 18:42 capture or an old schema-1 capture or start the retired Supabase stack. The real full-schema synthetic restore passed; a physical production-data/provider restore was not performed.

Preserve legal history, task/erasure authority and privacy budgets through recovery. Verify current denies/corrections and repeat external cache invalidation before serving any restored copy. Backup-directory permissions can be reverted, but reopening them or restoring erased data is not a safe service rollback.


## September 8 verification and exact remaining boundary

The serving backend still uses `4fc7df4341654c78a2b336ce7a2770b28d92acd3`; `serving-followup.json` records the refreshed Railway deployments. The scheduled audience attempt is CRASHED, and no successful audience run is asserted. Vercel public origins answer, but an authenticated alias-to-commit record was not available; obtain that actual alias record at deployment. The inherited 15-commit/316-path scope above remains.

The new compatible retention receipt is committed; the original five hashes remain unchanged. No user deletion, historical audit purge, optional processing activation, byte-ownership guess, code commit/push, application deployment or public policy selection occurred. The two workstation user timers have successful installation/run receipts; backend lifecycle scheduling and real always-on response coverage remain separate. Retired physical DB inventory succeeded through existing Docker access with a read-only/no-network mount, without permission changes or starting the stack. It is not erased.

Use [notice-timing.md](notice-timing.md) for the concrete proposed 30-calendar-day advance plan and actual timestamp requirements. That proposal is not an owner-approved effective date. Do not start a maintenance outage while waiting for the specific legal arrangements, reply/availability evidence or scoped Cloudflare work. T19 approval and original delivery are settled. A staged/private route rehearsal is not a claim that the old origin is closed; require actual closure/cache denial during the coordinated window before reopening affected traffic. If any final condition fails, keep the affected replacement surfaces closed and follow the recovery steps above, without resurrecting removed copies.

For review now, from this checkout:

```sh
npm --prefix rora-frontend run dev -- --mode legal-preview --host 127.0.0.1 --port 4194 --strictPort
```

Open `http://127.0.0.1:4194/terms`, `/privacy` and `/contact`. The Vite legal-preview mode resolves the exact prepared catalog and labels it not in force. It does not select production policy, and the ordinary build guard remains active. The already-built review artifact can also be served from the frontend directory with `npm exec vite preview -- --outDir dist-legal-preview --host 127.0.0.1 --port 4186 --strictPort`; never publish that artifact as the release.
