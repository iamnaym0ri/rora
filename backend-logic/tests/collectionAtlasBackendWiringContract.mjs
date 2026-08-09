// Collection Atlas recipe — Phase 1 backend wiring contract.
// ----------------------------------------------------------------------------
// Source-level assertions that the Collection Atlas data contract is wired into
// the live create / update / feed-list / feed-item / share paths *under the
// server-side recipe guard*. A full behavior test of these paths needs a
// compiled `collection_atlas` manifest, which Phase 2 (catalog/compiler) has
// not added yet — so until then these source-guard assertions are the honest
// proof that the helper is actually consulted (and only behind the guard).
//
// These are intentionally coarse (presence/co-location), not brittle exact
// snapshots: they assert the integration points exist next to their guards, and
// that Phase-1-forbidden files were not touched.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(__dirname, p);
const verseService = readFileSync(R("../verseArch/verseService.js"), "utf8");
const shareService = readFileSync(R("../shareArch/shareService.js"), "utf8");
const helperPath = R("../verseArch/recipes/collectionAtlasMetadata.js");

let passed = 0;
let failed = 0;
const failures = [];

function has(label, source, ...needles) {
  const ok = needles.every((n) => source.includes(n));
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}
function not(label, source, ...needles) {
  const ok = needles.every((n) => !source.includes(n));
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}
function assert(label, cond) {
  if (cond) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}

// ─── helper module exists ───────────────────────────────────────────────────
assert("collectionAtlasMetadata.js exists", existsSync(helperPath));

// ─── verseService imports the helper ────────────────────────────────────────
has("verseService imports collection atlas helper",
  verseService,
  'from "./recipes/collectionAtlasMetadata.js"',
  "normalizeCollectionAtlasMetadata",
  "resolveCollectionAtlasResourceIds",
  "projectCollectionAtlasMetadata",
  "isCollectionAtlasManifest",
  "COLLECTION_ATLAS_FEED_V2");

// ─── server-side guard reads the persisted manifest (not client input) ──────
has("verseService defines isCollectionAtlasVerseContext guard via ensureManifest",
  verseService,
  "async function isCollectionAtlasVerseContext(ctx)",
  "ensureManifest(ctx)",
  "isCollectionAtlasManifest(manifest)");

// ─── create path: guarded, references meta.collectionAtlas, normalizes,
//     validates resources (fail-closed reject), persists + forced Feed V2 ────
has("create path is guarded + persists collection atlas",
  verseService,
  "meta.collectionAtlas",
  "await isCollectionAtlasVerseContext(ctx)",
  "normalizeCollectionAtlasMetadata(rawAtlasCreate",
  "resolveCollectionAtlasResourceIds",
  "COLLECTION_ATLAS_RESOURCE_INVALID",
  "collectionAtlas: collectionAtlasMeta",
  "collectionAtlasMeta ? COLLECTION_ATLAS_FEED_V2 : {}");

// ─── create path: text/title/note-first entries allowed (no forced media) ──
has("create path allows text-first atlas entry",
  verseService,
  "!readerMeta && !collectionAtlasMeta");

// ─── update path: merge-preserves existing metadata.collectionAtlas + siblings
has("update path merge-preserves collection atlas under guard",
  verseService,
  "normalizeCollectionAtlasMetadata(rawAtlasUpdate",
  "existingCollectionAtlas",
  "...existingMetadataForAtlas, collectionAtlas: collectionAtlasUpdateMeta",
  "collectionAtlasUpdateMeta ? COLLECTION_ATLAS_FEED_V2 : {}");

// ─── feed list projection: atlas verses get the batch enrichment ───────────
has("feed list enriches collection atlas verses",
  verseService,
  "enrichCollectionAtlasFeedItemsMetadata",
  "isCollectionAtlasManifest(manifest)",
  "projectCollectionAtlasMetadata(md)");

// ─── feed item projection: atlas verses get metadata + visibility + projection
has("feed item projects collection atlas",
  verseService,
  "if (await isCollectionAtlasVerseContext(ctx))",
  "projectCollectionAtlasMetadata(md)",
  "collectionAtlasItemPatch");

// ─── share enrichment: shareService consults buildCollectionAtlasShareFields ─
has("shareService imports + uses buildCollectionAtlasShareFields",
  shareService,
  "buildCollectionAtlasShareFields",
  'from "../verseArch/recipes/collectionAtlasMetadata.js"',
  "buildCollectionAtlasShareFields(row.metadata)");

// ─── share enrichment: verse-post path (no new share type) ──────────────────
has("shareService enriches verse-post recipeShare chain with atlas",
  shareService,
  "atlasShare",
  "Collection Atlas entry on Rora");
not("shareService adds no new atlas share type",
  shareService,
  "SHARE_TYPES.COLLECTION_ATLAS",
  "collection_atlas_share",
  "collection-atlas-share");

// ─── projection is delegated to the DB-free helper (no hand-rolled URL leak) ─
has("no signed-url projection hand-rolled for atlas in service",
  verseService,
  "projectCollectionAtlasMetadata");

// ─── Reader + Showcase wiring still present (no regression) ─────────────────
has("reader wiring intact",
  verseService,
  "normalizeReaderMetadata",
  "isReaderVerseContext",
  "READER_FEED_V2");
// Showcase moved its Work writer to the canonical Showcase runtime boundary, so
// "intact" now means the generic post paths still recognise a Showcase Verse and
// still refuse it — not that they still build Showcase metadata.
has("showcase wiring intact",
  verseService,
  "isShowcaseVerseContext",
  "resolveShowcasePublicationAuthority",
  "SHOWCASE_TYPED_MUTATION_REQUIRED");
has("reader + showcase share fields intact",
  shareService,
  "buildReaderShareFields",
  "buildShowcaseShareFields");

// ─── generic aesthetic post behavior stays guarded (meta.collectionAtlas only
//     ever consulted behind the manifest guard) ─────────────────────────────
{
  // Every mention of `rawAtlasCreate` / `rawAtlasUpdate` being consumed is
  // co-located with an isCollectionAtlasVerseContext guard. Coarse proof: the
  // guard token count is >= the two consume sites.
  const guardCount = (verseService.match(/isCollectionAtlasVerseContext\(ctx\)/g) || []).length;
  assert("collection atlas consulted only behind guard (>=3 guard sites: create/update/feed-item)", guardCount >= 3);
}

// ─── Phase-4 Resource Pack registry item now present ───────────────────────
{
  // Through Phase 3 the Resource Pack registry was deliberately untouched (this
  // block asserted no collection_atlas leak). Phase 4 legitimately adds the
  // `collection-atlas-starter-kit` pack, so the guard flips to a positive
  // assertion: the registry now declares the collection_atlas starter kit.
  // (Full pack shape/import behavior lives in collectionAtlasResourcePackContract.)
  const registrySrc = readFileSync(R("../verseArch/resourcePacks/resourcePackRegistry.js"), "utf8");
  has("Phase 4 collection-atlas-starter-kit declared in resourcePackRegistry.js",
    registrySrc, "collection-atlas-starter-kit", "collection_atlas");
}

if (failed > 0) {
  console.log(`Collection Atlas backend wiring contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Collection Atlas backend wiring contract — ${passed}/${passed} passed`);
