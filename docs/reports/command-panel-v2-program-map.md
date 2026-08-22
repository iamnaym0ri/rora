# Command Panel V2 — verified program map

`doc_key='command_panel_v2_program_map'`
Date: 2026-08-18
Grounding commit: `5b4b3a97`
Supersedes: `docs/parking3.md` (draft map) as the document briefs are written from.
Sources: `doc_key='command_panel_deep_recon'`, `doc_key='command_panel_scoping_recon'`, and direct source verification recorded below.

**Status:** plan of record. Not executable. One brief per phase is written from this document.
**Method:** every load-bearing claim in the draft map was re-checked against source. Verdicts are `HOLDS`, `HOLDS WITH CORRECTION`, `UNDERSTATED`, `OVERSTATED`, or `DOES NOT HOLD`. Nothing was changed in application code, database state, or tests.

---

## 0. Verdict on the draft map

**The architecture is right. The sequencing is nearly right. The cost model is wrong in both directions.**

The organizing principle — a panel that ingests a contract instead of knowing its Verse — is correct, and the composition core already substantially implements it. What the draft misses is *where* the violation actually lives: not in the panel's command pipeline, but in the compiler that produces the contract, and in two embedded sections.

The draft treats as new several systems that already exist in usable form (a `verse_id`-scoped event and rollup substrate, a three-state capability vocabulary, a platform DM stack). It treats as refinement several things that are new systems (pack export, retired-recipe control migration). Correcting both directions is most of this document's value: it moves work out of Phase 3 and Phase 1, and moves work into Phase 0 and Phase 2.

Two things must change before the first brief is written:

1. **A contract freeze precedes Phase 0.** The deep recon names it a strict prerequisite (§I4.1); the draft map omits it. Rewriting the executor without a pinned baseline leaves no way to prove equivalence.
2. **Two controls that report success and enforce nothing must be resolved in Phase 0, not Phase 6.** They exist today, they have green tests defending them, and the draft's own §3.6 rule condemns them.

---

## 1. The organizing principle — verified

> The Command Panel does not know what Verse it is in. It ingests a contract, configures itself for that Verse, and provides a fixed set of platform defaults regardless of recipe or archetype.

This stands at the top of every phase brief. Its enforcement pattern is the translation layer's, verified below.

### M-01 — "Nothing in the panel may branch on a recipe key" · HOLDS WITH CORRECTION

The principle is right; the draft's implied diagnosis is misplaced.

**Already clean.** `commandRegistry.js`, `commandNormalize.js`, `commandGroups.js` and `commandTypes.js` contain zero recipe identifiers outside comments. Recipe dispatch goes through `providers/recipeProviderRegistry.js`. The composition core passes the isolation standard today.

**Where branching actually lives, in priority order:**

| # | Location | Evidence |
|---|---|---|
| 1 | **The contract producer.** `buildCommandPanelCapabilities` derives the default capability set from `recipeKey === 'channel_hub' \|\| recipe?.shellKind === 'single-room'`. | `backend-logic/verseArch/templateCompiler/compiler.cjs:1489` |
| 2 | **Resources section.** Hardcoded `open_hours` / `hearth` / `open_hours_cadence` attach affordances and scope routing. | `commandPanelResourcesSection.jsx:163, 327–347, 481–483, 851–863` |
| 3 | **Members section.** Emits `OPEN_CHANNEL_HUB_ACCOUNT` for every recipe. | `commandPanelMembersSection.jsx:187` |
| 4 | **The intent switch.** 53 recipe-key references across 145 `case` arms in 5,560 lines. | `rora-frontend/src/verseNav.jsx` |

The contract the panel is supposed to read is itself computed from a hardcoded recipe key. That inverts the principle at its source and is the single most important correction in this document.

**Consequence for the acceptance test.** "A new recipe requires zero panel changes" is closer than the draft assumes for *discovery*, and further for the *contract* and the *embedded sections*. The test must be stated per layer or it will pass on the easy half.

### M-03 — The translation-layer precedent · HOLDS

