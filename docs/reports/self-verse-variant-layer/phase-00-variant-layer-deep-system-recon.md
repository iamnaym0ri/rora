# Phase 00 Variant Layer Deep System Recon

Date: 2026-07-10
Branch: main
Scope source: docs/parking3.md, including the added section beginning at line 2160: "ADDITIONAL PRODUCT REQUIREMENT - SIX LAYOUT PROFILES PER RECIPE"
Mode: recon only. No source, schema, migration, or live-data writes were made.

## Legend

- [REPO FACT] Verified from repository source.
- [LIVE FACT] Verified by read-only live Supabase aggregate probe.
- [DOC CLAIM] Stated in docs/parking3.md or code comments/design specs.
- [INFERENCE] Reasoned from verified source behavior.
- [RECOMMENDATION] Proposed architecture or follow-up action.
- [UNKNOWN] Not proven in this recon.

## 1. EXECUTIVE VERDICT

[REPO FACT] Rora already has a real recipe foundation: catalog truth in `diversityCatalog.cjs`, compiler output in `compiler.cjs`, recipe-instance persistence, runtime recipe blocks, Command Panel providers, Resource Core, support attachments, owner audit events, and focused contract tests.

[REPO FACT] The current "variant" system is not yet a Variant Layer. Existing recipe variants mostly select starter data, mode compatibility, suggested channels/resources, and presentation defaults. Heavy behavior, relationship contracts, layout profiles, revision-safe mutations, and rollback are not represented as first-class versioned contracts.

[LIVE FACT] The live database currently has 29 verses, 25 self-verse rows, 16 `verse_recipe_instances`, and active instances for all seven current recipe keys: `channel_hub`, `hearth`, `open_hours`, `discovery_loop`, `reader`, `showcase_wall`, and `collection_atlas`.

[LIVE FACT] No sampled live row exposed `layoutProfile` in `builder_config`, `manifest.recipe`, or `manifest.runtime`. Six layout profiles per recipe are therefore a future contract, not an existing persisted capability.

[LIVE FACT] 9 of 25 self-verse rows have compiled self-verse payloads without recipe identity. They are likely legacy or transitional rows and must be handled by a compatibility lane before strict Variant Layer assumptions are enforced.

[INFERENCE] The recon is sufficient for architecture design because the critical system seams, hardcoded constraints, live compatibility shape, and missing foundations are now visible. It is not sufficient to begin implementation without an architecture phase that defines versioned variant and layout contracts first.

## 2. VERIFIED RECIPE INVENTORY

| Archetype | Current recipe key | Default surface | Current variants | Current modes | Runtime shape |
| --- | --- | --- | --- | --- | --- |
| `hybrid_club` | `hearth` | `feed` | `cozy`, `studio`, `salon` | `intimate`, `open_house` | Single-room full-surface block |
| `hybrid_club` | `open_hours` | `feed` | `daily_ritual`, `weekly_club`, `standup` | `club`, `broadcast` | Single-room ritual/cadence block |
| `chat_community` | `channel_hub` | `messages` | `public_community`, `private_club`, `creator_fan_hub`, `friend_group`, `study_project_group` | `small`, `medium`, `large` | Region-based chat shell |
| `editorial_journal` | `reader` | `feed` | `research_archive`, `independent_journal`, `project_archive` | `archive` | One-region archive surface |
| `gallery_showcase` | `showcase_wall` | `feed` | `artist_portfolio`, `studio_lookbook`, `exhibition_wall` | `wall` | One-region gallery surface |
| `boards_collections` | `collection_atlas` | `board` | `moodboard_studio`, `reference_library`, `research_collection` | `atlas` | One-region atlas surface |
| `media_social` | `discovery_loop` | `feed` | `feed_society`, `creator_drop`, `signal_room` | `loop` | One-region signal/mosaic surface |

[REPO FACT] `diversityCatalog.cjs` exposes seven recipe keys. The product requirement says "Across six recipes" and "36 certified recipe-specific layout profiles." The repo truth does not currently match the shorthand count.

[RECOMMENDATION] Reconcile whether `hearth` and `open_hours` both receive six profiles, or whether product wants six archetype-level recipes and should merge/rename one Hybrid Club entry. If both remain, the true target is 42 profiles, not 36.

## 3. CURRENT SYSTEM ARCHITECTURE MAP

[REPO FACT] Creator fetches `GET /verses/builder/catalog`, configures a catalog recipe, calls `POST /verses/builder/compile-preview`, then creates through `POST /verses/create`.

[REPO FACT] `previewBuilderCompile` runs `resolveRecipeSelection`, compiles the internal `aesthetic_club` template, validates, and returns preview summary/progress/payload details.

[REPO FACT] `createVerseInstance` compiles and validates, extracts recipe identity, attempts RPC creation with recipe instance data and room seeds, falls back to sequential verse insert plus `createRecipeInstanceForNewVerse`, then restamps the compiled payload with the actual verse id.

[REPO FACT] Runtime hydration enters through `POST /verses/enter/:verseId`, returns compiled payload plus live rooms and members, then `verseNav.jsx` and `Verse.jsx` render routes and blocks from the manifest/routes.

[REPO FACT] Re-entry helpers use `manifest.runtime.defaultSurface`, routes, and slug to resolve `/verse/:slug/:surface`. Channel Hub needs a special redirect to `/messages` because its blocks key off that surface.

[REPO FACT] Command Panel providers are generated from global, archetype, member, resource, recipe, manifest, and runtime providers. Recipe providers exist for `channel_hub`, `hearth`, `open_hours`, `reader`, `showcase_wall`, `collection_atlas`, and `discovery_loop`.

[REPO FACT] Normal verse hydrate does not appear to include `supportAttachment`, while preview/control overview can build one through `buildVerseSupportAttachment`. `verseContext` can read support attachment if present, but the live hydrate path does not provide it.

## 4. RECIPE SHAPE DEFINITION

[INFERENCE] A recipe's concrete shape is the stable contract across all instances:

- [REPO FACT] Catalog identity: archetype key, recipe key, default mode, default variant, starters, modes, design controls, navigation model, shell kind, default surface, support systems, and compatibility.
- [REPO FACT] Compiler identity: `manifest.recipe`, `manifest.runtime`, route layout, region policy, block kind list, capabilities, behavior contracts, and starter structure.
- [REPO FACT] Runtime identity: recipe block code, route surface, live service endpoints, metadata guards, resources, setup tasks, Command Panel provider, and permission paths.
- [REPO FACT] Persistence identity: `verses.builder_config`, `verses.compiled_payload`, `verse_recipe_instances`, starter rooms/channels, owner audit events, resource links, recipe-specific live tables, and signal tables.

[INFERENCE] The future Variant Layer should treat recipe shape as immutable unless a migration explicitly changes recipe identity. Layout profiles, density, block presentation, navigation placement, and design tokens can vary only inside this immutable shape.

## 5. PER-RECIPE SHAPE CONTRACTS

### Hearth

