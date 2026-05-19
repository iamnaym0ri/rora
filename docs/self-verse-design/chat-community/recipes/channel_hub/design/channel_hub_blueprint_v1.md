# Channel Hub Blueprint v1 - Implementation Spec

## 1. Title / Metadata

- Archetype: `chat_community`
- Recipe key: `channel_hub`
- User-facing name: `Room Network`
- Alternate names considered: `Channel Hub`, `Topic Network`, `Crew Server`, `Hall`
- Branch: `phase11ux/chat-community`
- Temporary dump source path: `docs/blueprint.html`
- Canonical raw HTML path: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html`
- Extracted Markdown path: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md`
- Blueprint author/session: Claude Design, 2026-05-08
- Source template referenced by blueprint: `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md`

This Markdown spec is extracted from the archived HTML blueprint. The raw HTML remains the visual source of truth; this file is the implementation-facing handoff for Claude Code.

## 2. Product Thesis

Channel Hub is a Rora Verse organized as nested rooms-of-channels where conversation is the world. A Verse owner creates a community whose hierarchy reads as neighborhoods: each chatroom is a place with its own door, channels are streams inside that place, and messages are the active surface.

The recipe must feel live, current, intentional, and pre-furnished. Owners should feel that they made a real community space in minutes. Members should understand in ten seconds where they are, where to read, where to type, and where to introduce themselves.

It must not become a generic dashboard, a flat message wall, a settings-first admin tool, or a Discord clone. The blueprint borrows proven Discord concepts, but translates them into Rora-native surfaces: Verse identity strip, inline owner posture, recipe-aware empty states, support-state indicators, and suggested-channel clusters.

The Discord-inspired boundary is clear: use server-like organization, active chat, member presence, pinned/rules surfaces, and permission indicators, but do not copy Discord's single left rail, buried topic treatment, purple aesthetic, or settings-first owner model.

## 3. Core Hierarchy

The required hierarchy is:

```text
Verse -> chatrooms -> channels -> messages
```

- Verse: the root social world and identity surface. It owns the recipe, owner role, invite policy, support state, and landing channel.
- Chatroom: a topic neighborhood with name, slug, glyph, accent ring, topic, default restrictions, role policy, and one or more channels.
- Channel: one chat stream inside a chatroom. It owns name, slug, topic, kind, posting mode, content-shape rules, read/write policy, pinned messages, and ordering.
- Message: content rendered in the active channel, addressed through either a real channel id or a documented composite channel key.

Simple community example: `Main -> general -> messages`. In the single-room case, the room rail collapses to the Verse glyph and the interface behaves more like the flat fallback.

Deep community example: `Welcome`, `Community`, `Media`, and optional `Staff`, each with several channels such as `start-here`, `announcements`, `rules`, `general`, `introductions`, `questions`, `drops`, `planning`, and `mod-log`.

## 4. Recommended Navigation Model

Selected model: Two-Rail Hub.

The selected desktop navigation uses a thin chatroom glyph rail on the far left and a dedicated channel column for the active chatroom. This was chosen because it makes chatrooms feel like places rather than folders, scales from one room to many rooms, and keeps the active state obvious.

Rejected alternatives:

- Single sidebar: familiar and cheap to build on the existing `chatLobby`, but room identity is weak and it risks feeling like a file sidebar.
- Tabs overhead: good on tablet, but chatroom count is capped and it collides with the Verse identity strip.
- Topic constellation: clean for tiny worlds, but collapses the chatroom-as-place concept and fails for deeper communities.

Fallback for simple or single-room communities: when there is exactly one chatroom, collapse the room rail to the Verse glyph and use the flatter channel-list pattern. The channel data model still remains `chatroom -> channel`.

## 5. Desktop Layout

Desktop target: 1440 x 900 default, full-bleed shell, max width 1680, minimum width 1080. The page itself should not scroll on desktop.

Shell structure:

```text
topbar: 54px sticky across full width
columns: 64px room rail | 240-280px channel rail | 1fr active stage | 260-300px member rail
```

