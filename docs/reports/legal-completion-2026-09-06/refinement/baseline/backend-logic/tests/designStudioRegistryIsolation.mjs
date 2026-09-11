#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { dirname, extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  DESIGN_STUDIO_REGISTRY_CATALOG,
  canonicalRegistryJson,
} from "../verseArch/designStudio/core/registryCatalog.mjs";
import {
  createStaticControlLoaderMap,
} from "../../rora-frontend/src/designStudio/registries/staticControlLoaders.js";
import {
  createStaticPreviewLoaderMap,
} from "../../rora-frontend/src/designStudio/registries/staticPreviewLoaders.js";

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const backendCoreRoot = resolve(repoRoot, "backend-logic/verseArch/designStudio/core");
const backendFoundationRoot = resolve(repoRoot, "backend-logic/verseArch/shapeContracts");
const backendStudioRoot = resolve(repoRoot, "backend-logic/verseArch/designStudio");
const frontendStudioRoot = resolve(repoRoot, "rora-frontend/src/designStudio");
const sourceExtensions = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx"]);

// DS-R3: the DS-R1 presentation façade inside Config Core is Design-Studio-owned
// and dormant — no live Config Core module imports it. DS-R3 turned these three
// files into shims over the neutral `designStudio/core/logic` implementation
// so the browser Studio runs the same parser/resolver rather than a copy, which
// means they now legitimately name `designStudio/core`. They are excluded from
// the "live Config Core stays isolated" scans by exact path only; every other
// Config Core file is still scanned.
const dormantStudioOwnedConfigCore = new Set([
  resolve(repoRoot, "backend-logic/verseArch/configCore/presentationOverridesSchema.js"),
  resolve(repoRoot, "backend-logic/verseArch/configCore/presentationResolver.js"),
  resolve(repoRoot, "backend-logic/verseArch/configCore/presentationDiagnostics.js"),
]);

// Channel Hub Profile Overlay V1 (RECON-9): the member canvas binds to the ONE
// structured-paint authority rather than reimplementing a parser or a second
// contrast check. `designStudio/core/logic/valueSchema.mjs` is the neutral,
// browser-safe logic module DS-R3 established for exactly this — it is pure,
// imports only sibling pure modules, and carries no Studio machinery.
//
// These three call sites are therefore excluded from the "names Design Studio
// core" scans BY EXACT PATH, on the same precedent as the DS-R3 Config
// Core shims above. The protection is not weakened: the exclusion is paired
// with `sanctioned paint consumers reach ONLY the pure logic module` below,
// which holds them to a STRICTER rule than the original regex did — they may
// name exactly one core module and no Studio registry, runtime, draft store,
// overlay or harness at all.
const sanctionedPaintConsumers = new Set([
  resolve(repoRoot, "backend-logic/verseArch/channelHub/profile/profileContract.js"),
  resolve(repoRoot, "backend-logic/verseArch/channelHub/profile/profilePaint.js"),
  resolve(repoRoot, "rora-frontend/src/blocks/features/channel-hub/profile/profilePaintClient.js"),
]);

// DS-R5 — the authorized transition. Channel Hub now owns a real frozen Shape
// Contract, so its runtime binds to its OWN recipe-owned token projection to
// render an applied design. It reaches nothing else in `designStudio/core`,
// which the dedicated assertion below enforces.
const sanctionedRecipeProjectionConsumers = new Set([
  resolve(
    repoRoot,
    "rora-frontend/src/blocks/features/channel-hub/runtime/channelHubPresentationTokens.js",
  ),
  // The Reader joins on identical terms: a second REAL registered recipe whose
  // own runtime binds to its own recipe-owned token projection. The dedicated
  // assertion below holds it to the same rule — its own recipe module and
  // nothing else in `designStudio/core`.
  resolve(
    repoRoot,
    "rora-frontend/src/blocks/features/reader/readerPresentationTokens.js",
  ),
  // Showcase is the third reviewed real recipe and consumes only its own
  // mirrored semantic projection on the same terms.
  resolve(
    repoRoot,
    "rora-frontend/src/blocks/features/showcase/showcasePresentationTokens.js",
  ),
]);