[REPO FACT] `hearth` compiles as a `hybridClubLounge` block on `feed`, with `regionPolicy` `single_room`, `navigationSkin` `single-room`, and route layout `stack`.

[REPO FACT] Its required live primitives are Prompt Engine, Hearth Core mood/traces/drops/pins, Hearth room resources, setup task state, owner/member role context, and Command Panel hearth provider actions.

[REPO FACT] Its hardcoded surface is `HybridClubLoungeBlock`: integrated topbar, mood band, main prompt/drop column, side presence/steward/materials/invite/setup column.

[INFERENCE] Safe mutations: design tokens, density within accessible ranges, reordered side-column sections, alternate presentation for prompt/drop/presence/materials, and optional hidden setup/invite sections. Unsafe mutations: removing prompt, live mood, identity topbar, or role-aware owner affordances.

### Open Hours

[REPO FACT] `open_hours` shares the Hybrid Club single-room shell but switches to ritual/cadence/live hour semantics via `isOpenHours`.

[REPO FACT] Required primitives are Prompt Engine, Open Hours Cadence, active ritual, countdown, This Week strip, archive/streak/featured response, open-hours resources, and Command Panel open-hours provider actions.

[INFERENCE] Safe mutations are similar to Hearth, but time/state indicators are more fragile. Countdown, active ritual, and archive/streak cannot be purely decorative if the recipe stays coherent.

### Channel Hub

[REPO FACT] `channel_hub` compiles as a `messages` route with `chat_hub` layout and regions such as topbar, rail, left, center, right, tabs, or footer depending on variant.

[REPO FACT] Its required primitives are rooms, channels, channel policies, channel stage chat, room/channel selectors, member rail, account strip, invites/access requests, moderation actions, pinned/channel resources, and member roles.

[REPO FACT] Channel Hub already has the strongest layout foundation: `ChatHubLayout` accepts multiple regions and compiler variants change region presence/navigation skin.

[INFERENCE] Safe mutations include navigation skin, rail/member placement, tab/drawer affordances, density, and block presentations. Unsafe mutations include losing channel id routing, hiding channels without drawer replacement, or placing authorization in layout code.

### Reader

[REPO FACT] `reader` compiles as a one-region full-surface archive block with `feed` default surface and internal views `archive`, `reader`, and `compose`.

[REPO FACT] Required primitives are text-only feed works, reader metadata, topic navigation, reference resources, author/about surface, setup actions, and `rora:reader-action` command bridge.

[INFERENCE] Safe mutations include alternate archive layouts, topic rail/tab placement, reference shelf placement, and work-card presentation. Unsafe mutations include turning it into media wall/atlas semantics or removing durable reading view and reference access.

### Showcase Wall

[REPO FACT] `showcase_wall` compiles as a one-region full-surface gallery block with wall/spine/caption internal layout.

[REPO FACT] Required primitives are image-dominant works, series/sets, featured work, materials/resources, work detail, share/report actions, setup state, and `rora:showcase-action` command bridge.

[INFERENCE] Safe mutations include spine/top/bottom navigation profiles, wall grid presentation, caption behavior, and materials shelf placement. Unsafe mutations include replacing gallery identity with generic feed or removing featured/gallery-room hierarchy.

### Collection Atlas

[REPO FACT] `collection_atlas` compiles with default surface `board`, one-region layout, internal atlas/sections/sources/setup/entry/compose views, section map, worktable, source cabinet, and ledger.

[REPO FACT] Required primitives are entries, section presets, region/subfilter state, attached source resources, provenance/stamp metadata, pin/feature state, and `rora:collection-atlas-action` command bridge.

[INFERENCE] Safe mutations include map placement, source cabinet placement, worktable presentation, section profile, and ledger presentation. Unsafe mutations include losing provenance/source relationship or turning the atlas into a simple image gallery.

### Discovery Loop

[REPO FACT] `discovery_loop` compiles as a one-region signal surface with lanes, media mosaic, left channel rail, right ranking rail, resources, suppressions, signal instrumentation, and setup state.

[REPO FACT] Frontend signal events are fire-and-forget and do not expose score/profile vectors; ranking service is guarded by `DISCOVERY_LOOP_RANKING_ENABLED` and not observed as directly wired into the block.

[INFERENCE] Safe mutations include lane/tuner placement, rail placement, mosaic/card presentation, ranking explanation placement, and mobile tab profiles. Unsafe mutations include personalized/feed-copy semantics, exposing scores, or removing transparency rails without replacement.

## 6. MUTABILITY ENVELOPE MATRIX

| Layer | Current mutability | Future Variant Layer treatment |
| --- | --- | --- |
| Recipe key/archetype | [REPO FACT] Locked through admin config when active recipe instance exists | [RECOMMENDATION] Immutable except explicit migration |
| Variant key | [REPO FACT] Existing field changes starter/presentation defaults and sometimes region layout | [RECOMMENDATION] Versioned recipe sub-contract, not freeform |
| Mode key | [REPO FACT] Mostly catalog/label/compatibility today | [RECOMMENDATION] Attach to relationship contract, quota, support cost, operating scale |
| Starter | [REPO FACT] Used at creation/migration to seed rooms/channels/resources | [RECOMMENDATION] Creation-time or migration-time only unless idempotent |
| Design profile | [REPO FACT] Owner-mutable via Command Panel, persisted in `builder_config.designProfile` | [RECOMMENDATION] Keep hot-swappable with accessibility constraints |
| Layout profile | [REPO FACT] No persisted field and no registry exists | [RECOMMENDATION] New versioned contract with preview, apply, rollback |
| Relationship contract | [REPO FACT] Mostly privacy/channel policy/roles, not a named recipe-level object | [RECOMMENDATION] New guarded or approval-required layer |
| Permissions | [REPO FACT] Backend-enforced in many services; some frontend-only controls exist | [RECOMMENDATION] Backend policy first, layout reads capability only |
| Resources | [REPO FACT] Resource Core supports scopes, visibility, private signed access, moderation | [RECOMMENDATION] Reuse, add recipe slot attachment grammar |
| Support services | [REPO FACT] Support catalog exists but normal runtime attachment is missing | [RECOMMENDATION] Hydrate support attachment or provide runtime support endpoint |

## 7. TERMINOLOGY AND FIELD COLLISION MAP

[REPO FACT] `variant` already means recipe variant in the catalog/compiler.

[REPO FACT] `data-variant` also appears in CSS/JS for `ChatHubLayout` and recipe resource materials. This is not necessarily the same as a future layout profile.

[REPO FACT] Overlay CSS uses terms like `variant-modal` and `variant-popover`.

[INFERENCE] A future layout system should not call Claude-generated layouts "variants" in persisted fields. Use `layoutProfileKey`, `layoutProfileVersion`, and `blockPresentationProfile` to avoid collisions.

## 8. CREATOR END-TO-END AUDIT

[REPO FACT] Creator persists archetype, recipe, variant, mode, recipe starter, design profile, default surface, features, privacy, name/slug/description/tagline/hero/accent.

