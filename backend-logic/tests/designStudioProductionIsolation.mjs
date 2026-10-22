#!/usr/bin/env node

// Variant Layer — Design Studio DS-R4 — lazy production isolation and anti-hardcoding.
//
// DS-R3 source exists but is presentation-inactive. Two families of proof live
// here, both static because both are properties of the *source graph*:
//
//   1. isolation — no production entry imports the Studio, no route or mount
//      exists, the harness page is not a build input, and no fixture marker,
//      synthetic identity or Studio chunk reaches `dist`;
//   2. anti-hardcoding — the generic shell contains no recipe key, no official
//      preset name, no surface name and no property key. Those words live only
//      in contract fixtures and recipe-owned preview wrappers.

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
const frontendRoot = resolve(repoRoot, "rora-frontend");
const studioRoot = resolve(frontendRoot, "src/designStudio");
const sourceExtensions = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx"]);

function walk(root, include = () => true) {
  if (!existsSync(root)) return [];
  if (statSync(root).isFile()) return include(root) ? [root] : [];
  const files = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
    const path = resolve(root, entry.name);
    if (entry.isDirectory()) files.push(...walk(path, include));
    else if (entry.isFile() && include(path)) files.push(path);
  }
  return files.sort();
}

const read = (path) => readFileSync(path, "utf8");
const rel = (path) => relative(repoRoot, path);

// Files that are allowed to name a recipe: contract fixtures, copy dictionaries,
// recipe-owned previews and the tests that assert on them.
const RECIPE_OWNED = [
  // Browser-safe core modules were formerly outside the frontend tree. They
  // carry contracts, catalogs, fixtures, and deterministic helpers rather than
  // generic shell UI, so keep the existing anti-hardcoding boundary explicit
  // after moving them under the frontend service root.
  resolve(studioRoot, "core"),
  resolve(studioRoot, "previews"),
  resolve(studioRoot, "fixtures"),
  resolve(studioRoot, "__tests__"),
  resolve(studioRoot, "__fixtures__"),
  resolve(studioRoot, "registries/staticPreviewLoaders.js"),
  resolve(studioRoot, "registries/staticControlLoaders.js"),
  resolve(studioRoot, "registries/studioPreviewLoaders.js"),
  resolve(studioRoot, "registries/studioFixturePreviewLoaders.js"),
  // DS-R5 — recipe copy and render vocabulary. A Shape Contract carries stable
  // keys, never prose, and a typography control cannot invent which CSS stack a
  // font key means, so both live beside the literal loader maps rather than in
  // the generic shell. It is looked up by recipe key; the shell names nothing.
  resolve(studioRoot, "registries/studioRecipeCopy.js"),
];

function isRecipeOwned(path) {
  return RECIPE_OWNED.some((root) => path === root || path.startsWith(`${root}/`));
}

process.stdout.write("Design Studio DS-R4 — production isolation and anti-hardcoding\n");

// ── Isolation ───────────────────────────────────────────────────────────────

// Channel Hub Profile Overlay V1 (RECON-9): the member canvas is gated by the
// ONE structured-paint authority. `designStudio/core/logic/valueSchema.mjs`
// is the neutral browser-safe logic module — pure, no Studio machinery — so a
// recipe surface may bind to it as a library rather than reimplementing a
// parser or a second contrast check.
//
// It is named here explicitly rather than pattern-excluded, and the assertions
// below still hold it to the full Studio-machinery prohibition. Adding a file
// to this list is a deliberate, reviewable act.
const SANCTIONED_PAINT_CONSUMERS = [
  "rora-frontend/src/blocks/features/channel-hub/profile/profilePaintClient.js",
];

// DS-R5 — the authorized transition. Channel Hub now has a real frozen Shape
// Contract, so the recipe's OWN runtime may bind to its own recipe-owned token
// projection in order to render an applied design. This is the only such
// consumer, it is recipe-owned code under the recipe's own runtime directory,
// and the assertions below still hold it to the complete Studio-machinery
// prohibition: it may not reach the overlay, the registries, the draft store,
// the Command intent, or any transport.
const SANCTIONED_RUNTIME_PROJECTION_CONSUMERS = [
  "rora-frontend/src/blocks/features/channel-hub/runtime/channelHubPresentationTokens.js",
  // The Reader's own equivalent, added on exactly the same terms: recipe-owned
  // code under the recipe's own directory, binding to its own recipe-owned
  // token projection so a bound archive can render an applied design. It may
  // not reach the overlay, the registries, the draft store, the Command intent,
  // or any transport, and the assertions below still prove all of that.
  "rora-frontend/src/blocks/features/reader/readerPresentationTokens.js",
  // Showcase consumes only its mirrored recipe-owned semantic projector. Like
  // the other real recipes it carries no Studio shell, transport or storage.
  "rora-frontend/src/blocks/features/showcase/showcasePresentationTokens.js",
];

