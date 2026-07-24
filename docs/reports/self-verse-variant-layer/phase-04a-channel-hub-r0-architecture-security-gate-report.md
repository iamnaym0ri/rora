# Variant Layer Phase 4A-R0 — Channel Hub Switchboard Deployment-Aware Architecture Lock Report

**Date:** 2026-07-21  
**Gate:** Phase 4A-R0 architecture, authority, security, control-truth, presence, rollout, and lane-ownership lock  
**Repository:** `/home/iamnaym0ri/projects/rora`  
**Branch / audited HEAD:** `main` / `eff5ff2699d8b3672152c5fb12f1a90d2d8da305`  
**Disposition:** **GREEN**  
**Product changes:** None. This report is the only R0-created artifact.

## 1. Executive verdict

R0 is **GREEN**. The Channel Hub can proceed to the bounded R1 contract and fixture lanes without reopening the current authority model or generalizing the work into the Phase 5 Runtime.

The current implementation has reusable, fail-closed server authority for Verse/room/channel hierarchy, membership and role checks, private-channel membership, read/write/posting policies, same-actor subaccount selection, reply scope, resources, moderation, audit, invite/join, account projection, and active-chat presence. The production release at the audited SHA is healthy, and the five protected Channel Hub tables have same-release live catalog/anonymous-denial evidence plus repeatable source, contract, and embedded-PostgreSQL proof.

The redesign is therefore a recipe-presentation rebuild over existing shared systems, with bounded adapters. It is not permission to create parallel authority, a second Command shell, per-card polling, a general dock runtime, new roles, or owner-controlled structural layout.

The one mandatory live-certification gap is intentionally retained: authenticated PostgREST and two-private-Verse cross-instance identity testing could not be completed in the earlier production proof. This is an accepted deferred obligation under the governing R0 brief, not a claim that Gate K became green. Its default checkpoint remains post–Variant Layer and pre-external-user; it may be pulled into R8/R9 if the required authenticated fixture becomes available safely.

R1 has two prerequisites, both bounded and explicitly owned below:

1. define the Channel Hub semantic navigation-state contract and deterministic fixtures;
2. add one operational presentation-selection seam using the existing recipe-instance persistence boundary, defaulting and failing back to legacy.

No P0/P1 security blocker, duplicate authority path, or phase-boundary conflict was found.

## 2. Baseline and scope

### 2.1 Exact baseline

| Item | Verified value | Evidence |
|---|---|---|
| HEAD | `eff5ff2699d8b3672152c5fb12f1a90d2d8da305` | `SOURCE_VERIFIED` — `git rev-parse HEAD` |
| Deployed SHA | `eff5ff2699d8b3672152c5fb12f1a90d2d8da305` | `DB_PROOF_VERIFIED` — public `/health`, 2026-07-21 |
| Security commits | `30e6433c`, `d3991ec3`, `eff5ff26` are ancestors of HEAD | `SOURCE_VERIFIED` — ancestry checks and log |
| Security migration | `backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql` | `SOURCE_VERIFIED` |
| Migration SHA-256 | `e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271` | `SOURCE_VERIFIED`, `TEST_VERIFIED` |
| Live platform health | Supabase/session/Redis healthy; Phase 3 routes, ID-first, authority writers, canonical provider, realtime invalidation, poller, and drift enabled; maintenance false | `DB_PROOF_VERIFIED` — public `/health` |
| Live workers | poller 306/306 successful; drift 10/10 successful, 16 scanned, 0 alerts | `DB_PROOF_VERIFIED` — public `/health` at audit time |
| Toolchain | Node `v24.14.1`, npm `11.11.0`, Git `2.43.0` | `SOURCE_VERIFIED` |

The worktree was dirty before R0. Existing modifications in `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, and `docs/parkingLot.md`, and the existing untracked Phase 3/4A reports and recon evidence, are user-owned inputs and were preserved. R0 does not normalize, stage, or otherwise alter them.

### 2.2 Included

- deployment-aware architecture lock for the Direction A Switchboard;
- current frontend/backend/data/authority trace;
- shared-system reuse versus extension versus replacement decisions;
- action-authority and V2 control-truth ledgers;
- current presence ownership and bounded Switchboard adapter;
- rollout/rollback seam recommendation;
- Phase 4A boundaries and R1/R2 contracts;
- R1–R3 file/lane ownership;
- bounded security matrix and durable authenticated-live deferral;
- source, test, build, and live-health verification.

### 2.3 Excluded

- product code, database, configuration, or deployment changes;
- R1 semantic-state implementation or fixture creation;
- R2 aggregate endpoint or wall implementation;
- R3 shell implementation;
- live fixture creation, live data mutation, or external-user exposure;
- Phase 5 general Runtime, Phase 8 roles, Phase 9 ACPv2/notices/inbox, Phase 10 creator defaults, or alternate Channel Hub layouts.

## 3. Inputs and missing artifacts

### 3.1 Governing inputs consumed

| Input | Role | Evidence status |
|---|---|---|
| `docs/parking3.md` | Binding R0 brief, evidence vocabulary, deferral policy, mandatory report contract | `DESIGN_SPEC_VERIFIED` |
| `docs/instructions.md` | Phase 4A master packet, fused V2 specification, blueprint amendments, lane sequence | `DESIGN_SPEC_VERIFIED` |
| `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-total-recon-packet.md` and evidence directory | Current implementation inventory, controls, configuration dictionary, state matrix, search ledger | `SOURCE_VERIFIED` |
| `...phase-04a-channel-hub-security-authority-preproduction-report.md` | Preproduction authority findings and closure targets | `SOURCE_VERIFIED`, `TEST_VERIFIED` |
| `...phase-04a-channel-hub-production-security-closure-live-certification.md` | Same-release live catalog, anonymous PostgREST, and remaining authenticated gap | `DB_PROOF_VERIFIED` |
| `docs/parking2.md` and `docs/parkingLot.md` | Security closure and Gate K instructions | `DESIGN_SPEC_VERIFIED` |
| `docs/variant-layer/DECISIONS.md`, `docs/variant-layer-docs/variantContext.md`, `docs/blueprint.md` | Variant Layer boundaries and architectural decisions | `DESIGN_SPEC_VERIFIED` |
| Relevant Phase 3 final/correction/audit/deployment reports | Current Config Core/runtime baseline | `SOURCE_VERIFIED`, `DB_PROOF_VERIFIED` where explicitly live |
| Current frontend, backend, SQL, and contract-test source | Runtime ownership and failure behavior | `SOURCE_VERIFIED`, `TEST_VERIFIED` |

### 3.2 Missing input and effect

The standalone files named `Channel Hub Design Spec v2.html` and the standalone raw blueprint JSX were not found in the repository after bounded filename/content searches. This is an evidence limitation, not a gate blocker: the governing master packet explicitly contains the fused textual V2 specification and binding implementation amendments and states that the standalone visual is a fidelity companion. Pixel-level comparison to the missing standalone artifact is therefore `UNVERIFIED` and belongs to the Opus visual lane; semantic, authority, responsive, and control-truth requirements are sufficiently specified for R1.

## 4. Current architecture

### 4.1 Runtime flow

```text
React Router / VerseNav routeState
  -> Verse manifest renderer
    -> ChatHubLayout regions
      -> Channel Hub feature blocks
        -> verseController routes
          -> verseService / domain services
            -> channelHubChatAuthority + transactional model functions
              -> Supabase/PostgreSQL

