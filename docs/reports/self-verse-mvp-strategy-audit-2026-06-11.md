# Self-Verse MVP Completion Strategy — Hard Audit

Date: 2026-06-11
Auditor scope: `docs/parking2.md` (Strategy v2) stress-tested against the live codebase and a fresh read-only production DB probe, per the context packet in `docs/parking3.md`.
Baselines honored: `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`, `docs/reports/self-verse-platform-integration-map-2026-06-11.md`.

Verification performed in this pass:

- Code inspection: `templateCompiler/*` (compiler gate, diversityCatalog recipes table, aesthetic_club template), `contentDeliveryService.getJoinedVerseFeed`, `verseEventService.recordEvent`, `verseMetadataRegistry`, `recommendationService`, `lookIntoService` (summaries/thread/send), `verseCapabilityGate`, `savedContentService`, `verseAnalyticsService`, `identityModel.subAccCreation`, `selfVerseIdentity`, `verseModel.fetchSubAccountUser`, `verseHubService` settings paths, `verseService` invite/join/migrate routes, `useJoinedVerseList` frontend hook.
- Live read-only DB probe (SELECT-only): full `verses` classification (template_key / builder recipe / manifest recipe), `verse_recipe_instances` schema + rows, self-verse subaccount `versetype` values, `verse_chat_messages` column existence, `verse_metadata` contents, `rora_posts` verse_type distribution, membership/subaccount mismatch re-check, `verse_invite_received` inbox count.

---

## Verdict

**YELLOW**

## One-line summary

The strategy's central thesis — do not scale recipe count until the platform stops collapsing self-verse instances into legacy keys — is **correct and is confirmed harder by live evidence than the strategy itself claims**, but the document as written is not safe to implement verbatim: one of its pillars (`aesthetic_club` classification) is solving a non-problem, its events diagnosis is wrong in kind, its recommendation phase is post-MVP scope, its sequencing buries the only end-to-end proof vehicle (Channel Hub) behind four platform phases, and it badly under-specifies the actual long pole — the resource substrate and production-grade recipe runtime UI for the four content archetypes.

---

## Critical Findings

1. **`aesthetic_club` is not a recipe. It is the platform's single base template key.** `templateCompiler/templates/aesthetic_club.cjs` declares itself "The single template the compiler accepts"; `compiler.cjs:52-58` rejects any other `templateKey`; the `diversityCatalog` recipes registry contains exactly one recipe (`chat_community.channel_hub`). Live probe: **all 14 self-verses have `template_key='aesthetic_club'`** — including the 5 channel_hub verses (recipe identity lives in `builder_config.recipe` and `manifest.recipe.key`). `verse_recipe_instances` contains 5 rows, all `channel_hub`. **There are zero `aesthetic_club` recipe instances.** The integration map's "self-verses with recipe `aesthetic_club`: 9" row mislabeled the template key as a recipe; those 9 verses have **no recipe**. Strategy Phase 0.4 and Phase 6 (audit/promote/migrate/alias `aesthetic_club`) collapse to a documentation note.

2. **The key-collapse is platform-wide, not same-template-wide.** Because `createSelfVerseIdentity` stamps `versetype = verse.template_key`, every self-verse subaccount in existence carries `versetype='aesthetic_club'`. Consequences verified in code:
   - `contentDeliveryService.getJoinedVerseFeed()` merges **all self-verses of all archetypes** into one `aesthetic_club` bucket, and emits `enterVerseUrl = /verse/aesthetic_club?...` — not a valid self-verse route (slug resolution will fail).
   - Its privacy/follow maps (`viewerSubAccByVerse[sa.versetype]`) silently overwrite each other when a user holds 2+ self-verse subaccounts.
   - `getVerseMetadataBatch(['aesthetic_club'])` returns nothing (registry is predefined-only), so packets lose display identity.
   The strategy's "same-template collapse" framing **understates** the bug.

