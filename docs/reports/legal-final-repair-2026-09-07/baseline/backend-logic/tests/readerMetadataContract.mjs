// Reader recipe (editorial_journal.reader) — Phase 1 backend/data contract.
// ----------------------------------------------------------------------------
// Pure-helper contract tests for verseArch/recipes/readerMetadata.js.
//
// Covers:
//   - normalizeReaderMetadata: create defaults, required-title error, field
//     normalization (title/excerpt/topic→topicKey/featured/publishedAt/
//     resourceIds/coverResourceId/sourceLabel), unknown-field stripping, caps.
//   - mergeReaderMetadata (update): preserve unspecified, override specified,
//     clear-by-empty semantics, inherited title.
//   - resolveReaderResourceIds: same-verse keep / cross-verse drop / cover
//     validation, against an injected fake listing fn (no DB).
//   - projectReaderMetadata: safe projection only on Reader works.
//   - buildReaderShareFields: reader title/excerpt for works; null otherwise.
//   - isReaderManifest / isReaderRecipeInstance: server-side guard logic.
//
// No database connectivity required.

import {
  normalizeReaderMetadata,
  mergeReaderMetadata,
  resolveReaderResourceIds,
  projectReaderMetadata,
  buildReaderShareFields,
  isReaderManifest,
  isReaderRecipeInstance,
  slugifyTopicKey,
  READER_KIND,
} from "../verseArch/recipes/readerMetadata.js";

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

// ─── normalizeReaderMetadata (create) ──────────────────────────────────────
{
  const { reader, errors } = normalizeReaderMetadata({
    kind: "work",
    title: "  Field Notes on Quiet Software  ",
    excerpt: "  An essay.  ",
    topic: "Essays",
    featured: "true",
    discussionEnabled: true,
    sourceLabel: "  Working Paper No. 4  ",
    resourceIds: ["r1", "r1", "r2", null, ""],
    coverResourceId: " r2 ",
    bogus: "drop-me",
    publishedAt: "2026-01-02T03:04:05.000Z",
  }, { mode: "create" });

  eq("create: no errors", errors, []);
  eq("create: kind forced to work", reader.kind, READER_KIND);
  eq("create: title trimmed", reader.title, "Field Notes on Quiet Software");
  eq("create: excerpt trimmed", reader.excerpt, "An essay.");
  eq("create: topic kept", reader.topic, "Essays");
  eq("create: topicKey derived", reader.topicKey, "essays");
  eq("create: featured coerced", reader.featured, true);
  eq("create: discussion enabled", reader.discussionEnabled, true);
  eq("create: sourceLabel trimmed", reader.sourceLabel, "Working Paper No. 4");
  eq("create: resourceIds unique+clean", reader.resourceIds, ["r1", "r2"]);
  eq("create: coverResourceId trimmed", reader.coverResourceId, "r2");
  eq("create: publishedAt ISO", reader.publishedAt, "2026-01-02T03:04:05.000Z");
  assert("create: unknown field dropped", !("bogus" in reader));
}

{
  // Missing title → error
  const { reader, errors } = normalizeReaderMetadata({ excerpt: "no title" }, { mode: "create" });
  assert("create: missing title errors", errors.includes("reader.title is required"));
  eq("create: title empty when missing", reader.title, "");
}

{
  // publishedAt defaults to nowIso on create when absent
  const { reader } = normalizeReaderMetadata({ title: "X" }, { mode: "create", nowIso: "2026-06-26T00:00:00.000Z" });
  eq("create: publishedAt defaults to now", reader.publishedAt, "2026-06-26T00:00:00.000Z");
  eq("create: featured default false", reader.featured, false);
  eq("create: discussion default false", reader.discussionEnabled, false);
  eq("create: resourceIds default empty", reader.resourceIds, []);
  eq("create: coverResourceId default null", reader.coverResourceId, null);
}

