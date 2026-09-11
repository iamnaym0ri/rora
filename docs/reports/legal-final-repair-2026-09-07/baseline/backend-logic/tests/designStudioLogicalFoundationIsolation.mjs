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
const foundationRoot = resolve(repoRoot, "backend-logic/verseArch/shapeContracts");
const frontendStudioRoot = resolve(repoRoot, "rora-frontend/src/designStudio");
const dormantConfigFiles = [
  resolve(repoRoot, "backend-logic/verseArch/configCore/presentationOverridesSchema.js"),
  resolve(repoRoot, "backend-logic/verseArch/configCore/presentationResolver.js"),
  resolve(repoRoot, "backend-logic/verseArch/configCore/presentationDiagnostics.js"),
];
const dormantFiles = [
  ...walkFiles(foundationRoot),
  ...dormantConfigFiles,
];

const sourceExtensions = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx"]);
const bundleExtensions = new Set([".js", ".css", ".html", ".json"]);
const activationPattern =
  /(?:verseArch\/shapeContracts|shapeContracts\/|presentationOverridesSchema|presentationResolver|presentationDiagnostics)/;
const syntheticPattern = /(?:synthetic_channel_recipe|synthetic_minimal_recipe|test\.synthetic\.channel\.r1)/;

function walkFiles(root, {
  include = () => true,
  skipDirectories = new Set(["node_modules", ".git"]),
} = {}) {
  if (!existsSync(root)) return [];
  if (statSync(root).isFile()) return include(root) ? [root] : [];
  const files = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory() && skipDirectories.has(entry.name)) continue;
    const path = resolve(root, entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(path, { include, skipDirectories }));
    else if (entry.isFile() && include(path)) files.push(path);
  }
  return files.sort();
}

function read(path) {
  return readFileSync(path, "utf8");
}

function assertNoPattern(files, pattern, label) {
  const matches = files
    .filter((path) => pattern.test(read(path)))
    .map((path) => relative(repoRoot, path));
  assert.deepEqual(matches, [], `${label}: ${matches.join(", ")}`);
}

function isDormantFile(path) {
  return path.startsWith(`${foundationRoot}/`) || dormantConfigFiles.includes(path);
}

function productionBackendFiles() {
  const backendRoot = resolve(repoRoot, "backend-logic");
  return walkFiles(backendRoot, {
    include(path) {
      const rel = relative(backendRoot, path);
      return sourceExtensions.has(extname(path))
        && !rel.startsWith("tests/")
        && !rel.startsWith("scripts/")
        && !isDormantFile(path);
    },
  });
}

function frontendSourceFiles() {
  return walkFiles(resolve(repoRoot, "rora-frontend/src"), {
    include: (path) => sourceExtensions.has(extname(path)) || extname(path) === ".css",
  });
}

process.stdout.write("Design Studio DS-R1 — logical foundation isolation\n");

test("all expected dormant foundation modules exist", () => {
  const expected = [
    "compatibility.js",
    "compatibilityUpgrades.js",
    "index.js",
    // DS-RP additive successor region (Shape Contract schema 1.1.0).
    "namedPresetSchema.js",
    "presentationCapabilitySchema.js",
    "profileSurfaceSchema.js",
    "registryAuthorities.js",
    "registryCatalogProjection.js",
    "schemaUtilities.js",
    "scopeSchema.js",
    "shapeContractCanonicalize.js",
    "shapeContractErrors.js",
    "shapeContractHash.js",
    "shapeContractLoader.js",
    "shapeContractRegistry.js",
    "shapeContractSchema.js",
    "valueSchema.js",
  ];
  assert.deepEqual(
    walkFiles(foundationRoot).map((path) => relative(foundationRoot, path)),
    expected,
  );
  dormantConfigFiles.forEach((path) => assert.equal(existsSync(path), true));
});

test("only the sanctioned DS-R4 backend boundary imports the foundation", () => {
  const matches = productionBackendFiles()
    .filter((path) => activationPattern.test(read(path)))
    .map((path) => relative(repoRoot, path));
  assert.ok(matches.length > 0);
  assert.ok(matches.every((path) =>
    path.startsWith("backend-logic/verseArch/designStudio/")), matches.join(", "));
});

test("compiler catalogs and compiler entrypoints remain isolated", () => {
  const files = walkFiles(resolve(repoRoot, "backend-logic/verseArch/templateCompiler"), {
    include: (path) => sourceExtensions.has(extname(path)),
  });
  assertNoPattern(files, activationPattern, "compiler activation edge");
  assertNoPattern(files, syntheticPattern, "synthetic fixture leaked into compiler");
});

test("current Config Core runtime, service, schema, routes, and writer remain isolated", () => {
  const configRoot = resolve(repoRoot, "backend-logic/verseArch/configCore");
  const files = walkFiles(configRoot, {
    include: (path) => sourceExtensions.has(extname(path)) && !dormantConfigFiles.includes(path),
  });
  assertNoPattern(files, activationPattern, "Config Core activation edge");
  assertNoPattern(files, syntheticPattern, "synthetic fixture leaked into Config Core");
});

test("backend route activation is confined to the sanctioned Design Studio router", () => {
  const backendFiles = productionBackendFiles();
  const files = backendFiles.filter((path) =>
    /(?:Routes?|Controller|index)\.(?:js|mjs|cjs)$/.test(path));
  assert.ok(files.length > 0);
  const matches = files
    .filter((path) => activationPattern.test(read(path)))
    .map((path) => relative(repoRoot, path));
  assert.ok(matches.every((path) =>
    path.startsWith("backend-logic/verseArch/designStudio/")), matches.join(", "));
});