Shared side paths:
  Command registry/providers -> existing command panel/action sheet
  Config Core mutation adapter -> structured Config Core mutation endpoint
  resources/moderation/audit -> shared domain services
  presence -> /chat/presence/heartbeat + /chat/active
```

### 4.2 Frontend findings

- `rora-frontend/src/verseNav.jsx` is the current Channel Hub integration owner. It hydrates Verse, room, member, and recipe state, keeps active room/channel objects in local React Router state, selects a first active channel automatically, and marks reads optimistically. It does not have a canonical Channel-Hub URL contract, resume contract, or deterministic invalid-target fallback. Draft/reply state is block-local and lost on remount. Browser back is intercepted for Self Verse and does not currently express Switchboard floor/stage history.
- `rora-frontend/src/Verse.jsx` is the manifest renderer and generic overlay host. It also mounts `SelfVerseCommandLauncher` while the Channel Hub strip exposes Command, so the redesign must converge on the existing universal Command host and avoid duplicate launch affordances. The generic modal path does not have source-proven focus trap/return semantics.
- `rora-frontend/src/layout.jsx` provides `ChatHubLayout` with the legacy topbar/rail/left/center/right arrangement and fixed defaults. The V2 wall/stage/context composition is a recipe-presentation rebuild, not a reason to change every Verse layout.
- `backend-logic/verseArch/templateCompiler/compiler.cjs` emits `chat_hub` and variant-dependent structural navigation blocks. This is current manifest truth, but V2 must not let owner-selected navigation skin become structural authority.
- `rora-frontend/src/chatBlock.jsx` owns 2.5-second message polling, 30-second heartbeat, local draft/reply, multipart send, and optimistic messages. It does not provide persisted reaction/edit/delete/retry semantics. Its current input semantics do not prove V2 multiline/Shift+Enter behavior.
- `rora-frontend/src/channelStageBlock.jsx` owns pins/resource shelf and currently uses a native prompt for note pins. This can reuse backend seams but requires presentation adaptation.
- `rora-frontend/src/memberListBlock.jsx` renders membership by role; it is not the active-presence consumer. The existing `ChatRoomMembersBlock` does consume `/chat/active`, but the canonical Channel Hub compiler does not emit it.
- `rora-frontend/src/verse-channel-hub.css` is 4,866 lines and couples shared and recipe presentation rules. R3 should introduce isolated Switchboard presentation styles and retire legacy rules only after gated parity, not perform a broad rewrite.
- `rora-frontend/src/commands/commandRegistry.js` and `channelHubCommands.js` already provide ordered, role/capability-filtered global/archetype/recipe/member/resource/manifest/runtime commands. This is the Command authority and should be adapted, not forked.

### 4.3 Backend and data findings

- `backend-logic/verseArch/verseController.js` and `verseService.js` already expose room/channel lifecycle, mark-read, setup, recipe state, membership, pins, suggestions, access, room membership, messages/send, summary, presence heartbeat, active participants, and Config Core routes.
- `backend-logic/verseArch/channelHubChatAuthority.js` is the mandatory chat authority resolver. It validates positive IDs, active Verse/room/channel hierarchy, active membership, owner/mod/member role, private-channel membership, read/write/posting policy, same-actor subaccount on writes/presence, and reply room/channel identity. It returns typed failures and must remain the single authorization path.
- Message state currently refreshes by polling; no Channel Hub websocket/realtime stream exists. Config Core invalidation is configuration-only and must not be repurposed for message traffic.
- `/chat/active` is the reusable presence read. It selects recent `verse_chat_presence` rows, intersects them with active Verse membership, clamps window/limit, and uses a canonical collision-resistant channel key. Presence storage does not expose independent room/channel columns, so callers must continue using the server resolver/key builder rather than reconstructing keys.
- Shared Resource services enforce Verse ownership and placement permission; both service/model and the production migration bind channel placement to the same Verse. Private objects are exposed through signed access. No current attachment-to-Resource promotion endpoint exists.
- Shared moderation/report/audit and analytics services already own their respective authorization. Invite/join admission and account/profile projection are also shared services.
- Access approval is deliberately fail-closed: the current route returns `409 ACCESS_APPROVAL_UNSUPPORTED`, performs no grant, and must not emit a false success audit.
- `backend-logic/verseArch/services/recipeInstanceService.js` is the declared single writer/read service for `verse_recipe_instances`. The existing row includes `runtime_flags`, currently inserted as `{}` and returned in recipe-state projection. No bounded per-instance presentation selector exists today.
- Config Core contains global Phase 3 rollout flags and canonical configuration mutation/invalidation. `layoutProfile` remains reserved compatibility data and uncertified; its mutation is forbidden. It is not the Switchboard rollout seam.

## 5. Shared-system disposition ledger

| System | Disposition | Binding R0 decision | Earliest lane |
|---|---|---|---|
| Self Verse manifest rendering | `REUSE_WITH_ADAPTER` | Keep Verse/manifest hydration; add one Channel Hub presentation branch after server resolution. | R1/R3 |
| Channel Hub visual shell | `REBUILD_RECIPE_PRESENTATION` | Build Direction A wall/stage/context as Channel-Hub-only presentation. | R3 |
| Config Core | `REUSE_UNCHANGED` | Canonical owner config, mutation protocol, revision, invalidation, and rollback remain authoritative. | Existing |
| Command registry and host | `REUSE_WITH_ADAPTER` | Reuse providers, filtering, intent dispatch, panel/action sheet; add only bounded focus intents. | R3/R5 |
| Modal/action-sheet host | `EXTEND_SHARED_SYSTEM` | If focus trap/return is missing, fix the shared host once; do not build a Switchboard-only modal authority. | R3/R5 |
| Room/channel transactions | `REUSE_WITH_ADAPTER` | Reuse current server routes/services; adapt presentation and validate missing reorder/policy operations honestly. | R3/R5 |
| Chat authority | `REUSE_UNCHANGED` | Every read/write/presence path resolves through the existing authority module. | All |
| Message polling | `REUSE_WITH_ADAPTER` | Keep bounded stage polling initially; wall uses one aggregate refresh, never one poller per card. | R2/R3 |
| Read markers | `REUSE_WITH_ADAPTER` | Server remains truth; optimistic UI must rollback/refetch on failure. | R3/R4 |
| Active-chat presence | `REUSE_WITH_ADAPTER` | Reuse heartbeat and `/chat/active`; aggregate safely for wall/context. | R2/R5 |
| Resources | `REUSE_WITH_ADAPTER` | Reuse library, placements, permissions, signed access, moderation, cleanup. | R5/R6 |
| Attachment promotion | `BOUNDED_EXTENSION` | Add only after a Resource lifecycle contract exists; unavailable before then. | R6 |
| Invite/join/admission | `REUSE_UNCHANGED` | Existing public/invite-only authority remains truth. | R5 |
| Moderation/report/audit/analytics | `REUSE_UNCHANGED` | Shared services and actor scopes remain truth. | R5/R6 |
| Account/profile projection | `REUSE_WITH_ADAPTER` | Consume current Phase 3 runtime projection; no recipe-name identity shortcut. | R5 |
| Setup | `REUSE_WITH_ADAPTER` | Keep current server task semantics; fix mounting/order before enabling a V2 control. | R5 |
| Semantic navigation state | `BOUNDED_EXTENSION` | Add Channel-Hub-scoped URL/state adapter; do not create Phase 5 routing runtime. | R1 |
| Rollout selector | `BOUNDED_EXTENSION` | Add operational per-instance presentation metadata plus global kill switch; never owner config. | R1 |
| Legacy Channel Hub CSS/layout | `REPLACE_AFTER_PARITY` | Keep behind legacy branch until gated parity, then remove bounded dead rules/components. | R3/R8 |
| Dock runtime | `DEFER_PHASE_7` | Reserve inactive state only; no general dock authority in R1–R3. | R7 |
| New roles | `DEFER_PHASE_8` | Current owner/mod/member and honest outsider/visitor states only. | R8 |
| Inbox/notices/ACPv2 | `DEFER_PHASE_9` | Do not invent unread-notice authority. | R9 |
| Alternate Channel Hub layouts | `DEFER_LAYOUT_PHASE` | Switchboard only. | Later |

## 6. Normative action-authority map

`Actor` below names server-authoritative roles, not visual visibility. Every mutation remains authenticated and server-validated; the client never grants capability.

| Visible action/state | Current owner/source | Authorized actor | Authority seam and failure truth | Idempotency / invalidation | Disposition / phase |
|---|---|---|---|---|---|
| Select room/channel | `VerseNav` local state | any actor with server-proven read access | validate via hydration/message authority; invalid/private returns typed deny and no content | URL replace/push must be deterministic; mark-read separate | Adapt R1/R3 |
| Load channel/messages | chat GET + `getChatMessages` | active authorized member; policy-controlled visitor only if server permits | `channelHubChatAuthority`; fail closed on hierarchy, membership, privacy, read policy | GET + bounded polling/refetch | Reuse R2/R3 |
| Send message | `/chat/send` + `sendChatMessage` | active owner/mod/member with write/post permission and owned subaccount | same authority plus exact target/reply; typed 4xx/409 | R4 must add stable retry key before claiming retry-safe; refetch on success | Adapt R4 |
| Retry failed send | optimistic client only | same as send | rerun full send authority; never trust prior client decision | same idempotency key must dedupe | Extension R4 |
| Discard failed send | client state | sender | local removal only; no server mutation unless a draft exists server-side | locally idempotent | Adapt R3/R4 |
| Reply / restore reply | `ChatBlock` local reply | same actor as send | reply must resolve in exact Verse/room/channel | restore from semantic session state only; never cross-channel | Contract R1, adapt R3/R4 |
| Attach file | multipart chat send | same actor as send | file policy plus message authority; current persisted attachment capability is bounded | upload/send failure must be explicit and cleanup defined | Adapt R4 |
| Mark read | channel read route | active readable member | server verifies membership/channel | upsert/idempotent; optimistic UI rolls back on fail | Adapt R3 |
| Mark unread | no proven current mutation | active readable member | requires bounded read-marker endpoint contract | idempotent target cursor/time | Honest unavailable until R4 |
| Create room | room service | owner/mod only where current policy permits | server role + Verse scope | mutation response/refetch | Reuse R5 |
| Edit/archive room | room service | owner/mod per current service | server role + Verse/room scope | archive idempotency must be asserted | Reuse R5 |
| Reorder room | no proven route | owner/mod only if added | new bounded transactional mutation | revision/idempotency required | Honest unavailable; evaluate R5 |
| Create channel | channel service | owner/mod | server role + parent Verse/room | mutation response/refetch | Reuse R5 |
| Edit/archive channel | channel service | owner/mod | server role + exact hierarchy | archive idempotency and active fallback | Reuse R5 |
| Reorder channel | no proven route | owner/mod only if added | new bounded transactional mutation | revision/idempotency required | Honest unavailable; evaluate R5 |
| Edit channel policy | current channel edit fields only where supported | owner/mod | backend allowlist; private/read/write policy server-enforced | refetch authority projection | Reuse supported subset R5; hide rest |
| Pin/unpin | pins service | current server-authorized owner/mod/member subset | server Verse/channel scope | duplicate pin/delete and audit semantics tested before claim | Adapt R5/R6 |
| Resource browse/place/remove | Resource service | viewable member; place/remove by server permission | Resource ownership + same-Verse target + signed private access | idempotent placement/removal and cleanup | Reuse R5/R6 |
| Promote attachment to Resource | absent | server-authorized Resource creator | must bind original attachment, Verse, storage, moderation and cleanup | explicit replay key and rollback | Honest unavailable; extension R6 |
| Request access | access request route | authenticated outsider/member as current policy allows | server Verse policy | duplicate/conflict semantics retained | Reuse R5 |
| Approve access | deliberately unsupported | nobody in current product | `409 ACCESS_APPROVAL_UNSUPPORTED`; no grant/no false audit | unchanged state | Honest unavailable R1–R5 |
| Invite/join/admit | shared Verse admission | actor defined by existing route; owner/mod for privileged admission | invite token/privacy/membership service | replay/duplicate behavior remains server-owned | Reuse R5 |
| Open member profile / account update | account routes/projection | viewer subject to visibility; self for updates | current account serialization and same-actor checks | refetch account projection | Reuse/adapt R5 |
| Heartbeat presence | chat presence service | active authorized actor using owned subaccount | canonical target resolver and same actor | upsert by canonical lane; TTL/window expiry | Reuse R2/R5 |
| Read active presence | `/chat/active` | actor with channel read authority | membership-intersected bounded list | aggregate refresh, no card polling | Adapt R2/R5 |
| Report content/member/resource | moderation report service | authenticated eligible reporter | server resolves target in Verse and snapshots safe metadata | duplicate policy server-owned | Reuse R5/R6 |
| Moderate report/target | moderation service | owner/mod per current policy | exact Verse role and target resolution | idempotent target state; audit event | Reuse R5/R6 |
| View stats/audit | analytics/audit services | owner/mod for stats; owner where audit is owner-only | server role checks | read/refetch | Reuse R5/R6 |
| Edit identity/design/banner | Config Core adapter plus supported transactional twins | owner only | structured mutation registry, revision/idempotency, relational twins | Config revision + invalidation; conflicts explicit | Reuse R5 |
| Reset design | Config Core command | owner only | allowlisted `RESET_DESIGN_TO_DEFAULT` | revision/idempotency + invalidation | Reuse R5 |
| Complete setup | setup route/service | owner/mod only as current service permits | server task truth; current client mounting/order must be corrected | task completion idempotency/refetch | Adapt R5; unavailable before fix |
| Open Command | universal Command host | authenticated actor; commands filtered by role/capability | existing registry/provider/intent dispatcher | no duplicated host; command mutation rules unchanged | Reuse/adapt R3/R5 |
| Load wall summary | absent aggregate contract | any actor with server-proven channel reads | one server aggregate applies existing authority per visible channel | cursor + ETag/revision or bounded poll; no N+1 pollers | Extension R2 |
| URL/deep link | no CH contract | actor still reauthorized on resolve | only IDs are accepted; invalid/denied target falls back without leak | replace canonicalized URL; deterministic history | Extension R1 |
| Resume/draft/reply/scroll | local component state | current actor/session | IDs revalidated; draft body is not placed in URL | session-scoped keys; content persistence deferred pending privacy decision | Contract R1, implement R3/R4 |
| Open/jump/close dock | no current runtime | none in R1–R3 | inactive reserved state only | no mutation | Defer R7 |
| Inbox/notices | no local authority | none in Phase 4A | do not synthesize notice/read truth | none | Defer Phase 9 |
| Reactions | no route/model contract | none until implemented | disabled/absent, never optimistic-only | future idempotent add/remove required | Honest unavailable; later phase |
| Slow mode | no proven policy authority | none until implemented | do not render active control | none | Honest unavailable; later policy phase |
| Mute | no proven preference/notification authority | none until implemented | do not imply notification state | none | Honest unavailable; Phase 9 or later |

## 7. V2 control-truth ledger

| V2 surface/control/state | R0 truth | Required presentation behavior | Phase |
|---|---|---|---|
| Header / Verse identity | `REAL_REUSE` | Current identity projection; no recipe-key shortcut | R3 |
| Living-node wall | `BOUNDED_EXTENSION` | One authorized aggregate endpoint and one refresh owner | R2/R3 |
| Node/card latest message | `BOUNDED_EXTENSION` | Safe, bounded projection; no content for hidden/locked channels | R2 |
| Node unread count / JUMP | `REAL_REUSE_WITH_ADAPTER` | Read-marker truth; jump resolves message/anchor or deterministic fallback | R2/R3 |
| Node active-member minis | `REAL_REUSE_WITH_ADAPTER` | Reuse `/chat/active` authority through aggregate | R2 |
| Media preview | `BOUNDED_EXTENSION` | Only public-safe/signed-safe metadata; never raw private URL | R2/R6 |
| Room collapse | `CLIENT_PRESENTATION_STATE` | Local/session preference, not Config Core | R3 |
| `+CHANNEL` | `REAL_REUSE_WITH_ADAPTER` | Role-filtered, existing create route, honest failure | R5 |
| Focused channel stage | `REAL_REUSE_WITH_ADAPTER` | Existing messages/send/read authority | R3/R4 |
| PEOPLE pane | `REAL_REUSE_WITH_ADAPTER` | Membership plus separately labeled active presence | R3/R5 |
| MATERIAL pane | `REAL_REUSE_WITH_ADAPTER` | Resource library/placements and signed access | R5/R6 |
| REFER pane | `BOUNDED_EXTENSION` | Pure presentation over current pins/rules/policy fields; omit unknown truth | R5 |
| Pane toggles | `CLIENT_PRESENTATION_STATE` | Accessible selected state; optional URL only if R1 contract chooses | R3 |
| Command | `REAL_REUSE_WITH_ADAPTER` | One universal host; bounded focus intents | R3/R5 |
| Optional real inbox | `DEFER_PHASE_9` | Omit; do not use a decorative badge | Phase 9 |
| Reply | `REAL_REUSE_WITH_ADAPTER` | Exact-channel reply authority | R3/R4 |
| Pin | `REAL_REUSE_WITH_ADAPTER` | Current server permission/audit behavior | R5 |
| Report | `REAL_REUSE_WITH_ADAPTER` | Shared moderation target resolver | R5/R6 |
| Attach | `REAL_REUSE_WITH_ADAPTER` | Current bounded attachment capability, with explicit progress/failure | R4 |
| Retry | `HONEST_UNAVAILABLE` until stable idempotency | Hide/disable with explanation; no duplicate-risk retry claim | R4 |
| Discard | `CLIENT_PRESENTATION_STATE` | May discard failed local optimistic item | R3/R4 |
| Reactions | `HONEST_UNAVAILABLE` | Omit, no inert icons | Later |
| Edit/delete message | `HONEST_UNAVAILABLE` | Omit unless backend contract is added | Later |
| Unread marker | `REAL_REUSE_WITH_ADAPTER` for read progression | Render from server truth; rollback failed optimistic state | R2/R3 |
| Mark unread | `HONEST_UNAVAILABLE` | Omit until server mutation exists | R4/later |
| Member Mention | `REAL_REUSE_WITH_ADAPTER` | Composer insertion only after selected member is visible/eligible | R5 |
| Member Drops | `REAL_REUSE_WITH_ADAPTER` | Resource/member projection; no invented drop class | R5/R6 |
| Member Report | `REAL_REUSE_WITH_ADAPTER` | Shared moderation service | R5 |
| Member Manage | `REAL_REUSE_WITH_ADAPTER` | Owner/mod-only existing membership operations | R5 |
| Pins/rules | `REAL_REUSE_WITH_ADAPTER` | Show fields with real server source; no decorative policies | R5 |
| Resource promotion from attachment | `HONEST_UNAVAILABLE` | Omit until bounded Resource extension | R6 |
| Access approve | `HONEST_UNAVAILABLE` | Show unsupported state or omit; preserve 409 | R5 |
| Slow mode | `HONEST_UNAVAILABLE` | Omit | Later |
| Mute | `DEFER_PHASE_9` | Omit | Phase 9 |
| Real dock / jump / close / composer | `DEFER_PHASE_7` | R1 state reserves inactive dock only; no visible interactive dock | R7 |
| Phone floor | `BOUNDED_EXTENSION` | Same wall data/authority, responsive presentation | R3 |
| Phone chips/sheets | `REUSE_WITH_ADAPTER` | Existing action-sheet/modal host, accessible focus and return | R3/R5 |
| Phone Exit | `REAL_REUSE_WITH_ADAPTER` | Existing Verse navigation authority, not browser-history hacks | R3 |
| 1440/1280/1024/768/390/320 and 200% zoom | `DESIGN_SPEC_VERIFIED` | Fixture/visual acceptance matrix; no horizontal loss of core controls | R1 fixture/R3 |
| Floorplan/Concourse variants | `DEFER_LAYOUT_PHASE` | Do not render alternate layout selector | Later |

### 7.1 Opus visual-lane handoff

- Unavailable controls must be absent or explicitly disabled with a truthful reason; visual fidelity does not authorize decorative functionality.
- The approved substitutes are existing Command, shared action sheet/modal, shared membership/resource/moderation/account services, and current owner/mod/member vocabulary.
- The V2 shell may visually reserve future space only where the ledger explicitly says reserved inactive state; it may not create dock, inbox, reaction, slow-mode, mute, access-approval, or new-role behavior.
- Visual fixtures may simulate states, but each simulated state must be tagged `FIXTURE_ONLY` and must not be wired to a fake production action.

## 8. Presence model and adapter recommendation

### 8.1 Current ownership

Presence is already a server-owned Channel Hub capability:

- write: `POST /chat/presence/heartbeat`;
- read: `GET /chat/active`;
- service: `heartbeatChatPresence`, `getActiveChatMembers`, and the authorized presence-lane resolver;
- storage: `verse_chat_presence` keyed by Verse type, canonical channel key, and subaccount, with `last_seen_at`;
- authority: exact Verse/room/channel resolution, active membership, same-actor subaccount on write, active-membership intersection on read;
- freshness: bounded time window and result limit.

The current Channel Hub member rail is not an active-presence view. It renders membership. A separate current component consumes `/chat/active`, but the canonical compiler does not mount it for this recipe. This is an integration gap, not missing backend authority.

### 8.2 Bounded Switchboard adapter

R2 should reuse the service resolver and expose presence as a bounded aggregate inside the wall summary: `activeCount`, plus a small safe list of member projections. R3/R5 may use the same adapter for the PEOPLE pane. The UI must label membership and active presence separately, expire stale presence, and never infer online status from membership or message authorship.

Do not:

- reconstruct canonical channel keys in the browser;
- query `/chat/active` once per wall card;
- leak a user/subaccount from a private or otherwise unreadable channel;
- treat heartbeat failure as permission to display stale indefinite presence;
- reuse Config Core realtime invalidation as presence transport.

`R0-PRES-01` — **P2 / SAFELY DEFERRED TO R2:** current canonical Channel Hub presentation does not consume its existing presence read. The adapter above closes the presentation gap without new authority.

## 9. Rollout and rollback plan

### 9.1 Current truth

There is no current per-instance Channel Hub presentation flag. Phase 3 rollout flags are global Config Core/runtime safety switches. `layoutProfile` is reserved and uncertified. Owner design/profile mutation is not allowed to choose structural Channel Hub layout. R0 therefore rejects both an assumed existing flag and owner-controlled layout as rollout mechanisms.

### 9.2 Recommended seam

Add a bounded operational resolver at the existing recipe-instance service boundary:

```json
{
  "presentation": {
    "channel_hub": "switchboard_v2"
  }
}
```

The value resides in `verse_recipe_instances.runtime_flags` for the one active instance, with a new global emergency kill switch. It is deployment/cohort metadata, not canonical owner configuration. The backend must project only a sanitized resolved field such as `presentationKey`; it must not expose arbitrary operational flags to the client.

Resolution is fail-closed to legacy:

1. global kill/off -> `channel_hub_legacy`;
2. no active `channel_hub` recipe instance -> existing non-Switchboard behavior;
3. active Channel Hub instance with exact allowlisted key -> `channel_hub_switchboard_v2`;
4. missing, malformed, or unknown value -> `channel_hub_legacy`.

The frontend gets one integration branch after Verse/recipe-state hydration. It must not scatter flag checks through components.

### 9.3 Mutation and operator constraints

- No owner-facing route or Config Core mutation can write the presentation key.
- The operational writer must verify exact active instance and `recipe_key=channel_hub`, use bounded allowlisted values, log through existing audit/logger utilities, and preserve unrelated runtime flags.
- Because `recipeInstanceService.js` declares itself the single writer, R1 must extend that service rather than add direct table writes in unrelated code.
- If the existing recipe-state response currently includes raw `runtime_flags`, R1 must replace that with a safe resolved projection for this purpose without breaking existing required response fields.
- No schema migration is required for this seam. If implementation discovers a contract that makes `runtime_flags` unsuitable, R1 must return to the architecture gate rather than silently repurpose Config Core.

### 9.4 Rollout and rollback proof

R1 tests must cover two active Channel Hub fixtures independently: legacy/off and Switchboard/on. They must also prove unknown values return legacy, predefined/pinned and non-Channel-Hub Verses are unchanged, no canonical config revision changes, and rollout does not mutate rooms/channels/messages/resources/memberships. Rollback is global kill or clearing the per-instance key; it changes presentation only and preserves all data.

`R0-ROLL-01` — **P1 prerequisite / bounded R1 work:** the seam does not exist yet. The proposed seam is source-grounded in the active recipe-instance boundary and requires no schema or authority fork. R1 may proceed only while implementing and testing it before any Switchboard production exposure.

## 10. Phase-boundary enforcement

| Boundary | R0 lock |
|---|---|
| Phase 4A vs Phase 5 Runtime | R1–R7 may build Channel-Hub-specific semantic state and presentation adapters only. No generalized runtime engine. |
| Switchboard vs alternate layouts | Direction A Switchboard only; Floorplan/Concourse and layout selection are later. |
| Existing roles vs Phase 8 | owner/mod/member plus truthful outsider/denied fixture states only; no role schema expansion. |
| Command vs new shell | Existing universal Command host/providers remain the sole command surface. |
| Config Core vs transactional state | Config Core owns canonical owner configuration; rooms/channels/messages/reads/presence/resources remain transactional services. |
| Presentation rollout vs owner config | Operational recipe-instance metadata selects presentation; owners cannot select structural layout through design config. |
| Dock | inactive reserved state in R1, real dock no earlier than R7. |
| Inbox/notices/ACPv2 | Phase 9; no decorative or local-only substitute. |
| Creator defaults | Phase 10; R0 does not change creation defaults. |

`R0-PHASE-01` — **CLOSED_DESIGN:** raw blueprint assumptions that all owner actions use Config Core, a rollout flag already exists, presence must be newly invented, the dock lands early, new roles/inbox/layouts are in scope, or Command should be rebuilt are superseded by the binding master-packet amendments and this ledger.

## 11. R1 semantic-state and fixture contract

### 11.1 Semantic state

R1 must define a versioned Channel-Hub-only state contract with this minimum shape:

```js
{
  version: 1,
  verseId,
  view: "floor" | "channel",
  primary: {
    roomId: null,
    channelId: null,
    replyToMessageId: null,
    scrollAnchorId: null,
    pendingJump: null
  },
  entry: {
    mode: "first" | "resume" | "deep_link",
    fallbackReason: null
  },
  resume: {
    lastValidRoomId: null,
    lastValidChannelId: null
  },
  dock: {
    status: "inactive",
    target: null
  }
}
```

Binding rules:

- URL contains stable IDs, not names or client-trusted policy. Exact query/path spelling is an R1 contract decision and remains Channel-Hub-scoped.
- resolution precedence is valid authorized deep link, then valid authorized resume pointer, then first-entry floor;
- invalid, archived, cross-Verse, private-denied, or missing targets fall back deterministically without leaking names/content;
- the server reauthorizes every resolved target;
- draft body is not placed in URL. R1 must explicitly decide whether it remains memory/session-only; durable local storage requires a privacy decision;
- reply and scroll anchors are channel-scoped and cleared with an explicit fallback reason when invalid;
- browser history represents floor/channel transitions without trapping Exit or global navigation;
- dock stays inactive through R1–R3.

### 11.2 Deterministic fixture matrix

Opus and Codex must share one fixture vocabulary:

| Dimension | Required cases |
|---|---|
| Load | empty, normal, busy, burst, dense (`30+` channels, `500+` messages, `200+` members) |
| Content | long Verse/room/channel/member names, long messages, links, attachment, removed/restricted item |
| Actor | owner, moderator, member, visitor/outsider, denied, inactive membership |
| Channel | public/readable, private member, private outsider, archived, posting-disabled/read-only |
| Network/state | initial load, loading, empty, stale, offline, recoverable error, typed denial |
| Navigation | first entry, valid resume, valid deep link, invalid ID, cross-Verse ID, archived target, browser back/forward |
| Controls | real, permission-hidden, honest unavailable, deferred, error/retry where contract exists |
| Responsive | 1440, 1280, 1024, 768, 390, 320, and 200% zoom |
| Presentation flag | legacy/off, Switchboard/on, unknown value, global kill |

Fixtures must be deterministic, synthetic, and tagged `FIXTURE_ONLY`. They may not depend on production data or imply unsupported server behavior.

## 12. R2 wall-summary and presence contract

R2 should define one authorized, paginated summary endpoint, not a composition of browser-side per-card calls. A target response shape is:

```js
{
  verseId,
  generatedAt,
  cursor,
  nextCursor,
  rooms: [{
    id,
    name,
    channels: [{
      id,
      roomId,
      slug,
      name,
      kind,
      topic,
      readPolicy,
      postingState,
      latest: {
        messageId,
        createdAt,
        safeText,
        author: { subaccountId, displayName, avatarUrl }
      },
      unreadCount,
      presence: {
        activeCount,
        members: [{ subaccountId, displayName, avatarUrl }]
      },
      mediaPreview: { kind, resourceId, safePreviewUrl },
      activityAt
    }]
  }]
}
```

All fields are optional where authority or data absence requires omission. Hidden/private-denied channels should normally be omitted. If product requires a locked placeholder, it must be an explicit, content-free representation with no channel topic, author, message, resource, or presence leakage.

The service must apply existing chat authority per candidate lane, batch data access, cap rooms/channels/member minis/text lengths, use cursor pagination, and avoid N+1 message/presence/resource reads. R2 performance proof must inspect/index the live query plan or production-shaped PostgreSQL fixture for channel messages by `(channel_id, created_at)`, read markers by actor/channel, presence by canonical lane and `last_seen_at`, active room/channel status/policy, and Resource placement by Verse/scope. The browser owns one wall refresh lifecycle.

No R2 aggregate may weaken the current direct message/presence/resource endpoints. A summary response is a read projection, not new action authority.

## 13. R1–R3 file and lane ownership

Exact new filenames may be finalized in R1, but ownership boundaries are binding.

### 13.1 Codex lane

- R1: semantic-state contract/resolver, rollout resolver/service projection, backend and contract tests, typed schemas.
- R2: wall aggregate controller/service/model/policy contract, authority batching, presence projection, query/index proof, backend tests.
- R3: data adapter and contract tests only; final integration into shared owners occurs in an explicitly scheduled single-editor window.

Likely existing owners include:

- `backend-logic/verseArch/services/recipeInstanceService.js`;
- `backend-logic/verseArch/verseController.js`;
- `backend-logic/verseArch/verseService.js`;
- `backend-logic/verseArch/channelHubChatAuthority.js` (reuse; change only if a proven aggregate need cannot be expressed by composition);
- `rora-frontend/src/verseNav.jsx` for the scheduled integration window;
- new Channel-Hub-scoped schemas/adapters/tests under the nearest existing frontend/backend domains.

### 13.2 Opus lane

- R1: deterministic fixture catalog, token/accessibility checklist, responsive/visual acceptance harness.
- R2: wall/node visual components against fixture/typed aggregate only; no server authority or production route invention.
- R3: Switchboard wall/stage/context components and isolated presentation styles; responsive and accessibility evidence.

The proposed frontend home is a new, isolated Channel Hub feature directory following the repository's naming convention chosen at R1; Opus must not move unrelated shared components merely to match a conceptual directory in the brief.

### 13.3 Single-editor / prohibited-concurrency files

The following are merge hotspots and may have only one active editor during integration:

- `rora-frontend/src/verseNav.jsx`;
- `rora-frontend/src/Verse.jsx`;
- `rora-frontend/src/layout.jsx`;
- `rora-frontend/src/verse-channel-hub.css`;
- `backend-logic/verseArch/templateCompiler/compiler.cjs`;
- shared block-payload/manifest registries;
- `rora-frontend/src/commands/commandRegistry.js` and shared Command/action-sheet/modal hosts;
- package manifests and lockfiles.

Merge order is: **R2 typed data contract → Opus fixture-driven shell → scheduled Codex integration/authority tests**. Neither lane may independently change a shared hotspot while the other lane holds it.

## 14. Bounded security matrix

Status vocabulary is the governing R0 vocabulary. A closed source/test row can still carry the explicit authenticated-live residual; this does not relabel the earlier Gate K verdict.

| ID | Risk / invariant | Evidence | R0 status | Residual / R1 effect |
|---|---|---|---|---|
| CH-P0-01 | Cross-Verse/cross-room/channel message read | exact hierarchy/membership/private/read-policy resolver; 14/14 authority contract; 75/75 handler/account/moderation suite | `CLOSED_SOURCE_TEST_DB` | authenticated production multi-instance proof deferred; R1 may proceed |
| CH-P0-02 | Cross-Verse send/reply/sender/presence | same-actor subaccount, exact target/reply, authorized presence lane; source and tests | `CLOSED_SOURCE_TEST_DB` | authenticated production actor matrix deferred; R1 may proceed |
| CH-P0-03 | Direct client access to five protected tables | FORCE RLS, no client policies/grants, exact service grants; 47 direct role-operation denials; live same-SHA catalog and anonymous zero-row/denial evidence | `CLOSED_LIVE_OBSERVED` | authenticated PostgREST zero-row proof deferred; R1 may proceed |
| CH-D005-A | Missing/private/nonmember/inactive role-policy bypass | typed fail-closed resolver and handler tests | `CLOSED_SOURCE_TEST_DB` | live negative matrix deferred |
| CH-D005-B | Read-marker/pin mutation/audit bypass | current service authorization and bounded contract evidence | `CLOSED_SOURCE_TEST_DB` | live idempotency/delete/audit proof deferred; R3/R5 must preserve |
| CH-ID-01 | Cross-user account/profile projection or update | current account routes, serialization tests, actor-derived identity, Phase 3 projection | `CLOSED_SOURCE_TEST_DB` | same-instance/cross-instance live identity proof deferred |
| CH-RES-01 | Cross-Verse Resource placement/private URL/cleanup | service/model checks, database trigger, lifecycle/moderation/private-storage suites, same-release migration | `CLOSED_SOURCE_TEST_DB` | authenticated live placement/signed access/cleanup proof deferred |
| CH-ACC-01 | Access approval grants despite unsupported capability | explicit `409`, no supported approval mutation | `CLOSED_SOURCE_TEST_DB` | authenticated live unchanged/no-grant/no-false-audit proof deferred |
| CH-ROLL-01 | Presentation rollout mutates authority/data or becomes owner config | existing instance boundary identified; bounded seam specified | `SAFELY_DEFERRED` | prerequisite R1 implementation/tests; no exposure before closure |
| CH-PRES-01 | Membership is displayed as live presence or leaks private actors | existing authorized active endpoint and adapter constraint | `SAFELY_DEFERRED` | R2 integration work; no new authority |

There is no active bypass accepted for R1. The sole live-security residual is a durable certification obligation whose execution needs authenticated production actors and data that R0 did not create.

## 15. Deferred authenticated-live certification ledger

Default checkpoint for every row: **post–Variant Layer / pre-external-user**. The release owner may pull a row into R8/R9 when two private synthetic Channel Hub Verses and their authenticated actors can be created and destroyed safely. Automation should reuse the existing live-probe style, redact credentials/content, and record fixture IDs only in ephemeral output.

| Deferral ID | Actors / fixture | Required proof | Expected result | Automation target |
|---|---|---|---|---|
| R0-SEC-DEFER-01 | authenticated owner/member/mod plus anon; five protected tables | PostgREST SELECT/INSERT/UPDATE/DELETE attempts | zero rows/no mutation for authenticated and anonymous clients; service path still works | bounded authenticated REST probe |
| R0-SEC-DEFER-02 | two private synthetic Channel Hub Verses A/B with separate owners | create exact disposable fixture and verify ownership isolation | separate owners/members/subaccounts, no shared authority | fixture provision/teardown script |
| R0-SEC-DEFER-03 | A owner/member/mod | same-instance room/channel/message/reply/sender/presence positives | authorized operations succeed and return only A | authenticated HTTP probe |
| R0-SEC-DEFER-04 | A actors against B | cross-Verse room/channel/message/reply/sender/presence | typed 403/404/validation denial; no B content or mutation | negative matrix probe |
| R0-SEC-DEFER-05 | nonmember, inactive member, private outsider, missing role/policy | all read/write/presence paths | fail closed; no names/content/presence leakage | negative matrix probe |
| R0-SEC-DEFER-06 | A owner/mod/member | read-marker replay; pin create/delete and audit | idempotent marker; authorized pin behavior; correct audit; no duplicate/false event | mutation/audit probe |
| R0-SEC-DEFER-07 | A/B actors and public/private Resource | placement, signed private access, cross-Verse denial, channel cleanup | same-Verse only, short-lived safe access, cleanup complete | Resource lifecycle probe |
| R0-SEC-DEFER-08 | A/B users/subaccounts | account/profile projection and update | own/current scoped data only; cross-user update denied | identity probe |
| R0-SEC-DEFER-09 | requester plus owner/mod on unsupported approval | access request conflict/approval attempt | `409` unchanged; no membership grant; no false success audit | access probe |
| R0-SEC-DEFER-10 | fixture owner/operator | teardown, final health, catalog/row counts/digest | all synthetic rows/objects removed; health green; protected-table posture/digest unchanged except expected audit retention policy | cleanup/final-health probe |

No row above is waived. If any deferred probe reveals a bypass, external-user exposure is blocked and the finding reopens at P0/P1 severity regardless of R0's current green architecture verdict.

## 16. Test ledger

All commands ran from `/home/iamnaym0ri/projects/rora` against audited HEAD unless noted.

| Command / evidence | Result | Classification |
|---|---|---|
| `node backend-logic/tests/channelHubSecurityAuthorityContract.mjs` | PASS — 14/14 | `TEST_VERIFIED`, current source/fixture |
| `vitest` for `channelHubAccountRoutes`, `channelHubAuthorityHandlers`, `channelHubMemberModeration` | PASS — 3 files, 75/75 | `TEST_VERIFIED`, current source/fixture |
| `node backend-logic/tests/channelHubAccountSerialization.mjs` | PASS — 24/24 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubModerationServiceContracts.mjs` | PASS — 8 cases | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubPhase2Contracts.mjs` | PASS — 16/16 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs` | PASS — 5/5; 47 direct role-operation denials; migration checksum exact | `TEST_VERIFIED`, production-shaped embedded PostgreSQL |
| `node backend-logic/tests/verseResourcesContract.mjs` | PASS — 125/125 | `TEST_VERIFIED` |
| Resource end-to-end, cleanup, moderation, private-storage contract chain | PASS — 1 + 12 + 23 + 27 | `TEST_VERIFIED` |
| Command registry + Verse/Channel Resource frontend contract chain | PASS — 153 + 34 + 15 | `TEST_VERIFIED` |
| `vitest backend-logic/tests/runtimeControlsRealtime.test.mjs` | PASS — 4/4 | `TEST_VERIFIED` |
| `node backend-logic/tests/variantLayerMutationCommandRegistryContract.mjs` | PASS — 17/17 | `TEST_VERIFIED` |
| `node --env-file=backend-logic/.env backend-logic/tests/variantLayerClientInvalidationContract.mjs` | PASS — 19/19 | `TEST_VERIFIED`; environment required for module initialization, assertions remain fixture/local |
| `npm --prefix backend-logic run check:syntax` | PASS | `TEST_VERIFIED` |
| `npm --prefix rora-frontend run build` | PASS — 2,105 modules | `TEST_VERIFIED`; two existing CSS comment parse warnings and chunk-size warnings retained as debt |
| `curl -sS --max-time 20 https://api.rorasocial.com/health` | PASS — status `ok`, exact deployed SHA, all required workers/features healthy | `DB_PROOF_VERIFIED`, live read-only observation |
| Prior same-release Gate K catalog/anonymous REST evidence | PASS for catalog and anonymous paths; authenticated matrix unavailable | `DB_PROOF_VERIFIED` with explicit deferral; Gate K remains YELLOW |

