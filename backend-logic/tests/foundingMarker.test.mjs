// Track A / A2c, R1 — the founding marker: both gates, the flag's reach over
// every projection, the operator routes, and the promise that the marker
// grants nothing.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const state = vi.hoisted(() => ({ fleet: [], updated: null, updateCalls: [] }));

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../verseArch/configCore/routeCapabilityRegistry.js", () => ({ declareRoute: () => {} }));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const userId = Number(req.get("x-test-user"));
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    req.user = { id: userId };
    return next();
  },
}));
vi.mock("../verseArch/founding/foundingModel.js", () => ({
  foundingModel: {
    listFoundingVerses: async () => state.fleet,
    setFoundingAt: async (input) => { state.updateCalls.push(input); return state.updated; },
  },
}));

const { foundingEnabled, canManageFounding } = await import("../verseArch/founding/foundingFlags.js");
const { foundingAtFor, isFoundingVerse } = await import("../verseArch/founding/foundingProjection.js");
const foundingRoutes = (await import("../verseArch/founding/foundingRoutes.js")).default;

const OPERATOR = 28;
const STRANGER = 99;
const ON = { RORA_FOUNDING_ENABLED: "true", RORA_OUTREACH_OPERATOR_USER_IDS: String(OPERATOR) };

function app() {
  const server = express();
  server.use(express.json());
  server.use("/verses", foundingRoutes);
  // Whatever answered these paths before the mount must keep answering.
  server.use((_req, res) => res.status(404).json({ code: "no_such_route" }));
  return server;
}

let originalEnv;
beforeEach(() => {
  originalEnv = { ...process.env };
  state.fleet = [];
  state.updated = null;
  state.updateCalls = [];
});
afterEach(() => { process.env = originalEnv; });

describe("the flag", () => {
  it("is off by default and on only for 1/true/on", () => {
    expect(foundingEnabled({})).toBe(false);
    for (const value of ["1", "true", "TRUE", "on"]) expect(foundingEnabled({ RORA_FOUNDING_ENABLED: value })).toBe(true);
    for (const value of ["0", "false", "off", "yes", ""]) expect(foundingEnabled({ RORA_FOUNDING_ENABLED: value })).toBe(false);
  });

  it("needs BOTH the flag and A2a's operator allowlist to manage a marker", () => {
    expect(canManageFounding(OPERATOR, ON)).toBe(true);
    expect(canManageFounding(STRANGER, ON)).toBe(false);
    expect(canManageFounding(OPERATOR, { RORA_OUTREACH_OPERATOR_USER_IDS: String(OPERATOR) })).toBe(false);
    expect(canManageFounding(OPERATOR, { RORA_FOUNDING_ENABLED: "true" })).toBe(false);
  });
});

describe("projection", () => {
  const row = { verse_id: 7, founding_at: "2026-09-22T10:00:00.000Z" };

  it("reads snake or camel rows and normalises to an ISO string", () => {
    expect(foundingAtFor(row, ON)).toBe("2026-09-22T10:00:00.000Z");
    expect(foundingAtFor({ foundingAt: "2026-09-22T10:00:00Z" }, ON)).toBe("2026-09-22T10:00:00.000Z");
    expect(foundingAtFor({ founding_at: new Date("2026-09-22T10:00:00Z") }, ON)).toBe("2026-09-22T10:00:00.000Z");
    expect(isFoundingVerse(row, ON)).toBe(true);
  });

  it("HIDES AN EXISTING MARKER with the flag off — the flag is not merely a write gate", () => {
    expect(foundingAtFor(row, {})).toBeNull();
    expect(isFoundingVerse(row, {})).toBe(false);
  });

  it("never throws and never invents a date", () => {
    for (const value of [null, undefined, "", "not a date", {}, [], 0]) {
      expect(foundingAtFor({ founding_at: value }, ON)).toBeNull();
    }
    expect(foundingAtFor(null, ON)).toBeNull();
    expect(foundingAtFor(undefined, ON)).toBeNull();
  });
});

