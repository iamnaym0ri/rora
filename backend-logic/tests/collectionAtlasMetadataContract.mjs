// Collection Atlas recipe (boards_collections.collection_atlas) — Phase 1
// backend/data contract.
// ----------------------------------------------------------------------------
// Pure-helper contract tests for verseArch/recipes/collectionAtlasMetadata.js.
//
// Covers (docs/parking3.md §"collectionAtlasMetadataContract.mjs Required
// Coverage"):
//   - normalizeCollectionAtlasMetadata: create defaults, required-title error,
//     note/section/tags/sourceType/sourceLabel/sourceUrl/credit/capturedAt/
//     featured/pinned/sortIndex/resourceIds/coverResourceId normalization,
//     unknown-field stripping, caps, section derivation.
//   - mergeCollectionAtlasMetadata (update): preserve unspecified, override
//     specified, clear-by-empty, inherited title, preserved capturedAt.
//   - resolveCollectionAtlasResourceIds: same-verse keep / cross-verse drop /
//     cover validation, against an injected fake listing fn (no DB), fail-closed.
//   - projectCollectionAtlasMetadata: safe projection only on Atlas entries; no
//     URL/storage leak; unknown fields stripped.
//   - buildCollectionAtlasShareFields: atlas title/note/source for entries; null
//     else.
//   - isCollectionAtlasManifest / isCollectionAtlasRecipeInstance: guard logic.
//   - COLLECTION_ATLAS_FEED_V2 shape.
//
// No database connectivity required.