One initial invocation of `variantLayerClientInvalidationContract.mjs` without `--env-file` failed during module initialization on missing `SUPABASE_URL`; it executed no assertions. The correctly configured rerun passed 19/19. This is a harness invocation correction, not a product failure.

Expected warning/error logs in negative fixtures (permission denials, unavailable storage, fail-soft moderation state change, and Redis fallback in test initialization) were asserted branches, not test failures.

## 17. Findings and dispositions

### Fixed / closed by existing implementation

- `R0-SEC-01` — **CLOSED:** exact Channel Hub read/write/reply/sender/presence authority is centralized and fail-closed.
- `R0-SEC-02` — **CLOSED:** protected Resource/moderation/audit tables have force-RLS/ACL closure with repeatable PostgreSQL proof and same-release live observation.
- `R0-AUTH-01` — **CLOSED:** Config Core, transactional room/channel/chat state, Resource, moderation, admission, identity, and Command ownership boundaries are identifiable and reusable.
- `R0-CTRL-01` — **CLOSED_DESIGN:** every named V2 control has a real/adapt/extension/unavailable/deferred disposition; decorative functionality is prohibited.
- `R0-PHASE-01` — **CLOSED_DESIGN:** Phase 4A boundaries and raw-blueprint amendments are locked.

### Partially fixed / bounded prerequisites

