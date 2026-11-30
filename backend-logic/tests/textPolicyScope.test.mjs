/**
 * Owner decision, 25 Nov 2026 (#2834): private spaces free, public text extreme-only, public spam limits.
 *
 *   textPolicy.js       which writes are screened: DMs and invite-only Verses never; public Verses, Main comments
 *                       and bios with the extreme-only list. The Verse is the catalog's own invite-only rule.
 *   textScreeningGate   the default policy routes a canary in a DM or an invite-only Verse to the handler, and
 *                       refuses it on a public surface; swearing passes; the spam limits answer after the list.
 *   textSpamLimits.js   duplicate text and floods on public writes (thresholds in SPAM_LIMITS).
 *   decisionService     a DM's / invite-only Verse's post-write pass matches no text (and a DM is not rate-flagged).
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/textPolicyScope.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ policy: null, active: { id: "p1", policy_config: {} } }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }));
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicyId: async () => "p1",
  getTextBlocklist: async () => h.policy.textBlocklist,
  getAutoRemovePatterns: async () => h.policy.autoRemovePatterns,
  isClassifierEnabled: async (name) => h.policy.classifiers[name] === true,
  getRateLimits: async () => h.policy.rateLimits,
  getAutoQuarantineThresholds: async () => ({ confidenceScore: 0.9 }),
  getAutoFlagThresholds: async () => ({ confidenceScore: 0.6 }),
}));

const { resolveTextPolicy, verseTextPolicy, verseRowTextPolicy, clearTextPolicyCache, TEXT_POLICIES } = await import("../moderationArch/textSafety/textPolicy.js");
const { screenTextBeforeWrite } = await import("../middlewares/textScreeningGate.js");
const { checkPublicSpam, SPAM_LIMITS, DUPLICATE_MESSAGE, SLOW_DOWN_MESSAGE } = await import("../moderationArch/textSafety/textSpamLimits.js");
const { rateLimitKeyed } = await import("../shared/rateLimit.js");
const decisionService = await import("../moderationArch/moderation/decisionService.js");

const CANARY = "zqxv-canary-refuse";

/** A supabase-js-shaped read over in-memory rows (eq filters, order, limit, maybeSingle; awaited = all rows). */
function fakeDb(tables, { fail = false, reads = [] } = {}) {
  return {
    from(table) {
      const filters = [];
      const builder = {
        select() { return builder; },
        eq(column, value) { filters.push([column, value]); return builder; },
        order() { return builder; },
        limit() { return builder; },
        rows() { reads.push(table); return (tables[table] || []).filter((row) => filters.every(([c, v]) => String(row[c]) === String(v))); },
        async maybeSingle() { if (fail) return { data: null, error: { code: "57014" } }; return { data: builder.rows()[0] || null, error: null }; },
        then(resolve) { resolve(fail ? { data: null, error: { code: "57014" } } : { data: builder.rows(), error: null }); },
      };
      return builder;
    },
  };
}

const VERSES = [
  { verse_id: 1, visibility: "public", is_predefined: true, template_key: "aesthetics", recipe_key: null },  // first generation, public again
  { verse_id: 2, visibility: "invite_only", is_predefined: true, template_key: "tech", recipe_key: null },    // first generation
  { verse_id: 137, visibility: "public", is_predefined: false, template_key: "self-verse", recipe_key: null }, // first generation, no recipe
  { verse_id: 500, visibility: "public", is_predefined: false, template_key: "self-verse", recipe_key: "channel_hub" },
  { verse_id: 501, visibility: "invite_only", is_predefined: false, template_key: "self-verse", recipe_key: "channel_hub" },
  { verse_id: 502, visibility: "unlisted", is_predefined: false, template_key: "self-verse", recipe_key: "reader" },
  { verse_id: 503, visibility: "private", is_predefined: false, template_key: "self-verse", recipe_key: "reader" },
];
const TABLES = {
  verses: VERSES,
  verse_recipe_instances: [],
  rora_posts: [{ id: 9001, scope: "verse", verse_id: 500, verse_type: "self-verse" }, { id: 9002, scope: "verse", verse_id: 501, verse_type: "self-verse" },
    { id: 9003, scope: "verse", verse_id: null, verse_type: "tech" }],
};

beforeEach(() => {
  clearTextPolicyCache();
  h.policy = { textBlocklist: ["slur-placeholder"], autoRemovePatterns: ["\\bforbidden-token\\b"], rateLimits: { messagesPerMinute: 1, commentsPerHour: 1 },
    classifiers: { textPatternMatching: true, rateLimitChecks: true } };
});

