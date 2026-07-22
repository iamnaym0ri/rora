# Variant Layer Phase 4A-R2 — Channel Hub Switchboard Aggregate Read Model Report

**doc_key:** `variant_layer_phase_04a_r2_codex_switchboard_aggregate_read_model`
**Date:** 2026-07-21
**Executor recommendation:** GREEN
**Evidence classes:** `SOURCE_VERIFIED`, `CONTRACT_VERIFIED`, `AUTHORITY_VERIFIED`, `TEST_VERIFIED`, `DB_PROOF_VERIFIED`, `PLAN_VERIFIED`, `PERFORMANCE_BOUNDED`, `PROD_READ_VERIFIED`

## 1. Executive verdict

R2 is complete and recommended **GREEN**. The backend now exposes one authenticated, rate-limited `GET /verses/:id/channel-hub/wall-summary` projection. It reuses the sanctioned Config Provider recipe identity, the direct Channel Hub authority primitives, and the canonical presence-lane key. It authorizes candidates before reading summaries, returns only the locked R1 wall shape, uses strict Verse-bound keyset cursors, and makes 15 fixed production reads (4 existing Config Provider reads + 11 wall-model reads) for both 1-channel and 30-channel pages.

The production-shaped disposable PostgreSQL proof passed 22 assertions over 2 Verses, 6 rooms, 33 channels (30 target channels plus negatives), 540 messages, 200 memberships, 200 subaccounts, read markers, current/stale/foreign presence, moderation state, and malformed hierarchy. No migration is needed. Production inspection was schema/catalog/aggregate-only inside `BEGIN TRANSACTION READ ONLY`; no private rows or content were printed.

## 2. Baseline branch/SHA and dirty-worktree classification

