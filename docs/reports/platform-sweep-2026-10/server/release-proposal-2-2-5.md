# Release 2.2.5 — combined source and owner grant proposal

PLATFORM-SWEEP r3; server-assemble `server-mw3a2fzk-ycedf`.
Nothing in this turn is deployed, applied to production, activated or installed.
R is the exact release-source SHA in the structured handoff. The product merge is
`654b5b4292d39656ef20be3b10f7527b19e892e9`; only server documentation sits above it.

## Exact assembly and review boundary

| Input | Exact SHA |
| --- | --- |
| Live R2.2.4 / required ancestor | `77f4db665eb4de6f95fadad6780ce5315615ce01` |
| Final server, iMac PASS #2053 | `f780f221500516b4c7db4c17cddd54571fcb6f88` |
| Final Android/shared client, #2054 | `8c98051d0a7a0ff542072ba0e45e53c285f914c7` |
| iOS native | `d2c298e715dafa0a30bcee6260f50e8eefd36601` |

The final Android source already contains the exact server source; it was
fast-forwarded, then the approved iOS source merged without conflict. All four
inputs are ancestors. The product tree is the ordinary Git merge tree, with no
hand-edited product byte. `evidence/release-2-2-5-assembly/assembly-inputs.json`
records component tree IDs, lock hashes and the complete iOS/docs-only delta
against Android. Backend/shared/worker/infra/portal/workflows equal f780f221;
client source/public/Android native equal 8c98051d; iOS equals d2c298e7.

The branch is **server/platform-sweep-22-r**, per this turn's specific approval;
it fast-forwards from live R2.2.4. No main or prod-pin push occurs here. Three
Vercel automatic-deployment guards remain false. All 357 source bindings match;
activationAllowed remains false. No new dependencies or variables are requested.

The server hash pass and carried backend source/fixture/disposable proofs are
accepted evidence. Android's exact-source CI is all-green. iMac #2056 independently
checked that CI and component equality, but **targeted 742/745 physical parity is
blocked by UI Automation before fresh preservation/build/install**. Independent
client fixture/physical verdict is incomplete. This assembly was explicitly
scheduled with that input state; it does not grant or invent a parity pass.
Owner/coordinator must disposition that remaining gate before production grant.
No new combined-release phone observation or owner acceptance is claimed.

## Included behavior, scope and verification

The server package index is `release-2-2-5-server-source.md`; subsequent reports
`release-2-2-5-call-lifecycle.md`, `-call-review.md`, `-text-receipt.md` and the final
binding reports carry the later changes. Implemented source includes W10 provider
GIF handling and honest wording; W15 Overview media; W04 current counts; W05 private
link-card exclusion; W06 associations; W07 cold identity; bounded W09 unread counts;
W22 image-save preference; W24 canShare; W26 room refusal/tracker; portal and
privacy/count/log corrections; call lifecycle/history/webhook recovery; and the
status-only text-create receipt. Author posts render normally while checks remain
invisible. Real calls, recording and media processing are not tested or enabled;
the encryption groundwork remains OFF.

Server register coverage: 061, 067, 069, 071; 073/074, 076–080, 082–109, with the
documented source-only states. Cross-role 722/731/737/734/735/736/740/742–745 and
461/462/467 retain their own installed/live limits. Deferred P3s 075 and 080b/081
remain: mixed Hub GIF plus ordinary attachment keeps ordinary assessment; no
comment GIF route, expanded target discovery or new Reader/Showcase markers.
PS466 development tooling is a separate follow-up; locks are not altered here.

Fresh local checks use Node 22.23.4 and exact-lock npm ci in an isolated export
inside this managed worktree. No backend .env or prohibited parking file is
exported. check_go(client-build-check) allowed the ordinary build. All generated
artifacts stay outside Git and are validation artifacts, never deployment input.
`local-checks.json` records final results and invocation corrections. Hosted CI
must pass every required job **on R itself**, with no server-only exception.
One configured non-required Public Schema Exposure Gate skip is reported as a
skip, never a success. Exact run/job receipts are attached to the handoff.

`checkLegalRelease.mjs` retains exactly four pre-activation issues:
release_prerequisites_unresolved, terms_selection_mismatch,
privacy_selection_mismatch, release_evidence_incomplete. Artifact integrity passes;
readiness is not activation approval. Immutable r9 texts, owner final review and
notice clock carry; provider-GIF notices/summary ship with their reviewed behavior.
No user email, effective-date change or activation is included.