describe("textPolicy: which writes are screened", () => {
  test("DMs are never screened and public Main surfaces always are, without reading anything", async () => {
    const reads = [];
    const db = fakeDb(TABLES, { reads });
    for (const surface of ["main_dm", "verse_dm"]) expect(await resolveTextPolicy(surface, { body: { verseId: 500 } }, { db })).toBe("none");
    for (const surface of ["main_comment", "main_profile"]) expect(await resolveTextPolicy(surface, { body: { verseId: 501 } }, { db })).toBe("extreme");
    expect(reads).toEqual([]);
  });

  test("a Verse surface follows its Verse: public and unlisted are screened; invite-only, private and first generation are not", async () => {
    const db = fakeDb(TABLES);
    const at = (surface, req) => resolveTextPolicy(surface, req, { db });
    expect(await at("verse_chat", { body: { verseId: 500 } })).toBe("extreme");
    expect(await at("verse_chat", { body: { verseId: 501 } })).toBe("none");
    expect(await at("verse_chat", { params: { id: "501" }, body: { target: { verseId: 501 } } })).toBe("none"); // Channel Hub send
    expect(await at("reader_comment", { params: { id: "502" } })).toBe("extreme");
    expect(await at("showcase_comment", { params: { id: "503" } })).toBe("none");
    expect(await at("verse_card_comment", { params: { verseId: "501" } })).toBe("none");
    expect(await at("verse_profile", { query: { verseId: "500" } })).toBe("extreme");
    expect(await at("verse_profile", { body: { verseId: 137 } })).toBe("none"); // first generation, no active recipe
    // Predefined Verses by type: Aesthetic is public again; Tech is invite-only.
    expect(await at("verse_chat", { body: { verseType: "aesthetic" } })).toBe("extreme");
    expect(await at("verse_chat", { body: { verseType: "tech" } })).toBe("none");
  });

  test("a post comment follows the POST's Verse, whatever Verse the request names", async () => {
    const db = fakeDb(TABLES);
    expect(await resolveTextPolicy("verse_comment", { params: { postId: "9001" }, body: { verseId: 501 } }, { db })).toBe("extreme");
    expect(await resolveTextPolicy("verse_comment", { params: { postId: "9002" }, body: { verseId: 500 } }, { db })).toBe("none");
    expect(await resolveTextPolicy("verse_comment", { params: { postId: "9003" } }, { db })).toBe("none"); // a predefined post by type
  });

  test("anything that cannot be resolved gets the public rule (the check runs rather than being skipped on a guess)", async () => {
    expect(await resolveTextPolicy("verse_chat", { body: { verseId: 999 } }, { db: fakeDb(TABLES) })).toBe("extreme");
    expect(await resolveTextPolicy("verse_chat", { body: {} }, { db: fakeDb(TABLES) })).toBe("extreme");
    expect(await resolveTextPolicy("verse_chat", { body: { verseType: "self-verse" } }, { db: fakeDb(TABLES) })).toBe("extreme");
    expect(await resolveTextPolicy("verse_comment", { params: { postId: "1" } }, { db: fakeDb(TABLES) })).toBe("extreme");
    expect(await resolveTextPolicy("verse_chat", { body: { verseId: 501 } }, { db: fakeDb(TABLES, { fail: true }) })).toBe("extreme");
    expect(await verseRowTextPolicy(null)).toBe("extreme");
  });

  test("cached for 30 s, as the moderation hooks cache a Verse", async () => {
    const reads = [];
    let clock = 1_000;
    const tables = { ...TABLES, verses: VERSES.map((v) => ({ ...v })) };
    const db = fakeDb(tables, { reads });
    expect(await verseTextPolicy({ verseId: 500 }, { db, now: () => clock })).toBe("extreme");
    tables.verses.find((v) => v.verse_id === 500).visibility = "invite_only";
    clock += 29_000;
    expect(await verseTextPolicy({ verseId: 500 }, { db, now: () => clock })).toBe("extreme");
    clock += 2_000;
    expect(await verseTextPolicy({ verseId: 500 }, { db, now: () => clock })).toBe("none");
  });
});

async function run(gate, body, req = {}) {
  const res = { statusCode: 200, body: null, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; },
    set(h2) { Object.assign(this.headers, h2); return this; } };
  let nexted = false;
  await gate({ method: "POST", body, user: { id: 2834 }, headers: {}, params: {}, ...req }, res, () => { nexted = true; });
  return { res, nexted };
}