[REPO FACT] Creator UI copy is still hardcoded for `hearth`, `open_hours`, and `channel_hub`; other recipes use generic preview/copy.

[REPO FACT] `behaviorProfile`, look `motion`, and safety-level controls are local UI concepts and are not fully persisted as durable recipe configuration.

[INFERENCE] Creator is catalog-driven enough for a Variant Layer entry point, but not enough for 36 or 42 layout profiles until layout profiles become catalog entries and preview payloads include them.

## 9. COMMAND PANEL END-TO-END AUDIT

[REPO FACT] Command Panel providers are recipe-aware, role-gated, capability-gated, and can perform durable changes through existing backend endpoints.

[REPO FACT] Design customization writes `builder_config.designProfile` via `PATCH /verses/:id/admin/config`, then refetches runtime.

[REPO FACT] Reader/Showcase/Collection/Discovery command actions bridge to mounted blocks through window events.

[INFERENCE] Command Panel can host future layout-profile preview/apply controls, but it needs revision-safe mutation, owner-approval workflow, and role-aware capabilities returned from backend.

## 10. RELATIONSHIP, ROLE, PERMISSION, AND CAPABILITY AUDIT

[REPO FACT] Backend services enforce owner-only room/channel/admin-config operations, active membership checks, channel read/write policies, moderation actor role checks, and resource visibility checks.

[REPO FACT] Command visibility is role-filtered in frontend, but backend still must own enforcement.

[REPO FACT] Some routes need follow-up verification before Variant Layer expands permissions: `markChannelRead` appeared to require auth but not membership/read-policy in the traced path, and delete-pin ownership scoping should be rechecked before broadening delegation.

[RECOMMENDATION] Treat permission/relationship profile changes as guarded or transactional controls. Do not let layout-profile code decide authorization.

## 11. LAYOUT AND DESIGN AUDIT

[REPO FACT] Current generic layouts include grid, stack, chat, freeform, panel, chat_hub, and masonry.

[REPO FACT] Channel Hub uses compiler-emitted regions and `ChatHubLayout`; other modern recipes mostly compile one full-surface block and implement internal layout, navigation, and breakpoints inside block JSX/CSS.

[REPO FACT] Design profiles exist today for palette/accent/surface/density/typography/navigation skin and Channel Hub rail/member/account styles, but recipe CSS pins many signature tokens and typography choices.

[INFERENCE] Current system can support light layout variation and some Channel Hub region variation. It cannot safely support six radically different profiles per recipe by only moving compiled blocks between generic regions.

## 12. BEHAVIOR, CONTENT, RESOURCE, AND SUPPORT AUDIT

[REPO FACT] Recipe metadata guards are server-side for Reader, Showcase, Collection Atlas, and Discovery Loop post metadata.

[REPO FACT] Resource Core supports resource types, visibility, scoped attachments, signed private access, resource packs, moderation reports, and adapter UIs for Hearth/Open Hours/Channel Hub. Reader/Showcase/Collection/Discovery mostly use verse-library resources.

[REPO FACT] Rora support catalog exposes service states/owner interactions for moderation, search, recommendation, media embedding, analytics, ads, spec upgrades, and related platform systems.

[INFERENCE] Resources are compatible with future layout profiles because resources are durable and not tied to visual composition. Recipe-specific attachment slots remain underdeveloped for Reader/Showcase/Collection/Discovery.

## 13. MODE AND SCALE AUDIT

[REPO FACT] Current modes are catalog keys and compatibility selectors, with strongest runtime impact in Channel Hub and Open Hours.

[INFERENCE] Mode does not yet connect to quotas, billing, support cost, compute budget, or automatic scale recommendation.

[RECOMMENDATION] Future Mode should be a versioned operating contract with measurable limits: member count, rooms/channels, storage, media processing, moderation load, analytics, support posture, and public exposure.

## 14. PERSISTENCE AND VERSIONING AUDIT

[REPO FACT] `verses.payload_version` is incremented in admin config updates and recipe migration paths.

[REPO FACT] No compare-and-swap, expected version, ETag, or stale-client rejection was observed in `updateVerseAdminConfig`.

[REPO FACT] Recipe instances store `recipe_version`, `catalog_version`, `compiled_recipe_hash`, `source_builder_config`, `compiled_recipe_snapshot`, design profile, runtime flags, and drift state.

[REPO FACT] `verse_recipe_instances` has no `manifest_hash` column in live DB; it does have `compiled_recipe_hash`.

[INFERENCE] The system has version fields and audit trails, but not a complete revision history, rollback primitive, or transactional mutation protocol for the Variant Layer.

## 15. REUSABLE FOUNDATIONS

- [REPO FACT] Catalog/compiler normalization.
- [REPO FACT] Validator route/block/manifest validation.
- [REPO FACT] Recipe instance persistence and drift summaries.
- [REPO FACT] Admin config compile-preview and dry-run behavior.
- [REPO FACT] Command Panel provider architecture.
- [REPO FACT] Resource Core and resource-pack placement.
- [REPO FACT] Owner audit events.
- [REPO FACT] Support service catalog.
- [REPO FACT] Live recipe-state endpoint.
- [REPO FACT] Focused contract tests covering compiler, commands, resources, signals, ranking, and recipe metadata.

## 16. FOUNDATIONAL BLOCKERS

- [REPO FACT] No layout-profile registry or persisted layout-profile field.
- [REPO FACT] No layout profile preview/apply/history/rollback.
- [REPO FACT] No CAS/stale-write protection for config patches.
- [REPO FACT] No owner-approval workflow for delegated admin changes.
- [REPO FACT] No runtime subscription/push path observed for already-open clients after config change.
- [REPO FACT] No full accessibility constraint engine for owner-supplied design values.
- [REPO FACT] Normal hydrate does not provide support attachment.
- [LIVE FACT] 9 live self-verse rows have self-verse manifests without recipe identity.
- [INFERENCE] Full-surface recipes would duplicate substantial code if each layout profile were implemented as a separate JSX/CSS surface.

## 17. ARCHITECTURE DECISION REGISTER

| Decision | Recommendation | Reason |
| --- | --- | --- |
| Layout naming | [RECOMMENDATION] Use `layoutProfile`, not `variant` | Avoid existing variant collisions |
| Profile ownership | [RECOMMENDATION] Shared registry plus recipe-specific adapters | Multiple recipes can share grammar without sharing identity |
| Profile persistence | [RECOMMENDATION] Store key/version in builder config, manifest recipe, runtime, and recipe instance snapshot | Supports hydrate, audit, rollback, compatibility |
| Mutation path | [RECOMMENDATION] New transactional config mutation service | Current admin patch is too shallow for high-impact mutations |
| Preview | [RECOMMENDATION] Compile preview must render layout profile without write | Needed for Claude profiles and owner review |
| Rollout | [RECOMMENDATION] Start with Channel Hub, stress-test with Discovery Loop | Channel Hub has regions; Discovery Loop has full-surface rails, signals, and responsive complexity |
| Legacy rows | [RECOMMENDATION] Backfill or pin legacy self-verses before strict enforcement | Live self-verse rows without recipe identity exist |

