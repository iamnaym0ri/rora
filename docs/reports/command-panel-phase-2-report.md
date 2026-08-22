# Command Panel V2 — Phase 2 report: the operations contract

`doc_key='command_panel_phase_2_report'`
Date: 2026-08-19
Grounding commit: `5b4b3a97`
Controlling brief: `docs/parking2.md`
Grounding read in full: `doc_key='command_panel_phase_1_report'`, `doc_key='command_panel_phase_0_report'`, `doc_key='command_panel_phase_0a_report'`, `doc_key='command_panel_v2_program_map'`, `doc_key='command_panel_deep_recon'`

**Status: PASSES THE PHASE 2 EXIT TEST.** The panel surface and the isolated compiler operations contract contain no recipe identifier in executable code; comments are stripped before the check. A deliberately available but unsupplied Support section is rejected by the production prebuild gate. A synthetic eighth recipe produces Overview, Resources, Members, and Diagnostics from its declaration with no panel edit. The full certification matrix remains 3,024 generated / 1,008 mountable, with no visible command-backed section empty in any mountable case.

**Measured result.** The compiler's recipe-key default branch is gone. All seven recipes now compile a versioned operations contract. The Phase 1 worklist moved from 62 frozen rows with `requiredCapability: null` to zero. No built-in role-state changed. Fourteen canonical-owner-with-missing-membership presentation states narrowed from enabled to disabled because the selected capabilities require active standing; those same operations were already refused by their terminal backend authorities.

**Authorization taken:** none. No migration, database write, deploy, commit, push, or other state-changing git command was performed. No existing service signature was removed. The tree was already heavily dirty and all unrelated work was preserved.

**Scope discipline.** This phase declares countables, controls, attachment destinations, account state, and health-signal vocabulary. It does not emit or roll up metrics (Phase 3), rebuild the section contents or neutral account view (Phase 4), create attached services (Phase 5), add destructive controls (Phase 6), or score health (Phase 7). H14's create-succeeded/placement-failed transaction defect remains deliberately untouched for Phase 4.

## Outcome ledger

| Classification | Outcome |
|---|---|
| **Fixed** | Compiler recipe branch; structured contract; contract-derived rail; build-time supply gate; Resources recipe branching; Members assumed account destination; 62-row capability worklist; freeze comparison mismatch; production prebuild enforcement. |
| **Partially fixed** | Pre-v2 manifests retain Verse, current-channel, single-room main-placement, and legacy account behavior, but cannot expose countable/control/health declarations they never stored. Recompilation is required for the full V2 contract. |
| **Deferred by design** | Metric values and retention; Overview/Insights rebuild; recipe-neutral account UI; member messaging; Recipe Controls migration; H14 transaction policy; health evaluation/anomaly detection; Support product work. |
| **Audit mismatch** | The brief's Reader/Showcase supply claims were wrong; Collection/Discovery also carried optimistic declarations; the freeze claimed to compare capability/owner-standing fields but did not; one additional Showcase catalog baseline failure exists beyond the three known-red suites named in the brief. |

---

## A — The branch removal

### A1 — What was removed

The deleted compiler logic computed `fullOwnerSurface` from:

```text
recipeKey === channel-hub-key OR recipe.shellKind === single-room
```

It then used that fact to default Moderation, Support, Stats, Design, Setup, and Diagnostics. This made the nominally declarative panel contract depend on a recipe decision inside `compiler.cjs`.

The replacement is deliberately small at the call site:

- `compiler.cjs` imports `CONTRACT_VERSION` and `buildCommandPanelCapabilities` from `templateCompiler/commandPanelContract.cjs`.
- `runtime.commandPanel.contractVersion` is now `2`.
- `runtime.commandPanel.capabilities` is built exclusively from platform defaults plus `recipe.commandPanelCapabilities`.
- No default-panel function remains in `compiler.cjs`; the isolation suite asserts the old `defaultPanelCapabilities` symbol cannot return.

### A2 — The three declarations

At the branch-removal checkpoint, `channel_hub`, `hearth`, and `open_hours` each declared the exact boolean output they previously inherited:

