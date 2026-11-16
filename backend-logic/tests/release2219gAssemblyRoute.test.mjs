// Release 2.2.19g (owner brief B3, B4, B5): POST /verses/generate reports its progress, explains its decisions,
// refuses an unusable picture before anything is created, and never answers 502.
//
// The real route handler with the planner and resolver replaced by recording doubles (no model spend, no Verse
// rows), and the REAL picture check, progress store and explanation composer.
import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import sharp from "sharp";

const h = vi.hoisted(() => ({
  logs: [],
  planCalls: [],
  resolveCalls: [],
  discards: [],
  files: null,
  planResult: null,
  resolveResult: null,
  visualsOk: true,
  planHook: null,
}));

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", async (importOriginal) => {
  const actual = await importOriginal();
  const { Writable } = await import("node:stream");
  const sink = new Writable({ write(chunk, _encoding, callback) { h.logs.push(String(chunk)); callback(); } });
  return { ...actual, logger: actual.createLogger({ destination: sink, pretty: false }) };
});
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const userId = Number(req.get("x-test-user"));
    if (!userId) return res.status(401).json({});
    req.user = { id: userId };
    return next();
  },
}));
vi.mock("../middlewares/multer.js", () => ({
  uploadVerseGeneration: { fields: () => (req, _res, next) => { if (h.files) req.files = h.files; next(); } },
}));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ moderateVerseIdentityField: async () => ({ blocked: false }) }));
vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseBySlug: async () => null,
  fetchVerseById: async (id) => ({ verse_id: id, visibility: "public", builder_config: {} }),
}));
vi.mock("../verseArch/translation/core/choiceSpace.mjs", () => ({
  SELF_VERSE_TEMPLATE_KEY: "aesthetic_club",
  findLayout: (space, id) => (space?.layouts || []).find((entry) => entry.id === id) || null,
  findPreset: (space, key) => (space?.presets || []).find((entry) => entry.presetKey === key) || null,
}));
vi.mock("../verseArch/translation/core/planner.mjs", () => ({
  PLANNER_ERROR: { DESCRIPTION_NEEDS_DETAIL: "description_needs_detail", DESCRIPTION_OUT_OF_SCOPE: "description_out_of_scope" },
  generatePlan: async (input) => {
    h.planCalls.push(input);
    if (h.planHook) await h.planHook(input);
    input.progress?.begin?.("understanding", "Reading.");
    input.progress?.done?.("understanding", "Understood.");
    input.progress?.done?.("choosing", "Chose.");
    input.progress?.done?.("designing", "Designed.");
    input.progress?.done?.("writing", "Wrote.");
    return h.planResult();
  },
}));
vi.mock("../verseArch/translation/core/modelProvider.mjs", () => ({
  ModelProviderError: class ModelProviderError extends Error {
    constructor(code, message, { retryable = false } = {}) { super(message); this.code = code; this.retryable = retryable; }
  },
  modelProvider: { isConfigured: () => true },
}));
vi.mock("../intelligenceArch/index.mjs", () => ({
  withInvocationObserver: (_observer, fn) => fn(),
  createLedger: () => ({ openRun: async () => "run-1", completeRun: async () => {} }),
}));
vi.mock("../verseArch/translation/core/resolver.mjs", () => ({
  RESOLVER_STEP: { CREATE: "create", PRESENTATION: "presentation" },
  resolvePlan: async (input) => { h.resolveCalls.push(input); return h.resolveResult(input); },
}));
vi.mock("../verseArch/translation/core/registry.mjs", () => ({
  adapterFor: () => null,
  recipeIds: () => ["editorial_journal.reader"],
}));
vi.mock("../verseArch/configCore/routeCapabilityRegistry.js", () => ({ declareRoute: () => {} }));
vi.mock("../verseArch/lifecycle/verseLifecycleService.js", () => ({
  discardVerse: async (input) => { h.discards.push(input); return { ok: true }; },
  DISCARD_ORIGIN: { REROLL: "reroll", GENERATION_FAILURE: "generation_failure", OPERATOR_CLEANUP: "operator_cleanup" },
}));
vi.mock("../verseArch/lifecycle/verseAddressRelease.js", async (importOriginal) => ({
  ...(await importOriginal()),
  verseAddressService: {
    reclaimForAssemble: async () => ({ ok: true, reclaimedVerseId: null }),
    releaseAddress: async () => ({ ok: true, free: true, released: true }),
    availability: async (slug) => ({ slug, available: true }),
  },
}));
vi.mock("../verseArch/resources/verseResourceService.js", () => ({
  createResource: async () => (h.visualsOk
    ? { ok: true, resource: { id: 9, storage: { publicUrl: "https://api.example.test/media/v1/o/x" } } }
    : { ok: false }),
}));
vi.mock("../verseArch/verseService.js", () => ({ updateVerseAdminConfig: async (_req, res) => res.status(200).json({}) }));
vi.mock("../roraArch/services/profileVerseLibraryService.js", () => ({ updatePublication: async (_req, res) => res.status(200).json({}) }));
vi.mock("../verseArch/outreach/outreachDraftServiceInstance.js", () => ({ outreachDraftService: {} }));

