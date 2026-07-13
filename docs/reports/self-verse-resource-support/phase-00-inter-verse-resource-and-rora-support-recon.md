# Phase 00 Inter-Verse Resource And Rora Support Recon

Date: 2026-07-10  
Repo: `/home/iamnaym0ri/projects/rora`  
Branch: `main`  
Mode: recon only

## Executive Verdict

[RECOMMENDATION] Resource Core is strong enough to be the local resource substrate for Inter-Verse Exchange, but it should not be expanded directly into cross-Verse access. The decisive architecture is a separate Inter-Verse Exchange plane above Resource Core, with local-copy imports as the first safe exchange mode and remote references/subscriptions only after relationship contracts, publisher identity, provenance/rights, revocation, moderation, eventing, and support-service scoping exist.

[RECOMMENDATION] Rora Support should become an externally referenced, audited control plane for service attachments. Do not store fast-changing support state in compiled payloads, and do not give support services invisible cross-tenant service-role reach. Mandatory safety remains always-on; optional support needs owner consent plus admin approval where platform resources or public surfacing are involved.

[REPO FACT] The current Resource Core is same-Verse and local-resource-first: the resource service documents the cross-verse fence and permission evaluator, and `assertSameVerse` returns `CROSS_VERSE_FORBIDDEN` when the resource verse and context verse differ (`backend-logic/verseArch/resources/verseResourceService.js:1`, `backend-logic/verseArch/resources/verseResourceService.js:94`). The model reads resources by both `id` and `verse_id` and the routes are all verse-scoped (`backend-logic/verseArch/resources/verseResourceRoutes.js:16`).

[LIVE FACT] A read-only live aggregate probe at `2026-07-10T07:02:52.916Z` found 29 verses, 16 active recipe instances, 10 resources, 10 resource links, 2 completed resource import runs, 0 verse moderation reports/actions, 1 support policy row, 8 self-verse signal events, 1 interest profile, 2 target signal stats, 0 target features, and 2 feature jobs. The live recipe inventory covers all seven required recipes: `hybrid_club.open_hours` 4, `hybrid_club.hearth` 1, `chat_community.channel_hub` 5, `editorial_journal.reader` 3, `gallery_showcase.showcase_wall` 1, `boards_collections.collection_atlas` 1, `media_social.discovery_loop` 1.

[LIVE FACT] The live 10 resources are still all local rows. Type split: 3 file, 1 link, 6 text. Visibility split: 5 members, 4 owner_only, 1 public. Status split: 9 active, 1 deleted. Storage access mode: 3 private, 7 public. All 10 live links are `scope_type=verse`; no live channel/open_hours/hearth scoped resource links were present in the aggregate probe.

[RECOMMENDATION] Phase 0 is sufficient for architecture integration because the core truths are clear. The blockers are product architecture blockers, not recon blockers: exchange contracts, first-class support attachments, package-level moderation, rights/provenance schemas, and live event/update channels are not built yet.

## Method And Evidence

[REPO FACT] Root and branch were confirmed with `pwd` and `git branch --show-current`: `/home/iamnaym0ri/projects/rora`, branch `main`.

[REPO FACT] Dirty worktree items present before this report were user-owned and were not edited: `docs/parking3.md`, `docs/reports/discovery-loop-critical-systems-data-2026-07-10.md`, and `docs/reports/self-verse-variant-layer/`.

[DOC CLAIM] The existing Variant Layer report was read as context: `docs/reports/self-verse-variant-layer/phase-00-variant-layer-deep-system-recon.md`. Its live aggregate claims matched the new live probe for the key counts above.

[LIVE FACT] The live probe was read-only and printed only aggregate counts/tallies. The first sandboxed network attempt failed with `fetch failed`; the approved rerun succeeded. The temporary probe lived under `/tmp` and was not repo source.

[REPO FACT] Focused verification passed:

- `node backend-logic/tests/verseResourcesContract.mjs` - 116/116 passed.
- `node backend-logic/tests/verseResourcePrivateStorageContract.mjs` - 27/27 passed.
- `node backend-logic/tests/resourcePacksContract.mjs` - 56/56 passed.
- `node backend-logic/tests/resourcePackFileBackedContract.mjs` - 32/32 passed.
- `node backend-logic/tests/verseResourceModerationContract.mjs` - 23/23 passed.
- `node backend-logic/tests/hybridClubResourceAdaptersContract.mjs` - 27/27 passed.
- `node backend-logic/tests/discoveryLoopResourcePackContract.mjs` - 29/29 passed.
- `node backend-logic/tests/collectionAtlasResourcePackContract.mjs` - 24/24 passed.
- `node scripts/audits/telemetrySupportTruthContract.mjs` - 83 passed, 0 failed.
- `node rora-frontend/src/commands/__tests__/verseResources.contract.mjs` - 34 passed.
- `node rora-frontend/src/commands/__tests__/resourcePacks.contract.mjs` - 31 passed.
- `node rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs` - 29 passed.
- `node rora-frontend/src/commands/__tests__/channelResources.contract.mjs` - 15 passed.
- `node rora-frontend/src/commands/__tests__/openHoursResources.contract.mjs` - 29/29 passed.
- `node rora-frontend/src/commands/__tests__/hearthResources.contract.mjs` - 18/18 passed.

## Resource Core Map

