/**
 * #2836 (owner, 25 Nov 2026, after #2834): the middle ground for public text.
 *
 *   level 1  the extreme-only list (textScreening.js; unchanged here): "This message can't be sent";
 *   level 2  an insult aimed at someone, or graphic sexual language: refused with AIMED_MESSAGE;
 *   level 3  everyday swearing passes; a text of 3+ swear words that are over half its words is
 *            refused with LESS_SWEARING_MESSAGE.
 *   DMs and invite-only Verses: never checked (textPolicy.js), so the same texts are delivered.
 *
 * Real terms appear here as fixtures only (the owner: "never real terms through production").
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/publicTextLevels.test.mjs
 */
import { describe, expect, test, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }));

const levelsModule = await import("../moderationArch/textSafety/publicTextLevels.js");
const { publicTextLevel, publicTextLevelOf, AIMED_MESSAGE, LESS_SWEARING_MESSAGE, DENSITY, LEVEL_THRESHOLDS, loadPublicTextLevels, compileLexicon } = levelsModule;
const { screenText } = await import("../moderationArch/textSafety/textScreening.js");
const { screenTextBeforeWrite, textVerdict } = await import("../middlewares/textScreeningGate.js");
const { resolveTextPolicy, TEXT_POLICIES } = await import("../moderationArch/textSafety/textPolicy.js");
const { screenForPublication, GATE_OUTCOMES } = await import("../moderationArch/moderation/publicationGate.js");

const EVERYDAY = ["this is fucking amazing", "oh shit", "damn", "you absolute fucking legend", "you guys are fucking awesome",
  "holy shit you did it", "what the fuck you doing lol", "this car is a piece of shit", "you know life's a bitch",
  "joder, qué partido", "putain, c'est magnifique", "scheiße, das war knapp", "くそ、負けた", "他媽的好棒", "씨발 진짜 좋다"];
const AIMED = {
  en: ["fuck you", "you're a piece of shit", "you stupid bitch", "@sam is a cunt", "ur such an asshole", "fuck all of you", "go fuck yourself", "stfu", "fuck your mom"],
  es: ["eres una puta", "vete a la mierda", "eres un pedazo de mierda"],
  fr: ["t'es qu'un connard", "espèce de connard", "ta gueule"],
  de: ["du bist ein Arschloch", "fick dich", "verpiss dich"],
  ja: ["お前はクズだ", "てめえはクソ野郎だ", "くたばれ"],
  ko: ["너 개새끼야", "니가 병신이야", "좆까"],
  "zh-Hant": ["你這個混蛋", "妳是賤人", "幹你娘"],
};
const SEXUAL = ["send nudes", "suck my dick", "show me your tits", "nice blowjob", "chúpamela", "suce ma bite", "fick mich", "フェラチオ", "섹스하자", "口交"];
const DENSE = ["fuck fuck fuck", "shit shit damn", "fuck this shit damn", "mierda mierda joder", "putain de merde bordel"];
const UNDER = ["oh shit damn", "damn, that was fucking close, holy shit", "fuck yeah, best shit ever, damn good game"];
// Precision: words that look like the lists but are not (a sample of what the rules were shaped around).
const PRECISION = ["eres la puta ama", "te quiero, cabrón", "une espèce de champignon", "Du bist dick", "やくそくする", "ファックス送って",
  "カスタム", "迷你裙", "操作系統", "너무 병신 같아", "summa cum laude", "get your ass over here", "your bite is worse than your bark",
  "con con con", "you bitching about it again", "Moby Dick is your favorite book", "did you see that bitch of a storm"];

