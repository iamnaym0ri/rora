# Variant Layer Phase 4A-R5A — Context Systems Authority Report

**doc_key:** `variant_layer_phase_04a_r5a_codex_context_systems_authority_report`  
**Date:** 2026-07-23  
**Repository:** `/home/iamnaym0ri/projects/rora`  
**Baseline branch:** `main`  
**Baseline commit:** `29a940c695ee466640317282e194dcf522d47e15`  
**Implementation boundary:** R5A authority, data adaptation, isolated controller, fixtures, and proof only  
**Verdict:** **GREEN**

## 1. Executive verdict

R5A is complete and GREEN.

The bounded R4 prerequisite is closed: global CORS now exposes `Retry-After` without replacing the existing allowed-origin or credential policy, a real cross-origin browser/Axios proof passed, the complete R4B Playwright floor passed 54/54, and the R4B report now records the correct source binding and final combined result.

People, Material, and Reference now have one server-owned, authenticated, recipe-gated, scope-exact, bounded projection layer. The layer delegates to the existing Config Provider, chat authority, Resource Core, membership/subaccount data, presence records, and pin/message/moderation data. It does not create a second profile system, resource system, reference database, permission model, setup workflow, or Command owner.

The frontend receives one isolated, lazy, scope-bound controller and strict presentation adapters. It is deliberately not imported by the live Channel Hub runtime, not mounted in `Verse.jsx`, and not present in the production bundle. R5B can mount and style the context systems without deciding data ownership.

No migration, commit, push, deployment, feature-flag change, provisioning action, authenticated production UI session, or production mutation was performed. One explicitly approved, transaction-level read-only system-catalog query was used to confirm live index names; it read no application rows and rolled back.

## 2. Baseline, lineage, and dirty-worktree classification

The task began on `main` at `29a940c695ee466640317282e194dcf522d47e15` with a materially dirty worktree containing the in-progress R3/R4 lineage and unrelated user-owned documentation/source edits. Those changes were preserved.

The initial dirty tree included:

- tracked R4/backend work in `middlewares/multer.js`, `server.js`, Channel Hub send contracts, background workers, `verseController.js`, and `verseService.js`;
- tracked frontend R3/R4 work in `Verse.jsx`, Channel Hub adapters/retry contracts, stage/chat blocks, and `verseNav.jsx`;
- untracked R3/R4 backend routes, services, tests, and SQL evidence;
- untracked R3/R4 frontend Switchboard runtime, fixtures, harnesses, and Playwright suites;
- untracked and tracked project reports/instruction documents.

R5A therefore used path- and hunk-level ownership, not whole-file ownership.

Classification:

| Classification | Paths |
|---|---|
| R5A-created | `backend-logic/verseArch/channelHub/context/**`, two Context Systems backend proofs, frontend `runtime/context/**`, `contextScenes.js`, this report |
| R5A-owned narrow modifications | CORS `exposedHeaders` in `server.js`; Context router import/mount in `verseController.js`; setup descriptor/import and owner-only setup-task read in `verseService.js`; UUID-compatible Resource intent validation in `adapterContracts.js` |
| R4 prerequisite/report closure | R4B report consolidation and Retry-After browser proof |
| Audit-mismatch-only test correction | stale pre-R4 composer-state expectations in `switchboardViewModel.contract.mjs`; no runtime behavior changed |
| Pre-existing overlapping changes preserved | reliable send and attachment imports/mounts, attachment projection changes, R3/R4 frontend and backend implementation |
| Unrelated/user-owned changes preserved | all other dirty paths |

No file was reset, replaced wholesale, or treated as exclusively R5A-owned when it already contained user/R3/R4 work.

## 3. R4 CORS/report closure and tests

`backend-logic/server.js` now adds:

```js
exposedHeaders: ["Retry-After"]
```

to the existing shared `cors(...)` configuration. The change merges with and preserves:

- the current origin callback;
- the existing origin allowlist behavior;
- credential support;
- all existing request-header and method defaults.

The route-level rate-limit response remains responsible for setting `Retry-After`; CORS only makes that response header readable to cross-origin browser JavaScript.

Closure evidence:

- focused real-browser cross-origin Axios Retry-After case: **1/1 passed**;
- R4B DOM suite: **20/20 passed**;
- R4B visual/evidence suite: **34/34 passed**;
- combined R4B Playwright execution: **54/54 passed**.

The R4B report was consolidated to:

- bind the implementation to the actual instruction source, `docs/parking.md`;
- replace stale deferred language with the combined GREEN result;
- correct the Retry-After acceptance reference from an incorrect §96 citation to §39.4;
- record the CORS implementation and real-browser result;
- record the stale composer-state test expectation as an audit mismatch, not a runtime defect.

## 4. Sources read and conflict order

The governing conflict order used for R5A was:

1. the user-provided repository rules in `AGENTS.md`;
2. the R5A execution brief in `docs/parking3.md`;
3. locked architectural/security decisions and accepted phase contracts;
4. current source code, schema, indexes, grants, and RLS truth;
5. earlier phase reports and their evidence;
6. visual/specification prose where it did not conflict with runtime authority.