[REPO FACT] Source of truth is `verse_resources` plus `verse_resource_links`. The SQL artifact explicitly states every resource belongs to exactly one Verse and that there is no cross-Verse, user, org, or global resource library in v1 (`backend-logic/scripts/sql/2026-06-20_verse_resources.sql:63`).

[REPO FACT] Resource Core supports `link`, `text`, `file`, `image`, and `pdf`; visibility is `owner_only`, `members`, or `public`; status is `active`, `archived`, or `deleted`; moderation status is `clean` or `removed` (`backend-logic/verseArch/resources/resourceTypeRegistry.js:11`).

[REPO FACT] File MIME policy is deliberately constrained: generic file excludes executables, HTML, and SVG; image/PDF MIME lists are explicit (`backend-logic/verseArch/resources/resourceTypeRegistry.js:30`). File size is capped at 12 MB (`backend-logic/verseArch/resources/resourceTypeRegistry.js:17`).

[REPO FACT] There is a stale comment in `resourceTypeRegistry.js`: lines 6-9 still claim file bytes are public-safe only and no signed/private URL layer exists, while the active service and storage code implement private bucket signed access (`backend-logic/verseArch/resources/resourceTypeRegistry.js:6`, `backend-logic/verseArch/resources/verseResourceService.js:8`, `backend-logic/shared/resourceStorage.js:9`). This is an audit mismatch, not a runtime blocker.

[REPO FACT] Permission is centralized. Managers are owner/cohost/mod/moderator/admin aliases, create/attach/detach are manager-only, link access can only narrow, and archived/deleted/removed resources are hidden from non-managers (`backend-logic/verseArch/resources/verseResourcePermissions.js:16`, `backend-logic/verseArch/resources/verseResourcePermissions.js:75`, `backend-logic/verseArch/resources/verseResourcePermissions.js:84`, `backend-logic/verseArch/resources/verseResourcePermissions.js:109`).

[REPO FACT] Private storage is visibility-driven. `public` files use permanent public URLs; `members` and `owner_only` files use the private bucket and are opened only through a signed URL after the service checks `canViewResource` (`backend-logic/shared/resourceStorage.js:68`, `backend-logic/verseArch/resources/verseResourceService.js:333`).

[REPO FACT] The access endpoint order is security-critical and implemented in service code: load resource inside verse, run `canViewResource`, return public URL for public/legacy file, or mint a signed URL for private file (`backend-logic/verseArch/resources/verseResourceService.js:333`, `backend-logic/verseArch/resources/verseResourceService.js:352`, `backend-logic/verseArch/resources/verseResourceService.js:383`).

[REPO FACT] Resource metadata is freeform JSON in create/update schemas, while the core columns and type vocabulary are validated (`backend-logic/verseArch/resources/verseResourceSchemas.js:54`, `backend-logic/verseArch/resources/verseResourceSchemas.js:71`). Provenance exists for pack imports but there is no immutable DB-level provenance schema yet.

## Resource Call Traces

[REPO FACT] Create trace: route `POST /verses/:id/resources` authenticates and accepts JSON or multipart upload (`backend-logic/verseArch/resources/verseResourceRoutes.js:16`). Service loads verse context, requires manager permission, validates type/content/MIME/size, chooses public/private storage by visibility, fails loudly if private storage is unavailable, inserts a local row, emits a non-fatal audit event, and optionally attaches a scope (`backend-logic/verseArch/resources/verseResourceService.js:462`).

[REPO FACT] Attach trace: `attachResource` loads verse context, requires manager permission, fetches the resource by `resourceId` plus current `verseId`, validates the scope, applies `assertSameVerse`, and writes a `verse_resource_links` row (`backend-logic/verseArch/resources/verseResourceService.js:615`, `backend-logic/verseArch/resources/verseResourceService.js:656`).

[REPO FACT] Access trace: `GET /verses/:id/resources/:resourceId/access` is authenticated (`backend-logic/verseArch/resources/verseResourceRoutes.js:19`). The service hides existence from unauthorized viewers and never mints a signed URL before `canViewResource` passes (`backend-logic/verseArch/resources/verseResourceService.js:333`).

[REPO FACT] Archive/delete trace: archive and delete are manager-only soft state changes; delete marks `status=deleted` and `deleted_at`, while storage bytes are not removed by the normal resource delete path. The storage delete helper exists for cleanup/rollback (`backend-logic/shared/resourceStorage.js:194`).

[REPO FACT] Report/moderate trace: frontend adapters report `target_type="resource"` and carry placement context separately, never as `resource_link` (`rora-frontend/src/api/resourceAdapterShared.js:59`). Backend report schema accepts `resource` and rejects `resource_link` (`backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js:9`, `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js:61`). Resource reports snapshot safe metadata only, with no raw private URL, bucket, or object key (`backend-logic/verseArch/services/verseModerationService.js:66`). Resolving a resource report fetches the resource inside the same verse and checks reporter visibility (`backend-logic/verseArch/services/verseModerationService.js:449`).

[REPO FACT] Remove/restore trace: `patchReport` accepts `resolution_action` `remove_target` or `restore_target` only for resource reports. It calls `moderateResource`, which writes `moderation_status=removed` or `clean` on the local resource row and emits a resource moderation audit event (`backend-logic/verseArch/schemas/verseModerationReportPatchSchema.js:8`, `backend-logic/verseArch/services/verseModerationService.js:833`, `backend-logic/verseArch/resources/verseResourceService.js:846`).

