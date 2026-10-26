/**
 * VERSE-B6S2 SR-CE9-01 (iMac #813): an invite token in the path never reaches
 * the logs, on any failing route that carries one.
 *
 * The REAL Verse controller (routes /join/:token GET and POST, /:id/invites/:token
 * DELETE) and the REAL shared logger factory with its minimizer, writing to a
 * capture stream. The invite read fails (a statement timeout), so each route
 * takes its logged 500 branch. Only a synthetic token is used.
 *
 * Run: npx vitest run tests/verseB6S2InviteLogPrivacy.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-invite-log.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-invite-log.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-invite-log-not-a-real-key";
  return { memory: null, lines: [] };
});

vi.mock("../shared/logger.js", async (importOriginal) => {
  const actual = await importOriginal();
  const destination = { write: (line) => { mocks.lines.push(String(line)); } };
  return { ...actual, logger: actual.createLogger({ destination, pretty: false }) };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
vi.mock("../shared/db.js", () => ({
  supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
const auth = (req, res, next) => {
  const id = Number(req.get("x-test-user"));
  if (id) req.user = { id };
  return next();
};
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, res, next) => auth(req, res, () => (req.user ? next() : res.status(401).end())) }));
vi.mock("../middlewares/optionalAuth.js", () => ({ default: auth }));
vi.mock("../shared/rateLimit.js", async (importOriginal) => ({ ...(await importOriginal()), rateLimitKeyed: async () => ({ allowed: true }) }));

const { default: verseController } = await import("../verseArch/verseController.js");
const { logger } = await import("../shared/logger.js");

const app = express();
app.use(express.json());
app.use("/verses", verseController);

// A synthetic invite token, shaped like generateInviteToken's (43 base64url).
const TOKEN = "Zq7Xw2Pp9Lm4Rt8Vb1Nc6Hd3Jk5Gf0Sa_Ye-Ui2Oo4Ww";

beforeEach(() => {
  mocks.lines = [];
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: 81, slug: "harbour", owner_user_id: 7, status: "active", visibility: "invite_only", governance: null, compiled_payload: {} }],
    verse_memberships: [{ id: 1, verse_id: 81, user_id: 7, role: "owner", subaccount_id: 701, status: "active", metadata: {} }],
  }, { rpc: { lifecycle_hidden_subjects: () => [] }, failures: { "verse_invites:select": { code: "57014", message: "canceling statement due to statement timeout" } } });
});

const logged = () => mocks.lines.join("\n");

describe("SR-CE9-01: failing invite routes log the route template, never the token", () => {
  test.each([
    ["preview", (r) => r.get(`/verses/join/${TOKEN}`), "/verses/join/:token"],
    ["accept", (r) => r.post(`/verses/join/${TOKEN}`).set("x-test-user", "9"), "/verses/join/:token"],
    ["revoke by token", (r) => r.delete(`/verses/81/invites/${TOKEN}`).set("x-test-user", "7"), "/verses/:id/invites/:token"],
  ])("%s: the database fails → 500; the log names the template and holds no token", async (_label, send, template) => {
    const res = await send(request(app));
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);
    expect(mocks.lines.length).toBeGreaterThan(0);
    expect(logged()).not.toContain(TOKEN);
    expect(logged()).not.toContain(TOKEN.slice(0, 16));
    expect(logged()).toContain(template);
  });

  test("the logger boundary itself: a concrete credential path in any field is redacted", () => {
    logger.error({ route: `/verses/join/${TOKEN}`, path: `/verses/81/invites/${TOKEN}`, extra: { next: `/verses/draft-preview/${TOKEN}?x=1` } }, `failed at /verses/join/${TOKEN}`);
    const text = logged();
    expect(text).not.toContain(TOKEN);
    expect(text).toContain("/verses/join/[credential omitted]");
    expect(text).toContain("/verses/81/invites/[credential omitted]");
  });

  test("controls: invite ids, UUIDs and route templates are kept", () => {
    logger.error({ route: "/verses/81/invites/id/5", resource: "/verses/81/resources/00000000-0000-4000-8000-000000000001", tpl: "/verses/:id/invites/:token" }, "control");
    const text = logged();
    expect(text).toContain("/verses/81/invites/id/5");
    expect(text).toContain("00000000-0000-4000-8000-000000000001");
    expect(text).toContain("/verses/:id/invites/:token");
  });
});
