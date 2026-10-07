// Media safety (MSG) M05.2 — delivery order on the API side. since-mode pages
// (visible_at, id) and emits nextSince from visible_at; before-mode keeps
// (created_at, id); a client-built created_at|id cursor still works; payloads
// carry visibleAt; held rows are never a recipient's unread; an old schema
// falls back to created_at. Run: REDIS_URL= npx vitest run tests/msgMediaSafetyPaging.test.mjs
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ queries: [], rows: [], participants: [] }));

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/db.js", () => {
  const from = (table) => {
    const record = { table, ops: [] };
    h.queries.push(record);
    const chain = new Proxy({}, {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve, reject) => {
            let data = [];
            if (table === "main_message_threads") data = { id: 2, kind: "dm", title: null, meta: {} };
            else if (table === "main_message_participants") {
              const single = record.ops.some(([op]) => op === "maybeSingle");
              data = single ? h.participants[0] : h.participants;
            } else if (table === "main_messages") data = h.rows;
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          };
        }
        return (...args) => { record.ops.push([prop, ...args]); return chain; };
      },
    });
    return chain;
  };
  return { supabase: { from, rpc: () => ({ then: (r) => Promise.resolve({ data: [], error: null }).then(r) }) } };
});

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const caps = await import("../shared/schemaCapabilities.js");
const model = await import("../roraArch/models/messagingModel.js");

const messageQuery = () => h.queries.filter((q) => q.table === "main_messages").at(-1);
const row = (id, created, visible, meta = {}) => ({ id, thread_id: 2, sender_id: 30, body: `m${id}`, meta, attachments: [], created_at: created, edited_at: null, ...(visible === undefined ? {} : { visible_at: visible }) });
const envelope = { mediaAdmission: { admissionId: "a1", state: "checking" } };
const deliveryOrder = [["order", "visible_at", { ascending: true, nullsFirst: true }], ["order", "created_at", { ascending: true }], ["order", "id", { ascending: true }]];

beforeEach(() => {
  h.queries.length = 0;
  h.participants = [{ thread_id: 2, user_id: 28, last_read_at: "2026-10-06T10:00:00.000000+00:00", role: null }, { thread_id: 2, user_id: 30, last_read_at: null }];
  caps.__setSchemaCapability(null);
  caps.__setSchemaCapability(caps.CAPABILITY_KEYS.mainVisibleAt, true);
});

describe("since-mode follows delivery order", () => {
  it("orders and filters by visible_at, excludes held rows, and emits nextSince from visible_at", async () => {
    // Message 41 was created at 10:00:01 but released at 10:00:09 — after 42.
    h.rows = [row(42, "2026-10-06T10:00:05.000000+00:00", "2026-10-06T10:00:05.000000+00:00"), row(41, "2026-10-06T10:00:01.000000+00:00", "2026-10-06T10:00:09.000000+00:00")];
    const page = await model.getThreadForUser(28, 2, { since: "2026-10-06T10:00:00.000000+00:00|40", limit: 10 });
    const ops = messageQuery().ops;
    expect(ops).toContainEqual(["select", expect.stringContaining("visible_at")]);
    expect(ops.filter(([op]) => op === "order")).toEqual(deliveryOrder);
    // One OR: delivered after the cursor, or (pre-column NULL without an
    // envelope) created after it. A held row (NULL + envelope) never matches.
    expect(ops).toContainEqual(["or", [
      'visible_at.gt."2026-10-06T10:00:00.000000+00:00"',
      'and(visible_at.eq."2026-10-06T10:00:00.000000+00:00",id.gt.40)',
      'and(visible_at.is.null,meta->mediaAdmission->>admissionId.is.null,created_at.gt."2026-10-06T10:00:00.000000+00:00")',
      'and(visible_at.is.null,meta->mediaAdmission->>admissionId.is.null,created_at.eq."2026-10-06T10:00:00.000000+00:00",id.gt.40)',
    ].join(",")]);
    expect(page.pagination.nextSince).toBe("2026-10-06T10:00:09.000000+00:00|41");
    expect(page.messages.map((m) => [m.id, m.createdAt, m.visibleAt])).toEqual([
      [42, "2026-10-06T10:00:05.000000+00:00", "2026-10-06T10:00:05.000000+00:00"],
      [41, "2026-10-06T10:00:01.000000+00:00", "2026-10-06T10:00:09.000000+00:00"],
    ]);
  });

  it("a client-built created_at|id cursor is accepted (unheld rows have visible_at = created_at)", async () => {
    h.rows = [];
    await model.getThreadForUser(28, 2, { since: "2026-10-06T10:00:05.000000+00:00|42" });
    expect(messageQuery().ops.find(([op]) => op === "or")[1]).toMatch(/^visible_at\.gt\."2026-10-06T10:00:05\.000000\+00:00",and\(visible_at\.eq\."2026-10-06T10:00:05\.000000\+00:00",id\.gt\.42\)/);
  });
});

