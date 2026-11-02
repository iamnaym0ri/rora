// PLATFORM-SWEEP release 2.2.3, PS-FUNC-API-070: the one definition of a deleted resource's final row scrub, and the
// step codes its cleanup reports. completeResourceMediaRemoval (verseResourceService.js) uses both; the database
// proof (tests/resourceDeletionCompletes.pgproof.mjs) runs this exact patch against the live CHECK constraints, so
// the two cannot drift apart again (the scrub had failed verse_resources_content_chk on every attempt).
//
// Step codes are fixed vocabulary; a cause contributes only its SQLSTATE (five characters), never a message or value.

export const RESOURCE_CLEANUP_STEPS = Object.freeze({
  STATE: "resource_state_invalid",
  BYTES: "resource_bytes_remain",
  LINKS: "resource_links_remain",
  ROW: "resource_row_scrub_failed",
});

/**
 * The soft-deleted row once its bytes are gone: no content, no storage pointer, only the cleanup record.
 *
 * PLATFORM-SWEEP 2.2.4 (070, second blocker): `storage_access_mode` is NOT NULL DEFAULT 'public' with a CHECK of
 * public/private (2026-06-21_verse_resource_private_storage.sql), so the scrub KEEPS it: it names no byte path once
 * the storage pointer is gone. Nulling it failed 23502 on every attempt (live, R2.2.2 and R2.2.3). Every other field
 * written here is nullable or satisfies its live CHECK; tests/resourceDeletionCompletes.pgproof.mjs builds the table
 * from the live column definitions, so a NOT NULL can no longer hide from the proof.
 */
export function resourceCleanupPatch(bytesDisposition = "removed") {
  return {
    title: "[deleted]", description: null, url: null, storage_bucket: null, storage_object_key: null,
    storage_public_url: null, mime_type: null, size_bytes: null,
    original_filename: null, checksum: null, metadata: { cleanupStatus: "complete", bytesDisposition },
  };
}

const SQLSTATE = /^[0-9A-Z]{5}$/;

/** An Error naming the failed step; `pgCode` only when the cause carries a SQLSTATE. */
export function cleanupStepError(step, cause = null) {
  const code = cause && typeof cause === "object" ? String(cause.code || "") : "";
  return Object.assign(new Error(`Resource cleanup step ${step}`), { step, ...(SQLSTATE.test(code) ? { pgCode: code } : {}) });
}
