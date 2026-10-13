#!/usr/bin/env node
// Compares two runs of tests/visual/aesthetic-phone-guard-protection.spec.ts
// (phone-landscape preservation closure, 2026-10-10).
//
//   node scripts/aestheticProtectionDiff.mjs <beforeDir> <afterDir> --out <dir>
//
// <beforeDir>/<afterDir> are AES_CAPTURE_DIR/<label> folders holding one
// sub-folder per browser project. For every state recorded on the BEFORE side
// (untouched R2) it checks the AFTER side (this branch) for:
//
//   pixels   identical screenshot (Playwright's bundled pixelmatch, 0.1)
//   dom      identical <body> markup (script/style/link removed)
//   marker   no `data-aesthetic-large` on the runtime root or on <body>
//   sheet    no element matched by any rule of verse-aesthetic-large.css
//   steps    the same step notes on both sides (a step that failed on one
//            side only would make the comparison meaningless)
//
// Writes summary.json, summary.md and, for differing states, diff PNGs and a
// DOM excerpt. Exit code 0 always; the summary carries the verdict.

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
const positional = args.filter((arg, index) => !arg.startsWith("--") && !(index > 0 && args[index - 1] === "--out"));
const outIndex = args.indexOf("--out");
const outDir = outIndex >= 0 ? args[outIndex + 1] : "";
const [beforeRoot, afterRoot] = positional;
if (!beforeRoot || !afterRoot || !outDir) {
  console.error("usage: aestheticProtectionDiff.mjs <beforeDir> <afterDir> --out <dir>");
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

function readManifests(dir) {
  const map = new Map();
  if (!fs.existsSync(dir)) return map;
  for (const name of fs.readdirSync(dir)) {
    if (!/^protect-manifest--.*\.json$/.test(name)) continue;
    for (const entry of JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"))) {
      map.set(`${entry.tag}--${entry.state}`, entry);
    }
  }
  return map;
}

function comparePng(a, b, diffPath) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return { status: "missing" };
  const pa = PNG.sync.read(fs.readFileSync(a));
  const pb = PNG.sync.read(fs.readFileSync(b));
  if (pa.width !== pb.width || pa.height !== pb.height) {
    return { status: "size-mismatch", before: `${pa.width}x${pa.height}`, after: `${pb.width}x${pb.height}` };
  }
  const diff = new PNG({ width: pa.width, height: pa.height });
  const pixels = pixelmatch(pa.data, pb.data, diff.data, pa.width, pa.height, { threshold: 0.1 });
  if (pixels > 0) fs.writeFileSync(diffPath, PNG.sync.write(diff));
  return { status: pixels === 0 ? "identical" : "differs", pixels };
}

function compareDom(a, b) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return { status: "missing" };
  const ta = fs.readFileSync(a, "utf8");
  const tb = fs.readFileSync(b, "utf8");
  if (ta === tb) return { status: "identical", bytes: ta.length };
  let index = 0;
  while (index < ta.length && index < tb.length && ta[index] === tb[index]) index += 1;
  return {
    status: "differs",
    firstDifferenceAt: index,
    before: ta.slice(Math.max(0, index - 160), index + 200),
    after: tb.slice(Math.max(0, index - 160), index + 200),
  };
}

const projects = fs.existsSync(beforeRoot)
  ? fs.readdirSync(beforeRoot).filter((name) => fs.statSync(path.join(beforeRoot, name)).isDirectory())
  : [];
