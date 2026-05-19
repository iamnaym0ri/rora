# Channel Hub Blueprint Ingestion Report

## Summary

- Recipe: `chat_community` / `channel_hub`
- User-facing name: `Room Network`
- Branch named in source instructions: `phase11ux/chat-community`
- Temporary dump file used: `docs/blueprint.html`
- Canonical raw HTML artifact: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html`
- Extracted Markdown spec: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md`
- Blueprint/session date found in source: 2026-05-08

## Files Created

- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html`
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/references/channel_hub_reference_index.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_blueprint_ingestion_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/.gitkeep`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/.gitkeep`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/before/.gitkeep`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/.gitkeep`

## Extraction Method

1. Read `docs/parkingLot.md` for the archival and extraction instructions.
2. Read `docs/blueprint.html` and confirmed it contains the full Room Network / Channel Hub blueprint.
3. Created the canonical recipe archive folder structure under `docs/self-verse-design/chat-community/recipes/channel_hub/`.
4. Copied `docs/blueprint.html` to `design/channel_hub_blueprint_v1.html` without rewriting the HTML.
5. Verified the source and canonical HTML SHA-256 hashes match.
6. Extracted the implementation-facing requirements from the HTML blueprint into `design/channel_hub_blueprint_v1.md`, preserving the hierarchy, regions, blocks, responsive behavior, backend/API expectations, compiler/manifest expectations, safety notes, QA matrix, and open questions.
7. Created a reference index that links the canonical archive to the original context packet, Claude Design prompt, blueprint template, pass/fail gates, and future implementation artifacts.

## Key Design Findings

- The selected navigation model is the Two-Rail Hub: a chatroom glyph rail plus a channel column.
- The product thesis is conversation-first: Verse -> chatrooms -> channels -> messages.
- The desktop layout requires a topbar, room rail, channel rail, active channel stage, member rail, and sticky composer.
- Tablet collapses the member rail into a channel/member tab column.
- Mobile is a primary target with an active-channel first screen, room/channel drawer, sticky tab strip, and docked composer.
- The design requires nine explicit empty states, all with forward actions.
- Owner controls must be inline and contextual, not buried only in settings.
- Restriction UI must reserve room for role/membership, posting mode, content-shape, and volume/safety policies on day one.
- Production styling should translate the paper wireframe into Rora's dark premium product style while preserving UX intent.

## Major Implementation Requirements

- Add or emulate a nested `chatrooms -> channels -> messages` model.
- Add `four_region_chat` region policy for self-verse `channel_hub`.
- Add new or variant blocks for Verse strip, chatroom rail, channel list, channel stage, member rail, pinned rules, owner setup, suggested channels, invite affordances, and channel empty states.
- Add recipe starter structures: `cozy_crew`, `topic_network`, and `staff_and_stage`.
- Add or extend APIs for structure, suggested channels, restrictions, read markers, invites, setup tasks, chatroom CRUD, and channel CRUD.
- Preserve existing chat send, messages, and presence heartbeat contracts.
- Gate all new layout, CSS, manifest, and behavior changes so predefined Verses remain unchanged.
- Produce the full screenshot and QA matrix before marking implementation complete.

## Backend / Migration Likelihood

Backend and database work appear likely.

The blueprint recommends a real `channels` entity, `channel_pinned_messages`, and `channel_reads`, with existing messages bridged by either `channel_id` or a composite `channelKey` such as `{chatroom_slug}::{channel_slug}`. It allows a compatibility layer if the migration is too large for v1, but requires that choice to be documented in the implementation report.

## Blueprint Clarity

The blueprint is clear enough for Claude Code to implement from. It includes product thesis, navigation decision, responsive layouts, region policy shape, block map, empty states, restriction model, starter structures, data model expectations, API expectations, compiler/manifest expectations, CSS expectations, predefined Verse safety notes, QA expectations, pass/fail gates, deferred items, and open questions.

## Ambiguity Found

- Whether to implement a real `channels` table in v1 or ship a composite-key bridge first.
- Whether `regionPolicy.shape` currently accepts new shape ids or needs validator allow-list changes.
- Whether owner setup checklist state should remain local for v1 or be backend-tracked immediately.
- Whether presence should be keyed per-channel or per-Verse with front-end aggregation.
- Whether every block render currently receives `recipeKey` through `verseRuntimeContext`.

## Status

- Fixed: canonical archive structure created.
- Fixed: raw HTML preserved in canonical recipe path.
- Fixed: implementation-facing Markdown spec extracted.
- Fixed: reference index created.
- Fixed: ingestion report created.
- Deferred: product implementation, backend changes, migrations, compiler changes, frontend changes, screenshots, and QA execution.
- Audit mismatch items: none identified during ingestion.

## Next Step

Create the Claude Code implementation brief from the archived HTML and extracted Markdown spec, then run the implementation pass against the `channel_hub` recipe without modifying predefined Verse behavior.
