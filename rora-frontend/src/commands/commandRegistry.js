// PHASE 11UX command-panel-upgrade — Provider composition entry point.
//
// `getVerseCommands` is no longer a `recipeKey === ...` branch — it builds
// the context once and walks the provider chain (global → archetype →
// recipe → manifest → runtime), then normalizes, dedupes, permission/
// capability-filters, and sorts. Backwards-compatible exports (matching
// the legacy `commandRegistry.js`) keep CommandPanelBlock and any tests
// pointed at the old module unchanged.
//
// PHASE control-plane/command-provider-architecture — the recipe layer no
// longer imports `channelHubCommands` directly or gates on
// `recipeKey === "channel_hub"`. It dispatches through
// `recipeProviderRegistry` (channel_hub → channelHub, hearth → hearth,
// open_hours → openHours), so a new recipe is one registry line, not a core
// edit. The context now also exposes recipeLabel / navigationSkin / isSelfVerse
// / archetypeKey so providers can read them without re-resolving.

import { buildCommands as buildGlobal }    from "./providers/globalCommands.js";
import { buildCommands as buildArchetype } from "./providers/archetypeCommands.js";
import { buildCommands as buildMembers }   from "./providers/memberCommands.js";
import { buildCommands as buildResources } from "./providers/resourceCommands.js";
import { buildCommands as buildManifest }  from "./providers/manifestCommands.js";
import { buildCommands as buildRuntime }   from "./providers/runtimeCommands.js";
import { getRecipeCommandProvider, recipeUserFacingLabel } from "./providers/recipeProviderRegistry.js";

import {
  normalizeCommand,
  dedupeCommands,
  sortCommands,
  filterVisibleCommands,
  filterByRole,
  filterByCapabilities,
} from "./commandNormalize.js";
import { mergeGroupConfig } from "./commandGroups.js";
import { resolveActorCapabilities, resolveVerseActor } from "./verseAuthority.js";
import { declaresControl, declaresReports } from './governanceDeclaration.js';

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

function resolveNavigationSkin({ manifest, rawPayload }) {
  return (
    manifest?.runtime?.commandPanel?.navigationSkin
    || manifest?.runtime?.navigationModel
    || manifest?.recipe?.navigationModel
    || rawPayload?.verse?.builder_config?.designProfile?.navigationSkin
    || null
  );
}

function resolveIsSelfVerse({ manifest, rawPayload }) {
  if (typeof manifest?.isSelfVerse === "boolean") return manifest.isSelfVerse;
  if (manifest?.runtime?.blockMode === "self_verse") return true;
  if (typeof rawPayload?.verse?.is_self_verse === "boolean") return rawPayload.verse.is_self_verse;
  return null;
}

