// CROSS-VERSE RESOURCE PACKS — XR-R1 frontend API core (browser-free).
//
// Pure normalizers + an axios-injectable client FACTORY over the official
// Resource Pack import routes (parking2 §10/§20). Mirrors verseResourcesCore.js:
// this module imports NO browser/axios singleton, so it is unit-testable under
// node; the axios-bound default instance lives in resourcePacks.js. Imported
// resources become NORMAL local resources — this client only drives list /
// preview / import / history.

export const IMPORT_MODES = Object.freeze(["default", "library_only"]);

export const IMPORT_MODE_COPY = Object.freeze({
  default: "Imports resources and places them where this Verse supports them.",
  library_only: "Imports resources into the Verse Library without recipe placements.",
});

function enc(value) {
  return encodeURIComponent(String(value));
}

function normalizeMode(mode) {
  const v = String(mode || "").trim();
  return IMPORT_MODES.includes(v) ? v : "default";
}

// Build the import POST body — only forward known keys.
export function buildImportPayload({ version = null, mode = "default" } = {}) {
  const payload = { mode: normalizeMode(mode) };
  if (version != null && String(version).trim()) payload.version = String(version).trim();
  return payload;
}

// Build the preview query params.
export function buildPreviewParams({ version = null, mode = "default" } = {}) {
  const params = { mode: normalizeMode(mode) };
  if (version != null && String(version).trim()) params.version = String(version).trim();
  return params;
}

// Human label for a resolved placement scope (mirrors the backend scope vocab,
// kept here so the packs panel does not depend on the adapter-shared helper).
export function placementBadgeLabel(scopeType) {
  switch (String(scopeType || "").trim().toLowerCase()) {
    case "verse": return "Verse library";
    case "channel": return "Channel";
    case "open_hours": return "Open Hours";
    case "open_hours_cadence": return "Open Hours cadence";
    case "hearth": return "Hearth";
    default: return "Placement";
  }
}

export function normalizePack(raw = {}) {
  return {
    slug: String(raw.slug || ""),
    version: String(raw.version || ""),
    title: raw.title || "Untitled pack",
    description: raw.description || "",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    itemCount: Number.isFinite(Number(raw.itemCount)) ? Number(raw.itemCount) : 0,
    compatible: raw.compatible === true,
    compatibilityReason: raw.compatibilityReason || null,
    alreadyImported: raw.alreadyImported === true,
    createdByLabel: raw.createdByLabel || "Rora",
  };
}

// File-backed resource types whose preview carries an asset descriptor.
export const FILE_BACKED_RESOURCE_TYPES = Object.freeze(["file", "image", "pdf"]);

export function isFileBackedResourceType(type) {
  return FILE_BACKED_RESOURCE_TYPES.includes(String(type || "").trim().toLowerCase());
}

// Human, compact byte size for asset previews. Returns null when unknown.
export function formatAssetSize(sizeBytes) {
  if (sizeBytes == null || sizeBytes === "") return null;
  const n = Number(sizeBytes);
  if (!Number.isFinite(n) || n < 0) return null;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function normalizePreview(raw = {}) {
  return {
    mode: normalizeMode(raw.mode),
    pack: normalizePack(raw.pack || {}),
    compatible: raw.compatible === true,
    compatibilityReason: raw.compatibilityReason || null,
    items: Array.isArray(raw.items) ? raw.items.map(normalizePreviewItem) : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    fileBackedCount: Number.isFinite(Number(raw.fileBackedCount)) ? Number(raw.fileBackedCount) : 0,
    missingAssetCount: Number.isFinite(Number(raw.missingAssetCount)) ? Number(raw.missingAssetCount) : 0,
    alreadyImported: raw.alreadyImported === true,
    canImport: raw.canImport === true,
    blockedReason: raw.blockedReason || null,
  };
}

function normalizeAssetPreview(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    filename: raw.filename || null,
    mimeType: raw.mimeType || null,
    sizeBytes: Number.isFinite(Number(raw.sizeBytes)) ? Number(raw.sizeBytes) : null,
    available: raw.available !== false,
    warning: raw.warning || null,
  };
}

function normalizePreviewItem(raw = {}) {
  const resourceType = String(raw.resourceType || "link");
  const fileBacked = raw.fileBacked === true || isFileBackedResourceType(resourceType);
  return {
    key: String(raw.key || ""),
    resourceType,
    title: raw.title || "Untitled",
    description: raw.description || null,
    visibility: raw.visibility || "members",
    fileBacked,
    assetPreview: fileBacked ? normalizeAssetPreview(raw.assetPreview) : null,
    placements: Array.isArray(raw.placements) ? raw.placements : [],
    resolvedPlacements: Array.isArray(raw.resolvedPlacements) ? raw.resolvedPlacements : [],
    unresolvedPlacements: Array.isArray(raw.unresolvedPlacements) ? raw.unresolvedPlacements : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    willImport: raw.willImport === true,
  };
}

export function resourcePackErrorInfo(error) {
  const status = Number(error?.response?.status || 0);
  const code = String(error?.response?.data?.code || "").trim();
  const message = String(error?.response?.data?.error || error?.message || "").trim();
  const unavailable = status === 503 || code === "IMPORT_RUNS_TABLE_ABSENT" || code === "VERSE_RESOURCE_TABLES_ABSENT";
  const permission = status === 401 || status === 403 || code === "FORBIDDEN" || code === "UNAUTHENTICATED";

  let copy = message || "Resource pack request failed.";
  if (unavailable) {
    copy = "Resource pack import is not available for this Verse yet.";
  } else if (permission) {
    copy = "You do not have permission to import resource packs.";
  } else if (code === "PACK_INCOMPATIBLE") {
    copy = message || "This pack is not compatible with this Verse.";
  } else if (!error?.response) {
    copy = "Resource packs could not be reached. Check the connection and try again.";
  }
  return { status, code, message: copy, unavailable, permission };
}

export function createResourcePacksClient(axiosClient) {
  if (!axiosClient) throw new Error("axiosClient is required");
  return {
    async listPacks(verseId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resource-packs`);
      const data = res.data || {};
      return { ...data, packs: Array.isArray(data.packs) ? data.packs.map(normalizePack) : [] };
    },

    async previewPack(verseId, packSlug, options = {}) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resource-packs/${enc(packSlug)}/preview`, {
        params: buildPreviewParams(options),
      });
      return normalizePreview(res.data || {});
    },

    async importPack(verseId, packSlug, options = {}) {
      const res = await axiosClient.post(
        `/verses/${enc(verseId)}/resource-packs/${enc(packSlug)}/import`,
        buildImportPayload(options),
      );
      return res.data || {};
    },

    async listImports(verseId) {
      const res = await axiosClient.get(`/verses/${enc(verseId)}/resource-imports`);
      return res.data || {};
    },
  };
}