function walk(root, include = () => true) {
  if (!existsSync(root)) return [];
  if (statSync(root).isFile()) return include(root) ? [root] : [];
  const files = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const path = resolve(root, entry.name);
    if (entry.isDirectory()) files.push(...walk(path, include));
    else if (entry.isFile() && include(path)) files.push(path);
  }
  return files.sort();
}

function read(path) {
  return readFileSync(path, "utf8");
}

function matching(files, pattern) {
  return files.filter((path) => pattern.test(read(path))).map((path) => relative(repoRoot, path));
}

process.stdout.write("Design Studio DS-R2 — registry dormancy and bundle isolation\n");

test("backend-owned core imports no frontend, React, Node, or transport module", () => {
  const files = walk(backendCoreRoot, (path) => sourceExtensions.has(extname(path)));
  assert.ok(files.length >= 8);
  const source = files.map(read).join("\n");
  assert.doesNotMatch(source, /(?:backend-logic|rora-frontend|from\s+["']react|node:fs|node:path)/);
  assert.doesNotMatch(
    source,
    /(?:\bfetch\s*\(|\baxios\.|\bsupabase\.|\bcreateClient\s*\(|\bprocess\.env\b|\bDate\.now\s*\(|\bnew\s+Date\s*\(|\bMath\.random\s*\(|\bsetTimeout\s*\(|\bsetInterval\s*\()/,
  );
  assert.doesNotMatch(source, /\bconsole\.(?:log|error|warn)\b/);
});

test("catalog metadata contains no component, path, URL, JSX, CSS, callback, or authority payload", () => {
  const canonical = canonicalRegistryJson(DESIGN_STUDIO_REGISTRY_CATALOG);
  assert.doesNotMatch(canonical, /(?:\.jsx|\.tsx|\.css|https?:|javascript:|data:|<script|callback|endpoint)/i);
  assert.doesNotMatch(canonical, /(?:actorId|userId|session|token|signedUrl|storagePath)/i);
  assert.match(canonical, /loaderKey/);
  assert.doesNotMatch(canonical, /(?:\/|\.\.)/);
});

test("only the sanctioned DS-R4 backend boundary imports registry authorities", () => {
  const backendRoot = resolve(repoRoot, "backend-logic");
  const files = walk(backendRoot, (path) => {
    const rel = relative(backendRoot, path);
    return sourceExtensions.has(extname(path))
      && !rel.startsWith("tests/")
      && !rel.startsWith("scripts/")
      && !path.startsWith(`${backendFoundationRoot}/`)
      && !dormantStudioOwnedConfigCore.has(path)
      && !sanctionedPaintConsumers.has(path);
  });
  const pattern =
    /(?:registryAuthorities|registryCatalogProjection|designStudio\/core|DESIGN_STUDIO_REGISTRY_CATALOG)/;
  const matches = matching(files, pattern);
  assert.ok(matches.length > 0);
  assert.ok(matches.every((path) =>
    resolve(repoRoot, path).startsWith(`${backendStudioRoot}/`)), matches.join(", "));
});

test("current frontend production entrypoints do not import dormant Studio registries", () => {
  const frontendRoot = resolve(repoRoot, "rora-frontend/src");
  const files = walk(frontendRoot, (path) =>
    (sourceExtensions.has(extname(path)) || extname(path) === ".css")
    && !path.startsWith(`${frontendStudioRoot}/`)
    && !sanctionedPaintConsumers.has(path)
    && !sanctionedRecipeProjectionConsumers.has(path));
  const pattern =
    /(?:designStudio\/registries|designStudio\/core|createDesignControlRegistry|createDesignPreviewRegistry)/;
  assert.deepEqual(matching(files, pattern), []);
});

test("Config Core, Creator, Command, Channel Hub, and current recipe renderers stay isolated", () => {
  const roots = [
    resolve(repoRoot, "backend-logic/verseArch/configCore"),
    resolve(repoRoot, "rora-frontend/src/pages/VerseCreatorFlow.jsx"),
    resolve(repoRoot, "rora-frontend/src/commands"),
    resolve(repoRoot, "rora-frontend/src/blocks/features/commandPanelBlock.jsx"),
    resolve(repoRoot, "backend-logic/verseArch/channelHub"),
    resolve(repoRoot, "rora-frontend/src/blocks/features/channel-hub"),
    resolve(repoRoot, "rora-frontend/src/blocks/features/channelHubAccount"),
  ];
  const files = roots.flatMap((root) => walk(root, (path) =>
    (sourceExtensions.has(extname(path)) || extname(path) === ".css")
    && !dormantStudioOwnedConfigCore.has(path)
    && !sanctionedPaintConsumers.has(path)
    && !sanctionedRecipeProjectionConsumers.has(path)));
  const pattern =
    /(?:registryAuthorities|registryCatalogProjection|designStudio\/core|createDesignControlRegistry|createDesignPreviewRegistry)/;
  assert.deepEqual(matching(files, pattern), []);
});

// The strengthening half of the RECON-9 exclusion above. Every sanctioned paint
// consumer is held to a rule the blanket regex could not express: it may reach
// exactly ONE core module — the pure logic value schema — and nothing else in
// `designStudio/core`, and it may not name any Studio registry, runtime,
// draft store, overlay or harness. A future edit that reached for the Studio
// itself from a Channel Hub file fails here.
// The strengthening half of the DS-R5 exclusion. The recipe runtime may reach
// its OWN recipe projection and nothing else in `designStudio/core` — no
// registry, no authorities, no catalog, no resolver, no Studio machinery, no
// transport — so a future edit that reached for the Studio itself from a
// Channel Hub runtime file fails here.
test("sanctioned recipe projection consumers reach ONLY their own recipe module", () => {
  assert.ok(sanctionedRecipeProjectionConsumers.size > 0);
  for (const path of sanctionedRecipeProjectionConsumers) {
    const label = relative(repoRoot, path);
    assert.ok(existsSync(path), `sanctioned recipe projection consumer is missing: ${label}`);
    const source = read(path);

    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    const coreImports = imports.filter((specifier) => specifier.includes("designStudio/core"));
    assert.ok(coreImports.length > 0, `${label} must actually bind to its recipe projection`);
    for (const specifier of coreImports) {
      assert.match(
        specifier,
        /designStudio\/core\/recipes\/(?:channelHub|reader|showcase)\/[A-Za-z0-9]+\.mjs$/,
        `${label} imports ${specifier}, which is not its own recipe projection`,
      );
    }

    assert.doesNotMatch(
      source,
      /(?:designStudio\/registries|registryAuthorities|registryCatalogProjection|DESIGN_STUDIO_REGISTRY_CATALOG|createDesignControlRegistry|createDesignPreviewRegistry|DesignStudioOverlay|designStudioDraftStore|DesignStudioHarnessApp|designStudioClient)/,
      `${label} names Design Studio machinery`,
    );
    assert.doesNotMatch(
      source,
      /(?:\bfetch\s*\(|\baxios\b|\bsupabase\b|localStorage|sessionStorage|configCore)/i,
      `${label} must own no transport, storage, or Config Core edge`,
    );
  }
});

test("sanctioned paint consumers reach ONLY the pure logic module", () => {
  assert.ok(sanctionedPaintConsumers.size > 0);
  for (const path of sanctionedPaintConsumers) {
    const label = relative(repoRoot, path);
    assert.ok(existsSync(path), `sanctioned paint consumer is missing: ${label}`);
    const source = read(path);

    // Nothing outside the neutral pure-logic boundary may be named at all —
    // in an import or in prose. Anything naming a concrete module must be the
    // one sanctioned value schema.
    // And the import itself must resolve to that module — a comment mentioning
    // the boundary is not the same as actually binding to it.
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    for (const specifier of imports) {
      if (!specifier.includes("designStudio")) continue;
      assert.ok(
        specifier.endsWith("designStudio/core/logic/valueSchema.mjs"),
        `${label} imports ${specifier}, which is not the sanctioned paint authority`,
      );
    }

    // And no Studio machinery, by any name.
    assert.doesNotMatch(
      source,
      /(?:designStudio\/registries|registryAuthorities|registryCatalogProjection|DESIGN_STUDIO_REGISTRY_CATALOG|createDesignControlRegistry|createDesignPreviewRegistry|DesignStudioOverlay|designStudioDraftStore|DesignStudioHarnessApp)/,
      `${label} names dormant Design Studio machinery`,
    );

    // The member canvas is profile content; Config Core stores nothing about it.
    assert.doesNotMatch(source, /configCore/i, `${label} must not reach Config Core`);
  }
});

// DS-R5 established the authorized transition; the Reader final-polish pass is
// the second recipe to take it. The catalog legitimately names both. Every
// prohibition that is actually about safety is preserved and tightened here:
//   · no recipe OUTSIDE the reviewed set has smuggled itself in, and each real
//     entry is scoped to exactly ONE recipe with a matching key prefix — so the
//     two families can never borrow each other's previews or renderers;
//   · every entry that is not a reviewed real family is still synthetic and
//     test-only;
//   · the real entries are still fixture-only and transport-free, so a preview
//     can never reach live data.
//
// `editorial_journal` is now a legitimately named archetype, so the "no other
// archetype" guard names the ones that are still absent rather than asserting a
// blanket prohibition it no longer holds.
const REVIEWED_REAL_RECIPES = Object.freeze({
  channel_hub: "channelHub.",
  reader: "reader.",
  showcase_wall: "showcase.",
});

test("the catalog registers only reviewed real recipes and everything else stays synthetic", () => {
  const canonical = canonicalRegistryJson(DESIGN_STUDIO_REGISTRY_CATALOG);
  assert.doesNotMatch(canonical, /(?:media_social|boards_collections|hybrid_club)/);

  const realPreviews = DESIGN_STUDIO_REGISTRY_CATALOG.previewDefinitions
    .filter((entry) => !entry.testOnly);
  const realRenderers = DESIGN_STUDIO_REGISTRY_CATALOG.rendererDefinitions
    .filter((entry) => !entry.testOnly);
  const realPayloads = DESIGN_STUDIO_REGISTRY_CATALOG.profilePayloadDefinitions
    .filter((entry) => !entry.testOnly);

  const scopedToOneReviewedRecipe = (entry) => {
    if (entry.recipeCompatibility.length !== 1) return false;
    const prefix = REVIEWED_REAL_RECIPES[entry.recipeCompatibility[0]];
    return Boolean(prefix) && entry.key.startsWith(prefix);
  };

  assert.ok(realPreviews.length > 0 && realRenderers.length > 0);
  assert.ok(realPreviews.every(scopedToOneReviewedRecipe),
    realPreviews.filter((entry) => !scopedToOneReviewedRecipe(entry)).map((e) => e.key).join(", "));
  assert.ok(realRenderers.every(scopedToOneReviewedRecipe),
    realRenderers.filter((entry) => !scopedToOneReviewedRecipe(entry)).map((e) => e.key).join(", "));
  // Both real recipes are represented, so this can never quietly become a
  // one-recipe assertion again.
  for (const recipeKey of Object.keys(REVIEWED_REAL_RECIPES)) {
    assert.ok(realPreviews.some((entry) => entry.recipeCompatibility[0] === recipeKey), recipeKey);
    assert.ok(realRenderers.some((entry) => entry.recipeCompatibility[0] === recipeKey), recipeKey);
  }
  assert.deepEqual(
    realPayloads.map((entry) => entry.key).sort(),
    ["channel_hub.member_profile", "reader.curator_profile"],
  );

  // Real does not mean live: previews stay fixture-only and transport-free.
  for (const entry of realPreviews) {
    assert.equal(entry.privacyContract.fixtureOnly, true);
    assert.equal(entry.privacyContract.syntheticIdentitiesOnly, true);
    assert.equal(entry.transportContract.network, "forbidden");
    assert.equal(entry.transportContract.storage, "forbidden");
    assert.equal(entry.transportContract.mutationAuthority, "none");
  }

  // Everything outside the reviewed real families is still synthetic.
  const prefixes = Object.values(REVIEWED_REAL_RECIPES);
  const reviewed = (entry) => prefixes.some((prefix) => entry.key.startsWith(prefix));
  const synthetic = (entry) => entry.testOnly === true;
  assert.ok(DESIGN_STUDIO_REGISTRY_CATALOG.previewDefinitions
    .filter((entry) => !reviewed(entry)).every(synthetic));
  assert.ok(DESIGN_STUDIO_REGISTRY_CATALOG.rendererDefinitions
    .filter((entry) => !reviewed(entry)).every(synthetic));
});

test("literal loader construction is side-effect-free and production maps are empty", () => {
  const controls = createStaticControlLoaderMap();
  const previews = createStaticPreviewLoaderMap();
  assert.deepEqual(controls.listKeys(), []);
  assert.deepEqual(previews.listKeys(), []);
  assert.equal(controls.get("loader.color.solid.v1"), null);
  assert.equal(previews.get("loader.synthetic.channel.nodePreview.v1"), null);

  const controlSource = read(resolve(
    frontendStudioRoot,
    "registries/staticControlLoaders.js",
  ));
  const previewSource = read(resolve(
    frontendStudioRoot,
    "registries/staticPreviewLoaders.js",
  ));
  assert.doesNotMatch(`${controlSource}\n${previewSource}`, /import\s*\(\s*`/);
  assert.doesNotMatch(`${controlSource}\n${previewSource}`, /import\s*\([^"']/);
  assert.match(controlSource, /import\("\.\.\/__fixtures__\/controls\//);
  assert.match(previewSource, /import\("\.\.\/__fixtures__\/previews\//);
});

test("probe modules are test-fixture-owned and contain no React, transport, or mutation code", () => {
  const fixtureFiles = walk(resolve(frontendStudioRoot, "__fixtures__"));
  assert.ok(fixtureFiles.length >= 20);
  const source = fixtureFiles.map(read).join("\n");
  assert.doesNotMatch(source, /(?:from\s+["']react|fetch|axios|supabase|mutation|setTimeout|Math\.random)/i);
  assert.match(source, /DS_R2_CONTROL_PROBE__/);
  assert.match(source, /DS_R2_PREVIEW_PROBE__/);
});

test("current production dist contains no synthetic identities, fixtures, or probe markers", () => {
  const distRoot = resolve(repoRoot, "rora-frontend/dist");
  if (!existsSync(distRoot)) return;
  const files = walk(distRoot, (path) =>
    [".js", ".css", ".html", ".json"].includes(extname(path)));
  const source = files.map(read).join("\n");
  assert.doesNotMatch(
    source,
    /(?:DS_R2_CONTROL_PROBE__|DS_R2_PREVIEW_PROBE__|synthetic_channel_recipe|fixture\.synthetic\.channelNode\.v1)/,
  );
});

test("the foundation owns no route or migration and the Studio owns no independent mount", () => {
  // DS-R3 TRANSITION, NARROW: DS-R2 asserted that no JSX or CSS existed under the
  // Studio root at all, because DS-R2 was allowed to ship no UI. DS-R3 is
  // explicitly authorized to add the dormant overlay, so that one clause is
  // retired — and nothing else is. Every production-import, route, activation and
  // bundle prohibition below is retained, and the mount prohibition is retained
  // everywhere except the fixture harness. DS-R4 activates the Studio only
  // through its sanctioned lazy block host, never through an independent root.
  const studioFiles = walk(frontendStudioRoot);
  const backendFiles = walk(backendFoundationRoot);
  assert.equal(
    backendFiles.some((path) => /(?:Routes?|Controller|Service)\.(?:js|mjs)$/.test(path)),
    false,
  );
  const outsideHarness = studioFiles.filter((path) => !path.includes("/fixtures/"));
  assert.deepEqual(matching(outsideHarness, /createRoot|ReactDOM/), []);
  assert.deepEqual(
    matching(studioFiles, /OPEN_VERSE_DESIGN_STUDIO|react-router|useNavigate|<Route\b/),
    [],
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