const { default: translationRoutes } = await import("../verseArch/translation/translationRoutes.js");
const { __resetAssemblyProgress } = await import("../verseArch/translation/assemblyProgress.js");
const { ModelProviderError } = await import("../verseArch/translation/core/modelProvider.mjs");

const USER = 900041;
const OTHER = 900042;
const ASSEMBLY = "a0c1d2e3-f4a5-4b6c-8d7e-9f0a1b2c3d4e";
const BODY = { name: "The Salt Line", slug: "the-salt-line", privacy: "public",
  description: "Field notes from a tidal river, for the people who walk it.", assemblyId: ASSEMBLY };

function app() {
  const server = express();
  server.use(express.json());
  server.use("/verses", translationRoutes);
  return server;
}
const planOk = () => ({
  ok: true,
  adapter: { id: "editorial_journal.reader", label: "Reader", classification: { summary: "A quiet, text-first archive." } },
  choiceSpace: {
    layouts: [{ id: "reader.layout.reading_room.v1", label: "Reading Room", summary: "A standing index beside the page." }],
    presets: [{ presetKey: "reader.preset.fieldNotes.v1", label: "Field Notes", description: "Olive and ochre." }],
  },
  plan: {
    structure: { layoutId: "reader.layout.reading_room.v1" },
    presentation: { presetKey: "reader.preset.fieldNotes.v1", overrides: [] },
    content: { description: "Notes from the river.", scaffold: [{ label: "Tides" }, { label: "Birds" }] },
  },
  explanation: {
    kindWhy: "Your field notes are writing people read, so they suit a Reader.",
    layoutWhy: "Reading Room keeps every walk's notes beside the one you are reading.",
    finishWhy: "",
    sections: [{ label: "Tides", purpose: "Notes on each tide.", why: "You walk it by the tides." }],
    summary: "A reading archive of field notes from a tidal river, for the people who walk it.",
    endResult: "",
  },
  telemetry: { calls: [], model: "test", attempts: 1 },
});
const resolvedOk = () => ({ ok: true, verseId: 500, slug: "the-salt-line", navigateTo: "/verse/the-salt-line",
  summary: { scaffold: [{ label: "Tides" }, { label: "Birds" }], presentation: { repairs: [] } } });
const levels = () => h.logs.map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
async function gif(frames) {
  const parts = await Promise.all(Array.from({ length: frames }, (_, i) =>
    sharp({ create: { width: 20, height: 12, channels: 3, background: { r: (i * 29) % 255, g: 60, b: 140 } } }).png().toBuffer()));
  return sharp(parts, { join: { animated: true } }).gif().toBuffer();
}

beforeEach(() => {
  h.logs.length = 0; h.planCalls.length = 0; h.resolveCalls.length = 0; h.discards.length = 0;
  h.files = null; h.planResult = planOk; h.resolveResult = resolvedOk; h.visualsOk = true; h.planHook = null;
  __resetAssemblyProgress();
});

