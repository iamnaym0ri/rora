// Command Panel V2 — Phase 2 contract reader.
//
// Compiled manifests carry the authoritative section descriptors. The fallback
// below exists only for manifests compiled before contractVersion 2; it is a
// platform section vocabulary, not a recipe table.

import { readLegacyMemberAccountSurface } from "./adapters/legacyMemberAccountSurface.js";
// SHEET ELIMINATION §B9. The registry is the authority on which intents have a
// handler arm; a declaration naming one that does not must fail the build here,
// where the registry is in scope, rather than in the compiler, which cannot see
// it. No cycle: the registry imports only the confirmation catalogue, which
// imports nothing.
import { isRegisteredIntent } from "./commandHandlerRegistry.js";

export const FALLBACK_PANEL_SECTIONS = Object.freeze([
  Object.freeze({ key: "overview", label: "Verse Home", groups: Object.freeze(["navigation", "verse", "other"]), supply: "embedded", capabilityKeys: Object.freeze(["navigation", "verse"]) }),
  Object.freeze({ key: "insights", label: "Insights", groups: Object.freeze([]), supply: "embedded", capabilityKeys: Object.freeze(["owner"]), actorCapability: "verse.settings.manage" }),
  Object.freeze({ key: "logs", label: "Verse Logs", groups: Object.freeze([]), supply: "embedded", capabilityKeys: Object.freeze(["owner"]), actorCapability: "verse.settings.manage" }),
  Object.freeze({ key: "resources", label: "Resources", groups: Object.freeze(["resources"]), supply: "embedded", capabilityKeys: Object.freeze(["resources"]), audience: "insiders" }),
  Object.freeze({ key: "recipe", label: "Recipe Controls", groups: Object.freeze(["recipe", "owner"]), supply: "embedded", capabilityKeys: Object.freeze(["recipe", "owner"]) }),
  Object.freeze({ key: "analytics", label: "Analytics", groups: Object.freeze(["stats"]), supply: "embedded", capabilityKeys: Object.freeze(["stats"]) }),
  Object.freeze({ key: "support", label: "Support", groups: Object.freeze(["support"]), supply: "commands", capabilityKeys: Object.freeze(["support"]) }),
  Object.freeze({ key: "members", label: "Members", groups: Object.freeze(["communication"]), supply: "embedded", capabilityKeys: Object.freeze([]), audience: "insiders" }),
  Object.freeze({ key: "moderation", label: "Moderation", groups: Object.freeze(["moderation"]), supply: "commands", capabilityKeys: Object.freeze(["moderation"]) }),
  Object.freeze({ key: "design", label: "Design", groups: Object.freeze(["design"]), supply: "commands", capabilityKeys: Object.freeze(["design"]) }),
  Object.freeze({ key: "setup", label: "Setup", groups: Object.freeze(["setup"]), supply: "embedded", capabilityKeys: Object.freeze(["setup"]) }),
  Object.freeze({ key: "diagnostics", label: "Diagnostics", groups: Object.freeze(["diagnostics"]), supply: "embedded", capabilityKeys: Object.freeze(["diagnostics"]) }),
]);

// Member and visitor shells are platform content, not recipe declarations.
// Their availability is still capability-derived: the tier selects an
// audience vocabulary, then each optional section asks the same shared
// authority used everywhere else. No denied operator section is retained.
const MEMBER_PANEL_SECTIONS = Object.freeze([
  Object.freeze({ key: "overview", label: "You & this Verse", groups: Object.freeze([]), supply: "embedded" }),
  Object.freeze({ key: "resources", label: "Your resources", groups: Object.freeze([]), supply: "embedded", actorCapability: "verse.resources.view" }),
  Object.freeze({ key: "members", label: "People", groups: Object.freeze([]), supply: "embedded", actorCapability: "verse.members.view" }),
]);

const VISITOR_PANEL_SECTIONS = Object.freeze([
  Object.freeze({ key: "overview", label: "About this Verse", groups: Object.freeze([]), supply: "embedded" }),
]);

export function resolveAudienceCommandPanelSections({ tier, canActor = null } = {}) {
  const source = tier === "member"
    ? MEMBER_PANEL_SECTIONS
    : tier === "visitor"
      ? VISITOR_PANEL_SECTIONS
      : [];
  return source
    .filter((section) => !section.actorCapability
      || (typeof canActor === "function" && canActor(section.actorCapability)))
    .map((section) => ({ ...section, status: "available", audience: tier }));
}

function cleanString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function capabilitiesFromManifest(manifest) {
  const value = manifest?.runtime?.commandPanel?.capabilities;
  return value && typeof value === "object" ? value : {};
}

