# Variant Layer Phase 4A — Channel Hub Switchboard Redesign Master Packet

**doc_key:** `variant_layer_phase_04a_channel_hub_switchboard_redesign_master_packet`

**Version:** 1.0

**Status:** binding redesign source of truth — implementation proceeds through gated phase reports

**Owner-selected canonical direction:** **Direction A · Switchboard**

**Future alternative-layout evidence:** Direction B · Floorplan; Direction C · Concourse

**Repository path:** to be recorded by the R0 executor after the owner places this packet in the repository

**Director:** ChatGPT/Codex context director; owner retains final product and deployment authority

---

## 0. Mandatory executor protocol

Every Phase 4A executor must read this entire master packet before doing work.

After R0, each executor must also read every completed report from earlier redesign phases, in order. The phase brief may add narrower instructions but may not silently contradict this packet.

Required reading order for phase `Rn`:

1. this master packet at the repository path recorded in the R0 report;
2. reports `R0` through `R(n-1)`;
3. the current phase execution brief;
4. current repository truth and applicable governing Variant Layer documents.

If current source contradicts an implementation claim here, record the contradiction. Do not use it to discard the approved product direction. Security and data-isolation invariants remain supreme.

Executors must not edit this packet unless the owner/director explicitly issues a master-packet amendment. Proposed corrections belong in the phase report.

Every phase ends with a self-contained report. The director reviews that report and authorizes one of:

- proceed to the planned next phase;
- perform a bounded remediation pass;
- revise the remaining sequence;
- stop for an owner decision;
- stop because a security or architecture invariant failed.

No executor self-authorizes the next phase.

---

## 1. What is happening

Phase 3 completed the Variant Layer configuration-authority foundation: canonical configuration, structured mutations, revisioning, projection, rollback, invalidation, ID-first creation, recipe migration, security controls, health, fallback, and deployment proof. Phase 4 now uses that foundation to inspect, rebuild/polish, and constitutionalize every recipe one by one.

Channel Hub is Phase 4A and the first recipe through this discipline. It began as Rora’s earliest and lowest-quality recipe presentation: functionally broad but visually Discord-like, structurally monolithic, inconsistent with shared Self Verse systems, and burdened by duplicate/broken controls and several security or authority gaps discovered during the initial microscopic recon.

The Phase 4A lifecycle is deliberately two-recon:

1. microscopic initial recon;
2. owner vision and product decisions;
3. architecture-grounded design exploration;
4. owner selection of a canonical direction;
5. phased implementation and certification;
6. hands-on owner polish;
7. second microscopic recon of implemented truth;
8. Channel Hub Shape Contract v1 synthesis and freeze;
9. move to Reader and repeat the recipe discipline.

The first design attempt was rejected as too sparse, bland, monolithic, and insufficiently aware of Rora’s existing architecture. V2 corrected that context and produced three directions. The owner selected Switchboard.

This packet fuses:

- the approved owner/product direction;
- the executor-readable V2 design specification;
- the binding architecture corrections discovered during implementation-captain review;
- the complete raw V2 blueprint;
- the complete corrected implementation sequence.

It is intended to give any later executor enough context to understand what is being built, why it exists, what must be reused, what must not be invented, and how its phase relates to the whole redesign.

---

## 2. Owner vision and product doctrine

### 2.1 Channel Hub’s purpose

Channel Hub is a community communication recipe where one Verse represents one coherent community/niche and channels dissect parts of that whole. Channels are not separate communities. The Verse remains the ultimate domain.

The experience should feel like a communication platform zoomed into one server until that single community becomes a complete environment—but it must not visually reproduce Discord. Entering should feel like entering somebody else’s domain rather than opening a generic chat application.

### 2.2 Required feeling

Channel Hub must embody:

- lively;
- multitasking;
- good complexity;
- capable even before customization;
- energetic and social without forcing attention;
- a busy, fun building with several meaningful nodes available at once;
- a complete application made for one person/community’s domain;
- enough immersion that Rora recedes while its shared behavioral identity remains underneath.

It must not embody:

- a copy of Discord;
- simplistic;
- cheap;
- static on/off UI;
- an empty shell expecting the owner to finish the product;
- a generic SaaS dashboard;
- a feed pretending to be a community;
- engagement theater or desperate retention controls;
- a standalone application that duplicates Rora.

### 2.3 Domain and identity law

- The owner’s identity anchors the Verse because it is their domain.
- Rora’s global theme fades into the background but does not vanish behaviorally.
- The canonical default is sleek, dark, neutral, clean, comfortable, and fully usable.
- Individual Verses may later diverge dramatically through design and Layout Profiles, but the default must already express Channel Hub truth.
- Verse identity can come from combinations of banner/ambient art, crest/avatar, typography, color, surface treatment, density, and other governed design controls.
- The Verse outranks every room/channel visually and semantically.

### 2.4 Participation and future relationship law

The long-term default for all recipes is owner + audience, with the relationship contract changeable during Verse crafting. For Channel Hub, the natural default is community-oriented owner-with-audience participation: members post and react where policy permits; the owner defines the community’s overall identity and structure.

Future richer roles/delegates may share operational responsibility, but owner authority remains ultimate. Foundations may remain extension-ready; final relationship/capability resolution belongs to Phase 8 and must not be invented during Phase 4A.

### 2.5 Member identity law

A member profile inside a Verse is the Verse-scoped subaccount projection. It represents identity, roles, functionality, and activity inside that domain. Shared subaccount/account serialization and policy remain authoritative. A Channel Hub member card is presentation, not a second identity system or permission authority.

### 2.6 Command law

There is one universal Self Verse Command Panel.

- Verse-wide configuration, governance, operational control, system information, setup, moderation, analytics, and other owner/authorized-role functions belong in the universal Command architecture.
- Convenient contextual runtime actions remain near the content when useful.
- Normal members do not receive owner Command access; they still receive appropriate runtime controls.
- Visual editing may use an owner edit mode launched through Command; authoritative logical changes retain governed service/config paths.
- Channel Hub contributes providers, actions, context, and deep links. It never creates its own Command shell.

### 2.7 Resources, presence, and people

- Resources are primarily Verse-wide durable objects, with Channel Hub allowing validated channel placements.
- Attachments are transient conversation material unless deliberately promoted through a real Resource Core lifecycle.
- Pins/rules/references remain distinct concepts unless a later constitutional decision merges them.
- Presence must reflect real activity/heartbeats, not static membership.
- Member presentation may combine current presence, recent activity, role, and Verse-scoped identity cleanly.

### 2.8 Entry behavior

- First-time visitors should encounter the domain as a whole.
- Returning members should resume their last valid active channel.
- Archived/inaccessible resume targets fall back safely to the floor/domain view with an honest explanation.
- Empty spaces should feel natural and capable, not desperate for interaction.

---

## 3. Approved direction and rejected alternatives

### 3.1 Canonical: Switchboard

Switchboard is selected as the canonical Channel Hub presentation.

Its defining mechanism is a living node wall: room-grouped channel cards expose real current previews, authors, unread state, presence/activity evidence, and supported material drops while the user participates in one focused channel. Navigation itself creates awareness. The stage remains focused; the periphery keeps the whole community perceptible.

The optional second-thread dock later makes multitasking literal by allowing a second authorized channel to remain live beside the primary stage.

### 3.2 Floorplan

Floorplan uses the community map as the workspace. It is the stronger candidate for a future alternative Layout Profile but is not implemented during this canonical pass. After Shape Contract v1 is frozen, it may rearrange the same slots and actions without creating a separate recipe or authority model.

### 3.3 Concourse

Concourse uses a Verse-wide live wire and channel index. It provides strong temporal awareness but risks reducing Channel Hub to a feed, which conflicts with the owner’s anti-goal. Preserve it as exploratory evidence. It requires further design work before it can become a later Layout Profile.

### 3.4 Layout boundary

Phase 4A implements Switchboard only. Phase 6/7 owns Layout Profile infrastructure and future alternatives. Neither Floorplan nor Concourse may delay Reader after Channel Hub’s canonical contract is frozen unless the owner explicitly changes the roadmap.

---

## 4. Binding architecture amendments

These amendments correct specific V2 blueprint assumptions. They are normative.

