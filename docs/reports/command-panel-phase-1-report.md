# Command Panel V2 — Phase 1 report: identity, roles, and capabilities

`doc_key='command_panel_phase_1_report'`
Date: 2026-08-19
Grounding commit: `5b4b3a97`
Controlling brief: `docs/parking3.md` (Phase 1)
Grounding: `doc_key='command_panel_phase_0_report'`, `doc_key='command_panel_phase_0a_report'`, `doc_key='command_panel_v2_program_map'`, `doc_key='command_panel_deep_recon'`

**Status: PASSES ITS EXIT TEST.** One lookup answers "may this actor do this" for every layer in the equivalence table, and the client's answer and the server's answer are the same value — proven three ways in §H, including the divergence the brief names: a `host` opening the panel now sees resource management in the state the backend will actually honour.

**The measured result.** **Zero roles gained server access.** Every role-state transition in the freeze is a narrowing except 63 client-side rows for one role input, all of which are the panel catching up to access the server already grants (§D). The `{co-host, host, steward}` over-grant is closed at both ends, and canonical-owner drift can no longer remove an owner's panel — without becoming "the owner bypasses everything", which §C measures precisely.

**Authorization taken:** none required. No migrations, deploys, commits, pushes, or state-changing git commands. One read-only database probe was run for §A4 and is reproduced there.

**Scope discipline.** No operations contract (Phase 2), no telemetry (Phase 3), no section rebuild (Phase 4), no destructive controls (Phase 6). Custom roles ship as model + storage shape + resolution; the authoring UI and the write path stay closed for Phase 6, as the brief directs.

**One unrelated disturbance, disclosed.** A `git stash pop` intended for a file of mine popped a pre-existing stash (`local settings noise (claude harness)`) and conflicted on `.claude/settings.local.json`. The conflict was cleared, **the stash entry is intact**, and the file remains on disk with that content. Nothing was lost; the tree is otherwise as I found it. Recorded because it is not my work and the owner should know it moved.

---

## A — Recon

### A1 — The complete role equivalence table

The brief and the deep recon record **ten** distinct accepted-role sets. **There are seventeen, across twenty-four enforcement sites**, and four whole categories were missed — including the one that turns out to be the floor the entire model has to agree with.

**Before Phase 1**, for each of the freeze's 14 role inputs:

| Input | Rank model | Resource provider (client) | Resource Core (server) | Members section | Channel Hub provider | Member moderation | Moderation + analytics routes | Chat authority (JS **and DB**) | Design Studio |
|---|---|---|---|---|---|---|---|---|---|
| `owner` | 3 | manager | manager | owner | owner | owner-grade | owner-grade | `owner` | eligible (with active owner row) |
| `admin` | **3 (owner-equivalent)** | manager | manager | — | — | moderator-grade | **refused** | **refused (no chat at all)** | refused |
| `cohost` | 2 | manager | manager | — | — | refused | refused | **refused** | refused |
| `co_host` | 2 | manager | manager | — | — | refused | refused | **refused** | refused |
| `co-host` | 2 | **manager** | **refused** | — | — | refused | refused | **refused** | refused |
| `host` | 2 | **manager** | **refused** | — | — | refused | refused | **refused** | refused |
| `steward` | 2 | **manager** | **refused** | — | — | refused | refused | **refused** | refused |
| `mod` | 2 | manager | manager | mod | mod | moderator-grade | mod-grade | `mod` | refused |
| `moderator` | 2 | manager | manager | mod | mod | moderator-grade | mod-grade | `mod` | refused |
| `member` | 1 | read-only | member | — | — | refused | refused | `member` | refused |
| `guest` | 0 | suppressed | non-member | — | — | refused | refused | refused | refused |
| `visitor` | 0 | suppressed | non-member | — | — | refused | refused | refused | refused |
| unknown string | **1 (member)** | **no rows at all** | **member** | — | — | refused | refused | **refused** | refused |
| missing / null | **1 (member)** | suppressed | non-member | — | — | refused | refused | refused | refused |

**The seventeen distinct accepted-role sets.** Sites 3, 12, 14, 15, 16 and 17 appear in no grounding document.

| # | Accepted set | Site |
|---|---|---|
| 1 | 12 keys over 4 ranks; unknown → 1 | `commandNormalize.js::ROLE_RANK` |
| 2 | 9 roles incl. `co-host`/`host`/`steward` | `providers/resourceCommands.js::isManagerRole` |
| 3 | **the same 9, a second copy** | **`commandPanelResourcesSection.jsx::MANAGER_ROLES`** |
| 4 | `owner`/`mod`/`moderator` | `commandPanelMembersSection.jsx`, `actionSheetBlock.jsx` queue + stats |
| 5 | literal `owner` | `channelHubCommands`, `archetypeCommands`, `runtimeCommands`, `commandPanelBlock`, `actionSheetBlock::ctx.isOwner`, `verseNav` ×12 |
| 6 | `owner`/`cohost`/`co_host`/`mod`/`moderator`/`admin` + ACTIVE | `verseResourcePermissions.RESOURCE_MANAGER_ROLES` **and five byte-identical copies** in `promptEnginePolicy`, `cadencePolicy`, `hearthGAPolicy`, `ambientRoomStatePolicy`, `presenceTracePolicy` |
| 7 | canonical owner ∪ active `mod`/`moderator`/`admin` | `verseService.moderateChannelHubMember` |
| 8 | canonical owner only | `verseService._requireVerseOwner`; the ban/unban/set_role subset |
| 9 | canonical owner ∪ any active membership | `verseService._userCanReadVerse`, `moderationRoutes.resolveAccess` |
| 10 | canonical owner ∪ active `mod`/`moderator` | `moderationRoutes.isOwnerOrMod` (queue + analytics) |
| 11 | canonical owner ∧ ACTIVE OWNER membership | `designStudioService.resolveEligibility` |
| 12 | **`owner`/`mod`/`moderator`/`admin`** | **`selfVerseMediaFeatureService.js:802`** |
| 13 | `owner`/`moderator`/`member` (display) | `channelHub/profile/profileContract.DISPLAY_ROLES` |
| 14 | **`owner`/`mod`/`moderator`/`member`, else nothing** | **DB `assert_channel_hub_attachment_write_authority`** |
| 15 | **`^[a-z][a-z0-9_]{0,31}$`** | **DB `ensure_self_verse_identity_v1`, `mutate_self_verse_membership_v1`** |
| 16 | **active membership, no role at all** | **DB `is_active_verse_member`, `create_reader_comment_v1`, `create_showcase_comment_v1`** |
| 17 | **canonical owner only** | **DB `mutate_reader_work_v1`, `mutate_showcase_work_v1`** |

Two further vocabularies exist and are **not** authority, recorded so a later phase does not mistake them for it: `compiler.cjs:2251` `badges.allowed = ['owner','mod','steward','verified','bot']` is a *display badge* list, and `controlPlane/controlTaxonomy.CONTROL_ROLES` (`OWNER` / `RORA` / `PLATFORM_LOCKED` / `OWNER_REQUESTS`) is a *control-ownership* axis — who owns a control, not what a member may do.

