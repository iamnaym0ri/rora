import { beforeEach, expect, test, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ filterComments: async rows => rows }));
vi.mock("../roraArch/models/blockModel.js", () => ({ getBidirectionalBlockedIds: async () => [] }));
import { nativeDiscussionOperation, createNativeDiscussionRow } from "../verseArch/recipes/discussionOperation.js";

const id = "1a253596-1627-4859-8a1b-223344556677";
const req = (recipe, body = {}, actor = 8) => ({ params: { id: "41", workId: "100" }, user: { id: actor },
  headers: { "idempotency-key": id }, body: { text: "Reply", operationId: id, ...body } });
let h, db;
beforeEach(() => {
  process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64");
  process.env.RORA_VERIFIER_KEY_TEST2 = Buffer.alloc(32, 8).toString("base64");
  h = { receipt: null, rows: [], rpcError: null, race: null, reads: [] };
  db = {
    from(table) {
      const filters = {};
      return {
        select() { return this; }, eq(k, v) { filters[k] = v; return this; },
        async maybeSingle() {
          h.reads.push({ table, filters });
          const rows = table === "client_operation_receipts" ? [h.receipt].filter(Boolean) : h.rows;
          const row = rows.find(r => Object.entries(filters).every(([k,v]) => String(r[k]) === String(v)));
          return { data: row ? { ...row } : null, error: null };
        },
      };
    },
    rpc: vi.fn(async (_name, args) => {
      if (h.race) { h.receipt = h.race.receipt; h.rows.push(h.race.row); }
      if (h.rpcError) return { data: null, error: h.rpcError };
      const row = { id: 90, user_id: args.p_actor_user_id, post_id: args.p_work_id,
        parent_comment_id: args.p_parent_comment_id, text: args.p_text, verse_subaccount_id: 18 };
      h.rows.push(row);
      if (args.p_operation_id) h.receipt = { user_id: args.p_actor_user_id, kind: "main_comment",
        operation_id: args.p_operation_id, request_hash: args.p_request_hash, result_id: row.id, created_at: new Date().toISOString() };
      return { data: row, error: null };
    }),
  };
});
async function create(operation, overrides = {}, deps = {}) {
  return createNativeDiscussionRow({ recipe: "reader", context: { verseId: 41, userId: 8 },
    work: { id: 100, metadata: {} }, text: "Reply", parentId: null, operation, ...overrides },
  { db, filter: async rows => rows.filter(r => !r.hidden), blockedIds: async () => [], ...deps });
}

