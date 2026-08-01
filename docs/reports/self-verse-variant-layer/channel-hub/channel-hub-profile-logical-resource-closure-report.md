# Channel Hub Profile — Logical, Persistence, and Resource Closure

**Execution key:** `channel_hub_profile_logical_persistence_resource_closure`  
**Date:** 2026-07-31  
**Status:** **SCOPED_GREEN / PARALLEL_INTEGRATION_PENDING**  
**Migration verdict:** **NARROW_MIGRATION_REQUIRED — authored and disposable-DB-proven; not applied**  
**Commit / push / deploy / live migration:** **not performed; not authorized**

## 1. Verdict

The baseline contained the two substantive defects identified by the closure brief:

1. Channel Hub profile content had two reachable read-modify-write authorities over `verse_sub_accounts.profiledata`: the new revisioned profile endpoint and the legacy account/settings family. The legacy writer did not advance the new revision coordinate.
2. New avatar/banner values were still durable URL strings. The overlay descriptor was a projection wrapper over the URL, not Resource Core ownership.

The scoped implementation now has:

- one reachable Channel Hub profile-content mutation authority: `mutate_channel_hub_profile_v1`;
- an actor/Verse/subaccount-scoped row lock and CAS coordinate;
- bounded, fingerprinted idempotency receipts with original-result replay;
- profile mutation, Resource binding/replacement/removal, and audit insertion in one PostgreSQL transaction;
- Resource Core-owned profile intake and stable `{ resourceId, renditionKey, focalPoint? }` storage;
- retry-idempotent media intake with deterministic actor-scoped Resource identity;
- authenticated, moderation-aware rendition access without persistent URLs in profile state;
- explicit staged-upload discard with race-safe “still staged” claiming and byte-cleanup status;
- safe, read-only compatibility for historical string media and older string-only consumers;
- real disposable PostgreSQL concurrency, rollback, grant, and query-plan evidence.

The responsive counterpart report exists but is still at Checkpoint A and has no scoped-green verdict. Per the parallel contract, the combined browser/Switchboard integration gate was not run and no Opus-owned file was edited.

## 2. Baseline and shared-worktree classification

The worktree was already substantially dirty. It contained owner work, the earlier profile implementation, Design Studio work, and the parallel responsive Switchboard execution. No reset, clean, stash, checkout, rebase, amend, broad staging, commit, or push was performed.

| Path family | Classification | This execution |
| --- | --- | --- |
| `backend-logic/verseArch/channelHub/profile/**` | profile logical owner | edited |
| bounded `verseService` / `verseController` compatibility spans | legacy Channel Hub profile boundary | edited |
| `backend-logic/verseArch/resources/**` | Resource Core extension points | edited |
| Channel Hub People context avatar-availability semantic | bounded descriptor consumer | edited |
| `rora-frontend/.../channel-hub/profile/**` | semantic transport/descriptor owner | edited without markup/class/CSS redesign |
| `rora-frontend/.../channel-hub/switchboard/**` and Switchboard CSS/tests/harnesses/evidence | Opus-owned parallel work | **not edited** |
| Design Studio, Shape Contracts, Config Core, Creator, Command Panel | forbidden/out of scope | **not edited by this execution** |
| production/shared Supabase | forbidden | **not accessed or mutated** |

## 3. Mandatory context read

Read before implementation:

- `AGENTS.md`;
- `docs/parking2.md` completely and `docs/parking3.md` for parallel ownership only;
- Variant Layer context, blueprint, and decisions;
- the approved Channel Hub profile blueprint, three-pass brief, implementation report, and evidence descriptions;
- DS-R0 through DS-R4 and DS-RP reports relevant to Resource, projection, and pre-contract boundaries;
- every profile backend/frontend module and profile contract test;
- legacy Channel Hub account serializer, schemas, handlers, routes, settings siblings, tests, and consumers;
- all repository occurrences capable of writing `verse_sub_accounts.profiledata`;
- Resource Core model/service/routes/permissions/schema/private-storage/moderation/cleanup code and contract tests;
- SQL and disposable PostgreSQL conventions;
- current safe URL policy and profile media consumers;
- the parallel responsive brief/report for ownership state only.