describe("before-mode (history) is unchanged", () => {
  it("orders by created_at, cursors on created_at, and still shows the owner's held row with visibleAt null", async () => {
    h.rows = [row(43, "2026-10-06T10:00:07.000000+00:00", null, envelope), row(42, "2026-10-06T10:00:05.000000+00:00", "2026-10-06T10:00:05.000000+00:00")];
    const page = await model.getThreadForUser(28, 2, { before: "2026-10-06T11:00:00.000000+00:00|99", limit: 1 });
    const ops = messageQuery().ops;
    expect(ops).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(ops).toContainEqual(["or", 'created_at.lt."2026-10-06T11:00:00.000000+00:00",and(created_at.eq."2026-10-06T11:00:00.000000+00:00",id.lt.99)']);
    expect(ops.some(([op, column]) => op === "not" && column === "visible_at")).toBe(false);
    expect(page.pagination.nextBefore).toBe("2026-10-06T10:00:07.000000+00:00|43");
    expect(page.messages[0].visibleAt).toBeNull();
  });
});

describe("unread and fallback", () => {
  it("a held last message is not unread; a released one counts from its release", async () => {
    h.rows = [row(43, "2026-10-06T09:00:00.000000+00:00", null, envelope)];
    const held = await model.getThreadForUser(28, 2, { since: "2026-10-06T08:00:00Z|1" });
    expect(held.thread.unreadCount).toBe(0);
    // A pre-column row (NULL, no envelope) is delivered since its creation.
    h.rows = [row(44, "2026-10-06T11:00:00.000000+00:00", null)];
    const legacy = await model.getThreadForUser(28, 2, { since: "2026-10-06T08:00:00Z|1" });
    expect(legacy.messages[0].visibleAt).toBe("2026-10-06T11:00:00.000000+00:00");
    expect(legacy.thread.unreadCount).toBe(1);
    h.rows = [row(43, "2026-10-06T09:00:00.000000+00:00", "2026-10-06T10:30:00.000000+00:00")];
    const released = await model.getThreadForUser(28, 2, { since: "2026-10-06T08:00:00Z|1" });
    expect(released.thread.unreadCount).toBe(1); // created before the read mark, delivered after it
  });

  it("without the column (old schema) everything is created_at, with no visible_at in any query", async () => {
    caps.__setSchemaCapability(caps.CAPABILITY_KEYS.mainVisibleAt, false);
    h.rows = [row(42, "2026-10-06T10:00:05.000000+00:00")];
    const page = await model.getThreadForUser(28, 2, { since: "2026-10-06T10:00:00.000000+00:00|40" });
    const ops = messageQuery().ops;
    expect(JSON.stringify(ops)).not.toContain("visible_at");
    expect(ops).toContainEqual(["order", "created_at", { ascending: true }]);
    expect(page.pagination.nextSince).toBe("2026-10-06T10:00:05.000000+00:00|42");
    expect(page.messages[0].visibleAt).toBe("2026-10-06T10:00:05.000000+00:00");
  });
});
