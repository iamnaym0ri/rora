# Private Data Plane — Realtime Mechanical Migration Report

Date: 2026-08-30
Scope: repository and local-test realtime mechanical migration only
Verdict: **GREEN for the assigned mechanical phase**; production/private-network cutover remains intentionally out of scope.

## Executive Summary

The ten frozen product realtime flows now converge on the Rora SSE gateway adapter. Six new backend emitter invocation sites cover the seven assigned durable outcomes, seven frontend subscription call sites account for all ten semantic flows, and all doorbell consumers reread their existing authoritative HTTP surfaces. Main thread insert remains the sole content-carrying flow.

The browser product runtime now has zero Supabase Realtime call sites, zero Supabase client instances, zero frontend Supabase env requirements, and zero frontend Supabase packages. The product token bridge and Supabase config-broadcast transport were retired. The backend Supabase client and the infrastructure Realtime canary remain by design.

The production build passed a new hard-failing bundle invariant across 65 text assets / 6,327,233 bytes with zero forbidden findings. A real local Chromium capture observed only cookie-authenticated Rora SSE/subscription requests, zero provider data-plane requests, zero provider WebSockets, and a successful simulated cross-instance `409` recovery.

No database migration, production flag change, DNS change, Tailscale change, Supavisor change, or production cutover was performed.

| Required quantitative result | Result |
|---|---:|
| New backend emitter invocation sites | **6** |
| Assigned durable outcomes covered | **7** (friend, Verse activity, legacy chat, presence, Main edit, delete, read marker) |
| Frontend subscription call sites migrated | **7** |
| Semantic flows accounted for | **10 / 10** |
| Old browser Supabase channel sites remaining | **0** (9 retired) |
| Browser Supabase client instances remaining | **0** (1 retired) |
| Frontend Supabase env assignments remaining | **0** |
| Frontend Supabase packages remaining | **0** |
| Containment score | **14 / 14** |
| Built-bundle forbidden findings | **0** across 65 text assets |
| Browser direct Supabase Realtime connections | **0 observed** in the local browser proof |
| Browser direct Rora-owned Storage connections | **0 observed** in the realtime harness; authenticated media-surface proof is **ENVIRONMENT BLOCKED** |
| Focused contract assertions passed | **160** plus build, bundle, browser-network, syntax, and targeted-lint gates |

## Program State Consumed

This phase consumed the frozen state and boundaries from:

- `docs/reports/infrastructure/private-data-plane-recon.md`;
- `docs/reports/infrastructure/private-data-plane-service-topology-report.md`;
- `docs/reports/infrastructure/private-data-plane-realtime-gateway-report.md`;
- `docs/reports/infrastructure/private-data-plane-media-mechanical-migration-report.md`.

The consumed realtime gateway state was GREEN: 29/29 offline contract checks, 17/17 prior self-hosted live checks, and the frozen SSE/session/topic/authorization contract. The prior media mechanical state was also GREEN. This implementation did not reinterpret those contracts.

## Coordination With Opus

Work was separated into parallel, non-overlapping lanes:

- backend emitter/containment implementation;
- frontend flow inventory and frozen API mapping;
- cleanup/bundle/network inventory;
- primary frontend migration, legacy cleanup, verification, and reporting.

Opus-owned boundaries were preserved:

- the out-of-process connector authority/bridge was not redesigned;
- `backend-logic/realtimeArch/*` was not redesigned;
- the SSE/session/topic protocol was not changed;
- connector topology, Supavisor, service identities, Redis topology, Tailscale, and private DNS remain outside this phase.

The existing connector bridge already emits `emitProfileActivityChanged(userId)` after its internal authority check. No duplicate application emitter was added.

## Frozen Contract Compliance

The browser still uses the frozen exports from `rora-frontend/src/main/lib/roraRealtimeAdapter.js`:

- `subscribeToInbox`;
- `subscribeToMessageSignals`;
- `subscribeToProfileActivity`;
- `subscribeToThreadInserts`;
- `subscribeToVerseChat`;
- `subscribeToVersePresence`;
- `subscribeToVerseConfig`;
- `closeRealtime`.

No consumer imports `roraRealtimeClient.js` directly and no consumer constructs topic strings. The transport remains one `EventSource` stream per tab, ordinary session cookie authentication, CSRF-protected subscription POSTs, full-set topic replacement, resync-on-connect/reconnect, and no browser bearer/API-key credential.

