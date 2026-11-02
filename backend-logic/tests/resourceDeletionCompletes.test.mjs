// PLATFORM-SWEEP release 2.2.3: the code half of PS-FUNC-API-070 (a deleted resource's cleanup names its failing step,
// codes only, and finishes once the row scrub passes) and of PS-FUNC-ADMIN-069 (a pure files hold is "checking" in
// the owner, moderator and portal views). The database half is tests/resourceDeletionCompletes.pgproof.mjs (migration
// 29: the live CHECK, the settle trigger, the backfill, the rollback), pinned into CI below.
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

const warn = vi.fn();
vi.mock("../shared/logger.js", () => ({ logger: { warn: (...a) => warn(...a), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const { RESOURCE_CLEANUP_STEPS, cleanupStepError, resourceCleanupPatch } = await import("../verseArch/resources/resourceCleanupPatch.js");
const { runMediaRemovalTask } = await import("../mediaArch/mediaInvalidation.js");
const service = await import("../verseArch/resources/verseResourceService.js");
const { holdStageOf, AUTOMATED_HOLD_REASONS, FILE_CHECK_HOLD_REASONS } = await import("../moderationArch/moderation/publicationGate.js");
const { admissionStageOf } = await import("../../rora-admin-portal/src/lib/mediaSafety.js");

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const RESOURCE = "4b2756c0-a178-5375-88db-97596f84b2bf";

// A minimal PostgREST-shaped double: verse_resources select / update, verse_resource_links delete, rpc.
function fakeDb({ row, updateError = null, linkError = null, checkpoint = true, rpcLog = [] } = {}) {
  const state = { row: row ? { ...row } : null, updates: [] };
  const chain = (result) => {
    const c = { eq: () => c, select: () => c, maybeSingle: async () => result(), then: (ok, ko) => Promise.resolve(result()).then(ok, ko) };
    return c;
  };
  return {
    state,
    rpc: async (name, args) => {
      rpcLog.push(name);
      if (name === "media_removal_checkpoint_v1") return { data: checkpoint, error: null };
      if (name === "claim_media_removal_v1") return { data: [{ kind: "resource", entity_id: RESOURCE, claim_token: "t" }], error: null };
      return { data: true, error: null };
    },
    from: (table) => ({
      select: () => chain(() => ({ data: state.row, error: null })),
      update: (patch) => chain(() => {
        state.updates.push(patch);
        if (updateError) return { data: null, error: updateError };
        state.row = { ...state.row, ...patch };
        return { data: state.row, error: null };
      }),
      delete: () => chain(() => (linkError ? { data: null, error: linkError } : { data: [], error: null })),
      table,
    }),
  };
}
const deletedFile = { id: RESOURCE, verse_id: 313, status: "deleted", resource_type: "image", storage_bucket: "rora-media",
  storage_object_key: "verse/313/resources/x.png", metadata: { cleanupStatus: "pending" } };

beforeEach(() => {
  warn.mockReset();
  service.__deps.deleteResourceObject = async () => ({ ok: true, removed: 1, disposition: "removed" });
});

describe("PS-FUNC-API-070: the removal names its step, codes only, and finishes when the scrub passes", () => {
  test("the scrub is the one shared patch: no content, no storage pointer, the cleanup record", () => {
    expect(resourceCleanupPatch("removed")).toEqual({
      title: "[deleted]", description: null, url: null, storage_bucket: null, storage_object_key: null,
      storage_public_url: null, mime_type: null, size_bytes: null,
      original_filename: null, checksum: null, metadata: { cleanupStatus: "complete", bytesDisposition: "removed" },
    });
    // 2.2.4 (070): storage_access_mode is NOT NULL live; the scrub keeps it (never nulls a NOT NULL column).
    expect(Object.prototype.hasOwnProperty.call(resourceCleanupPatch("removed"), "storage_access_mode")).toBe(false);
    expect(read("../verseArch/resources/verseResourceService.js")).toMatch(/patch: resourceCleanupPatch\(bytesDisposition\)/);
  });

  test("a step error carries the step and a SQLSTATE only, never the cause's message", () => {
    const e = cleanupStepError(RESOURCE_CLEANUP_STEPS.ROW, { code: "23514", message: "violates check constraint \"verse_resources_content_chk\" for title secret" });
    expect(e).toMatchObject({ step: "resource_row_scrub_failed", pgCode: "23514" });
    expect(JSON.stringify({ ...e })).not.toMatch(/secret|violates/);
    expect(cleanupStepError(RESOURCE_CLEANUP_STEPS.ROW, { code: "not a sqlstate" })).not.toHaveProperty("pgCode");
  });

  test("REPRODUCED (live 070): the scrub refused by the CHECK -> retry with step resource_row_scrub_failed / 23514; bytes and links went first", async () => {
    const db = fakeDb({ row: deletedFile, updateError: { code: "23514", message: "new row violates check constraint" } });
    const removedBytes = vi.fn(async () => ({ ok: true, removed: 1, disposition: "removed" }));
    service.__deps.deleteResourceObject = removedBytes;
    const out = await runMediaRemovalTask({ kind: "resource", id: RESOURCE, db, handlers: { resource: service.completeResourceMediaRemoval } });
    expect(out).toEqual({ completed: false, code: "media_cleanup_failed", step: "resource_row_scrub_failed", pgCode: "23514" });
    expect(removedBytes).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith({ kind: "resource", code: "media_cleanup_failed", step: "resource_row_scrub_failed", pgCode: "23514" }, "Media cleanup will retry");
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/violates|verse\/313/);
  });

  test("after migration 29 (the scrub passes) the same step completes; a second run repeats safely", async () => {
    const db = fakeDb({ row: deletedFile });
    const out = await runMediaRemovalTask({ kind: "resource", id: RESOURCE, db, handlers: { resource: service.completeResourceMediaRemoval } });
    expect(out).toEqual({ completed: true, code: null });
    expect(db.state.row).toMatchObject({ storage_object_key: null, title: "[deleted]", metadata: { cleanupStatus: "complete", bytesDisposition: "removed" } });
    expect(warn).not.toHaveBeenCalled();
    const again = await runMediaRemovalTask({ kind: "resource", id: RESOURCE, db, handlers: { resource: service.completeResourceMediaRemoval } });
    expect(again.completed).toBe(true);
  });

  test("each other step reports its own code: state, bytes, links; purge pending keeps its code", async () => {
    const cases = [
      [{ row: { ...deletedFile, status: "active" } }, null, "resource_state_invalid"],
      [{ row: deletedFile }, async () => ({ ok: false }), "resource_bytes_remain"],
      [{ row: deletedFile, linkError: { code: "42501", message: "x" } }, null, "resource_links_remain"],
    ];
    for (const [opts, bytes, step] of cases) {
      if (bytes) service.__deps.deleteResourceObject = bytes;
      const out = await runMediaRemovalTask({ kind: "resource", id: RESOURCE, db: fakeDb(opts), handlers: { resource: service.completeResourceMediaRemoval } });
      expect(out).toMatchObject({ completed: false, code: "media_cleanup_failed", step });
      service.__deps.deleteResourceObject = async () => ({ ok: true, removed: 1, disposition: "removed" });
    }
    const pending = await runMediaRemovalTask({ kind: "resource", id: RESOURCE, db: fakeDb({ row: deletedFile, checkpoint: false }),
      handlers: { resource: service.completeResourceMediaRemoval } });
    expect(pending).toEqual({ completed: false, code: "media_purge_pending" });
  });

  test("CI runs the database proof", () => {
    expect(read("../../.github/workflows/backend-suites.yml")).toMatch(/tests\/resourceDeletionCompletes\.pgproof\.mjs/);
    expect(read("../../.github/workflows/backend-suites.yml")).toMatch(/tests\/roomMediaSeatBinding\.pgproof\.mjs/);
  });
});

describe("PS-FUNC-ADMIN-069: a pure files hold is checking for the owner, the moderator and the portal", () => {
  const files = { hold: true, holdReason: "awaiting_attached_file", reasonCodes: [] };
  test("server stage: automated; a code or a gate error still means a person", () => {
    expect(holdStageOf(files)).toBe("automated");
    expect(holdStageOf({ ...files, reasonCodes: ["spam"] })).toBe("human");
    expect(holdStageOf({ ...files, operationalError: "gate_error" })).toBe("human");
    expect(FILE_CHECK_HOLD_REASONS).toEqual(["awaiting_attached_file"]);
    expect(AUTOMATED_HOLD_REASONS).not.toContain("awaiting_attached_file");
  });
  test("portal stage agrees: checking, and the queue labels the reason", () => {
    expect(admissionStageOf({ visibility_state: "soft_hidden", metadata: { publicationGate: files } })).toBe("checking");
    expect(admissionStageOf({ visibility_state: "soft_hidden", metadata: { publicationGate: { ...files, reasonCodes: ["spam"] } } })).toBe("awaiting_review");
    expect(admissionStageOf({ visibility_state: "quarantined", metadata: { publicationGate: files } })).toBe("awaiting_review");
    expect(read("../../rora-admin-portal/src/screens/QueueScreen.jsx")).toMatch(/awaiting_attached_file: "Waiting for its attached file check"/);
  });
});