import {
  normalizeCollectionAtlasMetadata,
  mergeCollectionAtlasMetadata,
  resolveCollectionAtlasResourceIds,
  projectCollectionAtlasMetadata,
  buildCollectionAtlasShareFields,
  isCollectionAtlasManifest,
  isCollectionAtlasRecipeInstance,
  dedupeResourceIds,
  slugifySectionKey,
  COLLECTION_ATLAS_FEED_V2,
  COLLECTION_ATLAS_METADATA_LIMITS,
  COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES,
  COLLECTION_ATLAS_FIELD_KEYS,
  COLLECTION_ATLAS_KIND,
} from "../verseArch/recipes/collectionAtlasMetadata.js";

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}
function eq(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`); }
}

// ─── normalize (create): full field pass + unknown-key stripping ───────────
{
  const { collectionAtlas: a, errors } = normalizeCollectionAtlasMetadata({
    kind: "entry",
    title: "  Baroque light studies  ",
    note: "  Notes on chiaroscuro.  ",
    sectionLabel: "  Field Notes  ",
    tags: ["  Light ", "light", "SHADOW", "", null, "shadow"],
    sourceType: "LINK",
    sourceLabel: "  MoMA  ",
    sourceUrl: "https://example.com/a?b=1",
    credit: "  A. Rivera  ",
    capturedAt: "2026-01-02T03:04:05.000Z",
    featured: "true",
    pinned: 1,
    sortIndex: "3",
    resourceIds: ["r1", "r1", "r2", null, ""],
    coverResourceId: " c1 ",
    bogus: "drop-me",
    entryId: "should-not-persist",
    quote: "deferred-field",
  }, { mode: "create" });

  eq("create: no errors", errors, []);
  eq("create: kind forced to entry", a.kind, COLLECTION_ATLAS_KIND);
  eq("create: title trimmed", a.title, "Baroque light studies");
  eq("create: note trimmed", a.note, "Notes on chiaroscuro.");
  eq("create: sectionKey derived from label", a.sectionKey, "field-notes");
  eq("create: sectionLabel trimmed", a.sectionLabel, "Field Notes");
  eq("create: tags trimmed/deduped-ci/first-casing", a.tags, ["Light", "SHADOW"]);
  eq("create: sourceType lowercased", a.sourceType, "link");
  eq("create: sourceLabel trimmed", a.sourceLabel, "MoMA");
  eq("create: sourceUrl kept", a.sourceUrl, "https://example.com/a?b=1");
  eq("create: credit trimmed", a.credit, "A. Rivera");
  eq("create: capturedAt ISO", a.capturedAt, "2026-01-02T03:04:05.000Z");
  eq("create: featured coerced", a.featured, true);
  eq("create: pinned coerced", a.pinned, true);
  eq("create: sortIndex coerced to number", a.sortIndex, 3);
  eq("create: resourceIds unique+clean", a.resourceIds, ["r1", "r2"]);
  eq("create: coverResourceId trimmed", a.coverResourceId, "c1");
  assert("create: unknown 'bogus' dropped", !("bogus" in a));
  assert("create: unknown 'entryId' dropped", !("entryId" in a));
  assert("create: deferred 'quote' dropped", !("quote" in a));
  assert("create: only known keys present", Object.keys(a).every((k) => COLLECTION_ATLAS_FIELD_KEYS.includes(k)));
}

// ─── normalize (create): required title ────────────────────────────────────
{
  const { collectionAtlas: a, errors } = normalizeCollectionAtlasMetadata({ note: "no title" }, { mode: "create" });
  assert("create: missing title errors", errors.includes("collectionAtlas.title is required"));
  eq("create: title empty when missing", a.title, "");
}

// ─── normalize (create): defaults when absent ──────────────────────────────
{
  const { collectionAtlas: a } = normalizeCollectionAtlasMetadata({ title: "X" }, { mode: "create", nowIso: "2026-06-29T00:00:00.000Z" });
  eq("create: kind default", a.kind, "entry");
  eq("create: note default empty", a.note, "");
  eq("create: sectionKey default uncategorized", a.sectionKey, "uncategorized");
  eq("create: sectionLabel derived from key", a.sectionLabel, "Uncategorized");
  eq("create: tags default empty", a.tags, []);
  eq("create: sourceType default note", a.sourceType, "note");
  eq("create: sourceLabel default null", a.sourceLabel, null);
  eq("create: sourceUrl default null", a.sourceUrl, null);
  eq("create: credit default null", a.credit, null);
  eq("create: capturedAt defaults to now", a.capturedAt, "2026-06-29T00:00:00.000Z");
  eq("create: featured default false", a.featured, false);
  eq("create: pinned default false", a.pinned, false);
  eq("create: sortIndex default null", a.sortIndex, null);
  eq("create: resourceIds default empty", a.resourceIds, []);
  eq("create: coverResourceId default null", a.coverResourceId, null);
}

// ─── caps / clamping ────────────────────────────────────────────────────────
{
  const { collectionAtlas: a } = normalizeCollectionAtlasMetadata({
    title: "T".repeat(500),
    note: "N".repeat(5000),
    sourceLabel: "S".repeat(500),
    credit: "C".repeat(500),
    tags: Array.from({ length: 40 }, (_, i) => `tag${i}`),
  }, { mode: "create" });
  eq("clamp: title capped at 200", a.title.length, COLLECTION_ATLAS_METADATA_LIMITS.title);
  eq("clamp: note capped at 1200", a.note.length, COLLECTION_ATLAS_METADATA_LIMITS.note);
  eq("clamp: sourceLabel capped at 160", a.sourceLabel.length, COLLECTION_ATLAS_METADATA_LIMITS.sourceLabel);
  eq("clamp: credit capped at 160", a.credit.length, COLLECTION_ATLAS_METADATA_LIMITS.credit);
  eq("clamp: tags capped at 16", a.tags.length, COLLECTION_ATLAS_METADATA_LIMITS.tags);

  const longTag = "z".repeat(80);
  const { collectionAtlas: b } = normalizeCollectionAtlasMetadata({ title: "T", tags: [longTag] }, {});
  eq("clamp: each tag capped at 40", b.tags[0].length, COLLECTION_ATLAS_METADATA_LIMITS.tagLength);

  const { collectionAtlas: c } = normalizeCollectionAtlasMetadata({ title: "T", sectionKey: "x".repeat(200) }, {});
  assert("clamp: sectionKey capped at 80", c.sectionKey.length <= COLLECTION_ATLAS_METADATA_LIMITS.sectionKey);
}

// ─── section derivation ─────────────────────────────────────────────────────
{
  // sectionKey slug-safe from a messy label
  const { collectionAtlas: a } = normalizeCollectionAtlasMetadata({ title: "T", sectionLabel: "  Références & Idées!!  " }, {});
  eq("section: key slugified from label", a.sectionKey, "references-idees");
  eq("section: label preserved", a.sectionLabel, "Références & Idées!!");

  // sectionLabel derived from an explicit key
  const { collectionAtlas: b } = normalizeCollectionAtlasMetadata({ title: "T", sectionKey: "reference-shelf" }, {});
  eq("section: label derived from key", b.sectionLabel, "Reference Shelf");
  eq("section: key kept", b.sectionKey, "reference-shelf");

  // explicit key wins over label when both present
  const { collectionAtlas: c } = normalizeCollectionAtlasMetadata({ title: "T", sectionKey: "keyer", sectionLabel: "Displayed" }, {});
  eq("section: explicit key wins", c.sectionKey, "keyer");
  eq("section: explicit label wins", c.sectionLabel, "Displayed");
}

// ─── slugifySectionKey helper ───────────────────────────────────────────────
{
  eq("slug: spaces→hyphen", slugifySectionKey("Field Notes"), "field-notes");
  eq("slug: strips punctuation", slugifySectionKey("A/B & C"), "a-b-c");
  eq("slug: empty", slugifySectionKey("   "), "");
}

// ─── sourceType enum ────────────────────────────────────────────────────────
{
  for (const t of COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES) {
    eq(`sourceType: '${t}' kept`, normalizeCollectionAtlasMetadata({ title: "T", sourceType: t }, {}).collectionAtlas.sourceType, t);
  }
  eq("sourceType: unknown → other", normalizeCollectionAtlasMetadata({ title: "T", sourceType: "tweet" }, {}).collectionAtlas.sourceType, "other");
  eq("sourceType: empty → note default", normalizeCollectionAtlasMetadata({ title: "T", sourceType: "" }, {}).collectionAtlas.sourceType, "note");
  eq("sourceType: includes text+pdf (Phase 0 widening)",
    [COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES.includes("text"), COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES.includes("pdf")], [true, true]);
}

// ─── sourceUrl validation ───────────────────────────────────────────────────
{
  eq("url: http ok", normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "http://x.com" }, {}).collectionAtlas.sourceUrl, "http://x.com");
  eq("url: https ok", normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "https://x.com/p" }, {}).collectionAtlas.sourceUrl, "https://x.com/p");

  const js = normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "javascript:alert(1)" }, {});
  assert("url: javascript: rejected", js.errors.some((e) => e.includes("sourceUrl")));
  eq("url: javascript: not stored", js.collectionAtlas.sourceUrl, null);

  const data = normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "data:text/html,x" }, {});
  assert("url: data: rejected", data.errors.some((e) => e.includes("sourceUrl")));

  const ftp = normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "ftp://x.com" }, {});
  assert("url: ftp: rejected", ftp.errors.some((e) => e.includes("sourceUrl")));

  const bad = normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "not a url" }, {});
  assert("url: malformed rejected", bad.errors.some((e) => e.includes("sourceUrl")));

  const empty = normalizeCollectionAtlasMetadata({ title: "T", sourceUrl: "   " }, {});
  eq("url: empty → null no error", [empty.collectionAtlas.sourceUrl, empty.errors.length], [null, 0]);
}

// ─── capturedAt: default / preserve / reject malformed explicit ────────────
{
  // preserve on update when omitted
  const { collectionAtlas: a } = mergeCollectionAtlasMetadata(
    { kind: "entry", title: "T", capturedAt: "2025-01-01T00:00:00.000Z" },
    { note: "edit" },
    { nowIso: "2030-01-01T00:00:00.000Z" }
  );
  eq("capturedAt: preserved on update", a.capturedAt, "2025-01-01T00:00:00.000Z");

  // explicit change on update
  const { collectionAtlas: b } = mergeCollectionAtlasMetadata(
    { kind: "entry", title: "T", capturedAt: "2025-01-01T00:00:00.000Z" },
    { capturedAt: "2026-05-05T00:00:00.000Z" }
  );
  eq("capturedAt: explicit change on update", b.capturedAt, "2026-05-05T00:00:00.000Z");

  // malformed explicit value → error
  const bad = normalizeCollectionAtlasMetadata({ title: "T", capturedAt: "not-a-date" }, { mode: "create", nowIso: "2026-06-29T00:00:00.000Z" });
  assert("capturedAt: malformed explicit rejected", bad.errors.some((e) => e.includes("capturedAt")));
}

// ─── booleans / sortIndex coercion ─────────────────────────────────────────
{
  eq("featured: '1' → true", normalizeCollectionAtlasMetadata({ title: "T", featured: "1" }, {}).collectionAtlas.featured, true);
  eq("featured: 'no' → false", normalizeCollectionAtlasMetadata({ title: "T", featured: "no" }, {}).collectionAtlas.featured, false);
  eq("pinned: 0 → false", normalizeCollectionAtlasMetadata({ title: "T", pinned: 0 }, {}).collectionAtlas.pinned, false);
  eq("sortIndex: 'abc' → null", normalizeCollectionAtlasMetadata({ title: "T", sortIndex: "abc" }, {}).collectionAtlas.sortIndex, null);
  eq("sortIndex: 0 kept", normalizeCollectionAtlasMetadata({ title: "T", sortIndex: 0 }, {}).collectionAtlas.sortIndex, 0);
  eq("sortIndex: -2 kept", normalizeCollectionAtlasMetadata({ title: "T", sortIndex: -2 }, {}).collectionAtlas.sortIndex, -2);
  eq("sortIndex: Infinity → null", normalizeCollectionAtlasMetadata({ title: "T", sortIndex: Infinity }, {}).collectionAtlas.sortIndex, null);
}

// ─── dedupeResourceIds helper ───────────────────────────────────────────────
{
  eq("dedupe: trims+uniques", dedupeResourceIds([" a ", "a", "b", "", null, "b"]), ["a", "b"]);
  eq("dedupe: non-array → []", dedupeResourceIds("nope"), []);
}

// ─── merge (update): preserve unspecified, change specified ─────────────────
{
  const existing = {
    kind: "entry",
    title: "Original Title",
    note: "Original note",
    sectionKey: "region-a",
    sectionLabel: "Region A",
    tags: ["t1", "t2"],
    sourceType: "link",
    sourceLabel: "Src",
    sourceUrl: "https://x.com",
    credit: "Cred",
    capturedAt: "2026-01-01T00:00:00.000Z",
    featured: false,
    pinned: true,
    sortIndex: 5,
    resourceIds: ["r1"],
    coverResourceId: "c1",
  };
  const { collectionAtlas: a, errors } = mergeCollectionAtlasMetadata(existing, { note: "New note", featured: true });
  eq("update: no errors when title inherited", errors, []);
  eq("update: title preserved", a.title, "Original Title");
  eq("update: note changed", a.note, "New note");
  eq("update: featured changed", a.featured, true);
  eq("update: sectionKey preserved", a.sectionKey, "region-a");
  eq("update: sectionLabel preserved", a.sectionLabel, "Region A");
  eq("update: tags preserved", a.tags, ["t1", "t2"]);
  eq("update: sourceType preserved", a.sourceType, "link");
  eq("update: sourceLabel preserved", a.sourceLabel, "Src");
  eq("update: sourceUrl preserved", a.sourceUrl, "https://x.com");
  eq("update: credit preserved", a.credit, "Cred");
  eq("update: capturedAt preserved", a.capturedAt, "2026-01-01T00:00:00.000Z");
  eq("update: pinned preserved", a.pinned, true);
  eq("update: sortIndex preserved", a.sortIndex, 5);
  eq("update: resourceIds preserved when omitted", a.resourceIds, ["r1"]);
  eq("update: coverResourceId preserved when omitted", a.coverResourceId, "c1");
}

// ─── merge (update): clear-by-empty ────────────────────────────────────────
{
  const existing = { kind: "entry", title: "T", note: "had one", tags: ["x"], resourceIds: ["r1", "r2"], coverResourceId: "c1", credit: "z", sourceLabel: "s" };
  const { collectionAtlas: a } = mergeCollectionAtlasMetadata(existing, { note: "", tags: [], resourceIds: [], coverResourceId: null, credit: "", sourceLabel: "" });
  eq("update: note cleared", a.note, "");
  eq("update: tags cleared", a.tags, []);
  eq("update: resourceIds cleared", a.resourceIds, []);
  eq("update: coverResourceId cleared", a.coverResourceId, null);
  eq("update: credit cleared", a.credit, null);
  eq("update: sourceLabel cleared", a.sourceLabel, null);
  eq("update: title still preserved on clear", a.title, "T");
}

// ─── resolveCollectionAtlasResourceIds (injected fake model) ───────────────
{
  const fakeList = async ({ verseId, resourceIds }) => {
    if (Number(verseId) !== 100) return [];
    const owned = new Set(["r1", "r2", "c1"]);
    return (resourceIds || []).filter((id) => owned.has(String(id))).map((id) => ({ id }));
  };

  const res = await resolveCollectionAtlasResourceIds(
    { verseId: 100, resourceIds: ["r1", "r9", "r2", "ghost"], coverResourceId: "c1" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: valid same-verse kept (order preserved)", res.resourceIds, ["r1", "r2"]);
  eq("resources: cross-verse + missing dropped", res.droppedResourceIds.sort(), ["ghost", "r9"]);
  eq("resources: cover valid kept", res.coverResourceId, "c1");
  eq("resources: coverDropped false", res.coverDropped, false);

  const res2 = await resolveCollectionAtlasResourceIds(
    { verseId: 100, resourceIds: ["r1"], coverResourceId: "r9" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: cross-verse cover dropped", res2.coverResourceId, null);
  eq("resources: coverDropped true", res2.coverDropped, true);

  const res3 = await resolveCollectionAtlasResourceIds({ verseId: 100, resourceIds: [] }, { listResourcesForVerse: fakeList });
  eq("resources: empty short-circuits", res3, { resourceIds: [], coverResourceId: null, droppedResourceIds: [], coverDropped: false });

  // duplicate ids deduped before validation
  const res4 = await resolveCollectionAtlasResourceIds({ verseId: 100, resourceIds: ["r1", "r1", "r2"] }, { listResourcesForVerse: fakeList });
  eq("resources: duplicates deduped", res4.resourceIds, ["r1", "r2"]);
}

{
  // Fail-closed: lister throws → whole batch dropped (no silent cross-verse attach)
  const throwingList = async () => { throw new Error("bad batch / invalid uuid"); };
  const res = await resolveCollectionAtlasResourceIds(
    { verseId: 1, resourceIds: ["r1", "r2"], coverResourceId: "c1" },
    { listResourcesForVerse: throwingList }
  );
  eq("resources: fail-closed drops all", res.resourceIds, []);
  eq("resources: fail-closed dropped list", res.droppedResourceIds, ["r1", "r2"]);
  eq("resources: fail-closed cover null", res.coverResourceId, null);
  eq("resources: fail-closed coverDropped", res.coverDropped, true);
}

{
  // Missing dependency throws (guards against silent bypass)
  let threw = false;
  try { await resolveCollectionAtlasResourceIds({ verseId: 1, resourceIds: ["r1"] }, {}); }
  catch { threw = true; }
  assert("resources: missing listResourcesForVerse throws", threw);
}

// ─── projection (safe/stable, no leak) ─────────────────────────────────────
{
  const md = { collectionAtlas: {
    kind: "entry", title: "T", note: "N", sectionKey: "region-a", sectionLabel: "Region A",
    tags: ["a", "b"], sourceType: "link", sourceLabel: "SL", sourceUrl: "https://x.com",
    credit: "Cr", capturedAt: "2026-01-01T00:00:00.000Z", featured: true, pinned: true,
    sortIndex: 2, resourceIds: ["r1"], coverResourceId: "c1",
    // hostile leak attempts that must never survive projection:
    signedUrl: "https://leak/private.png?token=abc",
    storageKey: "rora-resource-private/secret",
    bucket: "rora-resource-private",
    resourceBody: "SECRET",
  } };
  const p = projectCollectionAtlasMetadata(md);
  eq("project: title", p.title, "T");
  eq("project: note", p.note, "N");
  eq("project: sectionKey", p.sectionKey, "region-a");
  eq("project: tags", p.tags, ["a", "b"]);
  eq("project: sourceType", p.sourceType, "link");
  eq("project: featured", p.featured, true);
  eq("project: pinned", p.pinned, true);
  eq("project: sortIndex", p.sortIndex, 2);
  eq("project: resourceIds ids only", p.resourceIds, ["r1"]);
  eq("project: coverResourceId id only", p.coverResourceId, "c1");
  assert("project: only safe keys", Object.keys(p).sort().join(",") ===
    "capturedAt,coverResourceId,credit,featured,kind,note,pinned,resourceIds,sectionKey,sectionLabel,sortIndex,sourceLabel,sourceType,sourceUrl,tags,title");
  assert("project: no signedUrl leak", !("signedUrl" in p));
  assert("project: no storageKey leak", !("storageKey" in p));
  assert("project: no bucket leak", !("bucket" in p));
  assert("project: no resourceBody leak", !("resourceBody" in p));
}
{
  eq("project: non-atlas → null", projectCollectionAtlasMetadata({ primaryAesthetic: 5 }), null);
  eq("project: missing kind → null", projectCollectionAtlasMetadata({ collectionAtlas: { title: "x" } }), null);
  eq("project: null metadata → null", projectCollectionAtlasMetadata(null), null);
  const p = projectCollectionAtlasMetadata({ collectionAtlas: { kind: "entry", title: "T", note: "", sourceLabel: "" } });
  eq("project: empty note → null", p.note, null);
  eq("project: empty sourceLabel → null", p.sourceLabel, null);
  eq("project: default section fallback", p.sectionKey, "uncategorized");
  eq("project: unknown persisted sourceType → note", projectCollectionAtlasMetadata({ collectionAtlas: { kind: "entry", title: "T", sourceType: "weird" } }).sourceType, "note");
}

// ─── share builder ──────────────────────────────────────────────────────────
{
  eq("share: atlas title+note", buildCollectionAtlasShareFields({ collectionAtlas: { kind: "entry", title: "Atlas Entry", note: "a note", sourceLabel: "MoMA", sourceType: "link" } }),
    { title: "Atlas Entry", note: "a note", sourceLabel: "MoMA", sourceType: "link" });
  eq("share: atlas no note falls to source context", buildCollectionAtlasShareFields({ collectionAtlas: { kind: "entry", title: "T", sourceLabel: "Src" } }),
    { title: "T", note: null, sourceLabel: "Src", sourceType: null });
  eq("share: non-atlas → null", buildCollectionAtlasShareFields({ primaryAesthetic: 1 }), null);
  eq("share: atlas without title → null", buildCollectionAtlasShareFields({ collectionAtlas: { kind: "entry", title: "  " } }), null);
  eq("share: reader metadata → null", buildCollectionAtlasShareFields({ reader: { kind: "work", title: "R" } }), null);
}

// ─── guards ─────────────────────────────────────────────────────────────────
{
  assert("guard: atlas manifest", isCollectionAtlasManifest({ recipe: { key: "collection_atlas" } }) === true);
  assert("guard: reader manifest is not atlas", isCollectionAtlasManifest({ recipe: { key: "reader" } }) === false);
  assert("guard: showcase manifest is not atlas", isCollectionAtlasManifest({ recipe: { key: "showcase_wall" } }) === false);
  assert("guard: null manifest", isCollectionAtlasManifest(null) === false);
  assert("guard: missing recipe", isCollectionAtlasManifest({}) === false);
  assert("guard: atlas recipe instance", isCollectionAtlasRecipeInstance({ recipe_key: "collection_atlas", archetype_key: "boards_collections" }) === true);
  assert("guard: atlas key wrong archetype", isCollectionAtlasRecipeInstance({ recipe_key: "collection_atlas", archetype_key: "gallery_showcase" }) === false);
  assert("guard: reader key not atlas instance", isCollectionAtlasRecipeInstance({ recipe_key: "reader", archetype_key: "editorial_journal" }) === false);
}

// ─── COLLECTION_ATLAS_FEED_V2 shape ────────────────────────────────────────
{
  eq("feedv2: shape", COLLECTION_ATLAS_FEED_V2, { contentFamily: "text_image", layoutFamily: "masonry", focusMode: "contextual" });
  assert("feedv2: frozen", Object.isFrozen(COLLECTION_ATLAS_FEED_V2));
}

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Collection Atlas metadata contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Collection Atlas metadata contract — ${passed}/${passed} passed`);