## 4. Checkpoints

### Checkpoint A — pre-edit finding

| Question | Finding |
| --- | --- |
| Dual writers? | **Yes.** New `PATCH /:verseId/channel-hub/profile/me` and legacy account/settings paths could mutate the same JSONB with different semantics. |
| Canonical design | One service-role-only transactional RPC; legacy Channel Hub writes explicitly retire while non-Channel-Hub settings keep their existing helper. |
| Database proof | Embedded disposable PostgreSQL with actual SQL function, row locks, concurrent clients, audit-failure trigger, grants, and `EXPLAIN (ANALYZE, FORMAT JSON)`. |
| Resource topology | Private Resource intake → stable descriptor in profile JSONB → batched Resource validation/projection → authenticated rendition redirect. |
| Migration verdict | `RECON_REQUIRED` became **NARROW_MIGRATION_REQUIRED** because application-side JSON predicates could not provide complete atomic CAS + replay + audit + Resource lifecycle truth. |
| Owned files | Profile logic/semantic client, bounded legacy serializers/routes, Resource extensions, tests, SQL, report. |
| Opus path required? | **No.** |

### Checkpoint B — scoped result

- one canonical reachable writer: **proven**;
- real database CAS/idempotency/concurrency/rollback: **16/16 passed**;
- legacy bypass: **retired with explicit `409` and canonical path**;
- new media owned by Resource Core: **proven**;
- historical strings isolated to read compatibility: **proven**;
- no durable public/signed URL in new profile storage: **proven**;
- migration/grant/query/rollback posture: **proven and not applied**;
- Opus-owned edits: **none**;
- scoped tests: **green**.

## 5. Complete `profiledata` writer graph

### 5.1 Runtime-reachable writers

| Caller / entry point | Baseline behavior | Post-closure behavior | Authority / race result |
| --- | --- | --- | --- |
| `PATCH /verses/:verseId/channel-hub/profile/me` | Application RMW plus revision/last key | Validates then invokes `mutate_channel_hub_profile_v1` only | Actor is authenticated; self subaccount is server-derived; Verse + user + subaccount predicates share the row lock. Sole Channel Hub writer. |
| `PATCH /verses/:verseId/accounts/me` | Independent legacy RMW through `updateProfileDataForSubAccId` | `409 CHANNEL_HUB_PROFILE_LEGACY_WRITE_RETIRED`, with `canonicalPath` | Zero profile write and zero audit. Non-Channel-Hub behavior is not changed. |
| `PATCH /verses/settings` with `profile` | Could call generic profile helper | Channel Hub identity is resolved first; returns the same explicit retirement response | Cannot reach generic writer for Channel Hub. |
| `PUT /verses/settings` with `profile` | Same bypass class | Same retirement gate | Cannot race canonical save. |
| `POST /verses/settings/reset` | Could reset profile content | Same retirement gate | Cannot race canonical save. |
| `POST /verses/settings/path` on `profile*` | Could mutate a field/path | Same retirement gate | Cannot race canonical save. |
| `POST /verses/settings/path/delete` on `profile*` | Could clear a field/path | Same retirement gate | Cannot race canonical save. |
| Verse entry Channel Hub identity backfill | Wrote missing display/PFP/identifier during a read | Compatibility projection is now in-memory only | Entry is no longer a hidden writer. |
| `POST /:verseId/channel-hub/profile/media` | Previously unrelated URL upload lane | Creates a staged Resource row only; does not mutate `profiledata` | Profile JSONB changes only at canonical save. |
| Generic `updateProfileDataForSubAccId` | Direct whole-document RMW helper | Retained for other recipes | Its only runtime caller is the settings sync helper; every Channel Hub profile shape is intercepted before it. |

The five settings siblings check recipe identity before invoking `syncProfileSettingsToSubAccount`. Unknown Channel Hub identity fails closed (`503`); known non-Channel-Hub identity retains established behavior.

### 5.2 Creation, lifecycle, maintenance, and non-writers

