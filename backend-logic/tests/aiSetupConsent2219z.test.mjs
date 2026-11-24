/**
 * 2.2.19z (owner, 23 Nov, #2679): the AI setup sheet's consent, per account.
 *   GET  /rora/main/verse-create/ai-consent -> { consented, consentedAt, copyVersion }
 *   POST /rora/main/verse-create/ai-consent { copyVersion } -> { consented: true, consentedAt }
 * Contract, idempotency (through the REAL settings-document updater, a
 * concurrent save included), auth, CSRF, the REAL main router's middleware,
 * the settings answers (unchanged) and erasure coverage.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/aiSetupConsent2219z.test.mjs
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ row: null, saved: [] }));
vi.mock("../shared/db.js", () => {
  const chain = (table) => {
    const q = new Proxy({}, { get: (_t, prop) => (prop === "then" ? (resolve) => resolve({ data: [], error: null })
      : prop === "maybeSingle" || prop === "single" ? async () => ({ data: table === "rora" ? { birth_date: "1990-01-01" } : null, error: null }) : () => q) });
    return q;
  };
  return { supabase: { from: (table) => chain(table), rpc: async () => ({ data: null, error: null }) } };
});
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) } }));
vi.mock("../roraArch/models/settingsModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getSettingsRow: vi.fn(async () => mocks.row),
  saveSettingsChoices: vi.fn(async (userId, settings) => { mocks.saved.push(settings); return { userId, settings, updatedAt: "2026-11-23T00:00:00Z", source: "db" }; }),
}));
vi.mock("../roraArch/models/identityModel.js", async (importOriginal) => ({ ...(await importOriginal()), findUserById: vi.fn(async () => ({ id: 30, username: "t30", name: "T" })), updateDisplayName: vi.fn() }));
vi.mock("../roraArch/services/recommendationService.js", async (importOriginal) => ({ ...(await importOriginal()), invalidateSnapshotCache: vi.fn() }));

const consent = await import("../roraArch/contracts/aiSetupConsent.js");
const { createAiSetupConsentHandlers } = await import("../roraArch/services/aiSetupConsentService.js");
const { createSettingsDocumentUpdater } = await import("../roraArch/contracts/settingsDocumentUpdate.js");
const { aiSetupConsentSchema } = await import("../roraArch/schemas/aiSetupConsentSchema.js");

const COPY = "ai-setup-2026-11-23";
const res = () => ({ statusCode: 200, headers: {}, status(s) { this.statusCode = s; return this; }, set(k, v) { this.headers[k] = v; return this; }, json(b) { this.body = b; return this; } });

/** An in-memory settings row behind the REAL optimistic updater (40001 on a stale read, as save_main_settings_choices_v1). */
function store(initial = null, { conflictOnce = null } = {}) {
  const db = { row: initial ? { settings: initial, updatedAt: "t0" } : null, writes: 0, n: 0 };
  const read = async () => (db.row ? { settings: JSON.parse(JSON.stringify(db.row.settings)), updatedAt: db.row.updatedAt } : null);
  const update = createSettingsDocumentUpdater({
    read,
    save: async (_userId, settings, expected) => {
      if (conflictOnce) { const other = conflictOnce; conflictOnce = null; db.row = { settings: other(db.row?.settings || {}), updatedAt: `t${++db.n}` }; }
      if ((db.row?.updatedAt || null) !== expected) throw Object.assign(new Error("settings_changed_reload"), { code: "40001" });
      db.writes += 1;
      db.row = { settings, updatedAt: `t${++db.n}` };
      return { settings, updatedAt: db.row.updatedAt };
    },
  });
  return { db, read, update };
}
const clock = (iso) => () => new Date(iso);