- `navigation`, `communication`, `resources`, `recipe`, `owner`, `moderation`, `support`, `stats`, `design`, `setup`, `verse`, and `diagnostics` were true.
- The declaration was added before the compiler branch was deleted.
- Later in Phase 2, Support changed from true to false for all recipes because the program map's resolved Decision 2 says Support is `not_applicable`. That later, named contract correction is not part of the Step 1 equivalence claim.

### A3 — The equivalence proof

I serialized the complete deterministic compile result for one real registry-derived configuration per recipe and SHA-256 hashed the JSON at three points:

1. before adding the declarations;
2. after adding the three declarations, while the branch still existed;
3. after deleting the branch, before structured fields and supply corrections.

All three observations produced the same hash for every recipe:

| Recipe | SHA-256 at all three checkpoints |
|---|---|
| Channel Hub | `1452c830fff01ae031c0ba5cba1ae1c9640b5b7dada8e179c2a88765b02445bb` |
| Collection Atlas | `b60e898566b55126c6043b4e83d3d66c4c5220e8bf2d711eac24c8774b51593b` |
| Discovery Loop | `3767952c5215411075e00a8d215500ab71a0c24f2d5ffec67c42963e039ae960` |
| Hearth | `b1ebbfaaff9fee91da1397bca7e68ae1f285f22a2a70fb03888d9ea4c00ea37b` |
| Open Hours | `06370d195513090278d5cb9ef6ab25f3c2c3220f88eb490f61bd63cc6d4a50ab` |
| Reader | `92df94ed3ff6172947851da1d9f32f55c0bebec714b179e6cf08f47f2f32f2c3` |
| Showcase Wall | `0fdd428b4370e70eebc2961886479319cd449193723953aa20208954de20538b` |

This proves the mechanical branch removal separately from the intentional V2 output changes. Current compiled manifests are expected to differ: they carry `contractVersion: 2`, structured declarations, derived sections, and the supply corrections in §C.

---

## B — The extended contract

### B1 — Location and versioning

The canonical validator/normalizer is:

```text
backend-logic/verseArch/templateCompiler/commandPanelContract.cjs
```

The frontend reader is:

```text
rora-frontend/src/commands/commandPanelContract.js
```

The compiled shape remains under `manifest.runtime.commandPanel.capabilities`; this preserves existing consumers of the flat boolean group flags. The new manifest marker is `runtime.commandPanel.contractVersion: 2`.

Unknown flat boolean flags are still preserved, which retains the existing extension behavior used by recipe declarations such as `discovery`. Unknown non-boolean fields fail compilation. The four requested value kinds and three supporting seams are validated rather than passed through blindly.

### B2 — Value kinds

| Kind | Compiled schema | Validation | Current reader / future owner |
|---|---|---|---|
| Countable entity | `{ key, singularLabel, pluralLabel }[]` | Non-empty bounded labels, identifier format, no duplicate keys. | Declared now; Overview/Insights consume values after Phase 3 supplies counts. |
| Attachment scope | `{ key, label, scopeType, target, transport, endpoint? }[]` | Unique keys; bounded scope identifier; target kind; safe endpoint template rules. | `commandPanelResourcesSection.jsx` resolves and renders it now. |
| Operational control | `{ key, label, commandIds[] }[]` | Non-empty command-id set, unique control keys. Supply gate verifies every referenced command exists. | Declared now; Recipe Controls migration is Phase 4. |
| Health signal | `{ key, label, kind }[]`, where kind is `write`, `read`, or `dependency` | Unique keys and closed kind vocabulary. | Declared now; Phase 3 emits data and Phase 7 interprets it. |
| Member account | `{ state, label, intent?, reason? }` | State is `available`, `unavailable`, `deferred`, or `not_applicable`; only `available` may carry and must carry an intent. | Members section consumes it now and registry-bounds the intent. |
| Member messaging | `{ state, reason? }` | State is only `deferred` or `not_applicable`; there is intentionally no `available` state yet. | Reserved seam for V2.1 per program Decision 1. |
| Section override | `sectionStates: { [platformSection]: state }` | Known platform section and `available`, `deferred`, or `not_applicable`. | Compiler derives normalized `sections[]`; frontend derives its rail from them. |