- Topbar / Verse identity strip: Verse glyph, Verse name, global/Verse-scoped search, Invite primary action, Owner menu, and support/presence indicator. It replaces the catch-all navbar.
- Room rail: one glyph per chatroom, vertical stack, active glow, locked room indicator, tooltip with room name and last activity, owner-only dashed add slot, and `SVC` support-state badge at the foot.
- Channel rail: active chatroom name and edit affordance, real channels, suggested channels, active row, restriction indicators, and `+ new channel` pinned at the foot.
- Active channel stage: sticky channel header, optional pinned/rules strip, message list with independent scroll, and sticky composer at the bottom.
- Member/presence rail: grouped by role, ordered by owner, moderators, online members, offline members, with invite affordance at the foot and an intentional empty state when sparse.
- Composer: always visible, single-line by default, grows to four lines, attach/field/send visible, slow-mode countdown inside send when needed.
- Channel header: kind glyph, channel name, topic, restriction badge, and contextual menu. Topic truncates but does not wrap.
- Owner/member controls: owner controls live next to governed objects; member controls are role-appropriate and are not ghosted owner controls.

## 6. Tablet Layout

Tablet target: 834 x 1112 portrait, with no horizontal overflow between 760px and 1023px.

- Strip remains sticky. Identity stays visible; search may collapse to an icon; invite remains available.
- Room rail remains visible at 64px with 56px-tall touch rows.
- Stage takes the middle region.
- Channel column and member rail collapse into a 220px right column with `channels` and `members` tabs.
- Header and composer remain sticky.
- Touch targets must be at least 44px.

## 7. Mobile Layout

Mobile target: 390 x 844.

- Primary mobile state: active channel, landing on `landingChannelKey` for first load.
- Top row: drawer button, channel name, menu, members count badge. Verse name remains visible.
- Tab strip: `chat`, `pinned`, `members`, `about`; sticky inside the stage scroll.
- Room/channel drawer: side drawer at roughly 75% width. It contains a horizontal room glyph strip above the vertical channel list. New chatroom is the final glyph for owners.
- Active channel view: channel header, message list, pinned strip as needed, composer docked above keyboard.
- Mobile composer: always docked; send button always visible; restricted states replace composer with a reason/action strip.
- Owner setup state: owner sees shape cards and setup badge/sheet rather than a blank channel.
- Navigation behavior: system back closes the drawer first; if no drawer is open, it exits the Verse.
- Must not hide: Verse name, channel name, composer, send button, and members count.

## 8. Region Contracts

New region shape: `four_region_chat`.

```js
regionPolicy: {
  shape: 'four_region_chat',
  regions: [
    { id: 'topbar', role: 'verse-strip', priority: 'always', density: 'compact' },
    { id: 'rail', role: 'chatroom-rail', priority: 'sub', density: 'compact' },
    { id: 'left', role: 'channel-list', priority: 'sub', density: 'compact' },
    { id: 'center', role: 'conversation', priority: 'primary', density: 'dense' },
    { id: 'right', role: 'member-list', priority: 'sub', density: 'compact' },
  ],
  acceptedBlockRoles: [
    'verseStrip', 'chatroomRail', 'channelList', 'channelStage',
    'memberList', 'pinnedRules', 'ownerSetup', 'suggestedChannels'
  ],
  sharedDataHints: [
    'activeChatroom', 'activeChannel', 'presenceMap',
    'restrictionMap', 'suggestedChannels', 'supportState'
  ],
}
```

### `topbar` / `verse-strip`

- Purpose: persistent Verse identity and global owner/member actions.
- Owned data: `verseId`, Verse name/glyph, `recipeKey`, `ownerRole`, `supportState`, invite policy, search intent.
- Accepted block roles: `verseStrip`, `inviteAffordance`, support indicator.
- Primary actions: invite, search, owner menu, open mobile owner sheet.
- Secondary actions: support tooltip/retry for owners, recipe identity badge during first run.
- Empty state behavior: never empty; degrade to identity plus support pill if data is partial.
- Responsive behavior: desktop/tablet sticky topbar; mobile header.

### `rail` / `chatroom-rail`

- Purpose: make each chatroom a place and allow quick room switching.
- Owned data: `chatroomList`, `activeChatroomId`, unread counts, room restrictions, `ownerRole`, support foot state.
- Accepted block roles: `chatroomRail`.
- Primary actions: select chatroom, create chatroom for owners.
- Secondary actions: tooltip, last activity preview, locked-state explanation.
- Empty state behavior: show Verse glyph plus dashed add affordance for owners; no blank rail.
- Responsive behavior: desktop/tablet visible; mobile moves into drawer header.

### `left` / `channel-list`

