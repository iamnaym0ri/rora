// VERSE-B6S2 CP-05 readiness (revision 2 turn 23): the add-on offer follows the
// Verse's own Command Panel (S11, owner O1/O15, LG-ALL-SVC-01).
//
// GET /verses/:id/services used to list every registered add-on to every Verse,
// so Showcase was offered an Analytics add-on its panel has no section for.
// The route now offers an add-on only where the Verse's stored manifest declares
// its section available, says what it left out, and refuses to attach the rest
// before any write. The outlet itself stays recipe-blind (mocked here; its own
// proofs are serviceBindingOutletPgProof). The manifests are the real
// compiler's, after the S2-17 declarations (Showcase moderation on).
//
// Run: SUPABASE_URL=http://127.0.0.1:9 npx vitest run tests/verseB6S2Cp05Readiness.test.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-cp05.env";
  process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "b6s2-cp05-not-a-real-key";
  return { verse: null, readServices: null, attach: null };
});

vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const id = Number(req.get("x-test-user"));
    if (!id) return res.status(401).json({ code: "UNAUTHENTICATED" });
    req.user = { id };
    return next();
  },
}));
vi.mock("../shared/rateLimit.js", async (importOriginal) => ({
  ...(await importOriginal()),
  rateLimitKeyed: async () => ({ allowed: true }),
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: async () => mocks.verse,
  fetchActiveMembership: async () => null,
}));
vi.mock("../verseArch/serviceOutlet/serviceOutletService.js", () => ({
  serviceOutlet: {
    readServices: (...args) => mocks.readServices(...args),
    attach: (...args) => mocks.attach(...args),
  },
}));

const { default: servicesRouter } = await import("../verseArch/serviceOutlet/serviceOutletRoutes.js");
const { PRODUCTION_SERVICE_REGISTRY } = await import("../verseArch/serviceOutlet/serviceRegistry.js");

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.resolve(here, "../../shared/contracts/verseCommandPanel/v1/fixtures");
const require = createRequire(import.meta.url);
const tc = require("../verseArch/templateCompiler/index.cjs");

const OWNER = 7;
function compiled(archetype, recipe) {
  const r = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
  const cfg = { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name: "P", slug: "p",
    archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter };
  return tc.compileVersePayload("aesthetic_club", cfg, { verseId: 61 }).payload;
}
const PAYLOAD = {
  reader: compiled("editorial_journal", "reader"),
  showcase_wall: compiled("gallery_showcase", "showcase_wall"),
  channel_hub: compiled("chat_community", "channel_hub"),
};
const ALL = PRODUCTION_SERVICE_REGISTRY.list();
const keyFor = (section) => ALL.find((d) => d.panelSection === section)?.serviceKey;

const app = express();
app.use(express.json());
app.use("/verses", servicesRouter);
const get = () => request(app).get("/verses/61/services").set("x-test-user", String(OWNER));
const attach = (serviceKey) => request(app).post(`/verses/61/services/${serviceKey}/attach`).set("x-test-user", String(OWNER)).send({});

beforeEach(() => {
  mocks.attach = vi.fn(async ({ serviceKey }) => ({ ok: true, serviceKey, state: "active" }));
  mocks.readServices = vi.fn(async () => ({
    ok: true, outletSchemaVersion: 1, state: "ok", reason: null, attached: [],
    available: ALL.map((d) => ({ serviceKey: d.serviceKey, label: d.label, panelSection: d.panelSection })),
    tapsReadable: true, resultsReadable: true,
  }));
});
const verseWith = (payload) => ({ verse_id: 61, owner_user_id: OWNER, status: "active", governance: null, compiled_payload: payload });