The mandatory source set was read before R5 edits, including:

- `AGENTS.md`;
- `docs/parking3.md`;
- Variant Context and Channel Hub blueprint material;
- `docs/DECISIONS.md`;
- the full project instruction packet;
- the decompressed source embedded behind the `docs/designSpecs.html` wrapper;
- total-recon and recon-evidence packets;
- production-security and preproduction-security reports;
- R0 through R4B implementation reports;
- R1 contracts and deterministic fixtures;
- current membership, subaccount, profile, presence, chat-authority, pin, resource, recipe-state, setup, and Command source;
- current SQL schema, indexes, grants, and RLS declarations;
- existing frontend scope/controller, Resource Core, account/profile, Command, visibility, and reconnect patterns.

When visual slots implied capabilities not present in product truth, current authority won. That is why R5A supplies no role-management controls, ban/delegation UI, generalized reference store, direct storage URLs, active dock, or resource-access approval action.

## 5. Complete system-ownership recon

### People

1. Canonical membership authority is the active Verse membership/subaccount model used by `GET /verses/:id/members`; the old list path was not safe as the pane's unbounded transport.
2. Dedicated profile authority remains the existing Verse account/profile path, including `GET /verses/:verseId/accounts/:subaccountId` and the `OPEN_CHANNEL_HUB_ACCOUNT` owner.
3. Safe non-self projection is display name, avatar availability, public identifier only when allowed by compiler policy, membership/role/presence, and a profile-open intent. Email, authentication identifiers, private metadata, and private profile fields are excluded.
4. Presence authority is `verse_chat_presence`, constrained to lanes the actor can read, with canonical room/channel binding, a 60-second window, and subaccount deduplication.
5. Display roles are only `owner`, `moderator`, and `member`. They are labels, not client-side capability grants.
6. R5A overlays bounded aggregation and adaptation above those owners; it does not replace membership or profile services.

### Material

7. Resource Core remains the only resource record, permission, visibility, and access owner.
8. Private-file attachment/storage state may influence whether deliberate access is available, but list projections never expose a storage path, bucket key, signed URL, or generic download URL.
9. Resource opening stays with existing Resource Core clients and `resourceOpenTarget`; R5A supplies a typed deliberate-open target, not a second resource viewer.
10. Placement authority is the current Verse/room/channel resource-link model. Only active, clean, scope-exact placements are projected. Channel archive/link cleanup behavior remains owned by Resource Core.

### Reference

11. Reference authority is the existing `verse_channel_pins` record and its message/note/rule target.
12. There is no current generalized Reference store. Resources remain Material, not Reference.
13. Read authority comes from the exact Verse/room/channel chat resolver and current message moderation truth.
14. The pane receives only pin identity/type, bounded title/excerpt, timestamp, availability/tombstone state, and an exact reference-open intent. It receives no author profile.

### Setup and Command

15. Setup completion truth is the owner setup-task state already returned by recipe state.
16. Required setup rows come from the active manifest's `firstRunTasks`, minus server-returned completions. The old `OPEN_OWNER_SETUP` surface is not revived.
17. The universal Command registry/panel remains the sole command owner, using `OPEN_COMMAND_PANEL`.
18. No role, ban, or delegation action exists in current Command authority, so none was invented.
19. Resource-access approval has no current approved owner. The control is absent/null; requests to unsupported authority remain unavailable rather than optimistic.

### Integration

20. New bounded projections were necessary because legacy member/pin reads were unbounded for this pane and naive resource joins would become N+1.
21. Existing indexes cover the new bounded predicates; no schema change is required.
22. The frontend has exactly three lazy pane owners—People, Material, Reference. Setup is derived from already-owned recipe state and does not create a fourth context request.
23. Recon found three contract mismatches and resolved them at the adapter boundary: old R1 People nesting versus the new flat bounded envelope, divergent presence shapes, and numeric-only Resource intent validation versus Resource Core UUIDs. Command remains its existing descriptor vocabulary.
24. No migration is needed.

## 6. Files changed and ownership classification

### New backend authority files

- `backend-logic/verseArch/channelHub/context/contextLimits.js`
- `backend-logic/verseArch/channelHub/context/contextErrors.js`
- `backend-logic/verseArch/channelHub/context/contextCursor.js`
- `backend-logic/verseArch/channelHub/context/contextSchemas.js`
- `backend-logic/verseArch/channelHub/context/contextModel.js`
- `backend-logic/verseArch/channelHub/context/contextService.js`
- `backend-logic/verseArch/channelHub/context/contextController.js`
- `backend-logic/verseArch/channelHub/context/contextRoutes.js`
- `backend-logic/verseArch/channelHub/context/setupControl.js`

### New backend proofs

- `backend-logic/tests/channelHubContextContracts.mjs`
- `backend-logic/tests/channelHubContextPgProof.mjs`

### New frontend authority/adaptation files

- `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextContract.js`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextTransport.js`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextController.js`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/contextControlAdapter.js`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/useContextSystems.js`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/index.js`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/__tests__/contextSystems.contract.mjs`
- `rora-frontend/src/blocks/features/channel-hub/runtime/context/__tests__/contextIsolation.contract.mjs`
- `rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js`

