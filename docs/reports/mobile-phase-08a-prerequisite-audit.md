# Phase 8A prerequisite audit — continuation result

September 27, 2026, America/Chicago; final local receipts September 28 UTC.
**Prerequisite verdict: INCOMPLETE. Phase 8B has not started.**

The requested continuation was executed. The media pipeline, automatic-writer races, missing retention registration, and safety-case handoff have a committed local repair with a passing disposable PostgreSQL/PostgREST proof. Production rollout, native CORS, provider/account setup, association hosting and authenticated operational journeys remain open. These are not being recategorized as device tests.

## Source, authority and provenance

- Repository: /Users/josh/Projects/rora
- Branch: `audit/phase-08a-prerequisite-20260927`
- Base: `3bec2537f79d8394c0e7aad7b07ae91e24b272b0`
- **Source candidate: `e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe`**
- Authority: [continuation brief](/Users/josh/Downloads/roraDev/Rora-Astra-8A-Receipts-and-Closure-Continuation.md), 38,212 bytes, SHA-256 `71f6157b3acd321e0e53e434a166af74fec3e52315fdcbc5ce28a52c2cf73dc6`; also [original 8B brief](/Users/josh/Downloads/roraDev/Rora-Phase-8B-Astra-Brief.md) and [AGENTS.md](/Users/josh/Projects/rora/AGENTS.md).
- The starting dirty tree was the previous prerequisite audit's work. Its status and diff are retained in [starting-state.json](mobile-phase-08a-continuation-evidence/starting-state.json) and [inherited-repairs.patch.gz](mobile-phase-08a-continuation-evidence/inherited-repairs.patch.gz). No unrelated owner changes were discarded.
- The continuation supplies a **synthesis of operator observations collected 2026-09-28 00:39–00:56 UTC**. Those are supplied receipts, not raw Linux logs independently collected on this Mac. IDs below refer to that synthesis.
- The old audit, operator packet, status and register were preserved under `mobile-phase-08a-continuation-evidence/before-continuation-*` before their current replacements. Earlier integration/authority evidence remains in [the original evidence directory](mobile-phase-08a-prerequisite-audit-evidence/).
- Owner clarification: **official website `rorasocial.com`; official app host `app.rorasocial.com`**. The implementation also associates the website's existing app/share paths. No emitted URL or `/p/:token` read-only behavior was changed.
- No production environment change, deployment, migration, member-data write, push send or external referral was performed. No new production SQL migration was written. Existing migration/function files were exercised only on disposable fixtures.

The candidate was committed before the final pipeline proof and connected web build. [candidate-verification.json](mobile-phase-08a-continuation-evidence/candidate-verification.json) records no uncommitted source changes in backend, worker, frontend or shared directories at verification. Documentation was still being finalized; this is not a claim that the entire checkout was clean. SSH fetch previously failed with public-key authorization; source transfer is supplied as a Git bundle rather than pushing an auto-deploy branch.

## Current requirement ledger