describe("S11/O1: the add-on offer follows the Verse's declared sections", () => {
  test("the registry has exactly one add-on per section (moderation, analytics)", () => {
    expect(ALL.map((d) => d.panelSection).sort()).toEqual(["analytics", "moderation"]);
  });

  test("Showcase (moderation declared, analytics not applicable): only the moderation add-on is offered; analytics is withheld with its reason", async () => {
    mocks.verse = verseWith(PAYLOAD.showcase_wall);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.services.available.map((s) => s.panelSection)).toEqual(["moderation"]);
    expect(res.body.services.offer).toEqual({ scope: "declared_sections",
      withheld: [{ serviceKey: keyFor("analytics"), panelSection: "analytics", reason: "section_not_in_this_verse" }] });
  });

  test.each([["reader"], ["channel_hub"]])("%s declares both sections: both add-ons are offered, nothing withheld", async (recipe) => {
    mocks.verse = verseWith(PAYLOAD[recipe]);
    const res = await get();
    expect(res.body.services.available.map((s) => s.panelSection).sort()).toEqual(["analytics", "moderation"]);
    expect(res.body.services.offer).toEqual({ scope: "declared_sections", withheld: [] });
  });

  test("an unreadable manifest keeps the earlier, unfiltered offer and says so", async () => {
    mocks.verse = verseWith(null);
    const res = await get();
    expect(res.body.services.available).toHaveLength(ALL.length);
    expect(res.body.services.offer.scope).toBe("unfiltered");
  });

  test("an unavailable outlet read passes through unchanged (no offer invented)", async () => {
    mocks.verse = verseWith(PAYLOAD.showcase_wall);
    mocks.readServices = vi.fn(async () => ({ ok: true, state: "unavailable", reason: "read_failed", attached: [], available: [] }));
    const res = await get();
    expect(res.body.services.available).toEqual([]);
    expect(res.body.services.offer).toEqual({ scope: "declared_sections", withheld: [] });
  });

  test("attaching the analytics add-on to a Showcase Verse → 409 SERVICE_NOT_OFFERED before the outlet is called", async () => {
    mocks.verse = verseWith(PAYLOAD.showcase_wall);
    const res = await attach(keyFor("analytics"));
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: "SERVICE_NOT_OFFERED", reason: "section_not_in_this_verse", panelSection: "analytics" });
    expect(mocks.attach).not.toHaveBeenCalled();
  });

  test("attaching the moderation add-on to a Showcase Verse reaches the outlet", async () => {
    mocks.verse = verseWith(PAYLOAD.showcase_wall);
    const res = await attach(keyFor("moderation"));
    expect(res.status).toBe(200);
    expect(mocks.attach).toHaveBeenCalledTimes(1);
  });

  test("an unknown add-on still gets the outlet's own answer (no section check invents one)", async () => {
    mocks.verse = verseWith(PAYLOAD.showcase_wall);
    mocks.attach = vi.fn(async () => ({ ok: false, reason: "unknown_service" }));
    const res = await attach("no_such_service");
    expect(mocks.attach).toHaveBeenCalledTimes(1);
    expect(res.status).not.toBe(200);
  });

  // Wire fixtures for android's CP-05 round (UPDATE_CONTRACT_FIXTURES=1 refreshes).
  const fixture = (name, note, resultState, res) => {
    const body = { ...res.body, traceId: "<trace id>" };
    const text = `${JSON.stringify({ contract: "C6-S2-SVC-OFFER", case: note, resultState, status: res.status, body }, null, 2)}\n`;
    const file = path.join(fixtureDir, `${name}.json`);
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    expect(fs.readFileSync(file, "utf8")).toBe(text);
  };
  test("fixtures: services.list.showcase and services.attach.not-offered", async () => {
    mocks.verse = verseWith(PAYLOAD.showcase_wall);
    fixture("services.list.showcase", "A Showcase Verse's add-ons: only the moderation add-on is offered; analytics is withheld (no Analytics section).", "confirmed", await get());
    fixture("services.attach.not-offered", "Attaching the analytics add-on to a Showcase Verse: refused before any write.", "refused_invalid", await attach(keyFor("analytics")));
  });
});

// Every committed wire fixture states the result class C6-S2-RS gives its
// status and body (the per-suite checks cover only their own cases; this covers
// the lifecycle, design-visual and add-on fixtures captured in the pg proofs).
describe("every fixture's resultState is what C6-S2-RS classifies", () => {
  const RS = JSON.parse(fs.readFileSync(path.resolve(fixtureDir, "../result-states.json"), "utf8"));
  const classify = (status, body) => {
    if (status >= 200 && status < 300) {
      if (body?.outcome?.state === "partially_applied") return "partial";
      if (status === 202 || body?.pending === true) return "pending_review";
      return "confirmed";
    }
    if (status === 409 && RS.staleCodes.includes(body?.code)) return "stale";
    if (status === 401 || status === 403) return "refused_permission";
    if ([400, 404, 409, 413, 415, 422].includes(status)) return "refused_invalid";
    if (status === 429 || (status === 503 && body?.code)) return "unavailable";
    return "uncertain";
  };
  const wire = fs.readdirSync(fixtureDir).filter((name) => name.endsWith(".json"))
    .map((name) => [name, JSON.parse(fs.readFileSync(path.join(fixtureDir, name), "utf8"))])
    .filter(([, f]) => typeof f.status === "number" && typeof f.resultState === "string");
  // Field-level fixtures: the request succeeded (200) and the fixture names the
  // state of ONE field (C6-S2-RES-PENDING `pendingMine: null`; C6-S2-WORK-HELD
  // `image.kind: "unavailable"`). Named here so that any other mismatch fails.
  const FIELD_LEVEL = { "resources.list.pending-unavailable.json": "partial", "showcase.work-image.held-author.json": "pending_review" };
  test("there are wire fixtures to check", () => { expect(wire.length).toBeGreaterThan(80); });
  test.each(wire)("%s", (name, f) => {
    if (FIELD_LEVEL[name]) {
      expect(f.status).toBe(200);
      expect(f.resultState).toBe(FIELD_LEVEL[name]);
      return;
    }
    expect(classify(f.status, f.body)).toBe(f.resultState);
  });
});
