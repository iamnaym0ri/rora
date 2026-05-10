# Channel Hub Current Recipe Audit For Claude Design

Date: 2026-05-10
Branch: `phase11ux/chat-community`
Scope: read-only audit of `chat_community / channel_hub`
Primary audience: Claude Design
Secondary audience: Claude Code / Codex implementation pass

## Verdict

The Channel Hub recipe has meaningful structural implementation, but it fails the product-quality bar described by the original Room Network blueprint and the user's manual review.

This is not just a polish gap. The implementation proves that Rora can represent `Verse -> chatrooms -> channels -> messages` and can route messages by `channel_id`. It does not yet prove that a creator receives a polished, Rora-native community product. The screenshots show a sparse Discord-like shell with broken identity/topbar composition, missing tablet/mobile navigation systems, shallow empty states, no visible owner setup journey, no real creator recipe-picker proof, no populated product feel, and automated tests that mostly validate selectors and mocked routes.

Do not call this recipe complete. Treat it as a partially built structural foundation requiring a revised design patch blueprint and a recursive implementation pass.

## Sources Reviewed

Original design:
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html`
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md`

Design context and gates:
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md`
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md`
- `docs/self-verse-design/tooling/VISUAL_QA_RUBRIC.md`
- `docs/self-verse-design/tooling/RECIPE_BLUEPRINT_EXPECTATIONS.md`
- `docs/self-verse-design/tooling/WHY_THIS_PHASE_EXISTS.md`

Implementation and QA reports:
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report_v2.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_mint_acceptance.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_interactive_qa_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v3_qa_and_polish_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_auth_csrf_debug_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_login_500_debug_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_local_testing_runbook.md`

Screenshots reviewed:
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_desktop_default.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_tablet_default.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_mobile_default.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_mobile_drawer.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_channel_switch_before.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_channel_switch_after.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_owner_announcement_post.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_member_denied_announcement.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_member_free_channel_post.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_creator_recipe_picker.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_predefined_aesthetic_smoke.png`