1. **Config Core is not the owner of all owner actions.** It owns canonical Verse/recipe configuration. Live room/channel structure, ordering, archival, messages, reads, pins, membership, setup rows, access requests, and presence remain under their real transactional/service authorities unless current source proves otherwise.
2. **The living wall is a secured data feature.** It requires one scoped aggregated read with policy filtering, no per-card pollers, no inaccessible-channel leakage, a dense-community query plan, and bounded freshness semantics.
3. **The dock is a genuine runtime system.** It receives its own late phase covering two-channel permissions, subscriptions/refetch, drafts, replies, scroll anchors, read markers, idempotent sends, errors, focus, and performance.
4. **Routing remains Channel Hub-scoped.** Phase 4A may establish an extraction-ready semantic-state adapter; Phase 5 owns the general Runtime Model/action registry.
5. **Prototype controls are not contracts.** Reactions, inbox counts, promote-attachment, slow mode, mute, or any other unsupported control are absent or honestly unavailable until their complete authoritative paths exist.
6. **Rollout must be real.** Do not assume a per-instance `hub_canonical_v2` flag exists merely because global environment flags exist. R0 must identify or recommend a truthful reversible seam.
7. **Presence reuses the current Channel Hub path.** The initial recon points to `/chat/active`; R0 must verify the current implementation. No second presence authority.
8. **The universal Command Panel is reused.** Depictions in the design specification are boundary illustrations, not permission to build a recipe-owned panel.
9. **Floorplan and Concourse are not currently certified layouts.** Preserve them for Phase 6/7 after Shape Contract v1.
10. **The recipe contract is frozen after implementation and polish.** The prototype cannot become constitutional law without the second recon.

---

## 5. Executor-readable V2 design specification

This section transcribes the human-facing content and system-relevant measurements from the standalone V2 design specification. The original standalone HTML remains useful for visual inspection, but executors must not need its embedded font binaries or prototype runtime to understand the target.

### 5.1 Design thesis

> One community, zoomed in until it becomes the world.

Channel Hub is a recipe presentation over Rora’s Self Verse systems—not an application beside them. Normal use should feel like standing inside a busy building: a living wall of channel nodes streams real conversation previews, presence, and drops at the edge of attention while the user talks; the domain identity hangs over everything; people, material, reference, and governance remain one gesture away. It must provide serious community capability without Discord anatomy.

The multitasking test: while sitting in one ordinary channel, a user should be able to understand that another conversation is active, somebody dropped media elsewhere, the owner broadcast something, and a Resource arrived—without opening every channel. All of this must be real data, never fabricated motion or engagement theater.

### 5.2 Canonical anatomy

At the 1440 reference width:

| Region | Reference specification |
|---|---|
| Domain header | 60px; ambient owner/domain art; crest; Verse name; real presence count; only real inbox signal if one exists; single universal Command launcher |
| Living node wall | 332px; labeled “THE FLOOR”; room-grouped channel preview cards; owner-only `+CHANNEL` shortcut to governed flow; collapse and virtualization for density |
| Primary stage | Focused conversation; approximately 780px content measure; policy-aware masthead; topic; pane toggles; real message list and composer |
| Context pane | 288px; PEOPLE, MATERIAL, REFER; docked at the widest supported presentation, overlay below, bottom sheet on phone |
| Secondary dock | 290px; a second authorized live thread with its own state/composer; implemented only in R7 after the primary surface is stable |

There are two primary chrome zones rather than Discord’s glyph rail + channel list + stage + permanent member rail. There is no `#` grammar requirement and no permanent member rail.

### 5.3 Domain header

The domain header establishes whose Verse the user entered. It should contain only truthful, high-value runtime identity and navigation:

- ambient identity art governed by existing canonical design configuration;
- owner/community crest and Verse name;
- real live-presence summary;
- one universal Command launcher;
- an inbox/notice signal only if R0 proves a real existing source appropriate for Channel Hub;
- compact responsive identity treatment at narrower widths.

Random Owner, Design, Add-banner, or duplicate Command buttons do not survive. Those functions route through the universal Command system or a governed contextual shortcut.

### 5.4 Living node wall

The wall is simultaneously map, pulse, and channel switch.

Each channel card may show, subject to authorization and available truth:

- channel glyph/type and canonical label;
- policy chip/meaning;
- topic or purpose;
- latest safe conversation line and author projection;
- unread ember/count;
- real presence/activity minis;
- supported media/Resource thumbnail metadata;
- quiet, stale, restricted, or empty state;
- current/selected state.

Cards are grouped by room. Collapsed rooms retain safe aggregate unread/here totals. Private rooms and channels appear only according to real access policy. At large scale, cards and groups must virtualize and avoid one poll/subscription per card.

Clicking an authorized node switches the primary stage while preserving the previous channel’s bounded draft and scroll state. Keyboard navigation uses roving focus; every gesture has a visible control equivalent.

### 5.5 Navigation and semantic continuity

The design intends:

- deep-linkable Verse/room/channel state;
- native Back/Forward behavior rather than the current popstate seal;
- first entry to the domain/floor overview;
- returning-member resume to the last valid channel;
- archived/denied target fallback to the floor with a toast;
- primary drafts, replies, and scroll anchors retained across channel switches;
- later secondary-dock state kept independent;
- Command search shortcut retaining its existing universal behavior.

The exact URL and persistence mechanism are decided through R0/R1 repository truth. Do not generalize all recipes prematurely.

### 5.6 Primary stage and conversation

The stage preserves Channel Hub’s real messaging semantics while replacing its presentation.

Required behavior/presentation:

- policy-aware channel masthead with glyph, name, topic, and posting/read state;
- author grouping and day markers;
- message actions outside the text node to avoid nested-interactive defects;
- real Reply, Pin, Report, Attach, Retry, and Discard only where authoritative;
- reactions absent until a real backend/action path exists;
- broadcast/announcement content visually distinct from ordinary chat without becoming a separate system;
- true multiline composer;
- explicit send/newline behavior;
- draft retention;
- optimistic send only with stable idempotency and an honest failed state;
- inline `NOT SENT`, `RETRY`, and `DISCARD` with live-region announcements;
- attachment count and presentation equal persisted truth;
- unread/JUMP behavior grounded in authorized read markers.

### 5.7 People and Verse-scoped identity

The PEOPLE surface groups real here-now activity, recent activity, and broader membership without disguising membership as live presence.

Member cards consume the repaired Verse-scoped subaccount projection and may show:

- avatar/banner/identity presentation;
- Verse-scoped handle and bio;
- real role labels supported today;
- live/recent activity and location only where policy permits;
- safe public profile fields;
- Verse contribution/context summary;
- Mention, Drops/Resources, Report, or owner Manage shortcut where real.

Role management routes to the universal Command/Members authority. The card does not mutate permissions. Future delegate vocabulary belongs to Phase 8.

### 5.8 Material and reference model

The design distinguishes four concepts:

| Concept | Channel Hub presentation | Authority |
|---|---|---|
| Attachment | Typed media/file inside a message | Existing chat send/persistence contract |
| Resource | Durable Verse-owned object | Resource Core |
| Channel placement | Resource contextualized in a channel | Resource Core placement validation bound to Verse/channel |
| Pin/rule/reference | Lightweight durable orientation/reference | Scoped pin/reference service after repair |

The MATERIAL pane presents validated channel placements and access to the Verse’s Resource library. REFER presents rules and pins with kinds. Attachment promotion appears only if R0 proves a complete Resource Core lifecycle; otherwise it is removed/deferred.

### 5.9 Universal Command integration

The design contains a visual depiction of the existing universal panel only to show the boundary.

Channel Hub should reuse or extend providers for:

- room/channel navigation search;
- create/edit room and channel;
- access-request review where semantics are real;
- report/moderation/restricted-channel review;
- statistics, support, diagnostics, and audit;
- Members, Resources, and Insights shared sections;
- mounted owner setup;
- contextual deep links from `+CHANNEL`, member Manage, setup, and other runtime shortcuts;
- design/identity editing through governed canonical configuration.

It must retain one launcher and focus return. It must not implement Adaptive Command Panel v2 or a recipe-local command console.

### 5.10 Responsive recomposition

| Width/state | Target behavior |
|---|---|
| 1440 | Full wall, stage, dockable context pane, optional real dock |
| 1280 | Wall and stage intact; context overlays; real dock only if the R7 contract/performance budget supports it |
| 1024 | Compact header; full wall retained; no simulated split dock |
| 768 | Wall becomes an approximately 218px live ribbon; whole-domain awareness remains |
| 390 / 320 | Identity bar + channel chip strip + floor/domain home + focused stage + bottom-sheet PEOPLE/MATERIAL/REFER + explicit Exit Verse |
| 200% zoom | Adopt the phone-style shell rather than clipping desktop geometry |

Phone is not a collapsed desktop. Every core semantic slot remains reachable using the same underlying data and authority. There is no split dock on phone; fast switching uses the floor and chips.

