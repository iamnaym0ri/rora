import { unusableFileError, unusableFileMessage } from '../platform/mediaRefusal.js';
import { externalHttp } from '../platform/urlPolicy.js';
import { RESOURCE_URL_ERROR } from './resourceNavigation.js';

export const RESOURCE_TYPES = Object.freeze(["link", "text", "file", "image", "pdf"]);
export const RESOURCE_VISIBILITIES = Object.freeze(["owner_only", "members", "public"]);
export const RESOURCE_STATUSES = Object.freeze(["active", "archived"]);

// Resource placement scopes the client may forward. Mirrors the backend
// RESOURCE_SCOPE_TYPES (verseResourceSchemas.js). `verse` is the only scope with
// a null scope_id; every other scope requires a non-empty scope_id (channel id,
// cadence id, or the literal "main" for the Open Hours / Hearth runtime scopes).
export const RESOURCE_SCOPE_TYPES = Object.freeze([
  "verse",
  "channel",
  "open_hours",
  "open_hours_cadence",
  "hearth",
]);

export function isAllowedResourceScope(scopeType) {
  return RESOURCE_SCOPE_TYPES.includes(scopeType);
}

// Only the verse-library scope omits scope_id; everything else needs one.
function scopeNeedsId(scopeType) {
  return scopeType != null && scopeType !== "verse";
}

// R6 storage copy. File privacy is now driven by visibility:
//   * Public files use a permanent public URL (warn before choosing it).
//   * Members / Owners-only files are stored privately and opened through
//     short-lived signed access links.
// Legacy/pre-R6 files remain public-safe and open through their original URL.
export const PUBLIC_FILE_WARNING =
  "Public files use a permanent public link — anyone with the URL can open it, even without joining this Verse. Only mark a file Public if its contents are safe to share openly.";

export const PRIVATE_FILE_NOTE =
  "Members and Owners-only files are stored privately and opened through short-lived signed access links — no permanent public URL is exposed.";

export const LEGACY_PUBLIC_FILE_NOTE =
  "Files uploaded before private storage remain public-safe and open through their original public link.";

// Returns the storage notice that matches a file's chosen visibility, so the
// upload form can swap between the public warning and the private reassurance
// instead of always claiming files are public.
export function fileStorageNotice(visibility) {
  const v = String(visibility || "members").trim().toLowerCase();
  if (v === "public") return { tone: "warning", mode: "public", text: PUBLIC_FILE_WARNING };
  return { tone: "info", mode: "private", text: PRIVATE_FILE_NOTE };
}

// Resolve a shaped file resource's storage access mode. Private files never
// carry a publicUrl, so the backend flags isPrivate (and accessMode).
export function resourceAccessMode(resource) {
  const store = resource?.storage || {};
  const explicit = String(store.accessMode || store.storage_access_mode || "").trim().toLowerCase();
  if (explicit === "private" || explicit === "public") return explicit;
  if (store.isPrivate === true) return "private";
  return "public";
}

export function resourceRequiresSignedAccess(resource) {
  return resourceAccessMode(resource) === "private";
}

function enc(value) {
  return encodeURIComponent(String(value));
}

function cleanString(value, fallback = "") {
  const out = String(value ?? "").trim();
  return out || fallback;
}