### Narrow tracked modifications

- `backend-logic/server.js`: shared CORS exposure only.
- `backend-logic/verseArch/verseController.js`: Context router import and mount only; pre-existing R4 send/attachment hunks remain separately owned.
- `backend-logic/verseArch/verseService.js`: owner setup descriptor and owner-only setup-task read only; pre-existing attachment projection hunks remain separately owned.
- `rora-frontend/src/blocks/features/channel-hub/contracts/adapterContracts.js`: preserve positive numeric Resource IDs and additionally accept canonical UUID Resource IDs.

### Report/test evidence updates

- R4B report: prerequisite consolidation.
- `switchboardViewModel.contract.mjs`: test-only stale R4 expectation correction.
- this R5A report.

No unrelated backend function was changed.

## 7. Final request, route, and controller topology

The new authenticated routes are mounted below the existing `/verses` controller:

| Method and path | Scope | Owner |
|---|---|---|
| `GET /verses/:id/channel-hub/context/people?limit&cursor` | actor + Verse | Context service delegating to Config, membership, profile policy, and presence |
| `GET /verses/:id/channel-hub/context/material?roomId&channelId&limit&cursor` | actor + Verse + exact room/channel | Context service delegating to Config, chat authority, and Resource Core |
| `GET /verses/:id/channel-hub/context/references?roomId&channelId&limit&cursor` | actor + Verse + exact room/channel | Context service delegating to Config, chat authority, pins, messages, and moderation |

All three routes:

- require the existing authenticated actor;
- are declared `auth_only`;
- use the existing keyed rate-limit utility;
- share a per-user 120 requests/minute bound;
- return `Retry-After: 60` on 429;
- validate positive integer path/scope values;
- return private, non-cacheable responses;
- use structured logger utilities for unexpected failure;
- preserve existing route/service signatures outside the new module.

Server topology:

```text
Express route
  -> requireAuth
  -> shared keyed rate limiter
  -> strict context request parser
  -> Context Systems service
       -> Config Provider recipe projection
       -> membership/chat authority
       -> concern-specific existing owner
  -> strict Zod response projection
```

Frontend topology:

```text
useChannelHubContextSystems
  -> one createChannelHubContextController instance
       -> one context transport
            -> People | Material | Reference endpoint
       -> strict payload parser
       -> pane-specific presentation adapter
```

There is no live presentation mount in R5A.

## 8. People authority, schema, and presence-dedup design

People is a Verse-scoped, cursor-paginated membership projection.

Envelope fields include:

- version/kind;
- Verse ID;
- server generation timestamp;
- presence window seconds;
- exact membership count;
- active-presence count;
- up to 50 members;
- opaque next cursor.

Each member includes only:

- membership ID and subaccount ID;
- safe display name;
- `avatarAvailable` boolean, never a direct avatar/storage URL;
- optional public identifier only when policy permits;
- `owner`, `moderator`, or `member`;
- active/inactive membership state;
- `isSelf`;
- active/offline presence state, last-seen time, and expiry;
- an existing-account availability descriptor and typed profile intent.

The service first proves:

- the Verse exists and has an active recipe instance;
- the recipe projection is known;
- the actor is an active Verse member;
- the room/channel set is within configured caps;
- private-room membership is applied before presence is considered.

Presence is selected only from readable lanes, resolved through canonical bindings, cut at the 60-second server window, and deduplicated by subaccount using the newest eligible timestamp. A member active in several readable channels counts once. A presence row in an unreadable private room, another Verse, an unbound lane, or beyond the window does not count.

Server expiry is authoritative at projection time. Client expiry independently downgrades stale active rows using `presenceExpiresAt`, so an open pane cannot show indefinite presence without a refresh.

## 9. Profile projection continuity

R5A deliberately does not fetch or embed full profiles in People.

Continuity is:

```text
People member
  -> typed OPEN_PROFILE intent with Verse + subaccount
  -> context control adapter
  -> OPEN_CHANNEL_HUB_ACCOUNT
  -> existing account/profile owner and serializer
```

The list projection is safe even before profile opening:

- no email;
- no user/auth ID;
- no birthday/contact data;
- no private metadata;
- no storage key or avatar URL;
- no cross-Verse profile lookup;
- no client inference that a display role authorizes profile access.

The existing profile endpoint remains responsible for self-versus-other detail, compiler policy, membership proof, denial, and response serialization.

## 10. Material and Resource Core design

Material is an exact room/channel placement projection over Resource Core.

The service:

1. validates the active recipe through Config Provider;
2. resolves the exact chat scope and actor read authority;
3. reads bounded room and channel resource-link batches;
4. batch-fetches the referenced Resource Core records;
5. applies Resource Core permission/visibility truth using the actor's authoritative role;
6. emits only active, clean, currently visible placements.

The response contains safe resource identity and presentation:

- UUID Resource ID;
- kind, title, and bounded summary;
- safe media classification;
- room/channel placement;
- visibility;
- access state;
- a `resource_core` owner marker;
- a deliberate access/file-availability signal;
- a typed Resource Core open intent.

