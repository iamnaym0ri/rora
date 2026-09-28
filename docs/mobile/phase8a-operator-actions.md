# Phase 8A — consolidated operator action packet

Prepared September 27, 2026, America/Chicago. **8A incomplete; 8B not started.**
This is the single current packet for the owner to relay to the original-machine operator. It replaces the earlier general evidence/access request.

**Candidate source:** `e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe`
**Base:** `3bec2537f79d8394c0e7aad7b07ae91e24b272b0`
**Branch:** `audit/phase-08a-prerequisite-20260927`
Review [the audit](/Users/josh/Projects/rora/docs/reports/mobile-phase-08a-prerequisite-audit.md) and [candidate receipt](/Users/josh/Projects/rora/docs/reports/mobile-phase-08a-continuation-evidence/candidate-verification.json).

The supplied DEP/DB/JOB/MOD/SAFE observations cover 2026-09-28 00:39–00:56 UTC and are accepted with their stated bounds. Do not repeat the entire audit, move secrets to the Mac, reapply the seven mobile migrations, purge real data to manufacture proof, or infer that this candidate is already deployed.

## 1. Transfer and review the actual source

The previous Mac SSH fetch lacked public-key authorization. A Git bundle containing source, reports and evidence is prepared at:
`/Users/josh/Downloads/roraDev/2026-09-27-phase8a-prerequisite-audit/rora-phase8a-continuation.bundle`.
The adjacent `phase8a-source-handoff.json` records its SHA-256, source commit, documentation commit and base prerequisite. It contains only this audit branch's commits after the base, not a production dump or environment file.

On the original machine, preserve all current work and open worktrees. Verify the bundle, fetch its branch into an unused local ref, then review in an isolated worktree:

```sh
git bundle verify /absolute/path/rora-phase8a-continuation.bundle
git fetch /absolute/path/rora-phase8a-continuation.bundle refs/heads/audit/phase-08a-prerequisite-20260927:refs/heads/review/phase8a-continuation-20260927
git worktree add /absolute/path/rora-phase8a-review review/phase8a-continuation-20260927
git -C /absolute/path/rora-phase8a-review show --stat e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe
```

Choose unused destination paths/ref names if these already exist; never reset an operator checkout. No auto-deploy branch push is authorized by these commands.

The same committed source has already passed an equivalent local isolated PostgreSQL 18.4/PostgREST 16.4 proof. For PostgreSQL 17 parity on the original disposable builder, provide a local PostgREST binary and Python with FastAPI/Pydantic/psycopg/requests, use Node 22 and the committed backend dependencies:

```sh
POSTGREST_BIN=/absolute/path/postgrest PROOF_PYTHON=/absolute/path/python \
  npm --prefix backend-logic run test:phase8a-pipeline -- --postgres17
```

This creates its own cluster and only passes explicit synthetic configuration to its children. Do not substitute a production DATABASE_URL or source a production env file for this proof. Return commit, tool versions, command, exit code and concise test outcomes. Do not send tokens, connection strings or database contents.

**Review scope:** automatic moderation races, private Storage credential scoping, release/source predicates, bounded retention/leases, noninteractive safety identity, native host/SPA handling. No new production migration is required. The fixture SQL is not a migration and must never be applied to production.

## 2. Operator authorization and deployment order

[AGENTS.md](/Users/josh/Projects/rora/AGENTS.md) states: **“Environment variables and deploys belong to the operator.”** It also requires stopping for sensitive auth/RLS/shared-table migrations. The executor has completed local preparation; the actions below require the owner's operator authorization. This packet is not blanket permission to deploy or change production.

After review/any desired parity proof, authorize and deploy the reviewed backend and worker candidate together through the normal service process. Partial deployment does not close 8A. Record actual deployment IDs, source revisions and timestamps; use service watch paths when explaining skips. DEP-02's backend paths are `/backend-logic/**`, `/shared/**`, `/infra/legal-release/**`. The worker has no runtime SHA field, so preserve deployment-record linkage separately from health.

Verify the worker's existing `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` configuration and privileges privately. Return presence/endpoint-consistency booleans only. The private object reader now requires authenticated Storage access; the supplied Vision-key receipt alone does not establish that configuration. Preserve current storage fences/ownership and private buckets.

