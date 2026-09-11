import crypto from "node:crypto";

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => (
    `${JSON.stringify(key)}:${canonicalJson(value[key])}`
  )).join(",")}}`;
}

/**
 * Bind an idempotency key to the exact semantic save attempt. The database
 * scopes the key by actor + Verse; this fingerprint adds the expected base
 * revision and the already-normalized patch, independent of object key order.
 */
export function computeProfileMutationFingerprint({ expectedRevision, patch }) {
  return crypto
    .createHash("sha256")
    .update(canonicalJson({ expectedRevision, patch }))
    .digest("hex");
}

export const __testables = { canonicalJson };