Attachment targets are data, not panel branches:

| Target kind | Meaning |
|---|---|
| `none` | Verse-wide placement; no `scopeId`. |
| `fixed` | A declaration-owned stable id, currently the single-room `main` scopes. |
| `route` | Resolve a bounded dotted path from current route state, currently `activeChannelId`. |
| `placement` | Resolve the placement passed by the runtime surface, currently an Open Hours cadence. |

There are two attachment transports:

- `resource_link` calls the existing generic Resource Core link endpoint.
- `declared_endpoint` supports an ownership-validating parent endpoint. It must begin `/verses/{verseId}/`, contain `{verseId}`, `{scopeId}`, and `{resourceId}`, use only those placeholders, and contain no traversal, query, fragment, or external origin. Values are URI-encoded before dispatch. The server endpoint remains the authority.

### B3 — The seven declarations

| Recipe | Countables | Attachment scopes | Operational controls | Health signals | Account |
|---|---|---|---|---|---|
| Channel Hub | rooms, channels, messages | Verse; current channel | rooms; access | message writes; channel reads; realtime dependencies | available: registered Channel Hub account intent |
| Reader | works, topics | Verse | publishing; identity | publication writes; archive reads; reference dependencies | unavailable |
| Showcase Wall | works, series | Verse | publishing | publication writes; gallery reads; media dependencies | unavailable |
| Hearth | prompts, traces, drops | Verse; room/main | room state; drop governance | prompt writes; presence reads; room dependencies | unavailable |
| Open Hours | cadences, responses, rituals | Verse; room/main; focused cadence | cadence; response governance | cadence writes; response reads; schedule dependencies | unavailable |
| Discovery Loop | media posts, prompts, tags | Verse | publishing; starter materials | media writes; feed reads; media dependencies | unavailable |
| Collection Atlas | entries, sections, sources | Verse | publishing; organization | entry writes; source reads; source dependencies | unavailable |

### B4 — Deliberate omissions

The contract does **not** declare any of the following:

- count values, metric source paths, time windows, reducers, retention, or backfill rules — those would falsely promise Phase 3 telemetry;
- uptime, a health score, thresholds, or anomaly rules — the program explicitly rejects invented Verse uptime, and Phase 7 depends on real emitted events;
- executable handler bodies, arbitrary module names, or arbitrary external URLs — controls reference registered command IDs and attachment endpoints are relative and bounded;
- an available member-messaging action — abuse/authority policy is not complete;
- a Support destination — Decision 2 excludes Support from V2;
- actor authorization — the existing flat recipe flags describe supply, while `verse.<domain>.<verb>` describes actor permission. `verseCapabilityGate` remains a third, disjoint data-path vocabulary. The Phase 1 disjointness assertion stays intact.

---

## C — Contract-derived sections and supply

### C1 — Derivation rule

The platform owns a stable section vocabulary and its relationship to command groups. A recipe does not choose a component or import path. For each platform section, the compiler emits:

```text
key, label, groups[], supply, status, actorCapability, audience
```

Status is derived from the recipe's flat supply booleans, then optionally overridden by a validated `sectionStates` entry. The frontend reads only this compiled list. The deleted `COMMAND_SECTIONS` array no longer exists in `commandPanelBlock.jsx`; only a recipe-neutral icon map remains as platform chrome.

Runtime visibility applies four facts in order:

1. contract state must be `available`;
2. an `insiders` section is absent unless insider standing is explicitly supplied;
3. a section actor capability, currently Insights' `verse.settings.manage`, must explicitly pass shared authority;
4. a command-backed section must have at least one actual normalized command in one of its groups.

If an initial section is stale or hidden, the panel selects the first visible section rather than mounting an empty frame. Global command search still searches all supplied commands.

### C2 — Empty-section decision

**Command-backed section with zero rows: absent.** A blank command tab communicates nothing and cannot explain whether the absence is recipe supply, actor permission, lifecycle, or live state. Disabled rows continue to carry actor-specific reasons where a provider emits them.

