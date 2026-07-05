// Collection Atlas frontend contract (boards_collections.collection_atlas, Phase 3).
//
// Two layers, no browser required:
//   A. Pure behavior test over the React/DOM-free entry adapter
//      (rora-frontend/src/blocks/features/collection-atlas/collectionAtlasEntry.js):
//      feed→entry precedence, resource-id safety, section/region/tag derivation,
//      kind branching, ordering/keystone/pinned, degraded fallback.
//   B. Source-wiring assertions that the CollectionAtlasBlock + verseNav focus
//      guard + integration points are actually present (Phase 3 acceptance gates).
//
// Run: cd backend-logic && node tests/collectionAtlasFrontendSourceContract.mjs

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  normalizeAtlasEntry, normalizeAtlasEntries, buildRegions, sortEntries,
  pickKeystone, pinnedEntries, filterEntries, collectTags, entriesInRegion,
  relatedEntries, entryKind, slugifySection, regionColor, formatCaptured,
  ATLAS_SOURCE_META, ATLAS_SOURCE_TYPES,
} from "../../rora-frontend/src/blocks/features/collection-atlas/collectionAtlasEntry.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(__dirname, p);
const FE = (p) => resolve(__dirname, "../../rora-frontend/src", p);

let passed = 0;
let failed = 0;
const failures = [];
function assert(name, cond) {
  if (cond) { passed += 1; }
  else { failed += 1; failures.push(name); console.error(`  ✗ ${name}`); }
}
function readIf(p) { return existsSync(p) ? readFileSync(p, "utf8") : ""; }

// ── A. Adapter behavior ─────────────────────────────────────────────────────

// 1. projection (post.collectionAtlas) preferred over raw metadata + generics.
const e1 = normalizeAtlasEntry({
  id: 900,
  collectionAtlas: {
    kind: "entry", title: "Rust bloom", note: "Iron leaching into concrete.",
    sectionKey: "texture", sectionLabel: "Texture", tags: ["rust", "wall", "Rust"],
    sourceType: "image", sourceLabel: "Own capture", sourceUrl: null,
    credit: "M. Ellison", capturedAt: "2026-02-18", featured: true, pinned: false,
    sortIndex: 3, resourceIds: ["r1", "r2"], coverResourceId: "rc-private",
  },
  metadata: { collectionAtlas: { title: "WRONG", note: "WRONG" } },
  mediaUrls: ["https://cdn.test/a.jpg"],
  visibility: "public", author: { displayName: "M. Ellison" }, text: "cap",
});
assert("projection title wins", e1.title === "Rust bloom");
assert("projection note wins", e1.note === "Iron leaching into concrete.");
assert("section key + label", e1.sectionKey === "texture" && e1.sectionLabel === "Texture");
assert("tags trimmed + deduped case-insensitively", e1.tags.length === 2 && e1.tags[0] === "rust");
assert("sourceType mapped", e1.sourceType === "image");
assert("sourceLabel/credit/captured", e1.sourceLabel === "Own capture" && e1.credit === "M. Ellison" && e1.capturedAt === "2026-02-18");
assert("featured coerced true", e1.featured === true);
assert("sortIndex numeric", e1.sortIndex === 3);
assert("resourceIds are ids only", e1.resourceIds.length === 2 && e1.resourceIds[0] === "r1");
assert("resourceCount derived", e1.resourceCount === 2);
assert("coverResourceId carried as id", e1.coverResourceId === "rc-private");
assert("kind=image when media present", e1.kind === "image");
assert("coverUrl comes from media (no resource leak)", e1.coverUrl === "https://cdn.test/a.jpg");
assert("id/postId stringified", e1.id === "900" && e1.postId === "900");

// 2. NO signed/private resource fields ever surface on the entry.
const leakKeys = ["signedUrl", "storageKey", "bucket", "storagePath", "url"];
assert("entry never exposes signed/storage keys",
  leakKeys.every((k) => !(k in e1)) && !("coverUrl" in e1 ? false : false) && e1.coverUrl.startsWith("https://cdn.test"));
