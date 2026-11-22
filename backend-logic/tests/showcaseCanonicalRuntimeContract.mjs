// Showcase Wall — canonical logic/runtime closure contract.
//
// The non-database half of the closure: the visibility policy the read model
// applies, the work/media/identity projections, setup truth, cursor binding, the
// URL/history model that makes Work navigation durable, intrinsic image sizing,
// and source-level guarantees about where authority comes from.
//
// The database half — authority matrix, CAS, idempotency, Featured singleton
// under concurrency, and the whole-Verse aggregate — is proven against a real
// PostgreSQL in `showcaseWorkMutationPgProof.mjs`.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { evaluateSelfVersePostVisibility } from "../verseArch/shared/selfVerseVisibilityPolicy.js";
import { readImageIntrinsics } from "../verseArch/resources/imageIntrinsics.js";
import {
  canonicalShowcaseSection,
  isShowcaseHistoryState,
  mergeShowcasePages,
  nextShowcaseHistoryState,
  normalizeRuntimeWork,
  normalizeRuntimeWorks,
  parseShowcaseUrl,
  resolveFeaturedWork,
  summarySeriesFacets,
  writeShowcaseUrl,
} from "../../rora-frontend/src/blocks/features/showcase/showcaseRuntimeModel.js";

// The runtime service constructs the shared Supabase client at import time, so a
// disposable placeholder is supplied before it loads. No request is ever made:
// every function exercised below is pure.
process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
const {
  ShowcaseRuntimeError,
  SHOWCASE_WORK_IMAGE_RENDITION,
  decodeShowcaseCursor,
  deriveShowcaseSetup,
  isPubliclyVisibleVerse,
  projectShowcaseWork,
  projectWallIdentity,
} = await import("../verseArch/recipes/showcaseRuntimeService.js");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");
const serviceSrc = read("backend-logic/verseArch/recipes/showcaseRuntimeService.js");
const routesSrc = read("backend-logic/verseArch/recipes/showcaseRoutes.js");
const controllerSrc = read("backend-logic/verseArch/verseController.js");
const composerSrc = read("rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx");
const blockSrc = read("rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx");
const hookSrc = read("rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js");

let passed = 0;
let failed = 0;
const failures = [];
async function check(name, run) {
  try {
    await run(); passed += 1; process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1; failures.push(`${name}: ${error?.message || error}`); process.stderr.write(`  ✗ ${name}\n`);
  }
}

const ctx = (over = {}) => ({
  verseId: 41, userId: 7, isAnonymous: false, viewerScope: "owner",
  verse: { verse_id: 41, owner_user_id: 7, slug: "atrium" }, ...over,
});
const workRow = (over = {}) => ({
  id: 100, user_id: 7, visibility: "public", created_at: "2026-08-01T00:00:00Z",
  updated_at: "2026-08-08T01:00:00.123456Z", text_content: "", media: [],
  metadata: { showcase: { kind: "work", title: "A work", featured: false, resourceIds: [], coverResourceId: null } },
  ...over,
});

// ── Visibility ───────────────────────────────────────────────────────────────

await check("visibility fails closed for every non-public tier", () => {
  const owner = { userId: 7, ownerUserId: 7, isActiveMember: true };
  const member = { userId: 8, ownerUserId: 7, isActiveMember: true };
  const anon = { userId: null, ownerUserId: 7, isActiveMember: false };
  const post = (visibility) => ({ user_id: 7, visibility, metadata: {} });
  assert.equal(evaluateSelfVersePostVisibility(post("public"), anon).canView, true);
  assert.equal(evaluateSelfVersePostVisibility(post("followers"), anon).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(post("private"), anon).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(post("followers"), member).canView, true);
  assert.equal(evaluateSelfVersePostVisibility(post("private"), member).canView, false);
  assert.equal(evaluateSelfVersePostVisibility(post("private"), owner).canView, true);
});