**Embedded section: present for insiders and responsible for an honest state.** Resources, Members, and Insights have their own loading, empty, unavailable, and error rendering. Outsiders receive no Resources/Members rail entry. This carries Phase 1's “insider gets a reason; outsider gets nothing” principle without inventing placeholder command rows.

### C3 — The build gate

`validateCommandPanelSupply` enforces two promises:

- an available command-backed section must have a command in at least one declared group;
- every command ID named by an operational control must exist.

For real recipes the gate uses commands from the real registry across owner, moderator, member, and all Design-authority states; it does not use a hand-built provider approximation. The full 1,008-case matrix then asserts that no command-backed section visible in a concrete mountable context is empty.

The negative fixture declares Support available for a synthetic recipe while supplying no Support row. It must return `DECLARED_SECTION_UNSUPPLIED`, and the test fails if it does not. This suite is wired into:

```text
rora-frontend/package.json -> prebuild
  npm --prefix ../backend-logic run test:command-panel-phase2
```

Therefore an unsupplied real declaration stops `npm run build`, rather than merely failing an optional audit command.

### C4 — Every declaration/supply verdict

Repository truth contradicted the brief in several places. The final verdicts are:

| Recipe / group | Repository supply | Verdict |
|---|---|---|
| Reader / Moderation | `reader:report-archive` exists. | Keep `moderation: true`; the brief's “no row” claim was wrong. |
| Reader / Stats | `reader:stats` exists. | Keep `stats: true`; the brief was wrong. |
| Reader / Diagnostics | `resources:status` exists. | Keep `diagnostics: true`; the brief was wrong. |
| Reader / Support | No supported V2 product surface. | Correct to false and `not_applicable`. |
| Showcase / Moderation | No row. | Correct to false. |
| Showcase / Stats | No row. | Correct to false. |
| Showcase / Diagnostics | `resources:status` exists. | Keep true; the brief was wrong. |
| Showcase / Design | Design Studio is supplied when its durable binding/authority state is active. | Keep true; per-instance zero-row states are hidden, not empty. |
| Showcase / Support | No supported V2 product surface. | Correct to false and `not_applicable`. |
| Discovery / Moderation, Stats, Design | No rows. | Correct all three optimistic declarations to false. |
| Discovery / Diagnostics | `resources:status` exists. | Keep true. |
| Collection / Moderation, Stats, Design | No rows. | Correct all three optimistic declarations to false. |
| Collection / Diagnostics | `resources:status` exists. | Keep true. |
| Channel Hub / Moderation, Stats, Design, Setup, Diagnostics | Real rows exist. | Keep true. |
| Hearth / Moderation, Stats, Design, Setup, Diagnostics | Real rows exist. | Keep true. |
| Open Hours / Moderation, Stats, Design, Setup, Diagnostics | Real rows exist. | Keep true. |
| All seven / Support | Three providers could emit `support:status`; four had no row. Program Decision 2 excludes the product regardless. | Declare false and `not_applicable` for all. The three rows stop emitting; the registered handler remains for compatibility. |

No real declaration is unsupplied after those corrections.

---

## D — The two branching sections

### D1 — Resources

`commandPanelResourcesSection.jsx` no longer accepts or compares a recipe key. It receives attachment descriptors, resolves their targets generically, suppresses already-attached destinations, and renders buttons by mapping the remaining descriptors.

The behavior preserved by declaration is:

- Verse attachment for every recipe;
- current-channel attachment from `routeState.activeChannelId` for Channel Hub;
- `hearth/main` and `open_hours/main` from fixed targets;
- focused Open Hours cadence attachment from the placement passed by the recipe material surface;
- the existing cadence ownership-validation route, now selected by declared transport rather than a component branch.

`verseResourcesCore.js` adds `attachDeclaredScope`; existing `attachLink`, `attachOpenHoursCadenceResource`, and service signatures remain. Resource Core validation and the cadence-specific backend ownership check remain authoritative.

`RecipeResourceMaterials.jsx` now carries a generic focused-placement attachment descriptor when it opens the library. `OpenHoursResourceMaterials.jsx` supplies the bounded cadence endpoint. This preserves the exact route that rejects a foreign/nonexistent cadence.

