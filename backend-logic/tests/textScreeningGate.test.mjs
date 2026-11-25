// PS-SAFE-API-011: text screening before delivery. Fixture proof (real code, no database).
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/textScreeningGate.test.mjs
//
//   - matching: whole words for space-written languages (never inside a longer
//     word), whole-term for Japanese/Chinese; NFKC, case and zero-width folding;
//   - the canary term from the operator file is refused; ordinary text passes;
//   - the gate answers 422 content_refused before the handler runs, logs term
//     ids only, and fails CLOSED (503) when the term list can't be used;
//   - INVENTORY: every person-to-person writing route carries the gate with its
//     surface and the field the route's schema actually uses;
//   - the client fixtures equal what the gate really sends.

import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";

const logged = vi.hoisted(() => []);
vi.mock("../shared/logger.js", () => {
  const record = (level) => (obj, msg) => logged.push({ level, obj, msg });
  const logger = { info: record("info"), warn: record("warn"), error: record("error"), debug: () => {}, child: () => logger };
  return { logger, default: logger };
});

const engine = await import("../moderationArch/textSafety/textScreening.js");
const { screenTextBeforeWrite, collectTexts } = await import("../middlewares/textScreeningGate.js");

const CANARY = "zqxv-canary-refuse";
const list = (terms) => engine.compileTermList([{ version: "fixture", terms }]);
const termList = (terms) => ({ terms: list(terms), versions: ["fixture"] });

describe("matching", () => {
  test("whole words only in space-written languages, including accents and Korean", () => {
    const t = termList([{ term: "badword", tier: "refuse" }, { term: "schlecht", tier: "refuse" }, { term: "나쁜말", tier: "refuse" }]);
    expect(engine.screenText("a badword here", { termList: t }).decision).toBe("refuse");
    expect(engine.screenText("BadWord!", { termList: t }).decision).toBe("refuse");
    expect(engine.screenText("notabadwordatall", { termList: t }).decision).toBe("allow");
    expect(engine.screenText("badwords", { termList: t }).decision).toBe("allow");
    expect(engine.screenText("sehr schlecht.", { termList: t }).decision).toBe("refuse");
    expect(engine.screenText("schlechtigkeit", { termList: t }).decision).toBe("allow");
    expect(engine.screenText("그건 나쁜말 이야", { termList: t }).decision).toBe("refuse");
  });

  test("Japanese and Chinese match the whole term as written, with no word boundaries", () => {
    const t = termList([{ term: "悪口語", tier: "refuse" }, { term: "壞詞", tier: "refuse" }]);
    expect(engine.screenText("これは悪口語です", { termList: t }).decision).toBe("refuse");
    expect(engine.screenText("這是壞詞嗎", { termList: t }).decision).toBe("refuse");
    expect(engine.screenText("悪口", { termList: t }).decision).toBe("allow");
  });

  test("NFKC, case and zero-width characters cannot split or disguise a term", () => {
    const t = termList([{ term: "badword", tier: "refuse" }]);
    expect(engine.screenText("bad​word", { termList: t }).decision).toBe("refuse");
    expect(engine.screenText("ｂａｄｗｏｒｄ", { termList: t }).decision).toBe("refuse");
  });

  test("refuse beats hold; matches report term ids, never the text", () => {
    const t = termList([{ term: "edgy", tier: "hold", id: "h1" }, { term: "badword", tier: "refuse", id: "r1" }]);
    expect(engine.screenText(["edgy", "badword"], { termList: t })).toMatchObject({ decision: "refuse", matched: ["h1", "r1"] });
    expect(engine.screenText("edgy", { termList: t }).decision).toBe("hold");
  });

  test("a malformed term list throws (the gate then fails closed)", () => {
    expect(() => engine.compileTermList([{ terms: [{ term: "", tier: "refuse" }] }])).toThrow(/term_invalid/);
    expect(() => engine.compileTermList([{ terms: [{ term: "x", tier: "maybe" }] }])).toThrow(/tier_invalid/);
    expect(() => engine.compileTermList([{}])).toThrow(/list_invalid/);
  });

  test("the shipped term files load (operator first) and refuse the canary", () => {
    const loaded = engine.loadTermList();
    expect(loaded.versions[0]).toBe("operator-2026-11-25.1");
    expect(loaded.versions).toHaveLength(8); // operator + seven curated languages (textScreeningTermLists.test.mjs)
    expect(engine.screenText(`[sweep-test] hello ${CANARY}`).decision).toBe("refuse");
    expect(engine.screenText("[sweep-test] hello there").decision).toBe("allow");
  });
});

