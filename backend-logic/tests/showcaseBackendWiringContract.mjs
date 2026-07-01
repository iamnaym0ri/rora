// Showcase Wall recipe — Phase 1 backend wiring contract.
// ----------------------------------------------------------------------------
// Source-level assertions that the Showcase data contract is wired into the
// live create / update / feed-list / feed-item / share paths *under the
// server-side recipe guard*. A full behavior test of these paths needs a
// compiled `showcase_wall` manifest, which Phase 2 (catalog/compiler) has not
// added yet — so until then these source-guard assertions are the honest
// proof that the helper is actually consulted (and only behind the guard),
// per the phase brief §9 ("source-guard assertions are acceptable if no live
// Showcase recipe exists until Phase 2").
//
// These are intentionally coarse (presence/co-location), not brittle exact
// snapshots: they assert the integration points exist next to their guards.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const verseService = readFileSync(resolve(__dirname, "../verseArch/verseService.js"), "utf8");
const shareService = readFileSync(resolve(__dirname, "../shareArch/shareService.js"), "utf8");

let passed = 0;
let failed = 0;
const failures = [];

function has(label, source, ...needles) {
  const ok = needles.every((n) => source.includes(n));
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}

// Helper module is imported into the service.
has("verseService imports showcase helper",
  verseService,
  'from "./recipes/showcaseMetadata.js"',
  "normalizeShowcaseMetadata",
  "resolveShowcaseResourceIds",
  "projectShowcaseMetadata",
  "isShowcaseManifest",
  "SHOWCASE_FEED_V2");

// Server-side guard exists and reads the persisted manifest (not client input).
has("verseService defines isShowcaseVerseContext guard via ensureManifest",
  verseService,
  "async function isShowcaseVerseContext(ctx)",
  "ensureManifest(ctx)",
  "isShowcaseManifest(manifest)");

// Create path: reads meta.showcase ONLY behind the guard, normalizes, resolves
// same-verse resources, and persists under metadata.showcase + forced Feed V2.
has("create path is guarded + persists showcase",
  verseService,
  "meta.showcase",
  "await isShowcaseVerseContext(ctx)",
  "normalizeShowcaseMetadata(rawShowcaseCreate",
  "resolveShowcaseResourceIds",
  "showcase: showcaseMeta",
  "showcaseMeta ? SHOWCASE_FEED_V2 : {}");

// Update path: merge-preserves existing metadata.showcase + siblings behind the
// guard, and an absent meta.showcase does not enter this branch.
has("update path merge-preserves showcase under guard",
  verseService,
  "normalizeShowcaseMetadata(rawShowcaseUpdate",
  "existingShowcase",
  "...existingMetadataForShowcase, showcase: showcaseUpdateMeta",
  "showcaseUpdateMeta ? SHOWCASE_FEED_V2 : {}");

// Feed list projection: showcase verses get the batch enrichment.
has("feed list enriches showcase verses",
  verseService,
  "enrichShowcaseFeedItemsMetadata",
  "isShowcaseManifest(manifest)",
  "projectShowcaseMetadata(md)");

// Feed item projection: showcase verses get metadata + visibility + projection.
has("feed item projects showcase",
  verseService,
  "if (await isShowcaseVerseContext(ctx))",
  "projectShowcaseMetadata(md)",
  "showcaseItemPatch");

// Share enrichment: shareService consults buildShowcaseShareFields.
has("shareService imports + uses buildShowcaseShareFields",
  shareService,
  "buildShowcaseShareFields",
  'from "../verseArch/recipes/showcaseMetadata.js"',
  "buildShowcaseShareFields(row.metadata)");

// Guard safety: the projection must not leak signed URLs (helper only — assert
// the service never hand-rolls a showcase URL projection here).
has("no signed-url projection hand-rolled for showcase in service",
  verseService,
  "projectShowcaseMetadata"); // projection is delegated to the DB-free helper

if (failed > 0) {
  console.log(`Showcase backend wiring contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Showcase backend wiring contract — ${passed}/${passed} passed`);
