# Release checks — September 12 repairs

Canonical checkout: `/home/iamnaym0ri/projects/rora`, branch `main`. Runtime source commit: **e5e33529bbd889dcf124828f86ea2a511e23b2ee**. The following report commit contains reports and a fingerprint-scoped test-fixture allowance, with no runtime change. Use the actual final HEAD as the expected deployed SHA. No application deployment has been performed.

## 1. Already applied; do not replay older migrations

The original `2026-09-12:hub-and-discord-contracts-v1` hash is unchanged: `0fda9c206a75b22ca074b8247bed56cb0f6d4e7dfd559d49ba8208d1a12da660`.

All nine compatible repair entries are already committed to production: `risk-a02-v1`, `risk-a03-v1`, `risk-a03_calls-v1`, `risk-a04-v1`, `risk-a05-v1`, `risk-a06-v1`, `risk-a09-v1`, `risk-a05_policy-v1`, `risk-a09_fence-v1`, each prefixed `2026-09-12:`. Exact hashes/timestamps are in [pre-deployment verification](evidence/pre-deploy.json). The runner checks the original Hub receipt, target, SQL hash, advisory lock and bounded lock/statement timeouts. There is no pending compatible migration or application-dependent destructive transition.

The new Privacy record is registered but unselected. Keep `activationAllowed:false` and the current selections for the technical rollout. Optional audience collection remains paused.

## 2. Owner-controlled rolling deployment

The current [Railway layout](evidence/railway-layout.json) was read through the authenticated CLI. The main backend, recommendation worker and licensed-asset importer already use root `/`, `infra/legal-release/backend.Dockerfile` and the correct backend/shared watch paths. No packaging change is pending. `audience daily` has no cron schedule; leave it paused.

The repository's established production flow is a push to `main`: Railway and Vercel consume that branch. Changes are compatible with a rolling window; accept the backend first, then dependent workers, then the frontend. Do not declare the window complete merely because one deployment succeeds.

```bash
cd /home/iamnaym0ri/projects/rora
git fetch origin main
git merge-base --is-ancestor origin/main HEAD
git log --oneline origin/main..HEAD
REVIEWED_SHA=$(git rev-parse HEAD)
git push origin main
```

If ancestry fails or HEAD contains additional unreviewed runtime changes, stop for review; do not force-push. The three pre-existing owner-edited `docs/parking*` files are outside these commits.

Railway project **reasonable-integrity**, `694d97d3-76cc-4fac-a1e0-1c376221b722`, production environment `85b92c97-449a-42ec-9919-0be2d81e43b8`:

| Acceptance order | Service | Required result |
|---|---|---|
| 1 | `rora`, `6c69ae7e-7a42-40a1-9cf7-45936d7e298c` | Healthy deployment of REVIEWED_SHA; media cleanup enabled; essential lifecycle flag absent/default-enabled or true; no false override |
| 2 | verse rec worker, `26a2ef99-1d85-41e3-abd9-410055bc19cc` | Same commit/build; retain `npm run compute:verseStats`, existing midnight cron; stale jobs cannot rebuild withdrawn learning |
| 2 | scrapper, `20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38` | Same commit/build; retain `npm run fetch:licensedAssets`; external downloads use the new URL boundary |
| Remain paused | audience daily, `d781f166-00c8-4316-aa08-3db476e1557d` | No cron resumption or new credentials just to pass a check |
| 3 | Vercel project `rora`, `prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0` | Production deployment at REVIEWED_SHA, root `rora-frontend`, outside-root source access retained; domain `rorasocial.com` |

Read status without relying on the checkout's stale Railway project link:

```bash
railway service status --project 694d97d3-76cc-4fac-a1e0-1c376221b722 --environment production --service rora --json
railway service status --project 694d97d3-76cc-4fac-a1e0-1c376221b722 --environment production --service 26a2ef99-1d85-41e3-abd9-410055bc19cc --json
railway service status --project 694d97d3-76cc-4fac-a1e0-1c376221b722 --environment production --service 20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38 --json
```

These commands establish service status; `/health` and provider deployment metadata establish the commit. Vercel Git commit identity is checked in that project's production deployment details. Do not substitute a local SHA for an observed provider SHA.

## 3. One verification entry point

