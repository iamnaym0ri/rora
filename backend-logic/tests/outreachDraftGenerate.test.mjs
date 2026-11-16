// Track A / A2a (R2) — draft mode of POST /verses/generate.
//
// The real route handler, with the orchestration's collaborators replaced by
// recording doubles: the planner and resolver stand in for model spend and
// Verse creation, and the draft service double records reservation, binding
// and compensation. Proves:
//   · flag off: `mode: "outreach_draft"` is ignored exactly like any unknown
//     field, so the normal flow runs unchanged;
//   · operator-only, images rejected, no reroll, recipe required;
//   · a draft is invite_only at the reserved neutral slug, named after the
//     community, with the recipe the operator picked;
//   · the reservation is made before any spend and ended on every failure;
//   · PARTIAL FAILURE: a Verse created but not bound is closed, never left as
//     an unmarked Verse carrying the community's name;
//   · the one-time preview link is returned once and never logged.

import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const h = vi.hoisted(() => ({
  logs: [],
  resolveCalls: [],
  planCalls: [],
  resolveResult: null,
  service: null,
  publicationCalls: [],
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
  uploadVerseGeneration: {
    fields: () => (req, _res, next) => {
      const files = req.get("x-test-files");
      if (files) req.files = { heroImage: [{ originalname: files, buffer: Buffer.from("x") }] };
      next();
    },
  },
}));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ moderateVerseIdentityField: async () => ({ blocked: false }) }));
vi.mock("../verseArch/verseModel.js", () => ({ fetchVerseBySlug: async () => null, fetchVerseById: async () => null }));
vi.mock("../verseArch/translation/core/choiceSpace.mjs", () => ({
  SELF_VERSE_TEMPLATE_KEY: "aesthetic_club",
  // Release 2.2.19g: the 201 composes its explanations from the chosen layout and look.
  findLayout: () => null,
  findPreset: () => null,
}));
vi.mock("../verseArch/translation/core/planner.mjs", () => ({
  PLANNER_ERROR: { DESCRIPTION_NEEDS_DETAIL: "description_needs_detail", DESCRIPTION_OUT_OF_SCOPE: "description_out_of_scope" },
  generatePlan: async (input) => {
    h.planCalls.push(input);
    return {
      ok: true,
      adapter: { id: input.recipeId || "editorial_journal.reader", label: "Reader" },
      choiceSpace: { layouts: [], presets: [] },
      plan: { structure: { layoutId: "reader.layout.ink_archive.v1" }, presentation: { presetKey: "p", overrides: [] } },
      telemetry: { calls: [], model: "test", attempts: 1 },
    };
  },
}));
vi.mock("../verseArch/translation/core/modelProvider.mjs", () => ({
  ModelProviderError: class ModelProviderError extends Error {},
  modelProvider: { isConfigured: () => true },
}));
vi.mock("../intelligenceArch/index.mjs", () => ({
  withInvocationObserver: (_observer, fn) => fn(),
  createLedger: () => ({ openRun: async () => "run-1", completeRun: async () => {} }),
}));
vi.mock("../verseArch/translation/core/resolver.mjs", () => ({
  RESOLVER_STEP: { CREATE: "create", PRESENTATION: "presentation" },
  resolvePlan: async (input) => {
    h.resolveCalls.push(input);
    return h.resolveResult(input);
  },
}));
vi.mock("../verseArch/translation/core/registry.mjs", () => ({
  adapterFor: (id) => (["editorial_journal.reader", "gallery_showcase.showcase_wall", "chat_community.channel_hub"].includes(id) ? { id } : null),
  recipeIds: () => ["editorial_journal.reader", "gallery_showcase.showcase_wall", "chat_community.channel_hub"],
}));
vi.mock("../verseArch/configCore/routeCapabilityRegistry.js", () => ({ declareRoute: () => {} }));
vi.mock("../verseArch/lifecycle/verseLifecycleService.js", () => ({
  discardVerse: async () => ({ ok: true }),
  DISCARD_ORIGIN: { REROLL: "reroll", GENERATION_FAILURE: "generation_failure", OPERATOR_CLEANUP: "operator_cleanup" },
}));
// Release 2.2.19e: Gate 1 asks the address authority (an ordinary request's address is free here, as fetchVerseBySlug
// answered before); the real normaliser stays.
vi.mock("../verseArch/lifecycle/verseAddressRelease.js", async (importOriginal) => ({
  ...(await importOriginal()),
  verseAddressService: {
    reclaimForAssemble: async () => ({ ok: true, reclaimedVerseId: null }),
    releaseAddress: async () => ({ ok: true, free: true, released: true }),
    availability: async (slug) => ({ slug, available: true }),
  },
}));
vi.mock("../verseArch/resources/verseResourceService.js", () => ({ createResource: async () => ({ ok: false }) }));
vi.mock("../verseArch/verseService.js", () => ({ updateVerseAdminConfig: async (_req, res) => res.status(200).json({}) }));
vi.mock("../roraArch/services/profileVerseLibraryService.js", () => ({
  updatePublication: async (req, res) => { h.publicationCalls.push({ verseId: req.params.verseId, body: req.body }); return res.status(200).json({}); },
}));
vi.mock("../verseArch/outreach/outreachDraftServiceInstance.js", () => ({
  outreachDraftService: new Proxy({}, { get: (_target, prop) => (...args) => h.service[prop](...args) }),
}));