### 5.11 State atlas

The canonical implementation must cover:

- brand-new/setup owner state;
- empty but capable;
- sparse;
- normal;
- dense;
- burst activity;
- long labels/content;
- owner broadcast/announcement;
- member-contribution channel;
- restricted/mod channel;
- attachments, Resources, and references;
- owner, currently supported moderator, member, authenticated nonmember, and unauthenticated/public visitor where policy permits;
- loading;
- partial/degraded;
- offline/reconnecting;
- failed send with retained draft;
- denied/private room with fail-closed copy;
- resume fallback after archival or access change;
- open universal Command, profile, and shared sheet states;
- reduced motion;
- 200% zoom.

Quiet Verses remain quiet. Burst becomes louder only from real activity.

### 5.12 Visual and material system

Reference palette:

| Token | Reference value/meaning |
|---|---|
| Background | `#0a0b0e` |
| Wall | `#0c0d12` |
| Stage | `#0e1014` |
| Panel | `#13161c` |
| Elevated | `#181c24` |
| Ember | `#f07a4b` — primary accent/unread/focus |
| Live | `#84d6a4` — real presence/activity |
| Gold | `#dcab5e` — owner/broadcast |
| Rose | `#d0708a` — current mod/trust distinction where appropriate |
| Iris | `#9aa0ec` — media/reuse/shared-system indication |
| Danger | `#e0616e` |
| Text | `#eaedf3` |

Typography:

- Space Grotesk 600–700 for Verse/room/channel identity;
- IBM Plex Sans approximately 13–14px for conversation/body;
- tracked IBM Plex Mono approximately 8.5–10px for wayfinding, policies, counts, and factual system annotations.

Mono signage states real system facts; it is not decorative noise. Channel identity uses glyph + label + policy + topic + live signature, never color alone and never a required `#`. Owner-expression tokens may include contrast-clamped accent, ambient art, crest, surface warmth, and wall density through existing canonical design controls. Protected tokens include contrast floors, focus ring, motion caps, semantic status hues, failure presentation, policy meaning, and minimum touch targets.

Motion reference:

- presence fades around 200ms;
- wall preview crossfade around 150ms and throttled to at most one swap per two seconds per card;
- stage switch around 150ms while retaining scroll state;
- panes/sheets around 200ms;
- no looping/autoplaying attention motion;
- reduced-motion becomes immediate/static.

### 5.13 Accessibility

Required:

- semantic header/nav/main/complementary/dialog landmarks;
- roving tabindex for the wall;
- accessible channel names including safe unread/occupancy context;
- message actions outside message text nodes;
- correct focus traps and return through the shared overlay host;
- polite live regions for new messages and assertive status for failure/reconnect where appropriate;
- non-color status pairing;
- minimum 44px touch targets;
- keyboard equivalent for every gesture;
- complete reduced-motion behavior;
- 320px and 200% zoom certification.

### 5.14 Performance

Required:

- virtualized wall at high channel counts;
- virtualized/paginated message list;
- one bounded startup sequence and skeleton language;
- one aggregated wall read rather than per-card requests;
- lazy context surfaces;
- bounded dock cost;
- decomposed Channel Hub CSS and components;
- realistic fixtures around 30 channels, 500 messages, and 200 members, plus higher-wall stress;
- explicit query/subscription budgets proven during R2/R7/R8.

### 5.15 Proposed component anatomy

Names are proposals until repository implementation confirms them:

| Component/interface | Responsibility |
|---|---|
| `HubDomainHeader` | Domain identity, real presence summary, single Command launcher |
| `HubNodeWall` / `HubNodeCard` | Living navigation, room groups, previews, unread, presence, supported material, virtualization |
| `HubStage` | Masthead, focused conversation composition |
| `HubMessageList` | Message presentation over existing transport/data paths |
| `HubComposer` | Policy-aware draft/send/failure presentation |
| `HubContextPane` | PEOPLE/MATERIAL/REFER across dock/overlay/sheet modes |
| `HubDockThread` | Real second authorized channel, implemented in R7 |
| `HubPhoneShell` | Phone bar, floor home, chip navigation, bottom sheets |
| `HubStates` | Loading/empty/denied/offline/reconnect/fallback states |
| Channel Hub semantic-state adapter | Selected channel, draft/reply/scroll/resume and reserved dock slot; extraction-ready for Phase 5 |

Strong-recipe decomposition is the organizational bar, not an invitation to copy their aesthetics.

### 5.16 Inspector/test axes encoded by the prototype

Executors must treat the prototype as a matrix, not a single screenshot:

- device: 1440, 1280, 1024, 768, 390, 320, 200% zoom;
- activity: empty, normal, burst, dense, quiet/stale;
- actor: owner, supported moderator, member, visitor/nonmember;
- channel: ordinary talk, announcement/broadcast, member contribution, media/resource, restricted/private;
- surface: floor/home, primary stage, PEOPLE, MATERIAL, REFER, universal Command boundary, dock, offline/failure/loading;
- content: short/long names, short/long messages, attachment, Resource, pin/reference, unread backlog.

Every enabled control in every axis combination needs a real effect test or a truthful unavailable disposition.

---

## 6. Control-truth defaults until R0 proves otherwise

| Feature | Binding default |
|---|---|
| Access request | Preserve existing safe request/notification behavior; do not claim access was granted unless an authoritative grant occurs |
| Reactions | Absent/deferred until backend and policy exist |
| Slow mode / mute | Hidden or unavailable unless end-to-end enforcement exists |
| Inbox count | Omit unless a real current Channel Hub-appropriate source exists |
| Promote attachment | Omit/defer unless Resource Core supports the complete promotion lifecycle |
| Terminology | `room` and `channel` remain canonical data terms; “floor” is presentation vocabulary |
| Dock | Implemented as a dedicated R7 feature at `>=1280px`; no split dock below that threshold |
| Visitor preview | Existing admission/read policy only; no invented relationship contract |
| Roles | Existing authoritative owner/mod/member behavior only; richer delegation waits for Phase 8 |

R0 may replace a default only with current source/test proof or a recorded owner decision.

---

## 7. Report-chain requirements

Every phase report must contain:

1. baseline branch/SHA and dirty-worktree classification;
2. master-packet repository path and version read;
3. previous phase reports read;
4. exact authorized scope;
5. files changed and ownership boundaries;
6. implementation summary;
7. deviations from the master packet, with reasons;
8. tests and exact results;
9. visual evidence where the phase changes presentation;
10. security/authority evidence where the phase changes data/actions;
11. findings by severity;
12. residual risks;
13. rollback posture;
14. explicit GREEN/YELLOW/RED verdict;
15. exact recommendation for the director;
16. confirmation that the executor stopped and did not self-authorize the next phase.

Future execution briefs will quote the repository path learned from R0 and require this packet plus all preceding reports.

---

## 8. Source preservation note

The following appendices preserve the full V2 blueprint and corrected implementation sequence. They intentionally retain historical statements that the governing sections above amend—for example, the blueprint’s overbroad Config Core mapping, assumed per-instance rollout flag, generalized presence precedent, and earlier bundling of the dock. Executors must apply the amendments in §§4 and 6 when interpreting the raw sources.

The executor-readable design specification in §5 is the fused textual representation of the standalone visual package. The standalone HTML may remain separately in repository design evidence for side-by-side fidelity inspection, but its embedded buttons and prototype behavior are not automatically product contracts.

---

## Appendix A — Raw V2 blueprint (preserved in full)

# Phase 4A-D1R — Channel Hub Canonical Redesign Blueprint v2

**doc_key:** variant_layer_phase_04a_channel_hub_canonical_redesign_blueprint_v2
**Date:** 2026-07-19 · **Executor:** Claude Design · **Status:** revised design complete — awaiting owner direction selection + implementation-captain review
**Supersedes:** blueprint v1 (Atrium/Stage draft) — rejected as canonical; retained as non-binding exploratory evidence only
**Visual package:** `Channel Hub Design Spec v2.html` — navigable spec site with full-scale interactive frames (sections cited as §NN)
**Repository ground truth:** `iamnaym0ri/rora@main` (verified via direct file reads; trace log in `channel-hub-v2/preflight.md`)
**Posture:** design + architecture only. No product code. Security closure (CH-P0-01/02/03, D-005-A/B, CH-ID-01, CH-RES-01, CH-ACC-01) precedes all user-reachable implementation.

---

## 1. Why v1 was rejected and what v2 changes

