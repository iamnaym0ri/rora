/**
 * Release 2.2.19, the smaller server halves:
 *   16  the Discord picture's stored value is a reference the database binds (the upload's own), never an internal
 *       storage URL; a broken one is imported again on the owner's read; /connectors never sends the stored value;
 *       Steam left the coming-soon catalog (its "Verified via Discord" tile stays);
 *   19  joined-list says which Verses the person owns and names a predefined Verse by its catalog name; Verse
 *       Settings' read is open past a parent's time limit; /verses/mine reads the author note from the authoritative
 *       surface;
 *   20  feedback and bug reports answer the field's own message;
 *   11  a seeded page 1 draws from a deeper window (deterministic), and its cursor starts at the top of the feed.
 * Run: npx vitest run tests/release2219ServerItems.test.mjs
 */
import fs from "node:fs";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("item 16: the Discord picture", async () => {
  const { servableAvatarReference, discordAvatarNeedsImport } = await import("../roraArch/services/discordAvatarImport.js");
  const { CONNECTOR_CATALOG } = await import("../roraArch/contracts/connectorContract.js");
  const HASH = "0123456789abcdef0123456789abcdef";
  test("servable: the API's own /media/owned/<id>; never an internal storage URL or another site", () => {
    expect(servableAvatarReference("/media/owned/00000000-0000-4000-8000-000000000071")).toBe(true);
    expect(servableAvatarReference("http://rora-tail-gateway.railway.internal:8080/storage/v1/object/public/rora-media/users/1/connectors/discord/a.png")).toBe(false);
    expect(servableAvatarReference(`https://cdn.discordapp.com/avatars/1/${HASH}.png`)).toBe(false);
    expect(servableAvatarReference("")).toBe(false);
  });
  test("an identity needs an import when its current hash has no servable picture", () => {
    expect(discordAvatarNeedsImport({ avatarHash: HASH })).toBe(true);
    expect(discordAvatarNeedsImport({ avatarHash: HASH, avatarMedia: { url: "http://rora-tail-gateway.railway.internal:8080/storage/v1/object/public/x.png", avatarHash: HASH } })).toBe(true);
    expect(discordAvatarNeedsImport({ avatarHash: HASH, avatarMedia: { url: "/media/owned/00000000-0000-4000-8000-000000000071", avatarHash: "f".repeat(32) } })).toBe(true);
    expect(discordAvatarNeedsImport({ avatarHash: HASH, avatarMedia: { url: "/media/owned/00000000-0000-4000-8000-000000000071", avatarHash: HASH } })).toBe(false);
    expect(discordAvatarNeedsImport({ avatarHash: null })).toBe(false);
  });
  test("the import stores the upload's own reference (no canonicalising), and /connectors repairs and never sends the stored value", () => {
    const importer = src("roraArch/services/discordAvatarImport.js");
    expect(importer).toMatch(/const value = \{ url: uploaded\.publicUrl, avatarHash: identity\.avatarHash/);
    expect(importer).not.toMatch(/canonicalizeMediaUrl/);
    const controller = src("roraArch/mainController.js");
    expect(controller).toMatch(/discordAvatarNeedsImport\(discordRow\?\.metadata\?\.identity\)\) void importDiscordAvatarForUser\(req\.session\.user\.id\)/);
    expect(controller).toMatch(/connectors: data\.map\(withoutStoredAvatarMedia\)/);
  });
  test("Steam is no longer a coming-soon connection; the Steam account Discord verifies still maps to its tile", () => {
    expect(CONNECTOR_CATALOG.steam).toBeUndefined();
    expect(Object.keys(CONNECTOR_CATALOG)).toEqual(["spotify", "discord"]);
    expect(src("roraArch/contracts/oauthContracts.js")).toMatch(/steam: "steam"/);
  });
});

describe("item 19: Verse Settings around the edges", async () => {
  const { timeLimitRefusal } = await import("../roraArch/services/parentTimeLimit.js");
  test("Verse Settings' read is open past a parent's time limit, as GET /settings is (its save is not exempt)", async () => {
    expect(await timeLimitRefusal({ path: "/verses/settings-root", method: "GET" }, 501)).toBeNull();
    expect(await timeLimitRefusal({ path: "/settings", method: "GET" }, 501)).toBeNull();
    expect(src("roraArch/services/parentTimeLimit.js")).toMatch(/\(r, m\) => r === "\/verses\/settings-root" && m === "GET"/);
  });
  test("joined-list: isOwner (never on Rora's predefined Verses) and one name per predefined Verse", () => {
    const controller = src("roraArch/mainController.js");
    expect(controller).toMatch(/isOwner:\s+m\.isPredefined !== true && Number\(m\.ownerUserId\) > 0 && Number\(m\.ownerUserId\) === Number\(userId\)/);
    expect(controller).toMatch(/name:\s+\(m\.isPredefined === true && String\(verseMetadata\?\.get\?\.\(m\.versetype\)\?\.displayName \|\| ""\)\.trim\(\)\) \|\| m\.name/);
  });
  test("/verses/mine reads the author note from the authoritative surface (a recipe-assembled Verse keeps it in its payload)", () => {
    expect(src("verseArch/verseService.js")).toMatch(/author_description: String\(effectiveBuilderSurface\(row\)\.authorDescription \|\| ""\)\.trim\(\) \|\| null/);
  });
});

