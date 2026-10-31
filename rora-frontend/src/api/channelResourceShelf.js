// VERSE RESOURCES — R3 Channel Hub runtime shelf view helpers (pure).
//
// Kept browser-free so the contract test can exercise the shelf's decision
// logic directly: file-backed detection, the attach-from-library partition,
// whether the shelf renders for a given viewer/state, and how to open a
// resource. The shelf component imports these; no DOM, no axios here.

import { externalHttp } from '../platform/urlPolicy.js';

const FILE_BACKED_TYPES = new Set(["file", "image", "pdf"]);

const MANAGER_ROLES = new Set([
  "owner",
  "cohost",
  "co_host",
  "co-host",
  "host",
  "steward",
  "mod",
  "moderator",
  "admin",
]);

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

export function isManagerRole(role) {
  return MANAGER_ROLES.has(lower(role));
}

export function resourceType(resource) {
  return lower(resource?.resourceType || resource?.resource_type || "");
}

export function isFileBackedResource(resource) {
  return FILE_BACKED_TYPES.has(resourceType(resource));
}

// True when any shelf item is a file/image/pdf — drives the public-safe storage
// warning so the runtime never implies private bytes.
export function channelResourcesHaveFile(items = []) {
  return (Array.isArray(items) ? items : []).some((entry) => isFileBackedResource(entry?.resource || entry));
}

function resourceId(resource) {
  return resource?.id != null ? String(resource.id) : "";
}

// Library resources that are NOT already linked to this channel, are active,
// and are not removed — the candidate set for "Attach from library".
export function partitionAttachableLibrary(libraryResources = [], attachedItems = []) {
  const attachedIds = new Set(
    (Array.isArray(attachedItems) ? attachedItems : [])
      .map((entry) => resourceId(entry?.resource || entry))
      .filter(Boolean),
  );
  return (Array.isArray(libraryResources) ? libraryResources : []).filter((resource) => {
    const id = resourceId(resource);
    if (!id || attachedIds.has(id)) return false;
    const status = lower(resource?.status || "active");
    if (status === "archived" || status === "deleted") return false;
    if (lower(resource?.moderationStatus || resource?.moderation_status || "clean") === "removed") return false;
    return true;
  });
}

// Whether the shelf should render at all. Managers always get the shelf (so the
// attach affordance is reachable on empty channels). Members/visitors only see
// it when there is something to show — empty channels stay quiet, per brief §6.3.
export function shouldRenderShelf({ canManage = false, itemCount = 0, status = "ready" } = {}) {
  if (canManage) return true;
  if (status === "loading") return false;
  return Number(itemCount) > 0;
}

// VERSE RESOURCES R4 — build the OPEN_REPORT_TARGET_SHEET payload for a resource.
// The moderation target is ALWAYS the resource (target_type "resource"; the
// resource id rides in `message_id`, the object-id carrier the backend resolver
// reads). Channel placement — where the resource was reported FROM — travels in
// `context` (and the top-level channel_id), never as the target. `resource_link`
// is never sent. Used by both the Channel Hub shelf and the Command Panel detail.
export function buildResourceReportPayload({
  resource,
  link = null,
  channelId = null,
  channelName = null,
  surface = "channel_resource_shelf",
} = {}) {
  const resourceId = resource?.id != null ? String(resource.id) : null;
  const title = resource?.title || "this resource";
  const typeLabel = resourceType(resource) || "resource";
  const hasChannel = channelId != null && String(channelId).trim() !== "";

  const context = { surface };
  if (link?.id != null) context.link_id = String(link.id);
  if (hasChannel) {
    context.scope_type = "channel";
    context.scope_id = String(channelId);
    context.channel_id = channelId;
    if (channelName) context.channel_slug = String(channelName);
  } else {
    context.scope_type = "verse";
  }

  const payload = {
    target_type: "resource",
    message_id: resourceId,
    contextLabel: `${typeLabel} · ${title}`,
    context,
  };
  if (hasChannel) payload.channel_id = channelId;
  return payload;
}

export function resourceSnapshotDisplayRows(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return [];
  const rows = [];
  const title = snapshot.title || snapshot.resource_id || null;
  if (title) rows.push({ key: "title", label: "Resource", value: String(title) });
  if (snapshot.resource_type) rows.push({ key: "type", label: "Type", value: String(snapshot.resource_type) });
  if (snapshot.visibility) rows.push({ key: "visibility", label: "Visibility", value: String(snapshot.visibility) });
  if (snapshot.reported_from?.surface) {
    rows.push({ key: "surface", label: "Reported from", value: String(snapshot.reported_from.surface).replaceAll("_", " ") });
  }
  if (snapshot.reported_from?.channel_slug || snapshot.reported_from?.channel_id) {
    rows.push({
      key: "channel",
      label: "Channel",
      value: String(snapshot.reported_from.channel_slug || snapshot.reported_from.channel_id),
    });
  }
  if (snapshot.storage && typeof snapshot.storage === "object") {
    const st = snapshot.storage;
    const fileBits = [st.original_filename, st.mime_type].filter(Boolean);
    const isPrivate = st.storage_access_mode === "private";
    const modeLabel = isPrivate ? "private signed-access storage" : "public-safe storage";
    rows.push({
      key: "file-storage",
      label: "File",
      value: fileBits.length ? `${fileBits.join(" · ")} · ${modeLabel}` : modeLabel,
    });
  }
  if (snapshot.url_domain) rows.push({ key: "domain", label: "Link domain", value: String(snapshot.url_domain) });
  return rows;
}

export function resourceSnapshotHasPrivateClaim(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return false;
  return /signed|private|secure/i.test(JSON.stringify(snapshot));
}

// How the runtime should "open" a resource:
//   url    → open in a new tab (link resources, or a public/legacy file URL)
//   text   → expand the note body inline
//   access → file needs a permission-gated URL: the caller must hit the access
//            endpoint (getResourceAccess) and open the returned url. Private
//            files always take this path (no publicUrl is ever shaped for them);
//            public files with no inline publicUrl also take it.
//   none   → nothing openable (a file row with neither a public URL nor an
//            object key)
export function resourceOpenTarget(resource) {
  const type = resourceType(resource);
  if (type === "link") {
    const url = externalHttp(resource?.url);
    return url ? { kind: "url", url } : { kind: "none" };
  }
  if (type === "text") {
    const body = resource?.metadata?.body || resource?.description || "";
    return { kind: "text", body: String(body || "") };
  }
  if (FILE_BACKED_TYPES.has(type)) {
    const store = resource?.storage || {};
    const accessMode = lower(store.accessMode || store.storage_access_mode || "");
    const isPrivate = store.isPrivate === true || accessMode === "private";
    const url = externalHttp(store.publicUrl);
    const hasObject = !!(store.objectKey || store.object_key);
    if (isPrivate) return { kind: "access", fileBacked: true, accessMode: "private" };
    if (url) return { kind: "url", url, fileBacked: true, accessMode: "public" };
    if (hasObject) return { kind: "access", fileBacked: true, accessMode: "public" };
    return { kind: "none", fileBacked: true };
  }
  return { kind: "none" };
}
