// CROSS-VERSE RESOURCE PACKS — XR-R2 Official Pack Asset Reader (backend)
// Owner: the single, safe bridge from an OFFICIAL pack item's repo-local asset
// descriptor to a multipart-style file object the certified Resource Core upload
// path (verseResourceService.createResource → uploadResourceObject) can consume.
//
// Strategy (parking2 §2.4 preferred): assets are REPO-LOCAL files committed under
// resourcePacks/assets/<packSlug>/<version>/<filename>. At import time we READ the
// official byte source from disk and hand it to Resource Core, which uploads it
// into the target Verse's NORMAL resource storage path/bucket. There is NO new
// bucket, NO cross-Verse source object, and NO parallel storage model — pack code
// never invents storage; it only sources bytes (parking2 §6).
//
// Security: every path is resolved INSIDE the assets directory (no absolute paths,
// no `..` traversal, no URLs); the filename is sanitized; the mime is re-checked
// against the Resource Core type registry; the size is re-checked against the
// Resource Core ceiling. The on-disk absolute path is NEVER returned to callers
// that shape API responses (parking2 §8/§12).

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  isMimeAllowedForType,
  requiresStorage,
  RESOURCE_MAX_SIZE_BYTES,
} from "../resources/resourceTypeRegistry.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The immutable root for official pack assets. Item `asset.path` is ALWAYS
// relative to this directory; nothing outside it is readable.
export const ASSET_BASE_DIR = path.resolve(__dirname, "assets");

function fail(code, error) {
  return { ok: false, code, error };
}

// A safe filename = a single path segment of conservative characters. Rejects
// anything with a separator, leading dot-segment, or shell/URL-hostile chars so a
// stored object's original_filename can never carry a traversal or surprise.
export function isSafeAssetFilename(name) {
  const base = String(name || "").trim();
  if (!base || base !== path.basename(base)) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/.test(base) && !base.includes("..");
}

// Resolve a repo-relative asset path to an absolute path INSIDE ASSET_BASE_DIR.
// Rejects absolute paths, URLs, and any `..` traversal that would escape the
// assets root. Pure string/Path math — no file I/O.
export function resolveAssetPath(relPath) {
  const raw = String(relPath || "").trim();
  if (!raw) return fail("ASSET_PATH_REQUIRED", "asset path is required");
  if (path.isAbsolute(raw) || raw.startsWith("/") || raw.startsWith("\\")) {
    return fail("ASSET_PATH_ABSOLUTE", "absolute asset paths are not allowed");
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith("//")) {
    return fail("ASSET_PATH_URL", "url asset sources are not allowed for file-backed items");
  }
  const resolved = path.resolve(ASSET_BASE_DIR, raw);
  const rel = path.relative(ASSET_BASE_DIR, resolved);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    return fail("ASSET_PATH_TRAVERSAL", "asset path escapes the official pack assets directory");
  }
  return { ok: true, absPath: resolved, relPath: rel };
}

// Lightweight, SAFE-TO-EXPOSE preview descriptor for a file-backed item. Reads
// only file stats (never the full bytes), returns null `warning` when the source
// is present + healthy, else a human warning the preview surfaces. Never returns
// the absolute path.
export function describeAsset(item) {
  const asset = item?.asset;
  const filename = asset?.filename || null;
  const mimeType = asset?.mimeType || null;
  if (!asset) {
    return { exists: false, filename, mimeType, sizeBytes: null, warning: "This item is missing its asset descriptor." };
  }
  if (!isSafeAssetFilename(asset.filename)) {
    return { exists: false, filename, mimeType, sizeBytes: null, warning: "This item's asset filename is unsafe." };
  }
  const resolved = resolveAssetPath(asset.path);
  if (!resolved.ok) {
    return { exists: false, filename, mimeType, sizeBytes: null, warning: "This item's asset path is invalid." };
  }
  let stat;
  try {
    stat = fs.statSync(resolved.absPath);
  } catch {
    return { exists: false, filename, mimeType, sizeBytes: null, warning: `Source asset "${filename || asset.path}" is missing — this item will not import.` };
  }
  if (!stat.isFile()) {
    return { exists: false, filename, mimeType, sizeBytes: null, warning: `Source asset "${filename || asset.path}" is not a file.` };
  }
  if (stat.size > RESOURCE_MAX_SIZE_BYTES) {
    return { exists: true, filename, mimeType, sizeBytes: stat.size, warning: `Source asset "${filename}" exceeds the resource size limit.` };
  }
  return { exists: true, filename: filename || path.basename(resolved.absPath), mimeType, sizeBytes: stat.size, warning: null };
}

// Read a file-backed item's official asset into a Resource-Core-ready file object
// `{ buffer, mimetype, size, originalname }`. Re-validates type/mime/size/checksum
// (defense in depth over the registry schema). Returns a sanitized error envelope
// the import service maps to a clean failure (never throws on a bad asset).
export function readPackAsset(item) {
  const asset = item?.asset;
  const resourceType = item?.resourceType;
  if (!requiresStorage(resourceType)) {
    return fail("NOT_FILE_BACKED", `${resourceType} is not a file-backed resource type`);
  }
  if (!asset) return fail("ASSET_REQUIRED", "file-backed item has no asset descriptor");
  if (!isSafeAssetFilename(asset.filename)) return fail("UNSAFE_ASSET_FILENAME", "asset filename is unsafe");

  const resolved = resolveAssetPath(asset.path);
  if (!resolved.ok) return resolved;

  let buffer;
  try {
    const stat = fs.statSync(resolved.absPath);
    if (!stat.isFile()) return fail("ASSET_NOT_FILE", "source asset is not a file");
    buffer = fs.readFileSync(resolved.absPath);
  } catch {
    return fail("ASSET_MISSING", "source asset file is missing");
  }

  const mimetype = String(asset.mimeType || "").toLowerCase().trim();
  if (!isMimeAllowedForType(resourceType, mimetype)) {
    return fail("ASSET_MIME_MISMATCH", `mime "${mimetype}" is not allowed for ${resourceType}`);
  }
  if (buffer.length > RESOURCE_MAX_SIZE_BYTES) {
    return fail("ASSET_TOO_LARGE", `asset exceeds the ${RESOURCE_MAX_SIZE_BYTES}-byte resource limit`);
  }

  const checksumSha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  if (asset.checksumSha256 && String(asset.checksumSha256).toLowerCase() !== checksumSha256) {
    return fail("ASSET_CHECKSUM_MISMATCH", "asset checksum does not match the declared value");
  }

  return {
    ok: true,
    file: {
      buffer,
      mimetype,
      size: buffer.length,
      originalname: asset.filename,
    },
    checksumSha256,
    sizeBytes: buffer.length,
  };
}
