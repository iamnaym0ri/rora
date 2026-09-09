# Pre-cutover production verification

**Verification window:** 2026-09-01 20:45–21:15 UTC

**Production authority:** managed Supabase remains primary; Railway production remains the active application plane

**Production application revision:** `c8a8a396a87d2ae5bb9659c9c16b91697eebc3b5`

**Local remediation revision at the start of this report:** `1993f276`
**Scope:** final verification of the evolved architecture before any OVH cutover work

## Executive verdict

**CUTOVER HOLD — production is broadly healthy, but the verification is not green.**

Profiles, settings, sessions, the scraper-to-embedding path, queue claiming, durable worker heartbeat, realtime delivery, Redis distribution, Media Gateway byte serving, Cloudflare caching, builder database access, and both recommendation contracts passed realistic production checks.

One required gate remains red in the live release. The authenticated Channel Hub response still exposes 20 raw managed-Supabase Storage URLs in repeated profile projections. The defect is fixed and tested locally in `1993f276`, but that commit could not be pushed from this host because GitHub SSH authentication is unavailable. Production therefore still runs `c8a8a396` and still fails the zero-direct-managed-Storage response-containment requirement.

During verification, three easy production issues were corrected before this report was written:

1. Five empty telemetry tables had UUID `user_id`/`post_id` columns even though the platform identities are bigint. The applicable columns were repaired directly in production and natural writes now succeed.
2. The database emergency-state lookup timeout was raised from 1.5 seconds to 3 seconds after a real managed-Supabase latency episode caused false circuit openings. The post-change sample was 20/20 successful requests and the subsequent log window had no 5xx or circuit anomalies.
3. The embedding worker retained a stale Railway override of `AESTHETIC_MATCH_THRESH=0.24` despite the checked-in corpus tuning requiring `0.20`. The override is now `0.20`; deployment `1286a32e-9a87-4377-add0-182ad0927479` succeeded and `/health` reports `aesthetic_match_thresh: 0.2`.

No OVH cutover, bridge retarget, replication, DNS migration, or Cloudflare architecture change was performed.

## Gate summary

| Gate | Status | Production evidence |
|---|---|---|
| Own profile, desktop | **GREEN** | Authenticated `/profile/iamnaym0ri`; resolver 200, canonical `/profile/28` 200, no page error or initialization error, media requests through gateway |
| Own profile, mobile | **GREEN** | iPhone 13 viewport; resolver and canonical profile 200, no page error, gateway media 200 |
| Other profile, desktop/mobile | **GREEN** | `/profile/rora`; resolver 200, canonical `/profile/54` 200, no page error or initialization failure |
| Channel Hub settings | **GREEN** | Canonical verse id 234 returned 200 with settings payload |
| Reader settings | **GREEN** | Canonical verse id 219 returned 200 with settings payload |
| Showcase settings | **GREEN** | Canonical verse id 231 returned 200 with settings payload |
| Worker health and DB access | **GREEN** | `/health` is 200 with `has_db: true`; post-config deployment reports threshold 0.2 |
| Worker claim/write/complete/heartbeat | **GREEN** | Authenticated three-job batch: claimed 3, done 3, errors 0; durable `worker.embed` run recorded |
| Worker backlog direction | **GREEN** | Seed pending 150 → 147; seed done 3030 → 3033; processing returned to zero |
| Scraper → worker handoff | **GREEN** | Natural scraper pass enqueued Pexels seed work; those source jobs were claimed and completed by the worker |
| Runtime media response containment | **RED — fixed locally, not deployed** | Representative endpoints were clean except Channel Hub, which still contains 20 raw managed Storage URLs |
| Media Gateway bytes | **GREEN** | GET 200, Range 206, conditional 304, cache headers and validators present |
| Cloudflare media CDN | **GREEN** | Served by Cloudflare with cache HIT; strict TLS path retained; no 525/526 in checks |
| Realtime enablement | **GREEN** | Runtime reports enabled; SSE subscription established; one safe presence heartbeat produced exactly one event |
| Redis multi-instance bus | **GREEN** | Configured, ready, multi-instance true, zero publish failures and no last error |
| Explicit public media origin | **GREEN** | `RORA_PUBLIC_MEDIA_ORIGIN=https://api.rorasocial.com` |
| Session lifecycle | **GREEN** | Login → authenticated `/me` → logout → 401 → new login → authenticated `/me` |
| Core backend current health | **GREEN, incident noted** | Current `/health` dependencies healthy; post-timeout-tuning request and log samples clean |
| Builder | **GREEN** | Managed pooler query succeeded; 124/124 active canonical rows have 512-dimensional vectors; self-distance zero |
| Recommendation V1 | **GREEN contract** | Current aggregate tables populated; hub returned the V1 model without service failure |
| Recommendation V2 | **GREEN contract / AMBER supply** | Engine available and instance-aware; request returned a named candidate shortage rather than a service error |
| Unexplained production reds | **GREEN for current window** | Every observed non-2xx/error signal was classified below; the live media-containment red remains explicit |