await check("a public projection is opt-in: only an explicitly public Verse exposes one", () => {
  assert.equal(isPubliclyVisibleVerse({ visibility: "public" }), true);
  assert.equal(isPubliclyVisibleVerse({ visibility: "invite_only" }), false);
  assert.equal(isPubliclyVisibleVerse({ visibility: "private" }), false);
  // Absence predates the column and must NOT be read as consent.
  assert.equal(isPubliclyVisibleVerse({}), false);
  assert.equal(isPubliclyVisibleVerse(null), false);
});

// ── Work media descriptor ────────────────────────────────────────────────────

await check("Resource-owned media projects a gate path and never a URL or key", () => {
  const work = projectShowcaseWork(
    ctx(),
    workRow({ metadata: { showcase: { kind: "work", title: "T", featured: false, resourceIds: [], coverResourceId: "11111111-1111-4111-8111-111111111111" } } }),
    null,
    { width: 1200, height: 900, mimeType: "image/png" },
  );
  assert.equal(work.image.kind, "resource");
  assert.equal(work.image.renditionKey, SHOWCASE_WORK_IMAGE_RENDITION);
  // List 03 part 2: the member gate path names its cover (?v=<coverResourceId>), so the device may keep it.
  assert.equal(work.image.src, "/verses/41/showcase/works/100/image?v=11111111-1111-4111-8111-111111111111");
  assert.equal(work.image.width, 1200);
  assert.equal(work.image.height, 900);
  const serialized = JSON.stringify(work);
  for (const leak of ["rora-media", "storage_object_key", "objectKey", "token", "supabase.co"]) {
    assert.equal(serialized.includes(leak), false, `descriptor leaked ${leak}`);
  }
});

await check("a HISTORICAL public URL survives only on a PUBLIC work", () => {
  const row = workRow({ visibility: "public", media: [{ url: "https://cdn.example/legacy.jpg" }] });
  const work = projectShowcaseWork(ctx(), row, null, null);
  assert.equal(work.image.kind, "legacy_public");
  assert.equal(work.image.src, "https://cdn.example/legacy.jpg");
});

await check("a HISTORICAL public URL on a Members/Private work FAILS CLOSED (SW-R06)", () => {
  for (const visibility of ["followers", "members", "private", "owner_only"]) {
    const row = workRow({ visibility, media: [{ url: "https://cdn.example/legacy.jpg" }] });
    const work = projectShowcaseWork(ctx(), row, null, null);
    assert.equal(work.image.kind, "unavailable", `${visibility} leaked a media kind`);
    assert.equal(work.image.reason, "legacy_protected");
    assert.equal(JSON.stringify(work).includes("legacy.jpg"), false, `${visibility} leaked the URL`);
  }
});

await check("a removed or moderated Resource goes dark without disclosing why", () => {
  const row = workRow({ metadata: { showcase: { kind: "work", title: "T", featured: false, resourceIds: [], coverResourceId: "11111111-1111-4111-8111-111111111111" } } });
  const work = projectShowcaseWork(ctx(), row, null, null);
  assert.equal(work.image.kind, "unavailable");
  assert.equal(work.image.reason, "media_unavailable");
});

await check("an anonymous viewer gets the public slug gate, not the numeric one", () => {
  const row = workRow({ metadata: { showcase: { kind: "work", title: "T", featured: false, resourceIds: [], coverResourceId: "11111111-1111-4111-8111-111111111111" } } });
  const work = projectShowcaseWork(ctx({ isAnonymous: true, viewerScope: "public" }), row, null, { width: 10, height: 10 });
  assert.equal(work.image.src, "/verses/showcase/public/atrium/works/100/image");
});

await check("a generic post is never projected as a Work", () => {
  assert.equal(projectShowcaseWork(ctx(), workRow({ metadata: { primaryAesthetic: null } }), null, null), null);
  assert.equal(projectShowcaseWork(ctx(), workRow({ metadata: { showcase: { kind: "not-a-work" } } }), null, null), null);
});

await check("the projection always carries the CAS coordinate", () => {
  const work = projectShowcaseWork(ctx(), workRow(), null, null);
  // The exact server text, microseconds intact — truncating it would manufacture
  // false stale-write failures on the next edit.
  assert.equal(work.updatedAt, "2026-08-08T01:00:00.123456Z");
});

// ── Identity ─────────────────────────────────────────────────────────────────

