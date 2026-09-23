// Track A / A2c, R7 + R8 — the audience service API: its own token domain,
// expiry and revocation judged per request, per-Verse grants that end on
// ownership transfer, and two endpoints that return aggregates and nothing
// else, write nothing, and disappear with the flag off.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import pinoHttp from "pino-http";
import request from "supertest";

const state = vi.hoisted(() => ({
  token: null, grants: [], owners: new Map(), verses: [], feedback: [],
  touched: [], rateAllowed: true, logs: [], health: null, storeMissing: false,
  healthThrowsFor: [],
}));

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", async (importOriginal) => {
  const actual = await importOriginal();
  const { Writable } = await import("node:stream");
  const sink = new Writable({ write(chunk, _e, cb) { state.logs.push(String(chunk)); cb(); } });
  return { ...actual, logger: actual.createLogger({ destination: sink, pretty: false }) };
});
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: state.rateAllowed }) }));
vi.mock("../verseArch/audience/audienceTokenModel.js", () => ({
  audienceTokenModel: {
    isAudienceStoreMissing: () => state.storeMissing,
    fetchTokenByHash: async (hash) => (state.token && state.token.token_hash === hash ? state.token : null),
    listGrants: async () => state.grants,
    fetchVerseOwners: async () => state.owners,
    fetchVerses: async (ids) => state.verses.filter((v) => ids.includes(v.verse_id)),
    touchLastUsed: async (id) => { state.touched.push(id); return true; },
    listVerseFeedback: async ({ verseId, limit }) => state.feedback
      .filter((row) => row.verse_id === verseId).slice(0, limit),
  },
}));
vi.mock("../verseArch/health/verseHealthService.js", () => ({
  verseHealthService: {
    verseHealth: async ({ verseId }) => {
      if (state.healthThrowsFor.includes(verseId)) throw new Error(`synthetic: Verse ${verseId} could not be read`);
      return { ...state.health, verseId };
    },
  },
}));
vi.mock("../moderationArch/feedback/feedbackService.js", () => ({ countOpenForVerse: async () => 0 }));
vi.mock("../verseArch/outreach/outreachDraftFlags.js", () => ({ outreachOperatorIds: () => new Set([28]) }));

const { audienceTokenHash, audienceTokenTail, generateAudienceToken } =
  await import("../verseArch/audience/audienceTokenContract.js");
const audienceRouter = (await import("../verseArch/audience/audienceRoutes.js")).default;
const { logger } = await import("../shared/logger.js");
const { serializeError, serializeRequest, serializeResponse } = await import("../shared/logPrivacy.js");

const RAW = generateAudienceToken();
const VERSE = 101;
const OTHER_VERSE = 102;
const OWNER = 5;

function app({ withRequestLogger = false } = {}) {
  const server = express();
  if (withRequestLogger) {
    // Exactly as server.js configures it.
    server.use(pinoHttp({
      logger,
      serializers: { err: serializeError, req: serializeRequest, res: serializeResponse },
    }));
  }
  server.use(express.json());
  server.use("/internal/audience", audienceRouter);
  server.use((_req, res) => res.status(404).json({ code: "no_such_route" }));
  return server;
}

const asToken = (req, token = RAW) => req.set("authorization", `Bearer ${token}`);