`roraRealtimeClient.js` was not changed. The adapter contract was not redesigned; the only adapter edit was a semantic no-op acknowledging the retained legacy `onDelete` option while edits/deletes continue to converge through the frozen `onUpdate` HTTP-reread doorbell.

## Backend Emitter Migration

| Durable seam | Frozen event | Result |
|---|---|---|
| `friendActivityModel.insertFanout` | `emitProfileActivityChanged(friend_user_id)` | Emits once per recipient only after the atomic batch succeeds; emits none after insert failure. |
| `verseActivityModel.insertEvent` | `emitProfileActivityChanged(userId)` | Emits for the acting account only after the durable row exists. |
| `verseService.sendChatMessage` | `emitVerseChatChanged({ verseId, roomId, channelId })` | Legacy writer only, after the durable write, using already-resolved numeric coordinates. Reliable Channel Hub replay remains separate and non-duplicating. |
| `verseService.heartbeatChatPresence` | `emitVersePresenceChanged({ verseId, roomId, channelId })` | Emits after authority resolution and durable heartbeat upsert. |
| `messagingModel.mutateOwnedMessage` | `emitMainThreadChanged({ threadId })` | Emits only for successful `updated` and `deleted` outcomes. |
| `messagingModel.markThreadRead` | `emitMainThreadChanged({ threadId })` | Emits only when a durable read marker is returned. |

Main insert content emission, Look Into doorbells, inbox, unread, config, and reliable Channel Hub emitters remain intact. Nothing awaits a realtime emitter, and notification failure cannot fail a committed product write.

## Frontend Flow Migration

Seven subscription sites were migrated:

1. `main/inbox/useMainInbox.js`;
2. `main/messages/useMessagesUnread.js`;
3. `main/messages/MessagesSection.jsx` (Main + Look Into);
4. `main/profileActivity/hooks/useProfileActivityRealtime.js` (friend + connector + Verse activity);
5. `blocks/features/chatBlock.jsx`;
6. `blocks/features/chatroomMembersBlock.jsx`;
7. `verses/configInvalidation/verseConfigInvalidationAdapter.js`.

Profile activity intentionally no longer appends provider row payloads. A single content-free doorbell debounces authoritative profile and connector reads. Config subscription setup no longer fetches a browser capability token; owner authorization is server-side, while the existing capability HTTP read remains the authoritative revision source after successful reload and for owner mutation verification.

## Per-Flow Parity Matrix

| # | Flow | Gateway API / emitter | Authoritative reconciliation | Poll/degradation state | Result |
|---:|---|---|---|---|---|
| 1 | Inbox | `subscribeToInbox`; existing inbox emitter | `/rora/main/inbox/unread-count`, visible `/rora/main/inbox` list | 60s badge + 25s open-list floors retained | **FIXED / GREEN** |
| 2 | Messages unread | `subscribeToMessageSignals`; existing unread emitter | `/rora/main/messages/unread-summary` | 90s floor retained | **FIXED / GREEN** |
| 3 | Main thread | `subscribeToThreadInserts`; Main insert content + changed doorbell | insert dedupe/cursor for content; `loadThread` + `refreshThreads` for changes/resync | active/list/background loops retained | **FIXED / GREEN** |
| 4 | Look Into thread | `subscribeToThreadInserts(mode="lookInto")`; existing doorbell | cursor thread reread + Look Into summary reread | recipe-native discussions stay polling-only; shared floors retained | **FIXED / GREEN** |
| 5 | Friend activity | shared `subscribeToProfileActivity`; new fanout emitter | `/rora/main/profile/:id/activity` | 30s profile floor retained | **FIXED / GREEN** |
| 6 | Connector activity | shared `subscribeToProfileActivity`; Opus connector bridge | `/rora/main/connectors/activity` through `connector.refresh()` | initial + 30s connector reconciliation retained/strengthened | **FIXED / GREEN** |
| 7 | Verse activity | shared `subscribeToProfileActivity`; new Verse activity emitter | `/rora/main/profile/:id/activity` | 30s profile floor retained | **FIXED / GREEN** |
| 8 | Verse chat | `subscribeToVerseChat`; reliable + new legacy emitters | `/verses/chat/messages` full reread | 2.5s-class fast floor; delivery/resync retunes to >=30s; scoped DM lanes without numeric room/channel remain fast-polling | **FIXED / GREEN with explicit fallback boundary** |
| 9 | Verse presence | `subscribeToVersePresence`; new heartbeat emitter | `/verses/chat/active` membership-filtered read | heartbeat, 60s presence window, fast poll, decay sweep, debounce retained | **FIXED / GREEN** |
| 10 | Config invalidation | `subscribeToVerseConfig`; Rora-only config emitter | authoritative Verse reload + best-effort capability revision reread | initial-connect/reconnect resync and revision retry/coalescing retained | **FIXED / GREEN** |