**Pre-v2 compatibility:** a stored manifest without structured scopes receives Verse and route-bound current-channel defaults. If its declarative recipe shape says `shellKind: single-room`, the reader also reconstructs a `main` fixed scope from the manifest's own key and display label. There is no legacy recipe lookup table. A focused placement can add its own descriptor, so the cadence path also survives. Full count/control/health data still requires recompilation because it did not exist in V1.

**H14 remains deferred.** The create-then-placement sequence and its partially applied semantics were not changed. Phase 4 owns the transaction/reporting decision.

### D2 — Members

The Members section receives a normalized `memberAccount` declaration. It emits an account intent only when:

1. the declaration state is `available`; and
2. the intent is present in the registered handler boundary.

A stale or malformed available intent becomes an honest unavailable affordance; it cannot create a new dispatch capability. Channel Hub declares its existing account intent. The other six recipes declare an unavailable state and reason, so they no longer attempt the Channel Hub profile service and no longer end at its 409.

For pre-v2 stored Channel Hub manifests, the boundary adapter recognizes the old `runtime.channelHubAccount` policy object and produces the same registered account declaration. It does not compare recipe keys. New manifests never use that adapter.

The recipe-neutral account view is still Phase 4. Direct member messaging remains `deferred`, as resolved by program Decision 1. The roster, report, moderation, and invite flows continue to use their existing shared authorities.

---

## E — The capability worklist

### E1 — Conversion result

Phase 1 had already converted Resource, Members, and the three Design Studio rows. Phase 2 converted the remaining **62 frozen rows / 44 distinct command IDs**. `requiredRole` remains for labels and backward-compatible metadata; `requiredCapability` is now the actual normalizer gate. The frozen worklist is zero.

| Capability | Rows | Command IDs by recipe |
|---|---:|---|
| `verse.access.manage` | 4 | Channel Hub `comms:invite`, `owner:access-requests`; Hearth `comms:invite`; Open Hours `comms:invite` |
| `verse.analytics.view` | 3 | Hearth `stats:hearth`; Open Hours `stats:open-hours`; Reader `reader:stats` |
| `verse.content.publish` | 4 | Collection `collection-atlas:new-entry`; Discovery `discovery-loop:new-media-post`; Reader `reader:new-work`; Showcase `showcase:new-work` |
| `verse.diagnostics.view` | 6 | Channel Hub, Hearth, Open Hours: `audit:history` and `diagnostics:recipe` |
| `verse.moderation.review` | 1 | Channel Hub `moderation:queue` |
| `verse.recipe.configure` | 9 | Discovery `feature-media`; Hearth `host-steward`, `manage-drops`, `mood`, `pinned-drop`; Open Hours `cadence-lifecycle`, `edit-cadence`, `feature-response`, `start-now` |
| `verse.resources.manage` | 3 | Collection `add-source`; Reader `add-reference`; Showcase `add-material` |
| `verse.resources.view` | 2 | Collection `open-sources`; Discovery `open-media-library` |
| `verse.rooms.manage` | 5 | Channel Hub `restricted-channels`, `create-channel`, `create-room`, `edit-channel`, `edit-room` |
| `verse.settings.manage` | 25 | Seven `runtime:setup-progress` rows; Channel Hub customize/reset/checklist; Collection manage-sections/view-setup; Discovery import-starter-kit/view-setup; Hearth customize/reset/checklist; Open Hours customize/reset/checklist; Reader design/edit-curator/edit-profile/view-setup; Showcase view-setup |

The terminal-authority annotation selected the mapping. For example, `requiredRole: owner` did not automatically become Settings: rooms map to Rooms Manage, invites/access requests map to Access Manage, publishing maps to Content Publish, and retired recipe state controls map to Recipe Configure.

### E2 — Effective-access diff

**Built-in role fixtures:** zero `roleStates` changes across owner, mod, moderator, member, legacy roles, unknown, and missing inputs.

**Canonical owner with active membership:** zero changes.