describe("item 20: the field's own message", async () => {
  const { validate } = await import("../middlewares/validate.js");
  const { feedbackSchema } = await import("../roraArch/schemas/feedbackSchema.js");
  const { bugReportSchema } = await import("../roraArch/schemas/bugReportSchema.js");
  const run = (schema, body, opts) => { const res = { status(n) { this.code = n; return this; }, json(x) { this.body = x; return this; } }; let next = false; validate(schema, opts)({ body }, res, () => { next = true; }); return { res, next }; };
  test("with fieldMessages the 400 says what is wrong with which field; without, the body is exactly as before", () => {
    const long = run(feedbackSchema, { category: "bug", subject: "s".repeat(201), body: "b" }, { fieldMessages: true });
    expect(long.res.code).toBe(400);
    expect(long.res.body).toMatchObject({ code: "validation_error", message: "Keep the subject to 200 characters or fewer.", error: "Keep the subject to 200 characters or fewer.", field: "subject" });
    expect(run(bugReportSchema, { title: "t", category: "c" }, { fieldMessages: true }).res.body.message).toBe("Describe what happened.");
    const plain = run(feedbackSchema, { category: "bug", subject: "s".repeat(201), body: "b" });
    expect(plain.res.body).toMatchObject({ message: "Invalid request body", error: "Invalid request body" });
    expect(plain.res.body.field).toBeUndefined();
    expect(run(feedbackSchema, { category: "bug", subject: "s", body: "b" }, { fieldMessages: true }).next).toBe(true);
  });
  test("both routes ask for it", () => {
    const routes = src("moderationArch/moderationController.js");
    expect(routes).toMatch(/validate\(bugReportSchema, \{ fieldMessages: true \}\)/);
    expect(routes).toMatch(/validate\(feedbackSchema, \{ fieldMessages: true \}\)/);
  });
});

describe("item 11: the deeper draw", async () => {
  const { seededDraw, topOfFeedCursor, parseSeededCursor, MAX_SHOWN_AHEAD, DEEP_WINDOW_PAGES } = await import("../roraArch/contracts/joinedFeedShuffle.js");
  const posts = Array.from({ length: 60 }, (_, n) => ({ id: 1000 + n, created_at: new Date(Date.UTC(2026, 10, 1, 0, n)).toISOString() }));
  test("same seed, same draw; another seed, another; the draw reaches past the newest two pages and still leans newer", () => {
    const a = seededDraw(posts, 11, { take: 20, tau: 20 }).map((p) => p.id);
    expect(seededDraw(posts, 11, { take: 20, tau: 20 }).map((p) => p.id)).toEqual(a);
    expect(seededDraw(posts, 12, { take: 20, tau: 20 }).map((p) => p.id)).not.toEqual(a);
    expect(a).toHaveLength(20);
    let older = 0, sum = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const ids = seededDraw(posts, seed, { take: 20, tau: 20 }).map((p) => p.id);
      if (ids.some((id) => id < 1040)) older += 1;
      sum += ids.reduce((acc, id) => acc + id, 0) / ids.length;
    }
    expect(older).toBeGreaterThan(30);
    expect(sum / 40).toBeGreaterThan(1029.5 + 3);
    expect(DEEP_WINDOW_PAGES).toBe(6);
  });
  test("the top-of-feed cursor includes the newest row and names what page 1 showed", () => {
    const newest = posts.at(-1);
    const cursor = topOfFeedCursor(newest, 42, ["1059", "1010"]);
    const parsed = parseSeededCursor(cursor);
    expect(parsed).toMatchObject({ ts: newest.created_at, id: "1060", seed: 42 });
    expect(parsed.shownAhead).toEqual(["1059", "1010"]);
    expect(topOfFeedCursor(newest, null)).toBeNull();
    expect(MAX_SHOWN_AHEAD).toBeGreaterThanOrEqual(120);
  });
});