**The finding that changed the design.** Site 14 is a **database function**, and it collapses every stored role to `owner | mod | member` and grants nothing otherwise. It cannot be changed without a migration, so it is not one opinion among seventeen — it is the **floor**. Every decision in §B that could have widened a role was decided against, because widening past that floor would have replaced a client/server divergence with a client/database one.

### A2 — Every divergence, and its user-visible consequence

Classified as the brief asks: enabled-then-403 is worst, disabled is acceptable, absent is usually correct.

| # | Divergence | Class | Consequence | Status |
|---|---|---|---|---|
| D1 | `{co-host, host, steward}` enabled for resource management; Resource Core refuses | **enabled → 403** | 35 rows, 5 ids, all 7 recipes. The panel offers Add resource, the server answers 403. | **CLOSED** (§C, §D) |
| D2 | `admin` ranked 3 (owner-equivalent); every owner-only backend gates on `owner_user_id` | **enabled → 403** | 79 rows enabled for a role no owner path accepts. | **CLOSED** |
| D3 | `admin` is a resource manager and a member-moderator on the server, and cannot read chat at all | **inconsistent grant** | An `admin` could delete a resource and not post a message. | **CLOSED** — `admin` is withdrawn |
| D4 | Canonical ownership never synthesised into panel authority (H17) | **owner locked out** | An owner whose membership row drifts loses their own panel while the backend would accept them. | **CLOSED** (§C) |
| D5 | An unknown or missing role resolves to rank 1 = `member` | **enabled → 403** | 2 rows (`collection-atlas:open-sources`, `discovery-loop:open-media-library`) rendered *enabled* for a viewer with no membership. | **CLOSED** |
| D6 | `members:open-directory` and `members:report` emitted, ungated, to non-members | **enabled → 403** | 8 rows across 4 recipes; the roster read and `createReport` both require membership. | **CLOSED** |
| D7 | Owner-only and mod-only rows rendered *disabled* to complete outsiders | **cosmetic + disclosure** | 59 rows dimmed for `guest`/`visitor`/absent — publishing the operational surface to someone with no relationship to the Verse. | **CLOSED** (§G) |
| D8 | An **active** membership with an unrecognised role got **no** resource rows, while Resource Core's `isMember` grants the read | **client narrower than server** | The panel hid a capability the server allows. Found by sweeping the certification matrix, not by reading code. | **CLOSED** (§D, and it is where the 63 gains come from) |
| D9 | A membership row that merely *claims* `owner` was believed by the panel | **enabled → 403** | Every backend checks `owner_user_id`; the panel checked the string. | **CLOSED** |
| D10 | Design Studio needs an ACTIVE OWNER membership; the panel's Studio row asked only for `owner` | **enabled → 403** | 3 rows. | **CLOSED** (§C) |
| D11 | Five byte-identical retired-recipe policy arrays | **maintenance** | Not user-visible; five places for one rule to drift. | **CLOSED** |
| D12 | A second copy of the 9-role manager list in `commandPanelResourcesSection` | **enabled → 403** | Seeded the optimistic pre-fetch state, so a `host` saw create affordances before the server's `viewer` block refused them. | **CLOSED** |
| D13 | A row spelled `guest` with an ACTIVE status reads as a member on the server and a non-member in the panel | **client narrower — RESIDUAL** | Unreachable: `guest` is not a writable role value. | **RECORDED**, not closed (§I) |
| D14 | A row claiming `owner` who is not the canonical owner: the shared authority says `member`, the DB chat function grants nothing | **client narrower — RESIDUAL** | Unreachable; closing it needs a migration. | **RECORDED**, not closed (§I) |

### A3 — Every path by which a viewer's role can be unknown at panel-build time

`currentUserRole = subAccnt?.membership?.role ?? null` (`verseNav.jsx:923`), and `filterByRole` defaulted an unmatched value to rank 1 = **member**.

| Path | Produced | Rank-1 default granted |
|---|---|---|
| Membership absent | `null` | every row with no `requiredRole`, plus any `requiredRole: 'member'` row **enabled** |
| Membership inactive | `null` — `verseModel.fetchSubAccountUser` filters `status = 'active'` and returns null | same |
| Membership present, `role` null/empty | `""` | same; the resource provider classified empty as a visitor and emitted nothing |
| Unrecognised / legacy / future value | the literal string | same, **plus** the resource provider emitted nothing at all (D8) |
| Predefined Verse (no recipe) | `null` | 2 commands total; member and resource providers correctly skipped |
| Pinned-legacy `builder_config` fallback | `null` | 18 commands through the archetype/member/resource fallback |

Rank 1 never granted a *durable write* — every one reaches an authenticated backend — but it did grant **visible availability that ends in a 403**, which is the failure mode this program exists to remove.

### A4 — Canonical owner drift: MEASURED

The program map records this as `INFERRED, never measured` (§9.4). It is now measured. **Read-only**: `SET default_transaction_read_only = on` was issued before every statement and no write was attempted.

```sql
SELECT count(*)                                                                   AS owned_verses,
       count(*) FILTER (WHERE m.id IS NULL)                                       AS membership_absent,
       count(*) FILTER (WHERE m.id IS NOT NULL AND lower(m.status) <> 'active')   AS membership_inactive,
       count(*) FILTER (WHERE m.id IS NOT NULL AND lower(m.role)   <> 'owner')    AS role_not_owner
  FROM public.verses v
  LEFT JOIN public.verse_memberships m
    ON m.verse_id = v.verse_id AND m.user_id = v.owner_user_id
 WHERE v.owner_user_id IS NOT NULL AND coalesce(v.is_predefined, false) = false;
```

| owned_verses | membership_absent | membership_inactive | role_not_owner | **drifted total** |
|---|---|---|---|---|
| 56 | 0 | 0 | 0 | **0** |

**Incidence is zero.** H17 is a real structural defect with no live instance. That is worth stating precisely: the repair is prophylactic, and its value is that the failure mode — an owner locked out of their own Verse — is unrecoverable from inside the product when it happens.

**And a second measurement that reshaped the whole phase.** The role census over all 97 membership rows:

| role | status | rows |
|---|---|---|
| `owner` | active | 56 |
| `member` | active | 41 |

**Two role values exist in the entire database.** Zero `mod`, zero `moderator`, zero `admin`, zero `cohost`, zero `co_host`, zero `co-host`, zero `host`, zero `steward`. Zero inactive rows. Zero rows carrying `metadata.muted_until`.

Cross-checked against what the platform can *write*: `moderateChannelHubMember`'s `set_role` accepts `member` and `mod` **only**; creation writes `owner`; join and identity repair write `member`; and both identity RPCs validate the role against `^[a-z][a-z0-9_]{0,31}$`, **which rejects a hyphen** — so `co-host` can never be stored by any path. The writable role vocabulary is provably `{owner, member, mod}`.

This is why §C could take the narrow option everywhere without costing a single live member anything.

