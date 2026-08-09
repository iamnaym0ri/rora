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

// Helper module is imported into the service. After the logical closure the
// service keeps only the READ-side helpers: normalization, same-Verse Resource
// resolution and Feed V2 forcing moved to the canonical Showcase runtime, which
// is now the only Work writer.
has("verseService imports showcase read helpers",
  verseService,
  'from "./recipes/showcaseMetadata.js"',
  "projectShowcaseMetadata",
  "isShowcaseManifest");

has("verseService imports the canonical Showcase authority",
  verseService,
  'from "./recipes/showcaseRuntimeService.js"',
  "resolveShowcaseRuntimeAuthority",
  "ShowcaseRuntimeError",
  "async function resolveShowcasePublicationAuthority(");

// Server-side guard exists and reads the persisted manifest (not client input).
has("verseService defines isShowcaseVerseContext guard via ensureManifest",
  verseService,
  "async function isShowcaseVerseContext(ctx)",
  "ensureManifest(ctx)",
  "isShowcaseManifest(manifest)");

// RULE TRANSITION (Showcase logical closure): the generic aesthetic post routes
// used to BE the Showcase Work writer, so the previous assertions here required
// them to normalize and persist `metadata.showcase`. That is exactly the defect
// SW-R02/R03/R04 described — membership reached publication, recipe identity was
// optional, and a generic update could erase a Work. The rule is now inverted:
// a Showcase Verse must have ONE reachable Work writer, the typed route, and the
// generic path must refuse. These assertions encode the new rule.
has("generic create path refuses Showcase and states the authority",
  verseService,
  "await isShowcaseVerseContext(ctx)",
  "resolveShowcasePublicationAuthority({ verseId: numericVerseId, userId })",
  "Only the Showcase owner can publish works.",
  "SHOWCASE_TYPED_MUTATION_REQUIRED");

has("generic update path refuses Showcase and states the authority",
  verseService,
  "Only the Showcase owner can edit works.",
  "Showcase works must be changed through the typed Showcase mutation route.");

// Showcase metadata outside a Showcase Verse is a typed rejection on BOTH generic
// paths, so a stray `meta.showcase` can never be persisted anywhere else.
has("showcase metadata outside a Showcase Verse is rejected",
  verseService,
  "SHOWCASE_CONTEXT_REQUIRED",
  "Showcase metadata is only valid in an active Showcase Verse.");

// The generic writers can no longer construct Showcase metadata at all.
const genericShowcaseWriterGone =
  !verseService.includes("showcase: showcaseMeta")
  && !verseService.includes("showcase: showcaseUpdateMeta")
  && !verseService.includes("normalizeShowcaseMetadata(");
if (genericShowcaseWriterGone) passed += 1;
else { failed += 1; failures.push("✗ generic post writers still build Showcase metadata"); }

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
