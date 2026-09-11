Rora — post-deployment migrations, Python worker repair and live verification

For Claude in the canonical repository. Prepared September 9, 2026.

1. Execute from the new state

Joshua confirms that the application deployment has gone through. He now authorizes the post-deployment work: apply the remaining migrations, investigate and repair the crashed Python worker, align the deployed services, test production and report the actual outcome. Do not wait for the initial push again, return another recon-only packet, or reopen settled legal decisions.

Work in /home/iamnaym0ri/projects/rora. The additional legal-release worktree has been removed after consolidation. The archive job is complete; do not recreate the checkout, repeat the archive pass or copy the codebase again. Use the existing current runbook and progress checkpoint under docs/reports/legal-release-execution-2026-09-07/. Read only the current report, deployment-handoff.md, migration-phases.json and the files relevant to a concrete failure.

Execute authorized database and existing-service configuration changes, repairs, scoped restarts and redeployments of the already published source where needed. Commit necessary source repairs locally. Joshua previously retained new source pushes/application-code publication; this message confirms his initial deployment, rather than explicitly transferring every later Git push. If a source repair needs a new push that is not already authorized in your session, finish and verify the concrete patch first, give him the exact commit/action once, and continue all independent work. Do not count a local fix as live before its matching deployment is verified.

Preserve the intended frontend → api.rorasocial.com → current private server/database architecture and the established private connections of authorized background workers. Do not introduce browser-side database access, public database ports, retired-database fallbacks or a new service architecture to make a failing component start.

2. Inspect the live state first and stabilize affected operations

Capture a small current-state record:

Actual GitHub main, canonical local HEAD, Vercel serving deployment, Railway main/backend deployment and admin bundle identity. Distinguish a successful deployment from a failed newer attempt or an older still-serving revision.

Exact identity and location of the crashed Python service: project/service/environment, deployed commit or image, crash time, exit reason, restart count and first meaningful exception. Do not guess its name from older reports.

Current database identity, migration ledger, and whether the main Railway patch and cron changes have already been applied.

Current app health and a few basic read-only route outcomes. Capture relevant errors before restarting anything.

The last pre-deployment report had ten preparation/control migrations applied and fourteen transitions pending. That is a baseline, not today's ledger. Deployment does not prove the transitions ran, and an old count must not cause replay of a migration that has since succeeded.

If current code is accepting operations against an incompatible schema, establish the smallest supported maintenance/write hold and pause incompatible jobs while finishing the migration window. Preserve public legal/help/exit access. Do not leave production writing into a known mismatch throughout a lengthy worker investigation. Conversely, do not stop unrelated healthy services solely because one worker failed.

Capture the Python failure evidence early. If it is thrashing or repeatedly touching data incorrectly, contain that specific loop without clearing its queue or deleting its state. Restore schema/runtime compatibility promptly; resume the worker investigation once its actual dependencies are clear. Run substantial work serially.

3. Apply the pending migrations to production

The user has explicitly authorized this work. Complete it when the actual target, compatibility and controlled window are established; do not ask for another generic migration approval.

Verify the real production database connection using the current private configuration. Never print credentials or target the retired hosted Supabase database by convenience.

Take the existing procedure's fresh backup and restriction/erasure authority capture now, before further database changes. Record the actual time; do not label it a pre-deployment backup when the app has already deployed. Reuse existing valid recovery material where the procedure permits, without copying whole repositories.

Compare the live ledger against the immutable registered files and hashes. Preserve all applied identities. The externally applied historical inventory remains an external action and must not be replayed merely because it is absent from the legal ledger.

Run the pending transitions through the existing backend-logic/scripts/applyLegalMigration.mjs, in the registered dependency order, with a new private receipt. Preserve its advisory lock, per-identity transactions and existing timeouts. Do not introduce an alternate runner or paste the whole migration set into a SQL console.

On a partial failure, check what actually committed, fix the specific cause, rehearse a genuinely new SQL repair in isolation when needed, and resume only the remaining work. Do not rerun already applied identities or rewrite an applied migration.