[verifyRiskRollout.mjs](../../../backend-logic/scripts/verifyRiskRollout.mjs) is read-only by default. It checks every repair hash, the original Hub receipt, private grants/RLS, selected document agreement, actual notice dates, deployed backend SHA, anonymous no-store preview/resolve responses, the effective API/media cache split, each essential worker's freshness/failure state and the learning cleanup queue. A failed check produces a nonzero exit code.

```bash
node backend-logic/scripts/verifyRiskRollout.mjs \
  --expected-commit="$REVIEWED_SHA" --observe-seconds=130 \
  --output=/home/iamnaym0ri/projects/rora/docs/reports/risk-remediation-2026-09-12/evidence/post-deploy.json
```

The timed mode observes at least two additional durable runs per essential job; it does not invoke deletion directly or manufacture due requests. Wait for startup's first successes before starting the timed check. Missing/failed workers remain failures. Inspect only technical rows in `essential_worker_state` for `first_failed_at`, `error_code`, `next_due_at` and `last_succeeded_at`; repair the named dependency before retrying. Media cleanup must retain failed storage/purge steps and exact references.

Cloudflare's current rules already bypass API previews and preserve `/media/v1/o/` public caching. Both preview/resolve prefixes were purged, including query variants; [receipt](evidence/preview-cache-purge.json). No additional cache-rule approval is outstanding. A changed rule or HIT/STALE after deployment is a failed check, not permission to disable all public-media caching.

## 4. Short live browser/provider exercise

Use two benign Rora test accounts, A (16–17) and B (adult), plus a third test participant for shared rooms. Use a separate Discord test identity; do not unlink Joshua's real identity. Keep screenshots/receipts containing account information outside the repository. There is no automated real-user mutation mode.

1. In the Hub, create a private synthetic Verse. Confirm cached My Verses refreshes, ownership-only favourite persists after reload, joined chronology remains correct, and pins/defaults precede private favourites/recency. Switch A→B while a request is delayed; A's data must never replace B's list.
2. Test that Verse's preview as anonymous, B, owner A and a current/removed member. Restricted outsiders get the same 404 as the nonexistent slug, including resolver/discovery. A valid scoped invitation reveals only the documented title/card fields; expired/revoked/wrong-Verse invitations reveal none. Archive and change visibility, then repeat. Check `Cache-Control: private, no-store`, CDN no-store and no shared-cache HIT. A public Verse must still preview/discover correctly. Invitation URLs/tokens must not appear in logs.
3. In Settings → Connections, link Discord normally. The consent request should use identity/email, and reload should agree with durable status. Choose **Import profile** separately; verify connections permission and the prior explanation. Decline the extra permission or use a test identity with no available connections: linking still succeeds, with truthful incomplete-import feedback. Imported fields start private; B sees no raw ID/email/token. Make an explicit sharing choice, then try a stale tab save; it must conflict rather than silently widen. Disconnect/reload/reconnect the test identity. Rora unlink is separate from Discord → User Settings → Authorized Apps deauthorization.
4. With A/B personas in Main and representative Verse chat/DM recipes, block in each direction. Attempt DM, reply, mention notification, invitation, forward and call; reconnect a stale client. Prohibited contact/read projections must remain suppressed. In a three-person room, the third participant retains the conversation. During a live call, verify LiveKit actually removes the blocking participant and an old client cannot rejoin through Rora; wait for `essential.blocked_calls` success. Unblock and verify ordinary authorized contact resumes. Separately authorized moderator evidence remains available without an ordinary contact bypass.
5. Confirm teen private/friends defaults and learning off, adult defaults unchanged, explicit supported widening works, and a stale tab fails. Do not correct a real person's birthday merely to test it. Confirm Assemble explains OpenAI; no extra consent banner or layout change appears. Turning learning off reports background cleanup truthfully.
6. Upload a benign GPS-tagged test image, transparent PNG and small animation through ordinary profile/Verse attachment paths. Download actual served bytes and inspect stripped EXIF, correct orientation/alpha/frames. Try a MIME-spoof file: no published broken image. Remove/replace only the test uploads; verify origin and warmed GET/HEAD/Range/conditional aliases deny removed bytes after purge, while an unrelated public image still caches. Keep legitimate shared references. Clear only these test fixtures through ordinary UI cleanup; do not bypass the 720-hour account recovery policy.