`backend-logic/verseArch/translation/{core,recipes}` exists; `backend-logic/tests/translationCoreIsolation.mjs` greps core for recipe keys. One design detail is worth copying deliberately: it **strips comments before grepping**, so a boundary can be explained in prose without tripping the guard that protects it. The Design Studio isolation suite next door matches whole files and pays for it.

### M-04 — "Platform defaults are the panel's own" · DOES NOT HOLD as a description of today

The 11-section rail is already fixed and recipe-independent (`commandPanelBlock.jsx:54–66`: overview, insights, resources, recipe, analytics, support, members, moderation, design, setup, diagnostics). Controls does not exist — the draft is right that it is new.

But three things are not as the draft implies:

- **Section visibility is not capability-derived.** `visibleSections` filters on exactly one rule: `!(section.ownerOnly && role !== "owner")` (`commandPanelBlock.jsx:224–225`). Capabilities filter *rows* by group (`commandNormalize.js:117–125`) and never touch the rail.
- **Reader and Showcase already declare the capabilities whose sections render empty.** Both set `moderation/support/stats/diagnostics: true` (`diversityCatalog.cjs:1322, 1572`), yet their providers emit no rows. The empty sections in the recon's D3/H29 are a **supply** gap, not a declaration gap.
- Therefore "sections derive from the contract" is a real Phase 2 task the draft does not name, and **a declared-but-unsupplied capability must fail the build, not render an empty tab.**

### M-02 — "The contract must declare more than it does today" · HOLDS, with a bounded first task

Today the contract is `manifest.runtime.commandPanel` = `{ enabled, hotkey, style, recipeKey, archetype, groups[12], capabilities{} }` (`compiler.cjs:1427–1447`).

`capabilities{}` accepts **booleans only** — `if (typeof value === 'boolean') capabilities[key] = value` (`compiler.cjs:1513`). It cannot express a countable entity, an attachment scope, an operational control, or a health signal. Phase 2's premise is confirmed precisely.

The declarative override already exists as `recipe.commandPanelCapabilities`, and four recipes use it:

| Recipe | Declares | Line |
|---|---|---|
| `discovery_loop` | yes | `diversityCatalog.cjs:547` |
| `collection_atlas` | yes | `diversityCatalog.cjs:776` |
| `reader` | yes | `diversityCatalog.cjs:1322` |
| `showcase_wall` | yes | `diversityCatalog.cjs:1572` |
| `channel_hub`, `hearth`, `open_hours` | **no** — rely on the hardcoded default | — |

**So Phase 2's first task is smaller and more mechanical than "extend the contract":** have the three undeclared recipes declare their own capabilities, then delete the `recipeKey === 'channel_hub'` branch. Do this before extending the schema — it makes the removal provable, and it is the acceptance test for M-01 at the contract layer.

---

## 2. Refinement versus new system — corrected

The draft's split is mostly sound. Three items move.

**Moves to new systems:**

- **Resource pack export.** `resourcePackRoutes.js` exposes exactly four routes: `list`, `preview`, `import`, `list-imports`. There is **no export route and no pack source table** — `resourcePackRegistry.js` states packs are code-defined official definitions with "no marketplace, no user authoring in XR-R1". Export from a Verse is a publishing system, not CRUD alignment.

**Needs a scope decision before it can be classified:**

- **Recipe control migration.** 112 static command rows exist across 12 providers. **56 of them — exactly half — belong to creation-retired recipes:** open_hours 20, hearth 17, discovery_loop 11, collection_atlas 8. Active recipes hold 36 (channel_hub 18, reader 11, showcase 7); generic providers hold 20. Migrating "all of it" spends half the budget on recipes nobody can create. See Decision 6.

**Misclassified, already correctly phased:**

- **Terminal-style typed commands** are listed under refinement but are a parser over a handler set that does not exist yet. §4 puts them at Phase 8, which is right; the §2 label was wrong.

---

## 3. What the vision does not account for — re-verified

### M-06 — §3.1 custom roles · UNDERSTATED

The draft says five role vocabularies. The deep recon enumerates ten distinct accepted-role sets (§B2). Verified deltas:

