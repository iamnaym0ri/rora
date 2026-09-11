// CROSS-VERSE RESOURCE PACKS — XR-R1 Schemas (backend, PURE)
// Owner: zod schemas + `validate*` helpers that gate the OFFICIAL STATIC pack
// registry and the import request surface. Mirrors the Resource Core schema
// convention (verseResourceSchemas.js) — every helper returns the service-
// friendly `{ ok, value } | { ok:false, code, error }` shape.
//
// Scope locks (parking2 §6 / §8):
//   * pack item types are the FULL Resource Core set — link | text | file |
//     image | pdf (XR-R2 widened this from link/text; file-backed items carry an
//     `asset` descriptor that sources repo-local official bytes at import time)
//   * visibility reuses the Resource Core vocabulary (owner_only/members/public)
//   * placements are declared as PLACEMENT INTENTS, never raw DB scope ids
//   * item keys are unique within a pack
//
// This module is the single validator both for the static registry (validated
// once at load so a malformed pack fails fast) and for the import request body.
// It stays PURE (string/zod only) — the actual asset bytes are read/validated by
// resourcePackAssetService at import time.

import { z } from "zod";
import {
  RESOURCE_VISIBILITIES,
  RESOURCE_TYPES,
  isMimeAllowedForType,
  requiresStorage,
  RESOURCE_MAX_SIZE_BYTES,
} from "../resources/resourceTypeRegistry.js";

// XR-R2 pack item resource types now mirror the full Resource Core vocabulary.
// link/text carry inline content; file/image/pdf carry an `asset` descriptor.
export const PACK_ITEM_TYPES = Object.freeze([...RESOURCE_TYPES]);

// The only supported official asset source in XR-R2: bytes committed to the
// backend repo under resourcePacks/assets (parking2 §2.4 preferred strategy).
export const PACK_ASSET_SOURCES = Object.freeze(["repo"]);

// Import modes (parking2 §9). `default` resolves recipe placements; `library_only`
// forces every item into the Verse Library and skips recipe placements.
export const IMPORT_MODES = Object.freeze(["default", "library_only"]);

export const PACK_SOURCE_TYPE = "official_resource_pack";

// Recognized placement intents (parking2 §8). `channel.named:<slug>` carries a
// trailing slug; every other intent is a fixed token. Pack items declare these,
// NOT raw scope_type/scope_id pairs — the resolver maps an intent to a concrete
// Resource Core scope at import time against the live target Verse.
export const PLACEMENT_INTENTS = Object.freeze([
  "verse.library",
  "open_hours.main",
  "open_hours.active_cadence",
  "hearth.main",
  "channel.default",
]);

const CHANNEL_NAMED_PREFIX = "channel.named:";

// `*` is the generic wildcard for compatibleArchetypes / compatibleRecipeKeys.
export const COMPATIBILITY_WILDCARD = "*";

export function isKnownPlacementIntent(intent) {
  if (typeof intent !== "string") return false;
  const v = intent.trim();
  if (PLACEMENT_INTENTS.includes(v)) return true;
  if (v.startsWith(CHANNEL_NAMED_PREFIX)) {
    return v.slice(CHANNEL_NAMED_PREFIX.length).trim().length > 0;
  }
  return false;
}

// Parses a channel.named:<slug> intent into its slug; returns null otherwise.
export function parseChannelNamedSlug(intent) {
  if (typeof intent !== "string") return null;
  const v = intent.trim();
  if (!v.startsWith(CHANNEL_NAMED_PREFIX)) return null;
  const slug = v.slice(CHANNEL_NAMED_PREFIX.length).trim();
  return slug.length > 0 ? slug : null;
}

const visibilityEnum = z.enum(RESOURCE_VISIBILITIES);
const itemTypeEnum = z.enum(PACK_ITEM_TYPES);
const trimmed = (max) => z.string().trim().max(max);
const compatList = z.array(z.string().trim().min(1).max(80));

const placementSchema = z.object({
  intent: z
    .string()
    .trim()
    .refine(isKnownPlacementIntent, { message: "unrecognized placement intent" }),
});

// PURE string check for an official asset path: relative, no traversal, no
// absolute/drive/URL form. The asset SERVICE re-resolves + re-checks against the
// real assets directory at import time (defense in depth); this just fails a bad
// registry definition fast at load.
export function isUnsafeAssetPath(value) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw) return true;
  if (raw.startsWith("/") || raw.startsWith("\\")) return true;
  if (/^[a-zA-Z]:[\\/]/.test(raw)) return true; // windows drive
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith("//")) return true; // url / protocol
  return raw.split(/[\\/]/).some((seg) => seg === "..");
}

// PURE single-segment filename safety (mirrors resourcePackAssetService).
export function isSafePackAssetFilename(value) {
  const raw = String(value == null ? "" : value).trim();
  if (!raw || raw.includes("/") || raw.includes("\\") || raw.includes("..")) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/.test(raw);
}

