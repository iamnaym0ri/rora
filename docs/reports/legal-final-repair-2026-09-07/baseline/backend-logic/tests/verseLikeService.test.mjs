import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  recordEventSafe: vi.fn(),
  incrementVerseLikeCount: vi.fn(),
  decrementVerseLikeCount: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock("../shared/db.js", () => ({
  supabase: { from: mocks.from },
}));

vi.mock("../roraArch/contracts/verseMetadataRegistry.js", () => ({
  incrementVerseLikeCount: mocks.incrementVerseLikeCount,
  decrementVerseLikeCount: mocks.decrementVerseLikeCount,
}));

vi.mock("../roraArch/services/verseEventService.js", () => ({
  recordEventSafe: mocks.recordEventSafe,
}));

vi.mock("../shared/logger.js", () => ({
  logger: { error: mocks.loggerError },
}));

const { getUserVerseLikes } = await import("../roraArch/services/verseLikeService.js");

function orderedQuery(result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => Promise.resolve(result)),
  };
  return query;
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

describe("Verse like state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("hydrates predefined and profile Verse likes through one endpoint", async () => {
    const predefined = orderedQuery({
      data: [{ verse_key: "aesthetics", created_at: "2026-09-02T12:00:00.000Z" }],
      error: null,
    });
    const instances = orderedQuery({
      data: [{ verse_id: 7002, created_at: "2026-09-03T12:00:00.000Z" }],
      error: null,
    });
    mocks.from.mockImplementation((table) => (
      table === "verse_likes" ? predefined : instances
    ));

    const res = responseRecorder();
    await getUserVerseLikes({ session: { user: { id: 42 } } }, res);

    expect(res.statusCode).toBe(200);
    expect(mocks.from).toHaveBeenCalledWith("verse_likes");
    expect(mocks.from).toHaveBeenCalledWith("profile_verse_likes");
    expect(res.body.likes).toEqual([
      expect.objectContaining({ verse_id: 7002, kind: "instance" }),
      expect.objectContaining({ verse_key: "aesthetics", kind: "predefined" }),
    ]);
  });
});