describe("the classifier (levels 2 and 3)", () => {
  test("the proposed thresholds", () => {
    expect(DENSITY).toEqual({ MIN_SWEARS: 3, MIN_SHARE: 0.5 });
    expect(LEVEL_THRESHOLDS).toEqual({ AIM_GAP: 4, CURSE_GAP: 2, BODY_GAP: 2 });
    expect(loadPublicTextLevels().languages.map((l) => l.lang)).toEqual(["en", "es", "fr", "de", "ja", "ko", "zh-Hant"]);
  });
  test("everyday swearing passes (7 languages)", () => {
    for (const text of EVERYDAY) expect(publicTextLevel([text]), text).toBeNull();
  });
  test("an insult aimed at someone is refused (7 languages)", () => {
    for (const [lang, texts] of Object.entries(AIMED)) for (const text of texts) {
      expect(publicTextLevel([text]), `${lang}: ${text}`).toMatchObject({ refusal: "aimed_at_someone", rule: "insult", message: AIMED_MESSAGE });
    }
  });
  test("graphic sexual language is refused, aimed or not", () => {
    for (const text of SEXUAL) expect(publicTextLevel([text]), text).toMatchObject({ refusal: "aimed_at_someone", rule: "sexual", message: AIMED_MESSAGE });
  });
  test("density: over the limit refused, under it passes", () => {
    for (const text of DENSE) expect(publicTextLevel([text]), text).toMatchObject({ refusal: "less_swearing", rule: "density", message: LESS_SWEARING_MESSAGE });
    for (const text of UNDER) expect(publicTextLevel([text]), text).toBeNull();
    expect(publicTextLevelOf("fuck this shit damn")).toMatchObject({ swears: 3, words: 4 });
    expect(publicTextLevelOf("fuck shit damn it all to hell")).toBeNull(); // 3 of 7: not over half
  });
  test("precision: look-alikes pass", () => {
    for (const text of PRECISION) expect(publicTextLevel([text]), text).toBeNull();
  });
  test("an aimed text anywhere in a write wins over a dense one; empty input passes", () => {
    expect(publicTextLevel(["fuck fuck fuck", "fuck you"])).toMatchObject({ refusal: "aimed_at_someone" });
    expect(publicTextLevel(["", "   ", null])).toBeNull();
  });
  test("a malformed lexicon throws (the caller fails closed)", () => {
    expect(() => compileLexicon({ languages: { en: { targets: [] } } })).toThrow("public_text_levels_invalid");
  });
});

/** A supabase-js-shaped read over in-memory rows (as textPolicyScope.test.mjs). */
function fakeDb(tables) {
  return { from(table) {
    const filters = [];
    const b = { select: () => b, order: () => b, limit: () => b, eq(c, v) { filters.push([c, v]); return b; },
      async maybeSingle() { return { data: (tables[table] || []).filter((r) => filters.every(([c, v]) => String(r[c]) === String(v)))[0] || null, error: null }; } };
    return b;
  } };
}
const TABLES = {
  verses: [{ verse_id: 500, visibility: "public", is_predefined: false, template_key: "self-verse", recipe_key: "channel_hub" },
    { verse_id: 501, visibility: "invite_only", is_predefined: false, template_key: "self-verse", recipe_key: "channel_hub" }],
  verse_recipe_instances: [],
  rora_posts: [{ id: 9001, scope: "verse", verse_id: 500, verse_type: "self-verse" }, { id: 9002, scope: "verse", verse_id: 501, verse_type: "self-verse" }],
};
async function run(gate, body, req = {}) {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(x) { this.body = x; return this; }, set() { return this; } };
  let nexted = false;
  await gate({ method: "POST", body, user: { id: 2836 }, headers: {}, params: {}, ...req }, res, () => { nexted = true; });
  return { res, nexted };
}