The response explicitly excludes:

- public or signed URLs;
- bucket names;
- object/storage paths;
- attachment staging tokens;
- raw access-policy internals;
- any generic “approve access” action.

The existing Resource Core client and `resourceOpenTarget` remain the deliberate-open owner. The frontend adapter intentionally strips access mechanics from the card presentation while preserving the typed owner target for dispatch.

## 11. Reference and pin authoritative design

Reference is a pins-only projection for the exact readable channel.

Supported reference types are the types the pin source actually owns:

- message;
- note;
- rule.

The service validates exact chat scope and reads:

- a bounded pin batch;
- one bounded batch of referenced messages;
- one bounded batch of moderation state.

It does not fetch authors. A valid response includes pin/reference ID, type, bounded title/excerpt, pin timestamp, availability, and exact reference-open intent.

If a message target is missing, moderated, deleted, cross-scope, or otherwise unavailable, the projection emits an authorless restricted tombstone. It does not leak the original message body, sender, moderation reason, hidden status details, or foreign-scope target.

Resources are not coerced into Reference, and no generalized Reference database was created.

## 12. Setup/Command adapter and unsupported-action posture

Recipe state now emits `setup_control` only when server-resolved owner authority is true:

```text
status: available
owner: command_panel
intent: OPEN_COMMAND_PANEL { initialSection: setup }
```

Non-owners receive no setup descriptor and do not trigger the setup-task read. The frontend does not derive owner authority from a display role.

The pure setup adapter combines:

- the server's setup control descriptor;
- the active manifest's `firstRunTasks`;
- server-returned completed setup tasks.

It returns only unresolved tasks and maps the action to the existing universal Command panel. A fully resolved manifest has an empty unresolved set. Missing, denied, deferred, or malformed authority stays unavailable and has no actionable dispatch.

The old owner-setup surface remains unmounted. Role assignment, bans, delegation, and Resource access approval remain unsupported. `CHANNEL_HUB_ACCESS_APPROVAL_CONTROL` is explicitly `null`.

## 13. Frontend lazy context-controller lifecycle

There is one reusable controller for all three panes, with independent pane state.

Its scope key includes:

- authenticated actor identity;
- Verse ID;
- room ID;
- channel ID;
- presentation identity.

Lifecycle:

1. construction performs zero network requests;
2. `open(pane)` lazily loads only that pane;
3. a pane may have at most one active request;
4. duplicate opens coalesce onto the active promise;
5. `append(pane)` uses only the server's opaque next cursor;
6. `refresh(pane)` replaces the current page generation;
7. scope change aborts active work, advances generation, and clears all prior data/errors/cursors;
8. a late result from an old generation cannot publish;
9. closing a pane does not create polling;
10. visibility/reconnect refresh only panes already loaded and only when stale;
11. same-scope data is fresh for 30 seconds;
12. there is no retry loop or timer-driven hot polling;
13. cache is controller memory only.

Permanent scope/permission denials clear stale data. A transient refresh failure may keep known same-scope data with an explicit stale/error state, never substitute a previous actor or Verse.

## 14. Cursor, freshness, error, and control-truth mapping

### Cursor

The server cursor is versioned base64url data containing only:

- cursor version;
- pane kind;
- Verse ID;
- exact scope;
- bounded anchor.

It is strict, canonical, limited to 1,024 characters, and rejected if kind, Verse, room, or channel differs from the request. The client treats it as opaque and never constructs or decodes it.

### Freshness

- Server response includes `generatedAt`.
- Presence includes a server window and per-member expiry.
- Client pane freshness default is 30 seconds.
- Visibility/reconnect refresh is stale-only and loaded-pane-only.
- Presence defensively expires in the client even before transport refresh.

### Error mapping

| HTTP/status | Meaning | Client posture |
|---|---|---|
| 400 | invalid request/cursor/scope | explicit error, no retry loop |
| 401 | authentication absent/expired | permanent denial for current scope |
| 403 | actor cannot read target | clear pane data and show unavailable |
| 404 | Verse/room/channel unavailable | clear pane data |
| 409 | active recipe/authority prerequisite unavailable | unavailable, no optimistic fallback |
| 429 | bounded rate limit | expose parsed Retry-After; no hot retry |
| 503 | cap exceeded, dependency unavailable, or malformed projection | stale-safe transient state where same-scope data exists |

Frontend schema failure maps to a typed `CHANNEL_HUB_CONTEXT_CONTRACT_INVALID`/unavailable transport error. The server logs unexpected errors with the existing structured logger and returns calm typed responses.

### Control truth

Controls are available only when server/owner truth explicitly supplies them. Missing, unavailable, denied, or deferred controls do not become clickable because a card happens to render.

## 15. Fixed request and query-call ledger

Bounds are independent of fixture cardinality within the accepted caps.

| Concern | Page/cap | New aggregate projection calls |
|---|---:|---:|
| People page | default 40, max 50 | 11 Context model calls |
| Material page | default 40, max 50 | 3 concern-data calls: two exact-scope placement reads + one batch Resource read |
| Reference page | default 40, max 50 | 3 concern-data calls: pins + referenced messages + moderation |

