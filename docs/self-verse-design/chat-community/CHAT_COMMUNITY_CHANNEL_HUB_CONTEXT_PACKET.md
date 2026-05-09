# Chat Community Channel Hub Context Packet

Branch: `phase11ux/chat-community`
Internal recipe key: `channel_hub`
Suggested user-facing recipe name: `Room Network`

## Purpose

This packet prepares Claude Design to design the first serious product-grade recipe for Rora's Verse Composition Intelligence phase.

This is not an implementation brief for Codex or Claude Code yet. It is a design context packet. Claude Design should use it to produce a complete product, UX, visual, and implementation blueprint for a Chat Community recipe that Claude Code can later build faithfully.

The core instruction for Claude Design:

> You are not limited by the current implementation. Design the product-grade recipe the archetype deserves. If Rora lacks the architecture to support your design, state exactly what Claude Code must build. Your blueprint is the target spec. Claude Code is the builder.

## Why This Phase Exists

Rora's self-verse architecture is now mostly real:

- Self-verses are instance-native.
- Self-verses are manifest-driven.
- Self-verses are region-aware.
- Self-verses are behavior-aware.
- Self-verses are support-aware.
- Self-verses expose owner control surfaces.
- Self-verses are separated from predefined Verse behavior through `manifest.runtime.blockMode = "self_verse"` and related boundary work.

The technical architecture can mint independent self-verse spaces. The product-quality layer is still weak.

Recent self-verse screenshots and audits show recurring problems:

- Empty panels that communicate no product purpose.
- Generic three-region layouts reused across archetypes.
- Hidden or underpowered primary actions.
- Blocks that feel randomly arranged.
- Regions that behave like buckets rather than intentional app surfaces.
- Empty states that feel dead instead of guiding the first owner/member action.
- Self-verses that are technically independent but do not feel like polished social products.

The next evolution is to move Rora from:

```text
a self-verse architecture that works
```

to:

```text
a product-grade Verse generator that can mint polished, app-like social worlds
```

The first pilot is the Chat Community `channel_hub` recipe.

## Target Archetype

Archetype key:

```text
chat_community
```

Meaning:

`chat_community` is for conversation-first Verses. These Verses are social worlds organized around live rooms, channels, member presence, and recurring group interaction.

Current architecture clue:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` defines `chat_community` as a conversation-first community world.
- Its current defaults include `defaultSurface: "messages"`, `defaultStyleProfile: "dense_command"`, `messagesRouteMode: "community_panel"`, and a three-region model with `room-list`, `conversation`, and `member-list` roles.
- This is a good starting signal, but it is not yet a full product-grade Channel Hub recipe.

Future chat recipes may be more specialized:

- Video-call-heavy rooms.
- Creator-led lounges.
- Profile-heavy member circles.
- Global-chat-focused worlds.
- Private-circle communities.
- Event or stage communities.

This packet is only for the first root model: a Discord-inspired but Rora-native community channel hub.

## Target Recipe

Internal recipe key:

```text
channel_hub
```

Suggested user-facing name:

```text
Room Network
```

Alternative user-facing names Claude Design may evaluate:

- Channel Hub
- Community Channels
- Room Server
- Topic Network

Use `channel_hub` as the internal recipe key unless repo naming conventions discovered during design strongly indicate another internal naming pattern.

## Product Model

This recipe should behave like a Discord-inspired community structure, but it must be Rora-native.

The ideal hierarchy:

```text
Verse
  chatrooms
    channels
      messages
```

Important distinction:

- In Discord, the root metaphor is a server.
- In Rora, the root social world is the Verse.
- Inside the Verse, the main community structure is chatrooms.
- Each chatroom can contain one or many channels.
- Each channel is a simple chat stream.

Simple community example:

```text
Main Chatroom
  general
```

Deeper community example:

```text
Main Chatroom
  general
  introductions
  announcements
  questions

Media Chatroom
  music
  edits
  drops

Staff Chatroom
  mod-log
  planning