Verify the resulting ledger, capabilities, required functions/triggers and compatible application behavior. Resume affected writes/jobs only after their dependency checks pass.

The last registered transition order was:

2026-09-06_legal_account_lifecycle.sql

2026-09-06_legal_content_boundaries.sql

2026-09-06_legal_media_authority.sql

2026-09-06_legal_purge_authority.sql

2026-09-06_legal_learning_controls.sql

2026-09-06_legal_assent_authority.sql

2026-09-06_legal_catalog_seed.sql

2026-09-06_legal_retention.sql

2026-09-07_legal_eligibility.sql

2026-09-07_legal_admin_transition.sql

2026-09-08_legal_media_invalidation.sql

2026-09-08_legal_media_transition_postlude.sql

2026-09-08_media_cache_cutover.sql

2026-09-09_legal_upcoming_notice.sql

Treat the current verified registry as authoritative if another authorized pass has changed it. The v3 media cutover must remain after the older authorizer postlude. 2026-09-08_owned_media_historical_inventory.sql remains already applied outside this ledger.

Check bounded metadata for operations performed between the code deployment and the migration completion. If a mismatch caused incomplete birthdays, missing agreement records, failed media registration or stranded cleanup work, repair through the actual supported lifecycle. Do not invent birthdays, fabricate assent, delete real users to make a check pass or declare an absence of data problems without inspecting the relevant evidence.

4. Diagnose and repair the Python worker

This is a newly reported Python-service crash. The earlier known verse rec worker, audience daily and scrapper packaging issues involved Node entrypoints. Do not assume this is one of those services, apply their Node Dockerfile to it, or declare it intentionally disabled without identifying its actual purpose.

Use the current deployment's build and runtime logs, with a bounded time range and enough surrounding context to identify the first failure. Capture the relevant traceback and service identity privately and redact sensitive values in the report. Railway provides deployment-specific build/runtime logs; use the actual failing deployment rather than an undifferentiated log dump. Railway logs

Trace the evidence through these possible causes; these are investigation branches, not diagnoses:

Evidence area

What to establish

Image and build context

Correct service root, selected builder/Dockerfile, build target, Python runtime and copied files. Check whether the recent monorepo/root changes selected the wrong image or omitted the worker's source, dependency manifest or shared files.

Startup

Actual start command, working directory and entrypoint agree with the image. Determine whether it is a long-running consumer, HTTP service or finite job before interpreting exit/health-check behavior.

Dependencies

Match imports and native libraries to the committed requirements/lock and actual Python version. Repair a demonstrated incompatibility; avoid blanket upgrades or rebuilding unrelated services.

Configuration and connectivity

Required variable names are present and refer to the intended current queue/private database/storage. Follow the actual enabled client path, private DNS/network route and supported authentication. A variable existing is not proof it is used.

Database contracts

Link any missing function/table/column error to the migration ledger and actual deployed caller. Do not work around a missing transition by weakening validation.

Memory or process termination

Check provider exit reason, memory/resource metrics and startup workload. Exit 137 alone is not proof of OOM. If memory is the cause, inspect measured model loading, concurrency/batch size and duplicate processes before proposing more resources.

Persistent files and models

Verify needed model/config/cache paths, permissions and mounts. Do not delete a working volume or force a large download because the local path changed.

Queue semantics

Preserve pending/in-flight work, leases, acknowledgment and retry behavior. Determine whether partial processing occurred before replaying a failed job.

Railway can select a Dockerfile from the service's configured source root or a custom path, and its start-command override affects image startup. Inspect the deployed settings and actual build log together; do not infer the Python configuration from the main backend. Dockerfile selection, start-command behavior

Fix the smallest demonstrated cause, then restart/redeploy the corrected authorized runtime. Verify:

Successful startup with the expected interpreter, entrypoint and configuration.

One small designated job through the worker's real permitted input → processing → output path, with an expected stored result or acknowledgment.

No lost or duplicate effect on a controlled retry/restart test where applicable.

A bounded observation through the startup/warm-up and at least one normal work/poll cycle, with actual duration recorded and no recurring crash or growing failure backlog.

