#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");
const backendRoot = path.join(repoRoot, "backend-logic");
const frontendRoot = path.join(repoRoot, "rora-frontend");
const backendCore = path.join(backendRoot, "verseArch", "designStudio", "core");
const frontendCore = path.join(frontendRoot, "src", "designStudio", "core");
const sourceExtensions = new Set([".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"]);

function output(message) {
  process.stdout.write(`${message}\n`);
}

function walk(root, { exclude = new Set() } = {}) {
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (exclude.has(entry.name)) continue;
    const target = path.join(root, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`service boundary contains a symlink: ${target}`);
    if (entry.isDirectory()) files.push(...walk(target, { exclude }));
    else files.push(target);
  }
  return files.sort();
}

function localSpecifiers(source) {
  const executableSource = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const values = new Set();
  for (const pattern of [
    /\b(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ]) {
    for (const match of executableSource.matchAll(pattern)) values.add(match[1]);
  }
  return [...values].filter((specifier) => specifier.startsWith("."));
}

function resolveLocal(parentFile, specifier) {
  const base = path.resolve(path.dirname(parentFile), specifier);
  const candidates = path.extname(base)
    ? [base]
    : [
        base,
        ...[".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"].map((extension) => `${base}${extension}`),
        ...[".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"].map((extension) => path.join(base, `index${extension}`)),
      ];
  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Continue through supported local module candidates.
    }
  }
  throw new Error(`missing local module: ${specifier} imported by ${parentFile}`);
}

function assertServiceLocalImports(root, files) {
  for (const file of files) {
    if (!sourceExtensions.has(path.extname(file))) continue;
    const source = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(source, /shared\/designStudio/, `stale root Design Studio reference: ${file}`);
    for (const specifier of localSpecifiers(source)) {
      const resolved = resolveLocal(file, specifier);
      const relative = path.relative(root, resolved);
      assert.equal(
        relative.startsWith("..") || path.isAbsolute(relative),
        false,
        `local import escaped service root: ${file} -> ${specifier}`,
      );
    }
  }
}

assert.equal(fs.existsSync(path.join(repoRoot, "shared", "designStudio")), false);
assert.equal(fs.existsSync(path.join(repoRoot, "Dockerfile")), false);
assert.equal(fs.existsSync(path.join(repoRoot, ".dockerignore")), false);
assert.equal(fs.existsSync(path.join(backendRoot, "railway.json")), false);
assert.equal(fs.existsSync(path.join(backendRoot, "Procfile")), false);
const backendPackage = JSON.parse(fs.readFileSync(path.join(backendRoot, "package.json"), "utf8"));
assert.equal(backendPackage.scripts?.start, "node server.js");
assert.equal(backendPackage.engines?.node, "22.x");
output("PASS deployment descriptors: Railpack can use the backend package without custom config");

const backendCoreFiles = walk(backendCore);
const frontendCoreFiles = walk(frontendCore);
// 25 → 31: Reader integration adds its immutable predecessor/successor Shape
// Contracts, preset catalogs and token projections to both sides of the shared
// core mirror. The counts are asserted exactly, on purpose: a module that
// appears on one side of the mirror and not the other is the failure mode this
// check exists to catch.
assert.equal(backendCoreFiles.length, 31);
assert.equal(frontendCoreFiles.length, 45);
for (const backendFile of backendCoreFiles) {
  const relative = path.relative(backendCore, backendFile);
  const frontendFile = path.join(frontendCore, relative);
  assert.equal(fs.existsSync(frontendFile), true, `frontend counterpart missing: ${relative}`);
  assert.deepEqual(
    fs.readFileSync(backendFile),
    fs.readFileSync(frontendFile),
    `browser/server core parity drift: ${relative}`,
  );
}
output("PASS Design Studio core: 31 backend-authoritative modules match browser counterparts");

const backendProductionFiles = walk(backendRoot, {
  exclude: new Set(["node_modules", "tests", "scripts", "priv-portal-dist", "coverage", "logs"]),
});
assertServiceLocalImports(backendRoot, backendProductionFiles);
output("PASS backend isolation: production-local imports remain under backend-logic");

const frontendProductionFiles = walk(path.join(frontendRoot, "src"), {
  exclude: new Set(["node_modules", "coverage", "dist", "__tests__", "tests"]),
});
assertServiceLocalImports(frontendRoot, frontendProductionFiles);
output("PASS frontend isolation: production-local imports remain under rora-frontend");