Current code sampled:
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/behaviorContract.cjs`
- `backend-logic/verseArch/templateCompiler/validator.cjs`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/schemas/verseChatSendSchema.js`
- `supabase/migrations/20260508000063_verse_chat_channels.sql`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseContext.js`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/blocks/blockShell.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/channelListBlock.jsx`
- `rora-frontend/src/blocks/features/chatroomRailBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/chatLobby.jsx`
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/tests/visual/channel-hub.spec.ts`

No required source path was inaccessible during this audit. The audit did not run local servers because the instruction allowed screenshot/code/doc review and explicitly forbade turning this into a repair pass.

## 1. Blueprint Target Summary

### Product Thesis

The blueprint target is not "chat with sidebars." It is a default product for chat-first community Verses where the Verse itself is the world, chatrooms are major community areas, channels are focused streams, and messages are the active social layer.

The intended creator promise:
- A creator can make a real community in minutes.
- The default is pre-furnished, not blank.
- The creator understands what they created immediately.
- Owner setup is visible and helps the owner shape the space.
- The structure scales from one room / one channel to deeper room networks.

The intended member promise:
- A member understands within roughly 10 seconds where to read, type, introduce themselves, and see who is around.
- The active channel, available rooms, channel restrictions, member presence, and composer state are obvious.

The intended Rora distinction:
- Discord is inspiration for nested community navigation, not the final identity.
- In Rora, the top-level object is the Verse, not a server.
- The layout should feel like a Rora social world with authored structure, visible support state, Verse identity, owner controls, and pre-furnished social prompts.

### Visual / UX Target

Desktop target:
- 1440x900 full-bleed shell.
- No page scroll.
- Topbar around 54px.
- Four-column body: 64px room rail, 240-280px channel rail, flexible active stage, 260-300px member rail.
- Topbar includes Verse glyph/name, search, invite, owner menu, support/presence signals.
- Room rail contains room glyphs, active glow, locks, tooltips, owner add slot, and SVC/support badge.
- Channel rail contains active room name/edit affordance, real channels, suggested channels, restriction indicators, and new-channel control.
- Stage has sticky channel header, pinned/rules strip, independently scrolling message list, and sticky composer.
- Member rail groups owner, mods, online, offline, and has invite affordance near the foot.

Tablet target:
- 834x1112 without overflow.
- Room rail remains visible at 64px.
- Center chat remains primary.
- Channel column and member rail collapse into a 220px right column with `channels` and `members` tabs.
- Header and composer remain sticky.
- Touch targets are at least 44px.

Mobile target:
- 390x844 active channel is primary.
- Top row includes drawer button, active channel/menu, members count, and Verse name.
- Tab strip includes chat, pinned, members, about.
- Room/channel side drawer is about 75% width with horizontal room glyphs and vertical channel list.
- Composer is docked above keyboard.
- Restricted state replaces composer with reason/action strip.
- Owner setup appears as a sheet/card flow.
- Verse name, active channel, composer/send, and members count must not disappear.

### Functional Target

Required functional model:
- `Verse -> chatrooms -> channels -> messages`.
- Channel switching updates active channel and message stream.
- Channels have read/write restrictions.
- Announcement channels are owner/mod aware.
- Read/write enforcement happens server-side.
- Restrictions are visible in header, row marker, and composer reason strip.
- Starter structures create useful initial rooms/channels.
- Suggested channels are surfaced to the owner.
- Owner setup guides first-run configuration.
- Invite/member presence is visible.
- Unread/read state is per channel.
- Mobile drawer and tablet tabs are real navigation, not hidden desktop columns.
- Degraded/support state is visible when supporting services are unavailable.

### Quality Bar

Pass requires:
- Product clarity, not just manifest validity.
- Screenshots across desktop/tablet/mobile/new/populated/restricted/owner/member/predefined states.
- No empty rails or dead panels.
- No hidden primary conversation or composer.
- No unclear active channel.
- No desktop-stacked mobile.
- No silent omission of owner controls, restrictions, unread, suggested channels, mobile drawer, or tablet tabs.
- Predefined Aesthetic must not regress.

Fail signs from blueprint:
- Generic dashboard layout.
- Discord clone without Rora-native translation.
- Empty rails.
- Channels that are only labels with no data backing.
- Owner controls hidden only in settings.
- Mobile/tablet treated as CSS hiding rather than designed surfaces.
- Automated tests accepted despite screenshots/manual review failing product taste.

## 2. Current Implementation Inventory

### Compiler / Manifest

What exists:
- `diversityCatalog.cjs` defines `chat_community.recipes.channel_hub`.
- Recipe label/user-facing name exists: Room Network / Channel Hub.
- Region policy shape exists: `four_region_chat`.
- Regions exist: `topbar`, `rail`, `left`, `center`, `right`.
- Accepted block roles include `verseStrip`, `chatroomRail`, `channelList`, `channelStage`, `memberList`, `pinnedRules`, `ownerSetup`, `suggestedChannels`.
- Starter structures exist: `cozy_crew`, `topic_network`, `staff_and_stage`.
- Behavior hints exist for presence, unread, and invite.
- Compiler can emit `chatroomRail`, `channelList`, and `channelStage`.
- Validator allows the region policy object and recipe block roles.

What is shallow or missing:
- Behavior hints do not equal implemented product behavior.
- `suggestedChannels`, `ownerSetup`, `pinnedRules`, and support/degraded roles are accepted but not clearly delivered as complete product surfaces.
- Compiler comments still refer to the old composite-channelKey bridge in places, even though v2 added a real table. That is not necessarily behavior-breaking, but it signals stale implementation framing.
- The manifest can carry starter structure, but the user-facing experience is still not visibly rich in screenshots.

### Database / Model

What exists:
- `verse_chat_channels` exists with `room_id`, `verse_id`, `slug`, `name`, `kind`, `topic`, `write_policy`, `read_policy`, `posting_mode`, `sort_index`, `status`, and creator/timestamps.
- `verse_chat_messages.channel_id` exists and is nullable for compatibility.
- `verseModel.js` can insert/list/get channel rows.
- `listVerseRooms` embeds `channels[]` under rooms.
- `getRoomMessagesByRoomId` can filter by `channel_id`.
- Legacy room-only and old `channelKey` routes are preserved.
- RLS policies exist for channel selection/write ownership.

What is shallow or missing:
- Channel policy space is limited to `members`, `mod`, `owner` and `free`/`announcements`.
- Blueprint-level future policies such as invited-members-only, content shape, slow/cooldown, age/volume, and richer safety modes are not implemented.
- RLS select policy explicitly relies on application layer for role-aware filtering and only blocks owner-only from direct table reads. This may be acceptable as a staged implementation, but it is not the full restriction model the blueprint described.
- Model helpers exist, but public owner CRUD surfaces are not clearly wired as complete product flows.

### Backend API

What exists:
- `getChatMessages` accepts `room_id` and optional `channel_id`.
- If `channel_id` is supplied, read policy is checked before messages are returned.
- `sendChatMessage` accepts `room_id` and optional `channel_id`.
- If `channel_id` is supplied, write policy/posting mode is checked before write.
- Announcement channels fold to owner-only on write.
- `verseChatSendSchema.js` allows optional `channel_id`.
- Room list responses can include channels.
- Create/mint flow reportedly seeds starter rooms/channels.

What is shallow or missing:
- No complete visible owner channel CRUD API/UI contract was proven in this audit.
- No unread/read marker endpoints were proven.
- No suggested-channel endpoint or acceptance flow was proven.
- No full mod-role behavior was proven beyond the simple `mod` policy check.
- No invite/member presence product flow specific to Channel Hub was proven.
- No support/degraded state API-to-UI behavior was proven.
- Tests primarily mock API routes, so they do not prove live auth/session/backend integration for this product surface.

### Frontend State / Routing

What exists:
- `ENTER_CHAT_ROOM` is emitted by `ChatroomRailBlock`.
- `SELECT_CHANNEL` is emitted by `ChannelListBlock`.
- `ChannelStageBlock` reads active room/channel from `routeState` and forwards `channel_id`, room, channel key, and UI atmosphere to `ChatBlock`.
- `verseNav.jsx` contains channel hub bootstrapping for first room/channel on messages route.
- Channel switching test proves a mocked `channel_id` fetch happens at least once.

What is shallow or missing:
- Route shape in blueprint (`/v/{verseSlug}/r/{roomSlug}/c/{channelSlug}`) is not clearly shown as implemented product navigation.
- Mobile drawer state is not implemented as the blueprint requires. The screenshot opens a generic drawer with "No drawer items configured."
- Tablet tab state for channels/members is not implemented as an actual tabbed surface. CSS hides the channel list at tablet width.
- State reliability is only proven under a mocked fixture, not a real session.
- Stale state and live route restoration are not proved by QA.

### Blocks / UI

What exists:
- `chatroomRailBlock.jsx` renders room glyph buttons and active state.
- `channelListBlock.jsx` renders channel rows from live rooms or manifest fallback and emits channel selection.
- `channelStageBlock.jsx` forwards active channel state to `ChatBlock`.
- `ChatBlock` has a composer, send button, attachment button, and announcement-only disabled state.
- A member rail appears in screenshots.
- Scoped CSS for Channel Hub exists under `[data-region-policy="four_region_chat"]`.

What is shallow or missing:
- Room rail lacks the blueprint's richer affordances: locks, tooltips beyond title, unread, support badge, owner add slot, and designed glyph language.
- Channel column lacks active-room management, edit affordance, new-channel control, rich restriction badges, suggested-channel section, and owner actions.
- Active stage is mostly empty and generic in screenshots. It lacks pinned/rules strip, seeded content, welcome journey, structured message affordances, and real populated product feel.
- Member rail is a thin placeholder: "No one active right now." It does not show grouped owner/mod/online/offline composition.
- Empty state is generic: "Be the first to chat!" It is not role-aware and does not give owner/member forward actions.
- Owner setup exists as a role in the design contract but is not visible in reviewed screenshots as a real first-run flow.
- Invite controls are not visible in the Channel Hub product surface.
- Support/degraded banner is not visible.
- Announcement-only state is a footer text replacement, not a designed restriction explanation/action strip.

### CSS / Responsive

What exists:
- Desktop uses a grid for rail, left channel list, center stage, and right member rail.
- Styles are scoped to `four_region_chat`, reducing predefined leakage risk.
- Composer is sticky enough to appear at the bottom in screenshots.

What is shallow or missing:
- Desktop top/identity area is incoherent: screenshots show two top identity/nav areas, oversized script title, overlapping controls, and a split between Rora shell and Channel Hub shell.
- Color scheme is mostly black/purple and reads generic, not a mature Rora-native dark product.
- Tablet CSS hides `.region-left`; no channel tab replacement is visible.
- Mobile CSS hides `.region-rail`, `.region-left`, and `.region-right`; no real drawer replacement is visible.
- Mobile screenshot shows the primary chat stage, but the required room/channel navigation is absent.
- The "mobile drawer" screenshot shows a generic drawer with no configured items, which directly contradicts the blueprint drawer requirement.
- Visual density and typography feel closer to a debug scaffold than a finished community product.

### Tests / Screenshots

What exists:
- `rora-frontend/tests/visual/channel-hub.spec.ts` has 9 Playwright tests.
- Tests capture desktop/tablet/mobile/channel switching/restriction/predefined screenshots.
- Tests assert `four_region_chat` exists for Channel Hub and not for predefined Aesthetic.
- Tests assert at least two channel rows and at least one `channel_id` fetch under mocks.

What tests actually prove:
- The mocked route can render a four-region shell.
- Channel row clicks can change the mocked active header.
- The frontend can include `channel_id` in at least one mocked request.
- The recipe-specific layout does not leak into the mocked predefined route selector.

What tests do not prove:
- Product quality.
- Real local login-to-Channel-Hub flow.
- Real backend/session/auth behavior.
- Real creator recipe picker flow. The screenshot shows "Failed to load Verse Hub."
- Real mobile drawer behavior. The screenshot shows "No drawer items configured."
- Real tablet tab behavior.
- Real owner setup.
- Real populated-state experience.
- Read/unread, suggested channels, invite, presence, mod workflows, or support degradation.

## 3. Real Product Gap Analysis

| Area | Blueprint expected | Current implementation | Gap severity | Owner of fix |
|---|---|---|---|---|
| Overall product feel | Polished, pre-furnished Rora community product created in minutes. | Structural shell with sparse empty states and weak product expression. | BLOCKER | Mixed |
| Discord-inspired but Rora-native distinction | Use nested community structure without becoming a Discord clone. | Visual language is room glyph rail, channel list, chat stage, member rail with little Rora-native interpretation. | BLOCKER | Claude Design |
| Topbar / Verse identity area | Clean Verse strip with glyph/name/search/invite/owner/support/presence. | Screenshots show incoherent duplicated top identity/nav areas, oversized title, and overlapping controls. | BLOCKER | Codex/UI + Claude Design |
| Color scheme / visual coherence | Premium dark Rora product, not generic purple/black clone. | Mostly black/purple with sparse borders and debug-like density. | HIGH | Claude Design |
| Desktop layout | Four-column full-bleed room network with sticky regions and clear hierarchy. | Four-column shell exists, but content and topbar are underdesigned; stage/member rails feel empty. | HIGH | Codex/UI |
| Room rail | Glyphs, active glow, locks, unread, tooltips, add slot, support badge. | Glyph buttons and active state only; no visible locks/unread/add/support richness. | HIGH | Mixed |
| Channel column | Active room, edit, real channels, suggested channels, restriction indicators, new channel. | Real channel rows exist; small restriction pips exist; no suggested section, edit/new controls, or rich context. | HIGH | Mixed |
| Active channel stage | Sticky header, pinned/rules strip, message stream, role-aware empty/populated states, sticky composer. | Header and composer exist; stage is mostly blank with generic "Be the first to chat!" | BLOCKER | Mixed |
| Member/presence rail | Grouped owner/mod/online/offline with invite affordance. | Placeholder member rail with "No one active right now." | HIGH | Mixed |
| Composer | Always visible; expands; attach/field/send; restricted state gives reason/action. | Composer exists for free channels; restricted state is plain "Announcements only" footer. | HIGH | Mixed |
| Empty states | Role-aware owner/member/restricted/empty room/channel states with forward action. | Generic empty text and dead panels. | BLOCKER | Claude Design + Codex/UI |
| Owner setup flow | Four-step guided setup, starter structures, tune restrictions, open door/invite. | Not visible in screenshots as a product flow. | BLOCKER | Mixed |
| Owner controls | Owner can create/edit/manage rooms/channels and invites visibly in product surface. | Not visibly present in Channel Hub shell. Reports defer channel CRUD UI. | BLOCKER | Claude Code/system + Codex/UI |
| Member controls | Members can understand join/read/post/intro/member actions. | Member actions are unclear beyond typing in composer. | HIGH | Claude Design + Codex/UI |
| Channel switching | Visibly changes active stage and message stream. | Works under mocked Playwright; screenshot header changes. Real route/session confidence is incomplete. | MEDIUM | Claude Code/system |
| Announcements-only behavior | Distinct announcement UX, owner-only write enforcement, member reason/action strip. | API enforces owner-only when `channel_id` present; UI shows plain "Announcements only." | HIGH | Mixed |
| Restrictions/read/write policy | Rich visible restrictions and server validation for read/write. | Basic `members/mod/owner` policies and `free/announcements`; limited UI marker; missing broader blueprint policies. | HIGH | Claude Code/system |
| Suggested channels | Suggested channels surfaced to owner as actionable setup/product prompts. | Starter data includes suggested channels; no visible consumer block proved. | HIGH | Mixed |
| Mobile drawer | 75% side drawer with horizontal rooms and vertical channels. | Generic drawer screenshot says "No drawer items configured." CSS hides room/channel rails on mobile. | BLOCKER | Mixed |
| Mobile active-channel view | Active channel primary, top row with drawer/channel/menu/members count/Verse name, tabs. | Chat stage and composer visible, but required mobile nav/tabs/identity structure missing. | BLOCKER | Claude Design + Codex/UI |
| Tablet tab/channel surface | Room rail visible; right column tabs channels/members. | Channel list hidden at tablet breakpoint; no visible channel tab surface. | BLOCKER | Mixed |
| Channel CRUD | Owner can add/edit/archive channels or UI explicitly says not supported. | Model helpers exist; user-facing CRUD not proved and was deferred in reports. | HIGH | Claude Code/system |
| Unread/read markers | Per-channel read markers, unread counts, mute state. | Behavior hints exist; no implemented product proof. | HIGH | Claude Code/system |
| Invite/member flows | Invite controls, member onboarding, presence, role groups. | Invite/presence not visible in screenshots; member rail placeholder. | HIGH | Mixed |
| Real populated-state feel | Pre-furnished rooms/messages/rules/welcome prompts so product feels alive. | Screenshots are mostly empty; no convincing populated default. | BLOCKER | Claude Design + Codex/UI |
| Predefined regression safety | Channel Hub must not leak into predefined Aesthetic. | Selector smoke exists; screenshot is near blank and does not prove broader predefined quality. | MEDIUM | Claude Code/system |
| Test coverage quality | Tests must measure visual/product quality, not only routes/selectors. | Current tests are mocked and lenient; they pass despite broken drawer and failed Verse Hub screenshot. | BLOCKER | Codex/UI |
| Manual local testing confidence | User can log in, create recipe, use it, and product review passes. | User manually says it feels far from finished and many things are missing/non-working. | BLOCKER | Mixed |

## 4. Manual Product Review Override

The user's manual review takes priority over the optimistic implementation reports:
- They manually tested the recipe.
- It feels far from finished.
- Many features feel missing or non-working.
- It feels like a knockoff version of Discord.
- Layout/coherence improved compared to earlier broken self-verses, but not enough.
- Top/identity and color scheme concerns remain.
- Automation was too lenient.
- Future implementation must recurse until product-quality checks actually pass.

This feedback is consistent with the screenshots and code inventory.

Where automation was too shallow:
- The mobile drawer test clicked a possible button and captured a screenshot, but did not require the Channel Hub drawer content to exist. The screenshot shows no drawer items configured.
- The creator recipe picker test captured a "Failed to load Verse Hub" state, yet the v3 report still marked recipe picker tested.
- The predefined smoke test only asserts no `four_region_chat` selector. It does not prove the predefined Aesthetic experience is healthy.
- The announcement tests capture owner/member visual states but do not exercise a real JWT/session/backend role matrix.
- The layout tests verify existence of the shell, not whether the shell matches the blueprint.
- There is no automated product assertion for Rora-native identity, owner setup, empty-state quality, mobile navigation clarity, tablet tabs, or populated community feel.

Manual acceptance next time must include:
- Real login, not only mocked auth.
- Create a new Channel Hub Verse from the UI.
- Open the created Verse directly.
- Use desktop, tablet, and mobile viewports.
- Switch rooms and channels.
- Confirm the channel drawer/tab systems exist and are usable.
- Confirm owner setup and owner controls are visible.
- Confirm a member understands where to post and what is restricted.
- Confirm announcement/restricted states are visually explanatory.
- Confirm populated starter content or pre-furnished guidance makes the Verse feel alive.
- Confirm the user agrees it no longer feels like a weak Discord clone.

## 5. Screenshot Review

Scoring: 1 = severe miss, 5 = strong match.

| Screenshot | Blueprint match | Visual polish | Rora-native identity | Usability clarity | Completeness | Notes |
|---|---:|---:|---:|---:|---:|---|
| `channel_hub_desktop_default.png` | 2 | 2 | 1 | 3 | 2 | Four-region body exists, but top identity is split/overlapped, stage is blank, member rail is placeholder, owner/invite/setup/suggested/pinned states absent. |
| `channel_hub_tablet_default.png` | 1 | 2 | 1 | 2 | 1 | Tablet hides channel column without the required channels/members tab replacement. User loses visible channel navigation. |
| `channel_hub_mobile_default.png` | 1 | 2 | 1 | 2 | 1 | Mobile shows chat and composer, but room/channel navigation is absent and required top row/tab strip is not present. |
| `channel_hub_mobile_drawer.png` | 1 | 1 | 1 | 1 | 1 | The drawer says "No drawer items configured." This directly fails the mobile drawer requirement. |
| `channel_hub_channel_switch_before.png` | 2 | 2 | 1 | 3 | 2 | Shows selectable channels, but still a sparse empty shell. |
| `channel_hub_channel_switch_after.png` | 2 | 2 | 1 | 3 | 2 | Active channel changes to `#rules`; this proves a narrow interaction, not product completion. |
| `channel_hub_owner_announcement_post.png` | 2 | 2 | 1 | 2 | 2 | Announcement channel selected, but the UX does not look like a designed announcement surface. |
| `channel_hub_member_denied_announcement.png` | 2 | 2 | 1 | 2 | 2 | Composer replacement says "Announcements only"; missing reason/action/restriction treatment. |
| `channel_hub_member_free_channel_post.png` | 2 | 2 | 1 | 3 | 2 | Free-channel composer exists; populated/member context remains weak. |
| `channel_hub_creator_recipe_picker.png` | 1 | 2 | 2 | 1 | 1 | Screenshot shows "Failed to load Verse Hub," not a recipe picker. This cannot support a pass claim. |
| `channel_hub_predefined_aesthetic_smoke.png` | 1 | 1 | 1 | 1 | 1 | Near-blank smoke screenshot only suggests `four_region_chat` did not render. It does not prove predefined quality. |

