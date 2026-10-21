/**
 * VERSE-B6 C6-ID.F2 (U11): a cold entry learns the Verse's official name and
 * native font from the route it already calls first, `GET /verses/resolve/:slug`,
 * so the loading screen never shows the slug.
 *
 * The handler, the preview access rule and the containment gate run for real;
 * storage is an isolated in-memory double. Nothing real is read or written.
 * Run: npx vitest run tests/verseB6ColdEntryIdentity.test.mjs
 */
import { beforeEach, expect, test, vi } from "vitest";

const f = vi.hoisted(() => ({ rows: {}, memberships: [] }));
vi.mock("../shared/db.js", () => ({ supabase: { from(table) {
  const filters = []; let limit = Infinity;
  const answer = (single = false) => {
    const data = (f.rows[table] || []).filter((r) => filters.every((fn) => fn(r))).slice(0, limit);
    return { data: single ? (data[0] || null) : data, error: null };
  };
  const q = { select: () => q, eq: (k, v) => { filters.push((r) => String(r[k]) === String(v)); return q; },
    in: (k, values) => { filters.push((r) => values.includes(r[k])); return q; },
    is: (k, v) => { filters.push((r) => (r[k] ?? null) === v); return q; }, limit: (n) => { limit = n; return q; }, order: () => q,
    maybeSingle: async () => answer(true), single: async () => answer(true),
    then: (resolve, reject) => Promise.resolve(answer()).then(resolve, reject) };
  return q;
}, rpc: async () => ({ data: [], error: null }) } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { error() {}, warn() {}, info() {}, debug() {} } }));
vi.mock("../verseArch/designStudio/designStudioService.js", () => ({ designStudioService: {} }));
vi.mock("../verseArch/verseModel.js", async (original) => ({ ...await original(),
  resolveVerseIdByName: async (slug) => f.rows.verses.find((v) => v.slug === slug)?.verse_id,
  fetchVerseById: async (id) => f.rows.verses.find((v) => v.verse_id === Number(id)),
  fetchActiveMembership: async (verseId, userId) => f.memberships.find((m) => m.verse_id === Number(verseId) && m.user_id === Number(userId)) || null,
}));

const { resolveVerse } = await import("../verseArch/verseService.js");

const response = () => ({ statusCode: 200, locals: {}, headers: {}, status(n) { this.statusCode = n; return this; },
  json(body) { this.body = body; return this; }, set(k, v) { this.headers[k] = v; }, vary() {} });
const resolve = async (slug, userId = 7) => {
  const res = response();
  await resolveVerse({ params: { verseName: slug }, headers: {}, user: userId ? { id: userId } : null }, res);
  return res;
};
const created = (over = {}) => ({
  verse_id: 41, slug: "harbour-notes", template_key: "aesthetic_club", status: "active", visibility: "public",
  is_predefined: false, owner_user_id: 99,
  compiled_payload: { name: "Harbour Notes", manifest: { runtime: { designTokens: { fontDisplay: "'Cormorant Garamond', Georgia, serif" } } } },
  ...over,
});

beforeEach(() => { f.rows = { verses: [] }; f.memberships = []; });

test("a public created Verse resolves with its official name and native font, never the slug", async () => {
  f.rows.verses = [created()];
  const res = await resolve("harbour-notes");
  expect(res.statusCode).toBe(200);
  expect(res.body).toMatchObject({ verseId: 41,
    identity: { name: "Harbour Notes", nativeFontFamily: "'Cormorant Garamond', Georgia, serif" } });
  expect(res.headers["Cache-Control"]).toBe("private, no-store");
});

test("without a compiled name it falls back to the builder name, then a readable slug, as Main does", async () => {
  f.rows.verses = [created({ compiled_payload: {}, builder_config: { name: "Builder Harbour" } })];
  expect((await resolve("harbour-notes")).body.identity).toEqual({ name: "Builder Harbour", nativeFontFamily: null });
  f.rows.verses = [created({ compiled_payload: {}, builder_config: {} })];
  expect((await resolve("harbour-notes")).body.identity.name).toBe("Harbour Notes");
});

test("an invite-only Verse resolves for its member, and stays a bare 404 for anyone else", async () => {
  f.rows.verses = [created({ visibility: "invite_only" })];
  const outsider = await resolve("harbour-notes", 7);
  expect(outsider.statusCode).toBe(404);
  expect(outsider.body.identity).toBeUndefined();
  expect(outsider.body.verseId).toBeUndefined();
  f.memberships = [{ verse_id: 41, user_id: 7, status: "active" }];
  const member = await resolve("harbour-notes", 7);
  expect(member.body.identity.name).toBe("Harbour Notes");
});

test("a predefined Verse carries no identity here: its loading name stays the client's fixed one", async () => {
  f.rows.verses = [created({ verse_id: 1, slug: "aesthetics", template_key: "aesthetics", is_predefined: true, compiled_payload: { name: "Aesthetics" } })];
  const res = await resolve("aesthetics");
  expect(res.statusCode).toBe(200);
  expect(res.body.verseId).toBe(1);
  expect(res.body.identity).toBeUndefined();
});