test("Creator and Command source contain no Design Studio entry or control", () => {
  const roots = [
    resolve(repoRoot, "rora-frontend/src/pages/VerseCreatorFlow.jsx"),
    resolve(repoRoot, "rora-frontend/src/commands"),
    resolve(repoRoot, "rora-frontend/src/commandRegistry.js"),
    resolve(repoRoot, "rora-frontend/src/blocks/features/commandPanelBlock.jsx"),
  ];
  const files = roots.flatMap((root) => walkFiles(root, {
    include: (path) => sourceExtensions.has(extname(path)),
  }));
  assert.ok(files.length > 0);
  assertNoPattern(files, activationPattern, "Creator/Command activation edge");
  assertNoPattern(files, syntheticPattern, "synthetic fixture leaked into Creator/Command");
});

test("Channel Hub backend and frontend consume no Shape Contract foundation", () => {
  const roots = [
    resolve(repoRoot, "backend-logic/verseArch/channelHub"),
    resolve(repoRoot, "backend-logic/verseArch/channelHub/presentationSelection.js"),
    resolve(repoRoot, "rora-frontend/src/blocks/features/channel-hub"),
    resolve(repoRoot, "rora-frontend/src/blocks/features/channelHubAccount"),
  ];
  const files = roots.flatMap((root) => walkFiles(root, {
    include: (path) => sourceExtensions.has(extname(path)) || extname(path) === ".css",
  }));
  assert.ok(files.length > 0);
  assertNoPattern(files, activationPattern, "Channel Hub activation edge");
  assertNoPattern(files, syntheticPattern, "synthetic fixture represented as Channel Hub truth");
});

test("frontend production source has no Design Studio activation import", () => {
  const files = frontendSourceFiles().filter((path) =>
    !path.startsWith(`${frontendStudioRoot}/`));
  assertNoPattern(files, activationPattern, "frontend activation edge");
  assertNoPattern(files, syntheticPattern, "synthetic fixture leaked into frontend");
  assert.ok(walkFiles(frontendStudioRoot).length > 0, "dormant DS-R2 frontend foundation exists");
});

test("existing frontend dist may contain lazy resolver code but no synthetic contract", () => {
  const distRoot = resolve(repoRoot, "rora-frontend/dist");
  if (!existsSync(distRoot)) return;
  const files = walkFiles(distRoot, {
    include: (path) => bundleExtensions.has(extname(path)),
  });
  assertNoPattern(
    files,
    /(?:synthetic_channel_recipe|synthetic_minimal_recipe|test\.synthetic\.)/,
    "existing production bundle contains synthetic contract",
  );
  assertNoPattern(
    files,
    /(?:DS_R2_CONTROL_PROBE__|DS_R2_PREVIEW_PROBE__|fixture\.synthetic\.channelNode\.v1)/,
    "existing production bundle contains DS-R2 test marker",
  );
});

test("foundation imports only local modules and the Node hash primitive", () => {
  const violations = [];
  const importPattern = /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;
  for (const path of dormantFiles) {
    const source = read(path);
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (!specifier.startsWith(".") && specifier !== "node:crypto") {
        violations.push(`${relative(repoRoot, path)} -> ${specifier}`);
      }
    }
    if (/\bimport\s*\(/.test(source)) {
      violations.push(`${relative(repoRoot, path)} -> dynamic import`);
    }
  }
  assert.deepEqual(violations, []);
});

test("foundation source contains no database, network, environment, log, or clock side effect", () => {
  const forbidden = [
    [/\bfetch\s*\(/, "fetch"],
    [/\baxios\b/, "axios"],
    [/\bsupabase\b/i, "Supabase"],
    [/\bcreateClient\s*\(/, "database client"],
    [/\bprocess\.env\b/, "environment read"],
    [/\bconsole\.(?:log|error|warn)\s*\(/, "console write"],
    [/\bDate\.(?:now|parse)\s*\(/, "clock read"],
    [/\bnew\s+Date\s*\(/, "clock construction"],
    [/\bMath\.random\s*\(/, "randomness"],
    [/\bset(?:Timeout|Interval)\s*\(/, "timer"],
    [/\bhttps?:\/\//, "network URL"],
  ];
  const violations = [];
  for (const path of dormantFiles) {
    const source = read(path);
    for (const [pattern, label] of forbidden) {
      if (pattern.test(source)) violations.push(`${relative(repoRoot, path)}: ${label}`);
    }
  }
  assert.deepEqual(violations, []);
});

test("synthetic contracts remain test-owned and production modules register no real recipe", () => {
  const productionSource = dormantFiles.map(read).join("\n");
  assert.doesNotMatch(productionSource, syntheticPattern);
  assert.doesNotMatch(productionSource, /\bchannel_hub\b/i);
  assert.doesNotMatch(productionSource, /createShapeContractRegistry\s*\(\s*\[/);

  const fixturePath = resolve(
    repoRoot,
    "backend-logic/tests/fixtures/designStudioShapeContracts.mjs",
  );
  assert.equal(existsSync(fixturePath), true);
  assert.match(read(fixturePath), /synthetic_channel_recipe/);
  assert.match(read(fixturePath), /testOnly:\s*true/);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