- Branch: `main`.
- Starting SHA: `e66a83f84b098251e1f16aada057e89608f2ca2f`.
- Required R1A implementation ancestor: `2fb4214056fa6d1cd14feb3f4463a7b075f96318` — present.
- Required R1B implementation ancestor: `30e0347b` — present.
- Commit after R1B before R2: `e66a83f8`, report-only; no intervening product change to the locked contract or authority.
- Pre-existing modified, user-owned files preserved and never staged: `docs/designSpecs.html`, `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, `docs/parkingLot.md`.
- Pre-existing untracked reports/evidence under `docs/reports/self-verse-variant-layer/` were preserved and never staged.
- Whole-tree `git diff --check` reports pre-existing trailing whitespace in user-owned design/parking files. The R2-scoped diff check passed.

## 3. Sources read and conflict order

Read in full or to the exact relevant source boundary:

- `AGENTS.md` instructions supplied in the execution conversation.
- `docs/variant-layer-docs/variantContext.md`.
- `docs/blueprint.md` v3.
- `docs/parking3.md` R2 brief.
- `docs/instructions.md` Channel Hub redesign master packet.
- `docs/designSpecs.html`, including decoded custom Switchboard manifest assets/spec sections.
- `docs/variant-layer/DECISIONS.md` through D-033.
- R0 architecture/security gate report.
- R1A contracts/semantic-state/rollout report.
- R1B deterministic fixtures/acceptance report.
- Phase 4A security-authority pre-production report.
- Phase 4A production security closure/live certification.
- Phase 4A total recon packet and relevant evidence appendices.
- Locked backend/frontend contract, fixture, semantic-state, presentation-selection, chat-authority, message/read/presence, membership/subaccount, moderation, Config Provider, route, logger, rate-limit, and PostgreSQL harness sources.

Conflict order applied: current conversation/AGENTS → governing blueprint/decisions → R2 brief → live repository/database truth → accepted reports → recon/context. The R1B broad handoff was narrowed by R0/R2 phase ownership: R2 routes only wall plus nested presence, not People or other panes.

## 4. Authorized scope and non-actions

Completed: one wall route, controller, typed errors, strict cursor, batch authority evaluator, fixed-count model, safe projection, final Zod parse, content-free observability, focused contracts, authority parity, R1B integration, disposable PostgreSQL/query-plan proof, read-only production catalog preflight, local commits, and this report.

Intentionally not done: no frontend/UI/CSS/history/presentation-key integration; no Stage/People/Material/Reference/Command/send/dock work; no Resource or signed-URL lookup; no ETag/polling; no schema/RPC/view/index migration; no production row read that returned content/identity; no DDL/DML/backfill; no flag change; no deploy; no push.

## 5. Source/schema/index preflight

`SOURCE_VERIFIED`:

- Direct reads require an active Verse membership for every actor. There is no bounded visitor lane.
- Direct roles normalize only owner, mod/moderator, and member. Unknown roles deny.
- Private-room outsiders receive target-unavailable/non-enumerable posture.
- Read/write policies are `members | mod | owner`; posting modes are `free | announcements`.
- Messages are relationally channel-scoped by `room_id` + optional `channel_id`; room-only rows have `channel_id IS NULL`.
- Message source has no first-class removed/restricted column. Moderation truth lives in `moderation_subject_state`.
- Read markers are unique on `(channel_id,user_id)` with `verse_id,last_read_at`.
- Presence is keyed by `(verse_type,channel_key,subaccount_id)` with `last_seen_at`; canonical active window is 60 seconds.
- Current safe account profiles can contain relative avatar paths. The locked wall schema requires HTTP(S), so avatars are omitted.
- Resource/media preview safety would require a separate signed/lifecycle boundary; it is omitted.
- GET uses existing authentication and CSRF posture; R2 adds the repository rate-limit pattern at 60 requests/user/minute and `Cache-Control: private, no-store`.

## 6. Read-only production aggregate/catalog evidence

`PROD_READ_VERIFIED`: `node --env-file=backend-logic/.env /tmp/rora_channel_hub_r2_prod_preflight.mjs` ran a direct PG session under `BEGIN TRANSACTION READ ONLY`, emitted only columns, constraints, index definitions, sizes, and aggregate counts, then rolled back.

- 25 active non-predefined Self-Verses; 5 active Channel Hub recipe instances.
- Aggregate rows: 38 rooms, 33 channels, 29 messages, 14 reads, 17 presence rows, 58 memberships.
- Estimated/size evidence: messages ~26 / 172,032 bytes; channels ~33 / 131,072 bytes; memberships ~55 / 131,072 bytes; subaccounts ~68 / 1,441,792 bytes.
- Latest message index: `idx_verse_chat_messages_channel (channel_id, created_at DESC)`.
- Read indexes: PK `(channel_id,user_id)`, plus `user_id`, `verse_id`, and `(channel_id,last_read_at DESC)`.
- Presence indexes: PK `(verse_type,channel_key,subaccount_id)` and `vcp_room_lastseen_idx (verse_type,channel_key,last_seen_at DESC)`.
- Room/channel: `(verse_id,status)`, room ordering, channel Verse, room/slug unique indexes.
- Membership/subaccount: Verse/user unique, Verse indexes, and subaccount PK/Verse indexes.
- Production schema matched repository/model assumptions materially. No migration/function was discovered or required.
- No `EXPLAIN ANALYZE`, row content, identity, DDL, or DML was used.

## 7. Pre-edit question answers

1. Route convention: `GET /verses/:id/channel-hub/wall-summary`, mounted as an isolated authenticated sub-router and declared `auth_only`.
2. Direct authority requires active membership for all Self-Verse Channel Hub callers; no visitor path exists.
3. Yes. Verse/actor facts and room/channel/private-room candidates can be loaded once and evaluated with the same pure role/policy/active/hierarchy rules.
4. Safe latest/member fields: message ID/time/bounded text; same-Verse subaccount ID and bounded display name. Relative avatars are not schema-safe and are omitted.
5. Moderation state is reliable, but the locked schema has no state enum. Restricted latest rows become exact authorless/content-free tombstones.
6. Presence window is 60 seconds; key is the shared collision-resistant `${verseId}:${room-name}:${channel-slug}` builder used by heartbeat/direct reads.
7. Production indexes cover message channel/time, read actor/channel, presence lane/window, room/channel hierarchy, membership, and subaccounts.
8. Fixed client/model reads are sufficient; no SQL RPC/view is justified.
9. Order is latest safe channel activity (fallback channel update/create time) descending, then channel ID descending.
10. Default page 24; hard page 30; rooms 50; candidate channels 500; message/presence exact-scan cap 1,000; text 500; member minis 12; cursor 1,024.
11. Direct endpoints were not edited except extracting their byte-equivalent pure presence-key helper; all direct authority/runtime/account tests pass.

## 8. Route path, middleware, and request contract

- Path: `GET /verses/:id/channel-hub/wall-summary`.
- Middleware: `requireAuth` → existing keyed rate limit (60/min/user) → R2 controller.
- Route registry: `classification: auth_only`.
- Allowed input only: positive-safe path Verse ID, optional opaque `cursor`, optional strict integer `limit` 1–30.
- Unknown query keys, arrays, empty values, exponents, unsafe numbers, oversized limit, malformed cursor, and cross-Verse cursor return 400.
- Actor comes only from `req.session.user.id` / `req.user.id`; no role, actor, policy, channel list, private access, unread, presence, or projection claims are accepted.

## 9. Response contract and final schema validation

`CONTRACT_VERIFIED`: service constructs an allowlisted object and immediately runs `switchboardWallSummarySchema.safeParse` before returning it. It contains only v1 wall fields: Verse, generation time, current/next cursor, grouped authorized rooms, readable channel fields, latest tombstone/safe preview, actor unread, current authorized presence, display posting state, and activity time. Contract failure returns typed 503; no partial success or strip-after-build behavior exists.

## 10. Typed error semantics

- 400 `CHANNEL_HUB_WALL_INVALID_REQUEST` — malformed Verse/limit/unknown input.
- 400 `CHANNEL_HUB_WALL_INVALID_CURSOR` — malformed/version/size/number/cross-Verse cursor.
- 401 `UNAUTHENTICATED` — defense in depth after `requireAuth`.
- 403 `CHAT_ACCESS_DENIED` — actor is not an active recognized member.
- 404 `CHAT_TARGET_UNAVAILABLE` — missing/inactive/non-enumerable target.
- 409 `CHANNEL_HUB_RECIPE_REQUIRED` — active non-Channel-Hub/predefined lane.
- 429 `RATE_LIMITED` — bounded route rate limit.
- 503 `CHANNEL_HUB_WALL_CAPACITY_EXCEEDED` — exact bounded scan cannot be completed.
- 503 `CHANNEL_HUB_WALL_CONTRACT_INVALID` — server projection violates locked schema.
- 503 `CHANNEL_HUB_WALL_UNAVAILABLE` — provider/model/authority uncertainty.

Errors expose no SQL, internal identifiers, policy detail, cursor body, or stack.

## 11. Authority batching design

`AUTHORITY_VERIFIED` sequence:

1. Parse server actor and Verse.
2. Validate active non-predefined Verse.
3. Resolve sanctioned Channel Hub identity through the existing Config Provider runtime projection.
4. Load active actor membership.
5. Batch active rooms and channels with exact counts/caps.
6. Batch actor facts for candidate private rooms.
7. Evaluate every candidate using exported direct-authority primitives for active state, recognized role, hierarchy, private admission, and read policy.
8. Build the authorized channel set; denied lanes are never passed into message/read/presence queries.
9. Load bounded summaries, same-Verse sender facts, strict moderation state, reads, canonical-key presence, active membership, and subaccounts.
10. Parse the final locked schema.

## 12. Direct-resolver parity matrix

`AUTHORITY_VERIFIED` focused matrix:

| Case | Direct | Aggregate | Result |
|---|---|---|---|
| Owner/member/member-policy | readable | readable | PASS |
| Moderator/mod-policy | readable | readable | PASS |
| Member/mod-policy | deny | omitted | PASS |
| Moderator/owner-policy | deny | omitted | PASS |
| Private admitted member | readable | readable | PASS |
| Private outsider | unavailable | omitted | PASS |
| Missing/inactive membership | deny | typed deny | PASS |
| Unknown role | deny | typed deny | PASS |
| Foreign hierarchy | unavailable | omitted | PASS |
| Archived room/channel | unavailable | omitted | PASS |
| Provider/model failure | unavailable | typed 503 | PASS |

Owner/mod/member, stricter policies, private membership, foreign swaps, inactive state, unknown roles, and failure paths are covered. No aggregate visibility widening occurred.

## 13. Candidate filtering and locked-placeholder decision

Denied candidates are omitted. Current authority has no separate “may discover but may not read” capability, so R2 cannot truthfully emit a locked placeholder. Tests prove private labels/topics/snippets/counts/policies/member minis/timestamps never appear and no `locked` node is generated. The locked R1 shape remains untouched for a future explicitly authorized discovery lane.

## 14. Latest-message safe projection

- Query is restricted to already-authorized channel IDs; room-only rows cannot enter.
- Service rechecks exact channel/room hierarchy and same-Verse sender/subaccount binding.
- Deterministic source order: `created_at DESC, id DESC`.
- Text is trimmed/bounded to Zod’s 500-character cap.
- Author contains only positive same-Verse subaccount ID and a bounded display name.
- Avatar and media URL are omitted.
- Foreign/missing sender bindings are excluded rather than projected.

## 15. Removed/restricted semantic decision

No R1 schema change was needed. For the latest row only, R2 performs a strict batch read of `moderation_subject_state`. Any non-visible, pending, or unknown restricted state yields exactly `{messageId,createdAt}`. Text, author, media, and reason are absent. This matches the R1B-approved content-free tombstone without inventing a new authority/state enum.

## 16. Unread calculation

Unread is actor-specific and computed only over exact authorized, channel-scoped, same-Verse messages in the completed bounded scan. It excludes actor-authored messages, treats `created_at == last_read_at` as read, treats missing markers deterministically as unread history within the exact scan, omits denied lanes, and clamps at 1,000,000. If PostgREST count proves the scan is truncated or over 1,000, the entire response fails typed 503 instead of undercounting.

## 17. Presence source, window, batching, and member-mini projection

- Source is canonical `verse_chat_presence`, matching `/chat/active` / `chat_active` truth.
- Lane keys use the extracted shared `canonicalChatChannelKey`; heartbeat/direct behavior is unchanged.
- Window is exactly 60 seconds; stale rows are removed again in service defense-in-depth.
- One batch covers all page lanes; no per-card `/chat/active` call/query.
- Rows intersect active same-Verse membership and matching same-Verse subaccount/user identity.
- `activeCount` is unique current valid presence, not membership count.
- Minis are latest-first, stable-tied, and capped at 12.
- `expiresAt` is the earliest current row expiry; no indefinite stale fallback exists.

## 18. Media/Resource projection decision

`mediaPreview` is omitted. Message `media_url` lifecycle/publicity and Resource signed-access safety cannot be proved cheaply without adding an N+1 Resource lookup or a new signed URL surface. Relative account avatars are likewise omitted. Material/Resource presentation remains owned by later R5/R6 work.

## 19. Cursor version/order/limits/freshness

- Opaque base64url JSON, canonical version 1.
- Exact fields: version, Verse ID, activity timestamp, channel ID; no name/content/authority.
- Bound to the path Verse and safe to copy between users because every page fully reauthorizes.
- Strict canonical decode rejects alternate encodings, padding, empty/malformed/unknown-version/oversized/unsafe/cross-Verse values.
- Descending keyset: activity timestamp, unique channel ID.
- Stable data yields complete non-overlapping pages; proven over 30 channels with page size 7.
- New activity between requests may move a channel to an earlier page; live-feed keyset semantics prioritize no stable-data duplication and fresh reauthorization rather than snapshot isolation.
- `generatedAt`, current cursor, and optional next cursor are returned. No ETag; response is private/no-store.
- Future R3 must have exactly one wall refresh owner and no card pollers.

## 20. Fixed model/query-call ledger

The fixed total is **15 database reads** for any non-predefined Channel Hub page with 0, 1, or 30 channels:

1. Config Provider Verse ownership.
2. Config Provider canonical config/authority.
3. Config Provider stored Verse projection state.
4. Config Provider active recipe instance.
5. R2 active Verse row.
6. Actor active membership.
7. Active rooms batch.
8. Active channels batch.
9. Private-room actor facts batch.
10. Authorized channel message batch.
11. Latest moderation-state batch.
12. Page read-marker batch.
13. Page canonical-lane presence batch.
14. Presence active-membership batch.
15. Presence subaccount batch.

The R2 model portion is 11 calls in both 1-channel and 30-channel PG/service proofs. Parallel calls do not hide N+1 behavior.

## 21. Production-shaped PostgreSQL fixture

`DB_PROOF_VERIFIED`: embedded PostgreSQL fixture contains:

- 2 distinct active Self-Verses.
- 6 rooms, including private rooms.
- 30 active target channels plus archived, foreign, and malformed-hierarchy negatives (33 total).
- 540 messages: 500 target channel-scoped, 20 room-only, 20 foreign.
- Timestamp ties and multiple authors.
- 200 memberships and 200 subaccounts.
- 30 read markers.
- 90 presence rows including current, stale, and cross-Verse subaccounts.
- Moderated removed latest row.

The proof validates hierarchy isolation, private outsider omission, room-only exclusion, same-Verse author/presence binding, 11-vs-11 query counts, 30-channel page size, response inputs within caps, and byte-for-byte row counts unchanged before/after reads.

## 22. Query plans and index inventory

`PLAN_VERIFIED`, `PERFORMANCE_BOUNDED`: `EXPLAIN (FORMAT JSON)` against the disposable production-shaped fixture (with sequential scans disabled only to prove index eligibility on this intentionally small dataset) found:

- Latest: `idx_verse_chat_messages_channel`, `Index Scan` + bounded `Incremental Sort` for UUID tie-breaker.
- Read marker: `verse_chat_channel_reads_pkey`, `Index Scan`.
- Presence: `vcp_room_lastseen_idx`, `Index Scan`.
- Rooms: `verse_chat_rooms_verse_id_status_idx`, `Index Scan`.
- Actor membership: Verse/user unique index, `Index Scan`.
- Subaccount: primary key, `Index Scan`.

Informational combined 1+30 wall-model runtime was 94.16 ms on one local run; this is not production latency certification. Production catalog shows the same material indexes. The existing message index plus incremental tie sort is bounded at R2 caps, so a duplicate composite index is not justified.

## 23. Optional migration, checksum, privilege, idempotency, and zero-data-change proof

**NOT APPLICABLE / no migration.** Source, production catalog, and local plans show existing indexes serve the query. Therefore no SQL file, checksum, ACL change, clean/upgrade/reapply proof, RPC, view, function, or production migration exists. Disposable proof confirms zero row-count changes. Production preflight was read-only and rolled back.

## 24. Security/privacy negative matrix

`AUTHORITY_VERIFIED`, `TEST_VERIFIED`:

- Cross-Verse candidate/hierarchy: omitted.
- Missing/inactive/unknown membership role: denied.
- Private outsider and stricter policy: omitted.
- Archived/inactive targets: unavailable/omitted.
- Foreign author/subaccount: excluded.
- Stale/foreign presence: excluded.
- Room-only messages: excluded.
- Removed/restricted latest: content-free tombstone.
- Media/Resource/private/signed URL: absent.
- Malformed/oversized/cross-Verse cursor/limit: 400.
- Provider/model/schema/truncation uncertainty: typed 503.
- Unknown request projection/actor fields: 400.
- Raw `runtime_flags`, `permissions`, `write_policy`, `posting_mode`, sender/user IDs, media URLs, relative avatar paths: automated absence proof.
- Query count growth from 1 to 30 channels: none.

## 25. R1B fixture integration proof

The test imports fixture artifacts only from test code and confirms these handoff scenes exist and are normalized by live R2 semantics:

- `SB-POLICY-PRIVATE-OUTSIDER` — denied private lanes omitted.
- `SB-CONTENT-REMOVED-RESTRICTED` — content-free latest tombstone.
- `SB-CORE-BURST-DENSE-1440` — 30-channel wall.
- `SB-NET-STALE` — bounded freshness/no stale fabrication.
- `SB-CTX-PEOPLE` — wall presence supplied, no People route/pane claim.

No fixture module enters production imports.

## 26. Exact tests/commands/results/evidence labels

- `node backend-logic/tests/channelHubWallSummaryContracts.mjs` (repo root): **16/16 pass** — contracts/controller/route/parity/R1B (`TEST_VERIFIED`, `AUTHORITY_VERIFIED`).
- `node backend-logic/tests/channelHubWallSummaryPgProof.mjs` (repo root, approved outside socket sandbox): **22/22 pass** — synthetic DB/plans/zero mutation (`DB_PROOF_VERIFIED`, `PLAN_VERIFIED`, `PERFORMANCE_BOUNDED`).
- `node backend-logic/tests/channelHubSecurityAuthorityContract.mjs`: **14/14 pass**.
- `node backend-logic/tests/channelHubSwitchboardAdapterSchemasContract.mjs`: **14/14 pass**.
- `node backend-logic/tests/channelHubPresentationSelectionContract.mjs`: **17/17 pass**.
- `node backend-logic/tests/channelHubR1bFixtureBackendSchemaProof.mjs`: **11/11 pass**.
- `node backend-logic/tests/channelHubRuntimeContract.mjs`: **7/7 pass**.
- `node backend-logic/tests/channelHubPhase2Contracts.mjs`: **16/16 pass**.
- `node backend-logic/tests/channelHubPhase3Contracts.mjs`: **51/51 pass**.
- `node backend-logic/tests/channelHubAccountSerialization.mjs`: **24/24 pass**.
- `node backend-logic/tests/channelHubAccountManifest.mjs`: **10/10 pass**.
- `node backend-logic/tests/channelHubAccountPatchSchema.mjs`: **11/11 pass**.
- `./node_modules/.bin/vitest run tests/channelHubAuthorityHandlers.test.mjs tests/channelHubAccountRoutes.test.mjs tests/channelHubMemberModeration.test.mjs tests/runtimeControlsRealtime.test.mjs` (backend): **4 files, 79/79 pass**.
- `node backend-logic/tests/channelHubModerationServiceContracts.mjs`: **8/8 pass**.
- R1B frontend commands for adapter send, semantic state, contract validity, coverage, determinism, privacy: **75/75 pass** (12+15+12+12+12+12).
- `node tests/variantLayerCanonicalProviderContract.mjs` (backend): **29/29 pass**.
- `npm run check:syntax` (backend) plus explicit `node --check` for every new R2 source/proof: **pass**.
- `git diff --check -- <R2 paths>`: **pass**.
- Read-only production preflight command: **pass** (`PROD_READ_VERIFIED`).

Harness-only corrected failures: initial embedded PG run inside the restricted sandbox could not open a local socket; identical approved out-of-sandbox test passed. Initial Supertest route assertion hit the same socket restriction; it was replaced with direct middleware-stack proof and passed. One early test selected the intentional tombstone while expecting safe text; selection was corrected. One provider command used a doubled relative path and failed `MODULE_NOT_FOUND`; the correct command passed 29/29. None was a product/runtime failure.

## 27. Regression results

No existing regression remains. Direct chat authority, message/presence handler sequencing, account routes/serialization/policy, member moderation, moderation service, runtime controls, R1A schema/semantic/presentation contracts, all R1B fixture suites, and Config Provider fail-closed behavior remain green. No frontend/shared contract file changed, so a frontend production build was not required by the brief.

## 28. Files changed and ownership classification

New Channel-Hub-scoped production modules:

- `backend-logic/verseArch/channelHub/wall/wallSummary{Limits,Errors,Cursor,Model,Service,Controller,Routes}.js`.
- `backend-logic/verseArch/services/channelHubChatLane.js` — extracted canonical key shared by existing direct routes and R2.

Narrow existing hotspots:

- `channelHubChatAuthority.js` — exported active-state primitive and added pure batch evaluator beside normative resolver.
- `verseService.js` — replaced local key functions with byte-equivalent shared imports only.
- `verseController.js` — one isolated sub-router mount.

Tests:

- `backend-logic/tests/channelHubWallSummaryContracts.mjs`.
- `backend-logic/tests/channelHubWallSummaryPgProof.mjs`.

Report: this file. No unrelated backend/frontend/config/schema file changed.

## 29. Local commit ledger and no-push statement

- `a6c518a05d383e33cf05baef4c018f8bf9f7fb31` — `feat(channel-hub): add authorized Switchboard wall summary`.
- `4d28342cfc075ff0c9612ae4aa4a676da843b3ac` — `test(channel-hub): prove R2 wall query bounds`.
- This report is committed separately after the immutable implementation/proof SHAs above.
- No push, PR, deploy, production flag, production migration, or production mutation occurred.

## 30. Deviations from R0/R1/master packet

- **Implementation deviation (bounded):** canonical lane-key logic moved from `verseService.js` into a pure shared service module so R2 could reuse, not reconstruct, presence identity. Direct behavior and test export remain unchanged.
- **Repository-truth clarification:** Config Provider identity is four DB reads because `readVerseBuilderState` reads both Verse projection state and active recipe instance. The final metric is 15, not the preliminary 14 estimate.
- **Bounded availability judgment:** current PostgREST exact scan is capped at 1,000 messages and 1,000 presence rows. Count mismatch/overflow returns 503; it never returns a partial count. Current production aggregates (29/17) and the required 500-message fixture are below the envelope.
- No R0/R1 contract, schema, authority, phase ownership, or presentation decision changed.

## 31. Findings by severity

### Fixed

- P1: no single authorized aggregate wall source — fixed.
- P1: per-card/N+1 risk — fixed with 15 total / 11 wall-model fixed reads.
- P1: duplicated presence key risk — fixed through shared canonical helper.
- P1: cursor/authority/contract leakage risk — fixed with strict codec, reauthorization, allowlist, and final parser.
- P1: unsafe raw latest/moderated content risk — fixed with same-Verse binding and content-free tombstone.

### Partially fixed

- None within R2’s owned exit criteria.

### Deferred

- Media/Resource preview, avatar URL normalization, ETag/polling, People and other pane routes, send reliability, active dock, and frontend presentation remain in their assigned later phases.
- Capacity beyond the explicit 1,000-row exact-scan envelope requires a future source-grounded aggregate optimization/RPC review; no unsafe function was invented in R2.
- The accepted authenticated two-private-Verse production matrix remains deferred exactly as the live certification report states.

### Audit mismatch

- No material production schema/catalog mismatch. Existing message index lacks UUID as a third key, but local plan proves bounded incremental sort over the indexed channel/time prefix; a new index would be duplicative at current evidence.

## 32. Residual risks and deferred-security continuity

- Very high-history or high-simultaneous-presence pages fail 503 at the exact scan cap; they never silently truncate. R3 must render typed retry/error truth.
- Presence storage remains name/slug-keyed by the current canonical legacy-compatible design; R2 does not redefine or migrate it.
- No authenticated real-session two-private-Verse live matrix was created; prior YELLOW wording remains binding and must not be relabeled complete.
- The route depends on Config Provider availability and deliberately does not fall back to builder authority.
- Rate limiting uses the existing shared deployment backend; local tests warn when Redis is absent, matching current repository behavior.

## 33. Exact R3 endpoint/data/error/freshness handoff

R3 may consume only:

`GET /verses/:id/channel-hub/wall-summary?limit=1..30&cursor=<opaque>`

Success is the exact locked `switchboardWallSummarySchema` v1 wall object. Treat `rooms[].channels[]` as authorized readable display summaries; never infer mutation permission from `readPolicy` or `postingState`. `nextCursor` drives keyset pagination. `generatedAt` is server freshness; `presence.expiresAt` is a bounded earliest expiry. Response is actor-specific/private/no-store. Use one request owner and one refresh owner, never per-card polling.

Handle 400 by clearing invalid local cursor/input, 401 by auth flow, 403/404/409 as typed access/recipe truth, 429 with bounded retry, and all 503 codes as honest unavailable/retry UI. Do not fall back to direct per-card summary/active requests. Do not fabricate media, presence, unread, locked nodes, or People data.

## 34. Rollback posture

No database/schema/data/flag rollback exists. Code rollback is the reverse of local commits `4d28342c` then `a6c518a0`. Removing the isolated router mount makes the new endpoint unreachable; existing direct chat/presence/account paths continue because the extracted key helper is byte-equivalent and can be inlined again if the implementation commit is reverted. Rollback was not applied because all gates passed.

## 35. R2 gate recommendation

**GREEN — recommend director authorization of R3 presentation implementation.** All R2 exit criteria are proven: authenticated read-authorized route; locked schema; exact direct-authority parity without widening; private/cross-Verse/content protections; deterministic cursor and bounds; fixed query count; required production-shaped fixture; index/plan proof; R1 integration; direct regression floor; no UI, migration, production mutation, deploy, or push.

## 36. Final gate statement

This report ends R2. It does not authorize or begin R3 by itself.

R2 GREEN — recommend that the director authorize R3 presentation implementation against the locked R1 contracts and the verified Switchboard wall read model.