3. **Self-verse events are rejected, not just instance-blind.** `verseEventService.recordEvent()` validates `verseKey` against `verseMetadataRegistry`, whose banner says "predefined-only … No self-verse caller may use this as a data source," and whose live contents are exactly 4 rows (`aesthetics`, `tech`, `anime`, `car` — three of them `coming_soon`). Any self-verse event throws `Unknown verse`. The 496/307 live rows with zero instance context exist because self-verse events **never land at all**. The strategy's "Event Context Primitive" (payload enrichment) does not fix this; the validation gate itself must become dual-mode (predefined → metadata registry; self-verse → `verses` table by id/slug). Corollary: there is **no historical self-verse event data to backfill** — the migration cost here is zero.

4. **Look Into is broken for multi-self-verse users, not merely misaddressed.** `getLookIntoThread`/`sendLookIntoMessage` resolve the viewer subaccount via `(user_id, versetype).maybeSingle()`. Self-verse keys fall through `verseCapabilityGate` to `DM_STANDARD_DEFAULTS` (preview/reply **enabled**), so the gate does not protect; once a user holds two self-verse subaccounts (both `versetype='aesthetic_club'`), `maybeSingle()` errors on duplicate rows, `data` is null, and the handler returns 403. The same `.maybeSingle()` Mode-1 failure class exists in every legacy `(user_id, versetype)` lookup touched by self-verse keys — including the dwell cross-write in `recordEvent`. This is a hard-error class, which is *easier to catch in tests* but *worse in production* than the strategy's "wrong identity" description.

5. **Analytics schema mismatch confirmed and quantified.** Probe: `verse_chat_messages.verse_id` **does not exist**; `channel_id` and `recipe_instance_id` columns **do exist** but have 0 populated rows (26 legacy messages, all room-scoped). `verseAnalyticsService` filters every count by `verse_id`, and `isMissingTable()` treats "column … does not exist" as missing-table, so all message metrics silently return `available:false`. Owner analytics for Channel Hub are therefore permanently "unavailable" today. The fix is small either way: count via `room_id → verse_chat_rooms.verse_id` join (no migration) and/or add a `verse_id` column with a 26-row backfill. The full **Telemetry Adapter Primitive** is a correct *contract shape* but heavier than the MVP problem — implement exactly two adapters (channel_hub + generic) and stop.

6. **Recommendations have an absence problem, not a dedupe problem.** The scoring universe is `verse_metadata` (4 predefined rows). Self-verses are not candidates at all, so "recommendations should not dedupe same-template self-verses" is vacuous. The proposed template/recipe/instance hybrid learning model is real architecture but **not MVP-gating**: the support catalog itself marks the recommendation engine `requested` with 0 attached verses, and `/verses/discover` already provides instance-native self-verse discovery. Defer the entire recommendation phase post-MVP.

7. **The strategy under-specifies the actual long pole.** Four of six recipes (`showcase_wall`, `reference_library`, `reader`, `discovery_loop`) have **no resource substrate, no tables, no blocks, no runtime surfaces, and no UI**. The proposed `verse_resources` family does not exist in the schema. Against the stated bar — "production-grade UI/UX that doesn't feel cheap or sloppy in the slightest" — recipe runtime construction is the majority of remaining MVP effort, and the strategy gives it one paragraph per recipe with no UI/UX standard beyond a bullet list. Additionally, §13's `RecipeShell` invents a **parallel frontend model**: the codebase already has a manifest-driven region/block runtime (regionPolicy shapes, block allowlist, design tokens, `verse.css`) that `channel_hub` extends (`four_region_chat`). New recipes must extend that system; introducing a second shell would fork the architecture.

8. **"Live production data" is mostly dev fixtures — which changes risk posture, not requirements.** Probe: 4 of the 9 recipe-less verses are `phase8-*` test verses with timestamped slugs; 8 of 9 have `archetype: null` in `builder_config` (the reports counted them as `hybrid_club` only because the schema defaults to it); the "user with 7 active same-template self-verses" is the dev owner (user 28); **all 3 membership/subaccount mismatches are user 28's subaccount 192** (verse 137) reused on memberships for verses 138/139/140. Repair is a 3-row fix plus an invariant script, and test fixtures should be archived/flagged before "live state" is treated as a migration constraint. The multiplicity *bug class* remains fully real and must still be engineered for.

