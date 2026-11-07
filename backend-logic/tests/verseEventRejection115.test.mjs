// Round 2.2.6 PS-FUNC-API-115: POST /rora/main/verses/event answered 500 for a client validation rejection (a
// self-Verse event without a verse id or slug: SELF_VERSE_EVENT_IDENTITY_INCOMPLETE, seen live 6 Nov 19:44:51Z).
// Runs the exact declared route block from mainController.js with fixture auth, the real schema and validate, and
// the REAL verseEventService.recordEvent for the rejection (it throws before any database read). A rejection is the
// caller's input: 400 with the existing { message } shape and no server-error log. A real failure stays a logged 500.
// Negative control: RORA_TEST_MAIN_CONTROLLER=<path to the pre-fix controller> makes the first test fail with 500.
import express from "express";
import request from "supertest";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { validate } from "../middlewares/validate.js";
import { verseHubEventSchema } from "../roraArch/schemas/verseHubEventSchema.js";

const h = vi.hoisted(() => ({ logs: [] }));
vi.mock("../shared/logger.js", () => ({ logger: Object.fromEntries(["info", "warn", "error", "debug"].map((level) => [level, (...a) => h.logs.push([level, ...a])])) }));
beforeEach(() => { h.logs = []; });

const controllerPath = process.env.RORA_TEST_MAIN_CONTROLLER || new URL("../roraArch/mainController.js", import.meta.url);
function routeBlock() {
  const lines = readFileSync(controllerPath, "utf8").split("\n");
  const start = lines.findIndex((row) => row.startsWith('router.post("/verses/event"'));
  const end = lines.findIndex((row, i) => i > start && row === "});");
  expect(start).toBeGreaterThan(-1); expect(end).toBeGreaterThan(start);
  return lines.slice(start, end + 1).join("\n");
}
async function app(verseEvent, userId = 7) {
  const { logger } = await import("../shared/logger.js");
  const server = express(); server.use(express.json());
  server.use((req, _res, next) => { if (userId) req.session = { user: { id: userId } }; next(); });
  vm.runInNewContext(routeBlock(), { router: server, validate, verseHubEventSchema, verseEvent, logger, String,
    rateLimit: () => (_req, _res, next) => next(),
    requireAuth: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ message: "Unauthorized" })) });
  return server;
}
const serverErrors = () => h.logs.filter(([level, , msg]) => level === "error" && msg === "Failed to record verse event");

test("a self-Verse event with no verse id or slug is rejected as the caller's input: 400 { message }, no server-error log", async () => {
  const verseEvent = await import("../roraArch/services/verseEventService.js");
  const res = await request(await app(verseEvent)).post("/verses/event")
    .send({ verseKey: "custom-verse", eventType: "enter", surface: "verseHub", context: { isPredefined: false } });
  expect(res.status).toBe(400);
  expect(Object.keys(res.body)).toEqual(["message"]);
  expect(res.body.message).toMatch(/^Self-verse event rejected — incomplete instance identity \(.*MISSING_VERSE_ID.*\)$/);
  expect(serverErrors()).toHaveLength(0);
});

test("the earlier word-matched rejections keep their 400 (unknown, disabled, invalid, required)", async () => {
  for (const message of ["Unknown verse: x", "Verse is disabled: x", "Invalid event type: x", "verseKey is required"]) {
    const res = await request(await app({ recordEvent: async () => { throw new Error(message); } })).post("/verses/event")
      .send({ verseKey: "aesthetic", eventType: "enter" });
    expect(res.status).toBe(400); expect(res.body).toEqual({ message });
  }
  expect(serverErrors()).toHaveLength(0);
});

test("a real failure stays a logged 500 with the generic message (a code alone does not make it a rejection)", async () => {
  const failure = Object.assign(new Error("connection terminated unexpectedly"), { code: "08006" });
  const res = await request(await app({ recordEvent: async () => { throw failure; } })).post("/verses/event")
    .send({ verseKey: "aesthetic", eventType: "enter" });
  expect(res.status).toBe(500); expect(res.body).toEqual({ message: "Failed to record verse event" });
  expect(serverErrors()).toHaveLength(1);
});

test("unchanged around it: success 200, schema refusal 400 before the service, no session 401", async () => {
  const calls = [];
  const ok = { recordEvent: async (userId, params) => { calls.push([userId, params.verseKey]); return { ok: true, verseKey: "aesthetic", eventType: "enter" }; } };
  const res = await request(await app(ok)).post("/verses/event").send({ verseKey: "aesthetic", eventType: "enter" });
  expect(res.status).toBe(200); expect(res.body).toEqual({ message: "Event recorded", ok: true, verseKey: "aesthetic", eventType: "enter" });
  expect((await request(await app(ok)).post("/verses/event").send({ verseKey: "aesthetic", eventType: "nope" })).status).toBe(400);
  expect((await request(await app(ok, null)).post("/verses/event").send({ verseKey: "aesthetic", eventType: "enter" })).status).toBe(401);
  expect(calls).toEqual([[7, "aesthetic"]]);
});