### A5 — The two capability vocabularies, and the reconciliation finding

**`backend-logic/roraArch/contracts/verseCapabilityGate.js`** — dotted keys, `full | partial | unavailable`, keyed by **verse TEMPLATE key**, hardcoding four founder types:

| Template | Declared keys |
|---|---|
| `aesthetics` | `verse.feed.recent` full · `verse.messaging.summary` full · `verse.activity.recent` full · `verse.boards.list` full · `verse.tracker.summary` unavailable · `verse.messaging.reply` full · `verse.thread.preview` full |
| `anime` | `verse.feed.recent` partial · `verse.activity.recent` partial · `verse.boards.list` unavailable · `verse.watchlist.summary` unavailable · `verse.art.recent` unavailable · + DM defaults |
| `tech` | `verse.feed.recent` partial · `verse.activity.recent` partial · `verse.boards.list` unavailable · `verse.projects.list` unavailable · `verse.discussions.recent` unavailable · + DM defaults |
| `car` | `verse.feed.recent` partial · `verse.activity.recent` partial · `verse.boards.list` unavailable · `verse.discovery.featured` unavailable · `verse.spotlight.current` unavailable · + DM defaults |
| anything else | `DM_STANDARD_DEFAULTS` (`verse.messaging.summary`, `verse.messaging.reply`, `verse.thread.preview` = full) then `unavailable` |

**The Command Panel's `capabilities{}`** — flat group names, boolean, emitted by `compiler.cjs:1489–1513`, one per command group: `navigation`, `communication`, `owner`, `moderation`, `resources`, `support`, `stats`, `design`, `setup`, `diagnostics`, `recipe`, `verse`.

**Do they describe the same thing at different granularity, or different axes?**

Phase 0 (§H1) concluded it could not reconcile the three-state *value* rule with `verseCapabilityGate` — runtime outcome versus static declaration, "two axes, not two spellings" — and the brief correctly notes that argument does not settle this question, because I am comparing two *static* declarations.

**The answer is still two axes, and the reason is different: they differ by SUBJECT, not by tense.**

- `verseCapabilityGate` answers *"does this **verse template** have this **data path** wired, as seen from Main?"* Its subject is a template; a self-verse instance shares `template_key = aesthetic_club` with every other self-verse, and the file's own Phase-5 note says so: *"Never treat this gate's result as a per-instance authorization for a self-verse."* It disclaims being an authorization vocabulary in its own source.
- The panel's `capabilities{}` answers *"does this **recipe** supply this **command group**?"* Its subject is a recipe.
- A Phase-1 capability answers *"may this **actor** perform this **operation**?"* Its subject is an actor.

The first two are **supply** declarations — what exists. The third is a **demand** declaration — who may reach it. A supply declaration cannot answer a demand question at any granularity: `verse.boards.list = full` says the boards path is wired, and says nothing about whether *this viewer* may list them. Merging them would produce a key that means "wired **and** permitted", which is exactly the conflation that let a row render enabled because a feature existed.

**So the third vocabulary is not an invention — there was no permission vocabulary to reuse.** What IS shared, and is now shared deliberately, is the **key namespace and spelling discipline**: `verse.<domain>.<verb>`, dotted, lower-case, so the three can be cross-referenced and a future Phase 2 can make `verseCapabilityGate` template-driven without a collision. `verseAuthorityContract.mjs` asserts the two key sets are **disjoint** in both directions — no permission key is answered by the data-source gate, and no data-source key is a known permission. A later phase that merges them will have to delete that assertion, deliberately.

---

## B — The unified authority

### B1 — The model

`resolveVerseActor(...) → authorize(actor, capability) → { allowed, reason, capability, role }`

One resolution, called by the client provider chain, the embedded sections, the action sheets and the backend services. It answers three questions the pre-Phase-1 stack collapsed into one string:

1. **Is this viewer the canonical owner?** — `verses.owner_user_id`, and it is a *three-valued* fact: proven, disproven, or **unknown**. Unknown is not disproven; a caller that has not resolved both ids must not have an owner's panel removed on the strength of a fact it does not have.
2. **Do they have STANDING?** — an active `verse_memberships` row. Distinct from grade, and the fact three backends actually key on.
3. **What GRADE does the row name?** — the resolved canonical role.

A capability is held by **either** grant path: the actor's role bundle carries it, **or** an active membership alone confers it (`grantedByStanding`). That second path is not a convenience — it is what `verseResourcePermissions.normalizeContext` has always done (`isMember` is computed from the membership, never from the role), and collapsing it into grade would have taken a read away from an active member whose role string the platform does not recognise. **It was found by sweeping the certification matrix, not by reading the code** (§H2).

Two further conditions, each because a real backend has it:

- `requiresActiveMembership` — canonical ownership alone is not sufficient. Five capabilities.
- `requiresOwnerMembership` — the active row must itself say `owner`. Exactly one capability, Design Studio, and it is the single case where synthesising ownership would have *widened* (§C3).

### B2 — Where it lives, and how client and server share it

Two byte-parallel homes:

| | |
|---|---|
| Client | `rora-frontend/src/commands/verseAuthority.js` |
| Server | `backend-logic/verseArch/authority/verseAuthority.js` |

They cannot literally share a module: `rora-frontend` deploys to Vercel from its own root and `backend-logic` to Railway, and neither deploy unit contains the other. The repository already has a precedent for exactly this and states its reasoning in source — `channelHubLayoutCatalog.js` ↔ `channelHub/layoutSelection.js`: *"the duplication is deliberate — the client must not treat a value as valid merely because the server sent it — and [the contract] asserts the two lists cannot silently diverge."*

This is that shape, **strengthened one step**. Everything below a body marker is **byte-identical**, and `verseAuthorityParity.mjs` proves it two independent ways:

1. **Textually** — the shared bodies are compared byte for byte, and a difference is reported as the first differing line on each side rather than as two 600-line dumps. A behavioural suite can only test cases someone thought of; a byte comparison catches an edit to a case nobody thought of.
2. **Behaviourally** — every role input × membership state × ownership state × custom-role fixture × capability is resolved on both sides and required to be identical field by field: **56,320 paired assertions over 1,280 actors**. This is what proves they are the same *answer* and not merely the same *characters*.

The module is data and pure functions only — no imports at all, on either side — which the parity suite also asserts, so the declaration cannot drift through a dependency. The client copy is additionally checked to be browser-safe (no `document`, `window`, `localStorage`, `fetch`, `XMLHttpRequest`) with comments stripped first, following `translationCoreIsolation.mjs`'s rule that a boundary must be explainable in prose without the prose tripping the guard.

### B3 — Every layer that now calls it

**Client:** `commandNormalize.filterByRole` · `commandRegistry.buildPanelContext` (resolves the actor once and puts it on the context) · `providers/resourceCommands` · `providers/memberCommands` · `providers/channelHubCommands` · `providers/runtimeCommands` · `commandPanelBlock` (rows, section rail, Insights) · `commandPanelMembersSection` · `commandPanelResourcesSection` · `actionSheetBlock` (`ctx.isOwner`, the moderation queue and stats gates) · `verseNav` (all twelve owner gates).