function fallbackSections(capabilities) {
  return FALLBACK_PANEL_SECTIONS.map((section) => {
    const available = section.capabilityKeys.length === 0
      || section.capabilityKeys.some((key) => capabilities[key] !== false);
    return {
      key: section.key,
      label: section.label,
      groups: section.groups.slice(),
      supply: section.supply,
      status: available ? "available" : "not_applicable",
      actorCapability: section.actorCapability || null,
      audience: section.audience || "all",
    };
  });
}

function compiledSections(capabilities) {
  if (!Array.isArray(capabilities.sections)) return null;
  const seen = new Set();
  const out = [];
  for (const raw of capabilities.sections) {
    const key = cleanString(raw?.key).toLowerCase();
    const label = cleanString(raw?.label);
    if (!key || !label || seen.has(key) || !Array.isArray(raw?.groups)) continue;
    const groups = raw.groups.map((group) => cleanString(group).toLowerCase()).filter(Boolean);
    // Stored v2 manifests pre-date the Phase 4 section rebuild. Normalize the
    // three rebuilt platform sections here so live Verses gain the new shell
    // without a manifest rewrite or a recipe-specific compatibility branch.
    // SHEET ELIMINATION adds analytics and diagnostics to the list Phase 4
    // started: a stored manifest still says `commands` for them, and a live
    // Verse must gain the embedded surface without a manifest rewrite.
    const rebuiltEmbedded = key === "overview" || key === "logs" || key === "recipe" || key === "setup"
      || key === "analytics" || key === "diagnostics";
    const supply = rebuiltEmbedded || raw.supply === "embedded" ? "embedded" : "commands";
    const status = ["available", "deferred", "not_applicable"].includes(raw.status)
      ? raw.status
      : "not_applicable";
    seen.add(key);
    out.push({
      key,
      label: key === "overview" ? "Verse Home" : label,
      groups,
      supply,
      status,
      actorCapability: cleanString(raw.actorCapability) || null,
      audience: raw.audience === "insiders" ? "insiders" : "all",
    });
  }
  // Stored v2 manifests pre-date the Verse Logs destination. It is the same
  // owner-gated platform surface as Insights, so inject it beside Insights
  // without requiring every live Verse manifest to be rewritten first.
  if (out.length > 0 && !seen.has("logs")) {
    const insightsIndex = out.findIndex((section) => section.key === "insights");
    const insights = insightsIndex >= 0 ? out[insightsIndex] : null;
    const logs = {
      key: "logs",
      label: "Verse Logs",
      groups: [],
      supply: "embedded",
      status: insights?.status || (capabilities.owner === false ? "not_applicable" : "available"),
      actorCapability: "verse.settings.manage",
      audience: "all",
    };
    out.splice(insightsIndex >= 0 ? insightsIndex + 1 : 1, 0, logs);
  }
  return out.length ? out : null;
}

export function readCommandPanelSections(manifest) {
  const capabilities = capabilitiesFromManifest(manifest);
  return compiledSections(capabilities) || fallbackSections(capabilities);
}

export function resolveCommandPanelSections({ manifest, commands = [], canActor = null, isInsider = false } = {}) {
  const sections = readCommandPanelSections(manifest);
  const suppliedGroups = new Set(
    (Array.isArray(commands) ? commands : [])
      .map((command) => cleanString(command?.group).toLowerCase())
      .filter(Boolean),
  );

  return sections.filter((section) => {
    if (section.status !== "available") return false;
    if (section.audience === "insiders" && isInsider !== true) return false;
    if (section.actorCapability && (typeof canActor !== "function" || !canActor(section.actorCapability))) return false;
    if (section.supply === "embedded") return true;
    return section.groups.some((group) => suppliedGroups.has(group));
  });
}

export function sectionForCommandGroup(sections, groupKey) {
  const group = cleanString(groupKey || "other").toLowerCase();
  for (const section of Array.isArray(sections) ? sections : []) {
    if (section.groups.includes(group)) return section.key;
  }
  return "overview";
}