await check("wall identity has ONE owner and falls back to the Verse name", () => {
  const identity = projectWallIdentity({
    compiled_payload: {
      name: "Atrium",
      features: [{ type: "showcaseWall", props: { ui: { wallDisplayName: "Tidewrack", subtitle: "Coastal work." } } }],
    },
  });
  assert.equal(identity.verseTitle, "Atrium");
  assert.equal(identity.title, "Tidewrack");
  assert.equal(identity.statement, "Coastal work.");
  const bare = projectWallIdentity({ compiled_payload: { name: "Atrium", features: [] } });
  assert.equal(bare.title, "Atrium", "an unset display name renders exactly what it renders today");
  assert.equal(bare.statement, "");
});

// ── Setup truth ──────────────────────────────────────────────────────────────

const TASKS = [
  { key: "add-wall-statement" }, { key: "publish-first-work" }, { key: "add-work-details" },
  { key: "feature-first-work" }, { key: "add-first-material" }, { key: "create-first-series" },
  { key: "share-showcase" },
];

await check("every data-backed task reads canonical state, not a click", () => {
  const done = Object.fromEntries(deriveShowcaseSetup({
    tasks: TASKS, statement: "", summary: { workCount: 0, featuredWorkId: null, series: [] },
    works: [], resources: [], persistedKeys: new Set(),
  }).map((task) => [task.key, task.done]));
  assert.deepEqual(done, {
    "add-wall-statement": false, "publish-first-work": false, "add-work-details": false,
    "feature-first-work": false, "add-first-material": false, "create-first-series": false,
    "share-showcase": false,
  });
});

await check("'add wall statement' completes only when the canonical statement exists", () => {
  const blank = deriveShowcaseSetup({ tasks: TASKS, statement: "   ", summary: null, works: [], resources: [], persistedKeys: [] });
  assert.equal(blank.find((t) => t.key === "add-wall-statement").done, false);
  const set = deriveShowcaseSetup({ tasks: TASKS, statement: "A wall of coastal work.", summary: null, works: [], resources: [], persistedKeys: [] });
  assert.equal(set.find((t) => t.key === "add-wall-statement").done, true);
});

await check("'share the wall' completes only from a persisted link event", () => {
  const before = deriveShowcaseSetup({ tasks: TASKS, statement: "", summary: null, works: [], resources: [], persistedKeys: [] });
  assert.equal(before.find((t) => t.key === "share-showcase").done, false);
  const after = deriveShowcaseSetup({ tasks: TASKS, statement: "", summary: null, works: [], resources: [], persistedKeys: ["share-showcase"] });
  assert.equal(after.find((t) => t.key === "share-showcase").done, true);
});

await check("'feature one work' reads the canonical singleton, and counts use the whole Verse", () => {
  const derived = deriveShowcaseSetup({
    tasks: TASKS, statement: "x",
    summary: { workCount: 61, featuredWorkId: "101", series: [{ series: "Tidewrack", count: 30 }] },
    works: [], resources: [{ status: "active", moderationStatus: "clean" }], persistedKeys: [],
  });
  const done = Object.fromEntries(derived.map((task) => [task.key, task.done]));
  assert.equal(done["feature-first-work"], true);
  assert.equal(done["publish-first-work"], true, "count comes from the summary, not the loaded page");
  assert.equal(done["create-first-series"], true);
  assert.equal(done["add-first-material"], true);
});

await check("a moderated or archived Resource does not satisfy 'add a material'", () => {
  const derived = deriveShowcaseSetup({
    tasks: TASKS, statement: "", summary: null, works: [],
    resources: [{ status: "archived", moderationStatus: "clean" }, { status: "active", moderationStatus: "removed" }],
    persistedKeys: [],
  });
  assert.equal(derived.find((t) => t.key === "add-first-material").done, false);
});

await check("an unknown setup key can never be introduced by the manifest", () => {
  const derived = deriveShowcaseSetup({
    tasks: [...TASKS, { key: "grant-admin" }], statement: "x", summary: null,
    works: [], resources: [], persistedKeys: [],
  });
  assert.equal(derived.some((task) => task.key === "grant-admin"), false);
});