**Canonical owner whose membership is missing:** fourteen rows changed from emitted-enabled to emitted-disabled:

| Recipe | Rows | Reason |
|---|---|---|
| Collection Atlas | `add-source`, `open-sources` | Resource Core requires active standing for resource view/manage. |
| Discovery Loop | `feature-media`, `open-media-library` | Recipe Configure / Resources View require active standing. |
| Hearth | `mood`, `manage-drops`, `pinned-drop`, `host-steward` | Retired-recipe policy already requires active standing. |
| Open Hours | `edit-cadence`, `start-now`, `cadence-lifecycle`, `feature-response` | Cadence policy already requires active standing. |
| Reader | `add-reference` | Resource Core requires active standing. |
| Showcase Wall | `add-material` | Resource Core requires active standing. |

This is a presentation correction, not a server permission removal: every named terminal authority already denied the drifted-owner case. Leaving these enabled would preserve an enabled-then-403 divergence. Canonical ownership still synthesizes owner authority for capabilities whose backends accept ownership alone.

---

## F — Isolation

### F1 — Suite

`backend-logic/tests/commandPanelOperationsIsolation.mjs` is modelled on `translationCoreIsolation.mjs`. It removes block comments and line comments before scanning so documentation can name a boundary without weakening the executable-code guard.

It scans seven core files:

- all five `commandPanel*.jsx` files in `rora-frontend/src/blocks/features`;
- `rora-frontend/src/commands/commandPanelContract.js`;
- `backend-logic/verseArch/templateCompiler/commandPanelContract.cjs`.

The token set covers all seven recipe identifiers and their common camel/title variants. Result: **7 files clean, zero offenders**.

It also asserts structurally that:

- Resources maps `unattachedScopes` and calls `attachDeclaredScope`;
- Members reads `accountSurface.intent` and registry-checks it;
- the compiler imports the isolated contract builder;
- the compiler emits capabilities by calling the builder with recipe data;
- the deleted default-panel symbol is absent.

### F2 — Coverage boundary

The suite intentionally does not forbid recipe identifiers in recipe providers, runtime adapters, recipe blocks, the diversity catalog, or unrelated compiler layout logic. Those boundaries own recipe behavior. It proves that recipe knowledge does not flow into panel composition or the compiler's panel contract.

Static grep cannot prove DOM rendering, backend authority, or handler execution. The build, certification matrix, Phase 0 browser suite, Phase 1 parity/matrix suites, and resource contracts cover those separate claims.

---

## G — Verification

### G1 — Deliberate freeze regeneration

The frozen artifacts were regenerated once, after reviewing the live diff. Named changes:

| Frozen change | Count / effect | Justification |
|---|---|---|
| Command rows | 197 → 194 | `support:status` stops emitting for Channel Hub, Hearth, and Open Hours because Support is V2 `not_applicable`. Providers and handler remain; only contract supply changed. |
| `requiredCapability` | 62 null → exact | Phase 2 worklist conversion in §E. |
| Built-in `roleStates` | 0 changed | No built-in role presentation widened or narrowed. |
| `ownerMembershipStates` | 14 enabled → disabled for drifted owner | Exact server-authority alignment listed in §E2. |
| Resource destination classifier | generic attach path replaces direct `attachLink` / cadence-special method at the panel boundary | Runtime behavior is preserved by `attachDeclaredScope`; both HTTP routes are asserted. |
| Intents with no command | adds `OPEN_SUPPORT_STATUS_SHEET` | Expected dormant compatibility handler after Support exclusion. It remains registered and cannot be invented by a manifest. |
| Section source | fixed JSX parser → frontend contract reader | Freeze now observes the same platform fallback contract the panel consumes. |
| Context capability source | reimplemented old compiler default → real contract builder | Prevents an approximated fixture from silently reproducing the deleted branch. |

**Freeze audit repair.** The suite's prose said it compared `requiredCapability` and owner-standing behavior, but `FROZEN_COMMAND_PROPERTIES` still compared obsolete `requiredRoleRank` and omitted `ownerMembershipStates`. It now compares the fields it claims. This was an audit mismatch that could have allowed Phase 2's most important diffs to pass unobserved during regeneration.