- `R0-ROLL-01` — **P1 / R1 prerequisite:** no current per-instance presentation selector. Implement the bounded recipe-instance operational seam and global kill switch before exposure.
- `R0-AUTH-02` — **P2 / R1–R4:** current navigation, deep-link, resume, draft/reply/scroll, and retry semantics are component-local or absent. R1 defines state; R3/R4 implement it.
- `R0-PRES-01` — **P2 / R2:** backend presence exists but the canonical Channel Hub membership rail does not consume it. Reuse via aggregate adapter.
- `R0-AUTH-03` — **P2 / R5:** setup server behavior exists, but current client mounting/order is not sufficient to expose the V2 setup action safely.

### Deferred

- `R0-SEC-DEFER-01` through `R0-SEC-DEFER-10` — authenticated production, two-private-Verse security certification. Accepted only at the named checkpoint and never waived.
- Real dock to R7; new roles to Phase 8; inbox/notices/ACPv2 and mute semantics to Phase 9; creator defaults to Phase 10; alternate layouts to a later layout phase.

### Audit mismatches / debt

- The standalone V2 HTML/raw JSX fidelity artifacts are missing; the fused textual spec is sufficient for R0/R1, but pixel fidelity remains `UNVERIFIED` until Opus visual evidence.
- The frontend production build succeeds with two CSS parse warnings caused by comment-like prose in a large stylesheet and with large-chunk warnings. This pre-existing debt is not an R0 security or architecture blocker, but the R3 isolated-style lane should avoid propagating it.
- Current optimistic mark-read behavior does not visibly restore server truth on failure; R3 must add rollback/refetch without changing the server contract.
- The current UI can mount duplicate Command affordances. R3 must converge on one universal host.
- Raw `runtime_flags` appears in current recipe-state projection. R1 rollout work must expose only the bounded resolved presentation field needed by the client while preserving required response contracts.