People's 11 model calls are:

1. Verse;
2. actor membership;
3. bounded rooms;
4. bounded channels;
5. actor private-room memberships;
6. exact membership count;
7. cursor-bounded membership page;
8. page subaccounts;
9. bounded active presence;
10. bounded presence bindings;
11. subaccounts required for presence resolution.

Config Provider contributes its existing fixed projection reads; in the service harness, People is 12 logical dependency calls including the Config runtime projection. Physical Config reads remain fixed rather than scaling with member count.

Material and Reference likewise add three concern-data reads above the existing fixed Config and exact chat-authority chain. They contain no per-card query.

Caps:

- rooms: 50;
- channels: 500;
- presence/binding scan: 1,000;
- placements per exact scope: 500;
- pin scan: 500;
- response page: 50.

An overflow sentinel is treated as capacity/unavailable, not silently truncated authority. The frontend issues zero unopened requests and allows one active request per pane.

## 16. Production-shaped fixture and plan/index evidence

Backend service fixtures contain:

- 2 independent Verses;
- 200 memberships and 200 subaccounts;
- active, stale, duplicated, unbound, private-lane, and foreign-Verse presence;
- 100 Resource links/records per tested scope;
- 100 pins/messages;
- clean, restricted, missing, moderated, private, and cross-scope negatives.

The disposable real-PostgreSQL proof seeds the same order of cardinality and verifies:

- People remains fixed at 11 aggregate data queries for both a 1-row and a 40-row page;
- Material projection remains 3 concern-data queries;
- Reference projection remains 3 concern-data queries;
- two Verses do not cross-contaminate;
- foreign Resource and presence rows do not leak;
- missing/restricted pin targets tombstone safely;
- all proof tables have zero mutations during read execution.

Existing index evidence was checked in two ways:

1. disposable PostgreSQL query plans confirmed indexed access for the actual bounded predicates;
2. an approved `BEGIN READ ONLY` live system-catalog query confirmed the relevant deployed index families, including:
   - channel/Verse/pkey/unique pin indexes;
   - `vcp_room_lastseen_idx` for presence;
   - membership Verse/user/status/unique/pkey indexes;
   - Verse-resource-link scope indexes;
   - Resource status/visibility/moderation/pkey indexes;
   - subaccount Verse/user/unique/pkey indexes;
   - channel-message pkey/channel indexes.

The live check read catalog metadata only, read no application records, performed no explain-analyze against user data, and rolled back.

## 17. Migration/no-migration decision

Decision: **no migration**.

Reasoning:

- all required source tables and relationships already exist;
- relevant lookup and scope indexes already exist;
- the PG proof demonstrates bounded plans with current predicates;
- no new column, table, function, trigger, RLS policy, grant, or persisted cache is required;
- R5A introduces read adaptation and server/controller code, not a durable data-model change.

No migration file was created, and no SQL was applied to production.

## 18. Security, privacy, and adversarial matrix

| Case | Expected result | Proof result |
|---|---|---|
| unauthenticated request | existing auth rejection | passed route contract/regression |
| nonmember requests People | 403 typed denial | passed |
| nonmember requests scoped pane | chat-authority denial | passed |
| unknown/missing active recipe | 409 unavailable | passed |
| invalid or cross-scope cursor | 400 invalid cursor | passed |
| overlong cursor/anchor | 400 invalid request | passed |
| room/channel mismatch | target/scope denial | passed |
| foreign Verse membership/presence | omitted | passed |
| unreadable private-lane presence | omitted | passed |
| duplicate presence across lanes | one newest member state | passed |
| expired presence | offline on server/client | passed |
| profile private/auth fields | never projected | passed |
| direct avatar/storage URL | rejected/omitted | passed |
| private Resource URL/path/key | rejected/omitted | passed |
| unauthorized Resource | omitted/unavailable | passed |
| cross-scope Resource link | omitted | passed |
| cross-scope/missing/deleted/moderated pin target | restricted authorless tombstone | passed |
| pin author identity | never fetched/projected | passed |
| unsupported access approval | absent/null | passed |
| non-owner setup | no descriptor and no setup-task read | passed |
| client role spoof | cannot create setup authority | passed |
| cap overflow | explicit 503 capacity error | passed |
| schema drift/private unexpected field | strict contract failure | passed |
| actor/Verse/presentation scope race | old generation suppressed | passed |

Existing moderation, privilege, attachment, reliable-send, and account/profile security suites remained green.

## 19. Pure, backend, frontend, and PostgreSQL tests

### R5A-specific

- `channelHubContextContracts.mjs`: **10/10 passed**.
- `channelHubContextPgProof.mjs`: **24/24 passed**.
- frontend `contextSystems.contract.mjs`: **8/8 passed**.
- frontend `contextIsolation.contract.mjs`: **passed**.

The R5A tests cover strict parsing, safe schemas, cursors, fixed-call ledgers, presence dedup/expiry, private-scope filtering, Resource Core adaptation, reference tombstones, controller error behavior, setup authority, route declaration/rate limiting, lazy requests, coalescing, abort/generation races, stale refresh, intents, fixtures, bundle isolation, and zero database mutation.