let originalEnv;
beforeEach(() => {
  originalEnv = { ...process.env };
  process.env.RORA_AUDIENCE_API_ENABLED = "true";
  state.token = {
    id: 3, label: "audience project", token_hash: audienceTokenHash(RAW), token_tail: audienceTokenTail(RAW),
    scopes: ["metrics:read", "feedback:read"],
    expires_at: new Date(Date.now() + 86400000).toISOString(), revoked_at: null,
  };
  state.grants = [{ token_id: 3, verse_id: VERSE, granted_owner_user_id: OWNER, revoked_at: null }];
  state.owners = new Map([[VERSE, OWNER], [OTHER_VERSE, 9]]);
  state.verses = [
    { verse_id: VERSE, slug: "salt-line", owner_user_id: OWNER, status: "active", founding_at: "2026-09-01T00:00:00.000Z" },
    { verse_id: OTHER_VERSE, slug: "harbour", owner_user_id: 9, status: "active", founding_at: null },
  ];
  state.feedback = [{
    id: "fb-1", verse_id: VERSE, category: "feature_request", status: "open",
    subject: "A calmer archive", body: "Could topics collapse?",
    created_at: "2026-09-20T00:00:00.000Z", updated_at: "2026-09-20T00:00:00.000Z",
  }];
  state.health = {
    asOf: "2026-09-22T12:00:00.000Z",
    window: { days: 7, startedAt: "2026-09-15T12:00:00.000Z", endedAt: "2026-09-22T12:00:00.000Z" },
    definitionVersion: "a2c.1",
    recipes: [{ recipeKey: "reader", recipeInstanceId: "inst-1", status: "active" }],
    metrics: [{ metric: "weekly_active_members", state: "ok", value: 3, coverage: { complete: true } }],
  };
  state.touched = [];
  state.logs = [];
  state.rateAllowed = true;
  state.storeMissing = false;
  state.healthThrowsFor = [];
});
afterEach(() => { process.env = originalEnv; });

describe("flag off", () => {
  it("both routes fall through exactly as before the mount existed", async () => {
    delete process.env.RORA_AUDIENCE_API_ENABLED;
    for (const path of ["/internal/audience/verses/health", `/internal/audience/verses/${VERSE}/feedback`]) {
      const response = await asToken(request(app()).get(path));
      expect(response.status).toBe(404);
      expect(response.body.code).toBe("no_such_route");
    }
    expect(state.touched).toHaveLength(0);
  });
});

describe("the bearer identity", () => {
  it("refuses a missing, malformed or unknown token with one answer", async () => {
    const paths = ["/internal/audience/verses/health"];
    for (const path of paths) {
      expect((await request(app()).get(path)).status).toBe(401);
      expect((await request(app()).get(path).set("authorization", "Bearer nope")).status).toBe(401);
      const unknown = await asToken(request(app()).get(path), generateAudienceToken());
      expect(unknown.status).toBe(401);
      expect(unknown.body).toEqual({ ok: false, code: "unauthorized", error: "Unauthorized." });
    }
  });

  it("REFUSES A REVOKED TOKEN on the very next request", async () => {
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).status).toBe(200);
    state.token.revoked_at = new Date().toISOString();
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).status).toBe(401);
  });

  it("refuses an expired token, with no grace", async () => {
    state.token.expires_at = new Date(Date.now() - 1000).toISOString();
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).status).toBe(401);
  });

  it("refuses a scope the token does not carry", async () => {
    state.token.scopes = ["feedback:read"];
    const response = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("scope_required");

    state.token.scopes = ["metrics:read"];
    expect((await asToken(request(app()).get(`/internal/audience/verses/${VERSE}/feedback`))).status).toBe(403);
  });

  it("rate limits per token and scope", async () => {
    state.rateAllowed = false;
    const response = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(response.status).toBe(429);
    expect(response.body.code).toBe("rate_limited");
  });

  it("NEVER LOGS THE BEARER VALUE — handler or request logger", async () => {
    await asToken(request(app({ withRequestLogger: true })).get("/internal/audience/verses/health"));
    const logs = state.logs.join("\n");
    expect(logs.length).toBeGreaterThan(0);
    expect(logs).not.toContain(RAW);
    expect(logs).not.toContain(RAW.slice(0, 12));
    expect(logs.toLowerCase()).not.toContain("bearer ");
    // What it DOES log: the token id, the scope and the authorized Verse ids.
    expect(logs).toContain('"tokenId":3');
    expect(logs).toContain("metrics:read");
  });

  it("never logs a feedback body", async () => {
    await asToken(request(app({ withRequestLogger: true })).get(`/internal/audience/verses/${VERSE}/feedback`));
    expect(state.logs.join("\n")).not.toContain("Could topics collapse?");
  });
});