The backend wake path uses `EMBED_WORKER_URL` (fallback `RORA_EMBED_WORKER_URL`) and token `EMBED_WORKER_TOKEN` (fallback `EMBED_TOKEN`, then `AUTH_TOKEN`). Verify the existing backend/worker token agreement without exporting values. It invokes the existing authenticated `POST /moderation/scan-media?max_jobs=1`.

**Rollback:** return affected services to their recorded prior revision through the operator. Retain existing publication/manual holds and do not clear moderation state, cases, queues or preservation holds. Reverting to the old source reintroduces documented defects; do not represent rollback as moderation closure.

## 3. Native CORS — independent configuration step

**Problem:** initial `native-cors-controls.json`: ordinary website allowed, iOS/Android local origins denied. Source already has the release allowlist; no trial flag or code workaround is needed.

Preserve approved existing entries, and configure the backend's exact existing variable:

```text
RORA_NATIVE_APP_ORIGINS=https://localhost,capacitor://localhost
```

The bundled Capacitor configuration uses Android `https://localhost` and iOS `capacitor://localhost`. `server.js` enables credentials. It leaves CORS methods at the middleware defaults and reflects requested preflight headers; verify the real client headers including `content-type` and `x-rora-client` (plus authorization where used). Do not allow wildcard/null origins or loosen cookies.

After the operator's configuration/restart, collect GET and OPTIONS at:
`https://api.rorasocial.com/rora/main/auth/providers`.
Test origins `https://rorasocial.com`, `https://localhost`, `capacitor://localhost` and an unrelated negative control. Allowed origins must return the exact origin and `Access-Control-Allow-Credentials: true`; OPTIONS must permit the requested method/headers. Unrelated origins must receive no permission.

When the app host's web fallback is hosted, also include its approved `https://app.rorasocial.com` web origin using the existing `FRONTEND_ALLOWED_ORIGINS` list, preserving current approved web entries. That is separate from the native-origin list. Return sanitized headers, timestamp and backend deployment SHA. Actual WebView cookies/sessions remain 8B proof.

Rollback restores the recorded allowlist values through the operator; it also restores the native connection block.

## 4. Retention and media scheduling

**Problem:** JOB-05 found two unscheduled cleanup entrypoints; Main media could also remain queued while a sleeping worker had no embedding job.

The candidate registers `essential.action_receipts`, `essential.push_retention` and `essential.moderation_media` in the existing backend scheduler. Default cadence is 60 seconds; `RORA_ACCOUNT_LIFECYCLE_SCHEDULER` must not be `false`. Do not add a duplicate cron. Existing standalone cleanup scripts now use the same durable lease.

Action receipts keep 30 days; push terminal rows keep at least 30 days and retired installations at least 90 days. Larger configured windows remain honored. Never shorten verifier-key retention, receipt/retry windows or tombstone guarantees to obtain a pass.

After deployment, read `essential_worker_state` for those exact names through the intended runtime service and capture last-success, lease cleared, failure status and processed count. Observe a bounded media wake and corresponding job outcome using an authorized harmless fixture; queue depth alone is insufficient. A 30-second backend timeout may precede worker completion; inspect both queue and scheduler results.

The committed disposable proof establishes runtime DELETE behavior, minimum/boundary retention, pending/unexpired survival, empty work and two-scheduler exclusion. A production no-op proves invocation only; do not delete eligible member data solely for evidence. DB-04's SELECT receipt does not substitute for cleanup write authority. Return any concrete grant/RPC failure for narrow review rather than broadening grants.

Rollback of these registrations reopens the scheduling gap. Retention data already deleted by its legitimate policy cannot be reconstructed by reverting code.

## 5. Push service, provider connection and stale-event rollout

**Problem:** JOB-04/SAFE-06: no resident dispatcher/DM recovery service, no APNs/FCM server configuration, delivery effectively off. OFF is an open product connection requirement.

Prepare one resident service from the reviewed backend source:

```text
working directory: backend-logic
start command: node scripts/runPushDispatcher.mjs --watch
replicas: 1 initially
process policy: restart on failure; headless worker (no HTTP health port)
RORA_PUSH_ENABLED=false initially
RORA_PUSH_DISPATCH_INTERVAL_MS=5000
RORA_PUSH_DISPATCH_BATCH=25
```

Use the existing runtime DB configuration and server encryption/verifier keyring via the operator's normal private configuration. The worker needs the same installed-account binding/key compatibility as the API. Preserve rotation/retired-key retention. Do not copy privileged keys to the client.