// The Suspense fallback for the lazy Studio chunk. It is matched by the name
// pattern below because it NAMES the Studio in its own documentation — but it
// is the one file here that must import absolutely nothing from the Studio
// tree, since it exists to be on screen while that tree is still downloading.
// Listing it is therefore not a relaxation: the assertion attached to it is
// strictly stronger than the pattern it is exempted from.
const SANCTIONED_BOOT_FRAME = [
  "rora-frontend/src/blocks/features/designStudioBootFrame.jsx",
];

// A runtime projection consumer may reach its OWN recipe's projection and no
// other. The check is per-recipe rather than a single hardcoded directory, so
// adding a second bound recipe cannot accidentally let either one read the
// other's token vocabulary.
const RECIPE_DIRECTORY_BY_CONSUMER = Object.freeze({
  "rora-frontend/src/blocks/features/channel-hub/runtime/channelHubPresentationTokens.js": "channelHub",
  "rora-frontend/src/blocks/features/reader/readerPresentationTokens.js": "reader",
  "rora-frontend/src/blocks/features/showcase/showcasePresentationTokens.js": "showcase",
});

function recipeDirectoryFor(path) {
  const directory = RECIPE_DIRECTORY_BY_CONSUMER[path];
  if (!directory) throw new Error(`unregistered runtime projection consumer: ${path}`);
  return directory;
}

