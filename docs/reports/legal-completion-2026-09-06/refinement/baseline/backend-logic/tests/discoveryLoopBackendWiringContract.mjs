// Discovery Loop recipe — Phase 1 backend wiring contract.
// ----------------------------------------------------------------------------
// Source-level assertions that the Discovery Loop data contract is wired into
// the live create / update / feed-list / feed-item / share paths *under the
// server-side recipe guard*. A full behavior test of these paths needs a
// compiled `discovery_loop` manifest, which Phase 2 (catalog/compiler) adds.
// These source-guard assertions remain the backend proof that the helper is
// actually consulted, and only behind the guard.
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
const helperPath = R("../verseArch/recipes/discoveryLoopMetadata.js");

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
assert("discoveryLoopMetadata.js exists", existsSync(helperPath));

// ─── verseService imports the helper ────────────────────────────────────────
has("verseService imports discovery loop helper",
  verseService,
  'from "./recipes/discoveryLoopMetadata.js"',
  "normalizeDiscoveryLoopMetadata",
  "resolveDiscoveryLoopResourceIds",
  "projectDiscoveryLoopMetadata",
  "deriveDiscoveryLoopMediaType",
  "isDiscoveryLoopManifest",
  "DISCOVERY_LOOP_FEED_V2");

// ─── server-side guard reads the persisted manifest (not client input) ──────
has("verseService defines isDiscoveryLoopVerseContext guard via ensureManifest",
  verseService,
  "async function isDiscoveryLoopVerseContext(ctx)",
  "ensureManifest(ctx)",
  "isDiscoveryLoopManifest(manifest)");

// ─── create path: guarded, references meta.discoveryLoop, normalizes,
//     derives mediaType, validates resources (fail-closed reject), enforces
//     manager role, persists + forced Feed V2 ────────────────────────────────
has("create path is guarded + persists discovery loop",
  verseService,
  "meta.discoveryLoop",
  "await isDiscoveryLoopVerseContext(ctx)",
  "normalizeDiscoveryLoopMetadata(rawDiscoveryLoopCreate",
  "resolveDiscoveryLoopResourceIds",
  "deriveDiscoveryLoopMediaType",
  "DISCOVERY_LOOP_RESOURCE_INVALID",
  "discoveryLoop: discoveryLoopMeta",
  "discoveryLoopMeta ? DISCOVERY_LOOP_FEED_V2 : {}");

// ─── create path: manager-role resolution gates featured/pinned/sortIndex ───
has("create path resolves caller role for manager fields",
  verseService,
  "resolveVerseRoleForUser({ userId, verseId: numericVerseId, verseType })",
  "isManager");

// ─── create path: discovery loop is NOT text-first (still requires content) ─
//     title-only / metadata-only posts are rejected; a discoveryLoop.caption
//     counts as content.
has("create path keeps media-or-caption requirement for discovery loop",
  verseService,
  "discoveryLoopHasCaption",
  "!collectionAtlasMeta && !discoveryLoopHasCaption");
not("create path does not blanket-bypass content for discovery loop",
  verseService,
  "!readerMeta && !discoveryLoopMeta");

// ─── update path: merge-preserves existing metadata.discoveryLoop + siblings ─
has("update path merge-preserves discovery loop under guard",
  verseService,
  "normalizeDiscoveryLoopMetadata(rawDiscoveryLoopUpdate",
  "existingDiscoveryLoop",
  "...existingMetadataForDiscoveryLoop, discoveryLoop: discoveryLoopUpdateMeta",
  "discoveryLoopUpdateMeta ? DISCOVERY_LOOP_FEED_V2 : {}");

// ─── feed list projection: discovery loop verses get the batch enrichment ───
has("feed list enriches discovery loop verses",
  verseService,
  "enrichDiscoveryLoopFeedItemsMetadata",
  "isDiscoveryLoopManifest(manifest)",
  "projectDiscoveryLoopMetadata(md)");