## 18. RECOMMENDED IMPLEMENTATION SEAMS

1. [RECOMMENDATION] Add `layoutProfileCatalog.cjs` with shared grammar primitives and recipe-specific adapters.
2. [RECOMMENDATION] Add manifest fields: `manifest.recipe.layoutProfile`, `manifest.runtime.layoutProfile`, and `manifest.runtime.layoutContracts`.
3. [RECOMMENDATION] Extend compiler validation with required slots, optional slots, responsive profile maps, and block presentation compatibility.
4. [RECOMMENDATION] Add `verse_config_revisions` or equivalent immutable revision table for config diffs, compiled snapshots, actor, approval, and rollback pointer.
5. [RECOMMENDATION] Replace direct admin patch semantics for high-impact changes with `preview -> validate -> approve if required -> apply transaction -> audit -> invalidate/open-client sync`.
6. [RECOMMENDATION] Build layout profile controls in Command Panel, not inside recipe layout code.
7. [RECOMMENDATION] Add compatibility backfill for live self-verse rows missing recipe identity.

## 19. OPEN UNKNOWNS

- [UNKNOWN] Exact product resolution for six recipes versus seven current repo recipes.
- [UNKNOWN] Whether existing 9 self-verse rows without recipe identity are legacy predefined-like rows, failed restamps, or intentionally self-verse non-recipe payloads.
- [UNKNOWN] Complete public search/recommendation cache purge behavior for privacy transitions.
- [UNKNOWN] Full ownership transfer and fork/duplicate behavior for self-verses.
- [UNKNOWN] Whether live support attachment is intentionally omitted from hydrate or a wiring gap.

## 20. PHASE 0 EXIT VERDICT

[INFERENCE] Architecture design can begin with high confidence if it treats layout profiles and variants as new versioned contracts rather than incremental fields on existing variants.

## 21. CONFIGURATION MUTATION PROTOCOL

[REPO FACT] Current owner config mutation is `PATCH /verses/:id/admin/config`; it shallow-merges `builder_config` and `behaviorOverrides`, compiles a replacement payload, patches the verse row, and best-effort patches recipe instance drift/audit.

[REPO FACT] `dryRun` exists and returns a compiled preview without persisting.

[REPO FACT] Identity changes are blocked for active recipe instances through `detectRecipeIdentityChange`.

[REPO FACT] `payload_version` is incremented, but no expected-version precondition was observed.

[INFERENCE] Simultaneous config edits are last-write-wins today. Stale clients can overwrite newer config if they submit an older shallow patch that still validates.

[RECOMMENDATION] Variant Layer mutations require a transactional mutation service with expected revision, idempotency key, config diff, approval state, compiled snapshot, side-effect plan, audit write, and invalidation event.

## 22. CONTROL PRIMITIVE MATRIX

| Control type | Existing example | Current class | Future treatment |
| --- | --- | --- | --- |
| Accent/palette/density | Design Profile sheet | Hot/guarded | Instant preview, accessibility validated |
| Navigation skin | Channel Hub design controls | Guarded | Previewed, profile-scoped |
| Layout profile | None | Unsupported | Transactional, versioned, rollbackable |
| Recipe variant | Catalog/compile field | Identity-adjacent | Migration-bound or staged |
| Mode | Catalog/compile field | Mostly presentation | Guarded with quota/support impacts |
| Privacy | Verse visibility/governance | Staged | Transactional with purge/invalidation plan |
| Channel policy | Channel read/write policies | Backend enforced | Transactional per channel or relationship profile |
| Resource visibility | Resource Core | Backend enforced | Instant/guarded, signed URL caveat |
| Support service | Support policy/admin overlay | Request/view/toggle | Owner request and Rora approval path |
| Archive verse | Lifecycle taxonomy item | Not traced as endpoint | Staged with member notice/export |

## 23. CROSS-RORA CONSUMER MAP

| Consumer | Reads config/identity | Variant Layer risk |
| --- | --- | --- |
| Creator | Catalog and preview output | Needs layout profile catalog and preview |
| Runtime hydrate | Compiled payload, rooms, members | Needs layout profile fields and invalidation |
| Re-entry/invites | `defaultSurface`, routes, slug | Layout must preserve URLs/surfaces |
| Main Verses lists | Compiled manifest/default surface | Legacy rows need compatibility |
| Share system | Verse slug, compiled manifest, public visibility | Privacy/layout changes may affect previews |
| Feed/post metadata | Recipe-specific metadata guards | Must preserve recipe identity |
| Resource Core | Verse id, resource scopes, visibility | Layout cannot bypass access |
| Moderation | Reports/resources/verse id | Must preserve target history |
| Support overview/admin | Compiled manifest, owner controls, support catalog | Runtime support attachment gap |
| Analytics/signals | Verse id, recipe key, target ids | Layout profile identity must be added |
| Search/recommendation | Public visibility and recipe identity | Privacy transitions need purge path |

## 24. LIFECYCLE AND EVOLUTION AUDIT

[REPO FACT] Recipe migration exists in `migrateVerseRecipeHandler`: it patches verse builder config/compiled payload, archives old recipe instance, inserts new recipe instance, and optionally seeds starter state.

[REPO FACT] Room/channel archival exists for Channel Hub; Open Hours cadence archives old active cadence when creating a new one.

[REPO FACT] Lifecycle taxonomy includes `lifecycle.archive`, but this recon did not find a complete verse archive/restore/fork/ownership-transfer implementation path.

[INFERENCE] Copy/fork/duplicate and ownership transfer are not proven safe for Variant Layer because resource ownership, memberships, audit history, recipe instances, and signed resources need coordinated handling.

## 25. LIVE-INSTANCE COMPATIBILITY MATRIX

| Class | Live evidence | Treatment |
| --- | --- | --- |
| Direct | [LIVE FACT] 16 active recipe instances across all seven recipe keys | Can accept new contract after snapshot/backfill |
| Backfill | [LIVE FACT] 25 self-verse rows, 16 recipe instances | Rows without instance/identity need mapping |
| Legacy/pinned | [LIVE FACT] 9 self-verse rows without recipe identity | Pin legacy runtime or backfill conservative defaults |
| Inconsistent | [LIVE FACT] 0 builder-config identity mismatches after normalized probe | No mismatch found among sampled rows |
| Layout-profile-ready | [LIVE FACT] 0 rows with layoutProfile fields | Needs new fields and migration/backfill |

## 26. CONSISTENCY AND INVALIDATION MAP

[REPO FACT] Admin config apply patches the verse row and relies on frontend refetch after local Command Panel action.

[UNKNOWN] No general open-client realtime invalidation for compiled payload changes was proven.

[REPO FACT] Private resources use signed access URLs; access is checked when requesting the URL, not continuously after issuance.

[INFERENCE] Signed resource URLs can outlive a permission change until expiry. Layout/permission changes must not assume immediate revocation of already-issued URLs.