describe("per-Verse grants", () => {
  it("reads only granted Verses", async () => {
    const response = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(response.status).toBe(200);
    expect(response.body.verses.map((v) => v.verseId)).toEqual([VERSE]);
    expect(response.body.fleetSize).toBe(1);
  });

  it("A TRANSFERRED VERSE DROPS OUT OF THE FLEET until it is granted again", async () => {
    // The grant was given under owner 5; the Verse now belongs to someone else.
    state.owners.set(VERSE, 77);
    const health = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(health.body.verses).toEqual([]);
    expect(health.body.fleetSize).toBe(0);

    // And its feedback is not readable either — the same 404 as a Verse that
    // was never granted, so a token cannot detect the difference.
    const feedback = await asToken(request(app()).get(`/internal/audience/verses/${VERSE}/feedback`));
    expect(feedback.status).toBe(404);

    // Granting it again under the new owner restores it.
    state.grants = [{ token_id: 3, verse_id: VERSE, granted_owner_user_id: 77, revoked_at: null }];
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).body.verses).toHaveLength(1);
  });

  it("ignores a revoked grant", async () => {
    state.grants = [{ token_id: 3, verse_id: VERSE, granted_owner_user_id: OWNER, revoked_at: new Date().toISOString() }];
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).body.verses).toEqual([]);
  });

  it("answers 404 for a Verse outside the fleet, never 403", async () => {
    const response = await asToken(request(app()).get(`/internal/audience/verses/${OTHER_VERSE}/feedback`));
    expect(response.status).toBe(404);
    expect(response.body.code).toBe("verse_not_found");
  });

  it("the founding marker grants nothing", async () => {
    // A founding Verse that was never granted stays invisible.
    state.grants = [];
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).body.verses).toEqual([]);
  });
});

describe("the health endpoint", () => {
  it("returns aggregates with their states, coverage and window — and no member data", async () => {
    const response = await asToken(request(app()).get("/internal/audience/verses/health"));
    const verse = response.body.verses[0];
    expect(verse).toMatchObject({
      verseId: VERSE, slug: "salt-line", definitionVersion: "a2c.1",
      asOf: "2026-09-22T12:00:00.000Z",
    });
    // The founding marker obeys ITS OWN flag here too: this API does not
    // become a way to read a marker the platform is not showing.
    expect(verse.foundingAt).toBeNull();
    expect(verse.window).toMatchObject({ days: 7 });
    expect(verse.recipes[0]).toMatchObject({ recipeKey: "reader", recipeInstanceId: "inst-1" });
    expect(verse.metrics[0]).toMatchObject({ state: "ok", value: 3 });

    const body = JSON.stringify(response.body);
    for (const forbidden of ["memberIds", "\"members\"", "actorUserId", "timeline"]) {
      expect(body).not.toContain(forbidden);
    }
  });

  it("shows the founding marker only when the founding flag is on", async () => {
    process.env.RORA_FOUNDING_ENABLED = "true";
    const response = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(response.body.verses[0].foundingAt).toBe("2026-09-01T00:00:00.000Z");
  });

  it("pages with a cursor and never writes product state", async () => {
    state.grants = [1, 2, 3].map((n) => ({ token_id: 3, verse_id: 100 + n, granted_owner_user_id: OWNER, revoked_at: null }));
    state.owners = new Map([[101, OWNER], [102, OWNER], [103, OWNER]]);
    state.verses = [101, 102, 103].map((id) => ({
      verse_id: id, slug: `v-${id}`, owner_user_id: OWNER, status: "active", founding_at: null,
    }));
    const first = await asToken(request(app()).get("/internal/audience/verses/health?limit=2"));
    expect(first.body.verses.map((v) => v.verseId)).toEqual([101, 102]);
    expect(first.body.nextCursor).toBe("102");

    const second = await asToken(request(app()).get("/internal/audience/verses/health?limit=2&after=102"));
    expect(second.body.verses.map((v) => v.verseId)).toEqual([103]);
    expect(second.body.nextCursor).toBeNull();

    // The ONLY write either path performs is the token's own last-use stamp.
    expect(state.touched).toEqual([3, 3]);
  });
});

