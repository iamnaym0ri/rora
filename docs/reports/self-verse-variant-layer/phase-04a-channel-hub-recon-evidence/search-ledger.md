# Channel Hub search and identity ledger

## Canonical identity dictionary

| Kind | Current value | Evidence |
|---|---|---|
| Recipe key | `channel_hub` | catalog, compiler, provider, five live recipe instances |
| Archetype | `chat_community` | catalog/compiler/live recipe instances |
| Template key | `aesthetic_club` | compiler entry and all five live instances |
| User-facing catalog label | `Room Network`; long label `Room Network (Channel Hub)` | catalog |
| Product/report name | Channel Hub | commands, docs, CSS comments |
| Default route/surface | `/messages`; API chat mount `/verses/chat/messages` and `/verses/chat/send` | compiler, entry-path helper, controller |
| Recipe instance version | `recipe_version` default `1`; catalog version `2` | recipe instance service/builder catalog |
| Layout shape | `four_region_chat` | catalog/compiler/layout |
| CSS root/switches | `.verse--channel-hub`, `data-recipe`, `data-navigation-skin`, design-token CSS variables | CSS/components |
| Block kinds | `verseStrip`, `chatroomRail`, `channelList`, `channelTopTabs`, `channelPills`, `bottomTabs`, `channelStage`, `memberList`, `verseDrawer` | compiler/block map |
| Legacy/history aliases | chat, chat room, chatroom, chatc, room network, community panel, dense command, Topic Network, Room Network | history/catalog/source searches |

## Search passes

Searches used `rg`/`rg --files` from repository root and were run bidirectionally.

1. Identity to consumers: `channel_hub`, `Channel Hub`, `Room Network`, `chat_community`, `aesthetic_club`, `four_region_chat`, `verse--channel-hub`, `data-navigation-skin`.
2. Historical terms: `chatc`, `chatroom`, `chat room`, `topic_network`, `staff_and_stage`, `cozy_crew`, `discord_compact`.
3. Route to caller: `/chat/messages`, `/chat/send`, `/recipeState`, `/channels/`, `/rooms/`, `/pins`, `/accessRequests`, `/setupTasks`, `/resources`, `/moderation`, `/audit`, `/analytics`, `/enter/`.
4. Action to handler: every uppercase case in `verseNav.jsx`, every `type:` emitted by Channel Hub blocks, and every command intent in the command provider chain.
5. Table/RPC to model/service: `verse_chat_*`, `verse_channel_*`, `verse_setup_tasks`, `verse_dismissed_suggestions`, `verse_memberships`, `verse_sub_accounts`, `verse_resources`, `verse_resource_links`, `verse_moderation_*`, `verse_audit_events`, `verse_recipe_instances`, `verse_configs`, `verse_config_revisions`, `verse_events`, and `apply_verse_config_*`.
6. Config field writer to reader: recipe/archetype/variant/mode/starter, every `designProfile` key, `channelHubAccount`, `relationshipContractKey`, `participationPolicy`, design tokens, navigation skin, banner, account style, channel policies.
7. Visible-label pass: `Add banner`, `Command Center`, `Invite`, `Design`, `Owner`, `Members`, `ROOMS & CHANNELS`, `CHANNELS`, `MORE`, `Verse settings`, `Post the first announcement`, `Start writing`, `new channel`.
8. Test/fixture pass: filenames and contents matching Channel Hub, chat policy, command registry, account, moderation, runtime, variants, visual, E2E, probe, smoke, reference certification.
9. Cross-recipe pass: every catalog key and dedicated compiler/block/CSS/report for Reader, Discovery Loop, Showcase Wall, Collection Atlas, Hearth, and Open Hours.

## Definition-to-consumer closure