[RECOMMENDATION] Add config revision events, open-client stale detection, signed URL short TTL/refresh, search/recommend purge jobs, and derived preview invalidation.

## 27. OPERATIONAL FAILURE MATRIX

| Mutation | Current partial-failure risk | Current recovery |
| --- | --- | --- |
| Design profile update | Verse patch succeeds, audit/drift write fails | Best-effort logs/audit; owner can reapply/reset |
| Recipe migration | Verse row patched before archive/new instance side effects | No transaction observed in JS path |
| Privacy transition | Visibility changes may not purge external caches immediately | [UNKNOWN] purge coverage |
| Resource policy change | Existing signed URL may remain valid | TTL/request-time checks only |
| Layout profile switch | Not implemented | None |
| Support service request | Support policy overlay exists | Admin policy path, not layout-specific |
| Audit write failure | Services often fail soft | Logs; not rollbacking user change |

## 28. ANALYTICS AND TELEMETRY READINESS

[REPO FACT] Discovery Loop has signal events, interest profiles, target stats, feature jobs, and ranking contract tests.

[REPO FACT] Owner/control overview can compute counts and support telemetry.

[INFERENCE] Analytics do not yet carry layout profile identity or enough canonical Variant Layer fields to compare profile outcomes.

[RECOMMENDATION] Add canonical dimensions: `verse_id`, `recipe_key`, `recipe_version`, `variant_key`, `mode_key`, `layout_profile_key`, `layout_profile_version`, `relationship_contract_key`, and `surface`.

## 29. ENTITLEMENT AND MODE READINESS

[REPO FACT] Mode is present in catalog/compiler/recipe instance.

[INFERENCE] Mode currently does not enforce resource quotas, billing, media limits, moderation support levels, or compute budgets.

[RECOMMENDATION] Do not price or auto-scale from current Mode until Mode is bound to measurable quotas and support costs.

## 30. PRIVACY-TRANSITION MATRIX

| Transition | Current support | Gap |
| --- | --- | --- |
| Public to invite-only/private | [REPO FACT] Visibility fields and membership gates exist | [UNKNOWN] search/share/cache purge completeness |
| Invite-only to public | [REPO FACT] Public visibility is supported | Need owner notice and public exposure preview |
| Member to guest/visitor | [REPO FACT] Backend membership and channel policies exist | Need acquired-rights/member notice rules |
| Resource public to members/owner | [REPO FACT] Resource visibility update possible | Existing signed URLs may remain live until expiry |
| Channel public to restricted | [REPO FACT] Channel read/write policies exist | Need open-client and read-state consistency |

## 31. ACCESSIBILITY AND RESPONSIVE CONSTRAINTS

[REPO FACT] Some recipe CSS includes focus-visible and reduced-motion handling, especially Discovery Loop and full-surface recipes.

[REPO FACT] Design Profile accepts raw `#RRGGBB` accent when accent is allowed.

[INFERENCE] Current system does not globally enforce color contrast, heading order, focus visibility, target size, long-label behavior, reduced motion, or localization/RTL constraints for arbitrary future profiles.

[RECOMMENDATION] Future Design/Layout Profiles should constrain owner values to semantic token slots, enforce contrast for text/control surfaces, define desktop/tablet/mobile maps, and run visual/accessibility contract tests per certified profile.

## 32. GLOBAL REGRESSION MATRIX

| Shared system | Risk | Recommendation |
| --- | --- | --- |
| Predefined verses | Shared runtime/components can be affected by CSS/service changes | Scope Self-Verse adapters and keep predefined tests |
| Main feed/search/share | Public visibility and compiled manifest are consumed | Add adapter instead of changing global semantics |
| Resource Core | Shared by self and non-self surfaces | Keep core permission logic global, recipe slots as adapters |
| Moderation | Shared reports/actions | Do not move authorization into layouts |
| CSS runtime | Global `verse.css` plus scoped recipe CSS | Keep profile CSS scoped and avoid global selectors |
| Command Panel | Shared launcher/provider pipeline | Add profile controls through provider capabilities |

## 33. LAYOUT PROFILE READINESS - SIX PROFILES PER RECIPE

### Feasibility summary

[INFERENCE] The target is feasible as an architecture, but not by cloning 36 or 42 independent screens. It requires a layout-profile contract layer.

[REPO FACT] Reusable foundations: route layouts, region names, recipe blocks, scoped recipe CSS, design tokens, Command Panel, compile preview, recipe instance snapshots, Resource Core, setup-state persistence, and live recipe-state endpoint.

[REPO FACT] Must reconstruct: layout profile registry, slot/region contracts, responsive composition profiles, block presentation profiles, profile compatibility validation, history/rollback, open-client invalidation, and transactional application.

[INFERENCE] Layouts cannot currently switch without remounting or state loss in a general way. Channel Hub can change some region/nav shape through recompile/refetch; full-surface recipe internal view state lives inside mounted blocks and would reset on remount.

[REPO FACT] Hidden-section durable data is mostly preserved because posts/resources/memberships/setup rows are server-side. Hidden-section local UI state is not guaranteed.

[REPO FACT] Runtime data loading is coupled to visual composition in full-surface recipe blocks: each block fetches its own works/resources/signals and owns view/breakpoint state.

[INFERENCE] Current architecture would produce high code duplication if five Claude layouts per recipe were implemented as separate JSX/CSS blocks.

[RECOMMENDATION] Best pilot: Channel Hub, because it already has region composition, multiple compiler-emitted variant layouts, and responsive drawer behavior.

[RECOMMENDATION] Strongest contrasting stress test: Discovery Loop, because it is full-surface, media-heavy, has lanes, rails, transparent ranking, suppressions, and explicit desktop/tablet/phone behavior.

### Required architecture

- [RECOMMENDATION] Use a shared layout-profile registry for common grammar: `topbar`, `spine`, `rail`, `stage`, `rightRail`, `tabbar`, `drawer`, `caption`, `fab`, `setupStrip`, `resourceShelf`.
- [RECOMMENDATION] Use recipe-specific layout manifests to map recipe slots to grammar slots.
- [RECOMMENDATION] Use region and slot contracts so required recipe semantics cannot be removed.
- [RECOMMENDATION] Use responsive composition profiles for desktop/tablet/mobile, not ad hoc CSS-only breakpoints.
- [RECOMMENDATION] Use navigation profiles, density profiles, and block presentation profiles as separate subcontracts.
- [RECOMMENDATION] Use recipe-specific layout adapters where the same grammar must preserve different recipe identity.