// ── Cursor ───────────────────────────────────────────────────────────────────

const cursorFor = (payload) => Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");

await check("a cursor is bound to the viewer scope and the series filter", () => {
  const binding = { verseId: 41, viewerScope: "public", series: null };
  const valid = cursorFor({ verseId: 41, viewerScope: "public", series: null, phase: "regular", createdAt: "2026-08-01T00:00:00.1Z", id: 12 });
  assert.equal(decodeShowcaseCursor(valid, binding).id, 12);
  // A cursor minted for a wider scope must not widen a narrower read.
  const escalation = cursorFor({ verseId: 41, viewerScope: "owner", series: null, phase: "regular", createdAt: "2026-08-01T00:00:00.1Z", id: 12 });
  assert.throws(() => decodeShowcaseCursor(escalation, binding), (err) => err instanceof ShowcaseRuntimeError);
  const foreign = cursorFor({ verseId: 42, viewerScope: "public", series: null, phase: "regular", createdAt: "2026-08-01T00:00:00.1Z", id: 12 });
  assert.throws(() => decodeShowcaseCursor(foreign, binding), (err) => err instanceof ShowcaseRuntimeError);
  assert.throws(() => decodeShowcaseCursor("garbage", binding), (err) => err instanceof ShowcaseRuntimeError);
  assert.equal(decodeShowcaseCursor(null, binding), null);
});

await check("a cursor keeps the server timestamp text verbatim", () => {
  const raw = "2026-08-08T01:00:00.123456Z";
  const decoded = decodeShowcaseCursor(
    cursorFor({ verseId: 41, viewerScope: "owner", series: null, phase: "regular", createdAt: raw, id: 3 }),
    { verseId: 41, viewerScope: "owner", series: null },
  );
  assert.equal(decoded.createdAt, raw, "microseconds must survive or the tie predicate breaks");
});

// ── URL / history ────────────────────────────────────────────────────────────

await check("section aliases are accepted on the way in and never written back", () => {
  assert.equal(canonicalShowcaseSection("sets"), "series");
  assert.equal(canonicalShowcaseSection("SERIES"), "series");
  assert.equal(canonicalShowcaseSection("nonsense"), null);
  assert.equal(parseShowcaseUrl("?sw=sets").section, "series");
  assert.equal(writeShowcaseUrl("/verse/atrium", { section: "sets" }), "/verse/atrium?sw=series");
});

await check("a legacy focusPostId share link resolves and is then retired", () => {
  assert.equal(parseShowcaseUrl("?focusPostId=42").workId, "42");
  const written = writeShowcaseUrl("/verse/atrium?focusPostId=42", { section: "wall", workId: "42" });
  assert.equal(written, "/verse/atrium?work=42");
});

await check("work and series coordinates round-trip, and junk is refused", () => {
  assert.equal(writeShowcaseUrl("/verse/atrium", { section: "works", seriesKey: "tidewrack", workId: "7" }),
    "/verse/atrium?sw=works&series=tidewrack&work=7");
  const parsed = parseShowcaseUrl("?sw=works&series=tidewrack&work=7");
  assert.deepEqual(parsed, { section: "works", seriesKey: "tidewrack", workId: "7" });
  assert.equal(parseShowcaseUrl("?work=../../etc").workId, null);
  assert.equal(parseShowcaseUrl("?series=Drop%20Table").seriesKey, "all");
  assert.equal(writeShowcaseUrl("/verse/atrium", { section: "wall", seriesKey: "all", workId: null }), "/verse/atrium");
});

await check("history entries are stamped so the Verse Back-seal lets them through", () => {
  const pushed = nextShowcaseHistoryState({ idx: 3, key: "abc" }, false);
  assert.equal(isShowcaseHistoryState(pushed), true);
  assert.equal(pushed.idx, 4, "a pushed entry takes the next index");
  assert.notEqual(pushed.key, "abc", "a pushed entry takes a fresh key");
  const replaced = nextShowcaseHistoryState({ idx: 3, key: "abc" }, true);
  assert.equal(replaced.idx, 3, "a replaced entry keeps its index");
  assert.equal(replaced.key, "abc");
  assert.equal(isShowcaseHistoryState({}), false);
  assert.equal(isShowcaseHistoryState(null), false);
});