- Purpose: list channels and suggestions inside the active chatroom.
- Owned data: channels for active chatroom, `activeChannelId`, `suggestedChannels`, restrictions, `ownerRole`.
- Accepted block roles: `channelList`, `suggestedChannels`.
- Primary actions: select channel, create channel, accept suggested channel.
- Secondary actions: ignore suggestion, edit active room, open channel menu.
- Empty state behavior: owner state invites starter-set creation or channel suggestions.
- Responsive behavior: desktop column; tablet tab in right column; mobile drawer body.

### `center` / `conversation`

- Purpose: active channel chat and composer.
- Owned data: active channel, messages, header, pinned/rules, composer state, `restrictionState`, `supportState`.
- Accepted block roles: `channelStage`, `pinnedRules`, `channelEmptyState`, `ownerSetup`.
- Primary actions: send, reply, react, request access, retry.
- Secondary actions: read rules, jump to general, mute/pin favorite, open owner channel menu.
- Empty state behavior: one of the specific channel empty states listed in this spec.
- Responsive behavior: independent message scroll; sticky header and composer in all viewports.

### `right` / `member-list`

- Purpose: member presence, role groups, and secondary invite surface.
- Owned data: `presenceMap`, role groups, invite link/QR, `ownerRole`, presence degraded state.
- Accepted block roles: `memberList`, `inviteAffordance`.
- Primary actions: view member, invite, open role groups.
- Secondary actions: profile overlay, moderation menu for owners/moderators.
- Empty state behavior: invite tile with link, QR, and share.
- Responsive behavior: desktop rail; tablet tab; mobile `members` tab inside stage.

## 9. Block Requirements

### `VerseStripBlock`

- Purpose: persistent Verse-aware topbar.
- Props/data: `verseId`, name, glyph, `recipeKey`, `ownerRole`, `supportState`, invite policy, search intent.
- Actions: invite, search, owner menu, support retry for owners.
- Responsive behavior: full strip desktop/tablet, compact header mobile.
- Predefined safety notes: reusable only when gated; recipe badge is self-verse-only.
- Reusable: yes, across archetypes if kept recipe-guarded.

### `ChatroomRailBlock`

- Purpose: glyph-based chatroom navigation.
- Props/data: `rooms`, `activeRoomId`, unread counts, lock states, support state, `ownerRole`.
- Actions: select, create, inspect tooltip.
- Responsive behavior: desktop/tablet rail, mobile drawer strip.
- Predefined safety notes: new block must be self-verse-only.
- Reusable: likely reusable for future multi-room recipes.

### `ChannelListBlock`

- Purpose: active room's channels plus suggested cluster.
- Props/data: `chatroom`, `channels`, `suggestedChannels`, `activeChannelId`, restrictions, `ownerRole`.
- Actions: select, create, edit, accept/ignore suggestion.
- Responsive behavior: desktop channel column, tablet tab, mobile drawer list.
- Predefined safety notes: must not replace predefined chat lobbies unless recipe-gated.
- Reusable: yes, for future chat recipes.

### `ChannelStageBlock`

- Purpose: active channel header, pinned strip, messages, empty states, and composer.
- Props/data: `channel`, `messages`, `restrictionState`, `ownerRole`, `onSend`, `pinned`, `supportState`.
- Actions: send, attach, reply, react, request access, retry, open channel menu.
- Responsive behavior: main stage in all viewports; sticky header/composer.
- Predefined safety notes: use as variant of existing `chatBlock`; keep legacy `lobby` behavior intact.
- Reusable: yes, as `chatBlock` variant.

### `ChatroomMembersBlock`

- Purpose: role-grouped presence rail.
- Props/data: `presenceMap`, `roleGroups`, `invitePrimary`, `ownerRole`, `presenceDegraded`.
- Actions: profile overlay, invite, moderation actions when allowed.
- Responsive behavior: right rail desktop, tab on tablet/mobile.
- Predefined safety notes: can extend existing block without changing predefined defaults.
- Reusable: yes.

### `PinnedRulesBlock`

- Purpose: collapsible pinned/rules strip below channel header.
- Props/data: `pinnedMessages`, `channelTopic`, `channelRules`.
- Actions: expand/collapse, read rules, jump to pinned content.
- Responsive behavior: compact strip on mobile; up to three pinned messages.
- Predefined safety notes: self-verse-only unless existing chat surfaces already support pinned rules.
- Reusable: yes.