const { default: translationRoutes } = await import("../verseArch/translation/translationRoutes.js");

const OPERATOR = 7;
const TOKEN = "PREVIEWTOKENSENTINEL_0123456789abcdefghijk".slice(0, 43);
const SLUG = "d-bcdfghjk";

function makeServiceDouble({ bindOk = true, storeOk = true, reserveOk = true } = {}) {
  const calls = [];
  const record = (name, value) => (...args) => { calls.push([name, ...args]); return value(...args); };
  const draftRow = { id: 3, verse_slug: SLUG, community_public_name: "Salt Line Writers", recipe_key: "gallery_showcase.showcase_wall", preview_token_tail: TOKEN.slice(-6), status: "active", created_at: "2026-09-21T12:00:00.000Z", expires_at: "2026-10-21T12:00:00.000Z" };
  return {
    calls,
    storeAvailable: record("storeAvailable", async () => storeOk),
    reserveDraft: record("reserveDraft", async () => (reserveOk ? { ok: true, draft: draftRow, token: TOKEN } : { ok: false, code: "x" })),
    bindDraftVerse: record("bindDraftVerse", async ({ verseId }) => (bindOk ? { ok: true, draft: { ...draftRow, verse_id: verseId } } : { ok: false, code: "outreach_draft_bind_failed" })),
    closeUnboundVerse: record("closeUnboundVerse", async () => ({ ended: true, discarded: true })),
    abandonReservation: record("abandonReservation", async () => ({ ended: true, closure: { attempted: false } })),
  };
}

function app() {
  const server = express();
  server.use(express.json());
  server.use("/verses", translationRoutes);
  return server;
}

const DRAFT_BODY = { mode: "outreach_draft", name: "Salt Line Writers", recipeHint: "gallery_showcase.showcase_wall", description: "A photography collective that shares weekly walks." };

beforeEach(() => {
  h.logs.length = 0;
  h.resolveCalls.length = 0;
  h.planCalls.length = 0;
  h.publicationCalls.length = 0;
  h.service = makeServiceDouble();
  h.resolveResult = (input) => ({ ok: true, verseId: 4242, slug: input.identity.slug, navigateTo: `/verse/${input.identity.slug}`, summary: { scaffold: [], presentation: { repairs: [] } } });
  process.env.RORA_OUTREACH_DRAFTS_ENABLED = "true";
  process.env.RORA_OUTREACH_OPERATOR_USER_IDS = String(OPERATOR);
});

describe("flag off", () => {
  it("ignores `mode` entirely: the ordinary flow runs and demands its ordinary inputs", async () => {
    process.env.RORA_OUTREACH_DRAFTS_ENABLED = "";
    const missingSlug = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send(DRAFT_BODY);
    expect(missingSlug.status).toBe(400);
    expect(missingSlug.body.code).toBe("slug_invalid");
    const ordinary = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR))
      .send({ ...DRAFT_BODY, slug: "salt-line", privacy: "public" });
    expect(ordinary.status).toBe(201);
    expect(ordinary.body.draft).toBeUndefined();
    expect(h.resolveCalls[0].identity).toEqual({ name: "Salt Line Writers", slug: "salt-line", privacy: "public" });
    expect(h.service.calls).toHaveLength(0);
  });
});