Copy [browser-receipt.example.json](browser-receipt.example.json) outside the repo, mode 0600. Insert the observed production SHA and mark only completed checks true. Include the actual upload/removal and frontend/worker commit observations in their named checks. Every named check must pass:

```bash
node backend-logic/scripts/verifyRiskRollout.mjs \
  --expected-commit="$REVIEWED_SHA" --observe-seconds=130 \
  --browser-receipt=/absolute/private/rora-browser-receipt.json \
  --output=/home/iamnaym0ri/projects/rora/docs/reports/risk-remediation-2026-09-12/evidence/post-deploy.json
```

The six local Playwright tests are mocked browser regression evidence, not a real OAuth receipt. If any provider interaction cannot be completed, its receipt stays false.

## 5. Existing operational timers and independent recovery

The operator's already enabled `rora-legal-case-watch.timer` and `rora-privacy-delivery-expiry.timer` now point at this checkout and have successful runs. Inspect status without reading private case content:

```bash
systemctl --user status rora-legal-case-watch.timer rora-privacy-delivery-expiry.timer --no-pager
systemctl --user show rora-legal-case-watch.service -p Result -p ExecMainExitTimestamp
```

`~/.config/rora/legal-case-watch.env` already has the canonical checkout, Node binary, private case directory, confirmed contact destination and `RORA_LEGAL_ALERT_SEND=false`. Once specific minimal deadline alerts are authorized, change only that flag to `true`, then start the existing service. It uses the existing configured sender, sends only opaque case reference/status/deadline, and records failed delivery for retry. A no-case run sends nothing. Workstation uptime and real human coverage are still required; scheduled execution alone does not establish them.

One recovery job is staged on `rora-data-vps`: `/opt/rora-recovery/recovery-backup.py`, `/etc/rora-recovery/config.json`, `rora-recovery.service/.timer`. The private storage origin is filled; no copy has been sent to a new destination. Proposed retention: **seven daily points**, one daily job around 04:15 UTC. This is a recovery-window proposal, not a statutory limit.

After the owner supplies an independently hosted filesystem mounted at **`/mnt/rora-approved-recovery`**, approves retention, and establishes separately recoverable encrypted private-key custody:

1. Generate the recipient key/certificate on the custodian's machine, keeping the private key encrypted (`openssl req -x509 -newkey rsa:3072 -keyout recipient.key -out recipient.crt -days 3650 -subj /CN=Rora-Recovery`; do not use `-nodes`). Prove custody by encrypting/decrypting a harmless fixture with CMS `-aes-256-gcm -stream`, comparing its bytes and recording the custodian's receipt. The production host needs only `recipient.crt` at `/etc/rora-recovery/recipient.crt`.
2. In `/etc/rora-recovery/config.json`, set `approved:true` and `keyRecoveryTested:true` only after those actual events. Keep destination, seven-point retention and resource bounds. Verify `mountpoint /mnt/rora-approved-recovery` and that it survives loss of this VPS; a same-host mount is insufficient.
3. On the VPS run `sudo systemctl start rora-recovery.service`, inspect restricted `/var/lib/rora-recovery/status.json`, then `sudo systemctl enable --now rora-recovery.timer`. A successful point records time, duration, encrypted bytes and object count. A failure keeps actionable status; review the timer/status daily alongside the case checks. Only successful new points cause configured expiry. *(Superseded 14 Sept 2026: retention now runs on every run and always keeps the most recent successful point, with a review in the status; see `docs/reports/protected-data-2026-09-13/CLOSURE.md`.)*
4. Fetch the resulting encrypted point to an isolated recovery machine; decrypt with the separately held key using `python3 infra/vps/recovery-backup.py --decrypt=/absolute/point.cms --directory=/absolute/new-private-recovery --certificate=/absolute/recipient.crt --key=/absolute/recipient.key`. It authenticates the envelope and checks every manifest hash before reporting success. Keep the recovered directory outside the checkout, mode 0700.