| Class | Paths | Classification |
| --- | --- | --- |
| Subaccount creation | identity/shell RPCs with `p_profiledata`; `selfVerseIdentity` defaults | Initial row creation, not a post-creation profile-content writer and not concurrent with an existing row CAS. |
| Destructive lifecycle | purge services/scripts set `profiledata = {}` | Account/subaccount purge ownership, not a reachable profile-edit path. Deliberately not redirected into profile CAS. |
| Offline maintenance | predefined-subaccount dedupe; upload migration script | Operator/offline maintenance, not runtime Channel Hub profile editing. No production script was run. |
| Moderation hook | receives `metadataSnapshot` | Does not write `profiledata`; writes moderation state/evidence through its own authority. |
| Tests/probes | fixture inserts and in-memory updates | Non-production proof/setup only. |
| Database triggers/RPCs before closure | none found that updated `profiledata` | No hidden trigger/RPC writer existed. |
| Database writer after closure | `mutate_channel_hub_profile_v1` | Sole canonical Channel Hub profile-content writer. |

## 6. Canonical mutation topology

1. HTTP boundary authenticates the actor and parses a fixed save envelope.
2. Service loads the Verse and active actor membership.
3. Target subaccount comes from that membership; request bodies cannot name another target.
4. Current Channel Hub recipe identity and editable-field policy are re-derived.
5. Text, music, structured paint, focal point, and Resource descriptor schemas reject unknown/out-of-policy content.
6. New media descriptors are batch-validated by Resource Core.
7. A canonical fingerprint is computed over normalized patch + expected revision.
8. The model calls only `mutate_channel_hub_profile_v1`; the model contract test throws if a direct table update is attempted.
9. PostgreSQL locks the primary-key row with Verse and actor predicates.
10. Replay/mismatch is decided before stale-CAS evaluation.
11. On a new accepted mutation, audit insertion, Resource binding/lifecycle, receipt retention, revision increment, and the profile update commit together.
12. The accepted/replayed result is projected immediately; no second profile read is required.

### 6.1 Stored control shape

```json
{
  "legacyOrUnknownKey": "preserved",
  "pfp": {
    "resourceId": "uuid",
    "renditionKey": "avatar.sq",
    "focalPoint": { "x": 0.5, "y": 0.5 }
  },
  "chProfile": {
    "revision": 7,
    "writeReceipts": [
      {
        "key": "bounded-client-retry-key",
        "fingerprint": "sha256",
        "revision": 7,
        "changedFields": ["pfp"],
        "resultProfile": {},
        "auditId": 123
      }
    ]
  }
}
```

Unknown top-level and `chProfile` keys survive. Omitted patch fields do not change. Media removal writes JSON null and archives the no-longer-referenced profile Resource according to existing soft-lifecycle policy. Historical strings may remain until that field is replaced or removed.

### 6.2 CAS and idempotency semantics

- absent/malformed revision deterministically means revision `0`;
- accepted mutation increments exactly once;
- stale expected revision returns `revision_conflict` and performs no mutation;
- two distinct concurrent requests from one revision produce one winner;
- receipts are scoped by the locked actor/Verse/subaccount row;
- same key + same normalized payload returns the original result/revision;
- same key + different fingerprint returns `idempotency_mismatch`;
- an older retry after a later success returns its original response without overwriting current state;
- replay produces no duplicate audit or Resource lifecycle work;
- receipts are newest-first and bounded to **16**;
- the client key is replay correlation, never target/edit/resource authority.

## 7. Real PostgreSQL evidence

The proof starts an isolated embedded PostgreSQL 18 cluster in a unique `/tmp/channel-hub-profile-pg-*` directory, creates only the required Supabase-compatible tables/roles, applies the authored SQL twice, opens three real clients, and destroys the cluster afterward. It never reads backend `.env` credentials and never connects to shared or production Supabase.

