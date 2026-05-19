# Claude Design Prompt: Chat Community Channel Hub

Paste this into Claude Design.

```text
You are Claude Design.

Your task is to design the first full product-grade Chat Community recipe for Rora's Verse Composition Intelligence phase.

Repository branch:

phase11ux/chat-community

Start by reading these files on the pushed GitHub branch:

docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CLAUDE_DESIGN_PROMPT.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md

Then inspect the relevant repo files listed in the context packet.

Use available web/product design skills if they exist in your environment, especially:

- design-taste-frontend
- redesign-existing-projects
- frontend design/product UX/design system critique skills with similar purposes

If those exact skills are unavailable, continue with your best product design, UX architecture, visual architecture, and implementation-handoff process. Do not block on unavailable skills.

Important authority model:

You are not limited by the current implementation. You are the product designer, UX architect, visual architect, and recipe planner. Design the product-grade Channel Hub recipe the Chat Community archetype deserves. If Rora lacks the architecture to support your design, state exactly what Claude Code must build. Your blueprint is the target spec. Claude Code is the builder.

Do not implement code.
Do not modify files.
Do not create a shallow redesign.
Do not copy Discord directly.
Do not output generic advice.
Do not merely improve the current weak UI.

Target archetype:

chat_community

Target recipe key:

channel_hub

Suggested user-facing recipe name:

Room Network

Design model:

This is a Discord-inspired community structure translated into Rora-native product language. The hierarchy should be:

Verse
  chatrooms
    channels
      messages

Rora's root social world is the Verse. Inside the Verse, the main community structure is chatrooms. Each chatroom can contain one or many channels. Each channel is a simple chat stream.

The current implementation may only support chatrooms -> messages. Your job is to define the ideal chatrooms -> channels -> messages product design clearly. Claude Code will later decide whether to implement true nested semantics, a clean compatibility layer, or a staged migration path. Do not hide the design intent.

The default must feel ready to use. A creator should make a Channel Hub Verse and feel:

"I just made a real community space in minutes."

Not:

"Rora generated some empty boxes."

Your blueprint must include:

1. Visual product direction
- What the default Channel Hub looks like.
- How the layout feels.
- What the user sees first.
- What makes it Rora-native.
- What makes it not a Discord clone.

2. UX structure
- How chatrooms are navigated.
- How channels are nested/displayed.
- How active channel chat works.
- How the channel header works.
- How the composer works.
- How the member/presence rail works.
- How owner/member actions surface.
- How empty states guide first actions.

3. Responsive design
- Desktop layout.
- Tablet layout.
- Mobile layout.
- Mobile channel drawer or equivalent.
- Scroll ownership.
- Sticky header/composer behavior.

4. Feature blueprint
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

5. System requirements for Claude Code
- Required blocks.
- Required block variants.
- Required region contracts.
- Required behavior policies.
- Required compiler/manifest changes.
- Required backend/API changes.
- Required migrations if your design needs them.
- Required CSS/responsive systems.
- Required tests/screenshots.

6. Pass/fail criteria
- What must be true for Claude Code's implementation to count as faithful.
- What visual/UX failures should block acceptance.

Required output format:

Use docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md as your output structure. Fill every section. If a section is intentionally deferred, say exactly why and what Claude Code should do later.

Relevant files to inspect:

Frontend:
- rora-frontend/src/Verse.jsx
- rora-frontend/src/verseContext.js
- rora-frontend/src/verseNav.jsx
- rora-frontend/src/verse.css
- rora-frontend/src/verseBuilderCatalog.js
- rora-frontend/src/blocks/blockShell.jsx
- rora-frontend/src/blocks/blockPayload.js
- rora-frontend/src/blocks/features/chatBlock.jsx
- rora-frontend/src/blocks/features/chatLobby.jsx
- rora-frontend/src/blocks/features/chatroomMembersBlock.jsx
- rora-frontend/src/blocks/features/dmThreadBlock.jsx
- rora-frontend/src/blocks/features/navBarBlock.jsx
- rora-frontend/src/blocks/features/feedBlock.jsx
- rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx

Backend/compiler:
- backend-logic/verseArch/templateCompiler/compiler.cjs
- backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
- backend-logic/verseArch/templateCompiler/behaviorContract.cjs
- backend-logic/verseArch/templateCompiler/validator.cjs
- backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs
- backend-logic/verseArch/shared/verseRuntimeContext.js
- backend-logic/verseArch/verseService.js
- backend-logic/verseArch/verseModel.js

Docs:
- docs/self-verse-design/tooling/RORA_VERSE_COMPOSITION_TOOLING_SETUP_REPORT.md
- docs/self-verse-design/tooling/RORA_AGENT_SETUP_REPORT.md
- docs/self-verse-design/tooling/RECIPE_BLUEPRINT_EXPECTATIONS.md
- docs/self-verse-design/tooling/VISUAL_QA_RUBRIC.md
- docs/self-verse-design/tooling/CHAT_COMMUNITY_RECIPE_WORKFLOW.md
- docs/reports/self-verse-playwright-ui-audit-2026-05-05.md
- docs/reports/self-verse-pre-push-audit-2026-05-04.md
- docs/reports/self-verse-block-chat-refine-2026-05-04.md
- docs/reports/self-verse-owner-panel-layout-refine-2026-05-04.md

Required design constraints:

- Stay inside chat_community.
- Stay inside channel_hub.
- Remain Rora-native.
- Do not copy Discord branding or exact visual style.
- Do not design a generic dashboard.
- Do not leave dead empty panels.
- Make the active channel, primary action, owner controls, member controls, invite/create actions, and mobile navigation obvious.
- Include restriction/permission concepts.
- Include support-system indicators where relevant.
- Include predefined Verse safety notes for Claude Code.

Your final answer must be a complete implementation-ready blueprint. Avoid vague phrases such as "make it cleaner", "add better chat UI", or "use a Discord-like layout" unless followed by concrete layout, behavior, contract, and QA details.
```