**Delivery off still runs DM inbox recovery and can write inbox events.** Starting this service therefore needs operator authorization even while provider delivery is off. Record its source/startup enabled/environment/provider-presence summary and successful controlled recovery. Do not treat `--reconcile-only` as read-only.

Required provider inputs, kept outside Git in restricted server files:

| Configuration | Exact expected source contract |
| --- | --- |
| `RORA_PUSH_APNS_CONFIG_FILE` | JSON fields `teamId`, `keyId`, `topic`, `privateKeyFile`; real key/team and topic `com.rorasocial.app` |
| `RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE` | Real Firebase service-account JSON for the enrolled project |
| `RORA_PUSH_ANDROID_PACKAGE` | `com.rorasocial.app` |
| `RORA_PUSH_ENVIRONMENT` | `development` or `production`, matching API/dispatcher installation namespace, signed build entitlement and provider environment |
| Native enrollment | Actual Apple App ID/provisioning Push capability; correct Firebase app/client configuration; never a service-account key in the client |

Verify concrete TLS connectivity from this worker to the configured APNs host (`api.sandbox.push.apple.com` or `api.push.apple.com`), `fcm.googleapis.com` and `oauth2.googleapis.com` as applicable. Do not widen networking based only on an old report's assumption.

Before enabling delivery, inspect queue counts/age/expiry, current attachment/account ownership and event recipients using the established private operator tools. Existing source expires direct-message push after four hours, engagement after twelve hours and other categories after twenty-four hours; dispatch checks current eligibility and recovery requires the installation to have been attached when the event happened. Retries are bounded to six attempts. These source controls and the 92 local tests do not prove the current production queue is safe.

An unexpired historical test event can still be eligible. If any such event targets a real member, keep delivery off and obtain a precise reviewed disposition; do not automatically delete rows or enable globally hoping TTL catches everything. Use only authorized controlled recipients for provider acceptance. Return queue-age/eligibility review and provider acceptance/failure class with no token/payload/private key. Physical permission/display/tap and token lifecycle remain 8B.

Rollback: operator sets delivery off and, if needed, stops the resident worker. Stopping it also stops DM recovery; record that reopened gap. Keep the trial push-proof path off throughout.

## 6. Website/app domains and association hosting

**Problem:** DEP-06/SAFE-07: app host NXDOMAIN; apex association requests return HTML.
**Owner decision:** website `rorasocial.com`; official app `app.rorasocial.com`. Existing apex share links remain valid. Candidate code associates both hosts for app paths and excludes association paths from the SPA fallback.

Owner/domain operator must attach app DNS/TLS to the correct frontend deployment and provide the actual Apple Team ID and Android signing-certificate SHA-256 fingerprints. Distinguish local test-install certificates from Play-distributed app-signing certificates. Read the actual required set; do not assume a fixed number or substitute only the upload key.

After real identities are available, run the existing generator with the approved public build inputs:

```sh
RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app \
RORA_LINK_HOST=app.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com \
RORA_APPLE_TEAM_ID="$APPROVED_APPLE_TEAM_ID" \
RORA_ANDROID_CERT_SHA256="$APPROVED_INSTALL_CERTIFICATES" \
RORA_APS_ENVIRONMENT=production \
node rora-frontend/scripts/mobile/associations.mjs /absolute/private/association-output
```

Use `development` instead of `production` only for an actually development-signed APNs build and coordinate the push environment. The two uppercase shell variables above are owner-supplied real identities, not values to invent.

Place generated `.well-known/apple-app-site-association` and `.well-known/assetlinks.json` in the frontend public static directory before the operator build/deploy, and serve the same approved binding documents on both hosts. Carry the generated `App.entitlements` into the later signed iOS build; generation alone does not activate capabilities.

Verify actual DNS/TLS and JSON bodies on both hosts with no login/HTML/redirect, exact app/team/package/certificates and expected paths. Also inspect the Apple root alias. A missing file must be a missing response, not HTML labeled JSON. Confirm website marketing paths and existing `/s`, `/p`, join and app fallback routes. Return hashes/content-type/status and sanitized identity/path review; status 200 alone is not enough.

Rollback reverts hosting/domain/configuration through the operator while preserving existing apex shares. Device link opening is separate 8B evidence.

## 7. Dedicated automated case identity and real human workflow

**Problem:** SAFE-01/02: removal/audit existed, case/review-queue delivery did not; only the owner's root account existed.