Use test fixtures or existing permitted work; do not start a full re-embedding, scraper ingestion, historical backfill or expensive model-processing run merely to prove the service works. Keep legitimate current worker functionality operational. Preserve the existing restrictions on optional/unreviewed workloads; “Python” or “AI” alone does not classify the worker as optional, and repairing it does not authorize new processing purposes.

5. Align the other deployed services

Inspect Railway patch fb3a0cbe-bb6b-48e6-900f-507b5d4527fa and the effective main-service settings. If the patch is still unapplied and its configuration matches the actual published commit, apply the necessary settings and verify the result. Do not replay a patch already applied or point a service to files absent from its image.

Preserve the main Node backend's repository-root Docker context, root shared/ dependencies, intended working directory/start command, media cleanup scheduler and established purge/alert configuration. Preserve working secrets and signing keys. Check actual enabled values rather than dumping .env.

The three known Node jobs need compatible root/shared packaging, with their own commands retained:

verse rec worker: npm run compute:verseStats.

scrapper: npm run fetch:licensedAssets.

audience daily: npm run compute:audienceDaily, but its schedule was deliberately suspended and its purpose remains disabled.

Do not restore a suspended schedule or grant credentials to paused audience processing just to make a dashboard green. Check the actual intended enablement of every job. Test supported startup/no-op behavior for paused jobs and actual bounded execution for enabled jobs, without enabling unreviewed source ingestion. Align the Python service independently according to its discovered requirements.

Verify Vercel, backend and admin are serving the intended source. Correct demonstrated route, environment, CORS/session, build-root or asset-version mismatches. Preserve the existing design and all consolidated work; this is a deployment repair pass.

6. Verify the private data plane and media behavior with evidence

Keep two questions separate:

Does any enabled production caller actually use the retired Supabase endpoint?

Does the retired service independently expose old files through public URLs?

The prior reports did not demonstrate an active production connection merely by naming an old S3 environment value. Trace the retired project identifier/hostname to real configuration consumers and enabled code paths, using focused runtime evidence where available. Distinguish compatibility parsing of historical URLs from an outgoing fetch to the retired host. A short period without log entries is not proof that a callable fallback never runs.

Report each conclusion as evidenced: active dependency, unused configuration, historical-reference handling, or unresolved. Do not describe the current private data plane as broken without an actual failing path. If a production caller incorrectly uses the retired host, repair it to the approved current private connection. Remove obsolete configuration only after identifying its consumers.

Separately verify current and known retired public-delivery routes using authorized metadata and small designated/suitable test objects. Close the self-managed raw-public bypass at the supported gateway cutover point and prove legitimate public delivery still works through Rora. For the retired project tsghhaohnxlbdsrawsbc, use its own available authorized admin access if actual closure is needed. Never send the self-managed service-role key to that different project. If access is missing, state the precise proven exposure and required action; do not block unrelated migration or Python repair work on that credential.

Run the existing live media acceptance with small fixtures:

Public user-upload and genuinely public Resource delivery produces a real warm CDN HIT and reduces origin requests/bytes, with actual evidence rather than response-size assumptions.

Restricted/DM/member-only media denies outsiders and is not shared-cacheable.

Actual removal, replacement or audience change revokes the relevant original and known transformed/query/alias variants, including warmed GET/HEAD/Range/conditional behavior.

Shared files survive only through legitimate remaining references, with the right audience. Last-reference cleanup completes through the durable worker.

Purge failure/retry, the real refill-drain interval, second purge, generation/lease handling and deployed attention behavior work without losing queued tasks.

Do not disable useful public caching, require per-upload manual approval for ordinary uploads or bypass authorization to make tests pass. The 307 unsupported historical independent assets remain contained under the existing rules; this is not an instruction for a new source-rights audit or automatic license approval.

7. Test user flows, policy state and the authorized notice

Use designated test accounts/media and do not impersonate or alter the roughly 40 dormant real account holders. Test the deployed integration:

Signup and actual persisted birthday; rejection of invalid/under-minimum dates; existing-account review/correction behavior.

Login, session, password reset and logout; the legal overlay's exit path; protected admin/role separation.

