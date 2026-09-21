// Track A / A2a — outreach draft routes: flag-off fall-through, the token
// preview's headers and uniform refusal, operator gating, and — the logging
// requirement — that the raw token never reaches a log line, not through the
// handler and not through the request logger configured exactly as server.js
// configures it (pino-http + the shared logPrivacy serializers).

import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import pinoHttp from "pino-http";
import request from "supertest";

const state = vi.hoisted(() => ({
  resolve: null,
  list: [],
  discard: null,
  contained: false,
  rateAllowed: true,
  logs: [],
}));

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", async (importOriginal) => {
  const actual = await importOriginal();
  const { Writable } = await import("node:stream");
  const sink = new Writable({ write(chunk, _encoding, callback) { state.logs.push(String(chunk)); callback(); } });
  return { ...actual, logger: actual.createLogger({ destination: sink, pretty: false }) };
});
vi.mock("../middlewares/optionalAuth.js", () => ({ default: (_req, _res, next) => next() }));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const userId = Number(req.get("x-test-user"));
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    req.user = { id: userId };
    return next();
  },
}));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: state.rateAllowed }) }));
vi.mock("../verseArch/configCore/routeCapabilityRegistry.js", () => ({ declareRoute: () => {} }));
vi.mock("../verseSupportArch/verseContainmentGate.js", () => ({
  containmentFor: async () => (state.contained
    ? { contained: true, state: "quarantined" }
    : { contained: false, state: "normal" }),
}));
vi.mock("../verseSupportArch/verseAccessRegistry.js", () => ({
  ACCESS_CLASS: { PREVIEW: "preview" },
  blockStatesFor: () => ["restricted", "quarantined"],
}));
vi.mock("../verseArch/outreach/outreachDraftServiceInstance.js", () => ({
  outreachDraftService: {
    resolvePreview: async (input) => state.resolve(input),
    listForOperator: async () => state.list,
    discardDraft: async (input) => state.discard(input),
  },
}));
vi.mock("../verseArch/outreach/outreachDraftPreviewPayload.js", () => ({
  buildDraftPreviewPayload: async ({ draft }) => ({ draft: { communityName: draft.community_public_name } }),
}));

const { logger } = await import("../shared/logger.js");
const { serializeError, serializeRequest, serializeResponse } = await import("../shared/logPrivacy.js");
const { default: outreachDraftRoutes } = await import("../verseArch/outreach/outreachDraftRoutes.js");

const TOKEN = "Zk3Qm9-TOKENSENTINEL_abcdefghijklmnopqrstu".slice(0, 43);
const OPERATOR = 7;

function app() {
  const server = express();
  server.use(express.json());
  // The request logger exactly as server.js configures it.
  server.use(pinoHttp({
    logger,
    wrapSerializers: false,
    serializers: { req: serializeRequest, res: serializeResponse, err: serializeError },
    customProps: () => ({ requestId: "00000000-0000-4000-8000-000000000000" }),
  }));
  server.use("/verses", outreachDraftRoutes);
  // What answers these paths when the draft router falls through.
  server.use((_req, res) => res.status(404).json({ fellThrough: true }));
  return server;
}

const ACTIVE = { ok: true, draft: { id: 3, community_public_name: "Salt Line" }, verse: { verse_id: 101 } };

beforeEach(() => {
  state.resolve = async () => ACTIVE;
  state.list = [{ id: 3, communityName: "Salt Line", previewPath: `/p/${TOKEN}` }];
  state.discard = async () => ({ ok: true, changed: true, draft: { id: 3, status: "discarded" }, closure: { ok: true } });
  state.contained = false;
  state.rateAllowed = true;
  state.logs.length = 0;
  process.env.RORA_OUTREACH_DRAFTS_ENABLED = "true";
  process.env.RORA_OUTREACH_OPERATOR_USER_IDS = String(OPERATOR);
});

describe("flag off", () => {
  it("every draft route falls through to whatever answered that path before", async () => {
    process.env.RORA_OUTREACH_DRAFTS_ENABLED = "";
    const server = app();
    for (const [method, path] of [
      ["get", `/verses/draft-preview/${TOKEN}`],
      ["get", "/verses/outreach-drafts/capability"],
      ["get", "/verses/outreach-drafts"],
      ["post", "/verses/outreach-drafts/3/discard"],
    ]) {
      const res = await request(server)[method](path).set("x-test-user", String(OPERATOR));
      expect(res.status, path).toBe(404);
      expect(res.body, path).toEqual({ fellThrough: true });
    }
  });
});