[REPO FACT] Pack import trace: routes are under `/verses/:id/resource-packs` and `/verses/:id/resource-imports` (`backend-logic/verseArch/resourcePacks/resourcePackRoutes.js:17`). Service requires manager permission, validates the request, checks compatibility, blocks duplicate completed imports, opens an import run before creating rows, creates local Resource Core rows via `resourceService.createResource`, attaches resolved scopes, and completes the run (`backend-logic/verseArch/resourcePacks/resourcePackService.js:340`, `backend-logic/verseArch/resourcePacks/resourcePackService.js:362`, `backend-logic/verseArch/resourcePacks/resourcePackService.js:381`, `backend-logic/verseArch/resourcePacks/resourcePackService.js:429`).

[REPO FACT] Failed pack import rollback detaches created links, soft-deletes created resource rows, deletes copied target storage objects, and marks the run `rolled_back` or `failed` (`backend-logic/verseArch/resourcePacks/resourcePackService.js:455`, `backend-logic/verseArch/resourcePacks/resourcePackService.js:603`).

## Resource Packs And Recipe Coverage

[REPO FACT] Current packs are official static code definitions. There are no `resource_packs` or `resource_pack_items` source tables in this phase (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:1`). Pack definitions are validated at module load and there is one active version per slug (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:647`, `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:657`).

[REPO FACT] The official registry covers every required recipe:

- Generic `verse-starter-kit`, any archetype/recipe (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:23`).
- `open-hours-host-kit`, `hybrid_club/open_hours`, with `verse.library`, `open_hours.main`, and active cadence placements (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:91`, `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:145`).
- `hearth-room-starter-kit`, `hybrid_club/hearth`, with `verse.library` and `hearth.main` placements (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:174`).
- `channel-hub-starter-kit`, `channel_hub`, with `verse.library` and `channel.default` placements (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:242`).
- `reader-reference-starter-kit`, `editorial_journal/reader`, library-only (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:313`).
- `showcase-wall-starter-kit`, `gallery_showcase/showcase_wall`, library-only (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:376`).
- `collection-atlas-starter-kit`, `boards_collections/collection_atlas`, library-only (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:475`).
- `discovery-loop-starter-kit`, `media_social/discovery_loop`, library-only (`backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:576`).

[REPO FACT] Placement intents are translated by a pure resolver, not stored as raw scope IDs. Formally supported intents are `verse.library`, `open_hours.main`, `open_hours.active_cadence`, `hearth.main`, `channel.default`, and `channel.named:<slug>` (`backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js:67`).

[REPO FACT] `library_only` mode collapses every item to `verse.library` and records warnings for skipped recipe placements (`backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js:167`).

[REPO FACT] Imported resources become normal local resources. Pack provenance is stamped into `metadata.provenance` with source type, pack slug/version/item key, import run ID, import time, and importing user ID (`backend-logic/verseArch/resourcePacks/resourcePackService.js:536`).

[LIVE FACT] The live DB has 2 completed import runs, both `official_resource_pack` and both `verse-starter-kit`. Eight live resources carry resource-pack provenance, all from `verse-starter-kit`.

## Recipe Adapter Matrix

[REPO FACT] Channel Hub, Open Hours, Hearth are formal Resource Core adapters. Routes exist for channel resources, Open Hours resources, Open Hours cadence resources, and Hearth resources (`backend-logic/verseArch/resources/verseResourceRoutes.js:29`, `backend-logic/verseArch/resources/verseResourceRoutes.js:35`).

[REPO FACT] The shared Hybrid Club materials shelf opens file-backed resources through `getResourceAccess`, never by reading private object metadata or cached signed URLs (`rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx:1`, `rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx:243`).

[REPO FACT] Reader, Showcase Wall, Collection Atlas, and Discovery Loop currently use the Verse Library plus recipe-local `resourceIds` in content state rather than formal per-work/per-entry/per-signal Resource Core scopes. Examples: Reader lists `scope_type=verse` and filters by work `resourceIds` (`rora-frontend/src/blocks/features/readerArchiveBlock.jsx:119`, `rora-frontend/src/blocks/features/readerArchiveBlock.jsx:366`); Showcase does the same for work materials (`rora-frontend/src/blocks/features/showcaseWallBlock.jsx:253`, `rora-frontend/src/blocks/features/showcaseWallBlock.jsx:553`); Collection Atlas does it for entry resources (`rora-frontend/src/blocks/features/collectionAtlasBlock.jsx:178`, `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx:224`); Discovery Loop does it for signal resources (`rora-frontend/src/blocks/features/discoveryLoopBlock.jsx:348`, `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx:414`).

[INFERENCE] Placement can be translated between recipe families only at an exchange-contract layer. Current Resource Core placement intents are enough for library/channel/open-hours/hearth, but not enough to map Reader work references to Showcase work materials or Discovery Loop signal resources without recipe-specific translators.

## Inter-Verse Exchange Decision

[RECOMMENDATION] Reject Option A, direct Resource Core expansion into cross-Verse reads/links. It would weaken the strongest current invariant: every resource row and link is scoped to one verse, and private file access assumes the caller is resolving a local row under a local verse permission context.

[RECOMMENDATION] Choose a hybrid architecture with a separate exchange plane above Resource Core. The exchange plane owns relationship contracts, publisher identity, package/envelope identity, consent, provenance, rights, revocation, moderation state, subscription state, and event notifications. Resource Core remains the local durable resource store and access gate.

[RECOMMENDATION] The safest first real inter-Verse communication is local-copy exchange: destination previews a typed exchange package, accepts it, and creates local resources/links through Resource Core with immutable provenance. This matches current pack import safety and survives source deletion.

[RECOMMENDATION] Remote references and subscriptions are unsafe until the exchange plane can enforce signed relationship access, source-owner revocation semantics, destination-owner consent, pack/package moderation, rights propagation, publisher verification, service identity, and update notifications. Marketplace is unsafe until immutable versions, licensing, entitlements, billing/refunds, malware/media scanning, review workflows, publisher reputation, and admin suspension exist.

## Support Catalog And Control Plane

[REPO FACT] The support catalog is a code catalog consumed by control overview, the admin portal, and preview. It defines service id, status, mode, interactions, authority, permission scopes, backing file, limitations, failure modes, and active-state predicates (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:1`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:734`).

[REPO FACT] There are 16 service ids: platform safety floor, policy enforcement, content delivery, moderation pipeline, abuse review, search index, recommendation engine, telemetry health, media embedding, spec upgrades, scale health support, admin intervention, analytics insights, monetization ads, federation feed, and identity verification (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:186`).

