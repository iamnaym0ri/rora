// The read filter and an anonymous viewer (the public share page `GET /s/verse-post/:n`, crawlers). content_reports'
// reporter_user_id is bigint, so a null viewer id there is 22P02 (logged on every share read since 2.2.19t). An
// anonymous viewer has filed no reports: the filter must not ask, and the answer must stay the same.
import { describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const reportQueries = [];
  const reports = new Set(); // "<reporter>:<subject_id>"
  class Query {
    constructor(table) { this.table = table; this.filters = {}; this.inValues = null; this.headCount = false; }
    select(_cols, opts) { if (opts?.head) this.headCount = true; return this; }
    eq(col, value) { this.filters[col] = value; return this; }
    in(_col, values) { this.inValues = values; return this; }
    neq() { return this; }
    is() { return this; }
    order() { return this; }
    limit() { return this; }
    maybeSingle() { return Promise.resolve({ data: null, error: null }); }
    result() {
      if (this.table !== "content_reports") return { data: [], error: null, count: 0 };
      const reporter = this.filters.reporter_user_id;
      reportQueries.push(reporter);
      // PostgREST: a null (or undefined) compared with a bigint column is not "none", it is 22P02.
      if (reporter == null || !/^\d+$/.test(String(reporter))) {
        return { data: null, count: null, error: { code: "22P02", message: "invalid input syntax for type bigint" } };
      }
      const ids = this.inValues || [this.filters.subject_id];
      const rows = ids.filter((id) => reports.has(`${reporter}:${id}`)).map((id) => ({ subject_id: String(id) }));
      return { data: rows, count: rows.length, error: null };
    }
    then(resolve, reject) { return Promise.resolve(this.result()).then(resolve, reject); }
  }
  return { reportQueries, reports, supabase: { from: vi.fn((table) => new Query(table)) } };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async (items) => items }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async (items) => items }));

const readFilter = await import("../moderationArch/moderation/readFilter.js");

const reset = () => { mocks.reportQueries.length = 0; mocks.reports.clear(); };

describe("read filter: anonymous viewers never query content_reports", () => {
  test.each([null, undefined])("filterContentList with viewer %s: no report query, item visible and reportable", async (viewer) => {
    reset();
    const out = await readFilter.filterContentList([{ id: 7, text: "public" }], { subjectType: "post", viewerUserId: viewer });
    expect(mocks.reportQueries).toEqual([]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 7, text: "public", _moderation: { moderationState: "visible", reportable: true } });
  });

  test("annotateContentPackets (feed packets) with no viewer: no report query", async () => {
    reset();
    const out = await readFilter.annotateContentPackets([{ content: { contentId: 7 }, meta: { authorUserId: 2 } }], { viewerUserId: null });
    expect(mocks.reportQueries).toEqual([]);
    expect(out).toHaveLength(1);
  });

  test("filterSingleItem with no viewer resolves instead of throwing 22P02", async () => {
    reset();
    const out = await readFilter.filterSingleItem({ id: 7, text: "public" }, { subjectType: "post", viewerUserId: null });
    expect(mocks.reportQueries).toEqual([]);
    expect(out).toMatchObject({ id: 7, _moderation: { reportable: true } });
  });

  test("a signed-in viewer is still asked, and a post they reported stays visible but not reportable", async () => {
    reset();
    mocks.reports.add("9:7");
    const list = await readFilter.filterContentList([{ id: 7 }, { id: 8 }], { subjectType: "post", viewerUserId: 9 });
    expect(mocks.reportQueries).toEqual([9]);
    expect(list.map((item) => [item.id, item._moderation.reportable])).toEqual([[7, false], [8, true]]);
    const single = await readFilter.filterSingleItem({ id: 7 }, { subjectType: "post", viewerUserId: "9" });
    expect(mocks.reportQueries).toEqual([9, "9"]);
    expect(single._moderation.reportable).toBe(false);
  });
});