describe("the gate under the default policy", () => {
  const db = fakeDb(TABLES);
  const opts = { policy: (surface, req) => resolveTextPolicy(surface, req, { db }), spam: null };
  const ALL = [...EVERYDAY, ...Object.values(AIMED).flat(), ...SEXUAL, ...DENSE];

  test("public: everyday swearing posted; aimed and sexual refused in place; dense refused with the friendly message", async () => {
    const comment = screenTextBeforeWrite("main_comment", ["text"], opts);
    expect((await run(comment, { text: "this is fucking amazing" })).nexted).toBe(true);
    const aimed = await run(comment, { text: "fuck you" });
    expect(aimed.nexted).toBe(false);
    expect(aimed.res.statusCode).toBe(422);
    expect(aimed.res.body).toEqual({ ok: false, code: "content_refused", refusal: "aimed_at_someone", surface: "main_comment",
      error: AIMED_MESSAGE, message: AIMED_MESSAGE, guidelinesPath: "/community-guidelines" });
    expect((await run(comment, { text: "send nudes" })).res.body.refusal).toBe("aimed_at_someone");
    const dense = await run(comment, { text: "fuck fuck fuck" });
    expect(dense.res.statusCode).toBe(422);
    expect(dense.res.body).toMatchObject({ code: "content_refused", refusal: "less_swearing", error: LESS_SWEARING_MESSAGE });
    const verse = await run(screenTextBeforeWrite("verse_comment", ["text"], opts), { text: "you're a piece of shit" }, { params: { postId: "9001" } });
    expect(verse.res.body.refusal).toBe("aimed_at_someone");
  });
  test("level 1 keeps the existing message and body (no refusal field)", async () => {
    const out = await run(screenTextBeforeWrite("main_comment", ["text"], opts), { text: "zqxv-canary-refuse fuck you" });
    expect(out.res.body).toEqual({ ok: false, code: "content_refused", surface: "main_comment", error: "This message can't be sent", guidelinesPath: "/community-guidelines" });
  });
  test("a DM and an invite-only Verse: the same texts are all delivered", async () => {
    const free = [["main_dm", ["text"], {}, "text"], ["verse_dm", ["content"], { body: {} }, "content"],
      ["verse_chat", ["content"], {}, "content", 501], ["verse_comment", ["text"], { params: { postId: "9002" } }, "text"]];
    for (const [surface, fields, req, field, verseId] of free) {
      const gate = screenTextBeforeWrite(surface, fields, opts);
      for (const text of ALL) {
        const body = { [field]: text, ...(verseId ? { verseId } : {}) };
        expect((await run(gate, body, req)).nexted, `${surface}: ${text}`).toBe(true);
      }
    }
  });
  test("the levels run only on text the extreme list allowed; a lexicon failure fails closed (503)", () => {
    const levels = vi.fn(() => null);
    textVerdict(["zqxv-canary-refuse"], "main_comment", { screen: screenText, levels });
    expect(levels).not.toHaveBeenCalled();
    const broken = textVerdict(["hello"], "main_comment", { screen: screenText, levels: () => { throw new Error("lexicon"); } });
    expect(broken).toMatchObject({ status: 503, body: { code: "text_screening_unavailable" } });
  });
});

describe("the post publication gate", () => {
  const policy = { getActivePolicy: async () => ({ id: "p", version: "1.1.0", is_active: true }), getActivePolicyId: async () => "p",
    getAutoRemovePatterns: async () => [], getTextBlocklist: async () => [], isClassifierEnabled: async () => true };
  const gate = async (text, textPolicy = TEXT_POLICIES.EXTREME) => screenForPublication({ text, policy, textPolicy });
  test("public: aimed and dense refused with the level's wording; everyday swearing published", async () => {
    expect(await gate("you're a piece of shit")).toMatchObject({ outcome: GATE_OUTCOMES.REJECTED, safeReason: AIMED_MESSAGE, refusal: "aimed_at_someone" });
    expect(await gate("send nudes")).toMatchObject({ outcome: GATE_OUTCOMES.REJECTED, safeReason: AIMED_MESSAGE });
    expect(await gate("fuck fuck fuck")).toMatchObject({ outcome: GATE_OUTCOMES.REJECTED, safeReason: LESS_SWEARING_MESSAGE });
    expect((await gate("this is fucking amazing")).outcome).toBe(GATE_OUTCOMES.APPROVED);
  });
  test("an invite-only Verse: the same texts are published", async () => {
    for (const text of ["you're a piece of shit", "send nudes", "fuck fuck fuck"]) expect((await gate(text, TEXT_POLICIES.NONE)).outcome, text).toBe(GATE_OUTCOMES.APPROVED);
  });
});