[REPO FACT] Active or partial real surfaces today include content delivery, admin intervention, moderation hooks/reporting, policy enforcement/admin actions, telemetry/control overview counts, support-service admin policy overlay, and some discovery/recommendation governance flags (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:190`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:243`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:280`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:440`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:560`).

[REPO FACT] Placeholder/future/unavailable catalog entries include media embedding pipeline, scale health support, analytics insights, and monetization ads (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:473`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:534`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:586`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:616`).

[REPO FACT] Search index, recommendation engine, and federation feed claim backing file `backend-logic/roraArch/services/discoveryService.js`, but the repo has `recommendationService.js`, `recommendationConfig.js`, and no `discoveryService.js` under that path. Treat this as an audit mismatch requiring catalog cleanup, not proof the governance predicates are unused (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:361`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:399`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:652`).

[REPO FACT] Durable support storage currently exists only for global admin policy overlays in `rora_support_service_policies`. The support policy store reads/writes that table and falls back to cache/defaults on read failure (`backend-logic/verseArch/controlPlane/supportPolicyStore.js:1`, `backend-logic/verseArch/controlPlane/supportPolicyStore.js:62`, `backend-logic/verseArch/controlPlane/supportPolicyStore.js:137`).

[DOC CLAIM] Generated database schema lists `rora_support_service_policies` columns as `service_id`, `platform_enabled`, `note`, `policy`, `updated_by`, `updated_at`, and `created_at` (`Rora Vault/00 Generated/database-schema.md:1211`).

[LIVE FACT] The live DB has 1 support policy row: service id `federation_feed`, `platform_enabled=true`.