| Layer | Accepted privileged roles | Evidence |
|---|---|---|
| Normalizer rank | 11 keys; `owner`=`admin`=3; `cohost`/`co_host`/`co-host`/`host`/`steward`/`mod`/`moderator`=2 | `commandNormalize.js:82–94` |
| Resource provider (client) | 9 roles **including** `co-host`, `host`, `steward` | `resourceCommands.js:17–27` |
| Resource Core (server) | 6 roles **excluding** `co-host`, `host`, `steward` | `verseResourcePermissions.js:18–24` |
| Members section | `owner` \| `mod` \| `moderator` only | `commandPanelMembersSection.jsx:83–84` |

**The over-grant set is exactly `{co-host, host, steward}`:** the client enables resource management, the server guarantees 403.

Two additions the draft does not carry:

- `currentUserRole = subAccnt?.membership?.role ?? null` (`verseNav.jsx:901`), compared by literal `!== "owner"` at ten or more intent cases (2800, 2823, 2839, 2871, 2919, 2962, 2983, 3004, 3028, …). Canonical ownership is never synthesized, and `admin` — rank 3 in the normalizer — fails every one of them.
- `commandPanelMembersSection.jsx:52` *does* synthesize owner from `ownerUserId` for display. The panel has the pattern already; it just isn't the authority.

### M-07 — §3.2 tiered access needs a capability model · HOLDS, but one already exists

`backend-logic/roraArch/contracts/verseCapabilityGate.js` defines dotted capability keys (`verse.messaging.summary`, `verse.feed.recent`, `verse.boards.list`, …) valued by a **three-state enum: `full` \| `partial` \| `unavailable`**. It carries its own `PHASE-2-NOTE` acknowledging that it hardcodes the four founder verse types and should become template-driven.

The Command Panel's `capabilities{}` is a *different* vocabulary: flat group names, boolean-valued.

So Phase 1 does not define a capability vocabulary from nothing — it **reconciles two**. Shipping V2 with a dotted three-state vocabulary on the Main bridge and a flat boolean one in the panel reproduces §3.1's divergence exactly one layer up.

### M-15 — §3.3 member messaging · OVERSTATED

`dm_threads` / `dm_members` / `dm_messages` exist and are referenced across 29 code sites; `roraArch/services/inboxService.js` owns delivery; `verseCapabilityGate.js` declares `verse.messaging.summary` and `verse.messaging.reply` as `full` for any standard Verse.

Delivery, read state, threading and reply already exist. What does not exist is **Verse-scoped authority and abuse policy over them**. That is narrower than "a subsystem" — and still not free. See Decision 1.

### M-08 — §3.5 three-state values · HOLDS, more achievable than stated, and misplaced

The backend already computes the third state and discards it:

```
return { available: true, value: 0, error: "read_failed" };
```

at `verseAnalyticsService.js:58, 63, 112, 117, 134, 143, 163, 168, 272–273, 285–286`. The reason is present. `available: true` is the lie. The UI ignores `error`.

The repair is therefore small: flip `available`, keep the reason, render three states. **That is a Phase 0 defect repair — it is H15, already on the draft's own Phase 0 list — not a Phase 3 definition.** Move the rule's authorship to Phase 0; Phase 3 inherits it.

For the enum, prefer the vocabulary that already exists (M-07) over a fourth invention. It needs one addition:

```
{ state: "ok",             value: <number> }
{ state: "unavailable",    reason: "read_failed" | "dependency_down" | ... }
{ state: "not_applicable", reason: "recipe_declares_no_such_entity" }
```

A value field is legal only in `ok`. That is the enforceable form of "never collapse a failure into a zero".

### M-09 — §3.6 cooldowns need enforcement · HOLDS, and applies retroactively harder than stated

| Control | Written | Read / enforced | Test that certifies the storage |
|---|---|---|---|
| `muted_until` | `verseService.js:6586`, deleted at 6594 | **nothing** | `channelHubMemberModeration.test.mjs:270, 377–382` |
| `slow_mode_seconds` | serialized `verseService.js:17401` | **nothing** | `channelHubRuntimeContract.mjs:103` — *"slow_mode_seconds preserved"* |