| Proof | Result |
| --- | --- |
| migration apply + repeat apply | pass |
| function grants (`anon=false`, `authenticated=false`, `service_role=true`) | pass |
| first save with absent metadata/revision | pass |
| second save and audit cardinality | pass |
| stale CAS / zero mutation | pass |
| lost-response replay after later write | pass |
| key/payload mismatch before stale handling | pass |
| Resource bind / replace / remove in transaction | pass |
| cross-Verse and moderated Resource rejection | pass |
| shared Resource in avatar + banner, then independent removal | pass |
| parallel distinct CAS: one accepted, one conflict | pass |
| parallel identical request: one write/audit, one replay | pass |
| same key independently scoped to another actor/Verse row | pass |
| forced audit exception rolls back profile and Resource lifecycle | pass |
| receipt retention never exceeds 16 | pass |
| actual lock predicate query plan | pass |

The plan assertion executed:

```sql
EXPLAIN (ANALYZE, FORMAT JSON)
SELECT * FROM verse_sub_accounts
WHERE id = 7001 AND verse_id = 41 AND user_id = 501
FOR UPDATE;
```

With 5,000 additional rows, PostgreSQL selected `Index Scan` using `verse_sub_accounts_pkey`. The primary key bounds the lock lookup; Verse and user remain defense-in-depth filters. Mutation return cardinality is a single function row with typed `outcome`.

## 8. Resource Core media topology

### 8.1 Intake and durable descriptor

`POST /verses/:verseId/channel-hub/profile/media` is a narrow adapter over Resource Core:

- active membership required;
- slot allowlist: `avatar → avatar.sq`, `banner → banner.wide`;
- Resource Core MIME/size rules reused;
- private storage only (`visibility=members`);
- Resource row carries `authority=channel_hub.profile`, owner IDs, slot, and `bindingStatus=staged`;
- SHA-256 bytes checksum is kept in the Resource checksum column, not exposed in profile payloads;
- the returned display `src` is `/verses/:id/resources/:resourceId/renditions/:renditionKey`;
- only `resourceId`, `renditionKey`, and optional focal point enter `profiledata`.

The upload request carries an 8–64 character retry key. The server derives a deterministic UUID from the server-owned Verse/user/subaccount coordinate plus that key. Exact retry replays the existing descriptor before another upload. The same key with another slot/file checksum rejects. Concurrent primary-key contention re-reads the winner and cleans the losing request’s private object before replaying.

### 8.2 Authoritative read and rendition

- Profile open collects both descriptors and resolves them with one Verse-scoped Resource query.
- Resource must be same-Verse, active, image, visible to the viewer, and clean.
- Mutation validation additionally requires it to be created by the acting user/subaccount under the profile adapter.
- Projection contains stable identity plus only the backend rendition-gate path.
- The rendition route rechecks Resource visibility immediately before Resource Core mints a short-lived access URL, then returns a private/no-store redirect.
- Missing/denied data degrades to absent; moderation withholding is unavailable without exposing a reason.
- Bucket, object key/path, public URL, signed URL, checksum, and moderation internals do not enter profile storage or the profile wire contract.

### 8.3 Replace, remove, retry, duplicate reference, cleanup

| Case | Result |
| --- | --- |
| staged replacement before save | accepted media remains bound and unchanged |
| failed/rejected save | old descriptor remains authoritative; draft and staged replacement remain available for retry/discard |
| accepted replacement | new Resource becomes `bound`; old profile-owned Resource becomes `archived/replaced` in the same transaction |
| removal | descriptor clears and no-longer-referenced Resource archives in the same transaction |
| upload retry | same Resource/descriptor; no duplicate row or second upload in sequential replay proof |
| cross-Verse/foreign/moderated Resource | rejected before profile mutation and again inside the RPC |
| one Resource used for both slots | `boundSlots=[avatar,banner]`; removing one keeps it active; removing the final slot archives it |
| cancel/reset/retarget/close | frontend calls explicit discard for known staged Resources |
| discard racing save | conditional JSON containment update can delete only `bindingStatus=staged`; a concurrent bind wins safely |
| byte cleanup failure | deleted Resource records `cleanupStatus=retry_required`; successful cleanup records `complete` |

### 8.4 Historical compatibility