## Polling / Degradation Preservation

No polling floor was deleted.

- Inbox: 60-second badge and 25-second open-list reconciliation.
- Messages unread: 90 seconds.
- Main/Look Into: active/list/background loops remain 4.5/15/60 seconds.
- Profile: 30-second profile reconciliation now also refreshes connector authority.
- Verse chat: fast polling stays active until a gateway event/resync reaches the consumer; channel errors/close/timeouts retune to fast polling.
- Verse presence: heartbeat, active-member HTTP read, 60-second activity window, fast poll, and slow expiry sweep remain.
- Config: initial/reconnect resync triggers authoritative reread; failed reload does not advance retained revision and the same revision can retry.

Feature-off remains safe. `VITE_RORA_REALTIME` is not added to local production-like env files and defaults off in the frozen client. Call sites still mount their HTTP reconciliation paths.

## Containment Registration

`/rora/realtime` is registered in `verseSupportArch/verseAccessRegistry.js` as a signal-only surface that carries no Verse content. Verse-scoped subscriptions continue to delegate authorization to the existing domain authorities; the gateway does not become a Verse-content bypass.

Containment result: **14/14**, covering 14 access classes, 19 mounted surfaces, 9 gated classes, and 5 exempt classes.

## Logout / Session Closure

`Auth.jsx` now calls `closeRealtime()`:

- before the logout HTTP POST, so a failed logout request cannot leave the previous account stream open;
- whenever auth state becomes null, covering session timeout and invalidated refresh;
- before changing from one non-null account id to another.

This closes the `EventSource`, cancels reconnect state, clears topic handlers, and prevents old-account subscriptions from surviving a session transition.

## Old Supabase Realtime Removal

Removed browser product runtime files:

- `rora-frontend/src/main/lib/supabaseClient.js`;
- `rora-frontend/src/main/messages/lib/realtimeAdapter.js`;
- `rora-frontend/src/main/profileActivity/lib/realtimeProfileAdapter.js`.

The config invalidation adapter remains because its HTTP revision helper is still authoritative, but its provider channel code was replaced with `subscribeToVerseConfig`.

Static/source verification reports:

- old `.channel()` product subscription sites: **0 remaining** (9 removed);
- browser provider client instances: **0 remaining** (1 removed);
- direct provider-change marker/import sites: **0 remaining**;
- direct imports of the frozen client outside the adapter: **0**.

## Frontend Env Cleanup

There are zero tracked frontend env/template files containing Supabase values. Ignored local `.env`, `.env.recon`, and `.env.local` were checked and mechanically stripped of:

- `VITE_SUPABASE_URL`;
- `VITE_SUPABASE_ANON_KEY`;
- `VITE_MAIN_MESSAGES_ENABLE_REALTIME`;
- `VITE_PROFILE_ACTIVITY_ENABLE_REALTIME`;
- `VITE_VARIANT_CONFIG_INVALIDATION`.

Remaining assignments for those names: **0**. Values were never printed into this report or test output.

## Frontend Package Cleanup

`@supabase/supabase-js` was removed from `rora-frontend/package.json` and the frontend lockfile. The direct package count is **0** and the frontend lockfile has **0** `node_modules/@supabase/*` entries. The mechanical uninstall removed 12 package records in total, including the six provider package families previously represented in the lock.

Backend `@supabase/supabase-js` remains because the backend database/storage clients and infrastructure canary still require it.

## Backend Legacy Product-Realtime Cleanup

Removed/decommissioned:

- `backend-logic/roraArch/services/realtimeTokenService.js`;
- `GET /rora/main/realtime/token`;
- backend `jsonwebtoken`, whose only runtime consumer was that product token bridge;
- Supabase REST `/realtime/v1/api/broadcast` config transport;
- frontend-env fallbacks in backend maintenance scripts;
- stale generated route/service-map entries for the deleted route/service.

`broadcastVerseConfigInvalidation` is now Rora-only and returns accepted success even when zero owners are connected. This is required so the durable invalidation worker advances rather than interpreting “no current subscriber” as transport failure.

The config capability route remains intentionally: it is still used by server-side Verse topic authorization and authoritative owner revision reads. The provider Realtime observer canary also remains intentionally and the `supabase.realtime` registry record now describes it as infrastructure-only.