test("one sanctioned production host imports the lazy Studio and nothing imports its harness", () => {
  const files = walk(resolve(frontendRoot, "src"), (path) =>
    (sourceExtensions.has(extname(path)) || extname(path) === ".css")
    && !path.startsWith(`${studioRoot}/`));
  const pattern = /(?:designStudio\/|DesignStudioOverlay|DesignStudioHarnessApp|designStudioDraftStore|createDesignControlRegistry|createDesignPreviewRegistry)/;
  const matches = files.filter((path) => pattern.test(read(path))).map(rel);
  assert.deepEqual(matches, [
    ...SANCTIONED_PAINT_CONSUMERS,
    ...SANCTIONED_RUNTIME_PROJECTION_CONSUMERS,
    ...SANCTIONED_BOOT_FRAME,
    "rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx",
  ].sort());

  // The boot frame is inert by construction, and this is the assertion that
  // makes that a guarantee rather than an intention: it may not import from the
  // Studio tree at all. A single static import there would pull the chunk it
  // exists to cover into the main bundle, and there would be nothing left to
  // load — the fallback would never render, and the main bundle would grow by
  // the whole Studio.
  for (const path of SANCTIONED_BOOT_FRAME) {
    const source = read(resolve(repoRoot, path));
    assert.doesNotMatch(
      source,
      /from\s+["'][^"']*designStudio\//,
      `${path} must not import from the Studio tree`,
    );
    assert.doesNotMatch(
      source,
      /(?:DesignStudioOverlay|designStudioDraftStore|createDesignControlRegistry|createDesignPreviewRegistry|OPEN_DESIGN_STUDIO)/,
      `${path} must carry no Studio machinery`,
    );
  }
  assert.doesNotMatch(
    read(resolve(repoRoot, "rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx")),
    /DesignStudioHarnessApp|fixtures\//,
  );
  // The paint consumers carry NO Studio machinery — only the pure gate.
  for (const path of SANCTIONED_PAINT_CONSUMERS) {
    const source = read(resolve(repoRoot, path));
    assert.doesNotMatch(
      source,
      /(?:DesignStudioOverlay|DesignStudioHarnessApp|designStudioDraftStore|designStudio\/registries|createDesignControlRegistry|createDesignPreviewRegistry|OPEN_DESIGN_STUDIO)/,
      `${path} must not reach Design Studio machinery`,
    );
    assert.match(source, /designStudio\/core\/logic\/valueSchema\.mjs/, `${path} must bind to the one paint authority`);
  }
  // The runtime projection consumer binds to its OWN recipe's token projection
  // and to nothing else in the Studio.
  for (const path of SANCTIONED_RUNTIME_PROJECTION_CONSUMERS) {
    const source = read(resolve(repoRoot, path));
    assert.doesNotMatch(
      source,
      /(?:DesignStudioOverlay|DesignStudioHarnessApp|designStudioDraftStore|designStudio\/registries|createDesignControlRegistry|createDesignPreviewRegistry|OPEN_DESIGN_STUDIO|designStudioClient)/,
      `${path} must not reach Design Studio machinery`,
    );
    assert.doesNotMatch(
      source,
      /\baxios\b|\bsupabase\b|\bfetch\s*\(|localStorage|sessionStorage/,
      `${path} must own no transport or storage`,
    );
    const coreReferences = source.match(/designStudio\/core\/[A-Za-z0-9/._-]+/g) || [];
    assert.ok(
      coreReferences.length > 0
      && coreReferences.every((reference) =>
        reference.startsWith(`designStudio/core/recipes/${recipeDirectoryFor(path)}/`)),
      `${path} may only reach its own recipe's projection`,
    );
  }
});

test("only the sanctioned Command/runtime host exposes the Studio; Creator remains isolated", () => {
  const roots = [
    resolve(frontendRoot, "src/pages"),
    resolve(frontendRoot, "src/commands"),
    resolve(frontendRoot, "src/blocks"),
    resolve(frontendRoot, "src/verses"),
  ];
  const files = roots.flatMap((root) => walk(root, (path) =>
    (sourceExtensions.has(extname(path)) || extname(path) === ".css")
    && !path.includes("/__tests__/")));
  const pattern = /(?:DesignStudio|OPEN_DESIGN_STUDIO|designStudioHarness|design-studio)/i;
  const matches = files.filter((path) => pattern.test(read(path))).map(rel);
  assert.ok(matches.includes("rora-frontend/src/blocks/features/designStudioRuntimeHost.jsx"));
  assert.ok(matches.includes("rora-frontend/src/commands/providers/runtimeCommands.js"));
  assert.ok(matches.every((path) =>
    path.endsWith("designStudioRuntimeHost.jsx")
    || path.endsWith("runtimeCommands.js")
    || path.endsWith("blockPayload.js")
    || SANCTIONED_PAINT_CONSUMERS.includes(path)
    || SANCTIONED_RUNTIME_PROJECTION_CONSUMERS.includes(path)
    || SANCTIONED_BOOT_FRAME.includes(path)), matches.join(", "));
  // A paint consumer and a runtime projection consumer both bind to an
  // authority; neither ever EXPOSES the Studio.
  for (const path of [...SANCTIONED_PAINT_CONSUMERS, ...SANCTIONED_RUNTIME_PROJECTION_CONSUMERS]) {
    assert.doesNotMatch(
      read(resolve(repoRoot, path)),
      /(?:OPEN_DESIGN_STUDIO|designStudioHarness|DesignStudioOverlay)/,
      `${path} must not expose the Studio`,
    );
  }
});

test("backend Studio endpoints are confined to the sanctioned DS-R4 boundary", () => {
  const backendRoot = resolve(repoRoot, "backend-logic");
  const files = walk(backendRoot, (path) => {
    const relative_ = relative(backendRoot, path);
    return sourceExtensions.has(extname(path))
      && !relative_.startsWith("tests/")
      && !relative_.startsWith("scripts/");
  });
  const pattern = /(?:DesignStudioOverlay|designStudioHarness|\/design-studio)/i;
  const matches = files.filter((path) => pattern.test(read(path))).map(rel);
  assert.ok(matches.length > 0);
  // The recipe-compatibility gate names the Studio write path only to REFUSE a
  // stale build's writes to it (`RECIPE_WRITE_PATHS`); it mounts nothing.
  assert.ok(matches.every((path) =>
    path.startsWith("backend-logic/verseArch/designStudio/")
    || path === "backend-logic/verseArch/verseController.js"
    || path === "backend-logic/verseArch/shared/recipeCompatibilityGate.js"), matches.join(", "));
  const gate = read(resolve(backendRoot, "verseArch/shared/recipeCompatibilityGate.js"));
  assert.doesNotMatch(gate, /router\.(get|post|put|patch|delete|use)\(/, "the gate must not mount routes");
});

test("the harness page exists and is not a Vite production input", () => {
  const harness = resolve(frontendRoot, "designStudioHarness.html");
  assert.ok(existsSync(harness), "the harness page must exist");
  const viteConfig = read(resolve(frontendRoot, "vite.config.js"));
  assert.doesNotMatch(viteConfig, /designStudioHarness/);
  // The default single-entry build is what keeps the Studio out of the bundle.
  assert.doesNotMatch(viteConfig, /rollupOptions:\s*{[^}]*input/s);
  const indexHtml = read(resolve(frontendRoot, "index.html"));
  assert.doesNotMatch(indexHtml, /designStudio/);
});

test("the Studio creates no route, mount or feature flag in production source", () => {
  const files = walk(studioRoot);
  const production = files.filter((path) => !path.includes("/fixtures/")
    && !path.includes("/__tests__/") && !path.includes("/__fixtures__/"));
  const source = production.map(read).join("\n");
  assert.doesNotMatch(source, /createRoot|ReactDOM|react-router|useNavigate|<Route\b/);
  assert.doesNotMatch(source, /VITE_[A-Z_]*STUDIO|featureFlag|process\.env/);
});

test("Studio transport is confined to its Axios client and no Studio uses storage, polling, or clocks", () => {
  // Shipped Studio source and the harness that mounts it. Test suites are
  // excluded: an assertion helper may legitimately time out or randomize.
  const files = walk(studioRoot, (path) => sourceExtensions.has(extname(path))
    && !path.includes("/__tests__/")
    && !path.startsWith(`${resolve(studioRoot, "core")}/`));
  for (const path of files) {
    const source = read(path).replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    if (!path.endsWith("/designStudioClient.js")) {
      assert.doesNotMatch(source, /\bfetch\s*\(|\baxios\b|\bsupabase\b|XMLHttpRequest|WebSocket/, rel(path));
    }
    assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|document\.cookie/, rel(path));
    assert.doesNotMatch(source, /setInterval\s*\(/, rel(path));
    assert.doesNotMatch(source, /Date\.now\s*\(|new\s+Date\s*\(|Math\.random\s*\(/, rel(path));
  }
});

test("loader maps use literal specifiers only — a contract can never supply a path", () => {
  for (const name of [
    "studioPreviewLoaders.js",
    "studioFixturePreviewLoaders.js",
    "studioControlLoaders.js",
  ]) {
    const source = read(resolve(studioRoot, "registries", name));
    assert.doesNotMatch(source, /import\s*\(\s*`/, name);
    assert.doesNotMatch(source, /import\s*\([^"']/, name);
    assert.match(source, /import\("\.\.\//, name);
  }
  // DS-R5: the PRODUCTION map reaches no proof module at all. A lazy specifier
  // inside a module the runtime imports becomes a build input even when it is
  // never called, so this separation is what actually keeps the DS-RP proof
  // family out of `dist`.
  const production = read(resolve(studioRoot, "registries/studioPreviewLoaders.js"));
  assert.doesNotMatch(production, /synthetic|previews\/switchboard|previews\/minimal/i);
  // Every production specifier must resolve into a REAL registered recipe's own
  // preview directory. The set is enumerated rather than pattern-matched, so a
  // new directory is a deliberate, reviewable addition.
  for (const [, specifier] of production.matchAll(/import\("([^"]+)"\)/g)) {
    assert.match(specifier, /^\.\.\/previews\/(?:channelHub|reader|showcase)\//, specifier);
  }
});

// ── Anti-hardcoding ─────────────────────────────────────────────────────────

test("the generic Studio shell names no recipe, surface, property or preset", () => {
  const files = walk(studioRoot, (path) =>
    (sourceExtensions.has(extname(path)) || extname(path) === ".css") && !isRecipeOwned(path));
  assert.ok(files.length >= 12, `expected the generic shell, saw ${files.length}`);
  const forbidden = [
    /\bchannel_hub\b/,
    /switchboardTokenProjection/,
    /\bswitchboard\b/i,
    /\bsynthetic_switchboard_recipe\b/,
    /\bsynthetic_minimal_recipe\b/,
    /\bchannel_node\b/,
    /\bdomain_mast\b/,
    /\bcontext_pane\b/,
    /\bprofile_card\b/,
    /\bnodeRadius\b/,
    /\bshellBackground\b/,
    /\bunreadAccent\b/,
    /\bMidnight\b/,
    /\bMeridian\b/,
    /\bEmber Court\b/,
    /\bPorcelain\b/,
    // A Verse name is recipe-owned copy too — a global control must not carry a
    // sample phrase that belongs to one fixture.
    /Night Signal/,
    /Specimen Note/,
  ];
  for (const path of files) {
    const source = read(path);
    for (const pattern of forbidden) {
      assert.doesNotMatch(source, pattern, `${rel(path)} must not contain ${pattern}`);
    }
  }
});

test("the shell contains no recipe-key conditional", () => {
  const files = walk(studioRoot, (path) =>
    sourceExtensions.has(extname(path)) && !isRecipeOwned(path));
  for (const path of files) {
    const source = read(path);
    // A comparison against a literal recipe/surface name is the branch that
    // matters. `typeof x === "string"` is not one, so it is excluded.
    assert.doesNotMatch(source, /(?<!typeof\s)\brecipeKey\s*===\s*["'](?!string)/, rel(path));
    assert.doesNotMatch(
      source,
      /(?<!typeof\s)\bsurfaceKey\s*===\s*["'](?!string)[a-z_]+["']/,
      rel(path),
    );
  }
});

test("recipe-owned previews import no transport, account model or Command handler", () => {
  const files = walk(resolve(studioRoot, "previews"));
  assert.ok(files.length >= 9);
  for (const path of files) {
    const source = read(path);
    // Import edges are what matter; a comment may name what it refuses to use.
    const code = read(path).replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(
      code,
      /\baxios\b|\bsupabase\b|createClient|useAuth|CommandPanel|realtime|signedUrl/i,
      rel(path),
    );
    for (const [, specifier] of source.matchAll(/from\s+["']([^"']+)["']/g)) {
      assert.ok(
        specifier.startsWith(".") || specifier === "react",
        `${rel(path)} imports ${specifier}`,
      );
    }
  }
});

test("preview components receive no real identity or private field", () => {
  const content = read(resolve(studioRoot, "fixtures/previewContent.js"));
  assert.match(content, /DS_R3_STUDIO_FIXTURE__/);
  assert.doesNotMatch(
    content,
    /https?:|\buser_id\b|\baccount_id\b|\bauth\b|\btoken\b|\bpassword\b|\bemail\b|@[a-z0-9.-]+\.[a-z]{2,}/i,
  );
  // The profile specimen may carry only the payload fields the contract declares.
  const profile = content.slice(content.indexOf("profile: Object.freeze("));
  for (const field of ["display_name", "avatar", "bio"]) {
    assert.match(profile, new RegExp(field));
  }
});

// ── Post-build bundle ───────────────────────────────────────────────────────

test("the production bundle contains one lazy Studio edge and no fixture or synthetic identity", () => {
  const distRoot = resolve(frontendRoot, "dist");
  if (!existsSync(distRoot)) {
    process.stdout.write("      (dist absent — run `npm run build` for the bundle gate)\n");
    return;
  }
  const files = walk(distRoot, (path) =>
    [".js", ".css", ".html", ".json"].includes(extname(path)));
  const source = files.map(read).join("\n");
  const forbidden = [
    "DS_R3_STUDIO_FIXTURE__",
    "DS_R2_CONTROL_PROBE__",
    "DS_R2_PREVIEW_PROBE__",
    "synthetic_switchboard_recipe",
    "synthetic_minimal_recipe",
    "designStudioHarness",
    "DesignStudioHarnessApp",
    "switchboard.preset.midnight.v1",
    "MATERIALIZED FROM THE",
  ];
  for (const marker of forbidden) {
    assert.ok(!source.includes(marker), `dist must not contain ${marker}`);
  }
  assert.ok(!files.some((path) => /designStudioHarness/.test(path)));
  assert.ok(
    files.some((path) => /DesignStudioRuntime|designStudio/i.test(path)),
    "a sanctioned lazy Studio chunk must exist",
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