describe("the rule (contracts/aiSetupConsent.js)", () => {
  test("absent or malformed reads as not consented; a stored record reads back", () => {
    expect(consent.readAiSetupConsent(null)).toEqual({ consented: false, consentedAt: null, copyVersion: null });
    expect(consent.readAiSetupConsent({ aiSetupConsent: { consentedAt: "nope", copyVersion: COPY } }).consented).toBe(false);
    expect(consent.readAiSetupConsent({ aiSetupConsent: { consentedAt: "2026-11-23T10:00:00.000Z", copyVersion: "BAD" } }).consented).toBe(false);
    expect(consent.readAiSetupConsent({ aiSetupConsent: { consentedAt: "2026-11-23T10:00:00.000Z", copyVersion: COPY } }))
      .toEqual({ consented: true, consentedAt: "2026-11-23T10:00:00.000Z", copyVersion: COPY });
  });
  test("first consent stores it; the same or an older copyVersion changes nothing; a newer one replaces it and keeps the first consentedAt", () => {
    const first = consent.applyAiSetupConsent({ privacy: { a: 1 } }, COPY, "2026-11-23T10:00:00.000Z");
    expect(first).toEqual({ privacy: { a: 1 }, aiSetupConsent: { consentedAt: "2026-11-23T10:00:00.000Z", copyVersion: COPY, copyVersionAt: "2026-11-23T10:00:00.000Z" } });
    expect(consent.applyAiSetupConsent(first, COPY, "2026-11-24T10:00:00.000Z")).toBeNull();
    expect(consent.applyAiSetupConsent(first, "ai-setup-2026-11-01", "2026-11-24T10:00:00.000Z")).toBeNull();
    const newer = consent.applyAiSetupConsent(first, "ai-setup-2026-12-02", "2026-12-02T09:00:00.000Z");
    expect(newer.aiSetupConsent).toEqual({ consentedAt: "2026-11-23T10:00:00.000Z", copyVersion: "ai-setup-2026-12-02", copyVersionAt: "2026-12-02T09:00:00.000Z" });
    expect(() => consent.applyAiSetupConsent({}, "Bad Version", "2026-11-23T10:00:00.000Z")).toThrow();
  });
  test("withoutAiSetupConsent drops only that section", () => {
    const doc = { privacy: { a: 1 }, aiSetupConsent: { consentedAt: "x", copyVersion: COPY } };
    expect(consent.withoutAiSetupConsent(doc)).toEqual({ privacy: { a: 1 } });
    expect(doc.aiSetupConsent).toBeDefined();
    const plain = { privacy: { a: 1 } };
    expect(consent.withoutAiSetupConsent(plain)).toBe(plain);
  });
  test("copyVersion must match ^[a-z0-9-]{1,40}$", () => {
    for (const ok of [COPY, "a", "x".repeat(40), "v2-0"]) expect(aiSetupConsentSchema.safeParse({ copyVersion: ok }).success, ok).toBe(true);
    for (const bad of ["", "x".repeat(41), "AI-setup", "ai setup", "ai_setup", "ai.setup", null, 7]) expect(aiSetupConsentSchema.safeParse({ copyVersion: bad }).success, String(bad)).toBe(false);
    expect(aiSetupConsentSchema.safeParse({}).success).toBe(false);
  });
});