## 18. Residual risk

The highest residual is not an identified source bypass; it is lack of authenticated same-instance/cross-instance production proof with two private synthetic Verses. Source, production-shaped PostgreSQL, contracts, live catalog, and anonymous PostgREST evidence reduce but do not eliminate deployment-identity risk. That residual remains release-relevant until the deferred ledger is completed.

The next risks are implementation risks: scattering rollout checks, exposing raw operational flags, letting the wall create N+1 pollers or private previews, treating membership as presence, duplicating Command/modal authority, or enabling attractive V2 controls before their backend contracts exist. The ownership and control ledgers are intended to prevent those failures.

## 19. Next recommendation

Authorize only:

1. the R1 Codex lane for semantic-state schema/resolution, bounded rollout seam/projection, and contract tests;
2. the R1 Opus lane for deterministic fixtures, responsive/token/accessibility acceptance, and visual-only truth states.

Do not authorize R2 until R1 proves legacy/on/unknown/kill rollout behavior, deterministic navigation fallback, fixture vocabulary, and no mutation of canonical config or transactional data. Do not authorize external-user exposure until the deferred authenticated-live ledger is complete.

## 20. Files changed

- Added `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r0-architecture-security-gate-report.md`.
- No frontend, backend, SQL, migration, configuration, fixture, deployment, or production data file changed.
- Pre-existing dirty/untracked user files were preserved.

## 21. Final statement

R0 GREEN — recommend authorizing the R1 Codex contracts lane and Opus fixture lane; retain the deferred authenticated-live security ledger for the post–Variant Layer/pre-external-user certification pass.
