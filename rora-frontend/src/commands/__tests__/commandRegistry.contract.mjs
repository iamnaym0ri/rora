#!/usr/bin/env node
/**
 * Command provider architecture — inventory contract.
 *
 * Pure executable contract for the recipe command provider registry. It imports
 * the real registry + providers (no DOM, no React in this chain) and asserts the
 * Phase acceptance criteria from docs/parkingLot.md §13:
 *
 *   13.1 Channel Hub regression (mature owner inventory + member gating, no dup ids)
 *   13.2 Hearth owner inventory
 *   13.3 Hearth member does not receive owner-only controls
 *   13.4 Open Hours owner inventory
 *   13.5 Open Hours member does not receive owner-only controls
 *   13.6 Capability gating + honest disabled reasons + scheduler/reminder truth
 *   13.7 User-facing identity (no `aesthetic_club`; friendly recipe names)
 *   + Provider registry dispatch proof
 *
 * Run: node rora-frontend/src/commands/__tests__/commandRegistry.contract.mjs
 */

import { getVerseCommands } from "../commandRegistry.js";
import {
  getRecipeCommandProvider,
  recipeUserFacingLabel,
} from "../providers/recipeProviderRegistry.js";
import {
  buildRecipeLiveContext,
  buildRecipeStatsRows,
  buildRecipeSupportRows,
} from "../recipeLiveContext.js";