### Hearth layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] Single-room topbar, mood band, two-column main/side room layout. |
| Required regions and surfaces | [REPO FACT] `feed`, single-room center, prompt/drop main, presence/steward/materials side. |
| Required information hierarchy | [INFERENCE] Identity -> mood -> prompt/drop -> presence/steward/resources/setup. |
| Required navigation capabilities | [REPO FACT] Command Panel, invite, setup task focus, resource access. |
| Optional regions and sections | [INFERENCE] Invite, setup, materials, pinned trace/drop can be hidden if data persists. |
| Safely reorderable regions | [INFERENCE] Side rail sections and setup/invite order. |
| Replaceable block presentations | [INFERENCE] Prompt card, drop list, presence chips, material shelf. |
| JSX hardcoded assumptions | [REPO FACT] `HybridClubLoungeBlock` hardcodes topbar, mood band, main/aside order. |
| CSS hardcoded assumptions | [REPO FACT] `verse-hybrid-club.css` defines two columns and sticky steward. |
| Responsive assumptions | [REPO FACT] Tablet narrows side rail; mobile collapses to one column at 640px. |
| Data-fetch coupling | [REPO FACT] Prompt/Hearth hooks run inside block. |
| Break risk if moved | [INFERENCE] Mood token/root placement and setup completion logic can reset on remount. |
| Maximum safe mutation | [INFERENCE] Alternate single-room compositions inside same prompt/presence/material slots. |
| Crosses another recipe | [INFERENCE] Replacing prompt/drop room with ritual schedule becomes Open Hours. |
| Foundations required | [RECOMMENDATION] Slot contract for mood, prompt, drops, presence, steward, resources. |

### Open Hours layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] Single-room topbar/mood plus `OpenHoursToday` ritual/cadence surface. |
| Required regions and surfaces | [REPO FACT] `feed`, active ritual, cadence controls, This Week, archive/streak, presence/resources. |
| Required information hierarchy | [INFERENCE] Identity -> live/open state -> active ritual -> schedule/archive/streak -> resources/setup. |
| Required navigation capabilities | [REPO FACT] Command Panel, invite, cadence management, setup focus. |
| Optional regions and sections | [INFERENCE] Invite/setup/resources/presence can be hidden with persisted data. |
| Safely reorderable regions | [INFERENCE] Archive, streak, resources, setup around the active ritual. |
| Replaceable block presentations | [INFERENCE] Countdown, schedule strip, ritual card, archive list, resource shelf. |
| JSX hardcoded assumptions | [REPO FACT] `HybridClubLoungeBlock` branches on `isOpenHours` and delegates to `OpenHoursToday`. |
| CSS hardcoded assumptions | [REPO FACT] Open Hours rules are scoped by `.v-hc-lounge[data-recipe="open_hours"]`. |
| Responsive assumptions | [REPO FACT] Shared 980/640 hybrid breakpoints, week row changes on phone. |
| Data-fetch coupling | [REPO FACT] `useOpenHoursCadence` and Prompt Engine run inside mounted block. |
| Break risk if moved | [INFERENCE] Active ritual/cadence state must remain visible/reachable. |
| Maximum safe mutation | [INFERENCE] Rearranged ritual dashboard within same time/cadence contract. |
| Crosses another recipe | [INFERENCE] Removing ritual/cadence turns it into Hearth-like room. |
| Foundations required | [RECOMMENDATION] Slots for active ritual, countdown, schedule, archive, streak, resources. |

### Channel Hub layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] `ChatHubLayout` with topbar, rail, channel list, stage, member rail; variants alter regions/nav skin. |
| Required regions and surfaces | [REPO FACT] `messages`, channel stage, room/channel navigation, members, account/topbar. |
| Required information hierarchy | [INFERENCE] Identity/account -> room/channel navigation -> active channel conversation -> members/resources/moderation. |
| Required navigation capabilities | [REPO FACT] Rail, tabs, pills, bottom tabs/drawer depending variant/responsive state. |
| Optional regions and sections | [INFERENCE] Member rail, room rail, tabs/footer can collapse if drawer/alternate access exists. |
| Safely reorderable regions | [INFERENCE] Rail/left/right can move if channel ids and drawer paths remain. |
| Replaceable block presentations | [INFERENCE] Room rail, channel list, member rail, account strip, pinned resources. |
| JSX hardcoded assumptions | [REPO FACT] Compiler emits blocks into fixed region ids; `ChatHubLayout` computes columns from present regions. |
| CSS hardcoded assumptions | [REPO FACT] `verse-channel-hub.css` fixes desktop/tablet/mobile grid and hides rails on phone with drawer replacement. |
| Responsive assumptions | [REPO FACT] Desktop >=1024, tablet 641-1023, mobile <=640 and phone <=599.98 keyboard handling. |
| Data-fetch coupling | [REPO FACT] Active room/channel selected in `verseNav.jsx`; blocks depend on route state/live ids. |
| Break risk if moved | [INFERENCE] Hiding channel navigation without drawer breaks routing/discovery. |
| Maximum safe mutation | [INFERENCE] Largest safe current mutation among recipes: region/nav skin changes. |
| Crosses another recipe | [INFERENCE] Removing rooms/channels/members makes it not Channel Hub. |
| Foundations required | [RECOMMENDATION] Formal required slots and responsive drawer/tab contracts. |

### Reader layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] Full-bleed archive with sticky top chrome, archive page, right rail, reading view, compose view. |
| Required regions and surfaces | [REPO FACT] `feed`, archive/home, work reader, references, about, composer. |
| Required information hierarchy | [INFERENCE] Archive identity -> latest/featured works -> topics -> reference shelf/about. |
| Required navigation capabilities | [REPO FACT] Internal nav tabs and Command Panel event bridge. |
| Optional regions and sections | [INFERENCE] References/about/setup can move or hide if reachable. |
| Safely reorderable regions | [INFERENCE] Topic chips, reference shelf, author/about, stats. |
| Replaceable block presentations | [INFERENCE] Work cards, latest panel, topic rail, reference shelf. |
| JSX hardcoded assumptions | [REPO FACT] One block owns `view`, `archiveSection`, `activeTopic`, and render tree. |
| CSS hardcoded assumptions | [REPO FACT] `verse-reader.css` pins warm canvas, editorial typography, sticky chrome, grid/rail. |
| Responsive assumptions | [REPO FACT] 1024/880/680 CSS breakpoints. |
| Data-fetch coupling | [REPO FACT] Feed works and resources fetched inside block. |
| Break risk if moved | [INFERENCE] Window command bridge assumes mounted block; remount loses local read/view state. |
| Maximum safe mutation | [INFERENCE] Alternate archive presentations within same work/reference/about slots. |
| Crosses another recipe | [INFERENCE] Media wall or provenance map crosses into Showcase/Atlas. |
| Foundations required | [RECOMMENDATION] Split archive slots from one monolithic surface. |