describe("release 2.2.19g: Verse assembly", () => {
  it("progress: unknown before it starts, readable only by its account, every step done after", async () => {
    const before = await request(app()).get(`/verses/generate/progress/${ASSEMBLY}`).set("x-test-user", String(USER));
    expect(before.status).toBe(404);
    expect(before.body).toEqual({ code: "assembly_unknown" });

    let midway = null;
    h.planHook = async () => {
      midway = await request(app()).get(`/verses/generate/progress/${ASSEMBLY}`).set("x-test-user", String(USER));
    };
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(USER)).send(BODY);
    expect(res.status).toBe(201);
    expect(midway.status).toBe(200);
    expect(midway.body.assemblyId).toBe(ASSEMBLY);
    expect(midway.body.steps.map((s) => s.key)).toEqual(
      ["understanding", "choosing", "designing", "writing", "building", "finishing"]);

    const after = await request(app()).get(`/verses/generate/progress/${ASSEMBLY}`).set("x-test-user", String(USER));
    expect(after.status).toBe(200);
    expect(after.headers["cache-control"]).toBe("no-store");
    expect(after.body.health).toBe("ok");
    expect(after.body.steps.every((s) => s.state === "done")).toBe(true);
    expect(after.body.steps.find((s) => s.key === "building").detail).toBe("Built The Salt Line.");
    const stranger = await request(app()).get(`/verses/generate/progress/${ASSEMBLY}`).set("x-test-user", String(OTHER));
    expect(stranger.status).toBe(404);
    expect(stranger.body).toEqual({ code: "assembly_unknown" });
    const unauthenticated = await request(app()).get(`/verses/generate/progress/${ASSEMBLY}`);
    expect(unauthenticated.status).toBe(401);
  });

  it("201 carries the explanations: decisions, sections and what they get, with fallbacks", async () => {
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(USER)).send(BODY);
    expect(res.status).toBe(201);
    const e = res.body.explanations;
    expect(e.summary).toBe("A reading archive of field notes from a tidal river, for the people who walk it.");
    expect(e.decisions).toEqual([
      { key: "kind", title: "Kind of Verse", choice: "Reader", why: "Your field notes are writing people read, so they suit a Reader." },
      { key: "layout", title: "Layout", choice: "Reading Room", why: "Reading Room keeps every walk's notes beside the one you are reading." },
      { key: "finish", title: "Look and feel", choice: "Field Notes", why: "Olive and ochre." },
    ]);
    expect(e.sections).toEqual([
      { label: "Tides", purpose: "Notes on each tide.", why: "You walk it by the tides." },
      { label: "Birds", purpose: "", why: "" },
    ]);
    expect(e.endResult).toBe("The Salt Line is set up and ready for you to add to.");
    expect(JSON.stringify(e)).not.toMatch(/reader\.layout|presetKey|recipe/i);
  });

  it("a banner GIF over 100 frames is refused with 422 before anything is planned, created or replaced", async () => {
    h.files = { searchImage: [{ fieldname: "searchImage", originalname: "b.gif", mimetype: "image/gif", buffer: await gif(120) }] };
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(USER))
      .send({ ...BODY, replacesVerseId: "77" });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: "image_unusable", slot: "search", reason: "frames" });
    expect(res.body.userMessage).toBe(
      "The Verse banner has 120 frames. Rora takes GIFs with up to 100 frames, so try a shorter GIF or a still image.");
    expect(res.body.error).toBe(res.body.userMessage);
    expect(h.planCalls).toHaveLength(0);
    expect(h.resolveCalls).toHaveLength(0);
    expect(h.discards).toHaveLength(0);
  }, 30_000);

  it("a resolver failure is a 500 that says what became of the Verse, never a 502", async () => {
    h.resolveResult = () => ({ ok: false, step: "presentation", code: "presentation_failed", message: "x",
      verseId: 500, discarded: true, addressReleased: true });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(USER)).send(BODY);
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ verseId: 500, discarded: true, addressReleased: true, step: "compile",
      userMessage: "Rora couldn't finish building your Verse, so it removed the unfinished one." });
    const progress = await request(app()).get(`/verses/generate/progress/${ASSEMBLY}`).set("x-test-user", String(USER));
    expect(progress.body.health).toBe("failed");
    expect(progress.body.steps.find((s) => s.key === "building").state).toBe("failed");
  });

  it("a picture that cannot be stored after creation is a 500 naming it, and the Verse is removed", async () => {
    h.visualsOk = false;
    const still = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#336699" } }).jpeg().toBuffer();
    h.files = { heroImage: [{ fieldname: "heroImage", originalname: "h.jpg", mimetype: "image/jpeg", buffer: still }] };
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(USER)).send(BODY);
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ step: "visuals", slot: "hero", verseId: 500, discarded: true,
      userMessage: "Rora couldn't store your hero image, so it removed the unfinished Verse." });
    expect(h.discards.map((d) => d.verseId)).toEqual([500]);
  }, 30_000);

  it("an unreachable planner is a 503 with a sentence for the person; failures are logged as errors", async () => {
    h.planResult = () => { throw new ModelProviderError("model_provider_unavailable", "x", { retryable: true }); };
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(USER)).send(BODY);
    expect(res.status).toBe(503);
    expect(res.body.userMessage).toBe("Rora's Verse planner didn't respond, so nothing was created. Try again in a few minutes.");
    h.resolveResult = () => ({ ok: false, step: "create", code: "create_failed", message: "x", verseId: null });
    h.planResult = planOk;
    await request(app()).post("/verses/generate").set("x-test-user", String(USER)).send(BODY);
    const failure = levels().find((line) => String(line.msg || "").startsWith("Verse generation failed"));
    expect(failure?.level).toBe("error");
  });

  it("no answer from this route is ever a 502 or 504", async () => {
    const source = (await import("node:fs")).readFileSync(
      new URL("../verseArch/translation/translationRoutes.js", import.meta.url), "utf8");
    expect(source).not.toMatch(/fail\(\s*res\s*,\s*50[24]\b/);
    expect(source).not.toMatch(/status\(\s*50[24]\s*\)/);
  });
});
