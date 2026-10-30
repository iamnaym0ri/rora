// #238 (android #1383): the parent-link event log pages on a keyset cursor over
// (created_at, id), newest first. Events written in one transaction share now(),
// so the old timestamp-only cursor skipped the rest of a tie group at a page
// boundary. Fixture rows only; `maxRows` models PostgREST's db-max-rows.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/parentLinkEventsCursor.test.mjs
import { describe, expect, test, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, fatal() {} } }));
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const svc = await import("../roraArch/services/parentLinkService.js");

const LINK = "11111111-1111-4111-8111-111111111111";
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T_NEW = "2026-10-30T12:00:05.000002+00:00", T_TIE = "2026-10-30T12:00:04.123456+00:00", T_OLD = "2026-10-30T12:00:01.000001+00:00";
// Two newer events, a 9-event group written in one transaction (one instant), and three older ones.
const EVENTS = [
  ...[1, 2].map((n) => ({ id: id(100 + n), link_id: LINK, kind: "controls_changed", actor_role: "parent", detail: {}, created_at: T_NEW })),
  ...[3, 9, 1, 7, 5, 2, 8, 4, 6].map((n) => ({ id: id(n), link_id: LINK, kind: "data_reviewed", actor_role: "parent", detail: { n }, created_at: T_TIE })),
  ...[1, 2, 3].map((n) => ({ id: id(200 + n), link_id: LINK, kind: "invited", actor_role: "teen", detail: {}, created_at: T_OLD })),
];
// The total order the log promises: created_at desc, then id desc.
const ORDER = [...EVENTS].sort((a, b) => (a.created_at === b.created_at ? (a.id < b.id ? 1 : -1) : (a.created_at < b.created_at ? 1 : -1))).map((e) => e.id);
const store = (maxRows = null) => createMemoryTables({
  parent_links: [{ id: LINK, teen_user_id: 1, parent_user_id: 2, state: "active" }],
  parent_link_events: EVENTS.map((e) => ({ ...e })),
}, { maxRows });

async function readAll(db, limit, userId = 1) {
  const pages = [];
  let cursor = null;
  do {
    const page = await svc.readEvents({ userId, linkId: LINK, cursor, limit }, { db });
    pages.push(page.events.map((e) => e.id));
    cursor = page.nextCursor;
  } while (cursor);
  return pages;
}

describe("parent-link event log keyset cursor (#238)", () => {
  test("pages of 4 across a 9-event instant: every event exactly once, in (created_at, id) order; the tie group splits across pages without a skip", async () => {
    const pages = await readAll(store().client, 4);
    expect(pages.map((p) => p.length)).toEqual([4, 4, 4, 2]);
    expect(pages.flat()).toEqual(ORDER);
  });

  test("a row cap below the page (3 rows for a page of 4) ends no read early, for either side", async () => {
    for (const userId of [1, 2]) {
      const pages = await readAll(store(3).client, 4, userId);
      expect(pages.map((p) => p.length)).toEqual([4, 4, 4, 2]);
      expect(pages.flat()).toEqual(ORDER);
    }
  });

  test("an exact multiple of the page has no empty last page (the probe finds nothing older); page size 1 walks the tie group one by one", async () => {
    const s = store();
    s.tables.parent_link_events = s.tables.parent_link_events.filter((e) => e.created_at !== T_NEW);
    expect((await readAll(s.client, 4)).map((p) => p.length)).toEqual([4, 4, 4]);
    expect((await readAll(store(1).client, 1)).flat()).toEqual(ORDER);
  });

  test("an event added in the instant AFTER a page was read is not repeated or skipped by the cursor; the old timestamp-only cursor and malformed cursors are 400", async () => {
    const s = store();
    const first = await svc.readEvents({ userId: 1, linkId: LINK, limit: 4 }, { db: s.client });
    s.tables.parent_link_events.push({ id: id(500), link_id: LINK, kind: "ended", actor_role: "teen", detail: {}, created_at: "2026-10-30T12:00:09+00:00" });
    const rest = [];
    for (let cursor = first.nextCursor; cursor;) {
      const page = await svc.readEvents({ userId: 1, linkId: LINK, cursor, limit: 4 }, { db: s.client });
      rest.push(...page.events.map((e) => e.id)); cursor = page.nextCursor;
    }
    expect([...first.events.map((e) => e.id), ...rest]).toEqual(ORDER);
    const legacy = Buffer.from(T_TIE, "utf8").toString("base64url");
    for (const cursor of [legacy, "%%%", Buffer.from(JSON.stringify({ v: 1, t: T_TIE, i: "x" })).toString("base64url"), Buffer.from(JSON.stringify({ v: 2, t: T_TIE, i: id(1) })).toString("base64url")]) {
      await expect(svc.readEvents({ userId: 1, linkId: LINK, cursor, limit: 4 }, { db: s.client })).rejects.toMatchObject({ status: 400, code: "invalid_parent_link_request" });
    }
    await expect(svc.readEvents({ userId: 9, linkId: LINK, limit: 4 }, { db: s.client })).rejects.toMatchObject({ status: 404, code: "parent_link_not_found" });
  });
});
