// Release 2.2.19e (owner brief B2/B3): the Verse address rule, its service, and the two routes that use it.
//
// Owner, 15 Nov 2026: creating a Verse on the iPhone failed on the last step, and every retry said the address was
// taken although no such Verse could be seen; the form's check said "ethereal" was free. Production: verses 315 and
// 316 were `provisioning` rows from creations that failed after the row existed. The form asked resolve (live Verses
// only), Gate 1 asked every row. Now one rule answers both, and an address held only by the caller's own Verse that
// will never be finished is given back.
//   npx vitest run tests/release2219eVerseAddress.test.mjs
import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { readFileSync } from "node:fs";

const h = vi.hoisted(() => ({ logs: [], resolveCalls: [], planCalls: [], resolveResult: null, address: null }));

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
vi.mock("../middlewares/multer.js", () => ({ uploadVerseGeneration: { fields: () => (_req, _res, next) => next() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ moderateVerseIdentityField: async () => ({ blocked: false }) }));
vi.mock("../verseArch/verseModel.js", () => ({ fetchVerseBySlug: async () => { throw new Error("Gate 1 must ask the address authority"); }, fetchVerseById: async () => null }));
vi.mock("../verseArch/translation/core/choiceSpace.mjs", () => ({ SELF_VERSE_TEMPLATE_KEY: "aesthetic_club" }));
vi.mock("../verseArch/translation/core/planner.mjs", () => ({
  PLANNER_ERROR: { DESCRIPTION_NEEDS_DETAIL: "description_needs_detail", DESCRIPTION_OUT_OF_SCOPE: "description_out_of_scope" },
  generatePlan: async (input) => {
    h.planCalls.push(input);
    return {
      ok: true,
      adapter: { id: "editorial_journal.reader", label: "Reader" },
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
vi.mock("../intelligenceArch/index.mjs", () => ({ withInvocationObserver: (_observer, fn) => fn(), createLedger: () => ({ openRun: async () => "run-1", completeRun: async () => {} }) }));
vi.mock("../verseArch/translation/core/resolver.mjs", () => ({
  RESOLVER_STEP: { CREATE: "create", PRESENTATION: "presentation" },
  resolvePlan: async (input) => { h.resolveCalls.push(input); return h.resolveResult(input); },
}));
vi.mock("../verseArch/translation/core/registry.mjs", () => ({
  adapterFor: (id) => (id === "editorial_journal.reader" ? { id } : null),
  recipeIds: () => ["editorial_journal.reader"],
}));
vi.mock("../verseArch/configCore/routeCapabilityRegistry.js", () => ({ declareRoute: () => {} }));
vi.mock("../verseArch/lifecycle/verseLifecycleService.js", () => ({
  discardVerse: async () => ({ ok: true }),
  DISCARD_ORIGIN: { REROLL: "reroll", GENERATION_FAILURE: "generation_failure", OPERATOR_CLEANUP: "operator_cleanup" },
}));
vi.mock("../verseArch/lifecycle/verseAddressRelease.js", async (importOriginal) => ({
  ...(await importOriginal()),
  verseAddressService: new Proxy({}, { get: (_target, prop) => (...args) => h.address[prop](...args) }),
}));
vi.mock("../verseArch/resources/verseResourceService.js", () => ({ createResource: async () => ({ ok: false }) }));
vi.mock("../verseArch/verseService.js", () => ({ updateVerseAdminConfig: async (_req, res) => res.status(200).json({}) }));
vi.mock("../roraArch/services/profileVerseLibraryService.js", () => ({ updatePublication: async (_req, res) => res.status(200).json({}) }));
vi.mock("../verseArch/outreach/outreachDraftServiceInstance.js", () => ({ outreachDraftService: {} }));

const { default: translationRoutes } = await import("../verseArch/translation/translationRoutes.js");
const {
  ADDRESS_RECLAIM_AFTER_MS, ADDRESS_STATE, addressHolderState, makeVerseAddressService, normalizeVerseAddress,
} = await import("../verseArch/lifecycle/verseAddressRelease.js");
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

const OWNER = 900041;
const STRANGER = 900042;
const NOW = Date.parse("2026-11-15T21:00:00.000Z");
const minutesAgo = (m) => new Date(NOW - m * 60_000).toISOString();
const BODY = { name: "Ethereal", slug: "ethereal", privacy: "public", description: "A quiet gallery of long-exposure night photographs." };

function app() {
  const server = express();
  server.use(express.json());
  server.use("/verses", translationRoutes);
  return server;
}

function recordingAddress(overrides = {}) {
  const calls = [];
  const rec = (name, fn) => async (...args) => { calls.push([name, ...args]); return fn(...args); };
  return {
    calls,
    availability: rec("availability", overrides.availability || (async (slug) => ({ slug: String(slug).toLowerCase(), available: true }))),
    reclaimForAssemble: rec("reclaimForAssemble", overrides.reclaimForAssemble || (async () => ({ ok: true, reclaimedVerseId: null }))),
    releaseAddress: rec("releaseAddress", overrides.releaseAddress || (async () => ({ ok: true, free: true, released: true }))),
  };
}

beforeEach(() => {
  h.logs.length = 0;
  h.resolveCalls.length = 0;
  h.planCalls.length = 0;
  h.address = recordingAddress();
  h.resolveResult = (input) => ({ ok: true, verseId: 900, slug: input.identity.slug, navigateTo: `/verse/${input.identity.slug}`, summary: { scaffold: [], presentation: { repairs: [] } } });
});

describe("the address rule", () => {
  it("normalises exactly as POST /verses/generate reads an address, and reserves `--`", () => {
    expect(normalizeVerseAddress("  Ethereal ")).toEqual({ slug: "ethereal", state: null });
    expect(normalizeVerseAddress("3ethereal")).toEqual({ slug: "3ethereal", state: null });
    expect(normalizeVerseAddress("quiet-archive-2")).toEqual({ slug: "quiet-archive-2", state: null });
    for (const bad of ["", "a", "x".repeat(41), "no spaces", "émigré", "under_score", null, 7]) {
      expect(normalizeVerseAddress(bad).state).toBe(ADDRESS_STATE.INVALID);
    }
    expect(normalizeVerseAddress("released--315").state).toBe(ADDRESS_STATE.RESERVED);
    expect(normalizeVerseAddress("a--b").state).toBe(ADDRESS_STATE.RESERVED);
  });

  it("frees an address held only by the caller's own Verse that will never be finished", () => {
    const row = (over) => ({ verse_id: 315, owner_user_id: OWNER, status: "provisioning", created_at: minutesAgo(30), is_predefined: false, ...over });
    expect(addressHolderState(null, OWNER, NOW)).toBe(ADDRESS_STATE.FREE);
    // The caller's own: an old unfinished row, a failed row, a discarded row.
    expect(addressHolderState(row({}), OWNER, NOW)).toBe(ADDRESS_STATE.RECLAIMABLE);
    expect(addressHolderState(row({ status: "failed" }), OWNER, NOW)).toBe(ADDRESS_STATE.RECLAIMABLE);
    expect(addressHolderState(row({ status: "discarded", created_at: minutesAgo(1) }), OWNER, NOW)).toBe(ADDRESS_STATE.RECLAIMABLE);
    // ...but not one that may still be assembling.
    expect(addressHolderState(row({ created_at: minutesAgo(9) }), OWNER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    expect(addressHolderState(row({ created_at: new Date(NOW - ADDRESS_RECLAIM_AFTER_MS).toISOString() }), OWNER, NOW)).toBe(ADDRESS_STATE.RECLAIMABLE);
    expect(addressHolderState(row({ created_at: "not a time" }), OWNER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    // A live or archived Verse keeps its address, even for its owner (archived can be restored).
    expect(addressHolderState(row({ status: "active" }), OWNER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    expect(addressHolderState(row({ status: "archived" }), OWNER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    // Anyone else's row, an ownerless row, a predefined Verse: taken.
    expect(addressHolderState(row({}), STRANGER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    expect(addressHolderState(row({ owner_user_id: null }), OWNER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    expect(addressHolderState(row({ is_predefined: true }), OWNER, NOW)).toBe(ADDRESS_STATE.TAKEN);
    expect(addressHolderState(row({}), null, NOW)).toBe(ADDRESS_STATE.TAKEN);
  });
});

// A stand-in for release_verse_address_v1 (the real one is proven on a disposable Postgres).
function releaseRpc(args, tables) {
  const row = tables.verses.find((v) => v.verse_id === args.p_verse_id);
  if (!row) throw Object.assign(new Error("verse_not_found"), { code: "P0002" });
  if (row.status !== "discarded") throw Object.assign(new Error("verse_address_release_refused"), { code: "P0001" });
  const tomb = `released--${row.verse_id}`;
  if (row.slug === tomb) return { verseId: row.verse_id, released: false, previousSlug: row.slug, slug: row.slug };
  const previousSlug = row.slug;
  row.slug = tomb;
  return { verseId: row.verse_id, released: true, previousSlug, slug: tomb };
}

function service(rows, { discard, rpcFails = false, readFails = false } = {}) {
  const db = createMemoryTables({ verses: rows.map((r) => ({ ...r })) }, {
    rpc: { release_verse_address_v1: (args, tables) => { if (rpcFails) throw Object.assign(new Error("boom"), { code: "XX000" }); return releaseRpc(args, tables); } },
  });
  const client = readFails ? { from: () => { throw new Error("read failed"); }, rpc: db.client.rpc } : db.client;
  const audits = [];
  const discards = [];
  const svc = makeVerseAddressService({
    client,
    discardVerse: discard || (async ({ verseId, actorUserId }) => {
      discards.push({ verseId, actorUserId });
      const row = db.tables.verses.find((v) => v.verse_id === verseId);
      if (!row || Number(row.owner_user_id) !== Number(actorUserId)) return { ok: false, code: "not_verse_owner" };
      row.status = "discarded";
      return { ok: true };
    }),
    recordAudit: async (entry) => { audits.push(entry); return null; },
    logger: { info() {}, warn() {}, error() {} },
    now: () => NOW,
  });
  return { svc, db, audits, discards };
}

const ORPHAN = { verse_id: 315, slug: "ethereal", owner_user_id: OWNER, status: "provisioning", created_at: minutesAgo(600), is_predefined: false };

describe("the address service", () => {
  it("availability answers what Gate 1 will answer", async () => {
    const { svc } = service([ORPHAN, { verse_id: 7, slug: "taken-one", owner_user_id: STRANGER, status: "active", created_at: minutesAgo(9999), is_predefined: false }]);
    expect(await svc.availability("ethereal", OWNER)).toEqual({ slug: "ethereal", available: true, state: "reclaimable" });
    expect(await svc.availability("ethereal", STRANGER)).toEqual({ slug: "ethereal", available: false, state: "taken" });
    expect(await svc.availability("Taken-One", OWNER)).toEqual({ slug: "taken-one", available: false, state: "taken" });
    expect(await svc.availability("3ethereal", OWNER)).toEqual({ slug: "3ethereal", available: true, state: "free" });
    expect(await svc.availability("a--b", OWNER)).toMatchObject({ available: false, state: "reserved" });
    expect(await svc.availability("x", OWNER)).toMatchObject({ available: false, state: "invalid" });
  });

  it("Gate 1 reclaims the caller's own stuck address: discarded through the authority, then released", async () => {
    const { svc, db, audits, discards } = service([ORPHAN]);
    expect(await svc.reclaimForAssemble("ethereal", STRANGER)).toEqual({ ok: false, code: "slug_taken" });
    expect(discards).toEqual([]);
    expect(await svc.reclaimForAssemble("ethereal", OWNER)).toEqual({ ok: true, reclaimedVerseId: 315 });
    expect(discards).toEqual([{ verseId: 315, actorUserId: OWNER }]);
    expect(db.tables.verses[0]).toMatchObject({ verse_id: 315, status: "discarded", slug: "released--315" });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ verseId: 315, actionType: "owner.lifecycle.address_released", beforeState: { slug: "ethereal" }, afterState: { slug: "released--315" } });
    // The address is now free for anyone.
    expect(await svc.availability("ethereal", STRANGER)).toMatchObject({ available: true, state: "free" });
  });

  it("a reclaim that cannot finish answers taken, and the address stays held", async () => {
    const refused = service([ORPHAN], { discard: async () => ({ ok: false, code: "lifecycle_write_failed" }) });
    expect(await refused.svc.reclaimForAssemble("ethereal", OWNER)).toEqual({ ok: false, code: "slug_taken", reclaimFailed: true, verseId: 315 });
    expect(refused.db.tables.verses[0]).toMatchObject({ slug: "ethereal", status: "provisioning" });
    const rpcDown = service([ORPHAN], { rpcFails: true });
    expect(await rpcDown.svc.reclaimForAssemble("ethereal", OWNER)).toMatchObject({ ok: false, code: "slug_taken", reclaimFailed: true });
    expect(rpcDown.db.tables.verses[0]).toMatchObject({ slug: "ethereal", status: "discarded" });
  });

  it("a fresh unfinished row (it may still be assembling) is not reclaimed", async () => {
    const { svc, discards } = service([{ ...ORPHAN, created_at: minutesAgo(2) }]);
    expect(await svc.reclaimForAssemble("ethereal", OWNER)).toEqual({ ok: false, code: "slug_taken" });
    expect(discards).toEqual([]);
  });

  it("a failed read is never guessed: Gate 1 and the check both throw, as Gate 1 did before", async () => {
    const { svc } = service([ORPHAN], { readFails: true });
    await expect(svc.reclaimForAssemble("ethereal", OWNER)).rejects.toThrow("read failed");
    await expect(svc.availability("ethereal", OWNER)).rejects.toThrow("read failed");
  });

  it("abandoning leaves a live Verse alone, discards an unfinished one, and frees an already-discarded one", async () => {
    const live = { verse_id: 500, slug: "live-one", owner_user_id: OWNER, status: "active", created_at: minutesAgo(5), is_predefined: false };
    const gone = { verse_id: 501, slug: "gone-one", owner_user_id: OWNER, status: "discarded", created_at: minutesAgo(5), is_predefined: false };
    const { svc, db, discards } = service([live, gone, { ...ORPHAN, created_at: minutesAgo(1) }]);
    expect(await svc.abandonUnfinishedVerse({ verseId: 500, actorUserId: OWNER })).toEqual({ attempted: false, discarded: false, addressReleased: false, status: "active" });
    expect(db.tables.verses[0]).toMatchObject({ status: "active", slug: "live-one" });
    // A creation's own fresh row, failing now, is discarded at once (no 10-minute wait: the failure is certain).
    expect(await svc.abandonUnfinishedVerse({ verseId: 315, actorUserId: OWNER, detail: "create:P0001" })).toEqual({ attempted: true, discarded: true, addressReleased: true });
    expect(await svc.abandonUnfinishedVerse({ verseId: 501, actorUserId: OWNER })).toEqual({ attempted: true, discarded: true, addressReleased: true });
    expect(db.tables.verses.map((v) => v.slug)).toEqual(["live-one", "released--501", "released--315"]);
    expect(discards.map((d) => d.verseId)).toEqual([315, 501]);
    // Releasing twice is a no-op that still reports the address free.
    expect(await svc.releaseAddress(315)).toEqual({ ok: true, free: true, released: false, slug: "released--315" });
    // Never throws.
    expect(await svc.abandonUnfinishedVerse({ verseId: 999, actorUserId: OWNER })).toMatchObject({ attempted: false });
    expect(await svc.abandonUnfinishedVerse({ verseId: "x", actorUserId: OWNER })).toMatchObject({ attempted: false });
  });
});

describe("GET /verses/address-availability/:slug", () => {
  it("answers { slug, available } from the address rule, for the signed-in caller", async () => {
    h.address = recordingAddress({ availability: async () => ({ slug: "ethereal", available: false, state: "taken" }) });
    const res = await request(app()).get("/verses/address-availability/Ethereal").set("x-test-user", String(OWNER));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ slug: "ethereal", available: false });
    expect(h.address.calls).toEqual([["availability", "Ethereal", OWNER]]);
  });

  it("a free address is available; a check that cannot be made is a 503, never a guess", async () => {
    h.address = recordingAddress({ availability: async (slug) => ({ slug, available: true, state: "free" }) });
    expect((await request(app()).get("/verses/address-availability/3ethereal").set("x-test-user", String(OWNER))).body).toEqual({ slug: "3ethereal", available: true });
    h.address = recordingAddress({ availability: async () => { throw new Error("db down"); } });
    const down = await request(app()).get("/verses/address-availability/ethereal").set("x-test-user", String(OWNER));
    expect(down.status).toBe(503);
    expect(down.body).toMatchObject({ code: "address_check_unavailable" });
    expect(down.body.available).toBeUndefined();
  });

  it("requires a signed-in person", async () => {
    expect((await request(app()).get("/verses/address-availability/ethereal")).status).toBe(401);
  });
});

describe("POST /verses/generate, Gate 1 and the failure answers", () => {
  it("a taken address is refused before any model spend", async () => {
    h.address = recordingAddress({ reclaimForAssemble: async () => ({ ok: false, code: "slug_taken" }) });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OWNER)).send(BODY);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("slug_taken");
    expect(h.address.calls).toEqual([["reclaimForAssemble", "ethereal", OWNER]]);
    expect(h.planCalls).toEqual([]);
    expect(h.resolveCalls).toEqual([]);
  });

  it("a reserved address is refused as invalid, before Gate 1", async () => {
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OWNER)).send({ ...BODY, slug: "released--315" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("slug_invalid");
    expect(h.address.calls).toEqual([]);
  });

  it("an address reclaimed by Gate 1 goes on to assemble, and a failed creation will give its address back", async () => {
    h.address = recordingAddress({ reclaimForAssemble: async () => ({ ok: true, reclaimedVerseId: 315 }) });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OWNER)).send(BODY);
    expect(res.status).toBe(201);
    expect(h.resolveCalls).toHaveLength(1);
    expect(h.resolveCalls[0].identity).toEqual({ name: "Ethereal", slug: "ethereal", privacy: "public" });
    expect(typeof h.resolveCalls[0].releaseAddress).toBe("function");
  });

  it("a creation that failed after its row existed answers with the row, discarded and released", async () => {
    h.resolveResult = () => ({ ok: false, step: "create", code: "create_failed", message: "Failed to create verse", verseId: 315, discarded: true, addressReleased: true });
    const res = await request(app()).post("/verses/generate").set("x-test-user", String(OWNER)).send(BODY);
    expect(res.status).toBe(500); // release 2.2.19g: never 502 (Cloudflare replaces it)
    expect(typeof res.body.userMessage).toBe("string");
    expect(res.body).toMatchObject({ code: "create_failed", verseId: 315, discarded: true, addressReleased: true });
  });
});

describe("the bound sources carry the change", () => {
  const verseService = readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
  const routes = readFileSync(new URL("../verseArch/translation/translationRoutes.js", import.meta.url), "utf8");
  const body = verseService.slice(verseService.indexOf("export async function createVerseInstance("), verseService.indexOf("async function abandonCreatedVerse("));

  it("createVerseInstance remembers the row it made and abandons it on every failure after that", () => {
    expect(body).toContain("let createdVerseId = null;");
    expect(body).toContain("createdVerseId = Number(rpcVerseId);");
    expect(body).toContain("if (Number.isFinite(Number(newVerse?.verse_id))) createdVerseId = Number(newVerse.verse_id);");
    // The finalizer's failure (503) and the catch both discard and free the address, and name the row.
    expect(body.match(/await abandonCreatedVerse\(/g)).toHaveLength(2);
    expect(body).toContain("verseId: Number(newVerse.verse_id),");
    expect(body).toContain("verseId: createdVerseId,");
    // A race for the same address answers taken, not a server error.
    expect(body).toContain('return res.status(409).json({ error: "This slug is already taken", code: "SLUG_TAKEN", traceId });');
  });

  it("Gate 1 asks the address authority, never the bare slug read", () => {
    const gate = routes.slice(routes.indexOf("// Gate 1"), routes.indexOf("// Gate 2"));
    expect(gate).toContain("verseAddressService.reclaimForAssemble(identity.slug, actor.id)");
    expect(gate).not.toContain("fetchVerseBySlug");
  });
});