// ─── mergeReaderMetadata (update) ──────────────────────────────────────────
{
  const existing = {
    kind: "work",
    title: "Original Title",
    excerpt: "Original excerpt",
    topic: "Essays",
    topicKey: "essays",
    featured: false,
    publishedAt: "2026-01-01T00:00:00.000Z",
    resourceIds: ["r1"],
    coverResourceId: "r1",
    sourceLabel: "Preprint",
  };
  // Only change excerpt + featured; everything else preserved.
  const { reader, errors } = mergeReaderMetadata(existing, { excerpt: "New excerpt", featured: true });
  eq("update: no errors when title inherited", errors, []);
  eq("update: title preserved", reader.title, "Original Title");
  eq("update: excerpt changed", reader.excerpt, "New excerpt");
  eq("update: featured changed", reader.featured, true);
  eq("update: topic preserved", reader.topic, "Essays");
  eq("update: topicKey preserved", reader.topicKey, "essays");
  eq("update: publishedAt preserved", reader.publishedAt, "2026-01-01T00:00:00.000Z");
  eq("update: resourceIds preserved", reader.resourceIds, ["r1"]);
  eq("update: sourceLabel preserved", reader.sourceLabel, "Preprint");
}

{
  const existing = { kind: "work", title: "T", discussionEnabled: true };
  const { reader } = mergeReaderMetadata(existing, { discussionEnabled: false });
  eq("update: publication-time discussion choice stays immutable", reader.discussionEnabled, true);
}

{
  // Clear-by-empty semantics
  const existing = { kind: "work", title: "T", excerpt: "had one", resourceIds: ["r1", "r2"], sourceLabel: "L" };
  const { reader } = mergeReaderMetadata(existing, { excerpt: "", resourceIds: [], sourceLabel: "" });
  eq("update: excerpt cleared", reader.excerpt, "");
  eq("update: resourceIds cleared", reader.resourceIds, []);
  eq("update: sourceLabel cleared", reader.sourceLabel, null);
  eq("update: title still preserved on clear", reader.title, "T");
}

{
  // Retopic derives a new topicKey
  const existing = { kind: "work", title: "T", topic: "Essays", topicKey: "essays" };
  const { reader } = mergeReaderMetadata(existing, { topic: "Field Notes" });
  eq("update: topic changed", reader.topic, "Field Notes");
  eq("update: topicKey re-derived", reader.topicKey, "field-notes");
}