// ── Frontend view model ──────────────────────────────────────────────────────

await check("the lead work comes from the canonical id, never from sorting booleans", () => {
  const works = normalizeRuntimeWorks([
    { id: "1", showcase: { kind: "work", title: "A", featured: true }, visibility: "public", updatedAt: "t" },
    { id: "2", showcase: { kind: "work", title: "B", featured: true }, visibility: "public", updatedAt: "t" },
  ]);
  assert.equal(resolveFeaturedWork(works, { featuredWorkId: "2" }).id, "2");
  // With no server-declared lead there is NO hero — the wall never promotes an
  // arbitrary substitute and labels it "Featured".
  assert.equal(resolveFeaturedWork(works, { featuredWorkId: null }), null);
  assert.equal(resolveFeaturedWork(works, {}), null);
  // A lead outside the loaded page yields no hero rather than a wrong one.
  assert.equal(resolveFeaturedWork(works, { featuredWorkId: "99" }), null);
});

await check("series facets come from the whole-Verse summary", () => {
  const facets = summarySeriesFacets({ series: [{ series: "Tidewrack", count: 30 }, { series: "Salt Study", count: 2 }, { series: "", count: 5 }] });
  assert.deepEqual(facets, [
    { series: "Tidewrack", seriesKey: "tidewrack", count: 30 },
    { series: "Salt Study", seriesKey: "salt-study", count: 2 },
  ]);
});

await check("the view model preserves an unavailable image instead of inventing one", () => {
  const work = normalizeRuntimeWork({
    id: "5", showcase: { kind: "work", title: "T" }, visibility: "private",
    image: { kind: "unavailable", reason: "legacy_protected" }, updatedAt: "t",
  });
  assert.equal(work.image.kind, "unavailable");
  const missing = normalizeRuntimeWork({ id: "6", showcase: { kind: "work", title: "T" }, visibility: "public", updatedAt: "t" });
  assert.equal(missing.image.kind, "unavailable");
});

await check("paging merges by id without duplicating or dropping works", () => {
  const merged = mergeShowcasePages(
    [{ id: "1" }, { id: "2" }],
    [{ id: "2", title: "newer" }, { id: "3" }],
  );
  assert.deepEqual(merged.map((w) => w.id), ["1", "2", "3"]);
  assert.equal(merged[1].title, "newer");
});

// ── Intrinsic image sizing ───────────────────────────────────────────────────

await check("intrinsic dimensions are read from real image headers", () => {
  const png = Buffer.alloc(24);
  png.write("\x89PNG\r\n\x1a\n", 0, "binary");
  png.write("IHDR", 12, "ascii");
  png.writeUInt32BE(1200, 16);
  png.writeUInt32BE(900, 20);
  assert.deepEqual(readImageIntrinsics(png), { width: 1200, height: 900 });

  const gif = Buffer.alloc(10);
  gif.write("GIF89a", 0, "ascii");
  gif.writeUInt16LE(640, 6);
  gif.writeUInt16LE(480, 8);
  assert.deepEqual(readImageIntrinsics(gif), { width: 640, height: 480 });

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0, 0, 0, 0, 0]);
  assert.deepEqual(readImageIntrinsics(jpeg), { width: 800, height: 600 });
});

await check("an unreadable or absurd image reports NO dimensions rather than a guess", () => {
  assert.equal(readImageIntrinsics(null), null);
  assert.equal(readImageIntrinsics(Buffer.from("not an image at all")), null);
  assert.equal(readImageIntrinsics(Buffer.alloc(4)), null);
  const png = Buffer.alloc(24);
  png.write("\x89PNG\r\n\x1a\n", 0, "binary");
  png.write("IHDR", 12, "ascii");
  png.writeUInt32BE(0, 16);
  png.writeUInt32BE(900, 20);
  assert.equal(readImageIntrinsics(png), null, "a zero dimension is not a dimension");
});

// ── Source-level authority guarantees ────────────────────────────────────────