describe("the handlers (contract and idempotency)", () => {
  test("GET before any consent: 200 { consented: false, consentedAt: null, copyVersion: null }, private no-store", async () => {
    const s = store({ privacy: { a: 1 } });
    const h = createAiSetupConsentHandlers({ read: s.read, update: s.update });
    const r = res();
    await h.getAiSetupConsent({ user: { id: 30 } }, r);
    expect([r.statusCode, r.body, r.headers["Cache-Control"]]).toEqual([200, { consented: false, consentedAt: null, copyVersion: null }, "private, no-store"]);
  });
  test("POST then GET (another device): consented with the first consentedAt; a repeat writes nothing and keeps it; other sections are untouched", async () => {
    const s = store({ privacy: { a: 1 }, legal: { acceptedTermsVersion: "2026-03-12" } });
    const first = createAiSetupConsentHandlers({ read: s.read, update: s.update, now: clock("2026-11-23T21:00:00.000Z") });
    let r = res();
    await first.recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: COPY } }, r);
    expect([r.statusCode, r.body]).toEqual([200, { consented: true, consentedAt: "2026-11-23T21:00:00.000Z" }]);
    expect(s.db.writes).toBe(1);
    const later = createAiSetupConsentHandlers({ read: s.read, update: s.update, now: clock("2026-11-24T08:00:00.000Z") });
    r = res();
    await later.recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: COPY } }, r);
    expect([r.statusCode, r.body]).toEqual([200, { consented: true, consentedAt: "2026-11-23T21:00:00.000Z" }]);
    expect(s.db.writes).toBe(1);
    r = res();
    await later.getAiSetupConsent({ user: { id: 30 } }, r);
    expect(r.body).toEqual({ consented: true, consentedAt: "2026-11-23T21:00:00.000Z", copyVersion: COPY });
    expect(s.db.row.settings.privacy).toEqual({ a: 1 });
    expect(s.db.row.settings.legal).toEqual({ acceptedTermsVersion: "2026-03-12" });
  });
  test("a newer copyVersion replaces the stored one (first consentedAt kept); an older one never downgrades it", async () => {
    const s = store({ aiSetupConsent: { consentedAt: "2026-11-23T21:00:00.000Z", copyVersion: COPY, copyVersionAt: "2026-11-23T21:00:00.000Z" } });
    const h = createAiSetupConsentHandlers({ read: s.read, update: s.update, now: clock("2026-12-02T09:00:00.000Z") });
    let r = res();
    await h.recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: "ai-setup-2026-12-02" } }, r);
    expect(r.body).toEqual({ consented: true, consentedAt: "2026-11-23T21:00:00.000Z" });
    r = res();
    await h.recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: COPY } }, r);
    r = res();
    await h.getAiSetupConsent({ user: { id: 30 } }, r);
    expect(r.body).toEqual({ consented: true, consentedAt: "2026-11-23T21:00:00.000Z", copyVersion: "ai-setup-2026-12-02" });
  });
  test("an account with no settings row yet gets one with only the consent; a settings save that lands mid-write is kept", async () => {
    const empty = store(null);
    let r = res();
    await createAiSetupConsentHandlers({ read: empty.read, update: empty.update, now: clock("2026-11-23T21:00:00.000Z") })
      .recordAiSetupConsent({ user: { id: 31 }, body: { copyVersion: COPY } }, r);
    expect(r.statusCode).toBe(200);
    expect(Object.keys(empty.db.row.settings)).toEqual(["aiSetupConsent"]);
    const racing = store({ privacy: { a: 1 } }, { conflictOnce: (doc) => ({ ...doc, privacy: { a: 2 } }) });
    r = res();
    await createAiSetupConsentHandlers({ read: racing.read, update: racing.update, now: clock("2026-11-23T21:00:00.000Z") })
      .recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: COPY } }, r);
    expect(r.statusCode).toBe(200);
    expect(racing.db.row.settings.privacy).toEqual({ a: 2 });
    expect(racing.db.row.settings.aiSetupConsent.copyVersion).toBe(COPY);
  });
  test("per account: the session's user, never a body field; no user is 401; a store failure is 503, never a false 'consented'", async () => {
    const s = store(null);
    const h = createAiSetupConsentHandlers({ read: s.read, update: s.update });
    let r = res();
    await h.recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: COPY, userId: 99 } }, r);
    expect(r.statusCode).toBe(200);
    r = res();
    await h.getAiSetupConsent({ body: {} }, r);
    expect(r.statusCode).toBe(401);
    r = res();
    await h.recordAiSetupConsent({ body: { copyVersion: COPY } }, r);
    expect(r.statusCode).toBe(401);
    const down = createAiSetupConsentHandlers({ read: async () => { throw new Error("down"); }, update: async () => { throw new Error("down"); } });
    r = res();
    await down.getAiSetupConsent({ user: { id: 30 } }, r);
    expect([r.statusCode, r.body.code]).toEqual([503, "ai_consent_unavailable"]);
    r = res();
    await down.recordAiSetupConsent({ user: { id: 30 }, body: { copyVersion: COPY } }, r);
    expect([r.statusCode, r.body.code]).toEqual([503, "ai_consent_unavailable"]);
  });
});