9. **Mobile is missing from the plan.** The verse runtime / Channel Hub mobile phase is the known outstanding phase of the mobile rollout, the MVP bar explicitly includes production-grade UX, yet the expanded MVP gate has no mobile/tablet/desktop gate (it appears only in the per-recipe testing contract). For a social product whose members join via invite links on phones, this is a gating omission.

10. **Channel Hub end-to-end proof is sequenced too late.** The strategy runs four platform phases before Phase 5 proves a real invite → inbox → join → channel-send → re-entry loop over HTTP. That E2E loop is the cheapest empirical detector of platform breakage (it would have surfaced findings 2–5 immediately) and is the only user-visible deliverable in the first four phases. It should run **early and iteratively**, not as a post-hoc validation.

---

## Incorrect Assumptions

1. **"Live data shows `aesthetic_club` recipe instances for `hybrid_club`."** Corrected: no such recipe instances exist. `aesthetic_club` is the universal template key; the 9 non-recipe self-verses are base-template verses, 8 of which predate archetype selection entirely.
2. **"Main feed risks collapsing same-template self-verses."** Corrected: it currently collapses *all* self-verses into one key and routes them to an unresolvable `/verse/aesthetic_club` URL. Severity is higher; visibility is currently masked only by near-zero self-verse post traffic (1 post).
3. **"Event learning is key-first and needs instance context added."** Corrected: self-verse events are rejected at a predefined-only metadata gate. Payload enrichment without gate redesign changes nothing. Also: no backfill is possible or needed — the data was never written.
4. **"Look Into thread preview/send can resolve the wrong subaccount."** Corrected: for any user in 2+ self-verses it deterministically 403s (duplicate-row `maybeSingle`). Single-self-verse users resolve correctly by accident of uniqueness.
5. **"Recommendations should not dedupe same-template instances."** Corrected: self-verses are absent from the candidate universe; the MVP-relevant surface is `/verses/discover`, which is already instance-native. The hybrid learning model is post-MVP.
6. **"Analytics may assume columns that don't match live storage."** Corrected and resolved: `verse_id` missing; `channel_id`/`recipe_instance_id` present but unpopulated; backfill cost ≈ 26 rows today; room-join counting requires no migration at all.
7. **"3 active membership mismatches must be repaired before scaling"** — true, but they are one dev user's rows from a single reuse bug; this is an hour of work plus an invariant, not a strategy phase.
8. **"One live user has 7 same-template self-verses, proving organic multiplicity."** Corrected: it's the dev owner and largely test fixtures. Multiplicity engineering is still mandatory; treating this data as immovable production state is not.
9. **§11 recipe scaffold implies per-recipe directories exist.** Corrected: recipe definitions live inline in `diversityCatalog.cjs` + compiler overlay inside `compiler.cjs` (2.5k lines). Adopting the scaffold is a compiler restructure — reasonable, but it must be named as such and done before recipe #3, not assumed.
10. **The strategy says "channel send path … document why not" for recipe stamping.** Current-state report says code-level enforcement of `channel_id` on Channel Hub sends already exists; what's missing is *live proof*, plus `recipe_instance_id` stamping. The task is proof + stamping, not design.

---

## Missing Areas