await check("the runtime rederives authority and accepts none from the request body", () => {
  assert.ok(serviceSrc.includes("export async function resolveShowcaseRuntimeAuthority"));
  assert.ok(/requireOwner\s*&&\s*!isOwner/.test(serviceSrc), "owner gate is explicit");
  assert.ok(serviceSrc.includes("SHOWCASE_PUBLICATION_FORBIDDEN"));
  // Owner identity comes from the Verse record; membership and the recipe
  // instance are read server-side; nothing is taken from the caller.
  assert.ok(serviceSrc.includes("Number(verse.owner_user_id) === numericUserId"));
  assert.ok(serviceSrc.includes("getActiveRecipeInstanceForVerse"));
  for (const forbidden of ["body.role", "body.isOwner", "body.canManage", "req.body.verseId", "body.capabilities"]) {
    assert.equal(serviceSrc.includes(forbidden), false, `service read ${forbidden} from the caller`);
  }
});

await check("every mutation route requires auth and every write goes through the owner gate", () => {
  const writeRoutes = routesSrc.match(/router\.(post|patch|delete)\([^)]*/g) || [];
  assert.ok(writeRoutes.length >= 6, "expected the typed write surface");
  for (const route of writeRoutes) {
    assert.ok(route.includes("requireAuth"), `write route without requireAuth: ${route}`);
  }
  for (const fn of ["createShowcaseWork", "mutateShowcaseWork", "uploadShowcaseWorkImage", "discardShowcaseWorkImage"]) {
    const body = serviceSrc.slice(serviceSrc.indexOf(`export async function ${fn}`));
    assert.ok(/requireOwner: true/.test(body.slice(0, 600)), `${fn} does not require owner`);
  }
});