Have the account owner approve/provision a dedicated active **admin** attribution account through the existing supported privileged-account process. It needs no root role. Its credentials must not be issued to automation or used for portal work. Review the candidate auth guard first.

Order matters: deploy the backend guard and configure the chosen UUID as `RORA_SAFETY_SYSTEM_ACTOR_ID` on the backend; verify login, old-session use and step-up are refused for that identity. Then configure the **same UUID** on the worker and deploy/verify its case path. Do not borrow the owner's root UUID or configure only the worker. Keep access narrow; automation uses existing case RPC attribution, not an interactive account session.

Use harmless controlled suspicion to verify restriction remains, one internal case appears in the Safety screen, duplicate/retry does not multiply cases, and `external_report_status` remains `not_reported`. Corrected configuration does not automatically revive jobs that exhausted three attempts; the operator must identify those controlled failures and use the existing reviewed recovery process without backfilling unrelated subjects.

Human permissions: mod can view; admin/root can open, assign, resolve and preserve according to the existing API. Recording/acknowledging an actual external referral is root-only at HTTP. SQL uses the active admin/root floor, not an identical root-only rule. Direct table UPDATE is not the supported path. Preservation requires a recorded actual report under the existing service contract; never fabricate a report to demonstrate preservation.

Owner must name the responsible contact, coverage and operational response/reporting procedure. The case list is the supported delivery surface; no new email/pager notification is claimed. Ordinary moderation and privileged case processing remain distinct.

Rollback: disable worker use first, retain the backend's interactive block while the dedicated account remains active, and disposition/deactivate it through the owner account process. Removing the API guard/config while leaving an active credentialed account can restore unintended interactive authority.

## 8. Targeted remaining receipts and live journeys

- **Frontend revision (DEP-04/05):** use the original authorized Vercel account to return project/deployment ID, production alias, source SHA/build linkage and relevant artifact hashes. Verify the privileged portal bundle served by the backend separately; do not expose its private locator.
- **Moderation (MOD-06–08):** after deploying the candidate, use existing scoped controlled-test authorization. Record an eligible Main and Verse hold, queue visibility/reason, authorized manual release/removal, absent-check fallback, denied ordinary/underage/private byte access and late automated pass/review preserving a human decision. Do not alter unrelated queues. Local tests are not this login/UI journey.
- **Existing cleanup (JOB-01–03):** keep supplied successes; request additional operation-level receipts only for genuinely unresolved tasks. Zero rows processed is not a purge. Existing deletion dates are not accelerated.
- **Apple (DB-05):** the separate token-storage migration changes shared auth semantics and remains unapplied. Obtain its existing shared-owner review and explicit sensitive-migration authorization before any application; then follow the repo's live-catalog/runtime verification requirements. Do not enable Apple early.
- **Policy/legal:** retain the historical `step_up_verified=false` activation entry. Any further activation uses supported root UI/TOTP/reason/intent; no SQL bypass. Legal source integrity passes but activation remains false; no approval fields were changed.
- **Manual media:** absent video/audio automation does not by itself require a new provider purchase. Establish an accepted, functional and staffed manual-review fallback.
- **Store/owner decisions:** account-specific Play testing, enrollment/signing, regions/disclosures/contact/coverage and device availability remain genuine prerequisites. No submission date is promised.

## Return receipt format and closure

For each item, return: item/receipt ID; timestamp; actual source/deployment ID; sanitized configuration-presence/identity result; exact bounded action and observed outcome; remaining limitation; operator authorization reference. Return no secrets, account/member content or raw production dump.

Required to close 8A: reviewed source live, positive native/web plus negative CORS controls, successful new scheduled invocations, working required recovery/provider connections, usable associations, automated-to-human case delivery/coverage and authenticated moderation/source-linkage evidence. Distinguish account-blocked features and accepted manual fallback from completed automation. Do not issue an unconditional “can pass.”

Once the gate is actually complete, the executor should continue directly into signed iPhone/device work and Android parity under the original 8B brief. No further general start permission is required.

/Users/josh/Downloads/roraDev/2026-09-27-phase8a-operator-actions/phase8a-operator-actions.md
/Users/josh/Downloads/roraDev/2026-09-27-phase8a-prerequisite-audit/mobile-phase-08a-prerequisite-audit.md
/Users/josh/Projects/rora/docs/mobile/phase8a-operator-actions.md
/Users/josh/Projects/rora/docs/reports/mobile-phase-08a-continuation-evidence