export function validateCommandPanelSupply({ manifest, commands = [] } = {}) {
  const rows = Array.isArray(commands) ? commands : [];
  const commandIds = new Set(rows.map((command) => cleanString(command?.id)).filter(Boolean));
  const groups = new Set(rows.map((command) => cleanString(command?.group).toLowerCase()).filter(Boolean));
  const errors = [];

  for (const section of readCommandPanelSections(manifest)) {
    if (section.status !== "available" || section.supply === "embedded") continue;
    if (!section.groups.some((group) => groups.has(group))) {
      errors.push({
        code: "DECLARED_SECTION_UNSUPPLIED",
        section: section.key,
        message: `Section "${section.key}" is available but no command supplies any of [${section.groups.join(", ")}].`,
      });
    }
  }

  const controls = capabilitiesFromManifest(manifest).operationalControls;
  for (const control of Array.isArray(controls) ? controls : []) {
    for (const commandId of Array.isArray(control?.commandIds) ? control.commandIds : []) {
      if (!commandIds.has(commandId)) {
        errors.push({
          code: "DECLARED_CONTROL_UNSUPPLIED",
          control: cleanString(control?.key) || null,
          commandId,
          message: `Operational control "${control?.key || "unknown"}" references missing command "${commandId}".`,
        });
      }
    }
  }

  // ── SHEET ELIMINATION §B9 — the cross-references the compiler cannot make ──
  //
  // The compiler validates a declaration's SHAPE in isolation. Two things can
  // only be checked once the command list and the handler registry are in
  // hand, and both are the same class of defect Phase 2 named: declared but
  // unsupplied. A control that renders nowhere, or a submit naming an intent
  // no arm handles, must fail the build rather than fail silently in front of
  // an operator.
  const sectionsByKey = new Map(readCommandPanelSections(manifest).map((section) => [section.key, section]));
  for (const control of Array.isArray(controls) ? controls : []) {
    const surfaces = Array.isArray(control?.surfaces) ? control.surfaces : [];
    if (surfaces.length === 0) continue;

    const sectionKey = cleanString(control?.section).toLowerCase() || "recipe";
    const section = sectionsByKey.get(sectionKey) || null;
    if (!section || section.status !== "available") {
      errors.push({
        code: "DECLARED_CONTROL_SECTION_UNAVAILABLE",
        control: cleanString(control?.key) || null,
        section: sectionKey,
        message: `Operational control "${control?.key || "unknown"}" declares surfaces in section "${sectionKey}", which is ${section ? section.status : "unknown"} for this recipe — the surfaces would never render.`,
      });
    }

    for (const surface of surfaces) {
      const surfaceCommandId = cleanString(surface?.commandId);
      if (surfaceCommandId && !commandIds.has(surfaceCommandId)) {
        errors.push({
          code: "DECLARED_SURFACE_UNSUPPLIED",
          control: cleanString(control?.key) || null,
          commandId: surfaceCommandId,
          message: `Operational control "${control?.key || "unknown"}" declares a surface for missing command "${surfaceCommandId}".`,
        });
      }
      const submits = [surface?.submit, ...(Array.isArray(surface?.rowActions) ? surface.rowActions.map((a) => a?.submit) : [])];
      for (const submit of submits) {
        if (!submit || submit.via !== "intent") continue;
        const intent = cleanString(submit.intent);
        if (intent && !isRegisteredIntent(intent)) {
          errors.push({
            code: "DECLARED_SUBMIT_INTENT_UNREGISTERED",
            control: cleanString(control?.key) || null,
            intent,
            message: `Operational control "${control?.key || "unknown"}" submits intent "${intent}", which no handler arm registers.`,
          });
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function readAttachmentScopes(manifest) {
  const scopes = capabilitiesFromManifest(manifest).attachmentScopes;
  if (Array.isArray(scopes) && scopes.length > 0) return scopes;
  // Stored pre-v2 manifests have no structured scope list. Preserve the two
  // platform defaults, then recover the old single-room "main" placement from
  // declarative manifest shape. This remains recipe-agnostic: the scope key,
  // type, and label come from the manifest rather than a recipe lookup table.
  const fallback = [
    { key: "verse", label: "Attach Verse", scopeType: "verse", target: { kind: "none" }, transport: "resource_link" },
    { key: "current-channel", label: "Attach Current Channel", scopeType: "channel", target: { kind: "route", path: "activeChannelId" }, transport: "resource_link" },
  ];
  const recipe = manifest?.recipe;
  const scopeType = cleanString(recipe?.key).toLowerCase();
  if (recipe?.shellKind === "single-room" && scopeType) {
    const recipeLabel = cleanString(recipe?.displayName || recipe?.userFacingName || recipe?.label || recipe?.key);
    fallback.push({
      key: "main-room",
      label: `Attach to ${recipeLabel || "room"}`,
      scopeType,
      target: { kind: "fixed", value: "main" },
      transport: "resource_link",
    });
  }
  return fallback;
}

export function readOperationalControls(manifest) {
  const controls = capabilitiesFromManifest(manifest).operationalControls;
  if (!Array.isArray(controls)) return [];
  const seen = new Set();
  return controls.flatMap((raw) => {
    const key = cleanString(raw?.key).toLowerCase();
    const label = cleanString(raw?.label);
    const commandIds = Array.from(new Set(
      (Array.isArray(raw?.commandIds) ? raw.commandIds : [])
        .map((value) => cleanString(value))
        .filter(Boolean),
    ));
    if (!key || !label || commandIds.length === 0 || seen.has(key)) return [];
    seen.add(key);
    // SHEET ELIMINATION. Both new fields default to today's behaviour: a stored
    // manifest compiled before this phase has neither, so it reads back as a
    // `recipe`-section control with no surfaces — which is a row per command,
    // exactly what it renders now.
    const section = cleanString(raw?.section).toLowerCase() || "recipe";
    const surfaces = (Array.isArray(raw?.surfaces) ? raw.surfaces : [])
      .filter((surface) => surface && typeof surface === "object" && cleanString(surface.commandId));
    return [{ key, label, commandIds, section, surfaces }];
  });
}

/**
 * SHEET ELIMINATION §B4. The declared sources a control's fields resolve
 * against. Recipe-agnostic by construction: this returns the descriptors
 * unchanged and never inspects what a source is named.
 */
export function readOptionSources(manifest) {
  const sources = capabilitiesFromManifest(manifest).optionSources;
  if (!Array.isArray(sources)) return [];
  const seen = new Set();
  return sources.flatMap((raw) => {
    const key = cleanString(raw?.key).toLowerCase();
    const from = cleanString(raw?.from);
    if (!key || !from || seen.has(key)) return [];
    seen.add(key);
    const query = Array.from(new Set(
      (Array.isArray(raw?.query) ? raw.query : [])
        .map((value) => cleanString(value))
        .filter(Boolean),
    ));
    return [{
      key,
      from,
      label: cleanString(raw?.label) || null,
      path: typeof raw?.path === "string" ? raw.path : "",
      endpoint: cleanString(raw?.endpoint) || null,
      query,
      childrenPath: cleanString(raw?.childrenPath) || null,
      parentLabelPath: cleanString(raw?.parentLabelPath) || null,
      valuePath: cleanString(raw?.valuePath) || null,
      labelPath: cleanString(raw?.labelPath) || null,
      emptyReason: cleanString(raw?.emptyReason) || null,
    }];
  });
}

/**
 * Returns only the declared sources a single control surface can read. Keeping
 * this relationship explicit prevents each mounted surface from issuing every
 * request-backed source in the Verse manifest.
 */
export function readSurfaceSourceKeys(surface) {
  const keys = [
    surface?.subject?.source,
    surface?.rows?.source,
    ...(Array.isArray(surface?.fields) ? surface.fields.map((field) => field?.optionsFrom) : []),
  ];
  return Array.from(new Set(keys.map((value) => cleanString(value).toLowerCase()).filter(Boolean)));
}

/**
 * Walks a dot path inside a bag the panel already holds. Exported for the
 * control-surface renderer, which resolves every declared source through this
 * one function — the same generic walk `resolveAttachmentScopeTargets` has used
 * since Phase 2. It is the reason a source cannot become a recipe branch: there
 * is nowhere in it for a recipe name to go.
 */
export function readDeclaredPath(source, path) {
  return readPath(source, path);
}

function readPath(source, path) {
  let value = source;
  for (const key of cleanString(path).split(".").filter(Boolean)) {
    if (!value || typeof value !== "object") return null;
    value = value[key];
  }
  return value ?? null;
}

export function resolveAttachmentScopeTargets({ scopes = [], routeState = null, placement = null } = {}) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(scopes) ? scopes : []) {
    const key = cleanString(raw?.key).toLowerCase();
    const label = cleanString(raw?.label);
    const scopeType = cleanString(raw?.scopeType).toLowerCase();
    const transport = raw?.transport === "declared_endpoint"
      ? "declared_endpoint"
      : "resource_link";
    const endpoint = cleanString(raw?.endpoint) || null;
    const kind = cleanString(raw?.target?.kind).toLowerCase();
    if (!key || !label || !scopeType || seen.has(key)) continue;

    let scopeId = null;
    let available = false;
    if (kind === "none") {
      available = true;
    } else if (kind === "fixed") {
      scopeId = raw.target.value == null ? null : String(raw.target.value);
      available = !!scopeId;
    } else if (kind === "route") {
      const value = readPath(routeState, raw.target.path);
      scopeId = value == null ? null : String(value);
      available = !!scopeId;
    } else if (kind === "placement") {
      const placementType = cleanString(placement?.scopeType ?? placement?.scope_type).toLowerCase();
      const value = placement?.scopeId ?? placement?.scope_id;
      scopeId = value == null ? null : String(value);
      available = placementType === scopeType && !!scopeId;
    }
    if (!available) continue;
    seen.add(key);
    out.push({ key, label, scopeType, scopeId, transport, endpoint });
  }
  return out;
}

export function readMemberAccount(manifest) {
  const account = capabilitiesFromManifest(manifest).memberAccount;
  if (account && typeof account === "object") return account;
  return readLegacyMemberAccountSurface(manifest)
    || { state: "unavailable", label: "View account", intent: null, reason: "This recipe has no member account surface yet." };
}