## P0 — direct session, after a one-time owner grant

1. Pin R to the full handoff SHA. Verify every input/tree/lock, all 357 bindings,
   activationAllowed=false and docs-only delta over the product merge. Run
   `node infra/release/rel.mjs ci R`: every required job successful on this exact
   SHA; no override, exception, missing or skipped required check.
2. Read live health, active deployments and source trigger with operator access.
   Expected API prior and rollback are the active R2.2.4 deployment
   **8876b7ef-3b43-4f0b-811d-3d58c1846bdd**, source **77f4db66…**. Require
   canRollback=true and the single guarded prod-pin trigger. Re-read the actual
   active prior; expected IDs here are receipt-bound, not fresh platform reads.
   If live state differs, stop and reconcile before any write. Prod-pin must still
   equal R2.2.4. Never use Railway dashboard Deploy.
3. Record active worker prior (expected
   **8cba9d56-433e-4431-b69b-ceab29cd781c**) and its source/rollback availability.
   Record current Vercel deployment for all app hosts; expected web prior is
   **dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j**. Re-read all rollback targets. Record
   variable names/fingerprint only, including the existing platform alert routes;
   no values and no variable changes. Record the current verified backup and
   restore receipt. No destructive migration or storage restoration is proposed.
4. Refresh prerequisites using rora_audit_ro, BEGIN TRANSACTION READ ONLY, bounded
   timeout, names/counts only. Record every query. Compare functions, owners,
   fixed search paths, ACLs, tables, triggers and migration markers against each
   pinned report/catalog capture and SQL guard. Inspect table sizes and active
   writers before locks. Do not edit SQL or loosen preimage guards on drift.
5. **Account28 historical unknown reconciliation, read-only:** correlate the
   4 November **21:11:14Z** Aesthetic create (account28, Verse1/persona1) with
   route/status/duration logs and authoritative post/admission/stage/held counts,
   using the exact existing incident evidence. No personal rows or text values
   in reports. A time-window count alone does not prove identity or absence.
   If authorized evidence cannot resolve the outcome, keep UNKNOWN and name the
   missing proof. No resend, new operation key, draft removal or cleanup by
   inference; migration40 cannot retroactively attest this old unkeyed operation.
   A proven content ID may be handed to iMac for its own separately authorized
   reversal; no historical delete is bundled into this grant.
6. Resolve the iPhone automation/parity gate without reinstalling old5d or
   touching the unknown draft. Phone installation/gestures remain separate owner
   availability steps. No call, account switch, logout or data clearing.

## Migrations 31–40, before the API

The adjacent `migration-manifest.json` pins forward/rollback files, proof sources
and detailed reports. Full SHA table follows. Every rollback uses the same basename
with `.rollback.sql`. Apply unedited files in numeric order with fail-on-error,
their own transaction and lock timeout; stop before API on any failure. New worker
deploy is after33 (the chosen sequence below places it after all ten migrations).