function buildPanelContext(input) {
  const manifest    = input?.manifest || null;
  const rawPayload  = input?.rawPayload || null;
  const routeState  = input?.routeState || null;
  const recipeState = input?.recipeState || null;
  const liveRecipeState = input?.recipeLiveContext || input?.liveRecipeState || null;
  const verseRooms  = Array.isArray(input?.verseRooms) ? input.verseRooms : [];

  // PHASE 1 — the panel's authority is now an ACTOR, not a role string.
  //
  // `role` alone could not express the two facts every backend actually checks:
  // whether this viewer is the canonical owner (`verses.owner_user_id`), and
  // whether they hold an ACTIVE membership row. An owner whose membership row
  // drifted therefore lost their own panel, and an active membership was assumed
  // wherever a role string existed. Both are supplied here and resolved once.
  const actor = resolveVerseActor({
    viewerUserId: input?.viewerUserId ?? null,
    ownerUserId:  input?.ownerUserId ?? null,
    membership:   input?.membership ?? null,
    role:         input?.role ?? null,
    customRoles:  input?.customRoles
      ?? rawPayload?.verse?.governance?.roles
      ?? manifest?.runtime?.governance?.roles
      ?? null,
  });
  const role = actor.role;

  const activeRoom    = resolveActiveRoom({ verseRooms, routeState });
  const activeChannel = resolveActiveChannel({ routeState, activeRoom });
  const recipeKey     = resolveRecipeKey({ manifest, rawPayload });
  const archetype     = resolveArchetype({ manifest, rawPayload });

  return {
    manifest,
    rawPayload,
    routeState,
    recipeState,
    // Canonical Verse authority must be supplied by the Verse shell. Never
    // fall back to a compiled route payload whose `id` may be a slug.
    verseId: input?.verseId ?? null,
    liveRecipeState,
    recipeInstanceId: liveRecipeState?.recipeInstanceId || recipeState?.recipeInstanceId || null,
    supportState: liveRecipeState?.supportState || rawPayload?.verse?.supportState || manifest?.runtime?.supportState || null,
    analyticsAvailability: liveRecipeState?.analyticsAvailability || null,
    setupProgress: liveRecipeState?.setupProgress || null,
    verseRooms,
    role,
    actor,
    actorCapabilities: resolveActorCapabilities(actor),
    recipeKey,
    // `archetype` kept for back-compat (archetypeCommands reads it);
    // `archetypeKey` is the §6 alias.
    archetype,
    archetypeKey:   archetype,
    recipeLabel:    recipeKey ? recipeUserFacingLabel(recipeKey) : null,
    navigationSkin: resolveNavigationSkin({ manifest, rawPayload }),
    isSelfVerse:    resolveIsSelfVerse({ manifest, rawPayload }),
    capabilities:   resolveCapabilities({ manifest }),
    activeRoom,
    activeChannel,
    activeChannelId: activeChannel?.id ?? routeState?.activeChannelId ?? null,
  };
}

function runProviders(ctx) {
  // The recipe layer dispatches through the registry: any recipe with a
  // registered provider (channel_hub / hearth / open_hours / future) runs;
  // a recipe-less or unknown-key Verse simply skips this layer.
  const recipeProvider = getRecipeCommandProvider(ctx.recipeKey);
  // control-plane/command-panel-final-certification — the member-directory
  // provider is recipe-agnostic: it runs for every self-made Verse (any recipe
  // or a self_verse manifest) so Channel Hub / Hearth / Open Hours all get the
  // first-class Members section. Predefined verses (no recipe, not self_verse)
  // skip it. It emits unique `members:*` ids, so it never collides with the
  // recipe/archetype `comms:*` rows during dedupe.
  const memberProviderEnabled = ctx.isSelfVerse === true || !!ctx.recipeKey;
  const providers = [
    { name: "global",    fn: buildGlobal,     enabled: true },
    { name: "archetype", fn: buildArchetype,  enabled: !!ctx.archetype },
    { name: "recipe",    fn: recipeProvider,  enabled: !!recipeProvider },
    { name: "members",   fn: buildMembers,    enabled: memberProviderEnabled },
    { name: "resources", fn: buildResources,  enabled: memberProviderEnabled },
    { name: "manifest",  fn: buildManifest,   enabled: true },
    { name: "runtime",   fn: buildRuntime,    enabled: true },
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
  const collected = runProviders(ctx).filter(command => {
    if (!['reader', 'channel_hub', 'showcase_wall'].includes(ctx.recipeKey)) return true;
    if (command.id === 'members:report') return declaresReports(ctx.capabilities) && ctx.actorCapabilities.includes(command.requiredCapability);
    const id = command.id === 'comms:invite-people' ? 'comms:invite' : command.id;
    if (!['comms:invite', 'access:invite-links', 'reader:report-archive', 'showcase:report-wall', 'owner:access-requests'].includes(id)) return true;
    return declaresControl(ctx.capabilities, id) && (!command.requiredCapability || ctx.actorCapabilities.includes(command.requiredCapability));
  });
  const groupCfg  = mergeGroupConfig(input?.manifest?.runtime?.commandPanel?.groups);

  const visible       = filterVisibleCommands(collected);
  const roleFiltered  = filterByRole(visible, ctx.actor);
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