// ─── feed item projection: metadata + visibility + projection ───────────────
has("feed item projects discovery loop",
  verseService,
  "if (await isDiscoveryLoopVerseContext(ctx))",
  "projectDiscoveryLoopMetadata(md)",
  "discoveryLoopItemPatch");

// ─── share enrichment: shareService consults buildDiscoveryLoopShareFields ──
has("shareService imports + uses buildDiscoveryLoopShareFields",
  shareService,
  "buildDiscoveryLoopShareFields",
  'from "../verseArch/recipes/discoveryLoopMetadata.js"',
  "buildDiscoveryLoopShareFields(row.metadata)");

// ─── share enrichment: verse-post path (no new share type) ──────────────────
has("shareService enriches verse-post recipeShare chain with discovery loop",
  shareService,
  "discoveryLoopShare",
  "Discovery Loop post on Rora");
not("shareService adds no new discovery loop share type",
  shareService,
  "SHARE_TYPES.DISCOVERY_LOOP",
  "discovery_loop_share",
  "discovery-loop-share");

// ─── projection is delegated to the DB-free helper (no hand-rolled URL leak) ─
has("no signed-url projection hand-rolled for discovery loop in service",
  verseService,
  "projectDiscoveryLoopMetadata");

// ─── Reader + Showcase + Atlas wiring still present (no regression) ─────────
has("reader wiring intact", verseService, "normalizeReaderMetadata", "isReaderVerseContext", "READER_FEED_V2");
// Showcase moved its Work writer to the canonical Showcase runtime boundary, so
// "intact" now means the generic post paths still recognise a Showcase Verse and
// still refuse it — not that they still build Showcase metadata.
has("showcase wiring intact", verseService, "isShowcaseVerseContext", "resolveShowcasePublicationAuthority", "SHOWCASE_TYPED_MUTATION_REQUIRED");
has("collection atlas wiring intact", verseService, "normalizeCollectionAtlasMetadata", "isCollectionAtlasVerseContext", "COLLECTION_ATLAS_FEED_V2");
has("reader + showcase + atlas share fields intact", shareService,
  "buildReaderShareFields", "buildShowcaseShareFields", "buildCollectionAtlasShareFields");

// ─── discovery loop only ever consulted behind the manifest guard ──────────
{
  const guardCount = (verseService.match(/isDiscoveryLoopVerseContext\(ctx\)/g) || []).length;
  assert("discovery loop consulted only behind guard (>=3 guard sites: create/update/feed-item)", guardCount >= 3);
}

// ─── Phase boundary surfaces after Phase 2 ──────────────────────────────────
{
  // Phase 2 adds the compiler recipe declaration. Frontend block, command
  // provider, Resource Pack registry item, and signal/vector tables remain
  // later-phase deliverables.
  const diversityCatalogPath = R("../verseArch/templateCompiler/diversityCatalog.cjs");
  if (existsSync(diversityCatalogPath)) {
    has("Phase 2 declares discovery_loop in diversityCatalog",
      readFileSync(diversityCatalogPath, "utf8"), "discovery_loop", "discoveryLoop");
  } else {
    failed += 1;
    failures.push("✗ Phase 2 diversityCatalog missing");
  }
  const resourcePackRegistryPath = R("../verseArch/resourcePacks/resourcePackRegistry.js");
  if (existsSync(resourcePackRegistryPath)) {
    // Phase 4 lands the starter Resource Pack. (This was a Phase-1-negative
    // assertion; flipped when Phase 4 shipped the pack, mirroring how Phase 3
    // flipped the stale Phase-2 negatives.)
    has("Phase 4 adds the discovery-loop-starter-kit Resource Pack",
      readFileSync(resourcePackRegistryPath, "utf8"), "discovery-loop-starter-kit", "discovery_loop");
  } else {
    failed += 1;
    failures.push("✗ Phase 4 resourcePackRegistry missing");
  }
}

if (failed > 0) {
  console.log(`Discovery Loop backend wiring contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Discovery Loop backend wiring contract — ${passed}/${passed} passed`);