Final result: **7,706/7,706**.

### G2 — Focused Phase 2 gate and production build

| Command / suite | Result |
|---|---|
| `npm --prefix backend-logic run test:command-panel-phase2` | PASS: isolation 7 files clean; operations contract 11/11; freeze 7,706/7,706 |
| Negative unsupplied declaration | PASS: produces `DECLARED_SECTION_UNSUPPLIED` for Support |
| Synthetic eighth recipe | PASS: Overview, Resources, Members, Diagnostics; supply valid; zero panel edits |
| Full certification matrix inside operations suite | PASS: 3,024 generated / 1,008 mountable |
| Targeted ESLint over every Phase 2 frontend file/provider | PASS: zero findings |
| `npm --prefix rora-frontend run build` | PASS: 2,416 modules; only the existing large-chunk warning |

The production frontend `prebuild` now runs the focused Phase 2 gate, so the negative invariant is part of the literal build path.

### G3 — Phase 0 and Phase 1 non-regression

| Guarantee | Suite | Result |
|---|---|---|
| Typed execution, registry, confirmation | `commandPanelExecution.contract.mjs` | 149/149 PASS |
| Focus restoration and visible outcomes | Phase 0 Playwright harness | 12/12 PASS |
| Frontend provider/registry contract | `commandRegistry.contract.mjs` | 154/154 PASS |
| Client/server authority byte parity | `verseAuthorityParity.mjs` | 7/7 checks; 56,320 paired assertions over 1,280 actors PASS |
| Full consumer authority matrix | `verseAuthorityMatrix.mjs --full` | 6/6; 3,024 comparisons / 1,008 mountable PASS |
| Authority contract and vocabulary separation | `verseAuthorityContract.mjs` | 51/51 PASS |
| Channel Hub security, including mute/write hierarchy | `channelHubSecurityAuthorityContract.mjs` | 14/14 PASS |
| Channel authority handlers and member moderation | Vitest pair | 39/39 PASS |

### G4 — Recipe, Resource, and adjacent contracts

| Suite | Result |
|---|---|
| Soft-presence builder | 209/209 PASS |
| Reader catalog / commands | 67/67 and 86/86 PASS |
| Discovery catalog / commands | 100/100 and 89/89 PASS |
| Collection catalog / commands | 98/98 and 58/58 PASS |
| Channel Hub runtime | 7/7 PASS |
| Verse Resources core | 129/129 PASS |
| Resource moderation | 26/26 PASS |
| Translation core isolation | 15/15 PASS |
| Privilege contract | 29/29 PASS |
| Design Studio logical foundation isolation | 12/12 PASS |

### G5 — Known and unrelated red checks

These were not changed to make the phase appear green:

| Suite | Result | Classification |
|---|---|---|
| `showcaseCommandsContract.mjs` | 46/49 | Known baseline named by brief; three path/listener expectations. |
| `designStudioProductionIsolation.mjs` | 10/12 | Known baseline named by brief; exact source allowlist drift. |
| `designStudioR4AuthorityApply.mjs` | 11/12 | Known baseline named by brief; dormant Showcase registration expectation. |
| `showcaseCatalogCompilerContract.mjs` | 62/63 | Additional pre-existing mismatch: `ShowcaseWallBlock identifies Showcase Wall`; no Phase 2 file owns that assertion. |
| Full frontend `eslint . --quiet` | 23 errors | Unrelated dirty-tree baseline. Phase 2 targeted lint is clean. Errors are in Collection block, expanded aesthetic profile, owner setup, Feed/Verses sections, verse visuals/context, and Vite config. |

### G6 — What remains unproven

- No live database mutation or production deploy was authorized or needed.
- The pre-v2 compatibility path is pure-contract tested and production-built, but was not exercised against a live persisted old Verse in a browser.
- The 1,008-case rail proof is registry/contract-level rather than a screenshot matrix; Phase 4 owns visual section rebuild certification.
- Countable entities and health signals have no values yet by design. Showing a number before Phase 3 would be a false promise.
- Operational controls are declaration/supply checked, but Phase 4 still decides which controls migrate into rebuilt section UI.