- Historical string values are not rewritten or downloaded.
- Only values accepted by the existing Channel Hub URL policy may display.
- Rejected raw strings become absent and are never echoed.
- New mutations cannot submit URL media; they require Resource descriptors.
- Replacing one historical field transitions only that field to Resource Core.
- The canonical profile projection distinguishes the legacy `mediaRef/rendition/src` compatibility shape from the new `resourceId/renditionKey/src` shape.
- Legacy entry/rail consumers that still accept a string receive an in-memory authenticated rendition path for Resource descriptors. This transform never writes the path back to JSONB.
- People context recognizes a mappable Resource descriptor as avatar availability without adding a per-member Resource query. Switchboard message/wall/dock contracts use author initials or omit avatar URLs, so no message-row Resource N+1 was introduced.

An optional historical backfill remains possible later, but it would require owner approval because downloading/re-uploading user media is broad data movement. No backfill was performed.

## 9. Query and performance bounds

| Consumer | Resource work introduced |
| --- | --- |
| one profile open | one batch Resource query for up to two descriptors; rendition bytes are fetched only by browser image requests |
| profile save | at most one descriptor-validation query, one transactional RPC, one post-result batch projection query |
| member rail page | zero Resource DB queries; safe route projection is computed from the bounded descriptor |
| People page | zero Resource DB queries for avatar availability; descriptor syntax only |
| message author batch / wall / dock | zero Resource DB queries; current contracts do not expose profile image bytes |
| roster refresh | bounded rail query unchanged; descriptor-to-gate mapping is in memory |
| upload | one prior-id read; one private upload + insert for a new key; exact replay stops before upload |
| explicit discard | one scoped read, one conditional claim update, one byte-delete attempt, one cleanup-status update |

No per-profile-field, per-member, or per-message N+1 Resource resolver was added.

## 10. Migration and rollback verdict

### Verdict: `NARROW_MIGRATION_REQUIRED`

Authored file:

`backend-logic/scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql`

It creates/replaces one function. It adds no table, column, index, RLS policy, permission vocabulary, feature flag, contract registration, or backfill.

Security posture:

- `SECURITY DEFINER`;
- fixed `search_path = public, pg_temp`;
- exact row coordinate includes primary key + Verse + actor user;
- execution revoked from `PUBLIC`, `anon`, and `authenticated`;
- execution granted only to `service_role`;
- existing table RLS/grants remain unchanged;
- SQL revalidates Resource identity instead of trusting application validation.

Recommended deployment order, not executed here:

1. review/approve the SQL and private Resource storage operational status;
2. apply the additive function migration;
3. deploy backend canonical writer + legacy retirement + Resource routes;
4. deploy semantic frontend transport;
5. monitor typed outcomes, audit cardinality, staged/cleanup status, and Resource access;
6. do not start historical backfill without a separate owner decision.

Rollback posture:

- Preserve descriptor/string compatibility readers and Resource rendition access while any descriptor data exists.
- Application rollback should first make Channel Hub profile mutation read-only/unavailable; it must not restore the bypassing legacy writer.
- The additive function may safely remain while unused. If removal is required after all callers are gone:

```sql
REVOKE ALL ON FUNCTION public.mutate_channel_hub_profile_v1(
  bigint,bigint,bigint,bigint,text,text,jsonb,text[],text
) FROM service_role;
DROP FUNCTION public.mutate_channel_hub_profile_v1(
  bigint,bigint,bigint,bigint,text,text,jsonb,text[],text
);
```

- Do not rewrite `chProfile` receipts or Resource descriptors during rollback. Unknown JSON keys are compatible; destructive data rollback is unnecessary.

## 11. Security and adversarial matrix

| Threat / defect | Result |
| --- | --- |
| unauthenticated / non-member save | denied |
| owner/mod edits another member through self route | impossible; target is server-derived |
| cross-Verse subaccount/resource | denied by application and SQL scope |
| spoofed role/editability/relationship | ignored and re-derived |
| legacy route bypass | explicit typed retirement response, zero write |
| unknown/over-cap/markup/URL/paint payload | rejected or normalized by existing authorities; no partial write |
| stale writer | conflict, zero write |
| same key / changed payload | mismatch, zero write |
| duplicate/lost-response retry | original result replay; no duplicate audit/profile write |
| Resource removed/moderated/private/foreign | fails closed without reason/existence leak |
| arbitrary rendition | allowlist rejects |
| raw URL/path/key/token leakage | profile allowlist drops; new durable storage has none |
| audit failure | transaction rollback proven |
| cleanup racing canonical bind | conditional staged claim prevents bound-byte deletion |