describe("per-Verse isolation (A4R, R4)", () => {
  // The five metric names and the shape rules A3a's client enforces on every
  // entry. Restated here rather than imported: this is Rora's side of that
  // contract, and an entry that fails these is a CONTRACT failure for the
  // client — which stops the whole run, the very thing isolation exists to
  // avoid.
  const METRICS = ["weekly_active_members", "seven_day_return", "publications_per_week", "owner_last_active", "open_requests"];
  function assertClientWouldAccept(verse) {
    expect(Array.isArray(verse.metrics)).toBe(true);
    for (const name of METRICS) {
      const envelope = verse.metrics.find((m) => m.metric === name);
      expect(envelope, `missing metric: ${name}`).toBeTruthy();
      expect(["ok", "unavailable", "not_applicable"]).toContain(envelope.state);
      if (envelope.state !== "ok") {
        // A non-ok envelope must not carry a value of any kind.
        for (const field of ["value", "breakdown", "at"]) expect(envelope[field]).toBeUndefined();
      }
    }
  }

  function threeVerses() {
    state.grants = [101, 102, 103].map((id) => ({ token_id: 3, verse_id: id, granted_owner_user_id: OWNER, revoked_at: null }));
    state.owners = new Map([[101, OWNER], [102, OWNER], [103, OWNER]]);
    state.verses = [101, 102, 103].map((id) => ({
      verse_id: id, slug: `v-${id}`, owner_user_id: OWNER, status: "active", founding_at: null,
    }));
    state.health = { ...state.health, metrics: METRICS.map((metric) => ({ metric, state: "ok", value: 3 })) };
  }

  it("one failing Verse leaves the others intact and reports itself unavailable with a reason", async () => {
    threeVerses();
    state.healthThrowsFor = [102];

    const response = await asToken(request(app()).get("/internal/audience/verses/health"));

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.verses.map((v) => v.verseId)).toEqual([101, 102, 103]);

    for (const id of [101, 103]) {
      const verse = response.body.verses.find((v) => v.verseId === id);
      expect(verse.slug).toBe(`v-${id}`);
      expect(verse.metrics.every((m) => m.state === "ok" && m.value === 3)).toBe(true);
      assertClientWouldAccept(verse);
    }

    const failed = response.body.verses.find((v) => v.verseId === 102);
    expect(failed.metrics).toHaveLength(METRICS.length);
    expect(failed.metrics.every((m) => m.state === "unavailable" && m.reason === "verse_read_failed")).toBe(true);
    assertClientWouldAccept(failed);

    // And the response says so, rather than letting a reader discover it.
    expect(response.body.unreadableVerses).toEqual([{ verseId: 102, reason: "verse_read_failed" }]);
  });

  it("never renders an unreadable Verse as zero, and never omits it", async () => {
    threeVerses();
    state.healthThrowsFor = [101, 102, 103];

    const response = await asToken(request(app()).get("/internal/audience/verses/health"));

    expect(response.status).toBe(200);
    expect(response.body.verses).toHaveLength(3);
    expect(response.body.fleetSize).toBe(3);
    for (const verse of response.body.verses) {
      assertClientWouldAccept(verse);
      for (const envelope of verse.metrics) {
        expect(envelope.state).toBe("unavailable");
        expect(envelope.reason).toBe("verse_read_failed");
        // The whole point: not a zero anywhere, in any spelling.
        expect(envelope.value).toBeUndefined();
        expect(envelope.breakdown).toBeUndefined();
        expect(envelope.at).toBeUndefined();
      }
      // It carries no measurement it did not make, including the recipes.
      expect(verse.recipes).toEqual([]);
      expect(verse.definitionVersion).toBe("a2c.1");
    }
    expect(response.body.unreadableVerses.map((v) => v.verseId)).toEqual([101, 102, 103]);
  });

  it("a granted Verse whose row is gone is reported, not silently dropped", async () => {
    threeVerses();
    // 102 is granted, and fetchVerses returns nothing for it.
    state.verses = state.verses.filter((v) => v.verse_id !== 102);

    const response = await asToken(request(app()).get("/internal/audience/verses/health"));

    expect(response.status).toBe(200);
    expect(response.body.verses.map((v) => v.verseId)).toEqual([101, 102, 103]);
    const missing = response.body.verses.find((v) => v.verseId === 102);
    expect(missing.slug).toBeNull();
    expect(missing.metrics.every((m) => m.state === "unavailable" && m.reason === "verse_row_missing")).toBe(true);
    assertClientWouldAccept(missing);
    expect(response.body.unreadableVerses).toEqual([{ verseId: 102, reason: "verse_row_missing" }]);
  });

  it("keeps the two failure classes apart: an unreadable Verse is not an unreachable API", async () => {
    threeVerses();
    // The page itself cannot be assembled. This one IS a 500, because A3a's
    // client must read it as the API being unavailable and stop, rather than
    // recording a cohort that appears to have no Verses at all.
    state.verses = null;
    const pageFailure = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(pageFailure.status).toBe(500);
    expect(pageFailure.body).toEqual({ ok: false, code: "health_unavailable", error: "Unavailable." });

    // Whereas every Verse on the page failing individually is still a 200 that
    // names each one — an honest, complete, entirely unmeasured page.
    threeVerses();
    state.healthThrowsFor = [101, 102, 103];
    const verseFailures = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(verseFailures.status).toBe(200);
    expect(verseFailures.body.unreadableVerses).toHaveLength(3);
  });

  it("logs the Verse it could not read, with no member data", async () => {
    threeVerses();
    state.healthThrowsFor = [102];
    await asToken(request(app({ withRequestLogger: true })).get("/internal/audience/verses/health"));
    const line = state.logs.find((l) => l.includes("audience.health"));
    expect(line).toBeTruthy();
    expect(JSON.parse(line).verseId).toBe(102);
  });

  it("an empty page still answers in the same shape", async () => {
    state.grants = [];
    const response = await asToken(request(app()).get("/internal/audience/verses/health"));
    expect(response.body).toMatchObject({ ok: true, verses: [], unreadableVerses: [], nextCursor: null });
  });
});

