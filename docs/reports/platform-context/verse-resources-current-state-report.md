# Verse Resources Current State Report

Date: 2026-06-20
Scope: context gathering only, per `docs/parkingLot.md`
Report path: `docs/reports/platform-context/verse-resources-current-state-report.md`

No code implementation, database migration, production write probe, or schema mutation was performed.

## 1. Verdict

**CONTEXT READY** for a Verse Resources design pass.

The repo has enough evidence to design a resource system without first changing code. The important conclusion is that there is no existing generic Verse Resource core. There are many resource-like systems, but they are either recipe primitives, social content systems, storage helpers, channel/pin adapters, collection/bookmark layers, share resolvers, or platform services.

Context caveat: this pass used checked-in repository evidence and prior reports only. It did not introspect production schema directly, because the brief prohibited production write probes and did not require live reads.

## 2. Executive Summary

- There is no `verse_resources` table, route family, frontend resource provider, or shared resource moderation subject.
- The strongest current resource-like primitives are `verse_hearth_drops`, `verse_hearth_pins`, `verse_channel_pins`, `verse_boards`, `verse_board_items`, chat attachments, account profile links/media, public share descriptors, and saved-content snapshots.
- Prompt Engine, Ambient Room State, Presence Trace, Hearth GA, and Open Hours are clean instance-native recipe primitives. They should not be collapsed into resources, but several should be able to link to or pin resources.
- Channel Hub has a natural resources insertion point: room/channel-scoped resources, a Command Panel group/provider, and optional promotion from chat attachment or pinned channel note.
- Verse Studio currently exposes support systems/capabilities at launch, but does not create or manage uploaded/link/document resources.
- The recommended architecture is **hybrid**: add a first-class `verse_resources` core for reusable verse-owned files/links/docs/assets, plus adapter/link tables or typed associations into recipes, channels, boards, prompts, cadences, moderation, analytics, search, and share surfaces.

## 3. Repo Scope Inspected

