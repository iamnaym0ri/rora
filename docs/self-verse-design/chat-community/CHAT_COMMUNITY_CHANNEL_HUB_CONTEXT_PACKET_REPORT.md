# Chat Community Channel Hub Context Packet Report

Date: 2026-05-08
Branch: `phase11ux/chat-community`

## Files Created

- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md`
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CLAUDE_DESIGN_PROMPT.md`
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md`
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md`
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET_REPORT.md`

## What Each File Is For

- `CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md`: full context packet for Claude Design, including product model, current architecture clues, design authority, relevant repo files, agent setup, and design pass/fail gates.
- `CHAT_COMMUNITY_CHANNEL_HUB_CLAUDE_DESIGN_PROMPT.md`: ready-to-paste Claude Design prompt that names the branch, file paths, skills to use if available, expected output, and constraints.
- `CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md`: required blueprint structure Claude Design should fill in so Claude Code receives implementation-ready product design.
- `CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md`: acceptance gates for design and later Claude Code implementation.
- `CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET_REPORT.md`: this summary report.

## Assumptions

- `channel_hub` is the internal recipe key unless Claude Design or Claude Code discovers a stronger existing naming convention.
- `Room Network` is the preferred user-facing name, with `Channel Hub`, `Community Channels`, `Room Server`, and `Topic Network` kept as alternatives.
- The ideal product model is `Verse -> chatrooms -> channels -> messages`.
- Current implementation appears closer to `chatrooms -> messages`, with `chatRooms` and `channelKey` used as room-like routing/message keys.
- Claude Design should define the ideal model; Claude Code will later decide between true nested semantics, a compatibility layer, or staged migration.
- The exact "latest Phase 10B closeout report" was not found by name, so the packet points to the nearest available self-verse reports and tooling docs.

## Exact Next Step For The User

Open Claude Design and paste:

```text
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CLAUDE_DESIGN_PROMPT.md
```

Claude Design should inspect the pushed branch:

```text
phase11ux/chat-community
```

Then it should read:

```text
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_CONTEXT_PACKET.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_BLUEPRINT_TEMPLATE.md
docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md
```

## Product Code Status

Product code was untouched in this packet pass.

No compiler logic, blocks, CSS, backend routes, frontend UI, or migrations were edited.

## Commit/Push Status

The working tree contained unrelated changes before this packet was created, including:

- `.claude/settings.local.json`
- `docs/parkingLot.md`
- previous untracked tooling docs and agent files under `.claude/agents/`, `docs/self-verse-design/tooling/`, and `docs/reports/`

Because the brief says to stop and report unrelated modified files instead of committing them, this packet was not committed or pushed by Codex.