[REPO FACT] `buildVerseSupportAttachment` is computed from the catalog, verse governance, and admin policy. It returns per-service `attached`, `state`, `rationale`, admin policy, and counts; it is not a durable per-verse attachment record (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:780`).

[REPO FACT] Preview payload includes `supportAttachment` (`backend-logic/verseArch/verseService.js:431`). Owner control overview also includes `supportAttachment` after applying admin policy (`backend-logic/verseArch/controlPlane/controlOverviewService.js:538`).

[REPO FACT] Normal runtime hydrate is `POST /verses/enter/:verseId` (`backend-logic/verseArch/verseController.js:190`). The response returns compiled payload plus owner id, member count, governance, rooms, and members, with no `supportAttachment` field (`backend-logic/verseArch/verseService.js:7227`).

[INFERENCE] Support attachment is absent from normal runtime hydrate because current runtime support surfaces are recipe `supportState`/manifest shaped, while the service catalog attachment was added for preview/control overview. This avoids shipping fast-changing admin policy through compiled payload, but it means normal self-verse blocks cannot rely on `useVerseSupportAttachment` unless the payload source is preview/control overview (`rora-frontend/src/verseContext.js:199`).

## Admin And Owner Controls

[REPO FACT] Admin support-services routes are mounted under `/admin/support-services`. Every route asserts admin-tier permissions, list/detail reads are audited, and patch writes record before/after audit payloads (`backend-logic/moderationArch/privilege/router/supportServicesRouter.js:1`, `backend-logic/moderationArch/privilege/router/supportServicesRouter.js:34`, `backend-logic/moderationArch/privilege/router/supportServicesRouter.js:98`). The privileges are `view_support_services` and `patch_support_service_policy`, both admin tier (`backend-logic/moderationArch/privilege/privilegePolicyGate.js:141`).

[REPO FACT] The admin portal support-services screen lists catalog state, implementation status, attached counts, mode, authority, permission scopes, backing file, limitations, failure modes, policy store status, and lets admins update only `platformEnabled` and a note (`rora-admin-portal/src/screens/SupportServicesScreen.jsx:172`, `rora-admin-portal/src/screens/SupportServicesScreen.jsx:293`, `rora-admin-portal/src/screens/SupportServicesScreen.jsx:325`).

[REPO FACT] Owner Command Panel support commands exist for recipe support status, but they summarize recipe `supportState`/manifest or live recipe context, not the Rora support-service attachment catalog (`rora-frontend/src/commands/providers/channelHubCommands.js:361`, `rora-frontend/src/commands/providers/openHoursCommands.js:269`, `rora-frontend/src/commands/providers/hearthCommands.js:216`, `rora-frontend/src/blocks/features/actionSheetBlock.jsx:1724`).

[RECOMMENDATION] Owner controls should show a stable service attachment/status surface sourced from an external support endpoint. Owner-mutated support should be limited to governance/consent fields; admin/platform approval should remain required for public discovery, federation, identity verification thresholds, scale escalation, and any service with cross-verse or privileged platform effects.

## Moderation And Appeals

[REPO FACT] Moderation hooks are write-time and read-time integration points. They gate self-verse internal moderation through verse governance: predefined verses always moderate, self-verses use `moderation.roraAssist`; when assist is off, the platform floor still runs (`backend-logic/moderationArch/moderationHooks.js:78`, `backend-logic/moderationArch/moderationHooks.js:122`).

[REPO FACT] The generic decision service performs synchronous hard-policy, text-pattern, and rate/abuse checks, then sets clean/flagged/quarantined/removed visibility. Expensive media scanning is queue-ready but currently a placeholder (`backend-logic/moderationArch/moderation/decisionService.js:1`, `backend-logic/moderationArch/moderation/decisionService.js:45`, `backend-logic/moderationArch/moderation/asyncMediaReview.js:1`).

[REPO FACT] Generic subject normalization includes main posts, verse posts, comments, main DMs, verse DMs, verse chat messages, user profiles, verse profiles, and seed assets. It does not include Resource Core resources or packs as generic moderation subjects (`backend-logic/moderationArch/moderation/subjectNormalizer.js:1`, `backend-logic/moderationArch/moderation/subjectNormalizer.js:138`, `backend-logic/moderationArch/moderation/subjectNormalizer.js:205`).

[REPO FACT] Self-Verse moderation routes support report creation, report lists, report patching, owner audit reads, analytics summary, and channel analytics. Report creation is member-authenticated and rate-limited; report list/patch is owner/mod; audit is owner-only (`backend-logic/verseArch/moderationRoutes.js:69`).

[REPO FACT] Verse moderation report targets include `message`, `channel`, `user`, `verse`, `post`, and `resource`; not pack/package (`backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js:61`).

[INFERENCE] Current moderation can target local resources but not packs as packages. An exchange plane needs package/envelope moderation state so a bad exchange can be quarantined as a unit, separate from per-resource `moderation_status`.

[REPO FACT] Generic appeals operate on `moderation_subject_state` and require the subject to be soft-hidden, quarantined, or removed, owned by the appellant, and past the cooling-off period (`backend-logic/moderationArch/appeals/appealService.js:1`, `backend-logic/moderationArch/appeals/appealService.js:48`). Because Resource Core resource moderation writes `verse_resources.moderation_status` through the verse moderation service, Resource Core resources are not obviously integrated into the generic appeal path.

[RECOMMENDATION] Before claiming full Self-Verse appeal coverage, integrate Resource Core and exchange-package decisions with a subject-state or equivalent appealable state model, or explicitly document that resource/package moderation is owner/mod appeal handled outside generic appeals.

## Analytics, Signals, And Scale

[REPO FACT] Verse analytics reads tables directly and returns per-metric `available` flags. Message counts join through rooms/channels because `verse_chat_messages` has no `verse_id` (`backend-logic/verseArch/services/verseAnalyticsService.js:1`, `backend-logic/verseArch/services/verseAnalyticsService.js:71`, `backend-logic/verseArch/services/verseAnalyticsService.js:195`).

[REPO FACT] Analytics instance context keys self-verses by `v:<verseId>` and never by shared template key. It is pure and used by analytics/support/moderation/activity truth boundaries (`backend-logic/roraArch/services/analyticsInstanceContext.js:1`, `backend-logic/roraArch/services/analyticsInstanceContext.js:147`).

[REPO FACT] Self-Verse signals are generic but currently only support the Discovery Loop recipe. Signals are keyed by verse id, recipe key, viewer identity, and target; client-sent weights/profiles are dropped, report events are safety-only, and removed/quarantined/inaccessible targets do not update positive profiles (`backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js:1`, `backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js:8`, `backend-logic/verseArch/selfVerseSignals/selfVerseSignalService.js:79`).

[REPO FACT] Self-Verse media features are instance-native and currently generate post-target features only. Resource target feature generation is explicitly deferred because private-storage resources need signed URL/access semantics that are not designed for extraction (`backend-logic/verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js:1`, `backend-logic/verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js:67`).

[INFERENCE] There is no common Verse event bus for support/analytics/exchange. Analytics and support mostly read tables directly or compute from governance/policy. Scale health support is cataloged as future, so sudden traffic detection, automatic support attachment during spikes, and Scale Profile recommendation from live signals are not production capabilities today.

## Support Data Access And Failure Isolation

[REPO FACT] Current support calculations use ordinary service code and global Supabase access patterns, not scoped service identities. The catalog lists conceptual permission scopes, but those scopes are not enforced as separate runtime credentials (`backend-logic/verseArch/controlPlane/roraSupportCatalog.js:734`).

[INFERENCE] Support services are not yet least-privileged in the strong architectural sense. They are bounded by code paths and verse-scoped queries in many places, but there is no service-token-per-verse contract preventing accidental cross-verse access.

[REPO FACT] Support policy store read failure degrades to emergency cache or catalog defaults and reports store status; support counts report unavailable rather than fake zero if `verses` cannot be read (`backend-logic/verseArch/controlPlane/supportPolicyStore.js:80`, `backend-logic/verseArch/controlPlane/supportCountsService.js:8`).

[INFERENCE] Most failed support-service reads should degrade status surfaces rather than break runtime, because normal runtime hydrate does not depend on the support catalog. Mandatory content delivery and policy enforcement failures remain platform-level operational risk.

[RECOMMENDATION] Build support attachments as auditable external records with per-service scope, consent source, admin policy, last-health, degraded state, and revocation/detach semantics. Keep runtime support state fresh through a dedicated endpoint or realtime invalidation, not compiled payload.

## Variant Layer Integration

[RECOMMENDATION] Variant Presets may select default resource posture and default support posture, but should not grant access. Access belongs to Resource Core permissions and exchange relationship contracts. Layout Profiles may reposition shelves/drawers, but must not alter resource visibility, signed access, support authority, or reportability.

[RECOMMENDATION] Store support attachments and exchange permissions outside compiled payload. Compiled payload may carry stable capability declarations and layout slots; live support health, admin policy, import runs, relationship grants, revocation status, and signed access must be fetched fresh.

[RECOMMENDATION] Configuration revisions should audit durable owner/admin changes: exchange relationship accepted/revoked, publisher delegated, pack imported, support service requested/approved/suspended, and variant preset/layout profile changes. Fast-changing health and counters belong in event/audit streams, not config revisions.

[RECOMMENDATION] Active clients should learn support/exchange changes through a lightweight version/ETag on runtime context plus targeted invalidation events: resource changed, support policy changed, exchange relationship changed, import completed/failed, and moderation state changed.

[RECOMMENDATION] Analytics dimensions must include verse id, recipe key, recipe instance id, variant preset, layout profile, relationship contract id/source, exchange mode, support service id/state, scale profile, and viewer role. Never group self-verses by shared template key.

## Layout Reuse

[RECOMMENDATION] Reusable behavior should be headless: resource open/access, attach/detach, report, import preview, support-status read, analytics read, and error/degraded states can be shared. Presentation, density, placement, labels, affordance priority, and empty states must remain recipe/layout-specific.

[RECOMMENDATION] Components that can be reused safely: Resource Library data hooks, signed-access opener, report payload builder, import preview state machine, support-status sheet behavior, and attachable-library partition logic.

[RECOMMENDATION] Components that would weaken recipe design if visually shared wholesale: Reader reference shelf, Showcase materials shelf, Collection Atlas source cabinet, Discovery Loop reference shelf, Hearth materials shelf, and Open Hours cadence materials. They should share behavior, not visual composition.

[RECOMMENDATION] Semantic slots that must remain reachable in every layout: `verse.library`, channel materials, Open Hours main materials, Open Hours active cadence materials, Hearth main materials, Reader work references, Showcase work materials, Collection Atlas entry/source cabinet materials, Discovery Loop signal resources, support status, moderation/report affordance, and owner resource management entry point.

## Direct Questions

1. [REPO FACT] Yes. Resource Core is same-Verse and local-resource-first today.
2. [REPO FACT] `verseResourceService`, `verseResourceModel`, `verseResourcePermissions`, `resourcePackService`, adapter routes, and verse moderation resource resolution enforce same-Verse ownership.
3. [REPO FACT] No supported current path reads or links a resource from another Verse. Model/service fetches are verse-scoped.
4. [REPO FACT] Imported packs are copied into destination-local Resource Core rows, not remotely referenced.
5. [REPO FACT] Completed pack import is idempotent per target verse, slug, and version.
6. [REPO FACT] Pack version upgrade is not built. Registry carries one active version per slug.
7. [INFERENCE] A resource can have metadata changed by manager update because metadata is freeform; there is no immutable DB-level provenance constraint.
8. [REPO FACT] Core type/content fields are validated; metadata schema is not strongly validated beyond being an object.
9. [INFERENCE] Resources can carry provenance in metadata today, but immutable provenance needs schema/DB enforcement.
10. [REPO FACT] DB column `checksum` exists, and pack asset metadata can include SHA-256, but live resources showed `withChecksum=0`.
11. [INFERENCE] Source pack definition changes do not update existing local copies. Existing imports retain stamped slug/version/item provenance.
12. [REPO FACT] Formally supported placements are `verse.library`, `channel.default/named`, `open_hours.main`, `open_hours.active_cadence`, and `hearth.main`.
13. [REPO FACT] Reader, Showcase Wall, Collection Atlas, and Discovery Loop lack formal Resource Core adapter scopes beyond Verse Library.
14. [INFERENCE] Placement can be translated only by a future exchange/recipe translator layer, not by current Resource Core alone.
15. [REPO FACT] Yes. Pack preview resolves compatibility, placements, warnings, assets, and duplicate import state before creating rows.
16. [REPO FACT] No. Source owners cannot publish packs today; packs are official static code.
17. [REPO FACT] No first-class cross-Verse request workflow exists. A manager can import official packs into their own Verse.
18. [REPO FACT] No. A source cannot revoke a published item because there is no published user/source item model.
19. [REPO FACT] Yes for current local copies. Destination resources survive source deletion because there is no source Verse reference.
20. [RECOMMENDATION] Not safely with current signed access. Remote references need an exchange access broker and relationship contracts before signed access can cross tenants.
21. [REPO FACT] Current moderation targets resources, not packs/packages.
22. [REPO FACT] No. A removed source cannot invalidate destination copies in the current local-copy model.
23. [INFERENCE] Rights/licenses can be represented only as freeform metadata today; no validated rights/license contract exists.
24. [INFERENCE] Not safely as a product feature today. Manager roles can manage local resources, but publisher delegation needs scoped authority and audit.
25. [RECOMMENDATION] The safest first form is local-copy exchange with preview, owner acceptance, local rows, and immutable provenance.
26. [RECOMMENDATION] Yes. The local-copy safety rule should remain the default and fallback.
27. [RECOMMENDATION] Subscriptions require relationship contracts, event stream/versioning, package identity, revocation, rights, moderation, and support-service scoping.
28. [RECOMMENDATION] Marketplace requires publisher identity, immutable versions, licenses, entitlements, billing, review, scanning, takedown, analytics, and admin suspension.
29. [RECOMMENDATION] Unsafe now: direct cross-Verse linking, live remote signed file access, auto-sync subscriptions, user marketplace publishing, and public discovery of private resources.
30. [RECOMMENDATION] Yes. Inter-Verse Exchange should be a separate layer above Resource Core.
31. [REPO FACT] Real work today: content delivery, admin intervention, policy enforcement/admin actions, moderation hooks/reporting, support policy overlay, telemetry/control overview counts, identity/recommendation/discovery governance predicates.
32. [REPO FACT] Labels/placeholders/future: media embedding, scale health support, analytics insights, monetization ads; search/recommend/federation are partial and include a backing-file mismatch.
33. [REPO FACT] No durable per-Verse support attachment exists. `supportAttachment` is computed.
34. [INFERENCE] Runtime hydrate omits support attachment because current runtime uses recipe supportState/manifest fields and the catalog attachment is preview/control-overview only.
35. [REPO FACT] Owners can configure governance fields and recipe support/status surfaces, but not first-class service attachments from the normal runtime.
36. [REPO FACT] Admins can patch global service policy overlays, not attach/suspend per-Verse service instances.
37. [REPO FACT] Yes for admin support actions and owner resource/moderation events; support policy reads/writes are audited in privilege routes.
38. [REPO FACT] Partially. Write hooks consume content writes where integrated; media scanning is placeholder; Resource Core resources use report-driven moderation.
39. [REPO FACT] Generic moderation inspects posts, comments, DMs, verse chat, profiles, seed assets; verse moderation also inspects local resource reports.
40. [REPO FACT] Owners can configure `moderation.roraAssist`; platform floor remains.
41. [REPO FACT] No. Owners cannot disable mandatory safety/policy enforcement.
42. [REPO FACT] Partially. Owner/mod report lists, owner audit, and control overview expose moderation state; not all generic decisions are guaranteed to be owner-surfaced.
43. [INFERENCE] Generic appeals can work for Self-Verse subjects that enter `moderation_subject_state`; Resource Core resource moderation is not integrated into generic appeals.
44. [REPO FACT] No common Verse event/data pipeline exists for all support/exchange/analytics state.
45. [REPO FACT] Analytics query tables directly.
46. [REPO FACT] Analytics are instance-native where repaired; self-verses key by verse id/scope, not shared template key.
47. [REPO FACT] No production scale-spike detector was found. Scale health support is future.
48. [INFERENCE] Rora can detect some read/count failures and degraded support store state, but not broad operational failure without owner reports.
49. [REPO FACT] No. Scale Profile recommendation from real signals is not implemented.
50. [REPO FACT] No. Automatic support attachment during spikes is not implemented.
51. [RECOMMENDATION] Owner consent is required for indexing, recommendation, federation, optional analytics, media embedding, scale support, marketplace/exchange publishing, and any non-mandatory support data processing.
52. [REPO FACT] Mandatory access regardless of consent: platform safety floor, policy enforcement, required admin intervention, baseline content delivery, and legally/security required audit.
53. [INFERENCE] Not yet in the strong service-identity sense. Catalog scopes are descriptive, not separate enforced credentials.
54. [INFERENCE] Verse-scoped code reduces accidental access, but service-role/global Supabase patterns mean strong cross-Verse least privilege is not guaranteed.
55. [REPO FACT] Support catalog/policy read failures degrade to cache/defaults/unavailable states; normal runtime does not depend on supportAttachment.
56. [INFERENCE] Optional support can be detached conceptually without damaging local Verse data if modeled externally; current per-Verse detach is not built.
57. [INFERENCE] Some actions have rollback paths, such as import rollback and appeal overturn; broad support-service action rollback is not generalized.
58. [RECOMMENDATION] Paid-tier candidates: media embedding, analytics insights, scale health support, advanced discovery/recommendation/federation, marketplace publishing, and enhanced operations.
59. [RECOMMENDATION] Free safety floor: platform safety floor, policy enforcement, abuse reporting/review minimums, admin intervention, legal/security audit, and safe content delivery.
60. [RECOMMENDATION] Before truthful active support claims: durable per-Verse attachments, service identities, consent/audit, health telemetry, eventing, incident workflows, moderation/appeal coverage, and admin/owner control surfaces.
61. [RECOMMENDATION] Reference support attachment externally; do not store mutable service state in compiled Verse configuration.
62. [RECOMMENDATION] Yes. Resource-exchange permissions should live in relationship contracts.
63. [RECOMMENDATION] Variant Presets may select defaults, but not grant access or platform authority.
64. [RECOMMENDATION] Yes. Layout Profiles can reposition resources without changing access if access remains Resource Core/exchange-contract owned.
65. [RECOMMENDATION] Yes. Optional shelves can become `shelved_preserved` if resource access and report paths stay reachable.
66. [RECOMMENDATION] Owner Command Panel controls: resource library, import preview/history, exchange relationships, publisher delegation, support status, support requests, consent toggles, audit/history, moderation report queues.
67. [RECOMMENDATION] Rora approval required for discovery indexing, recommendation/federation, marketplace publishing, paid scale/media services, identity verification thresholds, and any service that processes cross-verse/public data.
68. [RECOMMENDATION] Owner approval required for imports, subscriptions, publishing, optional support, analytics/media processing, layout moves that hide optional shelves, and support-service consent.
69. [RECOMMENDATION] Scale Profile should consume support telemetry as read-only signals with verse/recipe/variant/layout dimensions and explicit confidence/availability flags.
70. [RECOMMENDATION] Runtime hydrate should include stable capability/support summaries and revision ids, not signed URLs, admin notes, full policy internals, or rapidly changing counters.
71. [RECOMMENDATION] Fast-changing state: health, traffic, incidents, import progress, relationship revocation, support policy overlay, moderation decisions, signed access URLs, and analytics counters.
72. [RECOMMENDATION] Config revisions should audit owner/admin intent changes; events/audit logs should record operational state transitions.
73. [RECOMMENDATION] Active clients should receive invalidation/revision events and refetch support/exchange/resource scopes.
74. [RECOMMENDATION] Analytics dimensions: verse id, recipe key, recipe instance, variant preset, layout profile, relationship/exchange id, exchange mode, support service/state, scale profile, viewer role.
75. [RECOMMENDATION] Variant Layer phases must account for external support attachments, exchange relationship contracts, layout-safe resource slots, and runtime revision invalidation.
76. [RECOMMENDATION] Naturally reusable: access opener, report builder, resource CRUD hooks, import preview state, support-status read model, telemetry availability rows.
77. [RECOMMENDATION] Shared visual components would weaken Reader, Showcase, Collection, Discovery, Hearth, and Open Hours if they flatten recipe-specific surfaces.
78. [RECOMMENDATION] Headless primitives: resource list/open/report/attach/detach/import, support status, analytics summary, invalidation, and audit display adapters.
79. [RECOMMENDATION] Dedicated adapters required for Channel Hub, Open Hours cadence, Hearth, Reader works, Showcase works, Collection Atlas entries, Discovery Loop signals.
80. [RECOMMENDATION] Yes. Drawers/overlays can share behavior without sharing visual design.
81. [RECOMMENDATION] Yes, if keyed state and data cache live above layout placement and access is refetched only when scope/revision changes.
82. [RECOMMENDATION] Required slots: Verse Library, recipe materials/reference/source shelves, report controls, support status, owner manage resources, exchange import/history.
83. [RECOMMENDATION] Shelve-preserved candidates: optional reference rails, secondary materials shelves, support detail drawers, import history panels, non-primary source cabinets.
84. [RECOMMENDATION] Claude Design should specify semantic slots, behavior contracts, density/priority, and allowed presentation ranges, not shared component markup.
85. [RECOMMENDATION] The contract is: access and behavior are headless/stable; visual layout is recipe-owned; reuse cannot alter approved semantic slot reachability, hierarchy, copy, density, or access/report affordances.

## Reusable Foundations

[REPO FACT] Strong reusable foundations already exist: same-Verse Resource Core, permission evaluator, signed private file access, resource report/moderation flow, local-copy pack import with provenance/run ledger, placement intent resolver, official starter packs for all target recipes, admin support policy overlay, owner control overview attachment computation, instance-native analytics context, and Discovery Loop signal/feature foundations.

## Foundational Blockers

[RECOMMENDATION] Before implementation of full exchange/support architecture, resolve these blockers:

- Immutable exchange envelope/package schema separate from Resource Core rows.
- Durable per-Verse support attachment records with consent and service identity.
- Validated provenance/rights/license schema and immutable import provenance.
- Package-level moderation, quarantine, takedown, and appeal semantics.
- Relationship contracts for source/destination owners and delegated publishers.
- Eventing/revision invalidation for resources, support, exchange, and moderation.
- Admin and owner surfaces for exchange requests, support consent, service suspension, and audit.
- Least-privilege support service access model.
- Catalog cleanup for stale/missing backing-file claims.
- Marketplace foundations before any user-published paid/free packs.

## Final Architecture Decision

[RECOMMENDATION] Preserve Resource Core as local resource ownership and access enforcement. Build Inter-Verse Exchange as a separate relationship and package plane that may create local Resource Core rows, and later may broker remote references/subscriptions only through explicit contracts. Build Rora Support as a separate audited attachment/control plane, with mandatory floor services and optional owner-consented services, never as an invisible cross-tenant superuser.

RESOURCE + SUPPORT RECON: SUFFICIENT FOR ARCHITECTURE INTEGRATION