Backend areas inspected:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/promptEngine/*`
- `backend-logic/verseArch/ambientRoomState/*`
- `backend-logic/verseArch/presenceTrace/*`
- `backend-logic/verseArch/hearthGA/*`
- `backend-logic/verseArch/hearthCore/*`
- `backend-logic/verseArch/openHoursCadence/*`
- `backend-logic/verseArch/openHoursGA/*`
- `backend-logic/verseArch/controlPlane/*`
- `backend-logic/verseArch/templateCompiler/*`
- `backend-logic/moderationArch/*`
- `backend-logic/roraArch/services/*`
- `backend-logic/roraArch/models/*`
- `backend-logic/shareArch/*`
- `backend-logic/shared/mediaUpload.js`
- `backend-logic/shared/storageUrl.js`
- `backend-logic/middlewares/multer.js`
- `backend-logic/scripts/sql/*`

Frontend areas inspected:

- `rora-frontend/src/commands/*`
- `rora-frontend/src/commands/providers/*`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/blocks/features/usePromptEngine.js`
- `rora-frontend/src/blocks/features/useHearthCore.js`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/channelHubAccount/*`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/verseBuilderCatalog.js`
- Aesthetic/profile/boards/saved surfaces under `rora-frontend/src/verses/aestheticPhone/*`, `rora-frontend/src/main/*`, and grunge board blocks by targeted search.

SQL/reports inspected:

- `backend-logic/scripts/sql/2026-06-15_verse_prompt_engine.sql`
- `backend-logic/scripts/sql/2026-06-15_verse_ambient_trace.sql`
- `backend-logic/scripts/sql/2026-06-16_hearth_ga_pins_drops.sql`
- `backend-logic/scripts/sql/2026-06-16_open_hours_cadence.sql`
- Open Hours GA report evidence for direct-production tables not represented by a migration file.

## 4. Current Resource-Like Inventory

Classification key:

- **A**: Should become Verse Resource core.
- **B**: Should attach/link to Verse Resources.
- **C**: Should remain recipe-specific.
- **D**: Should remain separate platform system.
- **E**: Unclear or needs product decision.

| Object family | Current storage / surface | Classification | Finding |
| --- | --- | --- | --- |
| Generic Verse Resources | None found | A target, not existing | No `verse_resources` model exists. |
| `rora_posts` / verse posts | `rora_posts`, feed/profile/post focus/share | B | Social content should link to resources, not become the resource core. |
| Post media | `rora_posts.media`, Supabase public URLs | B | Media is inline post content today. Future resource upload can reuse storage patterns but needs its own lifecycle. |
| Chat attachments | `verse_chat_messages.media_url/media_type`, multipart `/verses/chat/send` | B | Good source for "promote attachment to resource"; currently inline message data. |
| DM attachments | `dm_messages`, multipart `/verses/dm/message` | D/B | Separate private messaging system; resources may be shared into it later. |
| Channel rooms | `verse_chat_rooms` | D/B | Containers/navigation, not resources. Resources can attach to a room. |
| Channel channels | `verse_chat_channels` | D/B | Containers with read/write policy. Resources can attach to a channel and inherit policy. |
| Channel pins | `verse_channel_pins` | B | Pin adapter should be able to point to resources later. Today note/message pins only. |
| Channel Hub account links/media | `verse_sub_accounts.profiledata.links/pfp/banner` | D/B | Profile data, not reusable verse resources. Can link to resource/media later. |
| Boards | `verse_boards` | B/E | Collection UI should be able to collect resources, but current boards are legacy `verse_type`/subaccount scoped and post-only. |
| Board items | `verse_board_items` | B | Can become collection-resource associations, but current rows only point at posts. |
| Main saved content | `saved_content` | D/B | User bookmark/snapshot layer. It should support saving resources but remain separate. |
| Public share links | `shareArch` for post, verse-post, board, profile, tracker | D/B | Canonical resolver and public payload builder, not resource storage. Add `resource` type later if needed. |
| Prompt | `verse_prompts` | C/B | Recipe primitive. Can attach resources as context/materials, but should not become resource core. |
| Prompt response | `verse_prompt_responses` | C/B | Recipe/user response primitive. Can be linked/promoted, not generic resource. |
| Prompt reactions | `verse_prompt_response_reactions` | C/D | Interaction primitive. Keep separate. |
| Ambient state | `verse_ambient_state` | C/D | Room state/config, latest-wins. Not a resource. |
| Presence trace | `verse_presence_traces` | C | Ephemeral/soft presence event. Keep recipe-specific. |
| Hearth drop | `verse_hearth_drops` | B/C | Closest current "small shared object" but intentionally note/link-only and Hearth-specific. |
| Hearth pin | `verse_hearth_pins` | B/C | Recipe pin adapter over prompt response, trace, drop. Add resource target later. |
| Cadence | `verse_cadences` | C | Scheduler/ritual config. Can attach resources as ritual materials. |
| Cadence run | `verse_cadence_runs` | C | Scheduler audit/idempotency state. Not a resource. |
| Open Hours archive | Derived from cadence-linked prompts/responses | C/B | Read model over rituals, not persisted resource. Can expose resource links per ritual. |
| Featured Open Hours response | `verse_open_hours_featured_responses` | C/B | Spotlight wrapper around prompt response. Can link or pin resources later. |
| Open Hours streak | `verse_open_hours_streaks` | C | Participation state. Not a resource. |
| Moderation reports/actions | `verse_moderation_reports`, `verse_moderation_actions` | D | Platform/owner moderation system. Must gain resource target support. |
| Owner audit events | `verse_owner_audit_events` | D | Audit/event sink. Resources should emit into it, not replace it. |
| Analytics summary | live counts from existing tables | D | Read model. Resource events/views need integration. |
| Search/discovery | Verse Hub, recommendation service, aesthetic search history/embeddings | D/B | Platform discovery/search. Resource indexing should integrate later. |
| Seed assets | seed asset models and moderation subject | D/E | Platform/imported media corpus. Avoid naming collision with user resources. |
| Supabase storage helper | `uploadToBucket`, public URLs | D/B | Storage utility. Resource storage needs lifecycle/visibility on top. |

No existing family is safe to simply rename as "Verse Resource core".

## 5. Database / Schema Map

Important checked-in schema:

- `verse_prompts`: `verse_id`, optional `recipe_instance_id`, text, response shape/options, status, open/close times, optional `cadence_id`, creator, timestamps.
- `verse_prompt_responses`: prompt response value JSON, one row per prompt/subaccount, status `visible/hidden/deleted`.
- `verse_prompt_response_reactions`: reaction rows over prompt responses.
- `verse_ambient_state`: latest-wins `(verse_id, kind)` mood/theme row.
- `verse_presence_traces`: member-authored traces with kind, note, surface ref, visibility/expiry.
- `verse_hearth_drops`: Hearth note/link rows with status.
- `verse_hearth_pins`: active/removed pin rows targeting `prompt_response`, `presence_trace`, or `hearth_drop`.
- `verse_cadences`: Open Hours schedule/config rows.
- `verse_cadence_runs`: run-log/idempotency rows.

Important model-discovered tables:

- `verses`, `verse_memberships`, `verse_sub_accounts`, `sub_accounts`
- `rora_posts`, `rora_post_likes`, `rora_comments`, `rora_post_shares`
- `verse_chat_rooms`, `verse_chat_channels`, `verse_chat_messages`, `verse_chat_channel_reads`, `verse_channel_pins`, `verse_channel_access_requests`
- `dm_threads`, `dm_members`, `dm_messages`
- `verse_boards`, `verse_board_items`
- `saved_content`
- `verse_moderation_reports`, `verse_moderation_actions`
- `verse_owner_audit_events`
- `verse_feed_events`, `verse_search_history`, `verse_embedding_jobs`, `verse_feed_post_features`

Open Hours GA has direct-production table evidence from existing reports:

- `verse_open_hours_featured_responses`
- `verse_open_hours_streaks`

No checked-in generic resource schema found:

- No `verse_resources`.
- No `verse_resource_links`.
- No `resource` moderation subject.
- No resource-scoped analytics/events table.
- No resource-scoped storage metadata table.

Schema risk: `verse_boards` remains `verse_type` and `subaccount_id` scoped, not cleanly `verse_id` scoped. That is a major migration/adaptation risk if boards are expected to collect resources across self-verse instances.

## 6. API / Service Map

Current major backend surfaces:

- Builder/creator: `/verses/builder/catalog`, `/verses/builder/compile-preview`, `/verses/create`.
- Admin/control: `/verses/:id/admin/config`, `/verses/:id/admin/overview`.
- Membership/invites: `/verses/:id/invites`, invite join/revoke/access request routes.
- Rooms/channels: `/verses/:id/rooms`, `/verses/:id/rooms/:roomId/channels`, channel patch/delete/read/access/pin routes.
- Prompt Engine: `/verses/:id/prompts/*`, `/verses/:id/prompt-responses/:responseId/react`.
- Hearth: `/verses/:id/hearth/lounge`, ambient, traces, drops, pins, host steward.
- Open Hours: `/verses/:id/open-hours/today`, cadence lifecycle, archive, streak, featured responses.
- Moderation: `/verses/:id/moderation/reports`, `/verses/:id/audit/events`, `/verses/:id/analytics/summary`, `/verses/:id/channels/:channelId/analytics`.
- Legacy/predefined verse content: posts, comments, boards, saved, DMs, chat, feed/search.
- Main saved/share: `/rora/main/saved/*`, `/rora/main/feed/share`, public `/s/*`, `/api/share/*`.

Service pattern worth reusing:

- Recipe services load a verse row, active recipe instance, active membership, and canonical instance context before mutation.
- Mutations fail closed on membership/role.
- Events are written to owner audit as non-fatal side effects.
- Missing optional tables degrade to explicit unavailable states in several recipe/control services.

Missing resource API surface:

- No `GET/POST /verses/:id/resources`.
- No resource upload/metadata endpoints.
- No resource association endpoints for prompt/cadence/channel/board/hearth.
- No resource moderation target endpoint.
- No resource search/list endpoint.

## 7. Frontend Surface Map

Current resource-adjacent frontend surfaces:

- Command Panel: provider-driven command architecture, groups for navigation, communication, recipe, owner, moderation, support, stats, design, setup, verse, diagnostics. No resources group exists.
- Action sheets: invite, room/channel create/edit, pinned panel, design, support, stats, moderation, audit. No resource sheet exists.
- Channel Hub:
  - `channelStageBlock.jsx` shows a pinned strip from `recipeState.pins`.
  - `chatBlock.jsx` supports file selection, multipart sends, inline attachment rendering, and message reports.
  - `channelHubAccount` editor supports pfp/banner upload and repeating link rows.
- Hybrid Club:
  - `hybridClubLoungeBlock.jsx` renders Prompt Engine, Hearth drops/pins/traces, and Open Hours ritual/archive/featured/streak/sampling.
  - Hearth drop UI is note/link only.
  - Open Hours archive is a derived ritual memory view.
- Verse Studio:
  - `VerseCreatorFlow.jsx` is catalog-driven and shows support systems, not resource creation.
  - After create, it routes into the verse with Command Panel setup open.
- Boards/saved/profile:
  - Aesthetic/profile surfaces expose posts, boards, and saved grids.
  - Boards collect posts and references in copy, but the implementation is post-oriented.

Frontend insertion points for Resources:

- New Command Panel group/provider: `resources`.
- New sheet or full surface: resource library/manager.
- Channel Hub stage strip/sidebar for channel resources.
- Hearth pin target extension.
- Open Hours cadence/ritual material list.
- Board detail resource support.
- Post/chat attachment "save/promote to resource" action.

## 8. Recipe Integration Map

Prompt Engine:

- Current primitives: prompt, response, reaction.
- Integration: resources can be attached to a prompt as context/materials, or to a response if a member submits a file/link response later.
- Classification: C/B.

Hearth:

- Current primitives: mood, trace, drop, pin, host steward.
- Integration: resources can be dropped/pinned into the Hearth, but `verse_hearth_drops` should remain the Hearth-specific note/link composer.
- Classification: Hearth drops B/C, Hearth pins B/C, mood/traces C.

Open Hours:

- Current primitives: cadence, live ritual prompt, countdown, weekly strip, archive, streak, featured response, broadcast sampling.
- Integration: resources can attach to cadence templates, specific runs/prompts, or archive items.
- Classification: cadence/runs C, archive/featured B/C, streak C.

Channel Hub:

- Current primitives: rooms, channels, messages, pins, access requests, member directory.
- Integration: strongest candidate for first resource surface. A channel can own resource associations, and pins can promote high-priority resources.
- Classification: rooms/channels D/B, pins B.

## 9. Command Panel Integration Map

Current Command Panel facts:

- `commandRegistry.js` composes global, archetype, recipe, members, manifest, and runtime providers.
- Recipe provider registry supports `channel_hub`, `hearth`, and `open_hours`.
- Hearth/Open Hours providers intentionally focus inline runtime regions rather than pretending to run unimplemented action-sheet mutations.
- Manifest `runtime.commandPanel.capabilities` gates groups like moderation, support, stats, design, setup, diagnostics.

Resource implications:

- A generic resources provider can be added without reworking the core composition path.
- The group registry currently has no `resources` group; adding one is straightforward but should be backed by live resource state.
- Resource commands should follow the existing honesty rule: disabled/unavailable when the backend/resource table is absent or the viewer lacks permission.

Recommended resource command examples:

- "Open resource library"
- "Upload file or add link"
- "Add resource to this channel"
- "Attach resource to this ritual"
- "Review reported resources"
- "Search resources"

## 10. Verse Studio Integration Map

Current Verse Studio facts:

- Catalog API is versioned and data-driven.
- `builderCatalog.cjs` merges compiler truth with presentation metadata.
- Recipe support systems are presentational capabilities such as Prompt Engine, Ambient Mood, Drops & Pins, Cadence, Archive, Rooms & Channels, Moderation, Analytics, and Command Panel Setup.
- Creator flow builds `builder_config` with recipe, variant, mode, starter, design profile, and safe defaults.
- No resource upload/link/document step exists.

Resource implications:

- Do not make Verse Studio the main resource manager.
- Verse Studio can declare whether a recipe has resource affordances and can seed optional starter associations later.
- The actual resource management should continue after creation in Command Panel/verse runtime.

Potential catalog additions later:

- `supportSystems`: `resources`
- `runtime.commandPanel.capabilities.resources`
- Recipe declarations like `resourceSlots: [{ scope: "channel" | "cadence" | "hearth_pin" }]`

## 11. Moderation / Safety Map

Current moderation layers:

- `moderationArch` has shared subject types: post, comment, seed_asset, main_dm_message, verse_dm_message, verse_chat_message, user_profile, verse_profile.
- There is no generic `resource` moderation subject type.
- `verseModerationService` supports several target families beyond the public schema: verse, channel, post, message, user, prompt, prompt_response, presence_trace, hearth_drop, cadence, open_hours_featured_response.
- `verseModerationReportCreateSchema` currently allows only `message`, `channel`, `user`, `verse`, and `post`.

Audit mismatch:

- The service can resolve recipe moderation targets, but the create-report schema blocks those target types at the API edge. A future resource target must update schema, service, frontend report sheets, and tests together.

Resource safety needs:

- Add resource target validation to verse moderation report schema.
- Add moderation subject normalizer for resource content/media if resources enter shared moderation pipeline.
- Decide whether every resource write is auto-moderated, owner-reviewed, or only reportable at first.
- Include storage object metadata in moderation snapshots without leaking private URLs where not allowed.
- Add read filters or status checks before resource display.

## 12. Analytics / Event Map

Current event/analytics facts:

- Recipe services write owner-audit events through `recordOwnerAuditEvent`.
- `verseAnalyticsService` computes live counts directly from existing tables.
- Message analytics must join through rooms/channels because `verse_chat_messages` does not have `verse_id`.
- Recipe analytics are local to prompt/Hearth/Open Hours service read models.
- Command telemetry keys exist in frontend command definitions, but there is not a generic resource analytics table.

Resource analytics needs:

- Owner audit events for create/update/delete/attach/detach/pin/moderate.
- Usage events for view/open/download/share/save if product needs analytics.
- Resource counts in owner overview and support status.
- Resource metrics should be explicit about availability, matching existing honest-count patterns.

## 13. Search / Discovery Map

Current search/discovery facts:

- Main Verse Hub search/recommendations operate over verse directory metadata and recommendation snapshots.
- `fetchDiscoverUserVerses` searches browsable `verses` by name/slug/tagline.
- Older/predefined aesthetic systems include search history, feed events, embedding jobs, KNN helpers, and seed assets.
- Control/support catalog includes discovery search index and recommendation engine as owner-requested platform services.
- Media embedding pipeline is declared as future.

Resource search needs:

- Resource-local search first: title, description, type, tags, URL domain, uploader, channel/cadence associations.
- Cross-verse indexing should be opt-in and governed by `governance.roraCanIndex`.
- Resource search should not reuse aesthetic seed asset naming or embedding tables without a deliberate adapter.

## 14. Upload / Storage / Media Map

Current upload/storage facts:

- `uploadToBucket` writes to Supabase Storage bucket `rora-media` and returns public URLs.
- Object keys are folder/date UUID based.
- Post upload accepts images/video with 8 MB file limit.
- Chat upload accepts images/video/audio/pdf/text with 12 MB per file and 3-file limit.
- Storage URL helper resolves public object URLs only.
- No signed URL/private storage path was found in the inspected backend.

Resource storage risks:

- Public Supabase URLs are acceptable for public resources but not enough for member-only/private resources.
- A resource system needs object metadata: object key, bucket, MIME, size, original filename, checksum if needed, uploader, visibility, status, and moderation status.
- Do not rely on profile-media or chat attachment endpoints as the resource upload API; they have different contracts and lifecycles.

## 15. Permissions Model Findings

Current common role model:

- Owner/cohost/co_host/mod/moderator/admin can manage prompts, mood, traces, Hearth pins/drops moderation, and Open Hours cadence.
- Active members with resolved subaccount seats can respond to prompts, react, leave traces, and create Hearth drops.
- Command Panel filters by role and capability, and disabled commands remain visible when useful.
- Owner-only surfaces include control overview/config, some diagnostics/audit, room/channel creation, and private/admin panels.
- Channel Hub channels carry read/write policies and posting modes.
- Boards are owner-subaccount scoped and can be private.
- Saved content is user-scoped.

Resource permission recommendation:

- Start with verse-scoped resources and explicit visibility: `owner_only`, `members`, `public`, maybe `channel_policy`.
- Mutations: owner/cohost/mod by default, with optional member-contribution policy per resource library/channel/recipe slot.
- Reads: evaluate verse membership and resource visibility, and optionally channel policy when channel-scoped.
- Associations should not widen visibility silently. A private resource pinned in a public channel must fail closed or require visibility change.

## 16. Naming / Concept Collision Risks

High-risk collisions:

- `resource` vs Channel Hub `#resources` channel label.
- `resource` vs seed assets/imported media corpus.
- `asset` vs storage object/media upload.
- `drop` vs Hearth soft drops.
- `pin` vs Hearth pins and channel pins.
- `archive` vs Open Hours derived archive.
- `saved` vs user bookmark layer and board saves.
- `board` vs resource collection.
- `file` vs chat attachment.
- `support systems` vs resource capabilities in Verse Studio.

Recommended naming:

- Use `Verse Resource` for the platform object.
- Use `Resource Link` or `Resource Association` for attachments to recipes/channels/boards/prompts.
- Keep `drop`, `pin`, `archive`, `saved`, and `share` as adapter/surface terms.

## 17. Architecture Options

### Option 1: Minimum Registry

Add a small `verse_resources` table and expose CRUD/list/search. Existing systems store resource IDs in metadata or target fields when needed.

Pros:

- Smallest first diff.
- Fast to add a library/list/upload surface.
- Avoids rewriting recipe primitives.

Cons:

- Associations become inconsistent if stored ad hoc.
- Moderation/search/analytics/share integration can sprawl.
- Harder to answer "where is this resource used?".

Best for: a narrow MVP that only needs owner-uploaded files/links in one resource library.

### Option 2: Full Object Model

Make every resource-like object a generic object: prompts, drops, pins, posts, boards, attachments, archive items, etc.

Pros:

- Unified theoretical model.
- One moderation/search/analytics target vocabulary.

Cons:

- Too much blast radius.
- Breaks existing request/response contracts.
- Collides with recipe semantics.
- Would require large migrations and frontend rewrites.

Best for: not recommended for this repo now.

### Option 3: Hybrid Resource Core + Typed Adapters

Add a first-class `verse_resources` core for reusable files/links/docs/assets, plus a resource association layer for channels, rooms, prompts, cadences, Hearth pins/drops, boards, share, saved content, moderation, and analytics.

Pros:

- Fits existing architecture.
- Keeps recipe systems clean.
- Enables "resource used in many places".
- Gives moderation/storage/search a stable resource target.
- Allows phased rollout.

Cons:

- Requires association design discipline.
- More initial schema than minimum registry.
- Needs careful visibility inheritance rules.

Best for: recommended.

## 18. Recommended Direction

Use **Option 3: Hybrid Resource Core + Typed Adapters**.

Suggested core shape:

- `verse_resources`
  - `id`
  - `verse_id`
  - `resource_type` such as `file`, `link`, `text`, `image`, `video`, `audio`, `pdf`, `doc`
  - `title`
  - `description`
  - `url`
  - `storage_bucket`
  - `storage_object_key`
  - `mime_type`
  - `size_bytes`
  - `created_by_subaccount_id`
  - `created_by_user_id`
  - `visibility`
  - `status`
  - `moderation_status`
  - `metadata`
  - timestamps

- `verse_resource_links`
  - `id`
  - `verse_id`
  - `resource_id`
  - `scope_type` such as `verse`, `room`, `channel`, `prompt`, `prompt_response`, `cadence`, `cadence_run`, `hearth_drop`, `hearth_pin`, `board`
  - `scope_id`
  - optional `recipe_instance_id`
  - optional `sort_index`, `label`, `pinned`, `created_by_subaccount_id`, timestamps

Keep separate:

- Posts, prompts, responses, cadences, traces, Hearth drops, streaks, rooms/channels, saved content, share links, moderation reports, audit events.

First-class adapters to prioritize:

- Channel resources.
- Hearth pinned resource target.
- Open Hours cadence/ritual materials.
- Board-resource collection items.
- Saved/share support for resources.
- Moderation target support for resources.

## 19. Proposed Phase Plan

### Phase 0: Contract Design

- Define resource product vocabulary, resource types, visibility states, and status states.
- Decide whether member-contributed resources are allowed in v1.
- Decide whether storage URLs are public-only in v1 or if signed/private access is required before launch.

### Phase 1: Core Read/Write Model

- Add `verse_resources` and `verse_resource_links`.
- Add backend service/model/routes with membership/role checks.
- Add owner-audit events.
- Add minimal tests around permissions and status/visibility.

### Phase 2: Channel Hub Library MVP

- Add Command Panel Resources group.
- Add channel/verse resource list sheet or surface.
- Add create link/upload file.
- Add attach resource to active channel.
- Add channel pin support for resource targets or a resource-specific pin affordance.

### Phase 3: Moderation, Share, Saved

- Add moderation target schema/service/frontend support for `resource`.
- Add resource report flow.
- Add save-resource support in `saved_content`.
- Add public share type only if product requires public resources.

### Phase 4: Recipe Integrations

- Hearth: allow pinned focus to target a resource.
- Open Hours: allow cadence/ritual resources as materials and archive context.
- Prompt Engine: allow resource attachments on prompts if needed.

### Phase 5: Search, Analytics, Verse Studio

- Add resource-local search.
- Add resource count/activity analytics.
- Add support-system/catalog capability display.
- Add optional Verse Studio recipe resource slots only after runtime is stable.

## 20. Open Questions

1. What is a "resource" in product terms: file/link/doc/media/text note, or broader knowledge object?
2. Are resources verse-owned, user-owned, channel-owned, or all three through associations?
3. Can members create resources, or only owners/mods in v1?
4. Must member-only/private resources use signed URLs before launch?
5. Should Hearth drops create/link resources, or remain separate and only optionally pin resources?
6. Should boards collect resources, posts, or both?
7. Should Open Hours archive entries expose resources as part of ritual memory?
8. Should resources be public-shareable, and under what visibility/moderation conditions?
9. What resource types require platform moderation before visibility?
10. Should resource search be verse-local only at first, or opt into cross-verse discovery?
11. Does the existing `#resources` channel label need special migration/UX treatment?
12. How should resource deletion work when a resource is linked to prompts, pins, boards, or archives?

## 21. Files Most Important For Next Phase

Backend:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/promptEngine/*`
- `backend-logic/verseArch/hearthGA/*`
- `backend-logic/verseArch/openHoursCadence/*`
- `backend-logic/verseArch/openHoursGA/*`
- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js`
- `backend-logic/moderationArch/shared/contracts.js`
- `backend-logic/moderationArch/moderation/subjectNormalizer.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/controlTaxonomy.js`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `backend-logic/shared/mediaUpload.js`
- `backend-logic/shared/storageUrl.js`
- `backend-logic/middlewares/multer.js`
- `backend-logic/shareArch/shareTypes.js`
- `backend-logic/shareArch/shareService.js`
- `backend-logic/roraArch/services/savedContentService.js`

Frontend:

- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- `rora-frontend/src/commands/providers/hearthCommands.js`
- `rora-frontend/src/commands/providers/openHoursCommands.js`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx`
- `rora-frontend/src/blocks/features/useHearthCore.js`
- `rora-frontend/src/blocks/features/useOpenHoursCadence.js`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`

## Fixed / Partial / Deferred / Audit Mismatch

Fixed:

- None. This was a context-gathering pass only.

Partially fixed:

- None.

Deferred:

- Resource schema/API/frontend implementation.
- Production schema verification.
- Resource moderation/search/storage/share/saved integrations.

Audit mismatch:

- `verseModerationService` can resolve several recipe target types, but `verseModerationReportCreateSchema` only accepts `message`, `channel`, `user`, `verse`, and `post`.
- Several Open Hours GA tables are evidenced by direct-production SQL application reports, not checked-in migration files.
- `verse_boards` is legacy `verse_type` scoped, while the self-verse architecture is instance-native `verse_id` scoped.
- The support catalog references `backend-logic/roraArch/services/discoveryService.js`, but the inspected repo contains discovery/recommendation behavior under Verse Hub/recommendation services rather than that exact file path.