describe("the operator routes", () => {
  it("do not exist while the flag is off — for the operator too", async () => {
    process.env = { ...originalEnv, RORA_OUTREACH_OPERATOR_USER_IDS: String(OPERATOR) };
    delete process.env.RORA_FOUNDING_ENABLED;
    const list = await request(app()).get("/verses/founding").set("x-test-user", String(OPERATOR));
    expect(list.status).toBe(404);
    expect(list.body.code).toBe("no_such_route");
    const set = await request(app()).post("/verses/9/founding").set("x-test-user", String(OPERATOR)).send({});
    expect(set.status).toBe(404);
    expect(state.updateCalls).toHaveLength(0);
  });

  it("are indistinguishable from a missing route for a signed-in non-operator", async () => {
    process.env = { ...originalEnv, ...ON };
    const response = await request(app()).post("/verses/9/founding").set("x-test-user", String(STRANGER)).send({});
    expect(response.status).toBe(404);
    expect(response.body.code).toBe("no_such_route");
    expect(state.updateCalls).toHaveLength(0);
  });

  it("require a session while the flag is on", async () => {
    process.env = { ...originalEnv, ...ON };
    expect((await request(app()).get("/verses/founding")).status).toBe(401);
  });

  it("let the operator set a marker, with the SERVER's date", async () => {
    process.env = { ...originalEnv, ...ON };
    state.updated = { verse_id: 9, slug: "salt-line", founding_at: "2026-09-22T12:00:00.000Z" };
    const before = Date.now();
    const response = await request(app())
      .post("/verses/9/founding")
      .set("x-test-user", String(OPERATOR))
      .send({ founding: true, foundingAt: "1999-01-01T00:00:00.000Z" });
    expect(response.status).toBe(200);
    expect(response.body.verse).toMatchObject({ verseId: 9, foundingAt: "2026-09-22T12:00:00.000Z" });
    expect(state.updateCalls).toHaveLength(1);
    // A caller cannot backdate a marker: the date is the server's own.
    const sent = new Date(state.updateCalls[0].at).getTime();
    expect(sent).toBeGreaterThanOrEqual(before);
    expect(state.updateCalls[0].verseId).toBe(9);
  });

  it("clears a marker on `founding: false`", async () => {
    process.env = { ...originalEnv, ...ON };
    state.updated = { verse_id: 9, slug: "salt-line", founding_at: null };
    const response = await request(app())
      .post("/verses/9/founding").set("x-test-user", String(OPERATOR)).send({ founding: false });
    expect(response.status).toBe(200);
    expect(state.updateCalls[0].at).toBeNull();
    expect(response.body.verse.foundingAt).toBeNull();
  });

  it("refuses a bad id and answers 404 for a Verse that is not there", async () => {
    process.env = { ...originalEnv, ...ON };
    const bad = await request(app()).post("/verses/abc/founding").set("x-test-user", String(OPERATOR)).send({});
    expect(bad.status).toBe(400);
    expect(state.updateCalls).toHaveLength(0);
    state.updated = null;
    const missing = await request(app()).post("/verses/404/founding").set("x-test-user", String(OPERATOR)).send({});
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe("verse_not_found");
  });

  it("lists the fleet without leaking anything but identity and the date", async () => {
    process.env = { ...originalEnv, ...ON };
    state.fleet = [{ verse_id: 9, slug: "salt-line", owner_user_id: 5, founding_at: "2026-09-22T12:00:00.000Z" }];
    const response = await request(app()).get("/verses/founding").set("x-test-user", String(OPERATOR));
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(Object.keys(response.body.verses[0]).sort()).toEqual(["foundingAt", "ownerUserId", "slug", "verseId"]);
  });
});

describe("the marker grants nothing", () => {
  it("is absent from every capability, role and entitlement source", async () => {
    // A marker is a date on a Verse. If it ever becomes an input to authority,
    // this test is where that shows up.
    const { readFileSync } = await import("node:fs");
    const authority = [
      "verseArch/founding/foundingFlags.js",
      "verseArch/founding/foundingProjection.js",
      "verseArch/founding/foundingRoutes.js",
      "verseArch/founding/foundingModel.js",
    ].map((file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")).join("\n");
    for (const forbidden of ["capability", "privilege", "entitlement", "backer", "grantScope", "role:"]) {
      expect(authority.toLowerCase()).not.toContain(`${forbidden.toLowerCase()}(`);
    }
  });

  it("is not read by the backer badge contract, and does not read it", async () => {
    const { readFileSync } = await import("node:fs");
    const backer = readFileSync(new URL("../roraArch/contracts/backerBadge.js", import.meta.url), "utf8");
    expect(backer).not.toContain("founding");
    const projection = readFileSync(new URL("../verseArch/founding/foundingProjection.js", import.meta.url), "utf8");
    expect(projection).not.toContain("backer");
  });
});