| Rejection finding | v2 response |
|---|---|
| Too lean/bland/static — a sparse chat feed with dead chrome | Living **node wall**: every channel card streams its real last line, author, presence minis, media thumbs, unread embers; ambient identity art in the chrome; burst states visibly louder (spec §01, §05–06) |
| Multitasking conceptual, not experiential | Peripheral wall = same rows the stage renders (real conversation one glance deep); **⧉ DOCK** pins a second live thread with its own composer; JUMP pill preserves position (§07) |
| Designed a bespoke Command Panel | **Universal `commandPanelBlock.jsx` reused verbatim**; Channel Hub contributes via the existing `channelHubCommands.js` provider + `payload.initialSection` deep links; panel depicted in the spec only as a labeled reused boundary (§11) |
| Monolithic treatment of Channel Hub | Repository preflight + full REUSE/ADAPT/EXTEND/REBUILD/REMOVE/DEFER disposition of every subsystem (§03–04; this doc §3–5) |
| Phase bleed | Phase ledger §12; deferred systems render only derivable truth |
| Contact-sheet presentation | Spec site with sticky nav, readable-scale frames, and a live inspector (device × activity × actor × channel policy × surface) |
| Single direction advanced as decided | Three materially different directions (Switchboard / Floorplan / Concourse) built and compared; recommendation explicit; owner selects (§05; this doc §6) |

## 2. Repository architecture preflight (mandatory deliverable)

Everything below was read directly from the repo this session (files/symbols, not recollection). Full notes: `channel-hub-v2/preflight.md`.

**Shared authorities verified and preserved:**
- **Universal Command Panel** — `rora-frontend/src/blocks/features/commandPanelBlock.jsx`: shell, search, Esc/Exit, section rail (Overview/Insights/Resources/Recipe Controls/Analytics/Members/Moderation/Design/Setup/Diagnostics), grouped rows with source+role+status chips, data sections (`CommandPanelMembersSection`, `…ResourcesSection`, `…InsightsSection`), keyboard-first; **deep-link contract already exists** (`payload.initialSection`, `resourceAction`, `resourcePlacement`). Hosted by `actionSheetBlock.jsx` (registered ~L2806); styled by shared `verse.css` (`v-command-panel*`).
- **Command composition** — `src/commands/commandRegistry.js`: provider chain global → archetype → recipe (via `recipeProviderRegistry`) → members → resources → manifest → runtime; normalize → visibility → role → capability → dedupe → sort; honors `manifest.runtime.commandPanel.enabled`.
- **Channel Hub's provider already exists** — `src/commands/providers/channelHubCommands.js`: ENTER_CHAT_ROOM, SELECT_CHANNEL, REQUEST_CHANNEL_ACCESS, OPEN_REPORT_TARGET_SHEET, OPEN_CHATROOM_CREATE_SHEET, OPEN_CHANNEL_CREATE_SHEET, OPEN_ROOM_EDIT_SHEET, OPEN_CHANNEL_MENU, OPEN_ACCESS_REQUESTS_SHEET (live pending count), OPEN_DESIGN_CUSTOMIZE_SHEET, RESET_DESIGN_TO_DEFAULT, OPEN_OWNER_SETUP, OPEN_VERSE_STATS_SHEET, OPEN_MODERATION_QUEUE_SHEET, OPEN_RESTRICTED_CHANNELS_SHEET, OPEN_SUPPORT_STATUS_SHEET, OPEN_RECIPE_DIAGNOSTICS_SHEET, OPEN_AUDIT_HISTORY_SHEET — with an honest `disabledReason`/status pattern already in place.
- **Config Core** — `backend-logic/verseArch/configCore/` (29 files: service/model/schema/provider, resolverV1, runtimeProjection, **mutationCommandRegistry**, event invalidation + poller, rolloutFlags, workers). Canonical config, revisions, CAS, rollback. All owner edits map here.
- **Resource Core** — `backend-logic/verseArch/resources/` + `src/api/verseResourcesCore.js`, `channelResourceShelf.js`, `resourceAdapterShared.js`; `resourcePacks/resourcePackPlacementResolver.js` is the placement-semantics precedent.
- **Intent bus** — blocks `emitIntent` → `verseNav.jsx` switch (~L1832+; OPEN_OWNER_SETUP L3025, FOCUS_COMPOSER L3167). Route-state channel selection: `channelStageBlock.jsx` overrides manifest props from routeState → ChatBlock refetch.
- **Identity/membership** — `channelHubAccount/*` (card/editor/sheet/policy/serialization), `selfVerse/selfVerseIdentity.js`, `shared/verseRuntimeContext.js` (caller coordinates, not authz).
- **Trust** — `services/verseModerationService.js`, `auditService.js`, `verseAnalyticsService.js`; `controlPlane/controlTaxonomy.js` + `mutationSafety.js` + `ownerAuditService.js`.
- **Presence precedent** — presenceTrace service family (heartbeat pattern to generalize, not reinvent).

**Defect anchors confirmed in source:** duplicate launcher render at `Verse.jsx` L444 (`blockMode==="self_verse" && <SelfVerseCommandLauncher/>`); browser-back re-park at `verseNav.jsx` L718–751 (popstate seal); `window.prompt` note-pin in `channelStageBlock.jsx` (study-variant strip); `verse-channel-hub.css` at 144KB vs 35–46KB for strong recipes; strong recipes decompose into `blocks/features/<recipe>/` subdirectories (collection-atlas 10 files, showcase 5, reader 4, discovery-loop 5) while Channel Hub is flat monolith blocks (`chatBlock.jsx` 47KB, `ChatHubLayout` + rail/list/tabs/member/drawer blocks).

**Preflight verdict:** every authority the correction packet names exists, is healthy, and is reused. The redesign is a **recipe-presentation recomposition** plus six bounded shared-system extensions (§5). No new tables, no new config authority, no new realtime infrastructure.

## 3. System boundary — what Channel Hub is

Channel Hub = (a) **semantic layer**: rooms/channels/messages/reads/pins in `verseService.js`/`verseModel.js` + the recipe command provider + routeState selection — kept; (b) **presentation layer**: the only thing redesigned. Platform authorities (Command, Config Core, Resource Core, subaccounts, invite, moderation, overlay host) are consumed, never forked. Immersion doctrine: the Rora shell recedes visually; every behavior underneath is shared platform (spec §03).

## 4. Disposition ledger (every subsystem)

