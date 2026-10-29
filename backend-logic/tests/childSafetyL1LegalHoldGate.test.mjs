// CHILD-SAFETY-L1: the account purge does not start while known-content match
// evidence about the account is under its legal hold, and an unreadable hold is
// treated as a hold (accountCleanupService.runCleanupPrerequisites). The
// database half (account_child_safety_hold_v1, evidence surviving the account)
// is proven in tests/childSafetyL1Evidence.pgproof.mjs.
import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ hold: { data: null, error: null }, steps: [], rpc: [], reads: [] }));
vi.mock("../roraArch/models/accountDeletionModel.js", () => ({ recordStep: async (...args) => state.steps.push(args) }));
vi.mock("../shared/logger.js", () => ({ logger: { warn() {}, error() {}, info() {} } }));
vi.mock("../mediaArch/cdnPurge.js", () => ({ PURGE_OUTCOME: { ACCEPTED: "accepted" }, purgeMediaReferences: async () => ({ outcome: "accepted" }) }));
vi.mock("../shared/db.js", () => ({ supabase: {
  rpc: async (name, args) => { state.rpc.push([name, args]); return name === "account_child_safety_hold_v1" ? state.hold : { data: null, error: { code: "P0001" } }; },
  from: (table) => { state.reads.push(table); const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) }; return q; },
} }));

const { runCleanupPrerequisites } = await import("../roraArch/services/accountCleanupService.js");
const claim = { id: 41, cleanup_user_id: 70, claim_token: "token" };
beforeEach(() => { state.steps = []; state.rpc = []; state.reads = []; });

test("a hold in force stops the purge before any other step and records child_safety_legal_hold", async () => {
  state.hold = { data: new Date(Date.now() + 300 * 86400000).toISOString(), error: null };
  await expect(runCleanupPrerequisites(claim)).rejects.toMatchObject({ code: "child_safety_legal_hold" });
  expect(state.rpc).toEqual([["account_child_safety_hold_v1", { p_user_id: 70 }]]);
  expect(state.steps).toEqual([[41, "token", "retained_copies", "child_safety_legal_hold"]]);
  expect(state.reads).toEqual([]);
});

test("an unreadable hold is a hold (fail closed): legal_hold_unverified", async () => {
  state.hold = { data: null, error: { code: "PGRST202", message: "function not found" } };
  await expect(runCleanupPrerequisites(claim)).rejects.toMatchObject({ code: "legal_hold_unverified" });
  expect(state.steps).toEqual([[41, "token", "retained_copies", "legal_hold_unverified"]]);
});

test("no hold: the existing gates run unchanged (the copy-review gate is next)", async () => {
  state.hold = { data: null, error: null };
  await expect(runCleanupPrerequisites(claim)).rejects.toMatchObject({ code: "copy_review_required" });
  expect(state.reads).toEqual(["account_copy_reviews"]);
  expect(state.steps).toEqual([[41, "token", "retained_copies", "copy_review_required"]]);
});
