---
doc_key: variant_layer_phase_04a_channel_hub_total_recon_packet
title: "Variant Layer Phase 04A — Channel Hub total recon packet"
date: 2026-07-18
status: complete_recon_red_security_stop
---

# Variant Layer Phase 04A — Channel Hub total recon packet

## 1. Executive verdict and confidence

**Recon verdict: RED.** The system can be described deeply enough to design from, but it cannot be certified safe or complete under the brief's exit rules. Three source/runtime-verified P0 authorization boundaries exist beyond the two known D-005 gaps:

1. explicit `room_id`/`channel_id` chat reads do not bind the target room/channel to the request Verse and resolve a missing membership as `member`;
2. the same identity split permits cross-instance chat writes by combining a valid sender subaccount from one Verse with another Verse's room/channel IDs;
3. five public-schema operations tables have RLS disabled while production catalog grants still give `anon` and `authenticated` direct table privileges.

No exploit was attempted. Mutation-capable production work stopped when the first new P0 was established, as required. [SOURCE-VERIFIED: [chat service](../../../backend-logic/verseArch/verseService.js#L9086); RUNTIME-VERIFIED: [production probe](./phase-04a-channel-hub-recon-evidence/production-schema-aggregate-probe.json)]

Confidence is **high** for repository architecture, compiler output, control wiring, database shape, production aggregate identity, and the security findings; **medium** for current visual behavior because only sanitized historical desktop/tablet/phone fixtures were available; and **low/unknown** for the complete live role × failure × breakpoint matrix because deterministic non-production fixtures were absent and stateful production probing was stopped.

The current recipe is not uniformly nonfunctional. Five canonical Channel Hub instances are live, all under `aesthetic_club`; 16 active rooms, 33 active channels, three channel-scoped messages, and 14 read markers were present in aggregate; sampled relational integrity mismatches were zero. Those facts establish adoption and data coherence, not authorization safety. [RUNTIME-VERIFIED: [production probe](./phase-04a-channel-hub-recon-evidence/production-schema-aggregate-probe.json)]

## 2. Scope completed and explicit non-actions

Completed: governing-doc review; identity resolution; source/dependency inventory; canonical-config-to-render trace; full config/data dictionary; route, action, state, role, and breakpoint matrices; backend/database/RLS/grant/function inspection; D-005 proof; new P0 boundary proof; visual/CSS/accessibility/performance microscope; test/dead-path audit; seven-recipe breadth comparison; five-recipe 24-axis deep benchmark; provisional semantic/control/participation models; and Claude Design intake.

Explicit non-actions:

- no frontend/backend/test/SQL/config/flag implementation changed;
- no database, Supabase, storage, invite, message, membership, moderation, audit, read-marker, setup-task, resource, or deployment write occurred;
- no adversarial live request was made;
- no secrets or private row content were captured;
- no migration or executable Shape Contract was authored;
- the pre-existing modifications to `docs/parking2.md`, `docs/parking3.md`, and the untracked Phase 3 report were preserved.

Only this report and the named sanitized evidence appendices were created.

## 3. Evidence methodology and evidence labels

Labels used throughout:

| Label | Meaning |
|---|---|
| `DOC-VERIFIED` | Binding or historical document read directly |
| `SOURCE-VERIFIED` | Current reachable source proves the claim |
| `TEST-VERIFIED` | A named local test/contract passed |
| `RUNTIME-VERIFIED` | Read-only production metadata/aggregate evidence or sanitized runtime capture |
| `RUNTIME-HISTORICAL` | Existing sanitized screenshot/report proves a prior runtime state, not necessarily current deployment |
| `HISTORY/SOURCE DIVERGENCE` | Historical claim conflicts with current source/schema |
| `SEARCH-ABSENCE` | Bidirectional search found no writer/reader/route/control after scope closure |
| `INFERRED` | Reasoned consequence; inference is stated |
| `UNKNOWN` | Material proof unavailable |

Method: definitions were traced to consumers, routes to callers and queries, actions to handlers and data effects, config keys from writer to compiler to runtime reader, and tables/functions in both directions. The production probe used `BEGIN READ ONLY`, schema catalogs, aggregate counts, and invariant counts only. Every scorecard row contains evidence and a rationale. Evidence artifacts contain no private content. See [search ledger](./phase-04a-channel-hub-recon-evidence/search-ledger.md) and [verification ledger](./phase-04a-channel-hub-recon-evidence/verification-results.md).

## 4. Repository/runtime baseline

| Item | Baseline |
|---|---|
| Date/timezone | 2026-07-18 / America/Los_Angeles |
| Branch | `main` tracking `origin/main` |
| HEAD | `ce2769993d0e894dc91c95d76ef01ddcb522e583` |
| Node/npm | `v24.14.1` / `11.11.0` |
| Environment | local source/tests/build; production PostgreSQL catalog/aggregates read-only; historical sanitized images |
| Phase 3 handoff | Current report and live aggregate state support GREEN/canonical authority as the starting fact, not a re-audit |
| Live identity | five active `channel_hub` recipe instances; all five canonical; all five template `aesthetic_club` |

Phase 3's canonical provider/config authority is live: production has five `verse_configs` rows for the five active Channel Hub instances, all `config_authority=canonical`, and the mutation/init/rollback/recipe-migration RPC signatures exist. [RUNTIME-VERIFIED: [production probe](./phase-04a-channel-hub-recon-evidence/production-schema-aggregate-probe.json)]

## 5. Channel Hub identity dictionary and search coverage

Canonical coordinates:

| Coordinate | Current truth |
|---|---|
| Recipe/archetype/template | `channel_hub` / `chat_community` / `aesthetic_club` |
| Display names | product: Channel Hub; catalog: Room Network; long catalog label: Room Network (Channel Hub) |
| Recipe/catalog version | instance default `1`; builder catalog `2` |
| Surface | `/messages`; entry prioritizes messages |
| API roots | `/verses/:id/...` live structure/ops; `/verses/chat/...` content/presence |
| Layout | `four_region_chat` |
| CSS root | `.verse--channel-hub` plus design-token/data-attribute switches |
| Primary block kinds | strip, room rail, channel nav, stage, member rail, drawer |
| Historical aliases | chat/chatroom/chatc, Topic Network, Room Network, community panel, dense command |

`aesthetic_club` is never safe instance identity; it is the shared base template. Current account projection checks that compare `template_key` or `verseType` to `channel_hub` are therefore unreachable for live instances. [SOURCE/RUNTIME-VERIFIED: [verse service](../../../backend-logic/verseArch/verseService.js#L7189), [production probe](./phase-04a-channel-hub-recon-evidence/production-schema-aggregate-probe.json)]

Search coverage, visible-label closure, false positives, aliases, and absence proofs are frozen in the [search ledger](./phase-04a-channel-hub-recon-evidence/search-ledger.md).

## 6. Current product purpose and user-directed future vision

Current proven purpose: Channel Hub gives one self-Verse an immersive network of rooms and typed channels with persistent conversation, owner/member/mod posting policies, membership/profile context, resources, pins, invitations, moderation, and operational controls. It is more than generic group chat because the Verse identity, recipe instance, variant/mode/starter origin, per-channel policy, Resource Core, subaccount identity, and owner governance are all first-class. [SOURCE-VERIFIED: catalog, compiler, services]

Owner-directed future vision, treated as binding product direction rather than current implementation:

- retain useful community-network functions but replace the overly Discord-like canonical composition/control hierarchy;
- establish a distinctly Rora spatial/identity language without prescribing a final layout in recon;
- make the universal Command Panel the sole configuration/governance surface;
- keep posting, replying, attaching, selecting, and other ordinary use contextual at runtime;
- use `owner_to_audience` as the future Creator default, while recipes declare compatibility rather than duplicating contract semantics;
- require migration-class handling for post-creation recipe/relationship changes; preserve pre-v2 `legacy_open` behavior.

## 7. Current route and surface map

Primary entry is a self-Verse route resolving to `messages`; `/messages` hydrates the Verse, live rooms, members, recipe state, and the compiled `messages.features`. Room/channel selection remains in React/location state rather than the URL. Direct entry selects the first live room/channel and replaces route state. Public entry can create membership/subaccount state; invite-only entry gates admission. [SOURCE-VERIFIED: [entry path](../../../rora-frontend/src/main/utils/verseEntryPath.js), [verseNav](../../../rora-frontend/src/verseNav.jsx#L1521), [controller](../../../backend-logic/verseArch/verseController.js#L141)]

```mermaid
flowchart LR
  A[Self-Verse identity: id/slug] --> B[/messages]
  B --> C[VerseNavigator]
  C --> D[GET resolve/Verse payload]
  C --> E[POST /verses/enter/:verseId]
  C --> F[GET rooms/members/recipeState]
  C --> G[compiled routes.messages.features]
  G --> H[ChatHubLayout]
  H --> I[Verse strip]
  H --> J[Room rail]
  H --> K[Channel navigation]
  H --> L[Channel stage + ChatBlock]
  H --> M[Member rail]
  C --> N[Overlays: Command/Design/Profile/Invite/Ops]
  L --> O[/verses/chat/messages + /chat/send]
```

The route has no stable room/channel deep link. Browser Back is intercepted on self-Verse pages and a popstate listener pushes history again; Exit Verse is therefore effectively a Command Panel/runtime action rather than normal browser navigation. [SOURCE-VERIFIED: `verseNav.jsx`]

## 8. Current frontend component and dependency map

```mermaid
flowchart TD
  VN[VerseNavigator: server + semantic + overlay state] --> V[Verse: manifest renderer]
  V --> MCP[Command provider chain]
  V --> SCL[SelfVerseCommandLauncher: global duplicate]
  V --> CHL[ChatHubLayout]
  CHL --> VS[VerseStripBlock]
  CHL --> RR[ChatroomRailBlock]
  CHL --> CN{Variant nav}
  CN --> CL[ChannelListBlock]
  CN --> TT[ChannelTopTabsBlock]
  CN --> CP[ChannelPillsBlock]
  CN --> BT[BottomTabsBlock]
  CHL --> CS[ChannelStageBlock]
  CS --> CB[ChatBlock]
  CS --> RS[ChannelResourceShelf]
  CHL --> ML[MemberListBlock]
  CHL --> VD[VerseDrawerBlock: public/study only]
  V --> OV[Generic overlay host]
  OV --> CMD[CommandPanelBlock]
  OV --> AS[Action sheets]
  OV --> ACC[ChannelHubAccountSheet]
```

Ownership is distributed: `VerseNavigator` owns most semantic selection and overlays; blocks own drafts, local expansion, and optimistic presentation; Command Panel commands are composed from global, archetype, recipe, member, Resource, manifest, and runtime providers; persistence lives behind Verse/Resource/moderation services. Window events, document queries (`FOCUS_COMPOSER`), native prompt pinning, browser history interception, and localStorage launch/setup state are hidden global/local bridges. Full classification is in [source inventory](./phase-04a-channel-hub-recon-evidence/source-inventory.csv).

## 9. State ownership taxonomy

| Taxonomy | Current Channel Hub state | Recomposition rule |
|---|---|---|
| Server data | Verse/config/manifest, recipe instance, rooms/channels/messages, memberships/subaccounts, reads, pins, setup tasks, suggestions, access requests, resources, reports/audits | Must remain authoritative and instance-scoped |
| Semantic state | active room/channel, reply target, unread/read time, selected member/resource, access/setup status | Must survive layout recomposition; current URL/local-state approach is insufficient |
| Presentation state | drawer, sheets, overlays, Command selection, collapsed shelf, launcher position | May reset unless continuity/focus requires otherwise |
| Draft state | composer text, attachment selection, edit forms | Should survive incidental responsive recomposition/channel remount; currently component-local |
| Derived state | canRead/canWrite, unread, setupComplete, role groups, support health | Must be derived from authoritative inputs and fail closed; current support/default-role behavior does not |

Active room/channel is not URL-reflected; composer draft is local to `ChatBlock`; read marking is optimistic without rollback; overlay state is a route-state override; drawer and command selection are local; launcher position/collapse and expected setup fallback use localStorage. [SOURCE-VERIFIED: [state matrix](./phase-04a-channel-hub-recon-evidence/state-role-breakpoint-matrix.csv)]

## 10. Recipe definition and instance identity

The catalog defines one recipe with three modes, five variants, three starters, ten design controls, five regions, presence/unread/invite hints, typed channel policy vocabulary, setup tasks, suggestions, and account-card policy. The compiler emits manifest version 1, recipe/mode/variant/starter identity, resolved design tokens, `recipeStateSeed`, Command Panel declarations, channel-account policy, and route features. [SOURCE/TEST-VERIFIED: [catalog](../../../backend-logic/verseArch/templateCompiler/diversityCatalog.cjs#L922), Phase 3/variant contract results]

Live `verse_recipe_instances` is the durable identity/provenance row: UUID; Verse FK; archetype/recipe/variant/mode/starter; recipe and catalog versions; hash/status; source builder snapshot; compiled snapshot; design profile; runtime flags; drift state. A unique partial index enforces one active instance. The read-only probe found five active Channel Hub rows; one lacks variant/mode legacy coordinates, while four carry current coordinates. [RUNTIME-VERIFIED]

Recipe identity is immutable on ordinary owner config updates. Post-create archetype/recipe/variant/starter changes are rejected or require the atomic recipe-migration RPC, matching the owner direction. [SOURCE-VERIFIED: `updateVerseAdminConfig`, `apply_verse_config_recipe_migration`]

## 11. Canonical config → resolver → compiler → runtime path

```mermaid
flowchart LR
  A[Creator builderSurface] --> B[create_verse_with_recipe_instance]
  B --> C[verses + recipe instance + starter rows]
  C --> D[canonicalize / verse_configs]
  D --> E[resolverV1: effective config + effective_hash]
  E --> F[compiler.cjs]
  F --> G[verses.compiled_payload + revision]
  G --> H[configProvider canonical lane]
  H --> I[manifest.recipe/runtime/routes]
  I --> J[VerseNavigator + Verse + blocks]
  K[Owner Command/Design change] --> L[admin config classifier]
  L --> M[apply_verse_config_mutation RPC]
  M --> D
  M --> N[revision + verse_events]
  N --> O[Realtime invalidation/background worker]
```

All five live Channel Hub instances are canonical. `verses.builder_config` is frozen on that lane; owner structured patches merge against canonical `builderSurface`, validate against an allowlist, compile, and use Config Core with expected revision, server-derived hashes, idempotency key/fingerprint, optional relational slug/visibility twins, revision row, outbox event, and compiled projection. Governance remains a separate `verses.governance` write. [SOURCE/RUNTIME-VERIFIED: Config Core files and production functions]

Current runtime config is L0/L1-dominant. Future real relationship/participation layers described by the blueprint are not yet the authority for Channel Hub posting; channel policies and legacy behavior remain active.

## 12. Complete configuration field inventory

The exhaustive 97-row inventory is [configuration-data-dictionary.csv](./phase-04a-channel-hub-recon-evidence/configuration-data-dictionary.csv). It covers builderSurface, governance, canonical state/revisions/events, recipe-instance identity, manifest/runtime projection, every relevant room/channel/message/read/pin/setup/suggestion/access/member/profile/resource/moderation/audit field, and local semantic/presentation state.

Decisive findings:

- `navigationSkin` is persisted/compiled but cannot recompose the route: structural nav is selected from the variant key, and the owner allowlist only offers `rails`/`rails-dense` while three variant defaults are top-tabs/channel-pills/bottom-tabs. `SOURCE-VERIFIED no-op/contradiction`.
- `banner` is compiler-valid, but Add banner focuses a Design field that is not rendered. `SOURCE-VERIFIED broken writer path`.
- `accountStyle` works within the variant allowlist. `TEST-VERIFIED`.
- `slow_mode_seconds`, `muted`, and legacy `pinned_message_ids` persist but have no effective current send/control path. `SEARCH-ABSENCE`.
- channel `kind`, policy, and posting vocabulary have DB checks for policies/mode, but owner create/patch validation is thinner than compiler catalog validation; unknown `kind` can be stored.
- `recipeState` is a GET whose owner drift enrichment can patch `drift_state` and emit an audit, so it is not strictly side-effect free.

## 13. Complete visual-region anatomy

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Verse strip: identity | recipe/setup | Add banner | Command | Invite | ... │
├──────┬──────────────────┬──────────────────────────────┬────────────────────┤
│ room │ channel nav      │ channel header               │ member rail        │
│ rail │ + suggestions    ├──────────────────────────────┤ role groups        │
│ 64px │ 264px            │ message stage / empty state  │ 280px              │
│      │                  ├──────────────────────────────┤                    │
│      │                  │ resources/pins + composer    │                    │
└──────┴──────────────────┴──────────────────────────────┴────────────────────┘
```

The center is the only flexible region; side dimensions and 56px top bar are CSS/layout literals. Each major region scrolls independently. The strip mixes identity, navigation, governance, setup, profile, and diagnostics entry points. Member presence occupies a permanent desktop rail despite not being driven by chat-active data. The resource shelf is nested in the stage rather than guaranteed as a visible region. [SOURCE/RUNTIME-HISTORICAL]

## 14. Breakpoint and responsive behavior matrix

```mermaid
flowchart LR
  D[>=1024: strip + room + channels + stage + members] --> T[641-1023: hide channel list; keep room + stage + members]
  T --> P[<=640: hide room/channels/members; compact strip + stage]
  P --> DR[Hamburger drawer: rooms + channels + utilities]
  P --> FP[Global floating Command launcher remains]
```

The exact matrix is [state-role-breakpoint-matrix.csv](./phase-04a-channel-hub-recon-evidence/state-role-breakpoint-matrix.csv). CSS implements primary breaks at 1023/640, with secondary sheet/layout rules at 720 and 599.98. No declared minimum width was found. Current source was inspected for wide/compact desktop, tablet, phone, and reduced motion; historical captures cover 1600-ish desktop, 864 tablet, and 390 phone/drawer. A live 1440/1280/1024/768/390/320 state matrix was not safe/available, so responsive completeness is not GREEN.

## 15. Complete UI state matrix

States traced: brand-new/empty, setup incomplete/complete, sparse, normal, dense, long labels/content, announcement owner/member denial, member-contribution, restricted mod channel, attachment, Resources, pins, moderation, loading, error/degraded, offline/reconnect, open Command Panel, open profile, open drawer, and reduced motion.

Verified strengths: role-specific empty copy; typed policy denial; independent scroll; phone drawer; per-channel resources; recipe-aware account policy. Verified gaps: no mounted setup; no deterministic dense/offline fixture; no explicit reconnect UI; no unified startup skeleton; silent recovery actions; no channel-resource or pin production fixture; local draft loss risk. See the evidence matrix for each proof and limitation.

## 16. Complete actor/role view matrix

Current authoritative backend roles are principally owner, `mod`/`moderator`, and member, with owner often derived separately from `verses.owner_user_id`. Shared Command/Resource systems also recognize admin, cohost, host, and steward-like capabilities, but Channel Hub room/channel/pin handlers frequently require literal owner and `policyAllows` recognizes only member/mod/owner. Guest/contributor are not independently expressible. [SOURCE-VERIFIED]

| Actor | Intended current view/action summary | Material exception |
|---|---|---|
| Unauthenticated | public preview/join resolution only; operational routes auth-gated | direct RLS-disabled table grants are P0 |
| Authenticated non-member | can enter a public Verse, which creates membership/subaccount; denied invite-only | explicit-ID chat defaults missing membership to member |
| Member | member-readable channels; member/free posts; report; Resources view; members/profile | cannot trust chat boundary until fixed |
| Mod/moderator | mod channels, queue/analytics/member moderation, Resource management | taxonomy differs; literal owner still required for many actions |
| Admin/cohost/host/steward | some shared Command/Resource capabilities | not consistently recognized by Channel Hub service |
| Owner | structure, policies, pins, invites, config, ops | setup unreachable; mobile hides several controls; D-005 pin scope gap |
| Predefined/pinned legacy | legacy chat/provider lanes | must not be collapsed into canonical recipe behavior |
| Canonical | Config Core authority and revisions | all five live Channel Hubs are here |

Frontend visibility and backend enforcement are separately recorded in the matrix; visible denial is not counted as enforcement proof.

## 17. Complete control and interaction inventory

The 55-row [control-interaction-matrix.csv](./phase-04a-channel-hub-recon-evidence/control-interaction-matrix.csv) records label/icon/shortcut, state, component, visibility/enabling/actor, handler, HTTP/event path, backend/data effect, invalidation, success/failure, concurrency/idempotency, accessibility, status, disposition, evidence, and confidence.

Counts by decisive class: two launchers for one Command Panel; ordinary runtime controls for room/channel selection, posting, reply, attach, report, profile, resources, and mobile drawer; governed structure/design/invite/moderation controls scattered across strip/drawer/sheets/Command; setup and four recovery intents broken/unreachable; message pin unreachable; three automatic timers/effects (poll, heartbeat, mark-read); browser Back overridden.

## 18. Command Panel and configuration-ownership audit

Provider order is global -> archetype -> recipe -> members -> resources -> manifest -> runtime, normalized, role/capability filtered, deduplicated with later providers winning, and sorted. The 153-command-provider assertions pass. [TEST-VERIFIED]

Channel Hub contributes room/channel navigation; access request/report; create/edit room/channel; access-request review; design/reset; setup; stats; moderation; restricted channels; support; recipe diagnostics; audit. Shared providers add focus composer, Invite, members, rules/pins, resource library/search/create/upload/import/status, help/info, and manifest intents.

Configuration ownership is not coherent today:

- Design, Add banner, Owner, Invite, channel menus, drawer utilities, and the universal Command Panel all expose governed behavior.
- the global floating launcher duplicates the strip Command Center;
- manifest commands can declare intents the executor does not understand, producing silent no-ops;
- support may default to healthy when evidence is absent;
- setup command cannot reveal the missing block;
- panel has input keyboard control and autofocus, but no proven focus trap or focus return.

Future disposition: one universal Command Panel owns configuration/governance/identity policy; runtime retains contextual navigation/content actions and may keep honest shortcuts into governed surfaces.

## 19. Identity/profile/banner/design control audit

Verse identity is name/slug/recipe/setup status plus owner/member subaccount identity. Profile policy declares style, required/editable/public fields, optional banner/bio/links, allowed account styles, identifier mode, badges, and up to eight typed extra fields. Account normalization/schema/serialization contracts passed 45 assertions across manifest/serialization/patch suites. [TEST-VERIFIED]

Critical divergence: live template is `aesthetic_club`, while membership/entry profile-projection branches test `channel_hub`; the intended per-variant public-field projection therefore does not run on the production identity. Banner/bio/links may be serialized outside the intended policy. [SOURCE/RUNTIME-VERIFIED]

Design controls: palette, accent, surface, density, typography, rail style, channel-row style, member-rail style, navigation skin, banner, account style. The first eight/account style have reachable effects; navigation composition and visible banner writing do not. CSS still supplies defaults/hard-coded literals when tokens are absent. Add banner is a broken shortcut and should not survive unchanged.

## 20. Channel/navigation behavior

Rooms and channels are live database rows; starter manifest data seeds and labels origin but does not remain mutable authority. Public/study variants compile room rail + channel list; private compiles top tabs; creator compiles pills; friend compiles bottom tabs; public/study also compile the drawer. Study intentionally omits member rail. [SOURCE/TEST-VERIFIED]

Selecting a room updates local state and chooses a channel but does not mark it read. Selecting a channel updates state and optimistically marks it read. `JUMP_TO_CHANNEL`/`JUMP_TO_RULES` also do not mark read. Unread compares latest message time to read time. No URL state means refresh/deep-link/re-entry can return to the first channel. Suggestions merge starter and variant clusters; owner acceptance creates a live channel and provenance; dismissal is per-user.

Room/channel create/edit/archive are owner-gated and refresh state. Channel archive cleans resource links best-effort after archive, so cleanup can fail without rolling back the archive. Reordering exists as `sort_index`, but no robust drag/reorder control was found. Per-room/per-Verse mute is declared but not implemented.

## 21. Content/composer/posting behavior

`ChatBlock` fetches up to 50 messages every 2.5 seconds while visible and sends a 30-second presence heartbeat. It uses a single-line input, local reply state, optimistic append, one persisted attachment, author profile opening, Reply, and Report. Policies: announcements/rules owner-only; mod policy mod/owner; member/free writable. Backend remains final authority in intended paths. [SOURCE-VERIFIED]

Defects/limits:

- no WebSocket message subscription, pagination UI, virtualization, edit, delete, reactions, or retry state;
- Shift+Enter checks exist but a single-line input cannot store a newline;
- frontend accepts multiple files while send persists only `uploadedFiles[0]`;
- upload and message insert are not one transaction;
- failed optimistic sends remain until a later poll replaces them;
- message row is itself interactive and contains Reply/Report buttons, creating nested-interactive semantics;
- message-level pin has no row control and the intent path converts UUID to `Number`, so it cannot create a valid UUID pin;
- P0 request/Verse binding makes posting/reading unsafe independent of visible policy UX.

## 22. Member/presence/invitation behavior

Membership authority is `verse_memberships`, with an instance-scoped `verse_sub_accounts` row. Public entry can create both; invite-only requires admission. The member rail groups current user and roles from live member data; it does not fabricate other users' presence. However, Chat presence heartbeat updates a channel key while the rail is not driven by `/chat/active`, so visible member grouping is membership, not current presence. [SOURCE-VERIFIED]

Invite creation/revoke is owner-gated, but Invite can be visible to members before the sheet locks it. The member directory is reachable from the rail/drawer/Command providers inconsistently by variant. Friend Group has no compiled member rail/drawer; reachability depends on the universal Command launcher rather than canonical composition. Profile projection is affected by the template/recipe identity mismatch described above.

Role delegation is inconsistent: Resource/Command systems recognize more manager roles than Channel Hub structure/pin services. Future design must not visually promise authority that the service does not enforce.

## 23. Resources/attachments/pins behavior

Durable Resources and transient chat attachments are separate:

- chat attachment: uploaded during send, one URL/type stored on one message;
- Resource Core: typed link/text/file/image/pdf data, visibility, public/private storage access, moderation status, Verse ownership, and scope links;
- Channel shelf: lists `scope_type=channel`, supports manager attach/detach/create/manage, and hides empty material from ordinary members.

Resource permissions are owner/cohost/mod/admin manage, members view permitted, and public visibility where context permits. Private files use signed access with no silent public fallback. Generic channel attachment validates the resource Verse but only requires a nonempty `scope_id`; it does not prove that the channel exists in or belongs to that Verse. Production currently has ten Verse-scoped links and zero channel-scoped links in aggregate, so the defect is latent in sampled data. [SOURCE/RUNTIME-VERIFIED]

Pins are owner-created message/note/rule records, policy-filtered on read. The stage exposes a native-prompt note pin only for study variant; message pin is unreachable/broken; production has zero pins. Delete is D-005 scoped incorrectly by global pin ID.

```mermaid
erDiagram
  VERSES ||--|| VERSE_RECIPE_INSTANCES : active_recipe
  VERSES ||--o{ VERSE_MEMBERSHIPS : has
  VERSES ||--o{ VERSE_SUB_ACCOUNTS : scopes
  VERSES ||--o{ VERSE_CHAT_ROOMS : contains
  VERSE_CHAT_ROOMS ||--o{ VERSE_CHAT_CHANNELS : contains
  VERSE_CHAT_ROOMS ||--o{ VERSE_CHAT_ROOM_MEMBERS : private_access
  VERSE_CHAT_CHANNELS ||--o{ VERSE_CHAT_MESSAGES : contains
  VERSE_SUB_ACCOUNTS ||--o{ VERSE_CHAT_MESSAGES : sends
  VERSE_CHAT_CHANNELS ||--o{ VERSE_CHAT_CHANNEL_READS : read_state
  VERSE_CHAT_CHANNELS ||--o{ VERSE_CHANNEL_PINS : pins
  VERSES ||--o{ VERSE_RESOURCES : owns
  VERSE_RESOURCES ||--o{ VERSE_RESOURCE_LINKS : placed_by
  VERSE_CHAT_CHANNELS o|--o{ VERSE_RESOURCE_LINKS : scope_id_logical_only
```

The final relationship is logical text scope, not a database FK—central to the Resource scope gap.

## 24. Setup/onboarding/empty-state behavior

Creation seeds starter rooms/channels, creates owner membership/subaccount, stamps recipe origin, canonicalizes, and activates only after ID-first invariants. First-run tasks default to pin welcome, copy invite, and post first. `verse_setup_tasks` persists completion; 17 rows exist in aggregate. [SOURCE/RUNTIME-VERIFIED]

The owner UI loop is broken: `OwnerSetupBlock` is registered but not emitted in Channel Hub routes; `OPEN_OWNER_SETUP` closes the panel to reveal it; the component, if mounted, emits the task action and immediately emits COMPLETE regardless of action success. It also has two targeted lint errors. Empty-channel copy is useful and policy-specific, but cannot substitute for setup. This is a core reachability failure, not aesthetic debt.

## 25. Moderation/reporting behavior

Members can report Verse/channel/message/user/resource targets; owner/mod can list/update the moderation queue and view analytics; owner alone reads audit history. Target resolution binds channel/room/message via relational lookups, and report creation records a moderation action plus audit. If action insertion fails, the service compensates by deleting/rolling back the report/update rather than using a single DB transaction. [SOURCE/TEST-VERIFIED]

Seven of eight moderation service contract cases pass. The failure expects a removed `verse_chat_messages.verse_id`; current live schema and service correctly bind messages through room/channel. This is a stale test/audit mismatch. Production has zero moderation reports in aggregate, so populated queue/responsive behavior was not runtime-proven.

The API route authorization is comparatively explicit, but the underlying reports/actions/audit tables have the RLS/grant P0. That defeats service-only trust until table exposure is closed.

## 26. Backend route/service/model/RPC topology

Main route families:

| Family | HTTP surface | Authority/query path |
|---|---|---|
| Create/config | create, builder catalog/preview, admin config/overview, recipe migrate | controller -> verseService -> compiler/Config Core/RPC |
| Entry/invite | enter, invites, join token | verseService -> Verse/membership/subaccount models |
| Rooms/channels | CRUD, suggestions, reads, setup, recipeState, pins/access, room members | verseService -> verseModel -> `verse_chat_*` and helper tables |
| Chat | messages/send/presence/summary/active | runtime context -> verseService -> verseModel |
| Members/profile | members/account/moderation | verseService/schemas/models |
| Resources | resource CRUD/access/links/channel scope | resource routes -> controller -> service/permissions -> model/storage |
| Trust/ops | reports, audit, Verse/channel analytics | moderation routes -> services -> Supabase |
| Canonical config | init/mutate/rollback/migrate | Config Core service/model -> SECURITY DEFINER RPCs |

`requireAuth` covers operational routes; rate limits exist on chat send, builder preview, and report creation. The runtime context extracts caller-supplied Verse coordinates but is not an authorization layer. Most service/model traffic uses the Supabase service role, so service checks and RLS posture are both security-critical.

```mermaid
sequenceDiagram
  participant U as User control
  participant FE as Block/verseNav
  participant API as Express route/service
  participant DB as Supabase/PostgreSQL
  participant EV as Audit/event/invalidation
  U->>FE: select/post/configure
  FE->>FE: local or optimistic state
  FE->>API: intent -> HTTP
  API->>API: auth + owner/member/policy checks
  API->>DB: model query/RPC
  DB-->>API: row/result
  API-->>FE: response
  API-->>EV: best-effort audit OR transactional Config event
  EV-->>FE: config invalidation or later poll/refetch
  FE->>API: 2.5s message poll / explicit refresh
```

Only Config Core's RPC path makes config + revision + outbox + projection atomic. Most live Channel Hub mutations use sequential service writes and later refetch.

## 27. Database schema/RLS/grant/trigger/index inventory

Relevant live table groups:

- identity/config: `verses`, `verse_recipe_instances`, `verse_configs`, `verse_config_revisions`, `verse_events`, `event_consumer_cursors`;
- actors: `verse_memberships`, `verse_sub_accounts`, `verse_chat_room_members`;
- structure/content: `verse_chat_rooms`, `verse_chat_channels`, `verse_chat_messages`;
- state/reference: `verse_chat_channel_reads`, `verse_channel_pins`, `verse_setup_tasks`, `verse_dismissed_suggestions`, `verse_channel_access_requests`;
- resources/trust: `verse_resources`, `verse_resource_links`, `verse_moderation_reports`, `verse_moderation_actions`, `verse_audit_events`, `verse_owner_audit_events`.

The read-only probe verified existence, columns, primary/foreign/unique/check constraints, index names, RLS flags/policies, table grants, triggers, and Config Core function signatures. Key protections include one-active recipe instance, room-scoped channel slug uniqueness, membership uniqueness, read-marker primary key, open-request uniqueness, policy/posting checks, Config Core hash/revision checks, FORCE RLS, builder-config freeze, and append-only revision/event triggers.

Critical posture:

| Tables | RLS/grants | Finding |
|---|---|---|
| Config Core four | FORCE RLS; service role only limited read/reference/trigger grants | strong boundary |
| chat/identity state | RLS enabled with policies; broad grants rely on RLS | policy quality varies |
| Resources, links, reports, moderation actions, audit events | RLS disabled; `anon` and `authenticated` retain CRUD-class table grants | P0 direct-table boundary |
| owner audit | RLS enabled, no policies in probe | service path only in practice; verify intent |

Foreign-key deletion actions were not fully serialized in the condensed artifact; the source DDL/model behavior, soft archives, and cleanup paths were traced. Exact sanitized aggregate/schema findings are in [production-schema-aggregate-probe.json](./phase-04a-channel-hub-recon-evidence/production-schema-aggregate-probe.json).

## 28. Transactionality, concurrency, idempotency, and failure recovery

Strong path: Config Core locks expected revision, derives hashes server-side, enforces idempotency fingerprint/key, writes canonical config/revision/events/compiled projection (and relational twins) atomically, and offers rollback/migration-class RPCs.

Weak/sequential paths:

- create Verse uses one creation RPC for Verse/recipe/starter structure, then sequential subaccount/membership/canonicalization and best-effort recipe seeding/audits;
- chat upload precedes message insert; failed insert can leave uploaded storage;
- chat send lacks client idempotency, so retries can duplicate messages;
- optimistic send/read/dismiss has incomplete rollback;
- room/channel creation writes row, then provenance/audit separately;
- channel archive precedes best-effort resource-link cleanup;
- report/action/audit uses compensation rather than a DB transaction;
- access approval only changes request status and never grants a capability;
- recipeState GET can patch drift/audit;
- profile/channel live updates are last-write-wins without revision tokens.

DB uniqueness makes setup completion/read upsert/dismiss idempotent and constrains duplicate channel slug/open request, but this is not a substitute for scoped authorization.

## 29. Realtime, events, invalidation, and reconnect behavior

There is no Channel Hub message WebSocket subscription. Messages poll every 2.5 seconds; presence heartbeats every 30 seconds; recipe state and members refresh through explicit effects/intents. Poll cleanup is effect-based. Failure generally waits for the next interval without explicit reconnect/backoff/offline UI.

Config Core has a different realtime/event story: transactional `verse_events`, consumer cursors/background workers, and best-effort realtime invalidation keyed by Verse/revision/effective hash. This invalidates configuration, not conversation. `verse_audit_events` and recipe/owner audits are best-effort side channels. No message event/outbox unifies chat updates.

## 30. Security and permission matrix

```mermaid
flowchart TD
  A[Authenticated request] --> B{Target Verse resolved?}
  B -->|No| X[Reject]
  B -->|Yes| C{Owner?}
  C -->|Yes| O[Owner capability]
  C -->|No| D{Active membership?}
  D -->|No| X
  D -->|Yes| E[member/mod role]
  E --> F{Room private membership?}
  F -->|Denied| X
  F -->|Allowed/public| G{Channel read/write policy?}
  G -->|Denied| X
  G -->|Allowed| H[Read/write]
  P0[Current explicit-ID chat path] -. skips target Verse/membership binding .-> G
  P0 --> M[Missing role defaults to member]
```

The intended matrix is generally enforced for room/channel CRUD, member lists, pins reads/creates, Resource service, moderation API, analytics, config, and setup. Exceptions:

- **P0-CH-01 read:** explicit room path checks channel belongs to supplied room but neither belongs to request Verse; `isReadAllowed` uses the channel's Verse ID and a role resolver that returns member when there is no membership. Room-only calls omit even channel policy.
- **P0-CH-02 write:** sender subaccount is validated against `sendVerseId`, but supplied target room/channel need not belong to it; write policy resolves target Verse missing membership to member.
- **P0-DB-01:** five RLS-disabled public-schema tables have direct anon/authenticated privileges.
- **P1-D005-A:** read marker verifies channel/Verse numeric match only, not active membership/read policy.
- **P1-D005-B:** pin deletion authorizes owner of path Verse, then deletes a global pin ID without target Verse check.
- **P1 profile:** live recipe identity misses intended account public-field projection.
- **P1 resource scope:** generic channel link validates nonempty ID but not channel/Verse ownership.
- **P1 access requests:** creation/resolution fail to bind channel/request robustly to the path Verse; approval is status-only.

Security/data-integrity/core reachability are pass/fail gates; scores cannot average these failures away.

## 31. D-005 auth-gap evidence and bounded future fix contracts

### D-005-A — mark channel read

Call chain: channel select/automatic mark -> `POST /verses/:id/channels/:channelId/read` -> `markVerseChannelReadHandler` -> `getVerseChannelById` -> `upsertVerseChannelRead`. The handler proves `channel.verse_id === path verseId` but never calls `_userCanReadVerse`, verifies active membership/private-room membership, or evaluates `read_policy`. [SOURCE-VERIFIED: [verseService](../../../backend-logic/verseArch/verseService.js#L17549)]

Precondition/impact, bounded: any authenticated caller who knows a valid Verse/channel pair can create/update their own read marker despite lacking read access. It writes metadata rather than message content; severity remains P1 because it crosses authorization and can pollute unread/audit behavior.

Future fix contract (do not execute): require readable Verse plus private-room and channel read-policy authorization before upsert; bind user/Verse/channel inside one service boundary; fail closed on role lookup errors; preserve owner/member positive flows. Tests: owner/member/mod positives; nonmember, inactive member, private-room nonmember, `mod`/`owner` policy negatives; mismatched channel/Verse; missing channel; idempotent replay; RLS direct-call negative.

### D-005-B — delete pin

Call chain: Unpin intent -> `DELETE /verses/:id/pins/:pinId` -> path Verse owner check -> `deleteVerseChannelPin({pinId})`. The target pin/channel/Verse is never read or scoped before deletion. [SOURCE-VERIFIED: [verseService](../../../backend-logic/verseArch/verseService.js#L18444)]

Precondition/impact, bounded: an owner of one Verse who supplies another pin ID could remove that pin. Affected data is cross-instance reference material/audit integrity. Severity P1 per D-005.

Future fix contract: fetch/delete by `(pin_id, verse_id)` and optionally verify channel belongs to Verse in the same operation/RPC; return not-found for foreign target; authorize the intended manager role explicitly; audit only after confirmed scoped delete. Tests: owner same Verse positive; manager policy positive only if product declares it; member/nonmember/foreign owner negatives; mismatched pin/channel; repeated delete; concurrent delete; audit emitted exactly once.

Regression surfaces: stage pin list, Command Panel pinned-material command, recipeState pin aggregation, restricted-channel pin filtering, resource/reference redesign slots, owner audit.

## 32. Design-token/CSS/asset audit

The recipe stylesheet is 4,866 lines and owns not only Channel Hub regions but Command Panel, sheets, account/profile, Resources, drawer, moderation/ops, responsive, and state styling. This makes visual change technically possible within one CSS root but tightly coupled to surfaces that should be shared or independently governed. [SOURCE-VERIFIED: [Channel Hub CSS](../../../rora-frontend/src/verse-channel-hub.css)]

Visual inputs:

| Input | Current truth |
|---|---|
| Semantic tokens | accent/soft, restriction red, base/rail/stage/elevated backgrounds, hairline, text levels, display/body/mono fonts, density rows, row/glyph radii |
| Design-profile switches | palette, custom accent, surface, density, typography, rail/channel/member style, navigation skin, banner/account style |
| Hard-coded geometry | 56px top bar; 64/264/280px side regions; row and touch measurements; numerous sheet/panel widths |
| Hard-coded visuals | many color/alpha/border/shadow/radius values remain outside resolved tokens |
| Icons | Lucide plus glyph/text conventions; room glyphs and channel-kind symbols |
| Identity media | Verse banner URL path, subaccount avatar/banner, Resource thumbnails/media |
| Motion | transitions/hover/overlay motion plus a reduced-motion media rule |
| Presentation attributes | recipe, density, rail/channel/member styles, navigation skin |
| Z/overlay | generic Verse overlay and recipe-styled sheets/panels; exact global stack remains coupled |

End-to-end controls that work: palette/accent/surface/density/typography and style attributes, plus account style within variant allowance. Partial/no-op: navigation skin cannot change the structural renderer; Add banner lacks a writer surface; banner remains a compile input rather than a usable current control. Variant defaults are visually differentiated, but the canonical public composition retains Discord-like structure even when colors change.

Build emitted two CSS parse warnings from prose-like content in the aggregate stylesheet, confirming stylesheet hygiene debt. No new asset was required for recon. A future visual replacement can be bounded by retaining semantic props/intents and replacing composition/styles, but shared panel/profile/resource selectors must be disentangled carefully.

## 33. Accessibility audit

Verified positives: most explicit controls are native buttons/inputs with labels or titles; Command Panel supports Arrow keys/Enter/Escape; composer supports Enter; touch rows target 44px in places; reduced-motion rules exist; channel policy uses labels as well as color; sheets use dialog/`aria-modal` semantics in the generic host. [SOURCE-VERIFIED]

Material failures/unknowns:

- no proven focus trap or focus restoration for Command Panel, generic overlays, or mobile drawer;
- Escape handling is localized to Command Panel input rather than a uniform overlay contract;
- message row is an interactive profile target containing Reply/Report buttons;
- drag launcher has no keyboard-equivalent position control and duplicates the primary shortcut;
- recovery buttons can have correct accessible names but no effect;
- owner controls disappear at phone width without every governed action proven reachable in one alternative path;
- mobile drawer historical capture shows concatenated room/channel labels and repeated glyph letters;
- dense lists lack roving tabindex/listbox semantics and virtualization proof;
- loading, send failure, read failure, reconnect, and optimistic rollback have no reliable live-region announcements;
- composer is a single-line input despite a Shift+Enter branch;
- contrast was not instrument-measured across every palette/surface/custom accent;
- 200% zoom/reflow, 320px, screen-reader journeys, high-contrast mode, and keyboard-only end-to-end completion were not runtime-proven.

Automated lint is supporting evidence only. The targeted recipe slice found two OwnerSetup errors and two hook dependency warnings; it does not certify accessibility.

## 34. Performance/query/cache/subscription audit

Build baseline: 2,105 modules; CSS 1.35 MB (199.84 KB gzip); main app JS 2.35 MB (601.83 KB gzip); vendor 961 KB (266.21 KB gzip); several GIFs 0.65–2.15 MB. Vite warned about large chunks. These are application-wide outputs, not a byte-accurate Channel Hub contribution. [TEST-VERIFIED: [verification](./phase-04a-channel-hub-recon-evidence/verification-results.md)]

Channel Hub hot paths:

- startup resolves Verse/entry, rooms, members, recipe state, and settings/config through overlapping effects; errors are sometimes swallowed;
- `ChatBlock` polls messages every 2.5s per visible instance and heartbeats every 30s;
- `recipeState` aggregates reads, latest message times, setup, pins, dismissals, requests, moderation summary, and recipe drift; pin filtering can query channels one by one (cached only inside the request);
- member/resource/account/ops sheets issue separate requests on open;
- no message virtualization or incremental pagination UI; only a 50-row fetch cap;
- large nav/member lists use CSS overflow rather than virtualization;
- global launcher/Command providers mount for every self-Verse;
- images/banners/avatars rely on browser loading behavior; no recipe-specific budget or density-aware source policy was found;
- optimistic UI reduces perceived send latency but lacks robust failure reconciliation;
- console calls remain in some frontend paths instead of the repository logger convention, and support defaults can hide missing health evidence.

No production load test, dense fixture, flamegraph, query timing, subscription count, or Core Web Vitals capture was run. Performance conclusions are static/build-level and must not be represented as measured latency.

## 35. Error, loading, degraded, and offline behavior

| Path | Current behavior | Quality |
|---|---|---|
| Initial Verse/rooms | loading/error handled at broad route level; recipe-state errors can be swallowed | partial |
| Message poll | later interval retries implicitly; no explicit offline/reconnect status | weak |
| Send | optimistic append; failed item remains until poll; no retry/error item | weak |
| Mark read | local unread clears before POST; failure leaves it cleared until reload | broken rollback |
| Suggestion dismiss | optimistic removal; failure persists visually until reload | broken rollback |
| Resources | dedicated loading/error/empty and typed private-storage failure | comparatively strong |
| Account editor | validation/schema errors surfaced; serialization protected by tests | strong locally |
| Setup | missing mounted surface; completion can outrun task success | broken |
| Access request | status feedback exists, but approval grants no access | misleading |
| Moderation | typed service availability/errors; compensating cleanup | partial |
| Config | dry-run/classification, typed Config Core errors, optimistic revision/idempotency | strong |
| Support/diagnostics | may default healthy when evidence absent; recipeState GET can mutate drift | misleading |
| Recovery CTAs | reaction/attach/retry/status cases explicitly no-op | broken |

There is no explicit offline cache contract, reconnect state machine, stale-client merge strategy for live structure/profile, or draft recovery. Config Core is the exception: it has revision conflict and rollback semantics.

## 36. Legacy, flags, fallbacks, dead paths, and obsolete bridges

Current lanes that must remain distinguished:

- predefined legacy chat uses `(verseType, channelKey)` and may omit room/channel IDs;
- legacy/pinned Verses can remain `legacy_open`/builder-config authority by doctrine;
- canonical self-Verses use instance ID, Config Core, and compiled projection;
- rollout flags govern Config Core routes, authority-aware writers, realtime invalidation, maintenance, and ID-first creation behavior.

Dead/obsolete/ambiguous candidates, classified only after reference and route reasoning:

| Candidate | Classification |
|---|---|
| `OwnerSetupBlock` | registered but unmounted for Channel Hub |
| `OPEN_OWNER_SETUP` | reachable command with no visible result |
| reaction/attach/retry/status recovery intents | executor no-ops |
| message Pin intent | no row control and UUID->Number defect |
| `slow_mode_seconds` | live field/serialization without send enforcement |
| read `muted` plus per-room/per-Verse mute hints | no writer/effective UI found |
| `pinned_message_ids` on channel | obsolete beside normalized pin table; no writer found |
| owner `navigationSkin` structural freedom | persisted declaration but route remains variant-keyed |
| Add banner focus | points to absent field |
| shell-global Command launcher | active duplicate, not dead |
| browser Back interception | active legacy behavior, product-hostile |
| window runtime action bridges for other recipes | active shared compatibility, not Channel Hub truth |
| historical migration filenames under `supabase/migrations` | absent from current tree; live schema exists via other history/scripts |

Historical comments in `verseNav`, account, moderation sheet, compiler, and old reports sometimes describe now-shipped or removed states. They are evidence debt, not runtime authority.

## 37. Test/fixture/coverage inventory with exact results

Exact current recon results:

| Area | Result |
|---|---|
| Runtime serialization | 7/7 pass |
| Phase 2 policy | 16/16 pass |
| Phase 3 design/mode/variant | 51/51 pass |
| Variant validation | 56/56 pass |
| Account manifest | 10/10 pass |
| Account serialization | 24/24 pass |
| Account patch schema | 11/11 pass |
| Moderation service | 7 cases pass; 1 stale-fixture failure |
| Command provider architecture | 153/153 pass |
| Frontend production build | pass, 2 CSS warnings/large chunks |
| Full frontend lint | fail, 27 errors/48 warnings |
| Targeted Channel Hub lint | fail, 2 setup errors/2 nav warnings |

Thus 328 focused assertions passed (175 backend contracts + 153 command contracts), but coverage does not prove the critical boundaries. The Phase 2 policy suite did not catch the explicit-ID chat membership/Verse split. Missing tests: chat nonmember and cross-instance negative matrix; direct Supabase anon/authenticated table denial; D-005 negatives; profile projection using real `aesthetic_club` identity; access-request target binding and actual grant semantics; Resource channel scope binding; setup reachability/ordering; message pin UUID; multi-attachment truth; URL/deep-link/draft continuity; mobile/dense/offline/accessibility; config-to-navigation/banner efficacy.

Existing E2E/live-roundtrip/invite/join scripts were not run because they can mutate production after the P0 stop. Existing visual fixtures are historical, sparse, owner-heavy, and not a complete current matrix. Full command/results: [verification-results.md](./phase-04a-channel-hub-recon-evidence/verification-results.md).

## 38. Discord-resemblance anatomical analysis

The resemblance is structural, not merely a color choice.

| Layer | Anatomical source | Freedom/constraint |
|---|---|---|
| Functional necessity | communities need identity, navigation, conversation, participants, posting, moderation, resources | preserve semantics, not placement |
| Information architecture | stacked server/room glyph rail + channel list + center chat + member rail | convergent with Discord and freely recomposable |
| Presentation | near-black segmented rails, hairlines, compact rows, left `#channel` grammar, owner badges | freely redesign; tokens alone are insufficient |
| Terminology/iconography | rooms/channels, `#`, announcements/rules, member role groups, gear/plus | retain only terms that earn product clarity; Rora vocabulary can change labels |
| Interaction pattern | room glyph selection, channel row, bottom composer, right member list, context menus | contextual actions must survive; exact placement may change |
| Control hierarchy | server-strip-like top bar plus configuration controls and terminal-like launcher | replace with universal Command governance and honest runtime shortcuts |
| Rora-specific assets | Verse identity, subaccounts, recipe variants, Resources, Command Panel, relationship doctrine | amplify; these distinguish the product |

Useful functions to retain: multi-room/channel orientation, channel context, policies, persistent unread, conversation/reply/attachments, member/profile awareness, resources/pins, invitations, moderation, owner management, responsive reachability. Nothing requires four permanent Discord-like columns, a server glyph rail, `#` prefix everywhere, or a right-side member list.

## 39. All-recipe breadth comparison

All seven implemented recipe keys were confirmed both in source and active production recipe-instance aggregates.

| Recipe | Purpose/composition | Setup/states/responsive | Controls/data/trust/tests | Debt/current bar |
|---|---|---|---|---|
| `channel_hub` | room/channel conversation network; four-region chat | setup broken; empty useful; dense/offline unproven; drawer exists | broad Command/Resource/mod ops; local semantic state; 328 focused passes | P0 security, Discord anatomy, duplicated controls; below bar |
| `reader` | editorial work/reading, archive, references | mounted recipe setup/authoring; dedicated responsive CSS | normalized work adapter, metadata/compiler contracts, shared trust | solid pilot; less dense proof; score 2.83 descriptive |
| `discovery_loop` | ranked media/social discovery with signals/detail/composer | specific cold/normal states and responsive identity | focused post/signal/ranking modules; nine contract families | strongest interaction identity and test breadth; score 3.38 |
| `showcase_wall` | curated gallery/work wall with materials | purpose-built empty/composer/work states and responsive wall | work/media adapters, commands/backend/metadata contracts | strongest visual hierarchy/resource fit; score 3.50 |
| `collection_atlas` | structured collection map/plates/ledger/sources | explicit mounted setup strip, empty and dense grouping | focused entry/kit modules, six contract families, Resource Pack | strongest overall organization/semantic identity; score 3.63 |
| `hearth` | always-on soft-presence room with prompts/mood/traces/drops | live-seeded first heartbeat and single-room responsive lounge | Prompt/Presence/Resource Core and recipe commands | coherent soft-presence semantics; shared hybrid lounge coupling |
| `open_hours` | cadence/ritual room with current/archive/streak participation | live cadence seed and explicit open/archive lifecycle | cadence service/hooks/resources/mod integration and commands | lifecycle-rich; shared hybrid shell; four active instances |

The top three were selected from evidence, not chronology: Collection Atlas, Showcase Wall, and Discovery Loop. Reader remains the required second Phase 4 pilot. Hearth/Open Hours are strong semantic/lifecycle references, but their shared single-room lounge and different participation shape make them less direct visual/compositional benchmarks for a room network.

## 40. Deep comparative quality benchmark and scorecard

Rubric: 0 absent/unsafe; 1 materially broken/incoherent; 2 functional below standard; 3 solid canonical; 4 exemplary Rora benchmark. The 120 scored rows, each with rationale and evidence, are in [comparative-quality-scorecard.csv](./phase-04a-channel-hub-recon-evidence/comparative-quality-scorecard.csv).

| Recipe | Descriptive total / 96 | Mean / 4 | Gate result |
|---|---:|---:|---|
| Channel Hub | 32 | 1.33 | FAIL: security, permissions, setup/core reachability, production stability |
| Reader | 68 | 2.83 | pass in bounded comparison |
| Discovery Loop | 81 | 3.38 | pass |
| Showcase Wall | 84 | 3.50 | pass |
| Collection Atlas | 87 | 3.63 | pass |

These aggregates describe breadth only. They do not offset a zero on Channel Hub setup or permissions. Strong-recipe scores are source/contract-based with production-presence aggregates, not a new full browser certification; the artifact flags limitations per axis.

## 41. Derived redesign quality floor

Non-negotiable pass gates after logic repair/reimplementation:

- **no 0 or 1** on security, permission enforcement, data integrity, setup/core reachability, member/resource/moderation reachability, or production stability;
- at least **3** on every critical axis and an explicit negative-test pass;
- equal the strongest current recipe (**4**) for recipe identity/distinctiveness, hierarchy/focus, desktop, phone/tablet, empty state, test maturity, and code organization;
- equal at least the implemented deep-set median (**3**) for normal/dense state, roles, control ownership, Command integration, action discoverability, token discipline, accessibility, performance ownership, state preservation, Resources, moderation, failure quality;
- lead at **4** in room/channel orientation, collaboration-state continuity, participation-policy legibility, and responsive reachability—the recipe-specific reasons Channel Hub exists.

Defects that cannot remain: new P0s, D-005, wrong account identity guard, broken setup, silent controls, approval-without-access, channel Resource scope ambiguity, UUID pin defect, duplicate launcher, no deep links/draft continuity, unannounced optimistic failures, structural navigation no-op, and Discord-reproducing canonical anatomy.

Reusable patterns, not aesthetics to copy: Collection Atlas's semantic decomposition/setup, Showcase's object/material hierarchy, Discovery's focused state adapters/test partitioning, Reader's content-first restraint, Hearth/Open Hours' explicit lifecycle seeds and participation language.

## 42. Verified strengths Channel Hub must retain

- durable, instance-scoped recipe identity and live room/channel rows;
- variant/mode/starter differentiation and provenance/drift metadata;
- typed channel read/write/posting policies and private-room membership;
- owner-only announcement and member-contribution modes;
- persistent UUID messages, replies, channel scope, sender subaccounts, and unread timestamps;
- contextual posting/reply/report/profile/attach actions;
- invitation/admission, member directory, and per-Verse subaccount identity;
- durable Resource Core with private signed access and channel placement concept;
- normalized pins/reference material concept;
- setup tasks/suggestions as concepts, after reachability is repaired;
- moderation queue, analytics, audit, and owner/member separation;
- Config Core authority, revisions, idempotency, outbox, invalidation, migration-class recipe change;
- responsive requirement that every core function remains reachable when rails disappear;
- Rora identity ingredients: Verse, Command Panel, Resources, relationship/participation doctrine.

## 43. Defects, duplication, ambiguity, and instability ledger

| ID | Status class | Severity | Current finding | Future ownership |
|---|---|---:|---|---|
| CH-P0-01 | UNRESOLVED | P0 | explicit-ID chat read lacks Verse/membership binding | security repair before design validation |
| CH-P0-02 | UNRESOLVED | P0 | explicit-ID chat write splits sender Verse from target channel Verse | security repair |
| CH-P0-03 | UNRESOLVED | P0 | Resources/moderation/audit tables RLS off with anon/auth grants | database security repair |
| D-005-A/B | DEFERRED by decision | P1 | read-marker auth and pin-delete scope gaps | bounded contracts in §31 |
| CH-ID-01 | UNRESOLVED | P1 | account projection tests `channel_hub` instead of live `aesthetic_club` recipe identity | identity/security repair |
| CH-RES-01 | UNRESOLVED | P1 | Resource channel scope not bound to Verse channel | Resource Core repair |
| CH-ACC-01 | PARTIALLY FIXED | P1 | request status loop exists but approval grants no access and target scoping is weak | product + logic |
| CH-SETUP-01 | UNRESOLVED | P1 | setup block unmounted; command no-op; completion ordering unsafe | logic/design integration |
| CH-CTRL-01 | UNRESOLVED | P1 | duplicate launcher and scattered governance | redesign/control consolidation |
| CH-NAV-01 | UNRESOLVED | P1 | no URL channel state/draft continuity; browser Back sealed | runtime architecture |
| CH-DES-01 | UNRESOLVED | P1 | banner and navigation control paths ineffective | Config/Design integration |
| CH-CONTENT-01 | UNRESOLVED | P1 | pin UUID, multi-attachment truth, retry/newline/reaction controls | runtime behavior |
| CH-ROLE-01 | UNRESOLVED | P1 | owner/mod/admin/cohost/steward role taxonomy divergence | permission constitution |
| CH-FAIL-01 | UNRESOLVED | P1 | silent/no-op/optimistic failure behavior | UX/runtime |
| CH-VIS-01 | DEFERRED | P2 | Discord-like composition, hard-coded geometry, CSS coupling | Claude Design + implementation |
| CH-TEST-01 | AUDIT MISMATCH | P2 | moderation fixture assumes removed message `verse_id` | later test repair |
| CH-HIST-01 | AUDIT MISMATCH | P2 | old comments/migration references contradict current code/tree | documentation cleanup |
| CH-RUNTIME-BASE | FIXED/HISTORICALLY VERIFIED | — | channel IDs serialize/persist and 175 focused backend assertions pass | retain regression coverage |
| CH-CONFIG-BASE | FIXED/VERIFIED | — | five live canonical configs; Config Core RPC/invalidation healthy | retain |

No item in the first 16 rows was fixed by this recon.

## 44. Provisional semantic slot inventory

This model is intentionally unfrozen.

| Candidate slot | Purpose/current owner | Requirement hypothesis | Setup/load/breakpoint fact | Open question |
|---|---|---|---|---|
| Verse identity | name/recipe/setup/account strip | required_visible | immediate; compact on phone | how much identity vs utility belongs persistently visible? |
| room/channel orientation | live rooms/channels + active selection | required_visible or required_reachable | load rooms; rails desktop, drawer/alternate mobile | one hierarchy or search/command hybrid? |
| channel context | name/topic/kind/policy/header | required_visible | after channel selection | which policy cues must always remain? |
| primary conversation | message list/empty/restricted | required_visible | lazy by active channel; center all widths | how to establish Rora spatial identity? |
| composer/contribution | draft/reply/attach/send/denial | capability-required visible | only when write allowed; bottom current | multiline, drafts, attachment truth? |
| announcements/rules | channel kind/posting mode/pins | required_reachable; visible when active | policy-specific | distinct publication surface or channel mode? |
| members/presence | memberships/profile/active presence | required_reachable | fixed desktop today; hidden phone | membership vs presence presentation? |
| Resources | Resource Core + channel links | required_reachable; optional visible | shelf by content/manager | placement model after scope fix? |
| pins/reference | normalized pins/rules | required_reachable when capability | variant-gated today | merge with Resources/reference lane? |
| setup guidance | tasks/suggestions/empty CTA | required_reachable while incomplete | currently broken | Command Panel section vs temporary runtime guidance? |
| moderation/report | contextual report + governed queue | report contextual; queue Command | role/capability lazy load | role delegation constitution? |
| owner management | structure/policy/config | required_reachable | universal Command target | which contextual shortcuts remain? |
| invitation/admission | invite/access/membership | required_reachable | owner/member-dependent | access requests vs invite/private-room model? |
| participant profile | subaccount/account policy | required_reachable | overlay | public field policy and future contracts? |
| status/health | loading/offline/reconnect/support | required_visible when degraded | absent/over-optimistic today | shared system status contract? |

Current placements are visual facts, not constitutional requirements.

## 45. Provisional behavior invariants

Proven invariants to preserve:

- self-Verse instance ID/slug, never shared template key, selects the Verse;
- one active recipe instance; recipe/mode/variant/starter change is migration-class;
- live room/channel IDs, not manifest starter IDs, address content;
- a channel belongs to one room and Verse; a message addressed to a channel must match that hierarchy;
- owner/member/mod authorization and room/channel policies are backend-enforced and fail closed (target invariant, currently violated in chat/D-005);
- owner-only announcements remain unreadable/writable according to declared policies, not CSS;
- semantic active channel/reply/draft/unread should survive permissible recomposition/re-entry;
- Resources remain Verse-owned and every placement is bound to a valid local semantic target;
- report stays contextual; review/audit remains governed and role-gated;
- setup remains incomplete until the underlying task succeeds;
- configuration/governance changes use Config Core/Command authority and invalidate predictably;
- every required function remains reachable across breakpoints.

Current behaviors that may be accidental: first-channel selection, fixed polling intervals, four columns, server-like glyph rail, right member rail, `#` syntax, strip ordering, prompt-based pins, variant-keyed nav renderer, browser Back interception, permanent bottom composer, fixed widths, support default healthy.

Visual arrangements must not become Shape Contract invariants until the approved redesign and second recon.

## 46. Provisional resource-slot inventory

| Resource class | Current source | Semantics to retain | Current defect/decision |
|---|---|---|---|
| Chat attachment | message media URL/type | contextual contribution attached to one message | one-of-many persistence; upload/insert partial write |
| Durable Verse Resource | `verse_resources` | typed, moderated, visible, owner/subaccount-attributed content | direct-table RLS/grant P0 |
| Verse library placement | `scope_type=verse` | globally reachable materials | production has ten aggregate links |
| Channel placement | `scope_type=channel`, text ID | contextual materials for a channel | no FK/service ownership validation; no production rows |
| Pin: message/note/rule | `verse_channel_pins` | lightweight channel reference/highlight | message action broken; delete scoping; no live rows |
| Rules/announcement reference | channel kind/pins | durable orientation/publication support | whether to merge pins with Resources is design/product decision |
| Profile/banner media | subaccount/Verse design data | identity, not Resource library content by default | projection/banner writer defects |

Every future composition must keep Resource library/search/status and contextual channel material reachable. Attachments must not be mislabeled as durable Resources unless an explicit promote/import action exists.

## 47. Provisional relationship/participation fact base

Current facts:

- `legacy_open` remains the L1 compatibility baseline for legacy/pre-v2 behavior;
- current Channel Hub contribution is channel-specific: `read_policy` and effective write policy (`posting_mode=announcements` folds to owner) distinguish member/mod/owner;
- public entry can create membership; invite-only entry requires admission; private rooms add room membership;
- owner-only publication and member contribution coexist in different channels;
- moderator behavior exists for policies/queue/Resources, but delegation vocabulary is inconsistent;
- access-request approval is not an access grant;
- current governance relationship/participation objects are not chat policy authority.

Compatibility hypotheses—not declarations:

| Future relationship concept | Evidence-compatible behaviors | Blocking gaps |
|---|---|---|
| `owner_to_audience` | owner announcements, member reading, invited/public audience, owner config | define audience contribution exception and moderator delegation |
| peer/community | member/free channels, replies, Resources view | fail-closed membership, abuse controls, dense state |
| owner + contributors | owner policy plus selected contribution channels | no distinct contributor role/envelope today |
| private cohort | invite-only, private rooms, mod channels | access-request semantics and role consistency |
| legacy_open | current compatibility lane | must remain isolated from new defaults |

The Creator may default future new Verses to `owner_to_audience`; Channel Hub should declare compatibility only after real contracts exist. Do not freeze `compatibleRelationshipContracts` or `participationEnvelope` from this recon.

## 48. Provisional control disposition matrix

| Disposition | Controls |
|---|---|
| Recipe runtime action | room/channel select; compose/send; reply; attach; report; member/profile view; resource open; drawer; contextual pin/reference after repair |
| Universal Command configuration/governance | design/banner/identity policy; channel/room structure and policies; Invite/admission; member roles; Resources management; moderation queue; analytics/audit; setup; reset/migrate/diagnostics |
| Contextual shortcut backed by governed policy | + room/channel; channel edit; Invite; Add Resource; open rules/pins; possibly Add banner only if honest |
| Profile/identity view | avatar/account/member cards |
| Duplicate to merge | strip Command Center + floating launcher; Design/Owner/drawer duplicates |
| Obsolete/remove | terminal-like unexplained launcher form; legacy `pinned_message_ids`; browser Back seal unless explicitly justified |
| Broken/repair | setup; reaction/attach/retry/status no-ops; message pin; banner focus; navigation skin efficacy; access approval; optimistic failures |
| Product decision | role/delegation vocabulary; access-request grant model; pins vs Resources; presence visibility; runtime governance shortcuts; channel terminology |

Every row in the complete control matrix maps to one of these classes.

## 49. Preserve/change/logic/product-decision matrix

**Must preserve semantically:** Verse/recipe instance identity; live room/channel/message hierarchy; typed channel policy; owner publication/member contribution; membership/private room; unread; replies/attachments; member/profile; Resources/pins concepts; invite/admission; report/moderation/audit; setup/suggestions concepts; Config Core/migration class; responsive reachability.

**May be redesigned freely:** four-column grid; fixed widths; room glyph rail; `#` labels; right member rail; strip composition; colors/type/spacing/radii/shadows/icons; placement of pins/Resources/members; alternate navigation visuals; mobile drawer anatomy; empty-space distribution; owner/audience visual language.

**Requires logic work before/with redesign:** all P0s/D-005; identity projection; setup mounting/ordering; access grant/scoping; Resource scope binding; message-pin UUID; attachment contract; deep links/draft continuity; optimistic rollback/retry/offline; role authority alignment; slow mode/mute disposition; focus management; query ownership.

**Requires owner/product decision:** final Rora spatial metaphor; terminology; which roles/delegates exist; whether audience may contribute and where; access-request meaning; permanent vs on-demand presence; pins/Resources relationship; contextual management shortcuts; minimum supported width; channel migration/archival experience.

This is the boundary for Claude Design: design may solve the second list and represent the first, but must not invent answers to the third/fourth.

## 50. Blueprint scope-amendment recommendation

There is a real scope tension: blueprint §16.4 can be read as freezing the Channel Hub Shape Contract within Phase 4A, while owner direction requires canonical redesign and polish before a contract is trustworthy. The current implementation contains unsafe/broken/accidental behavior that must not be constitutionalized.

Recommended exact decision-log/blueprint amendment for implementation-captain review:

> **Phase 4A Channel Hub is a two-recon redesign-and-contract phase.** The initial total recon freezes only the evidence baseline and provisional semantic fact base; it does not freeze the current composition or an executable Shape Contract. After owner decisions, canonical redesign, implementation, and hands-on polish, a second deep recon must establish final runtime truth. Channel Hub Shape Contract v1 may be authored and certified only from that post-implementation truth, after security/authorization gates and D-005 close. Until then, current geometry, navigation placement, control hierarchy, and accidental behaviors are non-constitutional.

This report recommends the amendment; it does not modify the blueprint or decision log.

## 51. Claude Design Intake packet

**Product vision.** Design a distinctly Rora immersive room/community network inside one person's Verse. Preserve the usefulness of multi-room/channel community software while replacing the current Discord-like canonical anatomy. The universal Command Panel is the configuration/governance authority; everyday use stays contextual.

**Current semantic model.** One self-Verse (`id`/slug, shared template `aesthetic_club`) has one active `channel_hub` recipe instance; the instance selects variant/mode/starter and compiled route. Live rooms contain live typed channels; memberships/subaccounts define actors; messages/replies/attachments, reads, pins, setup tasks, suggestions, requests, Resources, reports/audits attach to that hierarchy. Canonical config is revisioned separately from live collaboration data.

**Functions that must survive.** Verse identity; room/channel orientation and context; read/write/announcement policies; conversation, reply, attach, unread; member/profile/presence concept; Invite/admission/private room; Resources and reference/pins; setup and empty guidance; report/moderation/audit/analytics; owner structure/design/governance; responsive core reachability.

**States/roles to cover.** Owner, member, moderator/delegate, authenticated nonmember, unauthenticated preview, public/invite/private, canonical/legacy; brand-new/setup, empty/sparse/normal/dense, long labels/content, owner announcement, member contribution, restricted channel, attachments/Resources/pins, moderation, loading/error/offline/reconnect, open Command/profile/drawer/sheets, reduced motion, desktop/tablet/phone/small phone.

**Current structural problems.** Four permanent Discord-like columns; fixed geometry and wasted tablet space; controls mixed into identity strip; duplicate launcher; variant-fragmented navigation; no deep links/draft continuity; broken setup; silent controls/failures; inaccessible overlay uncertainty; CSS/monolith coupling; inconsistent role vocabulary.

**Controls needing disposition.** Use [§48](#48-provisional-control-disposition-matrix) and the [complete control matrix](./phase-04a-channel-hub-recon-evidence/control-interaction-matrix.csv). Do not move ordinary posting/navigation into Command; do not retain duplicate/governance controls just because they are visible today.

**Logical constraints.** Instance IDs and live row hierarchy are authoritative; policy is backend-enforced/fail-closed; configuration uses Config Core; recipe changes are migration-class; Resources remain Verse-owned and scoped; setup completes after success; every required capability stays reachable at every supported width; legacy/predefined behavior remains isolated.

**Allowed design freedom.** Composition, region placement, navigation metaphor, hierarchy, visual language, terminology, iconography, member/presence placement, Resources/pin presentation, responsive transformation, and owner/audience differentiation are open. Do not reproduce another recipe's aesthetics; meet its quality, decomposition, and state rigor.

**Unresolved decisions.** Final spatial metaphor/terminology; delegate roles; audience contribution envelope; access-request meaning; presence prominence; pins vs Resources; contextual governance shortcuts; minimum width; lifecycle/archival experience.

**Safety boundary.** Do not design as if current chat/resource/moderation authorization is acceptable. P0/D-005/identity/scope repairs are mandatory logic prerequisites and must be retested independently.

**Quality benchmark.** Equal the strongest recipe at identity/hierarchy/responsive/empty/testing/organization; at least 3 on all critical axes; lead at 4 for community orientation, state continuity, participation clarity, and responsive reachability. See [scorecard](./phase-04a-channel-hub-recon-evidence/comparative-quality-scorecard.csv).

**Evidence.** Start with [source inventory](./phase-04a-channel-hub-recon-evidence/source-inventory.csv), [data dictionary](./phase-04a-channel-hub-recon-evidence/configuration-data-dictionary.csv), [state/role/breakpoint matrix](./phase-04a-channel-hub-recon-evidence/state-role-breakpoint-matrix.csv), and existing sanitized screenshots indexed in [evidence README](./phase-04a-channel-hub-recon-evidence/README.md).

## 52. Unknowns, blind spots, and exact next proofs

| Blind spot | Why material | Exact next proof after security stop clears |
|---|---|---|
| External PostgREST exposure configuration | could constrain or confirm P0 direct-table reachability | read-only platform/config proof plus anon negative requests in isolated staging |
| Current live visual build | historical screenshots may be stale | deterministic staging captures at 1440/1280/1024/768/390/320 |
| Role matrix | owner-heavy fixtures do not prove member/mod/nonmember denial | seeded staging actors and positive/negative browser/API suite |
| Dense/long data | overflow/virtualization unproven | nonproduction fixture with 30 channels/many members/long content |
| Offline/latency/reconnect | source has no explicit state; actual behavior unobserved | network-throttled Playwright fixture, poll/send/read/resource cases |
| Accessibility | no complete keyboard/reader/zoom/contrast run | axe plus manual keyboard/screen-reader/200% zoom at each breakpoint |
| Resource/pin/mod production states | production aggregates are zero for channel links/pins/reports | nonproduction seeded fixtures; no production fabrication |
| Presence truth | member rail not wired to chat active | two-actor staging heartbeat/expiry/member-rail proof |
| Account projection exposure | source identity mismatch is clear; actual serialized payload not captured | safe two-actor staging account-policy contract using `aesthetic_club` |
| CSRF/session posture for each mutation | shared middleware was not exhaustively re-certified | route-level security test inventory against app/session middleware |
| Exact delete cascade/grants outside condensed list | catalog collected but artifact condensed | DBA-reviewed schema export with no row content |
| Cross-recipe runtime fairness | strongest recipe score is source/contract-heavy | same fixture/viewports/actors and build revision across all five deep recipes |

These gaps block GREEN and final design certification. They do not block an implementation captain from understanding current structure or preparing owner decisions. The security gaps block safe design implementation/production mutation until triaged.

## 53. Evidence appendix index

| Evidence | Link |
|---|---|
| Index/privacy statement | [README](./phase-04a-channel-hub-recon-evidence/README.md) |
| Production schema/aggregate/grant proof | [production probe](./phase-04a-channel-hub-recon-evidence/production-schema-aggregate-probe.json) |
| Source/dependency inventory | [source inventory](./phase-04a-channel-hub-recon-evidence/source-inventory.csv) |
| Complete config/data dictionary | [configuration dictionary](./phase-04a-channel-hub-recon-evidence/configuration-data-dictionary.csv) |
| Complete control trace | [control matrix](./phase-04a-channel-hub-recon-evidence/control-interaction-matrix.csv) |
| State/role/breakpoint truth | [state matrix](./phase-04a-channel-hub-recon-evidence/state-role-breakpoint-matrix.csv) |
| Deep benchmark | [quality scorecard](./phase-04a-channel-hub-recon-evidence/comparative-quality-scorecard.csv) |
| Commands/results | [verification ledger](./phase-04a-channel-hub-recon-evidence/verification-results.md) |
| Identity/search/absence | [search ledger](./phase-04a-channel-hub-recon-evidence/search-ledger.md) |

Historical sanitized screenshots remain at their existing repository paths listed in the README; none were duplicated.

## 54. Files searched/read and search-term ledger

Seventy-two directly/transitively relevant files/groups are classified in `source-inventory.csv`, including governing docs; catalog/compiler/template/validator; Config Core provider/resolver/service/model/SQL; frontend entry/container/layout/block map and every Channel Hub block/provider/style; backend controller/runtime context/service/model/schemas; Resource/trust/analytics services; tests/fixtures/history; and comparison-recipe files.

Searches covered recipe/template/archetype/display/historical names, routes in both directions, every uppercase action and command intent, every relevant table/RPC, every config/design key, screenshot labels, role terms, event/invalidation/poller terms, and all seven recipe keys. False positives and absence proofs are in [search-ledger.md](./phase-04a-channel-hub-recon-evidence/search-ledger.md). Material unresolved alias: `chatc` is historical/shared, not a current recipe identity.

## 55. Live-data statement

Production access was read-only and aggregate-safe. One temporary local Node probe used backend `.env` credentials without printing them, opened `BEGIN READ ONLY`, inspected PostgreSQL catalogs and aggregate/invariant counts, committed, and exited 0. It did not select message bodies, profile values, usernames, emails, invite tokens, cookies, headers, resource URLs, storage paths, or private row content.

Live facts captured: five Channel Hubs, all `aesthetic_club`, all active/canonical; variant/mode counts; recipe breadth counts; room/channel policy aggregates; three channel-scoped messages/zero room-only messages for Channel Hubs; 14 read markers; zero pins/dismissals/access requests/moderation reports; Resource link scopes; 47 all-Verse audit events; zero sampled hierarchy mismatches; table RLS/grants/triggers/function signatures.

No production write, E2E roundtrip, login-state action, exploit, fixture seed, or screenshot capture occurred.

## 56. Recon exit-criterion ledger

| GREEN criterion | Result |
|---|---|
| Exact identity/entry paths | MET |
| Complete source producer/consumer inventory | MET at source level |
| Routes/surfaces/actions/controls/config/tables/roles/states classified | MET in appendices, with named runtime blind spots |
| Frontend-to-DB and reverse paths explained | MET |
| Visible controls dispositioned | MET |
| Breakpoints/lifecycle inspected with no material gap | NOT MET: current/dense/offline/role fixtures missing |
| D-005 located/future tests bounded | MET |
| Command/config ownership truth | MET |
| Every implemented recipe breadth comparison | MET |
| Reader + top-three deep benchmark | MET, source/contract-heavy limitation stated |
| Quality floor derived | MET |
| Provisional semantic/resource/participation model | MET |
| Self-contained Claude Design intake | MET |
| Unknowns nonmaterial to design start | PARTIAL: design understanding yes; safety implementation no |
| No implementation/production mutation | MET |
| No private data/secrets | MET |
| No unresolved safety/authority failure | NOT MET: three P0s plus P1s |

Completeness challenge: visible labels were searched; discovered routes/actions/config/table names were traced bidirectionally; all control rows contain authorization/data effect or explicit unknown; every semantic slot maps to current data/actions; all 120 scores cite evidence; git status shows no implementation file change; artifact privacy was manually reviewed. The named blind spots and P0s make GREEN impossible.

## 57. Recon verdict: GREEN/YELLOW/RED

**RED — complete enough to orient, unsafe to certify or implement against.** This is not RED because the packet is superficial; it is RED because the evidence discovered unresolved safety/authority failures that the brief defines as a stop condition, and because the current browser role/state matrix remains materially incomplete.

Recommended next action—do not execute from this recon:

1. implementation captain reviews and triages CH-P0-01/02/03 immediately under a separate authorized security work item;
2. prove/close external table exposure, explicit-ID chat Verse/membership binding, then D-005/profile/Resource/access-request boundaries with local/staging negative tests;
3. rerun the missing deterministic role × state × breakpoint evidence matrix;
4. owner resolves the product decisions in §§47–49;
5. adopt the §50 scope amendment;
6. synthesize a Claude Design canonical-redesign brief from this packet;
7. implement and owner-polish only after security gates are green;
8. perform the second deep post-implementation recon;
9. only then author/test/freeze Channel Hub Shape Contract v1 and issue the official Phase 4A closure report.

### Final handoff — Claude Design Intake

Channel Hub must become a distinctly Rora room/community network, not a recolored Discord server. Preserve instance-scoped rooms/channels, policy-aware conversation, identity/membership, unread, Resources/references, setup, trust/ops, Config Core, migration-class changes, and complete responsive reachability. The current four-column anatomy, fixed rails, strip hierarchy, duplicate launcher, terminology, visual system, and responsive transformation are redesignable. Configuration/governance belongs only in the universal Command Panel; channel selection, composing, replying, attaching, reporting, profiles, and contextual resource use remain runtime actions. Cover owner/member/mod/nonmember; public/invite/private; setup/empty/normal/dense/restricted/resource/moderation/loading/error/offline; and desktop/tablet/phone/small-phone states. Do not invent role, access-request, participation, presence, pin/Resource, or lifecycle policy answers. Do not treat current unsafe authorization or broken controls as constraints. Meet the strongest implemented recipe at identity, hierarchy, responsive quality, empty states, test maturity, and organization; lead at community orientation, semantic-state continuity, participation clarity, and responsive reachability. Primary evidence: [controls](./phase-04a-channel-hub-recon-evidence/control-interaction-matrix.csv), [data](./phase-04a-channel-hub-recon-evidence/configuration-data-dictionary.csv), [states/roles/breakpoints](./phase-04a-channel-hub-recon-evidence/state-role-breakpoint-matrix.csv), [benchmark](./phase-04a-channel-hub-recon-evidence/comparative-quality-scorecard.csv), and [source map](./phase-04a-channel-hub-recon-evidence/source-inventory.csv).