describe("the gate under the default policy (the owner's four cases)", () => {
  const db = fakeDb(TABLES);
  const policy = (surface, req) => resolveTextPolicy(surface, req, { db });
  const noSpam = { spam: null };
  test("canary in a DM (Main and Verse DMs) is delivered to the handler", async () => {
    expect((await run(screenTextBeforeWrite("main_dm", ["text"], { policy, ...noSpam }), { text: `[sweep-test] ${CANARY}` })).nexted).toBe(true);
    expect((await run(screenTextBeforeWrite("verse_dm", ["content"], { policy, ...noSpam }), { content: `[sweep-test] ${CANARY}` })).nexted).toBe(true);
  });
  test("canary in a public comment is refused with the existing message", async () => {
    const { res, nexted } = await run(screenTextBeforeWrite("main_comment", ["text"], { policy, ...noSpam }), { text: `[sweep-test] ${CANARY}` });
    expect(nexted).toBe(false);
    expect(res.statusCode).toBe(422);
    expect(res.body).toEqual({ ok: false, code: "content_refused", surface: "main_comment", error: "This message can't be sent", guidelinesPath: "/community-guidelines" });
    const verse = await run(screenTextBeforeWrite("verse_comment", ["text"], { policy, ...noSpam }), { text: CANARY }, { params: { postId: "9001" } });
    expect(verse.res.statusCode).toBe(422);
  });
  test("swearing in a public comment is posted", async () => {
    for (const text of ["[sweep-test] fuck this, what a shit game", "[sweep-test] you absolute fucking legend"]) {
      expect((await run(screenTextBeforeWrite("main_comment", ["text"], { policy, ...noSpam }), { text })).nexted, text).toBe(true);
    }
  });
  test("canary in an invite-only Verse is posted (chat, comment, discussion, card comment, profile)", async () => {
    const cases = [["verse_chat", ["content"], { body: { verseId: 501 } }, { content: CANARY, verseId: 501 }],
      ["verse_comment", ["text"], { params: { postId: "9002" } }, { text: CANARY }],
      ["reader_comment", ["text"], { params: { id: "503" } }, { text: CANARY }],
      ["verse_card_comment", ["body"], { params: { verseId: "501" } }, { body: CANARY }],
      ["verse_profile", ["displayName", "bio", "links"], { params: { id: "501" } }, { bio: CANARY }]];
    for (const [surface, fields, req, body] of cases) {
      expect((await run(screenTextBeforeWrite(surface, fields, { policy, ...noSpam }), body, req)).nexted, surface).toBe(true);
    }
  });
  test("a policy read that throws gets the public rule", async () => {
    const gate = screenTextBeforeWrite("verse_chat", ["content"], { policy: async () => { throw new Error("db down"); }, ...noSpam });
    expect((await run(gate, { content: CANARY })).res.statusCode).toBe(422);
  });
  test("the spam answer comes after the list, only for text that passed it; a spam store failure never blocks", async () => {
    const spam = vi.fn(async () => ({ status: 429, headers: { "Retry-After": "7" }, body: { ok: false, code: "slow_down" } }));
    const refused = await run(screenTextBeforeWrite("main_comment", ["text"], { policy, spam }), { text: CANARY });
    expect(refused.res.statusCode).toBe(422); expect(spam).not.toHaveBeenCalled();
    const slowed = await run(screenTextBeforeWrite("main_comment", ["text"], { policy, spam }), { text: "hello there everyone" });
    expect(slowed.res.statusCode).toBe(429); expect(slowed.res.headers["Retry-After"]).toBe("7");
    const broken = await run(screenTextBeforeWrite("main_comment", ["text"], { policy, spam: async () => { throw new Error("redis"); } }), { text: "hello there everyone" });
    expect(broken.nexted).toBe(true);
    const dm = vi.fn();
    expect((await run(screenTextBeforeWrite("main_dm", ["text"], { policy, spam: dm }), { text: "hello there everyone" })).nexted).toBe(true);
    expect(dm).not.toHaveBeenCalled();
  });
});