describe("token preview", () => {
  it("serves a readable draft with private, no-store, noindex headers", async () => {
    const res = await request(app()).get(`/verses/draft-preview/${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, draft: { communityName: "Salt Line" } });
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(res.headers["cdn-cache-control"]).toBe("no-store");
    expect(res.headers["surrogate-control"]).toBe("no-store");
    expect(res.headers["x-robots-tag"]).toBe("noindex, nofollow");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("answers every unreadable token with the same 404 — expired, discarded, claimed, unknown, malformed, contained", async () => {
    const server = app();
    const bodies = [];
    for (const reason of ["expired", "discarded", "claimed", "not_found", "invalid", "verse_unavailable"]) {
      state.resolve = async () => ({ ok: false, reason });
      const res = await request(server).get(`/verses/draft-preview/${TOKEN}`);
      expect(res.status, reason).toBe(404);
      expect(res.headers["x-robots-tag"]).toBe("noindex, nofollow");
      expect(res.headers["cache-control"]).toBe("private, no-store");
      bodies.push(JSON.stringify(res.body));
    }
    state.resolve = async () => ACTIVE;
    state.contained = true;
    const contained = await request(server).get(`/verses/draft-preview/${TOKEN}`);
    expect(contained.status).toBe(404);
    bodies.push(JSON.stringify(contained.body));
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0])).toEqual({ ok: false, code: "preview_unavailable", error: "This preview is no longer available." });
  });

  it("is rate limited per IP, still without caching", async () => {
    state.rateAllowed = false;
    const res = await request(app()).get(`/verses/draft-preview/${TOKEN}`);
    expect(res.status).toBe(429);
    expect(res.headers["cache-control"]).toBe("private, no-store");
  });

  it("NEVER LOGS THE RAW TOKEN — handler, failure path and request logger alike", async () => {
    const server = app();
    await request(server).get(`/verses/draft-preview/${TOKEN}`);
    state.resolve = async () => ({ ok: false, reason: "expired" });
    await request(server).get(`/verses/draft-preview/${TOKEN}`);
    state.resolve = async () => { throw Object.assign(new Error(`lookup failed for ${TOKEN}`), { code: "boom" }); };
    const failed = await request(server).get(`/verses/draft-preview/${TOKEN}?t=${TOKEN}`);
    expect(failed.status).toBe(500);

    const all = state.logs.join("\n");
    expect(state.logs.length).toBeGreaterThan(3);
    expect(all).not.toContain(TOKEN);
    expect(all).not.toContain("TOKENSENTINEL");
    // The request logger serializes no URL or path field at all — only the
    // request id, the method and (when Express exposes it) the route PATTERN.
    const requestLines = state.logs.map((line) => JSON.parse(line)).filter((entry) => entry.req);
    expect(requestLines.length).toBeGreaterThanOrEqual(3);
    for (const entry of requestLines) {
      expect(Object.keys(entry.req).sort()).toEqual(expect.arrayContaining(["method"]));
      for (const key of ["url", "originalUrl", "path", "params", "query", "headers"]) {
        expect(entry.req).not.toHaveProperty(key);
      }
      if (entry.req.route) expect(entry.req.route).toBe("/draft-preview/:token");
    }
  });
});

describe("operator routes", () => {
  it("a signed-in non-operator is indistinguishable from a missing route", async () => {
    const server = app();
    for (const [method, path] of [
      ["get", "/verses/outreach-drafts/capability"],
      ["get", "/verses/outreach-drafts"],
      ["post", "/verses/outreach-drafts/3/discard"],
    ]) {
      const res = await request(server)[method](path).set("x-test-user", "8");
      expect(res.body, path).toEqual({ fellThrough: true });
    }
  });

  it("requires a session while the flag is on", async () => {
    const res = await request(app()).get("/verses/outreach-drafts");
    expect(res.status).toBe(401);
  });

  it("lets the operator read capability, list drafts and discard one", async () => {
    const server = app();
    const capability = await request(server).get("/verses/outreach-drafts/capability").set("x-test-user", String(OPERATOR));
    expect(capability.body).toEqual({ ok: true, enabled: true });
    expect(capability.headers["cache-control"]).toBe("private, no-store");
    const list = await request(server).get("/verses/outreach-drafts").set("x-test-user", String(OPERATOR));
    expect(list.body.drafts).toHaveLength(1);
    let received = null;
    state.discard = async (input) => { received = input; return { ok: true, changed: true, draft: { id: 3, status: "discarded" }, closure: { ok: true } }; };
    const discard = await request(server).post("/verses/outreach-drafts/3/discard").set("x-test-user", String(OPERATOR));
    expect(discard.body).toMatchObject({ ok: true, changed: true });
    expect(received).toEqual({ draftId: "3", operatorUserId: OPERATOR });
    state.discard = async () => ({ ok: false, code: "outreach_draft_claimed", httpStatus: 409 });
    const claimed = await request(server).post("/verses/outreach-drafts/3/discard").set("x-test-user", String(OPERATOR));
    expect(claimed.status).toBe(409);
  });
});
