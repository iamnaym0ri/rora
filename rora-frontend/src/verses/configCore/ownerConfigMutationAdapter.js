// =====================================================================
// Variant Layer — Client owner config-mutation transport adapter (Gate J §15)
// =====================================================================
//
// The real transports the pure controller (ownerConfigMutationController) is
// wired with in production, plus the dormant rollout flag + a convenience
// `submitOwnerConfigMutation`. Kept separate from the controller so the
// controller stays framework-free and unit-testable.
//
// Rollout: the Command-Panel design senders keep POSTing to the LEGACY
// /admin/config edge until VITE_VARIANT_CONFIG_CORE_ROUTES=1 (flipped at Gate O
// alongside VARIANT_CONFIG_CORE_ROUTES_ENABLED so the route exists server-side).
// When enabled they POST the structured operations to the Gate J route instead.
//
// Revision source: the current config revision is read from the OWNER-authorized
// Gate K capability endpoint (the established owner revision source). That
// endpoint returns configRevision only when realtime invalidation is enabled —
// which Gate O turns on before the Gate P certification, so the two rollout flags
// travel together. Until then the structured path is dormant and the legacy edge
// remains authoritative.

import axios from "../../axios.jsx";
import { fetchInvalidationCapability } from "../configInvalidation/verseConfigInvalidationAdapter.js";
import { createOwnerConfigMutationController } from "./ownerConfigMutationController.js";

// Dormant until VITE_VARIANT_CONFIG_CORE_ROUTES=1.
export function structuredConfigRoutesEnabled() {
  return String(import.meta.env.VITE_VARIANT_CONFIG_CORE_ROUTES || "").trim() === "1";
}

// A stable client idempotency UUID for one user action (reused on retry).
export function generateIdempotencyKey() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch { /* fall through to the manual generator */ }
  // RFC-4122 v4 fallback for environments without crypto.randomUUID.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Owner-authorized current config revision (via the Gate K capability endpoint).
// Returns null when the capability is unavailable/disabled/non-canonical so the
// controller fails closed with `revision_unavailable` rather than guessing.
export async function fetchOwnerConfigRevision(verseId) {
  const cap = await fetchInvalidationCapability(verseId);
  const rev = cap && Number.isFinite(Number(cap.configRevision)) ? Number(cap.configRevision) : null;
  return rev;
}

// POST the structured mutation, normalizing an axios error into a typed
// { code, status } the pure controller can branch on (e.g. stale_revision).
export async function postOwnerConfigMutation(verseId, body) {
  try {
    const res = await axios.post(`/verses/${verseId}/config-core/mutations`, body);
    return res && res.data ? res.data : null;
  } catch (err) {
    const e = new Error(err?.response?.data?.message || "config mutation failed");
    e.code = err?.response?.data?.code || null;
    e.status = err?.response?.status || null;
    e.cause = err;
    throw e;
  }
}

const defaultController = createOwnerConfigMutationController({
  fetchRevision: fetchOwnerConfigRevision,
  postMutation: postOwnerConfigMutation,
  generateId: generateIdempotencyKey,
});

/**
 * Submit an owner design mutation to the Gate J structured route. Pass a stable
 * `idempotencyKey` (held in a ref across a user-visible retry) to reuse it.
 */
export function submitOwnerConfigMutation({ verseId, operations, idempotencyKey } = {}) {
  return defaultController.applyOperations({ verseId, operations, idempotencyKey });
}
