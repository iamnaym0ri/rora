// PHASE 11UX command-panel-upgrade — Provider composition entry point.
//
// `getVerseCommands` is no longer a `recipeKey === ...` branch — it builds
// the context once and walks the provider chain (global → archetype →
// recipe → manifest → runtime), then normalizes, dedupes, permission/
// capability-filters, and sorts. Backwards-compatible exports (matching
// the legacy `commandRegistry.js`) keep CommandPanelBlock and any tests
// pointed at the old module unchanged.

import { buildCommands as buildGlobal }    from "./providers/globalCommands.js";
import { buildCommands as buildArchetype } from "./providers/archetypeCommands.js";
import { buildCommands as buildRecipe }    from "./providers/channelHubCommands.js";
import { buildCommands as buildManifest }  from "./providers/manifestCommands.js";
import { buildCommands as buildRuntime }   from "./providers/runtimeCommands.js";

import {
  normalizeCommand,
  dedupeCommands,
  sortCommands,
  filterVisibleCommands,
  filterByRole,
  filterByCapabilities,
} from "./commandNormalize.js";
import { mergeGroupConfig } from "./commandGroups.js";

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function resolveActiveRoom({ verseRooms, routeState }) {
  if (!Array.isArray(verseRooms)) return null;
  const id = routeState?.activeRoomId;
  if (id == null) return null;
  return verseRooms.find((r) => Number(r?.id) === Number(id)) || null;
}

function resolveActiveChannel({ routeState, activeRoom }) {
  if (routeState?.activeChannel) return routeState.activeChannel;
  if (!activeRoom) return null;
  const id = routeState?.activeChannelId;
  if (id == null) return null;
  const channels = Array.isArray(activeRoom.channels) ? activeRoom.channels : [];
  return channels.find((c) => Number(c?.id) === Number(id)) || null;
}

function resolveRecipeKey({ manifest, rawPayload }) {
  return (
    manifest?.recipe?.key
    || rawPayload?.verse?.governance?.recipe
    || rawPayload?.verse?.recipeKey
    || manifest?.runtime?.commandPanel?.recipeKey
    || null
  );
}

function resolveArchetype({ manifest, rawPayload }) {
  return (
    manifest?.archetype
    || manifest?.runtime?.archetype
    || manifest?.runtime?.commandPanel?.archetype
    || rawPayload?.verse?.archetype
    || rawPayload?.verse?.builder_config?.archetype
    || null
  );
}

function resolveCapabilities({ manifest }) {
  const declared = manifest?.runtime?.commandPanel?.capabilities;
  return declared && typeof declared === "object" ? declared : {};
}

function buildPanelContext(input) {
  const manifest    = input?.manifest || null;
  const rawPayload  = input?.rawPayload || null;
  const routeState  = input?.routeState || null;
  const recipeState = input?.recipeState || null;
  const verseRooms  = Array.isArray(input?.verseRooms) ? input.verseRooms : [];
  const role        = lower(input?.role);

  const activeRoom    = resolveActiveRoom({ verseRooms, routeState });
  const activeChannel = resolveActiveChannel({ routeState, activeRoom });

  return {
    manifest,
    rawPayload,
    routeState,
    recipeState,
    verseRooms,
    role,
    recipeKey:    resolveRecipeKey({ manifest, rawPayload }),
    archetype:    resolveArchetype({ manifest, rawPayload }),
    capabilities: resolveCapabilities({ manifest }),
    activeRoom,
    activeChannel,
    activeChannelId: activeChannel?.id ?? routeState?.activeChannelId ?? null,
  };
}

function runProviders(ctx) {
  const providers = [
    { name: "global",    fn: buildGlobal,    enabled: true },
    { name: "archetype", fn: buildArchetype, enabled: !!ctx.archetype },
    { name: "recipe",    fn: buildRecipe,    enabled: ctx.recipeKey === "channel_hub" },
    { name: "manifest",  fn: buildManifest,  enabled: true },
    { name: "runtime",   fn: buildRuntime,   enabled: true },
  ];

  const collected = [];
  for (const provider of providers) {
    if (!provider.enabled) continue;
    let produced = [];
    try {
      produced = provider.fn(ctx) || [];
    } catch (err) {
      // Provider failures must not crash the panel — degrade gracefully.
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn(`[command-panel] provider "${provider.name}" failed`, err);
      }
      produced = [];
    }
    for (const cmd of produced) {
      const normalized = normalizeCommand(cmd);
      if (normalized) collected.push(normalized);
    }
  }
  return collected;
}

export function getVerseCommandsContext(input) {
  return buildPanelContext(input);
}

export function getGroupConfig(input) {
  const manifestGroups = input?.manifest?.runtime?.commandPanel?.groups;
  return mergeGroupConfig(manifestGroups);
}

// parking2 §3.3 — When the compiled manifest disables the panel, every
// provider is skipped and the result is `[]`. Callers (CommandPanelBlock,
// verseNav OPEN_COMMAND_PANEL) treat an empty list as "panel off."
export function isCommandPanelEnabled(input) {
  const enabled = input?.manifest?.runtime?.commandPanel?.enabled;
  return enabled !== false;
}

export function getVerseCommands(input) {
  if (!isCommandPanelEnabled(input)) return [];
  const ctx       = buildPanelContext(input);
  const collected = runProviders(ctx);
  const groupCfg  = mergeGroupConfig(input?.manifest?.runtime?.commandPanel?.groups);

  const visible       = filterVisibleCommands(collected);
  const roleFiltered  = filterByRole(visible, ctx.role);
  const capFiltered   = filterByCapabilities(roleFiltered, ctx.capabilities);
  const deduped       = dedupeCommands(capFiltered);
  return sortCommands(deduped, groupCfg);
}

export function filterCommands(commands, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return commands;
  return commands.filter((cmd) => {
    if (!cmd) return false;
    const hay = [
      cmd.label,
      cmd.description,
      cmd.groupLabel || cmd.group,
      ...(Array.isArray(cmd.keywords) ? cmd.keywords : []),
    ].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
}

export function groupCommands(commands, groupConfig) {
  const cfg = Array.isArray(groupConfig) ? groupConfig : [];
  const labelByKey = new Map(cfg.map((g) => [g.key, g.label]));
  const priorityByKey = new Map(cfg.map((g) => [g.key, g.priority]));

  const buckets = new Map();
  for (const cmd of commands) {
    if (!cmd) continue;
    const key = cmd.group || "other";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(cmd);
  }
  return Array.from(buckets.entries())
    .map(([key, items]) => ({
      key,
      label:    labelByKey.get(key) || items[0]?.groupLabel || key,
      priority: priorityByKey.get(key) ?? 100,
      items,
    }))
    .sort((a, b) => a.priority - b.priority);
}