Both have **green test cover for a control that does nothing.** The draft defers them to Phase 6, which ships the whole program with two controls that report success, restrict nothing, and are defended by passing assertions.

§3.6's own sentence — *"a control that records intent without enforcement is worse than no control, because it reports success"* — applies to these two today. Phase 0 must enforce them or remove them, and correct the two tests either way.

### M-10 — §3.7 destructive confirmation · HOLDS; quantified

`requiresConfirmation` is written in four places (`commandTypes.js:36`, `commandNormalize.js:57`, `manifestCommands.js:112`, plus its own doc comment) and **read in zero**.

Total confirmation across the entire panel surface is four `window.confirm` calls: room archive (`actionSheetBlock.jsx:301`) and three in Resources (`commandPanelResourcesSection.jsx:435, 453, 500`).

Kick, ban, mute, set-role, report resolve, remove target, design reset and channel archive have none.

### M-11 — §3.8 pack privacy · PREMATURE

The questions presume an export path. There is none (M-05). The prior question is whether Verse-authored packs are a product at all. See Decision 4.

### M-12 — §3.10 uptime · HOLDS

Zero occurrences of an uptime concept in `backend-logic` or `rora-frontend/src`. The single textual hit is descriptive prose in a support-catalog blurb (`roraSupportCatalog.js:455`). See Decision 3.

### M-17 — §4 Phase 3 telemetry · a substrate already exists, with the wrong shape

`backend-logic/scripts/sql/2026-07-08_self_verse_signals.sql` (applied live) creates:

- **`self_verse_signal_events`** — `verse_id`, `recipe_key`, `recipe_instance_id`, `surface`, `target_type`, `target_id`, viewer ids, `event_type`, `event_value`, `weight`, `dwell_ms`, `duration_ms`, `session_id`, `metadata jsonb`, `created_at`; indexed on `(verse_id, recipe_key, viewer_*, created_at DESC)`.
- **`self_verse_target_signal_stats`** — PK `(verse_id, recipe_key, target_type, target_id)`, `aggregate_signals jsonb`, `positive_score`, `negative_score`, `trend_score`, `freshness_score`, `last_event_at`, `recomputed_at`.

That is precisely the shape Phase 3 describes: a `verse_id`-scoped durable event log with a `verse_id`-scoped rollup.

**Why it cannot be reused as-is:**

- `event_type` is a `CHECK` over 17 **engagement** values (`impression`, `view`, `dwell`, `like`, `report`, …). No operational event fits — no `command_executed`, `write_failed`, `read_degraded`.
- `target_type` is a `CHECK` over `post|resource|tag|prompt|lane|loop`. No `command`, `member`, `channel`, or `verse`.
- `viewer_user_id` and `viewer_subaccount_id` are `NOT NULL`. A system-emitted operational event has no viewer and no legal row.

**And a gap that is also a finding about the shipped system: neither table has any retention policy.** A search of the artifact for retention, purge or prune returns nothing.

Phase 3 should therefore **copy the pattern and add its own tables** — same `verse_id` + `recipe_key` scoping, same jsonb-aggregate rollup, same PK discipline — and must not overload the ranker's log. The retention requirement applies to both the new tables and, as a separate finding, to the existing ones.

### M-16 — §5 Support · entirely new

Zero occurrences of a support-session or ticket concept in `backend-logic`. What exists is `roraSupportCatalog.buildVerseSupportAttachment` (line 786), which *computes* an attachment from a static service catalog plus Verse governance plus global admin policy — and which the panel does not even render (recon §F1). The staffing-obligation caveat stands unchanged. See Decision 2.

---

## 4. Defect coverage — what the draft's Phase 0 leaves unassigned

### M-13 — the Phase 0 repair list is incomplete against the ledger it cites

The seven paths the draft names map to **H01, H03, H05, H09, H10, H13, H15**.