### `RestrictionBadgeSystem`

- Purpose: consistent visual language for role, posting, content-shape, and safety restrictions.
- Props/data: read/write policy, posting mode, content shape, age gate, slow mode, length/upload caps.
- Actions: show reason, request access, read rules, confirm age gate.
- Responsive behavior: pill in header, row prefix in channel list, reason strip in composer.
- Predefined safety notes: do not apply global CSS; scope under `.recipe-channel-hub`.
- Reusable: yes.

### `OwnerSetupBlock`

- Purpose: first-run setup and checklist.
- Props/data: `setupTasks`, `recipeStarters`, owner role, chosen starter.
- Actions: choose shape, pin welcome, open invite, tune restrictions, dismiss when complete.
- Responsive behavior: inline/overlay on desktop/tablet; setup sheet/card state on mobile.
- Predefined safety notes: self-verse-only.
- Reusable: partly, for future recipes with starter setup.

### `InviteAffordanceBlock`

- Purpose: primary and secondary invite surfaces.
- Props/data: `inviteLink`, `qrUri`, `expiresAt`, max uses, invite policy, owner role.
- Actions: copy, show QR, share to Rora DM, configure expiry.
- Responsive behavior: topbar primary, member rail foot, drawer foot, setup step.
- Predefined safety notes: owner/member policy must gate visibility.
- Reusable: yes.

### `SupportDegradedStateBanner`

- Purpose: make degraded chat/presence understandable without collapsing UI.
- Props/data: `supportState.chat`, `supportState.presence`, heartbeat, retry state.
- Actions: retry, view status for owners.
- Responsive behavior: `SVC` badge in rail foot, composer banner, member rail presence pill.
- Predefined safety notes: hide internals from members; avoid black-panel failures.
- Reusable: yes.

### `ChannelEmptyStateBlock`

- Purpose: intentional empty states for each role/channel condition.
- Props/data: `kind`, role, channel topic, restriction reason, starter data, invite data.
- Actions: state-specific CTA(s).
- Responsive behavior: centered in region, never replacing persistent header/composer unless restriction demands it.
- Predefined safety notes: recipe-aware copy should be self-verse-only.
- Reusable: yes, with variants.

## 10. Empty States

All empty states must avoid "no content yet" dead copy. Each state needs at least one forward action.

| State | User role | Copy intent | CTA(s) | Show when | Hide when | System support needed |
| --- | --- | --- | --- | --- | --- | --- |
| Brand-new Verse | owner | "Build the door first." Pre-furnished setup beats blank canvas. | Use Cozy Crew, browse 3 starters, start blank | Owner arrives before starter is chosen | Starter committed | `recipeStarters` |
| Owner first visit after setup | owner | "Three things to finish." | Post welcome, copy invite | Starter exists but setup tasks incomplete | Checklist complete or dismissed | `setupTasks` |
| Member first visit | member | "Say hi in #introductions." | Use a spark, just write | Member's first landing in community | Member posts or dismisses | `introsChannelId`, `sparkPrompts` |
| Empty channel | owner/member | Restate topic and invite first message | Start the channel / composer focus | Active channel has zero messages | First message exists | `channelTopic` |
| Empty chatroom | owner | "This room has no channels yet." | Add `#general`, customize, accept suggestions | Active chatroom has no channels | Channel created | `chatroomDefaults`, suggestions |
| Empty member rail | owner/member | "Just you, for now." | Copy invite link, share | No/low visible members | Presence/member data available | `inviteLink`, `qrUri` |
| Restricted/no access | member | Explain locked access plainly | Request access, read rules | Read policy denies member | Access granted or user leaves | `restrictionReason` |
| Announcement-only member view | member | "Read-only channel." | React, jump to `#general` | Write policy denies non-owner in announcement channel | User changes channel or gains role | `postingMode` |
| Support/degraded chat | owner/member | "Service is catching up." Keep cached UI usable. | Retry, see status | `supportState` is not `ok` | Services recover | `supportState` |

## 11. Restriction / Permission Model

Role/membership restrictions:

- `members-only`
- `invited-members-only`
- `owner-only`
- `moderator-only`

Posting mode restrictions:

- `free`
- `announcements`
- `slow`
- `cooldown`

Content-shape restrictions:

- `text-only`
- `images-only`
- `links-only`
- `media`
- topic/rules via pinned strip

Volume/safety restrictions:

- age-gated confirmation
- slow-mode seconds
- cooldown
- length cap
- upload cap

Visual treatment:

- Iron-red `▣` for role/membership locks.
- `⌁` style indicator for announcements/posting mode.
- `◇` style indicator for content-shape rules.
- Warning treatment for age gate and support-related safety constraints.
- Header pill plus channel-row marker plus composer reason strip when relevant.

Composer behavior:

- Hidden or replaced by a reason strip when the user cannot write.
- Attachment disabled for text-only.
- Field disabled or validation-led for images-only or links-only.
- Countdown rendered inside send for slow-mode/cooldown.
- Request-access/read-rules/jump-to-general secondary actions appear when appropriate.

Backend/API implications:

- Server must validate read/write policy on every read/write.
- Backend v1 is expected for announcements-only, slow-mode, length cap, upload cap, cooldown, owner-only, and members-only read.
- Mod-only and invited-members-only can be schema v1 with enforcement deferred to v1.1 if documented.
- Content shape can be front-end enforced in v1, but server validation is safer where uploads/sends are involved.
- Denials should return structured reasons, not generic errors.

## 12. Owner Setup Flow

The first-run flow has four steps and should take about 90 seconds. The creator lands in a furnished Verse, not a blank one.

1. Pick a shape.
   Three pre-built starter structures plus blank. Each preview shows rooms and channels it will create.
2. Pin a welcome.
   Composer is pre-focused in `#start-here` with placeholder copy. Submitting pins the welcome automatically.
3. Open the door.
   Invite paths: link, QR, share-to-Rora-DM. Default invite expires in 7 days with an owner toggle to never expire.
4. Tune restrictions.
   Lightweight toggles for examples such as announcements owner-post, staff invite-only, and media-only drops.

Default starter structures:

- `cozy_crew`: `Main -> general`.
- `topic_network`: `Welcome -> start-here, announcements, rules`; `Community -> general, introductions, questions`; `Media -> drops`.
- `staff_and_stage`: includes staff/private planning and mod-log in addition to public channels.

Setup tasks:

- Choose starter shape.
- Post/pin welcome.
- Copy or open invite.
- Tune initial restrictions.

Owner controls:

- Topbar Invite and Owner menu.
- Room rail `+ new chatroom`.
- Channel column `+ new channel`.
- Channel row/header menu for edit, restrict, pin, delete.
- Member menu for mute, kick, ban, make-mod where supported.

Pre-furnished content:

- Real chatrooms and channels.
- Pinned welcome/rules prompt.
- Suggested channel cluster.
- Owner checklist.
- Empty states with CTAs.

## 13. Behavior / Algorithm Posture

Explicit blueprint behavior:

- Channel ordering: recipe order first, then activity.
- Active route: `/v/{verseSlug}/r/{roomSlug}/c/{channelSlug}` with fallback to landing on missing route.
- Unread behavior: per-channel `lastReadAt`, plus per-Verse and per-chatroom mute.
- Presence behavior: `pollMs: 2500`, `heartbeatMs: 30000`, idle threshold 5 minutes, away threshold 15 minutes.
- Presence ordering: owner, moderators, online members, offline members.
- Onboarding: guided; landing is announcements when populated, otherwise start-here; checklist auto-dismisses at complete.
- Discovery: off by default because this is a chat-first archetype.
- Drawer: on for mobile and tablet using existing `useDrawer` mechanism.
- Moderation/integrity: block, report, audit log per Verse; staff chatroom auto-created when shape includes one.
- Support/degraded behavior: `supportState` from `verseRuntimeContext` drives rail badge, composer banner, presence degraded treatment, and owner retry details.
- Owner guidance: starter suggestions appear in the channel column and can be accepted or ignored.

Implementation inference:

- Behavior ids likely need explicit naming for channel selection, room selection, suggestion accept/ignore, invite open/copy, request access, read marker write, and setup task completion.
- Per-channel presence should be primary for v1, with per-Verse aggregate derived on the front end.
- If the backend cannot migrate immediately, composite `channelKey` should be treated as the behavioral bridge, not as a UI-only label.

## 14. Backend / API Expectations

The blueprint strongly expects true nested channels, but allows a compatibility bridge for v1 if migration scope is too high. The implementation report must declare which path is chosen.

Possible data model:

```text
verses
  id, owner_subaccount_id, slug, name, recipe='channel_hub', created_at

chatrooms
  id, verse_id, slug, name, glyph, accent, topic,
  default_restriction_set jsonb,
  is_private bool, role_policy enum,
  position int, created_at, updated_at

channels
  id, chatroom_id, slug, name, kind enum('text','announcements','media','rules'),
  topic, posting_mode enum('free','slow','announcements','cooldown'),
  content_shape enum('text','images','links','media'),
  read_policy enum('public','members','invited','mod','owner'),
  write_policy enum('public','members','invited','mod','owner'),
  age_gated bool, length_cap int, upload_cap int, slow_mode_seconds int,
  position int, created_at, updated_at

messages
  id, channel_key text,
  channel_id fk -> channels.id nullable during migration

channel_pinned_messages
  channel_id, message_id, pinned_by, pinned_at

channel_reads
  member_subaccount_id, channel_id, last_read_at, muted bool
```

Read APIs:

```text
GET /verses/:id/structure
GET /verses/chat/messages?channelKey=...&limit=50
GET /verses/:id/presence?channelKey=...
GET /verses/:id/suggestedChannels?roomId=...
GET /verses/:id/restrictions?channelId=...
```

Write APIs:

```text
POST /verses/:id/chatrooms
PATCH /verses/:id/chatrooms/:roomId
DELETE /verses/:id/chatrooms/:roomId

POST /verses/:id/chatrooms/:roomId/channels
PATCH /verses/:id/channels/:channelId
DELETE /verses/:id/channels/:channelId

POST /verses/chat/send
POST /verses/chat/presence/heartbeat
POST /verses/chat/read

POST /verses/:id/invite
POST /verses/:id/setupTasks/:task/done
```

Backend needs:

- Chatroom/channel CRUD.
- Restrictions and permissions storage.
- Suggested channel generation/storage or recipe-driven emission.
- Read markers and unread counts.
- Presence keyed by channel or channel key.
- Invite endpoints for link, QR, expiry, max uses.
- Setup task state, local-only or persisted.
- Degraded support state from a single runtime source.
- Structured `{ error, reason, retryAfter }` failures.

## 15. Compiler / Manifest Expectations

- New recipe id under `chat_community`: `channel_hub`.
- Builder selectable; likely default for new `chat_community` Verses.
- Manifest: `recipe.key = "channel_hub"`.
- Manifest starter: `recipe.starter` in `cozy_crew | topic_network | staff_and_stage`.
- Runtime: `blockMode = "self_verse"`.
- Region policy: `shape: "four_region_chat"`.
- Behavior policy: `chat.presence = { pollMs, heartbeatMs }`, `chat.unread = { mode: "lastReadAt" }`, `chat.invite = { defaultExpirySec }`.
- Starter structure: compile-time table emitting `chatrooms[]`, `channels[]`, and `suggestedChannels[]`.
- Block variants: channel header variant, pinned strip, restriction pill, posting mode, content shape, presence degraded, owner control handlers, and responsive viewport prop.
- Recipe options: starter shape, invite default expiry, chatroom accents/glyphs, default restrictions.
- Validation rules: reject 0-chatroom Verses post-compile; reject missing `conversation` or `topbar`; allow `four_region_chat` only for self-verse `channel_hub`.
- Predefined compatibility: Aesthetic, Tech, Anime, and Car remain on `three_region`.

## 16. CSS / Responsive Expectations

Style direction:

- Production UI should translate the paper/wireframe blueprint into Rora's dark premium product style.
- Preserve layout and UX intent, not the literal paper visual treatment.
- Use composed dark surfaces, hairlines, one current accent, and dense desktop rhythm.
- Avoid gradients, dorm purples, neon edges, glassmorphism, animated mesh backgrounds, and generic AI sparkle iconography.

Layout requirements:

- CSS grid for shell.
- Flex for headers and composer.
- Subgrid where supported.
- Desktop grid: `64px 256px 1fr 280px`, rows `54px 1fr`.
- Tablet grid: `64px 1fr 220px`, rows `48px 1fr`.
- Mobile stack: `48px 36px 1fr 56px`.
- `height: 100dvh` on shell.
- Regions use `min-height: 0` so inner scroll works.

Scroll ownership:

- Room rail, channel column, message list, and member rail each own scroll.
- Page itself does not scroll on desktop.
- Sticky header and sticky composer in all viewports.
- Mobile tab strip sticky inside stage scroll.

