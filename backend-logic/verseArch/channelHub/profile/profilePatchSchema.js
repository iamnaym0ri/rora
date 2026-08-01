// Channel Hub member profile — the patch contract.
//
// PURE. Strict validation, not silent repair. Every rejection carries a
// structured `{ reason, field }` the client can attach to the right input, and
// nothing internal ever appears in it: no stack, no SQL, no policy body, no
// storage path, no moderation detail.
//
// The schema is a WHITELIST keyed by the same dotted field paths the projection
// issues in `viewer.editableFields[]`, so "what the server said you may edit"
// and "what the server will accept" are the same vocabulary by construction.

import {
  EDITABLE_FIELD_PATHS,
  MEDIA_AVAILABILITY,
  PROFILE_BOUNDS,
} from "./profileContract.js";
import { normalizeBio, normalizeDisplayName, normalizeMusic } from "./profileContent.js";
import { gateProfileCanvasPaint } from "./profilePaint.js";
import { PROFILE_MEDIA_RENDITIONS, parseStoredProfileResourceDescriptor } from "./profileMedia.js";

// The whole request, not just the patch: a bounded body is the first defence.
export const MAX_PATCH_BYTES = 24 * 1024;
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

function isObj(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(reason, field, extra = {}) {
  return { ok: false, error: { reason, field, ...extra } };
}

/**
 * A picture edit is `{ availability, resourceId?, renditionKey?, focalPoint? }`:
 *   available → a stable Resource Core descriptor returned by profile intake
 *   absent    → removal
 * `unavailable` is a SERVER verdict about moderation and can never be written
 * by a client, so it is rejected outright rather than quietly ignored.
 */
function parsePictureEdit(input, field) {
  if (!isObj(input)) return reject("invalid_type", field);
  const known = new Set(["availability", "resourceId", "renditionKey", "focalPoint"]);
  for (const key of Object.keys(input)) {
    if (!known.has(key)) return reject("unknown_field", `${field}.${key}`);
  }

  if (input.availability === MEDIA_AVAILABILITY.ABSENT) {
    if (input.resourceId != null || input.renditionKey != null) return reject("invalid_field", field);
    return { ok: true, value: { availability: MEDIA_AVAILABILITY.ABSENT } };
  }

  if (input.availability !== MEDIA_AVAILABILITY.AVAILABLE) {
    return reject("invalid_field", `${field}.availability`);
  }

  const rendition = field === "identity.avatar"
    ? PROFILE_MEDIA_RENDITIONS.AVATAR
    : PROFILE_MEDIA_RENDITIONS.BANNER;
  const descriptor = parseStoredProfileResourceDescriptor(input, { rendition });
  if (!descriptor) return reject("invalid_resource", field);

  let focalPoint;
  if (input.focalPoint !== undefined && input.focalPoint !== null) {
    if (!isObj(input.focalPoint)) return reject("invalid_type", `${field}.focalPoint`);
    const { x, y } = input.focalPoint;
    const extra = Object.keys(input.focalPoint).filter((k) => k !== "x" && k !== "y");
    if (extra.length) return reject("unknown_field", `${field}.focalPoint.${extra[0]}`);
    // Strict: out of range is REJECTED, never clamped into range.
    if (typeof x !== "number" || typeof y !== "number"
      || !Number.isFinite(x) || !Number.isFinite(y)
      || x < 0 || x > 1 || y < 0 || y > 1) {
      return reject("out_of_range", `${field}.focalPoint`);
    }
    focalPoint = { x, y };
  }

  return {
    ok: true,
    value: {
      availability: MEDIA_AVAILABILITY.AVAILABLE,
      resourceId: descriptor.resourceId,
      renditionKey: descriptor.renditionKey,
      ...(focalPoint ? { focalPoint } : {}),
    },
  };
}

/**
 * Validate one profile patch against the actor's CURRENT editability.
 *
 * `editableFields` is re-derived at save time by the caller — a previously
 * loaded edit descriptor is never trusted.
 *
 * @returns {{ok:true, value:object, fields:string[]} | {ok:false, error:{reason,field}}}
 */
export function parseProfilePatch(input, { editableFields }) {
  if (!isObj(input)) return reject("invalid_type", null);

  const allowed = new Set(editableFields || []);
  const out = {};
  const touched = [];

  for (const key of Object.keys(input)) {
    if (!EDITABLE_FIELD_PATHS.includes(key)) {
      // Covers both an invented key and a real-but-not-writable one
      // (`membership.displayRole`, `viewer.relationship`, an identifier, …).
      return reject("unknown_field", key);
    }
    if (!allowed.has(key)) {
      // The path exists but THIS actor may not write it right now. Distinct
      // from "unknown" so the client can tell a bug from a permission change.
      return reject("forbidden_field", key);
    }
    touched.push(key);
  }

  if (touched.length === 0) return reject("empty_patch", null);

  for (const field of touched) {
    const raw = input[field];

    switch (field) {
      case "identity.displayName": {
        const result = normalizeDisplayName(raw);
        if (!result.ok) return reject(result.reason, field, result.over ? { over: result.over } : {});
        out[field] = result.value;
        break;
      }

      case "content.bio": {
        const result = normalizeBio(raw);
        if (!result.ok) return reject(result.reason, field, result.over ? { over: result.over } : {});
        out[field] = result.value;
        break;
      }

      case "content.music": {
        // `null` is the ONE documented removal representation.
        const result = normalizeMusic(raw);
        if (!result.ok) {
          return reject(result.reason, result.field || field, result.limit ? { limit: result.limit } : {});
        }
        out[field] = result.value;
        break;
      }

      case "identity.avatar":
      case "identity.banner": {
        const result = parsePictureEdit(raw, field);
        if (!result.ok) return result;
        out[field] = result.value;
        break;
      }

      case "appearance.profileBackgroundPaint": {
        // `null` clears the member override and returns to the inherited
        // treatment — it participates in the same save flow as any other edit.
        if (raw === null) {
          out[field] = null;
          break;
        }
        // Schema AND the analytic contrast gate, both authoritative here. This
        // is the same gate the preview ran, so a paint can never be previewed
        // that could not be saved — and never saved that was not previewable.
        const gated = gateProfileCanvasPaint(raw);
        if (!gated.ok) {
          return reject(
            gated.reason === "contrast_failed" ? "contrast_failed" : "invalid_paint",
            field,
            gated.contrast ? { foreground: gated.contrast.foreground } : {},
          );
        }
        out[field] = gated.value;
        break;
      }

      default:
        return reject("unknown_field", field);
    }
  }

  return { ok: true, value: out, fields: touched };
}

/** The request envelope around the patch. */
export function parseProfileSaveRequest(body) {
  if (!isObj(body)) return reject("invalid_type", null);

  const known = new Set(["patch", "expectedRevision", "idempotencyKey"]);
  for (const key of Object.keys(body)) {
    if (!known.has(key)) return reject("unknown_field", key);
  }

  const size = Buffer.byteLength(JSON.stringify(body), "utf8");
  if (size > MAX_PATCH_BYTES) return reject("payload_too_large", null);

  const expectedRevision = body.expectedRevision;
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return reject("invalid_revision", "expectedRevision");
  }

  if (typeof body.idempotencyKey !== "string" || !IDEMPOTENCY_KEY_PATTERN.test(body.idempotencyKey)) {
    return reject("invalid_idempotency_key", "idempotencyKey");
  }

  return { ok: true, value: { patch: body.patch, expectedRevision, idempotencyKey: body.idempotencyKey } };
}

