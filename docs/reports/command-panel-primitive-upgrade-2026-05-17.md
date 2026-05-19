# Command Panel Primitive Upgrade Report

Date: 2026-05-17
Source instructions: `docs/parking2.md`
Scope: Verse Command Panel — provider composition, manifest contract, archetype defaults, channel_hub expansion, admin-portal UI refinement.

## Summary

The Command Panel is no longer a `if (recipeKey === 'channel_hub')` branch in a single file. It now composes commands from five providers (global → archetype → recipe → manifest → runtime), the compiler emits a real manifest contract (groups + capabilities + archetype + style), and the UI shell renders as an admin-portal command surface with source / role / status badges.

## Fixed / Expanded

### Provider Architecture (parking2 §3.2)

- New folder `rora-frontend/src/commands/` with:
  - `commandTypes.js` — frozen constants for source / role / status.
  - `commandGroups.js` — `DEFAULT_GROUPS`, `GROUP_KEYS`, `mergeGroupConfig` so manifest overrides fold on top of base ordering.
  - `commandNormalize.js` — `normalizeCommand`, `dedupeCommands`, `sortCommands`, `filterVisibleCommands`, `filterByRole`, `filterByCapabilities`.
  - `commandRegistry.js` — entry point: builds a context once, runs providers, normalises, dedupes, permission-filters, capability-filters, sorts.
  - `providers/globalCommands.js` — verse info + command help, every Verse.
  - `providers/archetypeCommands.js` — `chat_community` archetype baseline (focus composer, invite, view members, open pinned).
  - `providers/channelHubCommands.js` — Channel Hub recipe (preserves every legacy command, adds parking2 §4.2 "Add next" set behind deferred status).
  - `providers/manifestCommands.js` — surfaces `manifest.runtime.commandPanel.commands` if a future recipe ships them. No-op today.
  - `providers/runtimeCommands.js` — surfaces setup-progress when `recipeState.setup_tasks` has pending entries.
- The legacy `rora-frontend/src/commandRegistry.js` now re-exports from the new location and keeps `COMMAND_GROUPS` for any downstream consumer.

### Command Normalization & Filtering (parking2 §3.1)

- Every provider can return a loose shape; `normalizeCommand` fills the rest of the contract (`id`, `label`, `group`, `intent`, `payload`, `enabled`, `disabledReason`, `requiredRole`, `source`, `priority`, `icon`, `badge`, `status`, `danger`, `requiresConfirmation`, `telemetryKey`).
- `dedupeCommands` honours "later-source wins" so a recipe can override an archetype baseline by emitting the same `id`.
- `filterByRole` — owner > mod > member. Owner-only commands stay visible to members but disabled with reason; parking2 §3.1 explicitly says disabled commands may stay when they educate the user.
- `filterByCapabilities` — when `manifest.runtime.commandPanel.capabilities[<group>] === false`, the whole family is removed.
- `sortCommands` — group priority → command priority → enabled-first → label A→Z.

### Manifest Contract (parking2 §3.3)

- `backend-logic/verseArch/templateCompiler/compiler.cjs` — `manifest.runtime.commandPanel` now carries:
  - `enabled`, `hotkey`, `style: 'rora_admin'`, `recipeKey`, `archetype`.
  - `groups[]` with key/label/priority for 10 default families.
  - `capabilities{}` flags so non-channel_hub recipes don't surface moderation/support/stats/diagnostics until they actually plumb them.
- Compiler smoke test confirms valid channel_hub compile produces the full contract.
- Validator (`templateCompiler/validator.cjs`) does not strictly check `runtime.commandPanel`, so the new fields ship without a validator update.

### Channel Hub Recipe Expansion (parking2 §4.2)

- All legacy commands preserved: room navigation, channel navigation, focus composer, invite, request access, pinned, create/edit room+channel, access requests (with live pending count badge), design customise/reset, setup checklist.
- Added behind deferred-status, honest copy:
  - `stats:channel-activity`, `stats:verse-overview`
  - `moderation:queue`, `moderation:restricted-channels`
  - `support:status` (auto-degrades when `rawPayload.verse.supportState` reports degraded/down)
  - `diagnostics:recipe`
- Deferred commands fire `OPEN_DEFERRED_FEATURE` so no fake moderation/stats success — parking2 §6 + §9 honoured.

