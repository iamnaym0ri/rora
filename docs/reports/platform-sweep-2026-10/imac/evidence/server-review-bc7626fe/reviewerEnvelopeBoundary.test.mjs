// Reviewer fixture, copied beside candidate tests for module resolution.
// This asserts the observed contract exception, not a product acceptance pass.
import { expect, test, vi } from "vitest";
vi.mock("../shared/db.js", () => ({ supabase: {
  from() { throw new Error("unexpected database access"); },
  rpc() { throw new Error("unexpected database access"); },
} }));
vi.mock("../shared/logger.js", () => ({ logger: {
  info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(),
} }));

test("unauthenticated parent-link and heartbeat requests stop before the versioned handler", async () => {
  const { default: router } = await import("../roraArch/mainController.js");
  const { default: requireAuth } = await import("../middlewares/requireAuth.js");
  for (const [path, method] of [["/parent-link", "GET"], ["/usage/heartbeat", "POST"]]) {
    const layer = router.stack.find((l) => l.route?.path === path);
    expect(layer.route.stack[0].handle).toBe(requireAuth);
    const res = { status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } };
    const next = vi.fn();
    await layer.route.stack[0].handle({ path, method }, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ message: "Unauthorized", code: "unauthorized" });
    expect(res.body.version).toBeUndefined();
    expect(next).not.toHaveBeenCalled();
  }
}, 30000);