## Bundle Invariant

Added `rora-frontend/scripts/assertPrivateDataPlaneBundle.mjs` and made it an automatic `postbuild` gate. It hard-fails if `dist/` is absent and scans built text assets only.

The gate rejects:

- managed provider hostnames;
- the private Storage hostname;
- direct Storage object paths;
- direct provider `/realtime/v1` paths while explicitly allowing `/rora/realtime/v1`;
- provider client/socket/change markers;
- exact configured provider URL/key sentinel values.

CI now builds before lint and supplies harmless provider sentinels plus `VITE_RORA_REALTIME=1`. This proves the deprecated variables are unused and positively requires the Rora stream marker in the enabled build.

Result: **65 text assets, 6,327,233 bytes, 0 forbidden findings**.

## Browser Network Proof

`rora-frontend/scripts/proveRealtimeBrowserNetwork.mjs` starts an in-memory local Rora backend and Vite harness, then uses real headless Chromium to exercise the frozen client.

Observed sanitized evidence:

- Rora EventSource requests: **2** (initial plus deliberate `409` recovery);
- Rora subscription POSTs: **1**;
- direct provider data-plane requests: **0**;
- provider WebSockets: **0**;
- request credentials: ordinary session cookie + CSRF on POST;
- bearer credentials/API-key headers: **0**.

The harness made **0** direct Rora-owned Storage requests because it exercises realtime only. A production-equivalent authenticated media surface was not claimed from this proof; that result remains ENVIRONMENT BLOCKED below.

## Multi-Instance Affinity Proof

The local browser proof deliberately returned `409 connection_not_found` for the first full-set subscription POST, simulating a load balancer routing the POST to an instance that did not own the SSE connection.

The frozen client then:

1. closed the original stream;
2. reopened a second cookie-authenticated stream;
3. carried the full desired topic set (`inbox`, `messages.unread`) on the reconnect URL;
4. delivered resync to both existing handlers;
5. leaked no duplicate provider connection or credential.

Simulated 409 recoveries: **1 / 1 successful**.

A real two-backend-instance/balancer test is **ENVIRONMENT BLOCKED** because the available backend env points at managed provider infrastructure and this phase forbids production/private-network mutation. The client recovery mechanism is proven locally; production routing/affinity remains an Opus/private-network integration proof.

## Tests

| Verification | Result |
|---|---:|
| Frozen realtime gateway contract | **29/29** |
| Backend mechanical realtime contract | **9/9** |
| Frontend mechanical/parity contract | **10/10** |
| Verse containment | **14/14** |
| Config operational hardening | **5/5** |
| Config invalidation controller | **12/12** |
| Config reload integration | **9/9** |
| Media gateway regression | **57/57** |
| Media mechanical regression | **13/13** |
| Profile activity privacy | **PASS** |
| Main feed reliability | **PASS** |
| Focused assertion subtotal | **160 passed, 0 failed** |
| Backend changed-file syntax checks | **PASS** |
| Targeted frontend ESLint | **0 errors; 3 unrelated pre-existing `verseNav.jsx` warnings** |
| Production frontend build | **PASS** |
| Bundle invariant | **PASS** |
| Local Chromium network/409 proof | **PASS** |
| Targeted diff whitespace check | **PASS** |

The production build also ran its existing Command Panel prebuild gates: operations contract 18/18 and freeze 9,526/9,526, with the isolation census clean.

The repository-wide frontend lint command is an **AUDIT MISMATCH**, not a realtime regression: it reports existing errors in unrelated tracked sources and a large local untracked `dist-recon/` tree. The task-file lint set has zero errors. CI was ordered so the bundle invariant runs before that pre-existing lint debt can stop the job.

## Regression

Fixed/green:

- media gateway contract 57/57;
- media mechanical contract 13/13;
- profile privacy contract;
- Main feed reliability contract;
- Command Panel build prerequisites;
- config revision/retry/coalescing behavior;
- containment.

Preserved:

- request/response contracts;
- Main message content shape;
- cursor pagination and dedupe;
- optimistic reconciliation;
- Verse chat/presence membership and decay semantics;
- existing backend Supabase database/storage architecture;
- infrastructure Realtime canary.

No unrelated backend function was intentionally modified as part of this phase.

## Environment-Blocked Proofs

The available backend `.env` resolves to a managed provider host. Per the explicit no-production/no-cutover restriction, the following were not run against it:

- `realtimeGateway.liveproof.mjs` against a self-hosted Rora stack;
- a true two-instance backend + load balancer affinity test;
- authenticated full-product browser flow capture across all ten flows;
- authenticated browser media-surface capture proving `/media/v1/o/*` while observing zero direct Storage traffic;
- live connector-bridge delivery against the future private service topology;
- production enablement of `RORA_REALTIME_ENABLED` / `VITE_RORA_REALTIME`.

These are reported as **ENVIRONMENT BLOCKED**, not zero or passing.

## Known Remaining Realtime Work

Deferred by frozen contract/boundary:

- predefined legacy chat/presence lanes that expose only opaque `channelKey` coordinates remain polling-only; the frozen topic grammar requires numeric Verse plus room/channel coordinates, and this phase did not reconstruct authority;
- the true out-of-process connector/service-topology live proof remains Opus/private-network owned;
- real load-balanced multi-instance proof awaits the approved self-hosted/private environment;
- historical database publication/RLS artifacts were not mutated in production; they are no longer browser product paths and can be retired later under a separately authorized database decommission plan.

Audit mismatches:

- the system registry’s `frontend.main` / `verse.runtime` dependency arrays still include `supabase.realtime`; the Realtime system record itself is now correctly infrastructure-canary-only, but dependency normalization belongs with Opus’s service-topology update;
- repository-wide frontend lint has unrelated existing failures, while all task files are error-free.

## Private-Network Dependency Boundary

This phase proves repository/browser separation from the provider data plane; it does not establish private reachability.

Still required from the next coordinated network phase:

- Tailscale service identities;
- private DNS for `data.rorasocial.com`;
- least-privilege grants;
- private service bindings and reachability;
- approved self-hosted live test credentials/topology;
- production rollout/cutover decisions.

No action in this phase configured or changed any of those systems.

## Verdict

**GREEN — repository/local-test realtime mechanical migration complete.**

All mechanically assigned emitters are wired, all ten semantic flows are accounted for through the frozen Rora adapter, doorbells reconcile through authoritative HTTP, polling remains, logout/session changes close the stream, containment is 14/14, browser provider realtime code/env/package paths are zero, product token/config-broadcast paths are retired, the build/bundle proof is green, the local browser network proof is green, and media regressions are green.

This verdict is not a production-cutover claim. Self-hosted live, true multi-instance, private-network, and production rollout proofs remain explicitly environment-blocked or Opus-owned.

## Evidence Index

Implementation:

- `.github/workflows/rora-baseline.yml`
- `backend-logic/roraArch/models/friendActivityModel.js`
- `backend-logic/roraArch/models/verseActivityModel.js`
- `backend-logic/roraArch/models/messagingModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/configCore/invalidationBroadcast.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/verseSupportArch/verseAccessRegistry.js`
- `rora-frontend/src/main/lib/roraRealtimeAdapter.js`
- `rora-frontend/src/main/inbox/useMainInbox.js`
- `rora-frontend/src/main/messages/useMessagesUnread.js`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/profileActivity/hooks/useProfileActivityRealtime.js`
- `rora-frontend/src/main/profileActivity/ProfileActivityBar.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/chatroomMembersBlock.jsx`
- `rora-frontend/src/verses/configInvalidation/verseConfigInvalidationAdapter.js`
- `rora-frontend/src/verses/configInvalidation/useVerseConfigInvalidation.js`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/Auth.jsx`

Proofs:

- `backend-logic/tests/realtimeGateway.contract.mjs`
- `backend-logic/tests/realtimeMechanicalBackend.contract.mjs`
- `backend-logic/tests/realtimeMechanicalFrontend.contract.mjs`
- `backend-logic/tests/verseContainmentCoverage.contract.mjs`
- `backend-logic/tests/variantLayerOperationalHardeningContract.mjs`
- `backend-logic/tests/messageSignalRealtime.pgproof.mjs`
- `rora-frontend/src/verses/configInvalidation/__tests__/configInvalidation.contract.mjs`
- `rora-frontend/src/verses/configInvalidation/__tests__/configReloadInvalidation.contract.mjs`
- `rora-frontend/scripts/assertPrivateDataPlaneBundle.mjs`
- `rora-frontend/scripts/proveRealtimeBrowserNetwork.mjs`
- `Rora Vault/00 Generated/route-map.md`
- `Rora Vault/00 Generated/route-domain-map.md`
- `Rora Vault/00 Generated/backend-service-map.md`