| Migration file under `backend-logic/scripts/sql/` | Forward SHA-256 | Rollback SHA-256 |
| --- | --- | --- |
| `PLATFORM_SWEEP_2026-11-03_31_provider_gif_clearances.sql` | `31a47a1c6456b7fae561825eeef04036bf0407245a537d63a2d523bdad323d43` | `110d4b8e271ab7d4d2d04a75073fb6bad4b69b90e29b66b30de59be8f6e9be0b` |
| `PLATFORM_SWEEP_2026-11-03_32_provider_gif_dm_delivery.sql` | `77a19af8d68f4eaf6d3a43a60311b8d298dc3e60dcc1947597be94f067466996` | `d8daa7a463ed7d9c03dc02ffb3fd592fb35bce0f9da6d80ba2d2d51ffa11fe07` |
| `PLATFORM_SWEEP_2026-11-04_33_provider_gif_mixed.sql` | `62fb4a8e1cd4981063b2023ba83a922bf76e862c9a8c40621650619fab06f864` | `fa6415372a7f8433823b3f0dc2169b751504ecb9e2cffbced81639cb08fa0c5a` |
| `PLATFORM_SWEEP_2026-11-04_34_hub_provider_gif_stage.sql` | `e0483ef0b42b3fc1a35dba59355b67a0665bd885302fe8602384b3b53625000f` | `8ea6153cc1c6c78ced17bb1ec9d2637a7b1d3eb22f5d5b6aad5a2b1b9ed010a8` |
| `PLATFORM_SWEEP_2026-11-04_35_hub_provider_gif_delivery.sql` | `f35439fccdaa066378354b5adc8ae59b213b46a12336a4d77027468a536caf4b` | `52f8613345d473f3e35adb84e3811156a205fde2b2cccc29f9ad99de40b85724` |
| `PLATFORM_SWEEP_2026-11-04_36_post_counts.sql` | `25bbd14436e6cba59186ebbeba20d25c5051fbfcd9892334e3fe8bdc0f93d95c` | `001c3298832ab2bbb055f7dfa68e7b0df3b38bcc495026af3e696f2ec4b93437` |
| `PLATFORM_SWEEP_2026-11-04_37_verse_content_policy.sql` | `2b5e5a7b16ff645e9aa269210316b41bf32caf4fdd5ae63e007cac160c3c5356` | `a08b18234f10994bd24f4ec9039466a2e7c82f8d34cb787f57385a835ad6d15e` |
| `PLATFORM_SWEEP_2026-11-05_38_call_lifecycle.sql` | `976713650cc912919e1bd2a33b7b55bc69bbce563eb5244586d6b1bc6d80723e` | `fcd5052bc47cde9b86902ccc4874911794a0a1b5d57bcd4b012cffb6cdc61dba` |
| `PLATFORM_SWEEP_2026-11-05_39_call_webhook_recovery.sql` | `dc9cb1d46ed5d0548f7a71b908b2355f7931f2f8f14e8538854ff6b19fa41f60` | `26b9a2aa5b9b1f4f7020b28e3635532ce64d612d01a632a692941d51d3597296` |
| `PLATFORM_SWEEP_2026-11-05_40_text_post_receipt.sql` | `f1c4f64045bd7f180a686431b792e7e0ab92e92700c705e50490ea98152b37bd` | `8a724aa4c01bfce29ac42d52be5af24d2a0233981ff6e638febbb3c81df70bc5` |

| Migration | Sensitive surface; locks and data effects | Verification and data-preserving reversal |
| --- | --- | --- |
|31|New provider_gif_clearances evidence table/index/FKs/RLS and three service functions. Transactional DDL/FK locks, lock_timeout5s. No backfill; eligibility24h, existing pruning7days and account cascade.|Compare columns/checks/FKs/index/RLS/ACL/search paths. **D-066 actual backend-identity read** through provider_gif_clearance_v1 with a generated nonexistent stage: false; direct table access stays denied. Rollback locks first, disables recording/eligibility, retains rows/table and pruning.|
|32|Existing Main/Look Into moderation/publication authority. ACCESS EXCLUSIVE Main/DM messages, admissions, stages and provider clearances;5s timeout. Exact trigger/function guards, no row rewrite.|Compare guarded definitions/trigger wiring and existing ACLs; runtime proof-reader denied/allowed boundaries. Restore exact prior functions under locks after new API stops; preserve released messages, receipts/outbox. Reverse before31.|
|33|Mixed-media assessment authority. ACCESS EXCLUSIVE admissions/jobs/stages/clearances;5s timeout; guarded function replacements and five helpers, no backfill.|Verify hashes, fixed paths, service_role/rora_media_worker execute and private helper denial. Runtime read through both identities. **Stop/drain and restore old worker before reversing33**; restore old functions and return no exceptions, preserve records/helper signatures.|
|34|Hub provenance/ownership stage column and RPCs. ACCESS EXCLUSIVE channel_hub_attachment_stages before guards,5s timeout. No existing ACL/RLS change or backfill.|Column/check and function hashes; service-only allocate/read, private eligibility helpers; runtime read of nonexistent stage. Rollback after35 makes eligibility false/reads unavailable, retains column/stages/proofs. Existing stage retention unchanged.|
|35|Hub moderation/publication authority, exact guarded writers/release function changes. ACCESS EXCLUSIVE Main/DM/room messages, Hub receipt/binding/stage and admission/proof tables;5s timeout. No row rewrite.|Verify exact functions/ACL/config and unchanged schemas. Backend runtime read-only stage/receipt counts. Restore writers and inert helpers only after new API stops; preserve messages, release state, events and outbox.|
|36|Privacy-sensitive bounded post-count SECURITY DEFINER reader, fixed search path, service-only execute. Function/catalog locks only; no table/data/retention change.|Function marker/body/ACL and runtime reader on approved or proven-absent IDs. Restore compatible API, revoke execute; retain function and all data.|
|37|Owner-authorized allow_image_save/defaulttrue and revision/default0/check + CAS RPC. ACCESS EXCLUSIVE before guards,5s timeout; constant-default metadata, CHECK validation scan; no row rewrite/backfill.|Columns/defaults/nullability/check/RPC and unchanged table grants/RLS; backend runtime read. Roll API/client back, revoke new mutator, retain owner choices, revisions and columns.|
|38|Call admission/termination serialization;8 columns,5 indexes,3 service-only RPCs on existing tables. ACCESS EXCLUSIVE call_sessions,5s timeout; regular index creation. No backfill/retention or existing grant/RLS change.|Definitions, index/column/check/ACL and actual runtime SELECT of new columns (LIMIT0). Roll back API and stop lifecycle drainer, revoke three RPCs under lock; retain calls, participant/event history, deadlines and columns. Inventory v2 sessions: old runtime does not gain v2 expiry.|
|39|Durable call webhook completion;next_attempt_at, pending index,two service-only RPCs. ACCESS EXCLUSIVE call_webhook_events,5s timeout; no backfill/deletion.|Column/index/RPC/path/ACL and unchanged constraints/RLS; runtime LIMIT0 SELECT and execute-privilege checks, not a live processing RPC. Stop new API/drainer, revoke new RPCs under lock, preserve pending receipts/calls/events/timestamps. Reverse before38.|
|40|New verse_text_post_operations receipt/fence table, account-erasure FK/RLS and service-only atomic commit RPC. New table/catalog/FK locks,5s timeout; per-account/key advisory lock at runtime. No backfill.|**D-066 SELECT count(*) FROM public.verse_text_post_operations through backend runtime identity**, plus columns/constraints/indexes/RLS/no client policy; service SELECT/DELETE and RPC EXECUTE only, no direct INSERT/UPDATE. Stop/drain keyed create before lock-first rollback; revoke only commit RPC, retain every receipt/post/key fence/read/erasure grant.|