Exact displayed Terms agreement and Privacy acknowledgment, with correct stored version provenance.

Main/Verse navigation, representative recipe views, feed links and the landing/admin integration most exposed to this release's changes.

Public legal/history/contact/rights routes; current and upcoming policies correctly distinguished.

A bounded test of voluntary deletion/recovery and Verse continuity, plus the existing urgent-removal paths where safely testable without affecting real users.

Preserve approved Terms r5/T19 and Privacy r6. The approved upcoming IDs are terms:2026-09-08.r5:d8976c930f732319 and privacy:2026-09-09.r6:6c07fc4c65bec7d8. Preserve the supported transitional current pair and self-declared minimum 16. Do not invent user agreement, operational staffing, a publication date or an already elapsed notice interval.

The original harmless mailbox test is owner-accepted as closed; do not ask him to redo it. His contact remains rora-contact@rorasocial.com, checked regularly. An actual newly observed delivery failure still needs repair. Do not infer a fixed human response guarantee.

Keep the approved service-change email held until the intended application release is working, the relevant live checks pass and its notice links are verified. Then use the already authorized body in changes-notice.json, the existing sender and affected-recipient rules. Refresh/deduplicate the recipient list privately and use existing duplicate-send protection. Do not send marketing or new messages to other recipients.

Record real public availability, then actual sending/delivery evidence in chronological order under the supported event definitions. Derive the 30-day effective date from the required actual events with the existing UTC rounding. Do not pre-record delivery or claim provider acceptance proves universal receipt. Keep the linked notice's timing truthful as events become known.

The current check:legalActivation command is read-only. Do not call it automatic activation or say it is scheduled unless a real schedule exists. Establish the supported durable due-date checking/attention mechanism where authorized, and accurately document any later catalog-generation/publication step still required. Do not bypass activateLegalCatalog.mjs prerequisites or activate upcoming terms early. Future applicability and completed engineering work are different statuses.

8. Repair, verify and report without reopening the project

Prioritize actual outages, schema incompatibility, lost writes, privacy/access failures and broken required jobs. Fix the demonstrated causes and repeat only the checks affected by those repairs. Do not start broad refactors, new legal research, another archive cycle or optional feature development.

Work in serial chunks. One substantial build/test/backup at a time; no subagents or parallel repository sweeps. Use bounded logs, targeted searches and the established nice/I/O/container limits. Do not trigger large model downloads or full data scans on the development host without a demonstrated necessity. Report progress at least every 60 seconds and release task-owned resources when finished.

Update the existing current report/runbook and progress checkpoint. Keep private logs, inventories, recipients, backups and credentials outside Git. Regenerate only affected source bindings through their real generator; do not disable integrity checks to accommodate a changed report.

Reconcile the existing readiness requirements against the evidence from this pass and the settled owner answers. Verify available provider/configuration facts yourself. Close each requirement only to the extent its own evidence supports it; a successful cache test does not establish unrelated mailbox, regional or retained-copy facts. Identify a genuinely remaining external fact specifically instead of copying the old questionnaire into the new report.

Complete every independent authorized task before returning. If a genuine missing access grant, reserved source push or external action blocks one step, provide the exact reviewed change or operation needed and its consequence. Do not return a fresh list of hypothetical owner decisions.

The final report must plainly state:

The Python worker's exact identity, root cause with evidence, repair, deployed build/configuration, successful job result and observation duration. Separate an observed repair from a still-unverified hypothesis.

Production migrations applied in this pass, verified ledger/hash status and any actual remaining pending identities.

Effective service settings, enabled/paused jobs and successful runtime behavior.

Deployed app/account/media tests, failures corrected and the actual remaining limitations.

Evidence for current private-data-plane routing and the separate retired-storage findings.

Policy current/upcoming IDs, real notice outcomes and any correctly labelled future activation work.

Actual local and serving commit/deployment identities; any source repair still awaiting Joshua's reserved push, without claiming it is already live.

Do not finish at “the fix is prepared” when the authorized database/configuration/runtime action can be executed. Do not claim “everything complete” while the Python worker still fails, registered required migrations remain unapplied, or a local patch has not reached the service being tested.