What looks right:
- The implementation has a recognizable rail/channel/stage/member skeleton on desktop.
- Channel switching has some visible active-row and header behavior.
- Composer is visible in the desktop and mobile active channel screenshots.
- Scoped layout reduces obvious recipe CSS leakage.

What looks wrong:
- The top identity/header area looks broken and not product-integrated.
- The color/token system reads generic black/purple, not Rora-native.
- Empty states are dead and not role-aware.
- Tablet and mobile navigation are missing the required designed surfaces.
- The drawer evidence is explicitly wrong.
- Creator recipe picker evidence is a failure screen.

What should be sent back to Claude Design:
- Redesign top/identity/header integration first.
- Define a Rora-native visual language for rooms/channels beyond Discord-like rails.
- Specify exact empty-state compositions for owner/member/restricted/populated states.
- Specify tablet tabs and mobile drawer content/states with enough detail for implementation.
- Decide what UI can be shipped now versus what must honestly display "not yet supported."

## 6. What Claude Design Must Review Next

Claude Design should compare the original Room Network blueprint against this current implementation and produce a strict gap report plus revised visual/product patch blueprint.

Required review questions:
1. Where does the implementation match the original blueprint enough to keep?
2. What must change in the topbar/header/Verse identity area?
3. What dark Rora color system should replace the current generic black/purple feel?
4. How should the room rail and channel rail avoid reading as a weak Discord clone?
5. What should the active channel stage contain in empty, populated, announcement, restricted, owner, and member states?
6. How should the member rail be composed when no one is active, when owner/mods are present, and when invites are available?
7. What exact composer states are needed for free chat, announcements-only, restricted/no access, slow mode/future cooldown, and attachments?
8. What role-aware empty states are mandatory?
9. What should the owner setup / first-run flow look like in the actual shell?
10. What must the mobile drawer contain and how should it open/close?
11. What must the tablet channels/members tab surface look like?
12. Which parts are UI/CSS patchable and which require deeper logic/system support?
13. Which current elements are good enough to preserve?
14. Which current elements should be replaced rather than polished?