## 12. Files changed for this closure

### Canonical profile boundary

- `backend-logic/verseArch/channelHub/profile/profileFingerprint.js` — deterministic mutation fingerprint.
- `profileMedia.js` — Resource descriptors, safe historical compatibility, legacy-consumer projection.
- `profilePatchSchema.js` — Resource-only avatar/banner mutation schema.
- `profileResourceAuthority.js` — narrow Resource validation/projection/intake/discard bridge.
- `profileSaveService.js` — canonical RPC orchestration and replay ordering.
- `profileModel.js` — RPC-only mutation model.
- `profileProjection.js`, `profileService.js`, `profileContract.js` — resolved media projection and control contract.
- `profileHandlers.js`, `profileRoutes.js` — canonical save, media intake, and staged discard HTTP boundaries.

### Resource and legacy compatibility

- `backend-logic/verseArch/resources/verseResourceService.js` — profile intake, idempotency, batch resolution, rendition access, cleanup.
- `verseResourceModel.js` — conditional staged cleanup claim.
- `verseResourceController.js`, `verseResourceRoutes.js` — authenticated rendition redirect.
- `backend-logic/verseArch/verseService.js` — legacy write retirement, entry no-write conversion, Resource descriptor compatibility.
- `backend-logic/verseArch/verseController.js` — profile router mount/documentation.
- `backend-logic/verseArch/channelHub/context/contextService.js` — descriptor-aware avatar availability.

### Semantic frontend

- `ChannelHubProfileHost.jsx` — stable descriptor draft wiring, retry key reuse, staged cleanup lifecycle.
- `profileTransport.js` — Resource intake/discard transport.
- `profileContract.js`, `profileDraft.js` — descriptor allowlisting and stripping display-only `src` before save.
- Profile semantic contract tests; no class name, markup hierarchy, CSS, or visual redesign change.

### SQL and proofs

- `backend-logic/scripts/sql/2026-07-31_channel_hub_profile_mutation_authority.sql`.
- profile PostgreSQL/model/save/projection/adversarial/parity proofs.
- Resource Core, legacy account, People context, and frontend semantic tests.
- this report.

## 13. Verification

| Command / suite | Result |
| --- | --- |
| `node tests/channelHubProfilePgProof.mjs` | **16 passed, 0 failed**; real disposable PostgreSQL |
| `channelHubProfileProjection.mjs` | **52 passed, 0 failed** |
| `channelHubProfileSave.mjs` | **26 passed, 0 failed** |
| `channelHubProfileAdversarial.mjs` | **37 passed, 0 failed** |
| `channelHubProfileContractParity.mjs` | **20 passed, 0 failed** |
| `channelHubProfileModelContract.mjs` | **1/1 passed** |
| `verseResourcesContract.mjs` | **127/127 passed** |
| `verseResourcePrivateStorageContract.mjs` | **27 passed** |
| `verseResourceModerationContract.mjs` | **23 passed** |
| `channelHubAccountRoutes.test.mjs` | **37 passed** |
| `node --test channelHubContextContracts.mjs` | **10 passed** |
| frontend profile contract | **26 passed, 0 failed** |
| frontend profile editing | **35 passed, 0 failed** |
| frontend profile controller | **22 passed, 0 failed** |
| frontend request ledger | **17 bounds, 0 failed** |
| frontend intake/cleanup transport | **3/3 passed** |
| targeted frontend ESLint | pass |
| targeted backend `node --check` | pass |
| scoped `git diff --check` | pass |
| `npm run build` | pass; 2,288 modules transformed; existing large-chunk warning only |

Expected failure-path logs appeared in tests for forced audit rollback, private-storage unavailability, audit fail-soft behavior, and legacy identity unavailability. Their assertions passed; they are not unhandled test failures.

