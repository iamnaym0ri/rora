import crypto from "node:crypto";

export function resourceListCursorFingerprint({ verseId, userId, filters }) {
  return crypto.createHash("sha256").update(JSON.stringify({
    verseId: Number(verseId), userId: Number(userId),
    q: filters.q || null, resourceType: filters.resource_type || null,
    visibility: filters.visibility || null, status: filters.status || null,
    scopeType: filters.scope_type || null, scopeId: filters.scope_id || null,
    includeArchived: filters.includeArchived === true,
  })).digest("hex").slice(0, 24);
}

export function decodeResourceListCursor(raw, bindingFingerprint) {
  if (!raw) return { ok: true, value: null };
  try {
    const value = JSON.parse(Buffer.from(String(raw), "base64url").toString("utf8"));
    const createdAt = String(value?.createdAt || "");
    const id = String(value?.id || "");
    if (value?.binding !== bindingFingerprint || !id || !Number.isFinite(new Date(createdAt).getTime())) {
      throw new Error("cursor binding mismatch");
    }
    return { ok: true, value: { createdAt, id } };
  } catch {
    return { ok: false, code: "INVALID_RESOURCE_CURSOR", error: "invalid or stale resource cursor" };
  }
}

export function encodeResourceListCursor(row, bindingFingerprint) {
  return Buffer.from(JSON.stringify({
    binding: bindingFingerprint,
    createdAt: row.created_at,
    id: String(row.id),
  }), "utf8").toString("base64url");
}