| Item | Status | Evidence / remaining action |
| --- | --- | --- |
| Track A/mobile merge, manifest union, audience/preview integration | **Closed with source evidence** | Earlier ancestry/manifest comparison retained. No repeat merge or unrelated backend change. |
| Applied mobile schema and backend runtime reads | **Closed for the supplied observation window** | DB-01–04/06–09: 240 tables, catalog-only preflight passes through admin/runtime, six new tables readable through runtime service_role, manifest 6/6 with 104 entries/110 columns, safety functions/grants and deletion protections checked. No reapplication requested. Runtime limit-0 SELECT success is not population or DELETE proof. |
| Backend/worker deployment mapping | **Supplied linkage established; candidate not deployed** | DEP-01–03: backend `ce3e4347e3c078fe606cf875b488d72b0bda4699`; worker deployment record `6ac4d5ce848222f841667220d3448a3f33f3d8be`. Worker health has DB but exposes no runtime SHA. |
| Frontend/portal revision | **Unverified source linkage** | DEP-04/05: served responses/assets and portal location are known; authenticated Vercel revision and portal artifact linkage still needed. |
| Policy/enforcement/provider configuration | **Supplied configuration established** | MOD-01–05: active 1.1.0/15 terms, no auto-remove patterns, default enforce, Vision configured, video provider absent/audio unsupported, STANDARD only. This is not a successful provider scan. |
| Write-time hold, Main enqueue, unanswered checks | **Locally repaired and verified; awaiting deployment** | Inherited repairs retained and expanded; real Main handler/trigger/enqueue proof plus 10 automated-writer tests and provider contracts. |
| Held-media consumer, aggregate release, private bytes, stale results | **Locally repaired and verified; awaiting deployment/live journey** | Same committed candidate passes actual PostgreSQL/PostgREST + Python worker proof. Detailed scope below. |
| Native CORS | **Awaiting operator action** | Earlier bounded live GET/OPTIONS control shows web allowed, both native origins denied. Exact existing variable and acceptance check in consolidated packet. |
| Action-receipt and push retention | **Locally repaired and verified; awaiting deployed invocation** | JOB-05 had unscheduled scripts. Existing essential scheduler now registers bounded leased cleanup; disposable runtime DELETE, boundaries and exclusion pass. |
| Main media queue wake-up | **Locally repaired and verified; awaiting deployed invocation** | Independent essential scheduler request wakes the existing authenticated worker endpoint; Main does not need an embedding job. Real worker queue proof plus controlled HTTP-request contract, not a deployed scheduler-to-worker request. |
| Existing essential/media/account workers | **Supplied invocation evidence; effect limits remain** | JOB-01–03/07: nine essential successes with zero processed, partial daily maintenance, media-cleanup heartbeats/retries, worker runs. These do not prove every cleanup completed or a not-yet-due account purge. |
| Push dispatcher/DM recovery/providers | **Awaiting operator/account action** | JOB-04/SAFE-06: no dispatcher or provider credentials; delivery off. Source and 92 local checks pass; exact service/configuration/rollout packet prepared. |
| App links | **Locally prepared; awaiting DNS, identities and hosting** | DEP-06/SAFE-07: app host NXDOMAIN and apex association responses HTML. Dual-host resources/native filters and SPA exclusions prepared; no fake Team ID/fingerprint documents published. |
| Automated case delivery | **Locally repaired and verified; awaiting account/config/deploy** | Missing actor preserves removal and retries case creation; dedicated configured actor cannot log in, reuse an old session or step up. Disposable cases reach existing case service; human workflow still needs live proof. |
| Authenticated moderation/safety panel | **Unverified live journey** | MOD-07/08 and local authority checks do not establish login, actual UI decisions, protected byte access or human response coverage. |
| Apple sign-in | **Awaiting separate shared/sensitive-change approval and enrollment** | DB-05: token column absent, Apple off. Refusal guard works; missing feature remains. Existing migration untouched. |
| Legal source integrity | **Closed locally; activation still blocked** | All 306 existing bindings verify after final source edits. Only hashes changed. Activation false; readiness issues retained. Historical policy-activation bypass remains visible. |
| Named safety contact, coverage, reporting process and release declarations | **Awaiting owner/account action** | SAFE-04/05 and prior register. No contact appointed, compliance attested or referral fabricated. |
| iOS/Android physical behavior, signing and submission | **Genuine 8B proof, not started** | No current native compile/sign/install or physical-device journey in this pass. |

## Implemented repair and actual proof

### Media and moderation

`publicationGate.js` binds the initial text/policy checks to the normalized text and complete ordered media URL list. Main retains its request/response and `visualMedia` representation; upload metadata now retains MIME type so opaque storage aliases enqueue correctly. Missing policy and unanswered/unknown provider results remain held.

The embedding worker now reads held content through a separate authorized moderation snapshot before invoking its unchanged public embedding reader. Both queues share `screen_post_for_publication`. Every attachment is assessed; more than 16 attachments, unsupported formats and unresolved references require manual review. A pass cannot clear text/manual/error holds, legacy holds lacking the revision binding, changed source or incomplete checks. The apply transaction locks and compares the post revision and moderation state, and checks the queue claim where applicable.

Automatic backend baseline writes, media callbacks, report-threshold escalation and the shared Python upsert preserve human decisions and attribution. Stale callbacks are discarded. A lost report-threshold race retains the report and accurately returns `autoActioned=false`. Write-time callers receive the persisted decision if a race prevents their attempted update. Human actor-aware restore behavior remains unchanged.

Private media resolution uses the existing strict database reference matcher, current ownership, published upload stage and live storage fence. Opaque API aliases resolve to owned objects; the worker sends its existing service-role credential only to the configured Storage origin and uses authenticated object GET with redirect refusal, timeout and byte cap. No public bucket or permissive proxy was introduced. Unmapped/external/legacy media without a qualifying stage requires human review. The proof verifies authenticated transport to a local synthetic Storage responder, not the real Supabase service. Stage identity/digest is compared before applying results; this is not a cryptographic read-back attestation of arbitrary mutable remote content.

Missing system-actor configuration or a failed case RPC does not roll back removal. Queue retries can complete the internal handoff; duplicate automatic assessments reuse an existing automated case, including a case already resolved by a human. Retry exhaustion remains visible as a failed job and requires operator recovery after configuration is corrected; there is no claim of infinite eventual delivery. Generic message/profile consumers share format-aware screening and protected writes. The real message queue receives additional race/handoff coverage; every profile/Verse-chat shape was not separately replayed.