// Asset descriptor for a file/image/pdf item. `path` is repo-relative (resolved
// inside resourcePacks/assets at import); sizeBytes/checksumSha256 are advisory.
const assetSchema = z.object({
  source: z.enum(PACK_ASSET_SOURCES),
  path: z.string().trim().min(1).max(400),
  filename: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(160),
  sizeBytes: z.number().int().min(0).max(RESOURCE_MAX_SIZE_BYTES).optional().nullable(),
  checksumSha256: z.string().trim().regex(/^[a-f0-9]{64}$/i, "checksum must be 64 hex chars").optional().nullable(),
});

// A pack item is a declarative template for ONE local Resource Core row plus its
// placements. `link` requires a url; `text` requires a non-empty body;
// `file|image|pdf` require an `asset` whose mime is allowed for that type.
const packItemSchema = z
  .object({
    key: z.string().trim().min(1).max(120),
    resourceType: itemTypeEnum,
    title: z.string().trim().min(1).max(200),
    description: trimmed(5000).optional().nullable(),
    body: trimmed(20000).optional().nullable(),
    url: trimmed(2000).optional().nullable(),
    asset: assetSchema.optional().nullable(),
    visibility: visibilityEnum,
    placements: z.array(placementSchema).min(1, "at least one placement is required"),
    metadata: z.record(z.string(), z.any()).optional().nullable(),
    sortIndex: z.number().int().min(0).max(100000).optional().nullable(),
  })
  .superRefine((item, ctx) => {
    const isFileBacked = requiresStorage(item.resourceType);

    if (item.resourceType === "link" && !(typeof item.url === "string" && item.url.trim())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "link items require a url", path: ["url"] });
    }
    if (item.resourceType === "text" && !(typeof item.body === "string" && item.body.trim())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "text items require a non-empty body", path: ["body"] });
    }

    if (isFileBacked) {
      if (!item.asset) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${item.resourceType} items require an asset`, path: ["asset"] });
      } else {
        if (isUnsafeAssetPath(item.asset.path)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "asset.path must be a safe relative path (no traversal, no absolute, no url)", path: ["asset", "path"] });
        }
        if (!isSafePackAssetFilename(item.asset.filename)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "asset.filename is unsafe", path: ["asset", "filename"] });
        }
        if (!isMimeAllowedForType(item.resourceType, item.asset.mimeType)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `mime "${item.asset.mimeType}" is not allowed for ${item.resourceType}`, path: ["asset", "mimeType"] });
        }
      }
    } else if (item.asset) {
      // A non-file-backed item must not carry an asset (mismatched shape).
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${item.resourceType} items must not carry an asset`, path: ["asset"] });
    }
  });

const packSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[a-z0-9][a-z0-9-]*$/, "slug must be lowercase kebab-case"),
    version: z
      .string()
      .trim()
      .regex(/^\d+\.\d+\.\d+$/, "version must be semver MAJOR.MINOR.PATCH"),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(2000),
    status: z.enum(["active", "draft", "retired"]),
    sourceType: z.literal("official"),
    compatibleArchetypes: compatList,
    compatibleRecipeKeys: compatList,
    items: z.array(packItemSchema).min(1, "a pack needs at least one item"),
    // Optional fields.
    tags: z.array(z.string().trim().min(1).max(40)).optional(),
    sortIndex: z.number().int().min(0).max(100000).optional(),
    previewSummary: trimmed(2000).optional().nullable(),
    createdByLabel: trimmed(120).optional().nullable(),
  })
  .superRefine((pack, ctx) => {
    const seen = new Set();
    pack.items.forEach((item, index) => {
      const key = String(item.key || "").trim();
      if (seen.has(key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `duplicate item key "${key}"`, path: ["items", index, "key"] });
      }
      seen.add(key);
    });
  });

// Import request body (parking2 §10): version is optional (defaults to the
// active pack version); mode defaults to `default`.
export const importRequestSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+$/, "version must be semver")
    .optional()
    .nullable(),
  mode: z.enum(IMPORT_MODES).optional(),
});

// Preview query (parking2 §10): mode + optional version.
export const previewQuerySchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+$/)
    .optional()
    .nullable(),
  mode: z.enum(IMPORT_MODES).optional(),
});

function firstIssue(error) {
  const issue = error?.issues?.[0];
  if (!issue) return "invalid request";
  const path = Array.isArray(issue.path) ? issue.path.join(".") : "";
  return path ? `${path}: ${issue.message}` : issue.message;
}

// Validate one pack DEFINITION (used by the registry loader). Returns a normalized
// copy on success so optional arrays are always present.
export function validatePackDefinition(raw) {
  const parsed = packSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID_PACK", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}

export function validateImportRequest(raw) {
  const parsed = importRequestSchema.safeParse(raw || {});
  if (!parsed.success) return { ok: false, code: "INVALID_IMPORT_REQUEST", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}

export function validatePreviewQuery(raw) {
  const parsed = previewQuerySchema.safeParse(raw || {});
  if (!parsed.success) return { ok: false, code: "INVALID_PREVIEW_QUERY", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}
