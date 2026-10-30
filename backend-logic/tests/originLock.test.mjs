/**
 * G-0 / PS-SEC-INFRA-047 (owner Part 4 §5): the API refuses requests that did
 * not come through Cloudflare once RORA_ORIGIN_LOCK_SECRET is set. The REAL
 * middleware in a real Express app (supertest); a synthetic secret only.
 *
 *   npx vitest run tests/originLock.test.mjs
 */
import { readFileSync } from "node:fs";
import express from "express";
import request from "supertest";
import { describe, expect, test, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const { createOriginLock, ORIGIN_LOCK_HEADER, ORIGIN_LOCK_ENV } = await import("../shared/originLock.js");
const { logger } = await import("../shared/logger.js");

const SECRET = "fixture-origin-lock-secret-0123456789abcdef";
function app(env) {
  const a = express();
  a.use(createOriginLock({ env }));
  const echo = (req, res) => res.json({ reached: true, sawHeader: ORIGIN_LOCK_HEADER in req.headers });
  a.get("/health", echo); a.post("/health", echo);
  a.get("/rora/main/auth/signup/mode", echo); a.post("/rora/main/login", echo);
  a.post("/internal/connectors/activity-changed", echo); a.get("/media/v1/o/x", echo);
  return a;
}

describe("inert until the secret is set", () => {
  test("no secret (absent, empty, whitespace): everything passes, and the header never reaches a handler", async () => {
    for (const env of [{}, { [ORIGIN_LOCK_ENV]: "" }, { [ORIGIN_LOCK_ENV]: "  \n" }]) {
      const res = await request(app(env)).get("/rora/main/auth/signup/mode").set(ORIGIN_LOCK_HEADER, "anything");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ reached: true, sawHeader: false });
    }
  });
});

describe("enforced", () => {
  const env = { [ORIGIN_LOCK_ENV]: `${SECRET}\n` };
  test("the Cloudflare-added header passes (trimmed, constant-time compare) and is removed before the handler", async () => {
    for (const value of [SECRET, ` ${SECRET} `]) {
      const res = await request(app(env)).post("/rora/main/login").set(ORIGIN_LOCK_HEADER, value).send({});
      expect(res.status).toBe(200);
      expect(res.body.sawHeader).toBe(false);
    }
    expect((await request(app(env)).get("/media/v1/o/x").set(ORIGIN_LOCK_HEADER, SECRET)).status).toBe(200);
  });
  test("missing, wrong, prefix or longer values: 403 origin_not_allowed; the handler never runs; nothing echoed", async () => {
    for (const value of [undefined, "", "wrong", SECRET.slice(0, -1), `${SECRET}x`, SECRET.toUpperCase()]) {
      let r = request(app(env)).get("/rora/main/auth/signup/mode");
      if (value !== undefined) r = r.set(ORIGIN_LOCK_HEADER, value);
      const res = await r;
      expect(res.status, String(value)).toBe(403);
      expect(res.body).toEqual({ ok: false, code: "origin_not_allowed", message: "Forbidden." });
      expect(JSON.stringify(res.body) + JSON.stringify(res.headers)).not.toContain(SECRET);
    }
  });
  test("exempt: GET/HEAD /health (Railway's healthcheck) and /internal/* (bearer interfaces); POST /health is not", async () => {
    expect((await request(app(env)).get("/health")).status).toBe(200);
    expect((await request(app(env)).head("/health")).status).toBe(200);
    expect((await request(app(env)).post("/internal/connectors/activity-changed").send({})).status).toBe(200);
    expect((await request(app(env)).post("/health").send({})).status).toBe(403);
    expect((await request(app(env)).get("/healthz")).status).toBe(403);
  });
  test("a short secret is still enforced, with a warning that names no value", async () => {
    const short = { [ORIGIN_LOCK_ENV]: "short-secret" };
    const res = await request(app(short)).get("/rora/main/auth/signup/mode");
    expect(res.status).toBe(403);
    expect(logger.warn).toHaveBeenCalled();
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain("short-secret");
  });
});

test("server.js mounts it once, after request logging and before every other middleware and route", () => {
  const server = readFileSync(new URL("../server.js", import.meta.url), "utf8");
  const mount = server.indexOf("app.use(createOriginLock());");
  expect(mount).toBeGreaterThan(0);
  expect(server.indexOf("app.use(createOriginLock());", mount + 1)).toBe(-1);
  expect(server.indexOf("app.use(pinoHttp(")).toBeLessThan(mount);
  for (const later of ["app.use(helmet(", "app.use(cors(", "app.use('/media',createMediaRuntimeBoundary())", "app.use(express.json(", "app.use(\"/internal/control-plane/observer\"", "app.get(\"/health\"", "mountPublicMediaGateway(app)"]) {
    expect(server.indexOf(later), later).toBeGreaterThan(mount);
  }
});