**Server:** `verseResourcePermissions.normalizeContext` · `verseResourceService.loadContext` · `moderationRoutes.resolveAccess` + `isOwnerOrMod` · `verseService.moderateChannelHubMember` · `designStudioService.resolveEligibility` · `channelHubChatAuthority.normalizeChannelHubRole` · `selfVerseMediaFeatureService` · and the five retired-recipe policies (`promptEnginePolicy`, `cadencePolicy`, `hearthGAPolicy`, `ambientRoomStatePolicy`, `presenceTracePolicy`), whose five identical arrays are now one derivation.

`RESOURCE_MANAGER_ROLES`, `PROMPT_CREATE_ROLES`, `CADENCE_MANAGE_ROLES`, `HEARTH_HOST_ROLES`, `MOOD_SET_ROLES` and `TRACE_FEATURE_ROLES` still exist as exports — four contracts and two services read them — but every one is now **derived** as "the roles whose bundle carries this capability", so they cannot be edited independently of the model. All six now evaluate to `['owner', 'mod']`.

### B4 — The alias decision

**Canonical vocabulary: `owner`, `mod`, `member`, `guest`.** This is not a shortening of the eleven-key rank model — it is the set the platform can actually **write** (§A4) and the set the **database's own authority function** recognises. `guest` is not a stored value; it is the name for "no usable membership".

**One alias: `moderator` → `mod`.** It is a genuine spelling variant — every server layer and the database function accept both.

**Six spellings withdrawn**, each resolving to no role at all:

| Spelling | Why withdrawn |
|---|---|
| `admin` | Ranked owner-equivalent by the panel; accepted as a moderator by Resource Core and member moderation; **refused** by the moderation routes, the analytics routes, every `_requireVerseOwner` path, Design Studio, and the chat authority — which returns no role at all, so an `admin` could not read a channel. Unwritable, unused. |
| `cohost`, `co_host` | Accepted by Resource Core and the five retired-recipe policies; refused everywhere else. Unwritable, unused. |
| `co-host` | Accepted by the **client only**. Rejected by the database role regex, so it can never be stored. |
| `host`, `steward` | Accepted by the **client only**. No server layer contains either. |

**Migration: none needed, and none written.** No live membership row carries any withdrawn spelling (§A4), so there is nothing to migrate. Had one existed, this report would have stopped and said so.

An **active** membership carrying any of these strings keeps its **standing** (it is a real membership) and carries **no grade** — the honest reading, and the only one that agrees with the database on both sides: the chat function grants such a row nothing, and `isMember` grants it member-level reads.

---

## C — Canonical ownership

### C1 — What was synthesized

`resolveVerseActor` promotes a viewer to `owner` when `viewerUserId === verses.owner_user_id`, regardless of what the membership row says or whether one exists. The panel already had the pattern for display (`commandPanelMembersSection.jsx:52` synthesises owner from `ownerUserId` for the roster); it is now the authority.

It is symmetrical, and the inverse matters as much: a membership row that merely **claims** `owner` is demoted to `member` once `verses.owner_user_id` **disproves** it — the same invariant `moderateChannelHubMember`'s owner-untouchable guard already applies (*"the verse.owner_user_id is the canonical source of truth — never role text"*).

Where ownership is **unknown** — a caller that has not supplied both ids — a claim stands, because denying it would remove an owner's own panel, which is H17 arriving from the other side. The actor records `ownershipKnown: false` so the degradation is visible rather than silent, and every production call site supplies both ids.

### C2 — What each backend still requires independently

Verified against source, and this is the table §3.2 asks for:

| Backend | Canonical ownership alone? | What it also requires |
|---|---|---|
| `_requireVerseOwner` (rooms, channels, invites, access requests, config, lifecycle) | **Yes** | — |
| `moderateChannelHubMember` (mute/unmute/kick, and the ban/unban/set_role subset) | **Yes** | — |
| `moderationRoutes.resolveAccess` (queue, audit, analytics) | **Yes** | — |
| `mutate_reader_work_v1`, `mutate_showcase_work_v1` | **Yes** | — |
| `verseResourcePermissions` / `verseResourceService.loadContext` | **No** | an ACTIVE membership row whose role is a manager role. `loadContext` reads no owner fallback. |
| `resourcePackService` | **No** | routes through `canManageResource`, so the same |
| the five retired-recipe policies | **No** | an ACTIVE membership |
| `channelHubChatAuthority` + the DB attachment authority | **No** | an ACTIVE membership row whose subaccount matches the sender |
| `designStudioService.resolveEligibility` | **No** | an ACTIVE membership **whose role is `owner`** |

### C3 — Where synthesizing ownership would grant what a backend refuses

**Five capabilities, and they are declared rather than discovered at runtime.** `requiresActiveMembership: true` on `verse.resources.view`, `verse.resources.manage`, `verse.recipe.configure`, `verse.chat.write`, `verse.design.manage`. A drifted owner is denied each with reason `active_membership_required` and a user-facing message, and the row renders **disabled with the reason** rather than enabled and then 403.

**And one case where synthesis would have widened, caught by an existing suite.** Design Studio requires an active membership whose role is `owner`, not merely canonical ownership plus any active row. Blanket synthesis granted the Studio to a canonical owner holding an active `member` row — `designStudioR4AuthorityApply.mjs`'s *"client role spoof, inactive membership, and predefined Verse fail closed"* caught it immediately. The model gained `requiresOwnerMembership`, carried by exactly one capability, and the actor now exposes `membershipRole` (the row's own resolved grade, never promoted) for it to read. The suite passes.

Frozen as a measurement rather than a claim: every row now carries `ownerMembershipStates`, its state for `owner_active` versus `owner_drifted`.

| owner_active → owner_drifted | Rows |
|---|---|
| `emitted-enabled` → `emitted-enabled` | **130** |
| `emitted-enabled` → `emitted-disabled` | **66** — the 63 resource rows plus 3 × `design:studio` |
| `not-emitted` → `not-emitted` | 1 |

A drifted owner keeps 130 rows and is told, with a reason, why the other 66 cannot run. Before this phase they had none of them.

---

## D — Access changes, individually

**This is the section to read hardest.** Every transition is from the regenerated freeze, diffed row by row against the Phase 0 baseline.

**Rows added: 0. Rows removed: 0.** No command was gained or dropped.

### D1 — Access LOST (all narrowings)