### Showcase Wall layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] Full-bleed gallery with left spine, stage scroll, wall plane, caption bar, phone tabbar. |
| Required regions and surfaces | [REPO FACT] `feed`, wall/home, works, sets, materials, about, work detail, compose. |
| Required information hierarchy | [INFERENCE] Gallery identity/spine -> featured wall -> works/sets -> materials/about -> caption. |
| Required navigation capabilities | [REPO FACT] Spine on desktop, icon spine tablet, bottom tabbar phone. |
| Optional regions and sections | [INFERENCE] Caption/materials/about can move or hide if reachable. |
| Safely reorderable regions | [INFERENCE] Spine vs top/bottom nav, caption placement, materials shelf. |
| Replaceable block presentations | [INFERENCE] Gallery grid, featured hero, series strip, material cards. |
| JSX hardcoded assumptions | [REPO FACT] `ShowcaseWallBlock` hardcodes `sw-body`, spine, stagecol, caption, tabbar. |
| CSS hardcoded assumptions | [REPO FACT] `verse-showcase.css` pins spine width, grid, caption, internal scroll. |
| Responsive assumptions | [REPO FACT] 980 tablet icon spine, 599.98 phone hidden spine/bottom tabs. |
| Data-fetch coupling | [REPO FACT] Works/resources fetched inside block. |
| Break risk if moved | [INFERENCE] Caption/current-work and spine navigation need alternate slot wiring. |
| Maximum safe mutation | [INFERENCE] Alternate gallery arrangements preserving featured/gallery/material semantics. |
| Crosses another recipe | [INFERENCE] Text archive or source atlas becomes Reader/Atlas. |
| Foundations required | [RECOMMENDATION] Gallery slot adapter plus nav/caption profile contracts. |

### Collection Atlas layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] Top atlas bar, section map, worktable, source cabinet drawer/rail, ledger/detail, phone tabbar/FAB. |
| Required regions and surfaces | [REPO FACT] `board`, atlas/home, sections, sources, entry ledger, composer, setup. |
| Required information hierarchy | [INFERENCE] Atlas identity -> curator note -> section map -> keystone/pinned/worktable -> sources/ledger. |
| Required navigation capabilities | [REPO FACT] Top legend, section map, source drawer, phone tabbar/FAB. |
| Optional regions and sections | [INFERENCE] Curator note/setup/source rail can move or hide if accessible. |
| Safely reorderable regions | [INFERENCE] Source cabinet, section map, subfilters, keystone/pinned lanes. |
| Replaceable block presentations | [INFERENCE] Worktable plates, map, cabinet, ledger, keystone. |
| JSX hardcoded assumptions | [REPO FACT] `CollectionAtlasBlock` owns `view`, `region`, `sub`, `tag`, `activeEntry`, and drawer rail decision. |
| CSS hardcoded assumptions | [REPO FACT] `verse-collection-atlas.css` uses `.ca[data-bp]`, internal scroll, columns, drawer rules. |
| Responsive assumptions | [REPO FACT] 980 tablet and 599.98 phone via JS `data-bp`. |
| Data-fetch coupling | [REPO FACT] Entries/resources fetched inside block. |
| Break risk if moved | [INFERENCE] Provenance/source visibility and ledger relation can break if sources become decorative. |
| Maximum safe mutation | [INFERENCE] Rearranged atlas grammar preserving section/source/provenance slots. |
| Crosses another recipe | [INFERENCE] Removing section/source/provenance turns it into Showcase/Reader. |
| Foundations required | [RECOMMENDATION] Atlas slots for map, source cabinet, worktable, ledger, provenance. |

### Discovery Loop layout-profile table

| Requirement | Status |
| --- | --- |
| Current canonical layout | [REPO FACT] Top console/tuner, left channel rail, center mosaic/stage, right ranking rail, phone tabbar. |
| Required regions and surfaces | [REPO FACT] `feed`, loop lanes, signal mosaic, detail, compose, setup, tags/prompts/ranking explanation. |
| Required information hierarchy | [INFERENCE] Loop identity -> lanes/tuner -> signal mosaic -> transparency/ranking/tags/prompts -> detail/actions. |
| Required navigation capabilities | [REPO FACT] Tuner tabs, desktop rails, inline tablet/phone rail content, phone tabbar/FAB. |
| Optional regions and sections | [INFERENCE] Left/right rails can fold inline or drawer if ranking transparency remains reachable. |
| Safely reorderable regions | [INFERENCE] Ranking explanation, tag cloud, prompt summary, setup strip, rail actions. |
| Replaceable block presentations | [INFERENCE] Signal tiles, mosaic, lane tuner, rank card, tag cloud. |
| JSX hardcoded assumptions | [REPO FACT] `DiscoveryLoopBlock` owns `view`, `lane`, `tag`, `activeSignal`, signal emitter, keydown bridge. |
| CSS hardcoded assumptions | [REPO FACT] `verse-discovery-loop.css` pins `.dl[data-bp]`, full viewport, rails, mosaic columns, tabbar. |
| Responsive assumptions | [REPO FACT] JS `data-bp`: tablet <=980, phone <=599.98. |
| Data-fetch coupling | [REPO FACT] Signals/resources/suppressions fetched inside block. |
| Break risk if moved | [INFERENCE] Hiding ranking explanation or lane semantics breaks transparency contract. |
| Maximum safe mutation | [INFERENCE] Alternate loop grammar preserving lanes, transparency, signal actions, suppressions. |
| Crosses another recipe | [INFERENCE] Personalizing feed or removing signal transparency changes product identity. |
| Foundations required | [RECOMMENDATION] Loop slots for tuner, mosaic, transparency rail, tags/prompts, detail, suppressions. |

## 34. DIRECT QUESTIONS 1-50

