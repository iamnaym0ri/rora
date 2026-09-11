// =====================================================================
// Variant Layer — Client owner config-mutation controller (Gate J §15)
// =====================================================================
//
// PURE, framework-free client that submits an owner Command-Panel design change
// to the SAFE Config Core structured route (POST /verses/:id/config-core/mutations)
// instead of the legacy /admin/config builder_config patch. It:
//
//   - carries a stable client idempotency UUID for ONE user action and REUSES it
//     on retry (D-011 / §15) — a network/CAS retry never mints a second revision;
//   - fetches the current config revision (owner-authorized) and sends it as the
//     expected revision so the server can CAS;
//   - on a `stale_revision` conflict, refetches the current revision and retries
//     ONCE with the SAME idempotency UUID (a concurrent edit landed in between);
//   - NEVER sends afterConfig / builder_config / compiled payload / hashes — only
//     the structured `operations` list; the server derives all authority.
//
// All transports are injected so this is unit-testable with no axios / network:
//   fetchRevision(verseId)          -> number | null   (current config revision)
//   postMutation(verseId, body)     -> result          (throws typed { code } on error)
//   generateId()                    -> string          (a UUID)

function isStaleRevision(err) {
  if (!err) return false;
  return err.code === "stale_revision" || err.status === 409;
}

export function createOwnerConfigMutationController({ fetchRevision, postMutation, generateId } = {}) {
  if (typeof fetchRevision !== "function" || typeof postMutation !== "function" || typeof generateId !== "function") {
    throw new Error("createOwnerConfigMutationController requires fetchRevision, postMutation, generateId");
  }

  /**
   * Apply a structured owner mutation. `operations` is the server-recognized
   * `[{ key, value }]` list (e.g. [{ key:'designProfile', value:{...} }]). Pass a
   * stable `idempotencyKey` to reuse across a user-visible retry; when omitted a
   * fresh UUID is generated and RETURNED on the result so the caller can reuse it.
   *
   * @returns {Promise<object>} the server result, plus `{ idempotencyKey }`.
   */
  async function applyOperations({ verseId, operations, idempotencyKey } = {}) {
    if (verseId == null || verseId === "") {
      const e = new Error("verseId is required");
      e.code = "invalid_verse";
      throw e;
    }
    if (!Array.isArray(operations) || operations.length === 0) {
      const e = new Error("operations must be a non-empty array");
      e.code = "invalid_operations";
      throw e;
    }
    // One stable UUID per user action; reused on every retry below.
    const key = typeof idempotencyKey === "string" && idempotencyKey ? idempotencyKey : generateId();

    const expectedRevision = await resolveRevision(verseId, key);

    try {
      const result = await postMutation(verseId, { operations, expectedRevision, idempotencyKey: key });
      return { ...(result || {}), idempotencyKey: key };
    } catch (err) {
      // A concurrent edit advanced the revision between our read and our write —
      // refetch and retry ONCE with the SAME idempotency UUID (so a duplicate
      // delivery of the ORIGINAL attempt still dedups by key on the server).
      if (isStaleRevision(err)) {
        const fresh = await resolveRevision(verseId, key);
        if (fresh !== expectedRevision) {
          const result = await postMutation(verseId, { operations, expectedRevision: fresh, idempotencyKey: key });
          return { ...(result || {}), idempotencyKey: key, retriedOnStale: true };
        }
      }
      if (err && !err.idempotencyKey) err.idempotencyKey = key;
      throw err;
    }
  }

  async function resolveRevision(verseId, key) {
    const rev = await fetchRevision(verseId);
    if (!Number.isInteger(rev) || rev < 1) {
      const e = new Error("current config revision is unavailable");
      e.code = "revision_unavailable";
      e.idempotencyKey = key;
      throw e;
    }
    return rev;
  }

  return { applyOperations };
}