| Role input | Transition | Rows | Why |
|---|---|---|---|
| `admin` | enabled → **disabled** | 79 | Withdrawn (§B4). Every owner-grade row it saw reached `_requireVerseOwner` and 403'd; every mod-grade row it saw is refused by the moderation and analytics routes. It loses resource management, member moderation and retired-recipe management on the server — three grants, **zero live members**. |
| `cohost`, `co_host`, `co-host`, `host`, `steward` | enabled → **disabled** | 51 each (255) | Withdrawn. `co-host`/`host`/`steward` were never accepted by any server layer; `cohost`/`co_host` were accepted only by Resource Core and the five retired policies. **Zero live members.** |
| `guest`, `visitor` | disabled → **not-emitted** | 59 each | §G's tiering rule: an outsider is not educated by a dimmed "Ban member". |
| `guest`, `visitor` | **enabled** → not-emitted | 8 each | `members:open-directory` and `members:report` across 4 recipes. Both backends require membership; these were doors that answered 403. |
| missing / null | disabled → **not-emitted** | 57 | Same rule. |
| missing / null | **enabled** → not-emitted | 10 | The 8 above plus `collection-atlas:open-sources` and `discovery-loop:open-media-library`, which were `requiredRole: member` and rank-1-defaulted to enabled for a viewer with no membership at all. This is the "rank 1 default does not survive" decision, measured. |
| canonical owner with a drifted row | enabled → **disabled** | 66 | §C3. Not a loss — the backend was always going to refuse; the panel now says so first. |

### D2 — Access GAINED

**63 rows, one role input, and no server grant is created.**

| Command id | Transition | Recipes | Rows |
|---|---|---|---|
| `resources:open-library`, `resources:search`, `resources:status`, `resources:storage-note` | not-emitted → **emitted-enabled** | all 7 | 28 |
| `resources:add`, `resources:add-link`, `resources:add-text`, `resources:upload-public-file`, `resources:import-pack` | not-emitted → **emitted-disabled** | all 7 | 35 |

All 63 are for **`unknown_string`** — an ACTIVE membership row carrying a role the platform does not recognise — and for no other role.

**Why this is a repair and not a widening.** `resourceCommands` returned `[]` outright for such a viewer, while `verseResourcePermissions.normalizeContext` computes `isMember` from the membership row and grants them member-level reads. The panel was **narrower than the server** and hiding a capability the server allows. The 35 management rows render **disabled with a reason** — the server refuses those and always did. The 28 read rows render enabled, and `listResources` honours them.

**The other direction was available and was rejected deliberately.** Narrowing `normalizeContext.isMember` to require a recognised role would produce zero gains and satisfy "fail closed" more literally. It was rejected because `isMember` is a *membership* question, not a *role* question; it is read by `computeEffectiveAccess` and `applyResourceVisibilityFilter` across the whole resource system; and narrowing it would eject an active member from resource reads because of a data-quality problem in a column that only accepts three values. **Incidence is zero either way** — no live row carries an unrecognised role — so this is a choice about which model is right, not about who is affected.

### D3 — What did not change at all

**Zero role-state changes for `owner`, `mod`, `moderator` and `member`** — the four inputs that exist or can be written. Asserted directly against the diff. Every live member of every live Verse sees exactly what they saw before this phase.

---

## E — Capabilities

### E1 — The vocabulary

Eighteen keys, `verse.<domain>.<verb>`, designed against the freeze's 197 rows, their `terminalAuthority` annotations, and the fifteen destructive actions Phase 0 catalogued.

| Capability | Owner-exclusive | Needs active membership | Granted by standing | Enforcing authority |
|---|---|---|---|---|
| `verse.members.view` | | | ✅ | members route — canonical owner or active membership |
| `verse.members.moderate` | | | | `moderateChannelHubMember` mute/unmute/kick |
| `verse.members.ban` | ✅ | | | `CHANNEL_HUB_MOD_OWNER_ONLY_ACTIONS` |
| `verse.members.assign_role` | ✅ | | | `set_role`, owner-only, writes `member`\|`mod` |
| `verse.moderation.report` | | | ✅ | `createReport` — canonical owner or active membership |
| `verse.moderation.review` | | | | `moderationRoutes.isOwnerOrMod` |
| `verse.moderation.resolve` | | | | `patchReport`; escalated terminal resolution stays owner-only inside the service |
| `verse.resources.view` | | ✅ | ✅ | `normalizeContext.isMember` |
| `verse.resources.manage` | | ✅ | | `RESOURCE_MANAGER_ROLES` + active |
| `verse.analytics.view` | | | | `/analytics/*` |
| `verse.diagnostics.view` | | | | `auditService` over `verse_audit_events` |
| `verse.rooms.manage` | ✅ | | | room/channel handlers via `_requireVerseOwner` |
| `verse.access.manage` | ✅ | | | invite and access-request handlers |
| `verse.settings.manage` | ✅ | | | Config Core mutation registry and the guarded legacy route |
| `verse.design.manage` | ✅ | ✅ **owner row** | | `resolveEligibility` |
| `verse.recipe.configure` | | ✅ | | the five recipe policies |
| `verse.content.publish` | ✅ | | | `mutate_reader_work_v1` / `mutate_showcase_work_v1` |
| `verse.chat.write` | | ✅ | | `resolveChannelHubChatAuthority` + the DB attachment authority |

**Granularity, and why.** Eighteen is the number at which every *distinct backend authority* in the freeze's `terminalAuthority` set has exactly one capability, and no capability spans two authorities that could disagree. Coarser and a custom role could not express anything useful — merging `members.moderate` with `members.ban` would make "a moderator who cannot ban" inexpressible, which is the first custom role anyone will want. Finer and nobody could reason about a bundle — a capability per command id would be 96, and a bundle would be a checklist rather than a role.

Two deliberate omissions: **ungated rows have no capability**. `verse:info`, `command:help`, `support:status`, share and navigation rows gate on nothing today and are read-only, so inventing a capability for them would create a permission the platform does not enforce — the same defect as a control that records intent without enforcing it. **`verse.diagnostics.view` absorbs audit history**, because both are the same owner-or-mod read at the same service.

**Seven capabilities only the canonical owner may ever hold**, each because a backend enforces `owner_user_id` directly: `members.ban`, `members.assign_role`, `rooms.manage`, `access.manage`, `settings.manage`, `design.manage`, `content.publish`. A contract assertion requires every one to *name* such an authority in its descriptor, so the claim is checkable rather than asserted.

### E2 — The `verseCapabilityGate` reconciliation

Stated in full in §A5. In short: **two axes, not two spellings, and they differ by subject** — template-supply versus recipe-supply versus actor-demand. The existing vocabulary disclaims per-instance authorization in its own source comment. The shared thing is the namespace and the spelling discipline; the disjointness is asserted in both directions by `verseAuthorityContract.mjs`.

**Does Phase 0's argument apply?** Its *form* does — "two axes, not two spellings" — but its *reason* does not. Phase 0 compared a runtime outcome to a static declaration and separated them by tense. These two are both static; they separate by subject. Said plainly so a later phase does not think one argument covers both: a capability declared `full` can still be denied to a particular actor, and an actor holding `verse.resources.manage` can still find the resource path unwired. Neither implies the other, in either direction.

---

## F — Roles as bundles

### F1 — Built-in roles are bundles

