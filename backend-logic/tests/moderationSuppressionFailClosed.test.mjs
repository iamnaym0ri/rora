import { describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class FailedQuery {
    select() { return this; }
    eq() { return this; }
    in() { return this; }
    neq() { return this; }
    maybeSingle() { return Promise.resolve({ data: null, error: new Error("moderation store offline") }); }
    then(resolve, reject) {
      return Promise.resolve({ data: null, error: new Error("moderation store offline") }).then(resolve, reject);
    }
  }
  return { supabase: { from: vi.fn(() => new FailedQuery()) } };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
// This suite exercises moderation-store failures after the independent
// contact/lifecycle filters. Their RPCs are not part of FailedQuery.
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async (items) => items }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async (items) => items }));

const repository = await import("../moderationArch/moderation/repository.js");
const readFilter = await import("../moderationArch/moderation/readFilter.js");

describe("moderation suppression lookup failures", () => {
  test("repository never converts an unavailable suppression read into an empty set/map", async () => {
    await expect(repository.getNonVisibleSubjectIds("post", ["1"])).rejects.toMatchObject({
      code: "moderation_state_unavailable",
      status: 503,
    });
    await expect(repository.getSubjectModerationMap("post", ["1"])).rejects.toMatchObject({
      code: "moderation_state_unavailable",
      status: 503,
    });
  });

  test("batch list and feed packet filters withhold content on lookup failure", async () => {
    await expect(readFilter.filterContentList(
      [{ id: 1, text: "must not leak" }],
      { subjectType: "post", viewerUserId: 9 },
    )).resolves.toEqual([]);

    await expect(readFilter.annotateContentPackets(
      [{ content: { contentId: 1, body: "must not leak" }, meta: { authorUserId: 2 } }],
      { viewerUserId: 9 },
    )).resolves.toEqual([]);
  });

  test("counts opt in to an availability error instead of interpreting suppression failure as absence", async () => {
    await expect(readFilter.filterContentList([{ id: 1 }], {
      subjectType: "post", viewerUserId: 9, failOnUnavailable: true,
    })).rejects.toMatchObject({ code: "moderation_state_unavailable", status: 503 });
  });

  test("single-item reads return an availability error instead of unmoderated content", async () => {
    await expect(readFilter.filterSingleItem(
      { id: 1, text: "must not leak" },
      { subjectType: "post", viewerUserId: 9 },
    )).rejects.toMatchObject({ code: "moderation_state_unavailable", status: 503 });
  });
});