The overall verdict remains **HOLD** because every required gate must pass in the deployed revision, not merely in the local worktree.

## Release and environment authority

The active repository-backed Railway services were inspected against the deployed source revision:

| Service | Observed production state | Source revision / note |
|---|---|---|
| `rora` | Successful config redeploy `b533…`; healthy | `c8a8a396`; source unchanged by the config redeploy |
| `adorable-analysis` | Successful deployment `1286a32e…`; scale-to-zero capable | `c8a8a396`; threshold override repaired to 0.20 |
| `builder` | Last effective build successful; safe query passed | Current commit was skipped because the intervening source change did not affect its root |
| `scrapper` | Latest deployment successful; cron | `c8a8a396` |
| `verse rec worker` | Latest deployment successful; cron | `c8a8a396` |

The local branch contains application fixes beyond production:

```text
1993f276 fix: close production projection and outage edge cases
c8a8a396 infra(cloudflare): certify public-media CDN and its invalidation primitive
```

Pushing `1993f276` failed with `Permission denied (publickey)`. No GitHub CLI login, token, or usable SSH agent is available on this host. A local-source Railway upload was deliberately not used: it would detach production provenance from the repository revision and make this final gate harder to audit.

## Profile and settings verification

### Profiles

Authenticated browser verification covered own and other-user profiles at desktop and iPhone 13 dimensions.

- Own mobile: slug resolver 200, `/profile/28` 200, rendered body present, no browser page error, no initialization-error text, all observed media gateway requests 200.
- Other mobile: slug resolver 200, `/profile/54` 200, no browser page error.
- Own desktop: dedicated clean run returned resolver 200 and `/profile/28` 200 with no page error, no initialization text, and no 5xx.
- Other desktop: resolver and profile request 200 with no initialization error.

Earlier shared browser contexts briefly encountered 503s during the managed-Supabase circuit episode described below. Clean dedicated runs after recovery establish the current profile result. Initial unauthenticated 401/403 bootstrap calls were expected authentication/CSRF behavior, not profile failures.

### Settings

Canonical authenticated settings requests passed for all three recipe families:

| Recipe | Slug | Canonical id | Result |
|---|---|---:|---|
| Channel Hub | `paper-two-g6tmc` | 234 | 200; settings present |
| Reader | `quiet-machines-6n89b` | 219 | 200; settings present |
| Showcase | `cast-and-weld-g6tmc` | 231 | 200; settings present |

The slug-valued fallback probes returned 404 before the UI resolved the canonical numeric id. The subsequent canonical calls were 200 and contained none of the former helper/declaration `ReferenceError` signatures. The 404s are therefore classified as audit-generated route probing, not a settings failure.

## Worker, queue, scraper, and builder

### End-to-end worker proof

Queue state immediately before the authenticated batch:

| Queue/data set | Pending | Processing | Done | Error | Total |
|---|---:|---:|---:|---:|---:|
| Seed embedding jobs | 150 | 0 | 3030 | 0 | 3180 |
| Seed assets | 150 queued | — | 3028 processed | 2 historical asset states | 3180 |
| Post embedding jobs | 0 | 0 | 35 | 31 historical | 66 |

`POST /process?max_jobs=3&max_seconds=120` completed in about 16 seconds:

```json
{"claimed":3,"done":3,"errors":0}
```

Afterward:

- seed jobs: pending 147, processing 0, done 3033, error 0;
- seed assets: queued 147, processed 3031;
- seed feature rows: 3059 → 3062;
- `platform_process_runs` contains a `worker.embed` success with `rows_affected=3`, the same worker id, and a duration of 14,977 ms;
- the three claimed rows have `attempt_count=1`, successful completion state, and scraper-origin payloads.