await check("the public boundary is anonymous, read-only, and declared before the numeric routes", () => {
  const publicIndex = routesSrc.indexOf('router.get("/showcase/public/:slug/wall"');
  const numericIndex = routesSrc.indexOf('router.get("/:id/showcase/runtime"');
  assert.ok(publicIndex > -1 && numericIndex > -1);
  assert.ok(publicIndex < numericIndex, "public routes must not be shadowed by /:id routes");
  const publicBlock = routesSrc.slice(publicIndex, numericIndex);
  assert.ok(publicBlock.includes("optionalAuth"), "public reads use optionalAuth");
  assert.equal(publicBlock.includes("requireAuth"), false, "no public read requires a session");
  assert.equal(/router\.(post|patch|delete)\("\/showcase\/public/.test(routesSrc), false, "the public boundary is read-only");
  // A public visitor must never be forced to manufacture a Verse subaccount.
  assert.equal(serviceSrc.includes("ensureSubaccount"), false);
});

await check("Showcase routes are mounted ahead of the generic post/feed handlers", () => {
  const mount = controllerSrc.indexOf('router.use("/", showcaseRoutes)');
  const feed = controllerSrc.indexOf('router.get("/feed"');
  assert.ok(mount > -1, "showcase routes are mounted");
  assert.ok(mount < feed, "recipe routes must resolve before the generic feed");
});

await check("the read model performs no feed side effects", () => {
  // Comments describe the absence, so the probe looks at CODE: no table, RPC or
  // helper that writes an impression, a feed feature, or a taste/recommendation
  // signal is reachable from this module.
  const code = serviceSrc.split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join("\n");
  for (const forbidden of [
    "verse_feed_post_features", "feed_impressions", "logFeedEvent",
    "upsertEmbeddingJob", "aestheticTracker", "recordImpression",
  ]) {
    assert.equal(code.includes(forbidden), false, `read model touches ${forbidden}`);
  }
  // A Work view IS recorded now, but ONLY by its own explicit write function.
  // Scope the no-side-effect rule to the READ functions rather than dropping it:
  // listing or opening a Work must never move a counter by itself.
  for (const readFn of ["listShowcaseWorks", "getShowcaseRuntimeProjection", "getShowcaseWork", "getPublicShowcaseWall"]) {
    const start = code.indexOf(`export async function ${readFn}`);
    assert.ok(start > -1, `${readFn} not found`);
    const body = code.slice(start, code.indexOf("\n}\n", start) + 3);
    assert.equal(body.includes("recordPostView"), false, `${readFn} records a view as a side effect`);
  }
  const writer = code.slice(code.indexOf("export async function recordShowcaseWorkView"));
  assert.ok(writer.includes("verseModel.recordPostView"),
    "the view counter must reuse the shared primitive, not a Showcase-owned one");
  // The only RPCs the module may call directly are the two closure functions.
  // The list stays EXACT on purpose: a new server function reaching this
  // service must be a deliberate decision. Discussion writes left this module
  // in B4 (f0509e35): they go through the shared native discussion adapter,
  // which owns the receipted create and still names this recipe's RPC.
  const rpcCalls = [...code.matchAll(/supabase\.rpc\(\s*"([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(rpcCalls, [
    "mutate_showcase_work_v1", "showcase_wall_summary_v1",
  ]);
  assert.ok(code.includes("createNativeDiscussionRow({"), "Showcase comments are created by the shared adapter");
  const adapterSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../verseArch/recipes/discussionOperation.js"), "utf8");
  assert.ok(adapterSrc.includes('"create_showcase_comment_v1"') && adapterSrc.includes('"create_recipe_comment_reliable_v1"'),
    "the adapter keeps the Showcase create RPC and its receipted successor");
  assert.ok(serviceSrc.includes("showcase_wall_summary_v1"), "counts come from the read-only aggregate");
});

await check("media intake is bounded to one still image by Resource Core", () => {
  assert.ok(routesSrc.includes("uploadResource.single(\"file\")"), "one file, Resource Core MIME + size rules");
  assert.equal(routesSrc.includes("upload.array"), false, "the ten-file multipart path is not reachable here");
  assert.ok(serviceSrc.includes("SHOWCASE_WORK_IMAGE_AUTHORITY"), "media is Resource Core owned");
  // Durable work state stores a Resource identity, never storage coordinates.
  for (const forbidden of ["getPublicUrl", "storage_public_url", "rora-media", "storagePath"]) {
    assert.equal(serviceSrc.includes(forbidden), false, `service persists ${forbidden}`);
  }
});

await check("the composer keeps one retry identity and disposes abandoned uploads", () => {
  assert.ok(composerSrc.includes("attemptRef"), "one idempotency coordinate per composer session");
  assert.ok(composerSrc.includes("uploadKeyRef"), "one upload coordinate per chosen file");
  assert.ok(/savedRef\.current\s*=\s*true/.test(composerSrc), "a saved work is not discarded");
  assert.ok(composerSrc.includes("actions.discardMedia"), "an abandoned staged upload is disposed");
  assert.ok(composerSrc.includes("Your draft is still here"), "a failed save preserves the draft");
  assert.ok(composerSrc.includes("SHOWCASE_STALE_WRITE"), "a stale edit does not silently overwrite");
});

await check("the surface renders actions from server capabilities only", () => {
  assert.ok(blockSrc.includes("capabilities.canPublishWorks === true"));
  assert.ok(blockSrc.includes("capabilities.canEditWorks === true"));
  assert.ok(blockSrc.includes("capabilities.canFeatureWorks === true"));
  // The old inference paths must be gone.
  for (const forbidden of ["viewerCanManage", "managerByRole", "isManagerRole", "MANAGER_ROLES", "currentUserRole"]) {
    assert.equal(blockSrc.includes(forbidden), false, `surface still infers authority from ${forbidden}`);
  }
  assert.equal(blockSrc.includes("/verses/feed"), false, "surface no longer reads the social feed");
  assert.equal(hookSrc.includes("/verses/feed"), false, "runtime hook no longer reads the social feed");
  assert.equal(blockSrc.includes("aesthetic/posts"), false, "surface no longer writes through the generic post routes");
  assert.equal(hookSrc.includes("aesthetic/posts"), false, "runtime hook no longer writes through the generic post routes");
});

if (failed > 0) {
  console.log(`\nShowcase canonical runtime contract — ${passed} passed, ${failed} failed`);
  for (const failure of failures) console.log(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`\nShowcase canonical runtime contract — ${passed}/${passed} passed`);