Claude Design output should include:
- Strict visual gap report.
- Revised desktop/tablet/mobile patch blueprint.
- Prioritized patch list.
- Codex/UI tasks.
- Claude Code/system tasks.
- Explicit pass/fail criteria for the next implementation pass.

## 7. What Claude Code / Codex Must Fix Later

Do not implement these in this audit. This classification is for the next pass.

### A. Codex/UI/CSS Likely Enough

- Topbar/header visual integration once design target is specified.
- Dark color/token refinement.
- Desktop spacing/density/polish.
- Room/channel row visual treatment.
- Empty-state presentation when data already exists.
- Restriction badge presentation.
- Composer layout and disabled-state styling.
- Screenshot assertions that fail on broken drawer, failed creator picker, missing tabs, hidden composer, or blank rails.
- Scoped CSS improvements under `four_region_chat`.

### B. Claude Code / System Logic Needed

- Real owner-facing channel CRUD if not already wired.
- Mobile drawer if it requires region orchestration/state beyond CSS.
- Tablet channels/members tab state if it requires region orchestration.
- Per-channel unread counts and read markers.
- Suggested-channel consumer block and any accept/create action.
- Owner controls connected to APIs.
- Richer restriction policies beyond `members/mod/owner` and `free/announcements`.
- Member/mod role behavior and live role matrix verification.
- Invite/member presence logic.
- Support/degraded state plumbing.
- Real end-to-end tests with auth/session/backend where required.

