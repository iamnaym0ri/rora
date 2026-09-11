// Showcase Wall recipe (gallery_showcase.showcase_wall) — Phase 1 backend/data
// contract.
// ----------------------------------------------------------------------------
// Pure-helper contract tests for verseArch/recipes/showcaseMetadata.js.
//
// Covers (brief §9 categories 1-18):
//   - normalizeShowcaseMetadata: create defaults, required-title error, field
//     normalization (title/statement/medium/year/series/credits/featured/
//     displayOrder/publishedAt/resourceIds/coverResourceId + optional client/
//     location/dimensions/processNote), unknown-field stripping, caps.
//   - mergeShowcaseMetadata (update): preserve unspecified, override specified,
//     clear-by-empty semantics, inherited title, sibling-metadata preservation
//     (proven at the service level; here we prove the showcase sub-object).
//   - resolveShowcaseResourceIds: same-verse keep / cross-verse drop / cover
//     validation, against an injected fake listing fn (no DB), fail-closed.
//   - projectShowcaseMetadata: safe projection only on Showcase works; no URL/
//     storage leak.
//   - buildShowcaseShareFields: showcase title/statement for works; null else.
//   - isShowcaseManifest / isShowcaseRecipeInstance: server-side guard logic.
//   - SHOWCASE_FEED_V2 shape.
//
// No database connectivity required.

import {
  normalizeShowcaseMetadata,
  mergeShowcaseMetadata,
  resolveShowcaseResourceIds,
  projectShowcaseMetadata,
  buildShowcaseShareFields,
  isShowcaseManifest,
  isShowcaseRecipeInstance,
  dedupeResourceIds,
  SHOWCASE_FEED_V2,
  SHOWCASE_METADATA_LIMITS,
  SHOWCASE_KIND,
} from "../verseArch/recipes/showcaseMetadata.js";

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

// ─── 1-8. normalizeShowcaseMetadata (create) ───────────────────────────────
{
  const { showcase, errors } = normalizeShowcaseMetadata({
    kind: "work",
    title: "  Blue Hour Study  ",
    statement: "  A series on dusk.  ",
    medium: "  Oil on linen  ",
    year: " 2025 ",
    series: "  Nocturnes  ",
    credits: "  Photography by A. Rivera  ",
    client: "  Self  ",
    location: "  Lisbon  ",
    dimensions: "  80x100cm  ",
    processNote: "  Painted over three weeks.  ",
    featured: "true",
    displayOrder: "3",
    resourceIds: ["r1", "r1", "r2", null, ""],
    coverResourceId: " c1 ",
    bogus: "drop-me",
    workId: "should-not-persist",
    publishedAt: "2026-01-02T03:04:05.000Z",
  }, { mode: "create" });

  eq("create: no errors", errors, []);
  eq("create: kind forced to work", showcase.kind, SHOWCASE_KIND);
  eq("create: title trimmed", showcase.title, "Blue Hour Study");
  eq("create: statement trimmed", showcase.statement, "A series on dusk.");
  eq("create: medium trimmed", showcase.medium, "Oil on linen");
  eq("create: year trimmed", showcase.year, "2025");
  eq("create: series trimmed", showcase.series, "Nocturnes");
  eq("create: credits trimmed", showcase.credits, "Photography by A. Rivera");
  eq("create: client trimmed", showcase.client, "Self");
  eq("create: location trimmed", showcase.location, "Lisbon");
  eq("create: dimensions trimmed", showcase.dimensions, "80x100cm");
  eq("create: processNote trimmed", showcase.processNote, "Painted over three weeks.");
  eq("create: featured coerced", showcase.featured, true);
  eq("create: displayOrder coerced to number", showcase.displayOrder, 3);
  eq("create: resourceIds unique+clean", showcase.resourceIds, ["r1", "r2"]);
  eq("create: coverResourceId trimmed", showcase.coverResourceId, "c1");
  eq("create: publishedAt ISO", showcase.publishedAt, "2026-01-02T03:04:05.000Z");
  assert("create: unknown field 'bogus' dropped", !("bogus" in showcase));
  assert("create: unknown field 'workId' dropped", !("workId" in showcase));
  assert("create: only known keys present", Object.keys(showcase).every((k) =>
    ["kind","title","statement","medium","year","series","credits","featured","displayOrder","publishedAt","resourceIds","coverResourceId","client","location","dimensions","processNote"].includes(k)));
}

