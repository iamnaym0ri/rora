// VERSE RESOURCES — HC-R2 shared recipe-adapter helpers (pure).
//
// Small browser-free helpers shared by the Open Hours / Hearth runtime
// materials components AND the Command Panel placement controls, so the three
// adapters (Channel Hub, Open Hours, Hearth) present resources the same way
// without re-deriving the logic. The generic card/open/file helpers are reused
// from the certified Channel Hub shelf module; this module only adds the
// scope-generic placement label + report payload that the new adapters need.
//
// Authority is unchanged: the backend owns permissions/visibility/signed
// access/moderation. These helpers never read raw storage keys and never report
// `resource_link` — the moderation target is ALWAYS `resource`.

import {
  resourceType,
  isFileBackedResource,
  resourceOpenTarget,
  partitionAttachableLibrary,
  isManagerRole,
  channelResourcesHaveFile,
} from "./channelResourceShelf.js";

export {
  resourceType,
  isFileBackedResource,
  resourceOpenTarget,
  partitionAttachableLibrary,
  isManagerRole,
};

// True when any shelf item is a file/image/pdf — drives the runtime storage
// note. Scope-agnostic alias over the channel helper.
export function itemsHaveFile(items = []) {
  return channelResourcesHaveFile(items);
}

// Human placement label for a resource link's scope. Shared by the Command
// Panel association list and any runtime "where is this placed" copy. Mirrors
// the backend RESOURCE_SCOPE_TYPES; an unknown scope falls back to a titlecased
// version of the raw scope string (never throws).
export function placementLabel({ scopeType, scopeId = null, channelName = null } = {}) {
  const type = String(scopeType || "").trim().toLowerCase();
  switch (type) {
    case "verse":
      return "Verse library";
    case "channel":
      return channelName ? `Channel #${channelName}` : `Channel ${scopeId ?? ""}`.trim();
    case "open_hours":
      return "Open Hours";
    case "open_hours_cadence":
      return "Open Hours cadence";
    case "hearth":
      return "Hearth";
    default:
      return type ? type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Placement";
  }
}

// Scope-generic OPEN_REPORT_TARGET_SHEET payload for a resource reported from a
// recipe runtime adapter. The moderation target is ALWAYS the resource
// (target_type "resource"; the resource id rides in `message_id`, the object-id
// carrier the backend resolver reads). Where the resource was reported FROM —
// surface + scope + link + recipe — travels in `context` (the report snapshot's
// `reported_from`), never as the target. `resource_link` is never sent.
export function buildScopeResourceReportPayload({
  resource,
  link = null,
  scopeType,
  scopeId = null,
  surface,
  recipeKey,
  cadenceId = null,
} = {}) {
  const resourceId = resource?.id != null ? String(resource.id) : null;
  const title = resource?.title || "this resource";
  const typeLabel = resourceType(resource) || "resource";

  const context = { surface };
  if (link?.id != null) context.link_id = String(link.id);
  if (scopeType) context.scope_type = scopeType;
  if (scopeId != null && String(scopeId).trim() !== "") context.scope_id = String(scopeId);
  if (cadenceId != null && String(cadenceId).trim() !== "") context.cadence_id = String(cadenceId);
  if (recipeKey) context.recipe_key = recipeKey;

  return {
    target_type: "resource",
    message_id: resourceId,
    contextLabel: `${typeLabel} · ${title}`,
    context,
  };
}