REUSE_UNCHANGED: commandPanelBlock + data sections · commandRegistry chain · actionSheetBlock host · configCore/* · resources/* + verseResourcesCore · moderation/audit/analytics · invite/admission (InviteAcceptPage + service paths) · channelHubAccount serialization/policy · verseRuntimeContext · chat transport (poll/heartbeat/send data paths).
REUSE_WITH_ADAPTER: channelResourceShelf (renders in MATERIAL pane) · channelEmptyStateBlock (copy/CTA contracts kept, voice/visuals updated) · userDisplayOverlayBlock (member-card content from repaired projection) · recipeLiveContext.
EXTEND_SHARED_SYSTEM (with justification — spec §04 note, §16): channelHubCommands.js (+DOCK_CHANNEL, +initialSection payloads) · verseNav (URL scheme `/v/:verse/:room/:channel`, popstate-seal removal, semantic-state store — every recipe gains deep links) · verseChatSendSchema + send path (idempotency; shared with legacy chat) · Resource placement validation channel∈verse (placement semantics live in Resource Core) · overlay-host focus-trap/return contract (Command + sheets + profile inherit) · account projection identity keying (CH-ID-01).
REBUILD_RECIPE_PRESENTATION: ChatHubLayout + chatroomRailBlock/channelListBlock/channelTopTabsBlock/channelPillsBlock/bottomTabsBlock/memberListBlock/verseDrawerBlock → new `blocks/features/channel-hub/` directory; chatBlock presentation split from transport; verse-channel-hub.css decomposed (shared selectors move to shared sheets first).
REMOVE_OR_RETIRE: SelfVerseCommandLauncher (+css) · strip Design/Owner/Add-banner buttons · prompt note-pin · no-op recovery/react/attach/retry intents · popstate seal.
DEFER_TO_LATER_PHASE: Runtime Model/action registry (P5 — `useHubSemanticState` interface only) · Layout Profiles (P6/7) · capability resolver/role vocabulary (P8) · Command v2 + notices backend (P9) · creator defaults (P10).

## 5. New client mechanisms (complete list, justified)

1. **Semantic-state store** (`useHubSemanticState`): active channel, dock target, drafts, reply target, scroll anchors, resume — owner today: verseNav routeState extension; owner Phase 5: Runtime Model. Consumers: all recipes (Reader/Atlas resume free).
2. **Wall activity summary**: one aggregated read (latest-message line, unread count, occupancy, drop counts per channel) following the existing recipeState summary pattern in verseService — no per-card pollers. Consumers: node wall, phone floor, future notices digest.

Nothing else is new. Reactions ship only when a real backend path exists (current intent is a no-op — the control stays absent until real).

## 6. Three directions and recommendation

Built and compared on identical data and authorities (spec §05, with burst + phone variants each):
- **A · Switchboard (recommended)** — living node wall (content-forward preview cards) + stage + tabbed context pane + dockable second thread. Constant real awareness; instant multitask; no Discord anatomy (no glyph rail, no #, no member rail — previews, not lists). Risk: wall density at 100+ channels → room collapse + virtualization. Canonically developed in spec §06–§13.
- **B · Floorplan** — the map is the workspace; conversation focuses over a glowing live floor. Strongest metaphor; costs conversation space, a11y order, and turns decorative on quiet nights. Survives as A's 768 ribbon + phone floor home.
- **C · Concourse** — domain-wide live wire + channel index. Excellent temporal awareness; reads as a feed (owner anti-goal), dissolves channel identity. Survives as phone-floor ordering + inbox digest doctrine.

Recommendation is **advanced, not assumed**: selecting B or C restarts spec §06+ against that anatomy.

## 7. Canonical design summary (Direction A)

Anatomy (1440): domain header 60px (ambient art, crest, presence count, INBOX, single ❖) · node wall 332px "THE FLOOR" (room-grouped preview cards; owner sees +CHANNEL ghost) · stage (masthead: glyph+name+policy chip+topic+pane toggles; 780px measure; policy-aware composer) · context pane 288px (PEOPLE/MATERIAL/REFER tabs; docked ≥1440, overlay below, bottom sheets on phone) · optional dock 290px (second live thread w/ mini-composer, ≥1280).
Breakpoints: 1280 (pane overlays) · 1024 (compact header) · 768 (wall → 218px live ribbon) · 390/320 (bar + chip strip + floor home + bottom sheets; explicit EXIT VERSE; 200% zoom adopts phone shell). All states: empty (calm + owner setup strip), normal, burst (louder wall, JUMP pill, dock), visitor preview, denied (fail-closed + request), offline/failed send (retry/discard), loading, resume-fallback toast — spec §13 and live in the §06 inspector.
Visual system: 5 neutral surfaces, ember accent, 4 status hues, Space Grotesk/Plex Sans/Plex Mono signage, policy glyphs (● ◐ ▲ ◆ ▣ ▤), motion bounded (crossfades ≤220ms, preview swaps throttled, nothing loops, reduced-motion instant). Protected vs owner-expression tokens listed in spec §14; expression flows through existing Config Core design-profile controls.

## 8. Command Panel integration map (no redesign)

Spec §11 matrix. Summary: navigation/search/create/edit/access-requests/report/moderation/stats/support/diagnostics/audit and Members/Resources/Insights sections — all existing provider or universal sections (REUSE). Extensions: mount the Setup surface (`OPEN_OWNER_SETUP` intent exists; complete-after-success ordering fix), new deep-link payloads for runtime shortcuts (+CHANNEL, MANAGE ❖, setup strip), new `DOCK_CHANNEL` runtime intent, and a visual-edit flow launched from the Design section that stages identity-media changes and commits **one** Config Core mutation (replaces the broken Add-banner path). Notices/adaptive views: Phase 9.

## 9. Config mutation map (owner edits → structured operations)

Identity (name/crest/manifesto/ambient art) → config identity ops · structure (room/channel create/edit/archive/reorder) → structure ops with transactional archive cleanup · policy changes → channel policy ops · design (accent/surfaces/density) → design-profile ops · setup completion → task ops after real success. All via mutationCommandRegistry (CAS + idempotency + revision history + rollback). No direct-table writes; no per-pointer-tick mutations.

## 10. Data/action/authority map

Spec §16 table is normative: every visible interaction lists data source, action path, authority, and failure behavior. Highlights: wall signals from summaries+reads+heartbeats (fail-closed post CH-P0-01; quiet = quiet) · send = optimistic + idempotency key + inline NOT SENT recovery (CH-P0-02 binding) · pins post D-005-B + UUID fix · member card from repaired projection (CH-ID-01) · placements post CH-RES-01 · access request pending CH-ACC-01 semantics decision.

## 11. Accessibility & performance commitments

Landmarks (header/nav/main/complementary/dialogs w/ traps + focus return) · roving tabindex wall with accessible names carrying unread/occupancy · message toolbar outside text (no nested interactives) · live regions (polite new-message, assertive failure/reconnect) · non-color status pairing everywhere · ≥44px touch · keyboard equivalents for every gesture · reduced-motion complete. Performance: virtualized wall + message list, cursor pagination, one startup sequence + one skeleton, one aggregated wall read, lazy panes, CSS decomposition target ≤⅓ of current monolith. Certified post-implementation, not claimed now.

## 12. Phase ledger

Phase 4A (this work, post-gates): presentation rebuild, URL/resume/draft contracts, send idempotency, control consolidation, setup mount, pin repair path, state atlas, a11y. Phase 5: Runtime Model extraction (interface ready). Phase 6/7: Layout Profiles (variant structural differentiation returns there; until then variant deltas are design-profile tokens — a deliberate, documented narrowing). Phase 8: capability resolver (until then: honest unavailable states). Phase 9: Command v2, notices backend (surfaces render derivable truth only). Phase 10: creator defaults.

## 13. Phased implementation plan (reversible; each phase gated)

0 · **Security closure** (separate executor): CH-P0-01/02/03, D-005-A/B, CH-ID-01, CH-RES-01, CH-ACC-01 scoping → negative matrix green + independent review. **Nothing user-reachable ships before this.**
1 · Contracts & fixtures: URL scheme + popstate removal, semantic-state store, send idempotency, staged fixture Verse (roles × activity × dense × long-content) → contract tests, zero UI change.
2 · Shell behind per-instance flag (`hub_canonical_v2` joining existing rolloutFlags): header + wall + stage presentation swap; CSS decomposition begins → flag on/off parity, visual baseline.
3 · Pane + dock + phone shell → breakpoint matrix, reachability audit.
4 · Consolidation: single launcher; retire duplicate launcher/strip buttons/prompt-pin/no-ops; setup mount + ordering → zero-silent-controls ledger.
5 · People & material: presence-true pane/minis, member card on repaired projection, placements + promote-attachment flow, pin toolbar → two-actor presence proof, placement negatives.
6 · Failure & a11y certification: offline/reconnect/retry, live regions, focus contract, reduced motion, zoom/320, axe + keyboard journeys + SR scripts.
7 · Owner polish → **second deep recon** → Shape Contract v1 authored from post-implementation truth only.
Rollback at every phase: flag off restores current composition; data untouched throughout; legacy/predefined chat lanes unaffected.

## 14. Test blueprint (exit bars)

Backend negatives (cross-verse read/write, nonmember, mark-read policy, pin scope, projection identity, placement scope, RLS direct-table anon+auth) · contract suite (URL resolve/fallback matrix, resume, drafts, idempotency/duplicate suppression, setup ordering, archive transaction) · E2E actor×policy matrix (owner/mod/member/visitor × 6 policies, positive + denial) · breakpoint×state visual regression on spec frames · a11y instrumentation (axe, keyboard-only completion of every runtime action, SR journeys, contrast pairs, reduced motion) · perf fixtures (30ch/500msg/200mem; virtualization proof; bundle delta) · throttled-network offline suite. Rule: every visible control has a test asserting its real effect or its honest unavailable reason.

## 15. Open owner decisions (blocking where noted)

1. **Direction selection** (A recommended) — blocks everything downstream. 2. **Access-request semantics** (grant vs notify) — blocks denial copy (CH-ACC-01). 3. slow_mode/mute: enforce or drop fields. 4. Terminology confirmation (rooms/channels canonical; "floor" is presentation vocabulary). 5. Reactions in 4A (with backend) or defer. 6. Dock on tablet: overlay vs disabled. 7. Visitor preview depth for public Verses.

## 16. Acceptance ledger

Correction-packet criteria → where satisfied: repo preflight first → §2 + preflight.md · shared authorities preserved → §2–4, spec §03/§11 · richer/livelier under normal use → spec §01/§05–07 · no Discord/dashboard/feed anatomy → spec §05–06 comparisons · all devices first-class → spec §12 · states intentional → spec §13 · people/material integrated → spec §09–10 · every control system-owned → spec §16 + §9–10 here · three materially distinct directions before recommendation → §6, spec §05 · new systems justified → §5 · phases labeled → §12 · reversible plan + security gate + second recon before freeze → §13–14 · presentation at natural scale with interactive inspection → spec site itself · no implementation, stop for owner review → status line + §15.

## 17. What deliberately survives from v1 (as evidence, not authority)

Policy-glyph language, honest-state doctrine, mono-signage voice, ember system, subaccount card content model, and the failure atlas — all re-grounded in the revision. v1's Atrium-as-home, 96px-only chrome, and bespoke Command interior do not survive.

## 18. Final recommendation

Select **Direction A · Switchboard**. Authorize the security closure immediately and separately. Then execute §13 phases 1–7 behind the instance flag with §14 as exit bars, owner hands-on polish, second deep recon, and only then Shape Contract v1. This package stops here — awaiting owner review.

---

## Appendix B — Corrected implementation sequence (preserved in full)

# Variant Layer Phase 4A — Channel Hub Switchboard Redesign Implementation Sequence

**doc_key:** `variant_layer_phase_04a_channel_hub_switchboard_redesign_implementation_sequence`

**Status:** execution plan — implementation not started

**Canonical direction:** Direction A, **Switchboard**

**Primary design sources:**

- `Channel Hub Design Spec v2 (standalone).html`
- `phase-04a-channel-hub-canonical-redesign-blueprint-v2.md`
- the microscopic Channel Hub recon and owner vision questionnaire
- the Channel Hub architecture-correction packet and revision brief
- current repository truth at the start of each execution phase

**Outcome:** replace the current Channel Hub presentation with the Switchboard composition while preserving Rora's shared authorities and existing Channel Hub semantics. Complete hands-on polish, perform a second microscopic recon, and freeze Channel Hub Shape Contract v1 before beginning Reader.

---

## 1. Binding implementation doctrine

The V2 design is the visual and experiential target. The implementation should resemble its Switchboard direction as closely as practical across every specified viewport and state. The following corrections are binding amendments to the blueprint, not optional deviations:

1. Config Core owns canonical Verse and recipe configuration. It does **not** automatically own live room, channel, message, membership, or setup-row operations.
2. Existing Channel Hub services remain authoritative for live hierarchy and communication semantics unless a phase explicitly replaces a proven defect.
3. The existing `/chat/active` or current verified Channel Hub heartbeat path is the source for presence. Do not create a parallel presence authority.
4. The living node wall requires a secured, aggregated read contract; it may not produce per-card polling or leak inaccessible channels.
5. The second-thread dock is a real dual-channel runtime feature. It receives a dedicated phase after single-channel Switchboard is stable.
6. Shared routing changes remain Channel Hub-scoped in Phase 4A. General Runtime Model extraction belongs to Phase 5.
7. Only real functionality may appear as an enabled control. Reactions, inbox counts, attachment promotion, slow mode, mute, or similar controls must be backed by an authoritative path or shown honestly unavailable/absent.
8. A rollout mechanism must be verified from repository truth. Do not assume a per-instance rollout flag exists because environment rollout flags exist.
9. Floorplan and Concourse remain preserved design evidence for future Layout Profiles. They are not implemented during the canonical Switchboard pass.
10. The Shape Contract is authored from the implemented and polished recipe, never from the prototype alone.

### Conflict order

When sources disagree, resolve them in this order:

1. Security and data-isolation invariants
2. Current repository and production contract truth
3. Owner decisions and vision
4. This amended implementation sequence
5. V2 blueprint behavior
6. V2 visual specification
7. Older recon/design artifacts

The visual specification remains authoritative for presentation wherever it does not contradict a higher-order authority.

---

## 2. Executor assignment doctrine

### Codex 5.6 Sol

Use Codex as lead for work dominated by repository-wide reasoning, data flow, backend/API contracts, security boundaries, state machines, migration risk, automated testing, performance instrumentation, and integration certification.

### Claude Code Opus

Use Opus as lead for work dominated by translating the approved design into frontend component architecture, visual fidelity, responsive recomposition, interaction feel, CSS/token execution, accessibility presentation, and visual-state completeness.

### No shared-file free-for-all

Parallel executors use separate branches/worktrees. Before parallel work begins, the implementation captain assigns file ownership. Neither executor edits the other's owned files without a handoff. Shared integration files—especially `verseNav.jsx`, command registries, route declarations, shared CSS, and package manifests—have one designated editor per phase.

Each phase ends with:

1. executor report;
2. focused tests;
3. integration diff review;
4. owner/captain gate when visual or behavioral truth changes;
5. one stable merge point before dependent phases begin.

---

## 3. Safe owner-decision defaults

These defaults prevent speculative functionality while preserving the selected design. The owner may override them before their relevant phase.

| Question | Default for implementation |
|---|---|
| Access requests | Preserve the current real request/notification behavior; do not silently grant membership unless an existing authoritative path does so |
| `slow_mode` / mute | Hide or mark unavailable unless enforcement is proven end to end |
| Terminology | `room` and `channel` remain canonical data terms; “floor” is Switchboard presentation vocabulary |
| Reactions | Deferred and absent until a real backend/action path exists |
| Secondary dock | Desktop only at `>=1280px`; absent below that threshold rather than simulated |
| Visitor preview | Follow existing admission and channel policy; no new Phase 8 relationship rules |
| Inbox indicator | Render only from a real existing owner/user notification source; otherwise omit |
| Promote attachment | Render only if Resource Core already supports the complete promotion lifecycle; otherwise defer |

---

## 4. Phase map

| Phase | Purpose | Lead | Supporting executor | Parallelism |
|---|---|---|---|---|
| R0 | Current-HEAD reconciliation, security acceptance, authority map | Codex | Opus reviews design impact | Sequential prerequisite |
| R1 | Contracts, fixtures, rollout seam, semantic state | Codex | Opus builds against fixtures | Two bounded tracks after contracts lock |
| R2 | Secure living-wall data foundation | Codex | Opus creates wall primitives with fixtures | Parallel |
| R3 | Canonical desktop Switchboard shell | Opus | Codex integrates adapters | Parallel then join |
| R4 | Runtime conversation hardening | Codex | Opus implements failure/state presentation | Parallel by file ownership |
| R5 | People, Resources, references, and Command consolidation | Split lead | Split lead | Parallel subtracks |
| R6 | Responsive recomposition and complete state atlas | Opus | Codex supplies behavioral tests | Mostly Opus-led |
| R7 | Real secondary-thread dock | Codex for state; Opus for UI | Joint | Sequential contract, then parallel |
| R8 | Full certification, cleanup, rollout readiness | Codex | Opus fidelity/a11y review | Parallel test lanes |
| R9 | Controlled rollout and owner hands-on polish | Implementation captain | Codex + Opus | Coordinated |
| R10 | Second microscopic recon and Shape Contract v1 freeze | Codex/recon executor | Opus supplies design delta record | Sequential closure |

---

## 5. Phase R0 — Architecture lock and security delta

**Lead:** Codex 5.6 Sol

**Goal:** establish the exact implementation truth at the current repository HEAD before user-reachable redesign code is built.

### Work

- Confirm the Channel Hub security closure fixes are present, tested, and compatible with the current branch.
- Re-run the relevant negative authorization matrix: cross-Verse channel/message/resource reads, nonmember access, mark-read policy, pins, account projection, Resource placement, and direct-table access.
- Trace the current owners for:
  - canonical Config Core mutations;
  - room/channel live mutations;
  - messages, reads, pins, attachments, access requests;
  - presence heartbeat;
  - Command providers and overlay host;
  - Resource placement and attachment promotion;
  - notification/inbox truth;
  - rollout flags and recipe-instance presentation selection.
- Produce a normative action-authority table. Every proposed Switchboard action must be classified as:
  - Config Core structured mutation;
  - Channel Hub transactional service action;
  - shared platform service action;
  - client-only semantic state;
  - unavailable/deferred.
- Verify which V2 controls are real. Reactions, inbox count, attachment promotion, slow mode, mute, access requests, pins, design editing, and setup completion require individual verdicts.
- Choose a real reversible rollout seam. If no per-Verse presentation flag exists, design the smallest honest mechanism rather than overloading Phase 3 environment flags.
- Freeze file ownership for R1–R3.

### Opus contribution

Opus reviews the authority table and marks where removal or unavailability changes the visual spec. It may propose presentation substitutions but does not invent behavior.

### Exit gate

- Security negative matrix green.
- No unresolved authority owner for any Phase R1–R5 control.
- Real rollout/rollback seam documented and tested at contract level.
- Unsupported prototype controls have an explicit remove/defer disposition.
- No product UI shipped.

---

## 6. Phase R1 — Contracts, fixtures, and semantic state

**Lead:** Codex 5.6 Sol

**Goal:** give frontend work stable contracts before it touches production-shaped data.

### Codex track

- Define the Channel Hub-scoped semantic-state interface:
  - selected room/channel;
  - URL resolution and safe fallback;
  - first-entry domain view;
  - returning-member resume;
  - primary draft and reply target;
  - primary scroll anchor;
  - pending/jump state;
  - later dock slot reserved but inactive.
- Remove or replace the current browser-back re-parking behavior only inside a compatibility-tested Channel Hub boundary.
- Add stable send idempotency and duplicate-suppression contracts if not already closed by the security pass.
- Define fixtures covering:
  - empty, normal, busy, and burst communities;
  - 30+ channels, 500+ messages, 200+ members;
  - long names, long messages, attachments, restricted channels;
  - owner, authorized role, member, visitor, denied, offline;
  - every currently enforced channel policy.
- Define typed adapter interfaces for wall summary, stage, people, material, references, Command deep links, and presence.

### Opus track

- Build presentational fixture adapters and a visual state harness from the locked interfaces.
- Establish the Switchboard token and component directory without wiring real services.
- Extract V2 dimensions, typography, protected tokens, owner-expression tokens, motion limits, and breakpoint behavior into an implementation checklist.

### Exit gate

- URL/resume/draft/idempotency contract tests green.
- Fixtures exercise every canonical state and breakpoint.
- Opus can render components using fixtures without importing live service internals.
- Existing Channel Hub remains unchanged when rollout is off.

---

## 7. Phase R2 — Secure living-wall foundation

**Codex lead:** backend/read contract

**Opus lead:** wall presentation primitives

**Goal:** implement the defining Switchboard mechanism without per-card polling or access leakage.

### Codex track

- Implement one aggregated Channel Hub activity summary using existing services/models where practical.
- Return only fields needed by the design: accessible channel identity, room grouping, safe latest-line preview, safe author projection, unread count, real occupancy/activity signal, supported media preview metadata, and freshness marker.
- Enforce Verse membership, room/channel visibility, policy, and cross-Verse isolation before aggregation.
- Specify behavior for private/restricted channels: omit entirely or return a deliberately bounded locked representation according to current policy—never leak message text, author, media, or occupancy.
- Define cursor/pagination and dense-community query/index behavior.
- Define stale, partial, offline, and empty behavior.
- Reuse the existing realtime/refetch mechanism. Do not create one subscription per card.
- Add content-minimization, query-count, load, and negative authorization tests.

### Opus track

- Implement room-grouped living node cards from the V2 spec:
  - activity-aware preview;
  - real unread ember;
  - real presence minis where available;
  - supported media thumbnails;
  - calm empty and quiet states;
  - room collapse and virtualized long-wall behavior;
  - keyboard roving focus and accessible names.
- Match Switchboard’s V2 anatomy and visual language rather than reverting to a Discord-like channel list.

### Exit gate

- Cross-Verse, nonmember, and restricted-channel negative tests green.
- One bounded startup summary; no card-level polling fan-out.
- Wall remains usable with 100+ channels and at the required zoom/breakpoint fixtures.
- Quiet data produces an honestly quiet wall; no fabricated activity.

---

## 8. Phase R3 — Canonical desktop Switchboard shell

**Lead:** Claude Code Opus

**Integration owner:** Codex 5.6 Sol

**Goal:** replace the desktop presentation behind the verified rollout seam while reusing real Channel Hub transport and shared Rora systems.

### Opus track

- Implement the selected Switchboard anatomy at 1440, 1280, and 1024:
  - 60px domain header with owner/domain identity and real presence count;
  - 332px living node wall at the canonical desktop width;
  - primary conversation stage with V2 masthead, topic, policy indication, and composer;
  - 288px tabbed context surface at supported width;
  - owner-only `+CHANNEL` affordance routed to the real governed create flow;
  - the one canonical universal Command launcher;
  - owner-expression tokens flowing from current canonical configuration.
- Split monolithic Channel Hub presentation into `blocks/features/channel-hub/` components and scoped styles.
- Preserve V2’s authored density, ambient identity, mono signage, ember system, neutral surfaces, and bounded motion.
- Do not implement the dock in this phase.

### Codex track

- Wire the locked adapters to existing room/channel/message/read/send services.
- Keep the existing universal Command Panel, overlay host, invitation/admission, moderation, and Resource authorities intact.
- Verify rollout off returns the former presentation without data mutation.
- Verify canonical, legacy, predefined, public, invite-only, and denied lanes retain their existing authority behavior.

### Exit gate

- 1440/1280/1024 visual comparisons accepted by the owner/captain.
- Primary channel navigation, message reading, send, read state, policy denial, and Command launch work through real paths.
- No duplicate Command shell or owner console exists.
- No dock, reaction, inbox, or promotion control is faked.
- Rollout off restores the previous composition.

---

## 9. Phase R4 — Conversation and runtime hardening

**Lead:** Codex 5.6 Sol

**Presentation lead:** Claude Code Opus

**Goal:** make the conversation stage reliable enough that the redesign is not merely a visual skin.

### Codex track

- Complete idempotent send, duplicate suppression, retry/discard, reconnect, route fallback, resume, drafts, replies, read markers, and archive behavior.
- Ensure optimistic messages cannot become false success.
- Preserve permissions at both application and database boundaries.
- Validate pins and attachments only through their repaired/shared authorities.
- Build actor × policy tests for owner, authorized role, member, visitor, and denied access.
- Remove any no-op intent from the enabled runtime surface.

### Opus track

- Implement V2 states: loading, empty, normal, burst, visitor preview, denied/request, offline, failed send, reconnect, resume fallback, and long-content stress.
- Provide clear `NOT SENT`, retry, discard, reconnect, and permission explanations without turning the domain into an administrative dashboard.
- Implement policy-aware composer states and V2 motion/reduced-motion behavior.

### Exit gate

- Every visible stage control has a passing effect test or a truthful unavailable reason.
- No silent failure or swallowed partial write.
- Refresh/reconnect does not duplicate a send or discard a retained draft.
- Denied users receive no protected content in API payloads or UI remnants.

---

## 10. Phase R5 — People, Resources, references, and Command consolidation

This phase runs as three parallel work packages with disjoint file ownership.

### R5-A — People and presence

**Codex:** wire the current verified Channel Hub heartbeat/activity source and Verse-scoped subaccount projection. Prove membership and activity are not conflated. Do not introduce future Phase 8 role semantics.

**Opus:** implement PEOPLE pane, presence minis, member cards, self-settings entry, role/activity display, and phone/tablet surfaces using only real data.

### R5-B — Material and references

**Codex:** implement validated channel→Verse placement adapters through Resource Core, pin/reference authorization, and signed access. Determine whether attachment promotion has a complete real lifecycle; otherwise omit it.

**Opus:** implement MATERIAL and REFER surfaces, resource shelf adaptation, pins/references, empty/error/loading states, and contextual attachment presentation.

### R5-C — Universal Command consolidation

**Codex is the only editor for shared Command/route integration files.**

- Extend the existing Channel Hub Command provider and deep-link payloads.
- Route `+CHANNEL`, manage, setup, design, access, moderation, analytics, diagnostics, and Resource actions to their real owners.
- Remove the duplicate `SelfVerseCommandLauncher`, stray Design/Owner/Add-banner controls, prompt-based pinning, and proven no-op controls.
- Fix setup completion ordering so completion records only after real success.
- Do not redesign the Command shell or add Phase 9 notices.

**Opus:** supplies contextual launcher placement, focus return, sheet transitions, and visual-edit presentation that opens through Command and commits through the appropriate canonical operation.

### Exit gate

- Two-actor presence test proves real heartbeat behavior.
- Cross-Verse Resource placement and signed-access negatives green.
- One universal Command launcher and one provider chain remain.
- Every removed legacy control has a tested replacement or explicit retirement.
- No Phase 8 role/capability or Phase 9 notification system is fabricated.

---

## 11. Phase R6 — Responsive recomposition and state atlas

**Lead:** Claude Code Opus

**Test support:** Codex 5.6 Sol

**Goal:** make Switchboard a true cross-device domain rather than a desktop interface squeezed smaller.

### Work

- Match the V2 responsive intention at 768, 390, 320, and 200% zoom:
  - living wall becomes the 218px live ribbon at 768;
  - phone receives a domain/floor home, channel chips, focused stage, bottom sheets, and explicit Exit Verse;
  - context surfaces transform to overlays/bottom sheets with shared focus behavior;
  - all semantic slots remain reachable rather than disappearing.
- Verify touch targets, safe areas, keyboard visibility, long names, text scaling, reduced motion, orientation changes, and assistive navigation.
- Maintain the same authority and data model on every device.

### Exit gate

- Visual/state matrix green at 1440, 1280, 1024, 768, 390, 320, and 200% zoom.
- Empty, normal, burst, denied, offline, owner, member, and visitor states exist on desktop and phone.
- No desktop-only control lacks a phone path.
- No breakpoint resurrects Discord rails, duplicate Command controls, or hidden authority lanes.

---

## 12. Phase R7 — Real second-thread dock

**Contract lead:** Codex 5.6 Sol

**UI lead:** Claude Code Opus

**Goal:** deliver the V2 multitasking promise as real functionality after the primary Switchboard is stable.

### Codex track

- Extend the semantic-state contract with a dock target that is distinct from the primary channel.
- Define independent dock draft, reply target, scroll anchor, read marker, subscription/refetch lifecycle, permissions, send idempotency, error state, and close/restore semantics.
- Reuse the same message/channel services. Do not invent a second transport.
- Bound connection/query cost and prove that a dock cannot bypass channel visibility.
- Add route-switch, logout, Verse-exit, channel-archive, permission-change, reconnect, and concurrent-send tests.

### Opus track

- Implement the V2 290px secondary thread and mini-composer at `>=1280px`.
- Implement `DOCK`, `JUMP`, focus, close, unread, sending, failure, and restricted states.
- Keep the primary stage visually dominant and avoid dashboard-like tiling.
- Below 1280, omit the dock cleanly; do not compress or simulate it.

### Exit gate

- Two live channels operate without state, draft, reply, read-marker, or permission cross-contamination.
- Dock costs remain within the approved performance budget.
- Closing/reopening and route transitions are deterministic.
- Complete keyboard and screen-reader journeys pass.

---

## 13. Phase R8 — Certification, cleanup, and rollout readiness

**Lead:** Codex 5.6 Sol

**Visual and interaction certifier:** Claude Code Opus

### Codex certification

- Full security negative matrix.
- Full actor × policy E2E matrix.
- URL/resume/draft/dock/idempotency/archive contract suite.
- Resource, pin, presence, access-request, setup-ordering, and Command-provider tests.
- Performance fixtures and query/subscription budgets.
- Throttled-network and reconnect suite.
- Rollout on/off and rollback proof.
- Remove dead imports, obsolete selectors, no-op actions, duplicate launchers, and retired monolith paths.

### Opus certification

- Fidelity review against every canonical V2 Switchboard frame.
- Breakpoint and state visual regression.
- Axe, contrast, keyboard-only, focus return, screen-reader scripts, touch targets, text scaling, and reduced motion.
- Verify authored density remains rich but usable in empty, normal, and burst states.

### Non-negotiable exit bars

- Every visible control has a real effect test or is absent.
- No cross-Verse/private-channel leakage.
- No direct configuration authority outside Config Core.
- No live hierarchy mutation incorrectly forced through Config Core.
- No second presence, Resource, Command, overlay, or realtime system.
- No Phase 5/6/7/8/9/10 implementation smuggled into Phase 4A.
- Current presentation can be restored through the verified rollback seam until rollout is accepted.

---

## 14. Phase R9 — Controlled rollout and owner polish

**Owner/captain authority required for deployment.**

### Sequence

1. Deploy behind the verified rollout seam.
2. Certify a private or bounded test Verse first.
3. Verify health, logs, error rate, query cost, realtime behavior, security denials, and rollback.
4. Enable Switchboard for the intended canonical Channel Hub lane.
5. Conduct hands-on owner testing across desktop, tablet, and phone.
6. Record visual, interaction, terminology, density, and missing-capability findings.
7. Assign bounded polish patches:
   - Opus for visual/interaction refinements;
   - Codex for behavioral, data, performance, and authority defects.
8. Re-run the affected R8 certification slices after every polish patch.

### Exit gate

- Owner accepts Switchboard as the canonical Channel Hub layout.
- No open P0/P1; accepted P2s explicitly recorded.
- Rollback remains available until post-polish observation is complete.

---

## 15. Phase R10 — Second microscopic recon and Shape Contract freeze

**Lead:** Codex or a fresh independent recon executor

**Inputs from Opus:** final component anatomy, responsive rules, protected/expression tokens, and deviations from the V2 design.

### Second recon scope

Inspect the implemented recipe as deeply as the initial recon:

- semantic slots and ownership;
- live hierarchy and action paths;
- Config Core versus recipe-runtime mutations;
- Command providers and runtime shortcuts;
- Resources, identity, membership, presence, admission, moderation;
- responsive recomposition;
- empty/normal/burst/failure states;
- accessibility and performance;
- security and cross-Verse isolation;
- extension seams for Runtime Model, Layout Profiles, relationships/capabilities, Command v2, and Creator;
- dead legacy paths and remaining debt;
- comparison with stronger recipes and the original Channel Hub baseline.

### Shape Contract v1

Freeze only proven truths, including:

- Channel Hub semantic slots and invariants;
- owner/audience default participation baseline without prematurely freezing the future relationship system;
- required actions and capability questions;
- layout-independent data and action interfaces;
- protected versus customizable presentation tokens;
- Resource attachment depth;
- Verse-scoped subaccount meaning;
- presence and activity definitions;
- required responsive and failure behaviors;
- alternative-layout obligations.

Floorplan and Concourse are then evaluated as Phase 6/7 Layout Profile candidates that must rearrange this frozen semantic model. Floorplan is the stronger initial alternate candidate; Concourse requires protection against reducing Channel Hub to a feed.

### Final exit

- Channel Hub Shape Contract v1 is reviewed and frozen.
- Channel Hub Phase 4A closure report is complete.
- Reader Phase 4B may begin using the same microscopic-recon → polish/redesign → second recon → contract-freeze discipline.

---

## 16. Merge and parallel-execution order

Recommended order for speed without collisions:

1. **Codex R0** completes alone.
2. **Codex R1 contracts** lock before Opus begins production components.
3. **Codex R2 data** and **Opus R2 wall primitives** run concurrently in separate worktrees.
4. Merge R2 at its adapter boundary.
5. **Opus R3 shell** and **Codex R3 integration tests/adapters** run concurrently.
6. Merge and visually approve the single-channel desktop Switchboard.
7. R4 behavioral and presentation tracks run concurrently.
8. R5-A, R5-B, and R5-C run concurrently with strict file ownership.
9. R6 responsive follows the integrated R3–R5 surface.
10. R7 dock starts only after R4–R6 are stable.
11. R8 is a freeze: feature work stops; only certification defects are repaired.
12. R9 rollout/polish and R10 recon/freeze are sequential.

At no point should two executors independently edit `verseNav.jsx`, the Command registry/provider chain, shared overlay code, or the same Channel Hub component/CSS file.

---

## 17. What “follow the V2 blueprint 1:1” means

The completed Switchboard must preserve:

- the living node wall as the defining awareness mechanism;
- the domain header and immersive owner/community identity;
- the focused conversation stage;
- PEOPLE, MATERIAL, and REFER context surfaces;
- real multitasking through the later dock phase;
- calm empty, lively normal, and louder burst states;
- the V2 neutral/ember visual language, typography, density, policy signaling, and bounded motion;
- first-entry domain orientation and returning-member resume;
- full responsive recomposition;
- the single universal Command boundary;
- truthful policy, loading, denial, offline, reconnect, and failure states.

It does **not** mean reproducing a prototype mistake. A visually shown control without an authoritative implementation is removed until real. A proposed new local system that duplicates a Rora authority is replaced with the existing authority. A future-phase feature remains deferred and honestly represented. Those corrections are how the approved design becomes a production-quality Self Verse rather than a static mockup.

---

## 18. Completion definition

The redesign pass is complete only when:

- Switchboard is the accepted canonical Channel Hub presentation;
- the implementation matches V2 at all required states and breakpoints;
- existing Channel Hub functionality is preserved or deliberately improved;
- the new wall and dock are real, secure, bounded systems;
- all stray controls are absorbed into their correct universal/runtime surfaces or retired;
- shared Rora authorities remain singular;
- full security, performance, accessibility, responsive, and rollback evidence is green;
- hands-on polish is complete;
- the second microscopic recon is complete;
- Shape Contract v1 is frozen from post-implementation truth;
- Floorplan and Concourse are preserved for later Layout Profile work;
- Reader is unblocked as the next recipe in the broader Variant Layer pathway.