---

## H — Findings and handoff

### H1 — The brief's supply diagnosis was materially wrong

The brief says Reader and Showcase declare Moderation, Support, Stats, and Diagnostics while emitting no rows. Repository truth:

- Reader supplies Moderation (`reader:report-archive`), Stats (`reader:stats`), and Diagnostics (`resources:status`). Only Support was unsupplied/excluded.
- Showcase supplies Diagnostics (`resources:status`) and conditionally Design Studio. Moderation and Stats were genuinely unsupplied; Support is excluded.
- Collection Atlas and Discovery Loop, not called out by the brief, also declared unsupplied Moderation, Stats, and Design. Those optimistic declarations were corrected.

Adapting to the brief literally would have deleted real Reader functionality and hidden real diagnostics.

### H2 — Support was simultaneously supplied and not a product

Channel Hub, Hearth, and Open Hours had real `support:status` rows, but the program map's resolved Decision 2 says Support is outside V2 and should be explicitly `not_applicable`. Supply alone was therefore not enough to keep the declaration. The rows are now dormant through contract filtering; the handler remains registered for compatibility.

### H3 — The freeze could not enforce the worklist it advertised

Before this phase, the freeze generated `requiredCapability` and `ownerMembershipStates`, but its comparison list checked neither. Regeneration could have accepted an authority regression while still printing a green result. The comparison now covers both, and the 14 owner-standing changes became visible as a named diff.

### H4 — Stored-manifest compatibility can remain recipe-agnostic

The old soft-presence attachment behavior did not require a hardcoded legacy recipe map. Existing manifests already declare `recipe.shellKind`, recipe key, and display label. That shape is sufficient to reconstruct the old single-room `main` scope generically. The old Channel Hub account policy object similarly identifies the only registered legacy account surface without comparing a recipe identifier.

### H5 — The cadence route is a security boundary, not just a URL variation

The Open Hours cadence endpoint validates that the parent cadence belongs to the Verse before linking a resource. Routing cadence through the generic link endpoint would have removed that ownership check. The contract therefore distinguishes the normal Resource Core transport from a bounded declared endpoint, and the tests assert both exact live routes.

### H6 — Retired recipes still need contract coverage

Hearth, Open Hours, Collection Atlas, and Discovery Loop cannot be newly created, but existing instances still run. They remain in the supply gate, matrix, structured declarations, and capability worklist. Phase 4's keep-or-move decision for their operational controls is still gated by the program's unresolved retired-recipe migration decision; Phase 2 does not silently freeze or remove them.

### H7 — Additional baseline drift

The brief listed three expected-red suites. The Showcase catalog suite is also red at 62/63 on a block-identification assertion. Full frontend lint has 23 errors in unrelated dirty files rather than only the historical warnings described by older reports. Both are reported as audit mismatches, not repaired outside scope.

### H8 — Later-phase requirements

- **Phase 3:** define emitted event names, rollup rows, windows, retention, and backfill for the declared countables/health signals. Do not place source paths or fabricated values into this contract.
- **Phase 4:** consume count values; build the neutral account surface; migrate selected operational controls; visually certify the contract-derived rail; decide H14's create/attach partial-application policy.
- **Phase 7:** map every displayed health statement to a declared signal and a real emitted event. Keep “uptime” absent unless a new versioned metric is explicitly designed.
- **V2.1 / Controls:** only enable member messaging after authority, abuse policy, and revocation exist.
- **Support:** remains `not_applicable` until the product and staffing obligation are explicitly reopened.

---

## Exit-test statement

The strongest form now holds:

1. comment-stripped recipe-identifier grep over the five panel files plus frontend/backend operations-contract modules finds **zero** executable identifiers;
2. the compiler structurally consumes the recipe-agnostic contract builder and contains no default-panel branch;
3. a synthetic eighth recipe produces a supplied, actor-filtered panel configuration without changing a panel file;
4. a declared-but-unsupplied section produces a named failure;
5. that failure is wired into the production frontend prebuild.

Phase 2 is complete within its declared boundaries.
