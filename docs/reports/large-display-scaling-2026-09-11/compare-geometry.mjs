// Compares the geometry fingerprints written by
// rora-frontend/tests/visual/large-display-capture.spec.ts.
//
//   node compare-geometry.mjs
//
// Protected viewports: before vs after must be identical (same landmark and
// element rects, same root font-size, no scale attribute).
// Matching-aspect large viewports (2560x1440, 3840x2160): every after rect
// divided by the measured scale must equal the unscaled 1920x1080 reference.
// Other large viewports: the scale, root font-size and composition are
// reported; their logical viewport is wider than the reference, so rects are
// compared by structure (element paths) rather than position.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (phase, tag) => {
  const file = path.join(here, phase, `geometry-${tag}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
};
const TAGS = ["1366x768", "1440x900", "1536x864", "1920x1080", "2560x1440", "3840x2160", "3440x1440", "2560x1080"];
const PROTECTED = new Set(["1366x768", "1440x900", "1536x864", "1920x1080"]);
const MATCHING_ASPECT = new Set(["2560x1440", "3840x2160"]);
const VIEWS = ["feed", "drawer", "messages", "verses", "profile"];

const reference = read("before", "1920x1080");
const rectDelta = (a, b, divisor = 1) => Math.max(...a.map((v, i) => Math.abs(v / divisor - b[i])));

function compareView(afterView, refView, divisor, tolerance) {
  const issues = [];
  let maxDelta = 0;
  const refTree = new Map(refView.tree.map((e) => [e.path, e]));
  for (const entry of afterView.tree) {
    const ref = refTree.get(entry.path);
    if (!ref) { issues.push(`extra element ${entry.path}`); continue; }
    const delta = rectDelta(entry.rect, ref.rect, divisor);
    maxDelta = Math.max(maxDelta, delta);
    if (delta > tolerance) issues.push(`${entry.path}: after÷s ${entry.rect.map((v) => (v / divisor).toFixed(2)).join(",")} vs ref ${ref.rect.join(",")} (Δ${delta.toFixed(2)})`);
    // Computed font sizes are layout values (root zoom does not multiply them).
    if (Math.abs(parseFloat(entry.font) - parseFloat(ref.font)) > 0.05) issues.push(`${entry.path}: font ${entry.font} vs ${ref.font}`);
  }
  for (const p of refTree.keys()) if (!afterView.tree.some((e) => e.path === p)) issues.push(`missing element ${p}`);
  for (const [sel, rect] of Object.entries(refView.landmarks)) {
    const after = afterView.landmarks[sel];
    if (!after) { issues.push(`missing landmark ${sel}`); continue; }
    const delta = rectDelta(after, rect, divisor);
    maxDelta = Math.max(maxDelta, delta);
    if (delta > tolerance) issues.push(`landmark ${sel}: after÷s ${after.map((v) => (v / divisor).toFixed(2)).join(",")} vs ref ${rect.join(",")}`);
  }
  return { issues, maxDelta, elements: afterView.tree.length };
}

let failures = 0;
for (const tag of TAGS) {
  const before = read("before", tag);
  const after = read("after", tag);
  if (!after) { console.log(`${tag}: no after geometry`); continue; }
  const scale = Number(after.feed.scaleVar || 1);
  console.log(`\n== ${tag} == scale attr=${after.feed.scaleAttr ?? "none"} var=${after.feed.scaleVar || "none"} currentCSSZoom=${after.feed.currentCSSZoom} html font-size=${after.feed.htmlFontSize} (before: ${before?.feed.htmlFontSize})`);
  for (const view of VIEWS) {
    const afterView = view === "drawer" ? after.drawer : after[view];
    if (!afterView) continue;
    if (PROTECTED.has(tag)) {
      const beforeView = view === "drawer" ? before.drawer : before[view];
      const { issues, maxDelta, elements } = compareView(afterView, beforeView, 1, 0);
      const ok = issues.length === 0 && after.feed.scaleAttr == null;
      if (!ok) failures += 1;
      console.log(`  ${view.padEnd(9)} before==after: ${ok ? "IDENTICAL" : "DIFFERENT"} (${elements} elements, max Δ ${maxDelta.toFixed(2)}px)`);
      for (const issue of issues.slice(0, 8)) console.log(`     ! ${issue}`);
    } else if (MATCHING_ASPECT.has(tag)) {
      const refView = view === "drawer" ? reference.drawer : reference[view];
      // Tolerance: glyph advances are shaped at the enlarged pixel size, so
      // text-driven widths (the script-font brand title, search field) drift
      // by a few logical pixels. Anything beyond 5 logical px is a layout
      // difference and is reported.
      const { issues, maxDelta, elements } = compareView(afterView, refView, scale, 5);
      const ok = issues.length === 0;
      if (!ok) failures += 1;
      console.log(`  ${view.padEnd(9)} after÷${scale} vs 1920x1080 reference: ${ok ? "MATCH" : "MISMATCH"} (${elements} elements, max Δ ${maxDelta.toFixed(2)} logical px)`);
      for (const issue of issues.slice(0, 8)) console.log(`     ! ${issue}`);
    } else {
      const refView = view === "drawer" ? reference.drawer : reference[view];
      const refPaths = new Set(refView.tree.map((e) => e.path));
      const paths = new Set(afterView.tree.map((e) => e.path));
      const same = [...paths].every((p) => refPaths.has(p)) && [...refPaths].every((p) => paths.has(p));
      const section = afterView.landmarks[".main-section"];
      console.log(`  ${view.padEnd(9)} composition (element paths) ${same ? "matches" : "DIFFERS FROM"} the reference; logical viewport ${(after.feed.inner[0] / scale).toFixed(0)}x${(after.feed.inner[1] / scale).toFixed(0)}; .main-section ÷s = ${section ? section.map((v) => (v / scale).toFixed(0)).join(",") : "n/a"}`);
    }
  }
  if (after.scrolled?.scroller) {
    const s = after.scrolled.scroller;
    console.log(`  scrolled  ${s.cls.split(" ")[0]} scrollTop=${s.scrollTop} scrollHeight=${s.scrollHeight} clientHeight=${s.clientHeight}` + (before?.scrolled?.scroller ? ` (before: scrollTop=${before.scrolled.scroller.scrollTop} scrollHeight=${before.scrolled.scroller.scrollHeight})` : ""));
  }
}
console.log(`\n${failures === 0 ? "ALL COMPARISONS PASSED" : `${failures} comparison(s) failed`}`);
process.exitCode = failures === 0 ? 0 : 1;
