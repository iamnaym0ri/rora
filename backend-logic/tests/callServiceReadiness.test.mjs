import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../shared/db.js", () => ({
  supabase: { from: mocks.from },
}));

vi.mock("../shared/logger.js", () => ({
  logger: {
    info: mocks.info,
    warn: mocks.warn,
    error: mocks.error,
  },
}));

delete process.env.LIVEKIT_URL;
delete process.env.LIVEKIT_API_KEY;
delete process.env.LIVEKIT_API_SECRET;

const { createCall } = await import("../roraArch/services/callService.js");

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

describe("call provider readiness", () => {
  beforeEach(() => {
    mocks.from.mockClear();
  });

  test("invalid input is still reported before deployment readiness", async () => {
    const res = responseRecorder();
    await createCall({
      session: { user: { id: 42 } },
      body: { scope: "invalid", threadId: "10", mode: "vc" },
    }, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toContain("scope");
    expect(mocks.from).not.toHaveBeenCalled();
  });

  test("an unconfigured media provider fails before creating ghost call rows", async () => {
    const res = responseRecorder();
    await createCall({
      session: { user: { id: 42 } },
      body: { scope: "main", threadId: "10", mode: "vc" },
    }, res);

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual(expect.objectContaining({
      code: "provider_not_configured",
    }));
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