{
  // 8. Missing title → error, title empty
  const { showcase, errors } = normalizeShowcaseMetadata({ statement: "no title" }, { mode: "create" });
  assert("create: missing title errors", errors.includes("showcase.title is required"));
  eq("create: title empty when missing", showcase.title, "");
}

{
  // create defaults when absent
  const { showcase } = normalizeShowcaseMetadata({ title: "X" }, { mode: "create", nowIso: "2026-06-29T00:00:00.000Z" });
  eq("create: publishedAt defaults to now", showcase.publishedAt, "2026-06-29T00:00:00.000Z");
  eq("create: featured default false", showcase.featured, false);
  eq("create: displayOrder default null", showcase.displayOrder, null);
  eq("create: resourceIds default empty", showcase.resourceIds, []);
  eq("create: coverResourceId default null", showcase.coverResourceId, null);
  eq("create: statement default empty", showcase.statement, "");
  eq("create: medium default empty", showcase.medium, "");
}

// ─── 4. caps / clamping ─────────────────────────────────────────────────────
{
  const longTitle = "T".repeat(500);
  const longStatement = "S".repeat(5000);
  const longCredits = "C".repeat(5000);
  const longProcess = "P".repeat(5000);
  const { showcase } = normalizeShowcaseMetadata({
    title: longTitle, statement: longStatement, credits: longCredits, processNote: longProcess,
  }, { mode: "create" });
  eq("clamp: title capped at 200", showcase.title.length, SHOWCASE_METADATA_LIMITS.title);
  eq("clamp: statement capped at 1200", showcase.statement.length, SHOWCASE_METADATA_LIMITS.statement);
  eq("clamp: credits capped at 500", showcase.credits.length, SHOWCASE_METADATA_LIMITS.credits);
  eq("clamp: processNote capped at 1200", showcase.processNote.length, SHOWCASE_METADATA_LIMITS.processNote);
}

// ─── 6. featured coercion variants ─────────────────────────────────────────
{
  eq("featured: '1' → true", normalizeShowcaseMetadata({ title: "T", featured: "1" }, {}).showcase.featured, true);
  eq("featured: 0 → false", normalizeShowcaseMetadata({ title: "T", featured: 0 }, {}).showcase.featured, false);
  eq("featured: 'no' → false", normalizeShowcaseMetadata({ title: "T", featured: "no" }, {}).showcase.featured, false);
  eq("featured: true bool", normalizeShowcaseMetadata({ title: "T", featured: true }, {}).showcase.featured, true);
}

// ─── 6/7. displayOrder + publishedAt coercion ──────────────────────────────
{
  eq("displayOrder: 'abc' → null", normalizeShowcaseMetadata({ title: "T", displayOrder: "abc" }, {}).showcase.displayOrder, null);
  eq("displayOrder: '' → null", normalizeShowcaseMetadata({ title: "T", displayOrder: "" }, {}).showcase.displayOrder, null);
  eq("displayOrder: 0 kept", normalizeShowcaseMetadata({ title: "T", displayOrder: 0 }, {}).showcase.displayOrder, 0);
  eq("displayOrder: -2 kept", normalizeShowcaseMetadata({ title: "T", displayOrder: -2 }, {}).showcase.displayOrder, -2);
  eq("displayOrder: Infinity → null", normalizeShowcaseMetadata({ title: "T", displayOrder: Infinity }, {}).showcase.displayOrder, null);
  // 7. invalid date → null (no fallback existing, update mode would default now; create defaults now)
  eq("publishedAt: garbage create → now fallback", normalizeShowcaseMetadata({ title: "T", publishedAt: "not-a-date" }, { mode: "create", nowIso: "2026-06-29T00:00:00.000Z" }).showcase.publishedAt, "2026-06-29T00:00:00.000Z");
}

// ─── 8. dedupeResourceIds helper ────────────────────────────────────────────
{
  eq("dedupe: trims+uniques", dedupeResourceIds([" a ", "a", "b", "", null, "b"]), ["a", "b"]);
  eq("dedupe: non-array → []", dedupeResourceIds("nope"), []);
}