// ─── resolveReaderResourceIds (injected fake model) ────────────────────────
{
  // Verse 100 owns r1,r2 (and cover c1). r9 belongs to another verse; "ghost" doesn't exist.
  const fakeList = async ({ verseId, resourceIds }) => {
    if (Number(verseId) !== 100) return [];
    const owned = new Set(["r1", "r2", "c1"]);
    return (resourceIds || []).filter((id) => owned.has(String(id))).map((id) => ({ id }));
  };

  const res = await resolveReaderResourceIds(
    { verseId: 100, resourceIds: ["r1", "r9", "r2", "ghost"], coverResourceId: "c1" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: valid same-verse kept (order preserved)", res.resourceIds, ["r1", "r2"]);
  eq("resources: cross-verse + missing dropped", res.droppedResourceIds.sort(), ["ghost", "r9"]);
  eq("resources: cover valid kept", res.coverResourceId, "c1");
  eq("resources: coverDropped false", res.coverDropped, false);

  const res2 = await resolveReaderResourceIds(
    { verseId: 100, resourceIds: ["r1"], coverResourceId: "r9" },
    { listResourcesForVerse: fakeList }
  );
  eq("resources: cross-verse cover dropped", res2.coverResourceId, null);
  eq("resources: coverDropped true", res2.coverDropped, true);

  const res3 = await resolveReaderResourceIds({ verseId: 100, resourceIds: [] }, { listResourcesForVerse: fakeList });
  eq("resources: empty short-circuits", res3, { resourceIds: [], coverResourceId: null, droppedResourceIds: [], coverDropped: false });
}

{
  // Missing dependency throws (guards against silent bypass)
  let threw = false;
  try { await resolveReaderResourceIds({ verseId: 1, resourceIds: ["r1"] }, {}); }
  catch { threw = true; }
  assert("resources: missing listResourcesForVerse throws", threw);
}

// ─── projectReaderMetadata ─────────────────────────────────────────────────
{
  const md = { reader: { kind: "work", title: "T", excerpt: "E", topic: "Essays", topicKey: "essays", featured: true, discussionEnabled: true, publishedAt: "2026-01-01T00:00:00.000Z", resourceIds: ["r1"], coverResourceId: "r1", sourceLabel: "L", privateModerationNote: "drop-me" } };
  const p = projectReaderMetadata(md);
  eq("project: title", p.title, "T");
  eq("project: featured bool", p.featured, true);
  eq("project: discussion enabled bool", p.discussionEnabled, true);
  eq("project: resourceIds", p.resourceIds, ["r1"]);
  assert("project: only safe keys", Object.keys(p).sort().join(",") ===
    "archivedAt,coverResourceId,discussionEnabled,excerpt,featured,kind,publishedAt,resourceIds,sourceLabel,title,topic,topicKey");
  assert("project: unknown metadata remains dropped", !("privateModerationNote" in p));
}
{
  for (const value of [false, undefined, null, "true", "1", 1, {}, []]) {
    const p = projectReaderMetadata({ reader: { kind: "work", title: "T", discussionEnabled: value } });
    eq(`project: ${JSON.stringify(value)} fails closed`, p.discussionEnabled, false);
  }
}
{
  const archivedAt = "2026-08-04T12:00:00.123Z";
  const { reader } = mergeReaderMetadata(
    { kind: "work", title: "Retained", archivedAt, featured: false },
    { excerpt: "Edited while retained" },
  );
  eq("update: server-owned archivedAt preserved", reader.archivedAt, archivedAt);
  eq("project: archivedAt projected", projectReaderMetadata({ reader }).archivedAt, archivedAt);
}
{
  eq("project: non-reader → null", projectReaderMetadata({ primaryAesthetic: 5 }), null);
  eq("project: missing kind → null", projectReaderMetadata({ reader: { title: "x" } }), null);
  eq("project: null metadata → null", projectReaderMetadata(null), null);
}

// ─── buildReaderShareFields ────────────────────────────────────────────────
{
  eq("share: reader work fields", buildReaderShareFields({ reader: { kind: "work", title: "Quiet SW", excerpt: "deck" } }), { title: "Quiet SW", excerpt: "deck" });
  eq("share: reader work no excerpt", buildReaderShareFields({ reader: { kind: "work", title: "T" } }), { title: "T", excerpt: null });
  eq("share: non-reader → null", buildReaderShareFields({ primaryAesthetic: 1 }), null);
  eq("share: reader without title → null", buildReaderShareFields({ reader: { kind: "work", title: "  " } }), null);
}

// ─── guards ─────────────────────────────────────────────────────────────────
{
  assert("guard: reader manifest", isReaderManifest({ recipe: { key: "reader" } }) === true);
  assert("guard: non-reader manifest", isReaderManifest({ recipe: { key: "channel_hub" } }) === false);
  assert("guard: null manifest", isReaderManifest(null) === false);
  assert("guard: reader recipe instance", isReaderRecipeInstance({ recipe_key: "reader", archetype_key: "editorial_journal" }) === true);
  assert("guard: reader key wrong archetype", isReaderRecipeInstance({ recipe_key: "reader", archetype_key: "chat_community" }) === false);
}

// ─── slugify edge cases ─────────────────────────────────────────────────────
{
  eq("slug: spaces+punct", slugifyTopicKey("  Field Notes!  "), "field-notes");
  eq("slug: empty", slugifyTopicKey(""), "");
}

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Reader metadata contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Reader metadata contract — ${passed}/${passed} passed`);