The backend's existing essential scheduler now wakes the existing `/moderation/scan-media` endpoint when pending or stale claimed work exists. It requests one job per tick with a 30-second request timeout. A timeout does not cancel a worker's scan; database claim fencing and the ten-minute reaper prevent a timed-out callback from approving another claim's work. Long-provider latency and production queue throughput remain operational observations.

### Retention and safety identity

`mobileRetentionService.js` reuses the existing essential-worker lease and logging. Action receipts retain the existing 30-day window; push terminal rows retain at least 30 days and retired installations at least 90 days, preserving longer configured periods. Each sweep is bounded, and deletion repeats eligibility predicates. Manual cleanup entrypoints use the same lease as the scheduler. Receipt cleanup does not depend on push delivery being enabled; encryption/verifier-key policy was not changed.

The noninteractive safety identity uses the existing `RORA_SAFETY_SYSTEM_ACTOR_ID`, configured on the backend before the worker uses it. A dedicated active admin attribution account is proposed through the supported owner account process; the owner's root identity is not reused. Existing SQL still requires active admin/root; the HTTP layer separately reserves referral-record/acknowledgment actions for root. No privilege was widened, and no auth/RLS migration was required. This auth change is a candidate for operator security review before deployment.

### Links and artifact

The owner-confirmed app/website split is carried by iOS associated-domain generation and Android intent filters. Only existing app/share paths are associated on the website; marketing paths remain ordinary website pages. Association requests bypass the frontend SPA fallback, with JSON/nosniff headers. Missing files must remain missing until real enrollment/certificate inputs exist. The source uses the documented capture-group rewrite form; hosted behavior still needs an operator receipt. [Vercel configuration documentation](https://vercel.com/docs/project-configuration/vercel-json).

A fresh connected **web-only** bundle uses `com.rorasocial.app`, `Rora`, `1.0.0`/build `1`, API `https://api.rorasocial.com`, site `https://rorasocial.com` and app link host `app.rorasocial.com`. It contains 157 files; the private-data-plane scan passes with zero forbidden findings across 67 text assets. Existing large-chunk warnings remain. It is not a signed app, native compilation, installed artifact or performance acceptance.

## Verification receipt

All final checks below ran against source commit `e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe`.

| Check | Result | Evidence |
| --- | --- | --- |
| Real Main handler → trigger → PostgREST enqueue → worker → persisted transitions | PASS | [pipeline-committed.log](mobile-phase-08a-continuation-evidence/pipeline-committed.log) |
| Same disposable run: backend CAS writers, runtime retention deletes, two scheduler instances, case-service/SQL authority | PASS | Same log and executable `backend-logic/tests/phase8aPipeline.proof.mjs` |
| Write-time, enqueue, report-race regressions | 10/10 | [automation-committed.log](mobile-phase-08a-continuation-evidence/automation-committed.log) |
| Provider module / unanswered verdict / worker shape contracts | 29/29, 4/4, 3/3 | `providers-committed.log`, `unanswered-committed.log`, `worker-contract-committed.log` |
| System-actor auth plus existing failed-login audit regressions | 9/9 | [safety-actor-committed.log](mobile-phase-08a-continuation-evidence/safety-actor-committed.log) |
| Publication gate contract | PASS | [publication-gate-committed.log](mobile-phase-08a-continuation-evidence/publication-gate-committed.log) |
| Push contracts, registration, provider doubles, recovery and current eligibility | 92/92 | [push-committed.log](mobile-phase-08a-continuation-evidence/push-committed.log) |
| Mobile profile, dual-host and SPA exclusion contracts | 13/13 | [mobile-config-committed.log](mobile-phase-08a-continuation-evidence/mobile-config-committed.log) |
| Legal artifact integrity | PASS; activation false | [legal-integrity-committed.json](mobile-phase-08a-continuation-evidence/legal-integrity-committed.json) |
| Connected mobile web build | PASS | [mobile-build-committed.log](mobile-phase-08a-continuation-evidence/mobile-build-committed.log), [file hashes](mobile-phase-08a-continuation-evidence/candidate-verification.json) |

The database proof uses a new embedded PostgreSQL **18.4** cluster and actual PostgREST **16.4** with separate administrator, authenticator, anon and runtime service_role identities. The official PostgREST download digest is recorded in `postgrest-toolchain.json`. It applies actual publication/media-job/case migrations, existing media reference functions and essential lease SQL to a deliberately minimal schema. The Main handler's storage preparation/fanout and provider responses are controlled; actual database transport, trigger, normalizer, queue, worker, private-byte fetch and state writes execute. Verse gate/insert/normalizer is covered, not its full HTTP handler. Human races use real concurrent database writes, not logged-in UI sessions.

The earlier missing-Docker failure was a local tool limitation, resolved using the already-installed embedded Postgres package. No Docker Desktop or full production clone was required. The harness also supports `--postgres17` with the original machine's disposable Docker helper for production-major parity. This optional parity rerun is not a reason to deny the completed equivalent local proof.

Harness failures are retained honestly: missing dynamic libpq on the first PostgREST launch was fixed with a command-local library path; a contract command initially lacked its synthetic DB URL; an initial Vitest invocation also discovered historical evidence copies and was narrowed to the intended files; expanding message fixtures created a second legitimate safety case and required updating the one-case test assumption. Final committed receipts supersede those attempts. macOS Python reports LibreSSL incompatibility with urllib3's supported TLS builds; local HTTP fixtures pass, but real provider TLS was not exercised. No provider credential moved to this machine. Saved text logs have terminal color escapes and trailing whitespace normalized for portability; outcomes are unchanged. The initial raw source diff is preserved losslessly as gzip.

## Explicit corrections to earlier claims

1. **“Can pass” is withdrawn.** 8A remains incomplete while required configuration, schedules/connections and operational proof are missing.
2. A current 7,201-clean/115-pending/2-actioned snapshot does not show that content was never held. The supplied collection did not establish a recent complete hold/release journey.
3. “Any push redeploys everything” is incorrect. DEP-02 records backend watch paths `/backend-logic/**`, `/shared/**`, `/infra/legal-release/**`. Revalidate affected services/configuration and schema contracts rather than discarding unrelated evidence.
4. Worker deployment-record linkage plus healthy service is not a runtime SHA attestation.
5. Equal role credentials do not uniquely establish database identity. No credential hashes are used in this report.
6. Provider configuration, anonymous authorization refusal, system audit, case creation and actual human review are separate evidence categories.
7. Historical unsigned Android artifacts from `2cc5ada731207d77a520255ca1916856a5bd9c53` are not current installable candidates. No unsigned AAB should be directly installed.
8. The 12-testers/14-continuous-days rule applies to personal developer accounts created after November 13, 2023. Production-access review is usually seven days or less and can take longer. Confirm the actual account; no guaranteed approval date is derived here. [Google's official guidance](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en).
9. HTTP action-tier checks and the SQL active-admin/root floor are distinct. Local tests prove the specific denied exposures, not a blanket duplicate root check.
10. Earlier provider-only tests and narrow release SQL rehearsal did not prove routing of held content, aggregate checks or all relevant writers. The committed integration proof now supports those specific local behaviors; it does not retroactively validate earlier deployed closure claims.

The historical policy activation with `step_up_verified=false` remains in the record. Future changes must use the supported root workflow; no bypass was repeated. Legal activation prerequisites remain unchanged. Missing video/audio automation can be satisfied by a functional staffed manual path if accepted by the owner; no optional provider purchase is presumed.

## Closure and continuation

Genuinely closed now: local source integration/hold and provider regressions, actual disposable media/retention/case proof, source-bound connected web artifact, explicit host choice, and the supplied-window schema/preflight/runtime-read/deployment/configuration evidence described above.

Awaiting production closure: operator review/deployment of this exact source, fresh native CORS controls, successful new schedule invocations, dispatcher/DM recovery and provider setup, actual DNS/association responses, dedicated case actor plus human coverage, frontend source linkage and authenticated controlled moderation/safety journeys. Apple auth and store/account/legal/process decisions remain separately assigned.

The **one consolidated [operator packet](../mobile/phase8a-operator-actions.md)** names the receipt IDs, exact configuration, ordered actions, rollback considerations and sanitized return evidence. There is no new general access request. The owner's host clarification is the only new product choice; earlier temporary degradation has not been converted into feature completion.

After those required closures, continue automatically into the original 8B brief: first signed iPhone build and real journeys, repair/retest, Android parity and release-quality validation. Current verdict: **INCOMPLETE**.

/Users/josh/Downloads/roraDev/2026-09-27-phase8a-prerequisite-audit/mobile-phase-08a-prerequisite-audit.md
/Users/josh/Downloads/roraDev/2026-09-27-phase8a-operator-actions/phase8a-operator-actions.md
/Users/josh/Projects/rora/docs/reports/mobile-phase-08a-prerequisite-audit.md
/Users/josh/Projects/rora/docs/reports/mobile-phase-08a-continuation-evidence