Anti-generic-dashboard rules:

- Do not remove the chatroom rail.
- Do not collapse empty rails into blank space.
- Do not hide the composer behind a modal.
- Do not bury owner controls only in settings.
- Do not stack desktop regions vertically on mobile.
- Do not render channels as visual labels without data backing.

## 17. Predefined Verse Safety

Self-verse changes must not leak into predefined Verses.

- New blocks are self-verse-only: VerseStrip, ChatroomRail, ChannelList, OwnerSetup, SuggestedChannels, InviteAffordance, ChannelEmptyState.
- `regionPolicy.shape = "four_region_chat"` is self-verse-only.
- Recipe identity badge is self-verse-only.
- CSS selectors must be scoped under `.recipe-channel-hub`.
- Do not style under `.v-aesthetic`, `.v-tech`, `.v-anime`, or `.v-car`.
- New block props must route through `verseRuntimeContext` with a `recipeKey` guard.
- Self-verse-only manifest fields include `recipe.starter`, `recipe.starterStructure`, `chat.presenceShape`, and `chat.restrictionMap`.
- Behavior hooks should not change predefined chat send, message fetch, presence heartbeat, or compiler behavior without guardrails.
- Regression checks are required for Aesthetic, Tech, Anime, and Car after compiler or renderer changes.

## 18. QA / Screenshot Requirements

Required screenshots:

- Desktop 1440 x 900: empty owner state, post-create and pre-setup.
- Desktop 1440 x 900: populated Topic Network shape with roughly 30 messages.
- Tablet 834 x 1112: active channel with members tab visible.
- Tablet 834 x 1112: channels tab open.
- Mobile 390 x 844: active channel.
- Mobile 390 x 844: drawer open.
- Mobile 390 x 844: owner sheet open.
- Restricted channel: members-only and no access.
- Announcements-only: member view with composer disabled.
- Support degraded: banner visible.
- Aesthetic predefined Verse regression.

Required checks:

- No horizontal overflow at tested widths.
- Active channel name, composer, and send are always visible.
- No empty rails or dead panels.
- Owner controls visible to owners and hidden from members.
- Member controls visible to members without ghosted owner controls.
- Empty states render copy plus at least one CTA.
- Verse identity visible in every viewport.
- `four_region_chat` compiles.
- Validator rejects 0-chatroom Verses.
- Existing `chat/send`, `chat/messages`, and `presence/heartbeat` still pass.
- Predefined Verses unchanged.

## 19. Implementation Risks / Open Questions

- True channels vs compatibility layer: choose real `channels` table now if migration cost is acceptable; otherwise use the documented composite-key bridge and declare the tradeoff.
- Migration scope: existing chatrooms need a `general` auto-channel mapping, and message reads may need payload-build remapping.
- Current chatroom/message architecture may assume `chatRooms -> messages`; this recipe needs `chatrooms -> channels -> messages`.
- Owner controls depth: full roles editor, scheduled posts, and auto-mod are deferred, but UI floor should reserve space.
- Behavior-policy additions: unread, invite, setup tasks, and channel presence need explicit behavior contracts.
- Route/state management: active room/channel must be URL-addressable and recover gracefully.
- Mobile drawer complexity: drawer, tab strip, owner sheet, and keyboard-aware composer must work together.
- Support system integration: `supportState` must be reliable and avoid leaking internal details to members.
- Validator allow-list: likely needs extension for `four_region_chat`.
- Recipe key propagation: confirm every block receives `recipeKey` or equivalent runtime guard.

## 20. Claude Code Execution Notes

- Read the archived raw HTML first: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html`.
- Read this extracted spec second: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md`.
- Invoke `rora-recipe-implementation-coordinator` first if that agent exists in the implementation environment.
- Use subagents for codebase audit, backend/API design, compiler/manifest changes, frontend blocks/layout, and QA where available.
- Do not fake nested channels as labels. Implement true channels or a documented composite-key bridge.
- Do not one-off hardcode for `channel_hub`; add reusable recipe/block/region machinery.
- Preserve predefined Verses with explicit guards and regression screenshots.
- Match the blueprint faithfully: two-rail hub, sticky stage, mobile drawer, owner setup, nine empty states, and restriction UI floor.
- Run QA recursively until pass, including screenshots and predefined regression checks.
- Declare fixed, partially fixed, deferred, and audit mismatch items in the implementation report.