describe("the feedback endpoint", () => {
  it("returns what the submitter wrote, and nothing about staff or the reporter", async () => {
    const response = await asToken(request(app()).get(`/internal/audience/verses/${VERSE}/feedback`));
    expect(response.status).toBe(200);
    expect(response.body.items[0]).toEqual({
      submissionId: "fb-1", verseId: VERSE, category: "feature_request", status: "open",
      subject: "A calmer archive", body: "Could topics collapse?",
      createdAt: "2026-09-20T00:00:00.000Z", updatedAt: "2026-09-20T00:00:00.000Z",
    });
    const body = JSON.stringify(response.body);
    for (const forbidden of ["reporter_user_id", "reporterUserId", "assigned_to", "first_viewed", "internal", "responder"]) {
      expect(body).not.toContain(forbidden);
    }
  });

  it("MARKS NOTHING VIEWED: no path here can reach that read", async () => {
    const { readFileSync } = await import("node:fs");
    const sources = [
      "verseArch/audience/audienceRoutes.js",
      "verseArch/audience/audienceTokenModel.js",
      "verseArch/audience/audienceAuth.js",
    ].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
    expect(sources).not.toContain("markFeedbackViewed");
    expect(sources).not.toContain("getFeedbackDetail");
    expect(sources).not.toContain("first_viewed_at");
    // It selects its columns explicitly rather than `*`, so a column added to
    // the table later cannot start appearing in this response on its own.
    expect(sources).not.toMatch(/from\("feedback_submissions"\)\s*[\s\S]{0,80}select\("\*"/);
  });

  it("caps the page size a caller can ask for", async () => {
    state.feedback = Array.from({ length: 500 }, (_, i) => ({
      id: `fb-${i}`, verse_id: VERSE, category: "praise", status: "open",
      subject: "s", body: "b", created_at: "2026-09-20T00:00:00.000Z", updated_at: "2026-09-20T00:00:00.000Z",
    }));
    const response = await asToken(request(app()).get(`/internal/audience/verses/${VERSE}/feedback?limit=9999`));
    expect(response.body.items.length).toBeLessThanOrEqual(200);
  });
});

describe("the token's own shape", () => {
  it("is hashed under its own domain, so no other Rora token opens this API", async () => {
    const { previewTokenHash } = await import("../verseArch/outreach/outreachDraftContract.js");
    expect(audienceTokenHash(RAW)).not.toBe(previewTokenHash(RAW));
    // A draft preview token presented here is simply unknown.
    state.token.token_hash = previewTokenHash(RAW);
    expect((await asToken(request(app()).get("/internal/audience/verses/health"))).status).toBe(401);
  });
});