1. [INFERENCE] The concrete shared shape is the recipe key plus required surfaces, blocks, live services, metadata, permissions, resources, setup tasks, and command provider.
2. [REPO FACT] Invariants are declared across `diversityCatalog.cjs`, `compiler.cjs`, recipe blocks, backend service guards, CSS, and tests.
3. [INFERENCE] Genuine invariants are recipe identity, required live primitives, routes, resources, permissions, and metadata guards. Accidental hardcoding includes CSS layout, block internal nav, and some Creator copy.
4. [REPO FACT] Compiler/validator/catalog tests prevent many invalid shapes, but validator does not fully validate recipe-slot coherence.
5. [INFERENCE] Most recipes can mutate presentation/design; Channel Hub can mutate region/nav shape; changing core live primitive semantics becomes a different recipe.
6. [REPO FACT] Current recipes cannot all render wildly different layouts safely. Channel Hub is closest; full-surface recipes are monolithic.
7. [INFERENCE] Content can survive layout changes because durable rows persist. Responsive behavior requires explicit new maps.
8. [REPO FACT] Design values can be changed per instance and survive refresh via `builder_config.designProfile`.
9. [REPO FACT] Roles express owner/admin/mod/member/guest-ish behavior in services and command filters, though exact labels vary.
10. [REPO FACT] Core permissions are mostly backend-enforced; some UI controls are frontend-gated convenience.
11. [REPO FACT] Roles can have different Command Panels today through provider role filtering.
12. [REPO FACT] Command Panel can perform durable changes for design, rooms/channels, resources, setup, moderation, access, and recipe actions.
13. [INFERENCE] Commands can be generated from manifests only for generic actions; recipe-specific commands still need providers/adapters.
14. [REPO FACT] Creator does not persist every field it presents; some behavior/look/safety UI is local or no-op.
15. [REPO FACT] Runtime honors persisted recipe/design/default-surface fields; not every Creator-local field exists at runtime.
16. [REPO FACT] Runtime knows archetype, recipe, mode, variant, starter, design tokens, default surface, region policy, capabilities, and command panel when manifest is current.
17. [REPO FACT] Yes. `variant` is used for recipe variants, CSS data attributes, and overlay variants.
18. [INFERENCE] Variant versioning is possible through recipe instance snapshots, but a first-class variant version contract is missing.
19. [REPO FACT] There is audit and payload versioning, but no complete configuration revision history or rollback primitive.
20. [REPO FACT] Disabled or hidden features can preserve server data if not deleted; no universal hidden-section contract exists.
21. [INFERENCE] Relationship contracts can change only cautiously; current system lacks member notice/acknowledgement workflow.
22. [RECOMMENDATION] Public/private, channel access, role/delegation, member rights, and support-service changes should require owner approval or notice depending impact.
23. [REPO FACT] Verse Resources are compatible with delegated administration in principle, but canManage is role/membership dependent and should be verified for owner edge cases.
24. [REPO FACT] Resource permissions can differ from general Verse permissions through resource visibility and scoped attachments.
25. [REPO FACT] Inter-Verse resource relationships exist as resource packs/import placements, not as arbitrary live cross-verse resource graphs.
26. [INFERENCE] Mode mostly selects presentation/compatibility today; it does not enforce quota/cost.
27. [REPO FACT] Real signals include member count, room/channel count, message count, resources, posts, moderation reports, signal events, support metrics, and setup/drift.
28. [REPO FACT] Rora support systems attach through support catalog/control overview, but normal runtime hydrate does not provide the attachment.
29. [REPO FACT] Some systems remain keyed by template key/verse type/archetype in places; Channel Hub account backfill paths appear to check `template_key` rather than manifest recipe.
30. [RECOMMENDATION] Foundational work: layout registry, slot contracts, revision protocol, compatibility backfill, open-client sync, accessibility constraints, and approval workflow.
31. [REPO FACT] Simultaneous config changes are not detected by CAS; payload version increments but no expected-version rejection was observed.
32. [RECOMMENDATION] Add an owner-approval request table/workflow; none was found for delegated Variant Layer changes.
33. [INFERENCE] Yes. A stale client can overwrite newer config today if its patch validates.
34. [INFERENCE] Many operations are not transactionally safe end-to-end; resource moderation has idempotent paths, but config/layout mutation does not.
35. [REPO FACT] Local Command Panel action refetches. No general open-client push/invalidation path was proven.
36. [UNKNOWN] Search/recommend/share previews/browser clients/signed URLs can retain obsolete permissions; exact purge coverage needs separate proof.
37. [UNKNOWN] Public/private transitions cannot be proven to purge all public exposure today.
38. [INFERENCE] Yes. Signed-resource access can outlive permission changes until signed URL expiry.
39. [INFERENCE] A variant switch can preserve owner overrides only if compiler carries compatible `designProfile`; no formal preservation protocol exists.
40. [REPO FACT] There are helper merge/diff pieces and payload versioning, but no reusable revision/rollback primitive for high-impact config.
41. [INFERENCE] Recovery is partial and manual/best-effort today.
42. [UNKNOWN] Safe Verse duplication/forking was not proven.
43. [UNKNOWN] Ownership transfer safety was not proven.
44. [RECOMMENDATION] Existing live verses need backfill/direct/pinned legacy classification, with 9 current self-verse rows missing recipe identity handled first.
45. [REPO FACT] Yes, rollout can be recipe by recipe because recipe keys/providers/blocks are isolated.
46. [INFERENCE] A kill switch can be implemented by leaving old compiler/runtime fallback paths, but no dedicated Variant Layer kill switch exists yet.
47. [INFERENCE] Analytics carry some canonical verse/recipe identity, especially signal systems, but not layout profile identity.
48. [INFERENCE] Mode can connect to quotas/costs after new enforcement fields are added; it does not today.
49. [RECOMMENDATION] Constrain contrast, focus rings, target sizes, font scale, motion, overflow, keyboard behavior, heading semantics, mobile maps, and raw accent colors.
50. [INFERENCE] Shared CSS/runtime/resource/moderation/visibility changes risk predefined Verse regressions most; keep Self-Verse adapters scoped.

## 35. VERIFICATION

[LIVE FACT] Read-only live aggregate probe, network-approved after sandbox failure:

- `verses`: 29
- `verse_recipe_instances`: 16
- `verse_chat_rooms`: 37
- `verse_chat_channels`: 33
- `verse_memberships`: 57
- `verse_resources`: 10
- `verse_resource_links`: 10
- `verse_owner_audit_events`: 225
- `verse_audit_events`: 43
- `verse_moderation_reports`: 0
- `rora_support_service_policies`: 1
- `rora_posts`: 2078
- `self_verse_signal_events`: 8
- `self_verse_interest_profiles`: 1
- `self_verse_target_signal_stats`: 2
- `self_verse_target_features`: 0
- `self_verse_target_feature_jobs`: 2

[REPO FACT] Focused contract tests passed:

- `builderCatalogCompilerConsistency.mjs`: 99/99
- `builderCompilePreviewContract.mjs`: 56/56
- `channelHubVariantValidation.mjs`: 56/56
- `builderSoftPresenceContract.mjs`: 209/209
- `readerCatalogCompilerContract.mjs`: 66/66
- `showcaseCatalogCompilerContract.mjs`: 63/63
- `collectionAtlasCatalogCompilerContract.mjs`: 97/97
- `discoveryLoopCatalogCompilerContract.mjs`: 99/99
- `commandRegistry.contract.mjs`: 153/153
- `resourcePacks.contract.mjs`: 31/31
- `resourcePacksContract.mjs`: 56/56
- `discoveryLoopSignalFrontendContract.mjs`: 79/79
- `selfVerseSignalFoundationContract.mjs`: 44/44
- `discoveryLoopRankingServiceContract.mjs`: 18 checks
- `selfVerseSignalServiceContract.mjs`: 58/58
- `verseResourcesContract.mjs`: 116/116
- `hybridClubResourceAdaptersContract.mjs`: 27/27
- `channelHubRuntimeContract.mjs`: 7/7
- `showcaseCommandsContract.mjs`: 45/45
- `collectionAtlasCommandsContract.mjs`: 57/57
- `discoveryLoopCommandsContract.mjs`: 88/88
- `openHoursResources.contract.mjs`: 29/29
- `hearthResources.contract.mjs`: 18/18
- `channelResources.contract.mjs`: 15/15
- `verseResourceReporting.contract.mjs`: 29/29
- `verseResourceModerationContract.mjs`: 23/23

[REPO FACT] Initial `dotenv/config` preloads for two tests failed because `dotenv/config` is not available; both tests were rerun successfully with an inline `.env` loader.

VARIANT LAYER RECON: SUFFICIENT FOR ARCHITECTURE DESIGN