On the final rerun, the embedded PostgreSQL process was initially blocked from opening its temporary localhost socket by the filesystem/process sandbox. The identical proof was rerun with the required local-process permission and passed 24/24. This was an execution-environment restriction, not a database or product failure.

### R4 prerequisite

- focused cross-origin Axios Retry-After browser case: **1/1 passed**.
- combined R4B Playwright: **54/54 passed**.

### Adjacent owner contracts

- universal Command provider/registry: **153/153 passed**.
- Channel Resources frontend contract: **15/15 passed**.
- Verse Resources frontend contract: **34/34 passed**.
- Verse Resource reporting frontend contract: **29/29 passed**.

One initial operator invocation used a guessed, nonexistent `src/verse-resources/...` test path. Repository discovery identified the authoritative test at `src/commands/__tests__/verseResources.contract.mjs`, which then passed 34/34. This was a command-path correction, not a product failure.

## 20. Full regression, lint, syntax, and build results

Backend regression results:

- Channel Hub wall read model: **16/16 contract**, **22 PG assertions**, fixed 11-query proof.
- reliable send: **14/14 service**, **5/5 handler**, **40 PG assertions**.
- private attachment lifecycle: **12/12 contract**, **32 PG assertions**.
- Channel Hub security authority: **14/14 contract**, **5/5 PG/direct denial groups**.
- Switchboard adapter: **14/14**.
- account manifest: **10/10**.
- account serialization: **24/24**.
- account patch: **11/11**.
- presentation selection: **17/17**.
- R1B schema: **11/11**.
- account-route, authority-handler, member-moderation, privilege-route, and privilege-stress Vitest set: **5 files, 136/136**.
- Verse Resources backend contract: **125/125**.
- Verse Resources end-to-end: **1/1**.
- private Resource storage: **27/27**.
- Resource moderation: **23/23**.
- Resource cleanup: **12/12**.
- Resource worker health: **8/8**.
- backend `npm run check:syntax`: **passed**.

Frontend regression results:

- all Channel Hub `*.mjs` contract/controller/isolation suites: **passed** after the one stale test-audit correction described below;
- R4 send and attachment frontend contracts: **passed**;
- targeted ESLint over new/modified Context Systems paths: **passed**;
- Vite production build: **passed**, 2,155 modules transformed;
- production bundle isolation proof after build: **passed**.

Audit mismatch corrected:

- `switchboardViewModel.contract.mjs` still asserted a pre-R4 flat `composerState` shape;
- current accepted R4 runtime returns `{ composer, actions }`;
- only those stale expectations were updated;
- the suite then passed **27/27**;
- no Switchboard runtime source changed for this correction.

Non-blocking pre-existing build warnings:

- CSS parse warnings in `src/verse-reader.css` caused by existing comment text containing `--rora-bg-*/--rora-font-*`;
- existing large-chunk size warnings.

These warnings are outside R5A ownership and did not affect build success or Context Systems isolation.

Whitespace/diff checks over R5A-owned paths passed.

## 21. Source, bundle, and nonactivation proof

R5A is source-present but presentation-inactive.

Proofs assert:

- `Verse.jsx` does not import or mount the Context Systems entrypoint;
- the production Channel Hub runtime barrel does not export it;
- People, Material, and Reference props remain absent/null at the current live presentation boundary;
- no live component invokes a Context Systems endpoint;
- fixtures are not imported by production runtime source;
- the controller contains no local/session storage and no client role inference;
- the Vite production bundle does not contain the Context Systems endpoint strings;
- the Vite production bundle does not contain the deterministic fixture marker.

The dedicated `runtime/context/index.js` entrypoint exists solely for R5B's sanctioned mount. There is no feature flag, hidden mount, eager fetch, or dormant network side effect.

## 22. Deterministic R5B fixture catalog

`contextScenes.js` provides:

- two distinct Verses;
- 100 People records per Verse, 200 total;
- multiple People pages and opaque cursors;
- 0/1/many active-presence cases;
- duplicated-presence evidence proving deduplication;
- stale/expired presence cases;
- owner/moderator/member display roles;
- narrow profile intent/availability cases;
- 100 Material records per Verse/scope;
- public, private, deliberate-access, unavailable, and foreign-scope Resource negatives;
- no direct signed/private Resource URL;
- 100 Reference records per Verse/channel;
- message/note/rule pins;
- restricted/missing/moderated reference tombstones;
- no author projection;
- setup manifest plus unresolved-task, fully resolved, member-hidden, unavailable, and deferred cases;
- unsupported access approval as `null`;
- loading, empty, loaded, stale, transient error, and permanent denial pane states;
- desktop/tablet/phone presentation-case metadata for R5B.

The fixtures are deterministic, test-only, parser-valid, and excluded from production source/bundles.

## 23. Deviations and bounded decisions

No architectural deviation from the R5A brief was required.

Bounded implementation decisions:

- People uses a flat strict envelope instead of preserving R1's prototype nesting; adapters provide the accepted R5 presentation shape.
- Presence window is 60 seconds and client freshness is 30 seconds, both explicit constants.
- Cursor anchors are membership/pin/placement ordering anchors inside a strictly validated opaque envelope, not offset pagination.
- Capacity sentinels fail closed rather than silently truncating the authority set.
- Resource intent validation now accepts canonical UUIDs while retaining existing positive numeric IDs for contract continuity.
- Reference is pins-only because no generalized source exists.
- Setup remains part of recipe state rather than becoming a fourth endpoint.
- The live index check was catalog-only and transaction-level read-only; no production row or authenticated product session was used.

Audit mismatches, not implementation deviations:

- stale R4 composer-state test expectations;
- pre-existing CSS comment parsing warnings;
- one initially guessed Resource test path.

## 24. Findings by severity

### Critical

None open.

### High

None open.

### Medium

None open within R5A.

### Low

- Existing `verse-reader.css` comment text generates build parse warnings. Deferred as unrelated presentation/CSS ownership.
- Existing bundle-size warnings remain. Deferred to normal frontend performance work.
- Current Context projection caps intentionally return 503 if a Verse exceeds the complete authority scan bounds. This is safe but should be monitored before future very-large-Verse rollout.

### Fixed

- Retry-After was not browser-readable cross-origin.
- legacy data paths were not suitable as bounded pane aggregates.
- Resource intent validation rejected canonical Resource Core UUIDs.
- setup tasks could be read for non-owner recipe-state callers.
- stale R4 test expectations disagreed with the accepted runtime envelope.

### Audit mismatch

- R4B report source/citation/deferred wording and the stale Switchboard test shape were evidence/test drift, not live runtime regressions.

## 25. Residual risks and deferred continuity

Deliberately deferred to R5B or later:

- no People/Material/Reference presentation mount;
- no responsive sheet/layout implementation;
- no focus trap, Escape behavior, or trigger-focus restoration for the unmounted pane;
- no active dock;
- no role, ban, delegation, or access-approval UI;
- no generalized Reference system;
- no full profile embedded in People;
- no Resource URL embedded in Material;
- no production canary or authenticated production UI verification;
- no production metrics/alerting specifically for Context Systems because the endpoints are not consumed yet.

Operational residual:

- the complete-room/channel/presence bounds are intentionally conservative and fail closed;
- visibility/reconnect refresh depends on R5B calling the supplied lifecycle hook in the mounted presentation;
- the controller is memory-only, so a full page reload refetches an opened pane;
- R5B must preserve exact actor/Verse/room/channel/presentation scope when integrating with navigation transitions.

No residual item weakens current live behavior because the new frontend path is inactive.

## 26. Exact R5B handoff

### Imports and controller lifecycle

Import only from:

```js
import {
  useChannelHubContextSystems,
  adaptSetupControl,
  mapContextIntentToOwner,
} from "./runtime/context/index.js";
```

Instantiate the hook once at the Channel Hub presentation owner with:

- actor ID;
- Verse ID;
- current room ID;
- current channel ID;
- presentation identity.

The hook uses the existing shared Axios transport internally; R5B must not add a second transport owner.

Use:

- `controller.open("people" | "material" | "reference")` on explicit pane open;
- `controller.close()` on close;
- `controller.append(pane)` only when `nextCursor` is present;
- `controller.refresh(pane)` for explicit retry/refresh;
- hook-provided visibility/reconnect lifecycle for stale loaded panes.

Do not fetch on Channel Hub mount. Do not create one controller per component or one request owner per card.

### Pane envelopes

Read pane state from the hook/controller snapshot. Each pane exposes `state`, `data`, `presentation`, `nextCursor`, `inFlight`, `loadedAt`, `generatedAt`, and `error`. Render these states distinctly:

- idle/unopened;
- loading with no data;
- loaded;
- empty;
- appending;
- stale data during transient refresh failure;
- permanent unavailable/denied with no stale content.

Use `.presentation` for visual rows. Use the parsed `.data` only to retrieve the matching server-issued typed intent/authority descriptor for dispatch.

### Typed intents and owners

- People profile -> `mapContextIntentToOwner` -> `OPEN_CHANNEL_HUB_ACCOUNT`.
- Material Resource -> existing Resource Core deliberate-open client/`resourceOpenTarget`; never navigate a projected URL.
- Reference -> existing pinned/reference presentation owner using exact Verse/room/channel/reference target.
- Setup/Command -> `adaptSetupControl({ verseId, recipeState, manifest })` -> `OPEN_COMMAND_PANEL` with setup section.
- Universal Command launcher -> existing `OPEN_COMMAND_PANEL`.
- Access approval -> no control.

Do not dispatch raw arbitrary payloads or infer authority from role labels.

### Loading, empty, stale, and error states

- opening one pane must not load another;
- skeleton/loading belongs only to the opened pane;
- empty membership/material/reference has a concern-specific empty state;
- transient error with same-scope data must visibly mark stale/retry;
- 401/403/404/409 clears prior content and renders unavailable;
- 429 may show the transport-provided retry delay but must not schedule a hot loop;
- cap/503 must say unavailable/retry, not “empty.”

### Responsive and focus expectations