// The refusal contract below is proven on the main_dm surface it was written for. Owner decision, 25 Nov 2026
// (#2834): DMs are no longer screened by default, so these gates pin the policy to the public rule; the default
// routing (DMs and invite-only Verses free, public screened, spam limits) is proven in textPolicyScope.test.mjs.
const SCREENED = Object.freeze({ policy: async () => "extreme", spam: null });

async function run(gate, body, req = {}) {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  let nexted = false;
  await gate({ body, user: { id: 30 }, headers: {}, params: {}, ...req }, res, () => { nexted = true; });
  return { res, nexted };
}

describe("the gate", () => {
  test("refuses before the handler with the stable contract, and logs no text", async () => {
    logged.length = 0;
    const { res, nexted } = await run(screenTextBeforeWrite("main_dm", ["text"], SCREENED), { threadId: 1, text: `[sweep-test] ${CANARY}` });
    expect(nexted).toBe(false);
    expect(res.statusCode).toBe(422);
    expect(res.body).toEqual({ ok: false, code: "content_refused", surface: "main_dm", error: "This message can't be sent", guidelinesPath: "/community-guidelines" });
    expect(JSON.stringify(logged)).not.toContain("sweep-test");
    expect(logged[0].obj.terms).toEqual(["canary.refuse"]);
  });

  test("passes ordinary text and requests without text (media-only, empty edits) to the handler", async () => {
    const gate = screenTextBeforeWrite("verse_chat", ["content"]);
    expect((await run(gate, { content: "[sweep-test] good morning" })).nexted).toBe(true);
    expect((await run(gate, { attachments: [] })).nexted).toBe(true);
  });

  test("fails closed: an unusable term list refuses the write with 503", async () => {
    const gate = screenTextBeforeWrite("main_comment", ["text"], { screen: () => { throw new Error("list unreadable"); } });
    const { res, nexted } = await run(gate, { text: "anything" });
    expect(nexted).toBe(false);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ ok: false, code: "text_screening_unavailable", surface: "main_comment" });
  });

  test("bios screen the name, the bio and each link's label and URL", async () => {
    expect(collectTexts({ displayName: "n", bio: "b", links: [{ label: "l", url: "u" }, "s"] }, ["displayName", "bio", "links"])).toEqual(["n", "b", "l", "u", "s"]);
    const { res } = await run(screenTextBeforeWrite("verse_profile", ["displayName", "bio", "links"]), { links: [{ label: CANARY, url: "https://x.test" }] });
    expect(res.statusCode).toBe(422);
  });

  test("the client fixtures are exactly what the gate sends", async () => {
    const fixtures = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/text-screening-fixtures.json", import.meta.url), "utf8"));
    const refused = await run(screenTextBeforeWrite("main_dm", ["text"], SCREENED), fixtures.cases.refused.request.body);
    expect({ status: refused.res.statusCode, body: refused.res.body }).toEqual(fixtures.cases.refused.response);
    const failed = await run(screenTextBeforeWrite("main_dm", ["text"], { ...SCREENED, screen: () => { throw new Error("x"); } }), fixtures.cases.unavailable.request.body);
    expect({ status: failed.res.statusCode, body: failed.res.body }).toEqual(fixtures.cases.unavailable.response);
    expect((await run(screenTextBeforeWrite("main_dm", ["text"], SCREENED), fixtures.cases.allowed.request.body)).nexted).toBe(true);
  });
});