All ten are pre-approved sensitive migration work, proven on disposable Postgres;
production application is exclusively this later owner grant. 31 and40 create
tables; admin catalog inspection alone cannot satisfy D-066. No DROP, row delete,
lossy conversion or existing-row backfill occurs. Existing retention remains
except the stated provider proof and new text receipt: recovery30days, compact
operation fence retained until account erasure. Each migration receives its own
hash/application/catalog/runtime receipt before proceeding. No historical schema
or recovery migration is replayed.

## Deploy and verification sequence

1. After P0 and all migration receipts31→40, deploy the exact R **embed worker**
   through the existing owner-operated GitHub SHA method.33 must be applied first.
   Record deployment/source, health and proof-reader/runtime-role verification.
   No worker environment change. Capture this new worker as the API deploy's
   stable unrelated-service baseline; do not deploy both concurrently.
2. Deploy API from R via
   `node infra/release/rel.mjs deploy R <P0-active-prior-id> <P0-live-full-sha>`.
   Expected prior8876b7ef…/77f4db66… is verified at P0. Require SUCCESS,
   health.deployedSha=R, expected workers healthy, variables fingerprint and
   unrelated services unchanged. Embedded portal dist ships with API; its reviewed
   build already exists, so no speculative portal rebuild. Compare served index/JS
   hashes and owner test queue/detail without releasing held content.
3. Deliberate owner-granted Vercel production build/deploy from exact R with the
   existing production configuration and ordinary guards. The isolated CI-fixture
   bundle is never deployed. Verify rorasocial.com, app.rorasocial.com and
   **www.rorasocial.com** directly serve both `/.well-known/assetlinks.json` and
   `/.well-known/apple-app-site-association` as **200 application/json, no redirect**.
   Owner hosting rule must exempt both paths from the www canonical redirect;
   root/app-wide routing stays as intended. Match reviewed payload hashes,
   Android certificates and iOS team9W8CN9V8NR/bundlecom.rorasocial.app; preserve
   rora_web escape. Play signing key remains a later owner console input.
4. Run the bounded smoke below, record outcomes and reverse only new grant-owned
   test content. Fixture-only claims stay labeled. No real calls or provider
   webhook injection, no child-safety report reason, real imagery or user email.