- desktop: context pane may occupy the sanctioned contextual region without covering the wall/composer owner;
- tablet: preserve Switchboard hierarchy and explicit close;
- phone: use a single modal/sheet owner with focus containment;
- Escape closes the top context surface;
- closing restores focus to the exact trigger;
- pane tabs/buttons expose selected/expanded state;
- loading/error announcements remain polite and do not steal focus;
- row actions remain keyboard reachable.

### Fixture scenes

Mount against `CHANNEL_HUB_CONTEXT_SCENES` for:

- both Verses;
- 0/1/many/deduplicated/stale People;
- 100-row pagination;
- Material public/private/unavailable;
- Reference valid/restricted/missing;
- setup unresolved/resolved/member/unavailable/deferred;
- every pane state;
- desktop/tablet/phone.

Fixtures remain test/harness-only.

### Forbidden duplication

R5B must not:

- create a second People/member/profile service;
- query presence directly from components;
- create a Resource viewer, signed-URL cache, or access policy;
- create a generalized Reference store;
- create a second setup endpoint/workflow;
- create another Command registry/panel;
- infer owner/moderator capability from display role;
- decode/build cursors;
- add local/session-storage context cache;
- add polling or interval refresh;
- expose fixtures in production;
- export/mount the entrypoint anywhere beyond the sanctioned R5B presentation owner.

### Exact regression floor

At minimum rerun:

1. both R5A backend tests;
2. both R5A frontend context tests;
3. all Channel Hub frontend `*.mjs` contract/controller/isolation tests;
4. account/profile manifest, serialization, patch, and route/security tests;
5. Config/presentation selection tests;
6. wall read-model contract and PG proof;
7. reliable-send service/handler/PG proofs;
8. attachment lifecycle/private storage/PG proofs;
9. Channel Hub security authority contract and PG proof;
10. Verse Resource backend, private-storage, moderation, cleanup, worker, frontend, and reporting contracts;
11. Command registry/provider contract;
12. backend syntax;
13. targeted frontend lint;
14. production build;
15. source/bundle isolation test, updated only for the sanctioned R5B mount;
16. R4B DOM/visual Playwright floor plus new R5B desktop/tablet/phone/focus/privacy evidence.

R5B may change presentation craft, not these authority envelopes or owners.

## 27. Future production prerequisites without execution

Before later production activation:

1. complete R5B presentation mounting and its responsive/focus evidence;
2. rerun the exact regression floor above from a clean test process;
3. perform a staging or approved canary browser check with real member/nonmember/private-room roles;
4. verify cross-origin 429 remains browser-readable at the deployed edge/proxy;
5. confirm production index drift has not occurred;
6. observe endpoint latency/query counts at representative small and large Verse sizes;
7. set operational thresholds for cap-exceeded and dependency-unavailable responses;
8. confirm no CDN/service-worker layer caches private Context responses;
9. obtain the normal deployment/rollback approval.

None of these production steps was executed in R5A.

## 28. Rollback and removal posture

R5A is additive and can be removed without a database rollback.

A bounded removal would:

1. remove the Context router import/mount from `verseController.js`;
2. remove `backend-logic/verseArch/channelHub/context/**`;
3. remove the setup descriptor import/emission and restore the prior setup-task condition only if the setup authority change itself is intentionally rolled back;
4. remove frontend `runtime/context/**` and `contextScenes.js`;
5. remove the two R5A backend proofs and this report;
6. revert only the UUID Resource-intent adapter hunk if Resource Core UUID dispatch is abandoned.

Do not remove or revert the pre-existing R3/R4 send, attachment, Switchboard, or user-owned dirty work when rolling back R5A.

The shared CORS `Retry-After` exposure is an independent R4 correctness fix and should remain even if R5A Context Systems are removed.

There is no migration, stored cache, provisioned resource, feature flag, or production data to roll back.

## 29. No-commit, no-push, no-deploy, and no-production statement

Confirmed:

- no commit created;
- no branch created or changed;
- no push;
- no pull request;
- no deployment;
- no production feature-flag/config change;
- no production provisioning;
- no production database mutation;
- no production SQL migration;
- no authenticated production UI/session action;
- no R5B presentation work begun.

The only live-environment contact was the explicitly approved, read-only system-catalog index reconnaissance described in §16. It ran inside `BEGIN READ ONLY`, read no application rows, and rolled back.

## 30. R5A gate recommendation

Recommendation: **GREEN — accept R5A and hand off to R5B presentation mounting/polish.**

Every applicable R5A exit gate is satisfied:

- R4 prerequisite closed and consolidated;
- ownership reconnaissance complete;
- authoritative sources reused;
- contracts strict and privacy-safe;
- reads lazy, bounded, paginated, and scope-exact;
- query counts fixed and PostgreSQL/index evidence green;
- setup and Command ownership consolidated;
- unsupported actions absent;
- frontend controller isolated and nonactivated;
- deterministic R5B fixtures complete;
- regression, security, syntax, lint, build, and browser proof green;
- no migration or production mutation;
- exact R5B integration boundary documented.

Stop boundary observed: this report completes R5A; R5B has not begun.
