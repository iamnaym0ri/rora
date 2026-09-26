// THE COPY-INVENTORY ASSESSMENT FAILS CLOSED.
//
//   node --test tests/accountCopyInventory.test.mjs
//
// This module is EVIDENCE for the person who signs the attestation, never the
// attestation itself — Track A / A4R owns the supported writer, and the policy
// behind the gate says not to populate it mechanically. So every test here asks
// the same question: "can an uncertain answer ever read as nothing retained?"
// The answer has to be no, because a reviewer will act on this.

import assert from "node:assert/strict";
import test from "node:test";
import {
  ASSESSMENT_VERSION,
  CATEGORY_STATE,
  assessCopyInventory,
} from "../roraArch/services/accountCopyInventoryService.js";

const CLAIM = { id: 99, claim_token: "11111111-2222-3333-4444-555555555555", cleanup_user_id: 7 };

/**
 * A Supabase stand-in. `counts` maps table name to either a number, or an
 * `{error}` to make that one read fail. `inserted` collects clearance writes.
 */
function stubDb({ counts = {}, legacy = [], legacyError = null, insertError = null, inserted = [] } = {}) {
  return {
    from(table) {
      const entry = counts[table];
      const result = entry && entry.error
        ? { count: null, error: entry.error }
        : { count: Number(entry ?? 0), error: null };
      const chain = {
        select: () => chain,
        eq: () => chain,
        neq: () => chain,
        gt: () => chain,
        is: () => chain,
        then: (resolve) => resolve(result),
        insert: (row) => {
          inserted.push({ table, row });
          return Promise.resolve({ error: insertError });
        },
      };
      return chain;
    },
    async rpc(name) {
      if (name === "list_account_legacy_media_v1") {
        return legacyError ? { data: null, error: legacyError } : { data: legacy, error: null };
      }
      return { data: null, error: null };
    },
  };
}

const CLEAN = { owned_media_objects: 3, safety_media_holds: 0, copyright_use_restrictions: 0, media_storage_fences: 0 };

test("an account with nothing retained anywhere is clean", async () => {
  const assessment = await assessCopyInventory(CLAIM, { db: stubDb({ counts: CLEAN }) });
  assert.equal(assessment.clean, true);
  assert.equal(assessment.blockingReason, null);
  assert.equal(assessment.version, ASSESSMENT_VERSION);
  // Owning media is the ordinary case, not a retained copy — the cleanup
  // removes it. It must still have been readable.
  assert.equal(assessment.categories.owned_media.state, CATEGORY_STATE.RETAINED);
});

test("a read that fails is unknown, and unknown is never clean", async () => {
  for (const table of ["owned_media_objects", "safety_media_holds", "copyright_use_restrictions", "media_storage_fences"]) {
    const counts = { ...CLEAN, [table]: { error: { code: "57014", message: "statement timeout" } } };
    const assessment = await assessCopyInventory(CLAIM, { db: stubDb({ counts }) });
    assert.equal(assessment.clean, false, `${table} failing to read must not be clean`);
    assert.match(String(assessment.blockingReason), /_unknown$/);
  }
});

test("a failed legacy-media listing is unknown, not empty", async () => {
  const assessment = await assessCopyInventory(CLAIM, {
    db: stubDb({ counts: CLEAN, legacyError: { message: "purge_claim_lost" } }),
  });
  assert.equal(assessment.clean, false);
  assert.equal(assessment.blockingReason, "legacy_media_unknown");
});

test("an active hold is retained, and retained is never clean", async () => {
  for (const [table, reason] of [
    ["safety_media_holds", "safety_holds_retained"],
    ["copyright_use_restrictions", "copyright_holds_retained"],
    ["media_storage_fences", "open_fences_retained"],
  ]) {
    const assessment = await assessCopyInventory(CLAIM, { db: stubDb({ counts: { ...CLEAN, [table]: 1 } }) });
    assert.equal(assessment.clean, false, `${table} must block`);
    assert.equal(assessment.blockingReason, reason);
  }
});

test("legacy media rows are retained copies", async () => {
  const assessment = await assessCopyInventory(CLAIM, {
    db: stubDb({ counts: CLEAN, legacy: [{ id: "resource:1" }] }),
  });
  assert.equal(assessment.clean, false);
  assert.equal(assessment.blockingReason, "legacy_media_retained");
});

test("unknown outranks retained, so an operator is told the worse problem first", async () => {
  const assessment = await assessCopyInventory(CLAIM, {
    db: stubDb({ counts: { ...CLEAN, safety_media_holds: 1, media_storage_fences: { error: { code: "57014" } } } }),
  });
  assert.equal(assessment.blockingReason, "open_fences_unknown");
});