function renderDeclaredAttachmentEndpoint(template, values) {
  const raw = cleanString(template);
  const placeholders = Array.from(raw.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
  const allowed = new Set(["verseId", "scopeId", "resourceId"]);
  if (!raw.startsWith("/verses/{verseId}/") || raw.includes("..") || raw.includes("?") || raw.includes("#")) {
    throw new TypeError("Invalid declared resource attachment endpoint");
  }
  if (placeholders.some((placeholder) => !allowed.has(placeholder))) {
    throw new TypeError("Unsupported declared resource attachment placeholder");
  }
  for (const key of allowed) {
    if (!placeholders.includes(key) || values[key] == null || cleanString(values[key]) === "") {
      throw new TypeError(`Missing declared resource attachment value: ${key}`);
    }
  }
  return raw.replace(/\{(verseId|scopeId|resourceId)\}/g, (_match, key) => enc(values[key]));
}

export function normalizeVisibility(value, fallback = "members") {
  const v = cleanString(value, fallback);
  return RESOURCE_VISIBILITIES.includes(v) ? v : fallback;
}

export function normalizeResourceType(value, fallback = "file") {
  const v = cleanString(value, fallback);
  return RESOURCE_TYPES.includes(v) ? v : fallback;
}

export function buildListResourceParams(filters = {}) {
  const params = {};
  const q = cleanString(filters.q);
  if (q) params.q = q;
  if (RESOURCE_TYPES.includes(filters.resource_type)) params.resource_type = filters.resource_type;
  if (RESOURCE_VISIBILITIES.includes(filters.visibility)) params.visibility = filters.visibility;
  if (RESOURCE_STATUSES.includes(filters.status)) params.status = filters.status;
  if (filters.includeArchived === true) params.includeArchived = true;
  if (Number.isInteger(Number(filters.limit)) && Number(filters.limit) > 0) {
    params.limit = Math.min(100, Number(filters.limit));
  }
  if (typeof filters.cursor === "string" && filters.cursor.trim()) params.cursor = filters.cursor.trim();
  if (isAllowedResourceScope(filters.scope_type)) {
    params.scope_type = filters.scope_type;
    if (filters.scope_id != null && String(filters.scope_id).trim()) params.scope_id = String(filters.scope_id);
  }
  return params;
}

export function buildCreateResourcePayload(input = {}) {
  const resourceType = normalizeResourceType(input.resource_type || input.resourceType, "link");
  const payload = {
    resource_type: resourceType,
    title: cleanString(input.title),
    visibility: normalizeVisibility(input.visibility),
  };

  if (input.description != null) payload.description = String(input.description).slice(0, 5000);
  if (resourceType === "link") {
    payload.url = cleanString(input.url);
    if (!externalHttp(payload.url)) throw new TypeError(RESOURCE_URL_ERROR);
  }
  if (resourceType === "text") {
    const body = cleanString(input.body ?? input.description);
    payload.description = body;
    payload.metadata = { ...(input.metadata || {}), body };
  } else if (input.metadata && typeof input.metadata === "object") {
    payload.metadata = input.metadata;
  }

  if (isAllowedResourceScope(input.scope_type)) {
    payload.scope_type = input.scope_type;
    if (scopeNeedsId(input.scope_type) && input.scope_id != null) payload.scope_id = String(input.scope_id);
    if (input.access_restriction === "owner_only" || input.access_restriction === "members") {
      payload.access_restriction = input.access_restriction;
    }
    if (input.label != null) payload.label = String(input.label).slice(0, 200);
    if (input.note != null) payload.note = String(input.note).slice(0, 2000);
    if (typeof input.pinned === "boolean") payload.pinned = input.pinned;
  }

  return payload;
}

export function buildUploadResourceFormData(input = {}) {
  const resourceType = normalizeResourceType(input.resource_type || input.resourceType, "file");
  const form = new FormData();
  form.set("resource_type", resourceType);
  form.set("title", cleanString(input.title));
  form.set("visibility", normalizeVisibility(input.visibility));
  if (input.description != null) form.set("description", String(input.description).slice(0, 5000));
  if (isAllowedResourceScope(input.scope_type)) {
    form.set("scope_type", input.scope_type);
    if (scopeNeedsId(input.scope_type) && input.scope_id != null) form.set("scope_id", String(input.scope_id));
    if (input.access_restriction === "owner_only" || input.access_restriction === "members") {
      form.set("access_restriction", input.access_restriction);
    }
  }
  if (input.file) form.set("file", input.file);
  return form;
}

export function resourceErrorInfo(error) {
  const status = Number(error?.response?.status || 0);
  const code = String(error?.response?.data?.code || "").trim();
  const message = String(error?.response?.data?.error || error?.message || "").trim();
  const unavailable =
    status === 503
    || status === 404
    || code === "VERSE_RESOURCE_TABLES_ABSENT"
    || code === "NOT_FOUND"
    || (!error?.response && !!error);
  const permission = status === 401 || status === 403 || code === "FORBIDDEN" || code === "UNAUTHENTICATED";

  let copy = message || "Resource request failed.";
  if (unusableFileError(error)) {
    copy = unusableFileMessage(code);
  } else if (code === "VERSE_RESOURCE_TABLES_ABSENT" || status === 503) {
    copy = "Shared resources are unavailable right now. Try again later.";
  } else if (status === 413 || code === "FILE_TOO_LARGE") {
    copy = "That file is too large for Verse Resources.";
  } else if (status === 415 || code === "UNSUPPORTED_MIME") {
    copy = "That file type is not supported for this resource type.";
  } else if (permission) {
    copy = "You do not have permission to change Verse Resources.";
  } else if (!error?.response) {
    copy = "Verse Resources could not be reached. Check the connection and try again.";
  }

  return { status, code, message: copy, unavailable, permission };
}

export function createVerseResourcesClient(axiosClient) {
  if (!axiosClient) throw new Error("axiosClient is required");
  return {
    async listResources(verseId, filters = {}, requestConfig = {}) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resources`, {
        ...requestConfig,
        params: buildListResourceParams(filters),
      });
      return res.data || {};
    },

    async createResource(verseId, payload = {}, operationId) {
      const res = await axiosClient.post(
        `/verses/${enc(verseId)}/resources`,
        buildCreateResourcePayload(payload),
        operationId ? { headers: { 'Idempotency-Key': operationId } } : undefined,
      );
      return res.data || {};
    },

    async uploadResource(verseId, payload = {}, operationId) {
      const res = await axiosClient.post(
        `/verses/${enc(verseId)}/resources`,
        buildUploadResourceFormData(payload),
        operationId ? { headers: { 'Idempotency-Key': operationId } } : undefined,
      );
      return res.data || {};
    },

    async getResourceOperation(verseId, operationId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resources/operations/${enc(operationId)}`);
      return res.data || {};
    },

    async getResource(verseId, resourceId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resources/${enc(resourceId)}`);
      return res.data || {};
    },

    // R6 — permission-gated file access. Returns { ok, access: { mode, url,
    // expiresAt, expiresInSeconds, mimeType, originalFilename } }. The url is a
    // permanent public URL for public/legacy files and a short-lived signed URL
    // for private files. Always fetched fresh at open time; never cached.
    async getResourceAccess(verseId, resourceId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resources/${enc(resourceId)}/access`);
      return res.data || {};
    },

    async updateResource(verseId, resourceId, patch = {}) {
      const res = await axiosClient.patch(`/verses/${enc(verseId)}/resources/${enc(resourceId)}`, {
        ...(patch.title !== undefined ? { title: cleanString(patch.title) } : {}),
        ...(patch.description !== undefined ? { description: String(patch.description).slice(0, 5000) } : {}),
        ...(patch.visibility !== undefined ? { visibility: normalizeVisibility(patch.visibility) } : {}),
        ...(patch.status === "active" ? { status: "active" } : {}),
      });
      return res.data || {};
    },

    async archiveResource(verseId, resourceId) {
      const res = await axiosClient.post(`/verses/${enc(verseId)}/resources/${enc(resourceId)}/archive`, {});
      return res.data || {};
    },

    async deleteResource(verseId, resourceId) {
      const res = await axiosClient.delete(`/verses/${enc(verseId)}/resources/${enc(resourceId)}`);
      return res.data || {};
    },

    async listLinks(verseId, resourceId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resources/${enc(resourceId)}/links`);
      return res.data || {};
    },

    // R3 — Channel Hub runtime adapter. Returns { items: [{ link, resource }] }
    // for the resources placed in a channel scope. Backend enforces visibility/
    // narrow-only access; this is the single read the runtime shelf needs (the
    // link id rides along so managers can detach).
    async listChannelResources(verseId, channelId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/channels/${enc(channelId)}/resources`);
      return res.data || {};
    },

    // HC-R2 — Open Hours runtime adapter. Recipe-wide materials live in the
    // `open_hours/main` scope; same { items: [{ link, resource }] } shape as the
    // channel read. Backend owns visibility/permission filtering.
    async listOpenHoursResources(verseId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/open-hours/resources`);
      return res.data || {};
    },

    // HC-R2 — Open Hours cadence materials (`open_hours_cadence/<cadenceId>`).
    // The backend validates the cadence belongs to this verse (fail closed).
    async listOpenHoursCadenceResources(verseId, cadenceId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/open-hours/cadences/${enc(cadenceId)}/resources`);
      return res.data || {};
    },

    // HC-R2 — cadence attach adapter. Routes through the ownership-validating
    // backend route (NOT the generic links endpoint) so an open_hours_cadence
    // link can never be created for a foreign/nonexistent cadence.
    async attachOpenHoursCadenceResource(verseId, cadenceId, resourceId, payload = {}) {
      const res = await axiosClient.post(
        `/verses/${enc(verseId)}/open-hours/cadences/${enc(cadenceId)}/resources/${enc(resourceId)}/links`,
        payload,
      );
      return res.data || {};
    },

    // HC-R2 — Hearth runtime adapter. Recipe-wide host-curated room materials
    // live in the `hearth/main` scope.
    async listHearthResources(verseId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/hearth/resources`);
      return res.data || {};
    },

    async attachLink(verseId, resourceId, payload = {}) {
      const res = await axiosClient.post(
        `/verses/${enc(verseId)}/resources/${enc(resourceId)}/links`,
        payload,
      );
      return res.data || {};
    },

    // Phase 2 — execute an attachment descriptor from the compiled operations
    // contract. The default transport stays on Resource Core. A recipe may
    // declare a verse-scoped endpoint template when its backend must validate
    // ownership of the parent object before creating the link. The template is
    // bounded and substituted here; panel code never constructs or branches on
    // an endpoint.
    async attachDeclaredScope(verseId, resourceId, descriptor = {}) {
      const scopeType = cleanString(descriptor.scopeType).toLowerCase();
      const scopeId = descriptor.scopeId == null ? null : cleanString(descriptor.scopeId);
      if (!isAllowedResourceScope(scopeType)) throw new TypeError("Unsupported resource attachment scope");
      if (scopeNeedsId(scopeType) && !scopeId) throw new TypeError("Resource attachment scope id is required");

      if (descriptor.transport === "declared_endpoint") {
        const endpoint = renderDeclaredAttachmentEndpoint(descriptor.endpoint, {
          verseId,
          scopeId,
          resourceId,
        });
        const res = await axiosClient.post(endpoint, {});
        return res.data || {};
      }

      const payload = scopeNeedsId(scopeType)
        ? { scope_type: scopeType, scope_id: scopeId }
        : { scope_type: scopeType };
      const res = await axiosClient.post(
        `/verses/${enc(verseId)}/resources/${enc(resourceId)}/links`,
        payload,
      );
      return res.data || {};
    },

    async detachLink(verseId, resourceId, linkId) {
      const res = await axiosClient.delete(`/verses/${enc(verseId)}/resources/${enc(resourceId)}/links/${enc(linkId)}`);
      return res.data || {};
    },
  };
}