5. Save one deployment receipt with every source/migration/deployment/rollback ID;
   owner confirms Backend live on R. Relay verification stays read-only. Protected
   prod-pin move belongs to the owner after verification, never this relay.
   Both phones subsequently build/install this same R under fresh availability
   and preservation terms; physical gates/receipts remain required.

| Smoke surface | Required evidence |
| --- | --- |
|Health/G-0/legal|R reported, expected worker health; protected direct-origin path denied, approved edge works; unchanged floors;357 bindings; activationfalse and reviewed interim/provider wording, no email.|
|GIF|Owner accounts28/30 only, existing approved Verse DM/Look Into/Hub context. One verified configured-provider GIF with text; original-byte L1 proof, immediate normal delivery and truthful receipt/outbox; ordinary and mixed-Hub limits retained. No Main social mutation, arbitrary URL or forged provider proof. Reverse only the new content.|
|Counts|Authorized actor like/comment response and bounded reader counts agree; unknown rail remains null/unavailable, not0. Existing read markers/row sums; unauthorized target opaque. New social checks only within granted28/30 Verse counterparties.|
|Link cards|Public/released/live approved item gets intended image/snippet/Verse hero. Private, Only-me, held, removed, unknown and unauthorized remain generic without text/media leaks; humans reach proper destination; no share-count write by crawler.|
|Image save|Authorized reader sees policy; owner-only CAS update/default and persistence, denied nonowner attempt on isolated fixture. Restore any approved test Verse preference/revision semantics through normal API, not SQL.|
|canShare/W26|Public permitted work/Verse true, private/unavailable false; Reader identity correct; Aesthetic new room refused, existing rooms/tracker data preserved. No real room creation.|
|Calls|Read-only state/history on existing authorized owner context, privacy denial on isolated fixture; no real call setup/join/token mint/hangup and no forged live webhook. Carry disposable lifecycle/webhook/race proofs; media encryption groundwork stays OFF.|
|Text receipt|Fresh approved Verse text create with one frozen UUID/body; authorized status resolves same committedpost, other identity denied and unknown never permits resend. Immediate author-normal rendering, no scan status. Duplicate/concurrency/refusal controls remain disposable; never replay original account28 unknown. Reverse only the fresh test post, verify unavailable/receipt retention honestly.|
|Historical account28|P0 read-only correlation recorded independently of new text receipt; UNKNOWN remains if not proven. No inferred cleanup.|

## Explicit rollback order

1. Stop further release actions. Capture in-flight keyed text/call operations,
   pending webhook/provider cleanup and new test reversals without deleting state.
   Before old API can serve requests, establish and verify an owner-operated
   maintenance fence on keyed create traffic; frozen keyed requests MUST NOT reach
   old unkeyed create behavior. If a safe fence is unavailable, stop the rollback
   for an operator decision rather than silently replaying requests.
2. Restore P0's web deployment/hosting routing as appropriate; preserve direct
   association delivery if still needed by installed clients. Fence existing new
   clients too: web rollback alone cannot prevent their keyed sends.
3. Restore P0's active API (expected8876b7ef…) through the guarded rollback path,
   verify R2.2.4 health/source and stable variables. Stop the new lifecycle/webhook
   drainer and drain new workers; restore P0's worker (expected8cba9d56…). Verify
   source/health before reversing SQL. No dashboard Deploy or redeploy of forbidden
   446995f5/79b56524/4d2327da targets.
4. Only if reverting schema capabilities, sha-check and execute rollback files in
   **40→39→38→37→36→35→34→33→32→31** order.40 requires keyed-create fence/drain;
   39 before38;35 before34; old worker before33. Verify catalog/ACLs after each.
   All columns, evidence, preferences, posts/messages, receipt fences and history
   remain. Forward reapplication re-enables preserved state; never DROP or erase.
5. Record regressions restored by old runtime (legacy unknown-create handling,
   old webhook completion and ordinary GIF assessment), retain operation fences
   until explicitly safe, reconcile prod-pin under the owner, and obtain separate
   phone rollback instructions if needed. No uninstall/session loss, backup restore,
   automatic resend, credential/environment change or user email.

PS-3.11, PS-3.26 and PS-4.02 remain in_progress. Implemented, independently
reviewed, physically observed, live-verified and owner-accepted states stay separate.
MAIN UI TOUCHED: none authored at assembly; included reviewed owner-approved Main
consumer changes are exactly the final Android source. SWEEP-SOCIAL ledger delta0.
Skills used: none applicable.