`BUILT_IN_ROLE_BUNDLES` maps each canonical role to a capability list, and `bundleForRole` reads built-in and custom bundles through the same path — so there is exactly one way a capability is granted, and `owner`/`mod`/`member` are not a parallel enum that custom roles sit beside (Decision 5's amendment).

| Role | Capabilities |
|---|---|
| `owner` | all 18 |
| `mod` | `members.view`, `members.moderate`, `moderation.report`, `moderation.review`, `moderation.resolve`, `resources.view`, `resources.manage`, `analytics.view`, `diagnostics.view`, `recipe.configure`, `chat.write` (11) |
| `member` | `members.view`, `moderation.report`, `resources.view`, `chat.write` (4) |
| `guest` | none |

Asserted: `member ⊂ mod ⊂ owner`, and no non-owner bundle carries an owner-exclusive capability.

### F2 — Custom roles

**Model.** An owner-defined named bundle of grantable capabilities.

**Storage — no migration.** `verses.governance.roles[]`, an existing `jsonb` column already normalised by `verseArch/verseGovernance.js` and already patched through an owner-gated route. Following the Channel Hub layout precedent: reuse the jsonb coordinate, do not add a table.

```json
{ "roles": [ { "id": "librarian", "label": "Librarian",
              "capabilities": ["verse.resources.view", "verse.resources.manage"] } ] }
```

A member holds one by `verse_memberships.role = "<id>"`. **The write path stays closed** — `set_role` still accepts `member` and `mod` only, and that is Phase 6's to open. Resolution is live now, so a role written by any future path resolves correctly the moment it exists.

**Constraints, decided and justified:**

| Constraint | Decision | Why |
|---|---|---|
| May a custom role hold owner-equivalent capabilities? | **No** — rejected at definition with `owner_exclusive_capability` | Seven capabilities are enforced by `owner_user_id` at the backend. A bundle claiming one would render an enabled row the backend refuses — this phase's own defect, rebuilt one layer up. Rejecting at definition rather than at use means an owner is told when they author it, not a member when they click. |
| Capabilities only the canonical owner may ever hold? | **Yes, seven**, listed in §E1 | Derived from what the backends enforce, not from taste. |
| Id rules | `^[a-z][a-z0-9_]{0,31}$`, lower-cased and trimmed | The **database's own** role regex. A custom role whose id cannot be stored cannot be defined either. `Librarian` normalises to `librarian` — one role, not two — because the identity RPC normalises the same way. |
| Reserved ids | every canonical role, every alias, **and every withdrawn spelling** | So a custom role cannot shadow a built-in, and cannot resurrect `co-host` or `admin` under its old name with different meaning. |
| Limit | 8 roles, label ≤ 40 chars | A bundle nobody can reason about is a bundle nobody audits. |
| Edited role | resolution reads the current definition; nothing is cached or grandfathered | A narrowed bundle narrows immediately. |
| Deleted role | the holder's **grade** becomes unrecognised → `guest` grade | Fails closed: nothing it granted survives. |
| Deleted role — and what SURVIVES | the holder keeps **standing**: `members.view`, `moderation.report`, `resources.view` | Their membership is untouched by an owner editing a role definition. Revoking membership-derived reads would eject a member from the Verse as a side effect of an unrelated edit — a destructive consequence nobody asked for. |
| Inactive membership | a custom role is inert | Same rule as every other grade. |

Every rejection carries its own reason code (`invalid_id`, `reserved_id`, `unknown_capability`, `owner_exclusive_capability`, `empty_bundle`, `duplicate_id`, `over_limit`), and `normalizeCustomRoles` is total — it never throws, and returns accepted and rejected separately so Phase 6's UI can report rather than guess.

---

## G — Tiered access

**Not a second panel — the same panel with a capability set.** Three states, and the rule is per class with one boundary: **insider-ness**.

| State | When | Why this rule |
|---|---|---|
| `emitted-enabled` | granted | — |
| `emitted-disabled` | the actor is **inside** the Verse — canonical owner, or an active membership — and either their grade does not carry the capability or a situational precondition (an inactive or absent membership row) is unmet | The panel's own documented idiom: *"renders them dimmed with a reason so a member can see what would be possible if they had the role."* This is the only state that carries a reason, and every denial has a user-facing message (asserted). |
| `not-emitted` | the actor is **outside** the Verse | A visitor is not educated by a dimmed "Ban member"; rendering it publishes the Verse's operational surface to someone with no relationship to it. This is not a new invention — `resourceCommands` already suppressed visitors entirely before the role filter ran. The rule generalises what one provider did rather than imposing a fourth idea. |

**Not applied uniformly, and the boundary is the justification.** The alternative — "a row a role could never hold should not render" — would have removed owner rows from *members*, destroying the educative idiom for the people it exists for. The alternative in the other direction — dim everything for everyone — is what produced D7.

**The rank-1 default does not survive.** An unknown or missing role resolved to `member`; it now resolves to `guest`. **What breaks, measured:** exactly 2 command ids (`collection-atlas:open-sources`, `discovery-loop:open-media-library`, both `requiredRole: member`) stop rendering enabled for a viewer with no membership, plus the 8 ungated member rows in D6. Nothing else read rank 1.

**An unrecognised `requiredRole` also fails closed.** It previously defaulted to rank 3, which happened to be owner-only; that is now explicit rather than an arithmetic accident.

**Section rail.** `commandPanelBlock`'s `ownerOnly` filter and the Insights gate were `role === "owner"`; both now ask `can(actor, verse.settings.manage)`. A drifted owner keeps their Insights tab. Making the whole rail contract-derived remains Phase 2's task, untouched here.

---

## H — Verification

### H1 — Suites

| Suite | Result |
|---|---|
| **`tests/verseAuthorityParity.mjs`** | **7/7 checks, 56,320 paired assertions over 1,280 actors** — new |
| **`tests/verseAuthorityContract.mjs`** | **51/51** — new |
| **`tests/verseAuthorityMatrix.mjs`** | **6/6, 216 comparisons / 72 cases (fast)**; **6/6, 3,024 comparisons / 1,008 cases (`--full`)** — new |
| `tests/commandPanelFreeze.contract.mjs` | **7,614 / 7,614** — green after deliberate regeneration |
| `tests/commandPanelExecution.contract.mjs` | 149 / 149 — unchanged |
| `rora-frontend/.../commandRegistry.contract.mjs` | 154 / 154 — +1 assertion, 1 corrected |
| `tests/readerCommandsContract.mjs` | 86 / 86 — 5 assertions corrected |
| `tests/collectionAtlasCommandsContract.mjs` | 58 / 58 — 5 corrected |
| `tests/discoveryLoopCommandsContract.mjs` | 89 / 89 — 5 corrected |
| `tests/verseResourcesContract.mjs` | 129 / 129 — +1 assertion, 1 corrected |
| `tests/verseResourceModerationContract.mjs` | 26 — unchanged |
| `tests/channelHubRuntimeContract.mjs` | 7 / 7 — unchanged |
| `tests/channelHubSecurityAuthorityContract.mjs` | 14 / 14 — unchanged |
| `channelHubMemberModeration.test.mjs` + `channelHubAuthorityHandlers.test.mjs` (vitest) | 39 / 39 — unchanged |
| `tests/channelHubModerationServiceContracts.mjs` | pass — unchanged |
| `tests/resourcePacksContract.mjs` | 56 / 56 — unchanged |
| `tests/hybridClubResourceAdaptersContract.mjs` | 27 / 27 — unchanged |
| `tests/translationCoreIsolation.mjs` | 15 / 15 — unchanged |
| `tests/privilegeContract.mjs` | 29 / 29 — unchanged |
| `tests/designStudioLogicalFoundationIsolation.mjs` | 12 / 12 — unchanged |
| `tests/designStudioR4HttpContract.mjs`, `designStudioApplyConvergence.mjs`, `designStudioBindingLifecycle.mjs` | pass — unchanged |
| `rora-frontend/tests/visual/command-execution-phase0.spec.ts` | **12 / 12** — Phase 0's browser evidence, unchanged |
| `tests/showcaseCommandsContract.mjs` | **46 / 49 — RED, pre-existing (H25)**, not fixed |
| `tests/designStudioProductionIsolation.mjs` | **10 / 12 — RED, pre-existing**, not fixed (§I5) |
| `tests/designStudioR4AuthorityApply.mjs` | **11 / 12 — RED, pre-existing**, not fixed (§I5) |
| `npm test` (`tests/confidence.mjs`) | 7 / 9 — pre-existing, unrelated (missing `migrations/`) |

`npx eslint` over all 12 changed frontend files: **0 errors, 3 warnings — all pre-existing** (two `react-hooks/exhaustive-deps` in `verseNav`, one `react-refresh/only-export-components` in `actionSheetBlock`). `npx vite build` succeeds.

### H2 — The client-server agreement proof, and the two things it found

The brief asks for *"a test that derives both answers from the shared declaration and requires them equal, for every role × every gated action."* There are two, and they prove different things:

- **`verseAuthorityParity.mjs`** proves the two DECLARATIONS are the same — byte for byte and answer for answer.
- **`verseAuthorityMatrix.mjs`** proves the CONSUMERS agree — it sweeps `generateMatrix({ full })`'s 1,008 mountable cases and, for each, requires that what the *panel renders* for a gated row equals what the *real server evaluators* would honour. A provider could hold the right declaration and still gate a row on something else; only this catches that.

**The matrix earned its place twice.**

1. It found **D8**: `resources:open-library` — panel `false`, server `true`, on 12 fast-mode cases and 72 full-mode cases. That is what forced the **standing versus grade** split in §B1. The model I would have shipped from reading the code alone was wrong, and no amount of re-reading would have surfaced it, because each side was individually defensible.
2. Its first full run then found that `guest` and `visitor` are role *inputs* rather than storable membership roles, so a fixture handing one side a row spelled `guest` and the other side nothing was measuring the fixture rather than the rules. The residual that observation exposes is recorded in §I2 rather than papered over.

### H3 — Freeze diffs

Regenerated **once**, deliberately, after the work was complete; baseline captured beforehand and diffed row by row.

**Rows added: 0. Rows removed: 0.**

| Property | Rows | Justification |
|---|---|---|
| `roleStates` | 130 | §D, in full. **Zero changes for `owner`, `mod`, `moderator`, `member`.** |
| `requiredRoleRank` → `requiredCapability` | 197 | The rank model is gone, so the field that recorded it is gone. Replaced by the exact gate a row declares; a row that still declares only a role string freezes `null`, which is the worklist for Phase 4's provider conversion. |
| `ownerMembershipStates` | 197 | New. §C3 — the H17 repair as a measurement rather than a claim. |
| `verseNavLine` | 197 | Lines shifted by the actor resolution added to `verseNav`. |
| `handlerBodyHash` | 11 | The six owner-gated intent arms rewritten from `currentUserRole !== "owner"` to the shared answer: `OPEN_DESIGN_CUSTOMIZE_SHEET`, `RESET_DESIGN_TO_DEFAULT`, `OPEN_CHANNEL_CREATE_SHEET`, `OPEN_CHATROOM_CREATE_SHEET`, `OPEN_CHANNEL_MENU`, `OPEN_ROOM_EDIT_SHEET`. |

**Harness changes, and why each was necessary rather than convenient** — Phase 0's K-6 caution taken seriously: the freeze's own classifiers can report a *repair* as a wrong shape, which then gets frozen during regeneration.

1. **The role axis is re-derived.** `contexts.mjs` parsed `ROLE_RANK` out of `commandNormalize.js`; that table no longer exists. It now derives from `verseAuthority` and **keeps the same fourteen inputs** so the axis stays comparable across the phase boundary — the diff belongs in the *states*, not in the columns. The old table is retained as `RETIRED_ROLE_RANK`, a record that feeds nothing.
2. **The axis is now self-checking.** Every canonical role and every withdrawn spelling must be swept, nothing may be swept that the authority no longer declares, and the alias set is asserted against a named list — so a fifteenth spelling entering the model fails loudly here instead of entering unswept. (`anonymous` is an alias that resolves identically to `guest`; it is asserted as a set member rather than given a fifteenth column that would carry no information and break comparability.)
3. **An `ownership` fixture dimension was added** to `buildContext`, and the owner sweep runs **separately** from the role sweep so the two diffs never blur.
4. **`requiredCapability` replaced `requiredRoleRank`** rather than being added beside it. Leaving `requiredRoleRank` would have frozen `null` for every row and read as a regression; the field measured a model that no longer exists.

### H4 — What remains unproven

Named rather than implied.

- **No live database write path was exercised.** The measurement in §A4 is read-only and the authority is executed against in-memory models. No `verse_memberships` row was written or read through a service in this phase.
- **No browser run of the real panel.** Phase 0's harness spec passes (12/12) and covers the execution contract, but it does not mount the Command Panel with a real Verse, so the *rendered* effect of the tiering rule — a `host` seeing a dimmed row with a reason — is proven by the freeze and by executed provider output, not by a screenshot. A full app run needs auth, a Creator entry and a mounted runtime, and Phase 0 documented why that is not evidence about a contract.
- **The backend authority hop is still partly testimony.** It is materially better than Phase 0 left it — the equivalence table is asserted against the *real* `verseResourcePermissions`, `channelHubChatAuthority` and all five recipe policies rather than against annotations — but the HTTP routes themselves are not driven, so "the moderation route accepts a mod" is still read from source.
- **The four database authorities are read, not driven.** Their definitions were fetched from `pg_proc` and are quoted accurately; no function was executed.
- **The 63 gains in §D2 are unreachable in production today** and therefore untested against a live row, because no live row carries an unrecognised role.
- **Custom roles have no write path.** Resolution is proven; storage and authoring are Phase 6, so nothing has ever been written to `governance.roles[]`.

---

## I — Findings

**I1 — The grounding documents undercount the layers, and the missing ones are the deciding ones.** Ten accepted-role sets are recorded; there are seventeen (§A1). Four whole categories are absent from every grounding document: the second client copy of the 9-role manager list in `commandPanelResourcesSection.jsx`, `selfVerseMediaFeatureService`'s fourth variant, the five-way duplication of the recipe-policy array, and — most importantly — **four database-level authorities**. `assert_channel_hub_attachment_write_authority` is not one opinion among many; it is a floor no migration-free phase can move, and it is what made every widening decision in §B4 impossible. A recon that reads only JavaScript will keep missing it.

**I2 — Two residual divergences, recorded rather than closed.** Both are client-narrower-than-server, both unreachable, and both would need a migration to close properly. (a) A membership row spelled `guest` with `status = 'active'` reads as a member to `normalizeContext.isMember` and as an outsider to the panel. (b) A row claiming `owner` for a non-owner resolves to `member` in the shared authority and to *nothing at all* in the database chat function. Asserted in `verseAuthorityMatrix.mjs` and `verseAuthorityContract.mjs` so a later phase finds the fact instead of rediscovering it.

**I3 — The brief's §3.3 offers a binary that the evidence dissolves.** *"Decide which direction — the client stops offering, or the server starts accepting."* Neither, on its own, was right: the client stopped offering **and** the server narrowed, because `admin`, `cohost` and `co_host` were accepted by *some* server layers and refused by others, so leaving the server alone would have preserved a divergence between servers. The brief's instinct — narrower is safer — is what made the double narrowing free: §A4 proves nobody holds any of these roles.

**I4 — Measure before designing, literally.** The single most useful thirty seconds of this phase was the role census. Two role values exist in the entire database. That one fact turned every hard trade-off in §B4 into an easy one, converted "migration of stored role strings" from a risk into a non-question, and reduced H17 from an unbounded worry to a bounded, prophylactic repair. The program map flagged §9.4 (*"Phase 1 should measure before it repairs"*) and it was right in a stronger sense than it knew.

**I5 — Three pre-existing red suites, none of them this phase's.** `showcaseCommandsContract` 46/49 (H25, path-matching, diagnosed in Phase 0a). `designStudioProductionIsolation` 10/12 — an exact-allowlist assertion that `rora-frontend/src/commands/__tests__/designStudioCommand.contract.mjs` and `commandHandlerRegistry.js` now trip; both are Phase 0 artifacts and neither is mine (verified: removing my file from the match set leaves both failures intact). `designStudioR4AuthorityApply` 11/12 — the production Shape Contract registry now contains a `showcase_wall` contract and the suite's `REVIEWED_RECIPE_KEYS` is `{channel_hub, reader}`; that is the Showcase alt-layouts work, not this phase.

**I6 — A caution for any phase that adds a file under `rora-frontend/src/commands/`.** `designStudioProductionIsolation.mjs` matches `/DesignStudio|OPEN_DESIGN_STUDIO|designStudioHarness|design-studio/i` across four source roots against an **exact allowlist**. Naming `designStudioService` in a *comment* is enough to fail it. The shared authority names the service in prose instead. This is the same class as Phase 0's K-6 and `translationCoreIsolation`'s comment-stripping: a guard that reads prose punishes documentation.

**I7 — What later phases need.**
- **Phase 2** inherits `requiredCapability` as the row-level gate. 197 rows freeze `requiredCapability: null` today except the resource, member and Studio rows; converting the rest from `requiredRole` strings is mechanical and the frozen field is the worklist.
- **Phase 2** should not merge the three capability vocabularies without deleting the disjointness assertion deliberately (§A5).
- **Phase 6** gets the custom-role write path: `set_role`'s `member|mod` allowlist is the only thing standing between the model and a working custom role, and `governance.roles[]` needs an owner-gated patch route. `normalizeCustomRoles` already returns typed rejections for the UI.
- **Phase 6** also inherits the seven owner-exclusive capabilities as a hard constraint on its authoring UI: offering one would recreate this phase's defect.
- **Phase 4** should read `ownerMembershipStates` before touching any section — 66 rows behave differently for a drifted owner, and a rebuild that assumes one owner state will lose the distinction.

**I8 — What this brief failed to anticipate: standing is not grade.** The brief, the program map and the deep recon all model authority as a single role string mapped to a single accepted-role set per layer. Two of the platform's own backends do not: `normalizeContext.isMember` and the members route key on *membership*, and the chat authority keys on *role*. A one-dimensional model cannot represent both, and choosing either alone creates a divergence with the other. This is the shape most likely to recur — Phase 6's cooldowns and Phase 3's read authority will both meet it — and it should be designed for rather than discovered again.

---

## 10 — Exit test

> **One lookup answers "may this actor do this" for every layer in the equivalence table, and the client's answer and the server's answer are the same value.**

### The equivalence table, asserted case by case

`verseAuthorityContract.mjs` sweeps all fourteen role inputs and, for each, asserts the shared authority, `verseResourcePermissions`, `channelHubChatAuthority` and all five recipe policies return the same answer. Fourteen cases, five layers each, plus the canonical owner above the table. 51/51.

### The client's answer and the server's answer

- **56,320 paired assertions over 1,280 actors** — every role × membership state × ownership state × custom-role fixture × capability, resolved on both sides and required to be identical field by field.
- **3,024 panel-versus-server comparisons over 1,008 mountable matrix cases** — what the panel renders against what the real server evaluator would honour.
- The two shared bodies are **byte-identical**, checked line by line.

### The divergence that started the phase

> *a `host` opening the panel sees resource management in the state the backend will actually honour.*

```
role "host", ACTIVE membership, Channel Hub:

  resources:add                  enabled=false   "Your role doesn't include this."
  resources:add-link             enabled=false   "Your role doesn't include this."
  resources:add-text             enabled=false   "Your role doesn't include this."
  resources:upload-public-file   enabled=false   "Your role doesn't include this."
  resources:import-pack          enabled=false   "Your role doesn't include this."
  resources:open-library         enabled=true

  verseResourcePermissions.canManageResource(...)  →  false
  verseResourcePermissions.normalizeContext(...).isMember  →  true
```

Both sides agree on both halves: management refused, the read permitted. Before this phase the five management rows rendered **enabled** and the server answered **403**, and the read rendered **not at all** while the server allowed it. Both directions of that divergence are closed, and they were closed by the same lookup.

### And the drift proof the exit test requires

> *a test proves that if either side's rule changes alone, they disagree and the suite fails.*

Demonstrated rather than asserted, in `verseAuthorityParity.mjs`: a one-sided bundle change is constructed in memory and the parity check is required to notice. It does. Structurally, three independent guards make a one-sided change impossible to land quietly — the byte comparison fails on the text, the 56,320 paired assertions fail on the answer, and the 3,024 matrix comparisons fail on what the consumers do with it.

---

*No migrations, deploys, commits, pushes, or state-changing git commands. One read-only database probe (§A4), issued under `SET default_transaction_read_only = on`, with its temporary script removed. `dist/` is gitignored and was rebuilt only to verify the build. The pre-existing dirty worktree was preserved, with the one disclosed exception recorded at the head of this report.*