This proves claim, model execution, vector/feature write, job completion, and durable heartbeat. It also proves the queue is draining rather than merely reachable.

### Scraper handoff

The latest natural scraper run completed all six Pexels branches and wrote queue work. Its historical immediate wake had failed before the credential repair, but the exact resulting queue class was subsequently claimed and completed by the corrected worker. The scraper and worker now share the managed production authority and the handoff is operational.

### Existing error reconciliation

The two `verse_seed_assets.status='error'` rows are from 2026-03-28. Their jobs are `done`, each records a prior `adult_policy_violation`, and neither belongs to the current failed-job count. They are retained as historical moderation outcomes. Their stale `moderation_status='approved'` value is an audit mismatch, but the asset `error` state keeps them out of the feed; changing moderation truth without a functioning scanner or human review would be unsafe.

All 31 post-job errors are historical `NotNullViolation` failures dated no later than 2026-08-19. Six now have feature rows; 25 existing posts do not. The worker's zero-canonical path was previously corrected, but the no-embedding initialization still used `top_aesthetics=None`. This was changed locally to `[]` in both code paths and the return annotation was corrected. The 25 rows were **not** requeued against the still-unpatched production worker.

### Worker configuration mismatch repaired

Checked-in comments and measured corpus tuning set the classification knee at 0.20, but Railway still supplied 0.24. The production variable was updated to 0.20, Railway deployed successfully, and a fresh public health response returned:

```json
{
  "ok": true,
  "has_db": true,
  "aesthetic_match_thresh": 0.2,
  "aesthetic_topk": 3,
  "emb_version": 1,
  "label_version": 1
}
```

### Builder

The builder's managed transaction-pool connection completed a safe query in 928 ms. Production contains 124 `verse_aesthetics_seed` rows, all 124 with vectors; minimum and maximum dimensions are both 512 and a self-distance query returned zero. The sampled recent builder logs contained no crash or error signature.

## Media architecture

### Runtime containment census

Authenticated JSON response scans found zero raw managed-Supabase Storage URLs in these representative families:

- `/rora/main/me`;
- Friends Corner;
- joined-verses feed;
- overview/poll;
- cockpit;
- overview subaccount profile;
- overview subaccount content;
- Verse connections.

The Channel Hub response is the exception. It returned 200 but contained 20 raw managed Storage URLs at repeated profile fields under both `joined[*].subaccountProfile.pfp` and `subaccounts[*].profile.pfp`. The browser route sampled during verification happened not to issue direct Storage byte requests, but wire-payload exposure itself violates the containment contract and could become a direct request on another render path.

The root cause is repeated object identity. `projectMediaDeep` used a `WeakSet`; when a profile object appeared in a second shelf, the traversal treated it as already visited and returned the original raw object rather than the projected result. The local fix replaces the set with a `WeakMap` from input object to projected output in both projection and canonicalization. A focused contract reuses one profile object across joined and subaccount shelves and proves both paths are gateway/canonical projections with preserved shared identity.

This remains **RED live / FIXED LOCALLY / PENDING DEPLOYMENT**.

### Gateway and CDN byte path

A known live gateway object passed all byte-level checks:

| Request | Result |
|---|---|
| Ordinary GET | 200 `image/png`, 7,837 bytes |
| Range request | 206, 32 bytes, valid `Content-Range` |
| Conditional request | 304 |
| Cache behavior | `CF-Cache-Status: HIT`, nonzero `Age`, public stale-capable cache control |
| Validators | ETag and Last-Modified present |
| Privacy | no provider credential/header leakage and no `Set-Cookie` |
| TLS | certificate verification result 0; no 525/526 |

Cloudflare remains a certified cache layer in front of the backend-owned Media Gateway. The verification did not modify its routing, certificate, or purge design.

## Realtime and Redis

Production reports realtime protocol version 1 with realtime enabled. Redis reports configured, ready, multi-instance true, zero publish failures, and no last error.

An authenticated browser established one `EventSource` subscription for the Channel Hub presence topic. A safe presence heartbeat was posted for verse 234, general room 97, channel 136. The client received exactly one `verse.presence.changed` event. No duplicate, reconnect, refusal, slow-client, drop, or publish error was observed.