```

Design requirement:

The same default recipe must gracefully support both simple and deep communities. A new owner should not need to understand data modeling to get a useful default. A deeper community should not feel trapped in a one-room toy model.

## Current Implementation Question

The current system appears to support something closer to:

```text
chatrooms -> messages
```

Current code clues:

- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` defines `chatRooms` with `name`, `topic`, and `is_private`.
- `backend-logic/verseArch/templateCompiler/compiler.cjs` emits `payload.chatRooms` and uses a `primaryChatRoomName` as `channelKey`.
- `rora-frontend/src/blocks/features/chatBlock.jsx` resolves a room from `room_id`, `roomId`, or `channelKey`, then loads messages for that room-like key.
- `rora-frontend/src/blocks/features/chatLobby.jsx` lists rooms and opens an active room.
- `rora-frontend/src/blocks/features/chatroomMembersBlock.jsx` reads presence by `channelKey`.
- `rora-frontend/src/verseNav.jsx` can override regions to open a room chat and member list.

This packet must not hide the gap. Claude Design should describe the ideal structure. Claude Code will later decide whether the implementation should use:

1. True nested channel semantics.
2. A clean compatibility layer that groups current room-like records into chatroom/channel UX.
3. A staged data-model path where the first implementation supports the design through an interim contract while preserving future migration room.

Claude Code must not silently fake nested channels with weak UI unless the Claude Design blueprint explicitly allows a staged compatibility layer and names its tradeoffs.

## Discord-Inspired, Rora-Native Boundary

Allowed inspiration:

- Server-like community organization.
- Topic channel hierarchy.
- Left-side navigation energy.
- Active chat center.
- Channel header.
- Message composer.
- Member and presence rail.
- Role-aware community controls.
- Pinned guidance and announcement context.
- Owner/moderator tools near the surfaces they affect.

Not allowed:

- Copying Discord branding.
- Copying Discord's exact visual styling.
- Copying Discord's layout without adapting it to Rora.
- Producing a cheap clone.
- Designing a generic dark dashboard.

Rora-native qualities:

- Dark, premium, composed surfaces.
- A sense of a self-contained social world, not a workspace admin panel.
- Owner-aware controls that feel native to Verse creation.
- Member-aware presence and social cues.
- Support-aware state indicators when relevant.
- Clear Verse identity at the root.
- App-like polish without copying another product's brand language.

## Default Experience Requirement

The default must feel ready to use immediately.

A user should not create a Channel Hub Verse and see a blank canvas. The default should feel like:

```text
I just made a real community space in minutes.
```

It must not feel like:

```text
Rora generated some empty boxes.
```

Required default qualities:

- Clear community home layout.
- Obvious chatroom/channel navigation.
- Obvious active channel surface.
- Visible member/presence context.
- Primary action to send or start a message.
- Visible owner controls.
- Visible invite and create actions.
- Helpful empty states.
- Starter channel structure.
- Optional suggested starter channels.
- Mobile-friendly navigation.

Suggested starter structure for Claude Design to refine:

```text
Welcome
  start-here
  announcements

Community
  general
  introductions
  questions

Media
  drops
  links
```

For a simpler default, Claude Design may collapse this into fewer channels, but the design must still show how deeper communities scale.

## Restrictions And Permissions Concepts

Claude Design should include restriction concepts in the blueprint even if Claude Code later stages implementation.

Possible restriction types:

- Age-restricted chatroom or channel.
- Content-type restricted channel:
  - images only
  - links only
  - text only
  - announcements only
  - media allowed
- Volume/content-limit rules:
  - slow mode
  - message length limit
  - upload limit
  - cooldown
- Role/permission restriction:
  - owner only
  - moderators only
  - members only
  - invited members only
- Topic restriction:
  - channel purpose
  - channel rules
  - pinned guidance

The default UI does not need to expose every restriction. It does need to leave conceptual and spatial room for them:

- Channel badges.
- Lock or role indicators.
- Rules/purpose panel.
- Owner edit affordances.
- Composer disabled states.
- Member-facing explanations when access is restricted.

## Claude Design Authority Model

Claude Design is the product designer, UX architect, visual architect, and recipe planner.

Claude Design is not merely improving the current UI. Claude Design should design the ideal product-grade Channel Hub recipe inside Rora's constraints.