For restoration, use the existing [restoreQuarantine.mjs](../../../backend-logic/scripts/restoreQuarantine.mjs) and [import-storage.mjs](../../../infra/vps/import-storage.mjs), not a normal application startup. Their exact required flags are below. Create an **unpublished PostgreSQL 17.6 container labelled `rora.restore=quarantine` on an internal Docker network**, plus the isolated Supabase storage API using the recovered matching configuration and replacement quarantine credentials. No public ports, notification worker, optional processing or app server may run. Container checks reject external networks/published ports. The database name must start `rora_restore_`; it must not already exist.

```bash
node backend-logic/scripts/exportRestorePrivacy.mjs \
  --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env \
  --directory=/absolute/new-private-authority
# Capture its printed SHA as AUTHORITY_SHA. Authority must be less than one hour old.
node backend-logic/scripts/restoreQuarantine.mjs \
  --container=QUARANTINE_DATABASE_CONTAINER --database=rora_restore_review \
  --dump=/absolute/new-private-recovery/database.dump \
  --roles=/absolute/new-private-recovery/roles.sql \
  --authority=/absolute/new-private-authority/restore-authority.json \
  --authority-sha="$AUTHORITY_SHA" --receipt=/absolute/private/database-receipt.json
node infra/vps/import-storage.mjs \
  --container=QUARANTINE_STORAGE_CONTAINER --origin=http://QUARANTINE_CONTAINER_IP:8000 \
  --env-file=/absolute/private/quarantine.env \
  --directory=/absolute/new-private-recovery/storage \
  --authority=/absolute/new-private-authority/restore-authority.json \
  --authority-sha="$AUTHORITY_SHA" --database-receipt=/absolute/private/database-receipt.json
```

Set `RORA_RESTORE_PASSWORD` to the quarantine database credential privately. Never reuse production storage/API credentials for the quarantine. The exporter is a restricted recovery operation and was not run against real user data in this task. An old backup cannot provide its own restoration authority. Missing current schema receipts, stale authority or an expired/removed object stops or excludes restoration; it never enables public serving. The manual September 3 dumps need a separate isolated schema-upgrade rehearsal before this importer will accept them. No old migration is a rollback procedure. Do not retire those old points until a new independent restore is actually verified.

### Restricted case command reference

Create a mode-0600 JSON input outside the checkout. Every operation needs `actorId` (your active root/admin privilege UUID), `directory` (`/home/iamnaym0ri/.local/share/rora/legal-cases`), and `operation`. After intake, include the returned `caseReference`. The database checks the actor's privilege; a public user ID is not a substitute. Keep message/contact/evidence fields as short restricted-store references, never message bodies or imagery.

```bash
node backend-logic/scripts/legalCase.mjs --input=/absolute/private/case-operation.json
```

| Operation | Additional input / result |
|---|---|
| `receive` | `category` (`privacy`, `intimate_image`, `underage`, `safety` or `birthday`), actual original `receivedAt`, `messageRef`, `contactRef`; returns case reference |
| `draft` | `kind`: `receipt`, `missing` or `outcome`; writes a private draft, sends nothing |
| `qualify` | For intimate-image requests, actual `validReceivedAt` and reviewed `decisionRef`; establishes the 48-hour deadline, cannot extend an existing clock |
| `deadline` | For privacy rights, applicable `deadline` and `basisRef`; ordinary account deletion retains its separate 720-hour recovery process |
| `remove-known-copies` | Reviewed `assessmentRef`, exact owned-media `objectIds` (at most 100); resolves registered equal hashes and current uses, hides content and queues purge |
| `removal-progress` | `copiesRef` for the actual known-copy review and `absenceRef` for actual origin/edge denial; cannot report completion before the purge generation completes |
| `correct-removal` | Reviewed appeal/correction `assessmentRef`; restores only the exact prior state recorded by this case and refuses an intervening independent decision |
| `age-finding` | Reviewed `finding`, affected `userId`, `evidenceRef`, `assessmentRef`, `nextReviewAt`; uses existing eligibility restrictions |
| `age-closure` / `age-correction` | Existing reviewed finding and closure/correction evidence; a correction supplies reviewed `birthDate`, `evidenceRef`, `assessmentRef`; never infer age from appearance |
| `safety-review` | Human-reviewed `actualKnowledge`, `providerCovered`, `assessmentRef`, `nextReviewAt` within 24 hours; a covered knowledge finding requires reporting as soon as reasonably possible, not waiting for that review date |
| `record-safety-report` | Actual `reportReference`, `assessmentRef`, `reportedAt`, `reviewAt` within 30 days and exact `objectIds`; records a human submission receipt and scoped one-year preservation; sends no report |
| `close` | Actual `outcomeRef`, `responseRef`, `minimizationRef`, `preservationRef`, review within 30 days; valid removal cases also require `removalRef`/`copiesRef`; incomplete purges cannot close |