This proves the complete safe roundtrip: authenticated mutation → backend event → Redis-capable distribution path → SSE subscription.

## Database repair and core resilience

### Bigint telemetry schema repair — fixed live

Production logs exposed invalid-UUID errors when numeric platform user/post ids were written to:

- `verse_feed_impressions`;
- `verse_feed_score_tripwire`;
- `verse_tracker_tripwire`;
- `verse_taste_update_tripwire`;
- `verse_explore_engagement_tripwire`.

The five tables were empty, had no foreign keys on the affected columns, and used only compatible primary/index structures. The platform source tables use bigint ids. Following the repository rule for a small production Supabase correction, one live transaction altered the applicable `user_id` and `post_id` columns to bigint; no migration file was created.

After the repair, natural authenticated tracker/feed activity succeeded. `verse_feed_impressions` reached 192 rows and `verse_tracker_tripwire` reached 3 rows. The earlier UUID error signatures did not recur.

### Managed-Supabase latency incident — mitigated, external dependency remains

The verification observed a real managed-Supabase latency episode. A 1.5-second emergency-state lookup timed out, opened the circuit, and temporarily produced 503s on Main/Verse paths. Separate feature queries reached their 10-second request timeout. This was not an audit-only artifact: the same signature existed in the pre-audit production window.

The emergency-state lookup is a control-plane read, and 1.5 seconds was too aggressive for the observed provider tail. `EMERGENCY_STATE_LOOKUP_TIMEOUT_MS` was raised to 3000 while preserving the five-second circuit backoff and the hard upper bound already enforced by source.

Post-change proof:

- 20 authenticated `/rora/main/me` requests, spaced by about 1.1 seconds: 20/20 returned 200;
- latency: minimum 235 ms, p50 292 ms, p95 1001 ms, maximum 1001 ms;
- source: 16 database responses and 4 memory-cache responses;
- subsequent sampled application window: zero HTTP 5xx;
- 196 sampled log lines: no UUID, tripwire, impression, header-sent, timeout, circuit, session, or Redis error signature.

This removes the demonstrated false sensitivity. It cannot eliminate a real upstream managed-Supabase outage; doing that would require the separately governed cutover/authority work and is outside this verification.

One secondary outage-path defect was fixed locally in `1993f276`: if a session callback reports an infrastructure failure after headers were already sent, the server now logs through the existing logger and delegates the error instead of attempting a second structured 503 response and producing `ERR_HTTP_HEADERS_SENT`. A focused outage contract covers the guard. It is not yet deployed.

### Session lifecycle

The full production session lifecycle passed:

1. authenticated login;
2. `/rora/main/me` returned 200 with the expected user;
3. CSRF bootstrap returned 200;
4. logout returned 200;
5. `/rora/main/me` returned 401;
6. a fresh login restored a 200 authenticated `/me` response.

## Recommendation systems

The production database contains current recommendation material:

- `verse_hub_events`: 604 rows;
- V1 global stats: 161 rows;
- V1 pair stats: 16 rows;
- V2 profiles/checkpoints: 2/2 rows.

The authenticated recommendation endpoint returned 200 with the V2 engine available and instance-aware. It reported one candidate, zero eligible, and zero returned with an explicit supply-shortage reason. That is a correct sparse-supply contract response, not a processing failure.

The Hub endpoint returned both V1 and V2 shapes. V1 reported a four-candidate beta pool. The latest global aggregate day is 2026-09-01; the latest pair day is 2026-08-27. The scheduled recommendation worker is deployed at the active production revision and awaits its next natural cron window.

Recommendation status is therefore **GREEN for execution/contracts, AMBER for current candidate supply**.

## Google Vision safety enrichment

The worker has a `GOOGLE_VISION_API_KEY`, but all three successful embedding jobs logged a Vision-call failure. A bounded diagnostic called `images:annotate` with the same credential and a public Pexels image. Google returned HTTP 403 `PERMISSION_DENIED`: billing is not enabled on the credential's Google project.

This did not fail embedding, classification, feature writes, or job completion because Vision is optional enrichment in this worker path. It does mean automated SafeSearch is currently unavailable. Enabling paid billing is an operator/account action and was not performed implicitly.

Status: **DEFERRED EXTERNAL ACTION; moderation enrichment unavailable, core worker green.**

