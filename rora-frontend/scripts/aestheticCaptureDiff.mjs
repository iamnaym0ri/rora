#!/usr/bin/env node
// Pixel-compares two capture trees produced by the aesthetic capture specs.
//
//   node scripts/aestheticCaptureDiff.mjs <beforeDir> <afterDir> [--out <diffDir>] [--filter <regex>] [--threshold 0.1]
//
// Walks <beforeDir> recursively, finds the same relative PNG under <afterDir>,
// and reports differing pixel counts per pair using Playwright's bundled
// pixelmatch + pngjs (no extra dependencies). Writes a JSON summary (and
// optional diff PNGs) so the phone-preservation receipt can show every pair.
// Exit code 0 always; the receipt decides what a difference means.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const pwCore = path.dirname(require.resolve("playwright-core/package.json", { paths: [path.join(here, "..")] }));
const { PNG } = require(path.join(pwCore, "lib/utilsBundle.js"));
const pixelmatchModule = require(path.join(pwCore, "lib/third_party/pixelmatch.js"));
const pixelmatch = pixelmatchModule.default || pixelmatchModule.pixelmatch || pixelmatchModule;

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith("--"));
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [beforeDir, afterDir] = positional;
if (!beforeDir || !afterDir) {
  console.error("usage: aestheticCaptureDiff.mjs <beforeDir> <afterDir> [--out dir] [--filter regex] [--threshold 0.1]");
  process.exit(2);
}
const outDir = opt("out", "");
const filter = opt("filter", "") ? new RegExp(opt("filter", "")) : null;
const threshold = Number(opt("threshold", "0.1"));
if (outDir) fs.mkdirSync(outDir, { recursive: true });

function walk(dir, base = dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, acc);
    else if (entry.name.endsWith(".png")) acc.push(path.relative(base, full));
  }
  return acc;
}

const rows = [];
for (const rel of walk(beforeDir).sort()) {
  if (filter && !filter.test(rel)) continue;
  const a = path.join(beforeDir, rel);
  const b = path.join(afterDir, rel);
  if (!fs.existsSync(b)) { rows.push({ file: rel, status: "missing-after" }); continue; }
  const pa = PNG.sync.read(fs.readFileSync(a));
  const pb = PNG.sync.read(fs.readFileSync(b));
  if (pa.width !== pb.width || pa.height !== pb.height) {
    rows.push({ file: rel, status: "size-mismatch", before: `${pa.width}x${pa.height}`, after: `${pb.width}x${pb.height}` });
    continue;
  }
  const diff = outDir ? new PNG({ width: pa.width, height: pa.height }) : null;
  const differing = pixelmatch(pa.data, pb.data, diff ? diff.data : null, pa.width, pa.height, { threshold });
  const total = pa.width * pa.height;
  const ratio = differing / total;
  if (diff && differing > 0) fs.writeFileSync(path.join(outDir, rel.replace(/[\\/]/g, "__")), PNG.sync.write(diff));
  rows.push({ file: rel, status: differing === 0 ? "identical" : "differs", differing, total, ratio: Number(ratio.toFixed(6)) });
}
for (const rel of walk(afterDir).sort()) {
  if (filter && !filter.test(rel)) continue;
  if (!fs.existsSync(path.join(beforeDir, rel))) rows.push({ file: rel, status: "missing-before" });
}

const summary = {
  before: path.resolve(beforeDir),
  after: path.resolve(afterDir),
  threshold,
  pairs: rows.length,
  identical: rows.filter((r) => r.status === "identical").length,
  differs: rows.filter((r) => r.status === "differs").length,
  missing: rows.filter((r) => r.status.startsWith("missing")).length,
  sizeMismatch: rows.filter((r) => r.status === "size-mismatch").length,
  rows,
};
const summaryPath = outDir ? path.join(outDir, "summary.json") : "";
if (summaryPath) fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
console.log(`pairs=${summary.pairs} identical=${summary.identical} differs=${summary.differs} missing=${summary.missing} sizeMismatch=${summary.sizeMismatch}${summaryPath ? ` → ${summaryPath}` : ""}`);
for (const r of rows.filter((r) => r.status !== "identical")) console.log(`  ${r.status.padEnd(14)} ${r.file}${r.differing != null ? ` (${r.differing}px, ${(r.ratio * 100).toFixed(3)}%)` : ""}`);