### C. Mixed

- Owner setup flow.
- Channel management UI.
- Composer restrictions UX.
- Announcements-only UX.
- Access-denied UX.
- Support/degraded banners.
- Member rail with grouped presence and invite affordances.
- Populated starter-state generation and display.
- Rora-native room/channel visual language tied to real data.

## 8. Strict Future Pass Conditions

The next pass must not be allowed to say "done" just because:
- The build passes.
- The route opens.
- An endpoint returns 200.
- Screenshots exist.
- The manifest contains `channel_hub`.
- Playwright clicked shallow selectors.

Required future pass conditions:
1. User can create a Channel Hub Verse from the UI.
2. The new Verse opens directly into a polished Room Network layout.
3. Room/channel hierarchy is visually clear in desktop screenshots.
4. Channel switching visibly changes the active stage and message stream.
5. Owner can create/edit channels, or the UI honestly states that channel management is not yet supported.
6. A member immediately understands where to read, post, introduce themselves, and see restrictions.
7. Announcement channels behave and look distinct.
8. Restricted channels behave and look distinct.
9. Mobile drawer exists, contains rooms/channels, and works.
10. Tablet channels/members tab state exists and works.
11. Empty states are role-aware and include forward actions.
12. Suggested channels are surfaced, or the product honestly defers them.
13. Unread/read markers are implemented, or the product honestly omits them.
14. The UI does not feel like a Discord clone.
15. The UI feels Rora-native.
16. Screenshots match the revised Claude Design target.
17. Predefined Aesthetic smoke still passes and shows a meaningful predefined page, not a blank screenshot.
18. Manual user review passes.