## Anomaly classification

| Observation | Origin | Classification / disposition |
|---|---|---|
| Settings slug-id 404 probes | Audit-generated | Expected fallback probe; canonical requests passed |
| Initial profile 401/403 calls | Audit-generated | Expected pre-login/CSRF bootstrap behavior |
| Worker `/process` three-job batch | Audit-generated safe mutation | Successful, bounded, durable proof |
| Presence heartbeat | Audit-generated safe mutation | Exactly one corresponding event; no residue issue |
| Managed-Supabase timeouts and circuit 503s | Organic | Explained provider latency; timeout sensitivity tuned; post-change window clean |
| UUID tripwire/impression errors | Organic | Fixed live through verified bigint schema repair |
| Channel Hub raw Storage URLs | Organic | Root-caused and fixed locally; still red in deployed release |
| `ERR_HTTP_HEADERS_SENT` after session error | Organic secondary failure | Fixed locally; not deployed |
| Two seed asset `error` states | Historical | Completed jobs with old safety-block notes; not current worker failures |
| 31 post embedding errors | Historical | Old NOT NULL defect; 25 need safe requeue after local no-embedding patch deploys |
| Vision failures | Organic configuration | Google billing disabled; deferred operator action |
| Railway `error` severity on Uvicorn informational output | Observability mismatch | Railway stream classification, not application failure |

## Implementation status

### Fixed live

- Bigint identity columns on the five empty telemetry/tripwire tables.
- `EMERGENCY_STATE_LOOKUP_TIMEOUT_MS=3000` on the backend service.
- `AESTHETIC_MATCH_THRESH=0.20` on the embedding worker.
- Worker threshold redeploy succeeded and health reflects the corrected value.

### Fixed locally, tested, not deployed

- Shared-object media projection/canonicalization through `WeakMap` memoization.
- Guard against writing outage responses after headers were sent.
- Empty-list `top_aesthetics` initialization for no-embedding worker paths.

### Partially fixed / pending proof

- Managed-Supabase latency sensitivity is mitigated and the sampled window is clean; only a longer observation window can characterize provider recurrence.
- The 25 recoverable historical post jobs should be requeued only after the no-embedding worker fix is deployed.

### Deferred external action

- Enable billing for the Google Cloud project if production SafeSearch is required, then rerun a worker safety probe.
- Restore GitHub push authority on this host or push the local commits from an authorized workstation.

### Audit mismatches retained safely

- Two historical safety-blocked seed assets retain `moderation_status='approved'` while their asset status is `error`; they remain excluded. Do not rewrite moderation truth without a working scanner or human review.
- Railway labels some stdout/Uvicorn informational lines as severity `error`; application JSON/result state is the authority used here.

## Verification commands and results

Local remediation verification:

| Check | Result |
|---|---|
| `node tests/mediaMechanicalMigration.contract.mjs` | 14 passed |
| `node tests/databaseOutageResilience.contract.mjs` | passed |
| `python3 -m py_compile rora_embed_worker.py` | passed |
| `node tests/confidence.mjs` focused worker assertion | worker assertion passed; suite overall 7/9 |
| `git diff --check` | passed |

The two unrelated `confidence.mjs` failures are pre-existing repository-layout failures: the suite expects `backend-logic/migrations` and files `016_rora_rls.sql` onward, but that directory is absent in this checkout. They do not exercise the worker change and are not represented as a passing full suite.

## Required closure sequence

1. Push the local application changes, including `1993f276` and the no-embedding worker correction, through an authorized GitHub identity.
2. Wait for Railway to deploy that exact repository SHA; confirm the SHA through service metadata.
3. Rerun the authenticated Channel Hub payload census. It must contain zero raw managed-Supabase Storage URLs in every repeated profile field.
4. Confirm the headers-sent signature remains absent during normal traffic.
5. Run a bounded post-worker batch, then requeue the 25 recoverable historical post jobs and verify they complete without `top_aesthetics` violations.
6. Observe current backend 5xx/circuit behavior for at least 15–30 minutes after the timeout tuning.
7. Decide separately whether to enable Google billing for SafeSearch; this is not an OVH/cutover prerequisite unless moderation policy makes it one.

Until steps 1–3 pass against the deployed SHA, the pre-cutover verification remains **HOLD**.