1. **Mobile/responsive completion for the verse runtime** (the outstanding mobile phase) — must be a named workstream and an MVP gate line.
2. **Resource substrate as a first-class phase.** `verse_resources` / groups / interactions / comments must be designed (schema + moderation subjects + share/save targets + origin stamping + block library) **before** `showcase_wall`, or the team will design it three times.
3. **Frontend architecture alignment**: new recipe surfaces extend the existing manifest region/block runtime; explicitly retire the §13 `RecipeShell` framing.
4. **`verseCapabilityGate` modernization**: it hardcodes the 4 founder verses and falls through to DM defaults for everything else ("Phase 2 will make this template-driven" — never happened). Any Look Into / Main-bridge fix must make this gate instance/recipe-aware or explicitly fence self-verses.
5. **`verse_metadata` boundary plan**: Main surfaces that need self-verse display identity (feed packets, hub, saved, activity) must source it from `verses`/manifest via the canonical resolver — the strategy never states where self-verse display metadata comes from.
6. **Test-fixture hygiene**: archive or flag `phase8-*` verses and dev-owner duplicates before measuring "production adoption" or designing migrations around them.
7. **Invite UX end-to-end**: directed inbox invites require `recipient_user_id`; there is no proven in-product picker flow, `/join/:token` landing + auth + join + redirect-to-default-surface has no browser-test proof, and live `verse_invite_received` rows are 0. The strategy gates on "inbox target works" but contains no task list for proving it.
8. **`rora_posts.verse_id` is text** (template keys for predefined rows; only 2 numeric rows). Instance-native feed querying should filter self-verse posts by `verse_subaccount_id IN (joined self-verse subaccounts)` + predefined posts by `verse_type IN (predefined keys)` rather than betting on `verse_id` normalization mid-MVP.
9. **CI enforcement**: the repo has contract tests and Playwright infra; the expanded gate needs to land as repeatable scripts/launch gates, not a one-time checklist.
10. **Owner control room**: `moderationQueueSize` is still marked unavailable in control overview metrics — wiring it is cheap and is exactly the "truthful telemetry" the strategy demands.

---

## Sequencing Critique

The proposed order is wrong in four places:

1. **Phases 0.4 and 6 (aesthetic_club) dissolve.** Classification is complete (this audit): template key, not recipe. `hybrid_club` needs `living_room` built as a recipe overlay.
2. **Channel Hub hardening must move early** (from step 10 to step ~3) and run as the empirical proving vehicle for every platform fix, using two same-template Channel Hub verses + one multi-verse member account.
3. **Recommendations (step 6's recommendation half) defer post-MVP.** Keep events/activity instance-correctness; drop instance-aware ranking from the MVP path.
4. **A substrate phase is missing between platform fixes and content recipes.** `showcase_wall`/`reference_library`/`reader`/`discovery_loop` all consume it.
5. **`living_room` should be recipe #2 and is cheaper than the strategy assumes**: the base `aesthetic_club` template already ships the hybrid-club stack (feed + chat rooms + boards + discovery + identity blocks) working in runtime. Formalizing that stack as the `living_room` recipe (catalog entry, recipe instance row, starter seeds, setup tasks, recipe state, origin stamps) reuses proven blocks and simultaneously gives the 9 legacy base verses a clean migration target via the existing `POST /verses/:id/recipe/migrate` route.

Corrected order is given in "Final Recommended Plan."

---

## Aesthetic Club Decision

`aesthetic_club` is the **single base template** every self-verse compiles through — the compiler's `templateKey` gate accepts nothing else, and recipes (`channel_hub` today) are overlays selected via `builder_config.recipe` within that template. It is not a recipe, not a legacy recipe label, and not a `hybrid_club` candidate as such.

Required handling:

- **Document** the template/recipe layering so no future audit mislabels it (the integration map already did).
- **`hybrid_club` MVP recipe = `living_room`, built by formalizing the existing base-template stack** (feed/chat/boards/discovery) into a real recipe: catalog entry, compiler overlay (region policy, starters, behavior policy), `verse_recipe_instances` persistence, setup tasks, recipe state, telemetry counters. This is the lowest-cost recipe on the board because its runtime already exists and is live.
- **The 9 recipe-less base verses**: keep them working as base verses (never orphan), offer owner-initiated migration to `living_room` once it ships; archive the 4 `phase8-*` test fixtures outright (owner decision).
- **Do not** rename/alias `aesthetic_club` itself — it is load-bearing in `versetype`, `manifest.family`, and the compiler gate. Renaming it mid-MVP is gratuitous risk.

---

## Instance-Native Platform Critique

**Canonical instance reference object: correct shape, approved with edits.**

- Add `templateKey` as an explicit field distinct from `verseKey`. Today `verseKey` *is* the template key for self-verses ('aesthetic_club'), which is precisely the collapsed coordinate — the object must not perpetuate the ambiguity. Predefined: `verseKey = templateKey = e.g. 'aesthetics'`. Self-verse: `templateKey='aesthetic_club'`, `verseKey` should be deprecated in favor of `slug` + `verseId`.
- `archetype` is available from `verse_recipe_instances.archetype_key` or `builder_config.archetype` — note 8 live verses have `archetype: null`; the resolver must apply the compiler default rather than emitting null.
- `membershipId`/`subaccountId` viewer-scoped fields: correct as optional.
- Answering the packet's questions: `verseId` is the correct primary key for self-verses; `slug` is the correct *URL* coordinate (and the only safe public coordinate — don't leak numeric ids into share URLs more than today); `subaccountId` should never be primary (it's viewer-scoped); no self-verse flow exists that cannot supply `verseId` once the resolver exists (invite tokens, share payloads, saved nav targets, memberships, and subaccounts all reach it in ≤1 join).
- **Where built**: backend serializer + resolver in `verseArch/shared/` (next to `verseSharedCore`), consumed first by `contentDeliveryService`, `verseHubService`, `verseEventService`, `savedContentService`, inbox emitters, `lookIntoService`. Frontend: one normalizer module consumed by `useJoinedVerseList`, MainShell routing, saved/share/inbox/activity cards.

**Primitive list: merge aggressively.** The 11 "platform instance primitives" are ~4 real modules:

1. Instance Reference + Resolver + Routing → one module (serializer, resolvers, route builder).
2. Saved/Share Target + Inbox Target → one nav-target contract (they are the same payload in three places).
3. Event Context + Activity Projection → the `recordEvent` gate redesign plus instance fields on activity rows.
4. Main Feed Aggregation + Settings Preference → service-level fixes consuming module 1, not new primitives.

Membership Invariant is a repair script + repeatable probe (+ ideally a DB constraint), not a primitive. Look Into Identity is a consumer fix. Naming eleven primitives invites eleven abstraction projects; the MVP needs four modules and six consumer fixes.

The recipe-runtime primitive list (§5.2) is directionally fine but should not be built speculatively: extract each primitive **when the second recipe needs it** (rule of two). `Publishing` and `Feed` primitives are single-recipe concerns until proven otherwise — they are recipe internals, not global primitives.

---

## Main / Feed / Settings Critique

**Feed**: the proposed fix is correct; make it concrete as: load active memberships (`verse_id`, `subaccount_id`) + subaccounts; query self-verse posts by `verse_subaccount_id IN (...)` (not `verse_id` — the column is text and nearly unpopulated); keep predefined querying by `verse_type`; build self-verse routes as `/verse/:slug` + `state.verseId` + `defaultSurface`; key privacy maps by subaccount id, not versetype. The strategy's two-same-template-verses test is the right acceptance test; add "user in one predefined + two self-verses sees three correctly-attributed streams."

**Settings**: the backend already dual-writes ID lists (`verseHubService` writes `defaultVerseId`, `favouriteVerseIds`, `quickSwitchPinnedVerseIds` alongside legacy keys). The real gap is **read paths**: `useJoinedVerseList.normalizeFromJoinedList` computes `isDefault/isPinned/isFavourite` by key comparison, so pinning one self-verse visually pins all of them. Fix reads (frontend + `settingsContext` payloads) to prefer ID lists with key fallback for predefined; backfill the 37 legacy rows opportunistically (low risk, idempotent). The strategy's claim that this is mostly a write-side problem is inverted.

---

## Events / Recommendations / Activity Critique

**Events**: the proposed event shape is fine, but the actual work is the **gate**: `recordEvent` must resolve predefined keys via the metadata registry and self-verse references via the `verses` table (active status), then write instance context (`verseId`, `slug`, `recipeKey`, `subaccountId`) into `verse_hub_events.context`, profile activity, and friend activity rows. JSONB `context` means **no schema migration**. The dwell cross-write must call Mode-2 (`fetchSubAccountUser(userId, key, verseId)`). Per-user learning tables (`verse_user_verse_stats` etc.) are keyed by `verse_key`: for MVP, either key self-verse rows by slug or skip self-verse learning writes entirely — recording + activity surfaces are the MVP need; learning is not.

**Recommendations**: defer the hybrid model post-MVP (finding 6). The only MVP-relevant work is making sure recommendation *cards* that reference self-verses (the `subaccountPanel` enrichment already does this) carry the canonical reference.

**Activity**: profile/friend activity cards need instance refs and slug routing; volume is low and the change is thin once `recordEvent` is fixed.

---

## Support / Telemetry Critique

The support catalog with honesty modes (`auto/opt_in/requested/view_only/future/unavailable`) **already exists and matches the strategy** — this part of the strategy describes present reality, which is good. Required MVP work is narrower than proposed:

1. Fix `verseAnalyticsService` counting now via `room_id → verse_chat_rooms` join (no migration), and prove `channel_id` + `recipe_instance_id` stamping on the live send path (enforcement code exists; 0 live rows prove nothing yet). Optionally add `verse_chat_messages.verse_id` with a 26-row backfill for query simplicity.
2. Telemetry adapter contract: adopt the interface, implement exactly **channel_hub + generic fallback**; each later recipe ships its adapter as part of its definition-of-done.
3. Wire `moderationQueueSize` into control overview (currently "unavailable" despite moderation tables existing).
4. Scale posture states are correct for MVP; do not build anything that implies autoscaling.

---

## Recipe Strategy Critique

**Corrected recipe order**:

1. `channel_hub` — harden to full gate (reference recipe).
2. `living_room` — formalize the existing base stack as the `hybrid_club` recipe (cheapest, resolves the archetype, unlocks legacy-verse migration).
3. *Substrate phase* — `verse_resources` family + shared resource blocks + moderation subjects + share/save targets.
4. `showcase_wall` — first substrate consumer (media-light, interaction-light).
5. `reference_library` — substrate + groups/tags.
6. `reader` — substrate + publishing states.
7. `discovery_loop` — last; correct, since feed mechanics are heaviest and its recommendation hooks stay "honest unavailable" for MVP.

**Production standard (8 contracts)**: correct and not too strict — with two reliefs: (a) v1 of each new recipe may ship one variant + one starter (the catalog/compiler model supports more later); (b) the Platform Contract for each recipe should be a *filled-in table* (feed artifacts, share targets, saved targets, inbox targets, events, moderation subjects, telemetry counters) checked into the recipe definition, not prose. The Channel Hub design-control warning bug (defaults emitting warnings) must be fixed as part of the catalog contract ("no false warnings from its own defaults" is already in the standard — enforce it in tests).

**Scaffold**: adopt the per-recipe module layout, but schedule the compiler restructure (extracting `channel_hub` out of the 2.5k-line `compiler.cjs` into the scaffold shape) **before recipe #3**, so `living_room` can be the migration proof of the scaffold.

---

## Testing / MVP Gate Critique

The expanded gate is right in substance. Edits:

**Add:**
- mobile/tablet/desktop smoke per recipe (it's in the testing contract but absent from the gate);
- explicit "two same-template self-verses fully separated end-to-end" gate (it's the defining failure mode and deserves a named line);
- "multi-self-verse user regression": every legacy `(user_id, versetype)` path either fixed or fenced — this is the hard-500 class, cheap to test, currently guaranteed to fail.

**Soften/defer:**
- "recommendation hooks" → honest `unavailable`/`requested` state is sufficient for MVP;
- "event learning records instance context" → "self-verse events are accepted and recorded with instance context" (learning-model instance-awareness is post-MVP).

**Packet questions answered:**
- *Most likely first failure*: "Main feed displays correct instance content" — it is structurally collapsed today (finding 2). Second: "Look Into resolves correct identity" (hard 403s).
- *Requires schema migration*: analytics/chat-message gate only (optional `verse_id` column; `channel_id` backfill = 26 rows). Settings is a JSON backfill, not schema. Events need **no** migration (JSONB context; no historical data exists).
- *Service-layer only*: feed, events gate, Look Into, analytics counting, inbox emitters.
- *Frontend required*: settings read-paths (`useJoinedVerseList`), saved/share/inbox nav normalization, Look Into request params (must start sending `verseId`), Main feed packet rendering of self-verse identity.

---

## Data Migration Risks

| # | Migration/Repair | Size | Risk |
| - | --- | --- | --- |
| 1 | Repair 3 membership rows (user 28, subaccount 192 reused across verses 138–140): create correct per-verse subaccounts or quarantine memberships | 3 rows | Low (dev data) |
| 2 | Invariant probe (repeatable) + ideally DB uniqueness/check constraints on membership↔subaccount verse agreement | script | Low |
| 3 | `rora_main_settings` legacy→ID backfill (37 rows; resolvable only for predefined keys + the 1 ID-based row; self-verse legacy keys can't exist, so backfill is purely predefined mapping) | 37 rows | Low |
| 4 | `verse_chat_messages`: backfill `channel_id`/`recipe_instance_id` where derivable; optional `verse_id` column + backfill via room join | 26 rows | Low |
| 5 | Archive/flag `phase8-*` test verses + dev fixtures (owner decision; never silent-delete) | 4 verses | Low, needs sign-off |
| 6 | Migrate 9 base verses → `living_room` (post-recipe, owner-initiated via existing migrate route) | 9 verses | Medium — needs migration-path browser proof first |
| 7 | `rora_posts.verse_id` text→numeric normalization | 1437 rows | Medium — **defer**; query by subaccount instead |
| 8 | Events/activity backfill | none possible | None — accept the gap; data was never written |

Unsafe to mutate: predefined verse rows and `rora_posts` history. Everything else listed is low-risk precisely because live self-verse traffic is ~zero — which is the strongest argument for doing the platform pass **now**.

---

## Final Recommended Plan

1. **Baseline + hygiene (days):** freeze the two audits + this one as truth; repair the 3 membership rows; land the repeatable identity invariant probe; archive/flag test-fixture verses (with owner sign-off); record the `aesthetic_club` = template classification in docs.
2. **Canonical instance module (small):** backend reference/serializer/resolver/route-builder in `verseArch/shared/`; frontend normalizer; adopt in `verseHubService` + cockpit first (lowest risk, already closest to instance-native).
3. **Channel Hub E2E proving loop (start immediately, keep running):** scripted HTTP + Playwright pass — create two same-template Channel Hub verses, directed invite → inbox → `/join/:token` → join with correct subaccount → channel-scoped send (prove `channel_id`/`recipe_instance_id` stamping) → re-entry → owner controls → moderation report/action → analytics. Every red step feeds steps 4–6. Include the mobile pass for the runtime here.
4. **Main instance-native pass:** feed (membership/subaccount-keyed querying, slug routing, subaccount-keyed privacy), settings read-paths + backfill, saved/share/inbox nav-target consistency via the canonical module.
5. **Events gate redesign:** dual-mode validation, instance context into events/profile/friend activity, Mode-2 dwell cross-write. (No recommendation work.)
6. **Look Into decision + fix:** make preview/send accept and prefer `verseId` (frontend sends it; backend resolves `(user_id, verse_id)`), and make `verseCapabilityGate` instance-aware — or explicitly fence self-verse threads out of Look Into for MVP. Either is acceptable; silent breakage is not.
7. **Telemetry truth pass:** analytics room-join counting, channel/recipe stamping proof, two telemetry adapters, `moderationQueueSize` wired, owner control room readiness panel honest.
8. **Declare Channel Hub the reference recipe** once it passes the (amended) full gate, including mobile.
9. **`living_room`:** formalize base stack as the `hybrid_club` recipe; compiler scaffold restructure lands here; offer migration to the 9 base verses.
10. **Substrate phase:** `verse_resources` family + shared resource blocks + moderation subjects + platform targets, designed once against `showcase_wall` + `reference_library` + `reader` requirements jointly.
11. **Build `showcase_wall` → `reference_library` → `reader` → `discovery_loop`**, each shipping catalog/compiler/persistence/runtime/platform/owner/member/testing contracts + telemetry adapter + filled-in platform-contract table, each passing the full gate (including the two-instance separation and mobile gates) before the next begins.
12. **Final MVP gate across all 6 archetypes**; declare Self-Verse MVP complete only after all pass.

---

## Greenlight Conditions

Implementation may begin when:

1. This audit's corrections are accepted into the strategy (aesthetic_club reclassification; events-gate redesign replacing "event context enrichment"; recommendations deferred; substrate phase inserted; Channel Hub E2E moved early; mobile gate added).
2. The 3 membership rows are repaired and the invariant probe passes clean.
3. Owner sign-off obtained on test-fixture archival and on the `living_room` = formalized-base-stack decision (product call: does base behavior become the official hybrid recipe?).
4. The canonical instance module's field contract (including added `templateKey`) is reviewed against `subaccountCockpit`/`verseHubService` payloads so frontend normalization is one shape, not three.
5. The amended MVP gate (mobile + two-instance separation + multi-verse-user regression; softened recommendation/learning lines) is committed as the testing standard.

## Blocked Items

1. **Phase 6 as written (aesthetic_club promote/migrate/alias)** — blocked permanently; superseded by the classification above.
2. **Recommendation hybrid learning model** — blocked until post-MVP; requires schema design for instance-level stats that nothing in MVP consumes.
3. **Migration of the 9 base verses to `living_room`** — blocked until `living_room` ships and the migrate route has browser-level proof.
4. **`rora_posts.verse_id` normalization** — blocked by design decision (text vs numeric vs leave-and-query-by-subaccount); not needed for MVP.
5. **Scale health support beyond posture reporting, analytics insights service, media embedding, federation feed, monetization** — correctly declared `future`/`unavailable` in the catalog; keep them blocked and honest.
6. **Deletion of any live verse rows (including fixtures)** — blocked on explicit owner confirmation; archive/flag only.

---

## Packet §17 Findings — Confirm/Refute Table

| # | Claim | Verdict |
| - | --- | --- |
| 1 | `channel_hub` is the only fully structured recipe | **Confirmed** (catalog registry contains exactly one recipe) |
| 2 | `aesthetic_club` requires classification before hybrid work | **Confirmed and completed**: it is the base template key, not a recipe |
| 3 | Main feed risks collapsing self-verses by template key | **Confirmed — worse**: collapses all self-verses into one key + dead routes |
| 4 | Main settings not production-adopted for ID prefs | **Confirmed**, but it's a read-path + backfill problem; writes already dual-write |
| 5 | Events/activity not instance-native | **Confirmed — worse**: self-verse events rejected by predefined-only metadata gate |
| 6 | Recommendation scoring is key-first | **Confirmed — worse**: self-verses absent from candidate universe entirely |
| 7 | Look Into can resolve wrong subaccount for same-template verses | **Confirmed — worse**: hard 403 via duplicate-row `maybeSingle` for multi-verse users |
| 8 | Share routing mostly self-verse safe | **Confirmed** (subaccount→verseRouting carries slug/verseId/defaultSurface; stale comment hazard noted) |
| 9 | Saved content partly ready, not live-proven | **Confirmed** (server stores client-passed navTarget; 0 self-verse saved rows) |
| 10 | Analytics doesn't match live chat storage | **Confirmed**: `verse_chat_messages.verse_id` does not exist; counts silently "unavailable" |
| 11 | Channel Hub not live-proven for channel-scoped messaging | **Confirmed**: `channel_id`/`recipe_instance_id` columns exist, 0 populated rows |
| 12 | Adding recipes before platform fixes multiplies repair work | **Confirmed** — with the addendum that recipe runtime construction is itself the largest remaining cost and must be planned with equal rigor |