The deep recon's ledger holds **6 `broken` + 8 `unsafe`** items (H01, H03, H05, H09, H16, H32 / H02, H11, H12, H13, H15, H17, H22, H24). After allocating:

- **covered by Phase 0's repair list:** H01, H03, H05, H09, H13, H15
- **covered by Phase 0's contract half:** H02 (confirmation enforced at the boundary), H24 (unknown handlers fail visibly)
- **correctly deferred to Phase 1:** H16 (role divergence), H17 (canonical-owner drift)

**Unassigned to any phase — four items, all `broken` or `unsafe`:**

| ID | Defect | Disposition this map assigns |
|---|---|---|
| H11 | `muted_until` written, enforced nowhere | **Phase 0** — enforce or remove (M-09) |
| H12 | `slow_mode_seconds` stored, enforced nowhere | **Phase 0** — enforce or remove (M-09) |
| H22 | Private room insert precedes owner-membership insert with no rollback; a failed request can leave a partially provisioned room | **Phase 0** — it is the smallest concrete instance of J6.1's transaction/compensation gap and the cheapest place to establish the policy |
| H32 | Hearth / Open Hours resource attach picker closes on a parent rerender, losing an in-progress choice | **Gated on Decision 6** — both surfaces belong to creation-retired recipes |

### M-14 — the contract freeze is missing · reconciling §4 with deep recon §I4

The recon's step 1 is **"Contract freeze and executable inventory (strict prerequisite)"**: pin every id, handler, authority, destructive flag and result expectation, and build fixture generators for the certification matrix. The draft map's Phase 0 does not include it.

Without it, Phase 0 replaces the executor with no baseline to prove equivalence against — the one change most likely to silently drop a working command. It becomes **Phase 0a** below.

Anchors the freeze must pin: **112 static command rows across 12 providers**, **145 intent cases** in `verseNav.jsx`, the four destination shapes, and the recon's 3,024-case matrix (1,008 mountable).

Note also that Reader has **no dedicated command-inventory contract** — Showcase, Discovery Loop and Collection Atlas each have one; Reader's rows are touched only incidentally by `readerCanonicalRuntimeContract.mjs` and `readerCatalogCompilerContract.mjs`. The freeze is where that gap closes.

---

## 5. Corrected phase map

Changes from the draft are marked. Dependencies are real; 0a, 0 and 1 gate everything.

### Phase 0a — Contract freeze and executable inventory · **NEW**

**Gates Phase 0.** Pin the current executable surface as data, not prose: every command id, its provider, group, declared role, `danger`/`requiresConfirmation` flags, destination shape, resolved authority, and current observable result. Build the fixture generator for the certification matrix. Close Reader's missing command contract.

Exit test: the frozen inventory reproduces today's rendered command set for every recipe × role fixture, and any post-Phase-0 divergence is a diff, not an opinion.

### Phase 0 — Execution contract and defect repair · **EXPANDED**

**Gates everything after it.**

Registered handlers returning typed results (`accepted`, `unavailable`, `cancelled`, `failed`, `partially_applied`, `completed`). Confirmation enforced at the boundary. Unknown handlers fail visibly. Focus restored.

Then repair: the seven named paths (H01, H03, H05, H09, H10, H13, H15) **plus H11, H12 and H22** (M-13). Author the three-state value rule here, where H15 is repaired (M-08).

Exit test: no command can close the panel without producing a typed result; no destructive path executes without enforced confirmation; no stored restriction exists that no write path reads.

### Phase 1 — Identity, roles, and capabilities · **EXPANDED**

**Gates Controls, tiered access, and Members.**

One canonical role vocabulary; the `{co-host, host, steward}` over-grant closed (M-06). Canonical ownership synthesized into panel authority so a drifted membership row cannot remove an owner's own panel (H17). Capabilities as a platform-defined vocabulary; custom roles as named bundles; tiering derived from capabilities.

**Added scope:** reconcile with `verseCapabilityGate.js`'s existing dotted three-state vocabulary rather than defining a second one (M-07). Built-in roles derive from bundles too, so `owner`/`mod`/`member` are not a parallel enum beside custom roles (Decision 5).