const rows = [];
for (const project of projects) {
  const beforeDir = path.join(beforeRoot, project);
  const afterDir = path.join(afterRoot, project);
  const before = readManifests(beforeDir);
  const after = readManifests(afterDir);
  for (const [key, b] of [...before.entries()].sort(([x], [y]) => x.localeCompare(y))) {
    const a = after.get(key);
    const row = { project, group: b.group, tag: b.tag, state: b.state };
    if (!a) {
      rows.push({ ...row, verdict: "MISSING_AFTER" });
      continue;
    }
    const diffName = `${project}__${b.tag}--${b.state}.diff.png`;
    row.pixels = b.png && a.png ? comparePng(path.join(beforeDir, b.png), path.join(afterDir, a.png), path.join(outDir, diffName)) : { status: "missing" };
    row.dom = b.dom && a.dom ? compareDom(path.join(beforeDir, b.dom), path.join(afterDir, a.dom)) : { status: "missing" };
    row.markerAfter = a.marker;
    row.sheetAfter = { present: a.sheet.present, rules: a.sheet.rules, matchedElements: a.sheet.matchedElements, matchedRules: a.sheet.matchedRules, unparsed: a.sheet.unparsed.length };
    row.steps = { before: b.note || "", after: a.note || "", same: (b.note || "") === (a.note || "") };
    row.errors = { before: b.errors, after: a.errors };
    row.probe = a.probe;
    const markerClean = !a.marker.root && !a.marker.body;
    const sheetClean = !a.sheet.present || a.sheet.matchedElements === 0;
    const pass = row.pixels.status === "identical" && row.dom.status === "identical" && markerClean && sheetClean && row.steps.same;
    row.verdict = pass ? "PRESERVED" : "DIFFERS";
    rows.push(row);
  }
}

const totals = {};
for (const row of rows) {
  const key = row.project;
  totals[key] ||= { states: 0, preserved: 0, differs: 0, missing: 0, pixelIdentical: 0, domIdentical: 0, markerClean: 0, sheetClean: 0 };
  const t = totals[key];
  t.states += 1;
  if (row.verdict === "PRESERVED") t.preserved += 1;
  else if (row.verdict === "MISSING_AFTER") t.missing += 1;
  else t.differs += 1;
  if (row.pixels?.status === "identical") t.pixelIdentical += 1;
  if (row.dom?.status === "identical") t.domIdentical += 1;
  if (row.markerAfter && !row.markerAfter.root && !row.markerAfter.body) t.markerClean += 1;
  if (row.sheetAfter && (!row.sheetAfter.present || row.sheetAfter.matchedElements === 0)) t.sheetClean += 1;
}

fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({ before: beforeRoot, after: afterRoot, totals, rows }, null, 2));
const md = [
  "# Phone protection comparison",
  "",
  `Before (untouched R2): \`${beforeRoot}\`  `,
  `After (this branch): \`${afterRoot}\``,
  "",
  "| Browser | States | Preserved | Differs | Missing | Pixels identical | DOM identical | No marker | Stylesheet matches nothing |",
  "|---|---|---|---|---|---|---|---|---|",
  ...Object.entries(totals).map(([project, t]) => `| ${project} | ${t.states} | ${t.preserved} | ${t.differs} | ${t.missing} | ${t.pixelIdentical} | ${t.domIdentical} | ${t.markerClean} | ${t.sheetClean} |`),
  "",
  "| Browser | Group | Viewport/flow | State | Pixels | DOM | Marker | Sheet matches | Step note (both sides) | Verdict |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((row) => `| ${row.project} | ${row.group} | ${row.tag} | ${row.state} | ${row.pixels?.status ?? "—"}${row.pixels?.pixels ? ` (${row.pixels.pixels})` : ""} | ${row.dom?.status ?? "—"} | ${row.markerAfter ? `${row.markerAfter.root ?? "none"}/${row.markerAfter.body ?? "none"}` : "—"} | ${row.sheetAfter ? (row.sheetAfter.present ? row.sheetAfter.matchedElements : "n/a") : "—"} | ${row.steps ? (row.steps.same ? (row.steps.before ? row.steps.before.replace(/\|/g, "/") : "") : `DIFFER: ${row.steps.before} / ${row.steps.after}`) : ""} | ${row.verdict} |`),
  "",
].join("\n");
fs.writeFileSync(path.join(outDir, "summary.md"), md);
console.log(JSON.stringify(totals, null, 2));