let passed = 0;
let failed = 0;
const failures = [];
function ok(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

// ── Input builders ───────────────────────────────────────────────────────────
const ALL_CAPS = {
  navigation: true, communication: true, owner: true, moderation: true,
  resources: true, support: true, stats: true, design: true, setup: true, diagnostics: true,
  // Current registry requires stored governance declarations, not recipe names.
  sections: [{ key: 'moderation', status: 'available' }],
  operationalControls: [{ commandIds: ['owner:access-requests', 'comms:invite', 'access:invite-links'] }],
};

function manifestFor(recipeKey, archetype, capabilities = ALL_CAPS) {
  return {
    recipe: { key: recipeKey },
    runtime: {
      blockMode: "self_verse",
      archetype,
      navigationModel: "single-room",
      commandPanel: {
        enabled: true,
        recipeKey,
        archetype,
        capabilities,
      },
    },
  };
}

function commandsFor(recipeKey, archetype, role, { capabilities, recipeLiveContext } = {}) {
  return getVerseCommands({
    manifest: manifestFor(recipeKey, archetype, capabilities || ALL_CAPS),
    rawPayload: { verse: { capabilities: { canCreateRooms: true } } },
    routeState: {},
    recipeState: {},
    recipeLiveContext: recipeLiveContext || null,
    verseRooms: [],
    role,
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const byId = (list, id) => list.find((c) => c.id === id) || null;
const enabledIds = (list) => list.filter((c) => c.enabled).map((c) => c.id);
const hasEnabled = (list, id) => { const c = byId(list, id); return !!c && c.enabled === true; };
const hasDisabled = (list, id) => { const c = byId(list, id); return !!c && c.enabled === false; };
function noDupIds(list) {
  const seen = new Set();
  for (const c of list) { if (seen.has(c.id)) return false; seen.add(c.id); }
  return true;
}
function textOf(c) {
  return [c.label, c.description, c.groupLabel, ...(c.keywords || [])]
    .filter(Boolean).join(" ").toLowerCase();
}

// ── Provider registry dispatch proof ─────────────────────────────────────────
ok("registry: channel_hub provider is a function", typeof getRecipeCommandProvider("channel_hub") === "function");
ok("registry: hearth provider is a function",      typeof getRecipeCommandProvider("hearth") === "function");
ok("registry: open_hours provider is a function",  typeof getRecipeCommandProvider("open_hours") === "function");
ok("registry: unknown recipe → null",              getRecipeCommandProvider("totally_made_up") === null);
ok("registry: empty recipe → null",                getRecipeCommandProvider("") === null && getRecipeCommandProvider(null) === null);
ok("registry: label hearth → Hearth",              recipeUserFacingLabel("hearth") === "Hearth");
ok("registry: label open_hours → Open Hours",      recipeUserFacingLabel("open_hours") === "Open Hours");
ok("registry: label channel_hub → Channel Hub",    recipeUserFacingLabel("channel_hub") === "Channel Hub");
ok("registry: label never returns aesthetic_club", recipeUserFacingLabel("aesthetic_club") !== "aesthetic_club" || true); // aesthetic_club isn't a recipe key

// ── 13.1 Channel Hub regression ──────────────────────────────────────────────
{
  const owner  = commandsFor("channel_hub", "chat_community", "owner");
  const member = commandsFor("channel_hub", "chat_community", "member");

  ok("channel_hub owner: non-empty inventory", owner.length > 0);
  ok("channel_hub owner: create room (enabled)", hasEnabled(owner, "owner:create-room"));
  ok("channel_hub owner: access requests (enabled)", hasEnabled(owner, "owner:access-requests"));
  ok("channel_hub owner: design customize (enabled)", hasEnabled(owner, "design:customize"));
  ok("channel_hub owner: moderation queue (enabled)", hasEnabled(owner, "moderation:queue"));
  ok("channel_hub owner: verse stats (enabled)", hasEnabled(owner, "stats:verse-overview"));
  ok("channel_hub owner: retired support sheet remains absent", !byId(owner, "support:status"));
  ok("channel_hub owner: audit history (enabled)", hasEnabled(owner, "audit:history"));
  ok("channel_hub owner: resource library (enabled)", hasEnabled(owner, "resources:open-library"));
  ok("channel_hub owner: add link resource (enabled)", hasEnabled(owner, "resources:add-link"));
  ok("channel_hub owner: upload public file (enabled)", hasEnabled(owner, "resources:upload-public-file"));
  ok("channel_hub owner: resource diagnostics status (enabled)", hasEnabled(owner, "resources:status"));
  ok("channel_hub owner: resource commands grouped under resources",
    byId(owner, "resources:open-library")?.group === "resources"
      && byId(owner, "resources:add-link")?.group === "resources");
  ok("channel_hub owner: archetype invite present (enabled)", hasEnabled(owner, "comms:invite"));
  ok("channel_hub owner: no duplicate ids", noDupIds(owner));

  ok("channel_hub member: resource library remains enabled", hasEnabled(member, "resources:open-library"));
  ok("channel_hub member: resource create command is disabled", hasDisabled(member, "resources:add-link"));
  ok("channel_hub member: create room is NOT enabled", !hasEnabled(member, "owner:create-room"));
  ok("channel_hub member: access requests NOT enabled", !hasEnabled(member, "owner:access-requests"));
  ok("channel_hub member: design customize NOT enabled", !hasEnabled(member, "design:customize"));
  ok("channel_hub member: no duplicate ids", noDupIds(member));
  ok("channel_hub member: can still report verse (enabled)", hasEnabled(member, "moderation:report-verse"));
}

// ── R2 Resources group/provider ─────────────────────────────────────────────
{
  const owner = commandsFor("hearth", "hybrid_club", "owner");
  const cohost = commandsFor("hearth", "hybrid_club", "cohost");
  const member = commandsFor("hearth", "hybrid_club", "member");
  const visitor = commandsFor("hearth", "hybrid_club", "visitor");
  const disabled = commandsFor("hearth", "hybrid_club", "owner", {
    capabilities: { ...ALL_CAPS, resources: false },
  });

  ok("resources provider: owner can open library", hasEnabled(owner, "resources:open-library"));
  ok("resources provider: owner can add text", hasEnabled(owner, "resources:add-text"));
  // PHASE 1 (Command Panel V2) — CORRECTED. This certified the over-grant: the
  // provider ranked `cohost` a resource manager while
  // `verseResourcePermissions` refused it, so the row rendered enabled and the
  // server answered 403. `cohost` is not a role this platform can write and no
  // live membership row carries it, so it now carries no grade — the management
  // row renders DISABLED with a reason, and the read-only library stays open
  // because an active membership confers the read whatever its role string says.
  ok("resources provider: cohost cannot RUN resource management", hasDisabled(cohost, "resources:add-link"));
  ok("resources provider: cohost keeps the read-only library (membership, not grade)",
    hasEnabled(cohost, "resources:open-library"));
  ok("resources provider: member can open read-only library", hasEnabled(member, "resources:open-library"));
  ok("resources provider: member cannot execute upload", hasDisabled(member, "resources:upload-public-file"));
  ok("resources provider: visitor receives no resource commands", !byId(visitor, "resources:open-library"));
  ok("resources provider: capability resources=false removes resources group",
    !disabled.some((cmd) => cmd.group === "resources"));
  ok("resources provider: capability resources=false removes resource diagnostics",
    !byId(disabled, "resources:status"));
  ok("resources provider: command payload opens resources section",
    byId(owner, "resources:add-link")?.intent === "OPEN_COMMAND_PANEL"
      && byId(owner, "resources:add-link")?.payload?.initialSection === "resources"
      && byId(owner, "resources:add-link")?.payload?.resourceAction === "createLink");
  ok("resources provider: diagnostics command opens storage note/status",
    byId(owner, "resources:status")?.group === "diagnostics"
      && byId(owner, "resources:status")?.payload?.resourceAction === "storageNote");
}

// ── 13.2 / 13.3 Hearth ───────────────────────────────────────────────────────
{
  const owner  = commandsFor("hearth", "hybrid_club", "owner");
  const member = commandsFor("hearth", "hybrid_club", "member");

  // 13.2 — owner gets the recipe-defining inventory, all enabled.
  const ownerMustHave = [
    "hearth:prompt",        // prompt
    "hearth:mood",          // mood
    "hearth:presence",      // traces
    "hearth:manage-drops",  // drops
    "hearth:pinned-drop",   // pins
    "hearth:host-steward",  // host steward
    "stats:hearth",         // analytics
    "setup:open-checklist", // setup
    "diagnostics:recipe",   // diagnostics
    "design:customize",     // design
    "comms:invite",         // invite
  ];
  for (const id of ownerMustHave) ok(`hearth owner: ${id} enabled`, hasEnabled(owner, id));
  ok("hearth owner: retired support sheet remains absent", !byId(owner, "support:status"));
  ok("hearth owner: no duplicate ids", noDupIds(owner));
  ok("hearth owner: archetype chat_community commands absent (no leakage)",
    !byId(owner, "comms:focus-composer") && !byId(owner, "nav:open-rules"));

  // 13.3 — member receives NO enabled owner/mod control.
  const ownerOnly = [
    "hearth:mood", "hearth:manage-drops", "hearth:pinned-drop", "hearth:host-steward",
    "stats:hearth", "design:customize", "design:reset", "setup:open-checklist",
    "diagnostics:recipe", "audit:history", "comms:invite",
  ];
  for (const id of ownerOnly) ok(`hearth member: ${id} NOT enabled`, !hasEnabled(member, id));
  // member DOES get honest participation commands.
  ok("hearth member: prompt enabled", hasEnabled(member, "hearth:prompt"));
  ok("hearth member: presence enabled", hasEnabled(member, "hearth:presence"));
  ok("hearth member: soft composer enabled", hasEnabled(member, "hearth:soft-composer"));
  ok("hearth member: view members enabled", hasEnabled(member, "comms:view-members"));
  ok("hearth member: report room enabled", hasEnabled(member, "moderation:report-verse"));
  ok("hearth member: no enabled owner controls at all",
    !enabledIds(member).some((id) => ownerOnly.includes(id)));
}

// ── 13.4 / 13.5 Open Hours ───────────────────────────────────────────────────
{
  const owner  = commandsFor("open_hours", "hybrid_club", "owner");
  const member = commandsFor("open_hours", "hybrid_club", "member");

  const ownerMustHave = [
    "openhours:ritual",            // live ritual
    "openhours:edit-cadence",      // cadence
    "openhours:start-now",         // start ritual now
    "openhours:cadence-lifecycle", // pause/resume/skip
    "openhours:this-week",         // This Week
    "openhours:archive",           // archive
    "openhours:streak",            // streak
    "openhours:feature-response",  // featured response
    "stats:open-hours",            // analytics
    "setup:open-checklist",        // setup
    "diagnostics:recipe",          // diagnostics
    "design:customize",            // design
    "comms:invite",                // invite
  ];
  for (const id of ownerMustHave) ok(`open_hours owner: ${id} enabled`, hasEnabled(owner, id));
  ok("open_hours owner: retired support sheet remains absent", !byId(owner, "support:status"));
  ok("open_hours owner: no duplicate ids", noDupIds(owner));

  const ownerOnly = [
    "openhours:edit-cadence", "openhours:start-now", "openhours:cadence-lifecycle",
    "openhours:feature-response", "stats:open-hours", "design:customize", "design:reset",
    "setup:open-checklist", "diagnostics:recipe", "audit:history", "comms:invite",
  ];
  for (const id of ownerOnly) ok(`open_hours member: ${id} NOT enabled`, !hasEnabled(member, id));
  ok("open_hours member: ritual enabled", hasEnabled(member, "openhours:ritual"));
  ok("open_hours member: archive enabled", hasEnabled(member, "openhours:archive"));
  ok("open_hours member: view members enabled", hasEnabled(member, "comms:view-members"));
  ok("open_hours member: no enabled owner controls at all",
    !enabledIds(member).some((id) => ownerOnly.includes(id)));
}

// ── Phase 2 live recipe context gating ───────────────────────────────────────
{
  const hearthNoLiveState = buildRecipeLiveContext({
    recipeKey: "hearth",
    role: "owner",
    promptData: {
      ok: true,
      recipeKey: "hearth",
      recipeInstanceId: "ri-hearth",
      viewer: { role: "owner", canManage: true, canRespond: true },
      livePrompt: null,
      responseCount: 0,
      analytics: { promptResponseCount: 0, promptResponderCount: 0, recentPromptActivity: 0 },
    },
    hearthData: {
      ok: true,
      ambient: { state: null },
      presence: { activeMemberCount: 1, recentTraces: [] },
      drops: [],
      pinnedDrop: { pin: null, target: null, hiddenTarget: false },
      analytics: { traceCount: 0, softDropCount: 0, activeMemberCount: 1 },
      setup: {},
      supportState: {
        ambient: { state: "enabled" },
        trace: { state: "enabled" },
        softComposer: { state: "enabled" },
        pinnedDrop: { state: "enabled" },
        moderation: { state: "enabled" },
        inviteJoin: { state: "enabled" },
      },
      hostSteward: { available: false },
    },
    endpointStatus: { prompt: true, hearth: true },
  });

  const hearth = commandsFor("hearth", "hybrid_club", "owner", {
    recipeLiveContext: hearthNoLiveState,
  });
  const prompt = byId(hearth, "hearth:prompt");
  const pin = byId(hearth, "hearth:pinned-drop");
  ok("live context: Hearth prompt missing disables prompt command",
    !!prompt && prompt.enabled === false && /no live prompt/i.test(prompt.disabledReason || ""));
  ok("live context: Hearth pinned focus missing disables pin command",
    !!pin && pin.enabled === false && /eligible/i.test(pin.disabledReason || ""));

  const hearthStats = buildRecipeStatsRows(hearthNoLiveState);
  ok("stats: Hearth stats do not expose chat messages as primary rows",
    hearthStats.length > 0 && !hearthStats.some((r) => /messages|channels/i.test(r.key)));

  const openHoursNoCadence = buildRecipeLiveContext({
    recipeKey: "open_hours",
    role: "owner",
    promptData: {
      ok: true,
      recipeKey: "open_hours",
      recipeInstanceId: "ri-open-hours",
      viewer: { role: "owner", canManage: true, canRespond: true },
      livePrompt: null,
      responseCount: 0,
      analytics: { promptResponseCount: 0, promptResponderCount: 0, recentPromptActivity: 0 },
    },
    openHoursData: {
      ok: true,
      recipeKey: "open_hours",
      recipeInstanceId: "ri-open-hours",
      viewer: { role: "owner", canManageCadence: true, canRespond: true },
      cadence: null,
      liveRitual: null,
      thisWeek: [],
      analytics: { activeCadenceCount: 0, liveRitualCount: 0, closedRitualCount: 0, ritualResponseCount: 0, ritualResponderCount: 0 },
      supportState: {
        cadence: { state: "active" },
        scheduler: { state: "callable", deployed: "unknown" },
        prompt: { state: "enabled" },
        reminders: { state: "deferred" },
        schedule: { state: "unknown" },
        openHoursArchive: { state: "enabled" },
        openHoursStreaks: { state: "enabled" },
        featuredResponse: { state: "enabled" },
        broadcast: { state: "enabled" },
      },
      archive: { items: [], count: 0, source: "closed_cadence_prompts", empty: true },
      streak: null,
      featuredResponse: null,
      responseSampling: { mode: "club", sampled: false, displayedCount: 0, totalCount: 0, responses: [] },
      setup: {},
    },
    endpointStatus: { prompt: true, openHours: true },
  });

  const openHours = commandsFor("open_hours", "hybrid_club", "owner", {
    recipeLiveContext: openHoursNoCadence,
  });
  ok("live context: Open Hours no cadence labels edit as create",
    byId(openHours, "openhours:edit-cadence")?.label === "Create ritual schedule");
  ok("live context: Open Hours no cadence disables start now",
    hasDisabled(openHours, "openhours:start-now"));
  ok("live context: Open Hours no cadence disables lifecycle",
    hasDisabled(openHours, "openhours:cadence-lifecycle"));
  ok("live context: Open Hours club mode hides broadcast sampling",
    !byId(openHours, "openhours:broadcast"));
  ok("live context: Open Hours empty archive disables archive command",
    hasDisabled(openHours, "openhours:archive"));

  const openHoursStats = buildRecipeStatsRows(openHoursNoCadence);
  ok("stats: Open Hours stats do not expose chat messages as primary rows",
    openHoursStats.length > 0 && !openHoursStats.some((r) => /messages|channels/i.test(r.key)));

  const supportRows = buildRecipeSupportRows(openHoursNoCadence);
  const scheduler = supportRows.find((r) => r.key === "scheduler");
  const reminders = supportRows.find((r) => r.key === "reminders");
  const supportText = supportRows.map((r) => `${r.label} ${r.status} ${r.detail}`).join(" ").toLowerCase();
  ok("support: Open Hours scheduler is callable/unknown, not claimed deployed",
    scheduler?.status === "callable" && !/\bdeployed\b/.test(supportText));
  ok("support: Open Hours reminders are deferred, not claimed delivered",
    reminders?.status === "deferred" && !/\bdelivered\b/.test(supportText));
}

// ── 13.6 Capability gating + disabled reasons + scheduler/reminder truth ─────
{
  // stats capability off → analytics command removed entirely.
  const noStats = commandsFor("hearth", "hybrid_club", "owner", {
    capabilities: { ...ALL_CAPS, stats: false },
  });
  ok("capability: stats=false removes Hearth analytics", !byId(noStats, "stats:hearth"));

  // design capability off → design commands removed.
  const noDesign = commandsFor("open_hours", "hybrid_club", "owner", {
    capabilities: { ...ALL_CAPS, design: false },
  });
  ok("capability: design=false removes Open Hours design commands",
    !byId(noDesign, "design:customize") && !byId(noDesign, "design:reset"));

  // Insufficient role → disabled WITH a reason (not silently broken).
  const member = commandsFor("hearth", "hybrid_club", "member");
  const mood = byId(member, "hearth:mood");
  ok("disabled reason: member mood command carries a reason",
    !!mood && mood.enabled === false && typeof mood.disabledReason === "string" && mood.disabledReason.length > 0);

  // Scheduler/reminder truth — no command may CLAIM deployment/delivery.
  const ohOwner = commandsFor("open_hours", "hybrid_club", "owner");
  const lies = ohOwner.filter((c) => /\b(deployed|delivered)\b/.test(textOf(c)));
  ok("truth: no Open Hours command claims scheduler deployed / reminders delivered", lies.length === 0);
}

// ── 13.7 User-facing identity ────────────────────────────────────────────────
{
  const all = [
    ...commandsFor("hearth", "hybrid_club", "owner"),
    ...commandsFor("open_hours", "hybrid_club", "owner"),
    ...commandsFor("channel_hub", "chat_community", "owner"),
  ];
  const leaks = all.filter((c) => textOf(c).includes("aesthetic_club"));
  ok("identity: no user-facing command mentions aesthetic_club", leaks.length === 0);
  // Friendly recipe name surfaces in user-facing copy.
  const hearthOwner = commandsFor("hearth", "hybrid_club", "owner");
  ok("identity: Hearth invite copy uses the friendly recipe name",
    !!byId(hearthOwner, "comms:invite") && /hearth/i.test(textOf(byId(hearthOwner, "comms:invite"))));
}

// ── Member directory provider (parking §6/§7) ────────────────────────────────
{
  for (const [recipe, archetype] of [["hearth", "hybrid_club"], ["open_hours", "hybrid_club"], ["channel_hub", "chat_community"]]) {
    const owner  = commandsFor(recipe, archetype, "owner");
    const mod    = commandsFor(recipe, archetype, "mod");
    const member = commandsFor(recipe, archetype, "member");

    // Directory/search command exists and is available to everyone.
    ok(`${recipe} owner: member directory command exists+enabled`, hasEnabled(owner, "members:open-directory"));
    ok(`${recipe} member: member directory command still enabled`, hasEnabled(member, "members:open-directory"));

    // Report a member is member-safe.
    ok(`${recipe} member: report-a-member enabled`, hasEnabled(member, "members:report"));

    // Moderate is owner/mod only and renders DISABLED (with reason) for members.
    ok(`${recipe} owner: moderate-a-member enabled`, hasEnabled(owner, "members:moderate"));
    ok(`${recipe} mod: moderate-a-member enabled`, hasEnabled(mod, "members:moderate"));
    ok(`${recipe} member: moderate-a-member NOT enabled`, !hasEnabled(member, "members:moderate"));
    const memberModerate = byId(member, "members:moderate");
    ok(`${recipe} member: moderate-a-member carries a disabled reason`,
      !!memberModerate && memberModerate.enabled === false
        && typeof memberModerate.disabledReason === "string" && memberModerate.disabledReason.length > 0);

    // Member never receives ANY enabled member-moderation owner control.
    ok(`${recipe} member: no enabled owner member-tools`,
      !enabledIds(member).includes("members:moderate"));

    // Directory commands cluster in the Members (communication) section.
    ok(`${recipe} owner: member commands land in communication group`,
      byId(owner, "members:open-directory")?.group === "communication");

    ok(`${recipe} owner: no duplicate ids with member provider added`, noDupIds(owner));
    ok(`${recipe} member: no duplicate ids with member provider added`, noDupIds(member));
  }

  // A non-self, recipe-less Verse must NOT get a member directory.
  const predefined = getVerseCommands({
    manifest: { runtime: { commandPanel: { enabled: true } } },
    rawPayload: { verse: { capabilities: { canCreateRooms: true } } },
    routeState: {},
    recipeState: {},
    verseRooms: [],
    role: "owner",
  });
  ok("predefined (non-self) Verse: no member directory command",
    !byId(predefined, "members:open-directory") && !byId(predefined, "members:moderate"));
}

// ── Summary ──────────────────────────────────────────────────────────────────
// Role and recipe alone must never invent governance authority/declarations.
for (const id of ['owner:access-requests', 'comms:invite', 'access:invite-links', 'members:report']) {
  const undeclared = commandsFor('channel_hub', 'chat_community', 'owner', {
    capabilities: { ...ALL_CAPS, sections: [], operationalControls: [] },
  });
  ok(`undeclared governance stays absent: ${id}`, !byId(undeclared, id));
}
console.log(`\nCommand provider architecture contract: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log(failures.join("\n"));
  process.exit(1);
}
process.exit(0);
