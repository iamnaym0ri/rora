import { z } from "zod";
import {
  isSafeChannelHubAccountLinkUrl,
  isSafeChannelHubAccountMediaUrl,
} from "./channelHubAccountUrlPolicy.js";

// Channel Hub subaccount patch schema. Production contract per blueprint
// §12.2 (docs/parking2.md):
//
//   PATCH /verses/:id/accounts/me
//
// Body shape: a flat profile patch with optional metadata. The schema is
// strict — unknown top-level keys are rejected with `unknown_field`. A
// refinement also rejects the server-owned fields that must never be
// mutated client-side, so a malicious or accidental key surfaces a clear
// `forbidden_field` reason rather than being silently dropped.

const linkEntrySchema = z.object({
  label: z.string().max(60).optional(),
  url:   z.string().min(1).max(300).refine(isSafeChannelHubAccountLinkUrl, {
    message: "unsafe_url",
  }),
}).strict();

const metadataSchema = z.record(z.string(), z.unknown());

const FORBIDDEN_TOP_LEVEL = new Set([
  "user_id",
  "userId",
  "subaccount_id",
  "subaccountId",
  "role",
  "status",
  "badges",
  // Username is owned by the broader settings endpoint; the account patch
  // never mutates it. Keeping it forbidden here makes the contract crisp.
  "username",
]);

const FORBIDDEN_METADATA_KEYS = new Set([
  "identifier",
  "accountKind",
  "recipe",
]);

const KNOWN_TOP_LEVEL = new Set(["displayName", "pfp", "banner", "bio", "links", "metadata"]);

export const channelHubAccountPatchSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  pfp:         z.union([z.string().max(2048).refine(isSafeChannelHubAccountMediaUrl, { message: "unsafe_url" }), z.null()]).optional(),
  banner:      z.union([z.string().max(2048).refine(isSafeChannelHubAccountMediaUrl, { message: "unsafe_url" }), z.null()]).optional(),
  bio:         z.string().max(400).optional(),
  links:       z.array(linkEntrySchema).max(6).optional(),
  metadata:    metadataSchema.optional(),
}).passthrough()
  .superRefine((value, ctx) => {
    // Run forbidden-field checks BEFORE the unknown-field check so the
    // structured `{ reason: "forbidden_field" }` payload always wins on
    // overlap (e.g. `role` is both forbidden and unknown — forbidden is
    // the more useful diagnostic for the client).
    for (const key of Object.keys(value || {})) {
      if (FORBIDDEN_TOP_LEVEL.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `forbidden_field:${key}`,
          params: { reason: "forbidden_field", field: key },
        });
      }
    }
    if (value && typeof value.metadata === "object" && value.metadata !== null) {
      for (const key of Object.keys(value.metadata)) {
        if (FORBIDDEN_METADATA_KEYS.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["metadata", key],
            message: `forbidden_field:metadata.${key}`,
            params: { reason: "forbidden_field", field: `metadata.${key}` },
          });
        }
      }
    }
    // Catch anything else the client invented that the floor doesn't
    // recognize as a known editable surface.
    for (const key of Object.keys(value || {})) {
      if (KNOWN_TOP_LEVEL.has(key) || FORBIDDEN_TOP_LEVEL.has(key)) continue;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `unknown_field:${key}`,
        params: { reason: "unknown_field", field: key },
      });
    }
  });

// Helper: turn a Zod issue back into the structured `{ reason, field }`
// the controller expects to surface as a 400 body. Falls back to a
// generic `invalid_field` reason for shape/length violations.
export function formatChannelHubAccountPatchError(zodError) {
  if (!zodError || !Array.isArray(zodError.issues)) {
    return { reason: "invalid_payload", field: null, message: "Invalid payload." };
  }
  const first = zodError.issues[0];
  const params = first && first.params && typeof first.params === "object" ? first.params : null;
  if (params && params.reason === "forbidden_field") {
    return {
      reason: "forbidden_field",
      field: String(params.field || first.path.join(".") || "unknown"),
      message: `Field '${params.field || first.path.join(".") || "unknown"}' cannot be set by the client.`,
    };
  }
  if (params && params.reason === "unknown_field") {
    return {
      reason: "unknown_field",
      field: String(params.field || first.path.join(".") || "unknown"),
      message: `Field '${params.field || first.path.join(".") || "unknown"}' is not part of the account contract.`,
    };
  }
  const field = Array.isArray(first.path) && first.path.length ? first.path.join(".") : null;
  return {
    reason: "invalid_field",
    field,
    message: first.message || "Invalid field value.",
  };
}

export const FORBIDDEN_ACCOUNT_PATCH_KEYS = FORBIDDEN_TOP_LEVEL;
export const FORBIDDEN_ACCOUNT_METADATA_KEYS = FORBIDDEN_METADATA_KEYS;