Exit test: one lookup answers "may this actor do this" for every layer in the M-06 table, and the client's answer and the server's answer are the same value.

### Phase 2 — The operations contract · **EXPANDED**

**Gates Overview, Insights, Resources attachment, Recipe Controls.**

Ordered internally:

1. **Remove the recipe branch first.** Have `channel_hub`, `hearth` and `open_hours` declare `commandPanelCapabilities`, then delete `compiler.cjs:1489`'s hardcoded default (M-02). This is the M-01 acceptance test at the contract layer and it is mechanical.
2. **Extend the contract's value kinds** beyond booleans: countable entities and their labels, attachment scopes, operational controls, health signals.
3. **Make the section rail contract-derived** (M-04) — an unnamed task in the draft — and make a declared-but-unsupplied capability a build failure rather than an empty tab.
4. Retire the recipe branching in `commandPanelResourcesSection.jsx` and `commandPanelMembersSection.jsx` onto declared attachment scopes and a recipe-neutral account destination.

Exit test: an isolation suite modelled on `translationCoreIsolation.mjs` greps the panel and the compiler's panel contract for recipe identifiers and finds none in code.

### Phase 3 — Telemetry and rollup · **NARROWED**

**Gates Overview gauges, Insights history, Analytics.**

Event emission and a `verse_id`-scoped rollup, **copying the shape of `self_verse_signal_events` / `self_verse_target_signal_stats` into new tables rather than extending them** (M-17). Retention policy — including a decision on the existing signal tables, which have none. Backfill and read authority. Counts and time buckets, not modelling.

**Removed from this phase:** authorship of the three-state rule, which moves to Phase 0 (M-08).

Exit test: a metric shown in the panel resolves to a named row in a rollup table with a defined window and a defined retention, or it does not ship.

### Phase 4 — Section rebuilds · **GATED**

Parallelizable once 0a–3 land. Overview, Insights, Resources, Members (excluding messaging), Recipe Controls migration, Setup.

**Recipe Controls migration is gated on Decision 6** — half the command surface belongs to retired recipes.

### Phase 5 — Attached services

Moderation binding, deep analytics. Design Studio's durable binding row with version and lifecycle is the precedent for what "attached" means; a shared endpoint is not an attachment.

**Conditionally added:** pack publishing, if Decision 4 resolves to yes. **Excluded unless Decision 2 flips:** Support.

### Phase 6 — Controls and destructive operations · **REDUCED**

Cooldowns, disable, visibility changes, permission management. Every restriction enforced at the canonical write path before its button ships.

**Removed from this phase:** mute and slow mode, which move to Phase 0 because they already exist unenforced (M-09).

### Phase 7 — Health and diagnostics

Depends on Phase 3's emission substrate. Honest reporting of what breaks before any attempt to score health. Anomaly detection last.

### Phase 8 — Terminal interaction

Typed commands, hotkeys, in-panel result rendering. The parser maps to registered handlers only and never constructs an intent string. Last, because it is a surface over a handler set that must be stable and safe first.

---

## 6. Per-section target state — corrections only

Sections not listed below stand as the draft describes them.

**Overview.** As drafted. Values come from declared entities. Depends on Phase 2, Phase 3.

**Insights.** As drafted, with the three-state rule inherited from Phase 0 rather than defined here.

**Resources.** The heading "the cross-Verse sharing system" describes a system that is import-only today (M-05). Until Decision 4, this section is: CRUD aligned and honest, delete given a definable meaning, attachment scopes read from the contract, and **pack import** — not pack sharing.

**Members.** In-panel account view, per-member history, owner actions inline. The cross-recipe account destination is repaired in Phase 0 (H03) and made contract-driven in Phase 2. Messaging deferred per Decision 1, with its contract field reserved in Phase 2.

**Recipe Controls.** Per-recipe inventory and keep-or-move decision per control, as drafted — but the inventory must be read against retirement first (Decision 6), or it will be dominated by 56 rows belonging to recipes that cannot be created.