describe("on the REAL main router, behind auth and CSRF", () => {
  test("GET and POST /verse-create/ai-consent: requireAuth first, a rate limit, the schema on POST, the handler last", async () => {
    const { default: router } = await import("../roraArch/mainController.js");
    const { default: requireAuth } = await import("../middlewares/requireAuth.js");
    const svc = await import("../roraArch/services/aiSetupConsentService.js");
    const routes = router.stack.filter((l) => l.route?.path === "/verse-create/ai-consent");
    expect(routes.map((l) => Object.keys(l.route.methods)[0]).sort()).toEqual(["get", "post"]);
    for (const l of routes) {
      const stack = l.route.stack.map((s) => s.handle);
      const isPost = Boolean(l.route.methods.post);
      expect(stack[0]).toBe(requireAuth);
      expect(stack.length).toBe(isPost ? 4 : 3);
      expect(stack.at(-1)).toBe(isPost ? svc.recordAiSetupConsent : svc.getAiSetupConsent);
    }
    const post = routes.find((l) => l.route.methods.post).route.stack[2].handle;
    const r = res();
    let called = false;
    post({ body: { copyVersion: "NOT OK" } }, r, () => { called = true; });
    expect([called, r.statusCode]).toEqual([false, 400]);
  }, 30000);
  test("no session: requireAuth answers 401 before the handler", async () => {
    const { default: requireAuth } = await import("../middlewares/requireAuth.js");
    const r = res();
    let called = false;
    await requireAuth({ session: {}, method: "GET", path: "/verse-create/ai-consent", headers: {}, get: () => undefined }, r, () => { called = true; });
    expect([called, r.statusCode]).toEqual([false, 401]);
  });
  test("CSRF: no exemption in server.js covers the route, and the double-submit check refuses a POST without the token", async () => {
    const source = readFileSync(new URL("../server.js", import.meta.url), "utf8");
    const block = source.slice(source.indexOf("app.use(csrfDoubleSubmit(["), source.indexOf("]));", source.indexOf("app.use(csrfDoubleSubmit([")));
    const exempt = [...block.matchAll(/^\s*"([^"]+)"/gm)].map((m) => m[1]);
    expect(exempt.length).toBeGreaterThan(3);
    const path = "/rora/main/verse-create/ai-consent";
    expect(exempt.filter((p) => path.startsWith(p))).toEqual([]);
    const { default: csrfDoubleSubmit } = await import("../middlewares/csrfDoubleSubmit.js");
    const r = res();
    let called = false;
    await csrfDoubleSubmit(exempt)({ method: "POST", path, originalUrl: path, url: path, cookies: {}, headers: {}, get: () => undefined }, r, () => { called = true; });
    expect(called).toBe(false);
    expect(r.statusCode).toBe(403);
  });
});

describe("the settings answers stay as they were; erasure", () => {
  beforeEach(() => { mocks.saved.length = 0; mocks.row = { settings: { settings_version: 3, privacy: { showOnlineStatus: true }, aiSetupConsent: { consentedAt: "2026-11-23T21:00:00.000Z", copyVersion: COPY } }, updatedAt: "2026-11-23T21:00:00Z", source: "db" }; });
  const sreq = (body) => ({ user: { id: 30, username: "t30", name: "T" }, session: { user: { id: 30, username: "t30", name: "T" } }, body, get: () => undefined });
  test("GET /settings leaves the consent out", async () => {
    const { getSettings } = await import("../roraArch/services/settingsService.js");
    const r = res();
    await getSettings(sreq(undefined), r);
    expect(r.statusCode).toBe(200);
    expect(r.body.settings.aiSetupConsent).toBeUndefined();
    expect(r.body.settings.privacy.showOnlineStatus).toBe(true);
  });
  test("PATCH /settings keeps the stored consent, leaves it out of the answer, and refuses a patch that names it", async () => {
    const { updateSettings } = await import("../roraArch/services/settingsService.js");
    let r = res();
    await updateSettings(sreq({ privacy: { showOnlineStatus: false } }), r);
    expect(r.statusCode).toBe(200);
    expect(mocks.saved.at(-1).aiSetupConsent).toEqual({ consentedAt: "2026-11-23T21:00:00.000Z", copyVersion: COPY });
    expect(r.body.settings.aiSetupConsent).toBeUndefined();
    r = res();
    await updateSettings(sreq({ aiSetupConsent: { consentedAt: "2020-01-01T00:00:00.000Z", copyVersion: "x" } }), r);
    expect(r.statusCode).toBe(400);
    expect(mocks.saved).toHaveLength(1);
  });
  test("erasure: the consent lives in rora_main_settings, which account deletion purges", async () => {
    const { DELETION_MANIFEST, DISPOSITION } = await import("../roraArch/contracts/accountDeletion.js");
    expect(DELETION_MANIFEST.filter((e) => e.table === "rora_main_settings")).toEqual([{ table: "rora_main_settings", columns: ["user_id"], disposition: DISPOSITION.PURGE }]);
    const service = readFileSync(new URL("../roraArch/services/aiSetupConsentService.js", import.meta.url), "utf8");
    expect(service).toMatch(/import \{ getSettingsRow, updateSettingsDocument \} from "\.\.\/models\/settingsModel\.js"/);
    const model = readFileSync(new URL("../roraArch/models/settingsModel.js", import.meta.url), "utf8");
    expect(model).toMatch(/\.from\("rora_main_settings"\)/);
    expect(model).toMatch(/save_main_settings_choices_v1/);
  });
});