test("legacy unkeyed calls retain native RPC; keyed create never falls back to it", async () => {
  expect(await nativeDiscussionOperation({ headers: {}, body: { text: "Reply" } }, "reader")).toBeNull();
  await create(null);
  expect(db.rpc.mock.calls[0][0]).toBe("create_reader_comment_v1");
  await create(await nativeDiscussionOperation(req(), "reader"));
  expect(db.rpc.mock.calls[1][0]).toBe("create_recipe_comment_reliable_v1");
});
test.each(["header-only", "body-only", "mismatch", "invalid"])("%s cannot silently opt out of operation identity", async type => {
  const request = req();
  if (type === "header-only") delete request.body.operationId;
  if (type === "body-only") request.headers = {};
  if (type === "mismatch") request.body.operationId = "6a253596-1627-4859-8a1b-223344556677";
  if (type === "invalid") request.headers["idempotency-key"] = request.body.operationId = "invalid";
  await expect(nativeDiscussionOperation(request, "reader")).rejects.toMatchObject({ code: "invalid_operation_identity", status: 400 });
  expect(db.rpc).not.toHaveBeenCalled();
});
test("a lost acknowledgment recovers the same comment without a second RPC", async () => {
  const operation = await nativeDiscussionOperation(req(), "reader");
  const first = await create(operation);
  const recovered = await create(operation);
  expect(recovered).toMatchObject({ id: first.id, post_id: 100, operationReplayed: true });
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
test.each(["text", "parent", "recipe", "work"])("changing %s conflicts with an existing operation", async field => {
  await create(await nativeDiscussionOperation(req(), "reader"));
  const request = req(); let recipe = "reader";
  if (field === "text") request.body.text = "Changed";
  if (field === "parent") request.body.parentId = 77;
  if (field === "recipe") recipe = "showcase_wall";
  if (field === "work") request.params.workId = "101";
  await expect(create(await nativeDiscussionOperation(request, recipe))).rejects.toMatchObject({ code: "idempotency_conflict", status: 409 });
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
test("receipt fingerprints still verify after active verifier-key rotation", async () => {
  await create(await nativeDiscussionOperation(req(), "reader"));
  process.env.RORA_VERIFIER_KEY_ACTIVE = "test2";
  const replay = await create(await nativeDiscussionOperation(req(), "reader"));
  expect(replay.operationReplayed).toBe(true);
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
test("same UUID in another account cannot recover the first account's row", async () => {
  await create(await nativeDiscussionOperation(req(), "reader"));
  const other = await nativeDiscussionOperation(req("reader", {}, 9), "reader");
  await create(other, { context: { verseId: 41, userId: 9 } });
  expect(db.rpc).toHaveBeenCalledTimes(2);
  expect(h.reads.some(r => r.table === "client_operation_receipts" && r.filters.user_id === 9)).toBe(true);
});
test("concurrent unique conflict reconciles the winner's original result", async () => {
  const op = await nativeDiscussionOperation(req(), "reader");
  const row = { id: 91, user_id: 8, post_id: 100, parent_comment_id: null, text: "Reply" };
  h.race = { row, receipt: { user_id: 8, kind: "main_comment", operation_id: id,
    request_hash: op.requestHash, result_id: 91, created_at: new Date().toISOString() } };
  h.rpcError = { code: "23505" };
  expect(await create(op)).toMatchObject({ id: 91, operationReplayed: true });
});
test.each(["deleted", "held", "wrong-work", "expired"])("%s receipt never creates another comment", async state => {
  const op = await nativeDiscussionOperation(req(), "reader");
  await create(op);
  if (state === "deleted") h.rows = [];
  if (state === "held") h.rows[0].hidden = true;
  if (state === "wrong-work") h.rows[0].post_id = 200;
  if (state === "expired") h.receipt.created_at = "2000-01-01T00:00:00Z";
  await expect(create(op)).rejects.toMatchObject({ status: 410 });
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
test.each(["foreign", "nested", "hidden", "notice", "blocked", "deleted"])("%s parent is refused before mutation", async state => {
  const parent = { id: 75, post_id: 100, parent_comment_id: null, user_id: 9 };
  h.rows = [parent];
  if (state === "foreign") parent.post_id = 101;
  if (state === "nested") parent.parent_comment_id = 74;
  if (state === "hidden") parent.hidden = true;
  if (state === "notice") parent._moderation = { moderationState: "removed" };
  if (state === "deleted") h.rows = [];
  await expect(create(null, { parentId: 75 }, { blockedIds: async () => state === "blocked" ? [9] : [] }))
    .rejects.toMatchObject({ code: "comment_not_found", httpStatus: 404 });
  expect(db.rpc).not.toHaveBeenCalled();
});
test("a visible same-work root receives a canonical reply", async () => {
  h.rows = [{ id: 75, post_id: 100, parent_comment_id: null, user_id: 9 }];
  expect(await create(null, { parentId: 75 })).toMatchObject({ parent_comment_id: 75, post_id: 100 });
});
test("a disabled work cannot create, while an already committed row remains recoverable", async () => {
  const disabled = { work: { id: 100, metadata: { allowComments: false } } };
  const op = await nativeDiscussionOperation(req(), "reader");
  await expect(create(op, disabled)).rejects.toMatchObject({ httpStatus: 403 });
  await create(op);
  expect((await create(op, disabled)).operationReplayed).toBe(true);
});
test.each([["PGRST202", 503], ["42P01", 503], ["P0002", 404], ["23503", 404], ["22023", 400]])("SQL %s maps to %s without unsafe fallback", async (code, status) => {
  h.rpcError = { code };
  await expect(create(await nativeDiscussionOperation(req(), "reader"))).rejects.toMatchObject({ httpStatus: status });
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