Profile browser presentation was not changed. Its prior profile evidence remains intact. The combined responsive/profile browser floor is intentionally deferred to the second finisher because the Opus report is not yet scoped green and the brief forbids overwriting parallel evidence or certifying unfinished responsive work.

## 14. Fixed, partially fixed, deferred, and audit-mismatch items

### Fixed

- dual reachable Channel Hub profile writers;
- non-atomic application-only CAS;
- `lastWriteKey` replay insufficiency;
- duplicate audit on retry risk;
- stale older retry overwrite risk;
- audit/Profile/Resource partial-commit risk;
- new durable URL media storage;
- cross-Verse/foreign/moderated Resource acceptance;
- retry-duplicated Resource row for the same intake attempt;
- accepted-media deletion before save;
- known staged upload abandonment on reset/cancel/retarget/close;
- duplicate avatar/banner Resource lifecycle ambiguity;
- legacy consumers receiving an object where a string `src` was expected;
- hidden entry-time profile write.

### Partially fixed / residual operational risk

- A browser that disappears after the server commits a staged upload but before receiving the descriptor cannot issue explicit discard. Repeating the same attempt recovers the same Resource without duplication; if the user never retries, the private row remains visibly classified as `bindingStatus=staged`. A recurring stale-staged sweeper is not deployed in this execution and should be an operations follow-up if storage telemetry shows accumulation.
- Physical bytes for replaced/removed bound Resources follow Resource Core’s existing soft-archive policy. This execution does not introduce a second hard-delete policy.

### Deferred by design

- broad historical public-URL backfill or re-upload;
- deployment/scheduling of any stale-staged maintenance job;
- DS-R5 viewer-scope mapping, registration, freeze/hash, or recipe-instance stamping;
- combined Switchboard responsive browser floor and bundle-isolation certification until the parallel report is scoped green.

### Prior-report audit mismatches corrected

- “one canonical writer” was false while legacy paths remained writable;
- a single `lastWriteKey` did not satisfy older-result replay after later writes;
- mock concurrency was not real database proof;
- URL-backed descriptors did not constitute Resource Core lifecycle/access ownership;
- the prior final GREEN therefore overstated persistence and Resource closure.

## 15. Opus ownership and integration status

No `rora-frontend/src/blocks/features/channel-hub/switchboard/**` component, token, stylesheet, responsive adapter, fixture, harness, visual test, evidence, or Opus report was edited by this execution.

Counterpart report:

`docs/reports/self-verse-variant-layer/channel-hub/channel-hub-responsive-parity-closure-report.md`

At final inspection it contained only Sections 1–4 and Checkpoint A, ending with a note that Sections 5–12 were still to be completed. It had no `SCOPED_GREEN` verdict. Therefore:

**SCOPED_GREEN / PARALLEL_INTEGRATION_PENDING**

No busy-wait and no combined integration report were produced. The second finisher owns the gate in `docs/parking2.md` §11.

## 16. Updated pre-DS-R5 logical handoff

The future profile shape must treat these as post-closure truth:

- canonical mutation endpoint: `PATCH /verses/:verseId/channel-hub/profile/me`;
- mutation authority: `mutate_channel_hub_profile_v1` through the profile model only;
- revision coordinate: `profiledata.chProfile.revision`, absent → `0`;
- replay coordinate: bounded `chProfile.writeReceipts[0..15]`, fingerprinted normalized payload;
- canonical media storage: `{ resourceId, renditionKey, focalPoint? }`;
- sanctioned rendition keys: `avatar.sq`, `banner.wide`;
- browser `src`: authenticated Resource rendition gate, display-only and never written back;
- historical strings: compatibility-only, safe-policy-gated, never part of the canonical DS-R5 descriptor;
- media availability: absent / available / unavailable, without leaking reason;
- duplicate Resource reference: allowed with exact `boundSlots` lifecycle accounting;
- exclusions: bucket, object key/path, public/signed URL, checksum, moderation reason, policy internals, role authority, idempotency key authority;
- viewer scopes and registry activation remain DS-R5 work.

No responsive Switchboard redesign, DS-R5 activation, contract freeze, commit, push, deployment, live migration, or shared-database mutation was performed.