describe("011-B: a retry of an operation that already has a receipt is answered by the handler, never refused", () => {
  const probe = (answer) => Object.assign(async () => { if (answer instanceof Error) throw answer; return answer; }, { receiptName: "fixture" });
  test("existing receipt: the handler answers (committed, conflict or expired), even for refused text", async () => {
    const { nexted, res } = await run(screenTextBeforeWrite("main_dm", ["text"], { ...SCREENED, existingOperation: probe(true) }), { text: CANARY });
    expect(nexted).toBe(true); expect(res.statusCode).toBe(200);
  });
  test("no receipt: a new write is screened and refused", async () => {
    const { nexted, res } = await run(screenTextBeforeWrite("main_dm", ["text"], { ...SCREENED, existingOperation: probe(false) }), { text: CANARY });
    expect(nexted).toBe(false); expect(res.statusCode).toBe(422);
  });
  test("unreadable receipt: fail closed with 503 and no write, also for ordinary text", async () => {
    const { nexted, res } = await run(screenTextBeforeWrite("main_dm", ["text"], { ...SCREENED, existingOperation: probe(new Error("db down")) }), { text: "[sweep-test] hello" });
    expect(nexted).toBe(false); expect(res.statusCode).toBe(503); expect(res.body.code).toBe("text_screening_unavailable");
  });
  test("a request without text never reads the receipt", async () => {
    let read = false;
    const gate = screenTextBeforeWrite("main_dm", ["text"], { ...SCREENED, existingOperation: Object.assign(async () => { read = true; return false; }, { receiptName: "x" }) });
    expect((await run(gate, { attachments: [] })).nexted).toBe(true); expect(read).toBe(false);
  });
});

describe("011-C: a term without an id never puts its text in a log", () => {
  test("the derived id is opaque and the refusal log carries no term text", async () => {
    const t = engine.compileTermList([{ terms: [{ term: "zqxvnoidterm", tier: "refuse" }] }]);
    expect(t[0].id).toMatch(/^term:[a-f0-9]{16}$/);
    logged.length = 0;
    const termList = { terms: t, versions: ["fixture"] };
    const { res } = await run(screenTextBeforeWrite("main_dm", ["text"], { ...SCREENED, screen: (v) => engine.screenText(v, { termList }) }), { text: "say zqxvnoidterm now" });
    expect(res.statusCode).toBe(422);
    expect(JSON.stringify(logged)).not.toContain("zqxvnoidterm");
    expect(logged.at(-1).obj.terms).toEqual([t[0].id]);
  });
});