**Support.** Excluded from V2 per Decision 2. Ships as a contract-declared `not_applicable`, not an empty tab.

**Diagnostics.** As drafted. Note that `buildVerseSupportAttachment` already returns an attachment the panel never renders — that is a Phase 4 display fix, not a Phase 7 system.

**Controls.** New, as drafted, minus mute and slow mode (M-09).

---

## 7. The five open decisions — resolved

### Decision 1 — Is member messaging in V2?

**Defer to V2.1; reserve the seam in Phase 2.**

The substrate exists (M-15): `dm_threads`/`dm_members`/`dm_messages`, `inboxService.js`, and declared `verse.messaging.*` capabilities. The cost is authority and abuse policy, not delivery — materially cheaper than the draft assumes. But it creates the product's first owner-to-member private channel, and it should not exist before Phase 1 can express "may message members" as a capability and Controls can revoke it. Reserve the contract field in Phase 2 so enabling it later is not a schema change.

### Decision 2 — Is Support in V2?

**No.**

It creates a real staffing obligation and depends on Admin work outside this program. Nothing of it exists (M-16). Ship the section as an honest contract-declared `not_applicable` and revisit after Phase 5.

### Decision 3 — What does "uptime" mean for a Verse?

**Drop the word.**

No availability measurement exists (M-12) and a Verse is not a service with an SLA, so any number under that label would be invented. Replace it with what Phase 3 can measure and Phase 7 can honestly report:

- last successful write
- failed writes in window
- degraded reads in window
- dependencies currently unavailable

If a single headline value is wanted, define it in Phase 3 as a versioned derived function of those four — never as "uptime".

### Decision 4 — Resource pack privacy questions

**Not yet answerable. Answer the prior question first: are Verse-authored packs a product?**

There is no export path and no pack source table (M-05). The draft's questions — who may export, whether member-contributed resources may leave, provenance, source-Verse deletion, visibility — are all downstream of that.

- **If yes:** it is a publishing system (authorship, review, provenance, revocation, source-Verse lifecycle) and belongs in Phase 5 as an attached service, not in Phase 4's Resources rebuild. The draft's privacy questions then become its design brief, and "whether member-contributed resources may leave" is the one to answer first because it is the only one with consent implications.
- **If no:** Resources stays import-only, §5's "cross-Verse sharing system" heading is wrong, and the whole of §3.8 is deferred.

This is the decision with the largest scope consequence in the program.

### Decision 5 — Custom roles as capability bundles

**Confirm, with one amendment.**

Named bundles of platform-defined capabilities is the only shape that survives §3.1, and a free-form label that each layer interprets differently is exactly the failure already observed in M-06.

The amendment: **unify with `verseCapabilityGate.js`'s existing dotted, three-state vocabulary before defining bundles** (M-07), and derive the built-in roles from bundles too — `owner`, `mod` and `member` as built-in bundles, not a parallel enum that custom roles sit beside. Without that, Phase 1 ends with six vocabularies instead of five.

### Decision 6 — Retired recipes: migrate or freeze? · **NEW, and required before Phase 4**

56 of 112 command rows belong to creation-retired recipes (open_hours, hearth, discovery_loop, collection_atlas) whose existing instances still resolve providers and services. Three options:

- **Freeze** — retired recipes keep their current rows and are exempt from migration and from the contract-derived rail. Cheapest; leaves the recipe branching in `commandPanelResourcesSection.jsx` in place, so M-01's acceptance test can only pass for active recipes.
- **Migrate** — full parity. Roughly doubles Phase 2 and Phase 4 scope for recipes nobody can create.
- **Retire the surfaces** — remove retired-recipe command rows and let those instances run on their runtime UI alone. Smallest end state, but it removes capability from live Verses.

This map does not choose. It records that Phase 2's step 4 and Phase 4's Recipe Controls migration cannot be briefed until it is chosen, and that H32 is gated on the same answer.

---

## 8. Exit gates

Each phase ends with a report and a decision point. The falsifiable test per phase:

| Phase | Gate |
|---|---|
| 0a | The frozen inventory reproduces today's rendered command set for every recipe × role fixture. |
| 0 | No command closes the panel without a typed result; no destructive path executes without enforced confirmation; no stored restriction exists that no write path reads. |
| 1 | One lookup answers "may this actor do this" for every layer in M-06, and client and server return the same value. |
| 2 | A recipe-identifier grep over the panel and the compiler's panel contract returns nothing in code; a declared-but-unsupplied capability fails the build. |
| 3 | Every metric in the panel resolves to a named rollup row with a defined window and a defined retention. |
| 4 | Adding a hypothetical new recipe requires zero panel file changes — the program's stated acceptance test, first provable here. |
| 5 | Each attached service has a durable binding row with version and lifecycle, not merely a shared endpoint. |
| 6 | Every shipped restriction is enforced at the canonical write path, proven by a test that attempts the restricted write. |
| 7 | Every reported health signal traces to an emitted event; nothing is scored that is not first reported honestly. |
| 8 | The parser cannot produce an intent that is not a registered handler. |

---

## 9. What this map still does not answer

Carried forward from the deep recon's §J6 and unresolved here:

1. **Transaction and compensation policy across domain boundaries** — which operation is primary, what partial success means, what rolls back, what receipt survives. H22 is its cheapest instance and is assigned to Phase 0; the general policy is not.
2. **Data governance for terminal-grade operations** — retention, privacy, subject notification, legal/audit survival, metric definitions and versioning, deletion propagation through content, storage, embeddings, signals and platform indexes. Phase 3 needs the retention half; Phase 6 needs the rest.
3. **An accessibility and focus contract** (H19) — follows from Phase 0's execution requirements but is not specified by them.
4. **Production incidence of H17** — canonical-owner membership drift remains `INFERRED`, not measured. Phase 1 should measure before it repairs.

---

## 10. Correction ledger index

| ID | Draft claim | Verdict |
|---|---|---|
| M-01 | §1 nothing branches on a recipe key | HOLDS WITH CORRECTION — core is clean; the contract producer and two sections are not |
| M-02 | §1 the contract must declare more | HOLDS — booleans only; first task is smaller than stated |
| M-03 | §1 translation layer is the precedent | HOLDS — verified, incl. the comment-stripping detail |
| M-04 | §1 platform defaults exist for every Verse | DOES NOT HOLD — rail is not capability-derived; empty sections are a supply gap |
| M-05 | §2 resource CRUD / packs are refinement | CORRECTED — export does not exist; it is a new system |
| M-06 | §3.1 five role vocabularies | UNDERSTATED — ten; over-grant set is `{co-host, host, steward}` |
| M-07 | §3.2 define the capability vocabulary | HOLDS — but one exists in `verseCapabilityGate.js`; reconcile, don't invent |
| M-08 | §3.5 three-state values | HOLDS — cheaper than assumed and belongs in Phase 0 |
| M-09 | §3.6 cooldowns need enforcement | HOLDS — and two unenforced controls exist today with green tests |
| M-10 | §3.7 destructive confirmation | HOLDS — four `window.confirm` calls total; flag read nowhere |
| M-11 | §3.8 pack privacy | PREMATURE — prior question unanswered |
| M-12 | §3.10 uptime is not a concept | HOLDS |
| M-13 | §4 Phase 0 repair list | INCOMPLETE — H11, H12, H22, H32 unassigned |
| M-14 | §4 phase map vs recon §I4 | CORRECTED — contract freeze added as Phase 0a |
| M-15 | §3.3 messaging is a subsystem | OVERSTATED — substrate exists; authority does not |
| M-16 | §5 Support | CONFIRMED NEW — nothing exists |
| M-17 | §4 Phase 3 telemetry | CORRECTED — substrate exists with wrong shape; copy, don't extend |

---

*Read-only pass. No application code, database state, tests, or deployment state were changed. The pre-existing dirty worktree — `docs/parking2.md`, `docs/parking3.md`, and the generated evidence artifacts rewritten by the deep recon's browser run — was preserved.*