- Catalog `channel_hub` -> compiler recipe resolution -> `manifest.recipe.key`/runtime data/routes -> `Verse`/block map -> Channel Hub blocks/CSS.
- Client `/verses/chat/*` -> controller `requireAuth`/runtime context -> service -> model -> `verse_chat_messages`/presence -> client polling state.
- Live channel actions -> `verseNav` intent cases -> `/verses/:id/...` controller -> owner/member checks -> model tables -> recipe-state refresh.
- Canonical owner design changes -> admin config route -> Config Core resolver/RPC -> `verse_configs`/revision/event + compiled payload -> invalidation -> provider/runtime tokens.
- Resources -> channel shelf/Command Panel -> Resource Core routes/service/model -> resources/links/storage -> shelf refresh.
- Reports -> message/member/channel/Verse entry -> moderation route/service -> report/action/audit tables -> queue/summary.

## Search-absence proofs and orphans

| Candidate | Search result | Classification |
|---|---|---|
| Mounted `OwnerSetupBlock` in Channel Hub compiled `messages.features` | No compiler emission; only component import/registry and expected intent comments | SOURCE-VERIFIED unmounted path |
| Effective handlers for `OPEN_REACTION_PICKER`, `OPEN_ATTACH_PICKER`, `RETRY_CHAT_CONNECTION`, `OPEN_STATUS_PAGE` | Intent cases explicitly `break` without state/UI/API | SOURCE-VERIFIED silent no-op |
| Message-level Pin control in `ChatBlock` | No emitter found; only Reply and Report on rows | SEARCH-ABSENCE; message pin unreachable |
| Slow-mode enforcement | Column/serialization found; no send-time delay/rate check using `slow_mode_seconds` | SEARCH-ABSENCE; persisted no-op |
| Muted control | `muted` column and declarative unread hints found; no Channel Hub writer/control found | SEARCH-ABSENCE; dormant data point |
| Reactions/edit/delete for Channel Hub messages | No current message-row controls/routes found | SEARCH-ABSENCE; unsupported behavior |
| WebSocket/realtime subscription for Channel Hub messages | No channel-specific subscription found; 2.5s polling found | SEARCH-ABSENCE; polling-only |
| URL room/channel identity | No room/channel search params or path segments written; location state only | SOURCE-VERIFIED absent deep links |
| Channel Hub-specific migration files in `supabase/migrations` | Referenced historical filenames are absent from current repository tree | HISTORY/SOURCE DIVERGENCE; live schema verified separately |
| Separate `guest` or `contributor` Channel Hub backend roles | No authoritative policy branch found | SEARCH-ABSENCE; future product concept |
| Owner-selectable top-tabs/channel-pills/bottom-tabs | Variant defaults exist; owner allow-list contains only rails/rails-dense; compiler structure uses variant key | SOURCE-VERIFIED control mismatch |
| Banner field in current Design sheet | Compiler supports banner and strip emits focus request; sheet field not found | SOURCE-VERIFIED broken control path |
| `verse_chat_messages.verse_id` | Historical test assumes it; live schema and current service prove it does not exist | TEST/SOURCE/RUNTIME DIVERGENCE |

## False positives and exclusions

- Main-system Messages, DMs, predefined aesthetic chat, `chatc` history, anime/tech/car chat blocks, and landing/admin projects share words but are not Channel Hub recipe composition.
- `aesthetic_club` is a shared template key, not recipe or instance identity. Routing by it would collapse distinct self-verse instances.
- Historical blueprint HTML/Markdown and old QA screenshots are evidence of prior intent/captures, not automatically current behavior.
- `channelHubAccount` is profile policy, not the Channel Hub recipe identity.
- Hearth/Open Hours share Command Panel, Resource Core, and hybrid lounge primitives; those are comparison/shared dependencies, not Channel Hub blocks.

## Files read at depth

Binding docs; Phase 3 handoff; catalog/compiler/template/validator/config authority/provider/resolver/service/model/RPC SQL; `Verse.jsx`, `verseNav.jsx`, layout, block payload, all Channel Hub navigation/stage/chat/member/setup/suggestion/drawer/account/resource/command components, Command Panel provider chain, Channel Hub CSS; Verse controller/runtime context/service/model/schema; moderation/audit/analytics routes/services; Resource Core routes/controller/service/model/permissions; all named Channel Hub contract tests; command registry contract; cross-recipe catalog/compiler/blocks/CSS/backend data-contract reports; existing sanitized Channel Hub screenshots.
