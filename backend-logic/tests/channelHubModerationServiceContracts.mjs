import assert from "node:assert/strict";
// Migration #4 (iMac SR-EE2-02): report decisions go through one database function.
import { withReportDecisionRpc } from "./helpers/reportDecisionRpc.mjs";

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const {
  ensureTargetBelongsToVerse,
  createReport,
  patchReport,
} = await import("../verseArch/services/verseModerationService.js");

function eqValue(ops, column) {
  const op = ops.find((x) => x.op === "eq" && x.column === column);
  return op ? op.value : undefined;
}

function makeDb(handler) {
  const calls = [];
  class Query {
    constructor(table) {
      this.table = table;
      this.ops = [];
    }
    select(columns) {
      this.ops.push({ op: "select", columns });
      return this;
    }
    insert(row) {
      this.ops.push({ op: "insert", row });
      return this;
    }
    update(row) {
      this.ops.push({ op: "update", row });
      return this;
    }
    delete() {
      this.ops.push({ op: "delete" });
      return this;
    }
    eq(column, value) {
      this.ops.push({ op: "eq", column, value });
      return this;
    }
    maybeSingle() {
      const call = { table: this.table, ops: this.ops, terminal: "maybeSingle" };
      calls.push(call);
      return Promise.resolve(handler(call));
    }
    then(resolve, reject) {
      const call = { table: this.table, ops: this.ops, terminal: "then" };
      calls.push(call);
      return Promise.resolve(handler(call)).then(resolve, reject);
    }
  }
  return withReportDecisionRpc({
    calls,
    from(table) {
      return new Query(table);
    },
  });
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`not ok - ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

await test("message target validates string/uuid ids through verse binding", async () => {
  const db = makeDb(({ table, ops }) => {
    if (table === "verse_chat_messages") {
      return {
        data: { id: "msg-uuid-1", verse_id: 9, channel_id: 21, room_id: 31 },
        error: null,
      };
    }
    if (table === "verse_chat_channels") {
      return { data: { id: 21, verse_id: 9, room_id: 31 }, error: null };
    }
    throw new Error(`unexpected table ${table} ${JSON.stringify(ops)}`);
  });

  const result = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "message",
    messageId: "msg-uuid-1",
    db,
  });

  assert.equal(result.ok, true);
  const messageLookup = db.calls.find((c) => c.table === "verse_chat_messages");
  assert.equal(eqValue(messageLookup.ops, "id"), "msg-uuid-1");
});

await test("message target rejects cross-verse rows through channel binding", async () => {
  const db = makeDb(({ table }) => {
    if (table === "verse_chat_messages") {
      return { data: { id: "msg-1", channel_id: 21, room_id: 31 }, error: null };
    }
    if (table === "verse_chat_channels") {
      return { data: { id: 21, verse_id: 10, room_id: 31 }, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "message",
    messageId: "msg-1",
    db,
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, 403);
  assert.equal(db.calls.some((c) => c.table === "verse_chat_channels"), true);
});

await test("message target rejects rows with no verse/channel/room binding", async () => {
  const db = makeDb(({ table }) => {
    if (table === "verse_chat_messages") {
      return { data: { id: "orphan", verse_id: null, channel_id: null, room_id: null }, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "message",
    messageId: "orphan",
    db,
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, 403);
});

await test("user target accepts active members and owners only", async () => {
  const db = makeDb(({ table }) => {
    if (table === "verse_memberships") return { data: null, error: null };
    if (table === "verses") return { data: { verse_id: 9, owner_user_id: 44 }, error: null };
    throw new Error(`unexpected table ${table}`);
  });

  const owner = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "user",
    reportedUserId: 44,
    db,
  });
  const outsider = await ensureTargetBelongsToVerse({
    verseId: 9,
    targetType: "user",
    reportedUserId: 45,
    db,
  });

  assert.equal(owner.ok, true);
  assert.equal(outsider.ok, false);
  assert.equal(outsider.code, 403);
});

await test("createReport records checked action and audit for created reports", async () => {
  const auditEvents = [];
  const db = makeDb(({ table, ops }) => {
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "insert")) {
      const row = ops.find((x) => x.op === "insert").row;
      return { data: { id: 101, ...row }, error: null };
    }
    if (table === "verse_moderation_actions" && ops.some((x) => x.op === "insert")) {
      const row = ops.find((x) => x.op === "insert").row;
      assert.equal(row.action, "created");
      return { data: { id: 1001 }, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await createReport({
    verseId: 9,
    reporterUserId: 77,
    body: { target_type: "verse", reason: "spam" },
    db,
    auditRecorder: async (event) => {
      auditEvents.push(event);
      return { recorded: true, available: true, id: 5001 };
    },
  });

  assert.equal(result.ok, true);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].eventType, "moderation.report.created");
  assert.equal(auditEvents[0].metadata.action_id, 1001);
});

await test("createReport cleans up the report row when action recording fails", async () => {
  let deletedReport = false;
  const db = makeDb(({ table, ops, terminal }) => {
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "insert")) {
      return { data: { id: 202, verse_id: 9 }, error: null };
    }
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "delete")) {
      deletedReport = eqValue(ops, "id") === 202 && terminal === "then";
      return { error: null };
    }
    if (table === "verse_moderation_actions") {
      return { data: null, error: { message: "action insert failed" } };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await createReport({
    verseId: 9,
    reporterUserId: 77,
    body: { target_type: "verse", reason: "spam" },
    db,
    auditRecorder: async () => {
      throw new Error("audit should not run after action failure");
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, 500);
  assert.equal(deletedReport, true);
});

await test("patchReport emits audit for status_changed reviewing transition", async () => {
  const auditEvents = [];
  const db = makeDb(({ table, ops }) => {
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "select")) {
      return {
        data: {
          id: 303,
          verse_id: 9,
          status: "open",
          target_type: "message",
          reason: "spam",
          severity: "normal",
        },
        error: null,
      };
    }
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "update")) {
      return {
        data: {
          id: 303,
          verse_id: 9,
          status: "reviewing",
          target_type: "message",
          reason: "spam",
          severity: "normal",
        },
        error: null,
      };
    }
    if (table === "verse_moderation_actions") {
      const row = ops.find((x) => x.op === "insert").row;
      assert.equal(row.action, "status_changed");
      assert.equal(row.from_status, "open");
      assert.equal(row.to_status, "reviewing");
      return { data: { id: 3001 }, error: null };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await patchReport({
    verseId: 9,
    reportId: 303,
    actorUserId: 77,
    isOwner: false,
    body: { status: "reviewing" },
    db,
    auditRecorder: async (event) => {
      auditEvents.push(event);
      return { recorded: true, available: true, id: 5002 };
    },
  });

  assert.equal(result.ok, true);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0].eventType, "moderation.report.status_changed");
  assert.equal(auditEvents[0].metadata.action, "status_changed");
});

await test("patchReport rolls back report update when action recording fails", async () => {
  let rollbackStatus = null;
  const db = makeDb(({ table, ops, terminal }) => {
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "select")) {
      return {
        data: {
          id: 404,
          verse_id: 9,
          status: "open",
          resolution_note: null,
          resolved_at: null,
          resolved_by: null,
        },
        error: null,
      };
    }
    if (table === "verse_moderation_reports" && ops.some((x) => x.op === "update")) {
      const row = ops.find((x) => x.op === "update").row;
      if (terminal === "then") {
        rollbackStatus = row.status;
        return { error: null };
      }
      return { data: { id: 404, verse_id: 9, status: "reviewing" }, error: null };
    }
    if (table === "verse_moderation_actions") {
      return { data: null, error: { message: "action insert failed" } };
    }
    throw new Error(`unexpected table ${table}`);
  });

  const result = await patchReport({
    verseId: 9,
    reportId: 404,
    actorUserId: 77,
    isOwner: false,
    body: { status: "reviewing" },
    db,
    auditRecorder: async () => {
      throw new Error("audit should not run after action failure");
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, 500);
  assert.equal(rollbackStatus, "open");
});

if (process.exitCode) process.exit(process.exitCode);
console.log("Channel Hub moderation service contracts passed.");