Allowed freedom:

- Invent the ideal visual layout.
- Define desktop/tablet/mobile UX.
- Define chatroom/channel interaction patterns.
- Define owner/member controls.
- Define restriction/permission UX.
- Define empty-state behavior.
- Define support indicators.
- Define channel navigation behavior.
- Define new blocks or variants needed.
- Define new region roles needed.
- Define new compiler/manifest needs.
- Define backend/API/data-model expectations.
- Define what migrations may be required.
- Define how the final default should feel.

Required constraints:

- Stay inside the `chat_community` archetype.
- Stay inside the `channel_hub` recipe goal.
- Remain Rora-native.
- Do not directly copy Discord's branding or exact visual style.
- Do not design a generic dashboard.
- Do not leave dead empty panels.
- Treat predefined Verse safety as an implementation concern.
- Output concrete implementation requirements for Claude Code.

## Claude Design Must Output

Claude Design must produce a real blueprint, not a shallow feature list.

Required output:

1. Visual product direction:
   - What the default Channel Hub looks like.
   - How the layout feels.
   - What the user sees first.
   - What makes it Rora-native.
   - What makes it not a Discord clone.

2. UX structure:
   - How chatrooms are navigated.
   - How channels are nested and displayed.
   - How active channel chat works.
   - How header, composer, member rail, and context panels work.
   - How owner and member actions surface.
   - How empty states guide the first actions.

3. Responsive design:
   - Desktop layout.
   - Tablet layout.
   - Mobile layout.
   - Mobile channel drawer or equivalent.
   - Scroll ownership.
   - Sticky header/composer behavior.

4. Feature blueprint:
   - Chatrooms.
   - Channels.
   - Messages.
   - Restrictions.
   - Content rules.
   - Permissions.
   - Role-aware states.
   - Starter channel suggestions.
   - Owner setup controls.
   - Invite/create controls.

5. System requirements for Claude Code:
   - Required blocks.
   - Required block variants.
   - Required region contracts.
   - Required behavior policies.
   - Required compiler/manifest changes.
   - Required backend/API changes.
   - Required migrations if the design needs them.
   - Required CSS/responsive systems.
   - Required tests/screenshots.

6. Pass/fail criteria:
   - What must be true for Claude Code's implementation to count as faithful.
   - What visual/UX failures should block acceptance.

Claude Design must not output vague statements like:

- "make it cleaner"
- "add better chat UI"
- "use a Discord-like layout"

The blueprint must be implementation-ready product design.

## Claude Code Builder Contract

After Claude Design produces the blueprint, Claude Code becomes the builder.

Claude Code must:

- Treat the blueprint as the target spec, not inspiration.
- Inspect current architecture before implementation.
- Implement reusable system upgrades instead of one-off hacks.
- Preserve predefined Verse safety.
- Run screenshots/tests.
- Iterate until implementation matches the blueprint or document exact blockers.

If the blueprint requires nested channels:

- Claude Code must inspect current chatroom/message architecture.
- If current architecture only supports `chatrooms -> messages`, Claude Code must decide whether to implement true `chatroom -> channel -> message` semantics, a clean compatibility layer, or a staged migration path.
- Claude Code must not silently fake nested channels with weak UI unless the blueprint explicitly allows that tradeoff.

If the blueprint requires new region behavior:

- Claude Code must update region policy and region orchestration contracts.
- Claude Code must not hardcode layout CSS for one screen.

If the blueprint requires new block behavior:

- Claude Code must add reusable block variants, props, and contracts.
- Claude Code must not create one-off conditionals that only work for `channel_hub`.

If the blueprint requires restrictions:

- Claude Code must identify required frontend, backend, API, and data-model support.
- Claude Code must implement it or clearly report the exact blocker.

The final implementation must improve the Verse generation system itself, not just make one screenshot look better.

## Relevant Repo Files For Claude Design

Claude Design should inspect these files on branch `phase11ux/chat-community`.

Frontend:

- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseContext.js`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verseBuilderCatalog.js`
- `rora-frontend/src/blocks/blockShell.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/chatLobby.jsx`
- `rora-frontend/src/blocks/features/chatroomMembersBlock.jsx`
- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- `rora-frontend/src/blocks/features/navBarBlock.jsx`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`

Backend/compiler:

- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/behaviorContract.cjs`
- `backend-logic/verseArch/templateCompiler/validator.cjs`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `backend-logic/verseArch/shared/verseRuntimeContext.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`

Docs:

- `docs/self-verse-design/tooling/RORA_VERSE_COMPOSITION_TOOLING_SETUP_REPORT.md`
- `docs/self-verse-design/tooling/RORA_AGENT_SETUP_REPORT.md`
- `docs/self-verse-design/tooling/RECIPE_BLUEPRINT_EXPECTATIONS.md`
- `docs/self-verse-design/tooling/VISUAL_QA_RUBRIC.md`
- `docs/self-verse-design/tooling/CHAT_COMMUNITY_RECIPE_WORKFLOW.md`
- `docs/reports/self-verse-playwright-ui-audit-2026-05-05.md`
- `docs/reports/self-verse-pre-push-audit-2026-05-04.md`
- `docs/reports/self-verse-block-chat-refine-2026-05-04.md`
- `docs/reports/self-verse-owner-panel-layout-refine-2026-05-04.md`

Note: the brief asks for the latest Phase 10B closeout report. If that exact filename is not present, use the latest self-verse reports and tooling setup docs listed above as nearest available context.

## Claude Code Agents Available Later

Claude Code has project-local agents available under `.claude/agents/`. Claude Design does not need to invoke them, but its blueprint should be written so these agents can review it later.

Key agents:

- `rora-recipe-implementation-coordinator`
- `rora-codebase-explorer`
- `rora-compiler-manifest-reviewer`
- `rora-block-contract-reviewer`
- `rora-region-orchestration-reviewer`
- `rora-behavior-algorithm-reviewer`
- `rora-empty-state-reviewer`
- `rora-product-ux-reviewer`
- `rora-css-responsive-reviewer`
- `rora-predefined-regression-reviewer`
- `rora-playwright-qa-runner`
- `rora-visual-qa-reviewer`

Expected Claude Code flow after design:

1. `rora-recipe-implementation-coordinator` maps the blueprint into implementation tasks.
2. `rora-codebase-explorer` maps current implementation surfaces.
3. Contract reviewers inspect compiler, manifest, block, region, behavior, and responsive plans.
4. Claude Code implements reusable system changes.
5. QA agents capture screenshots and evaluate visual/product quality.
6. Predefined regression reviewer verifies Aesthetic and other predefined Verses remain sealed.

## Design Pass/Fail Gates

The Channel Hub design blueprint passes only if:

- It feels like a real app-like community product.
- It does not look like empty panels.
- It does not read as a generic dashboard.
- It is Rora-native and not a Discord clone.
- Chatroom/channel navigation is obvious.
- The active channel is obvious.
- The primary message/start action is obvious.
- Owner controls are visible.
- Member controls are visible.
- Invite/create actions are visible.
- Empty states feel alive and useful.
- Mobile behavior is designed, not deferred.
- The nested `chatrooms -> channels -> messages` intent is explicit.
- Restriction and permission concepts have a clear UX posture.
- Support-system indicators are addressed where relevant.
- The implementation handoff is concrete enough for Claude Code.
- Predefined Verse safety is named as an implementation requirement.

Automatic fail conditions:

- "Make it cleaner" without a concrete layout and system spec.
- "Discord-like" without Rora-native translation.
- A single center chat with no channel navigation model.
- Empty rails or placeholder panels.
- Mobile left as "stack it later."
- No owner control model.
- No empty-state model.
- No data/API/compiler/manifest expectations.
- No screenshot QA expectations.

## How Claude Design Should Start

Claude Design should inspect the pushed GitHub branch:

```text
phase11ux/chat-community
```

Claude Design should start by reading:

```text
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CLAUDE_DESIGN_PROMPT.md
```

Then read:

```text
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md
```

If Claude Design cannot access the branch directly, the user should paste or upload those files manually.

