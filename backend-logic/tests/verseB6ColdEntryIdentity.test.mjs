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

const f = vi.hoisted(() => ({ rows: {}, memberships: [], errors: {}, reads: [], loggedErrors: [] }));
vi.mock("../shared/db.js", () => ({ supabase: { from(table) {
  f.reads.push(table);
  const filters = []; let limit = Infinity;
  const answer = (single = false) => {
    if (f.errors[table]) return { data: null, error: f.errors[table] };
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
vi.mock("../shared/logger.js", () => ({ logger: { error(...args) { f.loggedErrors.push(args); }, warn() {}, info() {}, debug() {} } }));
vi.mock("../verseArch/designStudio/designStudioService.js", () => ({ designStudioService: {} }));
vi.mock("../verseArch/verseModel.js", async (original) => ({ ...await original(),
  resolveVerseIdByName: async (slug) => f.rows.verses.find((v) => v.slug === slug)?.verse_id,
  fetchVerseById: async (id) => f.rows.verses.find((v) => v.verse_id === Number(id)),
  fetchActiveMembership: async (verseId, userId) => f.memberships.find((m) => m.verse_id === Number(verseId) && m.user_id === Number(userId)) || null,
}));

const { resolveVerse } = await import("../verseArch/verseService.js");
const { invalidateContainmentCache } = await import("../verseSupportArch/verseContainmentGate.js");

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

beforeEach(() => {
  f.rows = { verses: [] }; f.memberships = []; f.errors = {}; f.reads = []; f.loggedErrors = [];
  invalidateContainmentCache();
});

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
  expect((await resolve("harbour-notes")).body.identity).toEqual({ name: "Builder Harbour", nativeFontFamily: null, recipeKey: null });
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

test.each(["reader", "channel_hub", "showcase_wall"])("cold identity uses active canonical %s, never a template or stale manifest", async (recipeKey) => {
  f.rows.verses = [created({ builder_config: { recipe: { key: "wrong" } },
    compiled_payload: { name: "Harbour Notes", manifest: { recipe: { key: "wrong" } } } })];
  f.rows.verse_recipe_instances = [
    { verse_id: 41, recipe_key: "wrong", status: "archived" },
    { verse_id: 42, recipe_key: "wrong", status: "active" },
    { verse_id: 41, recipe_key: recipeKey, status: "active", mode_key: "members", private_config: "not projected" },
  ];
  const res = await resolve("harbour-notes");
  expect(res.statusCode).toBe(200);
  expect(res.body.identity).toEqual({ name: "Harbour Notes", nativeFontFamily: null, recipeKey });
  expect(Object.keys(res.body).sort()).toEqual(["identity", "traceId", "verseId"]);
});

test.each([
  { label: "missing", instances: [] },
  { label: "archived", instances: [{ verse_id: 41, recipe_key: "reader", status: "archived" }] },
  { label: "unknown", instances: [{ verse_id: 41, recipe_key: "future_recipe", status: "active" }] },
])("$label canonical recipe stays neutral without a query failure", async ({ instances }) => {
  f.rows.verses = [created({ template_key: "reader", builder_config: { recipe: { key: "reader" } },
    compiled_payload: { name: "Reader", manifest: { recipe: { key: "reader" } } } })];
  f.rows.verse_recipe_instances = instances;
  const res = await resolve("harbour-notes");
  expect(res.statusCode).toBe(200);
  expect(res.body.identity.recipeKey).toBeNull();
  expect(f.loggedErrors).toEqual([]);
});

test.each(["42P01", "XX000"])("optional recipe read failure %s keeps the authorized name and neutral loader", async (code) => {
  f.rows.verses = [created()]; f.errors.verse_recipe_instances = { code };
  const res = await resolve("harbour-notes");
  expect(res.statusCode).toBe(200);
  expect(res.body.identity).toMatchObject({ name: "Harbour Notes", recipeKey: null });
});

test.each(["public", "unlisted"])("existing anonymous %s preview still carries only identity", async (visibility) => {
  f.rows.verses = [created({ visibility })];
  f.rows.verse_recipe_instances = [{ verse_id: 41, recipe_key: "reader", status: "active" }];
  const res = await resolve("harbour-notes", null);
  expect(res.statusCode).toBe(200);
  expect(res.body.identity.recipeKey).toBe("reader");
});

test.each(["private", "invite_only"])("%s denies anonymous and outsider before the optional recipe read; owner/member still allowed", async (visibility) => {
  f.rows.verses = [created({ visibility })];
  f.rows.verse_recipe_instances = [{ verse_id: 41, recipe_key: "reader", status: "active" }];
  for (const user of [null, 7]) {
    const res = await resolve("harbour-notes", user);
    expect(res.statusCode).toBe(404);
    expect(res.body.identity).toBeUndefined();
    expect(f.reads).not.toContain("verse_recipe_instances");
  }
  expect((await resolve("harbour-notes", 99)).body.identity.recipeKey).toBe("reader");
  f.memberships = [{ verse_id: 41, user_id: 7, status: "active" }];
  expect((await resolve("harbour-notes", 7)).body.identity.recipeKey).toBe("reader");
});

test("quarantine denies owner and member before optional recipe metadata", async () => {
  f.rows.verses = [created()];
  f.rows.verse_platform_containment = [{ verse_id: 41, state: "quarantined" }];
  f.rows.verse_recipe_instances = [{ verse_id: 41, recipe_key: "reader", status: "active" }];
  f.memberships = [{ verse_id: 41, user_id: 7, status: "active" }];
  for (const user of [7, 99]) {
    const res = await resolve("harbour-notes", user);
    expect(res.statusCode).toBe(451);
    expect(res.body.identity).toBeUndefined();
  }
  expect(f.reads).not.toContain("verse_recipe_instances");
});

test("inactive Verse and missing slug remain unavailable", async () => {
  f.rows.verses = [created({ status: "archived" })];
  for (const slug of ["harbour-notes", "missing"]) {
    const res = await resolve(slug, 99);
    expect(res.statusCode).toBe(404);
    expect(res.body.identity).toBeUndefined();
  }
  expect(f.reads).not.toContain("verse_recipe_instances");
});

test("first-generation access still requires an existing seat and reveals no guessed recipe", async () => {
  f.rows.verses = [created({ verse_id: 137 })];
  expect((await resolve("harbour-notes", 7)).statusCode).toBe(404);
  f.rows.verse_memberships = [{ id: 1, verse_id: 137, user_id: 7, status: "active" }];
  const member = await resolve("harbour-notes", 7);
  expect(member.statusCode).toBe(200);
  expect(member.body.identity.recipeKey).toBeNull();
});