// Every person-to-person writing route, with the surface and the body field its schema uses.
const INVENTORY = [
  ["roraArch/mainController.js", "post", "/messages/send", "main_dm", ["text"], "client_operation_receipts:main_message"],
  ["roraArch/mainController.js", "post", "/messages/send-staged", "main_dm", ["text"], "client_operation_receipts:main_message"],
  ["roraArch/mainController.js", "patch", "/messages/:messageId", "main_dm", ["body"]],
  ["roraArch/mainController.js", "post", "/messages/look-into/send", "verse_dm", ["text"]],
  ["roraArch/mainController.js", "post", "/messages/verse-reply", "verse_dm", ["content"]],
  ["roraArch/mainController.js", "post", "/content/:postId/interaction", "main_comment", ["text"], "client_operation_receipts:main_comment"],
  ["roraArch/mainController.js", "post", "/posts/:postId/interaction", "main_comment", ["text"], "client_operation_receipts:main_comment"],
  ["roraArch/mainController.js", "post", "/feed/posts/:postId/interaction", "main_comment", ["text"], "client_operation_receipts:main_comment"],
  ["roraArch/mainController.js", "patch", "/content/:postId/interactions/:commentId", "main_comment", ["text"], "client_operation_receipts:main_comment_edit"],
  ["roraArch/mainController.js", "patch", "/posts/:postId/interactions/:commentId", "main_comment", ["text"], "client_operation_receipts:main_comment_edit"],
  ["roraArch/mainController.js", "patch", "/feed/posts/:postId/interactions/:commentId", "main_comment", ["text"], "client_operation_receipts:main_comment_edit"],
  ["roraArch/mainController.js", "post", "/profile/verses/:verseId/comments", "verse_card_comment", ["body"], "client_operation_receipts:profile_verse_comment"],
  ["roraArch/mainController.js", "patch", "/profile/verses/:verseId/comments/:commentId", "verse_card_comment", ["body"], "client_operation_receipts:profile_verse_comment_edit"],
  ["roraArch/mainController.js", "post", "/verses/:verseId/comments", "verse_card_comment", ["body"], "client_operation_receipts:profile_verse_comment"],
  ["roraArch/mainController.js", "patch", "/verses/:verseId/comments/:commentId", "verse_card_comment", ["body"], "client_operation_receipts:profile_verse_comment_edit"],
  ["roraArch/mainController.js", "post", "/updateProfile", "main_profile", ["bio"]],
  ["roraArch/mainController.js", "post", "/messages/look-into/operations/:operationId/send", "verse_dm", ["text"], "verse_dm_operation_receipts"],
  ["verseArch/verseController.js", "post", "/dm/message", "verse_dm", ["content"]],
  ["verseArch/verseController.js", "patch", "/dm/messages/:messageId", "verse_dm", ["content"]],
  // CS6-ROOM-RETRY (release 2.2): a keyed room send resolves its receipt first (verse_chat_operation_receipts).
  ["verseArch/verseController.js", "post", "/chat/send", "verse_chat", ["content"], "verse_chat_operation_receipts"],
  ["verseArch/verseController.js", "patch", "/chat/messages/:messageId", "verse_chat", ["content"]],
  ["verseArch/verseController.js", "post", "/posts/:postId/comments", "verse_comment", ["text"]],
  ["verseArch/verseController.js", "patch", "/posts/:postId/comments/:commentId", "verse_comment", ["text"]],
  ["verseArch/recipes/readerRoutes.js", "post", "/:id/reader/works/:workId/discussion", "reader_comment", ["text"], "client_operation_receipts:main_comment"],
  ["verseArch/recipes/readerRoutes.js", "patch", "/:id/reader/works/:workId/discussion/:commentId", "reader_comment", ["text"]],
  ["verseArch/recipes/readerRoutes.js", "patch", "/:id/reader/profiles/me", "verse_profile", ["displayName", "bio", "links"]],
  ["verseArch/recipes/showcaseRoutes.js", "post", "/:id/showcase/works/:workId/discussion", "showcase_comment", ["text"], "client_operation_receipts:main_comment"],
  ["verseArch/recipes/showcaseRoutes.js", "patch", "/:id/showcase/works/:workId/discussion/:commentId", "showcase_comment", ["text"]],
];

// Imported once, outside any test timeout: the main router is large.
const ROUTERS = Object.fromEntries(await Promise.all([...new Set(INVENTORY.map((row) => row[0]))]
  .map(async (file) => [file, (await import(`../${file}`)).default])));

describe("inventory: every person-to-person writing route carries the gate (the forward is screened in its service: textScreeningReplay.test.mjs)", () => {
  test.each(INVENTORY)("%s %s %s", async (file, method, path, surface, fields, receipt = null) => {
    const router = ROUTERS[file];
    const layer = router.stack.find((l) => l.route?.path === path && l.route.methods[method]);
    expect(layer, `${method} ${path} not found`).toBeTruthy();
    const handlers = layer.route.stack.map((s) => s.handle);
    const gateIndex = handlers.findIndex((h) => h.textScreeningSurface === surface);
    expect(gateIndex, `${method} ${path} has no ${surface} gate`).toBeGreaterThan(-1);
    expect([...handlers[gateIndex].textScreeningFields]).toEqual(fields);
    // Reliable routes resolve an existing receipt before screening (011-B).
    expect(handlers[gateIndex].textScreeningReceipt, `${method} ${path} receipt probe`).toBe(receipt);
    expect(gateIndex, "the gate must run before the handler").toBeLessThan(handlers.length - 1);
  });

  test("the Channel Hub reliable send carries the gate on its body", async () => {
    const { default: router } = await import("../verseArch/channelHub/send/reliableSendRoutes.js");
    const handlers = router.stack.flatMap((l) => l.route?.stack.map((s) => s.handle) || []);
    const gate = handlers.find((h) => h.textScreeningSurface === "verse_chat");
    expect(gate && [...gate.textScreeningFields]).toEqual(["body"]);
    expect(gate.textScreeningReceipt).toBe("channel_hub_send_receipts");
  });
});