describe("public spam limits (the existing rate-limit store; thresholds proposed in SPAM_LIMITS)", () => {
  let user = 7_000_000;
  const req = (over = {}) => ({ method: "POST", user: { id: user }, headers: {}, params: {}, body: {}, ...over });
  beforeEach(() => { user += 1; });
  test("the proposal", () => {
    expect(SPAM_LIMITS).toEqual({ DUPLICATE_MIN_CHARS: 10, DUPLICATE_LIMIT: 3, DUPLICATE_WINDOW_SEC: 600, FLOOD_LIMIT: 20, FLOOD_WINDOW_SEC: 30 });
  });
  test("the same text: three copies in ten minutes, the fourth is refused with a clear message (any public surface)", async () => {
    const text = "Check out my channel for free stuff";
    const surfaces = ["main_comment", "verse_comment", "verse_chat", "reader_comment"];
    for (let i = 0; i < 3; i += 1) expect(await checkPublicSpam({ surface: surfaces[i], req: req(), texts: [text] })).toBeNull();
    const out = await checkPublicSpam({ surface: "showcase_comment", req: req(), texts: ["  CHECK out my channel   for free stuff "] });
    expect(out).toEqual({ status: 422, body: { ok: false, code: "content_refused", refusal: "duplicate_text", surface: "showcase_comment", error: DUPLICATE_MESSAGE, message: DUPLICATE_MESSAGE, guidelinesPath: "/community-guidelines" } });
    expect(await checkPublicSpam({ surface: "main_comment", req: req(), texts: ["Something entirely different"] })).toBeNull();
  });
  test("short replies are never counted as duplicates", async () => {
    for (let i = 0; i < 10; i += 1) expect(await checkPublicSpam({ surface: "main_comment", req: req(), texts: ["lol 😂"] })).toBeNull();
  });
  test("a flood: twenty writes in thirty seconds, then a short slow-down with Retry-After", async () => {
    for (let i = 0; i < SPAM_LIMITS.FLOOD_LIMIT; i += 1) expect(await checkPublicSpam({ surface: "verse_chat", req: req(), texts: [`message number ${i} in the room`] })).toBeNull();
    const out = await checkPublicSpam({ surface: "verse_chat", req: req(), texts: ["one more message please"] });
    expect(out.status).toBe(429);
    expect(out.body).toMatchObject({ ok: false, code: "slow_down", surface: "verse_chat", error: SLOW_DOWN_MESSAGE, message: SLOW_DOWN_MESSAGE });
    expect(out.body.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(out.body.retryAfterSeconds).toBeLessThanOrEqual(SPAM_LIMITS.FLOOD_WINDOW_SEC);
    expect(out.headers["Retry-After"]).toBe(String(out.body.retryAfterSeconds));
  });
  test("edits, profile saves and DMs are not counted; a retry of the same operation counts once", async () => {
    const text = "Exactly the same words again and again";
    for (let i = 0; i < 6; i += 1) {
      expect(await checkPublicSpam({ surface: "main_comment", req: req({ method: "PATCH" }), texts: [text] })).toBeNull();
      expect(await checkPublicSpam({ surface: "main_profile", req: req(), texts: [text] })).toBeNull();
      expect(await checkPublicSpam({ surface: "verse_profile", req: req(), texts: [text] })).toBeNull();
      expect(await checkPublicSpam({ surface: "main_dm", req: req(), texts: [text] })).toBeNull();
      const keyed = req({ headers: { "idempotency-key": "11111111-2222-4333-8444-555555555555" } });
      expect(await checkPublicSpam({ surface: "main_comment", req: keyed, texts: [text] })).toBeNull();
    }
  });
  test("counters are per account", async () => {
    const text = "A perfectly ordinary repeated sentence";
    for (let i = 0; i < 3; i += 1) await checkPublicSpam({ surface: "main_comment", req: req(), texts: [text] });
    expect((await checkPublicSpam({ surface: "main_comment", req: req(), texts: [text] })).status).toBe(422);
    user += 1;
    expect(await checkPublicSpam({ surface: "main_comment", req: req(), texts: [text] })).toBeNull();
  });
  test("the primitive is the existing store", async () => {
    const limit = vi.fn(rateLimitKeyed);
    await checkPublicSpam({ surface: "main_comment", req: req(), texts: ["a sentence long enough"] }, { limit });
    expect(limit.mock.calls.map(([a]) => a.key.split(":")[0])).toEqual(["spam-flood", "spam-dup"]);
  });
});

describe("the post-write pass (decisionService.evaluate)", () => {
  const subject = (text) => ({ subject_type: "main_dm_message", subject_id: "m1", content_kind: "main_dm", user_id: 1, text_payload: text });
  test("public content: hard patterns and the blocklist still apply (unchanged)", async () => {
    expect((await decisionService.evaluate({ ...subject("a forbidden-token"), content_kind: "comment" }, {})).visibility).toBe("removed");
    expect((await decisionService.evaluate({ ...subject("has slur-placeholder"), content_kind: "profile" }, {})).reasonCodes.length).toBeGreaterThan(0);
  });
  test("a DM or an invite-only Verse: no text pattern of either kind is matched", async () => {
    h.policy.classifiers.rateLimitChecks = false;
    for (const text of ["a forbidden-token", "has slur-placeholder"]) {
      const out = await decisionService.evaluate(subject(text), { privateText: true });
      expect(out).toMatchObject({ decision: "clean", visibility: "visible", reasonCodes: [] });
    }
  });
  test("a DM is not rate-flagged either (skipRateChecks reads no count)", async () => {
    h.policy.classifiers.rateLimitChecks = true;
    const out = await decisionService.evaluate(subject("hello"), { privateText: true, skipRateChecks: true });
    expect(out).toMatchObject({ decision: "clean", reasonCodes: [] });
  });
});
