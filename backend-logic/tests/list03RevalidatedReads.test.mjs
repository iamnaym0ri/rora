// REFINEMENT List 03 part 2: ETags (revalidatedJson) on four more reads.
//   GET /rora/main/messages/threads, /rora/main/settings, /rora/main/messages/look-into,
//   GET /rora/main/messages/threads/:threadId/messages/:messageId/shared-post (without packet.meta.packetBuiltAt).
// Live, read-only (22 Nov, deployed handlers): threads, settings and look-into were byte-identical between reads; the
// shared-post body differed only in packet.meta.packetBuiltAt, a per-request build time no client reads.
// Real: the mainController routing table and the middleware. The handlers' answers are fixtures here; the live run
// in the report put this middleware in front of the deployed handlers and got 200 -> 304 on each.
import { expect, it, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
const { default: express } = await import("express");
const { default: request } = await import("supertest");
const { revalidatedJson, revalidatedJsonWithout } = await import("../middlewares/revalidatedJson.js");
const { default: mainController } = await import("../roraArch/mainController.js");

const ROUTES = [
  ["/messages/threads", "revalidatedJson"],
  ["/settings", "revalidatedJson"],
  ["/messages/look-into", "revalidatedJson"],
  ["/messages/threads/:threadId/messages/:messageId/shared-post", null],
];

it("each of the four GET routes runs the revalidation middleware before its handler", () => {
  for (const [path, name] of ROUTES) {
    const layer = mainController.stack.find((l) => l.route?.path === path && l.route?.methods?.get);
    expect(layer, path).toBeTruthy();
    const names = layer.route.stack.map((s) => s.handle);
    if (name) expect(names).toContain(revalidatedJson);
    else expect(layer.route.stack.length).toBeGreaterThanOrEqual(4);   // requireAuth, rateLimit, revalidate, handler
  }
});

function appWith(middleware, answer) {
  const app = express();
  app.get("/r", middleware, (_req, res) => res.json(answer()));
  return app;
}

it("a stable answer: 200 with a strong tag, then 304 for the same tag; a changed answer: 200 with a new tag", async () => {
  let body = { threads: [{ id: "2", lastMessage: { id: "433", body: "" } }] };
  const app = appWith(revalidatedJson, () => body);
  const a = await request(app).get("/r").expect(200);
  expect(a.headers["cache-control"]).toBe("private, no-cache");
  expect(a.headers.etag).toMatch(/^"[A-Za-z0-9_-]{32}"$/);
  await request(app).get("/r").set("If-None-Match", a.headers.etag).expect(304);
  body = { threads: [{ id: "2", lastMessage: { id: "434", body: "" } }] };
  const b = await request(app).get("/r").set("If-None-Match", a.headers.etag).expect(200);
  expect(b.headers.etag).not.toBe(a.headers.etag);
});

it("shared-post: the per-request packet.meta.packetBuiltAt leaves the 200 body, so two reads give one tag", async () => {
  const shared = () => ({ access: "readable", packet: { contentId: "1600", meta: { packetBuiltAt: new Date().toISOString(), source: "verse" } } });
  const app = appWith(revalidatedJsonWithout("packet.meta.packetBuiltAt"), shared);
  const a = await request(app).get("/r").expect(200);
  await new Promise((r) => setTimeout(r, 5));
  const b = await request(app).get("/r").expect(200);
  expect(a.body.packet.meta).toEqual({ source: "verse" });
  expect(b.headers.etag).toBe(a.headers.etag);
  await request(app).get("/r").set("If-None-Match", a.headers.etag).expect(304);
  // The handler's own object is never mutated (only the path is copied).
  const original = shared();
  const app2 = appWith(revalidatedJsonWithout("packet.meta.packetBuiltAt"), () => original);
  await request(app2).get("/r").expect(200);
  expect(original.packet.meta.packetBuiltAt).toBeTruthy();
});

it("errors pass through untouched: no strong tag and no revalidation policy (Express's own weak tag aside)", async () => {
  const app = express();
  app.get("/r", revalidatedJson, (_req, res) => res.status(503).json({ code: "unavailable" }));
  const r = await request(app).get("/r").expect(503);
  expect(r.headers.etag || "").not.toMatch(/^"[A-Za-z0-9_-]{32}"$/);
  expect(r.headers["cache-control"]).not.toBe("private, no-cache");
});