Copyright stays on the existing dedicated procedure:

```bash
node backend-logic/scripts/copyrightCase.mjs --target=production \
  --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env \
  --input=/absolute/private/copyright-operation.json
```

Use its existing `receive`/review/restrict/counter-notice/progress/draft operations. A counter-notice is conditional, including the applicable 10–14 business-day interval and lawsuit notice; it never clears a separate safety restriction. The public Contact route remains available to nonusers. The closed-case writer minimizes old correspondence pointers and schedules bounded expiry/review; keep only scoped evidence required by an actual hold. Existing encrypted privacy delivery/export procedures remain the path for an authorized response, not the report folder.

## 6. Exact policy operation, after separate owner approval

Approve only [the four R7 additions](policy-redline.md). Copy [owner-input.example.json](owner-input.example.json) outside the repo, mode 0600. The settled operator/contact/mailbox facts are already supplied. Set `approved:true` and a real approval reference; keep every unestablished event/evidence field empty.

The same release entry point accepts explicit `--policy-input=/absolute/private/owner-input.json`. It never selects/publishes policies by default. Use these operations in order:

1. `prepare-notice`: changes the upcoming candidate to the exact R7 identity in SQL and local release manifest, preserving false activation/readiness flags. Review/commit/deploy that prepared notice. If an earlier clock already exists for different text, the operation refuses to replace it silently.
2. Publish the prepared notice and deliver the actual required notification through the existing owner-controlled notice workflow. Prepared announcement: “Rora has posted proposed Privacy updates explaining optional Discord profile import, learning-history cleanup, OpenAI-assisted Verse setup and protective defaults for younger accounts. Read the exact changes at https://rorasocial.com/legal/upcoming. These changes will take effect no earlier than 30 days after publication and notification. The displayed effective date will reflect the recorded notice events. Your current Terms and Privacy remain available in legal history.” Preserve the unchanged approved Terms/operator/liability/720-hour recovery clauses. Reading a notice is not assent.
3. `record-notice`: provide actual `publishedAt`, `notifiedAt`, `publicationEvidence` and `notificationEvidence`. SQL derives the 30-day effective date from the later real event, rounded to UTC midnight. Repeated matching receipts are idempotent; invented, future or restarted events are refused. Retain the original private notification receipt. This tool sends nothing.
4. When that date has arrived and every remaining prerequisite has an actual reference, `prepare-selection` prepares the local catalog/manifest. Review and commit the changes. In a controlled legal-selection window deploy the matching frontend/backend, then run `activate-selection` against the same files to set the DB selector. Keep ordinary optional processing paused unless its own purpose gate is separately approved. This operation verifies source integrity and matching due notice; it does not invent assent or auto-approve evidence.
5. Run the ordinary verifier again and compare the served `/privacy`, `/terms`, upcoming/history IDs and recorded consent contracts. A failed preparation/selection never authorizes manually flipping false booleans merely to pass a build.

There is no legal-selection transition required for the technical A01–A10 deployment.

## 7. Rollback and containment

Keep all applied restriction, choice, learning-cleanup, hold and migration-ledger state. Never run the older migration bundle to roll back new authority. Prefer a targeted forward fix. If application rollback is unavoidable, the SQL restrictions remain protective, but older reads can reintroduce A01/A03 leakage; temporarily deny affected preview/contact endpoints until repaired source serves again. Leave unrelated public-media caching in place. Do not disable essential cleanup broadly or clear failed purge pointers.

Do not re-enable optional AI/audience processing, widen protected settings, purge preserved evidence, or announce deletion complete to make a rollback look successful. Case correction uses the exact recorded moderation revision; an independent later restriction requires human review. Restore targets remain quarantined after every error.