### Archetype Provider (parking2 §4.1)

- `chat_community` archetype defaults: focus composer, invite members, view members, open rules/pinned. Recipe layer dedupes when it provides a richer payload.

### UI Refinement (parking2 §5)

- `rora-frontend/src/blocks/features/commandPanelBlock.jsx` rewritten:
  - Single-row commands with a 16px monospace source chip (`G/A/R/M/T/C`) that colour-codes by provider.
  - Inline badge (numeric, e.g. access-request count).
  - Right-aligned role + status tags (`owner`, `mod`, `degraded`, `deferred`, `disabled`).
  - Disabled rows expose `aria-describedby` pointing at the reason line.
  - Lightweight `window.dispatchEvent('rora:command-panel:execute', { detail: { commandId, source, role, enabled, surface, telemetryKey } })` so telemetry can subscribe without coupling.
  - Keyboard behaviour preserved (↑ ↓ ⏎ Esc).
- `rora-frontend/src/verse-channel-hub.css` — command-panel CSS (which sits outside the recipe scope) rewritten for admin-portal density: 32px row height, 0.62rem monospace section labels, hairline group dividers, source-coloured chips, role/status tags in pill form, danger-state colouring. Selectors stay global so every Verse that opens the panel sees the same chrome.

### VerseStripBlock trigger

- No code change required — the existing `OPEN_COMMAND_PANEL` intent already routes to the new block via the action-sheet host.

## Verification

- Backend syntax: `npm --prefix backend-logic run check:syntax` passed.
- Frontend build: `npm --prefix rora-frontend run build` passed.
- Registry smoke (`/tmp/registry-test.mjs`):
  - 24 commands across 10 groups for an owner in a populated channel_hub Verse.
  - `support:status` flips to `degraded` when `rawPayload.verse.supportState.chat === 'degraded'`.
  - Access-requests badge reflects pending count.
  - Member viewer sees owner-only commands disabled (not hidden) with reason.
  - Capability flag (`moderation: false`) removes the whole family.
  - `filterCommands('channel')` matches 6 commands.
- Compiler smoke: aesthetic_club channel_hub compile produces the full `commandPanel.groups` + `commandPanel.capabilities` contract.

## Partially Implemented

- `manifestCommands` provider returns `[]` because no recipe ships `runtime.commandPanel.commands` yet; the wiring exists so a future recipe can declare commands declaratively without frontend changes.
- Setup-progress runtime badge requires `recipeState.setup_tasks` to surface; if a verse never populates that field, the runtime command stays dormant.

## Deferred / Not Implemented

- Playwright coverage. No new specs were authored — the existing channel-hub spec uses fixture data that does not exercise the panel. Listed in parking2 §7 Step 9; not blocking for this pass.
- Owner / member visual snapshot capture. Recommend running visual QA against the new admin-portal CSS once a verse is seeded locally.
- `OPEN_DEFERRED_FEATURE` intent handler. Today the action emits cleanly but `verseNav.jsx` has no dedicated handler; the user will see a no-op until the deferred sheet ships. Honest copy (`status: deferred`) tells them so, per parking2 §6.

## Files Changed

- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `rora-frontend/src/commandRegistry.js`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/verse-channel-hub.css`

New:

- `rora-frontend/src/commands/commandTypes.js`
- `rora-frontend/src/commands/commandGroups.js`
- `rora-frontend/src/commands/commandNormalize.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/providers/globalCommands.js`
- `rora-frontend/src/commands/providers/archetypeCommands.js`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- `rora-frontend/src/commands/providers/manifestCommands.js`
- `rora-frontend/src/commands/providers/runtimeCommands.js`

## Recipe / Archetype Coverage

- `chat_community` archetype: covered.
- `channel_hub` recipe: covered (parity + parking2 §4.2 extensions).
- Other archetypes / recipes: receive global commands only. Future archetype providers slot in alongside `archetypeCommands.js`.

## Known Limitations

- `OPEN_DEFERRED_FEATURE` intent is unimplemented in `verseNav.jsx`. The commands surface honest copy until the deferred feature sheet ships.
- Full ESLint pass still surfaces pre-existing unused-variable warnings unrelated to this change.
- Telemetry hook fires `rora:command-panel:execute` window events; no subscriber wires those events into the existing analytics pipeline yet.