// Public-safe copy. Names the field and what to do; never an internal.
const MESSAGES = Object.freeze({
  required: "This field is required.",
  invalid_type: "That value isn't valid here.",
  invalid_field: "That value isn't valid here.",
  unknown_field: "That field isn't part of the profile contract.",
  forbidden_field: "You can't change that field.",
  empty_patch: "Nothing to save.",
  too_long: "That's too long.",
  entry_too_long: "That entry is too long.",
  too_many: "You've reached the limit for that list.",
  url_not_allowed: "Links aren't allowed here.",
  unsafe_url: "That picture couldn't be used.",
  invalid_resource: "That picture couldn't be used.",
  out_of_range: "That value is out of range.",
  invalid_paint: "That background isn't valid.",
  contrast_failed: "Too light to save. Text needs enough contrast across the whole background.",
  payload_too_large: "That's too much to save at once.",
  invalid_revision: "Reload the profile and try again.",
  invalid_idempotency_key: "Couldn't verify this save. Try again.",
});

export function describeProfilePatchError(error) {
  const reason = error?.reason || "invalid_field";
  return {
    reason,
    field: error?.field || null,
    message: MESSAGES[reason] || MESSAGES.invalid_field,
    ...(error?.over ? { over: error.over } : {}),
    ...(error?.limit ? { limit: error.limit } : {}),
    ...(error?.foreground ? { foreground: error.foreground } : {}),
  };
}

export const __testables = { parsePictureEdit, PROFILE_BOUNDS };