assert("coverResourceId is an id, not a URL", !/^https?:\/\//.test(String(e1.coverResourceId)));

// 3. falls back to metadata.collectionAtlas when projection absent.
const e2 = normalizeAtlasEntry({
  id: 901,
  metadata: { collectionAtlas: { kind: "entry", title: "From metadata", sectionKey: "palette", sourceType: "note" } },
  visibility: "members",
});
assert("metadata fallback title", e2.title === "From metadata");
assert("metadata fallback section", e2.sectionKey === "palette");
assert("visibility lowercased", e2.visibility === "members");

// 4. degraded generic fallback (no atlas data at all) never crashes.
const e3 = normalizeAtlasEntry({ id: 902, text: "Just a caption line\nsecond line", visibility: "public" });
assert("generic fallback title from caption first line", e3.title === "Just a caption line");
assert("generic fallback section defaults to uncategorized", e3.sectionKey === "uncategorized");
assert("generic fallback kind=note", e3.kind === "note");
assert("generic fallback empty resourceIds", e3.resourceIds.length === 0);

// 5. null / sparse input never throws.
assert("null post → null", normalizeAtlasEntry(null) === null);
assert("non-object → null", normalizeAtlasEntry("x") === null);
assert("empty object still yields stable entry", (() => { const e = normalizeAtlasEntry({ id: 1 }); return e && e.title === "Untitled entry" && e.kind === "note"; })());

// 6. kind branching for text/link/file/reference (no broken image well).
assert("kind=link", entryKind("link", []) === "link");
assert("kind=file", entryKind("file", []) === "file");
assert("kind=file for resource", entryKind("resource", []) === "file");
assert("kind=reference", entryKind("reference", []) === "reference");
assert("kind=note default", entryKind("note", []) === "note");
assert("kind=image overrides when media present", entryKind("note", ["x.jpg"]) === "image");

// 7. unknown source type normalizes to a safe default (note).
assert("unknown sourceType → note", normalizeAtlasEntry({ id: 3, collectionAtlas: { kind: "entry", title: "x", sourceType: "wat" } }).sourceType === "note");
assert("source meta covers all allowed types", ATLAS_SOURCE_TYPES.every((t) => ATLAS_SOURCE_META[t] && ATLAS_SOURCE_META[t].icon && ATLAS_SOURCE_META[t].label));

// 8. collection-level: grid refs, regions, ordering, keystone, pinned, filters, tags.
const posts = [
  { id: 1, collectionAtlas: { kind: "entry", title: "P1", sectionKey: "palette", sectionLabel: "Palette", featured: true, capturedAt: "2026-04-11", tags: ["ochre"] }, mediaUrls: ["p1.jpg"], visibility: "public" },
  { id: 2, collectionAtlas: { kind: "entry", title: "P2", sectionKey: "palette", pinned: true, capturedAt: "2026-04-14", tags: ["rule"] }, visibility: "public" },
  { id: 3, collectionAtlas: { kind: "entry", title: "T1", sectionKey: "texture", capturedAt: "2026-02-18", sourceType: "link", sourceUrl: "https://x.test", tags: ["rust"] }, visibility: "public" },
  { id: 4, collectionAtlas: { kind: "entry", title: "U1" }, visibility: "public" },
];
const entries = normalizeAtlasEntries(posts);
assert("normalizeAtlasEntries maps all", entries.length === 4);
assert("grid ref band A for first section", entries.find((e) => e.id === "1").gridRef === "A·1");
assert("grid ref increments within section", entries.find((e) => e.id === "2").gridRef === "A·2");
assert("grid ref band B for second section", entries.find((e) => e.id === "3").gridRef === "B·1");
assert("uncategorized grid band —", entries.find((e) => e.id === "4").gridRef === "—·1");

const regions = buildRegions(entries, ["Palette", "Texture", "Structures"]);
assert("regions lead with all", regions[0].key === "all" && regions[0].count === 4);
assert("preset region present even with entries", regions.some((r) => r.key === "palette"));
assert("empty preset region included (count 0)", regions.some((r) => r.key === "structures" && r.count === 0));
assert("region has color + glyph + band", regions[1].color && regions[1].glyph && regions[1].band);
assert("regionColor resolves", typeof regionColor(regions, "palette") === "string");

const sorted = sortEntries(entries);
assert("featured entry sorts first", sorted[0].id === "1");
assert("pickKeystone returns featured", pickKeystone(entries).id === "1");
assert("pinnedEntries returns only pinned", pinnedEntries(entries).length === 1 && pinnedEntries(entries)[0].id === "2");
assert("entriesInRegion filters by section", entriesInRegion(entries, "palette").length === 2);
assert("filterEntries Pinned", filterEntries(entries, { region: "all", sub: "Pinned" }).length === 1);
assert("filterEntries by tag", filterEntries(entries, { region: "all", sub: "All", tag: "rust" }).length === 1);
assert("collectTags distinct + counted", collectTags(entries).length === 3);
assert("relatedEntries same-section exclude self", relatedEntries(entries, entries.find((e) => e.id === "1")).some((r) => r.id === "2"));
assert("slugifySection", slugifySection("Field Notes!") === "field-notes");
assert("formatCaptured non-crash", typeof formatCaptured("2026-02-18") === "string");

// ── B. Source wiring (Phase 3 acceptance gates) ─────────────────────────────
const block = readIf(FE("blocks/features/collectionAtlasBlock.jsx"));
const blockPayload = readIf(FE("blocks/blockPayload.js"));
const verseJsx = readIf(FE("Verse.jsx"));
const verseNav = readIf(FE("verseNav.jsx"));
const indexHtml = readIf(resolve(__dirname, "../../rora-frontend/index.html"));

assert("CollectionAtlasBlock still registered", blockPayload.includes("collectionAtlas:") && blockPayload.includes("CollectionAtlasBlock"));
assert("collectionAtlas full-bleed allowlisted", verseJsx.includes('"collectionAtlas"'));
assert("block imports the entry adapter", block.includes("collectionAtlasEntry"));
assert("block uses normalizeAtlasEntries", block.includes("normalizeAtlasEntries"));
assert("block fetches the feed", block.includes("/verses/feed"));
assert("block lists verse.library resources", block.includes('scope_type: "verse"') || block.includes("scope_type:'verse'"));
assert("block opens resources via Resource Core access", block.includes("getResourceAccess"));
assert("block captures focusPostId at mount", block.includes("focusPostId") && block.includes("initialFocus"));
assert("block sends meta.collectionAtlas on create", block.includes("collectionAtlas") && (block.includes("/verses/aesthetic/posts/create") || block.includes("AtlasComposer")));
assert("verseNav focus guard includes collection_atlas", verseNav.includes('=== "collection_atlas"') || verseNav.includes("collection_atlas"));
assert("index.html loads Newsreader atlas font", indexHtml.includes("Newsreader"));
assert("index.html loads IBM Plex atlas fonts", indexHtml.includes("IBM+Plex+Sans") || indexHtml.includes("IBM Plex Sans"));

// Phase-3 forbidden: no new backend routes/tables/scopes/share types/resource pack.
assert("block adds no new axios POST to a non-existing atlas route", !/\/verses\/[a-z-]*atlas/i.test(block));
assert("no resource-pack registry work in block", !block.includes("resourcePackRegistry") && !block.includes("registerResourcePack"));

// ── report ──────────────────────────────────────────────────────────────────
if (failed) {
  console.error(`\ncollectionAtlasFrontendSourceContract: ${passed} passed, ${failed} FAILED`);
  console.error(failures.map((f) => `  - ${f}`).join("\n"));
  process.exit(1);
}
console.log(`collectionAtlasFrontendSourceContract: ${passed}/${passed} passed`);