## 9. Acceptance-Relevant Conclusions

Fixed / strong enough:
- Structural recipe key and region policy exist.
- Starter structures exist in the compiler catalog.
- First-class channel table and nullable message `channel_id` exist.
- Channel-scoped message read/write exists when `channel_id` is provided.
- Basic read/write and announcement owner-only enforcement exists.
- Desktop skeleton can render rooms, channels, active channel, member rail, and composer.

Partially fixed:
- Channel switching works under mocked QA but needs real-session confidence.
- Restriction UX exists only as thin markers/footer text.
- Scoped CSS exists, but responsive behavior is incomplete.
- Predefined safety has selector-level smoke coverage only.

Deferred / missing:
- Rora-native visual identity.
- Product-grade topbar/header.
- Mobile drawer.
- Tablet channel tabs.
- Owner setup flow.
- Owner channel management.
- Suggested channels consumer.
- Read/unread markers.
- Rich member/presence rail.
- Invite affordances.
- Populated starter content.
- Role-aware empty states.
- Support/degraded banner.
- Real creator recipe picker proof.
- Manual product acceptance.

Audit mismatch:
- Prior reports call the recipe a completed/mergeable milestone. The screenshot evidence and user manual review do not support that conclusion.
- The v3 QA report says creator recipe picker tested, but the screenshot shows `Failed to load Verse Hub`.
- The v3 QA report says mobile screenshots exist, but the drawer screenshot proves the Channel Hub drawer content is missing.
- Passing mocked Playwright tests should be treated as implementation smoke, not product acceptance.