describe("draft mode gates", () => {
  it("is operator-only", async () => {
    const res = await request(app()).post("/verses/generate").set("x-test-user", "8").send(DRAFT_BODY);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("outreach_drafts_forbidden");
    expect(h.planCalls).toHaveLength(0);
  });

  it("REJECTS IMAGE UPLOADS before anything is reserved or spent", async () => {
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR))
      .set("x-test-files", "their-logo.png").send(DRAFT_BODY);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("draft_images_not_allowed");
    expect(h.service.calls).toHaveLength(0);
    expect(h.planCalls).toHaveLength(0);
  });

  it("refuses a reroll and requires one of the three recipes", async () => {
    const reroll = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send({ ...DRAFT_BODY, replacesVerseId: 99 });
    expect(reroll.status).toBe(400);
    const noRecipe = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send({ ...DRAFT_BODY, recipeHint: "" });
    expect(noRecipe.body.code).toBe("recipe_required");
    expect(h.planCalls).toHaveLength(0);
  });

  it("answers 503 before spend when the draft store is unreachable", async () => {
    h.service = makeServiceDouble({ storeOk: false });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send(DRAFT_BODY);
    expect(res.status).toBe(503);
    expect(h.planCalls).toHaveLength(0);
  });
});

describe("draft creation", () => {
  it("builds an invite_only Verse at the reserved neutral slug, bound, publication pinned, link returned once", async () => {
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR))
      .send({ ...DRAFT_BODY, slug: "salt-line-writers", privacy: "public" });
    expect(res.status).toBe(201);
    // The caller's slug and privacy are ignored in draft mode.
    expect(h.resolveCalls[0].identity).toEqual({ name: "Salt Line Writers", slug: SLUG, privacy: "invite_only" });
    expect(h.planCalls[0].recipeId).toBe("gallery_showcase.showcase_wall");
    const order = h.service.calls.map(([name]) => name);
    expect(order).toEqual(["storeAvailable", "reserveDraft", "bindDraftVerse"]);
    expect(h.service.calls[1][1]).toEqual({ operatorUserId: OPERATOR, communityName: "Salt Line Writers", recipeKey: "gallery_showcase.showcase_wall" });
    expect(h.publicationCalls).toEqual([{ verseId: "4242", body: { audience: "self" } }]);
    expect(res.body.draft).toMatchObject({ id: 3, communityName: "Salt Line Writers", recipeLabel: "Showcase", previewPath: `/p/${TOKEN}`, tokenTail: TOKEN.slice(-6) });
    // Never logged.
    expect(h.logs.join("\n")).not.toContain(TOKEN);
    expect(h.logs.join("\n")).not.toContain("PREVIEWTOKENSENTINEL");
  });

  it("PARTIAL FAILURE: a created Verse that cannot be bound is closed, and the caller is told", async () => {
    h.service = makeServiceDouble({ bindOk: false });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send(DRAFT_BODY);
    expect(res.status).toBe(500); // release 2.2.19g: never 502 (Cloudflare replaces it)
    expect(typeof res.body.userMessage).toBe("string");
    expect(res.body).toMatchObject({ code: "draft_record_failed", verseId: 4242, discarded: true });
    const closed = h.service.calls.find(([name]) => name === "closeUnboundVerse");
    expect(closed[1]).toMatchObject({ verseId: 4242 });
    expect(res.body.draft).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);
    expect(h.publicationCalls).toHaveLength(0);
  });

  it("a resolver failure ends the reservation, and a Verse the resolver could not discard is closed", async () => {
    h.resolveResult = () => ({ ok: false, step: "presentation", code: "presentation_failed", message: "no", verseId: 4242, discarded: false });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send(DRAFT_BODY);
    expect(res.status).toBe(500); // release 2.2.19g: never 502 (Cloudflare replaces it)
    expect(typeof res.body.userMessage).toBe("string");
    const abandoned = h.service.calls.find(([name]) => name === "abandonReservation");
    expect(abandoned[1]).toMatchObject({ verseId: 4242, verseDiscarded: false });
  });

  it("an unexpected failure still ends the reservation", async () => {
    h.resolveResult = () => { throw new Error("boom"); };
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OPERATOR)).send(DRAFT_BODY);
    expect(res.status).toBe(500);
    expect(h.service.calls.some(([name]) => name === "abandonReservation")).toBe(true);
  });
});