// ─── 12-13. mergeShowcaseMetadata (update) ─────────────────────────────────
{
  const existing = {
    kind: "work",
    title: "Original Title",
    statement: "Original statement",
    medium: "Oil",
    year: "2024",
    series: "Set A",
    credits: "Crew",
    featured: false,
    displayOrder: 5,
    publishedAt: "2026-01-01T00:00:00.000Z",
    resourceIds: ["r1"],
    coverResourceId: "c1",
    client: "ACME",
    location: "NYC",
    dimensions: "A1",
    processNote: "notes",
  };
  // Only change statement + featured; everything else preserved.
  const { showcase, errors } = mergeShowcaseMetadata(existing, { statement: "New statement", featured: true });
  eq("update: no errors when title inherited", errors, []);
  eq("update: title preserved", showcase.title, "Original Title");
  eq("update: statement changed", showcase.statement, "New statement");
  eq("update: featured changed", showcase.featured, true);
  eq("update: medium preserved", showcase.medium, "Oil");
  eq("update: year preserved", showcase.year, "2024");
  eq("update: series preserved", showcase.series, "Set A");
  eq("update: credits preserved", showcase.credits, "Crew");
  eq("update: displayOrder preserved", showcase.displayOrder, 5);
  eq("update: publishedAt preserved", showcase.publishedAt, "2026-01-01T00:00:00.000Z");
  eq("update: resourceIds preserved", showcase.resourceIds, ["r1"]);
  eq("update: coverResourceId preserved", showcase.coverResourceId, "c1");
  eq("update: client preserved", showcase.client, "ACME");
  eq("update: location preserved", showcase.location, "NYC");
  eq("update: dimensions preserved", showcase.dimensions, "A1");
  eq("update: processNote preserved", showcase.processNote, "notes");
}

{
  // Clear-by-empty semantics
  const existing = { kind: "work", title: "T", statement: "had one", resourceIds: ["r1", "r2"], coverResourceId: "c1", credits: "x" };
  const { showcase } = mergeShowcaseMetadata(existing, { statement: "", resourceIds: [], coverResourceId: null, credits: "" });
  eq("update: statement cleared", showcase.statement, "");
  eq("update: resourceIds cleared", showcase.resourceIds, []);
  eq("update: coverResourceId cleared", showcase.coverResourceId, null);
  eq("update: credits cleared", showcase.credits, "");
  eq("update: title still preserved on clear", showcase.title, "T");
}

{
  // displayOrder explicitly cleared to null on update
  const existing = { kind: "work", title: "T", displayOrder: 9 };
  const { showcase } = mergeShowcaseMetadata(existing, { displayOrder: null });
  eq("update: displayOrder cleared to null", showcase.displayOrder, null);
}

