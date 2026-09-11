// VERSE RESOURCES — R1 Validation Schemas (backend, PURE)
// Owner: zod schemas + `validate*` helpers for create / update / attach / list.
// Mirrors the repo's zod convention (backend-logic/verseArch/schemas/*) while
// exposing service-friendly `{ ok, value } | { ok:false, code, error }` helpers
// (the shape every recipe service already consumes).
//
// Rejects, per brief §6.5: unknown resource_type, unknown visibility, unknown
// status, `channel_policy`, `unlisted`, unknown scope_type, future scopes, and
// any caller-supplied moderation_status mutation.

import { z } from "zod";
import { RESOURCE_TYPES } from "./resourceTypeRegistry.js";

const visibilityEnum = z.enum(["owner_only", "members", "public"]);
const resourceTypeEnum = z.enum(RESOURCE_TYPES);

// Resource placement scopes. `verse` is the verse-wide library scope and is the
// ONLY scope whose links carry a null scope_id; every other (adapter/runtime)
// scope REQUIRES a non-empty scope_id. Hybrid Club adapter pack widens this from
// the original verse/channel pair to add the Open Hours + Hearth runtime scopes:
//   verse              → scope_id = null
//   channel            → scope_id = channel id
//   open_hours         → scope_id = "main"
//   open_hours_cadence → scope_id = cadence id
//   hearth             → scope_id = "main"
export const RESOURCE_SCOPE_TYPES = Object.freeze([
  "verse",
  "channel",
  "open_hours",
  "open_hours_cadence",
  "hearth",
]);

// Only the verse-library scope omits scope_id. Every other scope partitions
// links by a non-empty scope_id, so the service/model treat `scope_type !==
// "verse"` uniformly (no per-scope special-casing). Future scopes that need a
// null scope_id must be added here explicitly.
export function scopeRequiresId(scopeType) {
  return scopeType != null && String(scopeType) !== "verse";
}

const scopeTypeEnum = z.enum(RESOURCE_SCOPE_TYPES);
const accessRestrictionEnum = z.enum(["owner_only", "members"]);
// PATCH may move a resource between active/archived; `deleted` is reserved for
// the DELETE endpoint, and `removed` (moderation) is never caller-settable.
const updatableStatusEnum = z.enum(["active", "archived"]);

const trimmedString = (max) => z.string().trim().max(max);

// ─── Create ───────────────────────────────────────────────────────────────
// One create schema covers link/text (JSON) and file/image/pdf (multipart).
// Storage columns are NOT accepted from the client — the service derives them
// from the uploaded file via uploadToBucket. metadata may carry a text `body`.
export const resourceCreateSchema = z.object({
  resource_type: resourceTypeEnum,
  title: z.string().trim().min(1, "title is required").max(200),
  description: trimmedString(5000).optional().nullable(),
  url: trimmedString(2000).optional().nullable(),
  visibility: visibilityEnum.optional(),
  metadata: z.record(z.string(), z.any()).optional().nullable(),
  // Optional initial placement (attach-on-create).
  scope_type: scopeTypeEnum.optional().nullable(),
  scope_id: trimmedString(128).optional().nullable(),
  access_restriction: accessRestrictionEnum.optional().nullable(),
  label: trimmedString(200).optional().nullable(),
  note: trimmedString(2000).optional().nullable(),
  pinned: z.boolean().optional(),
  sort_index: z.number().int().min(0).max(100000).optional().nullable(),
});

export const resourceUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: trimmedString(5000).optional().nullable(),
    visibility: visibilityEnum.optional(),
    status: updatableStatusEnum.optional(),
    metadata: z.record(z.string(), z.any()).optional().nullable(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "no updatable fields supplied" });

export const resourceLinkCreateSchema = z.object({
  scope_type: scopeTypeEnum,
  scope_id: trimmedString(128).optional().nullable(),
  access_restriction: accessRestrictionEnum.optional().nullable(),
  label: trimmedString(200).optional().nullable(),
  note: trimmedString(2000).optional().nullable(),
  pinned: z.boolean().optional(),
  sort_index: z.number().int().min(0).max(100000).optional().nullable(),
});

export const resourceListFilterSchema = z.object({
  q: trimmedString(200).optional().nullable(),
  resource_type: resourceTypeEnum.optional().nullable(),
  visibility: visibilityEnum.optional().nullable(),
  status: z.enum(["active", "archived"]).optional().nullable(),
  scope_type: scopeTypeEnum.optional().nullable(),
  scope_id: trimmedString(128).optional().nullable(),
  includeArchived: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  cursor: trimmedString(256).optional().nullable(),
});

function firstIssue(error) {
  const issue = error?.issues?.[0];
  if (!issue) return "invalid request";
  const path = Array.isArray(issue.path) ? issue.path.join(".") : "";
  return path ? `${path}: ${issue.message}` : issue.message;
}

// ─── Multipart coercion ─────────────────────────────────────────────────────
// Multipart form fields arrive as strings; coerce booleans/numbers/metadata
// before validation so a file upload's `pinned=true` / `sort_index=2` /
// `metadata={...}` survive. JSON requests pass through untouched.
export function coercePayload(raw = {}) {
  const out = { ...raw };
  if (typeof out.pinned === "string") {
    const v = out.pinned.trim().toLowerCase();
    if (v === "true" || v === "1") out.pinned = true;
    else if (v === "false" || v === "0") out.pinned = false;
  }
  if (typeof out.includeArchived === "string") {
    const v = out.includeArchived.trim().toLowerCase();
    out.includeArchived = v === "true" || v === "1";
  }
  if (typeof out.sort_index === "string" && out.sort_index.trim() !== "") {
    const n = Number(out.sort_index);
    if (Number.isFinite(n)) out.sort_index = Math.trunc(n);
  }
  if (typeof out.limit === "string" && out.limit.trim() !== "") {
    const n = Number(out.limit);
    if (Number.isFinite(n)) out.limit = Math.trunc(n);
  }
  if (typeof out.metadata === "string") {
    try {
      const parsed = JSON.parse(out.metadata);
      out.metadata = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      out.metadata = {};
    }
  }
  // Empty-string optional fields → undefined so optional() accepts them.
  for (const key of ["description", "url", "scope_id", "access_restriction", "label", "note", "cursor", "visibility", "scope_type", "status", "resource_type", "q"]) {
    if (out[key] === "") delete out[key];
  }
  return out;
}

export function validateCreate(raw) {
  const parsed = resourceCreateSchema.safeParse(coercePayload(raw));
  if (!parsed.success) return { ok: false, code: "INVALID_RESOURCE", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}

export function validateUpdate(raw) {
  const parsed = resourceUpdateSchema.safeParse(coercePayload(raw));
  if (!parsed.success) return { ok: false, code: "INVALID_UPDATE", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}

export function validateLink(raw) {
  const parsed = resourceLinkCreateSchema.safeParse(coercePayload(raw));
  if (!parsed.success) return { ok: false, code: "INVALID_LINK", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}

export function validateListFilters(raw) {
  const parsed = resourceListFilterSchema.safeParse(coercePayload(raw));
  if (!parsed.success) return { ok: false, code: "INVALID_FILTERS", error: firstIssue(parsed.error) };
  return { ok: true, value: parsed.data };
}