// ─── 9-11. resolveShowcaseResourceIds (injected fake model) ────────────────
{
  // Verse 100 owns r1,r2 (and cover c1). r9 belongs to another verse; "ghost" doesn't exist.
  const fakeList = async ({ verseId, resourceIds }) => {
    if (Number(verseId) !== 100) return [];
    const owned = new Set(["r1", "r2", "c1"]);
    return (resourceIds || []).filter((id) => owned.has(String(id))).map((id) => ({ id }));
  };

  const res = await resolveShowcaseResourceIds(
    { verseId: 100, resourceIds: ["r1", "r9", "r2", "ghost"], coverResourceId: "c1" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: valid same-verse kept (order preserved)", res.resourceIds, ["r1", "r2"]);
  eq("resources: cross-verse + missing dropped", res.droppedResourceIds.sort(), ["ghost", "r9"]);
  eq("resources: cover valid kept", res.coverResourceId, "c1");
  eq("resources: coverDropped false", res.coverDropped, false);

  const res2 = await resolveShowcaseResourceIds(
    { verseId: 100, resourceIds: ["r1"], coverResourceId: "r9" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: cross-verse cover dropped", res2.coverResourceId, null);
  eq("resources: coverDropped true", res2.coverDropped, true);

  const res3 = await resolveShowcaseResourceIds({ verseId: 100, resourceIds: [] }, { listResourcesForVerse: fakeList });
  eq("resources: empty short-circuits", res3, { resourceIds: [], coverResourceId: null, droppedResourceIds: [], coverDropped: false });
}

{
  // Fail-closed: lister throws → whole batch dropped (no silent cross-verse attach)
  const throwingList = async () => { throw new Error("bad batch / invalid uuid"); };
  const res = await resolveShowcaseResourceIds(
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
  try { await resolveShowcaseResourceIds({ verseId: 1, resourceIds: ["r1"] }, {}); }
  catch { threw = true; }
  assert("resources: missing listResourcesForVerse throws", threw);
}

// ─── 14-15. projectShowcaseMetadata (safe/stable, no leak) ─────────────────
{
  const md = { showcase: {
    kind: "work", title: "T", statement: "S", medium: "M", year: "2025", series: "Set",
    credits: "Cr", featured: true, displayOrder: 2, publishedAt: "2026-01-01T00:00:00.000Z",
    resourceIds: ["r1"], coverResourceId: "c1", client: "Cl", location: "Lo", dimensions: "Di", processNote: "Pn",
    // hostile leak attempts that must never survive projection:
    signedUrl: "https://leak/private.png?token=abc",
    storageKey: "rora-resource-private/secret",
  } };
  const p = projectShowcaseMetadata(md);
  eq("project: title", p.title, "T");
  eq("project: featured bool", p.featured, true);
  eq("project: displayOrder", p.displayOrder, 2);
  eq("project: resourceIds", p.resourceIds, ["r1"]);
  eq("project: coverResourceId", p.coverResourceId, "c1");
  assert("project: only safe keys", Object.keys(p).sort().join(",") ===
    "client,coverResourceId,credits,dimensions,displayOrder,featured,kind,location,medium,processNote,publishedAt,resourceIds,series,statement,title,year");
  assert("project: no signedUrl leak", !("signedUrl" in p));
  assert("project: no storageKey leak", !("storageKey" in p));
}
{
  eq("project: non-showcase → null", projectShowcaseMetadata({ primaryAesthetic: 5 }), null);
  eq("project: missing kind → null", projectShowcaseMetadata({ showcase: { title: "x" } }), null);
  eq("project: null metadata → null", projectShowcaseMetadata(null), null);
  // empty optional strings project to null (stable)
  const p = projectShowcaseMetadata({ showcase: { kind: "work", title: "T", statement: "", medium: "" } });
  eq("project: empty statement → null", p.statement, null);
  eq("project: empty medium → null", p.medium, null);
}

// ─── 16. buildShowcaseShareFields ──────────────────────────────────────────
{
  eq("share: showcase work fields", buildShowcaseShareFields({ showcase: { kind: "work", title: "Blue Hour", statement: "dusk" } }), { title: "Blue Hour", statement: "dusk" });
  eq("share: showcase work no statement", buildShowcaseShareFields({ showcase: { kind: "work", title: "T" } }), { title: "T", statement: null });
  eq("share: non-showcase → null", buildShowcaseShareFields({ primaryAesthetic: 1 }), null);
  eq("share: showcase without title → null", buildShowcaseShareFields({ showcase: { kind: "work", title: "  " } }), null);
}

// ─── 17. guards (non-Showcase verses cannot persist meta.showcase) ─────────
{
  assert("guard: showcase manifest", isShowcaseManifest({ recipe: { key: "showcase_wall" } }) === true);
  assert("guard: reader manifest is not showcase", isShowcaseManifest({ recipe: { key: "reader" } }) === false);
  assert("guard: channel_hub manifest is not showcase", isShowcaseManifest({ recipe: { key: "channel_hub" } }) === false);
  assert("guard: null manifest", isShowcaseManifest(null) === false);
  assert("guard: missing recipe", isShowcaseManifest({}) === false);
  assert("guard: showcase recipe instance", isShowcaseRecipeInstance({ recipe_key: "showcase_wall", archetype_key: "gallery_showcase" }) === true);
  assert("guard: showcase key wrong archetype", isShowcaseRecipeInstance({ recipe_key: "showcase_wall", archetype_key: "editorial_journal" }) === false);
  assert("guard: reader key not showcase instance", isShowcaseRecipeInstance({ recipe_key: "reader", archetype_key: "editorial_journal" }) === false);
}

// ─── 18. SHOWCASE_FEED_V2 shape ────────────────────────────────────────────
{
  eq("feedv2: shape", SHOWCASE_FEED_V2, { contentFamily: "image_dominant", layoutFamily: "masonry", focusMode: "gallery" });
  assert("feedv2: frozen", Object.isFrozen(SHOWCASE_FEED_V2));
}

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Showcase metadata contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Showcase metadata contract — ${passed}/${passed} passed`);
